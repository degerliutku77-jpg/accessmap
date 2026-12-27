/**
 * OpenStreetMap (Overpass API) → ACCESSMAP segmentleri.
 *
 * Bağlantı (topoloji) kuralı: Bir OSM yolu şu düğümlerde bölünür:
 *   (1) indirilen veride birden fazla yolun kullandığı düğümler (kavşaklar),
 *   (2) sorgu kutusunun DIŞINDA kalan düğümler – bunlar henüz indirilmemiş komşu
 *       karodaki yollarla kesişiyor olabilir (o yol kutuyla kesişmediği için gelmedi),
 *   (3) veritabanında zaten graf düğümü olan noktalar (önceki karolarla birleşme).
 * Düğüm kimlikleri OSM kimliğinden türetildiği için ("o123") komşu karolar
 * aynı düğümde kendiliğinden birleşir.
 *
 * Veri dürüstlüğü: OSM'de etiketi olmayan özellik null kalır (GRİ).
 * Tek çıkarım: motorlu taşıt yolu (residential, tertiary…) merdiven içeremez → hasStairs=false.
 */
import { polylineLength } from "../routing/graph";
import type { CrossingType, GraphNode, Segment, Surface } from "../routing/types";
import type { BBox } from "./tiles";

export const PEDESTRIAN_HIGHWAYS = [
  "footway", "pedestrian", "path", "steps", "living_street", "residential", "tertiary", "tertiary_link",
  "secondary", "secondary_link", "primary", "primary_link", "unclassified", "service", "corridor",
];

/** Araç yolları: fiziksel olarak merdiven içeremez */
const VEHICLE_ROADS = new Set([
  "living_street", "residential", "tertiary", "tertiary_link", "secondary", "secondary_link",
  "primary", "primary_link", "unclassified", "service",
]);

const OSM_SURFACE: Record<string, Surface> = {
  asphalt: "asphalt", paved: "asphalt", concrete: "concrete", "concrete:plates": "concrete", "concrete:lanes": "concrete",
  paving_stones: "paving_stones", sett: "sett", cobblestone: "sett", unhewn_cobblestone: "sett",
  gravel: "gravel", fine_gravel: "gravel", compacted: "gravel", pebblestone: "gravel",
  dirt: "dirt", ground: "dirt", earth: "dirt", grass: "dirt", sand: "dirt", mud: "dirt", unpaved: "dirt",
};

export function buildQuery(b: BBox): string {
  const box = `${b.south},${b.west},${b.north},${b.east}`;
  return `[out:json][timeout:120][maxsize:268435456];
(
  way["highway"~"^(${PEDESTRIAN_HIGHWAYS.join("|")})$"]["access"!~"^(private|no)$"]["foot"!="no"]["area"!="yes"](${box});
);
(._;>;);
out body;
(
  nwr["amenity"="toilets"]["wheelchair"](${box});
  nwr["toilets:wheelchair"](${box});
  node["highway"="elevator"](${box});
  nwr["amenity"="parking_space"]["parking_space"="disabled"](${box});
  nwr["amenity"="parking"]["capacity:disabled"](${box});
);
out tags center;`;
}

/* ---------- Erişilebilir mekanlar (tuvalet, asansör, engelli otoparkı) ---------- */

export interface OsmPoi { id: string; name: string; kind: "toilet" | "elevator" | "parking"; lat: number; lng: number; accessible: boolean | null; source: "osm" }

type TaggedElement = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

/** OSM etiketinden erişilebilirlik: yalnızca açıkça girilmiş değer kullanılır, yoksa null (bilinmiyor). */
function wheel(v: string | undefined): boolean | null {
  if (v === "yes" || v === "designated") return true;
  if (v === "no") return false;
  return null; // "limited" ve eksik değer: bilinmiyor/koşullu, uydurulmaz
}

const POI_NAME: Record<OsmPoi["kind"], string> = { toilet: "Engelli tuvaleti", elevator: "Asansör", parking: "Engelli otoparkı" };

export function osmToPois(elements: unknown[]): OsmPoi[] {
  const out: OsmPoi[] = [];
  for (const raw of elements as TaggedElement[]) {
    const t = raw.tags;
    if (!t) continue;
    const lat = raw.lat ?? raw.center?.lat;
    const lng = raw.lon ?? raw.center?.lon;
    if (lat === undefined || lng === undefined) continue;
    let kind: OsmPoi["kind"] | null = null;
    let accessible: boolean | null = null;
    if (t.amenity === "toilets" || t["toilets:wheelchair"]) {
      kind = "toilet";
      accessible = wheel(t["toilets:wheelchair"] ?? t.wheelchair);
    } else if (t.highway === "elevator") {
      kind = "elevator";
      accessible = t.wheelchair === "no" ? false : t.wheelchair ? wheel(t.wheelchair) : true; // asansör tanımı gereği basamaksız
    } else if (t.amenity === "parking_space" && t.parking_space === "disabled") {
      kind = "parking";
      accessible = true;
    } else if (t.amenity === "parking" && t["capacity:disabled"]) {
      const c = t["capacity:disabled"];
      kind = "parking";
      accessible = c === "no" || c === "0" ? false : /^(yes|\d+)$/.test(c) ? true : null;
    }
    if (!kind) continue;
    out.push({ id: `osm-${raw.type[0]}${raw.id}`, name: t.name ?? POI_NAME[kind], kind, lat, lng, accessible, source: "osm" });
  }
  return out;
}

export interface OsmNode { type: "node"; id: number; lat: number; lon: number; tags?: Record<string, string> }
export interface OsmWay { type: "way"; id: number; nodes: number[]; tags?: Record<string, string> }
export type OsmElement = OsmNode | OsmWay;

function parseIncline(v: string | undefined): number | null {
  if (!v) return null;
  const m = v.trim().match(/^(-?\d+(?:[.,]\d+)?)\s*%?$/);
  if (!m) return null; // "up", "down", derece vb. → bilinmiyor
  const n = Number(m[1].replace(",", "."));
  return Math.abs(n) <= 50 ? n : null;
}

function parseWidth(v: string | undefined): number | null {
  if (!v) return null;
  const m = v.trim().match(/^(\d+(?:[.,]\d+)?)\s*(m)?$/);
  if (!m) return null;
  const n = Number(m[1].replace(",", "."));
  return n > 0 && n < 30 ? n : null;
}

function parseCheckDate(v: string | undefined): string | null {
  if (!v) return null;
  const d = new Date(v.length === 7 ? `${v}-01` : v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

export const nodeId = (osmId: number) => `o${osmId}`;

export interface ConvertResult {
  nodes: GraphNode[];
  segments: Segment[];
}

/**
 * Overpass elemanlarını graf düğümlerine ve segmentlere çevirir.
 * @param queryBBox sorgu kutusu (dışarıdaki düğümler bölme noktası olur)
 * @param existingNodeIds veritabanında zaten bulunan düğüm kimlikleri
 */
export function osmToSegments(elements: OsmElement[], queryBBox: BBox, existingNodeIds: Set<string> = new Set()): ConvertResult {
  const nodes = new Map<number, OsmNode>();
  const ways: OsmWay[] = [];
  for (const e of elements) {
    if (e.type === "node") nodes.set(e.id, e);
    else if (e.type === "way" && Array.isArray(e.nodes)) ways.push(e);
  }

  const usage = new Map<number, number>();
  for (const w of ways) for (const n of new Set(w.nodes)) usage.set(n, (usage.get(n) ?? 0) + 1);

  const outside = (n: OsmNode) =>
    n.lat < queryBBox.south || n.lat > queryBBox.north || n.lon < queryBBox.west || n.lon > queryBBox.east;

  const isBreak = (id: number) => {
    const n = nodes.get(id);
    if (!n) return false;
    return (usage.get(id) ?? 0) > 1 || outside(n) || existingNodeIds.has(nodeId(id));
  };

  const graphNodes = new Map<string, GraphNode>();
  const segments: Segment[] = [];

  for (const w of ways) {
    const t = w.tags ?? {};
    const ids = w.nodes.filter((id) => nodes.has(id));
    if (ids.length < 2) continue;

    const isSteps = t.highway === "steps";
    const hasStairs = isSteps ? true : VEHICLE_ROADS.has(t.highway) ? false : null;
    const surface = t.surface ? OSM_SURFACE[t.surface] ?? null : null;
    const width = parseWidth(t.width ?? t["sidewalk:width"] ?? t["footway:width"] ?? t.est_width);
    const slope = parseIncline(t.incline);
    const rampTag = t.ramp ?? t["ramp:wheelchair"];
    const hasRamp = isSteps ? (rampTag === "yes" ? true : rampTag === "no" ? false : null) : false;
    const measuredAt = parseCheckDate(t.check_date ?? t["survey:date"]);
    // wheelchair=no açık bir topluluk beyanıdır; fiziksel engel olarak işlenir (doğrulanmamış kaynak)
    const wheelchairNo = t.wheelchair === "no";

    let start = 0;
    for (let i = 1; i < ids.length; i++) {
      if (i !== ids.length - 1 && !isBreak(ids[i])) continue;
      const part = ids.slice(start, i + 1);
      start = i;
      const pts = part.map((id) => nodes.get(id)!);
      const a = pts[0];
      const b = pts[pts.length - 1];
      if (a.id === b.id) continue; // kapalı döngü parçası
      for (const p of [a, b]) {
        const gid = nodeId(p.id);
        if (!graphNodes.has(gid)) graphNodes.set(gid, { id: gid, lat: p.lat, lng: p.lon });
      }
      // Ara düğümlerde yaya geçidi / bordür bilgisi
      const inner = pts.map((p) => p.tags ?? {});
      const crossingTag = inner.find((nt) => nt.highway === "crossing" || nt.crossing);
      let crossing: CrossingType | null = t.footway === "crossing" ? "marked" : null;
      if (crossingTag) {
        const c = crossingTag.crossing;
        crossing = c === "traffic_signals" ? "signals" : c === "unmarked" ? "unmarked" : "marked";
      }
      const kerbTag = inner.find((nt) => nt.kerb)?.kerb ?? t.kerb;
      const curbRamp = kerbTag ? (["lowered", "flush", "no"].includes(kerbTag) ? true : kerbTag === "raised" ? false : null) : null;

      const latlngs = pts.map((p) => ({ lat: p.lat, lng: p.lon }));
      segments.push({
        id: `o${w.id}_${a.id}_${b.id}`,
        from: nodeId(a.id),
        to: nodeId(b.id),
        name: t.name ?? undefined,
        length: Math.round(polylineLength(latlngs) * 10) / 10,
        slope,
        width,
        surface,
        hasStairs,
        hasRamp,
        crossing,
        curbRamp,
        obstacle: wheelchairNo ? { kind: "other", blocking: true, verified: false } : null,
        measuredAt,
        reliability: 0.5,
        source: "osm",
        geometry: latlngs.length > 2 ? latlngs.slice(1, -1) : undefined,
      });
    }
  }
  return { nodes: [...graphNodes.values()], segments };
}

// ---------------------------------------------------------------------------
// Ağ isteği: User-Agent zorunlu (Overpass politikası), meşgul sunucuda üstel geri çekilme
// ---------------------------------------------------------------------------
const USER_AGENT = "AccessMap/0.1 (TeknoAkademi accessibility student project)";
const RETRYABLE = new Set([429, 502, 503, 504]);

export class OverpassError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

export interface FetchOptions {
  endpoints?: string[];
  retries?: number;
  baseDelayMs?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

export function defaultEndpoints(): string[] {
  const env = typeof process !== "undefined" ? process.env?.OVERPASS_URL : undefined;
  return env ? env.split(",").map((s) => s.trim()).filter(Boolean) : ["https://overpass-api.de/api/interpreter"];
}

export async function fetchOverpass(b: BBox, opts: FetchOptions = {}): Promise<OsmElement[]> {
  const {
    endpoints = defaultEndpoints(),
    retries = 3,
    baseDelayMs = 2000,
    timeoutMs = 120_000,
    fetchImpl = fetch,
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  } = opts;
  const body = "data=" + encodeURIComponent(buildQuery(b));
  let lastErr: OverpassError | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const url = endpoints[attempt % endpoints.length];
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, {
        method: "POST",
        body,
        // Tarayıcıda User-Agent ayarlanamaz ve CORS ön kontrolüne (preflight) yol açar: yalnız sunucuda gönderilir.
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
          ...(typeof window === "undefined" ? { "User-Agent": USER_AGENT } : {}),
        },
        signal: ctrl.signal,
      });
      if (res.ok) {
        const json = (await res.json()) as { elements?: OsmElement[]; remark?: string };
        if (json.remark && /runtime error|out of memory/i.test(json.remark)) throw new OverpassError(`Overpass: ${json.remark}`, 500);
        return json.elements ?? [];
      }
      lastErr = new OverpassError(`Overpass HTTP ${res.status}`, res.status);
      if (!RETRYABLE.has(res.status)) throw lastErr;
    } catch (e) {
      if (e instanceof OverpassError && e.status && !RETRYABLE.has(e.status)) throw e;
      lastErr = e instanceof OverpassError ? e : new OverpassError(`Overpass bağlantı hatası: ${(e as Error).message}`);
    } finally {
      clearTimeout(timer);
    }
    if (attempt < retries) await sleep(baseDelayMs * 2 ** attempt);
  }
  throw lastErr ?? new OverpassError("Overpass bilinmeyen hata");
}
