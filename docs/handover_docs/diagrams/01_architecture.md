# System Architecture Diagram

Shows the Flutter client applications, Fastify backend layers, shared validation package, PostgreSQL database, local file storage, and external services with their communication protocols.

```mermaid
flowchart TB
    subgraph Clients["Client Layer (Flutter)"]
        Mobile["Flutter mobile app (Android / iOS)"]
        Web["Flutter web app (Browser)"]
        LocalCache[("Local Device Storage (SharedPreferences & Map Tile Cache)")]
        Mobile --> LocalCache
        Web --> LocalCache
    end

    subgraph External["External & Subprocess Services"]
        OSMTiles["OpenStreetMap Tiles (tile.openstreetmap.org)"]
        Nominatim["OpenStreetMap Nominatim (nominatim.openstreetmap.org)"]
        SMS["Twilio API / SMS Webhook (Optional)"]
        FFmpeg["ffmpeg / ffprobe CLI (Optional)"]
    end

    subgraph Backend["Backend Server (Node.js + Fastify on HOST:PORT)"]
        Plugins["Plugins (security, auth, db, storage, error-handler, swagger)"]
        Routes["Routes Layer (/api/v1/*, /health, /health/ready, /api/v1/storage/*)"]
        Services["Services Layer (Auth, Users, Patients, Assignments, PatientLogs, Recordings, Maps, Reports, Audit)"]
        Repos["Repositories Layer (Drizzle ORM Queries)"]
        StorageMod["Storage Layer (StorageAdapter -> LocalStorageAdapter)"]

        Plugins --> Routes
        Routes --> Services
        Services --> Repos
        Services --> StorageMod
        Routes --> StorageMod
    end

    Contracts["Shared Validation Package (@healthcare/contracts: Zod schemas, limits, codes, errors)"]

    subgraph Data["Persistence Layer"]
        DB[("PostgreSQL Database (8 tables)")]
        Disk[("Local File Storage (STORAGE_DIR)")]
    end

    Mobile -->|"HTTP/HTTPS JSON & Binary PUT/GET (API_URL)"| Plugins
    Web -->|"HTTP/HTTPS JSON & Binary PUT/GET (API_URL + CORS)"| Plugins
    Mobile -->|"HTTPS GET (Map tiles)"| OSMTiles
    Web -->|"HTTPS GET (Map tiles)"| OSMTiles
    Mobile -->|"HTTPS GET (Geocode / Reverse)"| Nominatim
    Web -->|"HTTPS GET (Geocode / Reverse)"| Nominatim

    Contracts -.->|"Workspace import (TypeScript)"| Backend
    Repos -->|"TCP / SQL (pg Pool + Drizzle)"| DB
    StorageMod -->|"Filesystem I/O (fs / streams)"| Disk
    Services -->|"HTTPS GET (Reverse geocode)"| Nominatim
    Services -->|"HTTPS POST (OTP SMS)"| SMS
    Services -->|"Subprocess execFile (Media normalization)"| FFmpeg
```

## Legend

| Symbol | Meaning |
|---|---|
| Solid arrow (`-->`) | Runtime network, database, file, or subprocess communication |
| Dashed arrow (`-.->`) | Build-time and runtime workspace package import |
| Cylinder (`[(...)]`) | Persistent or local data store |
| Subgraph (`[...]`) | Logical deployment or architectural boundary |
