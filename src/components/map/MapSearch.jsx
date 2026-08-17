import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { searchLocations } from "../../services/geocoding";
import styles from "../Map.module.css";

const LOCATION_MIME = "application/x-worldwise-location";

function candidatePayload(candidate) {
  return {
    ...candidate,
    lat: Number(candidate.geometry.coordinates[1]),
    lng: Number(candidate.geometry.coordinates[0]),
  };
}

function MapSearch({ viewport, onFocus, tripId }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (!query.trim()) return;
    setIsLoading(true);
    setError("");
    try {
      const bounds = viewport?.bounds;
      const viewbox = bounds
        ? [bounds.west, bounds.north, bounds.east, bounds.south]
        : null;
      setResults(await searchLocations(query.trim(), viewbox));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsLoading(false);
    }
  }

  function openForm(candidate) {
    const payload = candidatePayload(candidate);
    const parameters = new URLSearchParams({
      source: "search",
      lat: String(payload.lat),
      lng: String(payload.lng),
      name: payload.name,
      country: payload.country,
      countryCode: payload.countryCode,
      region: payload.region,
      city: payload.city,
      level: payload.locationLevel,
    });
    if (tripId) parameters.set("trip", tripId);
    navigate(`/app/form?${parameters}`);
  }

  return (
    <div className={styles.searchPanel}>
      <form onSubmit={handleSubmit}>
        <input
          aria-label="Search countries, districts, cities or attractions"
          placeholder="Search country, district, attraction…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="submit" disabled={isLoading}>
          {isLoading ? "…" : "Search"}
        </button>
      </form>
      {error && <p>{error}</p>}
      {!!results.length && (
        <ul>
          {results.map((candidate) => {
            const payload = candidatePayload(candidate);
            return (
              <li
                key={candidate.id}
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "copy";
                  event.dataTransfer.setData(
                    LOCATION_MIME,
                    JSON.stringify(payload),
                  );
                }}
              >
                <button onClick={() => onFocus(candidate)}>
                  <strong>{candidate.name}</strong>
                  <small>{candidate.displayName}</small>
                </button>
                <button
                  className={styles.addSearchResult}
                  title="Add travel record"
                  onClick={() => openForm(candidate)}
                >
                  +
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default MapSearch;
