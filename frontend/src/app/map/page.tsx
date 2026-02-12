"use client";

import { useEffect, useState, useCallback } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { PublicDevice } from "@/types";
import FloodMap from "@/components/FloodMap";
import { Sheet } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { timeAgo } from "@/lib/utils";
import Link from "next/link";

export default function MapPage() {
  const [devices, setDevices] = useState<PublicDevice[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<PublicDevice | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Single query to public/latest/devices — realtime listener
    const unsub = onSnapshot(
      collection(db, "public", "latest", "devices"),
      (snapshot) => {
        const devs: PublicDevice[] = [];
        snapshot.forEach((doc) => {
          devs.push({ ...doc.data(), deviceId: doc.id } as PublicDevice);
        });
        setDevices(devs);
        setLoading(false);
      },
      (error) => {
        console.error("Error fetching public devices:", error);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const handleSelect = useCallback((device: PublicDevice) => {
    setSelectedDevice(device);
  }, []);

  const statusVariant = (s: string) => {
    if (s === "OK") return "ok" as const;
    if (s === "WARN") return "warn" as const;
    return "alert" as const;
  };

  return (
    <div className="relative h-screen w-full">
      {/* Header bar */}
      <div className="absolute left-0 right-0 top-0 z-10 flex items-center justify-between bg-white/90 px-4 py-3 backdrop-blur-sm">
        <h1 className="text-lg font-bold">Flood Finder</h1>
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <span>{devices.length} sensors</span>
          <Link href="/login" className="text-primary hover:underline">
            Admin
          </Link>
        </div>
      </div>

      {/* Map */}
      {loading ? (
        <div className="flex h-full items-center justify-center">
          <p className="text-muted-foreground">Loading sensors...</p>
        </div>
      ) : (
        <FloodMap devices={devices} onSelectDevice={handleSelect} />
      )}

      {/* Legend */}
      <div className="absolute bottom-6 left-4 z-10 rounded-lg bg-white/90 p-3 text-xs shadow backdrop-blur-sm">
        <div className="mb-1 font-semibold">Status</div>
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-full bg-green-500" /> OK
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-full bg-amber-500" /> Warning
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-full bg-red-500" /> Alert
          </div>
        </div>
      </div>

      {/* Device detail sheet */}
      <Sheet open={!!selectedDevice} onClose={() => setSelectedDevice(null)}>
        {selectedDevice && (
          <div className="space-y-4">
            <div>
              <h2 className="text-xl font-bold">{selectedDevice.deviceId}</h2>
              <Badge variant={statusVariant(selectedDevice.status)}>
                {selectedDevice.status}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-muted p-3">
                <div className="text-xs text-muted-foreground">Flood Height</div>
                <div className="text-lg font-bold">
                  {selectedDevice.floodHeightCm.toFixed(1)} cm
                </div>
              </div>
              <div className="rounded-lg bg-muted p-3">
                <div className="text-xs text-muted-foreground">Battery</div>
                <div className="text-lg font-bold">
                  {selectedDevice.batteryV.toFixed(2)} V
                </div>
              </div>
              <div className="rounded-lg bg-muted p-3 col-span-2">
                <div className="text-xs text-muted-foreground">Last Seen</div>
                <div className="text-lg font-bold">
                  {selectedDevice.lastIso
                    ? timeAgo(selectedDevice.lastIso)
                    : "Unknown"}
                </div>
              </div>
            </div>

            <Link
              href={`/device/${selectedDevice.deviceId}`}
              className="block w-full rounded-md bg-primary py-2 text-center text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              View Details
            </Link>
          </div>
        )}
      </Sheet>
    </div>
  );
}
