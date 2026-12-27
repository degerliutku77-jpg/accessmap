"use client";
import { Save, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { SegmentDTO } from "@/lib/api/serialize";
import { STATUS_COLORS, STATUS_LABELS, fmtLen } from "@/lib/client/ui";
import { SURFACE_LABELS } from "@/lib/routing/assess";
import type { SegmentStatus } from "@/lib/routing/types";

type TriBool = "" | "true" | "false";
const tri = (v: boolean | null): TriBool => (v === null ? "" : v ? "true" : "false");
const fromTri = (v: TriBool) => (v === "" ? null : v === "true");

/** Segment listesi + düzenleme / doğrulama formu. Boş alan = "ölçülmedi" (null). */
export function SegmentsTab({ segments, onSaved }: { segments: SegmentDTO[]; onSaved: () => void }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<SegmentStatus | "all">("all");
  const [editing, setEditing] = useState<SegmentDTO | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);

  const list = useMemo(
    () => segments.filter((s) => (status === "all" || s.status === status) && (!q || (s.name ?? s.id).toLowerCase().includes(q.toLowerCase()))).slice(0, 300),
    [segments, q, status],
  );

  function edit(s: SegmentDTO) {
    setEditing(s);
    setMsg(null);
    const a = s.attrs;
    setForm({
      slope: a.slope?.toString() ?? "", width: a.width?.toString() ?? "", surface: a.surface ?? "",
      hasStairs: tri(a.hasStairs), hasRamp: tri(a.hasRamp), curbRamp: tri(a.curbRamp), crossing: a.crossing ?? "",
      measuredAt: a.measuredAt ?? "", reliability: a.reliability.toString(), verified: s.verified ? "1" : "",
    });
  }

  async function save() {
    if (!editing) return;
    const body = {
      slope: form.slope === "" ? null : Number(form.slope),
      width: form.width === "" ? null : Number(form.width),
      surface: form.surface || null,
      crossing: form.crossing || null,
      hasStairs: fromTri(form.hasStairs as TriBool),
      hasRamp: fromTri(form.hasRamp as TriBool),
      curbRamp: fromTri(form.curbRamp as TriBool),
      measuredAt: form.measuredAt || null,
      reliability: Number(form.reliability),
      verified: !!form.verified,
    };
    const r = await fetch(`/api/segments/${editing.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json();
    setMsg(r.ok ? "Kaydedildi. Rota grafı güncellendi." : d.error);
    if (r.ok) onSaved();
  }

  const f = (k: string) => ({ value: form[k] ?? "", onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value }) });

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
      <section className="card p-4">
        <div className="mb-3 flex flex-wrap gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-slate-400" aria-hidden />
            <label htmlFor="seg-q" className="sr-only">Segment ara</label>
            <input id="seg-q" className="input pl-10" placeholder="Sokak adı veya kimlik ara" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <label htmlFor="seg-st" className="sr-only">Durum filtresi</label>
          <select id="seg-st" className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value as SegmentStatus | "all")}>
            <option value="all">Tüm durumlar</option>
            {(Object.keys(STATUS_LABELS) as SegmentStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </div>
        <p className="mb-2 text-xs text-slate-500">Durumlar varsayılan (manuel tekerlekli sandalye) profiline göredir. {list.length} segment gösteriliyor.</p>
        <div className="max-h-[560px] overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-white text-slate-600">
              <tr><th className="py-2">Segment</th><th>Durum</th><th>Puan</th><th>Eğim</th><th>Genişlik</th><th>Zemin</th><th>Uzunluk</th></tr>
            </thead>
            <tbody className="divide-y">
              {list.map((s) => (
                <tr key={s.id} className={`cursor-pointer hover:bg-slate-50 ${editing?.id === s.id ? "bg-teal-50" : ""}`} onClick={() => edit(s)}>
                  <td className="py-2"><button className="text-left font-semibold underline-offset-2 hover:underline">{s.name ?? s.id}</button>{s.verified && <span className="chip ml-1 bg-teal-100 text-teal-800">✓</span>}</td>
                  <td><span className="inline-block h-3 w-3 rounded-full align-middle" style={{ background: STATUS_COLORS[s.status] }} aria-label={STATUS_LABELS[s.status]} /></td>
                  <td>{s.score ?? "?"}</td>
                  <td>{s.attrs.slope === null ? "—" : `%${s.attrs.slope}`}</td>
                  <td>{s.attrs.width === null ? "—" : `${s.attrs.width} m`}</td>
                  <td>{s.attrs.surface ? SURFACE_LABELS[s.attrs.surface] : "—"}</td>
                  <td>{fmtLen(s.length)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card h-fit p-4" aria-live="polite">
        {!editing ? (
          <p className="text-slate-600">Düzenlemek ve doğrulamak için listeden bir segment seçin.</p>
        ) : (
          <div className="space-y-3">
            <h2 className="text-lg font-bold">{editing.name ?? editing.id}</h2>
            <p className="text-xs text-slate-500">Boş bırakılan alanlar &quot;ölçülmedi&quot; olarak kaydedilir; asla 0 kabul edilmez.</p>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label" htmlFor="e-slope">Eğim (%)</label><input id="e-slope" type="number" step="0.1" className="input" {...f("slope")} /></div>
              <div><label className="label" htmlFor="e-width">Genişlik (m)</label><input id="e-width" type="number" step="0.01" className="input" {...f("width")} /></div>
              <div><label className="label" htmlFor="e-surf">Zemin</label>
                <select id="e-surf" className="input" {...f("surface")}><option value="">Ölçülmedi</option>{Object.entries(SURFACE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              <div><label className="label" htmlFor="e-cross">Yaya geçidi</label>
                <select id="e-cross" className="input" {...f("crossing")}><option value="">Bilinmiyor</option><option value="none">Yok</option><option value="marked">İşaretli</option><option value="signals">Işıklı</option><option value="unmarked">İşaretsiz</option></select></div>
              {(["hasStairs", "hasRamp", "curbRamp"] as const).map((k) => (
                <div key={k}><label className="label" htmlFor={`e-${k}`}>{{ hasStairs: "Merdiven", hasRamp: "Rampa", curbRamp: "Bordür rampası" }[k]}</label>
                  <select id={`e-${k}`} className="input" {...f(k)}><option value="">Bilinmiyor</option><option value="true">Var</option><option value="false">Yok</option></select></div>
              ))}
              <div><label className="label" htmlFor="e-date">Ölçüm tarihi</label><input id="e-date" type="date" className="input" {...f("measuredAt")} /></div>
              <div><label className="label" htmlFor="e-rel">Güvenilirlik (0–1)</label><input id="e-rel" type="number" min={0} max={1} step={0.05} className="input" {...f("reliability")} /></div>
            </div>
            <label className="flex min-h-[44px] items-center gap-2 font-semibold">
              <input type="checkbox" className="h-5 w-5 accent-teal-600" checked={!!form.verified} onChange={(e) => setForm({ ...form, verified: e.target.checked ? "1" : "" })} />
              Saha kontrolüyle doğrulandı
            </label>
            <button className="btn-primary w-full" onClick={save}><Save className="h-5 w-5" aria-hidden /> Kaydet</button>
            {msg && <p role="status" className="rounded-lg bg-slate-100 p-2 text-sm">{msg}</p>}
          </div>
        )}
      </section>
    </div>
  );
}
