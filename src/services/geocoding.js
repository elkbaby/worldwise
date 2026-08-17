import { getGeocodingCache, setGeocodingCache } from "./travelDb";

const SEARCH_URL = "https://nominatim.openstreetmap.org";

function normalizeCandidate(feature) {
  const properties = feature.properties ?? {};
  const address = properties.address ?? {};
  const coordinates = feature.geometry?.coordinates ?? [];
  const point = feature.geometry?.type === "Point"
    ? feature.geometry
    : {
        type: "Point",
        coordinates: [
          Number(properties.lon ?? coordinates[0] ?? 0),
          Number(properties.lat ?? coordinates[1] ?? 0),
        ],
      };

  return {
    id: `${properties.osm_type ?? "place"}-${properties.osm_id ?? properties.place_id}`,
    providerId: String(properties.place_id ?? ""),
    name:
      properties.name ??
      properties.geocoding?.name ??
      address.tourism ??
      address.amenity ??
      address.city ??
      properties.display_name?.split(",")[0] ??
      "Selected place",
    displayName: properties.display_name ?? properties.geocoding?.label ?? "",
    country: address.country ?? properties.geocoding?.country ?? "",
    countryCode: (
      address.country_code ?? properties.geocoding?.country_code ?? ""
    ).toUpperCase(),
    region:
      address.state ??
      address.region ??
      address.county ??
      properties.geocoding?.state ??
      properties.geocoding?.district ??
      "",
    city:
      address.city ??
      address.town ??
      address.village ??
      properties.geocoding?.city ??
      properties.geocoding?.locality ??
      "",
    type: properties.type ?? properties.geocoding?.type ?? "place",
    category: properties.category ?? properties.geocoding?.osm_key ?? "place",
    locationLevel: inferLocationLevel(properties, address),
    geometry: point,
    bbox: feature.bbox ?? properties.boundingbox ?? null,
  };
}

function inferLocationLevel(properties, address) {
  const type = properties.type ?? properties.geocoding?.type;
  if (type === "country") return "country";
  if (["state", "county", "district", "administrative"].includes(type))
    return "region";
  if (["city", "town", "village", "municipality"].includes(type))
    return "city";
  if (address.country && !address.city && !address.town && !address.village)
    return "region";
  return "poi";
}

async function cachedRequest(key, url) {
  try {
    const cached = await getGeocodingCache(key);
    if (cached?.value) return cached.value;
  } catch {
    // The network path remains available when IndexedDB is unavailable.
  }

  const response = await fetch(url, {
    headers: { "Accept-Language": navigator.language || "en" },
  });
  if (!response.ok) throw new Error("Location service is unavailable");
  const value = await response.json();
  setGeocodingCache(key, value).catch(() => {});
  return value;
}

export async function searchLocations(query, viewport) {
  const parameters = new URLSearchParams({
    q: query,
    format: "geojson",
    addressdetails: "1",
    namedetails: "1",
    limit: "8",
  });
  if (viewport) parameters.set("viewbox", viewport.join(","));
  const data = await cachedRequest(
    `search:${query.toLowerCase()}:${viewport?.join(",") ?? "world"}`,
    `${SEARCH_URL}/search?${parameters}`,
  );
  return (data.features ?? []).map(normalizeCandidate);
}

export async function reverseGeocode(lat, lng) {
  const roundedLat = Number(lat).toFixed(5);
  const roundedLng = Number(lng).toFixed(5);
  const parameters = new URLSearchParams({
    lat: roundedLat,
    lon: roundedLng,
    format: "geocodejson",
    addressdetails: "1",
    zoom: "18",
  });
  const data = await cachedRequest(
    `reverse:${roundedLat}:${roundedLng}`,
    `${SEARCH_URL}/reverse?${parameters}`,
  );
  const feature = data.features?.[0];
  if (!feature) throw new Error("No place was found at this position");
  return normalizeCandidate(feature);
}
