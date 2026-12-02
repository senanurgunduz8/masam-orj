import {
  COMPLAINT_PENALTY, SCORECARD_CLUSTERS, SCORECARD_TOTAL, SCORE_BANDS,
  type ClusterConfig, type MetricConfig, type ScoreRule,
} from "@/config/scorecard.config";

/** Ham metrik değerleri (anahtar → gerçekleşen değer) + şikâyet adedi. */
export interface ScorecardInput {
  values: Record<string, number>;
  complaints: number;
}

export interface MetricResult extends MetricConfig {
  value: number;
  /** 0..1 — ağırlığın ne kadarının kazanıldığı. */
  ratio: number;
  /** Puana katkı (0..weight). */
  points: number;
}

export interface ClusterResult extends Omit<ClusterConfig, "metrics"> {
  metrics: MetricResult[];
  points: number;
  ratio: number;
}

export interface ScorecardResult {
  clusters: ClusterResult[];
  /** Şikâyet cezası öncesi puan. */
  gross: number;
  complaints: number;
  penalty: number;
  /** Şikâyet cezası düşülmüş net puan. */
  net: number;
  total: number;
  band: (typeof SCORE_BANDS)[number];
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Doğrusal dönüşüm: worst → 0, best → 1. Yön, best/worst sırasından gelir. */
export function ratioFor(value: number, rule: ScoreRule): number {
  if (rule.best === rule.worst) return value === rule.best ? 1 : 0;
  return clamp01((value - rule.worst) / (rule.best - rule.worst));
}

export function bandFor(score: number) {
  return SCORE_BANDS.find((b) => score >= b.min) ?? SCORE_BANDS[SCORE_BANDS.length - 1];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function computeScorecard(
  input: ScorecardInput,
  clusters: ClusterConfig[] = SCORECARD_CLUSTERS,
  penaltyCfg: { pointsPerComplaint: number; maxPenalty: number | null; netFloor: number } = COMPLAINT_PENALTY,
): ScorecardResult {
  const results: ClusterResult[] = clusters.map(({ metrics, ...c }) => {
    const ms: MetricResult[] = metrics.map((m) => {
      const value = input.values[m.key] ?? 0;
      const ratio = ratioFor(value, m.rule);
      return { ...m, value, ratio, points: m.weight * ratio };
    });
    const points = ms.reduce((s, m) => s + m.points, 0);
    return { ...c, metrics: ms, points, ratio: c.weight ? points / c.weight : 0 };
  });

  const gross = results.reduce((s, c) => s + c.points, 0);
  const rawPenalty = input.complaints * penaltyCfg.pointsPerComplaint;
  const penalty = penaltyCfg.maxPenalty == null ? rawPenalty : Math.min(rawPenalty, penaltyCfg.maxPenalty);
  const net = Math.max(penaltyCfg.netFloor, gross - penalty);

  return {
    clusters: results,
    gross: round1(gross),
    complaints: input.complaints,
    penalty,
    net: round1(net),
    total: SCORECARD_TOTAL,
    band: bandFor(net),
  };
}

/** Yapılandırma tutarlılık kontrolü: ağırlıklar 100'e, alt kalemler küme ağırlığına eşit olmalı. */
export function validateScorecardConfig(clusters: ClusterConfig[] = SCORECARD_CLUSTERS): string[] {
  const errors: string[] = [];
  const sum = clusters.reduce((s, c) => s + c.weight, 0);
  if (sum > SCORECARD_TOTAL) errors.push(`Ana küme ağırlıkları toplamı ${sum}; ${SCORECARD_TOTAL}'ü aşıyor.`);
  else if (sum !== SCORECARD_TOTAL) errors.push(`Ana küme ağırlıkları toplamı ${sum}, ${SCORECARD_TOTAL} olmalı.`);
  for (const c of clusters) {
    const inner = c.metrics.reduce((s, m) => s + m.weight, 0);
    if (inner !== c.weight) errors.push(`"${c.label}" alt kalem toplamı ${inner}, küme ağırlığı ${c.weight}.`);
  }
  return errors;
}

if (process.env.NODE_ENV !== "production") {
  const errs = validateScorecardConfig();
  if (errs.length) console.warn("[Karnem] Yapılandırma hatası:", errs);
}
