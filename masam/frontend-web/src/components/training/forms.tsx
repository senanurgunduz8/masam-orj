"use client";

import { useEffect, useMemo, useState } from "react";
import { COMPETENCIES, TEAMS, ymd, type Question, type TrainingType } from "@/lib/mock/training";
import { useTraining, type NewTrainingInput } from "@/lib/training-store";
import { Avatar, Button, Drawer, Field, Icon, inputCls, cx } from "@/components/ui";
import { TYPE_META, fmtDay, fmtRange, genitive } from "./common";

const dueFromDate = (d: string) => new Date(`${d}T18:00:00`).toISOString();

/** Tekil, çoklu veya ekip bazlı MT seçimi. */
export function AgentPicker({ value, onChange, disabledIds = [] }: { value: string[]; onChange: (ids: string[]) => void; disabledIds?: string[] }) {
  const { agents } = useTraining();
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="flex flex-col gap-4">
      {TEAMS.map((t) => {
        const members = agents.filter((a) => a.teamId === t.id && !disabledIds.includes(a.id));
        const all = members.length > 0 && members.every((m) => value.includes(m.id));
        return (
          <div key={t.id} className="rounded-md border border-outline-variant">
            <label className="flex items-center gap-3 px-3 py-2.5 bg-surface-subtle border-b border-outline-variant cursor-pointer">
              <input type="checkbox" className="rounded text-primary focus:ring-primary" checked={all} disabled={!members.length}
                onChange={() => onChange(all ? value.filter((v) => !members.some((m) => m.id === v)) : [...new Set([...value, ...members.map((m) => m.id)])])} />
              <Icon name="groups" className="text-[18px] text-on-surface-muted" />
              <span className="font-label text-label-lg flex-1">{t.name}</span>
              <span className="font-label text-label-sm text-on-surface-muted">Tüm ekip</span>
            </label>
            <div className="p-2 grid grid-cols-1 sm:grid-cols-2 gap-1">
              {agents.filter((a) => a.teamId === t.id).map((a) => {
                const off = disabledIds.includes(a.id);
                return (
                  <label key={a.id} className={cx("flex items-center gap-2 px-2 py-1.5 rounded", off ? "opacity-50" : "cursor-pointer hover:bg-surface-subtle")}>
                    <input type="checkbox" className="rounded text-primary focus:ring-primary" disabled={off} checked={off || value.includes(a.id)} onChange={() => toggle(a.id)} />
                    <Avatar name={a.name} size={24} />
                    <span className="font-body text-body-md">{a.name}</span>
                    {off && <span className="font-label text-label-sm text-on-surface-muted ml-auto">Atanmış</span>}
                  </label>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function AssignDrawer({ open, title, onClose, onConfirm, disabledIds }: { open: boolean; title: string; onClose: () => void; onConfirm: (ids: string[], dueIso: string) => void; disabledIds?: string[] }) {
  const [ids, setIds] = useState<string[]>([]);
  const [due, setDue] = useState(ymd(7));
  useEffect(() => { if (open) { setIds([]); setDue(ymd(7)); } }, [open]);
  return (
    <Drawer open={open} title="Eğitim ata" subtitle={title} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Vazgeç</Button><Button disabled={!ids.length} onClick={() => { onConfirm(ids, dueFromDate(due)); onClose(); }}><Icon name="send" className="text-[18px]" /> {ids.length || ""} MT'ye ata</Button></>}>
      <Field label="Son tarih"><input type="date" className={inputCls} value={due} onChange={(e) => setDue(e.target.value)} /></Field>
      <AgentPicker value={ids} onChange={setIds} disabledIds={disabledIds} />
    </Drawer>
  );
}

function CompetencyPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {COMPETENCIES.map((c) => {
        const on = value.includes(c.id);
        return (
          <button key={c.id} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== c.id) : [...value, c.id])}
            className={cx("inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-label text-label-sm transition-colors", on ? "text-white border-transparent" : "border-outline-variant text-on-surface-muted hover:text-on-surface")}
            style={on ? { background: c.color } : undefined}>
            <Icon name={on ? "check" : c.icon} className="text-[14px]" /> {c.name}
          </button>
        );
      })}
    </div>
  );
}

const emptyQ = (): Question => ({ id: Math.random().toString(36).slice(2, 7), text: "", options: ["", "", ""], correct: 0 });

/** Kalite: üç tipte eğitim oluşturma + aynı akışta atama. */
export function CreateTrainingDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { createTraining } = useTraining();
  const [step, setStep] = useState<1 | 2>(1);
  const [type, setType] = useState<TrainingType>("online");
  const [f, setF] = useState({ title: "", description: "", durationMin: 30, xp: 50, room: "Eğitim Salonu A • 3. kat", date: ymd(5), start: "10:00", end: "12:00", topic: "", reason: "", contentKind: "video" as "video" | "ses" | "metin", content: "" });
  const [comps, setComps] = useState<string[]>([]);
  const [chapters, setChapters] = useState([{ title: "", minutes: 15, kind: "video" as "video" | "okuma" | "ses" }]);
  const [qs, setQs] = useState<Question[]>([emptyQ()]);
  const [ids, setIds] = useState<string[]>([]);
  const [due, setDue] = useState(ymd(7));
  useEffect(() => { if (open) { setStep(1); setIds([]); } }, [open]);

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: k === "durationMin" || k === "xp" ? Number(e.target.value) : e.target.value }));
  const validQs = qs.filter((q) => q.text.trim() && q.options.every((o) => o.trim()));
  const canNext = f.title.trim() && comps.length > 0 && (type !== "micro" || validQs.length > 0);

  const submit = () => {
    const input: NewTrainingInput = { type, title: f.title.trim(), description: f.description.trim(), durationMin: f.durationMin, xp: f.xp, competencyIds: comps };
    if (type === "online") input.chapters = chapters.filter((c) => c.title.trim());
    if (type === "classroom") { input.room = f.room; input.startIso = new Date(`${f.date}T${f.start}:00`).toISOString(); input.endIso = new Date(`${f.date}T${f.end}:00`).toISOString(); }
    if (type === "micro") Object.assign(input, { topic: f.topic || f.title, reason: f.reason, contentKind: f.contentKind, content: f.content || f.description, questions: validQs });
    createTraining(input, ids, dueFromDate(due));
    onClose();
  };

  return (
    <Drawer open={open} title={step === 1 ? "Yeni eğitim" : "Kimlere atanacak?"} subtitle={step === 1 ? "1/2 • İçerik ve yetkinlik" : `2/2 • ${f.title}`} onClose={onClose}
      footer={step === 1
        ? <><Button variant="secondary" onClick={onClose}>Vazgeç</Button><Button disabled={!canNext} onClick={() => setStep(2)}>Devam <Icon name="arrow_forward" className="text-[18px]" /></Button></>
        : <><Button variant="secondary" onClick={() => setStep(1)}><Icon name="arrow_back" className="text-[18px]" /> Geri</Button><Button disabled={!ids.length} onClick={submit}><Icon name="check" className="text-[18px]" /> Oluştur ve ata</Button></>}>
      {step === 1 ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(TYPE_META) as TrainingType[]).map((t) => (
              <button key={t} type="button" onClick={() => setType(t)} aria-pressed={type === t}
                className={cx("flex flex-col items-center gap-1.5 p-3 rounded-md border text-center transition-colors", type === t ? "border-primary bg-primary-container/50" : "border-outline-variant hover:bg-surface-subtle")}>
                <Icon name={TYPE_META[t].icon} filled className="text-[24px]" />
                <span className="font-label text-label-sm">{t === "micro" ? "Görev (mikro)" : TYPE_META[t].label}</span>
              </button>
            ))}
          </div>
          <Field label="Başlık"><input className={inputCls} value={f.title} onChange={set("title")} placeholder="ör. Kart aidatı bilgilendirmesi" /></Field>
          <Field label="Açıklama"><textarea className={inputCls} rows={3} value={f.description} onChange={set("description")} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Süre (dk)"><input type="number" min={1} className={inputCls} value={f.durationMin} onChange={set("durationMin")} /></Field>
            <Field label="Kazanılacak XP"><input type="number" min={0} className={inputCls} value={f.xp} onChange={set("xp")} /></Field>
          </div>
          <Field label="Kazandıracağı yetkinlik(ler)"><CompetencyPicker value={comps} onChange={setComps} /></Field>

          {type === "online" && (
            <Field label="Bölümler">
              <div className="flex flex-col gap-2">
                {chapters.map((c, i) => (
                  <div key={i} className="grid grid-cols-[1fr_70px_96px] gap-2">
                    <input className={inputCls} placeholder={`Bölüm ${i + 1}`} value={c.title} onChange={(e) => setChapters((l) => l.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} />
                    <input type="number" className={inputCls} value={c.minutes} onChange={(e) => setChapters((l) => l.map((x, j) => j === i ? { ...x, minutes: Number(e.target.value) } : x))} aria-label="Dakika" />
                    <select className={inputCls} value={c.kind} onChange={(e) => setChapters((l) => l.map((x, j) => j === i ? { ...x, kind: e.target.value as "video" } : x))}>
                      <option value="video">Video</option><option value="ses">Ses</option><option value="okuma">Okuma</option>
                    </select>
                  </div>
                ))}
                <Button variant="ghost" onClick={() => setChapters((l) => [...l, { title: "", minutes: 15, kind: "video" }])} className="self-start"><Icon name="add" className="text-[18px]" /> Bölüm ekle</Button>
              </div>
            </Field>
          )}

          {type === "classroom" && (
            <>
              <Field label="Salon"><input className={inputCls} value={f.room} onChange={set("room")} /></Field>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Tarih"><input type="date" className={inputCls} value={f.date} onChange={set("date")} /></Field>
                <Field label="Başlangıç"><input type="time" className={inputCls} value={f.start} onChange={set("start")} /></Field>
                <Field label="Bitiş"><input type="time" className={inputCls} value={f.end} onChange={set("end")} /></Field>
              </div>
            </>
          )}

          {type === "micro" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Konu / hata"><input className={inputCls} value={f.topic} onChange={set("topic")} placeholder="ör. Yanlış ücret bilgisi" /></Field>
                <Field label="Sebep (şikâyet no vb.)"><input className={inputCls} value={f.reason} onChange={set("reason")} placeholder="Şikâyet #…" /></Field>
              </div>
              <Field label="İçerik tipi">
                <select className={inputCls} value={f.contentKind} onChange={set("contentKind")}><option value="video">Video</option><option value="ses">Ses</option><option value="metin">Metin</option></select>
              </Field>
              <Field label="İçerik metni / özeti"><textarea className={inputCls} rows={3} value={f.content} onChange={set("content")} /></Field>
              <Field label="Sorular">
                <div className="flex flex-col gap-3">
                  {qs.map((q, i) => (
                    <div key={q.id} className="p-3 rounded-md border border-outline-variant flex flex-col gap-2">
                      <input className={inputCls} placeholder={`Soru ${i + 1}`} value={q.text} onChange={(e) => setQs((l) => l.map((x) => x.id === q.id ? { ...x, text: e.target.value } : x))} />
                      {q.options.map((o, oi) => (
                        <label key={oi} className="flex items-center gap-2">
                          <input type="radio" name={`c-${q.id}`} className="text-primary" checked={q.correct === oi} onChange={() => setQs((l) => l.map((x) => x.id === q.id ? { ...x, correct: oi } : x))} aria-label="Doğru cevap" />
                          <input className={inputCls} placeholder={`Seçenek ${oi + 1}`} value={o} onChange={(e) => setQs((l) => l.map((x) => x.id === q.id ? { ...x, options: x.options.map((y, yi) => yi === oi ? e.target.value : y) } : x))} />
                        </label>
                      ))}
                      <span className="font-body text-body-sm text-on-surface-muted">Doğru cevabı soldaki işaretle seç.</span>
                    </div>
                  ))}
                  <Button variant="ghost" onClick={() => setQs((l) => [...l, emptyQ()])} className="self-start"><Icon name="add" className="text-[18px]" /> Soru ekle</Button>
                </div>
              </Field>
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <Field label="Son tarih"><input type="date" className={inputCls} value={due} onChange={(e) => setDue(e.target.value)} /></Field>
          <AgentPicker value={ids} onChange={setIds} />
        </div>
      )}
    </Drawer>
  );
}

/** Planlama → Kalite: çakışma veya müsaitlik bildirimi. */
export function NoticeDrawer({ open, onClose, preset }: { open: boolean; onClose: () => void; preset?: { kind: "conflict" | "availability"; agentId?: string; sessionId?: string } }) {
  const { agents, classroom, person, sendNotice } = useTraining();
  const [kind, setKind] = useState<"conflict" | "availability">("conflict");
  const [agentId, setAgentId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [from, setFrom] = useState(ymd(7));
  const [to, setTo] = useState(ymd(11));
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!open) return;
    setKind(preset?.kind ?? "conflict"); setAgentId(preset?.agentId ?? ""); setSessionId(preset?.sessionId ?? ""); setMsg("");
  }, [open, preset]);

  const upcoming = useMemo(() => classroom.filter((c) => c.participantIds.includes(agentId) && new Date(c.endIso) > new Date()), [classroom, agentId]);
  const session = classroom.find((c) => c.id === sessionId);
  const first = person(agentId)?.name.split(" ")[0] ?? "";
  const suggestion = kind === "conflict"
    ? session ? `${genitive(first)} ${fmtDay(session.startIso)} eğitimi operasyonel ihtiyaçla çakışıyor.` : ""
    : agentId ? `${first} ${from} – ${to} tarihleri arasında eğitim alabilir.` : "";
  const ok = agentId && (kind === "availability" ? from && to : sessionId);

  return (
    <Drawer open={open} title="Kalite'ye bildirim" subtitle="Bildirim Kalite ekranındaki bildirim alanına düşer" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Vazgeç</Button><Button disabled={!ok} onClick={() => {
        sendNotice({ kind, agentId, ...(kind === "conflict" ? { sessionId } : { fromDate: from, toDate: to }), message: msg.trim() || suggestion });
        onClose();
      }}><Icon name="send" className="text-[18px]" /> Gönder</Button></>}>
      <div className="grid grid-cols-2 gap-2">
        {([["conflict", "event_busy", "Çakışma"], ["availability", "event_available", "Müsaitlik"]] as const).map(([k, icon, label]) => (
          <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k}
            className={cx("flex items-center gap-2 p-3 rounded-md border", kind === k ? "border-primary bg-primary-container/50" : "border-outline-variant hover:bg-surface-subtle")}>
            <Icon name={icon} filled className="text-[22px]" /><span className="font-label text-label-lg">{label}</span>
          </button>
        ))}
      </div>
      <Field label="Müşteri temsilcisi">
        <select className={inputCls} value={agentId} onChange={(e) => { setAgentId(e.target.value); setSessionId(""); }}>
          <option value="">Seç…</option>
          {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </Field>
      {kind === "conflict" ? (
        <Field label="Çakışan eğitim">
          <select className={inputCls} value={sessionId} onChange={(e) => setSessionId(e.target.value)} disabled={!agentId}>
            <option value="">{agentId && !upcoming.length ? "Yaklaşan sınıf içi eğitimi yok" : "Seç…"}</option>
            {upcoming.map((c) => <option key={c.id} value={c.id}>{fmtDay(c.startIso)} {fmtRange(c.startIso, c.endIso)} • {c.title}</option>)}
          </select>
        </Field>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Başlangıç"><input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="Bitiş"><input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
      )}
      <Field label="Mesaj"><textarea className={inputCls} rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={suggestion || "Kısa bir not ekle"} /></Field>
    </Drawer>
  );
}
