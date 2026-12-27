import { useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
const read = () => {
  const h = window.location.hash.slice(1);
  return h.startsWith("/") ? h.split("?")[0] : "/";
};

export function usePathname() {
  return useSyncExternalStore(subscribe, read, read);
}
export function useRouter() {
  return {
    push: (to: string) => { window.location.hash = to; },
    replace: (to: string) => window.location.replace(`#${to}`),
    back: () => window.history.back(),
  };
}
