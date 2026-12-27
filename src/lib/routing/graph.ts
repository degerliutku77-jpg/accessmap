import type { GraphNode, LatLng, Segment } from "./types";

/** Haversine: iki koordinat arası büyük daire mesafesi (metre). */
export function haversine(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function polylineLength(points: LatLng[]): number {
  let s = 0;
  for (let i = 1; i < points.length; i++) s += haversine(points[i - 1], points[i]);
  return s;
}

export interface Adjacent {
  seg: Segment;
  /** Komşu düğüm */
  to: string;
  /** true: segment A→B yönünde geçiliyor */
  forward: boolean;
}

/** Yönsüz yol ağı; her segment iki yönde de geçilebilir (eğim yöne göre işaret değiştirir). */
export class RoadGraph {
  readonly nodes = new Map<string, GraphNode>();
  readonly segments = new Map<string, Segment>();
  private adj = new Map<string, Adjacent[]>();

  constructor(nodes: GraphNode[], segments: Segment[]) {
    for (const n of nodes) {
      this.nodes.set(n.id, n);
      this.adj.set(n.id, []);
    }
    for (const s of segments) this.addSegment(s);
  }

  addSegment(s: Segment) {
    const a = this.nodes.get(s.from);
    const b = this.nodes.get(s.to);
    if (!a || !b) throw new Error(`Segment ${s.id}: bilinmeyen düğüm`);
    // A* sezgiselinin kabul edilebilir kalması için uzunluk asla kuş uçuşundan kısa olamaz.
    const straight = haversine(a, b);
    if (!(s.length >= straight)) s.length = straight;
    this.segments.set(s.id, s);
    this.adj.get(s.from)!.push({ seg: s, to: s.to, forward: true });
    this.adj.get(s.to)!.push({ seg: s, to: s.from, forward: false });
  }

  neighbors(id: string): Adjacent[] {
    return this.adj.get(id) ?? [];
  }

  /** Verilen koordinata en yakın düğüm (kaba doğrusal arama – pilot bölge için yeterli). */
  nearestNode(p: LatLng): GraphNode | null {
    let best: GraphNode | null = null;
    let bestD = Infinity;
    for (const n of this.nodes.values()) {
      const d = haversine(p, n);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  /** Segmentin çizim koordinatları (A→B). */
  segmentPoints(s: Segment): LatLng[] {
    const a = this.nodes.get(s.from)!;
    const b = this.nodes.get(s.to)!;
    return [a, ...(s.geometry ?? []), b].map((p) => ({ lat: p.lat, lng: p.lng }));
  }
}
