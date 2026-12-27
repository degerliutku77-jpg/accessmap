import type { MobilityType, SegmentStatus } from "@/lib/routing/types";

export const STATUS_COLORS: Record<SegmentStatus, string> = {
  green: "#16a34a",
  orange: "#ea580c",
  red: "#dc2626",
  gray: "#64748b",
};

export const STATUS_LABELS: Record<SegmentStatus, string> = {
  green: "Ölçülmüş ve uygun",
  orange: "Koşullu / doğrulanmalı",
  red: "Kriterlerinize uymuyor",
  gray: "Yeterli veri yok",
};

export const STATUS_SHORT: Record<SegmentStatus, string> = {
  green: "Uygun",
  orange: "Koşullu",
  red: "Uygun değil",
  gray: "Veri yok",
};

/**
 * Tahmini ortalama hız (km/sa). Süre tahmini için kaba değerlerdir;
 * eğim/zemin etkisi dahil değildir, bu yüzden arayüzde "yaklaşık" olarak gösterilir.
 */
export const PROFILE_SPEED_KMH: Record<MobilityType, number> = { manual: 3.5, powered: 6, assisted: 3, visual: 3.5, hearing: 4.5 };

export const fmtLen = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} km` : `${Math.round(m)} m`);
export const pct = (r: number) => `%${Math.round(r * 100)}`;
export function fmtDuration(meters: number, mobility: MobilityType) {
  const min = Math.max(1, Math.round((meters / 1000 / PROFILE_SPEED_KMH[mobility]) * 60));
  return min >= 60 ? `${Math.floor(min / 60)} sa ${min % 60} dk` : `${min} dk`;
}
export const scoreColor = (s: number | null) => (s === null ? "#64748b" : s >= 70 ? "#16a34a" : s >= 40 ? "#ea580c" : "#dc2626");
