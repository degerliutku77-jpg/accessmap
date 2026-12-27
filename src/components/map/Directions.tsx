"use client";
import { Navigation2, Square, Volume2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { RouteStepDTO } from "@/lib/api/serialize";
import { STATUS_COLORS } from "@/lib/client/ui";
import { speak, speechSupported, stopSpeaking } from "@/lib/client/voice";
import { buildInstructions } from "@/lib/guidance";
import { TurnIcon } from "../a11y/TurnIcon";

/** Yazılı + sesli yol tarifi (işitme engelliler metni okur, görme engelliler dinler). */
export function Directions({ steps, onNavigate }: { steps: RouteStepDTO[]; onNavigate?: () => void }) {
  const ins = useMemo(() => buildInstructions(steps), [steps]);
  const [reading, setReading] = useState(false);

  function toggleRead() {
    if (reading) {
      stopSpeaking();
      setReading(false);
      return;
    }
    const u = speak(`Yol tarifi. ${ins.map((x, i) => `${i + 1}. ${x.text}`).join(" ")}`, { force: true });
    if (!u) return;
    setReading(true);
    u.onend = u.onerror = () => setReading(false);
  }

  if (!ins.length) return null;
  return (
    <div className="card p-4">
      <h3 className="flex items-center gap-2 font-bold"><Navigation2 className="h-4 w-4 text-teal-600" aria-hidden /> Yol tarifi</h3>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {onNavigate && (
          <button className="btn-primary !min-h-[48px] text-sm" onClick={onNavigate}>
            <Navigation2 className="h-5 w-5" aria-hidden /> Sesli navigasyon
          </button>
        )}
        {speechSupported() && (
          <button className={`btn-ghost !min-h-[48px] text-sm ${onNavigate ? "" : "col-span-2"}`} onClick={toggleRead} aria-pressed={reading}>
            {reading ? <Square className="h-5 w-5" aria-hidden /> : <Volume2 className="h-5 w-5" aria-hidden />}
            {reading ? "Durdur" : "Sesli oku"}
          </button>
        )}
      </div>
      <ol className="mt-3 space-y-1.5" aria-label="Yönergeler">
        {ins.map((x, i) => (
          <li key={i} className="flex gap-3 rounded-xl bg-slate-50 p-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white shadow-sm" style={{ color: x.kind === "arrive" ? "#0d9488" : STATUS_COLORS[x.status] === STATUS_COLORS.green ? "#0b1a3a" : STATUS_COLORS[x.status] }}>
              <TurnIcon kind={x.kind} className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1 text-sm leading-snug">
              <span className="font-semibold text-navy-900">{x.warning ? x.text.replace(` ${x.warning}`, "") : x.text}</span>
              {x.warning && <span className="mt-0.5 block text-[13px] font-medium" style={{ color: STATUS_COLORS[x.status] }}>{x.warning}</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
