"use client";
import { FlaskConical, Loader2, Play } from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useProfile } from "@/lib/client/profile";
import type { BenchmarkResult } from "@/lib/routing/benchmark";
import { fmtLen, pct } from "@/lib/client/ui";

const SHORT: Record<string, string> = {
  "Klasik Dijkstra (yalnız mesafe)": "Dijkstra (mesafe)",
  "Dijkstra (erişilebilirlik maliyeti)": "Dijkstra (erişim)",
  "A* (erişilebilirlik maliyeti)": "A* (erişim)",
  "AAR (Adaptive Accessibility Routing)": "AAR",
};
const COLORS = ["#7c3aed", "#284a85", "#0d9488", "#ea580c"];

export default function BenchmarkPage() {
  const { profile } = useProfile();
  const [pairs, setPairs] = useState(60);
  const [seed, setSeed] = useState(42);
  const [res, setRes] = useState<BenchmarkResult | null>(null);
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    const r = await fetch("/api/benchmark", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profile, pairs, seed }) });
    setRes(await r.json());
    setBusy(false);
  }

  const chart = res?.rows.map((r) => ({
    name: SHORT[r.algorithm] ?? r.algorithm,
    "Uygunsuz rota oranı": +(r.unsafeRouteRate * 100).toFixed(1),
    "Bilinmeyen oranı": +(r.avgUnknownRatio * 100).toFixed(1),
    "Kriter karşılama": +(r.avgCriteriaRate * 100).toFixed(1),
    "Ort. uzunluk (m)": Math.round(r.avgLength),
    "Genişletilen düğüm": Math.round(r.avgExpanded),
    "Süre (ms)": +r.avgTimeMs.toFixed(2),
  }));

  // Veriye dayalı, abartısız gözlemler
  const obs: string[] = [];
  if (res) {
    const [classic, dAcc, aAcc, aar] = res.rows;
    if (classic && aar) {
      obs.push(`Klasik Dijkstra rotalarının ${pct(classic.unsafeRouteRate)} kadarı en az bir kriter dışı segment içerdi; AAR için bu oran ${pct(aar.unsafeRouteRate)}.`);
      const dl = (aar.avgLength / classic.avgLength - 1) * 100;
      obs.push(`Bunun bedeli: AAR rotaları ortalama %${dl.toFixed(1)} daha uzun.`);
      obs.push(`Ortalama bilinmeyen segment oranı: Dijkstra (mesafe) ${pct(classic.avgUnknownRatio)}, A* (erişim) ${pct(aAcc.avgUnknownRatio)}, AAR ${pct(aar.avgUnknownRatio)}.`);
    }
    if (dAcc && aAcc) obs.push(`A*, aynı maliyet fonksiyonuyla Dijkstra'ya göre ortalama ${pct(1 - aAcc.avgExpanded / dAcc.avgExpanded)} daha az düğüm genişletti (aynı optimal maliyet, birim testlerle doğrulandı).`);
    if (res.comparablePairs < res.pairs) obs.push(`${res.pairs - res.comparablePairs} çiftte profil kriterlerine uygun rota bulunamadı; bu çiftler ortalamalara dahil edilmedi.`);
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 p-4 sm:p-6">
      <header>
        <h1 className="flex items-center gap-2 text-3xl font-extrabold"><FlaskConical className="h-8 w-8 text-teal-600" aria-hidden /> Algoritma karşılaştırma deneyi</h1>
        <p className="mt-1 max-w-3xl text-slate-600">
          Rastgele (tekrarlanabilir tohumla) seçilen başlangıç–varış çiftlerinde dört algoritma, aynı kullanıcı profiliyle aynı ölçütler üzerinden karşılaştırılır.
          Aktif profil: <b>{profile.name}</b>.
        </p>
      </header>

      <section className="card flex flex-wrap items-end gap-4 p-4">
        <div>
          <label htmlFor="pairs" className="label">Çift sayısı</label>
          <input id="pairs" type="number" min={5} max={200} className="input w-32" value={pairs} onChange={(e) => setPairs(Number(e.target.value))} />
        </div>
        <div>
          <label htmlFor="seed" className="label">Rastgelelik tohumu</label>
          <input id="seed" type="number" className="input w-32" value={seed} onChange={(e) => setSeed(Number(e.target.value))} />
        </div>
        <button className="btn-primary" onClick={run} disabled={busy}>
          {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Play className="h-5 w-5" aria-hidden />} Deneyi çalıştır
        </button>
      </section>

      {res && chart && (
        <>
          <section className="card overflow-x-auto p-4">
            <h2 className="mb-2 text-xl font-bold">Sonuç tablosu <span className="text-sm font-normal text-slate-600">({res.comparablePairs}/{res.pairs} karşılaştırılabilir çift)</span></h2>
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-slate-600">
                <tr><th className="py-2">Algoritma</th><th>Başarı</th><th>Ort. uzunluk</th><th>Ort. uygunsuz segment</th><th>Uygunsuz rota oranı</th><th>Bilinmeyen oranı</th><th>Kriter karşılama</th><th>Genişletilen düğüm</th><th>Süre</th></tr>
              </thead>
              <tbody className="divide-y">
                {res.rows.map((r) => (
                  <tr key={r.algorithm}>
                    <td className="py-2 font-semibold">{r.algorithm}</td>
                    <td>{pct(r.successRate)}</td>
                    <td>{fmtLen(r.avgLength)}</td>
                    <td>{r.avgUnsuitable.toFixed(2)}</td>
                    <td className={r.unsafeRouteRate > 0 ? "font-bold text-red-700" : "font-bold text-green-700"}>{pct(r.unsafeRouteRate)}</td>
                    <td>{pct(r.avgUnknownRatio)}</td>
                    <td>{pct(r.avgCriteriaRate)}</td>
                    <td>{Math.round(r.avgExpanded)}</td>
                    <td>{r.avgTimeMs.toFixed(2)} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-slate-500">
              Başarı: rota bulunan çift oranı. Klasik Dijkstra kısıt uygulamadığı için yol ağında bağlantı olan her çiftte rota bulur; ancak bu rota kullanıcı için uygun olmayabilir.
              AAR süresi, birden fazla A* çağrısını (adaptif döngü + alternatifler) içerir.
            </p>
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="card p-4">
              <h2 className="mb-2 font-bold">Güvenlik ve veri kalitesi (%)</h2>
              <div className="h-72">
                <ResponsiveContainer>
                  <BarChart data={chart}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} interval={0} />
                    <YAxis domain={[0, 100]} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="Uygunsuz rota oranı" fill="#dc2626" />
                    <Bar dataKey="Bilinmeyen oranı" fill="#6b7280" />
                    <Bar dataKey="Kriter karşılama" fill="#15803d" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
            <section className="card p-4">
              <h2 className="mb-2 font-bold">Maliyet: rota uzunluğu ve hesaplama</h2>
              <div className="h-72">
                <ResponsiveContainer>
                  <BarChart data={chart}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} interval={0} />
                    <YAxis yAxisId="l" />
                    <YAxis yAxisId="r" orientation="right" />
                    <Tooltip />
                    <Legend />
                    <Bar yAxisId="l" dataKey="Ort. uzunluk (m)" fill={COLORS[1]} />
                    <Bar yAxisId="r" dataKey="Genişletilen düğüm" fill={COLORS[2]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <section className="card p-4">
            <h2 className="mb-2 text-xl font-bold">Gözlemler (otomatik, veriye dayalı)</h2>
            <ul className="list-inside list-disc space-y-1">{obs.map((o) => <li key={o}>{o}</li>)}</ul>
            <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
              <b>Yorumlama uyarısı:</b> Bu sonuçlar mevcut veri kümesi (şu an temsili DEMO verisi) üzerinde elde edilmiştir. Bir algoritmanın genel olarak
              &quot;daha iyi&quot; olduğu sonucuna varmak için gerçek saha verisiyle ve farklı bölgelerde tekrarlanmalıdır. AAR, güvenlik ve veri kesinliği için
              rota uzunluğundan ödün verir; bu bir tasarım tercihidir, bedelsiz bir iyileştirme değildir.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
