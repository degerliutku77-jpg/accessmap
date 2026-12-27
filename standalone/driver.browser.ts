/**
 * Veritabanı sürücüsü (tek dosya / tarayıcı sürümü): sql.js = SQLite'ın WebAssembly derlemesi.
 * Veritabanı tarayıcının IndexedDB deposuna kaydedilir; sunucu veya kurulum gerekmez.
 */
import initSqlJs, { type Database, type SqlJsStatic, type Statement } from "sql.js";
// @ts-expect-error – derleme sırasında üretilen sanal modül (vite.config.ts)
import wasmBase64 from "virtual:sql-wasm";
import { withTransaction, type Db, type Stmt } from "@/lib/data/dbTypes";

export type { Db, Stmt };

const IDB_NAME = "accessmap";
const STORE = "db";
const KEY = "main";

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(IDB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function loadBytes(): Promise<Uint8Array | null> {
  try {
    const d = await idb();
    return await new Promise((resolve) => {
      const q = d.transaction(STORE).objectStore(STORE).get(KEY);
      q.onsuccess = () => resolve((q.result as Uint8Array | undefined) ?? null);
      q.onerror = () => resolve(null);
    });
  } catch {
    return null; // ör. gizli sekme: yalnızca bellekte çalışır
  }
}
async function saveBytes(bytes: Uint8Array) {
  try {
    const d = await idb();
    d.transaction(STORE, "readwrite").objectStore(STORE).put(bytes, KEY);
  } catch {
    /* kalıcı depolama yoksa sessizce bellekte devam et */
  }
}

let SQL: SqlJsStatic | null = null;
let initial: Uint8Array | null = null;

/** Uygulama açılmadan önce bir kez çağrılır (WebAssembly yükleme asenkron). */
export async function initBrowserDb() {
  const wasmBinary = Uint8Array.from(atob(wasmBase64 as string), (c) => c.charCodeAt(0));
  [SQL, initial] = await Promise.all([initSqlJs({ wasmBinary } as never), loadBytes()]);
}

/** Tüm kayıtlı veriyi siler (yönetici "her şeyi sıfırla" için gerekmez; bozuk veri kurtarma amaçlı). */
export async function clearBrowserDb() {
  try {
    const d = await idb();
    d.transaction(STORE, "readwrite").objectStore(STORE).delete(KEY);
  } catch { /* yok say */ }
}

const READ_ONLY = /^\s*(SELECT|WITH|PRAGMA\s+table_info)/i;
const norm = (a: unknown[]) =>
  a.map((v) => (v === undefined ? null : typeof v === "bigint" ? Number(v) : typeof v === "boolean" ? (v ? 1 : 0) : v)) as never[];

export function openDefaultDb(): Db {
  if (!SQL) throw new Error("initBrowserDb() çağrılmadan veritabanı açılamaz");
  const db: Database = new SQL.Database(initial ?? undefined);
  initial = null;
  db.run("PRAGMA foreign_keys = ON");

  const cache = new Map<string, Statement>();
  const stmt = (sql: string) => {
    let s = cache.get(sql);
    if (!s) cache.set(sql, (s = db.prepare(sql)));
    return s;
  };

  // Yazmalar biriktirilip kısa bir gecikmeyle IndexedDB'ye kaydedilir.
  let timer: number | undefined;
  const flush = () => {
    timer = undefined;
    for (const s of cache.values()) s.free(); // export() hazır ifadeleri geçersiz kılar
    cache.clear();
    const bytes = db.export();
    db.run("PRAGMA foreign_keys = ON");
    void saveBytes(bytes);
  };
  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(flush, 800);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && timer !== undefined) {
      window.clearTimeout(timer);
      flush();
    }
  });

  return {
    prepare(sql: string): Stmt {
      const write = !READ_ONLY.test(sql);
      return {
        run(...a) {
          stmt(sql).run(norm(a));
          const changes = db.getRowsModified();
          const lastInsertRowid = Number(stmt("SELECT last_insert_rowid() id").getAsObject({}).id ?? 0);
          if (write) schedule();
          return { changes, lastInsertRowid };
        },
        get(...a) {
          const s = stmt(sql);
          s.bind(norm(a));
          const row = s.step() ? s.getAsObject() : undefined;
          s.reset();
          return row;
        },
        all(...a) {
          const s = stmt(sql);
          s.bind(norm(a));
          const out: unknown[] = [];
          while (s.step()) out.push(s.getAsObject());
          s.reset();
          return out;
        },
      };
    },
    exec(sql: string) {
      db.exec(sql);
      if (!READ_ONLY.test(sql)) schedule();
    },
    transaction: withTransaction((sql) => db.exec(sql), schedule),
  };
}
