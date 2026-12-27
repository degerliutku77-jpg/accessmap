"use client";
import { Check, Info } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useProfile } from "@/lib/client/profile";
import { PRESET_PROFILES } from "@/lib/routing/profiles";
import type { MobilityType, UserProfile } from "@/lib/routing/types";

function Slider({ id, label, help, value, min, max, step, unit, onChange }: {
  id: string; label: string; help: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="label">{label}</label>
        <span className="text-lg font-bold text-teal-700">{unit === "%" ? `%${value}` : `${value}${unit}`}</span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))}
        className="h-3 w-full cursor-pointer accent-teal-600" aria-describedby={`${id}-help`} />
      <p id={`${id}-help`} className="text-sm text-slate-600">{help}</p>
    </div>
  );
}

const sens = (v: number) => (v < 0.34 ? "Düşük" : v < 0.67 ? "Orta" : "Yüksek");

export default function ProfilePage() {
  const { profile, setProfile, loaded } = useProfile();
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [saved, setSaved] = useState(false);
  useEffect(() => setDraft(profile), [profile]);
  const set = <K extends keyof UserProfile>(k: K, v: UserProfile[K]) => { setDraft({ ...draft, [k]: v }); setSaved(false); };

  const MOBILITY: { key: MobilityType; title: string; desc: string }[] = [
    { key: "manual", title: "Manuel tekerlekli sandalye", desc: "Eğim ve zemine en hassas profil." },
    { key: "powered", title: "Akülü tekerlekli sandalye", desc: "Daha dik eğimleri çıkabilir, daha geniş alan ister." },
    { key: "assisted", title: "Yardımlı hareket", desc: "Refakatçi, yürüteç veya baston; birkaç basamak tolere edilebilir." },
    { key: "visual", title: "Görme engelli", desc: "Sesli rehber ve yön tarifi; işaretsiz geçitlerden kaçınır, ışıklı geçitleri tercih eder." },
    { key: "hearing", title: "İşitme engelli", desc: "Uyarılar ekranda ve titreşimle; araç sesi duyulmayabileceği için ışıklı geçitleri tercih eder." },
  ];

  if (!loaded) return null;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 p-4 sm:p-6">
      <header>
        <h1 className="text-3xl font-extrabold">Erişilebilirlik profilim</h1>
        <p className="mt-1 text-slate-600">Rota algoritması bu ayarlara göre kişiselleştirilir. Profiliniz yalnızca bu cihazda saklanır.</p>
      </header>

      <section className="card p-5" aria-labelledby="mob">
        <h2 id="mob" className="mb-3 text-xl font-bold">Hareket tipi</h2>
        <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-labelledby="mob">
          {MOBILITY.map((m) => (
            <button key={m.key} role="radio" aria-checked={draft.mobility === m.key}
              onClick={() => { setDraft({ ...PRESET_PROFILES[m.key] }); setSaved(false); }}
              className={`rounded-xl border-2 p-4 text-left transition-colors ${draft.mobility === m.key ? "border-teal-500 bg-teal-50" : "border-slate-200 hover:border-slate-300"}`}>
              <div className="font-bold">{m.title}</div>
              <div className="text-sm text-slate-600">{m.desc}</div>
            </button>
          ))}
        </div>
        <p className="mt-2 flex items-center gap-1 text-sm text-slate-600"><Info className="h-4 w-4" aria-hidden /> Bir tip seçmek aşağıdaki değerleri önerilen varsayılanlara getirir.</p>
      </section>

      <section className="card space-y-5 p-5" aria-labelledby="limits">
        <h2 id="limits" className="text-xl font-bold">Kesin sınırlar <span className="text-sm font-normal text-slate-600">(aşan yollar kırmızı ve rotaya dahil edilmez)</span></h2>
        <Slider id="maxSlope" label="Maksimum kabul edilebilir eğim" help="Referans: TS 9111 ve ADA standartlarında rampa eğimi için ~%5–8 önerilir." value={draft.maxSlope} min={2} max={15} step={0.5} unit="%" onChange={(v) => set("maxSlope", v)} />
        <Slider id="minWidth" label="Minimum kaldırım genişliği" help="Standart tekerlekli sandalye için en az 0,90 m net geçiş önerilir." value={draft.minWidth} min={0.6} max={2} step={0.05} unit=" m" onChange={(v) => set("minWidth", Math.round(v * 100) / 100)} />
        <fieldset>
          <legend className="label">Merdiven toleransı</legend>
          <div className="flex gap-2">
            {[{ v: 0 as const, l: "Merdiven asla" }, { v: 1 as const, l: "Refakatçiyle birkaç basamak" }].map((o) => (
              <label key={o.v} className={`btn flex-1 cursor-pointer border-2 ${draft.stairTolerance === o.v ? "border-teal-500 bg-teal-50" : "border-slate-200 bg-white"}`}>
                <input type="radio" name="stairs" className="sr-only" checked={draft.stairTolerance === o.v} onChange={() => set("stairTolerance", o.v)} />
                {o.l}
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="card space-y-5 p-5" aria-labelledby="prefs">
        <h2 id="prefs" className="text-xl font-bold">Tercihler <span className="text-sm font-normal text-slate-600">(maliyet fonksiyonundaki ağırlıklar)</span></h2>
        <Slider id="slopeS" label={`Eğim hassasiyeti: ${sens(draft.slopeSensitivity)}`} help="Yüksekse, sınırın altındaki eğimlerden de kaçınmak için daha uzun yollar tercih edilir." value={draft.slopeSensitivity} min={0} max={1} step={0.05} unit="" onChange={(v) => set("slopeSensitivity", v)} />
        <Slider id="surfS" label={`Zemin hassasiyeti: ${sens(draft.surfaceSensitivity)}`} help="Arnavut kaldırımı, çakıl ve bozuk zeminden kaçınma derecesi. Yüksekse bozuk zemin kesin engel sayılır." value={draft.surfaceSensitivity} min={0} max={1} step={0.05} unit="" onChange={(v) => set("surfaceSensitivity", v)} />
        <Slider id="risk" label={`Belirsizlikten kaçınma: ${sens(draft.riskAversion)}`} help="Ölçülmemiş (gri) yollardan ne kadar kaçınılacağı. Yüksekse, verisi bilinen daha uzun rotalar tercih edilir." value={draft.riskAversion} min={0} max={1} step={0.05} unit="" onChange={(v) => set("riskAversion", v)} />
        <div>
          <label htmlFor="pname" className="label">Profil adı</label>
          <input id="pname" className="input" value={draft.name} maxLength={60} onChange={(e) => set("name", e.target.value)} />
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <button className="btn-primary flex-1" onClick={() => {
          // Hazır profilden farklılaştıysa adını "özel" olarak işaretle (karışıklığı önler)
          const preset = PRESET_PROFILES[draft.mobility];
          const changed = (Object.keys(preset) as (keyof UserProfile)[]).some((k) => k !== "name" && preset[k] !== draft[k]);
          const p = changed && draft.name === preset.name ? { ...draft, name: `${draft.name} (özel)` } : draft;
          setProfile(p); setDraft(p); setSaved(true);
        }}>
          <Check className="h-5 w-5" aria-hidden /> Profili kaydet
        </button>
        <Link href="/" className="btn-navy flex-1">Haritaya dön</Link>
      </div>
      {saved && <p role="status" className="rounded-xl bg-teal-50 p-3 font-semibold text-teal-800">Profil kaydedildi. Rotalar artık bu ayarlara göre hesaplanacak.</p>}
    </div>
  );
}
