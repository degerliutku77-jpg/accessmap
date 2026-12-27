import { describe, expect, it } from "vitest";
import { CSV_TEMPLATE, parseCSV, parseGeoJSON } from "../src/lib/data/importers";
import { applyReports, type Report } from "../src/lib/data/reportOverlay";
import { assessSegment } from "../src/lib/routing/assess";
import { PRESET_PROFILES } from "../src/lib/routing/profiles";
import { NOW, seg } from "./helpers";

const report = (over: Partial<Report>): Report => ({
  id: "r1", category: "road_work", description: "", lat: 0, lng: 0, segmentId: "x", photo: null,
  status: "pending", reporter: null, createdAt: "", reviewedAt: null, reviewedBy: null, ...over,
});

describe("Rapor → segment yansıtma", () => {
  const base = [seg("x", "a", "b")];
  const manual = PRESET_PROFILES.manual;

  it("bekleyen rapor rotayı kapatmaz ama TURUNCU yapar", () => {
    const [s] = applyReports(base, [report({ status: "pending" })]);
    expect(assessSegment(s, manual, NOW).status).toBe("orange");
  });

  it("doğrulanmış yol çalışması KIRMIZI yapar", () => {
    const [s] = applyReports(base, [report({ status: "verified" })]);
    expect(assessSegment(s, manual, NOW).status).toBe("red");
  });

  it("doğrulanmış merdiven raporu merdiven verisini günceller", () => {
    const [s] = applyReports(base, [report({ status: "verified", category: "stairs" })]);
    expect(s.hasStairs).toBe(true);
  });

  it("reddedilen ve çözülen raporların etkisi yok", () => {
    const out = applyReports(base, [report({ status: "rejected" }), report({ id: "r2", status: "resolved" })]);
    expect(out[0]).toEqual(base[0]);
  });

  it("orijinal segment nesnesi değiştirilmez (immutability)", () => {
    applyReports(base, [report({ status: "verified" })]);
    expect(base[0].obstacle).toBeNull();
  });
});

describe("CSV içe aktarma", () => {
  it("şablon dosyası ayrıştırılır, boş hücreler null olur", () => {
    const r = parseCSV(CSV_TEMPLATE);
    expect(r.errors).toEqual([]);
    expect(r.items).toHaveLength(2);
    expect(r.items[1].slope).toBeNull(); // boş = ölçülmedi, 0 DEĞİL
    expect(r.items[1].hasStairs).toBeNull();
    expect(r.items[0].slope).toBe(2.5);
    expect(r.items[0].surface).toBe("paving_stones");
  });

  it("noktalı virgül ayırıcı ve Türkçe evet/hayır desteklenir", () => {
    const r = parseCSV("from_lat;from_lng;to_lat;to_lng;has_stairs\n40,1;29,1;40,2;29,2;evet");
    expect(r.items[0].hasStairs).toBe(true);
    expect(r.items[0].coords[0].lat).toBeCloseTo(40.1);
  });

  it("eksik zorunlu sütun ve hatalı koordinat raporlanır", () => {
    expect(parseCSV("a,b\n1,2").errors[0]).toMatch(/Zorunlu/);
    const r = parseCSV("from_lat,from_lng,to_lat,to_lng\n999,29,40,29");
    expect(r.items).toHaveLength(0);
    expect(r.errors[0]).toMatch(/geçersiz koordinat/);
  });
});

describe("GeoJSON içe aktarma", () => {
  it("LineString ve OSM etiketlerini yorumlar", () => {
    const r = parseGeoJSON({
      type: "FeatureCollection",
      features: [
        { type: "Feature", geometry: { type: "LineString", coordinates: [[29.27, 40.65], [29.271, 40.651]] }, properties: { highway: "steps", surface: "cobblestone", incline: "12%" } },
        { type: "Feature", geometry: { type: "LineString", coordinates: [[29.27, 40.65], [29.272, 40.65]] }, properties: { highway: "footway" } },
      ],
    });
    expect(r.errors).toEqual([]);
    expect(r.items[0].hasStairs).toBe(true);
    expect(r.items[0].surface).toBe("sett");
    expect(r.items[0].slope).toBe(12);
    // Etiketsiz yol: her şey bilinmiyor
    expect(r.items[1].slope).toBeNull();
    expect(r.items[1].hasStairs).toBeNull();
    expect(r.items[1].width).toBeNull();
  });

  it("geçersiz girdiyi reddeder", () => {
    expect(parseGeoJSON("{").errors[0]).toMatch(/JSON/);
    expect(parseGeoJSON({ type: "Feature" }).errors[0]).toMatch(/FeatureCollection/);
  });
});
