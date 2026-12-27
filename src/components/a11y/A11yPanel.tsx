"use client";
import { Bell, Contrast, Mic, Play, Type, Vibrate, Volume2, X } from "lucide-react";
import { LangSwitch } from "@/components/ui/LangSwitch";
import { HAPTICS, playHaptic, vibrationSupported, type Haptic } from "@/lib/client/haptics";
import { recognitionSupported, setA11y, speak, speechSupported, useA11y, useTurkishVoices } from "@/lib/client/voice";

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
  const voices = useTurkishVoices();
  const sample = () => speak("Merhaba, ben ACCESSMAP. Elli metre sonra sağa dönün, ışıklı yaya geçidinden karşıya geçin.", { force: true, earcon: "turn" });
  return (
    <div role="dialog" aria-label="Erişilebilirlik ayarları" className="glass w-[min(92vw,360px)] rounded-2xl p-3 shadow-float">
      <div className="mb-1 flex items-center justify-between px-1">
        <h2 className="text-base font-bold text-navy-900">Erişilebilirlik</h2>
        <button className="btn-icon h-9 w-9 hover:bg-slate-100" onClick={onClose} aria-label="Kapat"><X className="h-5 w-5" /></button>
      </div>
      <div className="px-2.5 pb-2"><LangSwitch /></div>
      <Toggle Icon={Volume2} label="Sesli rehber" desc={tts ? "Rota, uyarılar ve yönergeler Türkçe okunur" : "Bu tarayıcı sesli okumayı desteklemiyor"} on={s.voice} disabled={!tts}
        onChange={(v) => { setA11y({ voice: v }); if (v) speak("Sesli rehber açık.", { force: true }); }} />
      {s.voice && (
        <div className="space-y-2 px-2.5 pb-2">
          {voices.length > 0 ? (
            <div>
              <label htmlFor="voice" className="text-xs font-semibold text-slate-700">Ses</label>
              <div className="mt-1 flex gap-2">
                <select id="voice" value={s.voiceURI} onChange={(e) => setA11y({ voiceURI: e.target.value })}
                  className="h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-2 text-sm">
                  <option value="">En doğal ses (otomatik): {voices[0].name}</option>
                  {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name}</option>)}
                </select>
                <button className="btn-icon h-11 w-11 shrink-0 bg-teal-600 text-white hover:bg-teal-700" onClick={sample} aria-label="Sesi dene"><Play className="h-5 w-5" /></button>
              </div>
            </div>
          ) : (
            <p className="rounded-xl bg-amber-50 p-2 text-xs text-amber-900">
              Cihazınızda Türkçe ses bulunamadı. Telefon ayarlarından (Erişilebilirlik / Metin okuma) Türkçe ses paketini indirirseniz daha doğal okunur.
              <button className="ml-1 font-bold underline" onClick={sample}>Sesi dene</button>
            </p>
          )}
          <label htmlFor="rate" className="flex justify-between text-xs font-semibold text-slate-700"><span>Konuşma hızı</span><span>{s.rate.toFixed(1)}×</span></label>
          <input id="rate" type="range" min={0.6} max={1.6} step={0.1} value={s.rate} className="w-full accent-teal-600"
            onChange={(e) => setA11y({ rate: Number(e.target.value) })} onPointerUp={() => speak("Konuşma hızı böyle.", { force: true })} />
        </div>
      )}
      <Toggle Icon={Bell} label="Uyarı tonları" desc="Mesajdan önce kısa ton: dönüş, tehlike ve varış farklı çalar" on={s.earcons} onChange={(v) => setA11y({ earcons: v })} />
      <Toggle Icon={Vibrate} label="Titreşimli uyarı" desc="Dönüş ve tehlikelerde telefon titrer (işitme engelliler için)" on={s.vibrate} onChange={(v) => setA11y({ vibrate: v })} />
      {s.vibrate && (
        <div className="px-2.5 pb-2">
          <p className="text-xs font-semibold text-slate-700">Titreşim dili <span className="font-normal text-slate-500">(denemek için dokunun)</span></p>
          {vibrationSupported() ? (
            <div className="mt-1 grid grid-cols-2 gap-1.5">
              {(Object.keys(HAPTICS) as Haptic[]).map((h) => (
                <button key={h} onClick={() => playHaptic(h)} className="flex min-h-[48px] flex-col items-start justify-center rounded-xl bg-slate-50 px-2.5 text-left ring-1 ring-slate-200 hover:bg-teal-50 active:bg-teal-100">
                  <span className="text-[13px] font-bold text-navy-900">{HAPTICS[h].label}</span>
                  <span className="text-[11px] text-slate-500">{HAPTICS[h].desc}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-1 rounded-xl bg-amber-50 p-2 text-xs text-amber-900">Bu cihaz/tarayıcı web titreşimini desteklemiyor (ör. iPhone Safari). Android'de Chrome ile çalışır.</p>
          )}
        </div>
      )}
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
