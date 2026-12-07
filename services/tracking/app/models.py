from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class GpsEventIn(BaseModel):
    event_id: Optional[str] = None
    shipment_id: str = Field(..., min_length=2)
    vehicle_id: str = Field(..., min_length=2)
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    speed_kmh: float = Field(..., ge=0.0, le=400.0)
    heading_deg: float = Field(0.0, ge=0.0, le=360.0)
    event_timestamp: datetime
    source: Literal["SIMULATED", "DEVICE", "WEBHOOK"] = "SIMULATED"


class GpsRecord(BaseModel):
    event_id: str
    shipment_id: str
    vehicle_id: str
    lat: float
    lng: float
    speed_kmh: float
    heading_deg: float
    event_timestamp: datetime
    applied_as_latest: bool
    quarantined: bool
    anomaly_reason: Optional[str] = None


class RouteStopIn(BaseModel):
    id: str
    label: str
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    demand_kg: float = Field(..., ge=0.0)
    window_start_hour: float = Field(..., ge=0.0, le=24.0)
    window_end_hour: float = Field(..., ge=0.0, le=24.0)


class RouteOptimizeRequest(BaseModel):
    origin_lat: float = Field(..., ge=-90.0, le=90.0)
    origin_lng: float = Field(..., ge=-180.0, le=180.0)
    vehicle_capacity_kg: float = Field(..., gt=0.0)
    start_hour: float = Field(8.0, ge=0.0, le=23.0)
    stops: List[RouteStopIn] = Field(..., min_length=1, max_length=50)
