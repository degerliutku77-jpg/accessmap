import { describe, expect, it } from "vitest";
import { assessSegment, effectiveConfidence } from "../src/lib/routing/assess";
import { PRESET_PROFILES } from "../src/lib/routing/profiles";
import { NOW, seg } from "./helpers";

const manual = PRESET_PROFILES.manual;
const powered = PRESET_PROFILES.powered;
const assisted = PRESET_PROFILES.assisted;

describe("Segment sınıflandırma", () => {
  it("ölçülmüş ve uygun segment YEŞİL", () => {
    expect(assessSegment(seg("x", "a", "b"), manual, NOW).status).toBe("green");
  });

  it("eğim sınırı aşılırsa KIRMIZI, profile göre değişir", () => {
    const s = seg("x", "a", "b", { slope: 8 });
    expect(assessSegment(s, manual, NOW).status).toBe("red"); // sınır %6
    expect(assessSegment(s, powered, NOW).status).not.toBe("red"); // sınır %10
  });

  it("yokuş aşağı dik eğim de sınır dışıdır (mutlak değer)", () => {
    expect(assessSegment(seg("x", "a", "b", { slope: -9 }), manual, NOW).status).toBe("red");
  });

  it("genişlik yetersizse KIRMIZI", () => {
    expect(assessSegment(seg("x", "a", "b", { width: 0.7 }), manual, NOW).status).toBe("red");
  });

  it("rampasız merdiven: toleransa göre KIRMIZI / TURUNCU", () => {
    const s = seg("x", "a", "b", { hasStairs: true, hasRamp: false });
    expect(assessSegment(s, manual, NOW).status).toBe("red");
    expect(assessSegment(s, assisted, NOW).status).toBe("orange");
  });

  it("merdiven + rampa engel sayılmaz", () => {
    const s = seg("x", "a", "b", { hasStairs: true, hasRamp: true });
    expect(assessSegment(s, manual, NOW).status).toBe("green");
  });

  it("BİLİNMEYEN veri asla yeşil sayılmaz → GRİ", () => {
    for (const field of ["slope", "width", "hasStairs"] as const) {
      const a = assessSegment(seg("x", "a", "b", { [field]: null }), manual, NOW);
      expect(a.status).toBe("gray");
      expect(a.unknownFields).toContain(field);
    }
  });

  it("bilinen ihlal, eksik veriden önceliklidir (merdiven kesin, eğim bilinmiyor → KIRMIZI)", () => {
    const s = seg("x", "a", "b", { slope: null, hasStairs: true });
    expect(assessSegment(s, manual, NOW).status).toBe("red");
  });

  it("doğrulanmış kapatan engel KIRMIZI, doğrulanmamış bildirim TURUNCU", () => {
    const v = seg("x", "a", "b", { obstacle: { kind: "road_work", blocking: true, verified: true } });
    const u = seg("x", "a", "b", { obstacle: { kind: "road_work", blocking: true, verified: false } });
    expect(assessSegment(v, manual, NOW).status).toBe("red");
    expect(assessSegment(u, manual, NOW).status).toBe("orange");
  });

  it("sınıra yakın eğim TURUNCU", () => {
    expect(assessSegment(seg("x", "a", "b", { slope: 5.5 }), manual, NOW).status).toBe("orange");
  });

  it("geçitte bordür rampası yoksa tekerlekli sandalye için KIRMIZI", () => {
    const s = seg("x", "a", "b", { crossing: "marked", curbRamp: false });
    expect(assessSegment(s, manual, NOW).status).toBe("red");
  });

  it("eski ölçüm güveni düşürür", () => {
    const fresh = effectiveConfidence(seg("x", "a", "b", { measuredAt: "2026-11-01" }), NOW);
    const old = effectiveConfidence(seg("x", "a", "b", { measuredAt: "2023-11-01" }), NOW);
    const never = effectiveConfidence(seg("x", "a", "b", { measuredAt: null }), NOW);
    expect(fresh).toBeGreaterThan(old);
    expect(never).toBeLessThan(fresh);
  });
});
