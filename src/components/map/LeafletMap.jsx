import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CircleMarker,
  GeoJSON,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import styles from "../Map.module.css";

function ViewportController({ focusTarget, geolocationPosition, onViewportChange }) {
  const map = useMap();

  useEffect(() => {
    if (focusTarget?.bbox?.length === 4) {
      const [west, south, east, north] = focusTarget.bbox.map(Number);
      map.fitBounds(
        [
          [south, west],
          [north, east],
        ],
        { padding: [40, 40], maxZoom: 16 },
      );
    } else if (focusTarget?.geometry?.type === "Point") {
      const [lng, lat] = focusTarget.geometry.coordinates;
      map.flyTo([lat, lng], 16);
    }
  }, [focusTarget, map]);

  useEffect(() => {
    if (geolocationPosition)
      map.flyTo([geolocationPosition.lat, geolocationPosition.lng], 15);
  }, [geolocationPosition, map]);

  function reportViewport() {
    const bounds = map.getBounds();
    onViewportChange({
      zoom: map.getZoom(),
      center: map.getCenter(),
      bounds: {
        north: bounds.getNorth(),
        south: bounds.getSouth(),
        east: bounds.getEast(),
        west: bounds.getWest(),
      },
    });
  }

  useMapEvents({
    moveend: reportViewport,
    zoomend: reportViewport,
  });

  useEffect(() => {
    reportViewport();
    // The map instance is stable for the lifetime of this controller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}

function InteractionController({ onMapClick, onViewState }) {
  const map = useMapEvents({
    click: (event) => onMapClick(event.latlng),
    moveend: () => onViewState(map),
    zoomend: () => onViewState(map),
  });

  useEffect(() => onViewState(map), [map, onViewState]);
  return null;
}

function ClusterMarker({ item }) {
  const map = useMap();
  return (
    <CircleMarker
      center={[item.lat, item.lng]}
      radius={Math.min(12 + Math.log2(item.count) * 4, 28)}
      pathOptions={{
        color: "#242a2e",
        fillColor: "#00c46a",
        fillOpacity: 0.86,
        weight: 2,
      }}
      eventHandlers={{
        click: (event) => {
          event.originalEvent.stopPropagation();
          map.flyTo([item.lat, item.lng], Math.min(map.getZoom() + 3, 16));
        },
      }}
    >
      <Popup>{item.count} places in this area</Popup>
    </CircleMarker>
  );
}

function LeafletMap({
  records,
  routeFeatures,
  selectedRecord,
  focusTarget,
  geolocationPosition,
  layer,
  onMapClick,
  onRecordSelect,
  onRecordMove,
  onViewportChange,
  onReady,
  onRenderMetrics,
}) {
  const [viewState, setViewState] = useState({ zoom: 4, bounds: null });
  const [renderItems, setRenderItems] = useState([]);
  const workerRef = useRef(null);

  useEffect(() => {
    const worker = new Worker(
      new URL("../../workers/spatial.worker.js", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = (event) => {
      setRenderItems(event.data.items);
      onRenderMetrics({
        visibleCount: event.data.visibleCount,
        renderedCount: event.data.items.length,
      });
    };
    workerRef.current = worker;
    return () => worker.terminate();
  }, [onRenderMetrics]);

  useEffect(() => {
    workerRef.current?.postMessage({
      records,
      zoom: viewState.zoom,
      bounds: viewState.bounds,
    });
  }, [records, viewState]);

  const routeLines = useMemo(
    () =>
      routeFeatures.map((feature) => ({
        id: feature.id,
        positions: feature.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
      })),
    [routeFeatures],
  );

  const handleViewState = useCallback((map) => {
    const bounds = map.getBounds();
    setViewState({
      zoom: map.getZoom(),
      bounds: {
        north: bounds.getNorth(),
        south: bounds.getSouth(),
        east: bounds.getEast(),
        west: bounds.getWest(),
      },
    });
  }, []);

  return (
    <MapContainer
      center={[35, 10]}
      zoom={4}
      scrollWheelZoom
      className={styles.map}
      whenReady={onReady}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png"
      />

      {layer === "heat" &&
        records.map((record) => (
          <CircleMarker
            key={`heat-${record.id}`}
            center={[record.lat, record.lng]}
            radius={24}
            pathOptions={{
              stroke: false,
              fillColor: record.status === "planned" ? "#ffb545" : "#00c46a",
              fillOpacity: 0.17,
            }}
            eventHandlers={{ click: () => onRecordSelect(record) }}
          />
        ))}

      {layer === "markers" &&
        renderItems.map((item) =>
          item.cluster ? (
            <ClusterMarker item={item} key={item.id} />
          ) : (
            <Marker
              position={[item.lat, item.lng]}
              key={item.id}
              draggable
              opacity={selectedRecord?.id === item.id ? 1 : 0.82}
              eventHandlers={{
                click: () => onRecordSelect(item),
                dragend: (event) => onRecordMove(item, event.target.getLatLng()),
              }}
            >
              <Popup>
                <span>{item.emoji}</span>
                <span>
                  {item.name}
                  <small>{item.tripId ? " · trip stop" : " · footprint"}</small>
                </span>
              </Popup>
            </Marker>
          ),
        )}

      {records
        .filter((record) => record.geometry?.type !== "Point")
        .map((record) => (
          <GeoJSON data={record.geometry} key={`area-${record.id}`} />
        ))}

      {routeLines.map((line) => (
        <Polyline
          key={line.id}
          positions={line.positions}
          pathOptions={{ color: "#ffb545", weight: 4, opacity: 0.8 }}
        />
      ))}

      <ViewportController
        focusTarget={focusTarget}
        geolocationPosition={geolocationPosition}
        onViewportChange={onViewportChange}
      />
      <InteractionController
        onMapClick={onMapClick}
        onViewState={handleViewState}
      />
    </MapContainer>
  );
}

export default LeafletMap;
