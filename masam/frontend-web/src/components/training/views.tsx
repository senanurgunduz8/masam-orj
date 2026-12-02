"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { COMPETENCIES, TEAMS, type TrainingType } from "@/lib/mock/training";
import { useTraining } from "@/lib/training-store";
import { useSession } from "@/lib/session";
import { Avatar, Button, Card, Drawer, Icon, Pill, ProgressRing, cx } from "@/components/ui";
import {
  Bar, CompetencyChip, EmptyState, IconTile, PersonLine, SectionHead, Segmented, Stat, Tabs, TYPE_META,
  durationLabel, fmtRange, isToday, minutesBetween, relDay,
} from "./common";
import { AssignDrawer, CreateTrainingDrawer, NoticeDrawer } from "./forms";
import {
  ClassroomRow, DateBlock, InteractionsPanel, MicroRow, MiniStat, NoticesPanel, OnlineCard, TrackingPanel, rowStats, useTrackRows,
} from "./panels";

/** Sekme durumu URL'de (?tab=) tutulur; detaydan geri dönüldüğünde aynı sekme açılır. */
function useTab<K extends string>(fallback: K, allowed: readonly K[]) {
  const params = useSearchParams();
  const router = useRouter();
  const raw = params.get("tab") as K | null;
  // Rol değişince başka role ait bir sekme URL'de kalabilir; geçersizse varsayılana dön.
  const tab = raw && allowed.includes(raw) ? raw : fallback;
  return [tab, (k: K) => router.replace(`/learning?tab=${k}`, { scroll: false })] as const;
}

// ═════════════════════════════════════════════════════════════════════════
// MT
// ═════════════════════════════════════════════════════════════════════════
export function AgentView() {
  const { user } = useSession();
  const { actorId, online, enrollments, classroom, micro, competenciesOf, earnedXp, access } = useTraining();
  const [tab, setTab] = useTab<TrainingType>("online", ["online", "classroom", "micro"]);
  const [onlineSeg, setOnlineSeg] = useState<"assigned" | "catalog" | "done">("assigned");
  const [classSeg, setClassSeg] = useState<"upcoming" | "past">("upcoming");

  const mine = enrollments.filter((e) => e.agentId === actorId);
  const assigned = mine.filter((e) => e.assigned && e.status !== "completed");
  const done = mine.filter((e) => e.status === "completed");
  const catalog = online.filter((t) => !mine.some((e) => e.trainingId === t.id && (e.assigned || e.status === "completed")));
  const myClasses = classroom.filter((c) => c.participantIds.includes(actorId)).sort((a, b) => a.startIso.localeCompare(b.startIso));
  const upcoming = myClasses.filter((c) => new Date(c.endIso) > new Date());
  const past = myClasses.filter((c) => new Date(c.endIso) <= new Date()).reverse();
  const myMicro = micro.filter((m) => m.agentId === actorId);
  const openMicro = myMicro.filter((m) => m.status === "assigned" || m.status === "in_progress");
  const today = upcoming.find((c) => isToday(c.startIso));
  const comps = competenciesOf(actorId);
  const level = user?.level ?? 1;
  const xp = (user?.xp ?? 0) + earnedXp;
  const ring = user ? Math.min(1, (user.xpIntoLevel + earnedXp) / user.xpPerLevel) : 0;

  return (
    <div className="flex flex-col gap-6">
      {today && (
        <div className="rounded-lg p-5 flex flex-wrap items-center gap-4 bg-gradient-to-r from-amber to-[#F59E0B] text-white shadow-sm">
          <span className="w-12 h-12 rounded-md bg-white/20 flex items-center justify-center"><Icon name="co_present" filled className="text-[28px]" /></span>
          <div className="flex-1 min-w-0">
            <p className="font-display text-headline-md">Bugün {fmtRange(today.startIso, today.endIso)} eğitimdesin</p>
            <p className="font-body text-body-md text-white/90">{today.title} • <Icon name="location_on" className="text-[16px]" /> {today.room}</p>
          </div>
          <Link href={`/learning/classroom/${today.id}`}><Button variant="secondary" className="!bg-white !text-on-surface border-0">Detay <Icon name="arrow_forward" className="text-[16px]" /></Button></Link>
        </div>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-4 flex items-center gap-4">
          <ProgressRing value={ring} size={52} stroke={4} color="#7C3AED"><span className="font-display text-title-md">{level}</span></ProgressRing>
          <div className="min-w-0">
            <p className="font-label text-label-sm text-on-surface-muted uppercase tracking-wide">Seviye {level}</p>
            <p className="font-display text-headline-md tabular-nums leading-none">{xp.toLocaleString("tr-TR")} XP</p>
            {earnedXp > 0 && <p className="font-label text-label-sm text-success mt-1">+{earnedXp} bugün eğitimden</p>}
          </div>
        </Card>
        <Stat icon="pending_actions" color="#D97706" label="Bekleyen" value={assigned.length + openMicro.length} sub="atanan eğitim" />
        <Stat icon="task_alt" color="#047857" label="Tamamlanan" value={done.length + myMicro.filter((m) => m.status !== "assigned" && m.status !== "in_progress").length + past.filter((c) => c.attendance[actorId] === "present").length} sub="eğitim" />
        <Stat icon="workspace_premium" color="#2563EB" label="Yetkinlik" value={comps.ids.length} sub={`/ ${COMPETENCIES.length}`} />
      </div>

      <Card className="p-5 flex flex-col gap-3">
        <SectionHead icon="workspace_premium" title="Yetkinliklerim" color="#2563EB" />
        <div className="flex flex-wrap gap-2">
          {COMPETENCIES.map((c) => <span key={c.id} title={comps.earned.get(c.id) ? `Kazanıldı: ${comps.earned.get(c.id)}` : undefined}><CompetencyChip id={c.id} muted={!comps.ids.includes(c.id)} /></span>)}
        </div>
        <p className="font-body text-body-sm text-text-muted">Soluk olanları eğitim tamamlayarak kazanabilirsin.</p>
      </Card>

      <Tabs value={tab} onChange={setTab} items={[
        { key: "online", label: "Online eğitimler", icon: "play_circle", count: assigned.length },
        { key: "classroom", label: "Sınıf içi", icon: "groups", count: upcoming.length },
        { key: "micro", label: access.microLabel, icon: "bolt", count: openMicro.length },
      ]} />

      {tab === "online" && (
        <div className="flex flex-col gap-5">
          <Segmented value={onlineSeg} onChange={setOnlineSeg} items={[
            { key: "assigned", label: "Bana atanan", count: assigned.length },
            { key: "catalog", label: "Katalog", count: catalog.length },
            { key: "done", label: "Tamamladıklarım", count: done.length },
          ]} />
          {(() => {
            const list = onlineSeg === "assigned" ? assigned.map((e) => online.find((t) => t.id === e.trainingId)!)
              : onlineSeg === "done" ? done.map((e) => online.find((t) => t.id === e.trainingId)!) : catalog;
            if (!list.length) return <EmptyState icon={onlineSeg === "assigned" ? "celebration" : "menu_book"} text={onlineSeg === "assigned" ? "Sana atanmış açık eğitim yok." : "Burada henüz eğitim yok."} />;
            return <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">{list.map((t) => <OnlineCard key={t.id} t={t} agentId={actorId} />)}</div>;
          })()}
        </div>
      )}

      {tab === "classroom" && (
        <div className="flex flex-col gap-5">
          <Segmented value={classSeg} onChange={setClassSeg} items={[{ key: "upcoming", label: "Takvimim", count: upcoming.length }, { key: "past", label: "Geçmiş", count: past.length }]} />
          <div className="flex flex-col gap-3">
            {(classSeg === "upcoming" ? upcoming : past).map((c) => <ClassroomRow key={c.id} c={c} highlightAgent={actorId} />)}
            {(classSeg === "upcoming" ? upcoming : past).length === 0 && <EmptyState icon="event_available" text="Kayıt yok." />}
          </div>
        </div>
      )}

      {tab === "micro" && (
        <div className="flex flex-col gap-3">
          {myMicro.length === 0 && <EmptyState icon="bolt" text="Mikro öğrenme yok." />}
          {[...openMicro, ...myMicro.filter((m) => !openMicro.includes(m))].map((m) => <MicroRow key={m.id} m={m} />)}
        </div>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Takım Lideri (gözlemci)
// ═════════════════════════════════════════════════════════════════════════
export function TeamLeaderView() {
  const { scopeAgents, person, actorId, teamName, classroom, micro, online, enrollments, competenciesOf, onlineProgress, access } = useTraining();
  const rows = useTrackRows();
  const st = rowStats(rows);
  const [tab, setTab] = useTab<"team" | TrainingType>("team", ["team", "online", "classroom", "micro"]);
  const [detail, setDetail] = useState<string | null>(null);
  const ids = scopeAgents.map((a) => a.id);
  const teamClasses = classroom.filter((c) => c.participantIds.some((p) => ids.includes(p))).sort((a, b) => a.startIso.localeCompare(b.startIso));
  const teamMicro = micro.filter((m) => ids.includes(m.agentId));
  const teamOnline = online.filter((t) => enrollments.some((e) => e.trainingId === t.id && ids.includes(e.agentId)));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-2 font-label text-label-lg text-on-surface-muted"><Icon name="visibility" className="text-[18px]" /> Gözlemci görünümü • {teamName(person(actorId)?.teamId)} • {scopeAgents.length} MT</div>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <MiniStat icon="donut_large" color="#00684A" label="Ekip tamamlama" value={`%${st.completion}`} bar={st.completion} />
        <MiniStat icon="quiz" color="#2563EB" label="Ort. sınav" value={`%${st.examAvg}`} bar={st.examAvg} />
        <MiniStat icon="event_available" color="#D97706" label="Devamlılık" value={`%${st.attendance}`} bar={st.attendance} />
        <MiniStat icon="bolt" color="#7C3AED" label="Açık mikro öğrenme" value={st.openMicro} />
      </div>

      <Tabs value={tab} onChange={setTab} items={[
        { key: "team", label: "Ekibim", icon: "groups" },
        { key: "online", label: "Online", icon: "play_circle" },
        { key: "classroom", label: "Sınıf içi takvim", icon: "calendar_month" },
        { key: "micro", label: access.microLabel, icon: "bolt" },
      ]} />

      {tab === "team" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {scopeAgents.map((a) => {
            const r = rows.filter((x) => x.agentId === a.id);
            const s = rowStats(r);
            const next = teamClasses.find((c) => c.participantIds.includes(a.id) && new Date(c.endIso) > new Date());
            return (
              <button key={a.id} type="button" onClick={() => setDetail(a.id)} className="text-left">
                <Card className="p-5 flex flex-col gap-4 hover:shadow-md transition-shadow h-full">
                  <div className="flex items-center gap-3">
                    <ProgressRing value={s.completion / 100} size={52} stroke={4} color="#00684A"><Avatar name={a.name} size={38} /></ProgressRing>
                    <div className="flex-1 min-w-0">
                      <p className="font-title text-title-md">{a.name}</p>
                      <p className="font-label text-label-sm text-on-surface-muted">%{s.completion} tamamlama • {competenciesOf(a.id).ids.length} yetkinlik</p>
                    </div>
                    <Icon name="chevron_right" className="text-[20px] text-on-surface-muted" />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {(["online", "classroom", "micro"] as TrainingType[]).map((t) => {
                      const n = r.filter((x) => x.type === t);
                      return (
                        <div key={t} className="rounded-md bg-surface-subtle py-2">
                          <Icon name={TYPE_META[t].icon} className="text-[18px]" />
                          <p className="font-display text-title-md tabular-nums">{n.filter((x) => x.progress === 100).length}/{n.length}</p>
                        </div>
                      );
                    })}
                  </div>
                  {next && <p className="font-label text-label-sm text-on-surface-muted inline-flex items-center gap-1"><Icon name="event" className="text-[16px]" />{relDay(next.startIso)} {fmtRange(next.startIso, next.endIso)} • {next.title}</p>}
                </Card>
              </button>
            );
          })}
        </div>
      )}

      {tab === "online" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {teamOnline.map((t) => {
            const es = enrollments.filter((e) => e.trainingId === t.id && ids.includes(e.agentId));
            const pct = Math.round(es.reduce((s, e) => s + onlineProgress(e), 0) / es.length);
            return (
              <OnlineCard key={t.id} t={t} footer={
                <div className="flex items-center gap-3 pt-1">
                  <div className="flex -space-x-2">{es.slice(0, 5).map((e) => <span key={e.agentId} className="ring-2 ring-surface-card rounded-full"><Avatar name={person(e.agentId)!.name} size={26} /></span>)}</div>
                  <div className="flex-1"><Bar value={pct} color={t.color} thin /></div>
                  <span className="font-mono text-mono-sm tabular-nums">%{pct}</span>
                </div>
              } />
            );
          })}
        </div>
      )}

      {tab === "classroom" && <div className="flex flex-col gap-3">{teamClasses.map((c) => <ClassroomRow key={c.id} c={c} right={<AgentStack ids={c.participantIds.filter((p) => ids.includes(p))} />} />)}</div>}

      {tab === "micro" && <div className="flex flex-col gap-3">{teamMicro.map((m) => <MicroRow key={m.id} m={m} showAgent />)}</div>}

      <Drawer open={!!detail} title={person(detail ?? "")?.name ?? ""} subtitle="Eğitim detayı" onClose={() => setDetail(null)}>
        {detail && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap gap-1.5">{competenciesOf(detail).ids.map((c) => <CompetencyChip key={c} id={c} />)}</div>
            <TrackingPanel fixedAgentId={detail} />
          </div>
        )}
      </Drawer>
    </div>
  );
}

function AgentStack({ ids }: { ids: string[] }) {
  const { person } = useTraining();
  return (
    <div className="hidden sm:flex -space-x-2" title={ids.map((i) => person(i)?.name).join(", ")}>
      {ids.slice(0, 4).map((i) => <span key={i} className="ring-2 ring-surface-card rounded-full"><Avatar name={person(i)!.name} size={28} /></span>)}
      {ids.length > 4 && <span className="w-7 h-7 rounded-full bg-surface-muted ring-2 ring-surface-card flex items-center justify-center font-label text-label-sm">+{ids.length - 4}</span>}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Planlama (içerik görmez)
// ═════════════════════════════════════════════════════════════════════════
export function PlanningView() {
  const { classroom, agents, person, teamName, competenciesOf, notices, actorId } = useTraining();
  const [tab, setTab] = useTab<"calendar" | "competency" | "sent">("calendar", ["calendar", "competency", "sent"]);
  const [when, setWhen] = useState<"future" | "past">("future");
  const [comp, setComp] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ kind: "conflict" | "availability"; agentId?: string; sessionId?: string } | null>(null);

  const sessions = classroom.filter((c) => (when === "future" ? new Date(c.endIso) > new Date() : new Date(c.endIso) <= new Date()))
    .sort((a, b) => (when === "future" ? a.startIso.localeCompare(b.startIso) : b.startIso.localeCompare(a.startIso)));
  const weekHours = classroom.filter((c) => { const d = (new Date(c.startIso).getTime() - Date.now()) / 86400000; return d > -1 && d < 7; })
    .reduce((s, c) => s + (minutesBetween(c.startIso, c.endIso) * c.participantIds.length) / 60, 0);
  const inTrainingToday = new Set(classroom.filter((c) => isToday(c.startIso)).flatMap((c) => c.participantIds)).size;
  const matching = agents.filter((a) => comp.every((c) => competenciesOf(a.id).ids.includes(c)));
  const sent = notices.filter((n) => n.senderId === actorId);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-2 font-label text-label-lg text-on-surface-muted"><Icon name="lock" className="text-[18px]" /> Eğitim içerikleri bu rolde gizlidir; yalnızca takvim ve yetkinlik görünür.</div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Stat icon="schedule" color="#D97706" label="Bu hafta off-phone" value={`${Math.round(weekHours)} sa`} sub="toplam MT eğitim süresi" />
        <Stat icon="co_present" color="#2563EB" label="Bugün eğitimde" value={inTrainingToday} sub="MT" />
        <Stat icon="outgoing_mail" color="#047857" label="Gönderilen bildirim" value={sent.length} />
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex-1 min-w-0"><Tabs value={tab} onChange={setTab} items={[
          { key: "calendar", label: "Eğitim takvimi", icon: "calendar_month" },
          { key: "competency", label: "Yetkinlikler", icon: "workspace_premium" },
          { key: "sent", label: "Bildirimlerim", icon: "outgoing_mail", count: sent.length },
        ]} /></div>
        <Button onClick={() => setNotice({ kind: "conflict" })} className="mb-2"><Icon name="add_alert" className="text-[18px]" /> Kalite'ye bildir</Button>
      </div>

      {tab === "calendar" && (
        <div className="flex flex-col gap-4">
          <Segmented value={when} onChange={setWhen} items={[{ key: "future", label: "Gelecek" }, { key: "past", label: "Geçmiş" }]} />
          {sessions.map((c) => (
            <Card key={c.id} className="p-4 flex flex-col gap-4">
              <div className="flex items-center gap-4">
                <DateBlock iso={c.startIso} highlight={isToday(c.startIso)} />
                <div className="flex-1 min-w-0">
                  {/* Planlama içerik görmez: yalnızca başlık (takvim etiketi), saat, süre ve yer. */}
                  <p className="font-title text-title-md">{c.title}</p>
                  <div className="flex flex-wrap gap-x-4 font-label text-label-sm text-on-surface-muted mt-1">
                    <span className="inline-flex items-center gap-1"><Icon name="schedule" className="text-[16px]" />{fmtRange(c.startIso, c.endIso)} • {durationLabel(minutesBetween(c.startIso, c.endIso))}</span>
                    <span className="inline-flex items-center gap-1"><Icon name="location_on" className="text-[16px]" />{c.room}</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {c.participantIds.map((p) => (
                  <div key={p} className="inline-flex items-center gap-2 pl-1 pr-1.5 py-1 rounded-full border border-outline-variant">
                    <Avatar name={person(p)!.name} size={24} />
                    <span className="font-label text-label-sm">{person(p)!.name}</span>
                    {when === "future" && (
                      <button type="button" onClick={() => setNotice({ kind: "conflict", agentId: p, sessionId: c.id })} title="Çakışma bildir"
                        className="w-6 h-6 rounded-full hover:bg-error-container text-on-surface-muted hover:text-error inline-flex items-center justify-center">
                        <Icon name="event_busy" className="text-[16px]" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          ))}
          {sessions.length === 0 && <EmptyState icon="event" text="Kayıt yok." />}
        </div>
      )}

      {tab === "competency" && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className="font-label text-label-sm text-on-surface-muted">Yetkinliğe göre filtrele (seçilenlerin hepsine sahip MT'ler)</span>
            <div className="flex flex-wrap gap-2">
              {COMPETENCIES.map((c) => {
                const on = comp.includes(c.id);
                return (
                  <button key={c.id} type="button" aria-pressed={on} onClick={() => setComp((l) => on ? l.filter((x) => x !== c.id) : [...l, c.id])}
                    className={cx("inline-flex items-center gap-1 px-3 py-1.5 rounded-full border font-label text-label-sm", on ? "text-white border-transparent" : "border-outline-variant text-on-surface-muted hover:text-on-surface")}
                    style={on ? { background: c.color } : undefined}>
                    <Icon name={c.icon} className="text-[14px]" /> {c.name}
                  </button>
                );
              })}
            </div>
          </div>
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead>
                <tr className="border-b border-outline-variant">
                  <th className="px-4 py-3 text-left font-label text-label-sm text-on-surface-muted uppercase">MT ({matching.length})</th>
                  {COMPETENCIES.map((c) => <th key={c.id} className="px-2 py-3" title={c.name}><Icon name={c.icon} className="text-[20px]" /></th>)}
                  <th />
                </tr>
              </thead>
              <tbody>
                {matching.map((a) => {
                  const has = competenciesOf(a.id).ids;
                  return (
                    <tr key={a.id} className="border-b border-outline-variant last:border-0">
                      <td className="px-4 py-3"><PersonLine id={a.id} sub={teamName(a.teamId)} /></td>
                      {COMPETENCIES.map((c) => (
                        <td key={c.id} className="px-2 py-3 text-center">
                          {has.includes(c.id) ? <span className="inline-flex w-7 h-7 rounded-full items-center justify-center" style={{ background: `${c.color}1A`, color: c.color }}><Icon name="check" className="text-[16px]" /></span> : <span className="text-outline">·</span>}
                        </td>
                      ))}
                      <td className="px-4 py-3 text-right"><Button variant="secondary" onClick={() => setNotice({ kind: "availability", agentId: a.id })}><Icon name="event_available" className="text-[16px]" /> Müsaitlik</Button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {matching.length === 0 && <EmptyState icon="person_search" text="Seçilen yetkinliklerin hepsine sahip MT yok." />}
          </Card>
        </div>
      )}

      {tab === "sent" && <NoticesPanel sentByMe />}

      <NoticeDrawer open={!!notice} preset={notice ?? undefined} onClose={() => setNotice(null)} />
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Kalite (yönetim) ve Yönetici (salt-okunur) — aynı görünüm, butonlar yetkiye göre
// ═════════════════════════════════════════════════════════════════════════
type MgmtTab = "overview" | "tracking" | TrainingType | "interactions" | "notices";
const MGMT_TABS: MgmtTab[] = ["tracking", "online", "classroom", "micro", "interactions", "notices"];

export function ManagementView() {
  const { viewRole, can, online, classroom, micro, enrollments, qa, notices, access, assign, closeTask, onlineProgress, person } = useTraining();
  const isManager = viewRole === "HQ";
  const [tab, setTab] = useTab<MgmtTab>(isManager ? "overview" : "tracking", isManager ? ["overview", ...MGMT_TABS] : MGMT_TABS);
  const [creating, setCreating] = useState(false);
  const [assigning, setAssigning] = useState<{ type: TrainingType; id: string; title: string; disabled: string[] } | null>(null);
  const [microFilter, setMicroFilter] = useState<"open" | "review" | "closed">("review");
  const unanswered = qa.filter((q) => q.answers.length === 0).length;
  const unread = notices.filter((n) => !n.read).length;
  const toReview = micro.filter((m) => m.status === "completed");

  return (
    <div className="flex flex-col gap-6">
      {isManager && <div className="flex items-center gap-2 font-label text-label-lg text-on-surface-muted"><Icon name="visibility" className="text-[18px]" /> Salt-okunur görünüm • tüm organizasyon</div>}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex-1 min-w-0">
          <Tabs value={tab} onChange={setTab} items={[
            ...(isManager ? [{ key: "overview" as const, label: "Özet", icon: "dashboard" }] : []),
            { key: "tracking", label: "Takip paneli", icon: "monitoring" },
            { key: "online", label: "Online", icon: "play_circle", count: online.length },
            { key: "classroom", label: "Sınıf içi", icon: "groups" },
            { key: "micro", label: access.microLabel, icon: "bolt", count: toReview.length },
            { key: "interactions", label: "Etkileşim", icon: "forum", count: unanswered },
            { key: "notices", label: "Bildirimler", icon: "notifications", count: unread },
          ]} />
        </div>
        {can("act.createTraining") && <Button onClick={() => setCreating(true)} className="mb-2 py-2"><Icon name="add" className="text-[18px]" /> Yeni eğitim</Button>}
      </div>

      {tab === "overview" && <OverviewDashboard />}
      {tab === "tracking" && <TrackingPanel />}

      {tab === "online" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {online.map((t) => {
            const es = enrollments.filter((e) => e.trainingId === t.id);
            const pct = es.length ? Math.round(es.reduce((s, e) => s + onlineProgress(e), 0) / es.length) : 0;
            const scores = es.filter((e) => e.examScore != null).map((e) => e.examScore!);
            return (
              <OnlineCard key={t.id} t={t} footer={
                <div className="flex flex-col gap-3 pt-1">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-md bg-surface-subtle py-1.5"><p className="font-label text-label-sm text-on-surface-muted">Atanan</p><p className="font-display text-title-md tabular-nums">{es.length}</p></div>
                    <div className="rounded-md bg-surface-subtle py-1.5"><p className="font-label text-label-sm text-on-surface-muted">İlerleme</p><p className="font-display text-title-md tabular-nums">%{pct}</p></div>
                    <div className="rounded-md bg-surface-subtle py-1.5"><p className="font-label text-label-sm text-on-surface-muted">Sınav ort.</p><p className="font-display text-title-md tabular-nums">{scores.length ? `%${Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)}` : "—"}</p></div>
                  </div>
                  {can("act.assign") && <Button variant="secondary" onClick={() => setAssigning({ type: "online", id: t.id, title: t.title, disabled: es.filter((e) => e.assigned).map((e) => e.agentId) })}><Icon name="person_add" className="text-[18px]" /> Ata</Button>}
                </div>
              } />
            );
          })}
        </div>
      )}

      {tab === "classroom" && (
        <div className="flex flex-col gap-3">
          {[...classroom].sort((a, b) => b.startIso.localeCompare(a.startIso)).map((c) => {
            const past = new Date(c.endIso) < new Date();
            const present = Object.values(c.attendance).filter((v) => v === "present").length;
            return (
              <ClassroomRow key={c.id} c={c} right={
                <div className="flex items-center gap-3">
                  {past ? <Pill tone={present === c.participantIds.length ? "success" : "warning"}>{present}/{c.participantIds.length} katılım</Pill> : <Pill tone="primary">{relDay(c.startIso)}</Pill>}
                  {can("act.assign") && !past && <Button variant="secondary" onClick={() => setAssigning({ type: "classroom", id: c.id, title: c.title, disabled: c.participantIds })}><Icon name="person_add" className="text-[16px]" /></Button>}
                </div>
              } />
            );
          })}
        </div>
      )}

      {tab === "micro" && (
        <div className="flex flex-col gap-4">
          <Segmented value={microFilter} onChange={setMicroFilter} items={[
            { key: "review", label: "Sonuç geldi", count: toReview.length },
            { key: "open", label: "Devam eden", count: micro.filter((m) => m.status === "assigned" || m.status === "in_progress").length },
            { key: "closed", label: "Kapatılan", count: micro.filter((m) => m.status === "closed").length },
          ]} />
          {micro.filter((m) => microFilter === "review" ? m.status === "completed" : microFilter === "closed" ? m.status === "closed" : m.status === "assigned" || m.status === "in_progress").map((m) => (
            <div key={m.id} className="flex flex-col gap-2">
              <MicroRow m={m} showAgent right={can("act.closeTask") && m.status === "completed" ? <Button onClick={() => closeTask(m.id)}><Icon name="task_alt" className="text-[16px]" /> Kapat</Button> : undefined} />
              {m.status === "completed" && (
                <p className="font-body text-body-sm text-on-surface-muted pl-3 inline-flex items-center gap-1.5">
                  <Icon name="auto_awesome" className="text-[16px] text-[#7C3AED]" />
                  {person(m.agentId)?.name} “{m.topic}” konusundaki mikro öğrenmeyi tamamladı, test başarısı <b className={m.score! >= m.passScore ? "text-success" : "text-error"}>%{m.score}</b>.
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "interactions" && <InteractionsPanel />}
      {tab === "notices" && <NoticesPanel />}

      <CreateTrainingDrawer open={creating} onClose={() => setCreating(false)} />
      <AssignDrawer open={!!assigning} title={assigning?.title ?? ""} disabledIds={assigning?.disabled} onClose={() => setAssigning(null)}
        onConfirm={(ids, due) => assigning && assign(assigning.type, assigning.id, ids, due)} />
    </div>
  );
}

/** Yönetici ana görünümü: organizasyon geneli özet, ekip/MT/eğitim bazında filtrelenebilir. */
function OverviewDashboard() {
  const all = useTrackRows();
  const { agents, competenciesOf, notices, feedback, qa } = useTraining();
  const [team, setTeam] = useState("");
  const [type, setType] = useState<"" | TrainingType>("");
  const rows = all.filter((r) => (!team || r.teamId === team) && (!type || r.type === type));
  const st = rowStats(rows);
  const byTeam = TEAMS.map((t) => ({ t, s: rowStats(all.filter((r) => r.teamId === t.id && (!type || r.type === type))) }));
  const byType = (["online", "classroom", "micro"] as TrainingType[]).map((k) => ({ k, s: rowStats(all.filter((r) => r.type === k && (!team || r.teamId === team))) }));
  const compCoverage = useMemo(() => COMPETENCIES.map((c) => {
    const pool = agents.filter((a) => !team || a.teamId === team);
    return { c, n: pool.filter((a) => competenciesOf(a.id).ids.includes(c.id)).length, total: pool.length };
  }), [agents, team, competenciesOf]);
  const rating = feedback.length ? (feedback.reduce((s, f) => s + f.rating, 0) / feedback.length).toFixed(1).replace(".", ",") : "—";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-2">
        <Segmented value={team} onChange={setTeam} items={[{ key: "", label: "Tüm ekipler" }, ...TEAMS.map((t) => ({ key: t.id, label: t.name }))]} />
        <Segmented value={type} onChange={setType} items={[{ key: "" as const, label: "Tümü" }, ...(Object.keys(TYPE_META) as TrainingType[]).map((k) => ({ key: k, label: TYPE_META[k].label }))]} />
      </div>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <MiniStat icon="donut_large" color="#00684A" label="Tamamlama" value={`%${st.completion}`} bar={st.completion} />
        <MiniStat icon="quiz" color="#2563EB" label="Sınav ortalaması" value={st.examAvg ? `%${st.examAvg}` : "—"} bar={st.examAvg} />
        <MiniStat icon="event_available" color="#D97706" label="Devamlılık" value={`%${st.attendance}`} bar={st.attendance} />
        <MiniStat icon="star" color="#DB2777" label="Eğitim memnuniyeti" value={`${rating} / 5`} />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Card className="p-5 flex flex-col gap-4">
          <SectionHead icon="groups" title="Ekip karşılaştırma" />
          {byTeam.map(({ t, s }) => (
            <div key={t.id} className="flex flex-col gap-1.5">
              <div className="flex justify-between font-label text-label-lg"><span>{t.name}</span><span className="tabular-nums">%{s.completion}</span></div>
              <Bar value={s.completion} />
              <span className="font-label text-label-sm text-on-surface-muted">Sınav %{s.examAvg} • Devam %{s.attendance} • {s.openMicro} açık görev</span>
            </div>
          ))}
        </Card>
        <Card className="p-5 flex flex-col gap-4">
          <SectionHead icon="category" title="Eğitim tipine göre" color="#2563EB" />
          {byType.map(({ k, s }) => (
            <div key={k} className="flex items-center gap-3">
              <IconTile icon={TYPE_META[k].icon} color={TYPE_META[k].color} size={36} />
              <div className="flex-1 flex flex-col gap-1">
                <div className="flex justify-between font-label text-label-lg"><span>{TYPE_META[k].label}</span><span className="tabular-nums">%{s.completion}</span></div>
                <Bar value={s.completion} color={TYPE_META[k].color} thin />
              </div>
            </div>
          ))}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-outline-variant">
            <div className="flex items-center gap-2 font-label text-label-sm text-on-surface-muted"><Icon name="help" className="text-[16px]" />{qa.filter((q) => !q.answers.length).length} cevapsız soru</div>
            <div className="flex items-center gap-2 font-label text-label-sm text-on-surface-muted"><Icon name="notifications" className="text-[16px]" />{notices.filter((n) => !n.read).length} açık bildirim</div>
          </div>
        </Card>
        <Card className="p-5 flex flex-col gap-3">
          <SectionHead icon="workspace_premium" title="Yetkinlik kapsamı" color="#7C3AED" />
          {compCoverage.map(({ c, n, total }) => (
            <div key={c.id} className="flex items-center gap-3">
              <Icon name={c.icon} className="text-[18px]" />
              <span className="font-label text-label-sm flex-1 truncate">{c.name}</span>
              <div className="w-14 shrink-0"><Bar value={(n / total) * 100} color={c.color} thin /></div>
              <span className="font-mono text-mono-sm tabular-nums w-10 text-right">{n}/{total}</span>
            </div>
          ))}
        </Card>
      </div>
      <SectionHead icon="table_rows" title="Detay" color="#475569" />
      <TrackingPanel />
    </div>
  );
}

