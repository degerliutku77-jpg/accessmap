/**
 * Bilimsel karşılaştırma deneyi: rastgele (tohumlu) başlangıç–varış çiftleri
 * üzerinde 4 algoritmayı aynı ölçütlerle karşılaştırır.
 */
import { compareAlgorithms } from "./adaptive";
import type { RoadGraph } from "./graph";
import { haversine } from "./graph";
import type { UserProfile } from "./types";

export interface BenchmarkAggregate {
  algorithm: string;
  /** Rota bulunan çift oranı */
  successRate: number;
  avgLength: number;
  avgUnsuitable: number;
  /** En az 1 uygunsuz segment içeren rota oranı */
  unsafeRouteRate: number;
  avgUnknownRatio: number;
  avgCriteriaRate: number;
  avgExpanded: number;
  avgTimeMs: number;
}

export interface BenchmarkResult {
  pairs: number;
  /** Erişilebilir rotası olan (tüm algoritmaların karşılaştırılabildiği) çift sayısı */
  comparablePairs: number;
  profile: string;
  rows: BenchmarkAggregate[];
}

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export function runBenchmark(graph: RoadGraph, profile: UserProfile, pairs = 50, seed = 42, now = new Date()): BenchmarkResult {
  const ids = [...graph.nodes.keys()];
  const rand = rng(seed);
  const acc = new Map<string, { found: number; len: number; uns: number; unsafe: number; unk: number; crit: number; exp: number; time: number; n: number }>();
  let comparable = 0;

  for (let i = 0; i < pairs; i++) {
    let a = ids[Math.floor(rand() * ids.length)];
    let b = ids[Math.floor(rand() * ids.length)];
    // Anlamlı mesafe: en az 400 m
    let guard = 0;
    while ((a === b || haversine(graph.nodes.get(a)!, graph.nodes.get(b)!) < 400) && guard++ < 50) {
      a = ids[Math.floor(rand() * ids.length)];
      b = ids[Math.floor(rand() * ids.length)];
    }
    const rows = compareAlgorithms(graph, a, b, profile, now);
    // Adil karşılaştırma: yalnızca tüm algoritmaların rota bulduğu çiftler ortalamaya girer
    const allFound = rows.every((r) => r.found);
    if (allFound) comparable++;
    for (const r of rows) {
      const s = acc.get(r.algorithm) ?? { found: 0, len: 0, uns: 0, unsafe: 0, unk: 0, crit: 0, exp: 0, time: 0, n: 0 };
      if (r.found) s.found++;
      if (allFound && r.metrics) {
        s.n++;
        s.len += r.metrics.length;
        s.uns += r.metrics.unsuitableCount;
        s.unsafe += r.metrics.unsuitableCount > 0 ? 1 : 0;
        s.unk += r.metrics.unknownRatio;
        s.crit += r.metrics.criteriaRate;
        s.exp += r.expanded;
        s.time += r.timeMs;
      }
      acc.set(r.algorithm, s);
    }
  }

  const rows: BenchmarkAggregate[] = [...acc.entries()].map(([algorithm, s]) => {
    const d = s.n || 1;
    return {
      algorithm,
      successRate: s.found / pairs,
      avgLength: s.len / d,
      avgUnsuitable: s.uns / d,
      unsafeRouteRate: s.unsafe / d,
      avgUnknownRatio: s.unk / d,
      avgCriteriaRate: s.crit / d,
      avgExpanded: s.exp / d,
      avgTimeMs: s.time / d,
    };
  });
  return { pairs, comparablePairs: comparable, profile: profile.name, rows };
}
