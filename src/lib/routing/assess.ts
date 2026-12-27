import type { Segment, SegmentAssessment, Surface, UserProfile } from "./types";

/**
 * Segment değerlendirme (sınıflandırma) modülü.
 *
 *  KIRMIZI : Bilinen bir özellik kullanıcının kesin sınırını aşıyor.
 *  GRİ     : Kırmızı bir ihlal yok AMA kritik bir özellik (eğim, genişlik,
 *            merdiven) ölçülmemiş → güvenli olduğu söylenemez.
 *  TURUNCU : Ölçülmüş, sınırlar içinde ama sınıra yakın / koşullu / eski veri.
 *  YEŞİL   : Ölçülmüş ve kullanıcının kriterlerine uygun.
 *
 * Önemli: Kırmızı kontrolü gri kontrolünden ÖNCE yapılır. Yani eğimi bilinmeyen
 * ama merdiveni kesin olan bir segment "gri" değil "kırmızı"dır.
 */

export const CRITICAL_FIELDS = ["slope", "width", "hasStairs"] as const;

export const FIELD_LABELS: Record<string, string> = {
  slope: "eğim",
  width: "kaldırım genişliği",
  hasStairs: "merdiven durumu",
  surface: "zemin tipi",
  curbRamp: "kaldırım rampası",
};

/** Zemin zorluk katsayısı (0 = ideal, 1+ = çok zor) */
export const SURFACE_DIFFICULTY: Record<Surface, number> = {
  asphalt: 0,
  concrete: 0.05,
  paving_stones: 0.15,
  sett: 0.6,
  gravel: 0.9,
  dirt: 1.0,
  damaged: 1.5,
};

export const SURFACE_LABELS: Record<Surface, string> = {
  asphalt: "asfalt",
  concrete: "beton",
  paving_stones: "kilit taşı",
  sett: "arnavut kaldırımı",
  gravel: "çakıl",
  dirt: "toprak",
  damaged: "bozuk zemin",
};

const DAY = 86_400_000;

/**
 * Etkin güven = kaynak güvenilirliği × ölçüm tazeliği.
 * 6 aydan yeni ölçüm tam güven; 3 yılda 0.4'e kadar doğrusal düşer.
 * Hiç ölçülmemişse güven yarıya iner.
 */
export function effectiveConfidence(seg: Segment, now: Date = new Date()): number {
  const rel = Math.min(1, Math.max(0, seg.reliability));
  if (!seg.measuredAt) return rel * 0.5;
  const ageDays = (now.getTime() - new Date(seg.measuredAt).getTime()) / DAY;
  let fresh = 1;
  if (ageDays > 180) fresh = Math.max(0.4, 1 - ((ageDays - 180) / (3 * 365 - 180)) * 0.6);
  return rel * fresh;
}

export function unknownCriticalFields(seg: Segment): string[] {
  return CRITICAL_FIELDS.filter((f) => seg[f] === null || seg[f] === undefined);
}

export function assessSegment(
  seg: Segment,
  profile: UserProfile,
  now: Date = new Date(),
): SegmentAssessment {
  const red: string[] = [];
  const orange: string[] = [];
  const unknownFields = unknownCriticalFields(seg);
  const confidence = effectiveConfidence(seg, now);

  // --- 1) Kesin ihlaller (KIRMIZI) ---
  if (seg.hasStairs === true && seg.hasRamp !== true) {
    if (profile.stairTolerance === 0) red.push("Merdiven var, rampa yok");
    else if (profile.mobility === "visual") orange.push("Merdiven var (basamaklara dikkat)");
    else if (profile.mobility === "assisted") orange.push("Merdiven var (refakatçi gerekebilir)");
    // işitme engelli: merdiven bir engel değildir
  }
  if (seg.obstacle?.blocking && seg.obstacle.verified) {
    red.push("Doğrulanmış engel geçişi kapatıyor");
  }
  if (seg.slope !== null && Math.abs(seg.slope) > profile.maxSlope) {
    red.push(`Eğim %${Math.abs(seg.slope).toFixed(1)} > sınır %${profile.maxSlope}`);
  }
  if (seg.width !== null && seg.width < profile.minWidth) {
    red.push(`Genişlik ${seg.width.toFixed(2)} m < sınır ${profile.minWidth} m`);
  }
  if (seg.surface === "damaged" && profile.surfaceSensitivity >= 0.7) {
    red.push("Bozuk zemin (zemin hassasiyetiniz yüksek)");
  }
  if (seg.crossing && seg.crossing !== "none" && seg.curbRamp === false) {
    if (profile.mobility === "assisted") orange.push("Yaya geçidinde kaldırım rampası yok");
    else if (profile.mobility === "manual" || profile.mobility === "powered") red.push("Yaya geçidinde kaldırım rampası yok");
    // görme/işitme engelli: yükseltilmiş bordür engel değildir (görme engelli için kaldırım kenarını belirtir)
  }

  if (red.length) {
    return { status: "red", reasons: [...red, ...orange], unknownFields, confidence };
  }

  // --- 2) Eksik kritik veri (GRİ) ---
  if (unknownFields.length) {
    const reasons = [
      `Ölçülmemiş: ${unknownFields.map((f) => FIELD_LABELS[f]).join(", ")}`,
      ...orange,
    ];
    return { status: "gray", reasons, unknownFields, confidence };
  }

  // --- 3) Koşullu durumlar (TURUNCU) ---
  if (seg.slope !== null && Math.abs(seg.slope) > profile.maxSlope * 0.8) {
    orange.push(`Eğim sınıra yakın (%${Math.abs(seg.slope).toFixed(1)})`);
  }
  if (seg.width !== null && seg.width < profile.minWidth + 0.15) {
    orange.push(`Genişlik sınıra yakın (${seg.width.toFixed(2)} m)`);
  }
  if (seg.surface === null) orange.push("Zemin tipi ölçülmemiş");
  else if (SURFACE_DIFFICULTY[seg.surface] >= 0.6) {
    orange.push(`Zorlayıcı zemin: ${SURFACE_LABELS[seg.surface]}`);
  }
  if (seg.obstacle && !(seg.obstacle.blocking && seg.obstacle.verified)) {
    orange.push(
      seg.obstacle.verified
        ? "Doğrulanmış kısmi engel (geçiş daralmış)"
        : "Doğrulanmamış engel bildirimi var",
    );
  }
  if (seg.crossing === "unmarked") {
    orange.push(
      profile.mobility === "visual"
        ? "İşaretsiz yaya geçişi (görme engelli için riskli)"
        : profile.mobility === "hearing"
          ? "İşaretsiz yaya geçişi (araç sesi duyulmayabilir)"
          : "İşaretsiz yaya geçişi",
    );
  }
  if (seg.crossing === "marked" && (profile.mobility === "visual" || profile.mobility === "hearing")) {
    orange.push("Işıksız yaya geçidi: ışıklı geçit daha güvenli");
  }
  if (seg.crossing && seg.crossing !== "none" && seg.curbRamp === null && profile.mobility !== "visual" && profile.mobility !== "hearing") {
    orange.push("Kaldırım rampası bilgisi yok");
  }
  if (confidence < 0.5) orange.push(`Veri güveni düşük (${Math.round(confidence * 100)}%)`);

  if (orange.length) return { status: "orange", reasons: orange, unknownFields, confidence };

  return {
    status: "green",
    reasons: ["Ölçülmüş ve profil kriterlerinize uygun"],
    unknownFields,
    confidence,
  };
}
