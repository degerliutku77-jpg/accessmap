"use client";
import { Check, CircleSlash, RotateCcw, Wrench } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { CATEGORY_LABELS, type Report, type ReportStatus } from "@/lib/data/reportOverlay";

const STATUS_TR: Record<ReportStatus, { label: string; cls: string }> = {
  pending: { label: "Onay bekliyor", cls: "bg-amber-100 text-amber-900" },
  verified: { label: "Doğrulandı", cls: "bg-teal-100 text-teal-800" },
  rejected: { label: "Reddedildi", cls: "bg-slate-200 text-slate-700" },
  resolved: { label: "Giderildi", cls: "bg-green-100 text-green-800" },
};

/** Rapor doğrulama iş akışı: bekleyen → doğrulandı / reddedildi → giderildi */
export function ReportsTab({ onChange }: { onChange: () => void }) {
  const [filter, setFilter] = useState<ReportStatus | "all">("pending");
  const [items, setItems] = useState<Report[]>([]);

  const load = useCallback(async () => {
    const r = await fetch(`/api/reports${filter === "all" ? "" : `?status=${filter}`}`);
    setItems(await r.json());
  }, [filter]);
  useEffect(() => void load(), [load]);

  async function review(id: string, status: ReportStatus) {
    await fetch(`/api/reports/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    await load();
    onChange();
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Rapor filtresi">
        {(["pending", "verified", "resolved", "rejected", "all"] as const).map((f) => (
          <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
            className={`btn text-sm ${filter === f ? "bg-navy-800 text-white" : "border border-slate-300 bg-white"}`}>
            {f === "all" ? "Tümü" : STATUS_TR[f].label}
          </button>
        ))}
      </div>
      {items.length === 0 && <p className="card p-6 text-center text-slate-600">Bu durumda bildirim yok.</p>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {items.map((r) => (
          <article key={r.id} className="card flex flex-col p-4">
            <div className="mb-2 flex items-start justify-between gap-2">
              <h3 className="font-bold">{CATEGORY_LABELS[r.category]}</h3>
              <span className={`chip ${STATUS_TR[r.status].cls}`}>{STATUS_TR[r.status].label}</span>
            </div>
            {r.photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.photo} alt={`Bildirim fotoğrafı: ${CATEGORY_LABELS[r.category]}`} className="mb-2 h-40 w-full rounded-lg object-cover" />
            )}
            <p className="flex-1 text-sm">{r.description || <span className="italic text-slate-500">Açıklama yok</span>}</p>
            <dl className="mt-2 grid grid-cols-2 gap-1 text-xs text-slate-600">
              <dt>Tarih</dt><dd>{r.createdAt}</dd>
              <dt>Konum</dt><dd>{r.lat.toFixed(5)}, {r.lng.toFixed(5)}</dd>
              <dt>Segment</dt><dd>{r.segmentId ?? "eşleşmedi (40 m+)"}</dd>
              {r.reviewedBy && (<><dt>İnceleyen</dt><dd>{r.reviewedBy}</dd></>)}
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              {r.status === "pending" && (
                <>
                  <button className="btn-primary flex-1 text-sm" onClick={() => review(r.id, "verified")}><Check className="h-4 w-4" aria-hidden /> Doğrula</button>
                  <button className="btn-ghost flex-1 text-sm" onClick={() => review(r.id, "rejected")}><CircleSlash className="h-4 w-4" aria-hidden /> Reddet</button>
                </>
              )}
              {r.status === "verified" && (
                <button className="btn-navy flex-1 text-sm" onClick={() => review(r.id, "resolved")}><Wrench className="h-4 w-4" aria-hidden /> Giderildi olarak işaretle</button>
              )}
              {(r.status === "rejected" || r.status === "resolved") && (
                <button className="btn-ghost flex-1 text-sm" onClick={() => review(r.id, "pending")}><RotateCcw className="h-4 w-4" aria-hidden /> Yeniden aç</button>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
