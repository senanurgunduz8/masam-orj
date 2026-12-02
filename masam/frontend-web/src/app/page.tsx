"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { Button, Card, Empty, ErrorBox, Icon, Loading, Pill, SectionTitle, cx } from "@/components/ui";
import { AnnouncementModal, KpiCard, PulseWidget, ShiftTimeline } from "@/components/widgets";
import { minutesUntil, relative, roleLabel, time } from "@/lib/format";
import { useApi, useSession } from "@/lib/session";
import type { ActionCard, Announcement, Cockpit } from "@/lib/types";

const KIND: Record<string, { icon: string; label: string; tone: string; pill: "error" | "primary" | "amber" | "success" | "neutral" }> = {
  critical: { icon: "priority_high", label: "Kritik", tone: "border-l-error", pill: "error" },
  development: { icon: "psychology", label: "Gelişim", tone: "border-l-[#7C3AED]", pill: "primary" },
  learning: { icon: "school", label: "Öğrenme", tone: "border-l-primary", pill: "primary" },
  operation: { icon: "calendar_clock", label: "Operasyon", tone: "border-l-amber", pill: "amber" },
  social: { icon: "diversity_3", label: "Topluluk", tone: "border-l-success", pill: "success" },
};

function greeting() {
  const h = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "Europe/Istanbul" }));
  return h < 12 ? "Günaydın" : h < 18 ? "İyi günler" : "İyi akşamlar";
}

function ActionStream({ cards, onOpen }: { cards: ActionCard[]; onOpen: (c: ActionCard) => void }) {
  return (
    <Card className="p-card-pad flex flex-col gap-gutter-md">
      <SectionTitle icon="bolt" title="Günlük Aksiyon Akışı" right={<Pill tone="neutral">{cards.length} kart</Pill>} />
      {cards.length === 0 && <Empty icon="task_alt" text="Bekleyen aksiyon yok — harika gidiyorsun!" />}
      <ul className="flex flex-col gap-gutter-sm">
        {cards.map((c) => {
          const k = KIND[c.kind] ?? KIND.operation;
          return (
            <li key={c.id} className={cx("flex items-start gap-gutter-md p-gutter-md rounded border border-outline-variant border-l-4 bg-surface-card hover:bg-surface-subtle", k.tone)}>
              <Icon name={k.icon} className="text-[20px] text-on-surface-muted mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <Pill tone={k.pill}>{k.label}</Pill>
                  <p className="font-label text-label-lg text-on-surface">{c.title}</p>
                </div>
                <p className="font-body text-body-sm text-on-surface-subtle mt-1">{c.body}</p>
                <p className="font-mono text-mono-sm text-text-muted mt-1">{relative(c.createdAtUtc)}</p>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                {c.xp ? <Pill tone="amber">+{c.xp} XP</Pill> : null}
                <Button variant={c.kind === "critical" ? "primary" : "secondary"} onClick={() => onOpen(c)}>{c.cta}</Button>
              </div>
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

  const badge = shift ? (
    <div className="inline-flex items-center gap-gutter-sm px-3 py-1.5 rounded-full bg-primary-container text-on-primary-container">
      <span className="inline-block w-2 h-2 rounded-full bg-success" aria-hidden />
      <span className="font-mono text-mono-sm tabular-nums">Vardiya: {time(shift.startUtc)}–{time(shift.endUtc)}{breakIn != null ? ` • Sonraki mola ${breakIn} dk sonra` : ""}</span>
    </div>
  ) : <Pill tone="neutral">{isAgent ? "Bugün aktif vardiya yok" : roleLabel[user.role]}</Pill>;

  return (
    <Shell title={`${greeting()}, ${first}${isAgent ? " — vardiyana hazır mısın?" : ""}`} badge={badge}>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        <div className="lg:col-span-7 flex flex-col gap-gutter-xl">
          <ActionStream cards={data.actionStream} onOpen={openCard} />
          {data.kpi && <KpiCard kpi={data.kpi} />}
          {!isAgent && (
            <Card className="p-card-pad flex flex-col gap-gutter-md">
              <SectionTitle icon="dashboard_customize" title="Hızlı Erişim" />
              <div className="grid grid-cols-2 gap-gutter-md">
                {[
                  { href: "/team", icon: "analytics", label: "Takım performans matrisi", show: true },
                  { href: "/shifts", icon: "event_available", label: "Vardiya onayları & eğitim slotları", show: true },
                  { href: "/coaching", icon: "rate_review", label: "Kalite değerlendirmesi gir", show: user.role !== "Planning" },
                  { href: "/rewards", icon: "redeem", label: "Ödül talepleri", show: true },
                ].filter((x) => x.show).map((x) => (
                  <Link key={x.href} href={x.href} className="flex items-center gap-gutter-sm p-gutter-md rounded border border-outline-variant hover:bg-primary-container/50">
                    <Icon name={x.icon} className="text-[20px] text-primary" /><span className="font-label text-label-lg">{x.label}</span>
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </div>

        <div className="lg:col-span-5 flex flex-col gap-gutter-xl">
          {isAgent && (
            <Card className="p-card-pad flex flex-col gap-gutter-md" id="ai-coach">
              <SectionTitle icon="auto_awesome" title="AI Koç: Sıradaki En İyi Aksiyon" />
              {data.insights.length === 0 && <Empty icon="auto_awesome" text="Şu an öneri yok." />}
              {data.insights.map((i, idx) => (
                <div key={idx} className={cx("p-gutter-md rounded border flex flex-col gap-gutter-xs",
                  i.priority === "high" ? "border-amber/40 bg-amber-container/40" : "border-outline-variant bg-surface-subtle")}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-label text-label-lg">{i.title}</p>
                    <Pill tone="amber">+{i.xp} XP</Pill>
                  </div>
                  <p className="font-body text-body-sm text-on-surface-subtle">{i.body}</p>
                  {i.actionType === "training" && i.actionId && (
                    <div className="flex justify-end"><Button onClick={() => router.push(`/learning/${i.actionId}`)}><Icon name="play_circle" className="text-[18px]" /> Mikro-rehberi aç</Button></div>
                  )}
                </div>
              ))}
            </Card>
          )}

          {shift && (
            <Card className="p-card-pad flex flex-col gap-gutter-md">
              <SectionTitle icon="schedule" title="Bugünkü Vardiyam" right={<Link href="/shifts" className="font-label text-label-sm text-primary hover:underline">Takvim</Link>} />
              <ShiftTimeline shift={shift} />
            </Card>
          )}

          {(user.role === "Agent" || user.role === "TeamLeader") && <PulseWidget answered={data.pulseAnsweredToday} onDone={reload} />}

          <Card className="p-card-pad flex flex-col gap-gutter-md">
            <SectionTitle icon="campaign" title="Duyurular" />
            {(anns.data ?? []).slice(0, 6).map((a) => (
              <button key={a.id} type="button" onClick={() => setOpen(a)}
                className="text-left p-gutter-md rounded border border-outline-variant hover:bg-surface-subtle flex flex-col gap-1">
                <div className="flex items-center gap-gutter-sm flex-wrap">
                  {a.priority === "Critical" && <Pill tone="error">Kritik</Pill>}
                  <span className="font-label text-label-lg">{a.title}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-mono-sm text-on-surface-muted">{a.publisherName} • {relative(a.publishedAtUtc)}</span>
                  {a.requiresAck && (a.acknowledgedAtUtc ? <Pill tone="success">Onaylandı</Pill> : isAgent ? <Pill tone="warning">Onay bekliyor</Pill> : null)}
                </div>
              </button>
            ))}
            {anns.data?.length === 0 && <Empty text="Duyuru yok." />}
          </Card>
        </div>
      </div>

      {open && <AnnouncementModal a={open} onClose={() => { setOpen(null); router.replace("/"); }} onDone={() => { setOpen(null); router.replace("/"); reload(); anns.reload(); }} />}
    </Shell>
  );
}

export default function CockpitPage() {
  return <Suspense fallback={<Loading />}><CockpitInner /></Suspense>;
}
