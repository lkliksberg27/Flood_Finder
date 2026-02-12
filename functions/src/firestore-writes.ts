/**
 * Firestore write operations for ingested readings.
 * Handles:
 *   - Writing raw reading to readings/{deviceId}/points/{pointId}
 *   - Updating device latest in devices/{deviceId}
 *   - Updating public/latest/{deviceId}
 *   - Status transition alerts in alerts/{deviceId}/events/{eventId}
 */

import * as admin from "firebase-admin";
import { v4 as uuidv4 } from "uuid";
import { NormalizedReading } from "./normalize";
import { CONFIG } from "./config";

const db = () => admin.firestore();

/**
 * Generate a point ID that avoids Firestore hot-spot partitions.
 * Format: {timestamp_hex}-{random_suffix}
 * The hex timestamp is reversed to distribute writes evenly across partitions.
 */
function generatePointId(ts: number): string {
  // Reverse the hex timestamp to spread writes across key ranges
  const hexTs = ts.toString(16).split("").reverse().join("");
  const suffix = uuidv4().slice(0, 8);
  return `${hexTs}-${suffix}`;
}

/**
 * Write a normalized reading to Firestore.
 * This is the main write path called from the ingest function.
 */
export async function writeReading(reading: NormalizedReading): Promise<void> {
  const batch = db().batch();

  // 1. Raw reading to readings/{deviceId}/points/{pointId}
  const pointId = generatePointId(reading.ts);
  const ttlDate = new Date(
    (reading.ts + CONFIG.READINGS_TTL_DAYS * 86400) * 1000
  );
  const readingRef = db()
    .collection("readings")
    .doc(reading.deviceId)
    .collection("points")
    .doc(pointId);

  batch.set(readingRef, {
    ...reading,
    _ttl: admin.firestore.Timestamp.fromDate(ttlDate),
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  // 2. Update device doc (upsert latest fields)
  const deviceRef = db().collection("devices").doc(reading.deviceId);
  batch.set(
    deviceRef,
    {
      latest: {
        lastTs: reading.ts,
        lastIso: reading.iso,
        lastReadingSummary: {
          distanceCm: reading.distanceCm,
          waterDepthCm: reading.waterDepthCm,
          floodHeightCm: reading.floodHeightCm,
        },
        status: reading.status,
        batteryV: reading.batteryV,
        rssi: reading.rssi,
        snr: reading.snr,
        lastSeen: admin.firestore.FieldValue.serverTimestamp(),
      },
      // Set GPS if provided
      ...(reading.gps ? { gps: reading.gps } : {}),
      isActive: true,
    },
    { merge: true }
  );

  // 3. Update public/latest/{deviceId} — minimal safe data for map
  const publicRef = db()
    .collection("public")
    .doc("latest")
    .collection("devices")
    .doc(reading.deviceId);

  batch.set(publicRef, {
    deviceId: reading.deviceId,
    gps: reading.gps,
    floodHeightCm: reading.floodHeightCm,
    status: reading.status,
    batteryV: reading.batteryV,
    lastSeen: admin.firestore.FieldValue.serverTimestamp(),
    lastIso: reading.iso,
  });

  await batch.commit();
}

/**
 * Handle status transition: write alert events when status changes.
 */
export async function handleStatusTransition(
  reading: NormalizedReading,
  previousStatus: string | null
): Promise<void> {
  // No transition if same status or no previous status
  if (previousStatus === reading.status) return;
  if (previousStatus === null) return; // first reading, no transition

  // Only log transitions to/from ALERT, or any change
  const eventId = `${reading.ts}-${uuidv4().slice(0, 8)}`;
  const ttlDate = new Date(
    (reading.ts + CONFIG.ALERTS_TTL_DAYS * 86400) * 1000
  );

  const eventRef = db()
    .collection("alerts")
    .doc(reading.deviceId)
    .collection("events")
    .doc(eventId);

  await eventRef.set({
    deviceId: reading.deviceId,
    previousStatus,
    newStatus: reading.status,
    floodHeightCm: reading.floodHeightCm,
    ts: reading.ts,
    iso: reading.iso,
    _ttl: admin.firestore.Timestamp.fromDate(ttlDate),
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  // Log for monitoring
  console.log(
    `Status transition for ${reading.deviceId}: ${previousStatus} -> ${reading.status} (floodHeight: ${reading.floodHeightCm}cm)`
  );
}

/**
 * Get current device data from Firestore (for status comparison).
 */
export async function getDeviceData(
  deviceId: string
): Promise<{ status: string; thresholds: any } | null> {
  const doc = await db().collection("devices").doc(deviceId).get();
  if (!doc.exists) return null;
  const data = doc.data()!;
  return {
    status: data.latest?.status ?? null,
    thresholds: data.thresholds ?? null,
  };
}
