import { beforeAll, describe, expect, it } from "vitest";
import { percentToDegrees, summarize, tiltPercent } from "../src/lib/client/inclinometer";

describe("Telefonla eğim ölçme – hesap", () => {
  const G = 9.81;
  const onSlope = (deg: number, rotateDeg = 0) => {
    const t = (deg * Math.PI) / 180;
    const r = (rotateDeg * Math.PI) / 180;
    // eğimli yüzeyde telefon: yüzeye paralel bileşen g·sinθ, telefon yüzey üzerinde döndürülmüş olabilir
    return { x: G * Math.sin(t) * Math.sin(r), y: G * Math.sin(t) * Math.cos(r), z: G * Math.cos(t) };
  };

  it("düz zemin %0, 45° = %100", () => {
    expect(tiltPercent({ x: 0, y: 0, z: G })).toBe(0);
    expect(tiltPercent(onSlope(45))).toBeCloseTo(100, 5);
  });

  it("%8 rampa telefonun yüzey üzerindeki dönüşünden bağımsız ölçülür", () => {
    const deg = (Math.atan(0.08) * 180) / Math.PI;
    for (const rot of [0, 37, 90, 180]) expect(tiltPercent(onSlope(deg, rot))).toBeCloseTo(8, 6);
    expect(percentToDegrees(8)).toBeCloseTo(4.57, 2);
  });

  it("düz zeminde kalibrasyon telefonun kendi sapmasını düzeltir", () => {
    const bias = { x: 0.15, y: -0.1 };
    expect(tiltPercent({ x: 0.15, y: -0.1, z: G }, bias)).toBe(0);
  });

  it("medyan ve oynama: sabit ölçüm kabul, sallanan ölçüm yüksek sapma", () => {
    expect(summarize([6, 6.1, 5.9, 6, 6]).median).toBe(6);
    expect(summarize([6, 6.1, 5.9, 6]).std).toBeLessThan(0.1);
    expect(summarize([2, 9, 4, 12, 6]).std).toBeGreaterThan(3);
  });
});

describe("Kullanıcı ölçümü kaydı (API, bellek içi veritabanı)", () => {
  beforeAll(() => {
    process.env.ACCESSMAP_DB = ":memory:";
  });

  const patch = async (id: string, body: unknown) => {
    const { PATCH } = await import("../src/app/api/segments/[id]/route");
    return PATCH(new Request("http://x/api/segments/" + id, { method: "PATCH", body: JSON.stringify(body) }), { params: Promise.resolve({ id }) });
  };

  it("eğimi düşük güvenle (%60) ve bugünün tarihiyle kaydeder; doğrulanmış yol değiştirilemez", async () => {
    const { getDb } = await import("../src/lib/data/db");
    const repo = await import("../src/lib/data/repo");
    const id = (getDb().prepare("SELECT id FROM segments LIMIT 1").get() as { id: string }).id;

    const ok = await patch(id, { by: "user", slope: -7.24, width: 1.234, reliability: 1, verified: true });
    expect(ok.status).toBe(200);
    const seg = repo.getSegmentGraph(id)!;
    expect(seg.segment.slope).toBe(7.2); // büyüklük kaydedilir
    expect(seg.segment.width).toBe(1.23);
    expect(seg.segment.reliability).toBe(0.6); // kullanıcı güveni yükseltemez
    expect(seg.verified).toBe(false); // kullanıcı kendini doğrulayamaz
    expect(seg.segment.measuredAt).toBe(new Date().toISOString().slice(0, 10));

    repo.updateSegment(id, { verified: true });
    expect((await patch(id, { by: "user", slope: 1 })).status).toBe(409);
    expect((await patch(id, { by: "user", slope: 80 })).status).toBe(409);
  });

  it("geçersiz eğim reddedilir", async () => {
    const { getDb } = await import("../src/lib/data/db");
    const id = (getDb().prepare("SELECT id FROM segments WHERE verified = 0 LIMIT 1").get() as { id: string }).id;
    expect((await patch(id, { by: "user", slope: 80 })).status).toBe(400);
    expect((await patch(id, { by: "user", slope: "çok" })).status).toBe(400);
  });
});
