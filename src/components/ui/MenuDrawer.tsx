"use client";
import Link from "next/link";
import { LangSwitch } from "./LangSwitch";
import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { NAV_LINKS } from "../NavBar";
import { Logo } from "./Logo";

export type DataMode = "osm" | "demo";

export function ModeSwitch({ mode, onChange, compact = false }: { mode: DataMode; onChange: (m: DataMode) => void; compact?: boolean }) {
  const opts: [DataMode, string][] = [["osm", compact ? "Türkiye" : "Türkiye (OSM)"], ["demo", compact ? "Demo" : "Demo (Yalova)"]];
  return (
    <div role="radiogroup" aria-label="Veri kaynağı" className="inline-flex rounded-full bg-slate-100 p-1">
      {opts.map(([k, label]) => (
        <button
          key={k}
          role="radio"
          aria-checked={mode === k}
          onClick={() => onChange(k)}
          className={`min-h-[36px] rounded-full px-3.5 text-[13px] font-bold transition-all ${mode === k ? "bg-white text-navy-900 shadow" : "text-slate-500 hover:text-navy-800"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Harita ekranındaki yan menü (mobilde üst menü yerine) */
export function MenuDrawer({ open, onClose, mode, onMode }: { open: boolean; onClose: () => void; mode: DataMode; onMode: (m: DataMode) => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);

  return (
    <div className={`fixed inset-0 z-[1500] ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
      <div className={`absolute inset-0 bg-navy-950/50 backdrop-blur-sm transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0"}`} onClick={onClose} />
      <nav
        aria-label="Ana menü"
        className={`absolute inset-y-0 left-0 flex w-[min(340px,86vw)] flex-col bg-navy-950 text-white shadow-2xl transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] ${open ? "translate-x-0" : "-translate-x-full"}`}
        style={{ paddingTop: "max(20px, env(safe-area-inset-top))", paddingBottom: "max(20px, env(safe-area-inset-bottom))" }}
        {...(!open && { inert: true })}
      >
        <div className="flex items-center justify-between px-5">
          <Logo dark />
          <button ref={closeRef} className="btn-icon h-11 w-11 text-slate-300 hover:bg-white/10" onClick={onClose} aria-label="Menüyü kapat"><X className="h-6 w-6" /></button>
        </div>

        <ul className="mt-8 space-y-1 px-3">
          {NAV_LINKS.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link href={href} onClick={onClose} className="flex min-h-[52px] items-center gap-3 rounded-xl px-3 text-[15px] font-semibold text-slate-100 transition hover:bg-white/10">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/10"><Icon className="h-5 w-5 text-teal-300" aria-hidden /></span>
                {label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="mx-5 mt-6"><LangSwitch dark /></div>

        <div className="mx-5 mt-5 rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
          <p className="eyebrow !text-teal-300">Veri kaynağı</p>
          <div className="mt-2"><ModeSwitch mode={mode} onChange={(m) => { onMode(m); onClose(); }} /></div>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            <b>Türkiye:</b> gerçek OpenStreetMap yol ağı; baktığınız bölge anlık indirilir. <b>Demo:</b> algoritmayı göstermek için üretilmiş temsili ölçümler; OpenStreetMap indirmesi gerektirmediği için yedek sunum olarak kullanılır.
          </p>
        </div>

        <div className="mt-auto px-5 text-xs leading-relaxed text-slate-400">
          <p>ACCESSMAP · Engelsiz Yaşam Haritası</p>
          <p>TeknoAkademi lise yazılım projesi</p>
          <p className="mt-1">Harita verisi © OpenStreetMap katkıcıları (ODbL)</p>
        </div>
      </nav>
    </div>
  );
}
