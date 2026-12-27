"use client";
/** Erişilebilirlik yoğunluk haritası: engel bildirimleri (ağırlıklı daireler) + sorunlu bölgeler */
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip } from "react-leaflet";
import { STATUS_COLORS } from "@/lib/client/ui";
import type { SegmentStatus } from "@/lib/routing/types";

export default function HeatMap({
  heat,
  hotspots,
  segments,
}: {
  heat: { lat: number; lng: number; w: number }[];
  hotspots: { lat: number; lng: number; count: number; area: string; rank: number }[];
  segments: { id: string; points: [number, number][]; status: SegmentStatus }[];
}) {
  return (
    <MapContainer center={[40.6549, 29.2768]} zoom={15} className="h-full w-full rounded-xl" preferCanvas>
      <TileLayer attribution="&copy; OpenStreetMap katkıcıları" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {segments.map((s) => (
        <Polyline key={s.id} positions={s.points} pathOptions={{ color: STATUS_COLORS[s.status], weight: 3, opacity: 0.5 }} />
      ))}
      {heat.map((h, i) => (
        <CircleMarker key={i} center={h} radius={22} pathOptions={{ stroke: false, fillColor: "#dc2626", fillOpacity: 0.18 * h.w }} />
      ))}
      {hotspots.map((h) => (
        <CircleMarker key={h.rank} center={h} radius={8 + h.count * 3} pathOptions={{ color: "#7f1d1d", weight: 2, fillColor: "#ef4444", fillOpacity: 0.5 }}>
          <Tooltip>#{h.rank} {h.area}: {h.count} bildirim</Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
