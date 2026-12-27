import { effectiveConfidence, SURFACE_DIFFICULTY, SURFACE_LABELS } from "./assess";
import type { Segment, UserProfile } from "./types";

/**
 * ERİŞİLEBİLİRLİK PUANLAMA MOTORU (0–100)
 *
 * Her faktör kendi alt puanını (0–100) üretir. Ölçülmemiş faktörler
 * hesaba KATILMAZ (sıfır sayılmaz). Kritik faktörlerin ağırlık kapsamı
 * %70'in altındaysa toplam puan verilmez → "BELİRSİZ".
 */

export interface ScoreFactor {
  key: string;
  label: string;
  weight: number;
  /** null = ölçülmedi */
  score: number | null;
  note: string;
}

export interface SegmentScore {
  /** null = yeterli veri yok (belirsiz) */
  score: number | null;
  /** Kısmi puan: yalnız bilinen faktörlerden (belirsiz olsa bile bilgi amaçlı) */
  partialScore: number | null;
  coverage: number;
  label: "Çok iyi" | "İyi" | "Orta" | "Zayıf" | "Erişilemez" | "Belirsiz";
  factors: ScoreFactor[];
}

const COVERAGE_THRESHOLD = 0.7;

export function scoreSegment(seg: Segment, profile: UserProfile, now = new Date()): SegmentScore {
  const f: ScoreFactor[] = [];
  const wheel = profile.mobility === "manual" || profile.mobility === "powered";

  // Eğim: 0% → 100, sınırda → 40, sınırın 1.5 katı → 0
  if (seg.slope === null) f.push({ key: "slope", label: "Eğim", weight: 0.3, score: null, note: "Ölçülmedi" });
  else {
    const r = Math.abs(seg.slope) / profile.maxSlope;
    const s = r <= 1 ? 100 - 60 * r : Math.max(0, 40 - 80 * (r - 1));
    f.push({ key: "slope", label: "Eğim", weight: 0.3, score: s, note: `%${Math.abs(seg.slope).toFixed(1)} (sınır %${profile.maxSlope})` });
  }

  // Genişlik
  if (seg.width === null) f.push({ key: "width", label: "Kaldırım genişliği", weight: 0.2, score: null, note: "Ölçülmedi" });
  else {
    const s =
      seg.width < profile.minWidth
        ? Math.max(0, 30 * (seg.width / profile.minWidth) - 10)
        : Math.min(100, 60 + 40 * ((seg.width - profile.minWidth) / 0.8));
    f.push({ key: "width", label: "Kaldırım genişliği", weight: 0.2, score: s, note: `${seg.width.toFixed(2)} m (min ${profile.minWidth} m)` });
  }

  // Zemin
  if (seg.surface === null) f.push({ key: "surface", label: "Zemin kalitesi", weight: 0.15, score: null, note: "Ölçülmedi" });
  else {
    const s = Math.max(0, 100 - 70 * SURFACE_DIFFICULTY[seg.surface]);
    f.push({ key: "surface", label: "Zemin kalitesi", weight: 0.15, score: s, note: SURFACE_LABELS[seg.surface] });
  }

  // Rampa / merdiven
  if (seg.hasStairs === null) f.push({ key: "ramp", label: "Rampa / merdiven", weight: 0.15, score: null, note: "Merdiven durumu bilinmiyor" });
  else if (seg.hasStairs) {
    // Rampasız merdiven: tekerlekli sandalye için geçilemez; diğer profiller için azalan zorluk
    const s = seg.hasRamp ? 70 : wheel ? 0 : profile.mobility === "assisted" ? 40 : profile.mobility === "visual" ? 60 : 90;
    f.push({ key: "ramp", label: "Rampa / merdiven", weight: 0.15, score: s, note: seg.hasRamp ? "Merdiven + rampa" : "Merdiven, rampa yok" });
  } else {
    let s = 100;
    let note = "Merdiven yok";
    if (seg.crossing && seg.crossing !== "none") {
      if (seg.curbRamp === false) (s = wheel ? 10 : profile.mobility === "assisted" ? 50 : 90), (note = "Geçitte bordür rampası yok");
      else if (seg.curbRamp === null) (s = 70), (note = "Geçitte bordür rampası bilinmiyor");
      else note = "Geçitte bordür rampası var";
    }
    f.push({ key: "ramp", label: "Rampa / merdiven", weight: 0.15, score: s, note });
  }

  // Engeller (rapor sistemi kaynaklı; bildirilmemiş engel "bilinen engel yok" demektir)
  if (!seg.obstacle) f.push({ key: "obstacle", label: "Fiziksel engel", weight: 0.1, score: 100, note: "Bilinen engel yok" });
  else {
    const s = seg.obstacle.blocking ? (seg.obstacle.verified ? 0 : 30) : seg.obstacle.verified ? 50 : 70;
    f.push({
      key: "obstacle",
      label: "Fiziksel engel",
      weight: 0.1,
      score: s,
      note: `${seg.obstacle.blocking ? "Kapatan" : "Kısmi"} engel (${seg.obstacle.verified ? "doğrulanmış" : "doğrulanmamış"})`,
    });
  }

  // Veri güvenilirliği
  const conf = effectiveConfidence(seg, now);
  f.push({ key: "reliability", label: "Veri güvenilirliği", weight: 0.1, score: conf * 100, note: `Etkin güven %${Math.round(conf * 100)}${seg.source === "demo" ? " (DEMO)" : ""}` });

  const critical = f.filter((x) => ["slope", "width", "surface", "ramp"].includes(x.key));
  const critW = critical.reduce((s, x) => s + x.weight, 0);
  const coverage = critical.filter((x) => x.score !== null).reduce((s, x) => s + x.weight, 0) / critW;

  const known = f.filter((x) => x.score !== null);
  const kw = known.reduce((s, x) => s + x.weight, 0);
  const partial = kw > 0 ? known.reduce((s, x) => s + x.weight * (x.score as number), 0) / kw : null;

  // Tek bir kesin engel (sınırı aşan eğim/merdiven/kapatan engel/genişlik yetersiz) puanı üstten sınırlar
  const hardFail = f.some(
    (x) => (x.key === "slope" && x.score !== null && x.score < 40) || (x.key === "ramp" && x.score !== null && x.score <= 10) || (x.key === "obstacle" && x.score === 0) || (x.key === "width" && x.score !== null && x.score < 20),
  );
  let score = coverage >= COVERAGE_THRESHOLD && partial !== null ? partial : null;
  if (score !== null && hardFail) score = Math.min(score, 25);

  const label: SegmentScore["label"] =
    score === null ? "Belirsiz" : score >= 85 ? "Çok iyi" : score >= 70 ? "İyi" : score >= 50 ? "Orta" : score >= 30 ? "Zayıf" : "Erişilemez";

  return {
    score: score === null ? null : Math.round(score),
    partialScore: partial === null ? null : Math.round(partial),
    coverage,
    label,
    factors: f,
  };
}
