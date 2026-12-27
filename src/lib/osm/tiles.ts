/**
 * Türkiye geneli karo (tile) sistemi.
 *
 * Türkiye'nin tüm yaya ağı milyonlarca segmenttir; hepsini tek seferde indirmek
 * veya belleğe almak mümkün değildir. Ülke 0.02° × 0.02° (~2.2 km × 1.7 km)
 * karolara bölünür; yalnızca kullanıcının baktığı / rota istediği karolar
 * OpenStreetMap'ten indirilir ve veritabanında önbelleklenir.
 */

export const TILE_SIZE = 0.02;

/** Türkiye sınır kutusu (kara + kıyı adaları, kaba) */
export const TURKEY_BBOX: BBox = { south: 35.8, west: 25.6, north: 42.15, east: 44.85 };
export const TURKEY_CENTER = { lat: 39.0, lng: 35.2 };

/** Yaya/tekerlekli sandalye yolculuğu için anlamlı en uzun kuş uçuşu mesafe (m) */
export const MAX_ROUTE_DISTANCE = 10_000;
/** Ağ isteğinde izin verilen en büyük görünüm alanı (derece kenar) – yaklaşık zoom 14 */
export const MAX_VIEW_SPAN = 0.08;

export interface BBox {
  south: number;
  west: number;
  north: number;
  east: number;
}

export function inTurkey(p: { lat: number; lng: number }): boolean {
  return p.lat >= TURKEY_BBOX.south && p.lat <= TURKEY_BBOX.north && p.lng >= TURKEY_BBOX.west && p.lng <= TURKEY_BBOX.east;
}

/** Bir noktanın bulunduğu karonun anahtarı, ör. "2032:1463" (satır:sütun) */
export function tileKey(lat: number, lng: number): string {
  return `${Math.floor(lat / TILE_SIZE)}:${Math.floor(lng / TILE_SIZE)}`;
}

export function tileBBox(key: string): BBox {
  const [r, c] = key.split(":").map(Number);
  // Kayan nokta hatalarını önlemek için 6 haneye yuvarla
  const f = (v: number) => Math.round(v * 1e6) / 1e6;
  return { south: f(r * TILE_SIZE), west: f(c * TILE_SIZE), north: f((r + 1) * TILE_SIZE), east: f((c + 1) * TILE_SIZE) };
}

/** BBox ile kesişen tüm karo anahtarları */
export function tilesForBBox(b: BBox): string[] {
  const r0 = Math.floor(b.south / TILE_SIZE);
  const r1 = Math.floor((b.north - 1e-12) / TILE_SIZE);
  const c0 = Math.floor(b.west / TILE_SIZE);
  const c1 = Math.floor((b.east - 1e-12) / TILE_SIZE);
  const out: string[] = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) out.push(`${r}:${c}`);
  return out;
}

/** Karo listesini kapsayan en küçük bbox */
export function unionBBox(keys: string[]): BBox {
  const bs = keys.map(tileBBox);
  return {
    south: Math.min(...bs.map((b) => b.south)),
    west: Math.min(...bs.map((b) => b.west)),
    north: Math.max(...bs.map((b) => b.north)),
    east: Math.max(...bs.map((b) => b.east)),
  };
}

/** İki nokta etrafında, kenarlara `marginDeg` pay bırakan bbox (rota arama alanı) */
export function bboxAround(a: { lat: number; lng: number }, b: { lat: number; lng: number }, marginDeg = 0.008): BBox {
  return {
    south: Math.min(a.lat, b.lat) - marginDeg,
    west: Math.min(a.lng, b.lng) - marginDeg,
    north: Math.max(a.lat, b.lat) + marginDeg,
    east: Math.max(a.lng, b.lng) + marginDeg,
  };
}

export function isValidBBox(b: unknown): b is BBox {
  const x = b as BBox;
  return (
    !!x &&
    [x.south, x.west, x.north, x.east].every((v) => typeof v === "number" && Number.isFinite(v)) &&
    x.south < x.north &&
    x.west < x.east
  );
}

export function bboxSpan(b: BBox) {
  return Math.max(b.north - b.south, b.east - b.west);
}
