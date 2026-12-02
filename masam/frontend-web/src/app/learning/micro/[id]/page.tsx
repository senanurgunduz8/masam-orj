"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { Button, Card, Icon, Pill, cx } from "@/components/ui";
import { BackLink, CompetencyChip, IconTile, MICRO_STATUS, MockPlayer, NoAccess, PersonLine, Quiz, RoleSwitcher, SectionHead, relDay } from "@/components/training/common";
import { useTraining } from "@/lib/training-store";

const STEPS = [
  { icon: "play_circle", label: "İçerik" },
  { icon: "help", label: "Sorular" },
  { icon: "emoji_events", label: "Sonuç" },
];

export default function MicroDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { micro, can, viewRole, inScope, person, access, startMicro, submitMicro, closeTask } = useTraining();
  const m = micro.find((x) => x.id === id);
  const isAgent = viewRole === "Agent";
  const finished = m?.status === "completed" || m?.status === "closed";
  const [step, setStep] = useState(finished ? 2 : 0);
  const [watched, setWatched] = useState(finished);
  useEffect(() => { setStep(finished ? 2 : 0); setWatched(!!finished); }, [viewRole, id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!m) return <Shell title="Eğitim" badge={<RoleSwitcher />}><BackLink /><NoAccess text="Kayıt bulunamadı." /></Shell>;
  if (!can("view.content")) return <Shell title="Eğitim" badge={<RoleSwitcher />}><BackLink /><NoAccess /></Shell>;
  if (!inScope(m.agentId)) return <Shell title="Eğitim" badge={<RoleSwitcher />}><BackLink href="/learning?tab=micro" /><NoAccess text="Bu kayıt senin kapsamında değil." /></Shell>;

  const passed = (m.score ?? 0) >= m.passScore;
  const status = MICRO_STATUS[m.status];
  const name = person(m.agentId)?.name ?? "";
  const kindLabel = m.contentKind === "video" ? "İzle" : m.contentKind === "ses" ? "Dinle" : "Oku";

  return (
    <Shell title="Eğitim" badge={<RoleSwitcher />}>
      <BackLink href="/learning?tab=micro" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 flex flex-col gap-6">
          <Card className="p-6 flex items-start gap-4">
            <IconTile icon="bolt" color="#7C3AED" size={56} />
            <div className="flex-1 min-w-0 flex flex-col gap-2">
              <div className="flex flex-wrap gap-2"><Pill tone="primary">{isAgent ? "Mikro öğrenme" : `${access.microLabel === "Görevler" ? "Görev" : "Mikro öğrenme"}`}</Pill><Pill tone={status.tone}>{status.label}</Pill></div>
              <h2 className="font-display text-headline-lg">{m.title}</h2>
              <p className="font-body text-body-md text-on-surface-muted inline-flex items-center gap-1.5"><Icon name="flag" className="text-[18px]" />{m.reason || m.topic}</p>
              <div className="flex flex-wrap gap-1.5">{m.competencyIds.map((c) => <CompetencyChip key={c} id={c} />)}<Pill tone="amber"><Icon name="bolt" className="text-[12px]" />{m.xp} XP</Pill></div>
            </div>
          </Card>

          {isAgent ? (
            <>
              <ol className="grid grid-cols-3 gap-2" aria-label="Adımlar">
                {STEPS.map((s, i) => (
                  <li key={s.label} className={cx("flex items-center gap-2 p-3 rounded-md border", i === step ? "border-primary bg-primary-container/50" : i < step ? "border-success/40 bg-success-container" : "border-outline-variant")}>
                    <span className={cx("w-8 h-8 rounded-full flex items-center justify-center", i < step ? "bg-success text-white" : i === step ? "bg-primary text-on-primary" : "bg-surface-muted text-on-surface-muted")}>
                      <Icon name={i < step ? "check" : s.icon} className="text-[18px]" />
                    </span>
                    <span className="font-label text-label-lg">{i === 0 ? `${kindLabel}` : s.label}</span>
                  </li>
                ))}
              </ol>

              {step === 0 && (
                <Card className="p-6 flex flex-col gap-5">
                  <MockPlayer kind={m.contentKind} title={m.title} text={m.content} done={watched}
                    onDone={() => { setWatched(true); startMicro(m.id); }} />
                  {m.contentKind !== "metin" && <p className="font-body text-body-md text-on-surface-subtle">{m.content}</p>}
                  <div className="flex justify-end"><Button disabled={!watched} onClick={() => setStep(1)}>Sorulara geç <Icon name="arrow_forward" className="text-[18px]" /></Button></div>
                </Card>
              )}

              {step === 1 && (
                <Card className="p-6 flex flex-col gap-5">
                  <SectionHead icon="help" title={`${m.questions.length} soru`} color="#7C3AED" />
                  <Quiz questions={m.questions} submitLabel="Cevapları gönder" onSubmit={(a) => { submitMicro(m.id, a); setStep(2); }} />
                </Card>
              )}

              {step === 2 && (
                <Card className={cx("p-8 flex flex-col items-center gap-3 text-center", passed ? "bg-success-container" : "bg-warning-container")}>
                  <Icon name={passed ? "emoji_events" : "replay"} filled className={cx("text-[56px]", passed ? "text-success" : "text-warning")} />
                  <p className="font-display text-display-md tabular-nums">%{m.score}</p>
                  <p className="font-title text-title-md">{passed ? `Tebrikler! +${m.xp} XP kazandın.` : "Geçme notunun altında kaldın."}</p>
                  <p className="font-body text-body-md text-on-surface-subtle max-w-md">Sonucun Kalite ekibine iletildi{m.status === "closed" ? " ve konu kapatıldı" : ""}.</p>
                </Card>
              )}
            </>
          ) : (
            <>
              <Card className={cx("p-5 flex items-start gap-4", finished ? (passed ? "bg-success-container border-success/30" : "bg-warning-container") : "")}>
                <Icon name={finished ? "assignment_turned_in" : "hourglass_top"} filled className={cx("text-[32px]", finished ? (passed ? "text-success" : "text-warning") : "text-on-surface-muted")} />
                <div className="flex-1">
                  <p className="font-title text-title-md">
                    {finished
                      ? <>{name} “{m.topic}” konusundaki mikro öğrenmeyi tamamladı, test başarısı <b>%{m.score}</b>.</>
                      : <>{name} henüz tamamlamadı • son tarih {relDay(m.dueIso)}.</>}
                  </p>
                  {m.closedIso && <p className="font-body text-body-sm text-on-surface-muted mt-1">Kapatıldı • {relDay(m.closedIso)}</p>}
                </div>
                {can("act.closeTask") && m.status === "completed" && <Button onClick={() => closeTask(m.id)}><Icon name="task_alt" className="text-[18px]" /> Kapatıldı olarak işaretle</Button>}
              </Card>
              <Card className="p-6 flex flex-col gap-5">
                <SectionHead icon="play_circle" title="İçerik" color="#7C3AED" />
                <MockPlayer kind={m.contentKind} title={m.title} text={m.content} />
                <SectionHead icon="help" title="Sorular ve doğru cevaplar" color="#7C3AED" />
                <Quiz questions={m.questions} readOnly />
              </Card>
            </>
          )}
        </div>

        <div className="lg:col-span-4 flex flex-col gap-6">
          <Card className="p-5 flex flex-col gap-4">
            <SectionHead icon="info" title="Detay" color="#475569" />
            {!isAgent && <PersonLine id={m.agentId} sub="Müşteri temsilcisi" />}
            <dl className="grid grid-cols-2 gap-3">
              {[
                ["Atayan", person(m.assignedById)?.name],
                ["Atandı", relDay(m.assignedIso)],
                ["Son tarih", relDay(m.dueIso)],
                ["Süre", `${m.durationMin} dk`],
                ["Geçme notu", `%${m.passScore}`],
                ["Sonuç", m.score != null ? `%${m.score}` : "—"],
              ].map(([k, v]) => <div key={k}><dt className="font-label text-label-sm text-on-surface-muted">{k}</dt><dd className="font-label text-label-lg">{v}</dd></div>)}
            </dl>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
