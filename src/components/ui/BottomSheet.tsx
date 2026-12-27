"use client";
/**
 * Mobilde sürüklenebilir alt panel (peek / yarım / tam), masaüstünde sol yan panel.
 * Erişilebilirlik: tutamak bir düğmedir; dokunarak veya klavyeyle (Enter/Space/oklar) boyut değişir.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export type Snap = "peek" | "half" | "full";
const ORDER: Snap[] = ["peek", "half", "full"];

function heights(vh: number): Record<Snap, number> {
  const peek = Math.min(196, Math.round(vh * 0.3));
  return { peek, half: Math.round(vh * 0.52), full: vh - 84 };
}

export function BottomSheet({
  snap,
  onSnap,
  onHeight,
  children,
  label,
  scrollKey,
}: {
  snap: Snap;
  onSnap: (s: Snap) => void;
  /** Görünür yükseklik (px) – harita butonları ve rota sığdırma için */
  onHeight?: (h: number) => void;
  children: React.ReactNode;
  label: string;
  /** Değişince içerik en üste kaydırılır (yeni rota, detay, form…) */
  scrollKey?: string;
}) {
  const [vh, setVh] = useState(800);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
  }, [scrollKey]);
  // Panel küçültülünce başlık (rota planlama) görünür kalsın
  useEffect(() => {
    if (snap === "peek") body.current?.scrollTo({ top: 0 });
  }, [snap]);
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ y: number; h: number; t: number } | null>(null);
  const moved = useRef(false);

  useEffect(() => {
    const upd = () => setVh(window.innerHeight);
    upd();
    window.addEventListener("resize", upd);
    return () => window.removeEventListener("resize", upd);
  }, []);

  const H = heights(vh);
  const height = drag ?? H[snap];

  const settled = H[snap];
  useEffect(() => {
    if (drag === null) onHeight?.(settled);
  }, [settled, drag, onHeight]);

  const onDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    start.current = { y: e.clientY, h: height, t: performance.now() };
    moved.current = false;
  };
  const onMove = (e: React.PointerEvent) => {
    if (!start.current) return;
    const dy = e.clientY - start.current.y;
    if (Math.abs(dy) > 4) moved.current = true;
    if (moved.current) setDrag(Math.max(90, Math.min(H.full, start.current.h - dy)));
  };
  const onUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    if (!moved.current) {
      // Dokunma: bir sonraki boyuta geç
      onSnap(snap === "full" ? "peek" : ORDER[ORDER.indexOf(snap) + 1]);
      setDrag(null);
      return;
    }
    const h = s.h - (e.clientY - s.y);
    const v = (s.y - e.clientY) / Math.max(1, performance.now() - s.t); // px/ms, + yukarı
    let target: Snap;
    if (Math.abs(v) > 0.6) {
      const i = ORDER.indexOf(snap);
      target = v > 0 ? ORDER[Math.min(2, i + 1)] : ORDER[Math.max(0, i - 1)];
    } else {
      target = ORDER.reduce((best, k) => (Math.abs(H[k] - h) < Math.abs(H[best] - h) ? k : best), "peek" as Snap);
    }
    onSnap(target);
    setDrag(null);
  };

  const onKey = useCallback(
    (e: React.KeyboardEvent) => {
      const i = ORDER.indexOf(snap);
      if (e.key === "ArrowUp") { e.preventDefault(); onSnap(ORDER[Math.min(2, i + 1)]); }
      if (e.key === "ArrowDown") { e.preventDefault(); onSnap(ORDER[Math.max(0, i - 1)]); }
    },
    [snap, onSnap],
  );

  return (
    <section
      aria-label={label}
      className={`fixed inset-x-0 bottom-0 z-[1000] flex flex-col rounded-t-2xl bg-white shadow-[0_-12px_40px_-12px_rgba(5,13,31,.35)] ${
        drag === null ? "transition-[height] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]" : ""
      } lg:inset-x-auto lg:bottom-4 lg:left-4 lg:top-[92px] lg:!h-auto lg:w-[420px] lg:rounded-2xl lg:border lg:border-slate-200/80 lg:shadow-float`}
      style={{ height }}
    >
      <button
        type="button"
        className="flex h-7 w-full shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing lg:hidden"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => { start.current = null; setDrag(null); }}
        onKeyDown={onKey}
        aria-label={`Paneli ${snap === "full" ? "küçült" : "büyüt"}`}
        aria-expanded={snap !== "peek"}
      >
        <span className="h-1.5 w-11 rounded-full bg-slate-300" />
      </button>
      <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(16px,env(safe-area-inset-bottom))] lg:pt-4">{children}</div>
    </section>
  );
}
