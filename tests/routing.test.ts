import { describe, expect, it } from "vitest";
import { adaptiveRoute, compareAlgorithms } from "../src/lib/routing/adaptive";
import { segmentCost } from "../src/lib/routing/cost";
import { RoadGraph } from "../src/lib/routing/graph";
import { PRESET_PROFILES } from "../src/lib/routing/profiles";
import { astar, dijkstra } from "../src/lib/routing/search";
import { generateDemoNetwork } from "../src/lib/data/demo";
import { diamond, NOW } from "./helpers";

const manual = PRESET_PROFILES.manual;
const ids = (steps: { seg: { id: string } }[]) => steps.map((s) => s.seg.id);

describe("Dijkstra ve A*", () => {
  it("engelsiz grafta en kısa yolu bulur", () => {
    const g = diamond();
    const r = dijkstra(g, "A", "D", (s) => s.length);
    expect(ids(r.steps)).toEqual(["AB", "BD"]);
    expect(r.cost).toBeCloseTo(300);
  });

  it("A* ve Dijkstra demo ağında aynı optimal maliyeti bulur, A* daha az düğüm genişletir", () => {
    const { nodes, segments } = generateDemoNetwork();
    const g = new RoadGraph(nodes, segments);
    const cost = (s: Parameters<typeof segmentCost>[0], f: boolean) => segmentCost(s, manual, f, { now: NOW }).total;
    const pairs = [["n8_0", "n0_11"], ["n1_0", "n6_10"], ["n4_2", "n3_9"], ["n8_11", "n0_0"]];
    let totalD = 0;
    let totalA = 0;
    for (const [a, b] of pairs) {
      const d = dijkstra(g, a, b, cost);
      const s = astar(g, a, b, cost);
      expect(s.found).toBe(d.found);
      expect(s.cost).toBeCloseTo(d.cost, 6);
      totalD += d.expanded;
      totalA += s.expanded;
    }
    expect(totalA).toBeLessThan(totalD);
  });

  it("ulaşılamayan hedef için found=false döner", () => {
    const g = new RoadGraph(
      [
        { id: "A", lat: 40.65, lng: 29.27 },
        { id: "Z", lat: 40.66, lng: 29.28 },
      ],
      [],
    );
    expect(astar(g, "A", "Z", (s) => s.length).found).toBe(false);
  });
});

describe("Erişilebilirlik maliyet fonksiyonu", () => {
  it("kırmızı segment geçilmez (Infinity)", () => {
    const g = diamond({ slope: 12 });
    expect(segmentCost(g.segments.get("AB")!, manual, true, { now: NOW }).total).toBe(Infinity);
  });

  it("yokuş yukarı, yokuş aşağıdan daha pahalıdır", () => {
    const g = diamond({ slope: 4 });
    const s = g.segments.get("AB")!;
    expect(segmentCost(s, manual, true, { now: NOW }).slope).toBeGreaterThan(segmentCost(s, manual, false, { now: NOW }).slope);
  });

  it("tüm cezalar ≥ 0 → maliyet ≥ uzunluk (A* kabul edilebilirliği)", () => {
    const { nodes, segments } = generateDemoNetwork();
    new RoadGraph(nodes, segments);
    for (const s of segments) {
      const c = segmentCost(s, manual, true, { now: NOW, allowRed: true });
      expect(c.total).toBeGreaterThanOrEqual(s.length);
    }
  });

  it("bilinmeyen veri belirsizlik cezası alır, sıfır kabul edilmez", () => {
    const known = diamond().segments.get("AB")!;
    const unknown = diamond({ slope: null, width: null }).segments.get("AB")!;
    expect(segmentCost(unknown, manual, true, { now: NOW }).uncertainty).toBeGreaterThan(
      segmentCost(known, manual, true, { now: NOW }).uncertainty,
    );
  });
});

describe("Kullanıcı profilleri ve engel senaryoları", () => {
  it("merdivenli kısa yol: manuel profil uzun yolu, yardımlı profil kısa yolu seçer", () => {
    const g = diamond({ hasStairs: true, hasRamp: false, length: 120 });
    const m = adaptiveRoute(g, "A", "D", manual, { now: NOW });
    expect(ids(m.recommended!.steps)).toEqual(["AC", "CD"]);
    const a = adaptiveRoute(g, "A", "D", PRESET_PROFILES.assisted, { now: NOW });
    expect(ids(a.recommended!.steps)).toEqual(["AB", "BD"]);
  });

  it("eğim: %8 kısa yol manuel için yasak, akülü için serbest", () => {
    const g = diamond({ slope: 8 });
    expect(ids(adaptiveRoute(g, "A", "D", manual, { now: NOW }).recommended!.steps)).toContain("AC");
    expect(ids(adaptiveRoute(g, "A", "D", PRESET_PROFILES.powered, { now: NOW }).recommended!.steps)).toContain("AB");
  });

  it("doğrulanmış yol çalışması rotayı değiştirir", () => {
    const g = diamond({ obstacle: { kind: "road_work", blocking: true, verified: true } });
    expect(ids(adaptiveRoute(g, "A", "D", manual, { now: NOW }).recommended!.steps)).toEqual(["AC", "CD"]);
  });

  it("tüm yollar kapalıysa infeasible + teşhis rotası döner", () => {
    const g = diamond({ hasStairs: true }, { width: 0.5 });
    const r = adaptiveRoute(g, "A", "D", manual, { now: NOW });
    expect(r.feasible).toBe(false);
    expect(r.recommended).toBeNull();
    expect(r.diagnostic).toBeDefined();
    expect(r.diagnostic!.metrics.unsuitableCount).toBeGreaterThan(0);
  });
});

describe("Eksik veri senaryoları ve adaptif döngü", () => {
  it("kısa yol tamamen bilinmiyorsa AAR biraz daha uzun ama ölçülmüş yolu önerir ve gerekçe verir", () => {
    const unknown = { slope: null, width: null, hasStairs: null, surface: null, measuredAt: null, reliability: 0.3 };
    const g = diamond(unknown);
    // diamond'da BD ölçülmüş; AB bilinmiyor → kısa yolun ~%50'si gri
    const r = adaptiveRoute(g, "A", "D", manual, { now: NOW, unknownTarget: 0.2 });
    expect(r.recommended!.metrics.unknownRatio).toBeLessThanOrEqual(0.2);
    expect(r.recommended!.explanation.join(" ")).toMatch(/ÖNERİLEN/);
    // kısa (gri) yol alternatif olarak yine sunulur – kullanıcıdan saklanmaz
    expect(r.candidates.some((c) => c.metrics.unknownCount > 0)).toBe(true);
  });

  it("tek seçenek bilinmeyen yolsa rota verilir ama UYARI eklenir", () => {
    const g = diamond({ slope: null }, { slope: null });
    const r = adaptiveRoute(g, "A", "D", manual, { now: NOW, unknownTarget: 0.2 });
    expect(r.feasible).toBe(true);
    expect(r.warnings.join(" ")).toMatch(/ölçüm verisi yok/);
  });

  it("hiçbir aday hedefi tutturamazsa belirgin şekilde daha az belirsiz olan seçilir (kademeli sıralama)", () => {
    const unknown = { slope: null, width: null, hasStairs: null, measuredAt: null, reliability: 0.3 };
    // Kısa yol: 300 m, %50 bilinmiyor · Uzun yol: 420 m, ~%38 bilinmiyor (sapma 1.4×)
    const g = diamond({ ...unknown }, { ...unknown, length: 160 });
    const r = adaptiveRoute(g, "A", "D", manual, { now: NOW, unknownTarget: 0.2, maxDetour: 1.5 });
    expect(r.candidates.length).toBeGreaterThanOrEqual(2);
    expect(ids(r.recommended!.steps)).toEqual(["AC", "CD"]);
  });

  it("alternatif rotalar üretir ve birbirinden farklıdır", () => {
    const { nodes, segments } = generateDemoNetwork();
    const g = new RoadGraph(nodes, segments);
    const r = adaptiveRoute(g, "n8_0", "n0_11", PRESET_PROFILES.assisted, { now: NOW, alternatives: 3 });
    expect(r.candidates.length).toBeGreaterThanOrEqual(2);
    const [a, b] = r.candidates;
    expect(ids(a.steps).join()).not.toEqual(ids(b.steps).join());
  });
});

describe("Algoritma karşılaştırması", () => {
  it("erişilebilir algoritmalar hiçbir zaman kırmızı segment içermez", () => {
    const { nodes, segments } = generateDemoNetwork();
    const g = new RoadGraph(nodes, segments);
    const rows = compareAlgorithms(g, "n1_0", "n6_10", manual, NOW);
    for (const r of rows.slice(1)) if (r.found) expect(r.metrics!.unsuitableCount).toBe(0);
    expect(rows).toHaveLength(4);
  });
});
