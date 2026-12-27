"use client";
import dynamic from "next/dynamic";
import { CheckCircle2, Clock, FileWarning, HelpCircle, Ruler, Users } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { SegmentDTO } from "@/lib/api/serialize";
import { STATUS_COLORS, pct } from "@/lib/client/ui";

const HeatMap = dynamic(() => import("./HeatMap"), { ssr: false, loading: () => <div className="h-full animate-pulse rounded-xl bg-slate-200" /> });

export interface Stats {
  totals: { lengthKm: number; osmKm: number; demoKm: number; fieldKm: number; tiles: number; lastTileFetch: string | null; segments: number; verifiedSegments: number; fullyMeasured: number; unknownSegments: number; reports: number; pendingReports: number; users: number };
  fieldCoverage: { field: string; label: string; known: number }[];
  statusByProfile: { profile: string; green: number; orange: number; red: number; gray: number }[];
  sources: { name: string; km: number }[];
  reportsByStatus: Record<string, number>;
  reportsByCategory: { name: string; count: number }[];
  hotspots: { lat: number; lng: number; count: number; area: string; rank: number }[];
  reportTimeline: { date: string; count: number }[];
  heat: { lat: number; lng: number; w: number }[];
}

const SRC_LABEL: Record<string, string> = { demo: "Demo", field: "Saha ölçümü", osm: "OpenStreetMap", verified_report: "Doğrulanmış rapor", user_report: "Kullanıcı raporu" };
const SRC_COLOR = ["#f59e0b", "#0d9488", "#284a85", "#15803d", "#6b7280"];

function Kpi({ icon: Icon, label, value, sub, tone = "navy" }: { icon: typeof Ruler; label: string; value: string; sub?: string; tone?: "navy" | "teal" | "amber" | "gray" }) {
  const tones = { navy: "bg-navy-800 text-white", teal: "bg-teal-600 text-white", amber: "bg-amber-500 text-navy-950", gray: "bg-slate-500 text-white" };
  return (
    <div className="card flex items-center gap-3 p-4">
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${tones[tone]}`}><Icon className="h-6 w-6" aria-hidden /></span>
      <div>
        <div className="text-sm text-slate-600">{label}</div>
        <div className="text-2xl font-extrabold">{value}</div>
        {sub && <div className="text-xs text-slate-500">{sub}</div>}
      </div>
    </div>
  );
}

export function Overview({ stats, segments }: { stats: Stats; segments: SegmentDTO[] }) {
  const t = stats.totals;
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <Kpi icon={Ruler} label="Veritabanındaki yol" value={`${t.lengthKm.toFixed(1)} km`} sub={`OSM ${t.osmKm.toFixed(1)} · saha ${t.fieldKm.toFixed(1)} · demo ${t.demoKm.toFixed(1)} km`} />
        <Kpi icon={CheckCircle2} label="Yönetici doğrulamalı" value={String(t.verifiedSegments)} sub={`${pct(t.verifiedSegments / (t.segments || 1))} segment`} tone="teal" />
        <Kpi icon={CheckCircle2} label="Kritik verisi tam" value={String(t.fullyMeasured)} sub="eğim + genişlik + merdiven" tone="teal" />
        <Kpi icon={HelpCircle} label="Hiç ölçülmemiş" value={String(t.unknownSegments)} sub="tüm kritik alanlar boş" tone="gray" />
        <Kpi icon={FileWarning} label="Engel bildirimi" value={String(t.reports)} sub={`${t.pendingReports} onay bekliyor`} tone="amber" />
        <Kpi icon={Users} label="Kullanıcı" value={String(t.users)} sub={`OSM önbelleği: ${t.tiles} karo`} />
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <section className="card p-4 xl:col-span-2">
          <h2 className="mb-2 font-bold">Erişilebilirlik yoğunluk haritası <span className="text-sm font-normal text-slate-600">(kırmızı halkalar: bildirim yoğunluğu)</span></h2>
          <div className="h-80"><HeatMap heat={stats.heat} hotspots={stats.hotspots} segments={segments} /></div>
        </section>
        <section className="card p-4">
          <h2 className="mb-2 font-bold">En fazla engel bildirilen bölgeler</h2>
          {stats.hotspots.length === 0 ? (
            <p className="text-sm text-slate-600">Henüz bildirim yok. Haritadan &quot;Engel bildir&quot; ile ekleyebilirsiniz.</p>
          ) : (
            <ol className="space-y-2">
              {stats.hotspots.map((h) => (
                <li key={h.rank} className="flex items-center justify-between rounded-lg bg-slate-50 p-2 text-sm">
                  <span><b>#{h.rank}</b> {h.area}</span>
                  <span className="chip bg-red-100 text-red-800">{h.count} bildirim</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-4">
          <h2 className="mb-2 font-bold">Profile göre yol durumu (km)</h2>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={stats.statusByProfile} layout="vertical" margin={{ left: 40 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis type="category" dataKey="profile" width={150} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => `${Number(v).toFixed(2)} km`} />
                <Legend />
                <Bar dataKey="green" name="Uygun" stackId="a" fill={STATUS_COLORS.green} />
                <Bar dataKey="orange" name="Koşullu" stackId="a" fill={STATUS_COLORS.orange} />
                <Bar dataKey="red" name="Uygun değil" stackId="a" fill={STATUS_COLORS.red} />
                <Bar dataKey="gray" name="Veri yok" stackId="a" fill={STATUS_COLORS.gray} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card p-4">
          <h2 className="mb-2 font-bold">Alan bazında veri kapsamı</h2>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={stats.fieldCoverage.map((f) => ({ ...f, known: +(f.known * 100).toFixed(1) }))}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} unit="%" />
                <Tooltip formatter={(v) => `%${v}`} />
                <Bar dataKey="known" name="Ölçülmüş segment oranı" fill="#0d9488" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card p-4">
          <h2 className="mb-2 font-bold">Veri kaynakları (km)</h2>
          <div className="h-64">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={stats.sources.map((s) => ({ name: SRC_LABEL[s.name] ?? s.name, value: +s.km.toFixed(2) }))} dataKey="value" nameKey="name" outerRadius={90} label>
                  {stats.sources.map((_, i) => <Cell key={i} fill={SRC_COLOR[i % SRC_COLOR.length]} />)}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card p-4">
          <h2 className="mb-2 flex items-center gap-2 font-bold"><Clock className="h-5 w-5" aria-hidden /> Son 30 gün bildirimler</h2>
          <div className="h-64">
            <ResponsiveContainer>
              <AreaChart data={stats.reportTimeline}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} interval={4} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Area type="monotone" dataKey="count" name="Bildirim" stroke="#0d9488" fill="#5eead4" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
