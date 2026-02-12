# Testing Guide

## Prerequisites

```bash
# Install Firebase CLI
npm install -g firebase-tools

# Install dependencies
cd functions && npm install && cd ..
cd frontend && npm install && cd ..
```

## 1. Unit Tests

Unit tests cover payload normalization and status logic.

### Run tests

```bash
cd functions
npm test
```

### What's tested

- `computeStatus()` — returns correct status (OK/WARN/ALERT) for various flood heights
- `normalizePayload()` with flat test format
- `normalizePayload()` with TTS v3 webhook format
- Missing device ID rejection
- Null GPS handling
- Negative flood height clamping
- Custom waterDepthCm/floodHeightCm passthrough

### Add more tests

Tests are in `functions/src/normalize.test.ts`. To add tests:

```typescript
it("your test description", () => {
  const raw = { /* your test payload */ };
  const result = normalizePayload(raw);
  expect(result.someField).toBe(expectedValue);
});
```

## 2. Firebase Emulator Workflow

The emulators let you run the full stack locally without touching production.

### Step 1: Start emulators

```bash
# From project root
firebase emulators:start
```

This starts:
- **Firestore** on port 8080
- **Functions** on port 5001
- **Auth** on port 9099
- **Emulator UI** on port 4000

### Step 2: Create a test admin user

Open the Emulator UI at http://localhost:4000

1. Click "Authentication"
2. Click "Add user"
3. Enter email: `admin@test.com`, password: `password123`
4. After creating, click the user and add custom claim: `{"admin": true}`

### Step 3: Configure frontend for emulators

Make sure `frontend/.env.local` has:
```
NEXT_PUBLIC_USE_EMULATORS=true
NEXT_PUBLIC_FIREBASE_PROJECT_ID=flood-finder-dev
NEXT_PUBLIC_MAPBOX_TOKEN=pk.your-token-here
```

### Step 4: Start the frontend

```bash
cd frontend
npm run dev
```

### Step 5: Run the simulator

In another terminal:

```bash
node scripts/simulator.js
```

Default config sends to `http://localhost:5001/flood-finder-dev/us-central1/ingestTts`.

### Step 6: Verify everything works

1. Open http://localhost:3000/map — you should see pins appearing
2. Open http://localhost:4000 — the Emulator UI shows Firestore data
3. Open http://localhost:3000/login — sign in with test admin
4. Open http://localhost:3000/dashboard — you should see devices updating

## 3. Packet Simulator

The simulator (`scripts/simulator.js`) generates realistic fake sensor data.

### Basic usage

```bash
# Default: 8 devices, 6s interval, local emulator
node scripts/simulator.js
```

### Options

```bash
node scripts/simulator.js \
  --url http://localhost:5001/flood-finder-dev/us-central1/ingestTts \
  --devices 30 \
  --interval 6000 \
  --secret ""
```

| Flag | Default | Description |
| --- | --- | --- |
| `--url` | `http://localhost:5001/flood-finder-dev/us-central1/ingestTts` | Ingest endpoint URL |
| `--devices` | `8` | Number of simulated devices |
| `--interval` | `6000` | Milliseconds between rounds |
| `--secret` | `""` | Webhook shared secret |

### Simulator behavior

- Each device has a GPS coordinate in the Golden Beach area
- Flood levels follow trends: rising, falling, or stable
- Rising floods decrease the ultrasonic distance reading
- Battery slowly drains over time
- Random "rain events" cause sudden flood rises
- The simulator prints a summary table each round showing:
  - Device ID, flood height, status, battery, and HTTP response code

### Testing with production endpoint

```bash
node scripts/simulator.js \
  --url https://us-central1-YOUR-PROJECT.cloudfunctions.net/ingestTts \
  --devices 5 \
  --interval 10000 \
  --secret "your-webhook-secret"
```

## 4. Manual API Testing

You can test the ingest endpoint directly with curl:

### Flat format (simple)

```bash
curl -X POST http://localhost:5001/flood-finder-dev/us-central1/ingestTts \
  -H "Content-Type: application/json" \
  -d '{
    "deviceId": "FF-TEST",
    "distanceCm": 185,
    "batteryV": 3.92,
    "gps": { "lat": 25.9661, "lng": -80.1209, "accM": 6 }
  }'
```

### TTS v3 format

```bash
curl -X POST http://localhost:5001/flood-finder-dev/us-central1/ingestTts \
  -H "Content-Type: application/json" \
  -d '{
    "end_device_ids": {
      "device_id": "FF-TEST-TTS",
      "application_ids": { "application_id": "flood-finder" }
    },
    "received_at": "2026-02-12T15:20:01Z",
    "uplink_message": {
      "decoded_payload": {
        "distanceCm": 180,
        "batteryV": 3.85
      },
      "rx_metadata": [{ "rssi": -95, "snr": 8.5 }],
      "locations": {
        "user": { "latitude": 25.9661, "longitude": -80.1209, "accuracy": 10 }
      }
    }
  }'
```

### Expected response

```json
{
  "status": "ok",
  "deviceId": "FF-TEST",
  "floodStatus": "WARN",
  "floodHeightCm": 15
}
```

### Test authentication failure

```bash
# With wrong secret (should get 401)
curl -X POST https://YOUR-ENDPOINT/ingestTts \
  -H "Content-Type: application/json" \
  -H "X-Downlink-Apikey: wrong-secret" \
  -d '{"deviceId": "FF-TEST", "distanceCm": 185, "batteryV": 3.9}'
```

## 5. Checking Firestore Data

### Via Emulator UI

Open http://localhost:4000 and navigate to the Firestore tab.

Check these collections:
- `devices/FF-001` — should have `latest` field with status, battery, etc.
- `readings/FF-001/points/` — should have time-series documents
- `public/latest/devices/FF-001` — minimal public data
- `alerts/FF-001/events/` — status transition events (if any)

### Via Firebase Console (production)

Go to Firebase Console > Firestore and browse the same collections.

## 6. Verifying Security Rules

### Test public access

```bash
# This should work (public can read public/latest)
# Via the Firestore REST API or through the frontend without logging in

# This should fail (public cannot read devices collection)
# Try accessing /dashboard without logging in — should redirect to /login
```

### Test admin access

1. Log in at /login with your admin credentials
2. Navigate to /dashboard — should show device data
3. Try editing thresholds — should succeed
4. Navigate to /device/FF-001 — should show charts and data
