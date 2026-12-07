import { GpsPosition } from "./types";

const EARTH_RADIUS_KM = 6371;
const MAX_FLEET_SPEED_KMH = 180;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface IngestGpsInput {
  eventId?: string;
  lat: number;
  lng: number;
  speedKmh: number;
  headingDeg?: number;
  eventTimestamp: string;
  source?: "SIMULATED" | "DEVICE" | "WEBHOOK";
}

export interface GpsResolutionOutcome {
  accepted: boolean;
  duplicate: boolean;
  outOfOrder: boolean;
  quarantined: boolean;
  reason: string;
  position?: GpsPosition;
  nextLatest?: GpsPosition | null;
}

/**
 * Resolves incoming GPS updates against append-only chronological event history.
 * - Rejects out-of-range coordinates (|lat| > 90 or |lng| > 180)
 * - Detects duplicates by eventId or exact (timestamp, lat, lng)
 * - Quarantines impossible ground-fleet jumps (> 180 km/h) without poisoning latestPosition
 * - Preserves out-of-order late updates in event history while keeping latestPosition on newest timestamp
 */
export function resolveGpsEvent(
  history: GpsPosition[],
  currentLatest: GpsPosition | null,
  input: IngestGpsInput
): GpsResolutionOutcome {
  if (
    !Number.isFinite(input.lat) ||
    !Number.isFinite(input.lng) ||
    input.lat < -90 ||
    input.lat > 90 ||
    input.lng < -180 ||
    input.lng > 180
  ) {
    return {
      accepted: false,
      duplicate: false,
      outOfOrder: false,
      quarantined: true,
      reason: "Coordinate bounds invalid: latitude must be [-90, 90] and longitude [-180, 180].",
    };
  }

  if (input.speedKmh < 0 || input.speedKmh > MAX_FLEET_SPEED_KMH) {
    const qPos: GpsPosition = {
      eventId: input.eventId || `gps-${Date.now()}`,
      lat: input.lat,
      lng: input.lng,
      speedKmh: input.speedKmh,
      headingDeg: input.headingDeg ?? 0,
      eventTimestamp: input.eventTimestamp,
      receivedAt: new Date().toISOString(),
      source: input.source ?? "SIMULATED",
      appliedAsLatest: false,
      quarantined: true,
      anomalyReason: `Reported speed ${input.speedKmh} km/h exceeds ground fleet ceiling (${MAX_FLEET_SPEED_KMH} km/h).`,
    };
    return {
      accepted: false,
      duplicate: false,
      outOfOrder: false,
      quarantined: true,
      reason: qPos.anomalyReason!,
      position: qPos,
      nextLatest: currentLatest,
    };
  }

  const eventMs = Date.parse(input.eventTimestamp);
  if (Number.isNaN(eventMs)) {
    return {
      accepted: false,
      duplicate: false,
      outOfOrder: false,
      quarantined: true,
      reason: "Invalid ISO-8601 eventTimestamp.",
    };
  }

  const isDuplicate = history.some(
    (e) =>
      (input.eventId && e.eventId === input.eventId) ||
      (e.eventTimestamp === input.eventTimestamp &&
        Math.abs(e.lat - input.lat) < 1e-6 &&
        Math.abs(e.lng - input.lng) < 1e-6)
  );
  if (isDuplicate) {
    return {
      accepted: true,
      duplicate: true,
      outOfOrder: false,
      quarantined: false,
      reason: "Duplicate GPS event ignored idempotently.",
      nextLatest: currentLatest,
    };
  }

  const validHistory = history
    .filter((e) => !e.quarantined)
    .sort((a, b) => Date.parse(a.eventTimestamp) - Date.parse(b.eventTimestamp));

  const prev = [...validHistory].reverse().find((e) => Date.parse(e.eventTimestamp) < eventMs);
  if (prev) {
    const dtHours = Math.max((eventMs - Date.parse(prev.eventTimestamp)) / 3_600_000, 1 / 3600);
    const distKm = haversineKm(prev.lat, prev.lng, input.lat, input.lng);
    const impliedSpeed = distKm / dtHours;
    if (distKm > 1 && impliedSpeed > MAX_FLEET_SPEED_KMH) {
      const qPos: GpsPosition = {
        eventId: input.eventId || `gps-${Date.now()}-${history.length}`,
        lat: input.lat,
        lng: input.lng,
        speedKmh: input.speedKmh,
        headingDeg: input.headingDeg ?? 0,
        eventTimestamp: input.eventTimestamp,
        receivedAt: new Date().toISOString(),
        source: input.source ?? "SIMULATED",
        appliedAsLatest: false,
        quarantined: true,
        anomalyReason: `Teleportation anomaly: implied speed ${impliedSpeed.toFixed(1)} km/h over ${distKm.toFixed(1)} km.`,
      };
      return {
        accepted: false,
        duplicate: false,
        outOfOrder: false,
        quarantined: true,
        reason: qPos.anomalyReason!,
        position: qPos,
        nextLatest: currentLatest,
      };
    }
  }

  const latestMs = currentLatest ? Date.parse(currentLatest.eventTimestamp) : -Infinity;
  const outOfOrder = eventMs < latestMs;

  const pos: GpsPosition = {
    eventId: input.eventId || `gps-${Date.now()}-${history.length + 1}`,
    lat: input.lat,
    lng: input.lng,
    speedKmh: input.speedKmh,
    headingDeg: input.headingDeg ?? 0,
    eventTimestamp: input.eventTimestamp,
    receivedAt: new Date().toISOString(),
    source: input.source ?? "SIMULATED",
    appliedAsLatest: !outOfOrder,
    quarantined: false,
  };

  return {
    accepted: true,
    duplicate: false,
    outOfOrder,
    quarantined: false,
    reason: outOfOrder
      ? "Late/out-of-order GPS event appended to audit history; newest latestPosition preserved."
      : "GPS position accepted and projected as latestPosition.",
    position: pos,
    nextLatest: outOfOrder ? currentLatest : pos,
  };
}

export function estimateEtaIso(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  avgSpeedKmh = 52
): { remainingKm: number; etaMinutes: number; etaIso: string } {
  const remainingKm = Number((haversineKm(fromLat, fromLng, toLat, toLng) * 1.18).toFixed(2));
  const safeSpeed = Math.max(avgSpeedKmh, 18);
  const etaMinutes = Math.max(5, Math.round((remainingKm / safeSpeed) * 60));
  const etaIso = new Date(Date.now() + etaMinutes * 60_000).toISOString();
  return { remainingKm, etaMinutes, etaIso };
}
