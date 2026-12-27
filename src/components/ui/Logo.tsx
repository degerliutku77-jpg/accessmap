import { Accessibility } from "lucide-react";

/** Marka logosu: gradyan rozet + yazı */
export function Logo({ compact = false, dark = false }: { compact?: boolean; dark?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-500 text-navy-950">
        <Accessibility className="h-6 w-6" strokeWidth={2.4} aria-hidden />
      </span>
      {!compact && (
        <span className="leading-none">
          <span className={`block text-[17px] font-bold tracking-tight ${dark ? "text-white" : "text-navy-900"}`}>
            ACCESS<span className="text-teal-500">MAP</span>
          </span>
          <span className={`mt-0.5 block text-[11px] font-medium ${dark ? "text-teal-200/90" : "text-slate-500"}`}>Engelsiz Yaşam Haritası</span>
        </span>
      )}
    </span>
  );
}
