"use client";

import { useMemo, useState } from "react";
import type { Criterion } from "@/config/quality.config";
import { brokenFor, callScore, criterionStats, MONTHS_TR, optionOf, scoreColor, type Period } from "@/lib/evaluation/scoring";
import { EVAL_TYPE_LABEL, type CallEvaluation } from "@/lib/evaluation/types";
import { useQuality } from "@/lib/quality-store";
import { useTraining } from "@/lib/training-store";
import { Button, Drawer, Icon, Pill, inputCls, cx } from "@/components/ui";
import { PersonLine, Segmented } from "@/components/training/common";

export const fmt1 = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString("tr-TR", { maximumFractionDigits: 1 }));
export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" });

// ── Dönem filtresi ─────────────────────────────────────────────────────
export function PeriodFilter({ value, onChange, years }: { value: Period; onChange: (p: Period) => void; years: number[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Icon name="date_range" className="text-[20px] text-on-surface-muted" />
      <select aria-label="Yıl" className={cx(inputCls, "!w-auto")} value={value.year} onChange={(e) => onChange({ year: Number(e.target.value), quarter: 0, month: -1 })}>
        {years.map((y) => <option key={y} value={y}>{y}</option>)}
      </select>
      <select aria-label="Çeyrek" className={cx(inputCls, "!w-auto")} value={value.quarter} onChange={(e) => onChange({ ...value, quarter: Number(e.target.value), month: -1 })}>
        <option value={0}>Tüm yıl</option>{[1, 2, 3, 4].map((q) => <option key={q} value={q}>{q}. çeyrek</option>)}
      </select>
      <select aria-label="Ay" className={cx(inputCls, "!w-auto")} value={value.month} onChange={(e) => { const m = Number(e.target.value); onChange({ ...value, month: m, quarter: m >= 0 ? Math.floor(m / 3) + 1 : value.quarter }); }}>
        <option value={-1}>Tüm aylar</option>
        {MONTHS_TR.map((m, i) => (value.quarter === 0 || Math.floor(i / 3) + 1 === value.quarter) && <option key={m} value={i}>{m}</option>)}
      </select>
    </div>
  );
}

// ── Grafikler ──────────────────────────────────────────────────────────
export function TrendChart({ data, target }: { data: { label: string; key: string; score: number | null }[]; target?: number }) {
  const vals = data.map((d) => d.score).filter((x): x is number => x != null);
  const min = Math.max(0, Math.floor((Math.min(...vals, target ?? 100) - 5) / 5) * 5);
  const max = 100;
  const W = 600, H = 180, pad = 24, padL = 40;
  const x = (i: number) => padL + (i * (W - padL - pad)) / Math.max(1, data.length - 1);
  const y = (v: number) => H - pad - ((v - min) / (max - min)) * (H - pad * 2);
  const pts = data.map((d, i) => (d.score == null ? null : `${x(i)},${y(d.score)}`)).filter(Boolean).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Skor trendi">
      {[min, (min + max) / 2, max].map((g) => (
        <g key={g}><line x1={padL} x2={W - pad} y1={y(g)} y2={y(g)} stroke="#E2E8F0" /><text x={2} y={y(g) + 4} fontSize="10" fill="#94A3B8">{Math.round(g)}</text></g>
      ))}
      {target != null && <line x1={padL} x2={W - pad} y1={y(target)} y2={y(target)} stroke="#94A3B8" strokeDasharray="4 4" />}
      <polyline points={pts} fill="none" stroke="#00684A" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
      {data.map((d, i) => (
        <g key={d.key}>
          {d.score != null && <><circle cx={x(i)} cy={y(d.score)} r={4} fill="#fff" stroke={scoreColor(d.score)} strokeWidth={2.5} />
            <text x={x(i)} y={y(d.score) - 10} fontSize="10" textAnchor="middle" fill="#334155" fontWeight={i === data.length - 1 ? 700 : 400}>{fmt1(d.score)}</text></>}
          <text x={x(i)} y={H - 4} fontSize="10" textAnchor="middle" fill="#64748B">{d.label}</text>
        </g>
      ))}
    </svg>
  );
}

/** Bir kriterin seçeneklere göre yatay yığılmış dağılımı. */
export function StackBar({ parts, height = 10 }: { parts: { id: string; label: string; color: string; n: number }[]; height?: number }) {
  const total = parts.reduce((s, p) => s + p.n, 0) || 1;
  return (
    <div className="w-full flex rounded-full overflow-hidden bg-surface-muted" style={{ height }}>
      {parts.map((p) => p.n > 0 && <div key={p.id} title={`${p.label}: %${Math.round((p.n / total) * 100)}`} style={{ width: `${(p.n / total) * 100}%`, background: p.color }} />)}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      {items.map((o) => <span key={o.label} className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface-muted"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: o.color }} />{o.label}</span>)}
    </div>
  );
}

export function ScoreBadge({ score, size = "md" }: { score: number | null; size?: "md" | "lg" }) {
  return (
    <span className={cx("inline-flex items-center justify-center rounded-md font-display tabular-nums text-white", size === "lg" ? "min-w-14 h-10 px-2 text-headline-md" : "min-w-11 h-7 px-1.5 text-label-lg")}
      style={{ background: scoreColor(score) }}>{fmt1(score)}</span>
  );
}

// ── Çağrı detayı ───────────────────────────────────────────────────────
export function CallDrawer({ ev, onClose }: { ev: CallEvaluation | null; onClose: () => void }) {
  const { cfg, threads, sendObjection } = useQuality();
  const { can, actorId, person } = useTraining();
  const [text, setText] = useState("");
  if (!ev) return null;
  const mine = ev.agentId === actorId;
  const existing = threads.filter((t) => t.evalId === ev.id);
  const score = callScore(ev, cfg);
  return (
    <Drawer open title={`Çağrı ${ev.callId}`} subtitle={`${fmtDate(ev.dateIso)} • ${EVAL_TYPE_LABEL[ev.type]}${ev.evaluatorId ? ` • ${person(ev.evaluatorId)?.name}` : ""}`} onClose={onClose}>
      <div className="flex items-center justify-between gap-3 p-4 rounded-md bg-surface-subtle">
        <PersonLine id={ev.agentId} sub={`${Math.floor(ev.durationSec / 60)} dk ${ev.durationSec % 60} sn`} />
        <div className="text-right"><p className="font-label text-label-sm text-on-surface-muted">Çağrı skoru</p><ScoreBadge score={score} size="lg" /></div>
      </div>
      <p className="font-body text-body-sm text-text-muted inline-flex items-center gap-1.5"><Icon name="info" className="text-[16px]" /> Ses kaydı dinleme bu fazda yok; yalnızca değerlendirme bilgisi gösterilir.</p>
      <ul className="flex flex-col divide-y divide-outline-variant">
        {cfg.criteria.map((c) => {
          const o = optionOf(cfg, c, ev.results[c.id]);
          const max = Math.max(...cfg.optionSet(c.optionSetId).options.map((x) => x.score ?? -1));
          const broken = o && o.score != null && o.score < max;
          return (
            <li key={c.id} className="py-3 flex items-center gap-3">
              <Icon name={!o ? "remove" : broken ? "error" : "check_circle"} filled className={cx("text-[20px]", !o ? "text-outline" : broken ? "text-error" : "text-success")} />
              <div className="flex-1 min-w-0"><p className="font-label text-label-lg">{c.name}</p><p className="font-label text-label-sm text-on-surface-muted">Ağırlık %{c.weight}</p></div>
              {o ? <span className="px-2 py-0.5 rounded-full font-label text-label-sm text-white" style={{ background: o.color }}>{o.label}</span> : <span className="font-label text-label-sm text-text-muted">Değerlendirilmedi</span>}
            </li>
          );
        })}
      </ul>
      {existing.map((t) => (
        <div key={t.id} className="rounded-md border border-outline-variant p-3 flex flex-col gap-2">
          <span className="font-label text-label-sm text-on-surface-muted">Bu çağrı için yazışma</span>
          {t.messages.map((m, i) => <p key={i} className="font-body text-body-sm"><b>{person(m.authorId)?.name}:</b> {m.text}</p>)}
        </div>
      ))}
      {mine && can("eval.objection") && (
        <div className="flex flex-col gap-2 p-4 rounded-md border border-outline-variant">
          <span className="font-label text-label-lg inline-flex items-center gap-2"><Icon name="feedback" className="text-[18px] text-primary" /> Takım liderine geri bildirim / itiraz</span>
          <textarea className={inputCls} rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Bu çağrıdan bu puanı aldım, şunu belirtmek istiyorum…" />
          <div className="flex justify-end"><Button disabled={!text.trim()} onClick={() => { sendObjection(ev.id, ev.agentId, text.trim()); setText(""); }}><Icon name="send" className="text-[16px]" /> Gönder</Button></div>
        </div>
      )}
    </Drawer>
  );
}

// ── Kriter detayı: tam puan alınamayan çağrılar ────────────────────────
export function CriterionDrawer({ criterion, evs, onClose, onOpenCall, showAgent }: { criterion: Criterion | null; evs: CallEvaluation[]; onClose: () => void; onOpenCall: (e: CallEvaluation) => void; showAgent?: boolean }) {
  const { cfg } = useQuality();
  const [type, setType] = useState<"all" | CallEvaluation["type"]>("all");
  const list = useMemo(() => (criterion ? brokenFor(evs, criterion, cfg) : []), [criterion, evs, cfg]);
  if (!criterion) return null;
  const st = criterionStats(evs, criterion, cfg);
  const rows = list.filter((e) => type === "all" || e.type === type);
  return (
    <Drawer open title={criterion.name} subtitle={`Tam puan alınamayan ${list.length} değerlendirme • ağırlık %${criterion.weight}`} onClose={onClose}>
      <StackBar parts={st.options.map((o) => ({ ...o, n: st.counts[o.id] }))} height={14} />
      <Legend items={st.options} />
      <Segmented value={type} onChange={setType} items={[{ key: "all", label: "Tümü" }, { key: "auto", label: "Otomatik" }, { key: "tl", label: "Takım lideri" }, { key: "realtime", label: "Real time" }]} />
      <div className="flex flex-col">
        <div className={cx("grid gap-2 px-2 py-2 font-label text-label-sm text-on-surface-muted uppercase border-b border-outline-variant", showAgent ? "grid-cols-[1fr_1fr_auto_auto]" : "grid-cols-[1fr_auto_auto_auto]")}>
          <span>Çağrı</span>{showAgent ? <span>MT</span> : <span>Tip</span>}<span>Kırılan</span><span>Skor</span>
        </div>
        {rows.map((e) => {
          const o = optionOf(cfg, criterion, e.results[criterion.id]);
          return (
            <button key={e.id} type="button" onClick={() => onOpenCall(e)}
              className={cx("grid gap-2 items-center px-2 py-2.5 text-left border-b border-outline-variant hover:bg-surface-subtle", showAgent ? "grid-cols-[1fr_1fr_auto_auto]" : "grid-cols-[1fr_auto_auto_auto]")}>
              <span className="min-w-0"><span className="font-mono text-mono-sm block">{e.callId}</span><span className="font-label text-label-sm text-on-surface-muted">{fmtDate(e.dateIso)}{showAgent ? ` • ${EVAL_TYPE_LABEL[e.type]}` : ""}</span></span>
              {showAgent ? <PersonLine id={e.agentId} size={22} /> : <Pill tone="neutral">{EVAL_TYPE_LABEL[e.type]}</Pill>}
              <span className="px-2 py-0.5 rounded-full font-label text-label-sm text-white whitespace-nowrap" style={{ background: o?.color }}>{o?.label}</span>
              <ScoreBadge score={callScore(e, cfg)} />
            </button>
          );
        })}
        {rows.length === 0 && <p className="font-body text-body-sm text-on-surface-muted p-4 text-center">Bu kriterde tam puan alınamayan çağrı yok 🎉</p>}
      </div>
    </Drawer>
  );
}
