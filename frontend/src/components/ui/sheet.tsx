"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

export function Sheet({ open, onClose, children }: SheetProps) {
  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40 bg-black/40" onClick={onClose} />
      {/* Panel */}
      <div
        className={cn(
          "fixed bottom-0 left-0 right-0 z-50 rounded-t-2xl bg-background p-6 shadow-xl",
          "max-h-[80vh] overflow-y-auto",
          "sm:left-auto sm:top-0 sm:bottom-0 sm:right-0 sm:w-96 sm:rounded-t-none sm:rounded-l-2xl"
        )}
      >
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-sm opacity-70 hover:opacity-100"
        >
          <X className="h-5 w-5" />
        </button>
        {children}
      </div>
    </>
  );
}
