"use client";

/**
 * Çağrı Değerlendirme & Koçluk oturum içi durumu. Değerlendirmeleri
 * `evaluationSource` (adaptör) üzerinden yükler; itiraz/geri bildirim
 * yazışmaları, seviye kararları ve koçluk notları burada tutulur (mock).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { evaluationSource } from "@/lib/evaluation/source";
import { conversationScore, trendSeries, type ScoringConfig } from "@/lib/evaluation/scoring";
import type { CallEvaluation } from "@/lib/evaluation/types";
import { COACH_NOTES, COMPLAINTS_3M, KARNEM_NET, LEVEL_HISTORY, MONTHLY_NOTES, THREADS,
  type CoachNote, type LevelDecision, type MonthlyNote, type Thread } from "@/lib/mock/coaching";
import { PEOPLE, TEAMS, tenureLabel, tenureMonths } from "@/lib/mock/org";
import { useSettings } from "@/lib/settings-store";
import { useTraining } from "@/lib/training-store";
import { useSession } from "@/lib/session";

const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;
const now = () => new Date().toISOString();
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

function useQualityState() {
  const { toast } = useSession();
  const { actorId } = useTraining();
  const settings = useSettings();
  const [evaluations, setEvaluations] = useState<CallEvaluation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [threads, setThreads] = useState<Thread[]>(THREADS);
  const [levels, setLevels] = useState<Record<string, LevelDecision[]>>(LEVEL_HISTORY);
  const [notes, setNotes] = useState<CoachNote[]>(COACH_NOTES);
  const [monthly, setMonthly] = useState<MonthlyNote[]>(MONTHLY_NOTES);

  useEffect(() => {
    const to = new Date();
    const from = new Date(to.getFullYear(), to.getMonth() - 12, 1);
    evaluationSource.listEvaluations({ fromIso: from.toISOString(), toIso: to.toISOString() })
      .then((d) => { setEvaluations(d); setError(null); })
      .catch((e) => setError(e instanceof Error ? e.message : "Değerlendirmeler yüklenemedi"))
      .finally(() => setLoading(false));
  }, []);

  const cfg: ScoringConfig = useMemo(() => ({ criteria: settings.criteria, optionSet: settings.optionSet }), [settings.criteria, settings.optionSet]);
  const byAgent = useMemo(() => {
    const m = new Map<string, CallEvaluation[]>();
    for (const e of evaluations) { const l = m.get(e.agentId) ?? []; l.push(e); m.set(e.agentId, l); }
    return m;
  }, [evaluations]);
  const evalsOf = useCallback((agentId: string) => byAgent.get(agentId) ?? [], [byAgent]);
  const leaderOf = useCallback((agentId: string) => TEAMS.find((t) => t.id === PEOPLE.find((p) => p.id === agentId)?.teamId)?.leaderId ?? "", []);

  // ── Koçluk sinyalleri & YZ önerisi ──────────────────────────────────
  const signals = useCallback((agentId: string) => {
    const evs = evalsOf(agentId);
    const series = trendSeries(evs, cfg, "month").map((x) => x.score).filter((x): x is number => x != null);
    const last3 = series.slice(-3);
    const evalScore = last3.length ? Math.round((last3.reduce((a, b) => a + b, 0) / last3.length) * 10) / 10 : null;
    const mean = series.length ? series.reduce((a, b) => a + b, 0) / series.length : 0;
    const sd = series.length ? Math.sqrt(series.reduce((s, x) => s + (x - mean) ** 2, 0) / series.length) : 0;
    const p = PEOPLE.find((x) => x.id === agentId);
    return {
      evalScore, series, stable: sd < 3, trendUp: series.length > 3 && series[series.length - 1] - series[0] > 3,
      tenure: tenureMonths(p), complaints: COMPLAINTS_3M[agentId] ?? 0, karnem: KARNEM_NET[agentId] ?? null,
    };
  }, [evalsOf, cfg]);

  /**
   * MOCK yapay zekâ önerisi. VARSAYIM (kural tabanlı taklit):
   *  skor <80 → M1, 80–87 → M2, 87–93 → M3, 93+ → M4;
   *  kıdem <6 ay → en fazla M2, <12 ay → en fazla M3;
   *  son 3 ayda ≥3 şikâyet → bir seviye düşür; karne <65 → bir seviye düşür.
   */
  const suggest = useCallback((agentId: string) => {
    const s = signals(agentId);
    const ids = settings.levels.map((l) => l.id);
    const sc = s.evalScore ?? 0;
    let idx = sc >= 93 ? 3 : sc >= 87 ? 2 : sc >= 80 ? 1 : 0;
    const why: string[] = [`skorlar ${s.stable ? "istikrarlı" : "dalgalı"} (${sc.toLocaleString("tr-TR")})`];
    if (s.tenure < 6) { idx = Math.min(idx, 1); } else if (s.tenure < 12) { idx = Math.min(idx, 2); }
    why.push(`kıdem ${tenureLabel(s.tenure)}`);
    if (s.complaints >= 3) idx -= 1;
    why.push(`son 3 ayda ${s.complaints} şikâyet`);
    if (s.karnem != null && s.karnem < 65) { idx -= 1; why.push(`karne ${s.karnem}`); }
    if (s.trendUp) why.push("yükselişte");
    const level = ids[Math.max(0, Math.min(ids.length - 1, idx))];
    return { level, reason: `${level} önerilir: ${why.join(", ")}.` };
  }, [signals, settings.levels]);

  const currentLevel = useCallback((agentId: string) => levels[agentId]?.[levels[agentId].length - 1]?.level, [levels]);

  // ── Aksiyonlar ──────────────────────────────────────────────────────
  const sendObjection = (evalId: string, agentId: string, text: string) => {
    setThreads((l) => [{ id: uid("th"), kind: "objection", agentId, leaderId: leaderOf(agentId), evalId, status: "open", createdAt: now(), messages: [{ authorId: actorId, text, at: now() }] }, ...l]);
    toast("Takım liderine iletildi", undefined, "success");
  };
  const startFeedback = (agentId: string, criterionId: string, text: string) => {
    setThreads((l) => [{ id: uid("th"), kind: "feedback", agentId, leaderId: actorId, criterionId, status: "open", createdAt: now(), messages: [{ authorId: actorId, text, at: now() }] }, ...l]);
    toast("Geri bildirim MT'ye gönderildi", undefined, "success");
  };
  const replyThread = (id: string, text: string) => {
    setThreads((l) => l.map((t) => t.id === id ? { ...t, status: "answered", messages: [...t.messages, { authorId: actorId, text, at: now() }] } : t));
  };
  const decideLevel = (agentId: string, level: string, suggested: string, note?: string) => {
    setLevels((m) => ({ ...m, [agentId]: [...(m[agentId] ?? []), { level, suggested, decidedById: actorId, at: now(), note }] }));
    toast(level === suggested ? "Öneri onaylandı" : "Seviye güncellendi", `${level} • öneri ${suggested}`, "success");
  };
  const addNote = (agentId: string, kind: CoachNote["kind"], text: string) =>
    setNotes((l) => [{ id: uid("cn"), agentId, kind, text, authorId: actorId, at: now() }, ...l]);
  const addMonthly = (agentId: string, text: string) => {
    setMonthly((l) => [{ id: uid("mn"), agentId, month: monthKey(), text, authorId: actorId, at: now() }, ...l]);
    toast("Koçluk notu eklendi", undefined, "success");
  };

  return {
    evaluations, loading, error, sourceName: evaluationSource.name, cfg, evalsOf, leaderOf,
    threads, levels, notes, monthly, signals, suggest, currentLevel,
    conversationScoreOf: (agentId: string, filter?: (e: CallEvaluation) => boolean) => conversationScore(evalsOf(agentId).filter(filter ?? (() => true)), cfg).score,
    sendObjection, startFeedback, replyThread, decideLevel, addNote, addMonthly,
  };
}

export type QualityStore = ReturnType<typeof useQualityState>;
const Ctx = createContext<QualityStore | null>(null);

export function QualityProvider({ children }: { children: ReactNode }) {
  const v = useQualityState();
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}

export function useQuality() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useQuality outside QualityProvider");
  return v;
}
