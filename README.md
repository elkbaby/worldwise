# WorldWise

WorldWise is an offline-first travel planner and footprint map built with the
original project stack: React, React Router, Leaflet, CSS Modules and
json-server.

## What it supports

- Record the smallest available city or district from a normal map click.
- Search a place by name and keep exact attraction/address precision.
- View the same records by country or by a specific trip.
- Plan multi-day trips and drag saved footprints or search results into a day.
- Reorder stops within a day or move them across days.
- Edit or delete trips, and edit, unassign or delete individual place records.
- Add travel notes and record stay time directly in days.
- Draw trip routes and calculate countries, active days, stay time and distance.
- Switch between marker clusters and a footprint-density layer.
- Store records, trips, outbox operations and conflicts in IndexedDB.
- Continue creating, editing and deleting offline, then sync through an outbox.
- Resolve local/server conflicts in the Sync page.
- Cache the application shell and already-viewed map assets with a Service Worker.

## Architecture

```text
React pages and feature components
        ↓
TravelContext application actions
        ↓
IndexedDB entities + Outbox transaction
        ↓
Sync engine → json-server API

Map business wrapper
        ↓
Leaflet adapter → Spatial Web Worker
```

Spatial records use GeoJSON geometry. Flat `lat` and `lng` index fields are kept
alongside GeoJSON so json-server can serve bounding-box queries.

The public Nominatim endpoint is only called after an explicit search or map
click. Normal map clicks use administrative precision, while an exact POI is
kept only when it came from a search result. Results are cached in IndexedDB;
client-side autocomplete is intentionally not used.

## Run locally

```bash
npm install
npm run server
npm run dev
```

The application runs at `http://localhost:5173` and json-server at
`http://localhost:9000`.

The existing demo login is:

```text
jack@example.com
qwerty
```

## Verification

```bash
npm run lint
npm test
npm run build
```

The map records initialization time, visible feature count and rendered
marker/cluster count in the bottom-right diagnostics panel. Production chunks
keep the public pages, map route and record form separated.
