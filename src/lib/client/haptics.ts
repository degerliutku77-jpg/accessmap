/**
 * TİTREŞİM DİLİ
 * Ekrana bakmadan ve ses duymadan yön bulmak için (görme ve işitme engelliler, gürültülü ortam).
 * Desenler birbirinden sayı ve uzunlukla ayrılır: kısa = 100 ms civarı, uzun = 450 ms.
 * Not: Web titreşimi Android tarayıcılarında çalışır; iPhone Safari desteklemez.
 */
import type { InstructionKind } from "@/lib/guidance";
import { vibrate } from "./voice";

export type Haptic = "straight" | "left" | "right" | "uturn" | "warning" | "arrive" | "offroute";

export const HAPTICS: Record<Haptic, { pattern: number[]; label: string; desc: string }> = {
  straight: { pattern: [80], label: "Düz devam", desc: "1 kısa" },
  left: { pattern: [100, 120, 100], label: "Sola dön", desc: "2 kısa" },
  right: { pattern: [450], label: "Sağa dön", desc: "1 uzun" },
  uturn: { pattern: [450, 150, 450], label: "Geri dön", desc: "2 uzun" },
  warning: { pattern: [60, 60, 60, 60, 60, 60, 60, 60, 60], label: "Dikkat / tehlike", desc: "5 hızlı" },
  arrive: { pattern: [100, 100, 100, 100, 600], label: "Varışa ulaştın", desc: "2 kısa + 1 uzun" },
  offroute: { pattern: [450, 150, 450, 150, 450], label: "Rotadan çıktın", desc: "3 uzun" },
};

const KIND_TO_HAPTIC: Record<InstructionKind, Haptic> = {
  start: "straight",
  straight: "straight",
  "slight-left": "left",
  "slight-right": "right",
  left: "left",
  right: "right",
  uturn: "uturn",
  arrive: "arrive",
};

/** Yönergenin titreşim deseni: önce yön, uyarı varsa kısa aradan sonra tehlike deseni. */
export function hapticPattern(kind: InstructionKind, warning = false): number[] {
  const base = HAPTICS[KIND_TO_HAPTIC[kind]].pattern;
  return warning && kind !== "arrive" ? [...base, 500, ...HAPTICS.warning.pattern] : base;
}

export const vibrationSupported = () => typeof navigator !== "undefined" && "vibrate" in navigator;

export function playHaptic(h: Haptic) {
  vibrate(HAPTICS[h].pattern);
}
