/**
 * Çağrı değerlendirme hesaplamaları. Tümü saf fonksiyon; kriter ve ağırlıklar
 * parametre olarak (settings-store'dan) gelir, böylece Kalite'nin yaptığı
 * ağırlık/kriter değişiklikleri anında tüm skorlara yansır.
 */
import type { Criterion, EvalOption, OptionSet } from "@/config/quality.config";
import type { CallEvaluation } from "./types";

export interface ScoringConfig { criteria: Criterion[]; optionSet: (id: string) => OptionSet }

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function optionOf(cfg: ScoringConfig, c: Criterion, optionId?: string): EvalOption | undefined {
  return optionId ? cfg.optionSet(c.optionSetId).options.find((o) => o.id === optionId) : undefined;
}

/** Tek çağrı skoru: ağırlıklı ortalama; "Geçerli değil" ve sonucu olmayan kriterler hesaba katılmaz. */
export function callScore(ev: CallEvaluation, cfg: ScoringConfig): number {
  let w = 0, sum = 0;
  for (const c of cfg.criteria) {
    const o = optionOf(cfg, c, ev.results[c.id]);
    if (!o || o.score == null || c.weight <= 0) continue;
    w += c.weight; sum += c.weight * o.score;
  }
  return w ? Math.round((sum / w) * 10) / 10 : 0;
}

/**
 * Konuşma analizi skoru = (otomatik ortalama + manuel/TL ortalama) / 2.
 * VARSAYIM: Real time değerlendirmeler bu skora katılmaz (Karnem'de ayrı "Real time skoru" var).
 * Yalnızca bir tip varsa o tipin ortalaması kullanılır.
 */
export function conversationScore(evs: CallEvaluation[], cfg: ScoringConfig) {
  const auto = avg(evs.filter((e) => e.type === "auto").map((e) => callScore(e, cfg)));
  const manual = avg(evs.filter((e) => e.type === "tl").map((e) => callScore(e, cfg)));
  const parts = [auto, manual].filter((x): x is number => x != null);
  return { score: parts.length ? Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 10) / 10 : null, auto, manual, count: evs.length };
}

/** Bir kriterin seçenek dağılımı ve ortalaması. */
export function criterionStats(evs: CallEvaluation[], c: Criterion, cfg: ScoringConfig) {
  const options = cfg.optionSet(c.optionSetId).options;
  const counts = Object.fromEntries(options.map((o) => [o.id, 0])) as Record<string, number>;
  const scores: number[] = [];
  for (const e of evs) {
    const o = optionOf(cfg, c, e.results[c.id]);
    if (!o) continue;
    counts[o.id]++;
    if (o.score != null) scores.push(o.score);
  }
  const n = Object.values(counts).reduce((a, b) => a + b, 0);
  const top = options.reduce((best, o) => (counts[o.id] > (counts[best.id] ?? 0) ? o : best), options[0]);
  return { criterion: c, options, counts, n, avg: avg(scores), top, topShare: n ? counts[top.id] / n : 0 };
}

/** Kriterde tam puan alınamayan değerlendirmeler. */
export function brokenFor(evs: CallEvaluation[], c: Criterion, cfg: ScoringConfig) {
  const max = Math.max(...cfg.optionSet(c.optionSetId).options.map((o) => o.score ?? -1));
  return evs.filter((e) => { const o = optionOf(cfg, c, e.results[c.id]); return o && o.score != null && o.score < max; });
}

// ── Dönem ───────────────────────────────────────────────────────────────
/** quarter: 0 = tüm yıl; month: -1 = tüm çeyrek/yıl. */
export interface Period { year: number; quarter: number; month: number }

export const MONTHS_TR = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

export function inPeriod(iso: string, p: Period) {
  const d = new Date(iso);
  if (d.getFullYear() !== p.year) return false;
  if (p.month >= 0) return d.getMonth() === p.month;
  if (p.quarter > 0) return Math.floor(d.getMonth() / 3) + 1 === p.quarter;
  return true;
}

export function previousPeriod(p: Period): Period | null {
  if (p.month >= 0) return p.month === 0 ? { year: p.year - 1, quarter: 0, month: 11 } : { ...p, month: p.month - 1 };
  if (p.quarter > 0) return p.quarter === 1 ? { year: p.year - 1, quarter: 4, month: -1 } : { ...p, quarter: p.quarter - 1 };
  return { year: p.year - 1, quarter: 0, month: -1 };
}

export function periodLabel(p: Period) {
  if (p.month >= 0) return `${MONTHS_TR[p.month]} ${p.year}`;
  if (p.quarter > 0) return `${p.quarter}. çeyrek ${p.year}`;
  return `${p.year}`;
}

/** Son 12 ayın aylık ya da çeyreklik konuşma analizi skoru. */
export function trendSeries(evs: CallEvaluation[], cfg: ScoringConfig, granularity: "month" | "quarter") {
  const now = new Date();
  if (granularity === "month") {
    return Array.from({ length: 12 }, (_, k) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 11 + k, 1);
      const items = evs.filter((e) => { const x = new Date(e.dateIso); return x.getFullYear() === d.getFullYear() && x.getMonth() === d.getMonth(); });
      return { label: MONTHS_TR[d.getMonth()], key: `${d.getFullYear()}-${d.getMonth()}`, score: conversationScore(items, cfg).score };
    });
  }
  return Array.from({ length: 4 }, (_, k) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 9 + k * 3, 1);
    const q = Math.floor(d.getMonth() / 3) + 1;
    const items = evs.filter((e) => { const x = new Date(e.dateIso); return x.getFullYear() === d.getFullYear() && Math.floor(x.getMonth() / 3) + 1 === q; });
    return { label: `Ç${q} ${String(d.getFullYear()).slice(2)}`, key: `${d.getFullYear()}-q${q}`, score: conversationScore(items, cfg).score };
  });
}

/** Çağrı skoru dağılımı (histogram). */
export const SCORE_BINS = [
  { label: "<60", min: 0, max: 60, color: "#B91C1C" },
  { label: "60–69", min: 60, max: 70, color: "#EA580C" },
  { label: "70–79", min: 70, max: 80, color: "#D97706" },
  { label: "80–89", min: 80, max: 90, color: "#65A30D" },
  { label: "90–100", min: 90, max: 101, color: "#047857" },
];
export function histogram(evs: CallEvaluation[], cfg: ScoringConfig) {
  const scores = evs.map((e) => callScore(e, cfg));
  return SCORE_BINS.map((b) => ({ ...b, n: scores.filter((s) => s >= b.min && s < b.max).length, total: scores.length }));
}

export const scoreColor = (s: number | null) => (s == null ? "#94A3B8" : s >= 90 ? "#047857" : s >= 80 ? "#65A30D" : s >= 70 ? "#D97706" : "#B91C1C");
