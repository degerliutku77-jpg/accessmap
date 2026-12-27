/**
 * Komut satırı benchmark: npm run benchmark [-- --pairs 100 --seed 42]
 * Demo ağında (veya ACCESSMAP_DB ile verilen veritabanında) 3 profil × N çift deney.
 * Sonuçları konsola ve data/benchmark-results.json dosyasına yazar (rapor için).
 */
import fs from "node:fs";
import path from "node:path";
import { generateDemoNetwork } from "../src/lib/data/demo";
import { RoadGraph } from "../src/lib/routing/graph";
import { runBenchmark } from "../src/lib/routing/benchmark";
import { PRESET_PROFILES } from "../src/lib/routing/profiles";

const arg = (k: string, d: number) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? Number(process.argv[i + 1]) : d;
};
const pairs = arg("pairs", 100);
const seed = arg("seed", 42);
const now = new Date("2026-12-01T00:00:00Z"); // tekrarlanabilirlik için sabit tarih

const { nodes, segments } = generateDemoNetwork();
const graph = new RoadGraph(nodes, segments);
console.log(`ACCESSMAP benchmark · DEMO ağı: ${nodes.length} düğüm, ${segments.length} segment · ${pairs} çift · tohum ${seed}\n`);

const all: Record<string, unknown> = {};
for (const [key, profile] of Object.entries(PRESET_PROFILES)) {
  const r = runBenchmark(graph, profile, pairs, seed, now);
  all[key] = r;
  console.log(`▶ ${profile.name}  (karşılaştırılabilir çift: ${r.comparablePairs}/${r.pairs})`);
  console.table(
    r.rows.map((x) => ({
      Algoritma: x.algorithm,
      "Başarı %": +(x.successRate * 100).toFixed(1),
      "Ort. uzunluk m": Math.round(x.avgLength),
      "Uygunsuz rota %": +(x.unsafeRouteRate * 100).toFixed(1),
      "Ort. uygunsuz seg": +x.avgUnsuitable.toFixed(2),
      "Bilinmeyen %": +(x.avgUnknownRatio * 100).toFixed(1),
      "Kriter karşılama %": +(x.avgCriteriaRate * 100).toFixed(1),
      "Genişletilen düğüm": Math.round(x.avgExpanded),
      "Süre ms": +x.avgTimeMs.toFixed(3),
    })),
  );
}
const out = path.join(process.cwd(), "data", "benchmark-results.json");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), pairs, seed, results: all }, null, 2));
console.log(`\nSonuçlar kaydedildi: ${out}`);
