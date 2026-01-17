from pydantic import BaseModel
from typing import Literal, Optional, List


Severity = Literal['low', 'medium', 'high', 'critical']


class AreaRequest(BaseModel):
    centerLat: float
    centerLng: float
    radiusKm: float = 1.5
    includeCCTV: bool = True


class Hotspot(BaseModel):
    id: str
    latitude: float
    longitude: float
    severity: Severity
    waterLevel: float
    reportedAt: str
    address: Optional[str] = None
    reportCount: int = 0
    source: Optional[Literal['topographic', 'cctv', 'user', 'combined']] = None
    elevation: Optional[float] = None
    slope: Optional[float] = None
    drainageCapacity: Optional[float] = None
    riskScore: Optional[float] = None


class FeedbackReport(BaseModel):
    id: Optional[str] = None
    latitude: float
    longitude: float
    description: str
    severity: Severity
    timestamp: str
    userLocation: Optional[str] = None
    reporterName: Optional[str] = None
    phoneNumber: Optional[str] = None


class CCTVFlowData(BaseModel):
    id: str
    latitude: float
    longitude: float
    cctvLocation: str
    direction: float
    magnitude: float
    timestamp: str
    confidence: Optional[float] = None
    videoUrl: Optional[str] = None


class AreaAnalysisResponse(BaseModel):
    hotspots: List[Hotspot]
    cctvFlows: List[CCTVFlowData]
    feedbackReports: List[FeedbackReport]
