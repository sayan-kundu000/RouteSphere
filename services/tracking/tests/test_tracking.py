from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from app.main import app, store

client = TestClient(app)


def test_health_and_route_optimization_constraints():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    ok_route = client.post(
        "/routes/optimize",
        json={
            "origin_lat": 40.7128,
            "origin_lng": -74.006,
            "vehicle_capacity_kg": 1500,
            "start_hour": 8.0,
            "stops": [
                {"id": "s1", "label": "Stop A", "lat": 40.70, "lng": -73.97, "demand_kg": 400, "window_start_hour": 8, "window_end_hour": 12},
                {"id": "s2", "label": "Stop B", "lat": 40.35, "lng": -74.66, "demand_kg": 500, "window_start_hour": 9, "window_end_hour": 14},
            ],
        },
    )
    assert ok_route.status_code == 200
    assert ok_route.json()["feasible"] is True

    overload = client.post(
        "/routes/optimize",
        json={
            "origin_lat": 40.7128,
            "origin_lng": -74.006,
            "vehicle_capacity_kg": 500,
            "stops": [
                {"id": "s1", "label": "Heavy Stop", "lat": 40.70, "lng": -73.97, "demand_kg": 800, "window_start_hour": 8, "window_end_hour": 12}
            ],
        },
    )
    assert overload.status_code == 200
    assert overload.json()["feasible"] is False
    assert "exceeds vehicle capacity" in overload.json()["violations"][0]


def test_capstone_out_of_order_duplicate_and_impossible_gps():
    store.history.clear()
    store.latest.clear()
    t_now = datetime(2026, 12, 7, 10, 0, tzinfo=timezone.utc)

    # 1. Newer GPS arrives first
    r1 = client.post(
        "/gps/events",
        json={
            "event_id": "evt-new",
            "shipment_id": "shp-cap-1",
            "vehicle_id": "veh-201",
            "lat": 40.3573,
            "lng": -74.6672,
            "speed_kmh": 60,
            "event_timestamp": t_now.isoformat(),
        },
    )
    assert r1.status_code == 200
    assert r1.json()["latest_position"]["event_id"] == "evt-new"

    # 2. Duplicate event ignored idempotently
    r_dup = client.post(
        "/gps/events",
        json={
            "event_id": "evt-new",
            "shipment_id": "shp-cap-1",
            "vehicle_id": "veh-201",
            "lat": 40.3573,
            "lng": -74.6672,
            "speed_kmh": 60,
            "event_timestamp": t_now.isoformat(),
        },
    )
    assert r_dup.status_code == 200
    assert r_dup.json()["duplicate"] is True

    # 3. Late out-of-order GPS arrives 20 mins older: stored in history, MUST NOT overwrite latest_position!
    r_late = client.post(
        "/gps/events",
        json={
            "event_id": "evt-late",
            "shipment_id": "shp-cap-1",
            "vehicle_id": "veh-201",
            "lat": 40.50,
            "lng": -74.40,
            "speed_kmh": 55,
            "event_timestamp": (t_now - timedelta(minutes=20)).isoformat(),
        },
    )
    assert r_late.status_code == 200
    assert r_late.json()["out_of_order"] is True
    assert r_late.json()["latest_position"]["event_id"] == "evt-new"
    assert r_late.json()["history_count"] == 2

    # 4. Impossible teleportation jump (Paris) 1 minute later -> quarantined 422!
    r_jump = client.post(
        "/gps/events",
        json={
            "event_id": "evt-jump",
            "shipment_id": "shp-cap-1",
            "vehicle_id": "veh-201",
            "lat": 48.8566,
            "lng": 2.3522,
            "speed_kmh": 65,
            "event_timestamp": (t_now + timedelta(minutes=1)).isoformat(),
        },
    )
    assert r_jump.status_code == 422
    assert r_jump.json()["quarantined"] is True

    eta = client.get("/eta/shp-cap-1?dest_lat=39.9526&dest_lng=-75.1652")
    assert eta.status_code == 200
    assert eta.json()["remaining_km"] > 0

    rep = client.get("/fleet/report")
    assert rep.status_code == 200
    assert rep.json()["quarantined_events"] == 1
