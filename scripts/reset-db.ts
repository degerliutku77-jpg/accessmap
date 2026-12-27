/** Veritabanını silip DEMO verisiyle yeniden oluşturur: npm run db:reset */
import { resetDatabase } from "../src/lib/data/db";
resetDatabase();
console.log("Veritabanı sıfırlandı, DEMO verisi yüklendi.");
