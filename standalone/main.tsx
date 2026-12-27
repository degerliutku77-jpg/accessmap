import "leaflet/dist/leaflet.css";
import "@/app/globals.css";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { installApiShim } from "./api";
import { initBrowserDb } from "./driver.browser";
import { startTranslation, tr } from "@/lib/i18n";

startTranslation();

const root = document.getElementById("root")!;

initBrowserDb()
  .then(() => {
    installApiShim();
    createRoot(root).render(<App />);
  })
  .catch((e) => {
    console.error(e);
    root.innerHTML = tr(
      '<div style="padding:24px;font-family:system-ui"><h1>ACCESSMAP açılamadı</h1><p>Tarayıcınız WebAssembly desteklemiyor olabilir. Güncel Chrome, Edge, Safari veya Firefox ile deneyin.</p></div>');
  });
