import { NextResponse } from "next/server";
import { candidateDTO, stepsDTO } from "@/lib/api/serialize";
import { isPt, parseMode } from "@/lib/api/params";
import { ensureTiles, getGraph, getGraphForBBox } from "@/lib/data/repo";
import { bboxAround, inTurkey, MAX_ROUTE_DISTANCE } from "@/lib/osm/tiles";
import { adaptiveRoute } from "@/lib/routing/adaptive";
import { haversine } from "@/lib/routing/graph";
import { computeMetrics } from "@/lib/routing/metrics";
import { sanitizeProfile } from "@/lib/routing/profiles";
import { dijkstra } from "@/lib/routing/search";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Başlangıç/varış noktasının yol ağına en fazla bu kadar uzak olmasına izin verilir */
const MAX_SNAP = 300;

/**
 * Rota hesaplama.
 * Girdi: { start, end, profile, mode, unknownTarget?, maxDetour? }
 * Türkiye modunda rota alanının eksik karoları önce OSM'den indirilir.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || !isPt(body.start) || !isPt(body.end))
    return NextResponse.json({ error: "Başlangıç ve varış noktası gerekli" }, { status: 400 });
  const mode = parseMode(body.mode);
  const { start, end } = body as { start: { lat: number; lng: number }; end: { lat: number; lng: number } };

  if (mode === "osm") {
    if (!inTurkey(start) || !inTurkey(end))
      return NextResponse.json({ error: "Başlangıç ve varış Türkiye sınırları içinde olmalı" }, { status: 400 });
    const d = haversine(start, end);
    if (d > MAX_ROUTE_DISTANCE)
      return NextResponse.json(
        { error: `Noktalar arası ${(d / 1000).toFixed(1)} km. Erişilebilir yaya rotası en fazla ${MAX_ROUTE_DISTANCE / 1000} km kuş uçuşu mesafe için hesaplanır.` },
        { status: 400 },
      );
  }

  const profile = sanitizeProfile(body.profile);
  const span = Math.max(Math.abs(start.lat - end.lat), Math.abs(start.lng - end.lng));
  const area = bboxAround(start, end, Math.max(0.006, span * 0.3));

  let download = null;
  if (mode === "osm") {
    try {
      download = await ensureTiles(area);
    } catch (e) {
      console.warn("[route] Overpass indirme hatası:", (e as Error).message);
      return NextResponse.json(
        { error: `Bu bölgenin yol verisi OpenStreetMap'ten indirilemedi: ${(e as Error).message}. Biraz sonra tekrar deneyin veya Demo modunu kullanın.` },
        { status: 503 },
      );
    }
  }

  const g = mode === "demo" ? getGraph("demo") : getGraphForBBox(area, mode);
  const s = g.nearestNode(start);
  const t = g.nearestNode(end);
  if (!s || !t) return NextResponse.json({ error: "Bu bölgede yaya yolu verisi bulunamadı" }, { status: 404 });
  const snapStart = haversine(start, s);
  const snapEnd = haversine(end, t);
  if (snapStart > MAX_SNAP || snapEnd > MAX_SNAP)
    return NextResponse.json({ error: `Seçilen nokta en yakın yoldan ${Math.round(Math.max(snapStart, snapEnd))} m uzakta. Bir yola daha yakın bir nokta seçin.` }, { status: 422 });

  const unknownTarget = typeof body.unknownTarget === "number" ? Math.min(1, Math.max(0, body.unknownTarget)) : 0.2;
  const maxDetour = typeof body.maxDetour === "number" ? Math.min(3, Math.max(1, body.maxDetour)) : 1.5;
  const aar = adaptiveRoute(g, s.id, t.id, profile, { unknownTarget, maxDetour, alternatives: 2 });
  const classic = dijkstra(g, s.id, t.id, (seg) => seg.length);

  return NextResponse.json({
    mode,
    snapped: { start: s, end: t, distance: Math.round(Math.max(snapStart, snapEnd)) },
    download,
    graphSize: { nodes: g.nodes.size, segments: g.segments.size },
    profile,
    feasible: aar.feasible,
    warnings: aar.warnings,
    iterations: aar.iterations,
    totalTimeMs: aar.totalTimeMs,
    candidates: aar.candidates.map((c) => candidateDTO(g, c, profile)),
    diagnostic: aar.diagnostic ? candidateDTO(g, aar.diagnostic, profile) : null,
    classic: classic.found
      ? { metrics: computeMetrics(classic.steps, profile), steps: stepsDTO(g, classic.steps, profile), timeMs: classic.timeMs, expanded: classic.expanded }
      : null,
  });
}
