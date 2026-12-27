import { lazy, Suspense, type ComponentType } from "react";

/** next/dynamic yerine: React.lazy + Suspense (tek dosyada sunucu tarafı oluşturma yok). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function dynamic<P>(loader: () => Promise<any>, opts?: { loading?: ComponentType; ssr?: boolean }) {
  const Lazy = lazy(() => loader().then((m) => ({ default: m?.default ?? m })));
  const Fallback = opts?.loading;
  return function Dynamic(props: P) {
    return (
      <Suspense fallback={Fallback ? <Fallback /> : null}>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <Lazy {...(props as any)} />
      </Suspense>
    );
  };
}
