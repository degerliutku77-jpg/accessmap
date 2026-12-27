/**
 * Saha verisi içe aktarma ayrıştırıcıları (saf fonksiyonlar).
 *
 * CSV sütunları (başlık satırı zorunlu, sıra serbest):
 *   from_lat, from_lng, to_lat, to_lng, name, slope, width, surface,
 *   has_stairs, has_ramp, crossing, curb_ramp, measured_at, reliability
 * Boş hücre = ÖLÇÜLMEDİ (null). Asla 0 kabul edilmez.
 *
 * GeoJSON: FeatureCollection, LineString / MultiLineString geometrileri.
 * properties aynı anahtarları kullanır; ayrıca OSM etiketleri (incline, width,
 * surface, highway=steps, kerb, crossing) otomatik yorumlanır.
 */
import type { CrossingType, Surface } from "../routing/types";
import type { ImportSegment } from "./repo";

const SURFACES: Surface[] = ["asphalt", "concrete", "paving_stones", "sett", "gravel", "dirt", "damaged"];
const CROSSINGS: CrossingType[] = ["none", "marked", "signals", "unmarked"];

/** OSM surface değerlerini modeldeki sınıflara eşler */
const OSM_SURFACE: Record<string, Surface> = {
  asphalt: "asphalt", paved: "asphalt", concrete: "concrete", "concrete:plates": "concrete",
  paving_stones: "paving_stones", sett: "sett", cobblestone: "sett", unhewn_cobblestone: "sett",
  gravel: "gravel", fine_gravel: "gravel", compacted: "gravel", pebblestone: "gravel",
  dirt: "dirt", ground: "dirt", earth: "dirt", grass: "dirt", sand: "dirt", mud: "dirt", unpaved: "dirt",
};

export interface ParseResult {
  items: ImportSegment[];
  errors: string[];
}

function num(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().replace(",", ".").replace(/%$/, "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function bool(v: unknown): boolean | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().toLowerCase();
  if (["1", "true", "yes", "evet", "var"].includes(s)) return true;
  if (["0", "false", "no", "hayır", "hayir", "yok"].includes(s)) return false;
  return null;
}

function surface(v: unknown): Surface | null {
  if (v === null || v === undefined || v === "") return null;
  const s = String(v).trim().toLowerCase();
  return (SURFACES as string[]).includes(s) ? (s as Surface) : OSM_SURFACE[s] ?? null;
}

function crossing(v: unknown): CrossingType | null {
  if (v === null || v === undefined || v === "") return null;
  const s = String(v).trim().toLowerCase();
  if ((CROSSINGS as string[]).includes(s)) return s as CrossingType;
  if (s === "traffic_signals") return "signals";
  if (s === "uncontrolled" || s === "zebra") return "marked";
  return null;
}

function date(v: unknown): string | null {
  if (!v) return null;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

const validCoord = (lat: number | null, lng: number | null) =>
  lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/** RFC4180 uyumlu basit CSV satır ayrıştırıcı (tırnaklı alanları destekler) */
function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') (cur += '"'), i++;
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) out.push(cur), (cur = "");
    else cur += ch;
  }
  out.push(cur);
  return out;
}

export function parseCSV(text: string): ParseResult {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  const errors: string[] = [];
  if (lines.length < 2) return { items: [], errors: ["CSV boş veya yalnızca başlık içeriyor"] };
  const sep = lines[0].includes(";") && !lines[0].includes(",") ? ";" : ",";
  const header = splitCsvLine(lines[0], sep).map((h) => h.trim().toLowerCase());
  for (const req of ["from_lat", "from_lng", "to_lat", "to_lng"])
    if (!header.includes(req)) errors.push(`Zorunlu sütun eksik: ${req}`);
  if (errors.length) return { items: [], errors };

  const items: ImportSegment[] = [];
  lines.slice(1).forEach((line, i) => {
    const cells = splitCsvLine(line, sep);
    const row: Record<string, string> = {};
    header.forEach((h, j) => (row[h] = cells[j]?.trim() ?? ""));
    const fl = num(row.from_lat), fg = num(row.from_lng), tl = num(row.to_lat), tg = num(row.to_lng);
    if (!validCoord(fl, fg) || !validCoord(tl, tg)) {
      errors.push(`Satır ${i + 2}: geçersiz koordinat`);
      return;
    }
    const rel = num(row.reliability);
    items.push({
      coords: [{ lat: fl!, lng: fg! }, { lat: tl!, lng: tg! }],
      name: row.name || null,
      slope: num(row.slope),
      width: num(row.width),
      surface: surface(row.surface),
      hasStairs: bool(row.has_stairs),
      hasRamp: bool(row.has_ramp),
      crossing: crossing(row.crossing),
      curbRamp: bool(row.curb_ramp),
      measuredAt: date(row.measured_at),
      reliability: rel === null ? null : Math.min(1, Math.max(0, rel)),
    });
  });
  return { items, errors };
}

interface GeoFeature {
  type: string;
  geometry?: { type: string; coordinates: unknown };
  properties?: Record<string, unknown> | null;
}

export function parseGeoJSON(input: string | object): ParseResult {
  const errors: string[] = [];
  let data: { type?: string; features?: GeoFeature[] };
  try {
    data = typeof input === "string" ? JSON.parse(input) : (input as typeof data);
  } catch {
    return { items: [], errors: ["Geçersiz JSON"] };
  }
  if (data.type !== "FeatureCollection" || !Array.isArray(data.features))
    return { items: [], errors: ["GeoJSON bir FeatureCollection olmalı"] };

  const items: ImportSegment[] = [];
  data.features.forEach((f, i) => {
    const g = f.geometry;
    if (!g) return;
    const lines: number[][][] =
      g.type === "LineString" ? [g.coordinates as number[][]] : g.type === "MultiLineString" ? (g.coordinates as number[][][]) : [];
    if (!lines.length) {
      if (g.type !== "Point") errors.push(`Özellik ${i}: desteklenmeyen geometri ${g.type}`);
      return;
    }
    const p = f.properties ?? {};
    // OSM etiketi yorumlama: incline "8%" / "up" / "down"; width "1.5"; highway=steps
    const incline = num(p.slope ?? (typeof p.incline === "string" && /\d/.test(p.incline) ? p.incline : null));
    const isSteps = p.highway === "steps" ? true : bool(p.has_stairs);
    const kerb = typeof p.kerb === "string" ? (["lowered", "flush", "no"].includes(p.kerb) ? true : p.kerb === "raised" ? false : null) : bool(p.curb_ramp);
    const rel = num(p.reliability);
    for (const coords of lines) {
      const pts = coords.filter((c) => Array.isArray(c) && validCoord(c[1], c[0])).map((c) => ({ lat: c[1], lng: c[0] }));
      if (pts.length < 2) {
        errors.push(`Özellik ${i}: en az 2 geçerli koordinat gerekli`);
        continue;
      }
      items.push({
        coords: pts,
        name: (p.name as string) ?? null,
        slope: incline,
        width: num(p.width ?? p["sidewalk:width"]),
        surface: surface(p.surface),
        hasStairs: isSteps,
        hasRamp: bool(p.has_ramp ?? (p.ramp === "yes" ? "yes" : p.ramp === "no" ? "no" : null)),
        crossing: crossing(p.crossing),
        curbRamp: kerb,
        measuredAt: date(p.measured_at ?? p.check_date),
        reliability: rel === null ? null : Math.min(1, Math.max(0, rel)),
      });
    }
  });
  return { items, errors };
}

/** Örnek CSV şablonu (admin panelinden indirilebilir) */
export const CSV_TEMPLATE =
  "from_lat,from_lng,to_lat,to_lng,name,slope,width,surface,has_stairs,has_ramp,crossing,curb_ramp,measured_at,reliability\n" +
  "40.6560,29.2740,40.6561,29.2752,Örnek Sokak,2.5,1.6,paving_stones,0,0,none,,2026-11-15,0.9\n" +
  "40.6561,29.2752,40.6552,29.2753,Örnek Sokak 2,,1.2,asphalt,,,marked,1,2026-11-15,0.9\n";
