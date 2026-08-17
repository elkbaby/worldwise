import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRouteFeatures,
  distanceInKm,
  distributeRouteArrows,
  getCountrySummaries,
  getTripStats,
  matchesSearchCandidate,
  normalizeRecord,
  pointGeometry,
  reorderRecords,
} from "./travel.js";
import { normalizeAdministrativeResult } from "../services/geocoding.js";

const records = [
  {
    id: "a",
    name: "A",
    countryCode: "FR",
    country: "France",
    tripId: "trip-1",
    day: "2026-08-01",
    order: 1,
    lat: 48.8566,
    lng: 2.3522,
    geometry: pointGeometry(2.3522, 48.8566),
    stayDays: 1,
  },
  {
    id: "b",
    name: "B",
    countryCode: "BE",
    country: "Belgium",
    tripId: "trip-1",
    day: "2026-08-01",
    order: 2,
    lat: 50.8503,
    lng: 4.3517,
    geometry: pointGeometry(4.3517, 50.8503),
    stayDays: 2,
  },
];

test("calculates distance between Paris and Brussels", () => {
  const distance = distanceInKm(records[0], records[1]);
  assert.ok(distance > 250 && distance < 280);
});

test("builds directional route segments from itinerary order", () => {
  const routes = buildRouteFeatures([records[1], records[0]]);
  assert.equal(routes.length, 1);
  assert.equal(routes[0].properties.fromRecordId, "a");
  assert.equal(routes[0].properties.toRecordId, "b");
  assert.equal(routes[0].properties.sequence, 1);
});

test("separates arrows when the same route is travelled in both directions", () => {
  const routes = distributeRouteArrows([
    { id: "out", positions: [[0, 0], [0, 10]] },
    { id: "back", positions: [[0, 10], [0, 0]] },
  ]);
  assert.equal(routes[0].arrowPosition[0], 0);
  assert.equal(routes[1].arrowPosition[0], 0);
  assert.ok(Math.abs(routes[0].arrowPosition[1] - 3.4) < 1e-10);
  assert.ok(Math.abs(routes[1].arrowPosition[1] - 6.6) < 1e-10);
});

test("aggregates the same records by country and by trip", () => {
  const countries = getCountrySummaries(records);
  const stats = getTripStats(records);
  assert.equal(countries.length, 2);
  assert.equal(stats.countries, 2);
  assert.equal(stats.places, 2);
  assert.equal(stats.stayDays, 3);
  assert.ok(stats.distanceKm > 250 && stats.distanceKm < 280);
});

test("uses an exact POI only when a map click remains near a search result", () => {
  const candidate = {
    locationLevel: "poi",
    geometry: pointGeometry(114.3422, 30.5413),
  };
  assert.equal(
    matchesSearchCandidate(candidate, { lat: 30.5414, lng: 114.3423 }),
    true,
  );
  assert.equal(
    matchesSearchCandidate(candidate, { lat: 30.56, lng: 114.36 }),
    false,
  );
});

test("normalizes a manual map click to the smallest city or district", () => {
  const place = normalizeAdministrativeResult({
    place_id: 1,
    lat: "30.5413",
    lon: "114.3422",
    display_name: "武昌区, 武汉市, 湖北省, 中国",
    address: {
      city_district: "武昌区",
      city: "武汉市",
      state: "湖北省",
      country: "中国",
      country_code: "cn",
    },
  });
  assert.equal(place.name, "武昌区");
  assert.equal(place.city, "武汉市");
  assert.equal(place.locationLevel, "region");
});

test("migrates legacy stay minutes to days", () => {
  const record = normalizeRecord({
    id: "legacy",
    lat: 1,
    lng: 2,
    durationMinutes: 2880,
  });
  assert.equal(record.stayDays, 2);
  assert.equal("status" in record, false);
});

test("moves a record across itinerary days", () => {
  const moved = reorderRecords(records, "a", {
    tripId: "trip-1",
    day: "2026-08-02",
  });
  assert.equal(moved.find((record) => record.id === "a").day, "2026-08-02");
  assert.equal(moved.find((record) => record.id === "a").order, 1);
});
