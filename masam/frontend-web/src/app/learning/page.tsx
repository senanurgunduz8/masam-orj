"use client";

import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Button, Card, Empty, ErrorBox, Icon, Loading, Pill, SectionTitle } from "@/components/ui";
import { dateTime, dayLabel } from "@/lib/format";
import { useApi, useSession } from "@/lib/session";
import type { Training, UserTraining } from "@/lib/types";

export default function LearningPage() {
  const { user } = useSession();
  const mine = useApi<UserTraining[]>(user?.role === "Agent" ? "trainings/me" : null);
  const catalog = useApi<Training[]>("trainings/catalog");
  if (!user) return null;
  const open = (mine.data ?? []).filter((t) => t.status === "Assigned");
  const done = (mine.data ?? []).filter((t) => t.status === "Completed");

  return (
    <Shell title="Mikro-Öğrenme Stüdyosu" badge={<Pill tone="amber">2–4 dk kartlar • 3 soruluk pekiştirme</Pill>}>
      {mine.error && <ErrorBox message={mine.error} />}
      {user.role === "Agent" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          <Card className="lg:col-span-8 p-card-pad flex flex-col gap-gutter-md">
            <SectionTitle icon="play_lesson" title="Bana Atananlar" right={<Pill tone="warning">{open.length} açık</Pill>} />
            {mine.loading && <Loading />}
            {!mine.loading && open.length === 0 && <Empty icon="celebration" text="Tüm eğitimlerini tamamladın!" />}
            {open.map((t) => {
              const overdue = new Date(t.dueAtUtc) < new Date();
              return (
                <div key={t.id} className="p-gutter-md rounded border border-outline-variant flex flex-wrap items-center gap-gutter-md">
                  <div className="w-11 h-11 rounded bg-primary-container text-primary flex items-center justify-center"><Icon name="school" className="text-[22px]" /></div>
                  <div className="flex-1 min-w-[200px]">
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <p className="font-label text-label-lg">{t.training.title}</p>
                      {t.source === "AI" && <Pill tone="primary"><Icon name="auto_awesome" className="text-[12px]" /> AI önerisi</Pill>}
                    </div>
                    <p className="font-body text-body-sm text-on-surface-muted">{t.training.competencyLabel} • {t.training.durationMinutes} dk • {t.assignedByName ?? "Sistem"}</p>
                    {t.note && <p className="font-body text-body-sm text-on-surface-subtle mt-0.5">“{t.note}”</p>}
                    <p className="font-mono text-mono-sm mt-1 text-on-surface-muted">
                      <span className={overdue ? "text-error" : ""}>Son tarih: {dayLabel(t.dueAtUtc)}</span>
                      {" • "}{t.slotStatus === "Scheduled" && t.slotStartUtc ? `Off-phone slot: ${dateTime(t.slotStartUtc)}` : "Slot planlaması bekleniyor"}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Pill tone="amber">+{t.training.xpReward} XP • +{t.training.coinReward} 🪙</Pill>
                    <Link href={`/learning/${t.id}`}><Button><Icon name="play_arrow" className="text-[18px]" /> Başla</Button></Link>
                  </div>
                </div>
              );
            })}
          </Card>
          <Card className="lg:col-span-4 p-card-pad flex flex-col gap-gutter-md">
            <SectionTitle icon="workspace_premium" title="Tamamlananlar" />
            {done.length === 0 && <Empty text="Henüz tamamlanan yok." />}
            {done.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-2 p-gutter-sm rounded bg-surface-subtle border border-outline-variant">
                <div className="min-w-0">
                  <p className="font-label text-label-lg truncate">{t.training.title}</p>
                  <p className="font-mono text-mono-sm text-on-surface-muted">{t.completedAtUtc && dayLabel(t.completedAtUtc)}</p>
                </div>
                <Pill tone="success">{t.quizScore}%</Pill>
              </div>
            ))}
          </Card>
        </div>
      )}

      <Card className="p-card-pad flex flex-col gap-gutter-md">
        <SectionTitle icon="menu_book" title="Eğitim Kataloğu" right={user.role !== "Agent" ? <span className="font-label text-label-sm text-on-surface-muted">Atama için Takım & GM Analitiği → “Ata”</span> : undefined} />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-gutter-md">
          {(catalog.data ?? []).map((t) => (
            <div key={t.id} className="p-gutter-md rounded border border-outline-variant flex flex-col gap-gutter-xs">
              <Pill tone="neutral">{t.competencyLabel}</Pill>
              <p className="font-label text-label-lg mt-1">{t.title}</p>
              <p className="font-body text-body-sm text-on-surface-muted flex-1">{t.description}</p>
              <p className="font-mono text-mono-sm text-on-surface-muted">{t.durationMinutes} dk • +{t.xpReward} XP</p>
            </div>
          ))}
        </div>
      </Card>
    </Shell>
  );
}
