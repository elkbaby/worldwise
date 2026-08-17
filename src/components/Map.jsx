import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMatch, useNavigate, useSearchParams } from "react-router-dom";
import { useTravel } from "../contexts/TravelContext";
import { useMapInteraction } from "../contexts/MapInteractionContext";
import { useGeolocation } from "../hooks/useGeolocation";
import {
  buildRouteFeatures,
  filterRecords,
  matchesSearchCandidate,
  pointGeometry,
} from "../utils/travel";
import Button from "./Button";
import MapSearch from "./map/MapSearch";
import LeafletMap from "./map/LeafletMap";
import styles from "./Map.module.css";

function Map() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tripMatch = useMatch("/app/trips/:tripId");
  const {
    records,
    selectedRecord,
    selectRecord,
    updateRecord,
    loadViewport,
  } = useTravel();
  const {
    hoveredRecordId,
    setHoveredRecordId,
    focusRequest,
    announceSelection,
    dragPreview,
  } = useMapInteraction();
  const {
    isLoading: isLoadingPosition,
    position: geolocationPosition,
    getPosition,
  } = useGeolocation();
  const [focusTarget, setFocusTarget] = useState(null);
  const [activeSearchResult, setActiveSearchResult] = useState(null);
  const [viewport, setViewport] = useState(null);
  const [metrics, setMetrics] = useState({
    initializationMs: null,
    visibleCount: 0,
    renderedCount: 0,
  });
  const viewportTimer = useRef(null);
  const mapStartedAt = useRef(performance.now());
  const handledFocusToken = useRef(null);

  const filters = {
    tripId: tripMatch?.params.tripId ?? searchParams.get("trip"),
    country: searchParams.get("country"),
    year: searchParams.get("year"),
  };
  const visibleRecords = useMemo(
    () =>
      filterRecords(records, {
        tripId: filters.tripId,
        country: filters.country,
        year: filters.year,
      }),
    [records, filters.tripId, filters.country, filters.year],
  );
  const isRoutePreview = Boolean(
    dragPreview?.records && dragPreview.tripId === filters.tripId,
  );
  const routeSourceRecords = useMemo(
    () =>
      isRoutePreview
        ? filterRecords(dragPreview.records, {
            tripId: filters.tripId,
            country: filters.country,
            year: filters.year,
          })
        : visibleRecords,
    [
      dragPreview,
      filters.country,
      filters.tripId,
      filters.year,
      isRoutePreview,
      visibleRecords,
    ],
  );
  const routeFeatures = useMemo(
    () => buildRouteFeatures(routeSourceRecords),
    [routeSourceRecords],
  );
  const layer = searchParams.get("layer") ?? "markers";

  useEffect(() => {
    if (!focusRequest || handledFocusToken.current === focusRequest.token) return;
    const record = records.find((item) => item.id === focusRequest.recordId);
    if (record) {
      handledFocusToken.current = focusRequest.token;
      setFocusTarget({ ...record, focusToken: focusRequest.token });
    }
  }, [focusRequest, records]);

  function handleMapClick(position) {
    if (matchesSearchCandidate(activeSearchResult, position)) {
      const [lng, lat] = activeSearchResult.geometry.coordinates;
      const parameters = new URLSearchParams({
        source: "search",
        lat: String(lat),
        lng: String(lng),
        name: activeSearchResult.name,
        country: activeSearchResult.country,
        countryCode: activeSearchResult.countryCode,
        region: activeSearchResult.region,
        city: activeSearchResult.city,
        level: activeSearchResult.locationLevel,
      });
      if (tripMatch?.params.tripId)
        parameters.set("trip", tripMatch.params.tripId);
      navigate(`/app/form?${parameters}`);
      return;
    }

    setActiveSearchResult(null);
    setFocusTarget(null);
    navigate(
      `/app/form?source=map&lat=${position.lat}&lng=${position.lng}`,
    );
  }

  function handleSearchFocus(candidate) {
    setFocusTarget(candidate);
    setActiveSearchResult(candidate);
  }

  function handleViewportChange(nextViewport) {
    setViewport(nextViewport);
    window.clearTimeout(viewportTimer.current);
    viewportTimer.current = window.setTimeout(
      () => loadViewport(nextViewport.bounds),
      250,
    );
  }

  function handleLayerChange(nextLayer) {
    const next = new URLSearchParams(searchParams);
    if (nextLayer === "markers") next.delete("layer");
    else next.set("layer", nextLayer);
    setSearchParams(next, { replace: true });
  }

  function handleRecordSelect(record) {
    selectRecord(record.id);
    announceSelection(record.id, "map");
    const next = new URLSearchParams(searchParams);
    next.set("record", record.id);
    next.set("lat", record.lat);
    next.set("lng", record.lng);
    setSearchParams(next, { replace: true });
  }

  function handleRecordHover(recordId) {
    setHoveredRecordId(recordId);
  }

  function handleRecordMove(record, position) {
    updateRecord(record.id, {
      lat: position.lat,
      lng: position.lng,
      geometry: pointGeometry(position.lng, position.lat),
    });
  }

  function handleMapReady() {
    const initializationMs = performance.now() - mapStartedAt.current;
    performance.mark("worldwise-map-ready");
    window.__WORLDWISE_METRICS__ = {
      ...(window.__WORLDWISE_METRICS__ ?? {}),
      mapInitializationMs: initializationMs,
    };
    setMetrics((current) => ({ ...current, initializationMs }));
  }

  const handleRenderMetrics = useCallback((nextMetrics) => {
    setMetrics((current) => ({ ...current, ...nextMetrics }));
  }, []);

  return (
    <div className={styles.mapContainer}>
      <MapSearch
        viewport={viewport}
        onFocus={handleSearchFocus}
        tripId={tripMatch?.params.tripId}
      />

      <div className={styles.layerControls}>
        <button
          className={layer === "markers" ? styles.activeLayer : ""}
          onClick={() => handleLayerChange("markers")}
          title="Show saved places as markers and clusters"
          aria-pressed={layer === "markers"}
        >
          Places
        </button>
        <button
          className={layer === "heat" ? styles.activeLayer : ""}
          onClick={() => handleLayerChange("heat")}
          title="Show where saved footprints overlap most"
          aria-pressed={layer === "heat"}
        >
          Density
        </button>
      </div>

      {layer === "heat" && (
        <p className={styles.layerHint}>
          Footprint density · darker overlap means more saved places
        </p>
      )}

      <LeafletMap
        records={visibleRecords}
        routeFeatures={routeFeatures}
        selectedRecord={selectedRecord}
        hoveredRecordId={hoveredRecordId}
        focusTarget={focusTarget}
        geolocationPosition={geolocationPosition}
        layer={layer}
        onMapClick={handleMapClick}
        onRecordSelect={handleRecordSelect}
        onRecordHover={handleRecordHover}
        onRecordMove={handleRecordMove}
        onViewportChange={handleViewportChange}
        onReady={handleMapReady}
        onRenderMetrics={handleRenderMetrics}
        isRoutePreview={isRoutePreview}
      />

      <Button type="position" onClick={getPosition}>
        {isLoadingPosition ? "Locating…" : "Use your position"}
      </Button>

      <div className={styles.metrics}>
        <span>{metrics.visibleCount} visible</span>
        <span>{metrics.renderedCount} rendered</span>
        {metrics.initializationMs != null && (
          <span>{metrics.initializationMs.toFixed(0)} ms init</span>
        )}
      </div>
    </div>
  );
}

export default Map;
