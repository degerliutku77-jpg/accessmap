"use client";
import { AlertTriangle, ChevronDown, ListOrdered, GitCompareArrows, Info, Ruler, Sparkles } from "lucide-react";
import { useState } from "react";
import type { CandidateDTO, RouteStepDTO } from "@/lib/api/serialize";
import type { RouteMetrics } from "@/lib/routing/metrics";
import type { MobilityType } from "@/lib/routing/types";
import { STATUS_COLORS, STATUS_SHORT, fmtDuration, fmtLen, pct } from "@/lib/client/ui";
import { Directions } from "./Directions";

export interface RouteResponse {
  feasible: boolean;
  warnings: string[];
  iterations: number;
  totalTimeMs: number;
  candidates: CandidateDTO[];
  diagnostic: CandidateDTO | null;
  classic: { metrics: RouteMetrics; steps: RouteStepDTO[]; timeMs: number; expanded: number } | null;
  graphSize?: { nodes: number; segments: number };
  download?: { fetchedTiles: number; cached: boolean } | null;
}

/** Kriter karşılama oranını gösteren halka (yeşil+turuncu uzunluk / toplam) */
export function Ring({ value, size = 76, label, suffix = "%" }: { value: number; size?: number; label: string; suffix?: string }) {
  const r = size / 2 - 7;
  const c = 2 * Math.PI * r;
  const color = value >= 0.8 ? "#16a34a" : value >= 0.5 ? "#ea580c" : "#dc2626";
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={suffix === "%" ? `${label}: ${pct(value)}` : `${label}: ${Math.round(value * 100)}${suffix}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#e2e8f0" strokeWidth={7} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={7} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value)} className="transition-[stroke-dashoffset] duration-700" />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center leading-none">
        <span className="text-lg font-bold text-navy-900">{Math.round(value * 100)}<span className="text-xs">{suffix}</span></span>
      </div>
    </div>
  );
}

export function StatusBar({ m, className = "h-2.5" }: { m: RouteMetrics; className?: string }) {
  const total = m.length || 1;
  return (
    <div className={`flex gap-0.5 overflow-hidden rounded-full bg-slate-100 ${className}`} role="img"
      aria-label={`Uygun ${pct(m.byStatus.green / total)}, koşullu ${pct(m.byStatus.orange / total)}, uygun değil ${pct(m.byStatus.red / total)}, veri yok ${pct(m.byStatus.gray / total)}`}>
      {(["green", "orange", "red", "gray"] as const).map((k) =>
        m.byStatus[k] > 0 ? <div key={k} className="first:rounded-l-full last:rounded-r-full" style={{ width: `${(m.byStatus[k] / total) * 100}%`, background: STATUS_COLORS[k] }} /> : null,
      )}
    </div>
  );
}

export function RoutePanel({
  data,
  selected,
  onSelect,
  onStepClick,
  mobility,
  onNavigate,
}: {
  data: RouteResponse;
  onNavigate?: () => void;
  selected: number;
  onSelect: (i: number) => void;
  onStepClick: (segmentId: string) => void;
  mobility: MobilityType;
}) {
  const [showSteps, setShowSteps] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const active = data.candidates[selected];

  return (
    <section aria-label="Rota sonuçları" className="space-y-3 animate-slide-up">
      {!data.feasible && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <p className="flex items-center gap-2 text-base font-bold"><AlertTriangle className="h-5 w-5" aria-hidden /> Uygun rota bulunamadı</p>
          <ul className="mt-1.5 list-inside list-disc space-y-0.5">{data.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          {data.diagnostic && (
            <p className="mt-2 rounded-xl bg-white/70 p-2.5">Haritadaki kırmızı kesikli çizgi yalnızca <b>teşhis</b> içindir: {data.diagnostic.metrics.unsuitableCount} kriter dışı segment içerir, önerilmez.</p>
          )}
        </div>
      )}

      {active && (
        <div className="overflow-hidden rounded-2xl bg-navy-900 p-4 text-white">
          <div className="flex items-center gap-4">
            <div className="rounded-full bg-white p-0.5"><Ring value={active.metrics.criteriaRate} label="Kriterlerinize uyan yol oranı" /></div>
            <div className="min-w-0 flex-1">
              <p className="eyebrow !text-slate-300">{selected === 0 ? "Önerilen erişilebilir rota" : active.label}</p>
              <p className="mt-1 flex items-baseline gap-2">
                <span className="text-3xl font-bold tracking-tight">{fmtDuration(active.metrics.length, mobility)}</span>
                <span className="text-sm text-slate-300">yaklaşık</span>
              </p>
              <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-slate-200">
                <span className="flex items-center gap-1"><Ruler className="h-4 w-4" aria-hidden />{fmtLen(active.metrics.length)}</span>
                <span className="flex items-center gap-1"><ListOrdered className="h-4 w-4" aria-hidden />{active.steps.length} yol parçası</span>
              </p>
            </div>
          </div>
          <StatusBar m={active.metrics} className="mt-4 h-3 !bg-white/15" />
          <div className="mt-2 grid grid-cols-4 gap-1 text-center text-[11px]">
            {(["green", "orange", "red", "gray"] as const).map((k) => (
              <div key={k}>
                <span className="mx-auto mb-0.5 block h-1.5 w-4 rounded-full" style={{ background: STATUS_COLORS[k] }} aria-hidden />
                <span className="text-slate-300">{STATUS_SHORT[k]}</span>
                <b className="block text-sm text-white">{pct(active.metrics.byStatus[k] / (active.metrics.length || 1))}</b>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-slate-400">Halka: ölçülmüş ve sınırlarınız içindeki yol oranı. Süre profil hızına göre kaba tahmindir.</p>
        </div>
      )}

      {active && data.feasible && <Directions steps={active.steps} onNavigate={onNavigate} />}

      {data.feasible && data.warnings.length > 0 && (
        <div role="status" className="space-y-1 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-950">
          {data.warnings.map((w) => <p key={w} className="flex gap-2"><Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{w}</p>)}
        </div>
      )}

      {data.candidates.length > 1 && (
        <div role="radiogroup" aria-label="Rota seçenekleri" className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {data.candidates.map((c, i) => (
            <button
              key={c.id}
              role="radio"
              aria-checked={i === selected}
              onClick={() => onSelect(i)}
              className={`w-[46%] min-w-[150px] shrink-0 snap-start rounded-2xl border-2 p-3 text-left transition-all ${i === selected ? "border-teal-600 bg-teal-50" : "border-slate-200 bg-white hover:border-slate-300"}`}
            >
              <span className="block truncate text-xs font-bold text-slate-500">{i === 0 ? "Önerilen" : c.label}</span>
              <span className="block text-lg font-bold text-navy-900">{fmtDuration(c.metrics.length, mobility)}</span>
              <span className="mb-2 block text-xs text-slate-500">{fmtLen(c.metrics.length)} · veri yok {pct(c.metrics.unknownRatio)}</span>
              <StatusBar m={c.metrics} className="h-1.5" />
            </button>
          ))}
        </div>
      )}

      {active && (
        <div className="card p-4 text-sm">
          <h3 className="mb-2 flex items-center gap-2 font-bold"><Sparkles className="h-4 w-4 text-teal-500" aria-hidden /> Neden bu rota?</h3>
          <ul className="space-y-1.5">
            {active.explanation.map((e) => (
              <li key={e} className="flex gap-2 text-slate-700"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" aria-hidden />{e}</li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] text-slate-400">
            AAR · {data.iterations} adaptif iterasyon · {data.totalTimeMs.toFixed(1)} ms · {active.expanded} düğüm
            {data.graphSize && <> · ağ {data.graphSize.segments.toLocaleString("tr-TR")} segment</>}
          </p>
        </div>
      )}

      {active && data.classic && (
        <div className="card p-4 text-sm">
          <button className="flex w-full items-center justify-between font-bold" onClick={() => setShowCompare((v) => !v)} aria-expanded={showCompare}>
            <span className="flex items-center gap-2"><GitCompareArrows className="h-4 w-4 text-violet-600" aria-hidden /> Klasik en kısa yolla karşılaştır</span>
            <ChevronDown className={`h-5 w-5 transition-transform ${showCompare ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {showCompare && (
            <>
              <table className="mt-3 w-full text-left text-xs">
                <thead><tr className="text-slate-500"><th className="py-1.5 font-semibold">Ölçüt</th><th className="font-semibold">AAR</th><th className="font-semibold">Dijkstra (mesafe)</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  <tr><td className="py-1.5">Uzunluk</td><td>{fmtLen(active.metrics.length)}</td><td>{fmtLen(data.classic.metrics.length)}</td></tr>
                  <tr><td className="py-1.5">Uygun olmayan segment</td><td className="font-bold text-green-700">{active.metrics.unsuitableCount}</td><td className={data.classic.metrics.unsuitableCount ? "font-bold text-red-700" : ""}>{data.classic.metrics.unsuitableCount}</td></tr>
                  <tr><td className="py-1.5">Veri yok oranı</td><td>{pct(active.metrics.unknownRatio)}</td><td>{pct(data.classic.metrics.unknownRatio)}</td></tr>
                  <tr><td className="py-1.5">Kriter karşılama</td><td>{pct(active.metrics.criteriaRate)}</td><td>{pct(data.classic.metrics.criteriaRate)}</td></tr>
                </tbody>
              </table>
              <p className="mt-2 text-[11px] text-slate-500">Mor noktalı çizgiyi haritada görmek için Katmanlar → “Klasik Dijkstra rotası”.</p>
            </>
          )}
        </div>
      )}

      {active && (
        <div className="card p-4">
          <button className="flex w-full items-center justify-between text-sm font-bold" onClick={() => setShowSteps((v) => !v)} aria-expanded={showSteps}>
            Adım adım rota ({active.steps.length})
            <ChevronDown className={`h-5 w-5 transition-transform ${showSteps ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {showSteps && (
            <ol className="relative mt-3 space-y-0.5 text-sm before:absolute before:bottom-3 before:left-[11px] before:top-3 before:w-0.5 before:bg-slate-200">
              {active.steps.map((s, i) => (
                <li key={`${s.segmentId}-${i}`} className="relative">
                  <button className="flex w-full items-start gap-3 rounded-xl p-1.5 text-left hover:bg-slate-50" onClick={() => onStepClick(s.segmentId)}>
                    <span className="relative z-10 mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-[3px] border-white" style={{ background: STATUS_COLORS[s.status], boxShadow: "0 0 0 1px #e2e8f0" }} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold">{s.name ?? "İsimsiz yol"}</span>
                      <span className="text-slate-500"> · {fmtLen(s.length)}{s.slope !== null && <> · {s.slope >= 0 ? "↗" : "↘"} %{Math.abs(s.slope).toFixed(1)}</>}</span>
                      <span className="block text-xs text-slate-500">{s.reasons[0]}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
