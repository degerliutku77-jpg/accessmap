/** API girdi doğrulama yardımcıları */
import type { DataMode } from "../data/repo";
import { isValidBBox, type BBox } from "../osm/tiles";

export function parseMode(v: unknown, fallback: DataMode = "osm"): DataMode {
  return v === "demo" || v === "osm" || v === "all" ? v : fallback;
}

export function parseBBox(v: unknown): BBox | null {
  return isValidBBox(v) ? { south: v.south, west: v.west, north: v.north, east: v.east } : null;
}

export const isPt = (p: unknown): p is { lat: number; lng: number } =>
  !!p &&
  typeof (p as { lat: unknown }).lat === "number" &&
  typeof (p as { lng: unknown }).lng === "number" &&
  Number.isFinite((p as { lat: number }).lat) &&
  Number.isFinite((p as { lng: number }).lng);
