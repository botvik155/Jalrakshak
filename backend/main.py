from datetime import datetime
import math
from typing import List, Dict, Tuple

from fastapi import FastAPI, HTTPException, Query
from fastapi.staticfiles import StaticFiles
from pathlib import Path
from fastapi.middleware.cors import CORSMiddleware

from models import AreaRequest, Hotspot, CCTVFlowData, FeedbackReport, AreaAnalysisResponse
from services.topographic import analyze_topographic_hotspots
from services.cctv import analyze_cctv_flows
from services.feedback import submit_feedback, get_feedback_nearby, get_all_feedback_from_csv
from storage import init_db, fetch_hotspots_nearby, upsert_hotspot

app = FastAPI(title="Water Watcher API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def _startup():
    init_db()

BASE_DIR = Path(__file__).resolve().parent
OUTPUTS_DIR = BASE_DIR / "data" / "outputs"
OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/static/outputs", StaticFiles(directory=str(OUTPUTS_DIR)), name="outputs")


def _haversine_m(lat1, lon1, lat2, lon2) -> float:
    import numpy as np

    r = 6371000
    phi1 = np.radians(lat1)
    phi2 = np.radians(lat2)
    dphi = np.radians(lat2 - lat1)
    dlambda = np.radians(lon2 - lon1)
    a = np.sin(dphi / 2) ** 2 + np.cos(phi1) * np.cos(phi2) * np.sin(dlambda / 2) ** 2
    return float(2 * r * np.arctan2(np.sqrt(a), np.sqrt(1 - a)))


def _severity_from_score(score: float) -> str:
    if score >= 80:
        return "critical"
    if score >= 60:
        return "high"
    if score >= 35:
        return "medium"
    return "low"


def _water_level_from_score(score: float) -> float:
    return round(10 + (score / 100) * 60, 1)


def _baseline_risk(hotspot: Hotspot) -> float:
    if hotspot.riskScore is not None:
        try:
            if hotspot.riskScore == hotspot.riskScore:
                return float(hotspot.riskScore)
        except Exception:
            pass
    return {
        "low": 20,
        "medium": 45,
        "high": 70,
        "critical": 90,
    }[hotspot.severity]


FLOW_ARC_HALF_ANGLE_DEG = 45
FLOW_RADIUS_SCALE_M = 30.0
FLOW_RADIUS_MIN_M = 300.0
FEEDBACK_RADIUS_M = 100.0


def _bearing_deg(lat1, lon1, lat2, lon2) -> float:
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dlon = math.radians(lon2 - lon1)
    y = math.sin(dlon) * math.cos(phi2)
    x = math.cos(phi1) * math.sin(phi2) - math.sin(phi1) * math.cos(phi2) * math.cos(dlon)
    bearing = (math.degrees(math.atan2(y, x)) + 360) % 360
    return bearing


def _angle_diff_deg(a, b) -> float:
    diff = abs(a - b) % 360
    return diff if diff <= 180 else 360 - diff


def _merge_hotspots(hotspots: List[Hotspot], merge_distance_m: float = 50) -> List[Hotspot]:
    merged: List[Hotspot] = []
    used = set()
    for i, h in enumerate(hotspots):
        if i in used:
            continue
        cluster = [h]
        for j in range(i + 1, len(hotspots)):
            if j in used:
                continue
            if _haversine_m(h.latitude, h.longitude, hotspots[j].latitude, hotspots[j].longitude) <= merge_distance_m:
                cluster.append(hotspots[j])
                used.add(j)
        if len(cluster) == 1:
            merged.append(h)
        else:
            avg_lat = sum(x.latitude for x in cluster) / len(cluster)
            avg_lng = sum(x.longitude for x in cluster) / len(cluster)
            max_score = max(x.riskScore or 0 for x in cluster)
            max_water = max(x.waterLevel for x in cluster)
            total_reports = sum(x.reportCount for x in cluster)
            merged.append(
                Hotspot(
                    id=cluster[0].id,
                    latitude=avg_lat,
                    longitude=avg_lng,
                    severity=_severity_from_score(max_score),
                    waterLevel=max_water,
                    reportedAt=cluster[0].reportedAt,
                    reportCount=total_reports,
                    source="combined",
                    riskScore=max_score,
                )
            )
    return merged


def apply_flow_and_feedback(
    hotspots: List[Hotspot],
    flows: List[CCTVFlowData],
    feedbacks: List[FeedbackReport],
    influence_radius_m: float = FEEDBACK_RADIUS_M
) -> Tuple[List[Hotspot], List[Hotspot]]:
    updated: List[Hotspot] = []
    created_from_feedback: List[Hotspot] = []

    feedback_applied: Dict[str, bool] = {}
    for report in feedbacks:
        feedback_applied[report.id or f"{report.latitude}:{report.longitude}:{report.timestamp}"] = False

    for hotspot in hotspots:
        score = _baseline_risk(hotspot)
        report_count = hotspot.reportCount
        in_flow_arc = False

        for flow in flows:
            distance = _haversine_m(hotspot.latitude, hotspot.longitude, flow.latitude, flow.longitude)
            flow_radius = max(FLOW_RADIUS_MIN_M, flow.magnitude * FLOW_RADIUS_SCALE_M)
            if distance > flow_radius:
                continue
            bearing_to_hotspot = _bearing_deg(flow.latitude, flow.longitude, hotspot.latitude, hotspot.longitude)
            if _angle_diff_deg(flow.direction, bearing_to_hotspot) <= FLOW_ARC_HALF_ANGLE_DEG:
                in_flow_arc = True
                proximity = max(0.0, 1.0 - (distance / flow_radius))
                score += min(40, flow.magnitude * 0.4) * max(0.5, proximity)

        for report in feedbacks:
            if _haversine_m(hotspot.latitude, hotspot.longitude, report.latitude, report.longitude) <= influence_radius_m:
                if report.severity == "critical":
                    score += 30
                elif report.severity == "high":
                    score += 20
                elif report.severity == "medium":
                    score += 10
                else:
                    score += 5
                report_count += 1
                key = report.id or f"{report.latitude}:{report.longitude}:{report.timestamp}"
                feedback_applied[key] = True

        if in_flow_arc and score < 35:
            score = 35
        score = min(score, 100)
        if score != score:  # NaN guard
            score = 0
        base_data = hotspot.model_dump(
            exclude={"riskScore", "severity", "waterLevel", "reportCount", "reportedAt", "source"}
        )
        updated.append(
            Hotspot(
                **base_data,
                riskScore=score,
                severity=_severity_from_score(score),
                waterLevel=_water_level_from_score(score),
                reportCount=report_count,
                reportedAt=hotspot.reportedAt or datetime.utcnow().isoformat(),
                source=hotspot.source or "combined",
            )
        )

    # Create new hotspots for feedback with no nearby hotspot (medium+ only)
    now = datetime.utcnow().isoformat()
    for report in feedbacks:
        key = report.id or f"{report.latitude}:{report.longitude}:{report.timestamp}"
        if feedback_applied.get(key):
            continue
        if report.severity in {"medium", "high", "critical"}:
            base_score = {
                "medium": 45,
                "high": 70,
                "critical": 90,
            }[report.severity]
            updated.append(
                Hotspot(
                    id=f"user-{report.id or report.timestamp}",
                    latitude=report.latitude,
                    longitude=report.longitude,
                    severity=_severity_from_score(base_score),
                    waterLevel=_water_level_from_score(base_score),
                    reportedAt=report.timestamp or now,
                    reportCount=1,
                    source="user",
                    riskScore=base_score,
                    address=report.userLocation,
                )
            )
            created_from_feedback.append(updated[-1])

    return updated, created_from_feedback


@app.post("/api/topographic/hotspots", response_model=List[Hotspot])
def topographic_hotspots(request: AreaRequest):
    return analyze_topographic_hotspots(
        request.centerLat, request.centerLng, request.radiusKm
    )


@app.post("/api/cctv/flow", response_model=List[CCTVFlowData])
def cctv_flows(request: AreaRequest):
    cameras_path = "data/cameras.json"
    return analyze_cctv_flows(
        request.centerLat, request.centerLng, request.radiusKm, cameras_path
    )


@app.post("/api/feedback/submit")
def feedback_submit(report: FeedbackReport):
    hotspot = submit_feedback(report)
    return {"success": True, "hotspot": hotspot}


@app.get("/api/feedback/reports", response_model=List[FeedbackReport])
def feedback_reports(
    centerLat: float = Query(...),
    centerLng: float = Query(...),
    radiusKm: float = Query(5.0),
):
    return get_feedback_nearby(centerLat, centerLng, radiusKm)


@app.get("/api/feedback/all", response_model=List[FeedbackReport])
def all_feedback_reports():
    return get_all_feedback_from_csv()


@app.get("/api/hotspots/stored", response_model=List[Hotspot])
def stored_hotspots(
    centerLat: float = Query(...),
    centerLng: float = Query(...),
    radiusKm: float = Query(5.0),
):
    return fetch_hotspots_nearby(centerLat, centerLng, radiusKm)


@app.post("/api/analysis/area", response_model=AreaAnalysisResponse)
def analyze_area(request: AreaRequest):
    try:
        hotspots = analyze_topographic_hotspots(
            request.centerLat, request.centerLng, request.radiusKm
        )
        stored_hotspots = fetch_hotspots_nearby(
            request.centerLat, request.centerLng, request.radiusKm
        )
        combined_hotspots = _merge_hotspots(hotspots + stored_hotspots)
        flows: List[CCTVFlowData] = []
        if request.includeCCTV:
            flows = analyze_cctv_flows(
                request.centerLat, request.centerLng, request.radiusKm, "data/cameras.json"
            )
        feedbacks = get_feedback_nearby(
            request.centerLat, request.centerLng, request.radiusKm
        )
        boosted, created = apply_flow_and_feedback(combined_hotspots, flows, feedbacks)
        # Persist all boosted hotspots to DB so revisits load immediately
        for hotspot in boosted:
            upsert_hotspot(hotspot)
        return AreaAnalysisResponse(
            hotspots=boosted,
            cctvFlows=flows,
            feedbackReports=feedbacks,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
