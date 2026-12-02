"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuality } from "@/lib/quality-store";
import { useSettings } from "@/lib/settings-store";
import { useTraining } from "@/lib/training-store";
import { MOCK_GOALS, MOCK_PERIOD_LABEL, MOCK_SCORE_HISTORY, MOCK_SCORE_TARGET, MOCK_SCORECARD_INPUT } from "@/lib/mock/performance";
import { bandFor, computeScorecard, type ClusterResult, type MetricResult, type ScorecardResult } from "@/lib/scorecard";
import { Card, Icon, Pill, cx } from "./ui";

const fmt = (n: number, d = 1) => n.toLocaleString("tr-TR", { maximumFractionDigits: d, minimumFractionDigits: 0 });

/** 270° gauge for the net score. */
function ScoreGauge({ value, max, color, size = 200 }: { value: number; max: number; color: string; size?: number }) {
  const stroke = 14;
  const r = 50 - stroke / 2;
  const c = 2 * Math.PI * r;
  const arc = c * 0.75;
  const filled = arc * Math.min(1, Math.max(0, value / max));
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className="rotate-[135deg]">
      <circle cx="50" cy="50" r={r} fill="none" stroke="#E2E8F0" strokeWidth={stroke / 2}
        strokeDasharray={`${arc} ${c}`} strokeLinecap="round" />
      <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth={stroke / 2}
        strokeDasharray={`${filled} ${c}`} strokeLinecap="round" className="transition-all duration-surface-enter" />
    </svg>
  );
}

function ColorBar({ ratio, color, thin }: { ratio: number; color: string; thin?: boolean }) {
  return (
    <div className={cx("w-full rounded-full bg-surface-muted overflow-hidden", thin ? "h-1.5" : "h-2.5")}>
      <div className="h-full rounded-full transition-all duration-surface-enter" style={{ width: `${Math.max(2, ratio * 100)}%`, background: color }} />
    </div>
  );
}

/** Karnem kalemlerinden başka ekrana bağlananlar (ör. Konuşma analizi skoru → Çağrı Değerlendirme). */
const METRIC_LINKS: Record<string, { href: string; label: string }> = {
  speechAnalytics: { href: "/evaluation?tab=mine", label: "Çağrı Değerlendirme'de detayını gör" },
};

function MetricRow({ m, color }: { m: MetricResult; color: string }) {
  const lowerBetter = m.rule.direction === "lower";
  const link = METRIC_LINKS[m.key];
  return (
    <li className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 py-3 first:pt-1">
      <div className="flex items-center gap-2 min-w-0">
        {link
          ? <Link href={link.href} title={link.label} className="font-label text-label-lg text-primary hover:underline truncate inline-flex items-center gap-1">{m.label}<span className="material-symbols-outlined text-[16px]" aria-hidden>open_in_new</span></Link>
          : <span className="font-label text-label-lg text-on-surface truncate">{m.label}</span>}
        <span title={lowerBetter ? "Düşük değer daha iyi" : "Yüksek değer daha iyi"}
          className="inline-flex items-center text-text-muted">
          <Icon name={lowerBetter ? "trending_down" : "trending_up"} className="text-[16px]" />
        </span>
      </div>
      <span className="font-display text-title-md tabular-nums text-right">
        {m.unit === "%" && <span className="font-body text-body-sm text-on-surface-muted">%</span>}
        {fmt(m.value)}
        {m.unit && m.unit !== "%" && <span className="font-body text-body-sm text-on-surface-muted"> {m.unit}</span>}
      </span>
      <ColorBar ratio={m.ratio} color={color} thin />
      <span className="font-mono text-mono-sm tabular-nums text-on-surface-muted text-right whitespace-nowrap">
        <b className="text-on-surface">+{fmt(m.points)}</b> / {m.weight}
      </span>
    </li>
  );
}

function ClusterCard({ c, open, onToggle }: { c: ClusterResult; open: boolean; onToggle: () => void }) {
  const panelId = `cluster-${c.key}`;
  return (
    <div className={cx("rounded-md border transition-colors", open ? "border-outline bg-surface-card" : "border-outline-variant bg-surface-subtle hover:bg-surface-card")}>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={panelId}
        className="w-full text-left p-4 flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-md flex items-center justify-center shrink-0" style={{ background: `${c.color}1A`, color: c.color }}>
            <Icon name={c.icon} className="text-[22px]" filled />
          </span>
          <div className="flex-1 min-w-0">
            <p className="font-title text-title-md text-on-surface">{c.label}</p>
            <p className="font-label text-label-sm text-on-surface-muted whitespace-nowrap">Ağırlık %{c.weight}</p>
          </div>
          <p className="font-display text-headline-md tabular-nums text-right whitespace-nowrap">
            {fmt(c.points)}<span className="font-body text-body-sm text-on-surface-muted"> / {c.weight}</span>
          </p>
          <Icon name="expand_more" className={cx("text-[22px] text-on-surface-muted transition-transform", open && "rotate-180")} />
        </div>
        <ColorBar ratio={c.ratio} color={c.color} />
      </button>
      {open && (
        <ul id={panelId} className="px-4 pb-3 divide-y divide-outline-variant border-t border-outline-variant">
          {c.metrics.map((m) => <MetricRow key={m.key} m={m} color={c.color} />)}
        </ul>
      )}
    </div>
  );
}

/** Kişisel KPI karnesi: brüt puan → şikâyet cezası → net puan, 3 ana küme ve alt kalemler. */
export function Karnem({ result }: { result: ScorecardResult }) {
  const [open, setOpen] = useState<string | null>(null);
  const { penalty: COMPLAINT_PENALTY } = useSettings();
  const { band } = result;
  return (
    <Card className="p-6 flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Icon name="workspace_premium" className="text-[22px] text-primary" filled />
          <h3 className="font-headline text-headline-md">Karnem</h3>
        </div>
        <Pill tone="neutral"><Icon name="calendar_month" className="text-[14px]" /> {MOCK_PERIOD_LABEL}</Pill>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] lg:grid-cols-[300px_1fr] gap-8 lg:gap-10 items-start">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <ScoreGauge value={result.net} max={result.total} color={band.color} />
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-label text-label-sm text-on-surface-muted uppercase tracking-wide">Net puan</span>
              <span className="font-display text-[44px] leading-none font-bold tabular-nums" style={{ color: band.color }}>{fmt(result.net)}</span>
              <span className="font-body text-body-sm text-on-surface-muted">/ {result.total}</span>
            </div>
            <span className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full font-label text-label-sm text-white whitespace-nowrap" style={{ background: band.color }}>
              {band.label}
            </span>
          </div>

          <div className="w-full grid grid-cols-3 gap-2 text-center">
            <div className="rounded-md bg-surface-subtle border border-outline-variant py-2 px-1 flex flex-col items-center">
              <p className="font-label text-label-sm text-on-surface-muted whitespace-nowrap">Brüt</p>
              <p className="font-display text-title-md tabular-nums">{fmt(result.gross)}</p>
              <p className="font-label text-[10px] text-text-muted whitespace-nowrap">puan</p>
            </div>
            <div className={cx("rounded-md border py-2 px-1 flex flex-col items-center", result.complaints ? "bg-error-container border-error/20" : "bg-surface-subtle border-outline-variant")}
              title={`Her şikâyet ${COMPLAINT_PENALTY.pointsPerComplaint} puan düşürür`}>
              <p className="font-label text-label-sm text-on-error-container whitespace-nowrap">Şikâyet</p>
              <p className="font-display text-title-md tabular-nums text-error whitespace-nowrap">−{fmt(result.penalty)}</p>
              <p className="font-label text-[10px] text-on-error-container whitespace-nowrap">{result.complaints} adet</p>
            </div>
            <div className="rounded-md border py-2 px-1 flex flex-col items-center" style={{ borderColor: `${band.color}55`, background: `${band.color}12` }}>
              <p className="font-label text-label-sm text-on-surface-muted whitespace-nowrap">Net</p>
              <p className="font-display text-title-md tabular-nums" style={{ color: band.color }}>{fmt(result.net)}</p>
              <p className="font-label text-[10px] whitespace-nowrap" style={{ color: band.color }}>{band.label}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {result.clusters.map((c) => (
            <ClusterCard key={c.key} c={c} open={open === c.key} onToggle={() => setOpen((o) => (o === c.key ? null : c.key))} />
          ))}
          <p className="font-body text-body-sm text-text-muted inline-flex items-center gap-1.5 pt-1">
            <Icon name="touch_app" className="text-[16px]" /> Ayrıntı için bir kümeye dokun.
          </p>
        </div>
      </div>
    </Card>
  );
}

function ScoreTrend({ current }: { current: number }) {
  const data = MOCK_SCORE_HISTORY.map((d, i) => (i === MOCK_SCORE_HISTORY.length - 1 ? { ...d, score: current } : d));
  const max = 100;
  const prev = data[data.length - 2]?.score ?? current;
  const delta = current - prev;
  return (
    <Card className="p-6 flex flex-col gap-5 flex-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon name="show_chart" className="text-[22px] text-primary" />
          <h3 className="font-headline text-headline-md">Dönem trendi</h3>
        </div>
        <Pill tone={delta >= 0 ? "success" : "error"}>
          <Icon name={delta >= 0 ? "arrow_upward" : "arrow_downward"} className="text-[14px]" /> {fmt(Math.abs(delta))}
        </Pill>
      </div>
      <div className="flex flex-col gap-2">
        <div className="relative h-32">
          <div className="absolute left-0 right-0 border-t border-dashed border-on-surface-muted/40 z-10" style={{ bottom: `${(MOCK_SCORE_TARGET / max) * 100}%` }}>
            <span className="absolute -top-5 right-0 font-mono text-mono-sm text-on-surface-muted bg-surface-card px-1">Hedef {MOCK_SCORE_TARGET}</span>
          </div>
          <div className="absolute inset-0 flex items-end gap-3">
            {data.map((d, i) => {
              const last = i === data.length - 1;
              return (
                <div key={d.month} className="flex-1 h-full flex flex-col items-center justify-end">
                  <div className="w-full max-w-9 rounded-t-md transition-all duration-surface-enter" title={`${d.month}: ${fmt(d.score)}`}
                    style={{ height: `${(d.score / max) * 100}%`, background: last ? bandFor(d.score).color : "#CBD5E1" }} />
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex gap-3">
          {data.map((d, i) => {
            const last = i === data.length - 1;
            return (
              <div key={d.month} className="flex-1 flex flex-col items-center">
                <span className={cx("font-mono text-mono-sm tabular-nums", last ? "text-on-surface font-semibold" : "text-text-muted")}>{fmt(d.score, 0)}</span>
                <span className={cx("font-label text-label-sm", last ? "text-on-surface" : "text-text-muted")}>{d.month}</span>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}

function Goals() {
  return (
    <Card className="p-6 flex flex-col gap-5 flex-1">
      <div className="flex items-center gap-2">
        <Icon name="flag" className="text-[22px] text-primary" />
        <h3 className="font-headline text-headline-md">Hedeflerim</h3>
      </div>
      <ul className="flex flex-col gap-4">
        {MOCK_GOALS.map((g) => {
          const ratio = g.current / g.target;
          return (
            <li key={g.label} className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
                <Icon name={g.icon} className="text-[20px]" />
              </span>
              <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-lg truncate">{g.label}</span>
                  <span className="font-mono text-mono-sm tabular-nums text-on-surface-muted whitespace-nowrap">
                    {g.unit === "%" ? `%${g.current}` : `${g.current}/${g.target}`}
                  </span>
                </div>
                <ColorBar ratio={ratio} color={ratio >= 1 ? "#047857" : "#00684A"} thin />
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** MT Kokpit'in alt kısmı: daha uzun vadeli metrikler. Şimdilik MOCK veriyle çalışır. */
export function PerformanceSection() {
  const { scorecard, penalty } = useSettings();
  const { conversationScoreOf, loading } = useQuality();
  const { actorId } = useTraining();
  // Konuşma analizi skoru Çağrı Değerlendirme'den (bu ay) gelir; veri yoksa mock değer kullanılır.
  const speech = useMemo(() => {
    const n = new Date();
    return loading ? null : conversationScoreOf(actorId, (e) => { const d = new Date(e.dateIso); return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth(); });
  }, [loading, conversationScoreOf, actorId]);
  const result = useMemo(() => computeScorecard(
    { ...MOCK_SCORECARD_INPUT, values: { ...MOCK_SCORECARD_INPUT.values, ...(speech != null ? { speechAnalytics: speech } : {}) } },
    scorecard, penalty,
  ), [scorecard, penalty, speech]);
  return (
    <section aria-labelledby="perf-title" className="flex flex-col gap-5 pt-8 border-t border-outline-variant">
      <div className="flex items-center gap-3">
        <span className="w-10 h-10 rounded-md bg-primary text-on-primary flex items-center justify-center">
          <Icon name="insights" className="text-[22px]" />
        </span>
        <div>
          <h2 id="perf-title" className="font-headline text-headline-lg">Performans Yönetimi</h2>
          <p className="font-body text-body-sm text-on-surface-muted">Dönem karnen ve uzun vadeli hedeflerin</p>
        </div>
      </div>
      {/* Karnem tam genişlik; altında Dönem trendi (7) | Hedeflerim (5), eşit boyda. */}
      <Karnem result={result} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 flex flex-col min-w-0"><ScoreTrend current={result.net} /></div>
        <div className="lg:col-span-5 flex flex-col min-w-0"><Goals /></div>
      </div>
    </section>
  );
}
