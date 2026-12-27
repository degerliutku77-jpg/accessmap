import { assessSegment } from "./assess";
import type { PathStep } from "./search";
import type { SegmentStatus, UserProfile } from "./types";

/** Bir rotanın yarışma raporunda kullanılan performans ölçütleri */
export interface RouteMetrics {
  /** Toplam uzunluk (m) */
  length: number;
  segmentCount: number;
  /** Kullanıcı kriterlerine UYMAYAN (kırmızı) segment sayısı */
  unsuitableCount: number;
  unknownCount: number;
  conditionalCount: number;
  /** Bilinmeyen (gri) segmentlerin uzunluk bazında oranı 0–1 */
  unknownRatio: number;
  /** Kriterleri karşılama oranı: ölçülmüş ve sınırlar içindeki (yeşil+turuncu) uzunluk / toplam 0–1 */
  criteriaRate: number;
  /** Yalnız yeşil uzunluk oranı 0–1 */
  greenRatio: number;
  /** Status bazında uzunluklar */
  byStatus: Record<SegmentStatus, number>;
}

export function computeMetrics(steps: PathStep[], profile: UserProfile, now = new Date()): RouteMetrics {
  const byStatus: Record<SegmentStatus, number> = { green: 0, orange: 0, red: 0, gray: 0 };
  const counts: Record<SegmentStatus, number> = { green: 0, orange: 0, red: 0, gray: 0 };
  let length = 0;
  for (const { seg } of steps) {
    const st = assessSegment(seg, profile, now).status;
    byStatus[st] += seg.length;
    counts[st]++;
    length += seg.length;
  }
  const safeDiv = (a: number) => (length > 0 ? a / length : 0);
  return {
    length,
    segmentCount: steps.length,
    unsuitableCount: counts.red,
    unknownCount: counts.gray,
    conditionalCount: counts.orange,
    unknownRatio: safeDiv(byStatus.gray),
    criteriaRate: safeDiv(byStatus.green + byStatus.orange),
    greenRatio: safeDiv(byStatus.green),
    byStatus,
  };
}

/** İki rota arasındaki uzunluk ağırlıklı ortaklık (0 = tamamen farklı, 1 = aynı). */
export function overlap(a: PathStep[], b: PathStep[]): number {
  const setB = new Set(b.map((s) => s.seg.id));
  const lenA = a.reduce((s, x) => s + x.seg.length, 0);
  const lenB = b.reduce((s, x) => s + x.seg.length, 0);
  const shared = a.filter((s) => setB.has(s.seg.id)).reduce((s, x) => s + x.seg.length, 0);
  const union = lenA + lenB - shared;
  return union > 0 ? shared / union : 1;
}
