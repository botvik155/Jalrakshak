# JalRakshak (Water Watcher)

JalRakshak is a real-time waterlogging monitoring and reporting system. It merges
topographic risk analysis, CCTV flow detection, and crowd-sourced reports into a
single map-based UI for situational awareness during heavy rainfall and flooding.

## Key features

- Interactive hotspot map with severity-based markers
- CCTV optical-flow analysis with direction and magnitude vectors
- Crowd-sourced reporting with live hotspot updates
- Search and deep-linking to specific hotspots or reports
- Glassmorphism UI with dark/light modes

## Tech stack

Frontend:
- React + Vite + TypeScript
- Tailwind CSS + shadcn/ui
- Google Maps JavaScript API

Backend:
- FastAPI (Python)
- OpenCV + NumPy (flow analysis)
- SQLite + CSV (local persistence)

## Prerequisites

- Node.js 18+
- Python 3.10+
- Google Maps API key with:
  - Maps JavaScript API
  - Geocoding API
  - Places API (recommended)
- Optional: `ffmpeg` (for H.264 conversion of flow videos)

## Configuration

### Environment variables

Copy `ENV.example` to `.env` in the project root and adjust as needed:

```
VITE_API_BASE_URL=http://localhost:8000
BACKEND_BASE_URL=http://localhost:8000
```

### CCTV camera file paths

Update `backend/data/cameras.json` to point to local video files. By default the file
uses relative paths like `video_1.mp4`, which are resolved from the repo root.

## Run the backend (FastAPI)

```
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Backend starts on `http://localhost:8000`.

## Run the frontend (Vite)

```
npm install
npm run dev
```

Frontend starts on `http://localhost:5173` (or the port shown in the terminal).

## Build for production

```
npm run build
npm run preview
```

## Publish to GitHub

1. Ensure `ENV.example` is present and `.env` is not committed.
2. Initialize git if needed: `git init`
3. Add files and commit:
   - `git add .`
   - `git commit -m "Initial commit"`
4. Create a GitHub repo and push:
   - `git remote add origin <your-repo-url>`
   - `git push -u origin main`

Anyone can then clone and run the steps in this README.

## Usage

1. Open the app and enter your Google Maps API key when prompted.
2. Search for an area to load hotspots.
3. Click markers or sidebar cards for detailed info.
4. Use the floating plus button to submit a waterlogging report.
5. Open "View Reports" to browse all submitted reports.

## Documentation

See `DOCUMENTATION.md` for a full architecture and code walkthrough.

## License

MIT (if not otherwise noted).
