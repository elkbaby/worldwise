import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { divIcon } from "leaflet";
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
      const zoomByLevel = { country: 5, region: 9, city: 11, poi: 16 };
      map.flyTo([lat, lng], zoomByLevel[focusTarget.locationLevel] ?? 13);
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

function routeBearing([fromLat, fromLng], [toLat, toLng]) {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const toDegrees = (radians) => (radians * 180) / Math.PI;
  const fromLatitude = toRadians(fromLat);
  const toLatitude = toRadians(toLat);
  const longitudeDelta = toRadians(toLng - fromLng);
  const y = Math.sin(longitudeDelta) * Math.cos(toLatitude);
  const x =
    Math.cos(fromLatitude) * Math.sin(toLatitude) -
    Math.sin(fromLatitude) *
      Math.cos(toLatitude) *
      Math.cos(longitudeDelta);
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

function DirectionArrow({ line, highlighted, preview }) {
  const [from, to] = line.positions;
  const position = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const rotation = routeBearing(from, to) - 90;
  const icon = useMemo(
    () =>
      divIcon({
        className: `${styles.routeArrow} ${
          highlighted ? styles.routeArrowActive : ""
        } ${preview ? styles.routeArrowPreview : ""}`,
        html: `<span style="transform: rotate(${rotation}deg)">➤</span>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      }),
    [highlighted, preview, rotation],
  );

  return (
    <Marker
      position={position}
      icon={icon}
      interactive={false}
      keyboard={false}
      zIndexOffset={600}
    />
  );
}

function LeafletMap({
  records,
  routeFeatures,
  selectedRecord,
  hoveredRecordId,
  focusTarget,
  geolocationPosition,
  layer,
  onMapClick,
  onRecordSelect,
  onRecordHover,
  onRecordMove,
  onViewportChange,
  onReady,
  onRenderMetrics,
  isRoutePreview,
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
        fromRecordId: feature.properties.fromRecordId,
        toRecordId: feature.properties.toRecordId,
        sequence: feature.properties.sequence,
      })),
    [routeFeatures],
  );
  const activeRecordId = hoveredRecordId ?? selectedRecord?.id ?? null;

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
              stroke: activeRecordId === record.id,
              color: "#ffb545",
              weight: 3,
              fillColor: "#00c46a",
              fillOpacity:
                !activeRecordId || activeRecordId === record.id ? 0.22 : 0.08,
            }}
            eventHandlers={{
              click: () => onRecordSelect(record),
              mouseover: () => onRecordHover(record.id),
              mouseout: () => onRecordHover(null),
            }}
          />
        ))}

      {layer === "markers" &&
        renderItems.map((item) =>
          item.cluster ? (
            <ClusterMarker item={item} key={item.id} />
          ) : (
            <Fragment key={item.id}>
              {activeRecordId === item.id && (
                <CircleMarker
                  center={[item.lat, item.lng]}
                  radius={18}
                  interactive={false}
                  pathOptions={{
                    color: "#ffb545",
                    fillColor: "#ffb545",
                    fillOpacity: 0.2,
                    weight: 3,
                  }}
                />
              )}
              <Marker
                position={[item.lat, item.lng]}
                draggable
                title={item.name}
                alt={item.name}
                opacity={
                  !activeRecordId || activeRecordId === item.id ? 1 : 0.48
                }
                zIndexOffset={activeRecordId === item.id ? 500 : 0}
                eventHandlers={{
                  click: () => onRecordSelect(item),
                  mouseover: () => onRecordHover(item.id),
                  mouseout: () => onRecordHover(null),
                  dragend: (event) =>
                    onRecordMove(item, event.target.getLatLng()),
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
            </Fragment>
          ),
        )}

      {records
        .filter((record) => record.geometry?.type !== "Point")
        .map((record) => (
          <GeoJSON data={record.geometry} key={`area-${record.id}`} />
        ))}

      {routeLines.map((line) => {
        const highlighted =
          !activeRecordId ||
          line.fromRecordId === activeRecordId ||
          line.toRecordId === activeRecordId;
        return (
          <Fragment key={line.id}>
            <Polyline
              positions={line.positions}
              pathOptions={{
                color: highlighted ? "#ffb545" : "#8b9499",
                weight: highlighted ? 6 : 3,
                opacity: highlighted ? 0.95 : 0.3,
                dashArray: isRoutePreview ? "10 8" : undefined,
              }}
            />
            <DirectionArrow
              line={line}
              highlighted={highlighted}
              preview={isRoutePreview}
            />
          </Fragment>
        );
      })}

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
