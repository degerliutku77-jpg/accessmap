import { describe, expect, it } from "vitest";
import { speechText } from "../src/lib/client/voice";
import { buildInstructions, classifyTurn, progressOnRoute, routeLine, spokenDistance, turnAngle, type GuidanceStep } from "../src/lib/guidance";
import { assessSegment } from "../src/lib/routing/assess";
import { segmentCost } from "../src/lib/routing/cost";
import { PRESET_PROFILES } from "../src/lib/routing/profiles";
import { NOW, seg } from "./helpers";

const step = (name: string | null, points: [number, number][], over: Partial<GuidanceStep> = {}): GuidanceStep => ({
  name, points, status: "green", reasons: [], length: 100, ...over,
});

describe("Yol tarifi", () => {
  it("dönüş açısı yönü ve büyüklüğüne göre sınıflandırılır", () => {
    expect(turnAngle(0, 90)).toBe(90);
    expect(turnAngle(10, 350)).toBe(-20);
    expect(classifyTurn(5)).toBe("straight");
    expect(classifyTurn(-40)).toBe("slight-left");
    expect(classifyTurn(90)).toBe("right");
    expect(classifyTurn(-100)).toBe("left");
    expect(classifyTurn(170)).toBe("uturn");
  });

  it("kuzeye gidip doğuya dönen rota: başlangıç, sağa dönüş ve varış", () => {
    const ins = buildInstructions([
      step("Atatürk Caddesi", [[40, 29], [40.001, 29]]),
      step("Cumhuriyet Sokak", [[40.001, 29], [40.001, 29.0013]]),
    ]);
    expect(ins.map((x) => x.kind)).toEqual(["start", "right", "arrive"]);
    expect(ins[0].text).toMatch(/^Kuzey yönünde Atatürk Caddesi boyunca 100 metre ilerleyin/);
    expect(ins[1].text).toMatch(/^Sağa dönün, Cumhuriyet Sokak boyunca/);
    expect(ins[1].at).toBe(100);
  });

  it("aynı isimli ve düz devam eden parçalar tek yönergede birleşir", () => {
    const ins = buildInstructions([
      step("A", [[40, 29], [40.0005, 29]]),
      step("A", [[40.0005, 29], [40.001, 29]]),
    ]);
    expect(ins).toHaveLength(2);
    expect(ins[0].length).toBe(200);
  });

  it("riskli bölümler uyarı içerir; ölçülmemiş bölüm açıkça belirtilir", () => {
    const ins = buildInstructions([
      step("A", [[40, 29], [40.001, 29]], { status: "gray" }),
      step("B", [[40.001, 29], [40.001, 29.001]], { status: "orange", reasons: ["İşaretsiz yaya geçişi"] }),
    ]);
    expect(ins[0].warning).toMatch(/ölçüm verisi yok/);
    expect(ins[1].warning).toBe("Dikkat: İşaretsiz yaya geçişi.");
  });

  it("kısaltmalar ve semboller seslendirme için açılır", () => {
    expect(speechText("Tepe Sk. (demo) boyunca, %40 eğim")).toBe("Tepe Sokak boyunca, yüzde 40 eğim");
  });

  it("mesafeler seslendirmeye uygun yuvarlanır", () => {
    expect(spokenDistance(123)).toBe("120 metre");
    expect(spokenDistance(1460)).toBe("1,5 kilometre");
  });

  it("konumun rotadaki ilerlemesi ve rotadan sapma hesaplanır", () => {
    const line = routeLine([step(null, [[40, 29], [40.002, 29]])]);
    const onRoute = progressOnRoute(line, [40.001, 29]);
    expect(onRoute.offRoute).toBeLessThan(1);
    expect(onRoute.along).toBeGreaterThan(100);
    expect(onRoute.along).toBeLessThan(120);
    expect(progressOnRoute(line, [40.001, 29.001]).offRoute).toBeGreaterThan(80);
  });
});

describe("Görme ve işitme engelli profilleri", () => {
  const stairs = seg("s", "a", "b", { hasStairs: true, hasRamp: false });
  const unmarked = seg("c", "a", "b", { crossing: "unmarked", curbRamp: true });
  const raisedKerb = seg("k", "a", "b", { crossing: "signals", curbRamp: false });

  it("rampasız merdiven: tekerlekli sandalye için KIRMIZI, görme engelli için uyarılı, işitme engelli için engel değil", () => {
    expect(assessSegment(stairs, PRESET_PROFILES.manual, NOW).status).toBe("red");
    const v = assessSegment(stairs, PRESET_PROFILES.visual, NOW);
    expect(v.status).toBe("orange");
    expect(v.reasons).toContain("Merdiven var (basamaklara dikkat)");
    expect(assessSegment(stairs, PRESET_PROFILES.hearing, NOW).status).toBe("green");
  });

  it("işaretsiz geçit görme/işitme engelli için gerekçeli TURUNCU ve daha pahalı", () => {
    expect(assessSegment(unmarked, PRESET_PROFILES.hearing, NOW).reasons[0]).toMatch(/araç sesi duyulmayabilir/);
    expect(assessSegment(unmarked, PRESET_PROFILES.visual, NOW).reasons[0]).toMatch(/görme engelli için riskli/);
    const sensory = segmentCost(unmarked, PRESET_PROFILES.visual, true, { now: NOW }).obstacle;
    const wheel = segmentCost(unmarked, PRESET_PROFILES.manual, true, { now: NOW }).obstacle;
    expect(sensory).toBeGreaterThan(wheel);
  });

  it("yükseltilmiş bordür tekerlekli sandalyeyi engeller, görme engelliyi engellemez", () => {
    expect(assessSegment(raisedKerb, PRESET_PROFILES.manual, NOW).status).toBe("red");
    expect(assessSegment(raisedKerb, PRESET_PROFILES.visual, NOW).status).not.toBe("red");
  });
});
