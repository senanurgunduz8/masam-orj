/** Tek dosyalık sürümde `next/navigation` yerine geçer (hash yönlendirici). */
import { useMemo } from "react";
import { navigate, useRoute } from "../router";

const router = {
  push: (href: string) => { navigate(href); window.scrollTo(0, 0); },
  replace: (href: string, opts?: { scroll?: boolean }) => { navigate(href, true); if (opts?.scroll !== false) window.scrollTo(0, 0); },
  back: () => window.history.back(),
  forward: () => window.history.forward(),
  refresh: () => {},
  prefetch: () => {},
};

export function useRouter() { return router; }
export function usePathname() { return useRoute().path; }
export function useSearchParams() { const { query } = useRoute(); return useMemo(() => new URLSearchParams(query), [query]); }
export function useParams<T extends Record<string, string> = Record<string, string>>() { return useRoute().params as T; }
export function redirect(href: string) { navigate(href, true); }
export function notFound() { navigate("/", true); }
