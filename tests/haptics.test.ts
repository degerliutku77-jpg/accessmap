import { describe, expect, it } from "vitest";
import { HAPTICS, hapticPattern } from "../src/lib/client/haptics";

const pulses = (p: number[]) => p.filter((_, i) => i % 2 === 0);

describe("Titreşim dili", () => {
  it("sol = 2 kısa, sağ = 1 uzun; hafif dönüşler aynı yönün desenini kullanır", () => {
    expect(pulses(hapticPattern("left"))).toEqual([100, 100]);
    expect(pulses(hapticPattern("right"))).toEqual([450]);
    expect(hapticPattern("slight-left")).toEqual(hapticPattern("left"));
    expect(hapticPattern("slight-right")).toEqual(hapticPattern("right"));
  });

  it("tüm desenler birbirinden farklıdır (karıştırılamaz)", () => {
    const keys = Object.values(HAPTICS).map((h) => h.pattern.join(","));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("uyarılı yönergede önce yön, sonra tehlike deseni çalar; varışta tehlike eklenmez", () => {
    expect(hapticPattern("left", true)).toEqual([...HAPTICS.left.pattern, 500, ...HAPTICS.warning.pattern]);
    expect(hapticPattern("arrive", true)).toEqual(HAPTICS.arrive.pattern);
  });
});
