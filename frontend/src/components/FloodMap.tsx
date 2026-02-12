"use client";

import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { PublicDevice } from "@/types";
import { statusColor, timeAgo } from "@/lib/utils";

interface FloodMapProps {
  devices: PublicDevice[];
  onSelectDevice: (device: PublicDevice) => void;
}

// Golden Beach center
const DEFAULT_CENTER: [number, number] = [-80.1209, 25.9661];
const DEFAULT_ZOOM = 14;

export default function FloodMap({ devices, onSelectDevice }: FloodMapProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);

  useEffect(() => {
    if (!mapContainer.current) return;

    mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "";

    map.current = new mapboxgl.Map({
      container: mapContainer.current,
      style: "mapbox://styles/mapbox/light-v11",
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
    });

    map.current.addControl(new mapboxgl.NavigationControl(), "top-right");
    map.current.addControl(
      new mapboxgl.GeolocateControl({ trackUserLocation: true }),
      "top-right"
    );

    return () => {
      map.current?.remove();
    };
  }, []);

  // Update markers when devices change
  useEffect(() => {
    if (!map.current) return;

    // Remove old markers
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    devices.forEach((device) => {
      if (!device.gps) return;

      // Create a colored circle marker
      const el = document.createElement("div");
      el.className = "flood-marker";
      el.style.width = "24px";
      el.style.height = "24px";
      el.style.borderRadius = "50%";
      el.style.backgroundColor = statusColor(device.status);
      el.style.border = "3px solid white";
      el.style.boxShadow = "0 2px 6px rgba(0,0,0,0.3)";
      el.style.cursor = "pointer";

      // Pulse animation for ALERT
      if (device.status === "ALERT") {
        el.style.animation = "pulse 1.5s ease-in-out infinite";
      }

      const marker = new mapboxgl.Marker(el)
        .setLngLat([device.gps.lng, device.gps.lat])
        .addTo(map.current!);

      el.addEventListener("click", () => onSelectDevice(device));

      markersRef.current.push(marker);
    });
  }, [devices, onSelectDevice]);

  return (
    <>
      <style jsx global>{`
        @keyframes pulse {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.3); opacity: 0.8; }
        }
      `}</style>
      <div ref={mapContainer} className="h-full w-full" />
    </>
  );
}
