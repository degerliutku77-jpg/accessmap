import { NextResponse } from "next/server";
import { parseMode } from "@/lib/api/params";
import { createReport, listReports } from "@/lib/data/repo";
import { CATEGORY_LABELS, type ReportStatus } from "@/lib/data/reportOverlay";
import type { ReportCategory } from "@/lib/routing/types";

export const dynamic = "force-dynamic";

const MAX_PHOTO = 5 * 1024 * 1024;
const MIME_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function GET(req: Request) {
  const status = new URL(req.url).searchParams.get("status") as ReportStatus | null;
  return NextResponse.json(listReports(status ?? undefined));
}

/** Engel bildirimi (multipart/form-data: category, description, lat, lng, photo?, reporter?) */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "form-data bekleniyor" }, { status: 400 });

  const category = String(form.get("category") ?? "") as ReportCategory;
  const lat = Number(form.get("lat"));
  const lng = Number(form.get("lng"));
  const description = String(form.get("description") ?? "").slice(0, 1000);
  const reporter = form.get("reporter") ? String(form.get("reporter")).slice(0, 60) : null;

  if (!(category in CATEGORY_LABELS)) return NextResponse.json({ error: "Geçersiz kategori" }, { status: 400 });
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
    return NextResponse.json({ error: "Geçersiz konum" }, { status: 400 });

  let photo: string | null = null;
  const file = form.get("photo");
  if (file && typeof file === "object" && "arrayBuffer" in file && file.size > 0) {
    const ext = MIME_EXT[file.type];
    if (!ext) return NextResponse.json({ error: "Fotoğraf JPG, PNG veya WEBP olmalı" }, { status: 400 });
    if (file.size > MAX_PHOTO) return NextResponse.json({ error: "Fotoğraf en fazla 5 MB olabilir" }, { status: 400 });
    // Fotoğraf veritabanında data URL olarak saklanır (sunucusuz tek dosya sürümüyle ortak davranış).
    photo = `data:${file.type};base64,${toBase64(new Uint8Array(await file.arrayBuffer()))}`;
  }

  const report = createReport({ category, description, lat, lng, photo, reporter, mode: parseMode(form.get("mode"), "all") });
  return NextResponse.json(report, { status: 201 });
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
