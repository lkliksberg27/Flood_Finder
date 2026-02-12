"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  collection,
  doc,
  onSnapshot,
  query,
  orderBy,
  limit,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Device, ReadingPoint } from "@/types";
import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { timeAgo } from "@/lib/utils";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

export default function DeviceDetailPage() {
  const params = useParams();
  const deviceId = params.id as string;

  const [device, setDevice] = useState<Device | null>(null);
  const [readings, setReadings] = useState<ReadingPoint[]>([]);
  const [timeRange, setTimeRange] = useState<"1h" | "24h">("1h");

  // Listen to device doc
  useEffect(() => {
    const unsub = onSnapshot(doc(db, "devices", deviceId), (snap) => {
      if (snap.exists()) {
        setDevice(snap.data() as Device);
      }
    });
    return () => unsub();
  }, [deviceId]);

  // Listen to readings
  useEffect(() => {
    const cutoff = timeRange === "1h"
      ? Math.floor(Date.now() / 1000) - 3600
      : Math.floor(Date.now() / 1000) - 86400;

    const q = query(
      collection(db, "readings", deviceId, "points"),
      where("ts", ">=", cutoff),
      orderBy("ts", "desc"),
      limit(500)
    );

    const unsub = onSnapshot(q, (snap) => {
      const pts: ReadingPoint[] = [];
      snap.forEach((d) => pts.push(d.data() as ReadingPoint));
      // Sort ascending for charts
      pts.sort((a, b) => a.ts - b.ts);
      setReadings(pts);
    });
    return () => unsub();
  }, [deviceId, timeRange]);

  const statusVariant = (s: string) => {
    if (s === "OK") return "ok" as const;
    if (s === "WARN") return "warn" as const;
    return "alert" as const;
  };

  const chartData = readings.map((r) => ({
    time: new Date(r.ts * 1000).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
    floodHeightCm: r.floodHeightCm,
    batteryV: r.batteryV,
    distanceCm: r.distanceCm,
  }));

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold">{device?.name || deviceId}</h1>
          {device?.latest?.status && (
            <Badge variant={statusVariant(device.latest.status)}>
              {device.latest.status}
            </Badge>
          )}
        </div>

        {/* Stats grid */}
        {device?.latest && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard
              label="Flood Height"
              value={`${device.latest.lastReadingSummary.floodHeightCm.toFixed(1)} cm`}
            />
            <StatCard
              label="Battery"
              value={`${device.latest.batteryV.toFixed(2)} V`}
              alert={(device.latest.batteryV ?? 5) < 3.3}
            />
            <StatCard
              label="RSSI / SNR"
              value={`${device.latest.rssi ?? "—"} / ${device.latest.snr ?? "—"}`}
            />
            <StatCard
              label="Last Seen"
              value={device.latest.lastIso ? timeAgo(device.latest.lastIso) : "Never"}
            />
          </div>
        )}

        {/* Time range toggle */}
        <div className="flex gap-2">
          <button
            className={`rounded-md px-3 py-1 text-sm ${timeRange === "1h" ? "bg-primary text-primary-foreground" : "bg-muted"}`}
            onClick={() => setTimeRange("1h")}
          >
            Last 1h
          </button>
          <button
            className={`rounded-md px-3 py-1 text-sm ${timeRange === "24h" ? "bg-primary text-primary-foreground" : "bg-muted"}`}
            onClick={() => setTimeRange("24h")}
          >
            Last 24h
          </button>
        </div>

        {/* Flood Height Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Flood Height (cm)</CardTitle>
          </CardHeader>
          <CardContent>
            {chartData.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">
                No data for this time range
              </p>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="time" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="floodHeightCm"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    dot={false}
                    name="Flood Height (cm)"
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Battery Trend Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Battery Voltage (V)</CardTitle>
          </CardHeader>
          <CardContent>
            {chartData.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">
                No data for this time range
              </p>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="time" tick={{ fontSize: 12 }} />
                  <YAxis domain={[3, 4.3]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="batteryV"
                    stroke="#22c55e"
                    strokeWidth={2}
                    dot={false}
                    name="Battery (V)"
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Recent packets list */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Packets</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="border-b">
                  <tr>
                    <th className="px-2 py-2 text-left">Time</th>
                    <th className="px-2 py-2 text-left">Status</th>
                    <th className="px-2 py-2 text-left">Flood (cm)</th>
                    <th className="px-2 py-2 text-left">Dist (cm)</th>
                    <th className="px-2 py-2 text-left">Battery</th>
                  </tr>
                </thead>
                <tbody>
                  {[...readings].reverse().slice(0, 50).map((r, i) => (
                    <tr key={i} className="border-b">
                      <td className="px-2 py-1.5">
                        {new Date(r.ts * 1000).toLocaleTimeString()}
                      </td>
                      <td className="px-2 py-1.5">
                        <Badge variant={statusVariant(r.status)} className="text-[10px]">
                          {r.status}
                        </Badge>
                      </td>
                      <td className="px-2 py-1.5">{r.floodHeightCm.toFixed(1)}</td>
                      <td className="px-2 py-1.5">{r.distanceCm.toFixed(1)}</td>
                      <td className="px-2 py-1.5">{r.batteryV.toFixed(2)} V</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Thresholds info */}
        {device?.thresholds && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Device Thresholds</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-4 text-sm">
                <div>
                  <div className="text-muted-foreground">Warn</div>
                  <div className="font-medium">
                    {device.thresholds.warnThresholdCm} cm
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">Alert</div>
                  <div className="font-medium">
                    {device.thresholds.alertThresholdCm} cm
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">Ref Depth</div>
                  <div className="font-medium">
                    {device.thresholds.referenceDepthCm} cm
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}

function StatCard({
  label,
  value,
  alert,
}: {
  label: string;
  value: string;
  alert?: boolean;
}) {
  return (
    <div className="rounded-lg border p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`text-lg font-bold ${alert ? "text-red-600" : ""}`}>
        {value}
      </div>
    </div>
  );
}
