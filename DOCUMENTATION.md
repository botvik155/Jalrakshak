# JalRakshak documentation

This document explains how the system works end-to-end, how data flows through the
frontend and backend, and where each major feature lives in the codebase.

## System architecture

The system follows a client-server architecture:

- Frontend: React SPA (Vite + TypeScript) that renders the map, UI, and reporting flow.
- Backend: FastAPI service that performs topographic analysis, CCTV flow analysis,
  merges all data sources, and persists reports/hotspots locally.
- External services: Google Maps JS API and Geocoding for mapping and search,
  OpenStreetMap Overpass for roads, and SRTM elevation data (via `elevation`).

## Project structure

```
final_jalrakshak/
├── src/
│   ├── components/         # UI components (Map, Sidebar, ReportModal, etc.)
│   ├── hooks/              # Data hooks (useUnifiedHotspots, useCCTVFlow)
│   ├── pages/              # Routes (Index, Reports)
│   ├── services/           # API client wrappers
│   ├── types/              # Shared TS interfaces
│   └── index.css           # Tailwind and global styles
├── backend/
│   ├── data/               # sqlite, csv, cameras.json, outputs/
│   ├── services/           # CCTV + topographic analysis
│   ├── main.py             # FastAPI entry point and routes
│   ├── models.py           # Pydantic models
│   └── storage.py          # Persistence layer
└── ...
```

## End-to-end flow (what happens when a user searches)

1. User searches a location in the frontend (`Index.tsx`).
2. The map centers on the location and calls `useUnifiedHotspots.fetchHotspots`.
3. `fetchHotspots` calls the backend `POST /api/analysis/area`.
4. Backend computes topographic hotspots, merges stored hotspots, pulls CCTV flow
   data, applies feedback boosts, then persists results.
5. Response returns hotspots + CCTV flow vectors + feedback reports.
6. Frontend renders markers, flow arrows, and sidebar stats.

## Frontend implementation details

### App bootstrap and routing

- `src/main.tsx` mounts the React app.
- `src/App.tsx` sets providers for React Query, theme, tooltips, toasts, and routing.
- Routes:
  - `/` -> `Index.tsx` (main map)
  - `/reports` -> `Reports.tsx` (table of submitted reports)

### Main map page (`src/pages/Index.tsx`)

Responsibilities:

- Reads/stores Google Maps API key from `localStorage`.
- Handles search with `google.maps.Geocoder`.
- Calls `fetchHotspots` when a new area is selected.
- Controls report mode and opens `ReportModal`.
- Maintains selected hotspot state for map and sidebar.

### Map rendering (`src/components/Map/GoogleMap.tsx`)

Key behaviors:

- Dynamically loads the Google Maps JS script using the provided API key.
- Initializes the map with dark/light theme styles.
- Renders a marker for each hotspot, color-coded by severity.
- Uses an `InfoWindow` for hotspot details (water level, report count, time).
- Renders CCTV flow vectors as polylines plus arrowhead markers.
- When report mode is on, disables map interactions and lets users pick a point.

### Sidebar and cards

- `src/components/Sidebar.tsx` shows totals, severity counts, and a list of hotspots.
- `src/components/HotspotCard.tsx` renders a quick summary for each hotspot.
- Sidebar supports navigation to `/reports` for reviewing submissions.

### Reporting flow

- `ReportModal.tsx` collects severity, description, name, and phone.
- Submits a `FeedbackReport` object to the backend via `submitUserFeedback`.
- UI updates the hotspot list immediately if the backend returns a new/updated hotspot.

### Data hooks and services

- `useUnifiedHotspots`: one call to `/api/analysis/area` to fetch everything.
- `useCCTVFlow`: helper for direct CCTV flow fetches (not used in primary path).
- `useTopographicHotspots`: helper for topographic-only fetches.
- `services/apiService.ts` wraps fetch requests and handles query params.

## Backend implementation details

### FastAPI entry point (`backend/main.py`)

Core behavior:

- Initializes SQLite tables on startup.
- Enables CORS for local development.
- Exposes static video outputs at `/static/outputs`.
- Provides endpoints for topographic analysis, CCTV analysis, feedback submission,
  and unified area analysis.

### Data models (`backend/models.py`)

Pydantic models include:

- `Hotspot`: primary map point with severity, water level, risk score, and metadata.
- `FeedbackReport`: user-submitted report with optional reporter details.
- `CCTVFlowData`: flow direction/magnitude and optional video URL.
- `AreaAnalysisResponse`: consolidated response for the frontend.

### Unified analysis pipeline (`POST /api/analysis/area`)

1. Run `analyze_topographic_hotspots` to create risk-based hotspots.
2. Load stored hotspots from SQLite.
3. Merge nearby hotspots (within ~50m) into a single cluster.
4. If requested, run CCTV flow detection for nearby cameras.
5. Pull feedback reports and apply score boosts.
6. Persist updated hotspots to SQLite for faster future loading.

This endpoint is the primary source of truth for the frontend.

### Hotspot scoring logic

- Each hotspot has a risk score mapped to severity:
  - >= 80 -> critical
  - >= 60 -> high
  - >= 35 -> medium
  - else -> low
- CCTV flow vectors can boost hotspot risk in their direction of influence.
- Feedback reports within a radius also boost risk and report count.
- Medium/high/critical feedback can create new hotspots if no nearby hotspot exists.

### Feedback and persistence (`backend/storage.py` + `services/feedback.py`)

- Feedback is written to SQLite and appended to `backend/data/reports.csv`.
- Hotspots are stored in SQLite (`backend/data/water_watcher.db`).
- Reports from the CSV are shown on the `/reports` page.

### CCTV flow analysis (`backend/services/cctv.py`)

Flow detection steps:

1. Load camera metadata from `backend/data/cameras.json`.
2. Filter cameras within the requested radius.
3. For each camera:
   - Compute optical flow between frames (Farneback method).
   - Estimate average flow direction and magnitude.
   - Generate an annotated output video (optional).
4. Cache results for 20 minutes to avoid reprocessing.
5. Serve output videos from `/static/outputs`.

Notes:

- `ffmpeg` is optional and used to convert videos for broader browser support.
- `BACKEND_BASE_URL` sets the public URL for video playback.

### Topographic analysis (`backend/services/topographic.py`)

Topographic risk detection steps:

1. Download elevation tiles (SRTM3) for the area.
2. Compute terrain indices:
   - TWI (Topographic Wetness Index)
   - Depression depth
   - Flatness
3. Combine these into a composite risk score (0-100).
4. Fetch OSM roads from Overpass and sample risk along road points.
5. Cluster risk points with DBSCAN to generate hotspots.
6. If clustering yields no hotspots, fall back to top-risk points.

This pipeline requires network access to Overpass and elevation sources.

## API reference (backend)

Base URL: `http://localhost:8000`

### POST /api/analysis/area

Returns unified hotspots, CCTV flow vectors, and feedback reports.

Body:
```
{
  "centerLat": 28.6139,
  "centerLng": 77.2090,
  "radiusKm": 1.5,
  "includeCCTV": true
}
```

### POST /api/topographic/hotspots

Returns topographic hotspots only.

### POST /api/cctv/flow

Returns CCTV flow vectors for cameras near a point.

### POST /api/feedback/submit

Submits a user report and returns a hotspot update.

### GET /api/feedback/reports

Returns feedback reports near a point (radius query param).

### GET /api/feedback/all

Returns all feedback reports from CSV.

### GET /api/hotspots/stored

Returns hotspots stored in SQLite.

## Configuration and data files

- `backend/data/cameras.json`: CCTV camera locations and video file paths.
- `backend/data/outputs/`: generated flow visualization videos.
- `backend/data/reports.csv`: append-only report log.
- `backend/data/water_watcher.db`: SQLite persistence for hotspots + feedback.
- `VITE_API_BASE_URL`: frontend API URL.
- `BACKEND_BASE_URL`: backend public URL for video streaming.

## Troubleshooting

- Map not loading: verify Google Maps API key and enabled APIs.
- No hotspots returned: backend not running or `/api/analysis/area` failing.
- CCTV videos not playing: check `BACKEND_BASE_URL` and `ffmpeg` availability.
- Topographic analysis slow or failing: ensure network access for Overpass and SRTM.
- Cameras not detected: update `backend/data/cameras.json` paths.

## Known limitations

- SQLite/CSV storage is local and not multi-user safe.
- CCTV analysis is CPU intensive and runs synchronously.
- Topographic analysis depends on external services and may be rate-limited.

## Suggested next improvements

- Background task queue for CCTV and topographic jobs.
- Persistent storage using Postgres + object storage for videos.
- Rate limiting and API key protection for production deployments.
