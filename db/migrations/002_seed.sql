-- RouteSphere Synthetic Seed Data (Assessment 03)
INSERT INTO warehouses (id, code, name, city, lat, lng, dock_total, dock_occupied) VALUES
  ('hub-ny', 'JFK-HUB-01', 'Newark Northeast Fulfillment Hub', 'Newark, NJ', 40.7128, -74.0060, 16, 11),
  ('hub-phl', 'PHL-HUB-02', 'Philadelphia Mid-Atlantic Cross-Dock', 'Philadelphia, PA', 39.9526, -75.1652, 12, 7),
  ('hub-bos', 'BOS-HUB-03', 'Boston Port Cold-Chain Depot', 'Boston, MA', 42.3601, -71.0589, 10, 5)
ON CONFLICT (id) DO NOTHING;

INSERT INTO vehicles (id, code, plate_number, vehicle_type, max_weight_kg, max_volume_m3, status, home_hub_id, odometer_km, current_lat, current_lng) VALUES
  ('veh-201', 'TRK-201', 'NJ-842-RS', 'BOX_TRUCK', 4500, 28, 'ON_ROUTE', 'hub-ny', 48210, 40.3573, -74.6672),
  ('veh-202', 'EV-202', 'NY-519-EV', 'EV_SPRINTER', 1800, 14, 'AVAILABLE', 'hub-ny', 19450, 40.7357, -74.1724),
  ('veh-203', 'RFR-203', 'PA-307-CC', 'REEFER', 3500, 22, 'ON_ROUTE', 'hub-phl', 61820, 41.3083, -72.9279),
  ('veh-204', 'VAN-204', 'MA-994-LD', 'CARGO_VAN', 1400, 11, 'MAINTENANCE', 'hub-bos', 83910, 42.3601, -71.0589)
ON CONFLICT (id) DO NOTHING;

INSERT INTO drivers (id, name, license_number, phone, status, assigned_vehicle_id, on_time_rate_pct, completed_deliveries) VALUES
  ('drv-101', 'Marcus Cole', 'CDL-A-88341', '+1-555-0141', 'ON_DUTY', 'veh-201', 97.4, 418),
  ('drv-102', 'Sofia Alvarez', 'CDL-B-49210', '+1-555-0188', 'AVAILABLE', 'veh-202', 98.9, 306),
  ('drv-103', 'Devon Brooks', 'CDL-A-71209', '+1-555-0162', 'ON_DUTY', 'veh-203', 93.1, 274)
ON CONFLICT (id) DO NOTHING;
