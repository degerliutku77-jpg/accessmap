"use client";
/**
 * Yer arama (OpenStreetMap Nominatim).
 * Nominatim kullanım politikası gereği otomatik tamamlama YAPILMAZ:
 * istek yalnızca kullanıcı "Ara"ya bastığında gönderilir, sonuçlar Türkiye ile sınırlıdır.
 */
import { Loader2, MapPin, Menu, Mic, Search, X } from "lucide-react";
import { announce, listenOnce, recognitionSupported } from "@/lib/client/voice";
import { useRef, useState } from "react";

export interface Place {
  id: string;
  name: string;
  detail: string;
  lat: number;
  lng: number;
  bounds: [[number, number], [number, number]] | null;
}

interface NominatimItem {
  place_id: number;
  lat: string;
  lon: string;
  display_name: string;
  name?: string;
  boundingbox?: [string, string, string, string];
}

export async function searchPlaces(q: string, signal?: AbortSignal): Promise<Place[]> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("q", q);
  url.searchParams.set("countrycodes", "tr");
  url.searchParams.set("limit", "6");
  url.searchParams.set("accept-language", "tr");
  const res = await fetch(url, { signal, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Arama hizmeti yanıt vermedi (${res.status})`);
  const items = (await res.json()) as NominatimItem[];
  return items.map((it) => {
    const parts = it.display_name.split(",").map((x) => x.trim());
    const bb = it.boundingbox?.map(Number);
    return {
      id: String(it.place_id),
      name: it.name || parts[0],
      detail: parts.slice(it.name ? 1 : 1, 4).join(", "),
      lat: Number(it.lat),
      lng: Number(it.lon),
      bounds: bb && bb.every(Number.isFinite) ? [[bb[0], bb[2]], [bb[1], bb[3]]] : null,
    };
  });
}

export function SearchBar({ onMenu, onPick }: { onMenu: () => void; onPick: (p: Place) => void }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Place[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [listening, setListening] = useState(false);
  const [canListen] = useState(() => recognitionSupported());

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await runSearch(q.trim());
  }

  /** Mikrofondan dinler; sonuç bulunursa ilk yeri seçip sesli bildirir (görme engelliler için). */
  async function voiceSearch() {
    if (listening) return;
    setListening(true);
    setError(null);
    announce("Dinliyorum. Gitmek istediğiniz yeri söyleyin.", "info");
    try {
      const text = await listenOnce().promise;
      setQ(text);
      const r = await runSearch(text);
      if (r?.length) {
        onPick(r[0]);
        setResults(null);
        announce(`${r[0].name} bulundu ve haritada gösteriliyor.`, "success");
      } else {
        announce(`"${text}" için sonuç bulunamadı.`, "warning");
      }
    } catch (err) {
      setError((err as Error).message);
      announce((err as Error).message, "warning");
    } finally {
      setListening(false);
    }
  }

  async function runSearch(text: string): Promise<Place[] | null> {
    if (text.length < 2) return null;
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setBusy(true);
    setError(null);
    try {
      const r = await searchPlaces(text, ac.signal);
      setResults(r);
      if (!r.length) setError("Türkiye içinde sonuç bulunamadı. Farklı yazmayı deneyin (ör. 'Kızılay Ankara').");
      return r;
    } catch (err) {
      if ((err as Error).name !== "AbortError") setError("Arama yapılamadı. İnternet bağlantınızı kontrol edin.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  const clear = () => {
    setQ("");
    setResults(null);
    setError(null);
    inputRef.current?.focus();
  };

  return (
    <div className="pointer-events-auto relative">
      <form role="search" onSubmit={submit} className="glass flex h-14 items-center gap-1 rounded-2xl pl-1.5 pr-1.5">
        <button type="button" onClick={onMenu} className="btn-icon h-11 w-11 text-navy-800 hover:bg-slate-100" aria-label="Menüyü aç">
          <Menu className="h-[22px] w-[22px]" />
        </button>
        <label htmlFor="place-search" className="sr-only">Türkiye'de yer ara</label>
        <input
          ref={inputRef}
          id="place-search"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Türkiye'de yer, adres ara…"
          className="h-full min-w-0 flex-1 bg-transparent text-[15px] font-medium text-navy-900 placeholder:text-slate-400 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {q && !busy && (
          <button type="button" onClick={clear} className="btn-icon h-10 w-10 text-slate-400 hover:text-slate-600" aria-label="Aramayı temizle">
            <X className="h-5 w-5" />
          </button>
        )}
        {canListen && (
          <button type="button" onClick={voiceSearch} className={`btn-icon h-10 w-10 ${listening ? "animate-pulse bg-red-600 text-white" : "text-navy-800 hover:bg-slate-100"}`} aria-label={listening ? "Dinleniyor" : "Sesli arama"} aria-pressed={listening}>
            <Mic className="h-5 w-5" />
          </button>
        )}
        <button type="submit" className="btn-icon h-11 w-11 bg-teal-600 text-white hover:bg-teal-700" aria-label="Ara" disabled={busy}>
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Search className="h-5 w-5" />}
        </button>
      </form>

      {(results?.length || error) && (
        <div className="glass absolute inset-x-0 top-[62px] max-h-[55vh] animate-fade-in overflow-y-auto rounded-2xl p-1.5" role="region" aria-label="Arama sonuçları" aria-live="polite">
          {error && <p className="p-3 text-sm text-slate-600">{error}</p>}
          <ul>
            {results?.map((r) => (
              <li key={r.id}>
                <button
                  className="flex w-full items-start gap-3 rounded-xl p-2.5 text-left transition hover:bg-teal-50 active:bg-teal-100"
                  onClick={() => { onPick(r); setResults(null); setQ(r.name); }}
                >
                  <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-600"><MapPin className="h-5 w-5" aria-hidden /></span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-navy-900">{r.name}</span>
                    <span className="block truncate text-xs text-slate-500">{r.detail}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="px-3 pb-1.5 pt-1 text-[10px] text-slate-400">Arama: © OpenStreetMap katkıcıları · Nominatim</p>
        </div>
      )}
    </div>
  );
}
