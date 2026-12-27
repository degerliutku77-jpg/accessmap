import { NextResponse } from "next/server";
import { segmentDTO } from "@/lib/api/serialize";
import { getSegmentGraph, updateSegment, type SegmentPatch } from "@/lib/data/repo";

/** Kullanıcı ölçümünün veri güveni (yönetici doğrulaması öncesi) */
const USER_MEASUREMENT_RELIABILITY = 0.6;
import { sanitizeProfile } from "@/lib/routing/profiles";

export const dynamic = "force-dynamic";

/** Segment detayı: GET /api/segments/:id?profile=<JSON> → puan, faktörler, ölçümler */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  let profileInput: unknown;
  try {
    profileInput = JSON.parse(new URL(req.url).searchParams.get("profile") ?? "null");
  } catch {
    profileInput = null;
  }
  const r = getSegmentGraph(id);
  if (!r) return NextResponse.json({ error: "Segment bulunamadı" }, { status: 404 });
  return NextResponse.json(segmentDTO(r.graph, r.segment, sanitizeProfile(profileInput as never), r.verified));
}

const SURFACES = ["asphalt", "concrete", "paving_stones", "sett", "gravel", "dirt", "damaged"];
const CROSSINGS = ["none", "marked", "signals", "unmarked"];
const numOrNull = (v: unknown) => (v === null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : undefined);
const boolOrNull = (v: unknown) => (v === null || v === "" ? null : typeof v === "boolean" ? v : undefined);

/** Yönetici segment düzenleme. null = "ölçülmedi" olarak işaretle. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const b = await req.json().catch(() => ({}));
  // Kullanıcı (vatandaş) ölçümü: yalnız eğim/genişlik, düşük güvenle; doğrulanmış veriyi değiştiremez.
  if (b?.by === "user") return userMeasurement(id, b);
  const p: SegmentPatch = {};
  const errors: string[] = [];
  if ("slope" in b) { const v = numOrNull(b.slope); v === undefined || (v !== null && Math.abs(v) > 50) ? errors.push("slope") : (p.slope = v); }
  if ("width" in b) { const v = numOrNull(b.width); v === undefined || (v !== null && (v < 0 || v > 20)) ? errors.push("width") : (p.width = v); }
  if ("surface" in b) b.surface === null || SURFACES.includes(b.surface) ? (p.surface = b.surface) : errors.push("surface");
  if ("crossing" in b) b.crossing === null || CROSSINGS.includes(b.crossing) ? (p.crossing = b.crossing) : errors.push("crossing");
  for (const k of ["hasStairs", "hasRamp", "curbRamp"] as const)
    if (k in b) { const v = boolOrNull(b[k]); v === undefined ? errors.push(k) : (p[k] = v); }
  if ("reliability" in b) { const v = numOrNull(b.reliability); v === undefined || v === null || v < 0 || v > 1 ? errors.push("reliability") : (p.reliability = v); }
  if ("measuredAt" in b) p.measuredAt = b.measuredAt ? String(b.measuredAt).slice(0, 10) : null;
  if ("name" in b) p.name = b.name ? String(b.name).slice(0, 100) : undefined;
  if ("verified" in b) p.verified = !!b.verified;
  if (errors.length) return NextResponse.json({ error: `Geçersiz alan(lar): ${errors.join(", ")}` }, { status: 400 });
  const ok = updateSegment(id, p);
  return ok ? NextResponse.json({ ok }) : NextResponse.json({ error: "Segment bulunamadı veya değişiklik yok" }, { status: 404 });
}

function userMeasurement(id: string, b: Record<string, unknown>) {
  const found = getSegmentGraph(id);
  if (!found) return NextResponse.json({ error: "Segment bulunamadı" }, { status: 404 });
  if (found.verified) return NextResponse.json({ error: "Bu yol doğrulanmış; yalnızca yönetici değiştirebilir." }, { status: 409 });
  const slope = typeof b.slope === "number" && Number.isFinite(b.slope) ? Math.abs(b.slope) : NaN;
  if (!(slope >= 0 && slope <= 50)) return NextResponse.json({ error: "Geçersiz eğim" }, { status: 400 });
  const p: SegmentPatch = {
    slope: Math.round(slope * 10) / 10,
    measuredAt: new Date().toISOString().slice(0, 10),
    reliability: USER_MEASUREMENT_RELIABILITY,
  };
  if (b.width !== undefined && b.width !== null) {
    const w = typeof b.width === "number" ? b.width : NaN;
    if (!(w >= 0.3 && w <= 20)) return NextResponse.json({ error: "Geçersiz genişlik" }, { status: 400 });
    p.width = Math.round(w * 100) / 100;
  }
  return updateSegment(id, p) ? NextResponse.json({ ok: true, ...p }) : NextResponse.json({ error: "Kaydedilemedi" }, { status: 500 });
}
