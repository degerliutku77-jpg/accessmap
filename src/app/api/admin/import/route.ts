import { NextResponse } from "next/server";
import { parseCSV, parseGeoJSON } from "@/lib/data/importers";
import { importSegments } from "@/lib/data/repo";
import type { DataSource } from "@/lib/routing/types";

export const dynamic = "force-dynamic";

/**
 * Saha verisi içe aktarma (multipart): file, source ("field" | "osm"), replace ("1" → mevcut ağı sil)
 * Dosya türü uzantıdan belirlenir (.csv / .geojson / .json).
 */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file !== "object" || !("text" in file))
    return NextResponse.json({ error: "Dosya gerekli" }, { status: 400 });
  if (file.size > 20 * 1024 * 1024) return NextResponse.json({ error: "Dosya en fazla 20 MB" }, { status: 400 });

  const source = (["field", "osm"].includes(String(form!.get("source"))) ? String(form!.get("source")) : "field") as DataSource;
  const replace = String(form!.get("replace")) === "1";
  const text = await file.text();
  const name = (file as File).name?.toLowerCase() ?? "";
  const parsed = name.endsWith(".csv") ? parseCSV(text) : parseGeoJSON(text);

  if (!parsed.items.length)
    return NextResponse.json({ error: "İçe aktarılacak geçerli segment bulunamadı", details: parsed.errors.slice(0, 20) }, { status: 400 });

  const { created } = importSegments(parsed.items, source, replace);
  return NextResponse.json({ created, skipped: parsed.errors.length, errors: parsed.errors.slice(0, 20) });
}
