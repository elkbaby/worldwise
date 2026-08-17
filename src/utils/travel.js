export function createId(prefix = "item") {
  const randomId = globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${randomId}`;
}

export function pointGeometry(lng, lat) {
  return {
    type: "Point",
    coordinates: [Number(lng), Number(lat)],
  };
}

export function getRecordPoint(record) {
  if (record?.geometry?.type === "Point") {
    const [lng, lat] = record.geometry.coordinates;
    return { lat: Number(lat), lng: Number(lng) };
  }

  if (record?.lat != null && record?.lng != null)
    return { lat: Number(record.lat), lng: Number(record.lng) };

  return null;
}

export function normalizeRecord(record) {
  const legacyPoint = record.position
    ? pointGeometry(record.position.lng, record.position.lat)
    : null;
  const geometry = record.geometry ?? legacyPoint;
  const point = geometry?.type === "Point"
    ? { lat: Number(geometry.coordinates[1]), lng: Number(geometry.coordinates[0]) }
    : { lat: Number(record.lat), lng: Number(record.lng) };

  return {
    id: String(record.id ?? createId("record")),
    name: record.name ?? record.cityName ?? "Unnamed place",
    country: record.country ?? "",
    countryCode: (record.countryCode ?? "").toUpperCase(),
    region: record.region ?? "",
    city: record.city ?? record.cityName ?? "",
    locationLevel: record.locationLevel ?? "city",
    geometry,
    bbox: record.bbox ?? null,
    lat: point.lat,
    lng: point.lng,
    tripId: record.tripId ?? null,
    day: record.day ?? (record.date ? String(record.date).slice(0, 10) : null),
    visitedAt: record.visitedAt ?? record.date ?? new Date().toISOString(),
    stayDays: Number(
      record.stayDays ??
        (record.durationMinutes != null
          ? Math.round((Number(record.durationMinutes) / (24 * 60)) * 2) / 2
          : 0),
    ),
    notes: record.notes ?? "",
    emoji: record.emoji ?? countryCodeToEmoji(record.countryCode),
    order: Number(record.order ?? 0),
    syncStatus: record.syncStatus ?? "synced",
    deleted: Boolean(record.deleted),
    version: Number(record.version ?? 1),
    updatedAt: record.updatedAt ?? new Date().toISOString(),
  };
}

export function countryCodeToEmoji(countryCode = "") {
  if (!/^[a-z]{2}$/i.test(countryCode)) return "📍";
  return String.fromCodePoint(
    ...countryCode
      .toUpperCase()
      .split("")
      .map((character) => 127397 + character.charCodeAt()),
  );
}

export function distanceInKm(from, to) {
  if (!from || !to) return 0;
  const radius = 6371;
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(to.lat - from.lat);
  const longitudeDelta = toRadians(to.lng - from.lng);
  const startLatitude = toRadians(from.lat);
  const endLatitude = toRadians(to.lat);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(startLatitude) *
      Math.cos(endLatitude) *
      Math.sin(longitudeDelta / 2) ** 2;
  return radius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function matchesSearchCandidate(candidate, position, maxDistanceKm = 0.3) {
  if (candidate?.locationLevel !== "poi" || !candidate.geometry || !position)
    return false;
  const coordinates = candidate.geometry.coordinates;
  if (candidate.geometry.type !== "Point" || coordinates.length < 2)
    return false;
  return (
    distanceInKm(
      { lat: Number(coordinates[1]), lng: Number(coordinates[0]) },
      { lat: Number(position.lat), lng: Number(position.lng) },
    ) <= maxDistanceKm
  );
}

export function buildRouteFeatures(records) {
  const groupedByJourney = records.reduce((groups, record) => {
    if (!record.day || !getRecordPoint(record)) return groups;
    const key = record.tripId ? `trip:${record.tripId}` : `day:${record.day}`;
    groups[key] ??= [];
    groups[key].push(record);
    return groups;
  }, {});

  return Object.values(groupedByJourney).flatMap((journeyRecords) =>
    journeyRecords
      .sort(
        (a, b) => {
          const dayDifference = String(a.day).localeCompare(String(b.day));
          if (dayDifference) return dayDifference;
          const aOrder = a.order > 0 ? a.order : Number.MAX_SAFE_INTEGER;
          const bOrder = b.order > 0 ? b.order : Number.MAX_SAFE_INTEGER;
          return (
            aOrder - bOrder ||
            String(a.visitedAt ?? "").localeCompare(String(b.visitedAt ?? ""))
          );
        },
      )
      .slice(1)
      .map((record, index) => {
        const previous = journeyRecords[index];
        const from = getRecordPoint(previous);
        const to = getRecordPoint(record);
        return {
          type: "Feature",
          id: `${previous.id}-${record.id}`,
          properties: {
            day: record.day,
            sequence: index + 1,
            fromRecordId: previous.id,
            toRecordId: record.id,
            distanceKm: distanceInKm(from, to),
          },
          geometry: {
            type: "LineString",
            coordinates: [
              [from.lng, from.lat],
              [to.lng, to.lat],
            ],
          },
        };
      }),
  );
}

function routePointKey([lat, lng]) {
  return `${Number(lat).toFixed(6)},${Number(lng).toFixed(6)}`;
}

export function distributeRouteArrows(routeLines) {
  const groups = new Map();
  routeLines.forEach((line, lineIndex) => {
    const [from, to] = line.positions;
    const fromKey = routePointKey(from);
    const toKey = routePointKey(to);
    const [canonicalStart, canonicalEnd] = [fromKey, toKey].sort();
    const groupKey = `${canonicalStart}|${canonicalEnd}`;
    const metadata = {
      lineIndex,
      isCanonicalDirection: fromKey === canonicalStart,
    };
    const group = groups.get(groupKey) ?? [];
    group.push(metadata);
    groups.set(groupKey, group);
  });

  const fractionByLine = new Map();
  groups.forEach((group) => {
    if (group.length === 1) {
      fractionByLine.set(group[0].lineIndex, 0.5);
      return;
    }

    const span = Math.min(0.48, 0.32 + (group.length - 2) * 0.08);
    const start = 0.5 - span / 2;
    group.forEach((metadata, groupIndex) => {
      const canonicalFraction =
        start + (span * groupIndex) / (group.length - 1);
      fractionByLine.set(
        metadata.lineIndex,
        metadata.isCanonicalDirection
          ? canonicalFraction
          : 1 - canonicalFraction,
      );
    });
  });

  return routeLines.map((line, lineIndex) => ({
    ...line,
    arrowFraction: fractionByLine.get(lineIndex) ?? 0.5,
    arrowPosition: line.positions[0].map(
      (coordinate, coordinateIndex) =>
        coordinate +
        (line.positions[1][coordinateIndex] - coordinate) *
          (fractionByLine.get(lineIndex) ?? 0.5),
    ),
  }));
}

export function getTripStats(records) {
  const activeRecords = records.filter((record) => !record.deleted);
  const routes = buildRouteFeatures(activeRecords);
  const countries = new Set(
    activeRecords.map((record) => record.countryCode).filter(Boolean),
  );
  const days = new Set(activeRecords.map((record) => record.day).filter(Boolean));
  return {
    places: activeRecords.length,
    countries: countries.size,
    days: days.size,
    distanceKm: routes.reduce(
      (total, route) => total + route.properties.distanceKm,
      0,
    ),
    stayDays: activeRecords.reduce(
      (total, record) => total + Number(record.stayDays || 0),
      0,
    ),
  };
}

export function getCountrySummaries(records) {
  const summaries = new Map();

  records
    .filter((record) => !record.deleted && record.countryCode)
    .forEach((record) => {
      const current = summaries.get(record.countryCode) ?? {
        countryCode: record.countryCode,
        country: record.country || record.countryCode,
        emoji: record.emoji || countryCodeToEmoji(record.countryCode),
        records: 0,
        trips: new Set(),
        days: new Set(),
      };
      current.records += 1;
      if (record.tripId) current.trips.add(record.tripId);
      if (record.day) current.days.add(record.day);
      summaries.set(record.countryCode, current);
    });

  return [...summaries.values()].map((summary) => ({
    ...summary,
    trips: summary.trips.size,
    days: summary.days.size,
  }));
}

export function getTripDays(trip) {
  if (!trip?.startDate || !trip?.endDate) return [];
  const days = [];
  const current = new Date(`${trip.startDate}T12:00:00`);
  const end = new Date(`${trip.endDate}T12:00:00`);

  while (current <= end) {
    days.push(current.toISOString().slice(0, 10));
    current.setDate(current.getDate() + 1);
  }

  return days;
}

export function filterRecords(records, filters = {}) {
  return records.filter((record) => {
    if (record.deleted) return false;
    if (filters.tripId && record.tripId !== filters.tripId) return false;
    if (filters.country && record.countryCode !== filters.country) return false;
    if (
      filters.year &&
      !String(record.visitedAt ?? record.day ?? "").startsWith(filters.year)
    )
      return false;
    return true;
  });
}

export function reorderRecords(records, recordId, target) {
  const movingRecord = records.find((record) => record.id === recordId);
  if (!movingRecord) return records;

  const withoutMoving = records.filter((record) => record.id !== recordId);
  const targetRecords = withoutMoving
    .filter(
      (record) => record.tripId === target.tripId && record.day === target.day,
    )
    .sort((a, b) => a.order - b.order);
  const insertIndex = target.beforeId
    ? Math.max(
        targetRecords.findIndex((record) => record.id === target.beforeId),
        0,
      )
    : targetRecords.length;
  targetRecords.splice(insertIndex, 0, {
    ...movingRecord,
    tripId: target.tripId,
    day: target.day,
  });
  const orderById = new Map(
    targetRecords.map((record, index) => [record.id, index + 1]),
  );

  return records.map((record) =>
    orderById.has(record.id)
      ? {
          ...record,
          tripId: target.tripId,
          day: target.day,
          order: orderById.get(record.id),
        }
      : record,
  );
}
