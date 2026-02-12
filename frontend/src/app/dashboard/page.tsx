"use client";

import { useEffect, useState } from "react";
import { collection, onSnapshot, doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Device } from "@/types";
import AdminLayout from "@/components/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { timeAgo } from "@/lib/utils";
import Link from "next/link";

type FilterType = "all" | "OK" | "WARN" | "ALERT" | "low-battery" | "offline";

export default function DashboardPage() {
  const [devices, setDevices] = useState<(Device & { id: string })[]>([]);
  const [filter, setFilter] = useState<FilterType>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [thresholdForm, setThresholdForm] = useState({
    warnThresholdCm: 5,
    alertThresholdCm: 15,
    referenceDepthCm: 200,
  });

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, "devices"),
      (snapshot) => {
        const devs: (Device & { id: string })[] = [];
        snapshot.forEach((d) => {
          devs.push({ id: d.id, ...d.data() } as Device & { id: string });
        });
        // Sort: ALERT first, then WARN, then OK
        devs.sort((a, b) => {
          const order = { ALERT: 0, WARN: 1, OK: 2 };
          const aOrder = order[a.latest?.status] ?? 3;
          const bOrder = order[b.latest?.status] ?? 3;
          return aOrder - bOrder;
        });
        setDevices(devs);
      }
    );
    return () => unsub();
  }, []);

  const filteredDevices = devices.filter((d) => {
    if (filter === "all") return true;
    if (filter === "OK" || filter === "WARN" || filter === "ALERT") {
      return d.latest?.status === filter;
    }
    if (filter === "low-battery") {
      return (d.latest?.batteryV ?? 5) < 3.3;
    }
    if (filter === "offline") {
      if (!d.latest?.lastIso) return true;
      const lastSeen = new Date(d.latest.lastIso).getTime();
      return Date.now() - lastSeen > 5 * 60 * 1000; // 5 min
    }
    return true;
  });

  const handleSaveThresholds = async (deviceId: string) => {
    try {
      await updateDoc(doc(db, "devices", deviceId), {
        thresholds: thresholdForm,
      });
      setEditingId(null);
    } catch (err) {
      console.error("Error updating thresholds:", err);
    }
  };

  const statusVariant = (s: string) => {
    if (s === "OK") return "ok" as const;
    if (s === "WARN") return "warn" as const;
    return "alert" as const;
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-bold">Device Dashboard</h1>
          <div className="flex flex-wrap gap-2">
            {(
              ["all", "ALERT", "WARN", "OK", "low-battery", "offline"] as FilterType[]
            ).map((f) => (
              <Button
                key={f}
                variant={filter === f ? "default" : "outline"}
                size="sm"
                onClick={() => setFilter(f)}
              >
                {f === "all" ? "All" : f === "low-battery" ? "Low Battery" : f === "offline" ? "Offline" : f}
              </Button>
            ))}
          </div>
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <SummaryCard
            label="Total"
            value={devices.length}
            className="bg-blue-50"
          />
          <SummaryCard
            label="OK"
            value={devices.filter((d) => d.latest?.status === "OK").length}
            className="bg-green-50"
          />
          <SummaryCard
            label="Warning"
            value={devices.filter((d) => d.latest?.status === "WARN").length}
            className="bg-amber-50"
          />
          <SummaryCard
            label="Alert"
            value={devices.filter((d) => d.latest?.status === "ALERT").length}
            className="bg-red-50"
          />
        </div>

        {/* Device table */}
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Device</th>
                <th className="px-4 py-3 text-left font-medium">Status</th>
                <th className="px-4 py-3 text-left font-medium">Flood (cm)</th>
                <th className="px-4 py-3 text-left font-medium">Battery</th>
                <th className="px-4 py-3 text-left font-medium">RSSI/SNR</th>
                <th className="px-4 py-3 text-left font-medium">Last Seen</th>
                <th className="px-4 py-3 text-left font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredDevices.map((d) => (
                <tr key={d.id} className="border-b hover:bg-muted/30">
                  <td className="px-4 py-3 font-medium">
                    <Link
                      href={`/device/${d.id}`}
                      className="text-primary hover:underline"
                    >
                      {d.name || d.id}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={statusVariant(d.latest?.status)}>
                      {d.latest?.status ?? "N/A"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    {d.latest?.lastReadingSummary?.floodHeightCm?.toFixed(1) ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        (d.latest?.batteryV ?? 5) < 3.3
                          ? "text-red-600 font-semibold"
                          : ""
                      }
                    >
                      {d.latest?.batteryV?.toFixed(2) ?? "—"} V
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {d.latest?.rssi ?? "—"} / {d.latest?.snr ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {d.latest?.lastIso ? timeAgo(d.latest.lastIso) : "Never"}
                  </td>
                  <td className="px-4 py-3">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingId(d.id);
                        setThresholdForm({
                          warnThresholdCm: d.thresholds?.warnThresholdCm ?? 5,
                          alertThresholdCm: d.thresholds?.alertThresholdCm ?? 15,
                          referenceDepthCm: d.thresholds?.referenceDepthCm ?? 200,
                        });
                      }}
                    >
                      Edit
                    </Button>
                  </td>
                </tr>
              ))}
              {filteredDevices.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    No devices match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Threshold editor modal */}
        {editingId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
            <div className="mx-4 w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
              <h3 className="mb-4 text-lg font-bold">
                Edit Thresholds — {editingId}
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="text-sm font-medium">
                    Warn Threshold (cm)
                  </label>
                  <Input
                    type="number"
                    step="0.1"
                    value={thresholdForm.warnThresholdCm}
                    onChange={(e) =>
                      setThresholdForm({
                        ...thresholdForm,
                        warnThresholdCm: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">
                    Alert Threshold (cm)
                  </label>
                  <Input
                    type="number"
                    step="0.1"
                    value={thresholdForm.alertThresholdCm}
                    onChange={(e) =>
                      setThresholdForm({
                        ...thresholdForm,
                        alertThresholdCm: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">
                    Reference Depth (cm)
                  </label>
                  <Input
                    type="number"
                    step="0.1"
                    value={thresholdForm.referenceDepthCm}
                    onChange={(e) =>
                      setThresholdForm({
                        ...thresholdForm,
                        referenceDepthCm: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <Button
                  className="flex-1"
                  onClick={() => handleSaveThresholds(editingId)}
                >
                  Save
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setEditingId(null)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

function SummaryCard({
  label,
  value,
  className,
}: {
  label: string;
  value: number;
  className?: string;
}) {
  return (
    <div className={`rounded-lg p-4 ${className}`}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-bold">{value}</div>
    </div>
  );
}
