"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSession } from "@/lib/session";
import { useTraining } from "@/lib/training-store";
import { relative, roleLabel } from "@/lib/format";
import type { Role } from "@/lib/types";
import { AskMasam } from "./AskMasam";
import { MasamLogo, MasamMark } from "./Logo";
import { Avatar, Icon, ProgressRing, cx } from "./ui";

const NAV: { href: string; label: string; icon: string; roles?: Role[]; byViewRole?: boolean }[] = [
  { href: "/", label: "Kokpitim", icon: "space_dashboard" },
  { href: "/shifts", label: "Vardiya & Planlama", icon: "calendar_clock" },
  // Çağrı Değerlendirme Planlama'ya kapalı; görünürlük Eğitim/Kalite demo rolüne (viewRole) göre belirlenir.
  { href: "/evaluation", label: "Çağrı Değerlendirme", icon: "fact_check", roles: ["Agent", "TeamLeader", "Quality", "HQ"], byViewRole: true },
  { href: "/coaching", label: "Koçluk", icon: "psychology" },
  { href: "/learning", label: "Eğitim", icon: "school" },
  { href: "/community", label: "Topluluk & Kudos", icon: "diversity_3" },
  { href: "/rewards", label: "Ödül Mağazası", icon: "redeem" },
  { href: "/team", label: "Takım & Yönetici Analitiği", icon: "analytics", roles: ["TeamLeader", "Planning", "Quality", "HQ"] },
];

/** Role simulation (PRD §7 step 3): one representative seeded user per role. */
const ROLE_SWITCH: { role: Role; label: string; employeeNo: string }[] = [
  { role: "Agent", label: "MT", employeeNo: "A1001" },
  { role: "TeamLeader", label: "TL", employeeNo: "TL100" },
  { role: "Planning", label: "Planlama", employeeNo: "P001" },
  { role: "Quality", label: "Kalite", employeeNo: "Q001" },
  { role: "HQ", label: "Yönetici", employeeNo: "HQ001" },
];

function Sidebar() {
  const { user, login, toast } = useSession();
  const { viewRole } = useTraining();
  const pathname = usePathname();
  const router = useRouter();
  if (!user) return null;

  const switchRole = async (employeeNo: string) => {
    try {
      const u = await login(employeeNo);
      toast(`${u.fullName} olarak geçiş yapıldı`, roleLabel[u.role], "success");
      router.push("/");
    } catch (e) { toast("Geçiş başarısız", e instanceof Error ? e.message : undefined, "error"); }
  };

  return (
    <aside className="hidden md:flex w-[240px] shrink-0 bg-surface-card border-r border-outline-variant min-h-screen flex-col justify-between p-gutter-lg sticky top-0 h-screen">
      <div className="flex flex-col gap-gutter-xl">
        <Link href="/" aria-label="Masam ana sayfa" className="px-1">
          <MasamLogo />
        </Link>

        <div className="bg-surface-subtle border border-outline-variant rounded-md p-2.5 flex items-center gap-2.5">
          <ProgressRing value={user.xpIntoLevel / user.xpPerLevel}>
            <Avatar name={user.fullName} size={32} />
          </ProgressRing>
          <div className="min-w-0">
            <p className="font-title text-label-lg text-on-surface truncate">{user.fullName}</p>
            {user.role === "Agent"
              ? <p className="font-label text-label-sm text-on-amber-container bg-amber-container px-2 py-0.5 rounded-full inline-block mt-1 tabular-nums whitespace-nowrap">Lvl {user.level} • {user.xp.toLocaleString("tr-TR")} XP</p>
              : <p className="font-label text-label-sm text-on-primary-container bg-primary-container px-2 py-0.5 rounded-full inline-block mt-1 whitespace-nowrap">{roleLabel[user.role]}</p>}
          </div>
        </div>

        <nav aria-label="Ana menü" className="flex flex-col gap-gutter-xs">
          {NAV.filter((n) => !n.roles || n.roles.includes(n.byViewRole ? viewRole : user.role)).map((n) => {
            const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined}
                className={cx("flex items-center gap-gutter-md px-3 py-2 rounded transition-colors duration-state-change",
                  active ? "bg-primary-container text-on-primary-container" : "text-on-surface-subtle hover:bg-surface-subtle hover:text-on-surface")}>
                <Icon name={n.icon} filled={active} className="text-[20px]" />
                <span className="font-label text-label-lg">{n.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="pt-gutter-lg border-t border-outline-variant flex flex-col gap-gutter-sm">
        <span className="font-label text-label-sm text-on-surface-muted uppercase">Rol Görünümü (Demo)</span>
        <div className="grid grid-cols-2 gap-1 p-1 rounded bg-surface-muted" role="group" aria-label="Rol değiştirici">
          {ROLE_SWITCH.map((r, i) => (
            <button key={r.role} type="button" onClick={() => switchRole(r.employeeNo)}
              className={cx("px-2 py-1.5 rounded-sm font-label text-label-sm text-center transition-colors duration-state-change",
                i === ROLE_SWITCH.length - 1 && "col-span-2",
                user.role === r.role ? "bg-surface-card text-on-surface shadow-sm" : "text-on-surface-muted hover:text-on-surface")}>
              {r.label}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}

function Notifications() {
  const { notifications, unread, markAllRead } = useSession();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const icon = (t: string) => ({ critical: "priority_high", coaching: "psychology", kudos: "favorite", shift: "calendar_clock", training: "school", "training-slot": "event_upcoming", reward: "redeem", level: "military_tech", moderation: "shield" } as Record<string, string>)[t] ?? "notifications";

  return (
    <div className="relative" ref={ref}>
      <button type="button" aria-label={`Bildirimler (${unread} okunmamış)`} onClick={() => setOpen((o) => !o)}
        className="relative inline-flex items-center justify-center w-9 h-9 rounded bg-surface-card text-on-surface-subtle border border-outline-variant hover:bg-surface-subtle hover:text-on-surface">
        <Icon name="notifications" className="text-[20px]" />
        {unread > 0 && <span className="absolute -top-1.5 -right-1.5 inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-error text-on-error font-label text-label-sm tabular-nums">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-96 max-h-[480px] overflow-y-auto bg-surface-card border border-outline-variant rounded-md shadow-xl z-30">
          <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant">
            <span className="font-title text-title-md">Bildirimler</span>
            {unread > 0 && <button type="button" className="font-label text-label-sm text-primary hover:underline" onClick={markAllRead}>Tümünü okundu yap</button>}
          </div>
          {notifications.length === 0 && <p className="p-4 font-body text-body-sm text-on-surface-muted">Bildirim yok.</p>}
          {notifications.map((n) => (
            <Link key={n.id} href={n.link ?? "/"} onClick={() => setOpen(false)}
              className={cx("flex gap-3 px-4 py-3 border-b border-outline-variant last:border-0 hover:bg-surface-subtle", !n.read && "bg-primary-container/30")}>
              <Icon name={icon(n.type)} className={cx("text-[20px] mt-0.5", n.type === "critical" ? "text-error" : "text-primary")} />
              <div className="min-w-0">
                <p className="font-label text-label-lg text-on-surface">{n.title}</p>
                <p className="font-body text-body-sm text-on-surface-muted line-clamp-2">{n.body}</p>
                <p className="font-mono text-mono-sm text-text-muted mt-0.5">{relative(n.createdAtUtc)}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function Shell({ title, badge, children }: { title: string; badge?: ReactNode; children: ReactNode }) {
  const { logout } = useSession();
  const router = useRouter();
  return (
    <div className="min-h-screen flex bg-surface">
      <Sidebar />
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-surface-card border-b border-outline-variant px-page-pad py-3.5 flex flex-wrap items-center justify-between gap-gutter-lg">
          <div className="flex flex-wrap items-center gap-gutter-lg">
            {/* Sidebar (with the full logo) is hidden on small screens; keep the mark in the same top-left spot. */}
            <Link href="/" aria-label="Masam ana sayfa" className="md:hidden"><MasamMark size={36} /></Link>
            <h1 className="font-headline text-headline-md text-on-surface">{title}</h1>
            {badge}
          </div>
          <div className="flex items-center gap-gutter-md">
            <Notifications />
            <button type="button" aria-label="Çıkış" onClick={() => { logout(); router.push("/login"); }}
              className="inline-flex items-center justify-center w-9 h-9 rounded border border-outline-variant text-on-surface-subtle hover:bg-surface-subtle">
              <Icon name="logout" className="text-[20px]" />
            </button>
          </div>
        </header>
        <main className="p-page-pad lg:p-8 flex flex-col gap-gutter-xl w-full max-w-[1440px] mx-auto">{children}</main>
      </div>
      <AskMasam />
    </div>
  );
}
