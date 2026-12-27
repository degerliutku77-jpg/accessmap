"use client";
/**
 * ERİŞİLEBİLİRLİK AYARLARI, SESLİ REHBER ve GÖRSEL/TİTREŞİMLİ UYARILAR
 *
 * - Ses: tarayıcının yerleşik Web Speech API'si (speechSynthesis, tr-TR). İnternet veya anahtar gerektirmez.
 * - İşitme engelli kullanıcılar için her sesli mesaj ekranda büyük bir uyarı bandı olarak da gösterilir
 *   ve (destekleyen telefonlarda) titreşimle bildirilir.
 * - Ayarlar yalnızca bu cihazda (localStorage) saklanır.
 */
import { useSyncExternalStore } from "react";

export interface A11ySettings {
  /** Sesli rehber (konuşma) */
  voice: boolean;
  /** Konuşma hızı 0.6–1.6 */
  rate: number;
  /** Titreşimli uyarı */
  vibrate: boolean;
  /** Büyük yazı */
  largeText: boolean;
  /** Yüksek kontrast */
  highContrast: boolean;
  /** Kullanıcı ayarlara dokundu mu (profil seçimine göre otomatik açmayı engeller) */
  touched: boolean;
}

const KEY = "accessmap.a11y.v1";
const DEFAULTS: A11ySettings = { voice: false, rate: 1, vibrate: true, largeText: false, highContrast: false, touched: false };
let current: A11ySettings = DEFAULTS;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    current = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    current = DEFAULTS;
  }
  applyToDocument();
}

function applyToDocument() {
  const el = document.documentElement;
  el.classList.toggle("a11y-large", current.largeText);
  el.classList.toggle("a11y-contrast", current.highContrast);
}

export function getA11y(): A11ySettings {
  load();
  return current;
}

export function setA11y(patch: Partial<A11ySettings>, byUser = true) {
  load();
  current = { ...current, ...patch, touched: current.touched || byUser };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch { /* depolama yoksa yalnız bu oturum */ }
  applyToDocument();
  if (!current.voice) stopSpeaking();
  listeners.forEach((l) => l());
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

export function useA11y(): A11ySettings {
  return useSyncExternalStore(subscribe, getA11y, () => DEFAULTS);
}

export const speechSupported = () => typeof window !== "undefined" && "speechSynthesis" in window;

function turkishVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  return voices.find((v) => v.lang?.toLowerCase().startsWith("tr"));
}

/** Yol adı kısaltmalarını ve sembolleri seslendirmeye uygun hâle getirir. */
export function speechText(text: string): string {
  return text
    .replace(/\bSk\./g, "Sokak")
    .replace(/\bCd\./g, "Caddesi")
    .replace(/\b(Bulv|Blv)\./g, "Bulvarı")
    .replace(/\bMah\./g, "Mahallesi")
    .replace(/\s*\(demo\)/gi, "")
    .replace(/%\s?(\d+([.,]\d+)?)/g, "yüzde $1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Metni sesli okur (sesli rehber kapalıysa bir şey yapmaz). */
export function speak(text: string, opts: { interrupt?: boolean; force?: boolean } = {}): SpeechSynthesisUtterance | null {
  const s = getA11y();
  if ((!s.voice && !opts.force) || !speechSupported() || !text) return null;
  const u = new SpeechSynthesisUtterance(speechText(text));
  u.lang = "tr-TR";
  const v = turkishVoice();
  if (v) u.voice = v;
  u.rate = s.rate;
  if (opts.interrupt !== false) window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
  return u;
}

export function stopSpeaking() {
  if (speechSupported()) window.speechSynthesis.cancel();
}

export function vibrate(pattern: number | number[]) {
  if (getA11y().vibrate && typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch { /* desteklenmiyor */ }
  }
}

export type AnnounceLevel = "info" | "turn" | "warning" | "success";
export interface Announcement {
  id: number;
  text: string;
  level: AnnounceLevel;
  /** Büyük bandda gösterilecek kısa başlık (ör. "Sağa dönün") */
  title?: string;
}

const PATTERN: Record<AnnounceLevel, number[]> = { info: [60], turn: [120, 80, 120], warning: [250, 100, 250, 100, 250], success: [80, 60, 80] };
const announceListeners = new Set<(a: Announcement) => void>();
let seq = 0;

/**
 * Tek noktadan bildirim: sesli okur + titreşim + ekranda büyük uyarı bandı (işitme engelliler için)
 * + ekran okuyucular için aria-live bölgesi.
 */
export function announce(text: string, level: AnnounceLevel = "info", title?: string) {
  const a: Announcement = { id: ++seq, text, level, title };
  speak(text);
  vibrate(PATTERN[level]);
  announceListeners.forEach((l) => l(a));
}

export function onAnnounce(cb: (a: Announcement) => void) {
  announceListeners.add(cb);
  return () => {
    announceListeners.delete(cb);
  };
}

/* ---------- Sesli arama (konuşma tanıma) ---------- */

type Recognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

export function recognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

/**
 * Mikrofondan tek bir Türkçe ifade dinler. Not: Chrome/Edge'de konuşma tanıma tarayıcı üreticisinin
 * sunucusunda yapılır (internet gerekir); bu, kullanıcıya arayüzde belirtilir.
 */
export function listenOnce(): { promise: Promise<string>; cancel: () => void } {
  const w = window as unknown as Record<string, new () => Recognition>;
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  const rec = new Ctor();
  rec.lang = "tr-TR";
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  const promise = new Promise<string>((resolve, reject) => {
    let done = false;
    rec.onresult = (e) => {
      done = true;
      resolve(e.results[0]?.[0]?.transcript?.trim() ?? "");
    };
    rec.onerror = (e) => {
      done = true;
      reject(new Error(e.error === "not-allowed" ? "Mikrofon izni verilmedi." : e.error === "no-speech" ? "Ses algılanmadı." : "Sesli arama kullanılamadı."));
    };
    rec.onend = () => {
      if (!done) reject(new Error("Ses algılanmadı."));
    };
  });
  rec.start();
  return { promise, cancel: () => rec.abort() };
}
