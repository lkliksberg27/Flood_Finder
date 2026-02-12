/** Shared types for the Flood Finder frontend */

export type FloodStatus = "OK" | "WARN" | "ALERT";

/** Public device data shown on the map */
export interface PublicDevice {
  deviceId: string;
  gps: { lat: number; lng: number } | null;
  floodHeightCm: number;
  status: FloodStatus;
  batteryV: number;
  lastSeen: any; // Firestore Timestamp
  lastIso: string;
}

/** Full device document (admin only) */
export interface Device {
  name?: string;
  installedAt?: string;
  gps?: { lat: number; lng: number; accM?: number };
  thresholds?: {
    warnThresholdCm?: number;
    alertThresholdCm?: number;
    referenceDepthCm?: number;
  };
  isActive: boolean;
  latest: {
    lastTs: number;
    lastIso: string;
    lastReadingSummary: {
      distanceCm: number;
      waterDepthCm: number;
      floodHeightCm: number;
    };
    status: FloodStatus;
    batteryV: number;
    rssi: number | null;
    snr: number | null;
    lastSeen: any;
  };
}

/** Reading point from time-series subcollection */
export interface ReadingPoint {
  deviceId: string;
  ts: number;
  iso: string;
  distanceCm: number;
  waterDepthCm: number;
  floodHeightCm: number;
  batteryV: number;
  status: FloodStatus;
  rssi: number | null;
  snr: number | null;
}

/** Alert event */
export interface AlertEvent {
  deviceId: string;
  previousStatus: FloodStatus;
  newStatus: FloodStatus;
  floodHeightCm: number;
  ts: number;
  iso: string;
}
