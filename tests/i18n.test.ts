import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { _setLangForTest, tr } from "../src/lib/i18n";
import { buildInstructions } from "../src/lib/guidance";

describe("İngilizce arayüz çevirisi", () => {
  beforeAll(() => _setLangForTest("en"));
  afterAll(() => _setLangForTest("tr"));

  it("sözlük, boşlukları koruyarak birebir çevirir", () => {
    expect(tr("Rota planla")).toBe("Plan route");
    expect(tr("  Sağa dönün ")).toBe("  Turn right ");
  });

  it("sayılı gerekçeleri kalıpla çevirir (ondalık ve yüzde biçimi düzeltilir)", () => {
    expect(tr("Eğim %8.0 > sınır %6")).toBe("Slope 8.0% > limit 6%");
    expect(tr("Ölçülmemiş: eğim, kaldırım genişliği")).toBe("Not measured: slope, sidewalk width");
    expect(tr("1,1 kilometre, yaklaşık 19 dakika. Dikkat: Önerilen rotanın %30 kısmında ölçüm verisi yok. Gri bölümler erişilebilir ya da erişilemez olabilir; önceden kontrol önerilir."))
      .toBe("1.1 kilometers, about 19 minutes. Caution: 30% of the recommended route has no measurement data. Gray sections may be accessible or inaccessible; checking in advance is recommended.");
  });

  it("üretilen tüm yönergeler İngilizceye çevrilir (Türkçe kelime kalmaz, sokak adı korunur)", () => {
    const ins = buildInstructions([
      { name: "Tepe Sk.", length: 430, points: [[40.65, 29.27], [40.65, 29.275]], status: "orange", reasons: ["Zorlayıcı zemin: çakıl"] },
      { name: "Bayır Sk.", length: 110, points: [[40.65, 29.275], [40.651, 29.275]], status: "green", reasons: [] },
    ] as never);
    const en = ins.map((i) => tr(i.text));
    expect(en[0]).toBe("Head east along Tepe Sk. for 430 meters. Caution: Difficult surface: gravel.");
    expect(en[1]).toMatch(/^Turn left, then continue along Bayır Sk\. for 110 meters\.$/);
    expect(en[2]).toBe("You have arrived at your destination.");
    expect(tr("50 metre sonra sola dönün, Bayır Sk. boyunca 110 metre ilerleyin.")).toBe("In 50 meters, turn left, then continue along Bayır Sk. for 110 meters.");
  });

  it("çevirisi olmayan metin (ör. yer adı) olduğu gibi kalır; Türkçe seçiliyse hiçbir şey değişmez", () => {
    expect(tr("Atatürk Cd. (demo)")).toBe("Atatürk Cd. (demo)");
    _setLangForTest("tr");
    expect(tr("Rota planla")).toBe("Rota planla");
    _setLangForTest("en");
  });
});
