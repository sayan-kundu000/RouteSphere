from fastapi import FastAPI, Query
from fastapi.responses import JSONResponse
from .gps_processor import TrackingStore
from .models import GpsEventIn, RouteOptimizeRequest
from .optimizer import optimize_route

app = FastAPI(title="RouteSphere Tracking & Route Optimization Service", version="1.0.0")
store = TrackingStore()


@app.get("/health")
def health():
    return {"status": "ok", "service": "routesphere-tracking-fastapi"}


@app.get("/ready")
def ready():
    return {"ready": True}


@app.post("/gps/events")
def ingest_gps(payload: GpsEventIn):
    status_code, body = store.ingest(payload)
    return JSONResponse(status_code=status_code, content=body if status_code == 422 else _serialize(body))


@app.get("/gps/latest/{shipment_id}")
def get_latest(shipment_id: str):
    pos = store.latest.get(shipment_id)
    if not pos:
        return JSONResponse(status_code=404, content={"error": "No valid GPS position recorded."})
    return {"latest_position": pos.model_dump(mode="json"), "history_count": len(store.history.get(shipment_id, []))}


@app.get("/eta/{shipment_id}")
def get_eta(shipment_id: str, dest_lat: float = Query(..., ge=-90, le=90), dest_lng: float = Query(..., ge=-180, le=180)):
    return store.estimate_eta(shipment_id, dest_lat, dest_lng)


@app.get("/fleet/report")
def fleet_report():
    return store.fleet_summary()


@app.post("/routes/optimize")
def optimize(payload: RouteOptimizeRequest):
    return optimize_route(payload)


def _serialize(body: dict) -> dict:
    out = dict(body)
    if out.get("latest_position") is not None:
        out["latest_position"] = out["latest_position"].model_dump(mode="json")
    return out
