/**
 * Sestek (konuşma analitiği) kaynağı — BU FAZDA BAĞLI DEĞİL.
 *
 * Gerçek entegrasyonda yalnızca bu dosya doldurulur: Sestek API yanıtı
 * `CallEvaluation` modeline eşlenir. Ekranlar ve hesaplamalar değişmez.
 * Etkinleştirmek için: NEXT_PUBLIC_EVAL_SOURCE=sestek ve NEXT_PUBLIC_SESTEK_API_URL.
 */
import type { CallEvaluation, DateRange, EvaluationSource } from "./types";

/** VARSAYIM: Sestek yanıt şekli henüz bilinmiyor; aşağıdaki alan adları yer tutucudur. */
interface SestekEvaluationDto {
  evaluationId: string; callId: string; agentCode: string; evaluatedAt: string;
  source: "AUTO" | "MANUAL" | "REALTIME"; evaluatorCode?: string; durationSeconds: number;
  criteria: { code: string; answerCode: string }[];
}

const toModel = (d: SestekEvaluationDto): CallEvaluation => ({
  id: d.evaluationId, callId: d.callId, agentId: d.agentCode, dateIso: d.evaluatedAt,
  type: d.source === "AUTO" ? "auto" : d.source === "MANUAL" ? "tl" : "realtime",
  evaluatorId: d.evaluatorCode, durationSec: d.durationSeconds,
  results: Object.fromEntries(d.criteria.map((c) => [c.code, c.answerCode])),
});

export const sestekEvaluationSource: EvaluationSource = {
  name: "Sestek",
  async listEvaluations(range: DateRange) {
    const base = process.env.NEXT_PUBLIC_SESTEK_API_URL;
    if (!base) throw new Error("Sestek API adresi tanımlı değil (NEXT_PUBLIC_SESTEK_API_URL).");
    const res = await fetch(`${base}/evaluations?from=${encodeURIComponent(range.fromIso)}&to=${encodeURIComponent(range.toIso)}`);
    if (!res.ok) throw new Error(`Sestek API hatası: ${res.status}`);
    return ((await res.json()) as SestekEvaluationDto[]).map(toModel);
  },
};
