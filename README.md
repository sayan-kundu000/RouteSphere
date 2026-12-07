# RouteSphere — Fleet, Shipment, Dispatch & Real-Time Delivery Tracking Platform

**Project 10** | Full-Stack Logistics Platform built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **TanStack Query**, **Node.js / Express 5**, **Python 3 / FastAPI**, **PostgreSQL 16**, **Redis**, and **Docker Compose**.

## Prerequisites
- **Node.js** `>= 22.x` and **npm** `>= 10.x`
- **Python** `>= 3.12` (`fastapi`, `pydantic`, `uvicorn`, `httpx`, `pytest`)
- **Docker Desktop / Docker Compose** (optional for full containerized PostgreSQL + Redis + multi-service stack)

## Quick Local Run (`http://localhost:3000`)
```bash
# 1. Copy environment template (never commit real secrets)
cp .env.example .env

# 2. Install dependencies
npm install
npm --prefix services/api install

# 3. Start Next.js full-stack portal + APIs at http://localhost:3000
npm run dev
```

## Full Multi-Service & Docker Compose Run
```bash
# Start Postgres, Redis, Python FastAPI Tracking (8000), Express API (4000), Worker, and Next.js Web (3000)
docker compose up --build -d
```

## Database Migrations & Synthetic Seed Data
- Schema migration: [`db/migrations/001_init.sql`](db/migrations/001_init.sql)
- Seed dataset: [`db/migrations/002_seed.sql`](db/migrations/002_seed.sql)
- Backup & restore verification script: [`db/scripts/backup_restore.sh`](db/scripts/backup_restore.sh)

```bash
psql "$DATABASE_URL" -f db/migrations/001_init.sql
psql "$DATABASE_URL" -f db/migrations/002_seed.sql
```

## Automated Test Suites
```bash
# TypeScript type check + Vitest domain/component tests
npm run typecheck
npm run test

# Express 5 Core API Supertest suite
npm --prefix services/api run test

# Python FastAPI Tracking & Optimization pytest suite
python -m pytest -v services/tracking/tests

# Production Next.js build verification
npm run build
```

## Documentation & Submission Artifacts
- **Architecture & ER Diagrams**: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- **All 15 Assessments Checklist & Evidence**: [`docs/assessments/ASSESSMENTS_01_TO_15.md`](docs/assessments/ASSESSMENTS_01_TO_15.md)
- **OpenAPI 3.1 Specification**: [`docs/openapi.yaml`](docs/openapi.yaml) & live `/api/openapi.json`
- **Postman Collection**: [`docs/RouteSphere.postman_collection.json`](docs/RouteSphere.postman_collection.json)
- **Incident Simulation & RCA (Assessment 15)**: [`docs/INCIDENT_RCA.md`](docs/INCIDENT_RCA.md)
- **Deployment & HTTPS Guide (Assessment 14)**: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)
- **Known Limitations & Sandbox Mocks**: [`docs/LIMITATIONS.md`](docs/LIMITATIONS.md)
- **37-Page Comprehensive Research & Technical Documentation PDF**: [`docs/RouteSphere_37Page_Documentation.pdf`](docs/RouteSphere_37Page_Documentation.pdf)
- **Narrated Website Tour Video**: [`docs/RouteSphere_Website_Tour.mp4`](docs/RouteSphere_Website_Tour.mp4)
