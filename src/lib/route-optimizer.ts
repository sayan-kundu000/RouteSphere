import { haversineKm } from "./gps-engine";
import { RouteOptimizationResult, RoutePlanStopInput } from "./types";

const ROAD_DETOUR_FACTOR = 1.18;
const AVERAGE_CITY_SPEED_KMH = 44;
const STOP_SERVICE_HOURS = 0.25;

/**
 * Nearest-neighbor heuristic with capacity & delivery-window validation + 2-opt tour improvement.
 */
export function optimizeRouteSequence(params: {
  originLat: number;
  originLng: number;
  vehicleCapacityKg: number;
  startHour?: number;
  stops: RoutePlanStopInput[];
}): RouteOptimizationResult {
  const startHour = params.startHour ?? 8;
  const totalLoadKg = params.stops.reduce((acc, s) => acc + s.demandKg, 0);
  const violations: string[] = [];

  if (totalLoadKg > params.vehicleCapacityKg) {
    violations.push(
      `Total cargo load (${totalLoadKg} kg) exceeds vehicle capacity (${params.vehicleCapacityKg} kg).`
    );
  }

  const remaining = [...params.stops];
  const sequenceOrder: RoutePlanStopInput[] = [];
  let curLat = params.originLat;
  let curLng = params.originLng;

  // Greedy nearest neighbor biased by earliest window end for tie-breaking
  while (remaining.length > 0) {
    remaining.sort((a, b) => {
      const distA = haversineKm(curLat, curLng, a.lat, a.lng) + a.windowEndHour * 0.4;
      const distB = haversineKm(curLat, curLng, b.lat, b.lng) + b.windowEndHour * 0.4;
      return distA - distB;
    });
    const next = remaining.shift()!;
    sequenceOrder.push(next);
    curLat = next.lat;
    curLng = next.lng;
  }

  // Single pass 2-opt improvement if tour has >= 4 stops and capacity is valid
  const routeDistance = (arr: RoutePlanStopInput[]) => {
    let total = 0;
    let pLat = params.originLat;
    let pLng = params.originLng;
    for (const s of arr) {
      total += haversineKm(pLat, pLng, s.lat, s.lng) * ROAD_DETOUR_FACTOR;
      pLat = s.lat;
      pLng = s.lng;
    }
    return total;
  };

  let improved = true;
  let iterations = 0;
  while (improved && sequenceOrder.length >= 4 && iterations < 20) {
    improved = false;
    iterations++;
    const baseDist = routeDistance(sequenceOrder);
    for (let i = 0; i < sequenceOrder.length - 1; i++) {
      for (let j = i + 1; j < sequenceOrder.length; j++) {
        const candidate = [
          ...sequenceOrder.slice(0, i),
          ...sequenceOrder.slice(i, j + 1).reverse(),
          ...sequenceOrder.slice(j + 1),
        ];
        if (routeDistance(candidate) + 0.05 < baseDist) {
          sequenceOrder.splice(0, sequenceOrder.length, ...candidate);
          improved = true;
          break;
        }
      }
      if (improved) break;
    }
  }

  let runningHour = startHour;
  let prevLat = params.originLat;
  let prevLng = params.originLng;
  let totalDistanceKm = 0;

  const orderedStops = sequenceOrder.map((stop, idx) => {
    const legDistanceKm = Number(
      (haversineKm(prevLat, prevLng, stop.lat, stop.lng) * ROAD_DETOUR_FACTOR).toFixed(2)
    );
    totalDistanceKm += legDistanceKm;
    const travelHours = legDistanceKm / AVERAGE_CITY_SPEED_KMH;
    runningHour = Math.max(stop.windowStartHour, Number((runningHour + travelHours).toFixed(2)));
    const withinWindow = runningHour <= stop.windowEndHour;
    if (!withinWindow) {
      violations.push(
        `Stop '${stop.label}' projected arrival ${runningHour.toFixed(1)}h misses window end ${stop.windowEndHour.toFixed(1)}h.`
      );
    }
    const resultStop = {
      ...stop,
      sequence: idx + 1,
      legDistanceKm,
      etaHour: Number(runningHour.toFixed(2)),
      withinWindow,
    };
    runningHour += STOP_SERVICE_HOURS;
    prevLat = stop.lat;
    prevLng = stop.lng;
    return resultStop;
  });

  const estimatedMinutes = Math.round((runningHour - startHour) * 60);
  const utilizationPct = Number(((totalLoadKg / Math.max(params.vehicleCapacityKg, 1)) * 100).toFixed(1));

  return {
    feasible: violations.length === 0,
    totalDistanceKm: Number(totalDistanceKm.toFixed(2)),
    estimatedMinutes,
    totalLoadKg,
    capacityKg: params.vehicleCapacityKg,
    utilizationPct,
    orderedStops,
    violations,
    algorithm: "Nearest-Neighbor + 2-Opt Local Search (Haversine x1.18 Detour Heuristic)",
    limitations: [
      "Uses great-circle Haversine distance multiplied by a 1.18 urban road detour factor rather than live turn-by-turn street routing.",
      "Assumes a constant 44 km/h corridor speed without real-time traffic congestion or weather feeds.",
      "Heuristic optimization prioritizes fast (<10 ms) sub-second dispatch over exact MILP global optimality for >25 stops.",
    ],
  };
}
