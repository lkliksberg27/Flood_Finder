"use client";

import { useState } from "react";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import Link from "next/link";

/**
 * Safe Route — MVP Stub
 *
 * DESIGN NOTES (for full implementation):
 * 1. User inputs Start + End (address or lat/lng).
 * 2. App queries public/latest for all ALERT and WARN devices.
 * 3. Generate "hazard zones" as circles around each sensor:
 *    - ALERT: radius ~200m
 *    - WARN: radius ~100m
 * 4. Request route from Mapbox Directions API.
 * 5. Check if route intersects any hazard circles.
 * 6. If intersections found, request alternative routes via Mapbox
 *    with exclude parameter or waypoints that avoid hazard zones.
 * 7. Display routes on Mapbox map with hazard circles overlaid.
 *
 * TODO: Implement Mapbox Directions integration
 * TODO: Implement circle-route intersection check (Turf.js)
 * TODO: Implement alternative route finding with avoidance
 * TODO: Add geocoding for address inputs (Mapbox Geocoding API)
 */
export default function RoutePage() {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>Safe Route Finder</CardTitle>
          <CardDescription>
            Find a route that avoids flooded areas. This feature is coming soon.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Start</label>
            <Input
              value={start}
              onChange={(e) => setStart(e.target.value)}
              placeholder="Enter start address or lat,lng"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Destination</label>
            <Input
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              placeholder="Enter destination address or lat,lng"
            />
          </div>
          <Button disabled className="w-full">
            Find Safe Route (Coming Soon)
          </Button>

          <div className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">
            <p className="font-medium">How it will work:</p>
            <ul className="mt-2 list-inside list-disc space-y-1">
              <li>Fetches flood data from all active sensors</li>
              <li>Creates hazard zones around ALERT/WARN sensors</li>
              <li>Uses Mapbox Directions API for routing</li>
              <li>Picks the route that best avoids hazard zones</li>
            </ul>
          </div>

          <Link href="/map" className="block text-center text-sm text-primary hover:underline">
            Back to Map
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
