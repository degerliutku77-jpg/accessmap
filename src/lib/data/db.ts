/**
 * SQLite veri katmanı. Sürücü ./driver.ts: Node.js'te yerleşik node:sqlite (data/accessmap.db),
 * tek dosyalık tarayıcı sürümünde sql.js (WebAssembly, IndexedDB'ye kaydedilir).
 *
 * Türkiye ölçeği için:
 *  - segments_bbox  : segment sınır kutuları + B-tree indeks → hızlı bbox sorguları
 *  - tiles          : hangi karonun OSM'den indirildiğinin önbellek kaydı
 *  - idx_nodes_latlng
 * İlk çalıştırmada Yalova DEMO ağı yüklenir (source='demo').
 */
import { openDefaultDb, type Db } from "./driver";
import { generateDemoNetwork } from "./demo";
import type { GraphNode, Segment } from "../routing/types";

export type { Db };

const SCHEMA = `
CREATE TABLE IF NOT EXISTS nodes (
  id TEXT PRIMARY KEY,
  lat REAL NOT NULL,
  lng REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_nodes_latlng ON nodes(lat, lng);
CREATE TABLE IF NOT EXISTS segments (
  id TEXT PRIMARY KEY,
  from_node TEXT NOT NULL REFERENCES nodes(id),
  to_node TEXT NOT NULL REFERENCES nodes(id),
  name TEXT,
  length REAL NOT NULL,
  slope REAL,            -- NULL = ölçülmedi
  width REAL,            -- NULL = ölçülmedi
  surface TEXT,          -- NULL = ölçülmedi
  has_stairs INTEGER,    -- NULL = bilinmiyor, 0/1
  has_ramp INTEGER,
  crossing TEXT,
  curb_ramp INTEGER,
  obstacle TEXT,         -- JSON: kaynak verideki kalıcı engel (ör. OSM wheelchair=no)
  measured_at TEXT,
  reliability REAL NOT NULL DEFAULT 0.3,
  source TEXT NOT NULL,  -- field | verified_report | user_report | osm | demo
  geometry TEXT,         -- JSON [{lat,lng}]
  verified INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_seg_from ON segments(from_node);
CREATE INDEX IF NOT EXISTS idx_seg_to ON segments(to_node);
CREATE INDEX IF NOT EXISTS idx_seg_source ON segments(source);
CREATE TABLE IF NOT EXISTS segments_bbox (id INTEGER PRIMARY KEY, min_lat REAL, max_lat REAL, min_lng REAL, max_lng REAL);
CREATE INDEX IF NOT EXISTS idx_bbox_lat ON segments_bbox(min_lat);
CREATE TABLE IF NOT EXISTS tiles (
  key TEXT PRIMARY KEY,
  fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
  segment_count INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  segment_id TEXT REFERENCES segments(id),
  photo TEXT,
  status TEXT NOT NULL DEFAULT 'pending',  -- pending | verified | rejected | resolved
  reporter TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT,
  reviewed_by TEXT
);
CREATE TABLE IF NOT EXISTS pois (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  accessible INTEGER,
  source TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  role TEXT NOT NULL DEFAULT 'user',      -- user | moderator | admin
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
`;

let db: Db | null = null;

export function getDb(): Db {
  if (db) return db;
  db = openDefaultDb();
  migrate(db);
  const count = (db.prepare("SELECT COUNT(*) c FROM nodes").get() as { c: number }).c;
  if (count === 0) seedDemo(db);
  else {
    // Sonradan eklenen demo mekanları eski veritabanlarına da ekle (mevcut kayıtlara dokunmaz)
    const ins = db.prepare("INSERT OR IGNORE INTO pois (id, name, kind, lat, lng, accessible, source) VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const p of generateDemoNetwork().pois) ins.run(p.id, p.name, p.kind, p.lat, p.lng, b01(p.accessible), p.source);
  }
  return db;
}

/** Eski sürüm veritabanlarını yeni şemaya taşır. */
function migrate(d: Db) {
  const cols = (d.prepare("PRAGMA table_info(segments)").all() as { name: string }[]).map((c) => c.name);
  if (cols.length && !cols.includes("obstacle")) d.exec("ALTER TABLE segments ADD COLUMN obstacle TEXT");
  d.exec(SCHEMA);
  if (!cols.length) return;
  // R*Tree boşsa mevcut segmentlerden doldur
  const rt = (d.prepare("SELECT COUNT(*) c FROM segments_bbox").get() as { c: number }).c;
  const sc = (d.prepare("SELECT COUNT(*) c FROM segments").get() as { c: number }).c;
  if (rt === 0 && sc > 0) {
    const rows = d.prepare(
      `SELECT s.rowid rid, a.lat alat, a.lng alng, b.lat blat, b.lng blng, s.geometry g
       FROM segments s JOIN nodes a ON a.id = s.from_node JOIN nodes b ON b.id = s.to_node`,
    ).all() as { rid: number; alat: number; alng: number; blat: number; blng: number; g: string | null }[];
    const ins = d.prepare("INSERT INTO segments_bbox VALUES (?, ?, ?, ?, ?)");
    d.transaction(() => {
      for (const r of rows) {
        const pts = [{ lat: r.alat, lng: r.alng }, { lat: r.blat, lng: r.blng }, ...(r.g ? JSON.parse(r.g) : [])];
        const b = boundsOf(pts);
        ins.run(r.rid, b.minLat, b.maxLat, b.minLng, b.maxLng);
      }
    })();
  }
}

export function boundsOf(pts: { lat: number; lng: number }[]) {
  let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
  for (const p of pts) {
    minLat = Math.min(minLat, p.lat); maxLat = Math.max(maxLat, p.lat);
    minLng = Math.min(minLng, p.lng); maxLng = Math.max(maxLng, p.lng);
  }
  return { minLat, maxLat, minLng, maxLng };
}

const b01 = (v: boolean | null | undefined) => (v === null || v === undefined ? null : v ? 1 : 0);

/**
 * Düğüm ve segmentleri toplu ekler (var olanları atlar) ve uzamsal indeksi günceller.
 * @returns eklenen segment sayısı
 */
export function insertNetwork(d: Db, nodes: GraphNode[], segments: Segment[]): number {
  const insNode = d.prepare("INSERT OR IGNORE INTO nodes (id, lat, lng) VALUES (?, ?, ?)");
  const insSeg = d.prepare(`INSERT OR IGNORE INTO segments
    (id, from_node, to_node, name, length, slope, width, surface, has_stairs, has_ramp, crossing, curb_ramp, obstacle, measured_at, reliability, source, geometry)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insRt = d.prepare("INSERT INTO segments_bbox VALUES (?, ?, ?, ?, ?)");
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const lookup = d.prepare("SELECT lat, lng FROM nodes WHERE id = ?");
  let added = 0;
  d.transaction(() => {
    for (const n of nodes) insNode.run(n.id, n.lat, n.lng);
    for (const s of segments) {
      const res = insSeg.run(
        s.id, s.from, s.to, s.name ?? null, s.length, s.slope, s.width, s.surface, b01(s.hasStairs), b01(s.hasRamp),
        s.crossing, b01(s.curbRamp), s.obstacle ? JSON.stringify(s.obstacle) : null, s.measuredAt, s.reliability, s.source,
        s.geometry?.length ? JSON.stringify(s.geometry) : null,
      );
      if (!res.changes) continue;
      added++;
      const a = nodeMap.get(s.from) ?? (lookup.get(s.from) as GraphNode);
      const b = nodeMap.get(s.to) ?? (lookup.get(s.to) as GraphNode);
      const bb = boundsOf([a, b, ...(s.geometry ?? [])]);
      insRt.run(res.lastInsertRowid, bb.minLat, bb.maxLat, bb.minLng, bb.maxLng);
    }
  })();
  return added;
}

/** DEMO verisini yükler. Tüm kayıtlar source='demo' etiketlidir. */
export function seedDemo(d: Db) {
  const { nodes, segments, pois } = generateDemoNetwork();
  insertNetwork(d, nodes, segments);
  const insPoi = d.prepare("INSERT OR IGNORE INTO pois (id, name, kind, lat, lng, accessible, source) VALUES (?, ?, ?, ?, ?, ?, ?)");
  const insUser = d.prepare("INSERT OR IGNORE INTO users (id, name, email, role) VALUES (?, ?, ?, ?)");
  d.transaction(() => {
    for (const p of pois) insPoi.run(p.id, p.name, p.kind, p.lat, p.lng, b01(p.accessible), p.source);
    insUser.run("u_admin", "Demo Yönetici", "admin@demo.local", "admin");
    insUser.run("u_mod", "Demo Moderatör", "mod@demo.local", "moderator");
    insUser.run("u_1", "Demo Kullanıcı", "user@demo.local", "user");
  })();
}

/**
 * Sıfırlama. keepOsm=true: indirilmiş OSM karoları korunur (yeniden indirmek yavaştır),
 * yalnızca demo/saha verisi, raporlar ve kullanıcılar sıfırlanır.
 */
export function resetDatabase(keepOsm = true) {
  const d = getDb();
  d.transaction(() => {
    d.exec("DELETE FROM reports; DELETE FROM pois; DELETE FROM users; DELETE FROM meta;");
    const where = keepOsm ? "WHERE source != 'osm'" : "";
    d.exec(`DELETE FROM segments_bbox WHERE id IN (SELECT rowid FROM segments ${where})`);
    d.exec(`DELETE FROM segments ${where}`);
    if (keepOsm) d.exec("UPDATE segments SET verified = 0");
    else d.exec("DELETE FROM tiles");
    d.exec("DELETE FROM nodes WHERE id NOT IN (SELECT from_node FROM segments UNION SELECT to_node FROM segments)");
  })();
  seedDemo(d);
}
