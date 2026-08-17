import { getGeocodingCache, setGeocodingCache } from "./travelDb.js";

const SEARCH_URL = "https://nominatim.openstreetmap.org";

function normalizeCandidate(feature) {
  const properties = feature.properties ?? {};
  const address = properties.address ?? {};
  const geocoding = properties.geocoding ?? {};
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
      geocoding.name ??
      address.tourism ??
      address.amenity ??
      address.city ??
      address.town ??
      address.village ??
      geocoding.city ??
      geocoding.locality ??
      geocoding.label?.split(",")[0] ??
      properties.display_name?.split(",")[0] ??
      "",
    displayName: properties.display_name ?? geocoding.label ?? "",
    country: address.country ?? geocoding.country ?? "",
    countryCode: (
      address.country_code ?? geocoding.country_code ?? geocoding.countrycode ?? ""
    ).toUpperCase(),
    region:
      address.state ??
      address.region ??
      address.county ??
      geocoding.state ??
      geocoding.district ??
      "",
    city:
      address.city ??
      address.town ??
      address.village ??
      geocoding.city ??
      geocoding.locality ??
      "",
    type: properties.type ?? geocoding.type ?? "place",
    category: properties.category ?? geocoding.osm_key ?? "place",
    locationLevel: inferLocationLevel(properties, address),
    geometry: point,
    bbox: feature.bbox ?? properties.boundingbox ?? null,
  };
}

export function normalizeAdministrativeResult(result) {
  const address = result.address ?? {};
  const district =
    address.city_district ??
    address.district ??
    address.county ??
    address.state_district ??
    "";
  const city =
    address.city ??
    address.town ??
    address.municipality ??
    address.village ??
    "";
  const name = district || city;

  if (!name)
    throw new Error("No city or district was found at this position");

  const boundingBox = result.boundingbox?.map(Number);
  return {
    id: `${result.osm_type ?? "place"}-${result.osm_id ?? result.place_id}`,
    providerId: String(result.place_id ?? ""),
    name,
    displayName: result.display_name ?? name,
    country: address.country ?? "",
    countryCode: (address.country_code ?? "").toUpperCase(),
    region: address.state ?? address.region ?? address.province ?? "",
    city: city || name,
    type: result.type ?? "administrative",
    category: result.category ?? "boundary",
    locationLevel: district ? "region" : "city",
    geometry: {
      type: "Point",
      coordinates: [Number(result.lon), Number(result.lat)],
    },
    bbox:
      boundingBox?.length === 4
        ? [boundingBox[2], boundingBox[0], boundingBox[3], boundingBox[1]]
        : null,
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
  return (data.features ?? [])
    .map(normalizeCandidate)
    .filter((candidate) => candidate.name);
}

export async function reverseGeocode(lat, lng) {
  const roundedLat = Number(lat).toFixed(5);
  const roundedLng = Number(lng).toFixed(5);
  const parameters = new URLSearchParams({
    lat: roundedLat,
    lon: roundedLng,
    format: "jsonv2",
    addressdetails: "1",
    zoom: "12",
  });
  const data = await cachedRequest(
    `reverse-admin-v2:${roundedLat}:${roundedLng}`,
    `${SEARCH_URL}/reverse?${parameters}`,
  );
  if (!data || data.error)
    throw new Error(data?.error ?? "No place was found at this position");
  return normalizeAdministrativeResult(data);
}
