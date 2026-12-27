import { forwardRef, type AnchorHTMLAttributes } from "react";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; prefetch?: boolean; scroll?: boolean; replace?: boolean };

/** next/link yerine: tek dosya sürümünde sayfalar #/yol biçiminde (hash) yönlendirilir. */
const Link = forwardRef<HTMLAnchorElement, Props>(function Link({ href, prefetch: _p, scroll: _s, replace: _r, ...rest }, ref) {
  return <a ref={ref} href={href.startsWith("/") ? `#${href}` : href} {...rest} />;
});
export default Link;
