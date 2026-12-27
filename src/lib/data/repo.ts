/**
 * Veri erişim katmanı (repository). API route'ları yalnızca bu modülü kullanır.
 *
 * Veri modları:
 *   "osm"  → Türkiye geneli: OpenStreetMap + saha ölçümleri (source != 'demo')
 *   "demo" → Yalova temsili test ağı (source = 'demo')
 */
import { haversine, RoadGraph } from "../routing/graph";
import type { CrossingType, DataSource, GraphNode, ObstacleInfo, ReportCategory, Segment, Surface } from "../routing/types";
import { fetchOverpass, osmToPois, osmToSegments } from "../osm/overpass";
import { bboxSpan, tilesForBBox, unionBBox, type BBox } from "../osm/tiles";
import { getDb, insertNetwork } from "./db";
import { applyReports, type Report, type ReportStatus } from "./reportOverlay";

export type DataMode = "osm" | "demo" | "all";

type Row = Record<string, unknown>;
const toBool = (v: unknown) => (v === null || v === undefined ? null : Boolean(v));
const fromBool = (v: boolean | null | undefined) => (v === null || v === undefined ? null : v ? 1 : 0);

function rowToSegment(r: Row): Segment {
  return {
    id: r.id as string,
    from: r.from_node as string,
    to: r.to_node as string,
    name: (r.name as string) ?? undefined,
    length: r.length as number,
    slope: r.slope as number | null,
    width: r.width as number | null,
    surface: r.surface as Surface | null,
    hasStairs: toBool(r.has_stairs),
    hasRamp: toBool(r.has_ramp),
    crossing: r.crossing as CrossingType | null,
    curbRamp: toBool(r.curb_ramp),
    obstacle: r.obstacle ? (JSON.parse(r.obstacle as string) as ObstacleInfo) : null,
    measuredAt: r.measured_at as string | null,
    reliability: r.reliability as number,
    source: r.source as DataSource,
    geometry: r.geometry ? JSON.parse(r.geometry as string) : undefined,
  };
}

function rowToReport(r: Row): Report {
  return {
    id: r.id as string,
    category: r.category as ReportCategory,
    description: r.description as string,
    lat: r.lat as number,
    lng: r.lng as number,
    segmentId: r.segment_id as string | null,
    photo: r.photo as string | null,
    status: r.status as ReportStatus,
    reporter: r.reporter as string | null,
    createdAt: r.created_at as string,
    reviewedAt: r.reviewed_at as string | null,
    reviewedBy: r.reviewed_by as string | null,
  };
}

const modeSql = (mode: DataMode, alias = "s") =>
  mode === "demo" ? `${alias}.source = 'demo'` : mode === "osm" ? `${alias}.source != 'demo'` : "1=1";

// ---------------------------------------------------------------------------
// Graf önbelleği: veri değişince sürüm artar.
// ---------------------------------------------------------------------------
let version = 0;
export const invalidateGraph = () => void version++;
const graphCache = new Map<string, { version: number; graph: RoadGraph }>();

/** Bölgedeki segmentler (uzamsal indeksle) */
/** Bir segmentin enlemde kaplayabileceği en büyük açıklık (°); indeksin iki taraflı aralık kullanmasını sağlar. */
const MAX_SEG_SPAN = 0.2;

export function segmentsInBBox(b: BBox, mode: DataMode, limit = 200_000): Segment[] {
  const rows = getDb()
    .prepare(
      `SELECT s.* FROM segments_bbox r JOIN segments s ON s.rowid = r.id
       WHERE r.min_lat >= ? AND r.max_lat >= ? AND r.min_lat <= ? AND r.max_lng >= ? AND r.min_lng <= ? AND ${modeSql(mode)}
       LIMIT ?`,
    )
    .all(b.south - MAX_SEG_SPAN, b.south, b.north, b.west, b.east, limit) as Row[];
  return rows.map(rowToSegment);
}

function nodesFor(segs: Segment[]): GraphNode[] {
  const ids = new Set<string>();
  for (const s of segs) ids.add(s.from), ids.add(s.to);
  const d = getDb();
  const stmt = d.prepare("SELECT id, lat, lng FROM nodes WHERE id = ?");
  const out: GraphNode[] = [];
  for (const id of ids) {
    const n = stmt.get(id) as GraphNode | undefined;
    if (n) out.push(n);
  }
  return out;
}

function reportsFor(segs: Segment[]): Report[] {
  if (!segs.length) return [];
  const ids = new Set(segs.map((s) => s.id));
  return listReports().filter((r) => r.segmentId && ids.has(r.segmentId));
}

/** Bölgesel graf (raporlar uygulanmış). Küçük LRU önbellek. */
export function getGraphForBBox(b: BBox, mode: DataMode): RoadGraph {
  const key = `${mode}:${[b.south, b.west, b.north, b.east].map((v) => v.toFixed(4)).join(",")}`;
  const hit = graphCache.get(key);
  if (hit && hit.version === version) return hit.graph;
  const segs = segmentsInBBox(b, mode);
  const graph = new RoadGraph(nodesFor(segs), applyReports(segs, reportsFor(segs)));
  graphCache.set(key, { version, graph });
  if (graphCache.size > 12) graphCache.delete(graphCache.keys().next().value as string);
  return graph;
}

/** Bir moddaki tüm ağ (demo ve küçük veri kümeleri için – benchmark, istatistik) */
export function getGraph(mode: DataMode = "demo"): RoadGraph {
  const segs = (getDb().prepare(`SELECT * FROM segments s WHERE ${modeSql(mode)}`).all() as Row[]).map(rowToSegment);
  return new RoadGraph(nodesFor(segs), applyReports(segs, reportsFor(segs)));
}

export function listRawSegments(mode: DataMode = "all"): Segment[] {
  return (getDb().prepare(`SELECT * FROM segments s WHERE ${modeSql(mode)}`).all() as Row[]).map(rowToSegment);
}

export function modeBounds(mode: DataMode): BBox | null {
  const r = getDb()
    .prepare(
      `SELECT MIN(r.min_lat) s, MIN(r.min_lng) w, MAX(r.max_lat) n, MAX(r.max_lng) e
       FROM segments_bbox r JOIN segments s ON s.rowid = r.id WHERE ${modeSql(mode)}`,
    )
    .get() as { s: number | null; w: number; n: number; e: number };
  return r.s === null ? null : { south: r.s, west: r.w, north: r.n, east: r.e };
}

// ---------------------------------------------------------------------------
// OSM karo önbelleği
// ---------------------------------------------------------------------------
/** Tek seferde indirilebilecek en büyük alan (derece kenar) */
const MAX_FETCH_SPAN = 0.2;
let fetchLock: Promise<unknown> = Promise.resolve();

export function missingTiles(b: BBox): string[] {
  const keys = tilesForBBox(b);
  const have = new Set(
    (getDb().prepare(`SELECT key FROM tiles WHERE key IN (${keys.map(() => "?").join(",")})`).all(...keys) as { key: string }[]).map((r) => r.key),
  );
  return keys.filter((k) => !have.has(k));
}

export interface EnsureResult {
  fetchedTiles: number;
  addedSegments: number;
  cached: boolean;
}

/**
 * Bölgedeki eksik karoları OSM'den indirir ve önbelleğe yazar.
 * Eşzamanlı istekler sıraya alınır (Overpass'a nazik davranmak ve çift indirmeyi önlemek için).
 */
export function ensureTiles(b: BBox): Promise<EnsureResult> {
  const run = async (): Promise<EnsureResult> => {
    const missing = missingTiles(b);
    if (!missing.length) return { fetchedTiles: 0, addedSegments: 0, cached: true };
    const area = unionBBox(missing);
    if (bboxSpan(area) > MAX_FETCH_SPAN) throw new Error("İstenen bölge tek seferde indirilemeyecek kadar büyük");
    const elements = await fetchOverpass(area);
    const d = getDb();
    const existing = new Set(
      (d.prepare("SELECT id FROM nodes WHERE lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?")
        .all(area.south - 0.01, area.north + 0.01, area.west - 0.01, area.east + 0.01) as { id: string }[]).map((r) => r.id),
    );
    const { nodes, segments } = osmToSegments(elements, area, existing);
    const added = insertNetwork(d, nodes, segments);
    const insPoi = d.prepare("INSERT OR REPLACE INTO pois (id, name, kind, lat, lng, accessible, source) VALUES (?, ?, ?, ?, ?, ?, ?)");
    d.transaction(() => {
      for (const p of osmToPois(elements)) insPoi.run(p.id, p.name, p.kind, p.lat, p.lng, p.accessible === null ? null : p.accessible ? 1 : 0, p.source);
    })();
    const mark = d.prepare("INSERT OR REPLACE INTO tiles (key, segment_count) VALUES (?, ?)");
    // Birleşik kutunun kapsadığı tüm karolar artık indirilmiş sayılır
    d.transaction(() => {
      for (const k of tilesForBBox(area)) mark.run(k, segments.length);
    })();
    invalidateGraph();
    return { fetchedTiles: missing.length, addedSegments: added, cached: false };
  };
  const p = fetchLock.then(run, run);
  fetchLock = p.catch(() => undefined);
  return p;
}

export function tileStats() {
  return getDb().prepare("SELECT COUNT(*) tiles, MAX(fetched_at) last FROM tiles").get() as { tiles: number; last: string | null };
}

// ---------------------------------------------------------------------------
// Segmentler
// ---------------------------------------------------------------------------
export type SegmentPatch = Partial<
  Pick<Segment, "name" | "slope" | "width" | "surface" | "hasStairs" | "hasRamp" | "crossing" | "curbRamp" | "measuredAt" | "reliability">
> & { verified?: boolean };

export function updateSegment(id: string, p: SegmentPatch) {
  const cols: string[] = [];
  const vals: unknown[] = [];
  const set = (c: string, v: unknown) => (cols.push(`${c} = ?`), vals.push(v));
  if ("name" in p) set("name", p.name ?? null);
  if ("slope" in p) set("slope", p.slope);
  if ("width" in p) set("width", p.width);
  if ("surface" in p) set("surface", p.surface);
  if ("hasStairs" in p) set("has_stairs", fromBool(p.hasStairs));
  if ("hasRamp" in p) set("has_ramp", fromBool(p.hasRamp));
  if ("crossing" in p) set("crossing", p.crossing);
  if ("curbRamp" in p) set("curb_ramp", fromBool(p.curbRamp));
  if ("measuredAt" in p) set("measured_at", p.measuredAt);
  if ("reliability" in p) set("reliability", p.reliability);
  if ("verified" in p) set("verified", p.verified ? 1 : 0);
  if (!cols.length) return false;
  cols.push("updated_at = datetime('now')");
  // Yönetici saha doğrulaması: OSM kaydı artık saha verisi sayılır (demo kayıtları demo kalır)
  if (p.verified) cols.push("source = CASE WHEN source='demo' THEN 'demo' ELSE 'field' END");
  const res = getDb().prepare(`UPDATE segments SET ${cols.join(", ")} WHERE id = ?`).run(...vals, id);
  invalidateGraph();
  return res.changes > 0;
}

export function segmentVerifiedMap(ids?: string[]): Map<string, boolean> {
  const rows = getDb().prepare("SELECT id, verified FROM segments WHERE verified = 1").all() as { id: string; verified: number }[];
  const m = new Map(rows.map((r) => [r.id, true]));
  if (ids) for (const id of ids) if (!m.has(id)) m.set(id, false);
  return m;
}

/** Noktaya en yakın segment (nokta-doğru parçası mesafesi, metre). Yalnız ~400 m çevresine bakar. */
export function nearestSegment(lat: number, lng: number, mode: DataMode = "all"): { id: string; distance: number } | null {
  const pad = 0.004;
  const g = getGraphForBBox({ south: lat - pad, west: lng - pad, north: lat + pad, east: lng + pad }, mode);
  let best: { id: string; distance: number } | null = null;
  const kx = 111_320 * Math.cos((lat * Math.PI) / 180);
  const ky = 110_540;
  for (const s of g.segments.values()) {
    const pts = g.segmentPoints(s);
    for (let i = 1; i < pts.length; i++) {
      const ax = (pts[i - 1].lng - lng) * kx, ay = (pts[i - 1].lat - lat) * ky;
      const bx = (pts[i].lng - lng) * kx, by = (pts[i].lat - lat) * ky;
      const dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      const dist = Math.hypot(ax + t * dx, ay + t * dy);
      if (!best || dist < best.distance) best = { id: s.id, distance: dist };
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Raporlar
// ---------------------------------------------------------------------------
export function listReports(status?: ReportStatus): Report[] {
  const d = getDb();
  const rows = status
    ? d.prepare("SELECT * FROM reports WHERE status = ? ORDER BY created_at DESC").all(status)
    : d.prepare("SELECT * FROM reports ORDER BY created_at DESC").all();
  return (rows as Row[]).map(rowToReport);
}

export function reportsInBBox(b: BBox): Report[] {
  return (getDb()
    .prepare("SELECT * FROM reports WHERE lat BETWEEN ? AND ? AND lng BETWEEN ? AND ? AND status IN ('pending','verified')")
    .all(b.south, b.north, b.west, b.east) as Row[]).map(rowToReport);
}

export function createReport(input: {
  category: ReportCategory;
  description: string;
  lat: number;
  lng: number;
  photo: string | null;
  reporter: string | null;
  mode?: DataMode;
}): Report {
  const id = `r_${crypto.randomUUID().slice(0, 8)}`;
  const near = nearestSegment(input.lat, input.lng, input.mode ?? "all");
  // 40 m'den uzaktaki rapor bir segmente bağlanmaz (yanlış eşleşmeyi önler)
  const segmentId = near && near.distance <= 40 ? near.id : null;
  getDb()
    .prepare("INSERT INTO reports (id, category, description, lat, lng, segment_id, photo, reporter) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(id, input.category, input.description, input.lat, input.lng, segmentId, input.photo, input.reporter);
  invalidateGraph();
  return rowToReport(getDb().prepare("SELECT * FROM reports WHERE id = ?").get(id) as Row);
}

export function reviewReport(id: string, status: ReportStatus, reviewer: string) {
  const res = getDb()
    .prepare("UPDATE reports SET status = ?, reviewed_at = datetime('now'), reviewed_by = ? WHERE id = ?")
    .run(status, reviewer, id);
  invalidateGraph();
  return res.changes > 0;
}

// ---------------------------------------------------------------------------
// POI ve kullanıcılar
// ---------------------------------------------------------------------------
export function listPois(mode: DataMode = "all", bbox?: BBox) {
  const conds: string[] = [];
  const args: number[] = [];
  if (mode === "demo") conds.push("source = 'demo'");
  else if (mode === "osm") conds.push("source != 'demo'");
  if (bbox) {
    conds.push("lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?");
    args.push(bbox.south, bbox.north, bbox.west, bbox.east);
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  return (getDb().prepare(`SELECT * FROM pois ${where} LIMIT 1500`).all(...args) as Row[]).map((r) => ({ ...r, accessible: toBool(r.accessible) }));
}

export interface UserRow {
  id: string;
  name: string;
  email: string | null;
  role: "user" | "moderator" | "admin";
  active: boolean;
  created_at: string;
}
export function listUsers(): UserRow[] {
  return (getDb().prepare("SELECT * FROM users ORDER BY created_at").all() as Row[]).map((r) => ({ ...(r as unknown as UserRow), active: !!r.active }));
}
export function upsertUser(u: { id?: string; name: string; email?: string | null; role?: string; active?: boolean }) {
  const role = ["user", "moderator", "admin"].includes(u.role ?? "") ? u.role : "user";
  const d = getDb();
  if (u.id) {
    d.prepare("UPDATE users SET name = ?, email = ?, role = ?, active = ? WHERE id = ?").run(u.name, u.email ?? null, role, u.active === false ? 0 : 1, u.id);
    return u.id;
  }
  const id = `u_${crypto.randomUUID().slice(0, 8)}`;
  d.prepare("INSERT INTO users (id, name, email, role) VALUES (?, ?, ?, ?)").run(id, u.name, u.email ?? null, role);
  return id;
}

// ---------------------------------------------------------------------------
// Saha verisi içe aktarma (CSV / GeoJSON). Uç noktalar 3 m içindeki mevcut düğümlere bağlanır.
// ---------------------------------------------------------------------------
export interface ImportSegment {
  coords: { lat: number; lng: number }[];
  name?: string | null;
  slope?: number | null;
  width?: number | null;
  surface?: Surface | null;
  hasStairs?: boolean | null;
  hasRamp?: boolean | null;
  crossing?: CrossingType | null;
  curbRamp?: boolean | null;
  measuredAt?: string | null;
  reliability?: number | null;
}

/**
 * @param replaceAll true: yalnızca aynı kaynaktaki (field/osm) mevcut kayıtları siler; demo ağına dokunmaz.
 */
export function importSegments(items: ImportSegment[], source: DataSource, replaceAll: boolean) {
  const d = getDb();
  if (replaceAll) {
    d.transaction(() => {
      d.prepare("DELETE FROM reports WHERE segment_id IN (SELECT id FROM segments WHERE source = ?)").run(source);
      d.prepare("DELETE FROM segments_bbox WHERE id IN (SELECT rowid FROM segments WHERE source = ?)").run(source);
      d.prepare("DELETE FROM segments WHERE source = ?").run(source);
      if (source === "osm") d.exec("DELETE FROM tiles");
    })();
  }
  const nodes: GraphNode[] = [];
  const segments: Segment[] = [];
  const near = d.prepare("SELECT id, lat, lng FROM nodes WHERE lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?");
  // Bu içe aktarmada yeni oluşturulan düğümler için ~3 m'lik ızgara indeksi
  const grid = new Map<string, GraphNode[]>();
  const cell = (lat: number, lng: number) => `${Math.round(lat * 30000)}:${Math.round(lng * 30000)}`;
  const findOrCreate = (p: { lat: number; lng: number }) => {
    const pad = 0.00004; // ~4 m
    const kLat = Math.round(p.lat * 30000), kLng = Math.round(p.lng * 30000);
    const local: GraphNode[] = [];
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) local.push(...(grid.get(`${kLat + a}:${kLng + c}`) ?? []));
    const cands = [...(near.all(p.lat - pad, p.lat + pad, p.lng - pad, p.lng + pad) as GraphNode[]), ...local];
    for (const n of cands) if (haversine(n, p) <= 3) return n.id;
    const n = { id: `i_${crypto.randomUUID().slice(0, 10)}`, lat: p.lat, lng: p.lng };
    const k = cell(n.lat, n.lng);
    (grid.get(k) ?? grid.set(k, []).get(k)!).push(n);
    nodes.push(n);
    return n.id;
  };
  for (const it of items) {
    if (it.coords.length < 2) continue;
    const a = findOrCreate(it.coords[0]);
    const b = findOrCreate(it.coords[it.coords.length - 1]);
    if (a === b) continue;
    let length = 0;
    for (let i = 1; i < it.coords.length; i++) length += haversine(it.coords[i - 1], it.coords[i]);
    const mid = it.coords.slice(1, -1);
    segments.push({
      id: `i_${crypto.randomUUID().slice(0, 12)}`, from: a, to: b, name: it.name ?? undefined,
      length: Math.round(length * 10) / 10, slope: it.slope ?? null, width: it.width ?? null, surface: it.surface ?? null,
      hasStairs: it.hasStairs ?? null, hasRamp: it.hasRamp ?? null, crossing: it.crossing ?? null, curbRamp: it.curbRamp ?? null,
      obstacle: null, measuredAt: it.measuredAt ?? null,
      reliability: it.reliability ?? (source === "field" ? 0.9 : source === "osm" ? 0.5 : 0.3),
      source, geometry: mid.length ? mid : undefined,
    });
  }
  const created = insertNetwork(d, nodes, segments);
  invalidateGraph();
  return { created };
}

/** Tek segment + raporları uygulanmış hali (detay paneli için) */
export function getSegmentGraph(id: string): { graph: RoadGraph; segment: Segment; verified: boolean } | null {
  const row = getDb().prepare("SELECT * FROM segments WHERE id = ?").get(id) as Row | undefined;
  if (!row) return null;
  const [seg] = applyReports([rowToSegment(row)], listReports().filter((r) => r.segmentId === id));
  const graph = new RoadGraph(nodesFor([seg]), [seg]);
  return { graph, segment: graph.segments.get(id)!, verified: !!row.verified };
}
