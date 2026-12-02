"use client";

import Link from "next/link";
import { useState } from "react";
import { Shell } from "@/components/Shell";
import { Avatar, Bar, Button, Card, Drawer, Empty, ErrorBox, Field, Icon, Loading, Pill, SectionTitle, inputCls } from "@/components/ui";
import { post } from "@/lib/api";
import { dateTime, relative } from "@/lib/format";
import { useApi, useSession } from "@/lib/session";
import type { CoachingSession, PersonRef } from "@/lib/types";

function scoreTone(s: number) { return s >= 85 ? "success" : s >= 75 ? "primary" : s >= 65 ? "amber" : "error"; }

function SessionCard({ s, isMine, onChanged }: { s: CoachingSession; isMine: boolean; onChanged: () => void }) {
  const { toast, refreshUser } = useSession();
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const ack = async () => {
    setBusy(true);
    try {
      await post(`coaching/${s.id}/acknowledge`, { feedback });
      toast("Koçluk formu imzalandı", "+15 XP • Anladım / Uygulayacağım", "success");
      await refreshUser(); onChanged();
    } catch (e) { toast("Hata", e instanceof Error ? e.message : undefined, "error"); }
    finally { setBusy(false); }
  };
  return (
    <Card className="p-card-pad flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-center gap-gutter-md">
        <Avatar name={s.agent.name} size={36} />
        <div className="flex-1 min-w-0">
          <p className="font-label text-label-lg">{s.agent.name} <span className="font-body text-on-surface-muted">• {s.agent.teamName}</span></p>
          <p className="font-mono text-mono-sm text-on-surface-muted">{s.callId} • Değerlendiren: {s.coach.name} • {dateTime(s.createdAtUtc)}</p>
        </div>
        <Pill tone={scoreTone(s.overallScore) as never}>{s.overallScore}/100</Pill>
        <Pill tone={s.status === "Acknowledged" ? "success" : "warning"}>{s.status === "Acknowledged" ? "İmzalandı" : "MT imzası bekliyor"}</Pill>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-gutter-xl gap-y-gutter-sm">
        {s.criteria.map((c) => (
          <div key={c.key} className="flex flex-col gap-1">
            <div className="flex justify-between font-body text-body-sm"><span>{c.label}</span><span className="tabular-nums font-label">{c.score}</span></div>
            <Bar value={c.score} tone={c.score >= 75 ? "primary" : c.score >= 65 ? "amber" : "error"} />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
        {[["Güçlü Yönler", s.strengths, "thumb_up"], ["Gelişim Alanları", s.developmentAreas, "trending_up"], ["Aksiyon Planı", s.actionPlan, "checklist"]].map(([t, v, i]) => (
          <div key={t} className="p-gutter-md rounded bg-surface-subtle border border-outline-variant">
            <p className="font-label text-label-sm text-on-surface-muted uppercase flex items-center gap-1"><Icon name={i} className="text-[14px]" /> {t}</p>
            <p className="font-body text-body-sm mt-1">{v || "—"}</p>
          </div>
        ))}
      </div>

      {s.aiSuggestion && (
        <div className="p-gutter-md rounded border border-primary/30 bg-primary-container/50 flex gap-gutter-sm">
          <Icon name="auto_awesome" className="text-[20px] text-primary" />
          <div>
            <p className="font-label text-label-lg text-on-primary-container">AI gelişim önerisi (taslak)</p>
            <p className="font-body text-body-sm text-on-surface-subtle mt-0.5">{s.aiSuggestion}</p>
          </div>
        </div>
      )}

      {s.trainings.length > 0 && (
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <span className="font-label text-label-sm text-on-surface-muted">Otomatik atanan eğitimler:</span>
          {s.trainings.map((t) => (
            <Link key={t.userTrainingId} href={isMine ? `/learning/${t.userTrainingId}` : "#"} className="inline-flex items-center gap-1">
              <Pill tone={t.status === "Completed" ? "success" : "primary"}><Icon name={t.status === "Completed" ? "check" : "play_circle"} className="text-[12px]" /> {t.title}{t.source === "AI" ? " • AI" : ""}</Pill>
            </Link>
          ))}
        </div>
      )}

      {s.agentFeedback && <p className="font-body text-body-sm text-on-surface-subtle border-l-4 border-success pl-3">MT geri bildirimi: “{s.agentFeedback}”</p>}

      {isMine && s.status === "AwaitingAgent" && (
        <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
          <textarea rows={2} className={inputCls} placeholder="Yorumun (opsiyonel)…" value={feedback} onChange={(e) => setFeedback(e.target.value)} />
          <div className="flex justify-end"><Button onClick={ack} disabled={busy}><Icon name="draw" className="text-[18px]" /> Anladım / Uygulayacağım</Button></div>
        </div>
      )}
    </Card>
  );
}

function EvaluationDrawer({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { toast } = useSession();
  const agents = useApi<PersonRef[]>("kpi/agents?module=Coaching");
  const criteria = useApi<{ key: string; label: string }[]>("coaching/criteria");
  const [agentId, setAgentId] = useState("");
  const [callId, setCallId] = useState(`CALL-${Math.floor(90000 + Math.random() * 9999)}`);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [strengths, setStrengths] = useState("");
  const [dev, setDev] = useState("");
  const [plan, setPlan] = useState("");
  const [busy, setBusy] = useState(false);

  const value = (k: string) => scores[k] ?? 80;
  const submit = async () => {
    setBusy(true);
    try {
      const all = Object.fromEntries((criteria.data ?? []).map((c) => [c.key, value(c.key)]));
      const res = await post<CoachingSession>("coaching/evaluations", { agentId, callId, criteriaScores: all, strengths, developmentAreas: dev, actionPlan: plan });
      toast("Değerlendirme kaydedildi", res.trainings.length ? `AI ${res.trainings.length} mikro-eğitim atadı; Planlama'ya slot bildirimi gitti.` : "Atama gerekmedi.", "success");
      onCreated();
    } catch (e) { toast("Kaydedilemedi", e instanceof Error ? e.message : undefined, "error"); }
    finally { setBusy(false); }
  };

  return (
    <Drawer open title="Yeni Kalite Değerlendirmesi" subtitle="360° koçluk döngüsü — AI zayıf kriterleri tespit edip eğitim atar" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Vazgeç</Button><Button onClick={submit} disabled={busy || !agentId}>{busy ? "AI analiz ediyor…" : "Kaydet & Analiz Et"}</Button></>}>
      <Field label="Temsilci">
        <select className={inputCls} value={agentId} onChange={(e) => setAgentId(e.target.value)}>
          <option value="">Seç…</option>
          {(agents.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.name} — {a.teamName}</option>)}
        </select>
      </Field>
      <Field label="Çağrı ID"><input className={inputCls} value={callId} onChange={(e) => setCallId(e.target.value)} /></Field>
      <div className="flex flex-col gap-gutter-sm">
        <span className="font-label text-label-sm text-on-surface-subtle">Kriter puanları</span>
        {(criteria.data ?? []).map((c) => (
          <div key={c.key} className="grid grid-cols-12 items-center gap-2">
            <span className="col-span-5 font-body text-body-sm">{c.label}</span>
            <input type="range" min={0} max={100} step={1} value={value(c.key)} onChange={(e) => setScores({ ...scores, [c.key]: Number(e.target.value) })} className="col-span-5 accent-[#00684A]" />
            <span className={`col-span-2 text-right font-mono text-mono-sm tabular-nums ${value(c.key) < 75 ? "text-error" : "text-on-surface"}`}>{value(c.key)}</span>
          </div>
        ))}
      </div>
      <Field label="Güçlü yönler"><textarea rows={2} className={inputCls} value={strengths} onChange={(e) => setStrengths(e.target.value)} /></Field>
      <Field label="Gelişim alanları"><textarea rows={2} className={inputCls} value={dev} onChange={(e) => setDev(e.target.value)} placeholder="ör. Taksit ihtiyacı sinyali kaçırıldı, itirazda pes etti" /></Field>
      <Field label="Aksiyon planı"><textarea rows={2} className={inputCls} value={plan} onChange={(e) => setPlan(e.target.value)} /></Field>
    </Drawer>
  );
}

export default function CoachingPage() {
  const { user } = useSession();
  const sessions = useApi<CoachingSession[]>("coaching");
  const [drawer, setDrawer] = useState(false);
  const [filter, setFilter] = useState<"all" | "AwaitingAgent" | "Acknowledged">("all");
  if (!user) return null;
  const canEvaluate = ["Quality", "TeamLeader", "HQ"].includes(user.role);
  const list = (sessions.data ?? []).filter((s) => filter === "all" || s.status === filter);

  return (
    <Shell title="AI Koç & Kalite" badge={<Pill tone="primary"><Icon name="auto_awesome" className="text-[12px]" /> Python AI destekli</Pill>}>
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="inline-flex p-1 rounded bg-surface-muted gap-1">
          {([["all", "Tümü"], ["AwaitingAgent", "İmza bekleyen"], ["Acknowledged", "İmzalanan"]] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setFilter(k)} className={`px-3 py-1.5 rounded-sm font-label text-label-sm ${filter === k ? "bg-surface-card shadow-sm" : "text-on-surface-muted"}`}>{l}</button>
          ))}
        </div>
        {canEvaluate && <Button onClick={() => setDrawer(true)}><Icon name="rate_review" className="text-[18px]" /> Değerlendirme Gir</Button>}
      </div>
      {sessions.error && <ErrorBox message={sessions.error} />}
      {sessions.loading && <Loading />}
      {!sessions.loading && list.length === 0 && <Card><Empty icon="psychology" text="Koçluk kaydı yok." /></Card>}
      <div className="flex flex-col gap-gutter-xl">
        {list.map((s) => <SessionCard key={s.id} s={s} isMine={s.agent.id === user.id} onChanged={sessions.reload} />)}
      </div>
      {sessions.data && <p className="font-mono text-mono-sm text-text-muted">{sessions.data.length} kayıt • son güncelleme {relative(new Date().toISOString())}</p>}
      {drawer && <EvaluationDrawer onClose={() => setDrawer(false)} onCreated={() => { setDrawer(false); sessions.reload(); }} />}
    </Shell>
  );
}
