"use client";

import Link from "next/link";
import { use, useState } from "react";
import { Shell } from "@/components/Shell";
import { Bar, Button, Card, ErrorBox, Icon, Loading, Pill, cx } from "@/components/ui";
import { post } from "@/lib/api";
import { useApi, useSession } from "@/lib/session";
import type { CompleteResult, TrainingPlayer } from "@/lib/types";

const KIND_ICON: Record<string, string> = { text: "article", tip: "tips_and_updates", example: "record_voice_over" };

export default function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { user, toast, refreshUser } = useSession();
  const { data, error } = useApi<TrainingPlayer>(`trainings/${id}`);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<CompleteResult | null>(null);
  const [busy, setBusy] = useState(false);

  if (error) return <Shell title="Mikro-Öğrenme"><ErrorBox message={error} /></Shell>;
  if (!data) return <Shell title="Mikro-Öğrenme"><Loading /></Shell>;

  const cards = data.cards;
  const total = cards.length + 1;
  const inQuiz = step >= cards.length;
  const completed = data.assignment.status === "Completed";
  const mine = user?.role === "Agent";

  const submit = async () => {
    setBusy(true);
    try {
      const r = await post<CompleteResult>(`trainings/${id}/complete`, { answers });
      setResult(r);
      if (r.passed) { toast("Eğitim tamamlandı! 🎉", `+${r.xpAwarded} XP • +${r.coinsAwarded} coin`, "success"); refreshUser(); }
      else toast("Biraz daha çalışalım", `Skor %${r.score} — geçme notu %67`, "info");
    } catch (e) { toast("Hata", e instanceof Error ? e.message : undefined, "error"); }
    finally { setBusy(false); }
  };

  return (
    <Shell title={data.assignment.training.title} badge={<Pill tone="amber">{data.assignment.training.durationMinutes} dk • +{data.assignment.training.xpReward} XP</Pill>}>
      <div className="max-w-2xl w-full mx-auto flex flex-col gap-gutter-lg">
        <div className="flex items-center gap-gutter-md">
          <Link href="/learning" className="text-on-surface-muted hover:text-on-surface"><Icon name="arrow_back" /></Link>
          <div className="flex-1"><Bar value={((Math.min(step, total - 1) + (result ? 1 : 0)) / total) * 100} tone="amber" /></div>
          <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">{Math.min(step + 1, total)}/{total}</span>
        </div>

        {!inQuiz && (
          <Card className="p-8 flex flex-col gap-gutter-lg min-h-[280px]">
            <div className="flex items-center gap-gutter-sm text-primary">
              <Icon name={KIND_ICON[cards[step].kind] ?? "article"} className="text-[24px]" />
              <span className="font-label text-label-sm uppercase">{cards[step].kind === "tip" ? "İpucu" : cards[step].kind === "example" ? "Örnek kesit" : "Kavram"}</span>
            </div>
            <h2 className="font-display text-headline-lg">{cards[step].title}</h2>
            <p className="font-body text-body-md text-on-surface-subtle leading-relaxed">{cards[step].body}</p>
            <div className="flex justify-between mt-auto">
              <Button variant="secondary" disabled={step === 0} onClick={() => setStep(step - 1)}>Geri</Button>
              <Button onClick={() => setStep(step + 1)}>{step === cards.length - 1 ? "Teste geç" : "İleri"}</Button>
            </div>
          </Card>
        )}

        {inQuiz && (
          <Card className="p-8 flex flex-col gap-gutter-lg">
            <h2 className="font-display text-headline-lg">Pekiştirme Testi</h2>
            {completed && !result && <p className="font-body text-body-md text-success">Bu eğitimi %{data.assignment.quizScore} ile tamamladın.</p>}
            {data.quiz.map((q) => {
              const fb = result?.feedback[q.index];
              return (
                <fieldset key={q.index} className="flex flex-col gap-gutter-sm">
                  <legend className="font-label text-label-lg mb-2">{q.index + 1}. {q.question}</legend>
                  {q.options.map((o, oi) => {
                    const chosen = answers[q.index] === oi;
                    const isAnswer = fb && fb.answerIndex === oi;
                    return (
                      <button key={oi} type="button" disabled={!!result || completed || !mine}
                        onClick={() => { const a = [...answers]; a[q.index] = oi; setAnswers(a); }}
                        className={cx("text-left px-3 py-2 rounded border font-body text-body-md transition-colors",
                          isAnswer ? "border-success bg-success-container" : fb && chosen ? "border-error bg-error-container" : chosen ? "border-primary bg-primary-container" : "border-outline-variant hover:bg-surface-subtle")}>
                        {o}
                      </button>
                    );
                  })}
                  {fb?.explanation && <p className="font-body text-body-sm text-on-surface-muted">{fb.correct ? "✅" : "💡"} {fb.explanation}</p>}
                </fieldset>
              );
            })}
            {result ? (
              <div className={cx("p-gutter-lg rounded border flex items-center justify-between", result.passed ? "border-success bg-success-container" : "border-amber bg-amber-container")}>
                <div>
                  <p className="font-headline text-headline-md">{result.passed ? "Tebrikler! 🎉" : "Bir kez daha dene"}</p>
                  <p className="font-body text-body-sm">{result.correct}/{result.total} doğru • %{result.score}{result.passed ? ` • +${result.xpAwarded} XP, +${result.coinsAwarded} coin` : ""}</p>
                </div>
                {result.passed ? <Link href="/learning"><Button>Eğitimlere dön</Button></Link>
                  : <Button onClick={() => { setResult(null); setAnswers([]); setStep(0); }}>Tekrar başla</Button>}
              </div>
            ) : (
              <div className="flex justify-between">
                <Button variant="secondary" onClick={() => setStep(cards.length - 1)}>Kartlara dön</Button>
                {mine && !completed && <Button disabled={busy || answers.filter((a) => a !== undefined).length < data.quiz.length} onClick={submit}>Testi Gönder</Button>}
              </div>
            )}
          </Card>
        )}
      </div>
    </Shell>
  );
}
