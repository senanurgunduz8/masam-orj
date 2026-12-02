/** Tek dosyalık sürümde `next/link` yerine geçer (hash yönlendirici). */
import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from "react";
import { navigate } from "../router";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string | { pathname?: string; query?: Record<string, string> };
  replace?: boolean; scroll?: boolean; prefetch?: boolean; children?: ReactNode;
};

export default function Link({ href, replace, scroll, prefetch, onClick, children, ...rest }: Props) {
  void prefetch;
  const h = typeof href === "string" ? href : `${href.pathname ?? "/"}${href.query ? `?${new URLSearchParams(href.query)}` : ""}`;
  const external = /^[a-z]+:/i.test(h);
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (external || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(h, replace);
    if (scroll !== false) window.scrollTo(0, 0);
  };
  return <a href={external ? h : `#${h}`} onClick={handle} {...rest}>{children}</a>;
}
