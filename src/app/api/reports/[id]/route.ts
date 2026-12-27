import { NextResponse } from "next/server";
import { reviewReport } from "@/lib/data/repo";

export const dynamic = "force-dynamic";

/** Yönetici onayı: { status: "verified" | "rejected" | "resolved" | "pending", reviewer? } */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  if (!["verified", "rejected", "resolved", "pending"].includes(body.status))
    return NextResponse.json({ error: "Geçersiz durum" }, { status: 400 });
  const ok = reviewReport(id, body.status, String(body.reviewer ?? "Demo Yönetici"));
  return ok ? NextResponse.json({ ok }) : NextResponse.json({ error: "Rapor bulunamadı" }, { status: 404 });
}
