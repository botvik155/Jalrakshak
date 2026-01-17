# Water Watcher Backend

FastAPI wrapper around the topographic and CCTV analysis pipelines.

## Setup

```bash
cd /home/satvik/water-watcher/backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## Run

```bash
uvicorn backend.main:app --reload --port 8000
```

## Camera data

Copy the example file and update your camera metadata:

```bash
cp data/cameras.example.json data/cameras.json
```

Each camera entry needs:
`camera_id`, `latitude`, `longitude`, `heading`, `video_path`.

## API

- `POST /api/topographic/hotspots`
- `POST /api/cctv/flow`
- `POST /api/analysis/area`
- `POST /api/feedback/submit`
- `GET /api/feedback/reports`
