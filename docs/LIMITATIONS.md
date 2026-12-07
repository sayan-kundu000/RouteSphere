# Known Limitations & Sandboxed Integrations

1. **Simulated GPS Telemetry**: Uses simulated Northeast corridor GPS pings unless a permitted hardware device stream is attached.
2. **Sandbox Geocoding, Carrier Labels & Notifications**: Geocoding, ZPL shipping label generation, and email/SMS/webhook delivery operate in deterministic sandbox mock mode (`MAPS_PROVIDER_MODE=sandbox`, `NOTIFY_PROVIDER_MODE=sandbox`) to avoid external credential leakage or billing side effects.
3. **Heuristic Route Distance**: Route optimization computes great-circle Haversine distance scaled by a `1.18` urban detour factor at `44 km/h` average speed rather than live road-graph turn-by-turn traffic APIs.
4. **Serverless Persistence Scope**: On Netlify serverless runtime without an external managed PostgreSQL URL, RouteSphere operates using its seeded deterministic domain store in memory per warm instance; full durable ACID persistence runs against PostgreSQL 16 + Redis via `docker-compose.yml` using `db/migrations/001_init.sql`.
