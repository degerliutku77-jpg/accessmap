import type { MetadataRoute } from "next";

/** Web uygulaması bildirimi: telefonda "Ana ekrana ekle" ile uygulama gibi açılır (yine de bir web uygulamasıdır – SW01). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ACCESSMAP – Engelsiz Yaşam Haritası",
    short_name: "ACCESSMAP",
    description: "Tekerlekli sandalye kullanıcıları için erişilebilir rota",
    start_url: "/",
    display: "standalone",
    background_color: "#0b1a3a",
    theme_color: "#0b1a3a",
    lang: "tr",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
