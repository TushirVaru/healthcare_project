# Local Docker Deployment Guide — Healthcare Field Logging App

Complete step-by-step guide to install Docker, run PostgreSQL, deploy the Node.js/Fastify backend (`backend/Dockerfile`), and build/serve the Flutter client (`flutter_app/`).

---

## 1. Install Docker (Start from Scratch)

### Option A: Linux (Ubuntu / Debian)
```bash
# 1. Remove any conflicting old packages
sudo apt-get remove -y docker.io docker-doc docker-compose podman-docker containerd runc

# 2. Install prerequisites and Docker's official GPG key
sudo apt-get update
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

# 3. Add Docker repository
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# 4. Install Docker Engine + Docker Compose plugin
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# 5. Allow running docker without sudo (log out and back in after this)
sudo usermod -aG docker $USER

# 6. Verify installation
docker --version
docker compose version
```

### Option B: Windows (Docker Desktop)
Run in PowerShell (Administrator):
```powershell
winget install -e --id Docker.DockerDesktop
```
Start **Docker Desktop**, enable WSL 2 when prompted, and verify:
```powershell
docker --version
docker compose version
```

---

## 2. Create a Docker Network & Volume

```bash
docker network create healthcare-net
docker volume create healthcare-pgdata
docker volume create healthcare-storage
```

---

## 3. Start & Initialize PostgreSQL Container

```bash
# 1. Start PostgreSQL 16
docker run -d \
  --name healthcare-db \
  --network healthcare-net \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -p 5432:5432 \
  -v healthcare-pgdata:/var/lib/postgresql/data \
  --restart unless-stopped \
  postgres:16

# 2. Wait until PostgreSQL is ready
docker exec healthcare-db pg_isready -U postgres

# 3. Create app role, healthcare DB, and extensions (pg_trgm, citext)
docker exec -i healthcare-db psql -U postgres < infra/setup-local-db.sql
```

*(Note: `infra/setup-local-db.sql` creates the `app` role with password `app_dev_password` and the `healthcare` database.)*

---

## 4. Configure Backend Environment (`backend/.env.docker`)

Create `backend/.env.docker` (do **not** commit real secrets):

```env
NODE_ENV=production
PORT=3000
HOST=0.0.0.0
PUBLIC_API_BASE=http://localhost:3000
LOG_LEVEL=info
CORS_ORIGINS=http://localhost:8080,http://localhost:5173

DATABASE_URL=postgres://app:app_dev_password@healthcare-db:5432/healthcare

JWT_ACCESS_SECRET=replace-with-random-string-at-least-32-chars
JWT_ACCESS_TTL=15m
REFRESH_TOKEN_TTL_DAYS=30

STORAGE_DRIVER=local
STORAGE_DIR=/app/storage-data
STORAGE_SIGNING_SECRET=replace-with-another-random-string-32-chars

BOOTSTRAP_ADMIN_NAME=System Administrator
BOOTSTRAP_ADMIN_PHONE=+910000000000
BOOTSTRAP_ADMIN_PASSWORD=ChangeMeOnFirstLogin!123
```

> Replace `localhost` in `PUBLIC_API_BASE` with your server/PC LAN IP (e.g. `http://10.100.245.202:3000`) if physical Android devices on the same network will connect to it.
>
> **How to find your LAN IP:**
> - **Windows:** `ipconfig` (look for `IPv4 Address` under your active Wi-Fi/Ethernet adapter)
> - **Linux:** `hostname -I | awk '{print $1}'` (or `ip -4 addr show`)

---

## 5. Build & Run the Backend Container (`backend/Dockerfile`)

From the repository root (`healthcare_logging/`):

```bash
# 1. Build the backend Docker image (includes Node 22 + ffmpeg for video/audio normalization)
docker build -f backend/Dockerfile -t healthcare-backend:latest .

# 2. Run database migrations & seed initial admin user inside the container
docker run --rm \
  --network healthcare-net \
  --env-file backend/.env.docker \
  healthcare-backend:latest \
  sh -c "npx --workspace=@healthcare/backend drizzle-kit migrate && node backend/dist/scripts/seed.js"

# 3. Start the backend server container
docker run -d \
  --name healthcare-backend \
  --network healthcare-net \
  --env-file backend/.env.docker \
  -p 3000:3000 \
  -v healthcare-storage:/app/storage-data \
  --restart unless-stopped \
  healthcare-backend:latest
```

Verify the backend and database are healthy:
```bash
curl http://localhost:3000/health
curl http://localhost:3000/health/ready
```
Both should return `200 OK`.

---

## 6. Build & Deploy the Flutter App

### Option A: Serve Flutter Web in Docker (Admin / Web Portal)
```bash
# 1. Build Flutter Web pointing to your backend URL
cd flutter_app
flutter build web --release --dart-define=API_URL=http://localhost:3000

# 2. Serve the built web app with Nginx on port 8080
docker run -d \
  --name healthcare-web \
  --network healthcare-net \
  -p 8080:80 \
  -v "$(pwd)/build/web:/usr/share/nginx/html:ro" \
  --restart unless-stopped \
  nginx:alpine
```
Open **`http://localhost:8080`** in your browser.

*(On Windows PowerShell, replace `$(pwd)/build/web` with `${PWD}/build/web`.)*

### Option B: Build Android APK for Health Worker Phones
```bash
cd flutter_app
flutter build apk --release --dart-define=API_URL=http://<YOUR_SERVER_IP>:3000
```
Install `flutter_app/build/app/outputs/flutter-apk/app-release.apk` onto the Android device (or run directly via USB with `flutter run -d <DEVICE_ID> --dart-define=API_URL=http://<YOUR_SERVER_IP>:3000`).

---

## 7. Optional: Single-Command `docker-compose.yml`

Save as `docker-compose.yml` in the repo root if you prefer Compose:

```yaml
services:
  db:
    image: postgres:16
    container_name: healthcare-db
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    ports:
      - "5432:5432"
    volumes:
      - healthcare-pgdata:/var/lib/postgresql/data
      - ./infra/setup-local-db.sql:/docker-entrypoint-initdb.d/01-setup.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 5s
      retries: 10
    restart: unless-stopped

  backend:
    build:
      context: .
      dockerfile: backend/Dockerfile
    container_name: healthcare-backend
    depends_on:
      db:
        condition: service_healthy
    env_file:
      - backend/.env.docker
    ports:
      - "3000:3000"
    volumes:
      - healthcare-storage:/app/storage-data
    restart: unless-stopped

volumes:
  healthcare-pgdata:
  healthcare-storage:
```

Run with:
```bash
docker compose up -d --build
docker compose exec backend npx --workspace=@healthcare/backend drizzle-kit migrate
docker compose exec backend node backend/dist/scripts/seed.js
```

---

## 8. Useful Operations & Troubleshooting

```bash
# View backend logs
docker logs -f healthcare-backend

# Backup PostgreSQL database
docker exec healthcare-db pg_dump -U app -d healthcare > backup.sql

# Stop all containers
docker stop healthcare-web healthcare-backend healthcare-db

# Remove containers (volumes keep DB & uploaded media intact)
docker rm healthcare-web healthcare-backend healthcare-db
```
