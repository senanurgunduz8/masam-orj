"use client";

import { useParams } from "next/navigation";
import { useRef, useState } from "react";
import { Shell } from "@/components/Shell";
import { Button, Card, Field, Icon, Pill, inputCls, cx } from "@/components/ui";
import { BackLink, CompetencyChip, EmptyState, IconTile, NoAccess, PersonLine, RoleSwitcher, Tabs, durationLabel, fmtDay, fmtRange, isToday, minutesBetween, relDay } from "@/components/training/common";
import { CommentsSection, DateBlock, FeedbackForm, FeedbackList, QASection } from "@/components/training/panels";
import { ymd } from "@/lib/mock/training";
import { useTraining } from "@/lib/training-store";
import { useSession } from "@/lib/session";

type Tab = "docs" | "homework" | "qa" | "comments" | "feedback" | "people";
const DOC_ICON: Record<string, string> = { pdf: "picture_as_pdf", pptx: "slideshow", xlsx: "table_chart", docx: "description" };

/** Mock indirme: dokümanın yerine kısa bir yer tutucu dosya indirilir. */
function download(name: string) {
  const blob = new Blob([`Masam • ${name}\n\nBu bir örnek (mock) dokümandır; gerçek dosya eğitim yönetim sisteminden gelecektir.`], { type: "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.txt`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function ClassroomDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useSession();
  const { classroom, can, viewRole, actorId, person, inScope, qa, comments, feedback, submitHomework, uploadDocument, setHomework, teamName } = useTraining();
  const c = classroom.find((x) => x.id === id);
  const [tab, setTab] = useState<Tab>("docs");
  const [hwText, setHwText] = useState("");
  const [hwForm, setHwForm] = useState({ title: "", description: "", due: ymd(3) });
  const fileRef = useRef<HTMLInputElement>(null);

  if (!c) return <Shell title="Eğitim" badge={<RoleSwitcher />}><BackLink /><NoAccess text="Eğitim bulunamadı." /></Shell>;
  const isAgent = viewRole === "Agent";
  const visibleParticipants = c.participantIds.filter((p) => inScope(p));
  if ((isAgent && !c.participantIds.includes(actorId)) || (viewRole === "TeamLeader" && !visibleParticipants.length)) {
    return <Shell title="Eğitim" badge={<RoleSwitcher />}><BackLink href="/learning?tab=classroom" /><NoAccess text="Bu eğitim senin kapsamında değil." /></Shell>;
  }

  const content = can("view.content");
  const today = isToday(c.startIso);
  const started = new Date(c.startIso) <= new Date();
  const mySub = c.submissions[actorId];
  const tabs = [
    content && { key: "docs" as const, label: "Dokümanlar", icon: "folder", count: c.documents.length },
    content && { key: "homework" as const, label: "Ödev", icon: "assignment" },
    can("view.interactions") && { key: "qa" as const, label: "Soru-cevap", icon: "help", count: qa.filter((q) => q.sessionId === id).length },
    can("view.interactions") && { key: "comments" as const, label: "Yorumlar", icon: "chat", count: comments.filter((q) => q.sessionId === id).length },
    (can("act.feedback") || can("view.interactions")) && { key: "feedback" as const, label: "Değerlendirme", icon: "reviews", count: isAgent ? undefined : feedback.filter((f) => f.sessionId === id).length },
    !isAgent && { key: "people" as const, label: "Katılımcılar", icon: "group", count: visibleParticipants.length },
  ].filter(Boolean) as { key: Tab; label: string; icon: string; count?: number }[];
  const activeTab = tabs.some((t) => t.key === tab) ? tab : tabs[0]?.key;

  return (
    <Shell title="Eğitim" badge={<RoleSwitcher />}>
      <BackLink href="/learning?tab=classroom" />
      <div className="flex flex-col gap-6">
        {isAgent && today && (
          <div className="rounded-lg p-4 flex items-center gap-3 bg-amber text-white">
            <Icon name="co_present" filled className="text-[24px]" />
            <span className="font-label text-label-lg">Bugün {fmtRange(c.startIso, c.endIso)}, {c.room} — eğitimdesin</span>
          </div>
        )}
        <Card className="p-6 flex flex-col md:flex-row gap-6">
          <DateBlock iso={c.startIso} highlight={today} />
          <div className="flex-1 min-w-0 flex flex-col gap-3">
            <div className="flex flex-wrap gap-2"><Pill tone="amber"><Icon name="groups" className="text-[14px]" /> Sınıf içi</Pill>{!started && <Pill tone="primary">{relDay(c.startIso)}</Pill>}</div>
            <h2 className="font-display text-headline-lg">{c.title}</h2>
            {content && <p className="font-body text-body-md text-on-surface-subtle max-w-3xl">{c.description}</p>}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { icon: "calendar_today", label: "Tarih", value: fmtDay(c.startIso) },
                { icon: "schedule", label: "Saat", value: `${fmtRange(c.startIso, c.endIso)} • ${durationLabel(minutesBetween(c.startIso, c.endIso))}` },
                { icon: "location_on", label: "Yer", value: c.room },
                { icon: "person", label: "Eğitmen", value: person(c.trainerId)?.name },
              ].map((x) => (
                <div key={x.label} className="flex items-start gap-2 p-3 rounded-md bg-surface-subtle">
                  <Icon name={x.icon} className="text-[20px] text-primary mt-0.5" />
                  <div className="min-w-0"><p className="font-label text-label-sm text-on-surface-muted">{x.label}</p><p className="font-label text-label-lg">{x.value}</p></div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5 items-center">{c.competencyIds.map((x) => <CompetencyChip key={x} id={x} />)}{content && <Pill tone="amber"><Icon name="bolt" className="text-[12px]" />{c.xp} XP</Pill>}</div>
          </div>
        </Card>

        {!content && (
          <Card className="p-5 flex flex-col gap-3">
            <p className="font-label text-label-lg inline-flex items-center gap-2"><Icon name="lock" className="text-[18px]" /> İçerik gizli • Katılımcılar</p>
            <div className="flex flex-wrap gap-2">{c.participantIds.map((p) => <span key={p} className="px-2 py-1 rounded-full border border-outline-variant"><PersonLine id={p} size={22} /></span>)}</div>
          </Card>
        )}

        {tabs.length > 0 && <Tabs value={activeTab} onChange={setTab} items={tabs} />}

        {activeTab === "docs" && (
          <Card className="p-5 flex flex-col gap-3">
            {can("act.uploadMaterial") && (
              <div className="flex justify-end">
                <input ref={fileRef} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadDocument(c.id, f.name); e.target.value = ""; }} />
                <Button onClick={() => fileRef.current?.click()}><Icon name="upload" className="text-[18px]" /> Doküman yükle</Button>
              </div>
            )}
            {c.documents.length === 0 && <EmptyState icon="folder_open" text="Henüz doküman yüklenmedi." />}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {c.documents.map((d) => (
                <div key={d.id} className="flex items-center gap-3 p-3 rounded-md border border-outline-variant">
                  <IconTile icon={DOC_ICON[d.kind] ?? "description"} color={d.kind === "pdf" ? "#B91C1C" : d.kind === "xlsx" ? "#047857" : "#2563EB"} size={44} />
                  <div className="flex-1 min-w-0"><p className="font-label text-label-lg truncate">{d.name}</p><p className="font-label text-label-sm text-on-surface-muted">{d.sizeKb >= 1000 ? `${(d.sizeKb / 1000).toFixed(1)} MB` : `${d.sizeKb} KB`} • {relDay(d.uploadedIso)}</p></div>
                  <Button variant="secondary" onClick={() => toast("Önizleme", `${d.name} (mock önizleme)`)} aria-label="Görüntüle"><Icon name="visibility" className="text-[18px]" /></Button>
                  <Button variant="secondary" onClick={() => download(d.name)} aria-label="İndir"><Icon name="download" className="text-[18px]" /></Button>
                </div>
              ))}
            </div>
          </Card>
        )}

        {activeTab === "homework" && (
          <Card className="p-5 flex flex-col gap-4">
            {c.homework ? (
              <div className="flex items-start gap-3 p-4 rounded-md bg-surface-subtle">
                <Icon name="assignment" className="text-[24px] text-primary" />
                <div className="flex-1"><p className="font-title text-title-md">{c.homework.title}</p><p className="font-body text-body-md text-on-surface-subtle mt-1">{c.homework.description}</p></div>
                <Pill tone={new Date(c.homework.dueIso) < new Date() ? "error" : "warning"}>Son: {fmtDay(c.homework.dueIso)}</Pill>
              </div>
            ) : <EmptyState icon="assignment" text="Bu eğitim için ödev yok." />}

            {isAgent && c.homework && (mySub
              ? <div className="p-4 rounded-md bg-success-container text-on-success-container flex flex-col gap-1"><span className="font-label text-label-lg inline-flex items-center gap-1"><Icon name="task_alt" className="text-[18px]" /> Gönderildi • {relDay(mySub.at)}</span><p className="font-body text-body-md">{mySub.text}</p></div>
              : <div className="flex flex-col gap-2"><textarea className={inputCls} rows={5} value={hwText} onChange={(e) => setHwText(e.target.value)} placeholder="Cevabını yaz…" /><div className="flex justify-end"><Button disabled={!hwText.trim()} onClick={() => submitHomework(c.id, hwText.trim())}><Icon name="send" className="text-[16px]" /> Ödevi gönder</Button></div></div>)}

            {can("act.uploadMaterial") && (
              <details className="rounded-md border border-outline-variant p-4" open={!c.homework}>
                <summary className="font-label text-label-lg cursor-pointer">{c.homework ? "Ödevi güncelle" : "Ödev yükle"}</summary>
                <div className="flex flex-col gap-3 mt-3">
                  <Field label="Başlık"><input className={inputCls} value={hwForm.title} onChange={(e) => setHwForm((f) => ({ ...f, title: e.target.value }))} /></Field>
                  <Field label="Açıklama"><textarea className={inputCls} rows={3} value={hwForm.description} onChange={(e) => setHwForm((f) => ({ ...f, description: e.target.value }))} /></Field>
                  <Field label="Son tarih"><input type="date" className={inputCls} value={hwForm.due} onChange={(e) => setHwForm((f) => ({ ...f, due: e.target.value }))} /></Field>
                  <div className="flex justify-end"><Button disabled={!hwForm.title.trim()} onClick={() => setHomework(c.id, { title: hwForm.title.trim(), description: hwForm.description.trim(), dueIso: new Date(`${hwForm.due}T18:00:00`).toISOString() })}><Icon name="publish" className="text-[16px]" /> Yayınla</Button></div>
                </div>
              </details>
            )}

            {!isAgent && c.homework && (
              <div className="flex flex-col gap-2">
                <p className="font-label text-label-lg">Teslimler ({visibleParticipants.filter((p) => c.submissions[p]).length}/{visibleParticipants.length})</p>
                {visibleParticipants.map((p) => {
                  const s = c.submissions[p];
                  return (
                    <div key={p} className="flex items-start gap-3 p-3 rounded-md border border-outline-variant">
                      <div className="w-48 shrink-0"><PersonLine id={p} /></div>
                      {s ? <p className="font-body text-body-sm flex-1">{s.text}</p> : <p className="font-body text-body-sm text-on-surface-muted flex-1">Teslim edilmedi</p>}
                      <Pill tone={s ? "success" : "neutral"}>{s ? relDay(s.at) : "—"}</Pill>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        )}

        {activeTab === "qa" && <Card className="p-5"><QASection sessionId={c.id} /></Card>}
        {activeTab === "comments" && <Card className="p-5"><CommentsSection sessionId={c.id} /></Card>}
        {activeTab === "feedback" && (
          <Card className="p-5">
            {isAgent ? (started ? <FeedbackForm sessionId={c.id} /> : <EmptyState icon="schedule" text="Değerlendirme eğitim başladıktan sonra açılır." />) : <FeedbackList sessionId={c.id} />}
          </Card>
        )}
        {activeTab === "people" && (
          <Card className="p-5 grid grid-cols-1 md:grid-cols-2 gap-3">
            {visibleParticipants.map((p) => {
              const att = c.attendance[p];
              return (
                <div key={p} className="flex items-center justify-between gap-3 p-3 rounded-md border border-outline-variant">
                  <PersonLine id={p} sub={teamName(person(p)?.teamId)} />
                  <div className="flex items-center gap-2">
                    {c.homework && <span title="Ödev"><Icon name="assignment_turned_in" className={cx("text-[18px]", c.submissions[p] ? "text-success" : "text-outline")} /></span>}
                    {att ? <Pill tone={att === "present" ? "success" : "error"}>{att === "present" ? "Katıldı" : "Katılmadı"}</Pill> : <Pill tone="neutral">{started ? "Yoklama yok" : "Planlandı"}</Pill>}
                  </div>
                </div>
              );
            })}
          </Card>
        )}
      </div>
    </Shell>
  );
}
