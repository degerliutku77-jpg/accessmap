"use client";
/**
 * Ana harita ekranı – durum yönetimi ve veri akışı (mobil öncelikli).
 *
 *  Profil (localStorage) ──┐
 *  Görünüm (bbox, zoom) ───┴─> /api/network  (Türkiye: eksik OSM karoları indirilir)
 *  A/B noktaları ───────────> /api/route    (AAR + klasik Dijkstra)
 *
 * Yerleşim: tam ekran harita + üstte yüzen arama, altta sürüklenebilir panel
 * (masaüstünde sol yan panel), sağda yüzen eylem düğmeleri.
 */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Accessibility, AlertTriangle, ArrowUpDown, Crosshair, Ear, Eye, Flag, HandHelping, Layers as LayersIcon, Loader2,
  LocateFixed, MapPin, Navigation, Search, SlidersHorizontal, Volume2, VolumeX, X, ZoomIn, Zap,
} from "lucide-react";
import type { LiteSegmentDTO } from "@/lib/api/serialize";
import { useProfile } from "@/lib/client/profile";
import { PROFILE_SPEED_KMH, STATUS_COLORS, STATUS_LABELS } from "@/lib/client/ui";
import { announce, getA11y, setA11y, useA11y } from "@/lib/client/voice";
import { spokenDistance } from "@/lib/guidance";
import { A11yPanel } from "../a11y/A11yPanel";
import { Announcer } from "../a11y/Announcer";
import { NavBanner } from "./NavBanner";
import type { Report } from "@/lib/data/reportOverlay";
import { bboxSpan, MAX_VIEW_SPAN, TURKEY_CENTER, type BBox } from "@/lib/osm/tiles";
import { haversine } from "@/lib/routing/graph";
import { PRESET_PROFILES } from "@/lib/routing/profiles";
import type { MobilityType, SegmentStatus } from "@/lib/routing/types";
import { BottomSheet, type Snap } from "../ui/BottomSheet";
import { MenuDrawer, ModeSwitch, type DataMode } from "../ui/MenuDrawer";
import { LayerPanel } from "./LayerPanel";
import type { FlyTarget, Layers, POI } from "./MapView";
import { ReportForm } from "./ReportForm";
import { RoutePanel, type RouteResponse } from "./RoutePanel";
import { SearchBar, type Place } from "./SearchBar";
import { SegmentDetail } from "./SegmentDetail";
import { SlopeMeter } from "./SlopeMeter";

const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center bg-[#e8eef5]">
      <Loader2 className="h-8 w-8 animate-spin text-teal-500" aria-label="Harita yükleniyor" />
    </div>
  ),
});

type Pt = { lat: number; lng: number };
type NamedPt = Pt & { label: string };
type Pick = "start" | "end" | "report" | null;
type NetState = "idle" | "loading" | "tooLarge" | "outside" | "ready";

interface NetData {
  segments: LiteSegmentDTO[];
  pois: POI[];
  reports: Report[];
  warning: string | null;
  truncated: boolean;
}

const EMPTY: NetData = { segments: [], pois: [], reports: [], warning: null, truncated: false };
const MODE_KEY = "accessmap.mode.v1";
const DEMO_CENTER: [number, number] = [40.6555, 29.2769];

const QUICK_PLACES: (Pt & { name: string; sub: string })[] = [
  { name: "Yalova", sub: "Pilot bölge", lat: 40.6555, lng: 29.2769 },
  { name: "Kızılay", sub: "Ankara", lat: 39.9208, lng: 32.8541 },
  { name: "Kadıköy", sub: "İstanbul", lat: 40.9903, lng: 29.029 },
  { name: "Alsancak", sub: "İzmir", lat: 38.438, lng: 27.143 },
];

const PROFILE_ICONS: Record<MobilityType, typeof Accessibility> = { manual: Accessibility, powered: Zap, assisted: HandHelping, visual: Eye, hearing: Ear };
const PROFILE_SHORT: Record<MobilityType, string> = { manual: "Manuel", powered: "Akülü", assisted: "Yardımlı", visual: "Görme", hearing: "İşitme" };

function useIsDesktop() {
  const [d, setD] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1024px)");
    const upd = () => setD(m.matches);
    upd();
    m.addEventListener("change", upd);
    return () => m.removeEventListener("change", upd);
  }, []);
  return d;
}

function pad(b: BBox, f: number): BBox {
  const dl = (b.north - b.south) * f;
  const dg = (b.east - b.west) * f;
  return { south: b.south - dl, north: b.north + dl, west: b.west - dg, east: b.east + dg };
}
const contains = (o: BBox, i: BBox) => o.south <= i.south && o.west <= i.west && o.north >= i.north && o.east >= i.east;
const ptLabel = (p: Pt) => `${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}`;

export function MapApp() {
  const { profile, setProfile, loaded } = useProfile();
  const isDesktop = useIsDesktop();

  const [dataMode, setDataMode] = useState<DataMode>("osm");
  const [modeReady, setModeReady] = useState(false);
  const [net, setNet] = useState<NetData>(EMPTY);
  const [netState, setNetState] = useState<NetState>("idle");
  const [zoom, setZoom] = useState(6);
  const [fit, setFit] = useState<{ bounds: [[number, number], [number, number]]; key: number } | null>(null);
  const [fly, setFly] = useState<FlyTarget | null>(null);

  const [start, setStart] = useState<NamedPt | null>(null);
  const [end, setEnd] = useState<NamedPt | null>(null);
  const [pick, setPick] = useState<Pick>(null);
  const [route, setRoute] = useState<RouteResponse | null>(null);
  const [selected, setSelected] = useState(0);
  const [routing, setRouting] = useState(false);

  const [segId, setSegId] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportPt, setReportPt] = useState<Pt | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: "info" | "error" } | null>(null);
  const [userLoc, setUserLoc] = useState<(Pt & { accuracy: number }) | null>(null);
  const [locating, setLocating] = useState(false);
  const [layers, setLayers] = useState<Layers>({
    statuses: { green: true, orange: true, red: true, gray: true },
    pois: true,
    reports: true,
    alternatives: true,
    classic: false,
  });
  const [layersOpen, setLayersOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [a11yOpen, setA11yOpen] = useState(false);
  const [measureSeg, setMeasureSeg] = useState<{ id: string; name: string | null } | null>(null);
  useEffect(() => setMeasureSeg(null), [segId]);
  const [navActive, setNavActive] = useState(false);
  const a11y = useA11y();
  const lastFly = useRef<Pt | null>(null);
  const [snap, setSnap] = useState<Snap>("peek");
  const [sheetH, setSheetH] = useState(196);

  const view = useRef<{ bbox: BBox; zoom: number } | null>(null);
  const loadedBox = useRef<{ bbox: BBox; key: string } | null>(null);
  const netAbort = useRef<AbortController | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const profileKey = useMemo(() => JSON.stringify(profile), [profile]);

  // ---------- Kalıcı veri modu ----------
  useEffect(() => {
    try {
      const m = localStorage.getItem(MODE_KEY);
      if (m === "demo" || m === "osm") setDataMode(m);
    } catch {}
    setModeReady(true);
  }, []);

  const showToast = useCallback((text: string, tone: "info" | "error" = "info") => setToast({ text, tone }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.tone === "error" ? 9000 : 6000);
    return () => clearTimeout(t);
  }, [toast]);

  // ---------- Yol ağı yükleme ----------
  const loadNetwork = useCallback(
    async (force = false) => {
      if (!loaded || !modeReady) return;
      if (dataMode === "demo") {
        if (!force && loadedBox.current?.key === `demo|${profileKey}`) return;
        netAbort.current?.abort();
        const ac = new AbortController();
        netAbort.current = ac;
        setNetState("loading");
        try {
          const res = await fetch("/api/network", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profile, mode: "demo" }), signal: ac.signal });
          const d = await res.json();
          const first = loadedBox.current?.key.startsWith("demo|") !== true;
          loadedBox.current = { bbox: { south: -90, west: -180, north: 90, east: 180 }, key: `demo|${profileKey}` };
          setNet({ segments: d.segments, pois: d.pois, reports: d.reports, warning: null, truncated: false });
          setNetState("ready");
          if (first && d.bounds) setFit({ bounds: d.bounds, key: Date.now() });
        } catch (e) {
          if ((e as Error).name !== "AbortError") { setNetState("idle"); showToast("Demo verisi yüklenemedi.", "error"); }
        }
        return;
      }

      const v = view.current;
      if (!v) return;
      if (bboxSpan(v.bbox) > MAX_VIEW_SPAN) {
        netAbort.current?.abort();
        setNetState("tooLarge");
        return;
      }
      let want = pad(v.bbox, 0.2);
      if (bboxSpan(want) > MAX_VIEW_SPAN) want = v.bbox;
      const key = `osm|${profileKey}`;
      if (!force && loadedBox.current?.key === key && contains(loadedBox.current.bbox, v.bbox)) {
        setNetState("ready");
        return;
      }
      netAbort.current?.abort();
      const ac = new AbortController();
      netAbort.current = ac;
      setNetState("loading");
      try {
        const res = await fetch("/api/network", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profile, mode: "osm", bbox: want }), signal: ac.signal });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error ?? "Ağ yüklenemedi");
        if (d.tooLarge) return setNetState("tooLarge");
        if (d.outside) { setNet(EMPTY); return setNetState("outside"); }
        loadedBox.current = d.warning ? null : { bbox: want, key };
        setNet({ segments: d.segments, pois: d.pois, reports: d.reports, warning: d.warning, truncated: d.truncated });
        setNetState("ready");
      } catch (e) {
        if ((e as Error).name !== "AbortError") { setNetState("idle"); showToast((e as Error).message, "error"); }
      }
    },
    [loaded, modeReady, dataMode, profile, profileKey, showToast],
  );
  const loadRef = useRef(loadNetwork);
  loadRef.current = loadNetwork;

  useEffect(() => {
    loadNetwork();
  }, [loadNetwork]);

  const onViewChange = useCallback((bbox: BBox, z: number) => {
    view.current = { bbox, zoom: z };
    setZoom(z);
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => loadRef.current(), 450);
  }, []);

  // ---------- Rota ----------
  const computeRoute = useCallback(
    async (a: Pt, b: Pt) => {
      setRouting(true);
      setSegId(null);
      setSnap((s) => (s === "peek" ? "half" : s));
      try {
        const res = await fetch("/api/route", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ start: a, end: b, profile, mode: dataMode }) });
        const data = await res.json();
        if (!res.ok) {
          setRoute(null);
          announce(data.error ?? "Rota hesaplanamadı", "warning");
          return showToast(data.error ?? "Rota hesaplanamadı", "error");
        }
        setRoute(data);
        setSelected(0);
        setNavActive(false);
        const best = data.candidates?.[0];
        if (data.feasible && best) {
          const min = Math.max(1, Math.round((best.metrics.length / 1000 / PROFILE_SPEED_KMH[profile.mobility]) * 60));
          announce(
            `${spokenDistance(best.metrics.length)}, yaklaşık ${min} dakika.${data.warnings?.[0] ? ` ${data.warnings[0]}` : ""}`,
            best.metrics.unknownRatio > 0.2 ? "warning" : "success",
            "Rota hazır",
          );
        } else {
          announce(data.warnings?.[0] ?? "Profilinize uygun rota bulunamadı.", "warning", "Uygun rota bulunamadı");
        }
        // Rota için yeni karolar indirildiyse görünümdeki ağı tazele
        if (data.download?.fetchedTiles) loadRef.current(true);
      } catch {
        showToast("Sunucuya ulaşılamadı.", "error");
      } finally {
        setRouting(false);
      }
    },
    [profile, dataMode, showToast],
  );

  // Profil değişince rota otomatik yeniden hesaplanır
  const routeRef = useRef({ start, end, computeRoute });
  routeRef.current = { start, end, computeRoute };
  useEffect(() => {
    const r = routeRef.current;
    if (r.start && r.end && loaded) r.computeRoute(r.start, r.end);
  }, [profileKey, loaded]);

  const setPoint = (which: "start" | "end", p: NamedPt) => {
    const a = which === "start" ? p : start;
    const b = which === "end" ? p : end;
    if (which === "start") setStart(p);
    else setEnd(p);
    if (a && b) {
      setPick(null);
      computeRoute(a, b);
    } else {
      setPick(which === "start" ? "end" : "start");
    }
  };

  const onMapClick = (p: Pt) => {
    setLayersOpen(false);
    if (pick === "start" || pick === "end") setPoint(pick, { ...p, label: `Haritadan seçildi · ${ptLabel(p)}` });
    else if (pick === "report") {
      setReportPt(p);
      setSnap("full");
    }
  };

  const onSegmentClick = (id: string, ll: Pt) => {
    if (pick) return onMapClick(ll);
    setSegId(id);
    setReportOpen(false);
    setSnap((s) => (s === "peek" ? "half" : s));
  };

  /** Konumu bulur. asStart: başlangıç yapar; dest verilirse rotayı hemen hesaplar. */
  const locate = (asStart = false, dest?: NamedPt) => {
    if (!navigator.geolocation) return showToast("Tarayıcınız konum özelliğini desteklemiyor.", "error");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
        setUserLoc(p);
        if (dataMode === "demo" && haversine(p, { lat: DEMO_CENTER[0], lng: DEMO_CENTER[1] }) > 3000) {
          showToast("Konumunuz demo bölgesinin (Yalova) dışında. Gerçek veri için Türkiye moduna geçin.");
          if (dest) setPoint("end", dest);
          return;
        }
        setFly({ lat: p.lat, lng: p.lng, zoom: 17, key: Date.now() });
        const me = { lat: p.lat, lng: p.lng, label: "Konumunuz" };
        if (asStart && dest) {
          setStart(me);
          setEnd(dest);
          setPick(null);
          computeRoute(me, dest);
        } else if (asStart) setPoint("start", me);
      },
      () => {
        setLocating(false);
        showToast("Konum izni verilmedi veya konum alınamadı.", "error");
        if (dest) setPoint("end", dest); // konum yoksa başlangıç haritadan seçilir
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  };

  const reset = () => {
    setStart(null);
    setEnd(null);
    setRoute(null);
    setPick(null);
    setPlace(null);
  };

  const swap = () => {
    if (!start && !end) return;
    setStart(end);
    setEnd(start);
    if (start && end) computeRoute(end, start);
  };

  const changeMode = (m: DataMode) => {
    if (m === dataMode) return;
    try { localStorage.setItem(MODE_KEY, m); } catch {}
    reset();
    setSegId(null);
    setReportOpen(false);
    setNet(EMPTY);
    loadedBox.current = null;
    setDataMode(m);
    if (m === "osm" && view.current && bboxSpan(view.current.bbox) > MAX_VIEW_SPAN) setNetState("tooLarge");
  };

  const pickPlace = (p: Place) => {
    setPlace(p);
    setSegId(null);
    setReportOpen(false);
    const small = p.bounds && bboxSpan({ south: p.bounds[0][0], west: p.bounds[0][1], north: p.bounds[1][0], east: p.bounds[1][1] }) < 0.05;
    setFly(small ? { lat: p.lat, lng: p.lng, bounds: p.bounds!, key: Date.now() } : { lat: p.lat, lng: p.lng, zoom: 16, key: Date.now() });
    setSnap((s) => (s === "peek" ? "half" : s));
  };

  const openReport = () => {
    setReportOpen(true);
    setSegId(null);
    setReportPt(null);
    setPick("report");
    setSnap("peek");
    setLayersOpen(false);
  };
  const closeReport = () => {
    setReportOpen(false);
    setReportPt(null);
    setPick(null);
  };

  // Escape: açık katman panelini / nokta seçimini kapat
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setLayersOpen(false);
      setPick((p) => (p === "report" ? p : null));
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  const counts = useMemo(() => {
    const c: Record<SegmentStatus, number> = { green: 0, orange: 0, red: 0, gray: 0 };
    net.segments.forEach((s) => c[s.status]++);
    return c;
  }, [net.segments]);

  const presetKey = (Object.keys(PRESET_PROFILES) as MobilityType[]).find((k) => PRESET_PROFILES[k].name === profile.name);
  const bottomUi = isDesktop ? 36 : sheetH + 22;
  const initial = useMemo(
    () => (dataMode === "demo" ? { center: DEMO_CENTER, zoom: 16 } : { center: [TURKEY_CENTER.lat, TURKEY_CENTER.lng] as [number, number], zoom: 6 }),
    // Harita yalnızca ilk açılışta bu değeri kullanır
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [modeReady],
  );

  // ---------- Panel içeriği ----------
  const pickHint =
    pick === "start" ? "Haritada başlangıç noktasına dokunun" : pick === "end" ? "Haritada varış noktasına dokunun" : pick === "report" && !reportPt ? "Sorunun olduğu yere dokunun" : null;

  const pointRow = (which: "start" | "end") => {
    const p = which === "start" ? start : end;
    const active = pick === which;
    return (
      <div className={`flex items-center gap-1 rounded-xl border-2 transition-all ${active ? "border-teal-600 bg-teal-50/60" : "border-transparent bg-slate-50"}`}>
        <button
          className="flex min-h-[50px] min-w-0 flex-1 items-center gap-3 px-3 text-left"
          onClick={() => { setPick(active ? null : which); setReportOpen(false); if (!isDesktop && !active) setSnap("peek"); }}
          aria-pressed={active}
          aria-label={`${which === "start" ? "Başlangıç" : "Varış"} noktası: ${p?.label ?? "seçilmedi"}. Haritadan seçmek için dokunun.`}
        >
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold text-white ${which === "start" ? "bg-teal-600" : "bg-navy-900"}`}>{which === "start" ? "A" : "B"}</span>
          <span className="min-w-0">
            <span className="block text-[11px] font-bold uppercase tracking-wide text-slate-400">{which === "start" ? "Başlangıç" : "Varış"}</span>
            <span className={`block truncate text-sm font-semibold ${p ? "text-navy-900" : active ? "text-teal-700" : "text-slate-400"}`}>
              {p?.label ?? (active ? "Haritaya dokunun…" : "Seçmek için dokunun")}
            </span>
          </span>
        </button>
        {which === "start" && (
          p ? (
            <button className="btn-icon h-11 w-11 shrink-0 text-teal-600 hover:bg-white" onClick={() => locate(true)} aria-label="Konumumu başlangıç yap">
              {locating ? <Loader2 className="h-5 w-5 animate-spin" /> : <Crosshair className="h-5 w-5" />}
            </button>
          ) : (
            <button className="mr-1.5 flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-teal-600 px-3 text-[13px] font-bold text-white shadow-sm hover:bg-teal-700" onClick={() => locate(true)} aria-label="Konumumu başlangıç yap">
              {locating ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Crosshair className="h-4 w-4" aria-hidden />} Konumum
            </button>
          )
        )}
        {which === "end" && (
          <button className="btn-icon h-11 w-11 shrink-0 text-slate-500 hover:bg-white disabled:opacity-30" onClick={swap} disabled={!start && !end} aria-label="Başlangıç ve varışı yer değiştir">
            <ArrowUpDown className="h-5 w-5" />
          </button>
        )}
      </div>
    );
  };

  const planner = (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-navy-900">Rota planla</h2>
        {(start || end) && (
          <button className="flex min-h-[36px] items-center gap-1 rounded-full px-3 text-sm font-semibold text-slate-500 hover:bg-slate-100" onClick={reset}>
            <X className="h-4 w-4" aria-hidden /> Temizle
          </button>
        )}
      </div>
      {pointRow("start")}
      {pointRow("end")}
    </div>
  );

  function selectProfile(k: MobilityType) {
    setProfile(PRESET_PROFILES[k]);
    const s = getA11y();
    if (!s.touched) {
      if (k === "visual") setA11y({ voice: true }, false);
      if (k === "hearing") setA11y({ vibrate: true, voice: false }, false);
    }
    const extra = k === "visual" && getA11y().voice ? " Sesli rehber açık." : k === "hearing" ? " Uyarılar ekranda ve titreşimle verilir." : "";
    announce(`${PRESET_PROFILES[k].name} profili seçildi.${extra}`, "info");
  }

  const profileBar = (
    <div className="flex items-center gap-2">
      <div role="radiogroup" aria-label="Erişilebilirlik profili" className="grid flex-1 grid-cols-5 gap-1">
        {(Object.keys(PRESET_PROFILES) as MobilityType[]).map((k) => {
          const Icon = PROFILE_ICONS[k];
          const on = presetKey === k;
          return (
            <button
              key={k}
              role="radio"
              aria-checked={on}
              onClick={() => selectProfile(k)}
              className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11.5px] font-bold leading-tight transition-all ${on ? "bg-navy-900 text-white shadow-md" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
              title={PRESET_PROFILES[k].name}
              aria-label={PRESET_PROFILES[k].name}
            >
              <Icon className="h-[18px] w-[18px]" aria-hidden /> {PROFILE_SHORT[k]}
            </button>
          );
        })}
      </div>
      <Link href="/profile" className="btn-icon h-11 w-11 shrink-0 bg-slate-100 text-slate-600 hover:bg-slate-200" aria-label="Profil ayarlarını düzenle">
        <SlidersHorizontal className="h-5 w-5" />
      </Link>
    </div>
  );

  const welcome = (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <p className="eyebrow">Engelsiz Yaşam Haritası</p>
        <h3 className="mt-1 text-lg font-bold leading-snug text-navy-900">Size uygun güzergâhı planlayın</h3>
        <ol className="mt-3 space-y-2 text-sm text-slate-700">
          <li className="flex gap-2.5"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-navy-800">1</span>Profilini seç: eğim, genişlik ve merdiven sınırların ona göre.</li>
          <li className="flex gap-2.5"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-navy-800">2</span>Yer ara ya da A ve B noktalarını haritada seç.</li>
          <li className="flex gap-2.5"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-navy-800">3</span>Rota, bilinmeyen yolları da hesaba katarak önerilir ve nedeni açıklanır.</li>
        </ol>
      </div>

      {dataMode === "osm" && (
        <div>
          <p className="eyebrow mb-2">Hızlı başla</p>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
            {QUICK_PLACES.map((q) => (
              <button key={q.name} onClick={() => { setFly({ lat: q.lat, lng: q.lng, zoom: 16, key: Date.now() }); setSnap("peek"); }} className="shrink-0 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-left transition hover:border-teal-300 hover:bg-teal-50">
                <span className="block text-sm font-bold text-navy-900">{q.name}</span>
                <span className="block text-xs text-slate-500">{q.sub}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="eyebrow mb-2">Renkler ne anlatıyor?</p>
        <ul className="grid grid-cols-2 gap-2">
          {(Object.keys(STATUS_COLORS) as SegmentStatus[]).map((k) => (
            <li key={k} className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 text-xs font-medium text-slate-700">
              <svg width="22" height="8" aria-hidden className="shrink-0"><line x1="2" y1="4" x2="20" y2="4" stroke={STATUS_COLORS[k]} strokeWidth="5" strokeLinecap="round" strokeDasharray={k === "gray" ? "3 4" : undefined} /></svg>
              {STATUS_LABELS[k]}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          Gri = <b>ölçüm yok</b>. ACCESSMAP bilinmeyen bir yolu ne “uygun” ne “uygun değil” sayar; rotada bu belirsizliği ayrıca hesaba katar.
        </p>
      </div>

      {dataMode === "osm" ? (
        <p className="rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
          <b>Türkiye modu:</b> yol ağı OpenStreetMap’ten gelir. OSM’de eğim ve genişlik çoğu yerde girilmemiştir; bu yüzden birçok yol gri görünür. Saha ölçümleri ve onaylı bildirimler eklendikçe harita renklenir.
        </p>
      ) : (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
          <b>DEMO VERİSİ:</b> Yalova’daki bu yol ağı ve ölçümler algoritmayı göstermek için üretilmiş <u>temsili</u> verilerdir; gerçek ölçüm değildir.
        </p>
      )}
    </div>
  );

  const placeCard = place && (
    <div className="animate-slide-up rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-400 text-white"><MapPin className="h-5 w-5" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold text-navy-900">{place.name}</p>
          <p className="truncate text-xs text-slate-500">{place.detail}</p>
        </div>
        <button className="btn-icon h-9 w-9 text-slate-400 hover:bg-white" onClick={() => setPlace(null)} aria-label="Yer kartını kapat"><X className="h-4 w-4" /></button>
      </div>
      <div className="mt-3 flex gap-2">
        <button
          className="btn-primary flex-1 !min-h-[44px] text-sm"
          onClick={() => {
            const p = { lat: place.lat, lng: place.lng, label: place.name };
            setPlace(null);
            if (!start && userLoc) {
              const s = { lat: userLoc.lat, lng: userLoc.lng, label: "Konumunuz" };
              setStart(s);
              setEnd(p);
              setPick(null);
              computeRoute(s, p);
            } else if (!start) locate(true, p); // başlangıç yoksa şu anki konum başlangıç olur
            else setPoint("end", p);
          }}
        >
          <Navigation className="h-4 w-4" aria-hidden /> Buraya git
        </button>
        <button className="btn-ghost flex-1 !min-h-[44px] text-sm" onClick={() => { setPoint("start", { lat: place.lat, lng: place.lng, label: place.name }); setPlace(null); }}>
          Buradan başla
        </button>
      </div>
    </div>
  );

  let sheetBody: React.ReactNode;
  if (reportOpen) {
    sheetBody = <ReportForm point={reportPt} mode={dataMode} onCancel={closeReport} onSubmitted={(msg) => { showToast(msg); closeReport(); loadRef.current(true); if (start && end) computeRoute(start, end); }} />;
  } else if (segId) {
    sheetBody = measureSeg ? (
      <SlopeMeter
        segment={measureSeg}
        profile={profile}
        onClose={() => setMeasureSeg(null)}
        onSaved={() => {
          setMeasureSeg(null);
          const id = segId;
          setSegId(null);
          setTimeout(() => setSegId(id), 0); // detayı yeni veriyle yeniden yükle
          loadRef.current(true);
          if (start && end) computeRoute(start, end);
        }}
      />
    ) : (
      <SegmentDetail id={segId} profile={profile} onClose={() => setSegId(null)} onMeasure={(seg) => { setMeasureSeg(seg); setSnap("full"); }} onReport={(pt) => { setSegId(null); setReportOpen(true); setReportPt(pt); setPick("report"); }} />
    );
  } else {
    sheetBody = (
      <div className="space-y-4">
        {placeCard}
        {planner}
        {profileBar}
        {routing && (
          <div className="flex items-center gap-3 rounded-2xl bg-navy-900 p-4 text-white" role="status">
            <Loader2 className="h-6 w-6 animate-spin text-teal-300" aria-hidden />
            <div>
              <p className="font-bold">Erişilebilir rota hesaplanıyor…</p>
              <p className="text-xs text-slate-300">{dataMode === "osm" ? "Gerekirse bölgenin yol verisi OpenStreetMap’ten indiriliyor" : "AAR algoritması alternatifleri karşılaştırıyor"}</p>
            </div>
          </div>
        )}
        {route && !routing && <RoutePanel data={route} selected={selected} onSelect={setSelected} onStepClick={setSegId} mobility={profile.mobility} onNavigate={() => { setNavActive(true); setSnap("peek"); }} />}
        {!route && !routing && welcome}
      </div>
    );
  }

  // ---------- Durum çipi ----------
  let chip: React.ReactNode = null;
  if (dataMode === "osm") {
    if (netState === "loading") chip = <><Loader2 className="h-4 w-4 animate-spin text-teal-500" aria-hidden /> OSM yol verisi yükleniyor…</>;
    else if (netState === "tooLarge") chip = <><ZoomIn className="h-4 w-4 text-teal-600" aria-hidden /> Yol ağı için yakınlaştırın{zoom < 12 ? " veya yer arayın" : ""}</>;
    else if (netState === "outside") chip = <><AlertTriangle className="h-4 w-4 text-amber-500" aria-hidden /> Türkiye dışı – veri yok</>;
    else if (netState === "ready" && net.warning)
      chip = (
        <>
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" aria-hidden />
          {net.segments.length ? "OSM yanıt vermiyor, önbellekteki veri gösteriliyor" : "OSM sunucusu meşgul, bu bölge indirilemedi"}
          <button className="ml-1 rounded-lg bg-navy-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-navy-800" onClick={() => loadRef.current(true)}>Tekrar dene</button>
        </>
      );
    else if (netState === "ready" && net.truncated) chip = <><AlertTriangle className="h-4 w-4 text-amber-500" aria-hidden /> Çok yoğun bölge – yakınlaştırın</>;
    else if (netState === "ready" && net.segments.length === 0) chip = <><Search className="h-4 w-4 text-slate-400" aria-hidden /> Bu alanda yaya yolu verisi yok</>;
  } else if (netState === "loading") chip = <><Loader2 className="h-4 w-4 animate-spin text-teal-500" aria-hidden /> Demo verisi yükleniyor…</>;

  const sheetFull = !isDesktop && snap === "full";
  const chipTop = isDesktop ? "max(16px, env(safe-area-inset-top))" : "calc(max(12px, env(safe-area-inset-top)) + 64px)";

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#e8eef5]" style={{ ["--sheet-h" as string]: `${isDesktop ? 0 : sheetH}px` }}>
      <h1 className="sr-only">ACCESSMAP – Erişilebilir rota haritası</h1>

      {/* Harita */}
      <div className="absolute inset-0" role="region" aria-label="Erişilebilirlik haritası">
        {modeReady && (
          <MapView
            segments={net.segments}
            pois={net.pois}
            reports={net.reports}
            fit={fit}
            fly={fly}
            initial={initial}
            candidates={route?.candidates ?? []}
            selected={selected}
            classic={route?.classic?.steps ?? null}
            diagnostic={route?.diagnostic ?? null}
            layers={layers}
            start={start}
            end={end}
            draftReport={reportOpen ? reportPt : null}
            searchPin={place ? { lat: place.lat, lng: place.lng, label: place.name } : null}
            userLocation={userLoc}
            onMapClick={onMapClick}
            onSegmentClick={onSegmentClick}
            onSelectCandidate={setSelected}
            onViewChange={onViewChange}
            highlightSegment={segId}
            picking={!!pick}
            bottomInset={isDesktop ? 0 : sheetH}
            leftInset={isDesktop ? 440 : 0}
          />
        )}
      </div>

      {/* Üst: arama */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[1100] px-3 lg:right-auto lg:w-[452px] lg:px-4" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
        {navActive && route?.candidates[selected] ? (
          <NavBanner
            steps={route.candidates[selected].steps}
            onStop={() => setNavActive(false)}
            onPosition={(p) => {
              setUserLoc(p);
              if (!lastFly.current || haversine(lastFly.current, p) > 8) {
                lastFly.current = p;
                setFly({ lat: p.lat, lng: p.lng, zoom: 18, key: Date.now() });
              }
            }}
          />
        ) : (
          <SearchBar onMenu={() => setMenuOpen(true)} onPick={pickPlace} />
        )}
      </div>
      <Announcer top={chipTop} hidden={navActive} />

      {/* Üst: mod + durum çipleri */}
      <div className="pointer-events-none absolute inset-x-0 z-[1050] flex flex-col items-center gap-2 px-3 lg:left-[452px] lg:right-20 lg:items-start" style={{ top: chipTop }}>
        {!sheetFull && <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
          <div className="glass rounded-full p-0.5"><ModeSwitch mode={dataMode} onChange={changeMode} compact /></div>
          {dataMode === "demo" && <span className="chip border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-amber-900">DEMO VERİSİ</span>}
        </div>}
        {chip && !sheetFull && <div className="glass pointer-events-auto flex animate-fade-in items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold text-navy-800" role="status" aria-live="polite">{chip}</div>}
        {pickHint && (
          <div className="pointer-events-auto flex animate-fade-in items-center gap-2 rounded-full bg-navy-900 py-1.5 pl-4 pr-1.5 text-[13px] font-semibold text-white shadow-float" role="status" aria-live="polite">
            <span className="relative mr-1 flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal-400 opacity-75" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-teal-400" /></span>
            {pickHint}
            <button className="grid h-8 w-8 place-items-center rounded-full hover:bg-white/10" onClick={() => (pick === "report" ? closeReport() : setPick(null))} aria-label="Seçimi iptal et"><X className="h-4 w-4" /></button>
          </div>
        )}
        {toast && (
          <div className={`pointer-events-auto flex max-w-md animate-slide-up items-start gap-2 rounded-2xl p-3 pl-4 text-sm font-medium shadow-float ${toast.tone === "error" ? "bg-red-600 text-white" : "bg-navy-900 text-white"}`} role={toast.tone === "error" ? "alert" : "status"}>
            <span className="flex-1">{toast.text}</span>
            <button onClick={() => setToast(null)} className="grid h-7 w-7 shrink-0 place-items-center rounded-full hover:bg-white/15" aria-label="Bildirimi kapat"><X className="h-4 w-4" /></button>
          </div>
        )}
      </div>

      {/* Sağ: yüzen eylem düğmeleri */}
      <div className={`absolute right-3 z-[1040] flex flex-col items-end gap-2.5 transition-[bottom,opacity] duration-300 lg:right-4 ${sheetFull ? "pointer-events-none opacity-0" : ""}`} style={{ bottom: bottomUi }} aria-hidden={sheetFull}>
        <button className={`btn-icon glass h-12 w-12 text-navy-800 ${a11yOpen ? "!bg-navy-900 !text-white" : ""}`} onClick={() => { setA11yOpen((v) => !v); setLayersOpen(false); }} aria-label={`Erişilebilirlik ayarları (sesli rehber ${a11y.voice ? "açık" : "kapalı"})`} aria-expanded={a11yOpen}>
          {a11y.voice ? <Volume2 className="h-[22px] w-[22px] text-teal-600" /> : <VolumeX className="h-[22px] w-[22px]" />}
        </button>
        <button className={`btn-icon glass h-12 w-12 text-navy-800 ${layersOpen ? "!bg-navy-900 !text-white" : ""}`} onClick={() => { setLayersOpen((v) => !v); setA11yOpen(false); }} aria-label="Katmanlar ve lejant" aria-expanded={layersOpen}>
          <LayersIcon className="h-[22px] w-[22px]" />
        </button>
        <button className="btn-icon glass h-12 w-12 text-navy-800" onClick={() => locate(false)} aria-label="Konumumu göster">
          {locating ? <Loader2 className="h-[22px] w-[22px] animate-spin" /> : <LocateFixed className="h-[22px] w-[22px] text-blue-600" />}
        </button>
        <button className="btn glass h-12 !min-h-[48px] px-4 text-sm text-navy-900" onClick={openReport} aria-label="Engel bildir">
          <Flag className="h-5 w-5 text-amber-600" aria-hidden /> Bildir
        </button>
      </div>
      {a11yOpen && (
        <div className="absolute right-3 z-[1200] max-h-[calc(100dvh-140px)] overflow-y-auto rounded-2xl lg:right-4" style={{ top: isDesktop ? 16 : "calc(max(12px, env(safe-area-inset-top)) + 64px)" }}>
          <A11yPanel onClose={() => setA11yOpen(false)} />
        </div>
      )}
      {layersOpen && (
        <div className="absolute right-3 z-[1200] max-h-[calc(100dvh-140px)] overflow-y-auto rounded-2xl lg:right-4" style={{ top: isDesktop ? 16 : "calc(max(12px, env(safe-area-inset-top)) + 64px)" }}>
          <LayerPanel layers={layers} onChange={setLayers} counts={counts} onClose={() => setLayersOpen(false)} />
        </div>
      )}

      {/* Alt panel (mobil) / yan panel (masaüstü) */}
      <BottomSheet snap={snap} onSnap={setSnap} onHeight={setSheetH} label="Rota planlama paneli" scrollKey={`${reportOpen}|${segId}|${routing}|${route?.candidates[0]?.id ?? ""}|${place?.id ?? ""}`}>
        {sheetBody}
      </BottomSheet>

      <MenuDrawer open={menuOpen} onClose={() => setMenuOpen(false)} mode={dataMode} onMode={changeMode} />
    </div>
  );
}
