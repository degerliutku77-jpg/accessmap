import { NextResponse } from "next/server";
import { parseBBox } from "@/lib/api/params";
import { getGraph, getGraphForBBox } from "@/lib/data/repo";
import { bboxSpan } from "@/lib/osm/tiles";
import { runBenchmark } from "@/lib/routing/benchmark";
import { sanitizeProfile } from "@/lib/routing/profiles";

export const dynamic = "force-dynamic";

/**
 * Algoritma karşılaştırması. Varsayılan: Yalova DEMO ağı (tekrarlanabilir).
 * bbox verilirse önbellekteki Türkiye (OSM) verisi üzerinde çalışır.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const pairs = Math.min(200, Math.max(5, Number(body.pairs) || 50));
  const seed = Number.isFinite(Number(body.seed)) ? Number(body.seed) : 42;
  const bbox = parseBBox(body.bbox);
  if (bbox && bboxSpan(bbox) > 0.15) return NextResponse.json({ error: "Bölge en fazla ~15 km olabilir" }, { status: 400 });
  const g = bbox ? getGraphForBBox(bbox, "osm") : getGraph("demo");
  if (g.segments.size < 20) return NextResponse.json({ error: "Bu bölgede yeterli yol verisi yok (önce haritada bölgeyi açın)" }, { status: 400 });
  return NextResponse.json({ ...runBenchmark(g, sanitizeProfile(body.profile), pairs, seed), dataset: bbox ? "osm" : "demo", graphSize: g.segments.size });
}
