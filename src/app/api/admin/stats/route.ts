import { NextResponse } from "next/server";
import { listRawSegments, listReports, listUsers, nearestSegment, segmentVerifiedMap, tileStats } from "@/lib/data/repo";
import { CATEGORY_LABELS } from "@/lib/data/reportOverlay";
import { assessSegment, unknownCriticalFields } from "@/lib/routing/assess";
import { PRESET_PROFILES } from "@/lib/routing/profiles";

export const dynamic = "force-dynamic";

/** Yönetici paneli istatistikleri (tüm veri kümeleri: Türkiye OSM + saha + demo) */
export async function GET() {
  const segs = listRawSegments("all");
  const verified = segmentVerifiedMap();
  const reports = listReports();
  const km = (f: (s: (typeof segs)[number]) => boolean) => segs.filter(f).reduce((a, s) => a + s.length, 0) / 1000;

  const fieldCoverage = (["slope", "width", "surface", "hasStairs", "curbRamp"] as const).map((f) => ({
    field: f,
    label: { slope: "Eğim", width: "Genişlik", surface: "Zemin", hasStairs: "Merdiven", curbRamp: "Bordür rampası" }[f],
    known: segs.filter((s) => s[f] !== null).length / (segs.length || 1),
  }));

  const statusByProfile = Object.entries(PRESET_PROFILES).map(([key, p]) => {
    const r = { profile: p.name, key, green: 0, orange: 0, red: 0, gray: 0 };
    for (const s of segs) r[assessSegment(s, p).status] += s.length / 1000;
    return r;
  });

  const sources: Record<string, number> = {};
  for (const s of segs) sources[s.source] = (sources[s.source] ?? 0) + s.length / 1000;

  const byStatus: Record<string, number> = { pending: 0, verified: 0, rejected: 0, resolved: 0 };
  const byCategory: Record<string, number> = {};
  for (const r of reports) {
    byStatus[r.status]++;
    byCategory[CATEGORY_LABELS[r.category]] = (byCategory[CATEGORY_LABELS[r.category]] ?? 0) + 1;
  }

  // Bölgesel yoğunluk: ~250 m'lik hücrelerde rapor kümesi
  const cells = new Map<string, { lat: number; lng: number; count: number }>();
  for (const r of reports.filter((x) => x.status !== "rejected")) {
    const k = `${Math.round(r.lat / 0.00225)}:${Math.round(r.lng / 0.003)}`;
    const c = cells.get(k) ?? { lat: 0, lng: 0, count: 0 };
    c.lat += r.lat; c.lng += r.lng; c.count++;
    cells.set(k, c);
  }
  const segName = new Map(segs.map((s) => [s.id, s.name]));
  const hotspots = [...cells.values()]
    .map((c) => ({ lat: c.lat / c.count, lng: c.lng / c.count, count: c.count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
    .map((h, i) => {
      const near = nearestSegment(h.lat, h.lng);
      return { ...h, rank: i + 1, area: (near && segName.get(near.id)) || `${h.lat.toFixed(4)}, ${h.lng.toFixed(4)}` };
    });

  const days: { date: string; count: number }[] = [];
  const today = new Date();
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000).toISOString().slice(0, 10);
    days.push({ date: d.slice(5), count: reports.filter((r) => r.createdAt.slice(0, 10) === d).length });
  }

  const tiles = tileStats();
  return NextResponse.json({
    totals: {
      lengthKm: km(() => true),
      osmKm: km((s) => s.source === "osm"),
      demoKm: km((s) => s.source === "demo"),
      fieldKm: km((s) => s.source === "field"),
      segments: segs.length,
      verifiedSegments: segs.filter((s) => verified.get(s.id)).length,
      fullyMeasured: segs.filter((s) => unknownCriticalFields(s).length === 0).length,
      unknownSegments: segs.filter((s) => unknownCriticalFields(s).length === 3).length,
      reports: reports.length,
      pendingReports: byStatus.pending,
      users: listUsers().length,
      tiles: tiles.tiles,
      lastTileFetch: tiles.last,
    },
    fieldCoverage,
    statusByProfile,
    sources: Object.entries(sources).map(([name, km]) => ({ name, km })),
    reportsByStatus: byStatus,
    reportsByCategory: Object.entries(byCategory).map(([name, count]) => ({ name, count })),
    hotspots,
    reportTimeline: days,
    heat: reports.filter((r) => r.status !== "rejected" && r.status !== "resolved").map((r) => ({ lat: r.lat, lng: r.lng, w: r.status === "verified" ? 1 : 0.6 })),
  });
}
