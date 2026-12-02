/** Çağrı değerlendirme alan modeli — veri kaynağından (Sestek / mock) bağımsız. */

/** auto: Sestek otomatik puanlama • tl: takım lideri (manuel) • realtime: real time izleme */
export type EvalType = "auto" | "tl" | "realtime";

export interface CallEvaluation {
  id: string;
  /** Çağrı numarası (santral / Sestek çağrı ID). */
  callId: string;
  agentId: string;
  dateIso: string;
  type: EvalType;
  /** Manuel değerlendirmede değerlendiren kişinin id'si. */
  evaluatorId?: string;
  /** kriterId → seçenekId. Kriterde sonuç yoksa (yeni eklenmiş kriter) hesaba katılmaz. */
  results: Record<string, string>;
  durationSec: number;
}

export interface DateRange { fromIso: string; toIso: string }

/**
 * Değerlendirme veri kaynağı sözleşmesi. Ekranlar yalnızca bu arayüzü bilir;
 * gerçek Sestek API'sine geçişte sadece kaynak uygulaması değişir.
 */
export interface EvaluationSource {
  readonly name: string;
  listEvaluations(range: DateRange): Promise<CallEvaluation[]>;
}

export const EVAL_TYPE_LABEL: Record<EvalType, string> = { auto: "Otomatik", tl: "Takım lideri", realtime: "Real time" };
