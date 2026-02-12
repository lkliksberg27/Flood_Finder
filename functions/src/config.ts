/**
 * Configuration constants for Flood Finder Cloud Functions.
 * Values come from environment variables or Firebase Functions config.
 */

export const CONFIG = {
  /** Default flood thresholds (cm) — used when device has no custom thresholds */
  DEFAULT_WARN_THRESHOLD_CM: 5.0,
  DEFAULT_ALERT_THRESHOLD_CM: 15.0,

  /** Default reference depth (cm) — distance from sensor to ground when no water */
  DEFAULT_REFERENCE_DEPTH_CM: 200.0,

  /** Raw readings TTL in days */
  READINGS_TTL_DAYS: 7,

  /** Alert events TTL in days */
  ALERTS_TTL_DAYS: 90,

  /** Webhook auth — set via environment variables */
  WEBHOOK_SECRET_HEADER: process.env.WEBHOOK_SECRET_HEADER || "X-Downlink-Apikey",
  WEBHOOK_SECRET_VALUE: process.env.WEBHOOK_SECRET || "",
  WEBHOOK_HMAC_SECRET: process.env.WEBHOOK_HMAC_SECRET || "",

  /** Use HMAC verification instead of shared-secret header */
  USE_HMAC: process.env.USE_HMAC === "true",
} as const;

export type FloodStatus = "OK" | "WARN" | "ALERT";
