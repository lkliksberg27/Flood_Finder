/**
 * Webhook authentication utilities.
 * Supports shared-secret header and HMAC signature verification.
 */

import * as crypto from "crypto";
import { CONFIG } from "./config";

/**
 * Verify the incoming webhook request using either shared secret header
 * or HMAC signature, depending on configuration.
 *
 * Returns true if the request is authentic.
 */
export function verifyWebhook(
  headers: Record<string, string | string[] | undefined>,
  rawBody: string | Buffer
): boolean {
  if (CONFIG.USE_HMAC && CONFIG.WEBHOOK_HMAC_SECRET) {
    return verifyHmac(headers, rawBody);
  }

  if (CONFIG.WEBHOOK_SECRET_VALUE) {
    return verifySharedSecret(headers);
  }

  // No authentication configured — reject in production, allow in emulator
  if (process.env.FUNCTIONS_EMULATOR === "true") {
    return true;
  }

  console.warn("No webhook authentication configured — rejecting request");
  return false;
}

function verifySharedSecret(
  headers: Record<string, string | string[] | undefined>
): boolean {
  const headerName = CONFIG.WEBHOOK_SECRET_HEADER.toLowerCase();
  const value = headers[headerName];
  const headerStr = Array.isArray(value) ? value[0] : value;
  return headerStr === CONFIG.WEBHOOK_SECRET_VALUE;
}

function verifyHmac(
  headers: Record<string, string | string[] | undefined>,
  rawBody: string | Buffer
): boolean {
  const sigHeader = headers["x-tts-signature"] || headers["x-signature"];
  const sig = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
  if (!sig) return false;

  const expected = crypto
    .createHmac("sha256", CONFIG.WEBHOOK_HMAC_SECRET)
    .update(rawBody)
    .digest("hex");

  return crypto.timingSafeEqual(
    Buffer.from(sig, "hex"),
    Buffer.from(expected, "hex")
  );
}
