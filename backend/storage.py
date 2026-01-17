import os
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import List, Optional

from models import FeedbackReport, Hotspot

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "data" / "water_watcher.db"


def _ensure_schema(conn: sqlite3.Connection) -> None:
    cur = conn.cursor()
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS feedback_reports (
            id TEXT PRIMARY KEY,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            description TEXT,
            severity TEXT NOT NULL,
            timestamp TEXT NOT NULL,
            user_location TEXT
        );
        """
    )
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS hotspots (
            id TEXT PRIMARY KEY,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            severity TEXT NOT NULL,
            water_level REAL NOT NULL,
            reported_at TEXT NOT NULL,
            report_count INTEGER NOT NULL,
            source TEXT NOT NULL,
            risk_score REAL NOT NULL,
            address TEXT
        );
        """
    )
    conn.commit()


def _get_conn() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    _ensure_schema(conn)
    return conn


def init_db() -> None:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    _ensure_schema(conn)
    conn.close()


def insert_feedback(report: FeedbackReport) -> str:
    report_id = report.id or f"feedback-{int(datetime.utcnow().timestamp())}"
    conn = _get_conn()
    cur = conn.cursor()
    cur.execute(
        """
        INSERT OR REPLACE INTO feedback_reports
        (id, latitude, longitude, description, severity, timestamp, user_location)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            report_id,
            report.latitude,
            report.longitude,
            report.description,
            report.severity,
            report.timestamp,
            report.userLocation,
        ),
    )
    conn.commit()
    conn.close()
    return report_id


def _filter_by_radius(
    items: List[sqlite3.Row],
    center_lat: float,
    center_lng: float,
    radius_km: float,
) -> List[sqlite3.Row]:
    radius_deg = radius_km / 111.0
    filtered = []
    for row in items:
        if abs(row["latitude"] - center_lat) <= radius_deg and abs(row["longitude"] - center_lng) <= radius_deg:
            filtered.append(row)
    return filtered


def fetch_feedback_nearby(center_lat: float, center_lng: float, radius_km: float) -> List[FeedbackReport]:
    conn = _get_conn()
    cur = conn.cursor()
    cur.execute("SELECT * FROM feedback_reports")
    rows = cur.fetchall()
    conn.close()
    rows = _filter_by_radius(rows, center_lat, center_lng, radius_km)
    return [
        FeedbackReport(
            id=row["id"],
            latitude=row["latitude"],
            longitude=row["longitude"],
            description=row["description"],
            severity=row["severity"],
            timestamp=row["timestamp"],
            userLocation=row["user_location"],
        )
        for row in rows
    ]


def upsert_hotspot(hotspot: Hotspot) -> None:
    conn = _get_conn()
    cur = conn.cursor()
    cur.execute(
        """
        INSERT OR REPLACE INTO hotspots
        (id, latitude, longitude, severity, water_level, reported_at, report_count, source, risk_score, address)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            hotspot.id,
            hotspot.latitude,
            hotspot.longitude,
            hotspot.severity,
            hotspot.waterLevel,
            hotspot.reportedAt,
            hotspot.reportCount,
            hotspot.source or "user",
            hotspot.riskScore or 0,
            hotspot.address,
        ),
    )
    conn.commit()
    conn.close()


def fetch_hotspots_nearby(center_lat: float, center_lng: float, radius_km: float) -> List[Hotspot]:
    conn = _get_conn()
    cur = conn.cursor()
    cur.execute("SELECT * FROM hotspots")
    rows = cur.fetchall()
    conn.close()
    rows = _filter_by_radius(rows, center_lat, center_lng, radius_km)
    return [
        Hotspot(
            id=row["id"],
            latitude=row["latitude"],
            longitude=row["longitude"],
            severity=row["severity"],
            waterLevel=row["water_level"],
            reportedAt=row["reported_at"],
            address=row["address"],
            reportCount=row["report_count"],
            source=row["source"],
            riskScore=row["risk_score"],
        )
        for row in rows
    ]


def _haversine_m(lat1, lon1, lat2, lon2) -> float:
    import math

    r = 6371000
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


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


def update_hotspot_from_feedback(
    report: FeedbackReport,
    radius_m: float,
    score_boost: float,
) -> Hotspot | None:
    hotspots = fetch_hotspots_nearby(report.latitude, report.longitude, radius_m / 1000)
    if not hotspots:
        return None

    nearest = min(
        hotspots,
        key=lambda h: _haversine_m(report.latitude, report.longitude, h.latitude, h.longitude),
    )
    if _haversine_m(report.latitude, report.longitude, nearest.latitude, nearest.longitude) > radius_m:
        return None

    new_score = min(100, (nearest.riskScore or 0) + score_boost)
    updated = Hotspot(
        id=nearest.id,
        latitude=nearest.latitude,
        longitude=nearest.longitude,
        severity=_severity_from_score(new_score),
        waterLevel=_water_level_from_score(new_score),
        reportedAt=nearest.reportedAt,
        reportCount=nearest.reportCount + 1,
        source=nearest.source or "combined",
        riskScore=new_score,
        address=nearest.address,
    )
    upsert_hotspot(updated)
    return updated
