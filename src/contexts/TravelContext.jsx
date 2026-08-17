import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from "react";
import {
  deleteValue,
  putMany,
  putValue,
  readAll,
  saveEntityAndQueue,
} from "../services/travelDb";
import {
  createId,
  normalizeRecord,
  reorderRecords,
} from "../utils/travel";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:9000";
const TravelContext = createContext();

const initialState = {
  records: [],
  trips: [],
  conflicts: [],
  selectedRecordId: null,
  isLoading: true,
  error: "",
  isOnline: typeof navigator === "undefined" ? true : navigator.onLine,
  isSyncing: false,
  outboxCount: 0,
};

function upsert(items, nextItem) {
  const exists = items.some((item) => item.id === nextItem.id);
  return exists
    ? items.map((item) => (item.id === nextItem.id ? nextItem : item))
    : [...items, nextItem];
}

function mergeEntities(localItems, remoteItems) {
  return remoteItems.reduce((items, remoteItem) => {
    const localItem = items.find((item) => item.id === remoteItem.id);
    if (localItem?.syncStatus === "pending" || localItem?.syncStatus === "conflicted")
      return items;
    if (localItem && localItem.version > Number(remoteItem.version ?? 0)) return items;
    return upsert(items, remoteItem);
  }, [...localItems]);
}

function reducer(state, action) {
  switch (action.type) {
    case "hydrated":
      return {
        ...state,
        records: action.payload.records,
        trips: action.payload.trips,
        conflicts: action.payload.conflicts,
        outboxCount: action.payload.outboxCount,
        isLoading: false,
        error: "",
      };
    case "records/merged":
      return {
        ...state,
        records: mergeEntities(state.records, action.payload),
        isLoading: false,
      };
    case "record/upserted":
      return { ...state, records: upsert(state.records, action.payload) };
    case "trip/upserted":
      return { ...state, trips: upsert(state.trips, action.payload) };
    case "selected":
      return { ...state, selectedRecordId: action.payload };
    case "network":
      return { ...state, isOnline: action.payload };
    case "sync/start":
      return { ...state, isSyncing: true };
    case "sync/end":
      return {
        ...state,
        isSyncing: false,
        error: "",
        outboxCount: action.payload.outboxCount,
        conflicts: action.payload.conflicts,
      };
    case "error":
      return { ...state, isLoading: false, isSyncing: false, error: action.payload };
    default:
      throw new Error(`Unknown travel action: ${action.type}`);
  }
}

async function fetchJson(path, options) {
  const response = await fetch(`${API_URL}${path}`, options);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Request failed with ${response.status}`);
  if (response.status === 204) return null;
  return response.json();
}

function createConflict(operation, remoteEntity) {
  return {
    id: `conflict-${operation.id}`,
    entityType: operation.entityType,
    entityId: operation.entityId,
    local: operation.payload,
    remote: remoteEntity,
    operation,
    createdAt: new Date().toISOString(),
  };
}

function TravelProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const syncLock = useRef(false);

  const refreshSyncMeta = useCallback(async () => {
    const [outbox, conflicts] = await Promise.all([
      readAll("outbox"),
      readAll("conflicts"),
    ]);
    return { outboxCount: outbox.length, conflicts };
  }, []);

  const syncOutbox = useCallback(async () => {
    if (syncLock.current || !navigator.onLine) return;
    syncLock.current = true;
    dispatch({ type: "sync/start" });

    try {
      const operations = (await readAll("outbox")).sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt),
      );

      for (const operation of operations) {
        const endpoint = `/${operation.entityType}/${operation.entityId}`;
        const remoteEntity = await fetchJson(endpoint).catch((error) => {
          if (error instanceof TypeError) throw error;
          return null;
        });

        if (
          operation.operation !== "create" &&
          remoteEntity &&
          Number(remoteEntity.version ?? 1) !== Number(operation.baseVersion)
        ) {
          const conflict = createConflict(operation, remoteEntity);
          await putValue("conflicts", conflict);
          await putValue(operation.entityType, {
            ...operation.payload,
            syncStatus: "conflicted",
          });
          if (operation.entityType === "records")
            dispatch({
              type: "record/upserted",
              payload: { ...operation.payload, syncStatus: "conflicted" },
            });
          await deleteValue("outbox", operation.id);
          continue;
        }

        if (operation.operation === "delete") {
          if (remoteEntity)
            await fetchJson(endpoint, { method: "DELETE" });
          await deleteValue(operation.entityType, operation.entityId);
        } else {
          const method = remoteEntity ? "PUT" : "POST";
          const path = remoteEntity ? endpoint : `/${operation.entityType}`;
          const syncedEntity = {
            ...operation.payload,
            syncStatus: "synced",
          };
          await fetchJson(path, {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(syncedEntity),
          });
          await putValue(operation.entityType, syncedEntity);
          if (operation.entityType === "records")
            dispatch({ type: "record/upserted", payload: syncedEntity });
          else dispatch({ type: "trip/upserted", payload: syncedEntity });
        }
        await deleteValue("outbox", operation.id);
      }

      dispatch({ type: "sync/end", payload: await refreshSyncMeta() });
    } catch (error) {
      dispatch({
        type: "error",
        payload: `Sync paused: ${error.message}`,
      });
    } finally {
      syncLock.current = false;
    }
  }, [refreshSyncMeta]);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      try {
        const [localRecords, localTrips, conflicts, outbox] = await Promise.all([
          readAll("records"),
          readAll("trips"),
          readAll("conflicts"),
          readAll("outbox"),
        ]);
        if (cancelled) return;
        const normalizedLocalRecords = localRecords.map(normalizeRecord);
        dispatch({
          type: "hydrated",
          payload: {
            records: normalizedLocalRecords,
            trips: localTrips,
            conflicts,
            outboxCount: outbox.length,
          },
        });

        if (!navigator.onLine) return;
        await syncOutbox();
        const remoteTrips = await fetchJson("/trips");
        if (cancelled) return;
        await putMany("trips", remoteTrips ?? []);
        dispatch({
          type: "hydrated",
          payload: {
            records: normalizedLocalRecords,
            trips: mergeEntities(localTrips, remoteTrips ?? []),
            conflicts: await readAll("conflicts"),
            outboxCount: (await readAll("outbox")).length,
          },
        });
      } catch (error) {
        if (!cancelled)
          dispatch({ type: "error", payload: `Unable to load travel data: ${error.message}` });
      }
    }

    hydrate();
    return () => {
      cancelled = true;
    };
  }, [syncOutbox]);

  useEffect(() => {
    const handleOnline = () => {
      dispatch({ type: "network", payload: true });
      syncOutbox();
    };
    const handleOffline = () => dispatch({ type: "network", payload: false });
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [syncOutbox]);

  const createRecord = useCallback(
    async (input) => {
      const record = normalizeRecord({
        ...input,
        id: input.id ?? createId("record"),
        version: 1,
        syncStatus: "pending",
        updatedAt: new Date().toISOString(),
      });
      await saveEntityAndQueue("records", record, "create", 0);
      dispatch({ type: "record/upserted", payload: record });
      dispatch({ type: "selected", payload: record.id });
      dispatch({ type: "sync/end", payload: await refreshSyncMeta() });
      syncOutbox();
      return record;
    },
    [refreshSyncMeta, syncOutbox],
  );

  const updateRecord = useCallback(
    async (id, patch) => {
      const current = state.records.find((record) => record.id === id);
      if (!current) return null;
      const record = normalizeRecord({
        ...current,
        ...patch,
        id,
        version: current.version + 1,
        syncStatus: "pending",
        updatedAt: new Date().toISOString(),
      });
      await saveEntityAndQueue("records", record, "update", current.version);
      dispatch({ type: "record/upserted", payload: record });
      dispatch({ type: "sync/end", payload: await refreshSyncMeta() });
      syncOutbox();
      return record;
    },
    [refreshSyncMeta, state.records, syncOutbox],
  );

  const deleteRecord = useCallback(
    async (id) => {
      const current = state.records.find((record) => record.id === id);
      if (!current) return;
      const record = {
        ...current,
        deleted: true,
        version: current.version + 1,
        syncStatus: "pending",
        updatedAt: new Date().toISOString(),
      };
      await saveEntityAndQueue("records", record, "delete", current.version);
      dispatch({ type: "record/upserted", payload: record });
      dispatch({ type: "sync/end", payload: await refreshSyncMeta() });
      syncOutbox();
    },
    [refreshSyncMeta, state.records, syncOutbox],
  );

  const createTrip = useCallback(
    async (input) => {
      const trip = {
        id: createId("trip"),
        name: input.name,
        startDate: input.startDate,
        endDate: input.endDate,
        status: input.status ?? "planning",
        notes: input.notes ?? "",
        deleted: false,
        version: 1,
        syncStatus: "pending",
        updatedAt: new Date().toISOString(),
      };
      await saveEntityAndQueue("trips", trip, "create", 0);
      dispatch({ type: "trip/upserted", payload: trip });
      dispatch({ type: "sync/end", payload: await refreshSyncMeta() });
      syncOutbox();
      return trip;
    },
    [refreshSyncMeta, syncOutbox],
  );

  const updateTrip = useCallback(
    async (id, patch) => {
      const current = state.trips.find((trip) => trip.id === id);
      if (!current) return null;
      const trip = {
        ...current,
        ...patch,
        id,
        version: Number(current.version ?? 1) + 1,
        syncStatus: "pending",
        updatedAt: new Date().toISOString(),
      };
      await saveEntityAndQueue(
        "trips",
        trip,
        "update",
        Number(current.version ?? 1),
      );
      dispatch({ type: "trip/upserted", payload: trip });
      dispatch({ type: "sync/end", payload: await refreshSyncMeta() });
      syncOutbox();
      return trip;
    },
    [refreshSyncMeta, state.trips, syncOutbox],
  );

  const deleteTrip = useCallback(
    async (id) => {
      const current = state.trips.find((trip) => trip.id === id);
      if (!current) return;

      const attachedRecords = state.records.filter(
        (record) => !record.deleted && record.tripId === id,
      );
      for (const record of attachedRecords) {
        const nextRecord = {
          ...record,
          tripId: null,
          order: 0,
          version: record.version + 1,
          syncStatus: "pending",
          updatedAt: new Date().toISOString(),
        };
        await saveEntityAndQueue(
          "records",
          nextRecord,
          "update",
          record.version,
        );
        dispatch({ type: "record/upserted", payload: nextRecord });
      }

      const trip = {
        ...current,
        deleted: true,
        version: Number(current.version ?? 1) + 1,
        syncStatus: "pending",
        updatedAt: new Date().toISOString(),
      };
      await saveEntityAndQueue(
        "trips",
        trip,
        "delete",
        Number(current.version ?? 1),
      );
      dispatch({ type: "trip/upserted", payload: trip });
      dispatch({ type: "sync/end", payload: await refreshSyncMeta() });
      syncOutbox();
    },
    [refreshSyncMeta, state.records, state.trips, syncOutbox],
  );

  const moveRecord = useCallback(
    async (recordId, target) => {
      const reordered = reorderRecords(state.records, recordId, target);
      const changed = reordered.filter((record) => {
        const previous = state.records.find((item) => item.id === record.id);
        return (
          previous &&
          (previous.tripId !== record.tripId ||
            previous.day !== record.day ||
            previous.order !== record.order)
        );
      });

      for (const record of changed) {
        const previous = state.records.find((item) => item.id === record.id);
        const nextRecord = {
          ...record,
          version: previous.version + 1,
          syncStatus: "pending",
          updatedAt: new Date().toISOString(),
        };
        await saveEntityAndQueue("records", nextRecord, "update", previous.version);
        dispatch({ type: "record/upserted", payload: nextRecord });
      }
      dispatch({ type: "sync/end", payload: await refreshSyncMeta() });
      syncOutbox();
    },
    [refreshSyncMeta, state.records, syncOutbox],
  );

  const loadViewport = useCallback(async (bounds) => {
    if (!navigator.onLine || !bounds) return;
    const parameters = new URLSearchParams({
      lat_gte: String(bounds.south),
      lat_lte: String(bounds.north),
      lng_gte: String(bounds.west),
      lng_lte: String(bounds.east),
    });
    try {
      const remoteRecords = await fetchJson(`/records?${parameters}`);
      const normalized = (remoteRecords ?? []).map(normalizeRecord);
      await putMany("records", normalized);
      dispatch({ type: "records/merged", payload: normalized });
    } catch {
      // Cached IndexedDB records continue to power the map when this request fails.
    }
  }, []);

  const resolveConflict = useCallback(
    async (conflictId, strategy) => {
      const conflict = state.conflicts.find((item) => item.id === conflictId);
      if (!conflict) return;
      if (strategy === "remote") {
        const entity = { ...conflict.remote, syncStatus: "synced" };
        await putValue(conflict.entityType, entity);
        if (conflict.entityType === "records")
          dispatch({ type: "record/upserted", payload: entity });
        else dispatch({ type: "trip/upserted", payload: entity });
      } else {
        const entity = {
          ...conflict.local,
          version: Number(conflict.remote.version ?? 1) + 1,
          syncStatus: "pending",
          updatedAt: new Date().toISOString(),
        };
        await saveEntityAndQueue(
          conflict.entityType,
          entity,
          "update",
          Number(conflict.remote.version ?? 1),
        );
        if (conflict.entityType === "records")
          dispatch({ type: "record/upserted", payload: entity });
        else dispatch({ type: "trip/upserted", payload: entity });
      }
      await deleteValue("conflicts", conflictId);
      dispatch({ type: "sync/end", payload: await refreshSyncMeta() });
      syncOutbox();
    },
    [refreshSyncMeta, state.conflicts, syncOutbox],
  );

  const activeRecords = useMemo(
    () => state.records.filter((record) => !record.deleted),
    [state.records],
  );
  const activeTrips = useMemo(
    () => state.trips.filter((trip) => !trip.deleted),
    [state.trips],
  );
  const selectedRecord = state.records.find(
    (record) => record.id === state.selectedRecordId,
  );

  return (
    <TravelContext.Provider
      value={{
        ...state,
        records: activeRecords,
        trips: activeTrips,
        selectedRecord,
        createRecord,
        updateRecord,
        deleteRecord,
        createTrip,
        updateTrip,
        deleteTrip,
        moveRecord,
        loadViewport,
        resolveConflict,
        syncOutbox,
        selectRecord: (id) => dispatch({ type: "selected", payload: id }),
      }}
    >
      {children}
    </TravelContext.Provider>
  );
}

function useTravel() {
  const context = useContext(TravelContext);
  if (context === undefined)
    throw new Error("useTravel must be used inside TravelProvider");
  return context;
}

export { TravelProvider, useTravel };
