# RouteSphere Production Deployment Guide (Assessment 14)

## Netlify Production Hosting
- **Build Command**: `npm run build`
- **Publish Directory**: `.next` (powered by `@netlify/plugin-nextjs` runtime v5 on Node.js 22)
- **HTTPS & Security Headers**: Configured in `netlify.toml` (`Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`).
- **Observability**:
  - `GET /api/health` — liveness & domain counts with correlation ID
  - `GET /api/ready` — service readiness probe
  - Structured JSON logs with secret redaction (`src/lib/logger.ts`)
- **Database Isolation**: Production PostgreSQL & Redis never bind public unauthenticated ports (`docker-compose.yml` uses internal service networking; backups verified via `db/scripts/backup_restore.sh`).
