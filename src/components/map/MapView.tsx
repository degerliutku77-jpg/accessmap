"use client";
/**
 * Leaflet tabanlı harita (yalnızca istemcide yüklenir).
 * Katmanlar: yol segmentleri (durum renkleri), rota adayları, klasik Dijkstra,
 * POI'ler, raporlar, başlangıç/varış ve kullanıcı konumu.
 * Binlerce segment için Canvas çizici kullanılır (preferCanvas).
 */
import L from "leaflet";
import { memo, useEffect, useMemo, useRef } from "react";
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, ZoomControl } from "react-leaflet";
import type { CandidateDTO, LiteSegmentDTO, RouteStepDTO } from "@/lib/api/serialize";
import { STATUS_COLORS } from "@/lib/client/ui";
import type { BBox } from "@/lib/osm/tiles";
import type { SegmentStatus } from "@/lib/routing/types";
import type { Report } from "@/lib/data/reportOverlay";

export interface POI {
  id: string;
  name: string;
  kind: string;
  lat: number;
  lng: number;
  accessible: boolean | null;
  source: string;
}

export interface Layers {
  statuses: Record<SegmentStatus, boolean>;
  pois: boolean;
  reports: boolean;
  alternatives: boolean;
  classic: boolean;
}

type Pt = { lat: number; lng: number };

export interface FlyTarget {
  lat: number;
  lng: number;
  zoom?: number;
  bounds?: [[number, number], [number, number]];
  /** Aynı hedefe tekrar uçabilmek için */
  key: number;
}

interface Props {
  segments: LiteSegmentDTO[];
  pois: POI[];
  reports: Report[];
  fit: { bounds: [[number, number], [number, number]]; key: number } | null;
  fly: FlyTarget | null;
  initial: { center: [number, number]; zoom: number };
  candidates: CandidateDTO[];
  selected: number;
  classic: RouteStepDTO[] | null;
  diagnostic: CandidateDTO | null;
  layers: Layers;
  start: Pt | null;
  end: Pt | null;
  draftReport: Pt | null;
  searchPin: (Pt & { label: string }) | null;
  userLocation: (Pt & { accuracy: number }) | null;
  onMapClick: (p: Pt) => void;
  /** latlng: tıklanan nokta (nokta seçme modlarında harita tıklaması gibi kullanılır) */
  onSegmentClick: (id: string, latlng: Pt) => void;
  onSelectCandidate: (i: number) => void;
  onViewChange: (bbox: BBox, zoom: number) => void;
  highlightSegment: string | null;
  picking: boolean;
  /** Rota sığdırılırken alttaki panel için bırakılacak boşluk (px) */
  bottomInset: number;
  leftInset: number;
}

const pin = (label: string, from: string, to: string) =>
  L.divIcon({
    className: "",
    html: `<div style="transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 6px 10px rgba(5,13,31,.35))">
      <div style="background:${to};color:white;font-weight:700;border:3px solid white;border-radius:9999px;width:32px;height:32px;display:grid;place-items:center;font-size:14px">${label}</div>
      <div style="width:4px;height:10px;background:${to};border-radius:0 0 4px 4px"></div></div>`,
    iconSize: [0, 0],
  });
const PIN_A = pin("A", "#2dd4bf", "#0d9488");
const PIN_B = pin("B", "#1b3566", "#0b1a3a");
const SEARCH_PIN = L.divIcon({
  className: "",
  html: `<div style="transform:translate(-50%,-50%);width:22px;height:22px;border-radius:9999px;background:#f59e0b;border:4px solid white;box-shadow:0 0 0 6px rgba(245,158,11,.25),0 4px 10px rgba(0,0,0,.3)"></div>`,
  iconSize: [0, 0],
});

const SVG = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0b1a3a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const POI_SVG: Record<string, string> = {
  public: SVG('<line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/>'),
  health: SVG('<path d="M11 2a2 2 0 0 0-2 2v5H4a2 2 0 0 0-2 2v2c0 1.1.9 2 2 2h5v5c0 1.1.9 2 2 2h2a2 2 0 0 0 2-2v-5h5a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2h-5V4a2 2 0 0 0-2-2h-2z"/>'),
  park: SVG('<path d="M12 22v-7"/><path d="M17 8A5 5 0 0 0 7 8a5 5 0 0 0-1 9.9h12A5 5 0 0 0 17 8z"/>'),
  transport: SVG('<path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>'),
  toilet: SVG('<circle cx="10" cy="4.5" r="1.8"/><path d="M10 8v6h5l2 5"/><path d="M14.5 17.5a5 5 0 1 1-7-6"/>'),
  elevator: SVG('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m9 9 3-3 3 3"/><path d="m9 15 3 3 3-3"/>'),
  parking: SVG('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 17V7h4a3 3 0 0 1 0 6H9"/>'),
};
const POI_DEFAULT = SVG('<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>');
const poiIcon = (p: POI) =>
  L.divIcon({
    className: "",
    html: `<div style="transform:translate(-50%,-50%);background:white;border:2px solid ${
      p.accessible === true ? "#16a34a" : p.accessible === false ? "#dc2626" : "#94a3b8"
    };border-radius:9999px;width:30px;height:30px;display:grid;place-items:center;box-shadow:0 2px 6px rgba(5,13,31,.25)">${POI_SVG[p.kind] ?? POI_DEFAULT}</div>`,
    iconSize: [0, 0],
  });

const reportIcon = (verified: boolean) =>
  L.divIcon({
    className: "",
    html: `<div style="transform:translate(-50%,-50%) rotate(45deg);background:${verified ? "#b91c1c" : "#f59e0b"};border:2px solid white;border-radius:7px;width:24px;height:24px;display:grid;place-items:center;box-shadow:0 3px 8px rgba(0,0,0,.35)"><span style="transform:rotate(-45deg);color:white;font-weight:900;font-size:14px">!</span></div>`,
    iconSize: [0, 0],
  });
const REPORT_PENDING = reportIcon(false);
const REPORT_VERIFIED = reportIcon(true);

function toBBox(b: L.LatLngBounds): BBox {
  return { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() };
}

/** Tıklama + görünüm değişimi olayları */
function Events({ onClick, onView }: { onClick: Props["onMapClick"]; onView: Props["onViewChange"] }) {
  // Ref: dinleyici her zaman en güncel fonksiyonu çağırsın (bayat closure olmasın)
  const click = useRef(onClick);
  click.current = onClick;
  const view = useRef(onView);
  view.current = onView;
  const map = useMap();
  useEffect(() => {
    const onC = (e: L.LeafletMouseEvent) => click.current({ lat: e.latlng.lat, lng: e.latlng.lng });
    const onM = () => view.current(toBBox(map.getBounds()), map.getZoom());
    map.on("click", onC);
    map.on("moveend", onM);
    // İlk görünüm + kapsayıcı boyutu değişince (ör. mobilde adres çubuğu) yeniden ölç
    onM();
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => {
      map.off("click", onC);
      map.off("moveend", onM);
      ro.disconnect();
    };
  }, [map]);
  return null;
}

function Camera({ fit, fly, routePts, bottomInset, leftInset }: { fit: Props["fit"]; fly: FlyTarget | null; routePts: [number, number][] | null; bottomInset: number; leftInset: number }) {
  const map = useMap();
  const pad = useMemo(() => ({ paddingTopLeft: L.point(leftInset + 30, 110), paddingBottomRight: L.point(30, bottomInset + 30) }), [bottomInset, leftInset]);
  const padRef = useRef(pad);
  padRef.current = pad;
  useEffect(() => {
    if (fit) map.fitBounds(fit.bounds, { ...padRef.current, maxZoom: 17 });
  }, [fit, map]);
  useEffect(() => {
    if (!fly) return;
    if (fly.bounds) map.flyToBounds(fly.bounds, { ...padRef.current, maxZoom: 17, duration: 1.2 });
    else map.flyTo([fly.lat, fly.lng], fly.zoom ?? 16, { duration: 1.2 });
  }, [fly, map]);
  useEffect(() => {
    if (routePts?.length) map.flyToBounds(L.latLngBounds(routePts), { ...padRef.current, maxZoom: 18, duration: 0.8 });
  }, [routePts, map]);
  return null;
}

function Cursor({ picking }: { picking: boolean }) {
  const map = useMap();
  useEffect(() => {
    map.getContainer().style.cursor = picking ? "crosshair" : "";
  }, [picking, map]);
  return null;
}

/** Yol ağı katmanı – rota değişince yeniden çizilmesin diye ayrı ve memo'lu */
const NetworkLayer = memo(function NetworkLayer({
  segments, statuses, dim, highlight, onClick,
}: {
  segments: LiteSegmentDTO[];
  statuses: Layers["statuses"];
  dim: boolean;
  highlight: string | null;
  onClick: (id: string, ll: Pt) => void;
}) {
  return (
    <>
      {segments.map((s) =>
        statuses[s.status] ? (
          <Polyline
            key={s.id}
            positions={s.points}
            pathOptions={{
              color: STATUS_COLORS[s.status],
              // Gri (veri yok) daha ince ve soluk: ölçülmüş yollar öne çıksın
              weight: highlight === s.id ? 10 : s.status === "gray" ? 3 : 4.5,
              opacity: dim ? 0.3 : s.status === "gray" ? 0.55 : 0.9,
              // Gri (bilinmeyen) kesikli çizilir – "erişilebilir" izlenimi vermemek için
              dashArray: s.status === "gray" ? "5 7" : undefined,
              lineCap: "round",
            }}
            eventHandlers={{ click: (e) => { L.DomEvent.stopPropagation(e); onClick(s.id, e.latlng); } }}
          />
        ) : null,
      )}
    </>
  );
});

export default function MapView(p: Props) {
  const active = p.candidates[p.selected];
  const routeSteps = active?.steps ?? p.diagnostic?.steps;
  const routePts = useMemo(() => (routeSteps ? routeSteps.flatMap((s) => s.points) : null), [routeSteps]);
  const onSegClick = useRef(p.onSegmentClick);
  onSegClick.current = p.onSegmentClick;
  const stableSegClick = useMemo(() => (id: string, ll: Pt) => onSegClick.current(id, ll), []);
  // Nokta seçerken bir işaretçiye (POI, bildirim, arama sonucu) dokunmak da o noktayı seçer
  const mapClick = useRef(p.onMapClick);
  mapClick.current = p.onMapClick;
  const pickingRef = useRef(p.picking);
  pickingRef.current = p.picking;
  const markerClick = useMemo(
    () => ({
      click: (e: L.LeafletMouseEvent) => {
        if (pickingRef.current) mapClick.current({ lat: e.latlng.lat, lng: e.latlng.lng });
      },
    }),
    [],
  );

  return (
    <MapContainer
      center={p.initial.center}
      zoom={p.initial.zoom}
      minZoom={5}
      maxBounds={[[33.5, 22], [44.5, 48]]}
      className="map-muted h-full w-full"
      zoomControl={false}
      preferCanvas
      attributionControl
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıcıları'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <ZoomControl position="topright" zoomInTitle="Yakınlaştır" zoomOutTitle="Uzaklaştır" />
      <Events onClick={p.onMapClick} onView={p.onViewChange} />
      <Camera fit={p.fit} fly={p.fly} routePts={routePts} bottomInset={p.bottomInset} leftInset={p.leftInset} />
      <Cursor picking={p.picking} />

      <NetworkLayer segments={p.segments} statuses={p.layers.statuses} dim={!!routeSteps} highlight={p.highlightSegment} onClick={stableSegClick} />

      {/* Klasik Dijkstra (karşılaştırma) */}
      {p.layers.classic && p.classic && (
        <Polyline positions={p.classic.flatMap((s) => s.points)} pathOptions={{ color: "#7c3aed", weight: 5, dashArray: "2 10", opacity: 0.95, lineCap: "round" }}>
          <Tooltip sticky>Klasik Dijkstra (yalnız mesafe) – karşılaştırma</Tooltip>
        </Polyline>
      )}

      {/* Alternatif rotalar */}
      {p.layers.alternatives &&
        p.candidates.map((c, i) =>
          i === p.selected ? null : (
            <Polyline
              key={c.id}
              positions={c.steps.flatMap((s) => s.points)}
              pathOptions={{ color: "#1b3566", weight: 8, opacity: 0.4, lineCap: "round" }}
              eventHandlers={{ click: (e) => { L.DomEvent.stopPropagation(e); if (p.picking) p.onMapClick(e.latlng); else p.onSelectCandidate(i); } }}
            >
              <Tooltip sticky>{c.label} – seçmek için dokunun</Tooltip>
            </Polyline>
          ),
        )}

      {/* Seçili rota: lacivert dış hat + segment durum renkleri */}
      {active && (
        <>
          <Polyline positions={routePts!} pathOptions={{ color: "#050d1f", weight: 14, opacity: 0.85, lineCap: "round", lineJoin: "round" }} interactive={false} />
          <Polyline positions={routePts!} pathOptions={{ color: "#ffffff", weight: 10, opacity: 1, lineCap: "round", lineJoin: "round" }} interactive={false} />
          {active.steps.map((s, i) => (
            <Polyline
              key={`${s.segmentId}-${i}`}
              positions={s.points}
              pathOptions={{ color: STATUS_COLORS[s.status], weight: 7, opacity: 1, dashArray: s.status === "gray" ? "8 6" : undefined, lineCap: "round" }}
              eventHandlers={{ click: (e) => { L.DomEvent.stopPropagation(e); p.onSegmentClick(s.segmentId, e.latlng); } }}
            >
              <Tooltip sticky>{s.name ?? "Yol"} · {s.reasons[0]}</Tooltip>
            </Polyline>
          ))}
        </>
      )}

      {/* Teşhis rotası (uygun rota yoksa) */}
      {!active && p.diagnostic && (
        <Polyline positions={routePts!} pathOptions={{ color: "#dc2626", weight: 7, dashArray: "4 9", lineCap: "round" }}>
          <Tooltip sticky>Teşhis rotası – ÖNERİLMEZ</Tooltip>
        </Polyline>
      )}

      {p.layers.pois &&
        p.pois.map((poi) => (
          <Marker key={poi.id} position={[poi.lat, poi.lng]} icon={poiIcon(poi)} eventHandlers={markerClick}>
            <Tooltip>
              <strong>{poi.name}</strong>
              <br />
              {["toilet", "elevator", "parking"].includes(poi.kind) ? "Tekerlekli sandalye:" : "Giriş:"}{" "}
              {poi.accessible === true ? "Erişilebilir" : poi.accessible === false ? "Erişilemez" : "Bilinmiyor"}
              {poi.source === "osm" && <><br /><span className="text-[11px] text-slate-500">Kaynak: OpenStreetMap</span></>}
              {poi.source === "demo" && <><br /><em>DEMO VERİSİ</em></>}
            </Tooltip>
          </Marker>
        ))}

      {p.layers.reports &&
        p.reports.map((r) => (
          <Marker key={r.id} position={[r.lat, r.lng]} icon={r.status === "verified" ? REPORT_VERIFIED : REPORT_PENDING} eventHandlers={markerClick}>
            <Tooltip>
              <strong>{r.status === "verified" ? "Doğrulanmış engel" : "Doğrulama bekleyen bildirim"}</strong>
              <br />
              {r.description || r.category}
            </Tooltip>
          </Marker>
        ))}

      {p.userLocation && (
        <>
          <CircleMarker center={p.userLocation} radius={Math.min(60, Math.max(10, p.userLocation.accuracy / 4))} pathOptions={{ color: "#2563eb", fillOpacity: 0.12, weight: 1 }} interactive={false} />
          <CircleMarker center={p.userLocation} radius={8} pathOptions={{ color: "white", fillColor: "#2563eb", fillOpacity: 1, weight: 3 }}>
            <Tooltip>Konumunuz</Tooltip>
          </CircleMarker>
        </>
      )}
      {p.searchPin && (
        <Marker position={p.searchPin} icon={SEARCH_PIN} eventHandlers={markerClick}>
          <Tooltip direction="top" offset={[0, -12]}>{p.searchPin.label}</Tooltip>
        </Marker>
      )}
      {p.start && <Marker position={p.start} icon={PIN_A} />}
      {p.end && <Marker position={p.end} icon={PIN_B} />}
      {p.draftReport && <Marker position={p.draftReport} icon={REPORT_PENDING} />}
    </MapContainer>
  );
}
