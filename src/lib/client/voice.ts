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
import { getLang, speechLang, tr } from "@/lib/i18n";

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
  /** Seçilen ses (boş: en doğal Türkçe ses otomatik seçilir) */
  voiceURI: string;
  /** Mesajlardan önce kısa uyarı tonu */
  earcons: boolean;
}

const KEY = "accessmap.a11y.v1";
const DEFAULTS: A11ySettings = { voice: false, rate: 1, vibrate: true, largeText: false, highContrast: false, touched: false, voiceURI: "", earcons: true };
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

/* ---------- Ses seçimi: en doğal Türkçe ses ---------- */

let voiceCache: SpeechSynthesisVoice[] = [];
const voiceListeners = new Set<() => void>();
function refreshVoices() {
  voiceCache = window.speechSynthesis.getVoices();
  voiceListeners.forEach((l) => l());
}
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  refreshVoices();
  // Tarayıcılar ses listesini geç yükler; yüklenmeden konuşulursa yanlış dilde ses seçilebilir.
  window.speechSynthesis.addEventListener?.("voiceschanged", refreshVoices);
}

/** Arayüz dilindeki sesler (Türkçe ya da İngilizce) */
const langMatch = (v: SpeechSynthesisVoice) => v.lang?.toLowerCase().replace("_", "-").startsWith(getLang());

/** Ses kalitesi puanı: sinirsel/doğal sesler > gelişmiş > Google > diğer */
function voiceScore(v: SpeechSynthesisVoice): number {
  let s = 0;
  if (/natural|neural|online/i.test(v.name)) s += 50;
  if (/premium|enhanced|gelişmiş|siri/i.test(v.name)) s += 40;
  if (/google/i.test(v.name)) s += 30;
  if (v.lang?.toLowerCase().replace("_", "-") === speechLang().toLowerCase()) s += 5;
  return s;
}

/** Cihazdaki Türkçe sesler, en doğal olan başta */
export function turkishVoices(): SpeechSynthesisVoice[] {
  return voiceCache.filter(langMatch).sort((a, b) => voiceScore(b) - voiceScore(a));
}

export function useTurkishVoices(): SpeechSynthesisVoice[] {
  return useSyncExternalStore(
    (cb) => {
      voiceListeners.add(cb);
      return () => {
        voiceListeners.delete(cb);
      };
    },
    () => voiceCache,
    () => voiceCache,
  ).filter(langMatch).sort((a, b) => voiceScore(b) - voiceScore(a));
}

function pickVoice(): SpeechSynthesisVoice | undefined {
  const list = turkishVoices();
  const chosen = getA11y().voiceURI;
  return (chosen && list.find((v) => v.voiceURI === chosen)) || list[0];
}

/* ---------- Uyarı tonları (earcon): Web Audio ile üretilir, dosya gerekmez ---------- */

export type Earcon = "info" | "turn" | "warning" | "success";
const TONES: Record<Earcon, [number, number][]> = {
  info: [[740, 0.12]],
  turn: [[660, 0.1], [880, 0.16]],
  warning: [[440, 0.16], [0, 0.06], [440, 0.2]],
  success: [[523, 0.1], [659, 0.1], [784, 0.2]],
};
let audioCtx: AudioContext | null = null;

/** Kısa, yumuşak uyarı tonu çalar; tonun süresini (ms) döndürür. */
export function playEarcon(kind: Earcon): number {
  if (!getA11y().earcons || typeof window === "undefined") return 0;
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return 0;
    audioCtx ??= new Ctx();
    if (audioCtx.state === "suspended") void audioCtx.resume();
    let t = audioCtx.currentTime + 0.02;
    for (const [freq, dur] of TONES[kind]) {
      if (freq > 0) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.18, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      }
      t += dur;
    }
    return Math.round((t - audioCtx.currentTime) * 1000);
  } catch {
    return 0;
  }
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
export function speak(text: string, opts: { interrupt?: boolean; force?: boolean; earcon?: Earcon } = {}): SpeechSynthesisUtterance | null {
  const s = getA11y();
  if ((!s.voice && !opts.force) || !speechSupported() || !text) return null;
  const synth = window.speechSynthesis;
  if (opts.interrupt !== false) synth.cancel();
  const voice = pickVoice();
  // Cümle cümle okut: daha doğal duraklar ve uzun metinlerde bazı tarayıcıların kesilme hatasını önler.
  const parts = speechText(tr(text)).split(/(?<=[.!?…])\s+/).filter(Boolean);
  const utterances = parts.map((part) => {
    const u = new SpeechSynthesisUtterance(part);
    u.lang = voice?.lang ?? speechLang();
    if (voice) u.voice = voice;
    u.rate = s.rate;
    u.pitch = 1;
    return u;
  });
  const delay = opts.earcon ? playEarcon(opts.earcon) : 0;
  const start = () => utterances.forEach((u) => synth.speak(u));
  if (delay > 0) setTimeout(start, delay + 60);
  else start();
  return utterances[utterances.length - 1] ?? null;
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
  if (getA11y().voice) speak(text, { earcon: level });
  else if (level === "turn" || level === "warning") playEarcon(level);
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
  rec.lang = speechLang();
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
