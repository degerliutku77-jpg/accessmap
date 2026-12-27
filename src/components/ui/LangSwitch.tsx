"use client";
import { Languages } from "lucide-react";
import { getLang, setLang, type Lang } from "@/lib/i18n";

/** Dil seçimi (Türkçe / English). Etiketler çevrilmez: her dil kendi adıyla görünür. */
export function LangSwitch({ dark = false }: { dark?: boolean }) {
  const cur = getLang();
  const opts: [Lang, string][] = [["tr", "Türkçe"], ["en", "English"]];
  return (
    <div className="flex items-center gap-2" translate="no">
      <Languages className={`h-5 w-5 shrink-0 ${dark ? "text-teal-300" : "text-teal-700"}`} aria-hidden />
      <div role="radiogroup" aria-label={cur === "en" ? "Language" : "Dil"} className={`inline-flex rounded-full p-1 ${dark ? "bg-white/10" : "bg-slate-100"}`}>
        {opts.map(([k, label]) => (
          <button key={k} role="radio" aria-checked={cur === k} lang={k} onClick={() => k !== cur && setLang(k)}
            className={`min-h-[36px] rounded-full px-3.5 text-[13px] font-bold transition-all ${cur === k ? "bg-white text-navy-900 shadow" : dark ? "text-slate-300 hover:text-white" : "text-slate-500 hover:text-navy-800"}`}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
