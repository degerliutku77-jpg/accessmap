"use client";
import { ArrowLeft, Ban, Camera, Car, Construction, DoorClosed, Footprints, HelpCircle, Send, TriangleAlert, Unplug, X } from "lucide-react";
import { useEffect, useState } from "react";
import { CATEGORY_LABELS } from "@/lib/data/reportOverlay";
import type { ReportCategory } from "@/lib/routing/types";

const ICONS: Record<ReportCategory, typeof Ban> = {
  no_curb_ramp: Ban,
  broken_sidewalk: TriangleAlert,
  stairs: Footprints,
  sidewalk_occupation: Car,
  road_work: Construction,
  elevator_failure: Unplug,
  inaccessible_entrance: DoorClosed,
  other: HelpCircle,
};

/** Erişilebilirlik sorunu bildirme formu (8 kategori, isteğe bağlı fotoğraf) */
export function ReportForm({
  point,
  mode,
  onCancel,
  onSubmitted,
}: {
  point: { lat: number; lng: number } | null;
  mode: string;
  onCancel: () => void;
  onSubmitted: (msg: string) => void;
}) {
  const [category, setCategory] = useState<ReportCategory>("broken_sidewalk");
  const [description, setDescription] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!photo) return setPreview(null);
    const u = URL.createObjectURL(photo);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [photo]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!point) return setError("Önce haritada sorunun yerine dokunun.");
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.set("category", category);
    fd.set("description", description);
    fd.set("lat", String(point.lat));
    fd.set("lng", String(point.lng));
    fd.set("mode", mode);
    if (photo) fd.set("photo", photo);
    try {
      const res = await fetch("/api/reports", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) return setError(data.error ?? "Gönderilemedi");
      onSubmitted(
        data.segmentId
          ? "Bildiriminiz alındı. Yönetici onayına kadar yol 'doğrulanmamış engel' olarak işaretlendi."
          : "Bildiriminiz alındı. 40 m içinde yol bulunamadı; yönetici inceleyecek.",
      );
    } catch {
      setError("Bağlantı hatası, tekrar deneyin.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="animate-slide-up space-y-4 pb-2" aria-labelledby="report-title">
      <button type="button" className="flex items-center gap-1.5 text-sm font-semibold text-teal-700" onClick={onCancel}>
        <ArrowLeft className="h-4 w-4" aria-hidden /> Vazgeç
      </button>
      <div>
        <h2 id="report-title" className="text-xl font-bold text-navy-900">Engel bildir</h2>
        <p className={`mt-1 rounded-xl p-2.5 text-sm ${point ? "bg-slate-50 text-slate-600" : "animate-pulse bg-amber-50 font-semibold text-amber-900"}`} aria-live="polite">
          {point ? <>Konum: {point.lat.toFixed(5)}, {point.lng.toFixed(5)} <span className="text-slate-400">· değiştirmek için haritaya dokunun</span></> : "Haritada sorunun olduğu noktaya dokunun"}
        </p>
      </div>

      <fieldset>
        <legend className="label">Ne tür bir sorun?</legend>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(CATEGORY_LABELS) as ReportCategory[]).map((k) => {
            const Icon = ICONS[k];
            const on = category === k;
            return (
              <label key={k} className={`flex min-h-[52px] cursor-pointer items-center gap-2 rounded-xl border-2 p-2.5 text-sm font-semibold transition-all ${on ? "border-amber-500 bg-amber-50 text-amber-950" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`}>
                <input type="radio" name="category" value={k} checked={on} onChange={() => setCategory(k)} className="sr-only" />
                <Icon className={`h-5 w-5 shrink-0 ${on ? "text-amber-600" : "text-slate-400"}`} aria-hidden />
                <span className="leading-tight">{CATEGORY_LABELS[k]}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div>
        <label htmlFor="desc" className="label">Açıklama <span className="font-normal text-slate-400">(isteğe bağlı)</span></label>
        <textarea id="desc" className="input min-h-[84px] py-3" maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Örn. Kaldırımın yarısı inşaat malzemesiyle kapalı" />
      </div>

      <div>
        <span className="label">Fotoğraf <span className="font-normal text-slate-400">(isteğe bağlı, en fazla 5 MB)</span></span>
        {preview ? (
          <div className="relative overflow-hidden rounded-xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Seçilen fotoğraf önizlemesi" className="h-40 w-full object-cover" />
            <button type="button" onClick={() => setPhoto(null)} className="btn-icon absolute right-2 top-2 h-10 w-10 bg-white/90 text-navy-900" aria-label="Fotoğrafı kaldır"><X className="h-5 w-5" /></button>
          </div>
        ) : (
          <label className="flex min-h-[64px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 text-sm font-semibold text-slate-600 hover:border-teal-400 hover:text-teal-700">
            <Camera className="h-5 w-5" aria-hidden /> Fotoğraf çek / seç
            <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          </label>
        )}
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800">{error}</p>}
      <button className="btn-primary w-full" disabled={busy || !point}>
        <Send className="h-5 w-5" aria-hidden />{busy ? "Gönderiliyor…" : "Bildirimi gönder"}
      </button>
      <p className="text-xs text-slate-500">Bildirimler yönetici onayından sonra doğrulanmış veri olur. Onaysız bir bildirim rotayı kapatmaz, yalnızca uyarı olarak gösterilir.</p>
    </form>
  );
}
