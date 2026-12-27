"use client";
import { AlertTriangle, ArrowLeft, Flag, Ruler, ShieldCheck, Volume2 } from "lucide-react";
import { speak } from "@/lib/client/voice";
import { useEffect, useState } from "react";
import type { SegmentDTO } from "@/lib/api/serialize";
import { STATUS_COLORS, STATUS_LABELS, fmtLen, pct, scoreColor } from "@/lib/client/ui";
import { SURFACE_LABELS } from "@/lib/routing/assess";
import type { UserProfile } from "@/lib/routing/types";
import { Ring } from "./RoutePanel";

const yn = (v: boolean | null) => (v === null ? "Bilinmiyor" : v ? "Var" : "Yok");
const CROSS: Record<string, string> = { none: "Yok", marked: "İşaretli", signals: "Işıklı", unmarked: "İşaretsiz" };
const SOURCE: Record<string, string> = { osm: "OpenStreetMap", demo: "DEMO VERİSİ", field: "Saha ölçümü", verified_report: "Doğrulanmış bildirim", user_report: "Kullanıcı bildirimi" };

/** Segment detay kartı: puan, faktör açıklamaları, ham ölçümler. Veri sunucudan profile göre istenir. */
export function SegmentDetail({ id, profile, onClose, onReport, onMeasure }: { id: string; profile: UserProfile; onClose: () => void; onReport: (pt: { lat: number; lng: number }) => void; onMeasure?: (seg: { id: string; name: string | null }) => void }) {
  const [seg, setSeg] = useState<SegmentDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    setSeg(null);
    setError(null);
    fetch(`/api/segments/${encodeURIComponent(id)}?profile=${encodeURIComponent(JSON.stringify(profile))}`, { signal: ac.signal })
      .then(async (r) => (r.ok ? setSeg(await r.json()) : setError((await r.json()).error ?? "Segment yüklenemedi")))
      .catch((e) => e.name !== "AbortError" && setError("Segment yüklenemedi"));
    return () => ac.abort();
  }, [id, profile]);

  const header = (
    <button className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-teal-700" onClick={onClose}>
      <ArrowLeft className="h-4 w-4" aria-hidden /> Geri
    </button>
  );

  if (error) return <div>{header}<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p></div>;
  if (!seg)
    return (
      <div aria-busy="true" aria-label="Segment yükleniyor">
        {header}
        <div className="skeleton mb-3 h-7 w-2/3" />
        <div className="skeleton mb-3 h-24" />
        <div className="skeleton mb-2 h-4" />
        <div className="skeleton mb-2 h-4 w-5/6" />
        <div className="skeleton h-4 w-4/6" />
      </div>
    );

  const a = seg.attrs;
  const rows: [string, string, boolean][] = [
    ["Uzunluk", fmtLen(seg.length), true],
    ["Eğim", a.slope === null ? "Ölçülmedi" : `%${Math.abs(a.slope).toFixed(1)}`, a.slope !== null],
    ["Genişlik", a.width === null ? "Ölçülmedi" : `${a.width.toFixed(2)} m`, a.width !== null],
    ["Zemin", a.surface === null ? "Ölçülmedi" : SURFACE_LABELS[a.surface], a.surface !== null],
    ["Merdiven", yn(a.hasStairs), a.hasStairs !== null],
    ["Rampa", yn(a.hasRamp), a.hasRamp !== null],
    ["Yaya geçidi", a.crossing === null ? "Bilinmiyor" : CROSS[a.crossing], a.crossing !== null],
    ["Bordür rampası", yn(a.curbRamp), a.curbRamp !== null],
    ["Son ölçüm", a.measuredAt ?? "Hiç ölçülmedi", !!a.measuredAt],
    ["Veri güveni", pct(seg.confidence), true],
  ];
  const mid = seg.points[Math.floor(seg.points.length / 2)];
  const spoken = `${seg.name ?? "İsimsiz yol"}. ${STATUS_LABELS[seg.status]}. ${
    seg.score === null ? "Puan belirsiz, yeterli veri yok." : `Erişilebilirlik puanı 100 üzerinden ${seg.score}.`
  } ${seg.reasons.slice(0, 3).join(". ")}.`;

  return (
    <section aria-labelledby="seg-title" className="animate-slide-up pb-2">
      <SpeakOnOpen text={spoken} />
      {header}
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="seg-title" className="text-xl font-bold leading-tight text-navy-900">{seg.name ?? "İsimsiz yol"}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className="chip text-white" style={{ background: STATUS_COLORS[seg.status] }}>{STATUS_LABELS[seg.status]}</span>
            <span className={`chip ${seg.source === "demo" ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-700"}`}>{SOURCE[seg.source] ?? seg.source}</span>
            {seg.verified && <span className="chip bg-teal-100 text-teal-800"><ShieldCheck className="h-3 w-3" aria-hidden /> Doğrulandı</span>}
            <button className="chip bg-navy-900 text-white hover:bg-navy-800" onClick={() => speak(spoken, { force: true })} aria-label="Bu yol parçasını sesli oku"><Volume2 className="h-3.5 w-3.5" aria-hidden /> Sesli oku</button>
          </div>
        </div>
      </div>

      <div className="my-4 flex items-center gap-4 rounded-2xl bg-slate-50 p-4">
        {seg.score === null ? (
          <div className="grid h-[76px] w-[76px] shrink-0 place-items-center rounded-full border-[7px] border-dashed border-slate-300 text-2xl font-bold text-slate-400" role="img" aria-label="Puan belirsiz">?</div>
        ) : (
          <div className="relative">
            <Ring value={seg.score / 100} label="Erişilebilirlik puanı" suffix="/100" />
            <span className="sr-only">{seg.score} / 100</span>
          </div>
        )}
        <div className="text-sm">
          <p className="eyebrow">Erişilebilirlik puanı</p>
          <p className="text-lg font-bold" style={{ color: scoreColor(seg.score) }}>
            {seg.score === null ? "Belirsiz" : `${seg.score}/100 · ${seg.scoreLabel}`}
          </p>
          {seg.score === null && (
            <p className="text-slate-600">
              Kritik verilerin yalnızca {pct(seg.coverage)} kadarı biliniyor, bu yüzden puan verilmedi.
              {seg.partialScore !== null && <> Bilinen faktörlerden kısmi değer: {seg.partialScore}.</>}
            </p>
          )}
        </div>
      </div>

      <h3 className="mb-2 text-sm font-bold">Puanı etkileyen faktörler</h3>
      <ul className="mb-4 space-y-2.5">
        {seg.factors.map((f) => (
          <li key={f.key} className="text-sm">
            <div className="mb-1 flex justify-between gap-2">
              <span className="font-medium">{f.label} <span className="text-xs text-slate-400">×{Math.round(f.weight * 100)}%</span></span>
              <span className="font-bold" style={{ color: scoreColor(f.score) }}>{f.score === null ? "—" : Math.round(f.score)}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${f.label}: ${f.score === null ? "ölçülmedi" : Math.round(f.score)}`}>
              {f.score === null ? (
                <div className="h-2 bg-[repeating-linear-gradient(45deg,#cbd5e1,#cbd5e1_4px,#f1f5f9_4px,#f1f5f9_8px)]" />
              ) : (
                <div className="h-2 rounded-full transition-all duration-500" style={{ width: `${f.score}%`, background: scoreColor(f.score) }} />
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">{f.note}</p>
          </li>
        ))}
      </ul>

      <h3 className="mb-1.5 text-sm font-bold">Profilinize göre</h3>
      <ul className="mb-4 space-y-1 text-sm text-slate-700">
        {seg.reasons.map((r) => <li key={r} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: STATUS_COLORS[seg.status] }} aria-hidden />{r}</li>)}
      </ul>

      {a.obstacle && (
        <p className="mb-4 flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
          {a.obstacle.verified ? "Doğrulanmış" : "Doğrulama bekleyen"} engel ({a.obstacle.blocking ? "geçişi kapatıyor" : "geçişi zorlaştırıyor"})
        </p>
      )}

      <dl className="grid grid-cols-2 gap-2 text-sm">
        {rows.map(([k, v, known]) => (
          <div key={k} className="rounded-xl bg-slate-50 px-3 py-2">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{k}</dt>
            <dd className={known ? "font-semibold text-navy-900" : "italic text-slate-400"}>{v}</dd>
          </div>
        ))}
      </dl>

      {onMeasure && !seg.verified && (
        <button className="btn-primary mt-4 w-full" onClick={() => onMeasure({ id: seg.id, name: seg.name })}>
          <Ruler className="h-5 w-5" aria-hidden /> {a.slope === null ? "Eğimi telefonla ölç" : "Eğimi yeniden ölç"}
        </button>
      )}
      <button className="btn-ghost mt-2 w-full" onClick={() => onReport({ lat: mid[0], lng: mid[1] })}>
        <Flag className="h-5 w-5 text-amber-600" aria-hidden /> Burada sorun bildir
      </button>
    </section>
  );
}

/** Detay açıldığında, sesli rehber açıksa özeti bir kez okur. */
function SpeakOnOpen({ text }: { text: string }) {
  useEffect(() => {
    speak(text);
  }, [text]);
  return null;
}
