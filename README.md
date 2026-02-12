# Flood Finder

Live flood monitoring for the Golden Beach neighborhood.
Mobile-first web app showing real-time flood status from LoRa sensor nodes.

## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                        FIELD DEVICES                             │
│   LoRa Sensor Nodes (US915)  ~30+ devices @ ~6s intervals       │
│   ultrasonic distance + GPS + battery                            │
└─────────────────────┬────────────────────────────────────────────┘
                      │ LoRaWAN uplinks
                      ▼
┌──────────────────────────────────────────────────────────────────┐
│              THE THINGS STACK (TTS)                               │
│   Application Server — decodes payload, sends webhook            │
└─────────────────────┬────────────────────────────────────────────┘
                      │ HTTPS POST (webhook)
                      ▼
┌──────────────────────────────────────────────────────────────────┐
│           FIREBASE CLOUD FUNCTIONS                               │
│                                                                  │
│   POST /ingest/tts                                               │
│   ├── Verify webhook auth (shared secret or HMAC)                │
│   ├── Normalize TTS payload → canonical schema                   │
│   ├── Write raw reading → readings/{id}/points/{pointId}         │
│   ├── Update device latest → devices/{id}                        │
│   ├── Update public data → public/latest/devices/{id}            │
│   └── Handle status transitions → alerts/{id}/events/{eventId}  │
│                                                                  │
│   setDeviceThresholds (callable, admin-only)                     │
│   cleanupOldData (scheduled, daily)                              │
└─────────────────────┬────────────────────────────────────────────┘
                      │ Firestore writes
                      ▼
┌──────────────────────────────────────────────────────────────────┐
│                    FIRESTORE                                     │
│                                                                  │
│   devices/{deviceId}          ← full device data + latest        │
│   readings/{deviceId}/points  ← time-series (7-day TTL)          │
│   alerts/{deviceId}/events    ← status transitions (90-day TTL)  │
│   public/latest/devices       ← minimal map data (public read)   │
└─────────────────────┬────────────────────────────────────────────┘
                      │ Realtime listeners
                      ▼
┌──────────────────────────────────────────────────────────────────┐
│              NEXT.JS FRONTEND (Vercel)                            │
│                                                                  │
│   PUBLIC                                                         │
│   /map        → Mapbox map with live flood pins                  │
│   /route      → Safe Route finder (stub)                         │
│                                                                  │
│   ADMIN (auth required)                                          │
│   /login      → Firebase Auth email/password                     │
│   /dashboard  → Device table, filters, threshold editing         │
│   /device/[id]→ Charts (Recharts), battery trends, packets       │
└──────────────────────────────────────────────────────────────────┘
```

## Tech Stack

| Layer     | Technology                             |
| --------- | -------------------------------------- |
| Frontend  | Next.js 14 (App Router) + TypeScript   |
| UI        | Tailwind CSS + shadcn/ui components    |
| Charts    | Recharts                               |
| Maps      | Mapbox GL JS                           |
| Auth      | Firebase Authentication                |
| Database  | Cloud Firestore (realtime)             |
| Functions | Firebase Cloud Functions (Node 18)     |
| Hosting   | Vercel (frontend) + Firebase (backend) |

## Project Structure

```
/
├── frontend/              Next.js application
│   ├── src/
│   │   ├── app/           App Router pages
│   │   │   ├── map/       Public flood map
│   │   │   ├── login/     Admin login
│   │   │   ├── dashboard/ Admin device dashboard
│   │   │   ├── device/    Device detail with charts
│   │   │   └── route/     Safe Route (stub)
│   │   ├── components/    React components + shadcn/ui
│   │   ├── lib/           Firebase client, utilities
│   │   └── types/         TypeScript types
│   └── package.json
├── functions/             Firebase Cloud Functions
│   ├── src/
│   │   ├── index.ts       Entry: ingestTts, setDeviceThresholds, cleanup
│   │   ├── normalize.ts   Payload normalization + status logic
│   │   ├── auth.ts        Webhook authentication
│   │   ├── firestore-writes.ts  Firestore write operations
│   │   ├── config.ts      Configuration constants
│   │   └── normalize.test.ts   Unit tests
│   └── package.json
├── firestore/             Firestore config
│   ├── firestore.rules    Security rules
│   └── firestore.indexes.json
├── scripts/
│   └── simulator.js       Packet simulator for testing
├── firebase.json          Firebase project config
├── DEPLOYMENT.md          Step-by-step deployment guide
└── TESTING.md             Testing guide
```

## Quick Start (Local Development)

### Prerequisites

- Node.js 18+
- Firebase CLI: `npm install -g firebase-tools`
- A Mapbox account (free tier) for the map

### 1. Clone and install

```bash
git clone <repo-url>
cd Flood_Finder

# Install function dependencies
cd functions && npm install && cd ..

# Install frontend dependencies
cd frontend && npm install && cd ..
```

### 2. Configure environment

```bash
# Frontend
cp frontend/.env.local.example frontend/.env.local
# Edit frontend/.env.local — set NEXT_PUBLIC_MAPBOX_TOKEN
# Set NEXT_PUBLIC_USE_EMULATORS=true
```

### 3. Start Firebase emulators

```bash
firebase emulators:start
```

### 4. Start the frontend

```bash
cd frontend && npm run dev
```

### 5. Run the simulator

```bash
node scripts/simulator.js
```

Open http://localhost:3000/map to see live flood data on the map.

## Write Rate Analysis

**Expected load:** ~30 devices x 1 message / 6 seconds = ~5 writes/second

**Firestore write operations per ingest:**
- 1 batch write containing 3 documents (reading point + device update + public update)
- Occasional 1 additional write for status transition alerts

**Total:** ~5-6 writes/second to Firestore — well within the 10,000 writes/second limit.

**Hot-spot avoidance:**
- Point IDs use reversed hex timestamps + random suffix to spread across partitions
- Each device has its own subcollection, avoiding single-document contention
- Public/latest uses one doc per device (not a single aggregation doc)
- Batch writes are atomic but touch different documents

## Cost Estimate (Firebase Spark/Blaze)

At 30 devices x 14,400 messages/day = 432,000 messages/day:
- ~432K document writes x 3 = ~1.3M writes/day
- ~1.3M x 30 = ~39M writes/month
- Firestore pricing: $0.18/100K writes = ~$70/month for writes
- Reads depend on dashboard usage — realtime listeners are efficient
- 7-day TTL keeps storage bounded at ~3M documents max

## Hosting Decision: Vercel

**Why Vercel over Firebase Hosting:**
- Next.js App Router works seamlessly (Vercel built Next.js)
- Zero-config deployment
- Automatic preview deployments on PRs
- Edge-optimized CDN
- Firebase Hosting requires additional adapter config for App Router

Firebase handles the backend (Functions + Firestore + Auth).
Vercel handles the frontend (Next.js).

## License

MIT
