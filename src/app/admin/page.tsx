"use client";
import { Database, FileWarning, LayoutDashboard, Route, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ImportTab } from "@/components/admin/ImportTab";
import { Overview, type Stats } from "@/components/admin/Overview";
import { ReportsTab } from "@/components/admin/ReportsTab";
import { SegmentsTab } from "@/components/admin/SegmentsTab";
import { UsersTab } from "@/components/admin/UsersTab";
import type { SegmentDTO } from "@/lib/api/serialize";
import { DEFAULT_PROFILE } from "@/lib/routing/profiles";

const TABS = [
  { key: "overview", label: "Genel bakış", icon: LayoutDashboard },
  { key: "reports", label: "Bildirimler", icon: FileWarning },
  { key: "segments", label: "Yol segmentleri", icon: Route },
  { key: "import", label: "Veri içe aktar", icon: Database },
  { key: "users", label: "Kullanıcılar", icon: Users },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [stats, setStats] = useState<Stats | null>(null);
  const [segments, setSegments] = useState<SegmentDTO[]>([]);

  const refresh = useCallback(async () => {
    const [s, n] = await Promise.all([
      fetch("/api/admin/stats").then((r) => r.json()),
      fetch("/api/network", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profile: DEFAULT_PROFILE, mode: "all", detail: true }) }).then((r) => r.json()),
    ]);
    setStats(s);
    setSegments(n.segments);
  }, []);
  useEffect(() => void refresh(), [refresh]);

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold">Yönetici paneli</h1>
          <p className="text-slate-600">Türkiye geneli · OSM önbelleği: <b>{stats ? `${stats.totals.tiles} karo` : "…"}</b>
            {stats?.totals.lastTileFetch && <> · son indirme {new Date(stats.totals.lastTileFetch).toLocaleString("tr-TR")}</>}
            {!!stats?.totals.demoKm && <span className="chip ml-2 bg-amber-100 text-amber-900">DEMO VERİSİ içerir (Yalova)</span>}</p>
        </div>
      </header>
      <nav className="flex flex-wrap gap-2" role="tablist" aria-label="Yönetici sekmeleri">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`btn text-sm ${tab === key ? "bg-teal-600 text-white" : "border border-slate-300 bg-white text-navy-800 hover:bg-slate-50"}`}>
            <Icon className="h-5 w-5" aria-hidden /> {label}
            {key === "reports" && !!stats?.totals.pendingReports && <span className="chip bg-amber-400 text-navy-950">{stats.totals.pendingReports}</span>}
          </button>
        ))}
      </nav>
      <div role="tabpanel">
        {tab === "overview" && (stats ? <Overview stats={stats} segments={segments} /> : <p>Yükleniyor…</p>)}
        {tab === "reports" && <ReportsTab onChange={refresh} />}
        {tab === "segments" && <SegmentsTab segments={segments} onSaved={refresh} />}
        {tab === "import" && <ImportTab onDone={refresh} />}
        {tab === "users" && <UsersTab />}
      </div>
    </div>
  );
}
