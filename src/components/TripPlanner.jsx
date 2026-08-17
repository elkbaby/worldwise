import { useEffect, useMemo, useRef, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useTravel } from "../contexts/TravelContext";
import { useMapInteraction } from "../contexts/MapInteractionContext";
import {
  countryCodeToEmoji,
  getRecordPoint,
  getTripDays,
  getTripStats,
  pointGeometry,
  reorderRecords,
} from "../utils/travel";
import Message from "./Message";
import styles from "./TripPlanner.module.css";

const RECORD_MIME = "application/x-worldwise-record";
const LOCATION_MIME = "application/x-worldwise-location";

function TripPlanner() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    trips,
    records,
    selectedRecord,
    createRecord,
    moveRecord,
    selectRecord,
    updateTrip,
    deleteTrip,
  } = useTravel();
  const {
    hoveredRecordId,
    setHoveredRecordId,
    requestRecordFocus,
    selectionEvent,
    announceSelection,
    dragPreview,
    setDragPreview,
    clearDragPreview,
  } = useMapInteraction();
  const trip = trips.find((item) => item.id === tripId);
  const days = useMemo(() => getTripDays(trip), [trip]);
  const tripRecords = records.filter((record) => record.tripId === tripId);
  const unassignedRecords = records.filter((record) => !record.tripId);
  const stats = getTripStats(tripRecords);
  const recordNodes = useRef(new Map());
  const previewTarget = useRef("");
  const [draggingRecordId, setDraggingRecordId] = useState(null);
  const [isEditingTrip, setIsEditingTrip] = useState(false);
  const [tripDraft, setTripDraft] = useState({
    name: "",
    startDate: "",
    endDate: "",
    status: "planning",
    notes: "",
  });
  const [tripError, setTripError] = useState("");

  useEffect(() => {
    if (!trip) return;
    setTripDraft({
      name: trip.name,
      startDate: trip.startDate,
      endDate: trip.endDate,
      status: trip.status ?? "planning",
      notes: trip.notes ?? "",
    });
  }, [trip]);

  useEffect(() => {
    if (selectionEvent?.source !== "map") return;
    const node = recordNodes.current.get(selectionEvent.recordId);
    node?.scrollIntoView({ behavior: "smooth", block: "center" });
    node?.focus({ preventScroll: true });
  }, [selectionEvent]);

  useEffect(
    () => () => {
      setHoveredRecordId(null);
      clearDragPreview();
    },
    [clearDragPreview, setHoveredRecordId],
  );

  if (!trip) return <Message message="Trip not found" />;

  async function handleDrop(event, day, beforeId) {
    event.preventDefault();
    clearDragPreview();
    setDraggingRecordId(null);
    previewTarget.current = "";
    const recordId = event.dataTransfer.getData(RECORD_MIME);
    if (recordId) {
      await moveRecord(recordId, { tripId, day, beforeId });
      return;
    }

    const locationData = event.dataTransfer.getData(LOCATION_MIME);
    if (!locationData) return;
    const candidate = JSON.parse(locationData);
    const record = await createRecord({
      name: candidate.name,
      country: candidate.country,
      countryCode: candidate.countryCode,
      region: candidate.region,
      city: candidate.city,
      locationLevel: candidate.locationLevel,
      geometry: pointGeometry(candidate.lng, candidate.lat),
      lat: candidate.lat,
      lng: candidate.lng,
      tripId,
      day,
      visitedAt: `${day}T12:00:00.000Z`,
      order: tripRecords.filter((record) => record.day === day).length + 1,
      emoji: countryCodeToEmoji(candidate.countryCode),
      stayDays: 0,
      notes: "",
    });
    navigate(`/app/records/${record.id}/edit`);
  }

  function handleRecordDragStart(event, recordId) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData(RECORD_MIME, recordId);
    setDraggingRecordId(recordId);
  }

  function updateRoutePreview(event, day, beforeId) {
    event.preventDefault();
    if (!draggingRecordId) return;

    if (beforeId === draggingRecordId) {
      previewTarget.current = "";
      clearDragPreview();
      return;
    }
    const targetKey = `${draggingRecordId}:${day}:${beforeId ?? "end"}`;
    if (previewTarget.current === targetKey) return;
    previewTarget.current = targetKey;
    setDragPreview({
      tripId,
      records: reorderRecords(records, draggingRecordId, {
        tripId,
        day,
        beforeId,
      }),
    });
  }

  function finishDrag() {
    setDraggingRecordId(null);
    previewTarget.current = "";
    clearDragPreview();
  }

  function selectTimelineRecord(record) {
    selectRecord(record.id);
    announceSelection(record.id, "timeline");
    requestRecordFocus(record.id);
    const point = getRecordPoint(record);
    const next = new URLSearchParams(searchParams);
    next.set("record", record.id);
    next.set("lat", point.lat);
    next.set("lng", point.lng);
    setSearchParams(next, { replace: true });
  }

  function openRecord(record) {
    const point = getRecordPoint(record);
    navigate(
      `/app/records/${record.id}/edit?lat=${point.lat}&lng=${point.lng}`,
    );
  }

  async function handleTripSubmit(event) {
    event.preventDefault();
    setTripError("");
    if (
      !tripDraft.name.trim() ||
      !tripDraft.startDate ||
      !tripDraft.endDate ||
      tripDraft.endDate < tripDraft.startDate
    ) {
      setTripError("Enter a valid trip name and date range.");
      return;
    }

    const outsideRange = tripRecords.some(
      (record) =>
        record.day &&
        (record.day < tripDraft.startDate || record.day > tripDraft.endDate),
    );
    if (outsideRange) {
      setTripError("Move scheduled places inside the new date range first.");
      return;
    }

    await updateTrip(tripId, {
      ...tripDraft,
      name: tripDraft.name.trim(),
    });
    setIsEditingTrip(false);
  }

  async function handleTripDelete() {
    if (
      !window.confirm(
        `Delete ${trip.name}? Its places will remain as unassigned footprints.`,
      )
    )
      return;
    await deleteTrip(tripId);
    navigate("/app/trips");
  }

  return (
    <div className={styles.planner}>
      <div className={styles.title}>
        <div>
          <Link to="/app/trips">← Trips</Link>
          <h2>{trip.name}</h2>
          <p>
            {trip.startDate} → {trip.endDate}
          </p>
        </div>
        <div className={styles.tripControls}>
          <span className={styles.status}>{trip.status}</span>
          <button onClick={() => setIsEditingTrip((value) => !value)}>
            {isEditingTrip ? "Cancel" : "Edit trip"}
          </button>
        </div>
      </div>

      {isEditingTrip && (
        <form className={styles.tripForm} onSubmit={handleTripSubmit}>
          <label>
            Trip name
            <input
              value={tripDraft.name}
              onChange={(event) =>
                setTripDraft((draft) => ({ ...draft, name: event.target.value }))
              }
            />
          </label>
          <div>
            <label>
              Start
              <input
                type="date"
                value={tripDraft.startDate}
                onChange={(event) =>
                  setTripDraft((draft) => ({
                    ...draft,
                    startDate: event.target.value,
                  }))
                }
              />
            </label>
            <label>
              End
              <input
                type="date"
                min={tripDraft.startDate}
                value={tripDraft.endDate}
                onChange={(event) =>
                  setTripDraft((draft) => ({
                    ...draft,
                    endDate: event.target.value,
                  }))
                }
              />
            </label>
            <label>
              Status
              <select
                value={tripDraft.status}
                onChange={(event) =>
                  setTripDraft((draft) => ({
                    ...draft,
                    status: event.target.value,
                  }))
                }
              >
                <option value="planning">Planning</option>
                <option value="completed">Completed</option>
              </select>
            </label>
          </div>
          <label>
            Trip notes
            <textarea
              value={tripDraft.notes}
              onChange={(event) =>
                setTripDraft((draft) => ({ ...draft, notes: event.target.value }))
              }
            />
          </label>
          {tripError && <p>{tripError}</p>}
          <div className={styles.tripFormActions}>
            <button type="submit">Save trip</button>
            <button type="button" onClick={handleTripDelete}>
              Delete trip
            </button>
          </div>
        </form>
      )}

      {!isEditingTrip && trip.notes && (
        <p className={styles.tripNotes}>{trip.notes}</p>
      )}

      <div className={styles.stats}>
        <span><strong>{stats.places}</strong> places</span>
        <span><strong>{stats.countries}</strong> countries</span>
        <span><strong>{stats.days}</strong> active days</span>
        <span><strong>{stats.distanceKm.toFixed(0)}</strong> km</span>
      </div>

      {dragPreview?.tripId === tripId && (
        <p className={styles.previewNotice}>
          Route preview · release to save the new order
        </p>
      )}

      {!!unassignedRecords.length && (
        <section className={styles.unassigned}>
          <h3>Unassigned footprints</h3>
          <p>Drag one into a day</p>
          <div>
            {unassignedRecords.map((record) => (
              <button
                key={record.id}
                draggable
                onDragStart={(event) => handleRecordDragStart(event, record.id)}
                onDragEnd={finishDrag}
                onClick={() => openRecord(record)}
              >
                {record.emoji} {record.name}
              </button>
            ))}
          </div>
        </section>
      )}

      <div className={styles.timeline}>
        {days.map((day, index) => {
          const dayRecords = tripRecords
            .filter((record) => record.day === day)
            .sort((a, b) => a.order - b.order);
          return (
            <section
              className={styles.day}
              key={day}
              data-day={day}
              onDragOver={(event) => updateRoutePreview(event, day)}
              onDrop={(event) => handleDrop(event, day)}
            >
              <header>
                <strong>Day {index + 1}</strong>
                <time>{day}</time>
              </header>
              {!dayRecords.length && (
                <p className={styles.dropHint}>
                  Drop a saved place or map search result here
                </p>
              )}
              {dayRecords.map((record) => (
                <div
                  className={`${styles.stop} ${
                    selectedRecord?.id === record.id ? styles.stopSelected : ""
                  } ${
                    hoveredRecordId === record.id ? styles.stopHovered : ""
                  } ${
                    draggingRecordId === record.id ? styles.stopDragging : ""
                  }`}
                  key={record.id}
                  data-record-id={record.id}
                  ref={(node) => {
                    if (node) recordNodes.current.set(record.id, node);
                    else recordNodes.current.delete(record.id);
                  }}
                  role="button"
                  tabIndex="0"
                  aria-pressed={selectedRecord?.id === record.id}
                  draggable
                  onDragStart={(event) =>
                    handleRecordDragStart(event, record.id)
                  }
                  onDragEnd={finishDrag}
                  onDragOver={(event) => {
                    event.stopPropagation();
                    updateRoutePreview(event, day, record.id);
                  }}
                  onDrop={(event) => {
                    event.stopPropagation();
                    handleDrop(event, day, record.id);
                  }}
                  onClick={() => selectTimelineRecord(record)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      selectTimelineRecord(record);
                    }
                  }}
                  onMouseEnter={() => setHoveredRecordId(record.id)}
                  onMouseLeave={() => setHoveredRecordId(null)}
                >
                  <span className={styles.handle}>⋮⋮</span>
                  <span>{record.emoji}</span>
                  <span>
                    <strong>{record.name}</strong>
                    <small>{record.city || record.region || record.country}</small>
                  </span>
                  <button
                    className={styles.editStop}
                    onClick={(event) => {
                      event.stopPropagation();
                      openRecord(record);
                    }}
                  >
                    Edit
                  </button>
                </div>
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default TripPlanner;
