/**
 * Tek dosyalık sürüm: tüm uygulama (arayüz + algoritmalar + SQLite/WebAssembly) tek bir HTML dosyasına paketlenir.
 * Derleme: npm run build:standalone  →  dist-standalone/ACCESSMAP.html
 */
import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";
import tailwind from "tailwindcss";
import autoprefixer from "autoprefixer";

const here = __dirname;
const root = path.resolve(here, "..");
const shim = (f: string) => path.join(here, "shims", f);

export default defineConfig({
  root: here,
  base: "./",
  plugins: [
    {
      name: "accessmap-browser-driver",
      enforce: "pre",
      resolveId(source, importer) {
        if (source === "./driver" && importer?.replace(/\\/g, "/").endsWith("src/lib/data/db.ts"))
          return path.join(here, "driver.browser.ts");
        if (source === "virtual:sql-wasm") return "\0virtual:sql-wasm";
        return null;
      },
      load(id) {
        if (id !== "\0virtual:sql-wasm") return null;
        const wasm = fs.readFileSync(path.join(root, "node_modules/sql.js/dist/sql-wasm.wasm"));
        return `export default ${JSON.stringify(wasm.toString("base64"))};`;
      },
    },
    react(),
    viteSingleFile(),
  ],
  resolve: {
    alias: [
      { find: /^@\//, replacement: `${root}/src/` },
      { find: "next/link", replacement: shim("link.tsx") },
      { find: "next/navigation", replacement: shim("navigation.ts") },
      { find: "next/dynamic", replacement: shim("dynamic.tsx") },
      { find: "next/server", replacement: shim("server.ts") },
    ],
  },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  css: { postcss: { plugins: [tailwind({ config: path.join(root, "tailwind.config.ts") }), autoprefixer()] } },
  build: {
    outDir: path.join(root, "dist-standalone"),
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    chunkSizeWarningLimit: 10_000,
    target: "es2020",
  },
});
