import type { UserProfile } from "./types";

/**
 * Hazır profiller. Eşikler, erişilebilirlik literatüründe sık kullanılan
 * değerlere dayanır (ör. TS 9111 / ADA: rampalar için ~%5–8.33 eğim,
 * tekerlekli sandalye için ≥0.90 m net geçiş genişliği).
 * Bunlar başlangıç değerleridir; kullanıcı kendi ihtiyacına göre değiştirebilir.
 */
export const PRESET_PROFILES: Record<string, UserProfile> = {
  manual: {
    name: "Manuel tekerlekli sandalye",
    mobility: "manual",
    maxSlope: 6,
    minWidth: 0.9,
    stairTolerance: 0,
    slopeSensitivity: 0.9,
    surfaceSensitivity: 0.8,
    riskAversion: 0.7,
  },
  powered: {
    name: "Akülü tekerlekli sandalye",
    mobility: "powered",
    maxSlope: 10,
    minWidth: 1.0,
    stairTolerance: 0,
    slopeSensitivity: 0.4,
    surfaceSensitivity: 0.6,
    riskAversion: 0.5,
  },
  assisted: {
    name: "Yardımlı hareket (refakatçi / yürüteç)",
    mobility: "assisted",
    maxSlope: 8,
    minWidth: 0.8,
    stairTolerance: 1,
    slopeSensitivity: 0.7,
    surfaceSensitivity: 0.6,
    riskAversion: 0.5,
  },
  // Görme engelli (beyaz baston / rehber köpek): eğim ve genişlik daha az kritik; merdiven geçilebilir ama
  // dikkat gerektirir; bozuk zemin takılma riski; işaretsiz geçitler riskli, sesli/ışıklı geçitler tercih edilir.
  visual: {
    name: "Görme engelli",
    mobility: "visual",
    maxSlope: 12,
    minWidth: 0.8,
    stairTolerance: 1,
    slopeSensitivity: 0.2,
    surfaceSensitivity: 0.6,
    riskAversion: 0.8,
  },
  // İşitme engelli: fiziksel hareket kısıtı yok; yaklaşan aracı duyamayabileceği için işaretsiz geçitlerden
  // kaçınılır, ışıklı geçitler tercih edilir. Uyarılar görsel ve titreşimli verilir.
  hearing: {
    name: "İşitme engelli",
    mobility: "hearing",
    maxSlope: 15,
    minWidth: 0.6,
    stairTolerance: 1,
    slopeSensitivity: 0.1,
    surfaceSensitivity: 0.2,
    riskAversion: 0.4,
  },
};

export const DEFAULT_PROFILE = PRESET_PROFILES.manual;

/** Profili güvenli sınırlara çeker (API'den gelen veriyi doğrulamak için). */
export function sanitizeProfile(p: Partial<UserProfile> | undefined): UserProfile {
  const base = (p?.mobility && PRESET_PROFILES[p.mobility]) || DEFAULT_PROFILE;
  const clamp = (v: unknown, lo: number, hi: number, d: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
  return {
    name: typeof p?.name === "string" && p.name.trim() ? p.name.slice(0, 60) : base.name,
    mobility: base.mobility,
    maxSlope: clamp(p?.maxSlope, 1, 20, base.maxSlope),
    minWidth: clamp(p?.minWidth, 0.6, 2.5, base.minWidth),
    stairTolerance: p?.stairTolerance === 1 ? 1 : p?.stairTolerance === 0 ? 0 : base.stairTolerance,
    slopeSensitivity: clamp(p?.slopeSensitivity, 0, 1, base.slopeSensitivity),
    surfaceSensitivity: clamp(p?.surfaceSensitivity, 0, 1, base.surfaceSensitivity),
    riskAversion: clamp(p?.riskAversion, 0, 1, base.riskAversion),
  };
}
