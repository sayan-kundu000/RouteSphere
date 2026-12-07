# RouteSphere Architecture, ER Diagram & Service Boundaries

## 1. Service Ownership & Modular Architecture
RouteSphere separates user interface, core business transactional rules, and high-throughput spatial/optimization computation:

```mermaid
flowchart LR
  User["5 Business Roles<br/>(Dispatcher, Driver, Warehouse, Customer, Admin)"] --> Web["Next.js 16 App Router<br/>(UI + BFF / Netlify Serverless)"]
  Web --> Express["Express 5 Core API<br/>(Auth, Dispatch, State Machine, POD, Labels)"]
  Web --> FastAPI["Python 3 FastAPI Service<br/>(GPS Ordering, ETA, Route Optimization)"]
  Express --> PG["PostgreSQL 16<br/>(System of Record)"]
  Express --> Redis["Redis 7 + Worker<br/>(Retry Queues, DLQ, Caching)"]
  FastAPI --> PG
```

## 2. Database Entity-Relationship (ER) Diagram
```mermaid
erDiagram
  WAREHOUSES ||--o{ VEHICLES : houses
  WAREHOUSES ||--o{ SHIPMENTS : originates
  VEHICLES ||--o{ MAINTENANCE_RECORDS : undergoes
  VEHICLES ||--o{ SHIPMENTS : carries
  DRIVERS ||--o{ SHIPMENTS : operates
  SHIPMENTS ||--o{ SHIPMENT_STOPS : visits
  SHIPMENTS ||--o{ GPS_EVENTS : emits
  SHIPMENTS ||--o{ STATUS_TRANSITIONS : logs
  SHIPMENTS ||--o| DELIVERY_PROOFS : confirms
  SHIPMENTS ||--o{ NOTIFICATIONS : triggers
```

## 3. Data-Flow & Architectural Trade-Offs
- **Embedded Isomorphic Domain Engine + External Services**: Next.js API routes execute the exact validated TypeScript domain rules directly in serverless Netlify Functions while seamlessly delegating to standalone Express (`4000`) and FastAPI (`8000`) containers when running under Docker Compose. Trade-off: zero cold-start external DB failure on Netlify serverless deploys while preserving full multi-service modularity.
- **Nearest-Neighbor + 2-Opt vs Exact MILP Solver**: Sub-10 ms heuristic route optimization keeps dispatch interactive at the cost of a small optimality gap compared to heavy mixed-integer linear programming solvers.
- **Append-Only GPS Audit Log + Chronological Projection**: Out-of-order GPS events append to `gps_events` (`applied_as_latest = false`) while `latest_position` tracks max valid `event_timestamp`.
