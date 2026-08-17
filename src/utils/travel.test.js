import test from "node:test";
import assert from "node:assert/strict";
import {
  distanceInKm,
  getCountrySummaries,
  getTripStats,
  pointGeometry,
  reorderRecords,
} from "./travel.js";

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
    durationMinutes: 60,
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
    durationMinutes: 90,
  },
];

test("calculates distance between Paris and Brussels", () => {
  const distance = distanceInKm(records[0], records[1]);
  assert.ok(distance > 250 && distance < 280);
});

test("aggregates the same records by country and by trip", () => {
  const countries = getCountrySummaries(records);
  const stats = getTripStats(records);
  assert.equal(countries.length, 2);
  assert.equal(stats.countries, 2);
  assert.equal(stats.places, 2);
  assert.equal(stats.durationMinutes, 150);
  assert.ok(stats.distanceKm > 250 && stats.distanceKm < 280);
});

test("moves a record across itinerary days", () => {
  const moved = reorderRecords(records, "a", {
    tripId: "trip-1",
    day: "2026-08-02",
  });
  assert.equal(moved.find((record) => record.id === "a").day, "2026-08-02");
  assert.equal(moved.find((record) => record.id === "a").order, 1);
});
