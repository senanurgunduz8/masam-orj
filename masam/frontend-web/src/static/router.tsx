"use client";

/**
 * Tek dosyalık sürüm için hash tabanlı yönlendirici (file:// altında da çalışır).
 * Adresler "#/learning/online/on1?tab=x" biçimindedir. `next/link` ve
 * `next/navigation` bu dosyadaki karşılıklarına yönlendirilir (shims/).
 */
import { createContext, useContext, useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import Cockpit from "@/app/page";
import Login from "@/app/login/page";
import Shifts from "@/app/shifts/page";
import Evaluation from "@/app/evaluation/page";
import Coaching from "@/app/coaching/page";
import Learning from "@/app/learning/page";
import LearningLegacy from "@/app/learning/[id]/page";
import Online from "@/app/learning/online/[id]/page";
import Classroom from "@/app/learning/classroom/[id]/page";
import Micro from "@/app/learning/micro/[id]/page";
import Community from "@/app/community/page";
import Rewards from "@/app/rewards/page";
import Team from "@/app/team/page";

const ROUTES: { pattern: string; Component: ComponentType }[] = [
  { pattern: "/", Component: Cockpit },
  { pattern: "/login", Component: Login },
  { pattern: "/shifts", Component: Shifts },
  { pattern: "/evaluation", Component: Evaluation },
  { pattern: "/coaching", Component: Coaching },
  { pattern: "/learning", Component: Learning },
  { pattern: "/learning/online/:id", Component: Online },
  { pattern: "/learning/classroom/:id", Component: Classroom },
  { pattern: "/learning/micro/:id", Component: Micro },
  { pattern: "/learning/:id", Component: LegacyPlayer },
  { pattern: "/community", Component: Community },
  { pattern: "/rewards", Component: Rewards },
  { pattern: "/team", Component: Team },
];

/**
 * Eski oynatıcı sayfası Next 15 tarzı `params: Promise` bekler. React'in `use()`
 * çağrısı askıya alınmadan okuyabilsin diye önceden "çözülmüş" bir thenable verilir.
 */
function LegacyPlayer() {
  const { params } = useRoute();
  const id = params.id;
  const p = useMemo(() => Object.assign(Promise.resolve({ id }), { status: "fulfilled", value: { id } }), [id]);
  return <LearningLegacy params={p} />;
}

function match(path: string) {
  const parts = path.split("/").filter(Boolean);
  for (const r of ROUTES) {
    const pp = r.pattern.split("/").filter(Boolean);
    if (pp.length !== parts.length) continue;
    const params: Record<string, string> = {};
    if (pp.every((p, i) => (p.startsWith(":") ? ((params[p.slice(1)] = decodeURIComponent(parts[i])), true) : p === parts[i]))) return { ...r, params };
  }
  return { ...ROUTES[0], params: {} };
}

const read = () => {
  const h = window.location.hash.replace(/^#/, "") || "/";
  const [path, query = ""] = h.split("?");
  return { path: path || "/", query };
};

interface RouterState { path: string; query: string; params: Record<string, string>; Component: ComponentType }
const Ctx = createContext<RouterState | null>(null);

export function navigate(href: string, replace = false) {
  const target = `#${href.startsWith("/") ? href : `/${href}`}`;
  if (replace) window.history.replaceState(null, "", target);
  else window.history.pushState(null, "", target);
  window.dispatchEvent(new Event("masam:navigate"));
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [loc, setLoc] = useState(read);
  useEffect(() => {
    const on = () => setLoc(read());
    window.addEventListener("hashchange", on);
    window.addEventListener("popstate", on);
    window.addEventListener("masam:navigate", on);
    return () => { window.removeEventListener("hashchange", on); window.removeEventListener("popstate", on); window.removeEventListener("masam:navigate", on); };
  }, []);
  const value = useMemo(() => { const m = match(loc.path); return { path: loc.path, query: loc.query, params: m.params, Component: m.Component }; }, [loc]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRoute() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useRoute outside RouterProvider");
  return v;
}
