from typing import List
from .gps_processor import haversine_km
from .models import RouteOptimizeRequest, RouteStopIn

DETOUR_FACTOR = 1.18
AVG_SPEED_KMH = 44.0
STOP_SERVICE_HOURS = 0.25


def optimize_route(req: RouteOptimizeRequest) -> dict:
    total_load = sum(s.demand_kg for s in req.stops)
    violations: List[str] = []
    if total_load > req.vehicle_capacity_kg:
        violations.append(
            f"Total cargo load ({total_load} kg) exceeds vehicle capacity ({req.vehicle_capacity_kg} kg)."
        )

    remaining = list(req.stops)
    ordered: List[RouteStopIn] = []
    cur_lat, cur_lng = req.origin_lat, req.origin_lng

    while remaining:
        remaining.sort(key=lambda s: haversine_km(cur_lat, cur_lng, s.lat, s.lng) + s.window_end_hour * 0.4)
        nxt = remaining.pop(0)
        ordered.append(nxt)
        cur_lat, cur_lng = nxt.lat, nxt.lng

    def tour_km(stops: List[RouteStopIn]) -> float:
        total = 0.0
        plat, plng = req.origin_lat, req.origin_lng
        for st in stops:
            total += haversine_km(plat, plng, st.lat, st.lng) * DETOUR_FACTOR
            plat, plng = st.lat, st.lng
        return total

    if len(ordered) >= 4:
        improved = True
        iters = 0
        while improved and iters < 20:
            improved = False
            iters += 1
            base = tour_km(ordered)
            for i in range(len(ordered) - 1):
                for j in range(i + 1, len(ordered)):
                    cand = ordered[:i] + list(reversed(ordered[i : j + 1])) + ordered[j + 1 :]
                    if tour_km(cand) + 0.05 < base:
                        ordered = cand
                        improved = True
                        break
                if improved:
                    break

    running_hour = req.start_hour
    plat, plng = req.origin_lat, req.origin_lng
    total_km = 0.0
    out_stops = []

    for idx, st in enumerate(ordered, start=1):
        leg_km = round(haversine_km(plat, plng, st.lat, st.lng) * DETOUR_FACTOR, 2)
        total_km += leg_km
        running_hour = max(st.window_start_hour, round(running_hour + leg_km / AVG_SPEED_KMH, 2))
        within_window = running_hour <= st.window_end_hour
        if not within_window:
            violations.append(
                f"Stop '{st.label}' projected arrival {running_hour:.1f}h misses window end {st.window_end_hour:.1f}h."
            )
        out_stops.append(
            {
                **st.model_dump(),
                "sequence": idx,
                "leg_distance_km": leg_km,
                "eta_hour": round(running_hour, 2),
                "within_window": within_window,
            }
        )
        running_hour += STOP_SERVICE_HOURS
        plat, plng = st.lat, st.lng

    return {
        "feasible": len(violations) == 0,
        "total_distance_km": round(total_km, 2),
        "estimated_minutes": round((running_hour - req.start_hour) * 60),
        "total_load_kg": total_load,
        "capacity_kg": req.vehicle_capacity_kg,
        "utilization_pct": round((total_load / req.vehicle_capacity_kg) * 100, 1),
        "ordered_stops": out_stops,
        "violations": violations,
        "algorithm": "Nearest-Neighbor + 2-Opt Local Search",
        "limitations": [
            "Uses Haversine x1.18 road detour estimate instead of live turn-by-turn street graph.",
            "Assumes constant 44 km/h urban speed without live congestion telemetry.",
        ],
    }
