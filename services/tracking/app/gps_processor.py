import math
import uuid
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple
from .models import GpsEventIn, GpsRecord

EARTH_RADIUS_KM = 6371.0
MAX_GROUND_SPEED_KMH = 180.0


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return EARTH_RADIUS_KM * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


class TrackingStore:
    def __init__(self) -> None:
        self.history: Dict[str, List[GpsRecord]] = {}
        self.latest: Dict[str, GpsRecord] = {}

    def ingest(self, evt: GpsEventIn) -> Tuple[int, dict]:
        events = self.history.setdefault(evt.shipment_id, [])
        event_id = evt.event_id or f"gps-{uuid.uuid4().hex[:10]}"

        if evt.speed_kmh > MAX_GROUND_SPEED_KMH:
            rec = GpsRecord(
                event_id=event_id,
                shipment_id=evt.shipment_id,
                vehicle_id=evt.vehicle_id,
                lat=evt.lat,
                lng=evt.lng,
                speed_kmh=evt.speed_kmh,
                heading_deg=evt.heading_deg,
                event_timestamp=evt.event_timestamp,
                applied_as_latest=False,
                quarantined=True,
                anomaly_reason=f"Reported speed {evt.speed_kmh} km/h exceeds ceiling {MAX_GROUND_SPEED_KMH} km/h.",
            )
            events.append(rec)
            return 422, {"accepted": False, "quarantined": True, "reason": rec.anomaly_reason}

        for existing in events:
            if existing.event_id == event_id or (
                existing.event_timestamp == evt.event_timestamp
                and abs(existing.lat - evt.lat) < 1e-6
                and abs(existing.lng - evt.lng) < 1e-6
            ):
                return 200, {
                    "accepted": True,
                    "duplicate": True,
                    "out_of_order": False,
                    "latest_position": self.latest.get(evt.shipment_id),
                }

        valid_sorted = sorted((e for e in events if not e.quarantined), key=lambda e: e.event_timestamp)
        prev = next((e for e in reversed(valid_sorted) if e.event_timestamp < evt.event_timestamp), None)
        if prev is not None:
            dt_hours = max((evt.event_timestamp - prev.event_timestamp).total_seconds() / 3600.0, 1.0 / 3600.0)
            dist_km = haversine_km(prev.lat, prev.lng, evt.lat, evt.lng)
            implied_speed = dist_km / dt_hours
            if dist_km > 1.0 and implied_speed > MAX_GROUND_SPEED_KMH:
                rec = GpsRecord(
                    event_id=event_id,
                    shipment_id=evt.shipment_id,
                    vehicle_id=evt.vehicle_id,
                    lat=evt.lat,
                    lng=evt.lng,
                    speed_kmh=evt.speed_kmh,
                    heading_deg=evt.heading_deg,
                    event_timestamp=evt.event_timestamp,
                    applied_as_latest=False,
                    quarantined=True,
                    anomaly_reason=f"Impossible jump: implied speed {implied_speed:.1f} km/h over {dist_km:.1f} km.",
                )
                events.append(rec)
                return 422, {"accepted": False, "quarantined": True, "reason": rec.anomaly_reason}

        current_latest: Optional[GpsRecord] = self.latest.get(evt.shipment_id)
        out_of_order = current_latest is not None and evt.event_timestamp < current_latest.event_timestamp

        rec = GpsRecord(
            event_id=event_id,
            shipment_id=evt.shipment_id,
            vehicle_id=evt.vehicle_id,
            lat=evt.lat,
            lng=evt.lng,
            speed_kmh=evt.speed_kmh,
            heading_deg=evt.heading_deg,
            event_timestamp=evt.event_timestamp,
            applied_as_latest=not out_of_order,
            quarantined=False,
        )
        events.append(rec)
        if not out_of_order:
            self.latest[evt.shipment_id] = rec

        return 200, {
            "accepted": True,
            "duplicate": False,
            "out_of_order": out_of_order,
            "history_count": len(events),
            "latest_position": self.latest.get(evt.shipment_id),
        }

    def estimate_eta(self, shipment_id: str, dest_lat: float, dest_lng: float) -> dict:
        latest = self.latest.get(shipment_id)
        from_lat = latest.lat if latest else 40.7128
        from_lng = latest.lng if latest else -74.0060
        speed = max(latest.speed_kmh if latest else 50.0, 18.0)
        remaining_km = round(haversine_km(from_lat, from_lng, dest_lat, dest_lng) * 1.18, 2)
        eta_minutes = max(5, round((remaining_km / speed) * 60))
        eta_iso = (datetime.now(timezone.utc) + timedelta(minutes=eta_minutes)).isoformat()
        return {"shipment_id": shipment_id, "remaining_km": remaining_km, "eta_minutes": eta_minutes, "eta_iso": eta_iso}

    def fleet_summary(self) -> dict:
        total_events = sum(len(v) for v in self.history.values())
        quarantined = sum(1 for v in self.history.values() for e in v if e.quarantined)
        return {
            "tracked_shipments": len(self.latest),
            "total_gps_events": total_events,
            "quarantined_events": quarantined,
        }
