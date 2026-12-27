/**
 * Tarayıcı içi API: uygulamanın /api/* istekleri sunucuya gitmez; Next.js'teki
 * aynı yönlendirici fonksiyonları (src/app/api/**) burada doğrudan çalıştırılır.
 */
import * as network from "@/app/api/network/route";
import * as route from "@/app/api/route/route";
import * as segment from "@/app/api/segments/[id]/route";
import * as reports from "@/app/api/reports/route";
import * as report from "@/app/api/reports/[id]/route";
import * as stats from "@/app/api/admin/stats/route";
import * as users from "@/app/api/admin/users/route";
import * as importer from "@/app/api/admin/import/route";
import * as reset from "@/app/api/admin/reset/route";
import * as template from "@/app/api/admin/template/route";
import * as benchmark from "@/app/api/benchmark/route";

type Handler = (req: Request, ctx: { params: Promise<{ id?: string }> }) => Promise<Response> | Response;
const ROUTES: [RegExp, Record<string, unknown>][] = [
  [/^\/api\/network$/, network],
  [/^\/api\/route$/, route],
  [/^\/api\/segments\/([^/]+)$/, segment],
  [/^\/api\/reports$/, reports],
  [/^\/api\/reports\/([^/]+)$/, report],
  [/^\/api\/admin\/stats$/, stats],
  [/^\/api\/admin\/users$/, users],
  [/^\/api\/admin\/import$/, importer],
  [/^\/api\/admin\/reset$/, reset],
  [/^\/api\/admin\/template$/, template],
  [/^\/api\/benchmark$/, benchmark],
];

const abortError = () => new DOMException("İstek iptal edildi", "AbortError");

export function installApiShim() {
  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!raw.startsWith("/api/")) return original(input, init);
    const url = new URL(raw, "http://accessmap.local");
    const signal = init?.signal ?? undefined;
    if (signal?.aborted) throw abortError();
    for (const [re, mod] of ROUTES) {
      const m = url.pathname.match(re);
      if (!m) continue;
      const handler = mod[(init?.method ?? "GET").toUpperCase()] as Handler | undefined;
      if (typeof handler !== "function") return new Response("Method not allowed", { status: 405 });
      const req = new Request(url.href, { method: init?.method, headers: init?.headers, body: init?.body });
      const run = Promise.resolve()
        .then(() => handler(req, { params: Promise.resolve({ id: m[1] ? decodeURIComponent(m[1]) : undefined }) }))
        .catch((e) => {
          console.error("[api]", url.pathname, e);
          return Response.json({ error: "Beklenmeyen bir hata oluştu." }, { status: 500 });
        });
      if (!signal) return run;
      return Promise.race([
        run,
        new Promise<Response>((_, reject) => signal.addEventListener("abort", () => reject(abortError()), { once: true })),
      ]);
    }
    return new Response("Not found", { status: 404 });
  };
}
