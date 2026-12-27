/**
 * Veritabanı sürücüsü (Node.js sürümü): yerleşik node:sqlite – derleme veya ek paket gerektirmez.
 * Tek dosyalık tarayıcı sürümünde bu modül standalone/driver.browser.ts (sql.js / WebAssembly) ile değiştirilir.
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { withTransaction, type Db, type Stmt } from "./dbTypes";

export type { Db, Stmt };

export function openDefaultDb(): Db {
  const file = process.env.ACCESSMAP_DB ?? path.join(process.cwd(), "data", "accessmap.db");
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const d = new DatabaseSync(file);
  d.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  return {
    prepare: (sql) => d.prepare(sql) as unknown as Stmt,
    exec: (sql) => d.exec(sql),
    transaction: withTransaction((sql) => d.exec(sql)),
  };
}
