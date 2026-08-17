const DB_NAME = "worldwise-travel";
const DB_VERSION = 1;
const STORE_NAMES = [
  "records",
  "trips",
  "outbox",
  "conflicts",
  "geocodingCache",
];

let databasePromise;

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function openTravelDb() {
  if (databasePromise) return databasePromise;
  if (!globalThis.indexedDB)
    return Promise.reject(new Error("IndexedDB is not available"));

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      STORE_NAMES.forEach((storeName) => {
        if (!database.objectStoreNames.contains(storeName))
          database.createObjectStore(storeName, { keyPath: "id" });
      });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  return databasePromise;
}

export async function readAll(storeName) {
  const database = await openTravelDb();
  const transaction = database.transaction(storeName, "readonly");
  return requestToPromise(transaction.objectStore(storeName).getAll());
}

export async function putMany(storeName, values) {
  if (!values.length) return;
  const database = await openTravelDb();
  const transaction = database.transaction(storeName, "readwrite");
  values.forEach((value) => transaction.objectStore(storeName).put(value));
  await new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}

export async function putValue(storeName, value) {
  const database = await openTravelDb();
  const transaction = database.transaction(storeName, "readwrite");
  await requestToPromise(transaction.objectStore(storeName).put(value));
}

export async function deleteValue(storeName, id) {
  const database = await openTravelDb();
  const transaction = database.transaction(storeName, "readwrite");
  await requestToPromise(transaction.objectStore(storeName).delete(id));
}

export async function saveEntityAndQueue(
  storeName,
  entity,
  operation,
  baseVersion,
) {
  const database = await openTravelDb();
  const transaction = database.transaction([storeName, "outbox"], "readwrite");
  transaction.objectStore(storeName).put(entity);
  transaction.objectStore("outbox").put({
    id: globalThis.crypto?.randomUUID?.() ??
      `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    entityType: storeName,
    entityId: entity.id,
    operation,
    payload: entity,
    baseVersion,
    retryCount: 0,
    createdAt: new Date().toISOString(),
  });

  await new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}

export async function getGeocodingCache(key) {
  const database = await openTravelDb();
  const transaction = database.transaction("geocodingCache", "readonly");
  return requestToPromise(
    transaction.objectStore("geocodingCache").get(key),
  );
}

export function setGeocodingCache(key, value) {
  return putValue("geocodingCache", {
    id: key,
    value,
    updatedAt: new Date().toISOString(),
  });
}
