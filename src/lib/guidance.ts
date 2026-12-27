/**
 * YOL TARİFİ ÜRETİCİ (saf fonksiyonlar – test edilebilir)
 *
 * Rota adımlarından (segment noktaları gidiş yönünde) okunabilir ve seslendirilebilir
 * Türkçe yönergeler üretir: dönüş açısı → "sağa dönün", "hafif sola" vb.
 * Kırmızı/turuncu/gri bölümler için uyarı ekler. Navigasyon sırasında kullanıcının
 * rotadaki ilerlemesi de burada hesaplanır.
 */
import type { SegmentStatus } from "./routing/types";

export interface GuidanceStep {
  name: string | null;
  points: [number, number][];
  status: SegmentStatus;
  reasons: string[];
  length: number;
}

export type InstructionKind = "start" | "straight" | "slight-left" | "slight-right" | "left" | "right" | "uturn" | "arrive";

export interface Instruction {
  kind: InstructionKind;
  /** Ekranda gösterilen ve seslendirilen tam cümle */
  text: string;
  /** Yönergenin uygulanacağı nokta */
  point: [number, number];
  /** Rotanın başından bu noktaya uzaklık (m) */
  at: number;
  /** Bu yönergeden sonraki bölümün uzunluğu (m) */
  length: number;
  /** Bu bölümdeki en kötü durum */
  status: SegmentStatus;
  warning: string | null;
}

const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;

export function distance(a: [number, number], b: [number, number]): number {
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Kuzeyden saat yönünde pusula açısı (0–360) */
export function bearing(a: [number, number], b: [number, number]): number {
  const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0]));
  const x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** İki yön arasındaki işaretli fark: + sağ, − sol (−180…180) */
export function turnAngle(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180;
}

export function classifyTurn(angle: number): InstructionKind {
  const a = Math.abs(angle);
  if (a < 25) return "straight";
  if (a < 60) return angle > 0 ? "slight-right" : "slight-left";
  if (a < 150) return angle > 0 ? "right" : "left";
  return "uturn";
}

const TURN_TEXT: Record<InstructionKind, string> = {
  start: "",
  straight: "Düz devam edin",
  "slight-left": "Hafif sola dönün",
  "slight-right": "Hafif sağa dönün",
  left: "Sola dönün",
  right: "Sağa dönün",
  uturn: "Geri dönün",
  arrive: "Varış noktasına ulaştınız",
};

const COMPASS = ["kuzey", "kuzeydoğu", "doğu", "güneydoğu", "güney", "güneybatı", "batı", "kuzeybatı"];
export const compassName = (deg: number) => COMPASS[Math.round(deg / 45) % 8];

/** Seslendirmeye uygun mesafe: "120 metre", "1,4 kilometre" */
export function spokenDistance(m: number): string {
  if (m >= 1000) return `${(Math.round(m / 100) / 10).toLocaleString("tr-TR")} kilometre`;
  return `${Math.max(10, Math.round(m / 10) * 10)} metre`;
}

const SEVERITY: Record<SegmentStatus, number> = { green: 0, gray: 1, orange: 2, red: 3 };

function warningFor(steps: GuidanceStep[]): { status: SegmentStatus; warning: string | null } {
  let worst: GuidanceStep | null = null;
  for (const s of steps) if (!worst || SEVERITY[s.status] > SEVERITY[worst.status]) worst = s;
  if (!worst || worst.status === "green") return { status: "green", warning: null };
  const reason = worst.reasons[0];
  if (worst.status === "red") return { status: "red", warning: `Dikkat: kriterlerinize uymayan bölüm${reason ? ` – ${reason}` : ""}.` };
  if (worst.status === "orange") return { status: "orange", warning: `Dikkat: ${reason ?? "koşullu bölüm"}.` };
  return { status: "gray", warning: "Bu bölümde ölçüm verisi yok; dikkatli ilerleyin." };
}

const first = (s: GuidanceStep[]) => s[0].points;
const last = (s: GuidanceStep[]) => s[s.length - 1].points;
function headingOut(pts: [number, number][]) {
  return bearing(pts[0], pts[Math.min(1, pts.length - 1)]);
}
function headingIn(pts: [number, number][]) {
  return bearing(pts[Math.max(0, pts.length - 2)], pts[pts.length - 1]);
}

/** Adımları aynı isimli ve neredeyse düz devam eden gruplara ayırıp yönergeler üretir. */
export function buildInstructions(steps: GuidanceStep[]): Instruction[] {
  const valid = steps.filter((s) => s.points.length >= 2);
  if (!valid.length) return [];

  const groups: GuidanceStep[][] = [[valid[0]]];
  for (let i = 1; i < valid.length; i++) {
    const g = groups[groups.length - 1];
    const prev = g[g.length - 1];
    const cur = valid[i];
    const angle = turnAngle(headingIn(prev.points), headingOut(cur.points));
    const sameName = (prev.name ?? "") === (cur.name ?? "");
    if (sameName && Math.abs(angle) < 35) g.push(cur);
    else groups.push([cur]);
  }

  const out: Instruction[] = [];
  let at = 0;
  groups.forEach((g, i) => {
    const length = g.reduce((s, x) => s + x.length, 0);
    const name = g[0].name;
    const { status, warning } = warningFor(g);
    const along = `${name ? `${name} boyunca ` : ""}${spokenDistance(length)} ilerleyin.`;
    let kind: InstructionKind;
    let text: string;
    if (i === 0) {
      kind = "start";
      text = `${compassName(headingOut(first(g)))[0].toUpperCase()}${compassName(headingOut(first(g))).slice(1)} yönünde ${along}`;
    } else {
      kind = classifyTurn(turnAngle(headingIn(last(groups[i - 1])), headingOut(first(g))));
      // İsim değişip yön değişmiyorsa "düz devam edin" doğal bir yönergedir
      text = `${TURN_TEXT[kind]}, ${along}`;
    }
    out.push({ kind, text: warning ? `${text} ${warning}` : text, point: first(g)[0], at, length, status, warning });
    at += length;
  });
  const end = last(groups[groups.length - 1]);
  out.push({ kind: "arrive", text: `${TURN_TEXT.arrive}.`, point: end[end.length - 1], at, length: 0, status: "green", warning: null });
  return out;
}

/** Rota çizgisi ve kümülatif uzaklıklar (navigasyon için) */
export function routeLine(steps: GuidanceStep[]): { pts: [number, number][]; cum: number[] } {
  const pts: [number, number][] = [];
  for (const s of steps) for (const p of s.points) if (!pts.length || distance(pts[pts.length - 1], p) > 0.5) pts.push(p);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + distance(pts[i - 1], pts[i]));
  return { pts, cum };
}

/** Konumun rotaya en yakın izdüşümü: rotadan sapma (m) ve rotada katedilen mesafe (m) */
export function progressOnRoute(line: { pts: [number, number][]; cum: number[] }, pos: [number, number]): { offRoute: number; along: number } {
  let best = { offRoute: Infinity, along: 0 };
  const kx = Math.cos(rad(pos[0])) * 111320;
  const ky = 110540;
  for (let i = 0; i < line.pts.length - 1; i++) {
    const a = line.pts[i];
    const b = line.pts[i + 1];
    // yerel düzlem yaklaşımı (kısa mesafelerde yeterli)
    const ax = a[1] * kx, ay = a[0] * ky, bx = b[1] * kx, by = b[0] * ky, px = pos[1] * kx, py = pos[0] * ky;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
    const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    if (d < best.offRoute) best = { offRoute: d, along: line.cum[i] + t * (line.cum[i + 1] - line.cum[i]) };
  }
  return best;
}
