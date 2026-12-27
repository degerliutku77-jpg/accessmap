import { RoadGraph } from "../src/lib/routing/graph";
import type { GraphNode, Segment } from "../src/lib/routing/types";

export const NOW = new Date("2026-12-01T00:00:00Z");

/** Tamamen ölçülmüş, ideal bir segment üretir; testler gerekli alanları ezer. */
export function seg(id: string, from: string, to: string, over: Partial<Segment> = {}): Segment {
  return {
    id,
    from,
    to,
    length: 100,
    slope: 0,
    width: 1.8,
    surface: "asphalt",
    hasStairs: false,
    hasRamp: false,
    crossing: "none",
    curbRamp: null,
    obstacle: null,
    measuredAt: "2026-10-01",
    reliability: 0.9,
    source: "field",
    ...over,
  };
}

/** Düz bir hat üzerinde ~100 m aralıklı düğümler */
export function line(ids: string[], latStep = 0.0009): GraphNode[] {
  return ids.map((id, i) => ({ id, lat: 40.65 + i * latStep, lng: 29.27 }));
}

/**
 * Elmas (diamond) graf:   A ─ short ─ B ─ short ─ D   (kısa yol, B üzerinden)
 *                         A ─ long  ─ C ─ long  ─ D   (uzun yol, C üzerinden)
 */
export function diamond(shortOver: Partial<Segment> = {}, longOver: Partial<Segment> = {}) {
  const nodes: GraphNode[] = [
    { id: "A", lat: 40.65, lng: 29.27 },
    { id: "B", lat: 40.6509, lng: 29.2712 },
    { id: "C", lat: 40.6491, lng: 29.2712 },
    { id: "D", lat: 40.65, lng: 29.2724 },
  ];
  const segments = [
    seg("AB", "A", "B", { length: 150, ...shortOver }),
    seg("BD", "B", "D", { length: 150 }),
    seg("AC", "A", "C", { length: 260, ...longOver }),
    seg("CD", "C", "D", { length: 260 }),
  ];
  return new RoadGraph(nodes, segments);
}
