"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { Shell } from "@/components/Shell";
import { Avatar, Bar, Button, Card, Drawer, Empty, ErrorBox, Field, Icon, Loading, Pill, SectionTitle, cx, inputCls } from "@/components/ui";
import { post } from "@/lib/api";
import { dayLabel, num, relative, requestTypeLabel, time } from "@/lib/format";
import { useApi, useSession } from "@/lib/session";
import type { AnnouncementTracking, AudienceOption, Hierarchy, MetricSet, ShiftRequest, Training } from "@/lib/types";

// Targets used for colouring the matrix (mirrors seeded KPI targets).
const T = { fcr: 85, nps: 72, aht: 260, quality: 90 };
const qaTone = (q: number) => (q >= T.quality ? "text-success" : q >= 80 ? "text-warning" : "text-error");

function Metrics({ m, strong }: { m: MetricSet; strong?: boolean }) {
  const cls = strong ? "font-body text-body-md text-on-surface" : "font-body text-body-sm text-on-surface-subtle";
  return (
    <>
      <td className="px-4 py-2.5 text-right tabular-nums"><span className={cx(cls, m.fcr < T.fcr && "text-warning")}>{num(m.fcr, 1)}%</span></td>
      <td className="px-4 py-2.5 text-right tabular-nums"><span className={cls}>{num(m.nps)}</span></td>
      <td className="px-4 py-2.5 text-right tabular-nums"><span className={cx(cls, m.aht > T.aht + 30 && "text-warning")}>{num(m.aht)}s</span></td>
      <td className="px-4 py-2.5 text-right tabular-nums"><span className={cx(strong ? "font-label text-label-lg" : "font-label text-label-sm", qaTone(m.quality))}>{num(m.quality)}/100</span></td>
    </>
  );
}

function AssignDrawer({ target, onClose }: { target: { id: string; name: string }; onClose: () => void }) {
  const { toast } = useSession();
  const catalog = useApi<Training[]>("trainings/catalog");
  const [trainingId, setTrainingId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const assign = async () => {
    setBusy(true);
    try {
      await post("trainings/assign", { userId: target.id, trainingId: trainingId || catalog.data?.[0]?.id, note, dueInDays: 7 });
      toast("Modül atandı", `${target.name} bilgilendirildi; Planlama'ya eğitim slotu ihtiyacı düştü.`, "success");
      onClose();
    } catch (e) { toast("Atanamadı", e instanceof Error ? e.message : undefined, "error"); }
    finally { setBusy(false); }
  };
  return (
    <Drawer open title="Kalite Eğitimi Ata" subtitle={`Hedef: ${target.name}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Vazgeç</Button><Button onClick={assign} disabled={busy}>Modülü Ata</Button></>}>
      <Field label="Mikro-öğrenme modülü">
        <select className={inputCls} value={trainingId} onChange={(e) => setTrainingId(e.target.value)}>
          {(catalog.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.title} ({t.durationMinutes} dk • +{t.xpReward} XP)</option>)}
        </select>
      </Field>
      <Field label="Koçluk notu"><textarea rows={3} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Son kalite denetiminden bağlam ekle…" /></Field>
    </Drawer>
  );
}

function Publisher({ onPublished }: { onPublished: () => void }) {
  const { user, toast } = useSession();
  const audiences = useApi<AudienceOption[]>("kpi/audiences");
  const allowed = user?.role === "HQ" ? ["Campaign", "General", "Shift", "Training"] : user?.role === "Planning" ? ["Shift"] : ["Training"];
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [aud, setAud] = useState(0);
  const [priority, setPriority] = useState<"Critical" | "Standard">("Critical");
  const [category, setCategory] = useState(allowed[0]);
  const catLabel: Record<string, string> = { Campaign: "Kampanya", General: "Genel", Shift: "Vardiya", Training: "Eğitim" };

  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    const a = audiences.data?.[aud];
    try {
      await post("announcements", { title, body, priority, category, audienceTeamId: a?.teamId ?? null, audienceSkillGroup: a?.skillGroup ?? null });
      toast("Yayınlandı", `${a?.agentCount ?? 0} MT'ye anlık bildirim gönderildi.`, "success");
      setTitle(""); setBody(""); onPublished();
    } catch (err) { toast("Yayınlanamadı", err instanceof Error ? err.message : undefined, "error"); }
  };

  return (
    <form onSubmit={publish} className="flex flex-col gap-gutter-md">
      <Field label="Duyuru başlığı"><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="ör. Yılbaşı EFT kesim saatleri" /></Field>
      <Field label="İçerik"><textarea rows={3} className={inputCls} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
        <Field label="Hedef kitle">
          <select className={inputCls} value={aud} onChange={(e) => setAud(Number(e.target.value))}>
            {(audiences.data ?? []).map((a, i) => <option key={i} value={i}>{a.label} ({a.agentCount} MT)</option>)}
          </select>
        </Field>
        <Field label="Öncelik">
          <select className={inputCls} value={priority} onChange={(e) => setPriority(e.target.value as never)}>
            <option value="Critical">Kritik — onay zorunlu</option>
            <option value="Standard">Standart bilgilendirme</option>
          </select>
        </Field>
        <Field label="Kategori">
          <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
            {allowed.map((c) => <option key={c} value={c}>{catLabel[c]}</option>)}
          </select>
        </Field>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={!title.trim()} className="px-4 py-2"><Icon name="publish" className="text-[18px]" /> Sabah Brifingine Yayınla</Button>
      </div>
    </form>
  );
}

export default function TeamPage() {
  const { user, toast } = useSession();
  const [teamId, setTeamId] = useState<string | undefined>();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [assign, setAssign] = useState<{ id: string; name: string } | null>(null);
  const h = useApi<Hierarchy>(`kpi/hierarchy${teamId ? `?teamId=${teamId}` : ""}`, [teamId]);
  const requests = useApi<{ mine: ShiftRequest[]; toApprove: ShiftRequest[] }>("shifts/requests");
  const tracking = useApi<AnnouncementTracking[]>("announcements/tracking");
  if (!user) return null;

  const canPublish = ["HQ", "Planning", "Quality"].includes(user.role);
  const canAssign = ["HQ", "Quality", "TeamLeader"].includes(user.role);
  const swaps = requests.data?.toApprove ?? [];

  const decide = async (r: ShiftRequest, approve: boolean) => {
    try { await post(`shifts/requests/${r.id}/decision`, { approve }); toast(approve ? "Onaylandı" : "Reddedildi", `${user.fullName} tarafından`); requests.reload(); }
    catch (e) { toast("Hata", e instanceof Error ? e.message : undefined, "error"); }
  };

  return (
    <Shell title="Takım & Yönetici Analitiği" badge={<Pill tone="primary">{h.data?.scopeLabel ?? "…"}</Pill>}>
      {h.error && <ErrorBox message={h.error} />}

      {/* 1. Hierarchy breadcrumb filter (role-based data visibility) */}
      {h.data && (
        <Card className="p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
          <nav aria-label="Hiyerarşi" className="flex flex-wrap items-center gap-gutter-sm">
            {h.data.breadcrumb.map((c, i) => {
              const active = c.id === h.data!.selectedTeamId;
              return (
                <Fragment key={c.id}>
                  {i > 0 && <Icon name="chevron_right" className="text-[16px] text-on-surface-muted" />}
                  <button type="button" onClick={() => setTeamId(c.id)}
                    className={cx("inline-flex items-center gap-1 px-2.5 py-1 rounded font-label text-label-lg",
                      active ? "bg-primary-container text-on-primary-container" : "bg-surface-subtle hover:bg-primary-container text-on-surface-subtle")}>
                    {i === 0 && <Icon name="domain" className="text-[16px]" />}<span>{c.name}</span>
                  </button>
                </Fragment>
              );
            })}
          </nav>
          <div className="inline-flex items-center gap-gutter-sm px-3 py-1 rounded-full bg-surface-subtle border border-outline-variant">
            <Icon name="visibility" className="text-[16px] text-primary" />
            <span className="font-label text-label-sm text-on-surface-subtle">Görünürlük: {h.data.scopeLabel} ({h.data.visibleAgentCount} MT)</span>
          </div>
        </Card>
      )}

      {/* 2. Expandable performance matrix + pending swaps */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        <section className="lg:col-span-8 flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md">Genişletilebilir Takım Performans Matrisi</h2>
            <span className="font-label text-label-sm text-on-surface-muted">Son 30 gün • satıra tıkla</span>
          </div>
          <Card className="overflow-hidden">
            {h.loading && <Loading />}
            {h.data && (
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-subtle border-b border-outline-variant">
                  <tr>
                    {["Birim / Temsilci", "FCR", "NPS", "AHT", "Kalite", "Aksiyon"].map((c, i) => (
                      <th key={c} scope="col" className={cx("px-4 py-3 text-on-surface-muted", i > 0 && "text-right")}><span className="font-label text-label-sm uppercase">{c}</span></th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {h.data.units.map((u) => {
                    const isOpen = expanded[u.teamId] ?? (h.data!.units.length === 1);
                    const drill = u.hasChildren;
                    return (
                      <Fragment key={u.teamId}>
                        <tr className={cx("cursor-pointer", isOpen && u.agents.length ? "bg-primary-container/40 hover:bg-primary-container/60" : "hover:bg-surface-subtle")}
                          onClick={() => drill ? setTeamId(u.teamId) : setExpanded({ ...expanded, [u.teamId]: !isOpen })}>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <Icon name={drill ? "subdirectory_arrow_right" : isOpen ? "expand_more" : "chevron_right"} className={cx("text-[18px]", isOpen ? "text-primary" : "text-on-surface-muted")} />
                              <span className="font-label text-label-lg">{u.name} ({u.agentCount})</span>
                            </div>
                          </td>
                          <Metrics m={u.metrics} strong />
                          <td className="px-4 py-3 text-right font-label text-label-sm text-primary">{drill ? "Detay" : ""}</td>
                        </tr>
                        {isOpen && u.agents.map((a) => (
                          <tr key={a.userId} className="bg-surface-card hover:bg-surface-subtle">
                            <td className="pl-10 pr-4 py-2.5">
                              <div className="flex items-center gap-2.5">
                                <Avatar name={a.name} size={24} />
                                <span className="font-body text-body-sm">{a.name}</span>
                                {a.openTrainings > 0 && <Pill tone="amber">{a.openTrainings} eğitim</Pill>}
                              </div>
                            </td>
                            <Metrics m={a.metrics} />
                            <td className="px-4 py-2.5 text-right">
                              {canAssign && <button type="button" className="font-label text-label-sm text-primary hover:underline" onClick={() => setAssign({ id: a.userId, name: a.name })}>Ata</button>}
                            </td>
                          </tr>
                        ))}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}
            {h.data && h.data.units.length === 0 && <Empty text="Bu birimde veri yok." />}
          </Card>
        </section>

        <section className="lg:col-span-4 flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md">Bekleyen Talepler</h2>
            <Pill tone="warning">{swaps.length} bekliyor</Pill>
          </div>
          {swaps.length === 0 && <Card><Empty icon="task_alt" text={user.role === "Quality" ? "Kalite rolü vardiya onayı vermez." : "Onay bekleyen talep yok."} /></Card>}
          {swaps.map((r) => (
            <article key={r.id} className="bg-surface-card border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <Avatar name={r.requester.name} />
                <div>
                  <p className="font-label text-label-lg">{r.type === "Swap" && r.target ? `${r.requester.name} ↔ ${r.target.name}` : `${r.requester.name} • ${requestTypeLabel[r.type]}`}</p>
                  {r.shift && <p className="font-mono text-mono-sm text-on-surface-muted tabular-nums">{dayLabel(r.shift.startUtc)} • {time(r.shift.startUtc)}–{time(r.shift.endUtc)}</p>}
                </div>
              </div>
              <p className="font-body text-body-sm text-on-surface-subtle">SLA Etkisi: {r.slaImpact}</p>
              <footer className="pt-gutter-sm border-t border-outline-variant flex items-center justify-end gap-gutter-sm">
                <Button variant="danger" onClick={() => decide(r, false)}>Reddet</Button>
                <Button onClick={() => decide(r, true)}>{r.type === "Swap" ? "Takası Onayla" : r.type === "Leave" ? "İzni Onayla" : "Onayla"}</Button>
              </footer>
            </article>
          ))}
          <Link href="/shifts" className="font-label text-label-sm text-primary hover:underline self-end">Tüm vardiya iş akışı →</Link>
        </section>
      </div>

      {/* 3. Announcement publisher with read-receipt tracking */}
      <Card className="p-card-pad grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl">
        <div className="lg:col-span-6 flex flex-col gap-gutter-md">
          <SectionTitle icon="send" title={canPublish ? "Yönetici Duyuru Yayınlayıcı" : "Duyuru Takibi"} />
          {canPublish ? <Publisher onPublished={tracking.reload} /> : (
            <p className="font-body text-body-sm text-on-surface-muted">Takım Lideri olarak duyuruları okuyup takımının onay durumunu takip edersin. Okumayan temsilciler sağda listelenir.</p>
          )}
        </div>
        <div className="lg:col-span-6 flex flex-col gap-gutter-md lg:border-l lg:border-outline-variant lg:pl-gutter-xl">
          <h3 className="font-title text-title-md">Canlı Okundu / Onay Takibi</h3>
          {(tracking.data ?? []).map((t) => {
            const done = t.priority === "Critical" ? t.ackCount : t.readCount;
            const pct = t.audienceCount ? Math.round((done / t.audienceCount) * 100) : 0;
            return (
              <div key={t.id} className="p-gutter-md rounded bg-surface-subtle border border-outline-variant flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-lg">{t.priority === "Critical" && <Icon name="priority_high" className="text-[16px] text-error" />} {t.title}</span>
                  <span className={cx("font-mono text-mono-sm tabular-nums whitespace-nowrap", pct >= 85 ? "text-primary" : "text-on-amber-container")}>
                    %{pct} {t.priority === "Critical" ? "onay" : "okundu"} ({done}/{t.audienceCount})
                  </span>
                </div>
                <Bar value={pct} tone={pct >= 85 ? "primary" : "amber"} />
                <p className="font-mono text-mono-sm text-text-muted">{t.audienceLabel} • {relative(t.publishedAtUtc)}</p>
                {t.pendingNames.length > 0 && t.pendingNames.length <= 8 && (
                  <p className="font-body text-body-sm text-on-surface-muted">Bekleyen: {t.pendingNames.join(", ")}</p>
                )}
              </div>
            );
          })}
          {tracking.data?.length === 0 && <Empty text="Takip edilecek duyuru yok." />}
        </div>
      </Card>

      {assign && <AssignDrawer target={assign} onClose={() => { setAssign(null); h.reload(); }} />}
    </Shell>
  );
}
