"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { TEAMS, type ClassroomSession, type MicroTask, type OnlineTraining, type TrainingType } from "@/lib/mock/training";
import { useTraining } from "@/lib/training-store";
import { Avatar, Button, Card, Icon, Pill, inputCls, cx } from "@/components/ui";
import {
  Bar, CompetencyChip, EmptyState, IconTile, MICRO_STATUS, OnlineStatusPill, PersonLine, Stars, TYPE_META,
  durationLabel, fmtDay, fmtRange, isToday, relDay,
} from "./common";

// ── Birleşik takip satırları ────────────────────────────────────────────
export interface TrackRow {
  key: string; agentId: string; teamId?: string; type: TrainingType; trainingId: string; title: string; href: string;
  progress: number; score?: number; status: string; tone: "success" | "primary" | "warning" | "error" | "neutral";
  /** Devamlılık metni (sınıf içi katılım / online düzenlilik). */
  attendance?: { label: string; ok: boolean };
  dateIso?: string;
}

export function useTrackRows(): TrackRow[] {
  const { enrollments, online, classroom, micro, scopeAgents, onlineProgress } = useTraining();
  return useMemo(() => {
    const ids = new Set(scopeAgents.map((a) => a.id));
    const team = (id: string) => scopeAgents.find((a) => a.id === id)?.teamId;
    const rows: TrackRow[] = [];
    for (const e of enrollments.filter((x) => ids.has(x.agentId))) {
      const t = online.find((o) => o.id === e.trainingId);
      if (!t) continue;
      const overdue = e.status !== "completed" && e.dueIso && new Date(e.dueIso) < new Date();
      rows.push({
        key: `on-${e.agentId}-${t.id}`, agentId: e.agentId, teamId: team(e.agentId), type: "online", trainingId: t.id, title: t.title, href: `/learning/online/${t.id}`,
        progress: onlineProgress(e), score: e.examScore,
        status: e.status === "completed" ? "Tamamlandı" : overdue ? "Gecikti" : e.status === "in_progress" ? "Devam ediyor" : "Başlanmadı",
        tone: e.status === "completed" ? "success" : overdue ? "error" : e.status === "in_progress" ? "primary" : "warning",
        // VARSAYIM: son 14 günde ≥3 gün giriş "düzenli devam" sayılır.
        attendance: e.status === "completed" ? undefined : { label: `${e.activeDays14}/14 gün`, ok: e.activeDays14 >= 3 },
        dateIso: e.dueIso,
      });
    }
    for (const c of classroom) {
      const past = new Date(c.endIso) < new Date();
      for (const a of c.participantIds.filter((x) => ids.has(x))) {
        const att = c.attendance[a];
        rows.push({
          key: `cl-${a}-${c.id}`, agentId: a, teamId: team(a), type: "classroom", trainingId: c.id, title: c.title, href: `/learning/classroom/${c.id}`,
          progress: att === "present" ? 100 : 0,
          status: !past ? (isToday(c.startIso) ? "Bugün" : "Planlandı") : att === "present" ? "Katıldı" : att === "absent" ? "Katılmadı" : "Yoklama bekliyor",
          tone: !past ? "primary" : att === "present" ? "success" : att === "absent" ? "error" : "neutral",
          attendance: past && att ? { label: att === "present" ? "Katıldı" : "Katılmadı", ok: att === "present" } : undefined,
          dateIso: c.startIso,
        });
      }
    }
    for (const m of micro.filter((x) => ids.has(x.agentId))) {
      const s = MICRO_STATUS[m.status];
      rows.push({
        key: `mi-${m.id}`, agentId: m.agentId, teamId: team(m.agentId), type: "micro", trainingId: m.id, title: m.title, href: `/learning/micro/${m.id}`,
        progress: m.status === "completed" || m.status === "closed" ? 100 : m.status === "in_progress" ? 50 : 0, score: m.score,
        status: s.label, tone: m.status === "assigned" && new Date(m.dueIso) < new Date() ? "error" : s.tone, dateIso: m.dueIso,
      });
    }
    return rows;
  }, [enrollments, online, classroom, micro, scopeAgents, onlineProgress]);
}

const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

export function rowStats(rows: TrackRow[]) {
  const scored = rows.filter((r) => r.score != null).map((r) => r.score!);
  const att = rows.filter((r) => r.attendance).map((r) => (r.attendance!.ok ? 100 : 0));
  const assignable = rows.filter((r) => !(r.type === "classroom" && r.tone === "primary"));
  return {
    completion: avg(assignable.map((r) => r.progress)),
    examAvg: avg(scored),
    attendance: avg(att),
    openMicro: rows.filter((r) => r.type === "micro" && (r.status === "Bekliyor" || r.status === "Devam ediyor")).length,
    done: rows.filter((r) => r.progress === 100).length,
  };
}

// ── Takip paneli ────────────────────────────────────────────────────────
export function TrackingPanel({ fixedAgentId }: { fixedAgentId?: string }) {
  const { scopeAgents, online, classroom, access } = useTraining();
  const all = useTrackRows();
  const [team, setTeam] = useState("");
  const [agent, setAgent] = useState(fixedAgentId ?? "");
  const [type, setType] = useState<"" | TrainingType>("");
  const [training, setTraining] = useState("");
  const rows = all.filter((r) => (!team || r.teamId === team) && (!agent || r.agentId === agent) && (!type || r.type === type) && (!training || r.title === training))
    .sort((a, b) => a.agentId.localeCompare(b.agentId) || a.type.localeCompare(b.type));
  const st = rowStats(rows);
  const titles = [...new Set([...online.map((o) => o.title), ...classroom.map((c) => c.title), ...all.filter((r) => r.type === "micro").map((r) => r.title)])];
  const { person, teamName } = useTraining();

  return (
    <div className="flex flex-col gap-5">
      {!fixedAgentId && (
        <div className="flex flex-wrap gap-2">
          {access.scope === "all" && (
            <select className={cx(inputCls, "!w-auto")} value={team} onChange={(e) => { setTeam(e.target.value); setAgent(""); }} aria-label="Ekip">
              <option value="">Tüm ekipler</option>{TEAMS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          )}
          <select className={cx(inputCls, "!w-auto")} value={agent} onChange={(e) => setAgent(e.target.value)} aria-label="MT">
            <option value="">Tüm MT'ler</option>{scopeAgents.filter((a) => !team || a.teamId === team).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select className={cx(inputCls, "!w-auto")} value={type} onChange={(e) => setType(e.target.value as TrainingType | "")} aria-label="Tip">
            <option value="">Tüm tipler</option>{(Object.keys(TYPE_META) as TrainingType[]).map((t) => <option key={t} value={t}>{TYPE_META[t].label}</option>)}
          </select>
          <select className={cx(inputCls, "!w-auto max-w-[260px]")} value={training} onChange={(e) => setTraining(e.target.value)} aria-label="Eğitim">
            <option value="">Tüm eğitimler</option>{titles.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MiniStat icon="donut_large" color="#00684A" label="Ort. ilerleme" value={`%${st.completion}`} bar={st.completion} />
        <MiniStat icon="quiz" color="#2563EB" label="Ort. sınav" value={st.examAvg ? `%${st.examAvg}` : "—"} bar={st.examAvg} />
        <MiniStat icon="event_available" color="#D97706" label="Devamlılık" value={`%${st.attendance}`} bar={st.attendance} />
        <MiniStat icon="bolt" color="#7C3AED" label="Açık mikro görev" value={st.openMicro} />
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[760px]">
          <thead>
            <tr className="text-left border-b border-outline-variant">
              {["MT", "Eğitim", "İlerleme", "Sınav", "Devamlılık", "Durum"].map((h) => <th key={h} className="px-4 py-3 font-label text-label-sm text-on-surface-muted uppercase">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-b border-outline-variant last:border-0 hover:bg-surface-subtle">
                <td className="px-4 py-3"><PersonLine id={r.agentId} sub={teamName(person(r.agentId)?.teamId)} /></td>
                <td className="px-4 py-3">
                  <Link href={r.href} className="flex items-center gap-2 group">
                    <Icon name={TYPE_META[r.type].icon} className="text-[18px]" />
                    <span className="font-label text-label-lg group-hover:underline">{r.title}</span>
                  </Link>
                </td>
                <td className="px-4 py-3 w-40"><div className="flex items-center gap-2"><Bar value={r.progress} thin /><span className="font-mono text-mono-sm tabular-nums w-10 text-right">%{r.progress}</span></div></td>
                <td className="px-4 py-3 font-mono text-mono-sm tabular-nums">{r.score != null ? <span className={r.score >= 70 ? "text-success" : "text-error"}>%{r.score}</span> : "—"}</td>
                <td className="px-4 py-3">{r.attendance ? <span className={cx("inline-flex items-center gap-1 font-label text-label-sm", r.attendance.ok ? "text-success" : "text-error")}><Icon name={r.attendance.ok ? "check_circle" : "error"} filled className="text-[16px]" />{r.attendance.label}</span> : <span className="text-text-muted">—</span>}</td>
                <td className="px-4 py-3"><Pill tone={r.tone}>{r.status}</Pill></td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <EmptyState icon="filter_alt_off" text="Filtreye uyan kayıt yok." />}
      </Card>
    </div>
  );
}

export function MiniStat({ icon, color, label, value, bar }: { icon: string; color: string; label: string; value: React.ReactNode; bar?: number }) {
  return (
    <Card className="p-4 flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <IconTile icon={icon} color={color} size={36} />
        <div className="min-w-0">
          <p className="font-label text-label-sm text-on-surface-muted">{label}</p>
          <p className="font-display text-headline-md tabular-nums leading-tight">{value}</p>
        </div>
      </div>
      {bar != null && <Bar value={bar} color={color} thin />}
    </Card>
  );
}

// ── Kartlar & listeler ──────────────────────────────────────────────────
export function OnlineCard({ t, agentId, footer }: { t: OnlineTraining; agentId?: string; footer?: React.ReactNode }) {
  const { enrollment, onlineProgress } = useTraining();
  const e = agentId ? enrollment(agentId, t.id) : undefined;
  const p = onlineProgress(e);
  return (
    <Card className="flex flex-col overflow-hidden hover:shadow-md transition-shadow">
      <Link href={`/learning/online/${t.id}`} className="flex flex-col flex-1">
        <div className="h-24 flex items-center justify-between px-5" style={{ background: `linear-gradient(135deg, ${t.color}22, ${t.color}08)` }}>
          <IconTile icon={t.icon} color={t.color} size={48} />
          {agentId && <OnlineStatusPill e={e} />}
        </div>
        <div className="p-5 flex flex-col gap-3 flex-1">
          <div>
            <p className="font-title text-title-md leading-snug">{t.title}</p>
            <p className="font-body text-body-sm text-on-surface-muted mt-1 line-clamp-1">{t.summary}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">{t.competencyIds.map((c) => <CompetencyChip key={c} id={c} />)}</div>
          <div className="mt-auto flex items-center gap-4 font-label text-label-sm text-on-surface-muted">
            <span className="inline-flex items-center gap-1"><Icon name="schedule" className="text-[16px]" />{durationLabel(t.durationMin)}</span>
            <span className="inline-flex items-center gap-1 text-on-amber-container"><Icon name="bolt" className="text-[16px]" />{t.xp} XP</span>
            {t.exam && <span className="inline-flex items-center gap-1"><Icon name="quiz" className="text-[16px]" />Sınav</span>}
          </div>
          {e && e.status !== "completed" && <div className="flex items-center gap-2"><Bar value={p} color={t.color} thin /><span className="font-mono text-mono-sm tabular-nums">%{p}</span></div>}
        </div>
      </Link>
      {footer && <div className="px-5 pb-4">{footer}</div>}
    </Card>
  );
}

export function DateBlock({ iso, highlight }: { iso: string; highlight?: boolean }) {
  const d = new Date(iso);
  return (
    <div className={cx("w-14 shrink-0 rounded-md flex flex-col items-center justify-center py-2", highlight ? "bg-amber text-white" : "bg-surface-muted text-on-surface")}>
      <span className="font-label text-label-sm uppercase">{d.toLocaleDateString("tr-TR", { month: "short" })}</span>
      <span className="font-display text-headline-lg leading-none tabular-nums">{d.getDate()}</span>
      <span className="font-label text-label-sm">{d.toLocaleDateString("tr-TR", { weekday: "short" })}</span>
    </div>
  );
}

export function ClassroomRow({ c, showContentLink = true, right, highlightAgent }: { c: ClassroomSession; showContentLink?: boolean; right?: React.ReactNode; highlightAgent?: string }) {
  const today = isToday(c.startIso);
  const body = (
    <div className="flex items-center gap-4 flex-1 min-w-0">
      <DateBlock iso={c.startIso} highlight={today} />
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <p className="font-title text-title-md truncate">{c.title}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 font-label text-label-sm text-on-surface-muted">
          <span className="inline-flex items-center gap-1"><Icon name="schedule" className="text-[16px]" />{fmtRange(c.startIso, c.endIso)}</span>
          <span className="inline-flex items-center gap-1"><Icon name="location_on" className="text-[16px]" />{c.room}</span>
          <span className="inline-flex items-center gap-1"><Icon name="group" className="text-[16px]" />{c.participantIds.length} kişi</span>
          {highlightAgent && c.attendance[highlightAgent] && <span className={cx("inline-flex items-center gap-1", c.attendance[highlightAgent] === "present" ? "text-success" : "text-error")}><Icon name="how_to_reg" className="text-[16px]" />{c.attendance[highlightAgent] === "present" ? "Katıldın" : "Katılmadın"}</span>}
        </div>
      </div>
    </div>
  );
  return (
    <div className={cx("flex items-center gap-3 p-3 rounded-md border", today ? "border-amber/50 bg-amber-container/30" : "border-outline-variant")}>
      {showContentLink ? <Link href={`/learning/classroom/${c.id}`} className="flex-1 min-w-0 hover:opacity-80">{body}</Link> : body}
      {right}
      {showContentLink && <Icon name="chevron_right" className="text-[20px] text-on-surface-muted" />}
    </div>
  );
}

export function MicroRow({ m, showAgent, right }: { m: MicroTask; showAgent?: boolean; right?: React.ReactNode }) {
  const s = MICRO_STATUS[m.status];
  const overdue = m.status === "assigned" && new Date(m.dueIso) < new Date();
  return (
    <div className="flex items-center gap-3 p-3 rounded-md border border-outline-variant hover:bg-surface-subtle">
      <Link href={`/learning/micro/${m.id}`} className="flex items-center gap-4 flex-1 min-w-0">
        <IconTile icon={m.contentKind === "video" ? "smart_display" : m.contentKind === "ses" ? "headphones" : "article"} color="#7C3AED" size={44} />
        <div className="flex-1 min-w-0">
          <p className="font-title text-title-md truncate">{m.title}</p>
          <p className="font-body text-body-sm text-on-surface-muted truncate">{m.reason || m.topic}</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 font-label text-label-sm text-on-surface-muted">
            <span className="inline-flex items-center gap-1"><Icon name="schedule" className="text-[14px]" />{m.durationMin} dk</span>
            <span className="inline-flex items-center gap-1"><Icon name="help" className="text-[14px]" />{m.questions.length} soru</span>
            <span className={cx("inline-flex items-center gap-1", overdue && "text-error")}><Icon name="event" className="text-[14px]" />{relDay(m.dueIso)}</span>
          </div>
        </div>
      </Link>
      {showAgent && <div className="hidden md:block w-40"><PersonLine id={m.agentId} /></div>}
      {m.score != null && <span className={cx("font-display text-title-md tabular-nums", m.score >= m.passScore ? "text-success" : "text-error")}>%{m.score}</span>}
      <Pill tone={overdue ? "error" : s.tone}>{overdue ? "Gecikti" : s.label}</Pill>
      {right}
    </div>
  );
}

// ── Etkileşim: soru-cevap, yorum, feedback ─────────────────────────────
function Composer({ placeholder, onSend, cta = "Gönder" }: { placeholder: string; onSend: (t: string) => void; cta?: string }) {
  const [t, setT] = useState("");
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (t.trim()) { onSend(t.trim()); setT(""); } }}>
      <input className={inputCls} value={t} onChange={(e) => setT(e.target.value)} placeholder={placeholder} />
      <Button type="submit" disabled={!t.trim()} className="shrink-0"><Icon name="send" className="text-[16px]" /> {cta}</Button>
    </form>
  );
}

function Who({ id, at }: { id?: string; at: string }) {
  const { person } = useTraining();
  const p = person(id);
  return (
    <div className="flex items-center gap-2">
      {p ? <Avatar name={p.name} size={24} /> : <span className="w-6 h-6 rounded-full bg-surface-muted flex items-center justify-center"><Icon name="person_off" className="text-[14px] text-on-surface-muted" /></span>}
      <span className="font-label text-label-lg">{p ? p.name : "Anonim"}</span>
      {p?.role === "Quality" && <Pill tone="primary">Eğitmen</Pill>}
      <span className="font-mono text-mono-sm text-text-muted">{relDay(at)}</span>
    </div>
  );
}

export function QASection({ sessionId }: { sessionId: string }) {
  const { qa, can, ask, answer } = useTraining();
  const items = qa.filter((x) => x.sessionId === sessionId);
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-4">
      {can("act.ask") && <Composer placeholder="Eğitmene veya katılımcılara soru sor…" onSend={(t) => ask(sessionId, t)} cta="Sor" />}
      {items.length === 0 && <EmptyState icon="help" text="Henüz soru yok." />}
      {items.map((q) => (
        <div key={q.id} className="rounded-md border border-outline-variant p-4 flex flex-col gap-3">
          <Who id={q.authorId} at={q.at} />
          <p className="font-body text-body-md">{q.text}</p>
          {q.answers.length > 0 && (
            <div className="flex flex-col gap-3 pl-4 border-l-2 border-primary-container">
              {q.answers.map((a) => <div key={a.id} className="flex flex-col gap-1"><Who id={a.authorId} at={a.at} /><p className="font-body text-body-md text-on-surface-subtle">{a.text}</p></div>)}
            </div>
          )}
          {can("act.answer") && (openId === q.id
            ? <Composer placeholder="Cevabını yaz…" onSend={(t) => { answer(q.id, t); setOpenId(null); }} cta="Cevapla" />
            : <Button variant="ghost" className="self-start" onClick={() => setOpenId(q.id)}><Icon name="reply" className="text-[16px]" /> Cevapla</Button>)}
          {q.answers.length === 0 && !can("act.answer") && <span className="font-label text-label-sm text-warning">Cevap bekliyor</span>}
        </div>
      ))}
    </div>
  );
}

export function CommentsSection({ sessionId }: { sessionId: string }) {
  const { comments, can, comment } = useTraining();
  const items = comments.filter((x) => x.sessionId === sessionId);
  return (
    <div className="flex flex-col gap-4">
      {can("act.comment") && <Composer placeholder="Yorum yaz…" onSend={(t) => comment(sessionId, t)} />}
      {items.length === 0 && <EmptyState icon="chat" text="Henüz yorum yok." />}
      {items.map((c) => <div key={c.id} className="flex flex-col gap-1.5 pb-3 border-b border-outline-variant last:border-0"><Who id={c.authorId} at={c.at} /><p className="font-body text-body-md">{c.text}</p></div>)}
    </div>
  );
}

export function FeedbackForm({ sessionId }: { sessionId: string }) {
  const { sendFeedback, feedback, actorId } = useTraining();
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [anon, setAnon] = useState<boolean | null>(null);
  const [sent, setSent] = useState(false);
  // İsimli feedback kayıttan bulunur; anonimde kimlik saklanmadığı için yalnızca bu oturumdaki gönderim hatırlanır.
  const mine = sent || feedback.some((f) => f.sessionId === sessionId && f.authorId === actorId);
  if (mine) return <div className="flex items-center gap-2 p-4 rounded-md bg-success-container text-on-success-container"><Icon name="task_alt" filled className="text-[20px]" /><span className="font-label text-label-lg">Değerlendirmeni gönderdin. Teşekkürler!</span></div>;
  return (
    <div className="flex flex-col gap-4 p-4 rounded-md border border-outline-variant bg-surface-subtle">
      <div className="flex items-center justify-between flex-wrap gap-2"><span className="font-label text-label-lg">Eğitimi nasıl buldun?</span><Stars value={rating} onChange={setRating} size={28} /></div>
      <textarea className={inputCls} rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Görüş ve önerilerin…" />
      <div className="flex flex-col gap-2">
        <span className="font-label text-label-sm text-on-surface-muted">Nasıl gönderilsin?</span>
        <div className="grid grid-cols-2 gap-2">
          {([[false, "badge", "Açık (isimli)", "Adın eğitmene görünür"], [true, "visibility_off", "Anonim", "Adın hiçbir rolde görünmez"]] as const).map(([v, icon, label, sub]) => (
            <button key={label} type="button" aria-pressed={anon === v} onClick={() => setAnon(v)}
              className={cx("flex items-center gap-3 p-3 rounded-md border text-left", anon === v ? "border-primary bg-primary-container/50" : "border-outline-variant bg-surface-card hover:bg-surface-subtle")}>
              <Icon name={icon} filled className="text-[22px]" />
              <div><p className="font-label text-label-lg">{label}</p><p className="font-body text-body-sm text-on-surface-muted">{sub}</p></div>
            </button>
          ))}
        </div>
      </div>
      <div className="flex justify-end">
        <Button disabled={!rating || anon == null} onClick={() => { sendFeedback(sessionId, rating, text.trim(), anon!); setSent(true); }}>
          <Icon name="send" className="text-[16px]" /> {anon ? "Anonim gönder" : "Gönder"}
        </Button>
      </div>
    </div>
  );
}

export function FeedbackList({ sessionId }: { sessionId?: string }) {
  const { feedback, can, replyFeedback, classroom } = useTraining();
  const items = feedback.filter((f) => !sessionId || f.sessionId === sessionId);
  const [openId, setOpenId] = useState<string | null>(null);
  const avgRating = items.length ? (items.reduce((s, f) => s + f.rating, 0) / items.length).toFixed(1) : null;
  return (
    <div className="flex flex-col gap-3">
      {avgRating && <div className="flex items-center gap-2"><Stars value={Math.round(Number(avgRating))} /><span className="font-display text-title-md tabular-nums">{avgRating.replace(".", ",")}</span><span className="font-body text-body-sm text-on-surface-muted">• {items.length} değerlendirme</span></div>}
      {items.length === 0 && <EmptyState icon="reviews" text="Henüz değerlendirme yok." />}
      {items.map((f) => (
        <div key={f.id} className="rounded-md border border-outline-variant p-4 flex flex-col gap-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            {/* Anonim feedback'te kimlik bilgisi hiç tutulmaz; burada her rol yalnızca "Anonim" görür. */}
            <Who id={f.anonymous ? undefined : f.authorId} at={f.at} />
            <Stars value={f.rating} />
          </div>
          {!sessionId && <span className="font-label text-label-sm text-on-surface-muted">{classroom.find((c) => c.id === f.sessionId)?.title}</span>}
          {f.text && <p className="font-body text-body-md">{f.text}</p>}
          {f.reply && <div className="pl-4 border-l-2 border-primary-container flex flex-col gap-1"><Who id={f.reply.authorId} at={f.reply.at} /><p className="font-body text-body-md text-on-surface-subtle">{f.reply.text}</p></div>}
          {!f.reply && can("act.replyFeedback") && (openId === f.id
            ? <Composer placeholder="Cevabını yaz…" onSend={(t) => { replyFeedback(f.id, t); setOpenId(null); }} cta="Cevapla" />
            : <Button variant="ghost" className="self-start" onClick={() => setOpenId(f.id)}><Icon name="reply" className="text-[16px]" /> Cevapla</Button>)}
        </div>
      ))}
    </div>
  );
}

/** Kalite/Yönetici: tüm sınıf içi eğitimlerin soru, yorum ve feedback'leri. */
export function InteractionsPanel() {
  const { classroom, qa, comments, feedback } = useTraining();
  const [sid, setSid] = useState("");
  const [kind, setKind] = useState<"qa" | "comments" | "feedback">("qa");
  const sessions = classroom.filter((c) => qa.some((x) => x.sessionId === c.id) || comments.some((x) => x.sessionId === c.id) || feedback.some((x) => x.sessionId === c.id));
  const list = sid ? [sid] : sessions.map((s) => s.id);
  const unanswered = qa.filter((q) => q.answers.length === 0).length;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2 items-center">
        {([["qa", "help", `Sorular`, unanswered], ["comments", "chat", "Yorumlar", 0], ["feedback", "reviews", "Feedback", 0]] as const).map(([k, icon, label, badge]) => (
          <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k}
            className={cx("inline-flex items-center gap-2 px-3 py-2 rounded-full border font-label text-label-lg", kind === k ? "bg-primary text-on-primary border-primary" : "border-outline-variant text-on-surface-muted hover:text-on-surface")}>
            <Icon name={icon} className="text-[18px]" /> {label}{badge ? <span className="min-w-5 h-5 px-1 rounded-full bg-error text-on-error text-label-sm inline-flex items-center justify-center">{badge}</span> : null}
          </button>
        ))}
        <select className={cx(inputCls, "!w-auto ml-auto")} value={sid} onChange={(e) => setSid(e.target.value)} aria-label="Eğitim">
          <option value="">Tüm sınıf içi eğitimler</option>{sessions.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
      </div>
      {kind === "feedback" ? <Card className="p-5"><FeedbackList sessionId={sid || undefined} /></Card> : list.map((id) => {
        const c = classroom.find((x) => x.id === id)!;
        const n = kind === "qa" ? qa.filter((x) => x.sessionId === id).length : comments.filter((x) => x.sessionId === id).length;
        if (!n) return null;
        return (
          <Card key={id} className="p-5 flex flex-col gap-4">
            <Link href={`/learning/classroom/${id}`} className="font-title text-title-md hover:underline inline-flex items-center gap-2"><Icon name="groups" className="text-[18px] text-amber" />{c.title}<span className="font-body text-body-sm text-on-surface-muted">• {fmtDay(c.startIso)}</span></Link>
            {kind === "qa" ? <QASection sessionId={id} /> : <CommentsSection sessionId={id} />}
          </Card>
        );
      })}
    </div>
  );
}

// ── Planlama → Kalite bildirimleri ─────────────────────────────────────
export function NoticesPanel({ sentByMe }: { sentByMe?: boolean }) {
  const { notices, can, markNoticeRead, person, classroom, actorId } = useTraining();
  const items = notices.filter((n) => !sentByMe || n.senderId === actorId);
  if (!items.length) return <Card className="p-5"><EmptyState icon="notifications_off" text="Bildirim yok." /></Card>;
  return (
    <div className="flex flex-col gap-3">
      {items.map((n) => {
        const s = classroom.find((c) => c.id === n.sessionId);
        const conflict = n.kind === "conflict";
        return (
          <Card key={n.id} className={cx("p-4 flex items-start gap-4", !n.read && !sentByMe && "border-l-4 border-l-primary")}>
            <IconTile icon={conflict ? "event_busy" : "event_available"} color={conflict ? "#B91C1C" : "#047857"} size={44} />
            <div className="flex-1 min-w-0 flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone={conflict ? "error" : "success"}>{conflict ? "Çakışma" : "Müsaitlik"}</Pill>
                <span className="font-label text-label-lg">{person(n.agentId)?.name}</span>
                <span className="font-mono text-mono-sm text-text-muted">{relDay(n.at)} • {person(n.senderId)?.name} (Planlama)</span>
              </div>
              <p className="font-body text-body-md">{n.message}</p>
              <div className="flex flex-wrap gap-3 font-label text-label-sm text-on-surface-muted">
                {s && <span className="inline-flex items-center gap-1"><Icon name="groups" className="text-[14px]" />{s.title} • {fmtDay(s.startIso)} {fmtRange(s.startIso, s.endIso)}</span>}
                {n.fromDate && <span className="inline-flex items-center gap-1"><Icon name="date_range" className="text-[14px]" />{fmtDay(n.fromDate)} – {fmtDay(n.toDate!)}</span>}
              </div>
            </div>
            {sentByMe ? <Pill tone={n.read ? "success" : "neutral"}>{n.read ? "Kalite gördü" : "Gönderildi"}</Pill>
              : n.read ? <Pill tone="neutral"><Icon name="done_all" className="text-[12px]" /> Ele alındı</Pill>
              : can("act.resolveNotice") ? <Button variant="secondary" onClick={() => markNoticeRead(n.id)}><Icon name="done" className="text-[16px]" /> Ele alındı</Button>
              : <Pill tone="warning">Yeni</Pill>}
          </Card>
        );
      })}
    </div>
  );
}

