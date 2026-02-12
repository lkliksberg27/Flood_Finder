import { normalizePayload, computeStatus, DeviceThresholds } from "./normalize";

describe("computeStatus", () => {
  const thresholds: DeviceThresholds = {
    warnThresholdCm: 5,
    alertThresholdCm: 15,
    referenceDepthCm: 200,
  };

  it("returns OK when floodHeight below warn", () => {
    expect(computeStatus(0, thresholds)).toBe("OK");
    expect(computeStatus(4.9, thresholds)).toBe("OK");
  });

  it("returns WARN at exactly warn threshold", () => {
    expect(computeStatus(5, thresholds)).toBe("WARN");
    expect(computeStatus(10, thresholds)).toBe("WARN");
    expect(computeStatus(14.9, thresholds)).toBe("WARN");
  });

  it("returns ALERT at or above alert threshold", () => {
    expect(computeStatus(15, thresholds)).toBe("ALERT");
    expect(computeStatus(100, thresholds)).toBe("ALERT");
  });
});

describe("normalizePayload", () => {
  it("normalizes a flat test payload", () => {
    const raw = {
      deviceId: "FF-001",
      ts: 1700000000,
      distanceCm: 180,
      batteryV: 3.92,
      gps: { lat: 25.9661, lng: -80.1209, accM: 6 },
      rssi: -108,
      snr: 5.2,
    };

    const result = normalizePayload(raw, { referenceDepthCm: 200 });
    expect(result.deviceId).toBe("FF-001");
    expect(result.ts).toBe(1700000000);
    expect(result.iso).toBe("2023-11-14T22:13:20.000Z");
    expect(result.gps).toEqual({ lat: 25.9661, lng: -80.1209, accM: 6 });
    expect(result.distanceCm).toBe(180);
    expect(result.waterDepthCm).toBe(20); // 200 - 180
    expect(result.floodHeightCm).toBe(20);
    expect(result.batteryV).toBe(3.92);
    expect(result.status).toBe("ALERT"); // 20 >= 15
    expect(result.rssi).toBe(-108);
    expect(result.snr).toBe(5.2);
  });

  it("normalizes a TTS v3 payload", () => {
    const raw = {
      end_device_ids: { device_id: "FF-012" },
      received_at: "2026-02-12T15:20:01Z",
      uplink_message: {
        decoded_payload: {
          distanceCm: 190,
          batteryV: 3.85,
        },
        rx_metadata: [{ rssi: -95, snr: 8.5 }],
        locations: {
          user: { latitude: 25.9661, longitude: -80.1209, accuracy: 10 },
        },
      },
    };

    const result = normalizePayload(raw);
    expect(result.deviceId).toBe("FF-012");
    expect(result.iso).toBe("2026-02-12T15:20:01.000Z");
    expect(result.gps).toEqual({ lat: 25.9661, lng: -80.1209, accM: 10 });
    expect(result.distanceCm).toBe(190);
    expect(result.floodHeightCm).toBe(10); // 200 - 190
    expect(result.batteryV).toBe(3.85);
    expect(result.status).toBe("WARN"); // 10 >= 5 && < 15
    expect(result.rssi).toBe(-95);
    expect(result.snr).toBe(8.5);
  });

  it("throws on missing device ID", () => {
    expect(() => normalizePayload({ distanceCm: 100 })).toThrow(
      "Missing device ID"
    );
  });

  it("returns OK status for no flooding", () => {
    const raw = {
      deviceId: "FF-003",
      distanceCm: 200, // exactly at reference depth -> 0cm flood
      batteryV: 4.1,
    };
    const result = normalizePayload(raw, { referenceDepthCm: 200 });
    expect(result.floodHeightCm).toBe(0);
    expect(result.status).toBe("OK");
  });

  it("handles null GPS gracefully", () => {
    const raw = {
      deviceId: "FF-004",
      distanceCm: 195,
      batteryV: 3.7,
    };
    const result = normalizePayload(raw);
    expect(result.gps).toBeNull();
  });

  it("clamps negative flood height to 0", () => {
    const raw = {
      deviceId: "FF-005",
      distanceCm: 250, // more than reference depth
      batteryV: 3.9,
    };
    const result = normalizePayload(raw, { referenceDepthCm: 200 });
    expect(result.floodHeightCm).toBe(0);
    expect(result.waterDepthCm).toBe(0);
    expect(result.status).toBe("OK");
  });

  it("uses provided waterDepthCm and floodHeightCm if present", () => {
    const raw = {
      deviceId: "FF-006",
      distanceCm: 150,
      waterDepthCm: 30,
      floodHeightCm: 12,
      batteryV: 3.5,
    };
    const result = normalizePayload(raw);
    expect(result.waterDepthCm).toBe(30);
    expect(result.floodHeightCm).toBe(12);
    expect(result.status).toBe("WARN"); // 12 >= 5, < 15
  });
});
