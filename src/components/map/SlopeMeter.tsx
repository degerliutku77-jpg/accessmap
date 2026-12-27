"use client";
import { ArrowLeft, Check, Crosshair, Loader2, Plus, Ruler, Smartphone, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { percentToDegrees, useInclinometer } from "@/lib/client/inclinometer";
import { announce } from "@/lib/client/voice";
import type { UserProfile } from "@/lib/routing/types";

const fmt = (v: number) => v.toLocaleString("tr-TR", { maximumFractionDigits: 1 });

/**
 * Telefonla eğim ölçme ekranı. Birden çok noktada ölçüm alınır, EN DİK değer kaydedilir
 * (rampada belirleyici olan en dik bölümdür). Kayıt "kullanıcı ölçümü" olarak düşük güvenle
 * (%60) yapılır; yönetici doğrulayınca saha verisi sayılır.
 */
export function SlopeMeter({ segment, profile, onClose, onSaved }: {
  segment: { id: string; name: string | null };
  profile: UserProfile;
  onClose: () => void;
  onSaved: (slope: number) => void;
}) {
  const inc = useInclinometer();
  const [readings, setReadings] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [width, setWidth] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void inc.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const maxSlope = readings.length ? Math.max(...readings) : null;
  const color = (v: number) => (v > profile.maxSlope ? "#dc2626" : v > profile.maxSlope * 0.8 ? "#ea580c" : "#16a34a");

  async function take() {
    setBusy(true);
    setMsg("Ölçülüyor… telefonu kıpırdatmayın");
    const r = await inc.measure();
    setBusy(false);
    if (r.ok) {
      setReadings((x) => [...x, r.value]);
      setMsg(null);
      announce(`Eğim yüzde ${fmt(r.value)}.`, r.value > profile.maxSlope ? "warning" : "success");
    } else {
      setMsg(r.reason);
      announce(r.reason, "warning");
    }
  }

  function addManual() {
    const v = Number(manual.replace(",", "."));
    if (!Number.isFinite(v) || v < 0 || v > 50) return setMsg("Eğim 0 ile 50 arasında bir yüzde olmalı.");
    setReadings((x) => [...x, Math.round(v * 10) / 10]);
    setManual("");
    setMsg(null);
  }

  async function save() {
    if (maxSlope === null) return;
    const w = width.trim() ? Number(width.replace(",", ".")) : null;
    if (w !== null && (!Number.isFinite(w) || w < 0.3 || w > 20)) return setMsg("Genişlik 0,3 ile 20 metre arasında olmalı.");
    setSaving(true);
    try {
      const res = await fetch(`/api/segments/${encodeURIComponent(segment.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ by: "user", slope: maxSlope, ...(w !== null ? { width: w } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Kaydedilemedi");
      announce(`Teşekkürler! Eğim yüzde ${fmt(maxSlope)} olarak kaydedildi.`, "success", "Ölçüm kaydedildi");
      onSaved(maxSlope);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  // Su terazisi kabarcığı: yatay sapma vektörü (en fazla %15'te kenara dayanır)
  const g = inc.g;
  const bubble = g ? { x: Math.max(-1, Math.min(1, -(g.x - inc.bias.x) / Math.abs(g.z || 1) / 0.15)), y: Math.max(-1, Math.min(1, (g.y - inc.bias.y) / Math.abs(g.z || 1) / 0.15)) } : { x: 0, y: 0 };
  const sensor = inc.state === "active";

  return (
    <section aria-labelledby="slope-title" className="animate-slide-up space-y-4 pb-2">
      <div className="flex items-center gap-2">
        <button className="btn-icon h-10 w-10 hover:bg-slate-100" onClick={onClose} aria-label="Geri"><ArrowLeft className="h-5 w-5" /></button>
        <div className="min-w-0">
          <p className="eyebrow">Telefonla eğim ölçme</p>
          <h2 id="slope-title" className="truncate text-lg font-bold text-navy-900">{segment.name ?? "İsimsiz yol"}</h2>
        </div>
      </div>

      {sensor ? (
        <div className="card flex items-center gap-4 p-4">
          <div className="relative h-28 w-28 shrink-0 rounded-full border-4 border-slate-200 bg-slate-50" aria-hidden>
            <div className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-slate-300" />
            <div className="absolute h-7 w-7 rounded-full shadow-md transition-[left,top] duration-100"
              style={{ left: `calc(50% + ${bubble.x * 42}px - 14px)`, top: `calc(50% + ${bubble.y * 42}px - 14px)`, background: inc.live !== null ? color(inc.live) : "#64748b" }} />
          </div>
          <div aria-live="off">
            <p className="text-xs font-semibold text-slate-500">Anlık eğim</p>
            <p className="text-4xl font-extrabold tracking-tight" style={{ color: inc.live !== null ? color(inc.live) : undefined }}>
              %{inc.live !== null && Number.isFinite(inc.live) ? fmt(inc.live) : "–"}
            </p>
            <p className="text-xs text-slate-500">{inc.live !== null && Number.isFinite(inc.live) ? `${fmt(percentToDegrees(inc.live))}° · sınırınız %${profile.maxSlope}` : "Sensör bekleniyor"}</p>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-950">
          {inc.state === "idle" ? (
            <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Sensör hazırlanıyor…</span>
          ) : inc.state === "needs-permission" || inc.state === "denied" ? (
            <>
              <p className="font-semibold">Hareket sensörü izni gerekiyor.</p>
              <button className="btn-primary mt-2 w-full" onClick={() => void inc.start()}><Smartphone className="h-5 w-5" aria-hidden /> Sensör iznini ver</button>
            </>
          ) : (
            <p><b>Bu cihazda eğim sensörü yok</b> (ör. bilgisayar). Eğimi bir su terazisi uygulamasıyla ölçüp aşağıya yazabilirsiniz.</p>
          )}
        </div>
      )}

      {sensor && (
        <>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
            <li>Telefonu <b>ekranı yukarı bakacak</b> şekilde rampanın / kaldırımın üzerine koyun.</li>
            <li>Elinizi çekin ve <b>Ölç</b>'e basın; 2,5 saniye kıpırdatmayın.</li>
            <li>Farklı noktalarda tekrarlayın: <b>en dik ölçüm</b> kaydedilir.</li>
          </ol>
          <div className="grid grid-cols-3 gap-2">
            <button className="btn-primary col-span-2 !min-h-[56px] text-base" onClick={take} disabled={busy}>
              {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Ruler className="h-5 w-5" aria-hidden />} {busy ? "Ölçülüyor…" : "Ölç"}
            </button>
            <button className="btn-ghost !min-h-[56px] text-xs" onClick={() => { if (inc.calibrate()) announce("Sıfırlandı. Telefon düz zeminde kabul edildi.", "success"); }} title="Telefonu masa gibi düz bir yüzeye koyup basın">
              <Crosshair className="h-4 w-4" aria-hidden /> Düzde sıfırla
            </button>
          </div>
        </>
      )}

      <div className="flex gap-2">
        <label htmlFor="manual-slope" className="sr-only">Eğimi elle gir (%)</label>
        <input id="manual-slope" inputMode="decimal" placeholder="Elle eğim gir (%)" value={manual} onChange={(e) => setManual(e.target.value)}
          className="h-12 min-w-0 flex-1 rounded-xl border border-slate-300 px-3 text-[15px]" />
        <button className="btn-ghost h-12 shrink-0 px-4" onClick={addManual} aria-label="Elle girilen eğimi ekle"><Plus className="h-5 w-5" aria-hidden /> Ekle</button>
      </div>

      {msg && <p role="alert" className="rounded-xl bg-orange-50 p-3 text-sm font-semibold text-orange-900">{msg}</p>}

      {readings.length > 0 && (
        <div className="card p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold">Ölçümler ({readings.length})</h3>
            <button className="btn-icon h-9 w-9 text-slate-500 hover:bg-slate-100" onClick={() => setReadings([])} aria-label="Ölçümleri temizle"><Trash2 className="h-4 w-4" /></button>
          </div>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {readings.map((r, i) => (
              <li key={i} className="chip text-white" style={{ background: color(r) }}>%{fmt(r)}{r === maxSlope && readings.length > 1 ? " · en dik" : ""}</li>
            ))}
          </ul>
          <label htmlFor="width" className="mt-3 block text-xs font-semibold text-slate-700">Kaldırım genişliği (isteğe bağlı, metre)</label>
          <input id="width" inputMode="decimal" placeholder="ör. 1,2" value={width} onChange={(e) => setWidth(e.target.value)}
            className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-[15px]" />
          <button className="btn-primary mt-3 w-full !min-h-[52px]" onClick={save} disabled={saving}>
            {saving ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Check className="h-5 w-5" aria-hidden />} {`%${fmt(maxSlope!)} eğimi kaydet`}
          </button>
          <p className="mt-2 text-xs text-slate-500">Kullanıcı ölçümü olarak kaydedilir (veri güveni %60). Yönetici doğrulayınca saha verisi sayılır. Doğrulanmış yollar yalnızca yönetici tarafından değiştirilebilir.</p>
        </div>
      )}
    </section>
  );
}
