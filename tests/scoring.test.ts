import { describe, expect, it } from "vitest";
import { PRESET_PROFILES } from "../src/lib/routing/profiles";
import { scoreSegment } from "../src/lib/routing/scoring";
import { NOW, seg } from "./helpers";

const manual = PRESET_PROFILES.manual;

describe("Erişilebilirlik puanlama motoru", () => {
  it("ideal segment yüksek puan alır", () => {
    const s = scoreSegment(seg("x", "a", "b"), manual, NOW);
    expect(s.score).not.toBeNull();
    expect(s.score!).toBeGreaterThanOrEqual(85);
  });

  it("yeterli veri yoksa puan BELİRSİZ, sıfır değil", () => {
    const s = scoreSegment(seg("x", "a", "b", { slope: null, width: null, surface: null }), manual, NOW);
    expect(s.score).toBeNull();
    expect(s.label).toBe("Belirsiz");
    expect(s.coverage).toBeLessThan(0.7);
  });

  it("ölçülmemiş faktörler ortalamayı aşağı çekmez", () => {
    const full = scoreSegment(seg("x", "a", "b"), manual, NOW);
    const partial = scoreSegment(seg("x", "a", "b", { surface: null }), manual, NOW);
    expect(partial.score).not.toBeNull();
    expect(Math.abs(partial.score! - full.score!)).toBeLessThan(10);
  });

  it("rampasız merdiven puanı üstten sınırlar", () => {
    const s = scoreSegment(seg("x", "a", "b", { hasStairs: true, hasRamp: false }), manual, NOW);
    expect(s.score!).toBeLessThanOrEqual(25);
  });

  it("her faktör için açıklama döner", () => {
    const s = scoreSegment(seg("x", "a", "b", { slope: 3 }), manual, NOW);
    expect(s.factors.map((f) => f.key)).toEqual(["slope", "width", "surface", "ramp", "obstacle", "reliability"]);
    expect(s.factors.every((f) => f.note.length > 0)).toBe(true);
  });

  it("sınırı aşan eğim (KIRMIZI segment) yüksek puan alamaz", () => {
    const r = scoreSegment(seg("x", "a", "b", { slope: 8 }), PRESET_PROFILES.manual, NOW);
    expect(r.score).not.toBeNull();
    expect(r.score!).toBeLessThanOrEqual(25);
  });
});
