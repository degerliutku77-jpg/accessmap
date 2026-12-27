/**
 * Yalova merkez yaya ağını OpenStreetMap'ten (Overpass API) indirir ve
 * ACCESSMAP içe aktarma formatında GeoJSON'a dönüştürür.
 *
 *   npm run osm:import                → data/yalova-osm.geojson
 *   Ardından: Yönetici → Veri içe aktar → kaynak "OpenStreetMap"
 *
 * ÖNEMLİ: OSM gerçek yol GEOMETRİSİ sağlar; erişilebilirlik etiketleri (eğim,
 * genişlik, kerb…) çoğu yolda yoktur. Etiketi olmayan alanlar null kalır ve
 * uygulamada GRİ (veri yok) gösterilir. Hiçbir değer uydurulmaz.
 */
import fs from "node:fs";
import path from "node:path";

// Yalova şehir merkezi sınır kutusu (güney, batı, kuzey, doğu)
const BBOX = [40.645, 29.258, 40.663, 29.292];
const ENDPOINT = process.env.OVERPASS_URL ?? "https://overpass-api.de/api/interpreter";

const query = `
[out:json][timeout:90];
(
  way["highway"~"^(footway|pedestrian|path|steps|living_street|residential|tertiary|secondary|primary|unclassified|service)$"]
     ["access"!~"private|no"](${BBOX.join(",")});
);
(._;>;);
out body;`;

interface OsmNode { type: "node"; id: number; lat: number; lon: number; tags?: Record<string, string> }
interface OsmWay { type: "way"; id: number; nodes: number[]; tags?: Record<string, string> }

async function main() {
  console.log("Overpass API sorgulanıyor…", ENDPOINT);
  const res = await fetch(ENDPOINT, { method: "POST", body: "data=" + encodeURIComponent(query), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
  if (!res.ok) throw new Error(`Overpass hatası: ${res.status} ${await res.text()}`);
  const data = (await res.json()) as { elements: (OsmNode | OsmWay)[] };

  const nodes = new Map<number, OsmNode>();
  const ways: OsmWay[] = [];
  for (const e of data.elements) e.type === "node" ? nodes.set(e.id, e) : ways.push(e);

  // Kesişim düğümleri: birden fazla yolda kullanılan düğümlerde yolları böl (graf topolojisi)
  const usage = new Map<number, number>();
  for (const w of ways) for (const n of w.nodes) usage.set(n, (usage.get(n) ?? 0) + 1);

  const features: object[] = [];
  for (const w of ways) {
    const t = w.tags ?? {};
    let part: number[] = [];
    const flush = () => {
      if (part.length >= 2) {
        const coords = part.map((id) => nodes.get(id)).filter(Boolean).map((n) => [n!.lon, n!.lat]);
        // Yaya geçidi / bordür bilgisi segment içindeki düğümlerde olabilir
        const nodeTags = part.map((id) => nodes.get(id)?.tags ?? {});
        const crossingNode = nodeTags.find((nt) => nt.highway === "crossing" || nt.crossing);
        const kerbNode = nodeTags.find((nt) => nt.kerb);
        features.push({
          type: "Feature",
          geometry: { type: "LineString", coordinates: coords },
          properties: {
            name: t.name ?? null,
            highway: t.highway,
            incline: t.incline ?? null,
            width: t.width ?? t["sidewalk:width"] ?? t["footway:width"] ?? null,
            surface: t.surface ?? null,
            kerb: kerbNode?.kerb ?? null,
            crossing: crossingNode ? crossingNode.crossing ?? "marked" : null,
            ramp: t.ramp ?? t["ramp:wheelchair"] ?? null,
            check_date: t.check_date ?? null,
            osm_id: w.id,
          },
        });
      }
    };
    w.nodes.forEach((id, i) => {
      part.push(id);
      if (i > 0 && i < w.nodes.length - 1 && (usage.get(id) ?? 0) > 1) {
        flush();
        part = [id];
      }
    });
    flush();
  }

  const out = path.join(process.cwd(), "data", "yalova-osm.geojson");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ type: "FeatureCollection", features }));
  console.log(`${ways.length} OSM yolu → ${features.length} segment yazıldı: ${out}`);
  console.log("Yönetici panelinde 'Veri içe aktar' ile yükleyin (kaynak: OpenStreetMap).");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
