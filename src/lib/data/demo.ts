/**
 * DEMO VERİSİ ÜRETİCİ – Yalova pilot bölgesi
 *
 * !!! Bu veriler GERÇEK ÖLÇÜM DEĞİLDİR. !!!
 * Algoritmayı test etmek için Yalova şehir merkezi koordinatlarına yerleştirilmiş
 * TEMSİLİ bir yaya ağıdır. Düğümler gerçek sokaklarla birebir hizalı değildir.
 * Tüm kayıtlar source = "demo" olarak işaretlenir ve arayüzde "DEMO VERİSİ"
 * rozeti ile gösterilir. Gerçek saha verisi CSV/GeoJSON içe aktarma ile yüklenir.
 *
 * Senaryo tasarımı (algoritmayı sınamak için bilinçli olarak kurgulandı):
 *  - Kuzey kenarda düz, geniş, ölçülmüş bir sahil yürüyüş yolu (uzun ama güvenli).
 *  - Güneye doğru artan eğim (tepeye çıkan sokaklar) ve birkaç merdivenli kestirme.
 *  - Merkezde kısmen ölçülmüş, kenarlarda ölçülmemiş (gri) bölgeler.
 */
import type { GraphNode, Segment, Surface } from "../routing/types";

/** Tekrarlanabilir sonuçlar için tohumlu rastgele sayı üreteci (mulberry32) */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const YALOVA_CENTER = { lat: 40.6549, lng: 29.2768 };

export interface DemoPOI {
  id: string;
  name: string;
  kind: "public" | "health" | "park" | "transport" | "toilet" | "elevator" | "parking";
  lat: number;
  lng: number;
  accessible: boolean | null;
  source: "demo";
}

export function generateDemoNetwork(seed = 2026) {
  const rand = rng(seed);
  const COLS = 12;
  const ROWS = 9;
  const dLat = 0.00095; // ~105 m
  const dLng = 0.00125; // ~105 m
  const lat0 = YALOVA_CENTER.lat + 0.0012; // kuzey kenar (sahile yakın)
  const lng0 = YALOVA_CENTER.lng - (COLS / 2) * dLng;

  const nodes: GraphNode[] = [];
  const id = (r: number, c: number) => `n${r}_${c}`;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      // hafif organik sapma
      const jLat = (rand() - 0.5) * 0.00022;
      const jLng = (rand() - 0.5) * 0.00028;
      nodes.push({ id: id(r, c), lat: lat0 - r * dLat + jLat + c * 0.00004, lng: lng0 + c * dLng + jLng });
    }
  }

  // Yükseklik modeli (m): kuzeyde deniz seviyesi, güneye ve doğuya doğru yükselen tepe
  const elev = new Map<string, number>();
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const hill = 6 * Math.exp(-((r - 6) ** 2 + (c - 8) ** 2) / 6);
      elev.set(id(r, c), 2 + r * r * 0.55 + hill + rand() * 1.2);
    }

  const segments: Segment[] = [];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const surfaces: Surface[] = ["asphalt", "asphalt", "concrete", "paving_stones", "paving_stones", "sett", "gravel", "damaged"];
  const streetNamesEW = ["Sahil Yolu (demo)", "Liman Cd. (demo)", "Çarşı Sk. (demo)", "Atatürk Cd. (demo)", "Okul Sk. (demo)", "Park Sk. (demo)", "Tepe Sk. (demo)", "Bayır Sk. (demo)", "Yayla Sk. (demo)"];

  const addSeg = (a: string, b: string, name: string, isCoast: boolean) => {
    const na = nodeMap.get(a)!;
    const nb = nodeMap.get(b)!;
    const R = 6371000;
    const toRad = (d: number) => (d * Math.PI) / 180;
    const length =
      R *
      Math.hypot(toRad(nb.lat - na.lat), toRad(nb.lng - na.lng) * Math.cos(toRad((na.lat + nb.lat) / 2))) *
      1.03;
    const rise = elev.get(b)! - elev.get(a)!;
    const trueSlope = (rise / length) * 100;
    const trueWidth = isCoast ? 3 + rand() : 0.65 + rand() * 1.6;
    const trueSurface: Surface = isCoast ? "concrete" : surfaces[Math.floor(rand() * surfaces.length)];
    const stairs = !isCoast && Math.abs(trueSlope) > 9 && rand() < 0.55;
    const crossingRoll = rand();
    const crossing = crossingRoll < 0.18 ? "marked" : crossingRoll < 0.24 ? "signals" : crossingRoll < 0.28 ? "unmarked" : "none";

    // Veri kapsamı: merkeze yakınlık arttıkça ölçülmüş olma olasılığı artar
    const [ra, ca] = a.slice(1).split("_").map(Number);
    const distCenter = Math.hypot(ra - 3, (ca - 5.5) * 0.8);
    const pMeasured = isCoast ? 1 : Math.max(0.15, 0.95 - distCenter * 0.14);
    const measured = rand() < pMeasured;
    const partial = !measured && rand() < 0.45;

    const daysAgo = Math.floor(rand() * 900);
    const measuredAt = measured || partial ? new Date(Date.UTC(2026, 11, 1) - daysAgo * 86400000).toISOString().slice(0, 10) : null;

    const seg: Segment = {
      id: `s_${a}_${b}`,
      from: a,
      to: b,
      name,
      length: Math.round(length * 10) / 10,
      slope: measured || (partial && rand() < 0.5) ? Math.round(trueSlope * 10) / 10 : null,
      width: measured || (partial && rand() < 0.5) ? Math.round(trueWidth * 100) / 100 : null,
      surface: measured || partial ? trueSurface : null,
      hasStairs: measured ? stairs : partial && rand() < 0.4 ? stairs : null,
      hasRamp: stairs ? (measured ? rand() < 0.25 : null) : false,
      crossing: measured || partial ? crossing : null,
      curbRamp: crossing === "none" ? null : measured ? rand() < 0.7 : null,
      obstacle: null,
      measuredAt,
      reliability: measured ? 0.85 : partial ? 0.6 : 0.3,
      source: "demo",
    };
    // Bilinen merdivenli segmentin eğimi anlamlı değil; merdiven kendisi sınırlayıcı
    segments.push(seg);
  };

  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      if (c + 1 < COLS) addSeg(id(r, c), id(r, c + 1), streetNamesEW[r], r === 0);
      if (r + 1 < ROWS && rand() > 0.08) addSeg(id(r, c), id(r + 1, c), `${c + 1}. Sokak (demo)`, false);
    }

  const at = (r: number, c: number) => nodeMap.get(id(r, c))!;
  const poi = (pid: string, name: string, kind: DemoPOI["kind"], r: number, c: number, accessible: boolean | null): DemoPOI => ({
    id: pid,
    name,
    kind,
    lat: at(r, c).lat + 0.00018,
    lng: at(r, c).lng + 0.0002,
    accessible,
    source: "demo",
  });
  const pois: DemoPOI[] = [
    poi("p1", "Kamu binası A (demo)", "public", 2, 5, true),
    poi("p2", "Sağlık merkezi (demo)", "health", 6, 8, true),
    poi("p3", "Sahil parkı (demo)", "park", 0, 3, true),
    poi("p4", "Otobüs durağı (demo)", "transport", 3, 1, null),
    poi("p5", "Kütüphane (demo)", "public", 5, 3, false),
    poi("p6", "İskele (demo)", "transport", 0, 9, true),
    poi("p7", "Engelli tuvaleti (demo)", "toilet", 4, 6, true),
    poi("p8", "Asansör (demo)", "elevator", 7, 2, true),
    poi("p9", "Engelli otoparkı (demo)", "parking", 1, 6, true),
    poi("p10", "Tuvalet (demo)", "toilet", 8, 5, false),
  ];

  return { nodes, segments, pois };
}
