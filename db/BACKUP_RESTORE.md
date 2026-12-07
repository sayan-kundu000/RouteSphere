# PostgreSQL Backup & Restore Guide (Assessment 14)

Run [`db/scripts/backup_restore.sh`](scripts/backup_restore.sh) against a PostgreSQL instance:

```bash
export DATABASE_URL="postgresql://routesphere:password@localhost:5432/routesphere"
bash db/scripts/backup_restore.sh ./backups
```

To restore into a staging verification database:
```bash
createdb routesphere_restore_check
pg_restore --clean --if-exists -d routesphere_restore_check ./backups/routesphere_YYYYMMDD_HHMMSS.dump
psql routesphere_restore_check -c "SELECT count(*) FROM shipments;"
```
