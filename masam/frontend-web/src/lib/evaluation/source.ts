/**
 * Etkin değerlendirme kaynağı. Gerçek API'ye geçişte burada kaynak seçimi
 * yapılır (ör. NEXT_PUBLIC_EVAL_SOURCE=sestek); ekranlar yalnızca
 * `evaluationSource` üzerinden veri ister.
 */
import { mockEvaluationSource } from "./mock-source";
import { sestekEvaluationSource } from "./sestek-source";
import type { EvaluationSource } from "./types";

export const evaluationSource: EvaluationSource =
  process.env.NEXT_PUBLIC_EVAL_SOURCE === "sestek" ? sestekEvaluationSource : mockEvaluationSource;
