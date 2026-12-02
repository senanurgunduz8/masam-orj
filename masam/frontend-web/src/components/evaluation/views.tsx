"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Criterion } from "@/config/quality.config";
import { SCORECARD_TOTAL } from "@/config/scorecard.config";
import { conversationScore, criterionStats, histogram, inPeriod, periodLabel, previousPeriod, trendSeries, type Period } from "@/lib/evaluation/scoring";
import type { CallEvaluation } from "@/lib/evaluation/types";
import { LOCATIONS, PEOPLE, SOURCING_LABEL, TEAMS, TENURE_BUCKETS, tenureMonths, type Sourcing } from "@/lib/mock/org";
import { useQuality } from "@/lib/quality-store";
import { useSettings } from "@/lib/settings-store";
import { useTraining } from "@/lib/training-store";
import { Avatar, Button, Card, Drawer, Field, Icon, Pill, inputCls, cx } from "@/components/ui";
import { EmptyState, IconTile, SectionHead, Segmented, relDay } from "@/components/training/common";
import { CallDrawer, CriterionDrawer, Legend, ScoreBadge, StackBar, TrendChart, fmt1 } from "./parts";

// ═════════════════════════════════════════════════════════════════════════
// Ortak görünüm: bir MT veya MT grubu için değerlendirme özeti
// ═════════════════════════════════════════════════════════════════════════
export function EvalOverview({ agentIds, period, rankFor, feedbackAgentId }: { agentIds: string[]; period: Period; rankFor?: string; feedbackAgentId?: string }) {
  const { evaluations, cfg, conversationScoreOf } = useQuality();
  const { criteria } = useSettings();
  const { can } = useTraining();
  const [gran, setGran] = useState<"month" | "quarter">("month");
  const [crit, setCrit] = useState<Criterion | null>(null);
  const [call, setCall] = useState<CallEvaluation | null>(null);
  const [fb, setFb] = useState<Criterion | null>(null);

  const ids = useMemo(() => new Set(agentIds), [agentIds]);
  const all = useMemo(() => evaluations.filter((e) => ids.has(e.agentId)), [evaluations, ids]);
  const evs = useMemo(() => all.filter((e) => inPeriod(e.dateIso, period)), [all, period]);
  const prev = previousPeriod(period);
  const prevScore = prev ? conversationScore(all.filter((e) => inPeriod(e.dateIso, prev)), cfg).score : null;
  const cs = conversationScore(evs, cfg);
  const delta = cs.score != null && prevScore != null ? cs.score - prevScore : null;
  const stats = criteria.map((c) => criterionStats(evs, c, cfg));
  const ranked = [...stats].filter((s) => s.avg != null).sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));
  const hist = histogram(evs.filter((e) => e.type !== "realtime"), cfg);
  const totalW = criteria.reduce((s, c) => s + c.weight, 0) || 1;

  const ranking = useMemo(() => {
    if (!rankFor) return null;
    const pool = PEOPLE.filter((p) => p.role === "Agent" && p.active !== false)
      .map((p) => ({ id: p.id, s: conversationScoreOf(p.id, (e) => inPeriod(e.dateIso, period)) }))
      .filter((x) => x.s != null).sort((a, b) => (b.s ?? 0) - (a.s ?? 0));
    return { rank: pool.findIndex((x) => x.id === rankFor) + 1, total: pool.length };
  }, [rankFor, period, conversationScoreOf]);

  if (!evs.length) return <Card className="p-6"><EmptyState icon="query_stats" text={`${periodLabel(period)} döneminde değerlendirme yok.`} /></Card>;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-4 p-6 flex flex-col gap-4">
          <span className="font-label text-label-sm text-on-surface-muted uppercase tracking-wide">Konuşma analizi skoru • {periodLabel(period)}</span>
          <div className="flex items-end gap-3">
            <span className="font-display text-[56px] leading-none font-bold tabular-nums" style={{ color: cs.score != null && cs.score >= 90 ? "#047857" : cs.score != null && cs.score >= 80 ? "#65A30D" : "#D97706" }}>{fmt1(cs.score)}</span>
            {delta != null && <Pill tone={delta >= 0 ? "success" : "error"}><Icon name={delta >= 0 ? "arrow_upward" : "arrow_downward"} className="text-[12px]" />{fmt1(Math.abs(delta))}</Pill>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-md bg-surface-subtle p-2.5"><p className="font-label text-label-sm text-on-surface-muted inline-flex items-center gap-1"><Icon name="smart_toy" className="text-[14px]" />Otomatik</p><p className="font-display text-title-md tabular-nums">{fmt1(cs.auto && Math.round(cs.auto * 10) / 10)}</p></div>
            <div className="rounded-md bg-surface-subtle p-2.5"><p className="font-label text-label-sm text-on-surface-muted inline-flex items-center gap-1"><Icon name="person" className="text-[14px]" />Takım lideri</p><p className="font-display text-title-md tabular-nums">{fmt1(cs.manual && Math.round(cs.manual * 10) / 10)}</p></div>
          </div>
          <p className="font-body text-body-sm text-text-muted">{evs.length} değerlendirme • skor = (otomatik + takım lideri) / 2</p>
          {ranking && ranking.rank > 0 && (
            <div className="flex items-center gap-3 p-3 rounded-md bg-amber-container/50 border border-amber/30">
              <Icon name="leaderboard" filled className="text-[24px] text-amber" />
              <div><p className="font-display text-headline-md tabular-nums">{ranking.rank}. <span className="font-body text-body-sm text-on-surface-muted">/ {ranking.total}</span></p><p className="font-label text-label-sm text-on-surface-muted">Genel sıralama</p></div>
            </div>
          )}
        </Card>
        <Card className="lg:col-span-8 p-6 flex flex-col gap-3">
          <SectionHead icon="show_chart" title="Trend" right={<Segmented value={gran} onChange={setGran} items={[{ key: "month", label: "Aylık" }, { key: "quarter", label: "Çeyreklik" }]} />} />
          <TrendChart data={trendSeries(all, cfg, gran)} />
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-6 flex flex-col gap-4">
          <SectionHead icon="balance" title="Kriter ağırlıkları" color="#2563EB" right={<span className="font-label text-label-sm text-on-surface-muted">skora etkisi</span>} />
          <div className="flex h-3 rounded-full overflow-hidden">
            {criteria.map((c, i) => <div key={c.id} title={`${c.name} %${c.weight}`} style={{ width: `${(c.weight / totalW) * 100}%`, background: `hsl(${150 + i * 28} 55% ${38 + (i % 3) * 8}%)` }} />)}
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
            {criteria.map((c, i) => (
              <li key={c.id} className="flex items-center gap-2 font-label text-label-sm">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: `hsl(${150 + i * 28} 55% ${38 + (i % 3) * 8}%)` }} />
                <span className="flex-1 truncate">{c.name}</span><span className="tabular-nums text-on-surface-muted">%{c.weight}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-6 flex flex-col gap-4">
          <SectionHead icon="bar_chart" title="Puan dağılımı" color="#7C3AED" right={<span className="font-label text-label-sm text-on-surface-muted">çağrı skoru</span>} />
          <div className="flex items-end gap-3 h-32">
            {hist.map((b) => {
              const max = Math.max(...hist.map((x) => x.n), 1);
              return (
                <div key={b.label} className="flex-1 flex flex-col items-center justify-end gap-1 h-full">
                  <span className="font-mono text-mono-sm tabular-nums">{b.total ? `%${Math.round((b.n / b.total) * 100)}` : ""}</span>
                  <div className="w-full rounded-t-md" style={{ height: `${(b.n / max) * 80}%`, minHeight: b.n ? 4 : 0, background: b.color }} />
                  <span className="font-label text-label-sm text-on-surface-muted">{b.label}</span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {([["En başarılı 5 kriter", "thumb_up", "#047857", ranked.slice(0, 5)], ["En düşük 5 kriter", "trending_down", "#B91C1C", [...ranked].reverse().slice(0, 5)]] as const).map(([title, icon, color, list]) => (
          <Card key={title} className="p-6 flex flex-col gap-3">
            <SectionHead icon={icon} title={title} color={color} />
            {list.map((s, i) => (
              <button key={s.criterion.id} type="button" onClick={() => setCrit(s.criterion)} className="flex items-center gap-3 p-2 rounded-md hover:bg-surface-subtle text-left">
                <span className="w-6 font-display text-title-md text-on-surface-muted tabular-nums">{i + 1}</span>
                <span className="flex-1 font-label text-label-lg truncate">{s.criterion.name}</span>
                <ScoreBadge score={s.avg != null ? Math.round(s.avg * 10) / 10 : null} />
              </button>
            ))}
          </Card>
        ))}
      </div>

      <Card className="p-6 flex flex-col gap-4">
        <SectionHead icon="checklist" title="Kriter bazlı sonuçlar" color="#D97706" right={<Legend items={cfg.optionSet("five").options} />} />
        <ul className="flex flex-col divide-y divide-outline-variant">
          {stats.map((s) => (
            <li key={s.criterion.id} className="py-3 flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
              <button type="button" onClick={() => setCrit(s.criterion)} className="md:w-64 shrink-0 text-left group">
                <p className="font-label text-label-lg group-hover:underline">{s.criterion.name}</p>
                <p className="font-label text-label-sm text-on-surface-muted">Ağırlık %{s.criterion.weight} • {s.n} değerlendirme</p>
              </button>
              <button type="button" onClick={() => setCrit(s.criterion)} className="flex-1"><StackBar parts={s.options.map((o) => ({ ...o, n: s.counts[o.id] }))} height={12} /></button>
              <span className="md:w-36 font-label text-label-sm whitespace-nowrap" style={{ color: s.top.color }}>%{Math.round(s.topShare * 100)} {s.top.label}</span>
              {feedbackAgentId && can("eval.startFeedback") && (
                <Button variant="secondary" onClick={() => setFb(s.criterion)} className="shrink-0"><Icon name="chat_add_on" className="text-[16px]" /> Geri bildirim</Button>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <CriterionDrawer criterion={crit} evs={evs} showAgent={agentIds.length > 1} onClose={() => setCrit(null)} onOpenCall={(e) => setCall(e)} />
      <CallDrawer ev={call} onClose={() => setCall(null)} />
      {feedbackAgentId && <FeedbackStarter agentId={feedbackAgentId} criterion={fb} period={period} onClose={() => setFb(null)} />}
    </div>
  );
}

/** TL → MT kriter bazlı geri bildirim; mesaj önceki dönemlerle kıyaslanarak önerilir. */
function FeedbackStarter({ agentId, criterion, period, onClose }: { agentId: string; criterion: Criterion | null; period: Period; onClose: () => void }) {
  const { evalsOf, cfg, startFeedback } = useQuality();
  const { person } = useTraining();
  const [text, setText] = useState<string | null>(null);
  const suggestion = useMemo(() => {
    if (!criterion) return "";
    const evs = evalsOf(agentId);
    // Kıyas: seçili ay (ay seçilmediyse dönemin son ayı) ↔ önceki 3 ay.
    const now = new Date();
    const lastMonthOfPeriod = period.month >= 0 ? period.month : period.quarter > 0 ? period.quarter * 3 - 1 : 11;
    const ref = new Date(period.year, lastMonthOfPeriod, 1);
    const month = ref > now ? new Date(now.getFullYear(), now.getMonth(), 1) : ref;
    const monthEnd = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    const from = new Date(month.getFullYear(), month.getMonth() - 3, 1);
    const cur = criterionStats(evs.filter((e) => { const d = new Date(e.dateIso); return d >= month && d < monthEnd; }), criterion, cfg);
    const before = criterionStats(evs.filter((e) => { const d = new Date(e.dateIso); return d >= from && d < month; }), criterion, cfg);
    const monthName = month.toLocaleDateString("tr-TR", { month: "long" });
    const worst = [...cur.options].filter((o) => o.score != null && cur.counts[o.id] > 0).sort((a, b) => (a.score ?? 0) - (b.score ?? 0))[0];
    const first = person(agentId)?.name.split(" ")[0];
    if (before.n && worst && worst.id !== before.top.id)
      return `${first}, "${criterion.name}" kriterinde genelde "${before.top.label}" alıyordun; ${monthName} ayında "${worst.label}" almışsın. Bununla ilgili konuşalım mı?`;
    return `${first}, "${criterion.name}" kriterindeki sonuçlarını birlikte değerlendirelim mi?`;
  }, [criterion, agentId, period, evalsOf, cfg, person]);
  if (!criterion) return null;
  const value = text ?? suggestion;
  return (
    <Drawer open title="Kriter bazlı geri bildirim" subtitle={`${person(agentId)?.name} • ${criterion.name}`} onClose={() => { setText(null); onClose(); }}
      footer={<><Button variant="secondary" onClick={() => { setText(null); onClose(); }}>Vazgeç</Button><Button disabled={!value.trim()} onClick={() => { startFeedback(agentId, criterion.id, value.trim()); setText(null); onClose(); }}><Icon name="send" className="text-[16px]" /> Gönder</Button></>}>
      <Field label="Mesaj"><textarea className={inputCls} rows={6} value={value} onChange={(e) => setText(e.target.value)} /></Field>
      <p className="font-body text-body-sm text-text-muted">Mesaj, kriter geçmişine göre otomatik önerildi; düzenleyebilirsin.</p>
    </Drawer>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// İtiraz & geri bildirim yazışmaları
// ═════════════════════════════════════════════════════════════════════════
export function ThreadsPanel({ agentIds }: { agentIds: string[] }) {
  const { threads, evaluations, replyThread } = useQuality();
  const { can, person, actorId, viewRole } = useTraining();
  const { criteria } = useSettings();
  const [open, setOpen] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [call, setCall] = useState<CallEvaluation | null>(null);
  const list = threads.filter((t) => agentIds.includes(t.agentId));
  if (!list.length) return <Card className="p-5"><EmptyState icon="forum" text="Yazışma yok." /></Card>;
  return (
    <div className="flex flex-col gap-3">
      {list.map((t) => {
        const ev = evaluations.find((e) => e.id === t.evalId);
        const crit = criteria.find((c) => c.id === t.criterionId);
        const objection = t.kind === "objection";
        // İtirazı TL, TL geri bildirimini MT cevaplar.
        const canReply = objection ? can("eval.replyObjection") : viewRole === "Agent" && t.agentId === actorId;
        return (
          <Card key={t.id} className={cx("p-4 flex flex-col gap-3", t.status === "open" && "border-l-4", t.status === "open" && (objection ? "border-l-amber" : "border-l-primary"))}>
            <div className="flex flex-wrap items-center gap-2">
              <IconTile icon={objection ? "feedback" : "chat"} color={objection ? "#D97706" : "#00684A"} size={36} />
              <div className="flex-1 min-w-0">
                <p className="font-label text-label-lg">{objection ? "İtiraz / geri bildirim" : "Takım lideri geri bildirimi"} • {person(t.agentId)?.name}</p>
                <p className="font-label text-label-sm text-on-surface-muted">
                  {ev && <button type="button" className="font-mono hover:underline" onClick={() => setCall(ev)}>Çağrı {ev.callId}</button>}
                  {crit && <span>Kriter: {crit.name}</span>} • {relDay(t.createdAt)}
                </p>
              </div>
              <Pill tone={t.status === "open" ? "warning" : "success"}>{t.status === "open" ? "Cevap bekliyor" : "Cevaplandı"}</Pill>
            </div>
            <div className="flex flex-col gap-2 pl-2">
              {t.messages.map((m, i) => (
                <div key={i} className="flex items-start gap-2">
                  <Avatar name={person(m.authorId)?.name ?? "?"} size={24} />
                  <div className="flex-1 min-w-0 rounded-md bg-surface-subtle px-3 py-2"><p className="font-label text-label-sm text-on-surface-muted">{person(m.authorId)?.name} • {relDay(m.at)}</p><p className="font-body text-body-md">{m.text}</p></div>
                </div>
              ))}
            </div>
            {canReply && (open === t.id ? (
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { replyThread(t.id, text.trim()); setText(""); setOpen(null); } }}>
                <input className={inputCls} value={text} onChange={(e) => setText(e.target.value)} placeholder="Cevabını yaz…" autoFocus />
                <Button type="submit" disabled={!text.trim()}><Icon name="send" className="text-[16px]" /></Button>
              </form>
            ) : <Button variant="ghost" className="self-start" onClick={() => { setOpen(t.id); setText(""); }}><Icon name="reply" className="text-[16px]" /> Cevapla</Button>)}
          </Card>
        );
      })}
      <CallDrawer ev={call} onClose={() => setCall(null)} />
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Ekip listesi (TL / Kalite)
// ═════════════════════════════════════════════════════════════════════════
export function AgentScoreGrid({ agentIds, period, onSelect }: { agentIds: string[]; period: Period; onSelect: (id: string) => void }) {
  const { conversationScoreOf, evalsOf, cfg, threads } = useQuality();
  const { teamName, person } = useTraining();
  const prev = previousPeriod(period);
  const rows = agentIds.map((id) => {
    const s = conversationScoreOf(id, (e) => inPeriod(e.dateIso, period));
    const p = prev ? conversationScoreOf(id, (e) => inPeriod(e.dateIso, prev)) : null;
    const series = trendSeries(evalsOf(id), cfg, "month").map((x) => x.score);
    return { id, s, d: s != null && p != null ? s - p : null, series, open: threads.filter((t) => t.agentId === id && t.status === "open" && t.kind === "objection").length };
  }).sort((a, b) => (b.s ?? -1) - (a.s ?? -1));
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {rows.map((r) => {
        const p = person(r.id)!;
        const vals = r.series.filter((x): x is number => x != null);
        const min = Math.min(...vals, 70), max = 100;
        return (
          <button key={r.id} type="button" onClick={() => onSelect(r.id)} className="text-left">
            <Card className={cx("p-4 flex flex-col gap-3 hover:shadow-md transition-shadow h-full", p.active === false && "opacity-60")}>
              <div className="flex items-center gap-3">
                <Avatar name={p.name} size={40} />
                <div className="flex-1 min-w-0">
                  <p className="font-title text-title-md truncate">{p.name}{p.active === false && <span className="font-label text-label-sm text-on-surface-muted"> • pasif</span>}</p>
                  <p className="font-label text-label-sm text-on-surface-muted truncate">{teamName(p.teamId)}</p>
                </div>
                <ScoreBadge score={r.s} size="lg" />
              </div>
              <div className="flex items-center gap-3">
                <svg viewBox="0 0 120 28" className="flex-1 h-7" aria-hidden>
                  <polyline fill="none" stroke="#00684A" strokeWidth={1.8} points={r.series.map((v, i) => (v == null ? null : `${(i / 11) * 120},${28 - ((v - min) / (max - min)) * 26 - 1}`)).filter(Boolean).join(" ")} />
                </svg>
                {r.d != null && <Pill tone={r.d >= 0 ? "success" : "error"}><Icon name={r.d >= 0 ? "arrow_upward" : "arrow_downward"} className="text-[12px]" />{fmt1(Math.abs(r.d))}</Pill>}
                {r.open > 0 && <Pill tone="warning"><Icon name="feedback" className="text-[12px]" />{r.open}</Pill>}
              </div>
            </Card>
          </button>
        );
      })}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Kalite: kriter yönetimi
// ═════════════════════════════════════════════════════════════════════════
export function CriteriaAdmin() {
  const { criteria, optionSets, update, reset } = useSettings();
  const total = criteria.reduce((s, c) => s + (Number(c.weight) || 0), 0);
  const set = (id: string, patch: Partial<Criterion>) => update("criteria", criteria.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const [name, setName] = useState("");
  return (
    <div className="flex flex-col gap-5">
      <WeightBanner total={total} label="Kriter ağırlıkları toplamı" />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px]">
          <thead><tr className="text-left border-b border-outline-variant">{["Kriter", "Değerlendirme seçenekleri", "Ağırlık", ""].map((h) => <th key={h} className="px-4 py-3 font-label text-label-sm text-on-surface-muted uppercase">{h}</th>)}</tr></thead>
          <tbody>
            {criteria.map((c) => (
              <tr key={c.id} className="border-b border-outline-variant last:border-0 align-top">
                <td className="px-4 py-3 w-[38%]">
                  <input className={inputCls} value={c.name} onChange={(e) => set(c.id, { name: e.target.value })} aria-label="Kriter adı" />
                  <input className={cx(inputCls, "mt-1.5 text-body-sm")} value={c.description} onChange={(e) => set(c.id, { description: e.target.value })} placeholder="Açıklama" aria-label="Açıklama" />
                </td>
                <td className="px-4 py-3">
                  <select className={inputCls} value={c.optionSetId} onChange={(e) => set(c.id, { optionSetId: e.target.value })} aria-label="Seçenek seti">
                    {optionSets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </select>
                  <div className="mt-2"><Legend items={optionSets.find((o) => o.id === c.optionSetId)?.options ?? []} /></div>
                </td>
                <td className="px-4 py-3 w-28">
                  <div className="relative"><input type="number" min={0} max={100} className={cx(inputCls, "pr-7")} value={c.weight} onChange={(e) => set(c.id, { weight: Number(e.target.value) })} aria-label="Ağırlık" /><span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-muted text-body-sm">%</span></div>
                </td>
                <td className="px-4 py-3 w-12">
                  <button type="button" aria-label={`${c.name} kriterini kaldır`} onClick={() => update("criteria", criteria.filter((x) => x.id !== c.id))} className="w-9 h-9 rounded-md hover:bg-error-container text-on-surface-muted hover:text-error inline-flex items-center justify-center"><Icon name="delete" className="text-[20px]" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div className="flex flex-wrap gap-2">
        <form className="flex gap-2 flex-1 min-w-[280px]" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; update("criteria", [...criteria, { id: `k-${Date.now().toString(36)}`, name: name.trim(), description: "", weight: 0, optionSetId: "five" }]); setName(""); }}>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Yeni kriter adı" />
          <Button type="submit" disabled={!name.trim()}><Icon name="add" className="text-[18px]" /> Kriter ekle</Button>
        </form>
        <Button variant="secondary" onClick={() => reset("criteria")}><Icon name="restart_alt" className="text-[18px]" /> Varsayılana dön</Button>
      </div>
      <p className="font-body text-body-sm text-text-muted">Yeni eklenen kriterler, Sestek'ten bu kriter için sonuç gelene kadar skora katılmaz. Değişiklikler tüm skorlara anında yansır.</p>
    </div>
  );
}

function WeightBanner({ total, label }: { total: number; label: string }) {
  const over = total > SCORECARD_TOTAL, under = total < SCORECARD_TOTAL;
  return (
    <div className={cx("flex items-center gap-3 p-4 rounded-md border", over ? "bg-error-container border-error/30 text-on-error-container" : under ? "bg-warning-container border-warning/30 text-on-warning-container" : "bg-success-container border-success/30 text-on-success-container")} role={over ? "alert" : undefined}>
      <Icon name={over ? "error" : under ? "warning" : "check_circle"} filled className="text-[22px]" />
      <span className="font-label text-label-lg flex-1">{label}: <b className="tabular-nums">{total}</b> / {SCORECARD_TOTAL}</span>
      <span className="font-body text-body-sm">{over ? `${SCORECARD_TOTAL}'ü aşıyor! Ağırlıkları düşürün.` : under ? `${SCORECARD_TOTAL - total} puan dağıtılmadı.` : "Tamam"}</span>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Kalite: Ayarlar → Karnem KPI ağırlıkları
// ═════════════════════════════════════════════════════════════════════════
export function KpiSettings() {
  const { scorecard, penalty, update, reset } = useSettings();
  const total = scorecard.reduce((s, c) => s + (Number(c.weight) || 0), 0);
  // Tek kalemli kümede (NPS) küme ve kalem ağırlığı aynı tutulur.
  const setCluster = (key: string, weight: number) => update("scorecard", scorecard.map((c) => (c.key !== key ? c : { ...c, weight, ...(c.metrics.length === 1 ? { metrics: [{ ...c.metrics[0], weight }] } : {}) })));
  const setMetric = (ck: string, mk: string, weight: number) =>
    update("scorecard", scorecard.map((c) => (c.key !== ck ? c : { ...c, metrics: c.metrics.map((m) => (m.key === mk ? { ...m, weight } : m)), ...(c.metrics.length === 1 ? { weight } : {}) })));
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-3 p-4 rounded-md bg-primary-container/50 border border-primary/20">
        <Icon name="info" className="text-[20px] text-primary mt-0.5" />
        <p className="font-body text-body-md">Bu ayarlar <b>Kokpitim › Performans yönetimi › Karnem</b> puanını belirler. Çağrı Değerlendirme skoru Karnem'e yalnızca <b>Hizmet kalitesi › Konuşma analizi skoru</b> kalemi olarak girer.</p>
      </div>
      <WeightBanner total={total} label="Ana küme ağırlıkları toplamı" />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {scorecard.map((c) => {
          const inner = c.metrics.reduce((s, m) => s + (Number(m.weight) || 0), 0);
          return (
            <Card key={c.key} className="p-5 flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <IconTile icon={c.icon} color={c.color} size={40} />
                <p className="font-title text-title-md flex-1">{c.label}</p>
                <div className="relative w-24"><input type="number" min={0} className={cx(inputCls, "pr-7 font-semibold")} value={c.weight} onChange={(e) => setCluster(c.key, Number(e.target.value))} aria-label={`${c.label} ağırlığı`} /><span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-muted text-body-sm">%</span></div>
              </div>
              {c.metrics.length > 1 && (
                <>
                  <ul className="flex flex-col gap-2">
                    {c.metrics.map((m) => (
                      <li key={m.key} className="flex items-center gap-3">
                        <span className="flex-1 font-label text-label-lg">{m.label}</span>
                        <input type="number" min={0} className={cx(inputCls, "!w-20")} value={m.weight} onChange={(e) => setMetric(c.key, m.key, Number(e.target.value))} aria-label={`${m.label} ağırlığı`} />
                      </li>
                    ))}
                  </ul>
                  {inner !== c.weight && <p className="font-label text-label-sm text-error inline-flex items-center gap-1"><Icon name="warning" className="text-[16px]" />Alt kalemler toplamı {inner}, küme ağırlığı {c.weight}.</p>}
                </>
              )}
            </Card>
          );
        })}
      </div>
      <Card className="p-5 flex flex-col gap-4">
        <SectionHead icon="sentiment_dissatisfied" title="Şikâyet cezası" color="#B91C1C" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="Şikâyet başına düşülen puan"><input type="number" min={0} step={0.5} className={inputCls} value={penalty.pointsPerComplaint} onChange={(e) => update("penalty", { ...penalty, pointsPerComplaint: Number(e.target.value) })} /></Field>
          <Field label="En fazla ceza (boş = sınırsız)"><input type="number" min={0} className={inputCls} value={penalty.maxPenalty ?? ""} onChange={(e) => update("penalty", { ...penalty, maxPenalty: e.target.value === "" ? null : Number(e.target.value) })} /></Field>
          <Field label="Net puan alt sınırı"><input type="number" className={inputCls} value={penalty.netFloor} onChange={(e) => update("penalty", { ...penalty, netFloor: Number(e.target.value) })} /></Field>
        </div>
      </Card>
      <div><Button variant="secondary" onClick={() => { reset("scorecard"); reset("penalty"); }}><Icon name="restart_alt" className="text-[18px]" /> Varsayılana dön</Button></div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Yönetici özeti (salt-okunur)
// ═════════════════════════════════════════════════════════════════════════
export function ExecutiveSummary({ period }: { period: Period }) {
  const { evaluations, cfg } = useQuality();
  const { criteria } = useSettings();
  const [tenure, setTenure] = useState("");
  const [status, setStatus] = useState<"" | "active" | "passive">("");
  const agents = PEOPLE.filter((p) => p.role === "Agent").filter((p) => {
    const b = TENURE_BUCKETS.find((x) => x.id === tenure);
    const m = tenureMonths(p);
    return (!b || (m >= b.min && m < b.max)) && (!status || (status === "active" ? p.active !== false : p.active === false));
  });
  const ids = new Set(agents.map((a) => a.id));
  const evs = evaluations.filter((e) => ids.has(e.agentId) && inPeriod(e.dateIso, period));
  const teamOf = (agentId: string) => TEAMS.find((t) => t.id === PEOPLE.find((p) => p.id === agentId)?.teamId);
  const groupScore = (pred: (e: CallEvaluation) => boolean) => conversationScore(evs.filter(pred), cfg);
  const overall = conversationScore(evs, cfg);
  const prev = previousPeriod(period);
  const prevScore = prev ? conversationScore(evaluations.filter((e) => ids.has(e.agentId) && inPeriod(e.dateIso, prev)), cfg).score : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-2">
        <Segmented value={tenure} onChange={setTenure} items={[{ key: "", label: "Tüm kıdemler" }, ...TENURE_BUCKETS.map((b) => ({ key: b.id, label: b.label }))]} />
        <Segmented value={status} onChange={setStatus} items={[{ key: "" as const, label: "Tümü" }, { key: "active" as const, label: "Aktif" }, { key: "passive" as const, label: "Pasif" }]} />
      </div>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-5 flex flex-col gap-1"><span className="font-label text-label-sm text-on-surface-muted uppercase">Çağrı kalitesi • {periodLabel(period)}</span><span className="font-display text-[40px] leading-none font-bold tabular-nums text-primary">{fmt1(overall.score)}</span>{prevScore != null && overall.score != null && <span className={cx("font-label text-label-sm", overall.score >= prevScore ? "text-success" : "text-error")}>{overall.score >= prevScore ? "▲" : "▼"} {fmt1(Math.abs(overall.score - prevScore))} önceki döneme göre</span>}</Card>
        <Card className="p-5 flex flex-col gap-1"><span className="font-label text-label-sm text-on-surface-muted uppercase">Değerlendirme</span><span className="font-display text-[40px] leading-none font-bold tabular-nums">{evs.length.toLocaleString("tr-TR")}</span><span className="font-label text-label-sm text-on-surface-muted">{evs.filter((e) => e.type === "auto").length} otomatik • {evs.filter((e) => e.type === "tl").length} TL</span></Card>
        <Card className="p-5 flex flex-col gap-1"><span className="font-label text-label-sm text-on-surface-muted uppercase">MT</span><span className="font-display text-[40px] leading-none font-bold tabular-nums">{agents.length}</span><span className="font-label text-label-sm text-on-surface-muted">{agents.filter((a) => a.active !== false).length} aktif • {agents.filter((a) => a.active === false).length} pasif</span></Card>
        <Card className="p-5 flex flex-col gap-1"><span className="font-label text-label-sm text-on-surface-muted uppercase">Ekip</span><span className="font-display text-[40px] leading-none font-bold tabular-nums">{TEAMS.length}</span><span className="font-label text-label-sm text-on-surface-muted">{LOCATIONS.length} lokasyon</span></Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="p-6 flex flex-col gap-4">
          <SectionHead icon="location_on" title="Lokasyonlar" />
          {LOCATIONS.map((l) => {
            const s = groupScore((e) => teamOf(e.agentId)?.locationId === l.id);
            const h = histogram(evs.filter((e) => teamOf(e.agentId)?.locationId === l.id && e.type !== "realtime"), cfg);
            return (
              <div key={l.id} className="flex flex-col gap-2">
                <div className="flex items-center justify-between"><span className="font-label text-label-lg">{l.name}</span><ScoreBadge score={s.score} /></div>
                <StackBar parts={h.map((b) => ({ id: b.label, label: b.label, color: b.color, n: b.n }))} height={10} />
              </div>
            );
          })}
          <Legend items={histogram([], cfg).map((b) => ({ label: b.label, color: b.color }))} />
        </Card>
        <Card className="p-6 flex flex-col gap-4">
          <SectionHead icon="domain" title="In-house / Outsource" color="#2563EB" />
          {(["inhouse", "outsource"] as Sourcing[]).map((k) => {
            const s = groupScore((e) => teamOf(e.agentId)?.sourcing === k);
            return (
              <div key={k} className="flex items-center gap-4 p-3 rounded-md bg-surface-subtle">
                <IconTile icon={k === "inhouse" ? "apartment" : "handshake"} color={k === "inhouse" ? "#00684A" : "#D97706"} size={44} />
                <div className="flex-1"><p className="font-label text-label-lg">{SOURCING_LABEL[k]}</p><p className="font-label text-label-sm text-on-surface-muted">{TEAMS.filter((t) => t.sourcing === k).length} ekip • {s.count} değerlendirme</p></div>
                <ScoreBadge score={s.score} size="lg" />
              </div>
            );
          })}
        </Card>
        <Card className="p-6 flex flex-col gap-3">
          <SectionHead icon="groups" title="Ekipler" color="#7C3AED" />
          {TEAMS.map((t) => {
            const s = groupScore((e) => teamOf(e.agentId)?.id === t.id);
            return (
              <div key={t.id} className="flex items-center gap-3">
                <div className="flex-1 min-w-0"><p className="font-label text-label-lg truncate">{t.name}</p><p className="font-label text-label-sm text-on-surface-muted">{LOCATIONS.find((l) => l.id === t.locationId)?.name} • {SOURCING_LABEL[t.sourcing]}</p></div>
                <ScoreBadge score={s.score} />
              </div>
            );
          })}
        </Card>
      </div>

      <Card className="p-6 flex flex-col gap-4">
        <SectionHead icon="checklist" title="Kriter bazlı barem dağılımı" color="#D97706" right={<Legend items={cfg.optionSet("five").options} />} />
        {criteria.map((c) => {
          const s = criterionStats(evs, c, cfg);
          return (
            <div key={c.id} className="grid grid-cols-1 md:grid-cols-[240px_1fr_120px] items-center gap-2 md:gap-4">
              <span className="font-label text-label-lg">{c.name}</span>
              <StackBar parts={s.options.map((o) => ({ ...o, n: s.counts[o.id] }))} height={12} />
              <span className="font-label text-label-sm" style={{ color: s.top.color }}>%{Math.round(s.topShare * 100)} {s.top.label}</span>
            </div>
          );
        })}
      </Card>
    </div>
  );
}

export function KarnemNote() {
  return (
    <div className="flex items-start gap-3 p-4 rounded-md bg-surface-card border border-outline-variant">
      <Icon name="info" className="text-[20px] text-primary mt-0.5" />
      <p className="font-body text-body-sm text-on-surface-subtle">
        <b>Çağrı Değerlendirme</b> çağrı kalitesini kriter bazında gösterir. <Link href="/" className="text-primary hover:underline">Kokpitim › Karnem</Link> ise genel performans puanıdır; buradaki skor Karnem'e yalnızca <b>Hizmet kalitesi › Konuşma analizi skoru</b> olarak yansır.
      </p>
    </div>
  );
}
