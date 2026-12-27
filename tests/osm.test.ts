import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { fetchOverpass, osmToSegments, OverpassError, type OsmElement } from "../src/lib/osm/overpass";
import { bboxAround, inTurkey, tileBBox, tileKey, tilesForBBox, unionBBox } from "../src/lib/osm/tiles";
import { assessSegment } from "../src/lib/routing/assess";
import { RoadGraph } from "../src/lib/routing/graph";
import { PRESET_PROFILES } from "../src/lib/routing/profiles";
import { astar } from "../src/lib/routing/search";

describe("Karo (tile) sistemi", () => {
  it("bir nokta tam olarak kendi karosunun içindedir", () => {
    const p = { lat: 41.0082, lng: 28.9784 }; // İstanbul
    const b = tileBBox(tileKey(p.lat, p.lng));
    expect(p.lat).toBeGreaterThanOrEqual(b.south);
    expect(p.lat).toBeLessThan(b.north);
    expect(p.lng).toBeGreaterThanOrEqual(b.west);
    expect(p.lng).toBeLessThan(b.east);
  });

  it("bbox'ı kapsayan karoları eksiksiz ve tekrarsız listeler", () => {
    const keys = tilesForBBox({ south: 40.001, west: 29.001, north: 40.059, east: 29.039 });
    expect(keys).toHaveLength(3 * 2);
    expect(new Set(keys).size).toBe(keys.length);
    const u = unionBBox(keys);
    expect(u.south).toBeLessThanOrEqual(40.001);
    expect(u.north).toBeGreaterThanOrEqual(40.059);
  });

  it("Türkiye sınır kontrolü", () => {
    expect(inTurkey({ lat: 39.93, lng: 32.85 })).toBe(true); // Ankara
    expect(inTurkey({ lat: 38.42, lng: 27.14 })).toBe(true); // İzmir
    expect(inTurkey({ lat: 37.91, lng: 40.24 })).toBe(true); // Diyarbakır
    expect(inTurkey({ lat: 48.85, lng: 2.35 })).toBe(false); // Paris
  });

  it("rota alanı iki noktayı paylı kapsar", () => {
    const b = bboxAround({ lat: 40, lng: 29 }, { lat: 40.01, lng: 29.02 }, 0.005);
    expect(b.south).toBeCloseTo(39.995);
    expect(b.east).toBeCloseTo(29.025);
  });
});

// Küçük sentetik OSM verisi: iki yol 2 numaralı düğümde kesişir, biri merdiven
const n = (id: number, lat: number, lon: number, tags?: Record<string, string>): OsmElement => ({ type: "node", id, lat, lon, tags });
const BOX = { south: 40.0, west: 29.0, north: 40.02, east: 29.02 };
const sample: OsmElement[] = [
  n(1, 40.001, 29.001),
  n(2, 40.002, 29.002, { highway: "crossing", crossing: "traffic_signals" }),
  n(3, 40.003, 29.003, { kerb: "lowered" }),
  n(4, 40.004, 29.004),
  n(5, 40.002, 29.006),
  { type: "way", id: 100, nodes: [1, 2, 3, 4], tags: { highway: "residential", name: "Test Cd.", surface: "asphalt" } },
  { type: "way", id: 200, nodes: [2, 5], tags: { highway: "steps", incline: "15%" } },
];

describe("OSM → segment dönüşümü", () => {
  const { nodes, segments } = osmToSegments(sample, BOX);

  it("yolları kavşak düğümünde böler", () => {
    const ids = segments.map((s) => s.id).sort();
    expect(ids).toEqual(["o100_1_2", "o100_2_4", "o200_2_5"]);
    expect(nodes.map((x) => x.id).sort()).toEqual(["o1", "o2", "o4", "o5"]);
  });

  it("araç yolunda merdiven olamaz; patikada bilinmez", () => {
    const road = segments.find((s) => s.id === "o100_1_2")!;
    expect(road.hasStairs).toBe(false);
    expect(road.surface).toBe("asphalt");
    expect(road.slope).toBeNull(); // etiket yok → uydurulmaz
    expect(road.width).toBeNull();
    expect(road.source).toBe("osm");
  });

  it("highway=steps merdivendir ve manuel sandalye için KIRMIZI olur", () => {
    const steps = segments.find((s) => s.id === "o200_2_5")!;
    expect(steps.hasStairs).toBe(true);
    expect(steps.slope).toBe(15);
    expect(assessSegment(steps, PRESET_PROFILES.manual).status).toBe("red");
  });

  it("ara düğümlerdeki geçit ve bordür etiketleri okunur", () => {
    const s = segments.find((x) => x.id === "o100_2_4")!;
    expect(s.crossing).toBe("signals");
    expect(s.curbRamp).toBe(true);
    expect(s.geometry).toHaveLength(1); // 3 numaralı düğüm ara nokta
  });

  it("etiketsiz OSM yolu GRİ'dir (bilinmeyen ≠ erişilebilir)", () => {
    const road = segments.find((s) => s.id === "o100_1_2")!;
    expect(assessSegment(road, PRESET_PROFILES.manual).status).toBe("gray");
  });

  it("sorgu kutusu dışındaki düğümde bölerek komşu karoyla bağlantıyı korur", () => {
    // 4 numaralı düğüm kutunun dışında kalacak şekilde küçük kutu
    const small = { south: 40.0, west: 29.0, north: 40.0035, east: 29.0035 };
    const extra: OsmElement[] = [...sample.slice(0, 5), n(6, 40.005, 29.005),
      { type: "way", id: 300, nodes: [1, 4, 6], tags: { highway: "footway" } }];
    const r = osmToSegments(extra, small);
    expect(r.segments.map((s) => s.id)).toContain("o300_1_4");
    expect(r.segments.map((s) => s.id)).toContain("o300_4_6");
  });

  it("iki ayrı karo indirmesi aynı OSM düğümünde birleşir ve rota bulunur", () => {
    const tileA: OsmElement[] = [n(1, 40.001, 29.001), n(2, 40.019, 29.001), n(3, 40.025, 29.001),
      { type: "way", id: 1, nodes: [1, 2, 3], tags: { highway: "footway" } }];
    const tileB: OsmElement[] = [n(2, 40.019, 29.001), n(3, 40.025, 29.001), n(4, 40.035, 29.001),
      { type: "way", id: 2, nodes: [3, 4], tags: { highway: "footway" } }];
    const a = osmToSegments(tileA, { south: 40.0, west: 29.0, north: 40.02, east: 29.02 });
    const b = osmToSegments(tileB, { south: 40.02, west: 29.0, north: 40.04, east: 29.02 }, new Set(a.nodes.map((x) => x.id)));
    const nodes = new Map([...a.nodes, ...b.nodes].map((x) => [x.id, x]));
    const g = new RoadGraph([...nodes.values()], [...a.segments, ...b.segments]);
    const r = astar(g, "o1", "o4", (s) => s.length);
    expect(r.found).toBe(true);
  });
});

describe("Overpass istemcisi", () => {
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

  it("sunucu meşgulse (502/429) üstel geri çekilmeyle yeniden dener", async () => {
    const calls: number[] = [];
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response("busy", { status: 502 }))
      .mockResolvedValueOnce(new Response("slow down", { status: 429 }))
      .mockResolvedValueOnce(ok({ elements: sample }));
    const els = await fetchOverpass(BOX, { fetchImpl, sleep: async (ms) => void calls.push(ms) });
    expect(els).toHaveLength(sample.length);
    expect(calls).toEqual([2000, 4000]);
    const headers = fetchImpl.mock.calls[0][1].headers;
    expect(headers["User-Agent"]).toMatch(/AccessMap/);
  });

  it("kalıcı hatada (400) hemen vazgeçer", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("bad", { status: 400 }));
    await expect(fetchOverpass(BOX, { fetchImpl, sleep: async () => {} })).rejects.toBeInstanceOf(OverpassError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("deneme hakkı bitince hata fırlatır", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("busy", { status: 504 }));
    await expect(fetchOverpass(BOX, { fetchImpl, retries: 2, sleep: async () => {} })).rejects.toThrow(/504/);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
});

describe("Karo önbelleği (uçtan uca, bellek içi veritabanı)", () => {
  beforeAll(() => {
    process.env.ACCESSMAP_DB = ":memory:";
  });
  afterEach(() => vi.unstubAllGlobals());

  it("ilk istekte indirir, ikincide önbellekten okur; demo ağı ayrı kalır", async () => {
    const repo = await import("../src/lib/data/repo");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ elements: sample }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const box = { south: 40.0005, west: 29.0005, north: 40.0045, east: 29.0065 };

    const first = await repo.ensureTiles(box);
    expect(first.cached).toBe(false);
    expect(first.addedSegments).toBe(3);
    const second = await repo.ensureTiles(box);
    expect(second.cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const osm = repo.getGraphForBBox(box, "osm");
    expect(osm.segments.size).toBe(3);
    expect([...osm.segments.values()].every((s) => s.source === "osm")).toBe(true);
    // Yalova demo ağı OSM modunda görünmez
    const demo = repo.getGraph("demo");
    expect(demo.segments.size).toBeGreaterThan(100);
    expect([...demo.segments.values()].every((s) => s.source === "demo")).toBe(true);
  });
});

describe("Erişilebilir mekanlar (OSM)", () => {
  it("tuvalet, asansör ve engelli otoparkını tanır; erişilebilirliği yalnızca etikete göre belirler", async () => {
    const { osmToPois } = await import("../src/lib/osm/overpass");
    const pois = osmToPois([
      { type: "node", id: 1, lat: 40, lon: 29, tags: { amenity: "toilets", wheelchair: "yes" } },
      { type: "way", id: 2, center: { lat: 40.1, lon: 29.1 }, tags: { amenity: "toilets", "toilets:wheelchair": "no", name: "Park WC" } },
      { type: "node", id: 3, lat: 40, lon: 29, tags: { amenity: "toilets", wheelchair: "limited" } },
      { type: "node", id: 4, lat: 40, lon: 29, tags: { highway: "elevator" } },
      { type: "node", id: 5, lat: 40, lon: 29, tags: { amenity: "parking_space", parking_space: "disabled" } },
      { type: "way", id: 6, center: { lat: 40, lon: 29 }, tags: { amenity: "parking", "capacity:disabled": "0" } },
      { type: "node", id: 7, lat: 40, lon: 29, tags: { amenity: "bench" } },
      { type: "way", id: 8, tags: { amenity: "toilets", wheelchair: "yes" } },
    ]);
    expect(pois.map((p) => [p.id, p.kind, p.accessible])).toEqual([
      ["osm-n1", "toilet", true],
      ["osm-w2", "toilet", false],
      ["osm-n3", "toilet", null],
      ["osm-n4", "elevator", true],
      ["osm-n5", "parking", true],
      ["osm-w6", "parking", false],
    ]);
    expect(pois[1].name).toBe("Park WC");
    expect(pois[0].name).toBe("Engelli tuvaleti");
  });

  it("sorgu mekanları yalnızca etiket ve merkezle ister (yol ağına karışmaz)", async () => {
    const { buildQuery, osmToSegments } = await import("../src/lib/osm/overpass");
    expect(buildQuery({ south: 40, west: 29, north: 40.01, east: 29.01 })).toContain("out tags center;");
    const r = osmToSegments([{ type: "way", id: 9, tags: { amenity: "toilets" } } as never], { south: 39, west: 28, north: 41, east: 30 });
    expect(r.segments).toHaveLength(0);
  });
});
