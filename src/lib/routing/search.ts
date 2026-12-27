import { haversine, type RoadGraph } from "./graph";
import type { Segment } from "./types";

/** İkili min-yığın (binary heap) – O(log n) ekleme/çıkarma. */
class MinHeap<T> {
  private items: { key: number; value: T }[] = [];
  get size() {
    return this.items.length;
  }
  push(key: number, value: T) {
    const a = this.items;
    a.push({ key, value });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].key <= a[i].key) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): { key: number; value: T } | undefined {
    const a = this.items;
    if (!a.length) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].key < a[m].key) m = l;
        if (r < a.length && a[r].key < a[m].key) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

export interface PathStep {
  seg: Segment;
  forward: boolean;
}

export interface SearchResult {
  found: boolean;
  nodes: string[];
  steps: PathStep[];
  cost: number;
  /** Öncelik kuyruğundan çıkarılan (genişletilen) düğüm sayısı */
  expanded: number;
  timeMs: number;
}

export type EdgeCostFn = (seg: Segment, forward: boolean) => number;

/**
 * Genel en kısa yol araması.
 * - heuristicWeight = 0 → Dijkstra
 * - heuristicWeight = 1 → A* (kuş uçuşu mesafe sezgiseli; maliyet ≥ uzunluk olduğu sürece optimal)
 */
export function shortestPath(
  graph: RoadGraph,
  source: string,
  target: string,
  edgeCost: EdgeCostFn,
  heuristicWeight: 0 | 1 = 1,
): SearchResult {
  const t0 = performance.now();
  const goal = graph.nodes.get(target);
  const dist = new Map<string, number>([[source, 0]]);
  const prev = new Map<string, { node: string; step: PathStep }>();
  const closed = new Set<string>();
  const heap = new MinHeap<string>();
  const h = (id: string) => (heuristicWeight && goal ? haversine(graph.nodes.get(id)!, goal) : 0);

  heap.push(h(source), source);
  let expanded = 0;

  while (heap.size) {
    const { value: u } = heap.pop()!;
    if (closed.has(u)) continue;
    closed.add(u);
    expanded++;
    if (u === target) break;
    const du = dist.get(u)!;
    for (const { seg, to, forward } of graph.neighbors(u)) {
      if (closed.has(to)) continue;
      const w = edgeCost(seg, forward);
      if (!Number.isFinite(w)) continue; // yasaklı kenar
      const nd = du + w;
      if (nd < (dist.get(to) ?? Infinity)) {
        dist.set(to, nd);
        prev.set(to, { node: u, step: { seg, forward } });
        heap.push(nd + h(to), to);
      }
    }
  }

  const timeMs = performance.now() - t0;
  if (!dist.has(target) || !closed.has(target)) {
    return { found: false, nodes: [], steps: [], cost: Infinity, expanded, timeMs };
  }
  const nodes: string[] = [target];
  const steps: PathStep[] = [];
  let cur = target;
  while (cur !== source) {
    const p = prev.get(cur)!;
    steps.push(p.step);
    nodes.push(p.node);
    cur = p.node;
  }
  nodes.reverse();
  steps.reverse();
  return { found: true, nodes, steps, cost: dist.get(target)!, expanded, timeMs };
}

export const dijkstra = (g: RoadGraph, s: string, t: string, c: EdgeCostFn) => shortestPath(g, s, t, c, 0);
export const astar = (g: RoadGraph, s: string, t: string, c: EdgeCostFn) => shortestPath(g, s, t, c, 1);
