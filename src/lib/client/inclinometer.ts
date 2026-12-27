"use client";
/**
 * TELEFONLA EĞİM ÖLÇME (inklinometre)
 *
 * Telefon yüzeye düz konduğunda ivmeölçer yalnızca yerçekimini ölçer: g = (ax, ay, az).
 * Yüzey θ açısıyla eğimliyse yerçekiminin yüzeye paralel bileşeni √(ax²+ay²) = g·sinθ,
 * dik bileşeni |az| = g·cosθ olur. Eğim yüzdesi = tanθ × 100 = √(ax²+ay²) / |az| × 100.
 * Bu, telefonun yüzey üzerindeki dönüşünden bağımsız olarak yüzeyin EN DİK eğimini verir.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export interface Vec { x: number; y: number; z: number }

/** Yerçekimi vektöründen yüzey eğimi (%). bias: düz zeminde kalibrasyonla bulunan telefon sapması. */
export function tiltPercent(g: Vec, bias: { x: number; y: number } = { x: 0, y: 0 }): number {
  const h = Math.hypot(g.x - bias.x, g.y - bias.y);
  return Math.abs(g.z) < 1e-6 ? Infinity : (h / Math.abs(g.z)) * 100;
}

/** Eğim yüzdesinden derece (gösterim için) */
export const percentToDegrees = (p: number) => (Math.atan(p / 100) * 180) / Math.PI;

/** Örneklerin medyanı ve standart sapması: telefon sabit tutulmadıysa ölçüm reddedilir. */
export function summarize(samples: number[]): { median: number; std: number } {
  if (!samples.length) return { median: NaN, std: Infinity };
  const s = [...samples].sort((a, b) => a - b);
  const median = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  const std = Math.sqrt(s.reduce((a, b) => a + (b - mean) ** 2, 0) / s.length);
  return { median, std };
}

/** Ölçüm kabul eşiği: 2,5 sn boyunca eğim ±0,6 puandan fazla oynamamalı */
export const MAX_STD = 0.6;
export const SAMPLE_MS = 2500;

export type SensorState = "idle" | "needs-permission" | "active" | "unsupported" | "denied";

const BIAS_KEY = "accessmap.tiltBias.v1";

/** Canlı yerçekimi vektörü (alçak geçiren filtreyle yumuşatılmış) + ölçüm yardımcıları */
export function useInclinometer() {
  const [state, setState] = useState<SensorState>("idle");
  const [g, setG] = useState<Vec | null>(null);
  const [bias, setBias] = useState<{ x: number; y: number }>(() => {
    try {
      return JSON.parse(localStorage.getItem(BIAS_KEY) ?? "") as { x: number; y: number };
    } catch {
      return { x: 0, y: 0 };
    }
  });
  const smooth = useRef<Vec | null>(null);
  const listening = useRef(false);

  const onMotion = useCallback((e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x === null || a.y === null || a.z === null) return;
    const v = { x: a.x, y: a.y, z: a.z };
    const p = smooth.current;
    const k = 0.2;
    smooth.current = p ? { x: p.x + k * (v.x - p.x), y: p.y + k * (v.y - p.y), z: p.z + k * (v.z - p.z) } : v;
    setG(smooth.current);
    setState("active");
  }, []);

  const start = useCallback(async () => {
    if (typeof window === "undefined" || !("DeviceMotionEvent" in window)) {
      setState("unsupported");
      return;
    }
    // iOS 13+: sensör izni kullanıcı dokunuşuyla istenmeli
    const DME = window.DeviceMotionEvent as unknown as { requestPermission?: () => Promise<"granted" | "denied"> };
    let fallback: SensorState = "unsupported";
    if (typeof DME.requestPermission === "function") {
      try {
        if ((await DME.requestPermission()) === "denied") {
          setState("denied");
          return;
        }
      } catch {
        fallback = "needs-permission"; // iOS: izin yalnızca dokunuşla istenebilir
      }
    }
    if (!listening.current) {
      window.addEventListener("devicemotion", onMotion);
      listening.current = true;
    }
    // Veri gelmezse: izin gerekiyor (iOS) ya da cihazda sensör yok (masaüstü)
    setTimeout(() => setState((s) => (s === "active" ? s : fallback)), 1500);
  }, [onMotion]);

  useEffect(() => () => window.removeEventListener("devicemotion", onMotion), [onMotion]);

  /** SAMPLE_MS boyunca örnek toplar; telefon oynadıysa hata döndürür. */
  const measure = useCallback(
    () =>
      new Promise<{ ok: true; value: number } | { ok: false; reason: string }>((resolve) => {
        const samples: number[] = [];
        const t = setInterval(() => smooth.current && samples.push(tiltPercent(smooth.current, bias)), 50);
        setTimeout(() => {
          clearInterval(t);
          const { median, std } = summarize(samples);
          if (samples.length < 10) resolve({ ok: false, reason: "Sensörden yeterli veri alınamadı." });
          else if (std > MAX_STD) resolve({ ok: false, reason: "Telefon hareket etti. Yüzeye koyup kıpırdatmadan tekrar deneyin." });
          else if (median > 60) resolve({ ok: false, reason: "Telefon yüzeye düz konmamış görünüyor (ekran yukarı bakmalı)." });
          else resolve({ ok: true, value: Math.round(median * 10) / 10 });
        }, SAMPLE_MS);
      }),
    [bias],
  );

  /** Düz bir zeminde (ör. masa) telefonun kendi sapmasını sıfırlar. */
  const calibrate = useCallback(() => {
    if (!smooth.current) return false;
    const b = { x: smooth.current.x, y: smooth.current.y };
    setBias(b);
    try {
      localStorage.setItem(BIAS_KEY, JSON.stringify(b));
    } catch { /* yok say */ }
    return true;
  }, []);

  const live = g ? tiltPercent(g, bias) : null;
  return { state, start, live, g, bias, measure, calibrate };
}
