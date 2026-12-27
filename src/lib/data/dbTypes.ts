/** Sürücüden bağımsız veritabanı arayüzü (Node: node:sqlite, tarayıcı: sql.js). */
export interface Stmt {
  run(...args: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  get(...args: unknown[]): unknown;
  all(...args: unknown[]): unknown[];
}
export interface Db {
  prepare(sql: string): Stmt;
  exec(sql: string): void;
  /** better-sqlite3 tarzı: fonksiyonu tek işlemde çalıştıran bir fonksiyon döndürür (iç içe çağrı güvenli). */
  transaction<T>(fn: () => T): () => T;
}

export function withTransaction(exec: (sql: string) => void, after?: () => void) {
  let depth = 0;
  return <T>(fn: () => T) => () => {
    if (depth > 0) return fn();
    depth++;
    exec("BEGIN");
    try {
      const r = fn();
      exec("COMMIT");
      after?.();
      return r;
    } catch (e) {
      exec("ROLLBACK");
      throw e;
    } finally {
      depth--;
    }
  };
}
