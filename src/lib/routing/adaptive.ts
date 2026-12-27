/**
 * ADAPTIVE ACCESSIBILITY ROUTING (AAR)
 * ------------------------------------
 * ACCESSMAP ekibinin özgün rota algoritması. Klasik algoritmaları (A*) bir
 * yapı taşı olarak kullanır; üzerine şu katmanları ekler:
 *
 *  1. Kişiselleştirilmiş kısıtlar  : Profil sınırlarını aşan (kırmızı) segmentler
 *                                     graf üzerinden budanır (hard constraint).
 *  2. Çok terimli maliyet          : mesafe + eğim + zemin + genişlik + engel + belirsizlik.
 *  3. Adaptif belirsizlik döngüsü  : Bulunan rotada bilinmeyen (gri) segment oranı
 *                                     hedefin üstündeyse belirsizlik ağırlığı λ iteratif
 *                                     olarak 2 katına çıkarılır; rota uzunluğu izin verilen
 *                                     sapma oranını (maxDetour) aşmadığı sürece daha
 *                                     "bilinen" güzergâhlar aday olarak toplanır.
 *  4. Alternatif üretimi (ceza yöntemi): Önceki rotalarda kullanılan kenarların maliyeti
 *                                     çarpanla artırılarak farklı güzergâhlar bulunur;
 *                                     %75'ten fazla örtüşen adaylar elenir.
 *  5. Sözlük sıralı (lexicographic) seçim + gerekçelendirme:
 *        (a) uygun olmayan segment sayısı ↑  (b) bilinmeyen oranının hedefi aşma kademesi (%10'luk dilimler)
 *        (c) temel erişilebilirlik maliyeti
 *     Seçilen rotanın NEDEN seçildiği Türkçe gerekçelerle döndürülür.
 *
 * Not: Bu algoritmanın klasik yöntemlerden "daha iyi" olduğu iddia edilmez;
 * karşılaştırma `compareAlgorithms` ve `scripts/benchmark.ts` ile ölçülür.
 */
import { segmentCost } from "./cost";
import type { RoadGraph } from "./graph";
import { computeMetrics, overlap, type RouteMetrics } from "./metrics";
import { astar, dijkstra, type PathStep, type SearchResult } from "./search";
import type { UserProfile } from "./types";

export interface AAROptions {
  /** Kabul edilen bilinmeyen segment oranı (uzunluk bazında) */
  unknownTarget?: number;
  /** Adaptif döngüde en kısa erişilebilir rotaya göre izin verilen uzama katsayısı */
  maxDetour?: number;
  maxIterations?: number;
  /** Üretilecek alternatif sayısı */
  alternatives?: number;
  now?: Date;
}

export interface RouteCandidate {
  id: string;
  label: string;
  steps: PathStep[];
  metrics: RouteMetrics;
  /** λ çarpanı = 1 iken erişilebilirlik maliyeti (adaylar arası karşılaştırılabilir) */
  accessCost: number;
  origin: "accessible" | "uncertainty-adapted" | "alternative" | "fallback";
  explanation: string[];
  expanded: number;
  timeMs: number;
}

export interface AARResult {
  feasible: boolean;
  recommended: RouteCandidate | null;
  candidates: RouteCandidate[];
  warnings: string[];
  iterations: number;
  totalTimeMs: number;
  /** Erişilebilir rota yoksa: kırmızı segmentlere ceza vererek bulunan teşhis rotası */
  diagnostic?: RouteCandidate;
}

const fmtM = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`);
const pct = (r: number) => `%${Math.round(r * 100)}`;

function baseCost(steps: PathStep[], profile: UserProfile, now: Date) {
  return steps.reduce((s, st) => s + segmentCost(st.seg, profile, st.forward, { now, allowRed: true }).total, 0);
}

export function adaptiveRoute(
  graph: RoadGraph,
  source: string,
  target: string,
  profile: UserProfile,
  options: AAROptions = {},
): AARResult {
  const t0 = performance.now();
  const {
    unknownTarget = 0.2,
    maxDetour = 1.5,
    maxIterations = 4,
    alternatives = 2,
    now = new Date(),
  } = options;

  const make = (r: SearchResult, origin: RouteCandidate["origin"], label: string): RouteCandidate => ({
    id: `${origin}-${label}`,
    label,
    steps: r.steps,
    metrics: computeMetrics(r.steps, profile, now),
    accessCost: baseCost(r.steps, profile, now),
    origin,
    explanation: [],
    expanded: r.expanded,
    timeMs: r.timeMs,
  });

  // --- Adım 1: Temel erişilebilir rota (λ çarpanı 1) ---
  const base = astar(graph, source, target, (s, f) => segmentCost(s, profile, f, { now }).total);
  if (!base.found) {
    // Teşhis: kırmızılara izin verip hangi engellerin rotayı kestiğini göster
    const diag = astar(graph, source, target, (s, f) => segmentCost(s, profile, f, { now, allowRed: true }).total);
    const warnings = ["Profil kriterlerinize uyan bir rota bulunamadı."];
    let diagnostic: RouteCandidate | undefined;
    if (diag.found) {
      diagnostic = make(diag, "fallback", "Teşhis rotası (UYGUN DEĞİL)");
      diagnostic.explanation = [
        `Bu rota ${diagnostic.metrics.unsuitableCount} adet kriter dışı segment içeriyor ve önerilmez.`,
        "Kırmızı segmentler rotayı kesen engelleri gösterir.",
      ];
      warnings.push("Kırmızı segmentler, rotayı engelleyen noktaları gösteriyor.");
    } else {
      warnings.push("Başlangıç ve varış noktaları yol ağında birbirine bağlı değil.");
    }
    return {
      feasible: false,
      recommended: null,
      candidates: [],
      warnings,
      iterations: 0,
      totalTimeMs: performance.now() - t0,
      diagnostic,
    };
  }

  const candidates: RouteCandidate[] = [make(base, "accessible", "Erişilebilir rota")];
  const baseLen = candidates[0].metrics.length;

  // --- Adım 2: Adaptif belirsizlik döngüsü ---
  let mult = 1;
  let iterations = 0;
  let current = candidates[0];
  while (current.metrics.unknownRatio > unknownTarget && iterations < maxIterations) {
    iterations++;
    mult *= 2;
    const m = mult;
    const r = astar(graph, source, target, (s, f) => segmentCost(s, profile, f, { now, uncertaintyMultiplier: m }).total);
    if (!r.found) break;
    const cand = make(r, "uncertainty-adapted", `Daha az belirsiz rota (λ×${m})`);
    if (cand.metrics.length > baseLen * maxDetour) break; // sapma sınırı aşıldı
    if (candidates.every((c) => overlap(c.steps, cand.steps) < 0.9)) candidates.push(cand);
    current = cand;
  }

  // --- Adım 3: Ceza yöntemiyle alternatif rotalar ---
  const penalized = new Map<string, number>();
  for (let i = 0; i < alternatives; i++) {
    for (const c of candidates) for (const st of c.steps) penalized.set(st.seg.id, (penalized.get(st.seg.id) ?? 1) * 1.6);
    const r = astar(graph, source, target, (s, f) => {
      const c = segmentCost(s, profile, f, { now }).total;
      return c * (penalized.get(s.id) ?? 1);
    });
    if (!r.found) break;
    const cand = make(r, "alternative", `Alternatif ${i + 1}`);
    if (cand.metrics.length > baseLen * (maxDetour + 0.3)) continue;
    if (candidates.every((c) => overlap(c.steps, cand.steps) < 0.75)) candidates.push(cand);
  }

  // --- Adım 4: Sözlük sıralı seçim ---
  // (b) kademeli: hedefin altı = 0; üstünde her %10'luk dilim bir kademe.
  // Böylece hiçbir aday hedefi tutturamasa bile belirgin biçimde daha "bilinen"
  // rota tercih edilir (uzama zaten maxDetour ile sınırlı).
  const uncertaintyTier = (r: number) => (r <= unknownTarget ? 0 : Math.ceil((r - unknownTarget) / 0.1 - 1e-9));
  const rank = (c: RouteCandidate) => [c.metrics.unsuitableCount, uncertaintyTier(c.metrics.unknownRatio), c.accessCost];
  candidates.sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
    return 0;
  });

  // --- Adım 5: Gerekçelendirme ---
  const best = candidates[0];
  const warnings: string[] = [];
  for (const c of candidates) c.explanation = explain(c, best, unknownTarget);
  best.explanation.unshift("ÖNERİLEN: Sıralama ölçütlerinde (uygunsuz segment → belirsizlik → maliyet) en iyi aday.");

  if (best.metrics.unknownRatio > unknownTarget) {
    warnings.push(
      `Dikkat: Önerilen rotanın ${pct(best.metrics.unknownRatio)} kısmında ölçüm verisi yok. ` +
        `Gri bölümler erişilebilir ya da erişilemez olabilir; önceden kontrol önerilir.`,
    );
  }
  if (best.metrics.conditionalCount > 0) {
    warnings.push(`${best.metrics.conditionalCount} segment koşullu (turuncu): ayrıntılar için segmentlere tıklayın.`);
  }

  return {
    feasible: true,
    recommended: best,
    candidates,
    warnings,
    iterations,
    totalTimeMs: performance.now() - t0,
  };
}

function explain(c: RouteCandidate, best: RouteCandidate, unknownTarget: number): string[] {
  const m = c.metrics;
  const out = [
    `Uzunluk ${fmtM(m.length)} · ${m.segmentCount} segment`,
    `Kriter karşılama ${pct(m.criteriaRate)} · tam doğrulanmış (yeşil) ${pct(m.greenRatio)}`,
    m.unknownCount
      ? `${m.unknownCount} bilinmeyen segment (${pct(m.unknownRatio)} uzunluk)${m.unknownRatio > unknownTarget ? " – hedefin üstünde" : ""}`
      : "Bilinmeyen segment yok",
  ];
  if (c !== best) {
    const dLen = m.length - best.metrics.length;
    const dUnk = m.unknownRatio - best.metrics.unknownRatio;
    out.push(
      `Önerilene göre ${dLen >= 0 ? "+" : "-"}${fmtM(Math.abs(dLen))} uzunluk, ` +
        `belirsizlik ${dUnk >= 0 ? "+" : "-"}${pct(Math.abs(dUnk))}`,
    );
  }
  return out;
}

// ---------------------------------------------------------------------------
// Karşılaştırma: klasik Dijkstra (yalnız mesafe) vs Erişilebilir A* vs AAR
// ---------------------------------------------------------------------------

export interface AlgorithmComparisonRow {
  algorithm: string;
  found: boolean;
  metrics: RouteMetrics | null;
  expanded: number;
  timeMs: number;
  steps: PathStep[];
}

export function compareAlgorithms(
  graph: RoadGraph,
  source: string,
  target: string,
  profile: UserProfile,
  now = new Date(),
): AlgorithmComparisonRow[] {
  const row = (name: string, r: SearchResult): AlgorithmComparisonRow => ({
    algorithm: name,
    found: r.found,
    metrics: r.found ? computeMetrics(r.steps, profile, now) : null,
    expanded: r.expanded,
    timeMs: r.timeMs,
    steps: r.steps,
  });
  const accCost = (s: Parameters<typeof segmentCost>[0], f: boolean) => segmentCost(s, profile, f, { now }).total;

  const rows = [
    row("Klasik Dijkstra (yalnız mesafe)", dijkstra(graph, source, target, (s) => s.length)),
    row("Dijkstra (erişilebilirlik maliyeti)", dijkstra(graph, source, target, accCost)),
    row("A* (erişilebilirlik maliyeti)", astar(graph, source, target, accCost)),
  ];
  const t0 = performance.now();
  const aar = adaptiveRoute(graph, source, target, profile, { now });
  const time = performance.now() - t0;
  rows.push({
    algorithm: "AAR (Adaptive Accessibility Routing)",
    found: aar.feasible,
    metrics: aar.recommended?.metrics ?? null,
    expanded: aar.candidates.reduce((s, c) => s + c.expanded, 0),
    timeMs: time,
    steps: aar.recommended?.steps ?? [],
  });
  return rows;
}
