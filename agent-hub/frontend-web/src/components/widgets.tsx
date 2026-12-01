"use client";

import { useState } from "react";
import { post } from "@/lib/api";
import { activityLabel, dateTime, num, time } from "@/lib/format";
import { useSession } from "@/lib/session";
import type { Announcement, KpiPoint, KpiSummary, Shift } from "@/lib/types";
import { Button, Card, Icon, Pill, SectionTitle, cx } from "./ui";

export function Sparkline({ values, color = "#00684A", target, invert }: { values: number[]; color?: string; target?: number; invert?: boolean }) {
  if (values.length < 2) return null;
  const w = 120, h = 32;
  const all = target != null ? [...values, target] : values;
  const min = Math.min(...all), max = Math.max(...all);
  const y = (v: number) => (max === min ? h / 2 : h - 2 - ((v - min) / (max - min)) * (h - 4));
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${y(v)}`).join(" ");
  const last = values[values.length - 1];
  const good = target == null ? true : invert ? last <= target : last >= target;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden className="overflow-visible">
      {target != null && <line x1={0} x2={w} y1={y(target)} y2={y(target)} stroke="#CBD5E1" strokeDasharray="3 3" />}
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={w} cy={y(last)} r={2.5} fill={good ? "#047857" : "#B91C1C"} />
    </svg>
  );
}

const METRIC_META: Record<string, { unit: string; trend: (p: KpiPoint) => number; digits: number }> = {
  fcr: { unit: "%", trend: (p) => p.fcr, digits: 1 },
  nps: { unit: "", trend: (p) => p.nps, digits: 0 },
  aht: { unit: " sn", trend: (p) => p.ahtSeconds, digits: 0 },
  quality: { unit: "/100", trend: (p) => p.qualityScore, digits: 0 },
};

/** Personal KPI scorecard with What-If simulation (PRD M1). */
export function KpiCard({ kpi, title = "Kişisel KPI Karnesi" }: { kpi: KpiSummary; title?: string }) {
  return (
    <Card className="p-card-pad flex flex-col gap-gutter-md">
      <SectionTitle icon="monitoring" title={title} right={<span className="font-label text-label-sm text-on-surface-muted">Ay başından beri • {kpi.daysWorked} gün • {num(kpi.calls)} çağrı</span>} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
        {kpi.whatIf.map((m) => {
          const meta = METRIC_META[m.key];
          return (
            <div key={m.key} className="p-gutter-md rounded border border-outline-variant bg-surface-subtle flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-on-surface-muted uppercase">{m.label}</span>
                <Pill tone={m.onTrack ? "success" : "warning"}>{m.onTrack ? "Hedefte" : "Hedef altı"}</Pill>
              </div>
              <div className="flex items-end justify-between gap-2">
                <p className="font-display text-headline-lg tabular-nums">{num(m.current, meta.digits)}<span className="text-body-sm text-on-surface-muted font-body">{meta.unit}</span></p>
                <Sparkline values={kpi.trend.map(meta.trend)} target={m.target} invert={!m.higherIsBetter} />
              </div>
              <p className="font-body text-body-sm text-on-surface-subtle">
                Hedef <b className="tabular-nums">{num(m.target, meta.digits)}{meta.unit}</b>
                {m.requiredDailyAvg != null && m.daysRemaining > 0 && (
                  m.onTrack
                    ? <> • Kalan {m.daysRemaining} günde {m.higherIsBetter ? "en az" : "en fazla"} <b className="tabular-nums">{num(m.requiredDailyAvg, meta.digits)}{meta.unit}</b> ile hedefte kalırsın.</>
                    : m.attainable
                      ? <> • What-if: kalan {m.daysRemaining} günde günlük ort. <b className="tabular-nums text-on-amber-container">{num(m.requiredDailyAvg, meta.digits)}{meta.unit}</b> gerekli.</>
                      : <> • Bu ay hedef matematiksel olarak zor; gelecek aya odaklan.</>
                )}
              </p>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

const ACT_COLOR: Record<string, string> = { Break: "bg-amber", Lunch: "bg-amber/70", Training: "bg-primary", Coaching: "bg-[#7C3AED]" };

export function ShiftTimeline({ shift, compact }: { shift: Shift; compact?: boolean }) {
  const start = new Date(shift.startUtc).getTime(), end = new Date(shift.endUtc).getTime();
  const pct = (iso: string) => ((new Date(iso).getTime() - start) / (end - start)) * 100;
  const nowPct = ((Date.now() - start) / (end - start)) * 100;
  return (
    <div className="flex flex-col gap-gutter-sm">
      <div className="relative h-7 rounded bg-primary-container/60 overflow-hidden">
        {shift.activities.map((a) => (
          <div key={a.id} title={`${activityLabel[a.type]} ${time(a.startUtc)}–${time(a.endUtc)}`}
            className={cx("absolute top-0 bottom-0", ACT_COLOR[a.type])}
            style={{ left: `${pct(a.startUtc)}%`, width: `${Math.max(1.2, pct(a.endUtc) - pct(a.startUtc))}%` }} />
        ))}
        {nowPct > 0 && nowPct < 100 && <div className="absolute top-0 bottom-0 w-0.5 bg-error" style={{ left: `${nowPct}%` }} title="Şu an" />}
      </div>
      <div className="flex justify-between font-mono text-mono-sm text-on-surface-muted tabular-nums">
        <span>{time(shift.startUtc)}</span><span>{time(shift.endUtc)}</span>
      </div>
      {!compact && (
        <ul className="flex flex-wrap gap-gutter-sm">
          {shift.activities.map((a) => (
            <li key={a.id} className="inline-flex items-center gap-1.5 font-body text-body-sm text-on-surface-subtle">
              <span className={cx("w-2.5 h-2.5 rounded-sm", ACT_COLOR[a.type])} />
              {a.label ?? activityLabel[a.type]} <span className="font-mono text-mono-sm tabular-nums">{time(a.startUtc)}–{time(a.endUtc)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AnnouncementModal({ a, onClose, onDone }: { a: Announcement; onClose: () => void; onDone: () => void }) {
  const { toast, refreshUser } = useSession();
  const [busy, setBusy] = useState(false);
  const ack = async () => {
    setBusy(true);
    try {
      await post(`announcements/${a.id}/ack`);
      toast("Onay kaydedildi", "+10 XP • Okudum & Anladım", "success");
      await refreshUser();
      onDone();
    } catch (e) { toast("Hata", e instanceof Error ? e.message : undefined, "error"); }
    finally { setBusy(false); }
  };
  const critical = a.priority === "Critical";
  return (
    <div className="fixed inset-0 z-50 bg-on-surface/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg bg-surface-card rounded-lg shadow-2xl border border-outline-variant overflow-hidden">
        <div className={cx("px-card-pad py-3 flex items-center gap-2", critical ? "bg-error-container text-on-error-container" : "bg-primary-container text-on-primary-container")}>
          <Icon name={critical ? "campaign" : "info"} className="text-[20px]" />
          <span className="font-label text-label-lg">{critical ? "Kritik duyuru — onay zorunlu" : "Duyuru"}</span>
        </div>
        <div className="p-card-pad flex flex-col gap-gutter-md">
          <h3 className="font-headline text-headline-md">{a.title}</h3>
          <p className="font-body text-body-md text-on-surface-subtle whitespace-pre-line">{a.body}</p>
          <p className="font-mono text-mono-sm text-on-surface-muted">{a.publisherName} • {dateTime(a.publishedAtUtc)} • {a.audienceLabel}</p>
        </div>
        <div className="px-card-pad py-3 border-t border-outline-variant flex justify-end gap-gutter-sm">
          {!a.requiresAck && <Button variant="secondary" onClick={onClose}>Kapat</Button>}
          {a.requiresAck && a.acknowledgedAtUtc && <Button variant="secondary" onClick={onClose}>Kapat</Button>}
          {a.requiresAck && !a.acknowledgedAtUtc && (
            <>
              <Button variant="secondary" onClick={onClose}>Sonra</Button>
              <Button onClick={ack} disabled={busy}><Icon name="task_alt" className="text-[18px]" /> Okudum & Anladım</Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const MOODS = [
  { v: 1, e: "😫", l: "Tükenmiş" }, { v: 2, e: "😕", l: "Yorgun" }, { v: 3, e: "😐", l: "İdare eder" }, { v: 4, e: "🙂", l: "İyi" }, { v: 5, e: "🤩", l: "Harika" },
];

/** Mid-shift one-tap anonymous pulse check (PRD M4). */
export function PulseWidget({ answered, onDone }: { answered: boolean; onDone?: () => void }) {
  const { toast } = useSession();
  const [done, setDone] = useState(answered);
  const send = async (v: number) => {
    try { await post("community/pulse", { energy: v }); setDone(true); toast("Teşekkürler!", "Yanıtın anonim olarak kaydedildi • +5 XP", "success"); onDone?.(); }
    catch (e) { toast("Hata", e instanceof Error ? e.message : undefined, "error"); }
  };
  return (
    <Card className="p-card-pad flex flex-col gap-gutter-md" id="pulse">
      <SectionTitle icon="favorite" title="Gün İçi Nabız" right={<Pill tone="neutral"><Icon name="lock" className="text-[12px]" /> Anonim</Pill>} />
      {done ? (
        <p className="font-body text-body-sm text-on-surface-muted">Bugünkü nabzını paylaştın. Yarın tekrar sorarız 💚</p>
      ) : (
        <>
          <p className="font-body text-body-sm text-on-surface-subtle">Bugün enerjin nasıl?</p>
          <div className="flex justify-between gap-1">
            {MOODS.map((m) => (
              <button key={m.v} type="button" onClick={() => send(m.v)} title={m.l}
                className="flex-1 flex flex-col items-center gap-1 py-2 rounded border border-outline-variant hover:bg-primary-container hover:border-primary transition-colors">
                <span className="text-[22px]" aria-hidden>{m.e}</span>
                <span className="font-label text-label-sm text-on-surface-muted">{m.l}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}
