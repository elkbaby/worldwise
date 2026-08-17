function getCellSize(zoom) {
  if (zoom >= 14) return 0;
  if (zoom >= 11) return 0.03;
  if (zoom >= 8) return 0.12;
  if (zoom >= 5) return 0.6;
  return 2.5;
}

self.onmessage = (event) => {
  const { records, zoom, bounds } = event.data;
  const visible = records.filter((record) => {
    if (record.deleted || !Number.isFinite(record.lat) || !Number.isFinite(record.lng))
      return false;
    if (!bounds) return true;
    return (
      record.lat >= bounds.south &&
      record.lat <= bounds.north &&
      record.lng >= bounds.west &&
      record.lng <= bounds.east
    );
  });
  const cellSize = getCellSize(zoom);

  if (!cellSize) {
    self.postMessage({ type: "result", items: visible, visibleCount: visible.length });
    return;
  }

  const cells = new Map();
  visible.forEach((record) => {
    const key = `${Math.floor(record.lat / cellSize)}:${Math.floor(record.lng / cellSize)}`;
    const cell = cells.get(key) ?? {
      id: `cluster-${key}`,
      cluster: true,
      count: 0,
      lat: 0,
      lng: 0,
      recordIds: [],
    };
    cell.count += 1;
    cell.lat += record.lat;
    cell.lng += record.lng;
    cell.recordIds.push(record.id);
    cells.set(key, cell);
  });

  const items = [...cells.values()].map((cell) =>
    cell.count === 1
      ? visible.find((record) => record.id === cell.recordIds[0])
      : {
          ...cell,
          lat: cell.lat / cell.count,
          lng: cell.lng / cell.count,
        },
  );
  self.postMessage({ type: "result", items, visibleCount: visible.length });
};
