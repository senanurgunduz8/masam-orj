"use client";

import { useState } from "react";
import { Shell } from "@/components/Shell";
import { Avatar, Button, Card, Drawer, Empty, ErrorBox, Field, Icon, Loading, Pill, SectionTitle, inputCls } from "@/components/ui";
import { ShiftTimeline } from "@/components/widgets";
import { api, post } from "@/lib/api";
import { dateTime, dayLabel, localDate, relative, requestStatusLabel, requestTypeLabel, time } from "@/lib/format";
import { useApi, useSession } from "@/lib/session";
import type { Shift, ShiftRequest, TrainingSlotNeed } from "@/lib/types";

type ReqType = "Swap" | "Leave" | "Excuse" | "BreakMove";

function statusTone(s: string) {
  return s === "Approved" ? "success" : s === "Rejected" ? "error" : "warning";
}

function RequestCard({ r, onDecide }: { r: ShiftRequest; onDecide?: (approve: boolean) => void }) {
  const title = r.type === "Swap" && r.target ? `${r.requester.name} ↔ ${r.target.name}` : `${r.requester.name} • ${requestTypeLabel[r.type]}`;
  const when = r.shift ? `${dayLabel(r.shift.startUtc)} • ${time(r.shift.startUtc)}–${time(r.shift.endUtc)}` : r.requestedStartUtc ? dateTime(r.requestedStartUtc) : "";
  return (
    <article className="bg-surface-card border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
      <div className="flex items-center gap-gutter-sm">
        <Avatar name={r.requester.name} />
        <div className="min-w-0 flex-1">
          <p className="font-label text-label-lg text-on-surface">{title}</p>
          <p className="font-mono text-mono-sm text-on-surface-muted tabular-nums">{when}</p>
        </div>
        <Pill tone={statusTone(r.status)}>{requestStatusLabel[r.status]}</Pill>
      </div>
      {r.type === "Swap" && r.targetShift && <p className="font-body text-body-sm text-on-surface-subtle">Karşılığında: {dayLabel(r.targetShift.startUtc)} {time(r.targetShift.startUtc)}–{time(r.targetShift.endUtc)}</p>}
      {r.type === "BreakMove" && r.requestedStartUtc && <p className="font-body text-body-sm text-on-surface-subtle">Yeni mola: {time(r.requestedStartUtc)}–{time(r.requestedEndUtc)}</p>}
      <p className="font-body text-body-sm text-on-surface-subtle">“{r.reason}”</p>
      {r.slaImpact && <p className="font-body text-body-sm text-on-surface-muted">SLA Etkisi: {r.slaImpact}</p>}
      {r.decisionNote && <p className="font-body text-body-sm text-on-surface-muted">Not: {r.decisionNote}</p>}
      {onDecide && (
        <footer className="pt-gutter-sm border-t border-outline-variant flex items-center justify-end gap-gutter-sm">
          <Button variant="danger" onClick={() => onDecide(false)}>Reddet</Button>
          <Button onClick={() => onDecide(true)}>{r.status === "PendingTeamLeader" ? "Ön Onay Ver" : r.type === "Swap" ? "Takası Onayla" : "Onayla"}</Button>
        </footer>
      )}
      {!onDecide && <p className="font-mono text-mono-sm text-text-muted">{relative(r.createdAtUtc)}</p>}
    </article>
  );
}

function NewRequestDrawer({ shift, onClose, onCreated }: { shift: Shift; onClose: () => void; onCreated: () => void }) {
  const { toast } = useSession();
  const [type, setType] = useState<ReqType>("Swap");
  const [reason, setReason] = useState("");
  const [target, setTarget] = useState("");
  const [breakStart, setBreakStart] = useState("");
  const [busy, setBusy] = useState(false);
  const candidates = useApi<Shift[]>(type === "Swap" ? `shifts/${shift.id}/swap-candidates` : null, [type]);

  const submit = async () => {
    setBusy(true);
    try {
      let requestedStartUtc: string | undefined, requestedEndUtc: string | undefined;
      if (type === "BreakMove" && breakStart) {
        const s = new Date(`${localDate(shift.startUtc)}T${breakStart}:00+03:00`);
        requestedStartUtc = s.toISOString();
        requestedEndUtc = new Date(s.getTime() + 15 * 60000).toISOString();
      }
      await post("shifts/requests", { type, shiftId: shift.id, targetShiftId: type === "Swap" ? target : null, requestedStartUtc, requestedEndUtc, reason });
      toast("Talep oluşturuldu", "Takım Liderinin ön onayına gönderildi.", "success");
      onCreated();
    } catch (e) { toast("Talep oluşturulamadı", e instanceof Error ? e.message : undefined, "error"); }
    finally { setBusy(false); }
  };

  return (
    <Drawer open title="Self-Servis Talep" subtitle={`${dayLabel(shift.startUtc)} • ${time(shift.startUtc)}–${time(shift.endUtc)}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Vazgeç</Button><Button onClick={submit} disabled={busy || !reason || (type === "Swap" && !target) || (type === "BreakMove" && !breakStart)}>Talebi Gönder</Button></>}>
      <Field label="Talep türü">
        <div className="grid grid-cols-2 gap-1 p-1 rounded bg-surface-muted">
          {(["Swap", "Leave", "Excuse", "BreakMove"] as ReqType[]).map((t) => (
            <button key={t} type="button" onClick={() => setType(t)}
              className={`px-2 py-1.5 rounded-sm font-label text-label-sm ${type === t ? "bg-surface-card shadow-sm text-on-surface" : "text-on-surface-muted"}`}>{requestTypeLabel[t]}</button>
          ))}
        </div>
      </Field>
      {type === "Swap" && (
        <Field label="Takas Pazarı — aynı yetkinlik grubundaki vardiyalar">
          {candidates.loading ? <Loading /> : (
            <select className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Vardiya seç…</option>
              {(candidates.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.userName} — {dayLabel(c.startUtc)} {time(c.startUtc)}–{time(c.endUtc)}</option>)}
            </select>
          )}
        </Field>
      )}
      {type === "BreakMove" && (
        <Field label="Yeni kısa mola başlangıcı (15 dk)">
          <input type="time" className={inputCls} value={breakStart} onChange={(e) => setBreakStart(e.target.value)} />
        </Field>
      )}
      <Field label="Açıklama">
        <textarea rows={3} className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Kısa bir gerekçe yaz…" />
      </Field>
      <div className="p-gutter-md rounded bg-surface-subtle border border-outline-variant font-body text-body-sm text-on-surface-subtle flex gap-2">
        <Icon name="account_tree" className="text-[18px] text-primary" />
        İş akışı: Takım Lideri ön onayı → Planlama nihai onayı → takvimin otomatik güncellenir.
      </div>
    </Drawer>
  );
}

function TrainingSlots() {
  const { toast } = useSession();
  const slots = useApi<TrainingSlotNeed[]>("shifts/training-slots");
  const schedule = async (id: string, startUtc: string) => {
    try { await post(`shifts/training-slots/${id}`, { startUtc }); toast("Eğitim slotu planlandı", "Temsilciye bildirim gönderildi.", "success"); slots.reload(); }
    catch (e) { toast("Planlanamadı", e instanceof Error ? e.message : undefined, "error"); }
  };
  return (
    <Card className="p-card-pad flex flex-col gap-gutter-md">
      <SectionTitle icon="event_upcoming" title="Eğitim Slotu İhtiyacı" right={<Pill tone="warning">{slots.data?.length ?? 0} bekliyor</Pill>} />
      <p className="font-body text-body-sm text-on-surface-muted">Kalite/Eğitim atamaları için SLA riskine göre önerilen off-phone saatler.</p>
      {slots.data?.length === 0 && <Empty icon="event_available" text="Bekleyen slot ihtiyacı yok." />}
      {(slots.data ?? []).map((s) => (
        <div key={s.userTrainingId} className="p-gutter-md rounded border border-outline-variant flex flex-col gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <Avatar name={s.user.name} size={28} />
            <div className="flex-1 min-w-0">
              <p className="font-label text-label-lg">{s.user.name} <span className="text-on-surface-muted font-body">• {s.user.teamName}</span></p>
              <p className="font-body text-body-sm text-on-surface-subtle">{s.trainingTitle} • {s.durationMinutes} dk {s.source === "AI" && <Pill tone="primary">AI ataması</Pill>}</p>
            </div>
            <span className="font-mono text-mono-sm text-on-surface-muted">Son: {dayLabel(s.dueAtUtc)}</span>
          </div>
          <div className="flex flex-wrap gap-gutter-sm">
            {s.suggestions.length === 0 && <span className="font-body text-body-sm text-on-surface-muted">Önümüzdeki 7 günde uygun slot yok.</span>}
            {s.suggestions.map((g) => (
              <button key={g.startUtc} type="button" onClick={() => schedule(s.userTrainingId, g.startUtc)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-outline-variant hover:bg-primary-container font-mono text-mono-sm tabular-nums">
                {dayLabel(g.startUtc)} {time(g.startUtc)}
                <Pill tone={g.risk === "Düşük" ? "success" : g.risk === "Orta" ? "warning" : "error"}>{g.risk} risk</Pill>
              </button>
            ))}
          </div>
        </div>
      ))}
    </Card>
  );
}

function TeamDay() {
  const [date, setDate] = useState(() => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }));
  const shifts = useApi<Shift[]>(`shifts/team?date=${date}`, [date]);
  return (
    <Card className="p-card-pad flex flex-col gap-gutter-md">
      <SectionTitle icon="groups" title="Ekip Vardiya Görünümü" right={<input type="date" className={`${inputCls} !w-40`} value={date} onChange={(e) => setDate(e.target.value)} />} />
      {shifts.loading && <Loading />}
      {shifts.data?.length === 0 && <Empty text="Bu tarihte vardiya yok." />}
      <div className="flex flex-col divide-y divide-outline-variant max-h-[560px] overflow-y-auto">
        {(shifts.data ?? []).map((s) => (
          <div key={s.id} className="grid grid-cols-12 items-center gap-gutter-md py-2">
            <div className="col-span-4 flex items-center gap-2 min-w-0"><Avatar name={s.userName} size={24} /><span className="font-body text-body-sm truncate">{s.userName}</span></div>
            <div className="col-span-8"><ShiftTimeline shift={s} compact /></div>
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function ShiftsPage() {
  const { user, toast } = useSession();
  const isAgent = user?.role === "Agent";
  const range = (() => { const f = new Date(); f.setHours(0, 0, 0, 0); const t = new Date(f.getTime() + 14 * 86400000); return `from=${f.toISOString()}&to=${t.toISOString()}`; })();
  const shifts = useApi<Shift[]>(isAgent ? `shifts/me?${range}` : null);
  const requests = useApi<{ mine: ShiftRequest[]; toApprove: ShiftRequest[] }>("shifts/requests");
  const [drawer, setDrawer] = useState<Shift | null>(null);

  const decide = async (r: ShiftRequest, approve: boolean) => {
    try {
      const note = approve ? undefined : (prompt("Red gerekçesi (opsiyonel)") ?? undefined);
      await api(`shifts/requests/${r.id}/decision`, { method: "POST", body: { approve, note } });
      toast(approve ? "Onaylandı" : "Reddedildi", undefined, approve ? "success" : "info");
      requests.reload();
    } catch (e) { toast("İşlem başarısız", e instanceof Error ? e.message : undefined, "error"); }
  };

  if (!user) return null;
  const pendingMine = requests.data?.mine ?? [];
  const toApprove = requests.data?.toApprove ?? [];

  return (
    <Shell title="Vardiya & Planlama" badge={<Pill tone="primary">WFM Bridge</Pill>}>
      {requests.error && <ErrorBox message={requests.error} />}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        <div className="lg:col-span-8 flex flex-col gap-gutter-xl">
          {isAgent && (
            <Card className="p-card-pad flex flex-col gap-gutter-md" id="shift-timeline">
              <SectionTitle icon="calendar_month" title="Canlı Vardiya & Mola Takvimim" right={<span className="font-label text-label-sm text-on-surface-muted">Önümüzdeki 14 gün</span>} />
              {shifts.loading && <Loading />}
              <div className="flex flex-col divide-y divide-outline-variant">
                {(shifts.data ?? []).map((s) => (
                  <div key={s.id} className="grid grid-cols-12 items-center gap-gutter-md py-3">
                    <div className="col-span-3">
                      <p className="font-label text-label-lg">{dayLabel(s.startUtc)}</p>
                      <p className="font-mono text-mono-sm text-on-surface-muted tabular-nums">{time(s.startUtc)}–{time(s.endUtc)}</p>
                    </div>
                    <div className="col-span-7"><ShiftTimeline shift={s} compact /></div>
                    <div className="col-span-2 flex justify-end">
                      {new Date(s.startUtc) > new Date() && <Button variant="secondary" onClick={() => setDrawer(s)}>Talep</Button>}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
          {!isAgent && (user.role === "Planning" || user.role === "HQ") && <TrainingSlots />}
          {!isAgent && <TeamDay />}
        </div>

        <div className="lg:col-span-4 flex flex-col gap-gutter-xl">
          {!isAgent && (
            <section className="flex flex-col gap-gutter-md">
              <SectionTitle title="Onay Bekleyenler" right={<Pill tone="warning">{toApprove.length} bekliyor</Pill>} />
              {toApprove.length === 0 && <Card><Empty icon="task_alt" text="Onay bekleyen talep yok." /></Card>}
              {toApprove.map((r) => <RequestCard key={r.id} r={r} onDecide={(a) => decide(r, a)} />)}
              {user.role === "Quality" && <p className="font-body text-body-sm text-on-surface-muted">Kalite ekibi vardiyaları salt okunur görüntüler (eğitim planlaması için).</p>}
            </section>
          )}
          <section className="flex flex-col gap-gutter-md">
            <SectionTitle title="Taleplerim" />
            {pendingMine.length === 0 && <Card><Empty text="Henüz talep yok." /></Card>}
            {pendingMine.map((r) => <RequestCard key={r.id} r={r} />)}
          </section>
        </div>
      </div>
      {drawer && <NewRequestDrawer shift={drawer} onClose={() => setDrawer(null)} onCreated={() => { setDrawer(null); requests.reload(); }} />}
    </Shell>
  );
}
