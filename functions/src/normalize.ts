/**
 * Normalize a TTS (The Things Stack) uplink payload into the canonical
 * Flood Finder reading schema.
 *
 * Supports both TTS v3 Application Server webhook format and a simplified
 * "flat" format for testing.
 */

import { CONFIG, FloodStatus } from "./config";

/** Canonical normalized reading */
export interface NormalizedReading {
  deviceId: string;
  ts: number;           // unix seconds
  iso: string;          // ISO-8601
  gps: { lat: number; lng: number; accM: number } | null;
  distanceCm: number;
  waterDepthCm: number;
  floodHeightCm: number;
  batteryV: number;
  status: FloodStatus;
  rssi: number | null;
  snr: number | null;
}

export interface DeviceThresholds {
  warnThresholdCm: number;
  alertThresholdCm: number;
  referenceDepthCm: number;
}

const DEFAULT_THRESHOLDS: DeviceThresholds = {
  warnThresholdCm: CONFIG.DEFAULT_WARN_THRESHOLD_CM,
  alertThresholdCm: CONFIG.DEFAULT_ALERT_THRESHOLD_CM,
  referenceDepthCm: CONFIG.DEFAULT_REFERENCE_DEPTH_CM,
};

/**
 * Compute flood status from floodHeightCm.
 */
export function computeStatus(
  floodHeightCm: number,
  thresholds: DeviceThresholds
): FloodStatus {
  if (floodHeightCm >= thresholds.alertThresholdCm) return "ALERT";
  if (floodHeightCm >= thresholds.warnThresholdCm) return "WARN";
  return "OK";
}

/**
 * Extract device ID from TTS payload.
 * TTS v3 puts it under end_device_ids.device_id.
 * Our flat test format puts it at top-level deviceId or device_id.
 */
function extractDeviceId(payload: any): string | null {
  // TTS v3
  if (payload.end_device_ids?.device_id) {
    return payload.end_device_ids.device_id;
  }
  // Flat format
  if (payload.deviceId) return payload.deviceId;
  if (payload.device_id) return payload.device_id;
  return null;
}

/**
 * Extract timestamp (unix seconds) from TTS payload.
 */
function extractTimestamp(payload: any): number {
  // TTS v3: received_at is ISO string
  if (payload.received_at) {
    return Math.floor(new Date(payload.received_at).getTime() / 1000);
  }
  // TTS v3 uplink_message.received_at
  if (payload.uplink_message?.received_at) {
    return Math.floor(
      new Date(payload.uplink_message.received_at).getTime() / 1000
    );
  }
  // Flat format
  if (payload.ts) return payload.ts;
  // Fallback to now
  return Math.floor(Date.now() / 1000);
}

/**
 * Extract decoded payload fields.
 * TTS v3 puts decoded payload under uplink_message.decoded_payload.
 * Flat format puts them at the top level.
 */
function extractDecodedFields(payload: any): Record<string, any> {
  if (payload.uplink_message?.decoded_payload) {
    return payload.uplink_message.decoded_payload;
  }
  // Flat: fields are at root
  return payload;
}

/**
 * Extract GPS from TTS or flat payload.
 */
function extractGps(
  payload: any,
  decoded: Record<string, any>
): NormalizedReading["gps"] {
  // TTS v3 locations
  const locations = payload.uplink_message?.locations;
  if (locations) {
    const loc =
      locations.user || locations.frm_payload || Object.values(locations)[0];
    if (loc && typeof (loc as any).latitude === "number") {
      return {
        lat: (loc as any).latitude,
        lng: (loc as any).longitude,
        accM: (loc as any).accuracy ?? 0,
      };
    }
  }

  // Flat gps object
  if (decoded.gps && typeof decoded.gps.lat === "number") {
    return {
      lat: decoded.gps.lat,
      lng: decoded.gps.lng,
      accM: decoded.gps.accM ?? 0,
    };
  }

  // Flat lat/lng at root
  if (typeof decoded.lat === "number" && typeof decoded.lng === "number") {
    return { lat: decoded.lat, lng: decoded.lng, accM: decoded.accM ?? 0 };
  }

  return null;
}

/**
 * Extract RSSI/SNR from TTS metadata.
 */
function extractRadioMeta(payload: any): { rssi: number | null; snr: number | null } {
  const rxMeta = payload.uplink_message?.rx_metadata;
  if (Array.isArray(rxMeta) && rxMeta.length > 0) {
    // Use the best (first) gateway
    return {
      rssi: rxMeta[0].rssi ?? null,
      snr: rxMeta[0].snr ?? null,
    };
  }
  return {
    rssi: payload.rssi ?? null,
    snr: payload.snr ?? null,
  };
}

/**
 * Main normalization function.
 * Throws if the payload is unparseable.
 */
export function normalizePayload(
  raw: any,
  thresholds?: Partial<DeviceThresholds>
): NormalizedReading {
  const deviceId = extractDeviceId(raw);
  if (!deviceId) {
    throw new Error("Missing device ID in payload");
  }

  const ts = extractTimestamp(raw);
  const iso = new Date(ts * 1000).toISOString();
  const decoded = extractDecodedFields(raw);
  const gps = extractGps(raw, decoded);
  const { rssi, snr } = extractRadioMeta(raw);

  // Merge thresholds with defaults
  const t: DeviceThresholds = { ...DEFAULT_THRESHOLDS, ...thresholds };

  // Distance from ultrasonic sensor to water surface
  const distanceCm = parseFloat(decoded.distanceCm ?? decoded.distance_cm ?? "0");
  if (isNaN(distanceCm)) {
    throw new Error("Invalid distanceCm value");
  }

  // Water depth: might be provided directly or we derive it
  let waterDepthCm: number;
  if (decoded.waterDepthCm !== undefined || decoded.water_depth_cm !== undefined) {
    waterDepthCm = parseFloat(decoded.waterDepthCm ?? decoded.water_depth_cm);
  } else {
    // Derive: referenceDepth - distanceCm = water depth on the ground
    waterDepthCm = Math.max(0, t.referenceDepthCm - distanceCm);
  }

  // Flood height: how much above "normal" ground level
  let floodHeightCm: number;
  if (decoded.floodHeightCm !== undefined || decoded.flood_height_cm !== undefined) {
    floodHeightCm = parseFloat(decoded.floodHeightCm ?? decoded.flood_height_cm);
  } else {
    floodHeightCm = Math.max(0, t.referenceDepthCm - distanceCm);
  }

  const batteryV = parseFloat(decoded.batteryV ?? decoded.battery_v ?? "0");

  const status = computeStatus(floodHeightCm, t);

  return {
    deviceId,
    ts,
    iso,
    gps,
    distanceCm,
    waterDepthCm,
    floodHeightCm,
    batteryV,
    status,
    rssi,
    snr,
  };
}
