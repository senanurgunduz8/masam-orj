"use client";

/**
 * Eğitim modülünün oturum içi (in-memory) durumu. MOCK veriyle başlar; tüm
 * aksiyonlar (başlatma, sınav, ödev, soru, feedback, atama, bildirim…) bu
 * store üzerinde çalışır. Sayfa yenilenince mock başlangıç durumuna döner.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEMO_ACTOR, BASE_COMPETENCIES, CLASSROOM, COMMENTS, ENROLLMENTS, FEEDBACK, MICRO, NOTICES, ONLINE, PEOPLE, QA, TEAMS,
  type ClassroomSession, type CommentItem, type FeedbackItem, type Homework, type MicroTask, type OnlineEnrollment, type OnlineTraining,
  type Person, type PlanningNotice, type QAItem, type Question, type TrainingType } from "@/lib/mock/training";
import { ROLE_ACCESS, can as canRole, type Capability } from "@/config/training.permissions";
import { useSession } from "@/lib/session";
import type { Role } from "@/lib/types";

interface State {
  online: OnlineTraining[];
  enrollments: OnlineEnrollment[];
  classroom: ClassroomSession[];
  micro: MicroTask[];
  qa: QAItem[];
  comments: CommentItem[];
  feedback: FeedbackItem[];
  notices: PlanningNotice[];
  /** Bu oturumda eğitimlerden kazanılan XP (oyunlaştırma göstergesine eklenir). */
  earnedXp: number;
}

const initial = (): State => ({
  online: ONLINE, enrollments: ENROLLMENTS, classroom: CLASSROOM, micro: MICRO,
  qa: QA, comments: COMMENTS, feedback: FEEDBACK, notices: NOTICES, earnedXp: 0,
});

const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;
const now = () => new Date().toISOString();
export const scoreOf = (qs: Question[], answers: Record<string, number>) =>
  qs.length ? Math.round((qs.filter((x) => answers[x.id] === x.correct).length / qs.length) * 100) : 100;

export interface NewTrainingInput {
  type: TrainingType; title: string; description: string; durationMin: number; xp: number; competencyIds: string[];
  // online
  chapters?: { title: string; minutes: number; kind: "video" | "okuma" | "ses" }[];
  // classroom
  room?: string; startIso?: string; endIso?: string;
  // micro
  topic?: string; reason?: string; contentKind?: "video" | "ses" | "metin"; content?: string;
  questions?: Question[];
}

function useTrainingState() {
  const { user, toast } = useSession();
  const [s, setS] = useState<State>(initial);
  const [viewRole, setViewRole] = useState<Role>("Agent");
  useEffect(() => { if (user) setViewRole(user.role); }, [user?.role]); // eslint-disable-line react-hooks/exhaustive-deps

  const actorId = DEMO_ACTOR[viewRole];
  const access = ROLE_ACCESS[viewRole];
  const can = useCallback((c: Capability) => canRole(viewRole, c), [viewRole]);

  // ── Kişiler & kapsam ────────────────────────────────────────────────
  const person = useCallback((id?: string): Person | undefined => PEOPLE.find((p) => p.id === id), []);
  const agents = useMemo(() => PEOPLE.filter((p) => p.role === "Agent"), []);
  const scopeAgents = useMemo(() => {
    if (access.scope === "self") return agents.filter((a) => a.id === actorId);
    if (access.scope === "team") { const t = person(actorId)?.teamId; return agents.filter((a) => a.teamId === t); }
    return agents;
  }, [access.scope, actorId, agents, person]);
  const inScope = useCallback((agentId: string) => scopeAgents.some((a) => a.id === agentId), [scopeAgents]);
  const teamName = useCallback((teamId?: string) => TEAMS.find((t) => t.id === teamId)?.name ?? "—", []);

  // ── Yetkinlikler ────────────────────────────────────────────────────
  const competenciesOf = useCallback((agentId: string) => {
    const set = new Set(BASE_COMPETENCIES[agentId] ?? []);
    const earned = new Map<string, string>(); // competency → kaynak eğitim
    for (const e of s.enrollments.filter((x) => x.agentId === agentId && x.status === "completed")) {
      const t = s.online.find((o) => o.id === e.trainingId);
      t?.competencyIds.forEach((c) => { set.add(c); earned.set(c, t.title); });
    }
    for (const c of s.classroom.filter((x) => x.attendance[agentId] === "present")) c.competencyIds.forEach((id) => { set.add(id); earned.set(id, c.title); });
    for (const m of s.micro.filter((x) => x.agentId === agentId && (x.status === "completed" || x.status === "closed") && (x.score ?? 0) >= x.passScore))
      m.competencyIds.forEach((id) => { set.add(id); earned.set(id, m.title); });
    return { ids: [...set], earned };
  }, [s.enrollments, s.online, s.classroom, s.micro]);

  // ── İlerleme ────────────────────────────────────────────────────────
  const onlineProgress = useCallback((e?: OnlineEnrollment) => {
    if (!e) return 0;
    if (e.status === "completed") return 100;
    const t = s.online.find((o) => o.id === e.trainingId);
    if (!t) return 0;
    // Bölümler %90, sınav (varsa) son %10. Sınav yoksa bölümler %100.
    const share = t.exam ? 90 : 100;
    return Math.round((e.doneChapterIds.length / t.chapters.length) * share);
  }, [s.online]);

  const enrollment = useCallback((agentId: string, trainingId: string) => s.enrollments.find((e) => e.agentId === agentId && e.trainingId === trainingId), [s.enrollments]);

  // ── MT aksiyonları ──────────────────────────────────────────────────
  const gainXp = (xp: number, title: string) => {
    setS((st) => ({ ...st, earnedXp: st.earnedXp + xp }));
    toast(`+${xp} XP kazandın!`, title, "success");
  };

  const startOnline = (trainingId: string) => setS((st) => {
    const ex = st.enrollments.find((e) => e.agentId === actorId && e.trainingId === trainingId);
    if (ex) return { ...st, enrollments: st.enrollments.map((e) => e === ex ? { ...e, status: e.status === "not_started" ? "in_progress" : e.status, lastActivityIso: now() } : e) };
    return { ...st, enrollments: [...st.enrollments, { agentId: actorId, trainingId, assigned: false, doneChapterIds: [], status: "in_progress", examAttempts: 0, lastActivityIso: now(), activeDays14: 1 }] };
  });

  const completeChapter = (trainingId: string, chapterId: string) => {
    const t = s.online.find((o) => o.id === trainingId)!;
    const e = enrollment(actorId, trainingId);
    const done = [...new Set([...(e?.doneChapterIds ?? []), chapterId])];
    const finished = done.length === t.chapters.length && !t.exam;
    setS((st) => ({ ...st, enrollments: st.enrollments.map((x) => x.agentId === actorId && x.trainingId === trainingId
      ? { ...x, doneChapterIds: done, status: finished ? "completed" : "in_progress", completedIso: finished ? now() : x.completedIso, lastActivityIso: now() } : x) }));
    if (finished) gainXp(t.xp, `"${t.title}" tamamlandı`);
  };

  const submitExam = (trainingId: string, answers: Record<string, number>) => {
    const t = s.online.find((o) => o.id === trainingId)!;
    const score = scoreOf(t.exam!.questions, answers);
    const passed = score >= t.exam!.passScore;
    setS((st) => ({ ...st, enrollments: st.enrollments.map((x) => x.agentId === actorId && x.trainingId === trainingId
      ? { ...x, examScore: score, examAttempts: x.examAttempts + 1, status: passed ? "completed" : x.status, completedIso: passed ? now() : x.completedIso, lastActivityIso: now() } : x) }));
    if (passed) gainXp(t.xp, `"${t.title}" sınavı geçildi • %${score}`);
    else toast("Sınav sonucu kaydedildi", `%${score} • Geçme notu %${t.exam!.passScore}. Tekrar deneyebilirsin.`, "info");
    return { score, passed };
  };

  const startMicro = (id: string) => setS((st) => ({ ...st, micro: st.micro.map((m) => m.id === id && m.status === "assigned" ? { ...m, status: "in_progress" } : m) }));
  const submitMicro = (id: string, answers: Record<string, number>) => {
    const m = s.micro.find((x) => x.id === id)!;
    const score = scoreOf(m.questions, answers);
    setS((st) => ({ ...st, micro: st.micro.map((x) => x.id === id ? { ...x, status: "completed", score, completedIso: now() } : x) }));
    if (score >= m.passScore) gainXp(m.xp, `Mikro öğrenme: ${m.title}`);
    return score;
  };

  const submitHomework = (sessionId: string, text: string) => {
    setS((st) => ({ ...st, classroom: st.classroom.map((c) => c.id === sessionId ? { ...c, submissions: { ...c.submissions, [actorId]: { text, at: now() } } } : c) }));
    toast("Ödevin gönderildi", undefined, "success");
  };

  const ask = (sessionId: string, text: string) => setS((st) => ({ ...st, qa: [{ id: uid("qa"), sessionId, authorId: actorId, text, at: now(), answers: [] }, ...st.qa] }));
  const answer = (qaId: string, text: string) => setS((st) => ({ ...st, qa: st.qa.map((x) => x.id === qaId ? { ...x, answers: [...x.answers, { id: uid("an"), authorId: actorId, text, at: now() }] } : x) }));
  const comment = (sessionId: string, text: string) => setS((st) => ({ ...st, comments: [{ id: uid("co"), sessionId, authorId: actorId, text, at: now() }, ...st.comments] }));
  const sendFeedback = (sessionId: string, rating: number, text: string, anonymous: boolean) => {
    // Anonim ise kimlik hiç saklanmaz.
    setS((st) => ({ ...st, feedback: [{ id: uid("fb"), sessionId, rating, text, at: now(), anonymous, ...(anonymous ? {} : { authorId: actorId }) }, ...st.feedback] }));
    toast(anonymous ? "Anonim değerlendirmen gönderildi" : "Değerlendirmen gönderildi", "Teşekkürler!", "success");
  };

  // ── Kalite aksiyonları ──────────────────────────────────────────────
  const replyFeedback = (fbId: string, text: string) => setS((st) => ({ ...st, feedback: st.feedback.map((f) => f.id === fbId ? { ...f, reply: { authorId: actorId, text, at: now() } } : f) }));
  const uploadDocument = (sessionId: string, name: string) => {
    const kind = (name.split(".").pop() ?? "pdf") as "pdf";
    setS((st) => ({ ...st, classroom: st.classroom.map((c) => c.id === sessionId ? { ...c, documents: [...c.documents, { id: uid("d"), name, kind: ["pdf", "pptx", "xlsx", "docx"].includes(kind) ? kind : "pdf", sizeKb: 250, uploadedIso: now() }] } : c) }));
    toast("Doküman yüklendi", name, "success");
  };
  const setHomework = (sessionId: string, hw: Homework) => {
    setS((st) => ({ ...st, classroom: st.classroom.map((c) => c.id === sessionId ? { ...c, homework: hw } : c) }));
    toast("Ödev yayınlandı", hw.title, "success");
  };
  const closeTask = (id: string) => {
    setS((st) => ({ ...st, micro: st.micro.map((m) => m.id === id ? { ...m, status: "closed", closedIso: now() } : m) }));
    toast("Konu kapatıldı olarak işaretlendi", undefined, "success");
  };
  const markNoticeRead = (id: string) => setS((st) => ({ ...st, notices: st.notices.map((n) => n.id === id ? { ...n, read: true } : n) }));

  /** Yeni eğitim oluşturur ve seçilen MT'lere atar. Mikro öğrenmede her MT için ayrı görev açılır. */
  const createTraining = (input: NewTrainingInput, agentIds: string[], dueIso: string) => {
    const id = uid(input.type);
    setS((st) => {
      if (input.type === "online") {
        const t: OnlineTraining = { id, type: "online", title: input.title, summary: input.description.slice(0, 60), description: input.description,
          durationMin: input.durationMin, xp: input.xp, competencyIds: input.competencyIds, icon: "play_lesson", color: "#00684A", createdById: actorId,
          chapters: (input.chapters?.length ? input.chapters : [{ title: "Giriş", minutes: input.durationMin, kind: "video" as const }]).map((c, i) => ({ id: `c${i + 1}`, ...c })) };
        return { ...st, online: [t, ...st.online], enrollments: [...st.enrollments, ...agentIds.map((a) => ({ agentId: a, trainingId: id, assigned: true, assignedIso: now(), dueIso, doneChapterIds: [], status: "not_started" as const, examAttempts: 0, activeDays14: 0 }))] };
      }
      if (input.type === "classroom") {
        const c: ClassroomSession = { id, type: "classroom", title: input.title, description: input.description, trainerId: actorId, room: input.room ?? "",
          startIso: input.startIso!, endIso: input.endIso!, xp: input.xp, competencyIds: input.competencyIds, participantIds: agentIds, documents: [], submissions: {}, attendance: {} };
        return { ...st, classroom: [...st.classroom, c] };
      }
      const tasks: MicroTask[] = agentIds.map((a) => ({ id: uid("mi"), type: "micro", title: input.title, topic: input.topic ?? input.title, reason: input.reason ?? "",
        contentKind: input.contentKind ?? "metin", content: input.content ?? input.description, durationMin: input.durationMin, xp: input.xp, competencyIds: input.competencyIds,
        questions: input.questions ?? [], passScore: 70, agentId: a, assignedById: actorId, assignedIso: now(), dueIso, status: "assigned" }));
      return { ...st, micro: [...tasks, ...st.micro] };
    });
    toast("Eğitim oluşturuldu ve atandı", `${input.title} • ${agentIds.length} MT`, "success");
  };

  /** Var olan bir eğitimi ek MT'lere atar. */
  const assign = (type: TrainingType, trainingId: string, agentIds: string[], dueIso: string) => {
    setS((st) => {
      if (type === "online") {
        const fresh = agentIds.filter((a) => !st.enrollments.some((e) => e.agentId === a && e.trainingId === trainingId));
        const updated = st.enrollments.map((e) => e.trainingId === trainingId && agentIds.includes(e.agentId) ? { ...e, assigned: true, assignedIso: now(), dueIso } : e);
        return { ...st, enrollments: [...updated, ...fresh.map((a) => ({ agentId: a, trainingId, assigned: true, assignedIso: now(), dueIso, doneChapterIds: [], status: "not_started" as const, examAttempts: 0, activeDays14: 0 }))] };
      }
      if (type === "classroom") return { ...st, classroom: st.classroom.map((c) => c.id === trainingId ? { ...c, participantIds: [...new Set([...c.participantIds, ...agentIds])] } : c) };
      const src = st.micro.find((m) => m.id === trainingId)!;
      return { ...st, micro: [...agentIds.map((a) => ({ ...src, id: uid("mi"), agentId: a, assignedById: actorId, assignedIso: now(), dueIso, status: "assigned" as const, score: undefined, completedIso: undefined, closedIso: undefined })), ...st.micro] };
    });
    toast("Atama yapıldı", `${agentIds.length} MT`, "success");
  };

  // ── Planlama aksiyonları ────────────────────────────────────────────
  const sendNotice = (n: Omit<PlanningNotice, "id" | "senderId" | "at" | "read">) => {
    setS((st) => ({ ...st, notices: [{ ...n, id: uid("n"), senderId: actorId, at: now(), read: false }, ...st.notices] }));
    toast("Bildirim Kalite'ye gönderildi", undefined, "success");
  };

  return {
    ...s, viewRole, setViewRole, actorId, access, can, person, agents, scopeAgents, inScope, teamName,
    competenciesOf, onlineProgress, enrollment,
    startOnline, completeChapter, submitExam, startMicro, submitMicro, submitHomework, ask, answer, comment, sendFeedback,
    replyFeedback, uploadDocument, setHomework, closeTask, markNoticeRead, createTraining, assign, sendNotice,
  };
}

export type TrainingStore = ReturnType<typeof useTrainingState>;
const Ctx = createContext<TrainingStore | null>(null);

export function TrainingProvider({ children }: { children: ReactNode }) {
  const value = useTrainingState();
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTraining() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTraining outside TrainingProvider");
  return v;
}
