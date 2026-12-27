"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, LayoutDashboard, Map, UserCog } from "lucide-react";
import { Logo } from "./ui/Logo";

export const NAV_LINKS = [
  { href: "/", label: "Harita", icon: Map },
  { href: "/profile", label: "Profilim", icon: UserCog },
  { href: "/benchmark", label: "Algoritma Testi", icon: BarChart3 },
  { href: "/admin", label: "Yönetici", icon: LayoutDashboard },
];

/** Üst gezinme çubuğu. Harita sayfasında gizlenir (harita tam ekran, kendi yüzen menüsü var). */
export function NavBar() {
  const path = usePathname();
  if (path === "/") return null;
  return (
    <header className="sticky top-0 z-[1100] border-b border-white/10 bg-navy-900/95 text-white backdrop-blur-xl" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <nav className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:flex-nowrap sm:px-6" aria-label="Ana menü">
        <Link href="/" aria-label="ACCESSMAP haritaya dön"><Logo dark /></Link>
        <ul className="-mx-1 flex w-full gap-1 overflow-x-auto px-1 [scrollbar-width:none] sm:mx-0 sm:w-auto sm:flex-1 sm:justify-end sm:px-0">
          {NAV_LINKS.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-2xl px-3.5 text-sm font-semibold transition-all ${
                    active ? "bg-white text-navy-900 shadow" : "text-slate-200 hover:bg-white/10"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" aria-hidden />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
