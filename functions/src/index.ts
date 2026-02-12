/**
 * Flood Finder — Firebase Cloud Functions entry point.
 */

import * as admin from "firebase-admin";
import * as functions from "firebase-functions";
import { normalizePayload } from "./normalize";
import { verifyWebhook } from "./auth";
import { writeReading, handleStatusTransition, getDeviceData } from "./firestore-writes";

admin.initializeApp();

/**
 * HTTPS endpoint: /ingest/tts
 * Receives TTS webhook uplinks, normalizes, and writes to Firestore.
 */
export const ingestTts = functions.https.onRequest(async (req, res) => {
  // Only accept POST
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  // Verify webhook authentication
  if (!verifyWebhook(req.headers, req.rawBody || "")) {
    console.warn("Webhook authentication failed");
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    const payload = req.body;

    // Ignore non-uplink messages (TTS sends join-accept, downlink-ack, etc.)
    if (payload.uplink_message === undefined && !payload.deviceId && !payload.device_id) {
      // Could be a join or other message type — acknowledge but skip
      res.status(200).json({ status: "ignored", reason: "not an uplink" });
      return;
    }

    // Get device data for thresholds and previous status
    const rawDeviceId =
      payload.end_device_ids?.device_id ||
      payload.deviceId ||
      payload.device_id;

    let deviceData: { status: string; thresholds: any } | null = null;
    if (rawDeviceId) {
      deviceData = await getDeviceData(rawDeviceId);
    }

    // Normalize payload
    const reading = normalizePayload(payload, deviceData?.thresholds ?? undefined);

    // Write to Firestore
    await writeReading(reading);

    // Handle status transitions
    const previousStatus = deviceData?.status ?? null;
    await handleStatusTransition(reading, previousStatus);

    console.log(
      `Ingested: ${reading.deviceId} | status=${reading.status} | flood=${reading.floodHeightCm}cm | battery=${reading.batteryV}V`
    );

    res.status(200).json({
      status: "ok",
      deviceId: reading.deviceId,
      floodStatus: reading.status,
      floodHeightCm: reading.floodHeightCm,
    });
  } catch (err: any) {
    console.error("Ingest error:", err.message);
    res.status(400).json({ error: err.message });
  }
});

/**
 * Callable function for admins to update device thresholds.
 * Requires authentication with admin custom claim.
 */
export const setDeviceThresholds = functions.https.onCall(async (data, context) => {
  // Verify admin
  if (!context.auth?.token?.admin) {
    throw new functions.https.HttpsError(
      "permission-denied",
      "Only admins can set device thresholds"
    );
  }

  const { deviceId, warnThresholdCm, alertThresholdCm, referenceDepthCm } = data;

  if (!deviceId || typeof deviceId !== "string") {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "deviceId is required"
    );
  }

  const thresholds: Record<string, number> = {};
  if (typeof warnThresholdCm === "number") thresholds.warnThresholdCm = warnThresholdCm;
  if (typeof alertThresholdCm === "number") thresholds.alertThresholdCm = alertThresholdCm;
  if (typeof referenceDepthCm === "number") thresholds.referenceDepthCm = referenceDepthCm;

  if (Object.keys(thresholds).length === 0) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "At least one threshold value is required"
    );
  }

  await admin.firestore().collection("devices").doc(deviceId).set(
    { thresholds },
    { merge: true }
  );

  console.log(`Admin ${context.auth.uid} updated thresholds for ${deviceId}:`, thresholds);

  return { success: true, deviceId, thresholds };
});

/**
 * Scheduled function to clean up old readings and alerts.
 * Runs daily. Deletes documents past their TTL.
 * This is a fallback in case Firestore TTL policies are not configured.
 */
export const cleanupOldData = functions.pubsub
  .schedule("every 24 hours")
  .onRun(async () => {
    const now = admin.firestore.Timestamp.now();
    const db = admin.firestore();

    // Clean old readings
    const readingsQuery = db.collectionGroup("points").where("_ttl", "<", now).limit(500);
    let deleted = 0;
    let snap = await readingsQuery.get();
    while (snap.size > 0) {
      const batch = db.batch();
      snap.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
      deleted += snap.size;
      snap = await readingsQuery.get();
    }

    // Clean old alerts
    const alertsQuery = db.collectionGroup("events").where("_ttl", "<", now).limit(500);
    let alertsDeleted = 0;
    snap = await alertsQuery.get();
    while (snap.size > 0) {
      const batch = db.batch();
      snap.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
      alertsDeleted += snap.size;
      snap = await alertsQuery.get();
    }

    console.log(`Cleanup: deleted ${deleted} readings, ${alertsDeleted} alert events`);
  });
