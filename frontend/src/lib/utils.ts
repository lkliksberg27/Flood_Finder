import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { FloodStatus } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Map flood status to a color string for map pins and badges */
export function statusColor(status: FloodStatus): string {
  switch (status) {
    case "OK":
      return "#22c55e"; // green-500
    case "WARN":
      return "#f59e0b"; // amber-500
    case "ALERT":
      return "#ef4444"; // red-500
    default:
      return "#6b7280"; // gray-500
  }
}

export function statusBgClass(status: FloodStatus): string {
  switch (status) {
    case "OK":
      return "bg-green-100 text-green-800";
    case "WARN":
      return "bg-amber-100 text-amber-800";
    case "ALERT":
      return "bg-red-100 text-red-800";
    default:
      return "bg-gray-100 text-gray-800";
  }
}

/** Format a Firestore timestamp or ISO string to a human-friendly relative time */
export function timeAgo(isoOrTs: string | number): string {
  const date = typeof isoOrTs === "number"
    ? new Date(isoOrTs * 1000)
    : new Date(isoOrTs);
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}
