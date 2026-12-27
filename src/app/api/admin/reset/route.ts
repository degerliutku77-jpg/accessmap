import { NextResponse } from "next/server";
import { resetDatabase } from "@/lib/data/db";
import { invalidateGraph } from "@/lib/data/repo";

export const dynamic = "force-dynamic";

/**
 * Demo verisini, raporları ve kullanıcıları sıfırlar.
 * İndirilmiş Türkiye (OSM) karoları korunur; { clearOsm: true } ile onlar da silinir.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  resetDatabase(!body.clearOsm);
  invalidateGraph();
  return NextResponse.json({ ok: true });
}
