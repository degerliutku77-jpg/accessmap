import { useEffect } from "react";
import { NavBar } from "@/components/NavBar";
import HomePage from "@/app/page";
import ProfilePage from "@/app/profile/page";
import BenchmarkPage from "@/app/benchmark/page";
import AdminPage from "@/app/admin/page";
import { usePathname } from "./shims/navigation";

const PAGES: Record<string, () => JSX.Element> = {
  "/profile": ProfilePage,
  "/benchmark": BenchmarkPage,
  "/admin": AdminPage,
};

export function App() {
  const path = usePathname();
  const Page = PAGES[path] ?? HomePage;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);
  return (
    <>
      <a
        href="#main"
        className="skip-link"
        onClick={(e) => {
          e.preventDefault(); // hash yönlendirmesini bozmadan ana içeriğe odaklan
          document.getElementById("main")?.focus();
        }}
      >
        İçeriğe geç
      </a>
      <NavBar />
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        <Page />
      </main>
    </>
  );
}
