import { useState, useCallback } from "react";
import type { ResourceTab } from "@/types/resourceTab";

export interface FloatingWindow {
  id: string;
  tab: ResourceTab;
  position: { x: number; y: number };
  size: { width: number; height: number };
  zIndex: number;
}

let zCounter = 100;

function nextZ() {
  return ++zCounter;
}

/** The layer of the front-most floating window, for anything that must open above it. */
export function topFloatingZIndex() {
  return zCounter;
}

function staggeredPosition(index: number) {
  const offset = index * 30;
  return {
    x: Math.max(20, (window.innerWidth - 640) / 2 + offset),
    y: Math.max(20, (window.innerHeight - 480) / 2 + offset),
  };
}

export function useFloatingWindows() {
  const [windows, setWindows] = useState<FloatingWindow[]>([]);

  const openWindow = useCallback((tab: ResourceTab) => {
    setWindows((prev) => {
      const existing = prev.find((w) => w.id === tab.id);
      if (existing) {
        return prev.map((w) => w.id === tab.id ? { ...w, zIndex: nextZ() } : w);
      }
      return [
        ...prev,
        {
          id: tab.id,
          tab,
          position: staggeredPosition(prev.length),
          size: { width: 640, height: 480 },
          zIndex: nextZ(),
        },
      ];
    });
  }, []);

  const closeWindow = useCallback((id: string) => {
    setWindows((prev) => prev.filter((w) => w.id !== id));
  }, []);

  const bringToFront = useCallback((id: string) => {
    setWindows((prev) => prev.map((w) => w.id === id ? { ...w, zIndex: nextZ() } : w));
  }, []);

  const updatePosition = useCallback((id: string, position: { x: number; y: number }) => {
    setWindows((prev) => prev.map((w) => w.id === id ? { ...w, position } : w));
  }, []);

  const updateSize = useCallback((id: string, size: { width: number; height: number }) => {
    setWindows((prev) => prev.map((w) => w.id === id ? { ...w, size } : w));
  }, []);

  return { windows, openWindow, closeWindow, bringToFront, updatePosition, updateSize };
}
