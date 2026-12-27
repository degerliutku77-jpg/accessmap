"use client";
import { AlertTriangle, CheckCircle2, Info, Navigation } from "lucide-react";
import { useEffect, useState } from "react";
import { onAnnounce, type Announcement } from "@/lib/client/voice";

const STYLE = {
  info: { bg: "bg-navy-900", Icon: Info },
  turn: { bg: "bg-teal-700", Icon: Navigation },
  warning: { bg: "bg-orange-700", Icon: AlertTriangle },
  success: { bg: "bg-green-700", Icon: CheckCircle2 },
} as const;

/**
 * Görsel bildirim bandı: sesli okunan her mesaj burada büyük ve yüksek kontrastlı olarak da gösterilir
 * (işitme engelli kullanıcılar sesi duymadan aynı bilgiyi alır). Ekran okuyucular için aria-live.
 */
export function Announcer({ top, hidden }: { top: string | number; hidden?: boolean }) {
  const [a, setA] = useState<Announcement | null>(null);
  useEffect(() => onAnnounce(setA), []);
  useEffect(() => {
    if (hidden) setA(null); // navigasyon bandı açıkken üst üste binmesin
  }, [hidden]);
  useEffect(() => {
    if (!a) return;
    const t = setTimeout(() => setA(null), a.level === "warning" ? 6000 : 4000);
    return () => clearTimeout(t);
  }, [a]);

  return (
    <div className="pointer-events-none absolute inset-x-3 z-[1300] flex justify-center lg:left-[452px]" style={{ top }}>
      <div aria-live="assertive" aria-atomic="true" className="w-full max-w-md">
        {a && !hidden && (
          <div key={a.id} className={`pointer-events-auto flex animate-fade-in items-start gap-3 rounded-2xl px-3.5 py-2.5 text-white shadow-float nav-flash ${STYLE[a.level].bg}`} onClick={() => setA(null)}>
            {(() => { const I = STYLE[a.level].Icon; return <I className="mt-0.5 h-6 w-6 shrink-0" aria-hidden />; })()}
            <div className="min-w-0">
              {a.title && <p className="text-[15px] font-extrabold leading-tight">{a.title}</p>}
              <p className="line-clamp-3 text-sm font-semibold leading-snug">{a.text}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
