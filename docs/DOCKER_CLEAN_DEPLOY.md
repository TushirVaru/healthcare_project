# Clean Docker Reset & Deployment Runbook

Use this guide to **completely wipe** a broken/partial Docker setup and deploy the Healthcare Field Logging App cleanly from scratch without schema, migration, or networking errors.

---

## Step 1: Remove Existing Broken Setup

Stop and remove all existing containers, networks, and volumes (including old broken DB data):

```bash
docker rm -f healthcare-web healthcare-backend healthcare-db 2>/dev/null || true
docker network rm healthcare-net 2>/dev/null || true
docker volume rm healthcare-pgdata healthcare-storage 2>/dev/null || true
docker rmi healthcare-backend:latest 2>/dev/null || true
```

*(On Windows PowerShell, run each line without `2>/dev/null || true`, or ignore "No such container/volume" messages.)*

---

## Step 2: Create Fresh Network & Volumes

```bash
docker network create healthcare-net
docker volume create healthcare-pgdata
docker volume create healthcare-storage
```

---

## Step 3: Start PostgreSQL 16 & Wait Until Ready

```bash
docker run -d \
  --name healthcare-db \
  --network healthcare-net \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -p 5432:5432 \
  -v healthcare-pgdata:/var/lib/postgresql/data \
  --restart unless-stopped \
  postgres:16
```

Wait until PostgreSQL is accepting connections:
```bash
until docker exec healthcare-db pg_isready -U postgres; do sleep 1; done
```

---

## Step 4: Initialize Database, Role, Extensions & All 8 Tables

Run these two SQL files **in order** from the repository root (`healthcare_logging/`):

```bash
# 1. Create 'app' role, 'healthcare' database, and extensions
docker exec -i healthcare-db psql -U postgres < infra/setup-local-db.sql

# 2. Create all 8 tables, foreign keys, indexes, and CHECK constraints
docker exec -i healthcare-db psql -U app -d healthcare < backend/src/db/migrations/0000_baseline.sql
```

Verify all 8 tables exist (`access_levels`, `audit_events`, `patient_logs`, `patient_requests`, `patients`, `recordings`, `refresh_tokens`, `users`):
```bash
docker exec healthcare-db psql -U app -d healthcare -c "\dt"
```

---

## Step 5: Verify `backend/.env.docker`

Ensure `backend/.env.docker` exists and has:
- `DATABASE_URL=postgres://app:app_dev_password@healthcare-db:5432/healthcare`
- `PUBLIC_API_BASE=http://<YOUR_SERVER_LAN_IP>:3000` (e.g. `http://10.100.245.202:3000` — use `hostname -I | awk '{print $1}'` on Linux or `ipconfig` on Windows)
- `JWT_ACCESS_TTL=never`
- `REFRESH_TOKEN_TTL_DAYS=3650`
- `STORAGE_DIR=/app/storage-data`
- Strong 32+ char `JWT_ACCESS_SECRET` and `STORAGE_SIGNING_SECRET`

---

## Step 6: Build & Start Backend Container

From the repository root (`healthcare_logging/`):

```bash
docker build -f backend/Dockerfile -t healthcare-backend:latest .

docker run -d \
  --name healthcare-backend \
  --network healthcare-net \
  --env-file backend/.env.docker \
  -p 3000:3000 \
  -v healthcare-storage:/app/storage-data \
  --restart unless-stopped \
  healthcare-backend:latest
```

---

## Step 7: Seed Bootstrap Administrator

```bash
docker exec healthcare-backend node backend/dist/scripts/seed.js
```

Verify `access_levels` and admin user were seeded:
```bash
docker exec healthcare-db psql -U app -d healthcare -c "SELECT level, title FROM access_levels ORDER BY level;"
docker exec healthcare-db psql -U app -d healthcare -c "SELECT full_name, phone, access_level FROM users;"
```

---

## Step 8: Verify Backend Health

```bash
curl http://localhost:3000/health
curl http://localhost:3000/health/ready
```
Both must return `200 OK` (`"status":"ok"`).

If anything fails, inspect logs immediately:
```bash
docker logs --tail 100 healthcare-backend
```

---

## Step 9: Run Flutter Client

- **Web (Admin):**
  ```bash
  cd flutter_app
  flutter build web --release --dart-define=API_URL=http://localhost:3000
  docker run -d --name healthcare-web --network healthcare-net -p 8080:80 -v "$(pwd)/build/web:/usr/share/nginx/html:ro" --restart unless-stopped nginx:alpine
  ```
- **Android (Worker):**
  ```bash
  cd flutter_app
  flutter build apk --release --dart-define=API_URL=http://<YOUR_SERVER_LAN_IP>:3000
  ```
