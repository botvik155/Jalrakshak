from models import FeedbackReport, Hotspot
import csv
from pathlib import Path
from typing import List

REPORTS_CSV_PATH = Path(__file__).resolve().parent.parent / "data" / "reports.csv"
from storage import (
    insert_feedback,
    fetch_feedback_nearby as _fetch_feedback_nearby,
    update_hotspot_from_feedback,
    upsert_hotspot,
)


def submit_feedback(report: FeedbackReport) -> Hotspot:
    report_id = insert_feedback(report)

    # Append to CSV
    REPORTS_CSV_PATH.parent.mkdir(parents=True, exist_ok=True)
    file_exists = REPORTS_CSV_PATH.exists()
    
    with open(REPORTS_CSV_PATH, mode="a", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        if not file_exists:
            writer.writerow(["id", "latitude", "longitude", "description", "severity", "timestamp", "userLocation", "reporterName", "phoneNumber"])
        
        writer.writerow([
            report_id,
            report.latitude,
            report.longitude,
            report.description,
            report.severity,
            report.timestamp,
            report.userLocation,
            report.reporterName,
            report.phoneNumber
        ])

    boost = {
        "critical": 30,
        "high": 20,
        "medium": 10,
        "low": 5,
    }[report.severity]

    updated = update_hotspot_from_feedback(report, radius_m=100, score_boost=boost)
    if updated:
        return updated

    if report.severity in {"medium", "high", "critical"}:
        base_score = {"medium": 45, "high": 70, "critical": 90}[report.severity]
        new_hotspot = Hotspot(
            id=f"user-{report_id}",
            latitude=report.latitude,
            longitude=report.longitude,
            severity=report.severity,
            waterLevel=60 if report.severity == "critical" else 40 if report.severity == "high" else 25,
            reportedAt=report.timestamp,
            address=report.userLocation or "User Reported Location",
            reportCount=1,
            source="user",
            riskScore=base_score,
        )
        upsert_hotspot(new_hotspot)
        return new_hotspot

    # Low severity + no nearby hotspot -> return a non-persistent low marker
    return Hotspot(
        id=f"user-{report_id}",
        latitude=report.latitude,
        longitude=report.longitude,
        severity=report.severity,
        waterLevel=10,
        reportedAt=report.timestamp,
        address=report.userLocation or "User Reported Location",
        reportCount=1,
        source="user",
        riskScore=20,
    )


def get_feedback_nearby(center_lat: float, center_lng: float, radius_km: float):
    return _fetch_feedback_nearby(center_lat, center_lng, radius_km)


def get_all_feedback_from_csv() -> List[FeedbackReport]:
    if not REPORTS_CSV_PATH.exists():
        return []
    
    reports = []
    with open(REPORTS_CSV_PATH, mode="r", newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            reports.append(FeedbackReport(
                id=row["id"],
                latitude=float(row["latitude"]),
                longitude=float(row["longitude"]),
                description=row["description"],
                severity=row["severity"],
                timestamp=row["timestamp"],
                userLocation=row["userLocation"] if row["userLocation"] else None,
                reporterName=row.get("reporterName"),
                phoneNumber=row.get("phoneNumber")
            ))
    return reports
