#!/usr/bin/env node

/**
 * Flood Finder — Packet Simulator
 *
 * Sends fake LoRa sensor uplinks to the ingest endpoint.
 * Works with both local emulators and production.
 *
 * Usage:
 *   node scripts/simulator.js [--url URL] [--devices N] [--interval MS] [--secret SECRET]
 *
 * Defaults:
 *   --url       http://localhost:5001/flood-finder-dev/us-central1/ingestTts
 *   --devices   8
 *   --interval  6000  (6 seconds, matching real LoRa cadence)
 *   --secret    ""    (no auth for emulator)
 */

const http = require("http");
const https = require("https");
const url = require("url");

// ─── Config ──────────────────────────────────────────────────────────
const args = parseArgs(process.argv.slice(2));
const INGEST_URL =
  args.url || "http://localhost:5001/flood-finder-dev/us-central1/ingestTts";
const NUM_DEVICES = parseInt(args.devices || "8", 10);
const INTERVAL_MS = parseInt(args.interval || "6000", 10);
const SECRET = args.secret || "";

// ─── Device definitions (Golden Beach area) ──────────────────────────
const DEVICES = [];
for (let i = 1; i <= NUM_DEVICES; i++) {
  const id = `FF-${String(i).padStart(3, "0")}`;
  DEVICES.push({
    id,
    lat: 25.9640 + Math.random() * 0.005,
    lng: -80.1230 + Math.random() * 0.005,
    // Simulated state
    referenceDepth: 200,
    currentDistance: 190 + Math.random() * 15, // start with low flood
    battery: 3.8 + Math.random() * 0.4,
    trend: Math.random() > 0.5 ? "rising" : "stable", // flood trend
  });
}

// ─── Simulate reading ────────────────────────────────────────────────
function simulateReading(device) {
  // Evolve the simulated state
  if (device.trend === "rising") {
    // Water rising (distance decreasing)
    device.currentDistance -= Math.random() * 3;
    if (device.currentDistance < 150) {
      device.trend = "falling";
    }
  } else if (device.trend === "falling") {
    // Water falling (distance increasing)
    device.currentDistance += Math.random() * 2;
    if (device.currentDistance > 198) {
      device.trend = Math.random() > 0.3 ? "rising" : "stable";
    }
  } else {
    // Stable with small fluctuations
    device.currentDistance += (Math.random() - 0.5) * 1;
    if (Math.random() > 0.95) {
      device.trend = "rising"; // Sudden rain event
    }
  }

  // Clamp
  device.currentDistance = Math.max(100, Math.min(210, device.currentDistance));

  // Battery slowly drains
  device.battery -= 0.0001;
  device.battery = Math.max(3.0, device.battery);

  const ts = Math.floor(Date.now() / 1000);

  // Build TTS v3 format payload
  return {
    end_device_ids: {
      device_id: device.id,
      application_ids: { application_id: "flood-finder" },
    },
    received_at: new Date().toISOString(),
    uplink_message: {
      decoded_payload: {
        distanceCm: Math.round(device.currentDistance * 10) / 10,
        batteryV: Math.round(device.battery * 100) / 100,
      },
      rx_metadata: [
        {
          rssi: -90 - Math.floor(Math.random() * 30),
          snr: 3 + Math.random() * 8,
        },
      ],
      locations: {
        user: {
          latitude: device.lat,
          longitude: device.lng,
          accuracy: 5 + Math.floor(Math.random() * 10),
        },
      },
    },
  };
}

// ─── Send to ingest endpoint ────────────────────────────────────────
function sendReading(payload) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(INGEST_URL);
    const body = JSON.stringify(payload);
    const isHttps = parsed.protocol === "https:";
    const client = isHttps ? https : http;

    const headers = {
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(body),
    };

    if (SECRET) {
      headers["X-Downlink-Apikey"] = SECRET;
    }

    const opts = {
      hostname: parsed.hostname,
      port: parsed.port || (isHttps ? 443 : 80),
      path: parsed.pathname + parsed.search,
      method: "POST",
      headers,
    };

    const req = client.request(opts, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => resolve({ status: res.statusCode, body: data }));
    });

    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

// ─── Main loop ──────────────────────────────────────────────────────
async function tick() {
  const results = [];
  for (const device of DEVICES) {
    const payload = simulateReading(device);
    try {
      const resp = await sendReading(payload);
      const floodHeight =
        device.referenceDepth - device.currentDistance;
      const status =
        floodHeight >= 15 ? "ALERT" : floodHeight >= 5 ? "WARN" : "OK";
      results.push(
        `  ${device.id}: flood=${floodHeight.toFixed(1)}cm status=${status} batt=${device.battery.toFixed(2)}V → ${resp.status}`
      );
    } catch (err) {
      results.push(`  ${device.id}: ERROR - ${err.message}`);
    }
  }

  const ts = new Date().toLocaleTimeString();
  console.log(`\n[${ts}] Sent ${DEVICES.length} readings:`);
  results.forEach((r) => console.log(r));
}

function parseArgs(argv) {
  const result = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
      const key = argv[i].slice(2);
      result[key] = argv[i + 1] || "";
      i++;
    }
  }
  return result;
}

// ─── Start ──────────────────────────────────────────────────────────
console.log("========================================");
console.log("  Flood Finder — Packet Simulator");
console.log("========================================");
console.log(`  URL:      ${INGEST_URL}`);
console.log(`  Devices:  ${NUM_DEVICES}`);
console.log(`  Interval: ${INTERVAL_MS}ms`);
console.log(`  Auth:     ${SECRET ? "shared-secret" : "none (emulator)"}`);
console.log("========================================\n");

// Run immediately, then on interval
tick();
setInterval(tick, INTERVAL_MS);
