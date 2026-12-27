import { NextResponse } from "next/server";
import { listUsers, upsertUser } from "@/lib/data/repo";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(listUsers());
}

/** Kullanıcı ekle / güncelle: { id?, name, email?, role?, active? } */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (!b.name || typeof b.name !== "string") return NextResponse.json({ error: "İsim zorunlu" }, { status: 400 });
  const id = upsertUser({ id: b.id, name: b.name.slice(0, 60), email: b.email ?? null, role: b.role, active: b.active });
  return NextResponse.json({ id });
}
