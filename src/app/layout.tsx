import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { I18nBoot } from "@/components/I18nBoot";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { NavBar } from "@/components/NavBar";

const font = Plus_Jakarta_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: "ACCESSMAP – Engelsiz Yaşam Haritası",
  description: "Tekerlekli sandalye kullanıcıları için Türkiye geneli erişilebilirlik odaklı akıllı rota sistemi (TeknoAkademi)",
  applicationName: "ACCESSMAP",
  appleWebApp: { capable: true, title: "ACCESSMAP", statusBarStyle: "black-translucent" },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b1a3a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" className={font.variable}>
      <body className="flex min-h-[100dvh] flex-col">
        <a href="#main" className="skip-link">İçeriğe geç</a>
        <I18nBoot />
        <NavBar />
        <main id="main" className="flex flex-1 flex-col">{children}</main>
      </body>
    </html>
  );
}
