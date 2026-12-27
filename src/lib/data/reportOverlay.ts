/**
 * Raporların yol segmentlerine yansıtılması (saf fonksiyon – test edilebilir).
 *
 *  - Bekleyen (pending) rapor  → "doğrulanmamış engel" (TURUNCU, ceza alır, ama yasaklamaz)
 *  - Doğrulanmış (verified)    → kategoriye göre kesin veri (ör. merdiven, kapatan engel)
 *  - Reddedilen / çözülen      → etkisi yok
 *
 * Böylece tek bir doğrulanmamış bildirim rotayı kapatamaz (kötüye kullanım koruması),
 * ama kullanıcı yine de uyarılır.
 */
import type { ReportCategory, Segment } from "../routing/types";

export type ReportStatus = "pending" | "verified" | "rejected" | "resolved";

export interface Report {
  id: string;
  category: ReportCategory;
  description: string;
  lat: number;
  lng: number;
  segmentId: string | null;
  photo: string | null;
  status: ReportStatus;
  reporter: string | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
}

export const CATEGORY_LABELS: Record<ReportCategory, string> = {
  no_curb_ramp: "Kaldırım rampası yok",
  broken_sidewalk: "Bozuk kaldırım",
  stairs: "Merdiven engeli",
  sidewalk_occupation: "Kaldırım işgali",
  road_work: "Yol çalışması",
  elevator_failure: "Asansör arızası",
  inaccessible_entrance: "Erişilemeyen bina girişi",
  other: "Diğer fiziksel engel",
};

/** Doğrulanmış raporda engel geçişi tamamen kapatıyor mu? */
const BLOCKING: Record<ReportCategory, boolean> = {
  no_curb_ramp: false,
  broken_sidewalk: false,
  stairs: true,
  sidewalk_occupation: false,
  road_work: true,
  elevator_failure: true,
  inaccessible_entrance: true,
  other: false,
};

export function applyReports(segments: Segment[], reports: Report[]): Segment[] {
  const bySeg = new Map<string, Report[]>();
  for (const r of reports) {
    if (!r.segmentId || (r.status !== "pending" && r.status !== "verified")) continue;
    (bySeg.get(r.segmentId) ?? bySeg.set(r.segmentId, []).get(r.segmentId)!).push(r);
  }
  return segments.map((seg) => {
    const rs = bySeg.get(seg.id);
    if (!rs) return seg;
    const s: Segment = { ...seg };
    // Doğrulanmış raporlar önce, sonra bekleyenler; en ağır engel kazanır
    for (const r of [...rs].sort((a, b) => Number(b.status === "verified") - Number(a.status === "verified"))) {
      const verified = r.status === "verified";
      if (verified && r.category === "stairs") {
        s.hasStairs = true;
        s.hasRamp = false;
        continue;
      }
      if (verified && r.category === "no_curb_ramp") {
        s.curbRamp = false;
        if (!s.crossing || s.crossing === "none") s.crossing = "unmarked";
        continue;
      }
      if (verified && r.category === "broken_sidewalk") {
        s.surface = "damaged";
        continue;
      }
      const blocking = BLOCKING[r.category];
      const cur = s.obstacle;
      const rank = (o: { blocking: boolean; verified: boolean } | null) => (o ? Number(o.blocking) * 2 + Number(o.verified) : -1);
      const next = { kind: r.category, blocking, verified, reportId: r.id };
      if (rank(next) > rank(cur)) s.obstacle = next;
    }
    return s;
  });
}
