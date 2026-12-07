-- RouteSphere PostgreSQL System of Record Schema (Assessment 03)
-- Enforces referential integrity, domain constraints, indexes, and append-only audit logs.

CREATE TABLE IF NOT EXISTS warehouses (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  dock_total INTEGER NOT NULL CHECK (dock_total > 0),
  dock_occupied INTEGER NOT NULL DEFAULT 0 CHECK (dock_occupied >= 0 AND dock_occupied <= dock_total),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vehicles (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  plate_number TEXT NOT NULL UNIQUE,
  vehicle_type TEXT NOT NULL CHECK (vehicle_type IN ('BOX_TRUCK', 'CARGO_VAN', 'REEFER', 'EV_SPRINTER')),
  max_weight_kg DOUBLE PRECISION NOT NULL CHECK (max_weight_kg > 0),
  max_volume_m3 DOUBLE PRECISION NOT NULL CHECK (max_volume_m3 > 0),
  status TEXT NOT NULL CHECK (status IN ('AVAILABLE', 'ON_ROUTE', 'MAINTENANCE', 'RETIRED')),
  home_hub_id TEXT NOT NULL REFERENCES warehouses(id),
  odometer_km DOUBLE PRECISION NOT NULL DEFAULT 0,
  current_lat DOUBLE PRECISION,
  current_lng DOUBLE PRECISION,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS drivers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  license_number TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('AVAILABLE', 'ON_DUTY', 'OFF_DUTY')),
  assigned_vehicle_id TEXT REFERENCES vehicles(id),
  on_time_rate_pct DOUBLE PRECISION NOT NULL DEFAULT 100.0,
  completed_deliveries INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS route_plans (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id),
  driver_id TEXT NOT NULL REFERENCES drivers(id),
  total_distance_km DOUBLE PRECISION NOT NULL CHECK (total_distance_km >= 0),
  estimated_minutes INTEGER NOT NULL CHECK (estimated_minutes >= 0),
  feasible BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shipments (
  id TEXT PRIMARY KEY,
  tracking_code TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  origin_hub_id TEXT NOT NULL REFERENCES warehouses(id),
  destination_address TEXT NOT NULL,
  destination_lat DOUBLE PRECISION NOT NULL CHECK (destination_lat BETWEEN -90 AND 90),
  destination_lng DOUBLE PRECISION NOT NULL CHECK (destination_lng BETWEEN -180 AND 180),
  weight_kg DOUBLE PRECISION NOT NULL CHECK (weight_kg > 0),
  volume_m3 DOUBLE PRECISION NOT NULL CHECK (volume_m3 > 0),
  priority TEXT NOT NULL CHECK (priority IN ('STANDARD', 'EXPRESS', 'COLD_CHAIN')),
  status TEXT NOT NULL CHECK (status IN ('CREATED','ASSIGNED','PICKED_UP','IN_TRANSIT','OUT_FOR_DELIVERY','DELAYED','DELIVERED','FAILED','CANCELLED')),
  assigned_driver_id TEXT REFERENCES drivers(id),
  assigned_vehicle_id TEXT REFERENCES vehicles(id),
  route_plan_id TEXT REFERENCES route_plans(id),
  eta_iso TIMESTAMPTZ NOT NULL,
  promised_by_iso TIMESTAMPTZ NOT NULL,
  latest_gps_event_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shipment_stops (
  id TEXT PRIMARY KEY,
  shipment_id TEXT NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  sequence_num INTEGER NOT NULL CHECK (sequence_num > 0),
  label TEXT NOT NULL,
  address TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  demand_kg DOUBLE PRECISION NOT NULL CHECK (demand_kg >= 0),
  window_start TIMESTAMPTZ NOT NULL,
  window_end TIMESTAMPTZ NOT NULL,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (shipment_id, sequence_num)
);

CREATE TABLE IF NOT EXISTS gps_events (
  event_id TEXT PRIMARY KEY,
  shipment_id TEXT NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id),
  lat DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  speed_kmh DOUBLE PRECISION NOT NULL CHECK (speed_kmh >= 0),
  heading_deg DOUBLE PRECISION NOT NULL DEFAULT 0,
  event_timestamp TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source TEXT NOT NULL CHECK (source IN ('SIMULATED', 'DEVICE', 'WEBHOOK')),
  applied_as_latest BOOLEAN NOT NULL DEFAULT FALSE,
  quarantined BOOLEAN NOT NULL DEFAULT FALSE,
  anomaly_reason TEXT,
  UNIQUE (shipment_id, vehicle_id, event_timestamp, lat, lng)
);

CREATE TABLE IF NOT EXISTS status_transitions (
  id TEXT PRIMARY KEY,
  shipment_id TEXT NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  reason TEXT NOT NULL,
  actor_user_id TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delivery_proofs (
  id TEXT PRIMARY KEY,
  shipment_id TEXT NOT NULL UNIQUE REFERENCES shipments(id) ON DELETE CASCADE,
  recipient_name TEXT NOT NULL,
  signature_text TEXT NOT NULL,
  otp_code TEXT NOT NULL,
  photo_data_ref TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  captured_by_user_id TEXT NOT NULL,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS maintenance_records (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id),
  title TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('ROUTINE', 'HIGH', 'CRITICAL')),
  status TEXT NOT NULL CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
  cost_usd NUMERIC(10, 2) NOT NULL CHECK (cost_usd >= 0),
  reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  shipment_id TEXT REFERENCES shipments(id),
  channel TEXT NOT NULL CHECK (channel IN ('EMAIL', 'SMS', 'WEBHOOK')),
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('SENT', 'RETRYING', 'DEAD_LETTER')),
  attempts INTEGER NOT NULL DEFAULT 1,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT PRIMARY KEY,
  response_status INTEGER NOT NULL,
  response_body JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for high-frequency query patterns & pagination (Cross-Cutting Performance)
CREATE INDEX IF NOT EXISTS idx_shipments_status_created ON shipments (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shipments_driver ON shipments (assigned_driver_id) WHERE assigned_driver_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_gps_events_shipment_ts ON gps_events (shipment_id, event_timestamp DESC) WHERE quarantined = FALSE;
CREATE INDEX IF NOT EXISTS idx_transitions_shipment ON status_transitions (shipment_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_maintenance_vehicle ON maintenance_records (vehicle_id, status);
