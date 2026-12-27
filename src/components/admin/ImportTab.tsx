"use client";
import { Download, RefreshCw, Upload } from "lucide-react";
import { tr } from "@/lib/i18n";
import { useState } from "react";

/** CSV / GeoJSON saha verisi içe aktarma + demo verisine sıfırlama */
export function ImportTab({ onDone }: { onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState("field");
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string; details?: string[] } | null>(null);

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    if (replace && !confirm(tr("Seçilen kaynaktaki mevcut segmentler silinip bu dosyayla değiştirilecek. Emin misiniz?"))) return;
    setBusy(true);
    const fd = new FormData();
    fd.set("file", file);
    fd.set("source", source);
    fd.set("replace", replace ? "1" : "0");
    const r = await fetch("/api/admin/import", { method: "POST", body: fd });
    const d = await r.json();
    setBusy(false);
    setResult(r.ok ? { ok: true, text: `${d.created} segment içe aktarıldı${d.skipped ? `, ${d.skipped} satır atlandı` : ""}.`, details: d.errors } : { ok: false, text: d.error, details: d.details });
    if (r.ok) onDone();
  }

  async function resetDemo(clearOsm: boolean) {
    const msg = clearOsm
      ? "Saha verisi, bildirimler VE indirilmiş OSM önbelleği silinecek; demo verisi yeniden yüklenecek. Emin misiniz?"
      : "Saha verisi ve bildirimler silinip demo verisi yeniden yüklenecek (OSM önbelleği korunur). Emin misiniz?";
    if (!confirm(tr(msg))) return;
    await fetch("/api/admin/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clearOsm }) });
    setResult({ ok: true, text: clearOsm ? "Tüm veri sıfırlandı, demo yeniden yüklendi." : "Demo verisi yeniden yüklendi, OSM önbelleği korundu." });
    onDone();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <form onSubmit={upload} className="card space-y-4 p-5">
        <h2 className="text-xl font-bold">Saha verisi içe aktar</h2>
        <p className="text-sm text-slate-600">CSV veya GeoJSON (LineString) dosyası yükleyin. Uç noktalar 3 m içindeki düğümlere otomatik bağlanır; saha ölçümleri Türkiye haritasında OSM verisiyle birlikte kullanılır.</p>
        <div>
          <label className="label" htmlFor="imp-file">Dosya (.csv, .geojson, .json)</label>
          <input id="imp-file" type="file" accept=".csv,.geojson,.json" className="input py-2" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
        <div>
          <label className="label" htmlFor="imp-src">Veri kaynağı</label>
          <select id="imp-src" className="input" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="field">Saha ölçümü (güvenilirlik 0.9)</option>
            <option value="osm">OpenStreetMap (güvenilirlik 0.5)</option>
          </select>
        </div>
        <label className="flex min-h-[44px] items-center gap-2">
          <input type="checkbox" className="h-5 w-5 accent-teal-600" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
          Bu kaynaktaki mevcut segmentleri değiştir
        </label>
        <button className="btn-primary w-full" disabled={!file || busy}><Upload className="h-5 w-5" aria-hidden /> {busy ? "Yükleniyor…" : "İçe aktar"}</button>
        {result && (
          <div role="status" className={`rounded-lg p-3 text-sm ${result.ok ? "bg-teal-50 text-teal-900" : "bg-red-50 text-red-900"}`}>
            <p className="font-semibold">{result.text}</p>
            {!!result.details?.length && <ul className="mt-1 list-inside list-disc text-xs">{result.details.map((d) => <li key={d}>{d}</li>)}</ul>}
          </div>
        )}
      </form>

      <section className="card space-y-4 p-5">
        <h2 className="text-xl font-bold">Dosya formatı</h2>
        <p className="text-sm">CSV sütunları (başlık satırı zorunlu):</p>
        <code className="block overflow-x-auto rounded-lg bg-navy-950 p-3 text-xs text-teal-300">
          from_lat, from_lng, to_lat, to_lng, name, slope, width, surface, has_stairs, has_ramp, crossing, curb_ramp, measured_at, reliability
        </code>
        <ul className="list-inside list-disc space-y-1 text-sm">
          <li><b>Boş hücre = ölçülmedi.</b> Sistem bilinmeyen değeri asla 0 veya &quot;uygun&quot; kabul etmez.</li>
          <li>surface: asphalt, concrete, paving_stones, sett, gravel, dirt, damaged</li>
          <li>crossing: none, marked, signals, unmarked · evet/hayır, 1/0, true/false desteklenir</li>
          <li>GeoJSON: OSM etiketleri (incline, width, surface, highway=steps, kerb) otomatik yorumlanır.</li>
          <li>OpenStreetMap yol ağı Türkiye modunda görüntülenen bölge için <b>otomatik</b> indirilir; elle içe aktarmaya gerek yoktur.</li>
        </ul>
        <a href="/api/admin/template" className="btn-ghost w-full"><Download className="h-5 w-5" aria-hidden /> CSV şablonunu indir</a>
        <hr />
        <button className="btn-danger w-full" onClick={() => resetDemo(false)}><RefreshCw className="h-5 w-5" aria-hidden /> Demo verisine sıfırla (OSM önbelleği kalır)</button>
        <button className="btn-ghost w-full !text-red-700" onClick={() => resetDemo(true)}><RefreshCw className="h-5 w-5" aria-hidden /> OSM önbelleği dahil her şeyi sıfırla</button>
      </section>
    </div>
  );
}
