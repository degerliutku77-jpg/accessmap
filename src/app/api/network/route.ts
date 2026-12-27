import { NextResponse } from "next/server";
import { liteSegmentDTO, segmentDTO } from "@/lib/api/serialize";
import { parseBBox, parseMode } from "@/lib/api/params";
import { ensureTiles, getGraph, getGraphForBBox, listPois, listReports, modeBounds, reportsInBBox, segmentVerifiedMap } from "@/lib/data/repo";
import { bboxSpan, inTurkey, MAX_VIEW_SPAN } from "@/lib/osm/tiles";
import { sanitizeProfile } from "@/lib/routing/profiles";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_SEGMENTS = 12_000;

/**
 * Harita için profile göre değerlendirilmiş yol ağı.
 * Girdi: { profile, mode: "osm"|"demo"|"all", bbox?, detail? }
 *  - osm  : bbox zorunlu; eksik karolar OSM'den indirilir (önbelleğe yazılır)
 *  - demo : tüm Yalova demo ağı
 *  - all  : yönetici paneli (detail=true ile tam veri)
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const profile = sanitizeProfile(body.profile);
  const mode = parseMode(body.mode);
  const bbox = parseBBox(body.bbox);
  let warning: string | null = null;
  let download: { fetchedTiles: number; cached: boolean } | null = null;

  if (mode === "osm") {
    if (!bbox) return NextResponse.json({ error: "osm modu için bbox gerekli" }, { status: 400 });
    if (bboxSpan(bbox) > MAX_VIEW_SPAN)
      return NextResponse.json({ mode, tooLarge: true, segments: [], reports: [], pois: [] });
    const center = { lat: (bbox.south + bbox.north) / 2, lng: (bbox.west + bbox.east) / 2 };
    if (!inTurkey(center)) return NextResponse.json({ mode, outside: true, segments: [], reports: [], pois: [] });
    try {
      download = await ensureTiles(bbox);
    } catch (e) {
      console.warn("[network] Overpass indirme hatası:", (e as Error).message);
      warning = `OpenStreetMap verisi şu an indirilemedi (${(e as Error).message}).`;
    }
  }

  const g = mode === "osm" ? getGraphForBBox(bbox!, mode) : mode === "demo" ? getGraph("demo") : bbox ? getGraphForBBox(bbox, mode) : getGraph("all");
  const all = [...g.segments.values()];
  const truncated = all.length > MAX_SEGMENTS;
  const segs = truncated ? all.slice(0, MAX_SEGMENTS) : all;

  const segments = body.detail
    ? (() => {
        const verified = segmentVerifiedMap();
        return segs.map((s) => segmentDTO(g, s, profile, verified.get(s.id) ?? false));
      })()
    : segs.map((s) => liteSegmentDTO(g, s, profile));

  const b = mode === "demo" ? modeBounds("demo") : null;
  return NextResponse.json({
    mode,
    bounds: b ? [[b.south, b.west], [b.north, b.east]] : null,
    segments,
    truncated,
    warning,
    download,
    pois: listPois(mode === "all" ? "all" : mode, mode === "demo" ? undefined : bbox ?? undefined),
    reports: bbox ? reportsInBBox(bbox) : listReports().filter((r) => r.status === "pending" || r.status === "verified"),
  });
}
