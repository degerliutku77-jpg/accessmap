"use client";
import { ChevronLeft, ChevronRight, Repeat, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { RouteStepDTO } from "@/lib/api/serialize";
import { HAPTICS, hapticPattern } from "@/lib/client/haptics";
import { speak, stopSpeaking, vibrate } from "@/lib/client/voice";
import { buildInstructions, progressOnRoute, routeLine, spokenDistance } from "@/lib/guidance";
import { TurnIcon } from "../a11y/TurnIcon";

const APPROACH_M = 35; // dönüşe bu kadar kala sesli + titreşimli uyarı
const OFF_ROUTE_M = 40;
const lowerFirst = (s: string) => s.charAt(0).toLocaleLowerCase("tr-TR") + s.slice(1);

/**
 * Adım adım sesli navigasyon. GPS ile ilerlemeyi izler; dönüşe yaklaşınca konuşur, titreşir ve
 * bandı yanıp söndürür (işitme engelliler için görsel uyarı). GPS yoksa (ör. salon içi sunum)
 * yönergeler ‹ › düğmeleriyle elle ilerletilebilir.
 */
export function NavBanner({ steps, onStop, onPosition }: {
  steps: RouteStepDTO[];
  onStop: () => void;
  onPosition: (p: { lat: number; lng: number; accuracy: number }) => void;
}) {
  const ins = useMemo(() => buildInstructions(steps), [steps]);
  const line = useMemo(() => routeLine(steps), [steps]);
  const [idx, setIdx] = useState(0);
  const [dist, setDist] = useState<number | null>(null);
  const [gps, setGps] = useState<"wait" | "ok" | "off">("wait");
  const [offRoute, setOffRoute] = useState(false);
  const [flash, setFlash] = useState(0);
  const announced = useRef(new Set<number>());
  const lastOff = useRef(0);
  const posCb = useRef(onPosition);
  posCb.current = onPosition;

  const say = (text: string, pattern: number[] = [120, 80, 120], earcon: "turn" | "warning" | "success" = "turn") => {
    speak(text, { force: true, earcon });
    vibrate(pattern);
    setFlash((f) => f + 1);
  };

  // Başlangıç yönergesi
  useEffect(() => {
    if (ins.length) say(`Navigasyon başladı. ${ins[0].text}`, hapticPattern(ins[0].kind, !!ins[0].warning), ins[0].warning ? "warning" : "turn");
    return () => stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ins]);

  useEffect(() => {
    if (!("geolocation" in navigator)) {
      setGps("off");
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setGps("ok");
        const pos: [number, number] = [p.coords.latitude, p.coords.longitude];
        posCb.current({ lat: pos[0], lng: pos[1], accuracy: p.coords.accuracy });
        const { offRoute: off, along } = progressOnRoute(line, pos);
        const isOff = off > OFF_ROUTE_M && p.coords.accuracy < 60;
        setOffRoute(isOff);
        if (isOff && Date.now() - lastOff.current > 30_000) {
          lastOff.current = Date.now();
          say("Rotadan çıktınız. Rotaya geri dönün ya da yeni rota hesaplayın.", HAPTICS.offroute.pattern, "warning");
        }
        let next = ins.findIndex((x, i) => i > 0 && x.at > along + 3);
        if (next < 0) next = ins.length - 1;
        const remaining = Math.max(0, ins[next].at - along);
        setIdx(next);
        setDist(remaining);
        if (remaining <= APPROACH_M && !announced.current.has(next)) {
          announced.current.add(next);
          const x = ins[next];
          say(x.kind === "arrive" ? "Varış noktasına ulaştınız." : `${spokenDistance(remaining)} sonra ${lowerFirst(x.text)}`, hapticPattern(x.kind, !!x.warning), x.kind === "arrive" ? "success" : x.warning ? "warning" : "turn");
        }
      },
      () => setGps("off"),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ins, line]);

  const cur = ins[idx];
  if (!cur) return null;

  function step(d: number) {
    const n = Math.min(ins.length - 1, Math.max(0, idx + d));
    setIdx(n);
    setDist(null);
    say(ins[n].text, hapticPattern(ins[n].kind, !!ins[n].warning), ins[n].kind === "arrive" ? "success" : ins[n].warning ? "warning" : "turn");
  }

  const warn = cur.status === "red" || cur.status === "orange";
  return (
    <div
      key={flash}
      role="region"
      aria-label="Sesli navigasyon"
      className={`pointer-events-auto w-full animate-fade-in overflow-hidden rounded-2xl text-white shadow-float ${warn ? "bg-orange-700" : "bg-navy-900"} ${flash ? "nav-flash" : ""}`}
    >
      <div className="flex items-start gap-3 p-4" aria-live="assertive" aria-atomic="true">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-white/15"><TurnIcon kind={cur.kind} className="h-9 w-9" /></span>
        <div className="min-w-0 flex-1">
          {dist !== null && cur.kind !== "start" && <p className="text-3xl font-extrabold leading-none tracking-tight">{dist < 1000 ? `${Math.round(dist / 5) * 5} m` : `${(dist / 1000).toFixed(1)} km`}</p>}
          <p className="mt-1 text-[17px] font-bold leading-snug">{cur.warning ? cur.text.replace(` ${cur.warning}`, "") : cur.text}</p>
          {cur.warning && <p className="mt-1 rounded-lg bg-black/20 px-2 py-1 text-sm font-semibold">{cur.warning}</p>}
          {offRoute && <p className="mt-1 rounded-lg bg-red-600 px-2 py-1 text-sm font-bold">Rotadan çıktınız</p>}
          <p className="mt-1 text-xs text-white/75">
            {gps === "wait" ? "Konum bekleniyor…" : gps === "off" ? "Konum alınamadı: yönergeleri ‹ › ile ilerletin." : `Yönerge ${idx + 1} / ${ins.length}`}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-4 border-t border-white/15 text-sm font-semibold">
        <button className="flex min-h-[48px] items-center justify-center gap-1 hover:bg-white/10" onClick={() => step(-1)} aria-label="Önceki yönerge"><ChevronLeft className="h-5 w-5" aria-hidden /></button>
        <button className="flex min-h-[48px] items-center justify-center gap-1 hover:bg-white/10" onClick={() => say(cur.text, hapticPattern(cur.kind, !!cur.warning), cur.warning ? "warning" : "turn")} aria-label="Yönergeyi tekrarla"><Repeat className="h-5 w-5" aria-hidden /> Tekrar</button>
        <button className="flex min-h-[48px] items-center justify-center gap-1 hover:bg-white/10" onClick={() => step(1)} aria-label="Sonraki yönerge"><ChevronRight className="h-5 w-5" aria-hidden /></button>
        <button className="flex min-h-[48px] items-center justify-center gap-1 bg-red-600/90 hover:bg-red-600" onClick={() => { stopSpeaking(); onStop(); }} aria-label="Navigasyonu bitir"><X className="h-5 w-5" aria-hidden /> Bitir</button>
      </div>
    </div>
  );
}
