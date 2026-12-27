import { assessSegment, effectiveConfidence, SURFACE_DIFFICULTY, unknownCriticalFields } from "./assess";
import type { Segment, UserProfile } from "./types";

/**
 * Erişilebilirlik maliyet fonksiyonu (birimi: "eşdeğer metre").
 *
 *   RouteCost = Σ ( Distance + Slope + Surface + Width + Obstacle + Uncertainty )
 *
 * Her ceza terimi ≥ 0 olduğu için kenar maliyeti ≥ uzunluk olur. Bu sayede
 * kuş uçuşu mesafe A* için kabul edilebilir (admissible) bir sezgiseldir ve
 * A* ile Dijkstra aynı optimal maliyeti bulur (testlerde doğrulanır).
 *
 * Kırmızı segmentler maliyet = Infinity alır (aşılmaz kısıt).
 */

export interface CostBreakdown {
  distance: number;
  slope: number;
  surface: number;
  width: number;
  obstacle: number;
  uncertainty: number;
  total: number;
}

export interface CostOptions {
  /** Belirsizlik cezasını ölçekler. Adaptive algoritma bunu iteratif artırır. */
  uncertaintyMultiplier?: number;
  /** Kırmızı segmentleri yasaklamak yerine çok yüksek ceza ile izin ver (yalnızca "rota yok" durumunda teşhis için). */
  allowRed?: boolean;
  now?: Date;
}

export const RED_PENALTY = 100_000;

/**
 * @param forward true: A→B yönünde geçiş (eğim işareti korunur), false: B→A
 */
export function segmentCost(
  seg: Segment,
  profile: UserProfile,
  forward: boolean,
  opts: CostOptions = {},
): CostBreakdown {
  const L = seg.length;
  const now = opts.now ?? new Date();
  const status = assessSegment(seg, profile, now).status;

  const b: CostBreakdown = { distance: L, slope: 0, surface: 0, width: 0, obstacle: 0, uncertainty: 0, total: 0 };

  if (status === "red" && !opts.allowRed) {
    b.total = Infinity;
    return b;
  }

  // Eğim cezası: (eğim / sınır)^2 – sınıra yaklaştıkça hızla artar.
  // Yokuş yukarı tam, yokuş aşağı %60 ağırlıkla (aşağı iniş de fren/kontrol gerektirir).
  if (seg.slope !== null) {
    const s = forward ? seg.slope : -seg.slope;
    const dirFactor = s >= 0 ? 1 : 0.6;
    const ratio = Math.abs(s) / profile.maxSlope;
    b.slope = L * 3 * profile.slopeSensitivity * dirFactor * ratio * ratio;
  }

  // Zemin cezası
  if (seg.surface !== null) {
    b.surface = L * 2 * profile.surfaceSensitivity * SURFACE_DIFFICULTY[seg.surface];
  }

  // Genişlik cezası: minWidth + 0.5 m altındaki dar kaldırımlar, karşılaşma/manevra zorluğu
  if (seg.width !== null) {
    const comfort = profile.minWidth + 0.5;
    const deficit = Math.min(1, Math.max(0, (comfort - seg.width) / 0.5));
    b.width = L * 1.5 * deficit;
  }

  // Engel cezası (sabit + uzunlukla orantılı)
  if (seg.obstacle) {
    if (seg.obstacle.blocking && !seg.obstacle.verified) b.obstacle = 300 + L; // olası tam engel
    else if (!seg.obstacle.blocking) b.obstacle = 120 + L * 0.5; // kısmi engel
  }
  if (seg.hasStairs === true && seg.hasRamp !== true && profile.stairTolerance === 1) {
    b.obstacle += profile.mobility === "assisted" ? 200 : profile.mobility === "visual" ? 40 : 0;
  }
  // Geçitler: görme/işitme engelli için işaretsiz geçit çok, ışıksız geçit biraz cezalı (ışıklı geçit tercih edilir)
  const sensory = profile.mobility === "visual" || profile.mobility === "hearing";
  if (seg.crossing === "unmarked") b.obstacle += sensory ? 150 : 30;
  else if (seg.crossing === "marked" && sensory) b.obstacle += 40;

  // Belirsizlik cezası: eksik kritik alanlar + düşük güven
  const unknownRatio = unknownCriticalFields(seg).length / 3;
  const conf = effectiveConfidence(seg, now);
  const lambda = 2 * profile.riskAversion * (opts.uncertaintyMultiplier ?? 1);
  b.uncertainty = L * lambda * (unknownRatio * 1.5 + (1 - conf) * 0.5);

  if (status === "red") b.obstacle += RED_PENALTY;

  b.total = b.distance + b.slope + b.surface + b.width + b.obstacle + b.uncertainty;
  return b;
}
