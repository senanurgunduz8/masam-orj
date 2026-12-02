"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { Button, Card, Icon, Pill, cx } from "@/components/ui";
import { BackLink, Bar, CompetencyChip, IconTile, MockPlayer, NoAccess, OnlineStatusPill, PersonLine, Quiz, RoleSwitcher, SectionHead, durationLabel, relDay } from "@/components/training/common";
import { AssignDrawer } from "@/components/training/forms";
import { useTraining } from "@/lib/training-store";

const KIND_ICON = { video: "smart_display", ses: "headphones", okuma: "article" } as const;

export default function OnlineDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { online, can, viewRole, actorId, enrollment, enrollments, onlineProgress, startOnline, completeChapter, submitExam, inScope, assign, teamName, person } = useTraining();
  const t = online.find((x) => x.id === id);
  const e = enrollment(actorId, id);
  const isAgent = viewRole === "Agent";
  const [active, setActive] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{ score: number; passed: boolean } | null>(null);
  const [assigning, setAssigning] = useState(false);
  useEffect(() => { setActive(null); setLastResult(null); }, [viewRole, id]);

  if (!t) return <Shell title="Eğitim" badge={<RoleSwitcher />}><BackLink /><NoAccess text="Eğitim bulunamadı." /></Shell>;

  const started = !!e && e.status !== "not_started";
  const progress = onlineProgress(e);
  const allChapters = e ? e.doneChapterIds.length === t.chapters.length : false;
  const current = t.chapters.find((c) => c.id === active) ?? t.chapters.find((c) => !e?.doneChapterIds.includes(c.id)) ?? t.chapters[0];
  const participants = enrollments.filter((x) => x.trainingId === id && inScope(x.agentId));

  return (
    <Shell title="Eğitim" badge={<RoleSwitcher />}>
      <BackLink href="/learning?tab=online" />
      {!can("view.content") ? <NoAccess /> : (
        <div className="flex flex-col gap-6">
          <Card className="overflow-hidden">
            <div className="p-6 flex flex-col md:flex-row gap-6" style={{ background: `linear-gradient(135deg, ${t.color}1F, transparent 70%)` }}>
              <IconTile icon={t.icon} color={t.color} size={64} />
              <div className="flex-1 min-w-0 flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2"><Pill tone="primary"><Icon name="play_circle" className="text-[14px]" /> Online</Pill>{isAgent && <OnlineStatusPill e={e} />}</div>
                <h2 className="font-display text-headline-lg">{t.title}</h2>
                <p className="font-body text-body-md text-on-surface-subtle max-w-3xl">{t.description}</p>
                <div className="flex flex-wrap gap-x-5 gap-y-2 font-label text-label-lg text-on-surface-muted">
                  <span className="inline-flex items-center gap-1"><Icon name="schedule" className="text-[18px]" />{durationLabel(t.durationMin)}</span>
                  <span className="inline-flex items-center gap-1"><Icon name="list" className="text-[18px]" />{t.chapters.length} bölüm</span>
                  {t.exam && <span className="inline-flex items-center gap-1"><Icon name="quiz" className="text-[18px]" />Sınav • geçme %{t.exam.passScore}</span>}
                  <span className="inline-flex items-center gap-1 text-on-amber-container"><Icon name="bolt" className="text-[18px]" />{t.xp} XP</span>
                </div>
                <div className="flex flex-wrap gap-1.5">{t.competencyIds.map((c) => <CompetencyChip key={c} id={c} />)}</div>
              </div>
              <div className="flex md:flex-col items-end gap-3 shrink-0">
                {isAgent && !started && <Button className="py-2.5 px-5" onClick={() => startOnline(t.id)}><Icon name="play_arrow" className="text-[20px]" /> Eğitimi başlat</Button>}
                {can("act.assign") && <Button variant="secondary" onClick={() => setAssigning(true)}><Icon name="person_add" className="text-[18px]" /> Ata</Button>}
              </div>
            </div>
            {isAgent && started && (
              <div className="px-6 py-3 border-t border-outline-variant flex items-center gap-3">
                <span className="font-label text-label-sm text-on-surface-muted">İlerleme</span>
                <Bar value={progress} color={t.color} />
                <span className="font-mono text-mono-sm tabular-nums">%{progress}</span>
              </div>
            )}
          </Card>

          {isAgent && e?.status === "completed" && (
            <Card className="p-5 flex flex-wrap items-center gap-4 bg-success-container border-success/30">
              <Icon name="emoji_events" filled className="text-[40px] text-success" />
              <div className="flex-1">
                <p className="font-display text-headline-md text-on-success-container">Tamamlandı!</p>
                <p className="font-body text-body-md text-on-success-container">+{t.xp} XP kazandın{e.examScore != null ? ` • Sınav %${e.examScore}` : ""}. Yetkinliklerine eklendi:</p>
              </div>
              <div className="flex flex-wrap gap-1.5">{t.competencyIds.map((c) => <CompetencyChip key={c} id={c} />)}</div>
            </Card>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 flex flex-col gap-6">
              <MockPlayer key={`${viewRole}-${current.id}`} kind={current.kind} title={current.title}
                done={isAgent && e?.doneChapterIds.includes(current.id)} disabled={isAgent && !started}
                onDone={isAgent && started ? () => completeChapter(t.id, current.id) : undefined} />

              {t.exam && (
                <Card className="p-6 flex flex-col gap-5">
                  <SectionHead icon="quiz" title="Eğitim sonu sınavı" color="#2563EB" right={<Pill tone="neutral">Geçme notu %{t.exam.passScore}</Pill>} />
                  {isAgent ? (
                    e?.status === "completed" ? <p className="font-body text-body-md">Sınavı <b className="text-success">%{e.examScore}</b> ile geçtin. Sonuç kaydedildi.</p>
                      : !allChapters ? <p className="font-body text-body-md text-on-surface-muted inline-flex items-center gap-2"><Icon name="lock" className="text-[18px]" /> Tüm bölümleri tamamlayınca sınav açılır.</p>
                      : (
                        <>
                          {lastResult && !lastResult.passed && <div className="p-3 rounded-md bg-error-container text-on-error-container font-label text-label-lg">Sonuç: %{lastResult.score} • Geçme notunun altında. Tekrar deneyebilirsin.</div>}
                          <Quiz key={e?.examAttempts} questions={t.exam.questions} submitLabel="Sınavı bitir" onSubmit={(a) => setLastResult(submitExam(t.id, a))} />
                        </>
                      )
                  ) : <Quiz questions={t.exam.questions} readOnly />}
                </Card>
              )}
            </div>

            <div className="lg:col-span-4 flex flex-col gap-6">
              <Card className="p-5 flex flex-col gap-3">
                <SectionHead icon="list" title="Bölümler" />
                <ol className="flex flex-col gap-1">
                  {t.chapters.map((c, i) => {
                    const done = isAgent && e?.doneChapterIds.includes(c.id);
                    const sel = c.id === current.id;
                    return (
                      <li key={c.id}>
                        <button type="button" onClick={() => setActive(c.id)} className={cx("w-full flex items-center gap-3 p-2.5 rounded-md text-left", sel ? "bg-primary-container/60" : "hover:bg-surface-subtle")}>
                          <span className={cx("w-8 h-8 rounded-full flex items-center justify-center shrink-0 font-label text-label-lg", done ? "bg-success text-white" : "bg-surface-muted text-on-surface-muted")}>
                            {done ? <Icon name="check" className="text-[18px]" /> : i + 1}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="font-label text-label-lg truncate">{c.title}</p>
                            <p className="font-label text-label-sm text-on-surface-muted inline-flex items-center gap-1"><Icon name={KIND_ICON[c.kind]} className="text-[14px]" />{c.minutes} dk</p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                  {t.exam && (
                    <li className="flex items-center gap-3 p-2.5">
                      <span className={cx("w-8 h-8 rounded-full flex items-center justify-center", e?.status === "completed" ? "bg-success text-white" : "bg-surface-muted text-on-surface-muted")}><Icon name="quiz" className="text-[18px]" /></span>
                      <span className="font-label text-label-lg">Sınav</span>
                    </li>
                  )}
                </ol>
              </Card>

              {!isAgent && can("view.progress") && (
                <Card className="p-5 flex flex-col gap-3">
                  <SectionHead icon="monitoring" title="Katılımcılar" right={<Pill tone="neutral">{participants.length}</Pill>} />
                  {participants.map((p) => (
                    <div key={p.agentId} className="flex flex-col gap-1.5 py-2 border-b border-outline-variant last:border-0">
                      <div className="flex items-center justify-between gap-2">
                        <PersonLine id={p.agentId} sub={`${teamName(person(p.agentId)?.teamId)}${p.lastActivityIso ? ` • ${relDay(p.lastActivityIso)}` : ""}`} />
                        {p.examScore != null ? <span className={cx("font-mono text-mono-sm", p.examScore >= (t.exam?.passScore ?? 0) ? "text-success" : "text-error")}>%{p.examScore}</span> : <OnlineStatusPill e={p} />}
                      </div>
                      <Bar value={onlineProgress(p)} color={t.color} thin />
                    </div>
                  ))}
                  {participants.length === 0 && <p className="font-body text-body-sm text-on-surface-muted">Henüz katılımcı yok.</p>}
                </Card>
              )}
            </div>
          </div>
        </div>
      )}
      <AssignDrawer open={assigning} title={t.title} disabledIds={enrollments.filter((x) => x.trainingId === id && x.assigned).map((x) => x.agentId)} onClose={() => setAssigning(false)} onConfirm={(ids, due) => assign("online", t.id, ids, due)} />
    </Shell>
  );
}
