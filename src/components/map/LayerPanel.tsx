"use client";
import { Check, X } from "lucide-react";
import type { Layers } from "./MapView";
import { STATUS_COLORS, STATUS_LABELS } from "@/lib/client/ui";
import type { SegmentStatus } from "@/lib/routing/types";

/** Lejant + katman açma/kapama (lejant aynı zamanda filtre görevi görür) */
export function LayerPanel({ layers, onChange, counts, onClose }: { layers: Layers; onChange: (l: Layers) => void; counts: Record<SegmentStatus, number>; onClose: () => void }) {
  const toggle = (k: SegmentStatus) => onChange({ ...layers, statuses: { ...layers.statuses, [k]: !layers.statuses[k] } });
  const extra: [keyof Omit<Layers, "statuses">, string][] = [
    ["alternatives", "Alternatif rotalar"],
    ["classic", "Klasik Dijkstra rotası"],
    ["pois", "Erişilebilir mekanlar"],
    ["reports", "Engel bildirimleri"],
  ];
  return (
    <div className="glass w-[min(320px,calc(100vw-32px))] animate-fade-in rounded-2xl p-4" role="dialog" aria-label="Harita katmanları">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-bold text-navy-900">Lejant ve katmanlar</h2>
        <button className="btn-icon h-9 w-9 hover:bg-slate-100" onClick={onClose} aria-label="Katmanları kapat"><X className="h-5 w-5" /></button>
      </div>
      <fieldset className="space-y-1">
        <legend className="eyebrow mb-1.5">Yol durumu</legend>
        {(Object.keys(STATUS_COLORS) as SegmentStatus[]).map((k) => (
          <label key={k} className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-slate-50">
            <input type="checkbox" className="peer sr-only" checked={layers.statuses[k]} onChange={() => toggle(k)} />
            <span className="grid h-6 w-6 place-items-center rounded-lg border-2 border-slate-300 text-white peer-checked:border-transparent peer-focus-visible:ring-2 peer-focus-visible:ring-teal-500" style={layers.statuses[k] ? { background: STATUS_COLORS[k] } : undefined}>
              {layers.statuses[k] && <Check className="h-4 w-4" strokeWidth={3} aria-hidden />}
            </span>
            <svg width="28" height="8" aria-hidden><line x1="2" y1="4" x2="26" y2="4" stroke={STATUS_COLORS[k]} strokeWidth="5" strokeLinecap="round" strokeDasharray={k === "gray" ? "4 5" : undefined} /></svg>
            <span className="flex-1 text-sm font-medium">{STATUS_LABELS[k]}</span>
            <span className="text-xs tabular-nums text-slate-400">{counts[k].toLocaleString("tr-TR")}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="mt-3 space-y-1 border-t border-slate-100 pt-3">
        <legend className="eyebrow mb-1.5">Ek katmanlar</legend>
        {extra.map(([k, label]) => (
          <label key={k} className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl px-2 hover:bg-slate-50">
            <span className="text-sm font-medium">{label}</span>
            <input type="checkbox" className="peer sr-only" checked={layers[k]} onChange={() => onChange({ ...layers, [k]: !layers[k] })} />
            <span className="relative h-7 w-12 rounded-full bg-slate-300 transition peer-checked:bg-teal-500 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-500 after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" aria-hidden />
          </label>
        ))}
      </fieldset>
      <p className="mt-3 text-[11px] leading-snug text-slate-500">Gri kesikli çizgi = ölçüm yok. Bilinmeyen yol ne “erişilebilir” ne “erişilemez” kabul edilir.</p>
    </div>
  );
}
