"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { Shell } from "@/components/Shell";
import { PerformanceSection } from "@/components/performance";
import { Button, Card, Empty, ErrorBox, Icon, Loading, Pill, cx } from "@/components/ui";
import { AnnouncementModal, PulseWidget, ShiftTimeline } from "@/components/widgets";
import { minutesUntil, relative, roleLabel, time } from "@/lib/format";
import { useApi, useSession } from "@/lib/session";
import type { ActionCard, Announcement, Cockpit } from "@/lib/types";

const KIND: Record<string, { icon: string; label: string; color: string }> = {
  critical: { icon: "priority_high", label: "Kritik", color: "#B91C1C" },
  development: { icon: "psychology", label: "Gelişim", color: "#7C3AED" },
  learning: { icon: "school", label: "Öğrenme", color: "#00684A" },
  operation: { icon: "calendar_clock", label: "Operasyon", color: "#D97706" },
  social: { icon: "diversity_3", label: "Topluluk", color: "#047857" },
};

function greeting() {
  const h = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "Europe/Istanbul" }));
  return h < 12 ? "Günaydın" : h < 18 ? "İyi günler" : "İyi akşamlar";
}

/** Card heading: colored icon tile + title, optional right-side slot. */
function Heading({ icon, title, color = "#00684A", right }: { icon: string; title: string; color?: string; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="w-9 h-9 rounded-md flex items-center justify-center" style={{ background: `${color}1A`, color }}>
          <Icon name={icon} className="text-[20px]" filled />
        </span>
        <h2 className="font-headline text-headline-md text-on-surface">{title}</h2>
      </div>
      {right}
    </div>
  );
}

function StatTile({ icon, color, label, value, children }: { icon: string; color: string; label: string; value: ReactNode; children?: ReactNode }) {
  return (
    <div className="bg-surface-card border border-outline-variant rounded-md shadow-sm p-4 flex items-center gap-4">
      <span className="w-11 h-11 rounded-md flex items-center justify-center shrink-0" style={{ background: `${color}1A`, color }}>
        <Icon name={icon} className="text-[24px]" filled />
      </span>
      <div className="min-w-0 flex-1 flex flex-col gap-1">
        <span className="font-label text-label-sm text-on-surface-muted uppercase tracking-wide">{label}</span>
        <span className="font-display text-headline-md tabular-nums leading-none">{value}</span>
        {children}
      </div>
    </div>
  );
}

function ActionStream({ cards, onOpen, className }: { cards: ActionCard[]; onOpen: (c: ActionCard) => void; className?: string }) {
  return (
    <Card className={cx("p-6 flex flex-col gap-5", className)}>
      <Heading icon="bolt" title="Bugün yapılacaklar" color="#D97706" right={<Pill tone="neutral">{cards.length}</Pill>} />
      {cards.length === 0 && <Empty icon="task_alt" text="Bekleyen aksiyon yok — harika gidiyorsun!" />}
      <ul className="flex flex-col gap-3">
        {cards.map((c) => {
          const k = KIND[c.kind] ?? KIND.operation;
          return (
            <li key={c.id} className="flex items-center gap-4 p-3 pr-4 rounded-md border border-outline-variant hover:bg-surface-subtle transition-colors">
              <span className="w-10 h-10 rounded-md flex items-center justify-center shrink-0" style={{ background: `${k.color}1A`, color: k.color }} title={k.label}>
                <Icon name={k.icon} className="text-[22px]" />
              </span>
              <div className="flex-1 min-w-0">
                <p className="font-label text-label-lg text-on-surface truncate">{c.title}</p>
                <p className="font-body text-body-sm text-on-surface-muted truncate">{c.body}</p>
              </div>
              {c.xp ? <Pill tone="amber" className="hidden sm:inline-flex"><Icon name="bolt" className="text-[12px]" />{c.xp}</Pill> : null}
              <Button variant={c.kind === "critical" ? "primary" : "secondary"} onClick={() => onOpen(c)} className="shrink-0">{c.cta}</Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function CockpitInner() {
  const { user } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const { data, error, reload } = useApi<Cockpit>("cockpit");
  const anns = useApi<Announcement[]>("announcements");
  const [open, setOpen] = useState<Announcement | null>(null);

  useEffect(() => {
    const id = params.get("announcement");
    if (id && anns.data) setOpen(anns.data.find((a) => a.id === id) ?? null);
  }, [params, anns.data]);

  if (error) return <Shell title="Kokpitim"><ErrorBox message={error} /></Shell>;
  if (!data || !user) return <Shell title="Kokpitim"><Loading /></Shell>;

  const first = user.fullName.split(" ")[0];
  const shift = data.todayShift;
  const breakIn = minutesUntil(data.nextBreakUtc);
  const isAgent = user.role === "Agent";

  const openCard = (c: ActionCard) => {
    if (c.id.startsWith("ann-")) {
      const a = anns.data?.find((x) => `ann-${x.id}` === c.id);
      if (a) { setOpen(a); return; }
    }
    if (c.id === "pulse") { document.getElementById("pulse")?.scrollIntoView({ behavior: "smooth" }); return; }
    router.push(c.link);
  };

  const badge = !isAgent ? <Pill tone="primary">{roleLabel[user.role]}</Pill> : null;

  return (
    <Shell title={`${greeting()}, ${first}`} badge={badge}>
      <div className="flex flex-col gap-8">
        {/* ── Bugün: hızlı bakış ─────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatTile icon="schedule" color="#00684A" label="Vardiya"
            value={shift ? `${time(shift.startUtc)}–${time(shift.endUtc)}` : "—"} />
          <StatTile icon="coffee" color="#D97706" label="Sonraki mola"
            value={breakIn != null ? `${breakIn} dk` : "—"} />
          <StatTile icon="bolt" color="#2563EB" label="Bekleyen aksiyon" value={data.actionStream.length} />
          {isAgent ? (
            <StatTile icon="military_tech" color="#7C3AED" label={`Seviye ${user.level}`} value={`${user.xp.toLocaleString("tr-TR")} XP`}>
              <div className="h-1.5 rounded-full bg-surface-muted overflow-hidden mt-1">
                <div className="h-full rounded-full bg-[#7C3AED]" style={{ width: `${Math.round((user.xpIntoLevel / user.xpPerLevel) * 100)}%` }} />
              </div>
            </StatTile>
          ) : (
            <StatTile icon="campaign" color="#7C3AED" label="Duyurular" value={anns.data?.length ?? "—"} />
          )}
        </div>

        {/*
          Yerleşim — satırlardaki kartlar eşit boyda uzar, boş alan kalmaz. Telefonda tek sütun, bu sırayla.
            MT:            yapılacaklar (8) | AI Koç (4)  •  vardiyam + nabız (8) | duyurular (4)
            Diğer roller:  hızlı erişim şeridi  •  yapılacaklar + vardiya (8) | duyurular (4)  •  nabız (TL, tam genişlik)
        */}
        {(() => {
          const aiCard = isAgent && data.insights.length > 0 ? (
            <Card className="p-6 flex flex-col gap-4 flex-1" id="ai-coach">
              <Heading icon="auto_awesome" title="AI Koç önerisi" color="#7C3AED" />
              {data.insights.slice(0, 2).map((i, idx) => (
                <div key={idx} className={cx("p-4 rounded-md border flex items-center gap-3",
                  i.priority === "high" ? "border-amber/40 bg-amber-container/40" : "border-outline-variant bg-surface-subtle")}>
                  <div className="flex-1 min-w-0">
                    <p className="font-label text-label-lg">{i.title}</p>
                    <p className="font-body text-body-sm text-on-surface-muted line-clamp-2">{i.body}</p>
                  </div>
                  {i.actionType === "training" && i.actionId ? (
                    <Button onClick={() => router.push(`/learning/${i.actionId}`)} aria-label="Mikro-rehberi aç" className="shrink-0">
                      <Icon name="play_arrow" className="text-[18px]" /> +{i.xp}
                    </Button>
                  ) : <Pill tone="amber">+{i.xp} XP</Pill>}
                </div>
              ))}
            </Card>
          ) : null;

          // MT dışındaki roller: özet kutucukların altında tek satırlık hızlı erişim şeridi.
          const quickStrip = !isAgent ? (
            <Card className="p-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { href: "/team", icon: "analytics", label: "Takım performansı", show: true },
                  { href: "/shifts", icon: "event_available", label: "Vardiya onayları", show: true },
                  { href: "/evaluation", icon: "fact_check", label: "Çağrı değerlendirme", show: user.role !== "Planning" },
                  { href: "/rewards", icon: "redeem", label: "Ödül talepleri", show: true },
                ].filter((x) => x.show).map((x) => (
                  <Link key={x.href} href={x.href} className="flex items-center gap-3 p-3 rounded-md border border-outline-variant hover:bg-primary-container/50 hover:border-primary transition-colors">
                    <Icon name={x.icon} className="text-[24px] text-primary shrink-0" />
                    <span className="font-label text-label-lg flex-1 min-w-0">{x.label}</span>
                    <Icon name="chevron_right" className="text-[18px] text-on-surface-muted shrink-0" />
                  </Link>
                ))}
              </div>
            </Card>
          ) : null;

          const shiftCard = shift ? (
            <Card className="p-6 flex flex-col gap-4 flex-1">
              <Heading icon="calendar_clock" title="Bugünkü vardiyam"
                right={<Link href="/shifts" className="font-label text-label-lg text-primary hover:underline inline-flex items-center gap-1">Takvim <Icon name="chevron_right" className="text-[18px]" /></Link>} />
              <ShiftTimeline shift={shift} />
            </Card>
          ) : null;

          const pulse = isAgent || user.role === "TeamLeader" ? <PulseWidget answered={data.pulseAnsweredToday} onDone={reload} /> : null;

          const annCard = (
            <Card className="p-6 flex flex-col gap-4 flex-1">
              <Heading icon="campaign" title="Duyurular" color="#2563EB" />
              <ul className="flex flex-col gap-2">
                {(anns.data ?? []).slice(0, 4).map((a) => {
                  const critical = a.priority === "Critical";
                  const pending = isAgent && a.requiresAck && !a.acknowledgedAtUtc;
                  return (
                    <li key={a.id}>
                      <button type="button" onClick={() => setOpen(a)}
                        className="w-full text-left p-3 rounded-md border border-outline-variant hover:bg-surface-subtle flex items-center gap-3">
                        <Icon name={critical ? "error" : "info"} filled className={cx("text-[20px] shrink-0", critical ? "text-error" : "text-[#2563EB]")} />
                        <div className="flex-1 min-w-0">
                          <p className="font-label text-label-lg truncate">{a.title}</p>
                          <p className="font-mono text-mono-sm text-text-muted">{relative(a.publishedAtUtc)}</p>
                        </div>
                        {a.requiresAck && (a.acknowledgedAtUtc
                          ? <Icon name="check_circle" filled className="text-[20px] text-success" />
                          : pending ? <Pill tone="warning">Onayla</Pill> : null)}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {anns.data?.length === 0 && <Empty text="Duyuru yok." />}
            </Card>
          );

          const row = "grid grid-cols-1 lg:grid-cols-12 gap-6";
          const stack = "flex flex-col gap-6 min-w-0";

          if (isAgent) {
            // MT: 1. satır yapılacaklar | AI Koç • 2. satır vardiyam + nabız | duyurular
            const hasBottom = !!(shiftCard || pulse);
            return (
              <>
                <div className={row}>
                  <div className={cx("lg:col-span-8", stack)}><ActionStream cards={data.actionStream} onOpen={openCard} className="flex-1" /></div>
                  <div className={cx("lg:col-span-4", stack)}>{aiCard}{!hasBottom || !aiCard ? annCard : null}</div>
                </div>
                {hasBottom && aiCard && (
                  <div className={row}>
                    <div className={cx("lg:col-span-8", stack)}>{shiftCard}{pulse}</div>
                    <div className={cx("lg:col-span-4", stack)}>{annCard}</div>
                  </div>
                )}
                {hasBottom && !aiCard && <div className={cx(row, "items-start")}><div className={cx("lg:col-span-12", stack)}>{shiftCard}{pulse}</div></div>}
              </>
            );
          }

          // Diğer roller: hızlı erişim şeridi • yapılacaklar (+ vardiya) | duyurular • nabız (TL) tam genişlik
          return (
            <>
              {quickStrip}
              <div className={row}>
                <div className={cx("lg:col-span-8", stack)}>
                  <ActionStream cards={data.actionStream} onOpen={openCard} className="flex-1" />
                  {shiftCard}
                </div>
                <div className={cx("lg:col-span-4", stack)}>{annCard}</div>
              </div>
              {pulse}
            </>
          );
        })()}

        {/* ── Alt kısım: uzun vadeli performans (MT) ─────────── */}
        {isAgent && <PerformanceSection />}
      </div>

      {open && <AnnouncementModal a={open} onClose={() => { setOpen(null); router.replace("/"); }} onDone={() => { setOpen(null); router.replace("/"); reload(); anns.reload(); }} />}
    </Shell>
  );
}

export default function CockpitPage() {
  return <Suspense fallback={<Loading />}><CockpitInner /></Suspense>;
}
