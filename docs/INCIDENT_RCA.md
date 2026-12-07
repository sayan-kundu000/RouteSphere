# Incident Simulation & Root Cause Analysis (Assessment 15 & Capstone Challenge)

## Incident 1: Late / Out-of-Order GPS Telemetry Overwriting Live Truck Position
- **Symptom**: Customer tracker jumped backwards by 30 km while truck was approaching Philadelphia.
- **Root Cause**: Naive ingestion overwrote `latest_position` in arrival order instead of `event_timestamp` order.
- **Fix Implemented**: `resolveGpsEvent` (`src/lib/gps-engine.ts` and `services/tracking/app/gps_processor.py`) compares incoming `event_timestamp` against `currentLatest.eventTimestamp`. Late events still append to `gps_events` with `applied_as_latest = false` while `latest_position` stays locked on the newest chronological ping.
- **Regression Tests**: `tests/domain.test.ts` and `services/tracking/tests/test_tracking.py` (`test_capstone_out_of_order_duplicate_and_impossible_gps`).

## Incident 2: Impossible Coordinate Spike / Teleportation Jump
- **Symptom**: Faulty cellular packet reported Paris (`48.85, 2.35`) 60 seconds after Newark (`40.30, -74.70`).
- **Root Cause**: Missing kinematic speed-plausibility check between consecutive chronological fixes.
- **Fix Implemented**: Haversine distance divided by time delta exceeding `180 km/h` (or invalid lat/lng bounds) is quarantined (`422`) with `quarantined = true` and `anomaly_reason` preserved for diagnostics.

## Incident 3: Route Calculation Capacity Overflow & Delivery Window Miss
- **Symptom**: Dispatcher tried assigning 950 kg across stops onto a 600 kg cargo van.
- **Fix Implemented**: Route optimizer checks cumulative `demand_kg > vehicle_capacity_kg` and checks `eta_hour <= window_end_hour`, setting `feasible = false` with explicit human-readable violation strings.

## Incident 4: Downstream Notification Webhook Outage & Queue Backlog
- **Symptom**: Third-party partner webhook returned HTTP `503`.
- **Fix Implemented**: `sendNotificationWithRetry` attempts 3 retries before routing failed deliveries to `DEAD_LETTER` state (`notifications` / `deadLetterQueue`), enabling operators to replay safely once upstream recovers via `POST /api/notifications` (`action: RETRY_DLQ`).
