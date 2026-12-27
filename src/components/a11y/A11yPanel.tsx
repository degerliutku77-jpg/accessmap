"use client";
import { Contrast, Mic, Type, Vibrate, Volume2, X } from "lucide-react";
import { recognitionSupported, setA11y, speak, speechSupported, useA11y } from "@/lib/client/voice";

function Toggle({ on, onChange, label, desc, Icon, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; desc: string; Icon: typeof Volume2; disabled?: boolean }) {
  return (
    <label className={`flex cursor-pointer items-center gap-3 rounded-xl p-2.5 hover:bg-slate-50 ${disabled ? "opacity-50" : ""}`}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-navy-800"><Icon className="h-5 w-5" aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-navy-900">{label}</span>
        <span className="block text-xs text-slate-600">{desc}</span>
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="relative h-7 w-12 shrink-0 rounded-full bg-slate-300 transition-colors after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-teal-600 peer-checked:after:translate-x-5 peer-focus-visible:ring-4 peer-focus-visible:ring-teal-300" aria-hidden />
    </label>
  );
}

/** Erişilebilirlik ayarları: sesli rehber, konuşma hızı, titreşim, büyük yazı, yüksek kontrast. */
export function A11yPanel({ onClose }: { onClose: () => void }) {
  const s = useA11y();
  const tts = speechSupported();
  return (
    <div role="dialog" aria-label="Erişilebilirlik ayarları" className="glass w-[min(92vw,360px)] rounded-2xl p-3 shadow-float">
      <div className="mb-1 flex items-center justify-between px-1">
        <h2 className="text-base font-bold text-navy-900">Erişilebilirlik</h2>
        <button className="btn-icon h-9 w-9 hover:bg-slate-100" onClick={onClose} aria-label="Kapat"><X className="h-5 w-5" /></button>
      </div>
      <Toggle Icon={Volume2} label="Sesli rehber" desc={tts ? "Rota, uyarılar ve yönergeler Türkçe okunur" : "Bu tarayıcı sesli okumayı desteklemiyor"} on={s.voice} disabled={!tts}
        onChange={(v) => { setA11y({ voice: v }); if (v) speak("Sesli rehber açık.", { force: true }); }} />
      {s.voice && (
        <div className="px-2.5 pb-2">
          <label htmlFor="rate" className="flex justify-between text-xs font-semibold text-slate-700"><span>Konuşma hızı</span><span>{s.rate.toFixed(1)}×</span></label>
          <input id="rate" type="range" min={0.6} max={1.6} step={0.1} value={s.rate} className="w-full accent-teal-600"
            onChange={(e) => setA11y({ rate: Number(e.target.value) })} onPointerUp={() => speak("Konuşma hızı böyle.", { force: true })} />
        </div>
      )}
      <Toggle Icon={Vibrate} label="Titreşimli uyarı" desc="Dönüş ve tehlikelerde telefon titrer (işitme engelliler için)" on={s.vibrate} onChange={(v) => setA11y({ vibrate: v })} />
      <Toggle Icon={Type} label="Büyük yazı" desc="Tüm metinleri büyütür" on={s.largeText} onChange={(v) => setA11y({ largeText: v })} />
      <Toggle Icon={Contrast} label="Yüksek kontrast" desc="Daha koyu yazı, belirgin kenarlar ve kalın yol çizgileri" on={s.highContrast} onChange={(v) => setA11y({ highContrast: v })} />
      <p className="mt-1 flex gap-2 rounded-xl bg-slate-50 p-2.5 text-xs text-slate-600">
        <Mic className="h-4 w-4 shrink-0" aria-hidden />
        {recognitionSupported()
          ? "Arama çubuğundaki mikrofonla sesli arama yapabilirsiniz. Ses tanıma tarayıcınızın hizmetiyle (internet) yapılır."
          : "Bu tarayıcı sesli aramayı desteklemiyor (Chrome veya Edge önerilir)."}
      </p>
    </div>
  );
}
