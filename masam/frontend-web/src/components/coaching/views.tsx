"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CRITERION_MICRO_LINK, type LevelDef } from "@/config/quality.config";
import { criterionStats } from "@/lib/evaluation/scoring";
import { LOCATIONS, PEOPLE, SOURCING_LABEL, TEAMS, tenureLabel, type Sourcing } from "@/lib/mock/org";
import { useQuality } from "@/lib/quality-store";
import { useSettings } from "@/lib/settings-store";
import { useTraining } from "@/lib/training-store";
import { Avatar, Button, Card, Field, Icon, Pill, inputCls, cx } from "@/components/ui";
import { EmptyState, IconTile, PersonLine, SectionHead, Segmented, relDay } from "@/components/training/common";
import { ScoreBadge, fmt1 } from "@/components/evaluation/parts";

export function LevelBadge({ id, size = "md" }: { id?: string; size?: "md" | "lg" }) {
  const { level } = useSettings();
  const l = level(id);
  if (!l) return <span className="font-label text-label-sm text-text-muted">—</span>;
  return (
    <span className={cx("inline-flex items-center justify-center rounded-md font-display text-white font-bold", size === "lg" ? "h-12 min-w-12 px-2 text-headline-lg" : "h-7 min-w-9 px-1.5 text-label-lg")}
      style={{ background: l.color }} title={l.name}>{l.id}</span>
  );
}

/** Seviye dağılımı: yığılmış çubuk + adetler (ör. 3×M1, 5×M2…). */
export function LevelDistribution({ agentIds, compact }: { agentIds: string[]; compact?: boolean }) {
  const { levels } = useSettings();
  const { currentLevel } = useQuality();
  const counts = levels.map((l) => ({ l, n: agentIds.filter((a) => currentLevel(a) === l.id).length }));
  const total = agentIds.length || 1;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-3 rounded-full overflow-hidden bg-surface-muted">
        {counts.map(({ l, n }) => n > 0 && <div key={l.id} style={{ width: `${(n / total) * 100}%`, background: l.color }} title={`${l.id}: ${n}`} />)}
      </div>
      <div className={cx("flex flex-wrap gap-x-3 gap-y-1", compact && "text-label-sm")}>
        {counts.map(({ l, n }) => <span key={l.id} className="inline-flex items-center gap-1 font-label text-label-sm"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: l.color }} /><b className="tabular-nums">{n}</b>×{l.id}</span>)}
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// MT koçluk detayı
// ═════════════════════════════════════════════════════════════════════════
export function CoachDetail({ agentId }: { agentId: string }) {
  const { level, levels: levelDefs } = useSettings();
  const { can, person, teamName } = useTraining();
  const q = useQuality();
  const { evalsOf, cfg, signals, suggest, currentLevel, levels, notes, monthly, decideLevel, addNote, addMonthly } = q;
  const p = person(agentId)!;
  const lvl = currentLevel(agentId);
  const def = level(lvl);
  const sig = signals(agentId);
  const ai = suggest(agentId);
  const history = levels[agentId] ?? [];
  const leader = TEAMS.find((t) => t.id === p.teamId)?.leaderId;
  const [choice, setChoice] = useState<string | null>(null);
  const [decisionNote, setDecisionNote] = useState("");
  const [noteKind, setNoteKind] = useState<"strength" | "development">("development");
  const [noteText, setNoteText] = useState("");
  const [monthText, setMonthText] = useState("");

  // Otomatik: son 3 ayın kriter ortalamaları
  const auto = useMemo(() => {
    const since = new Date(); since.setMonth(since.getMonth() - 3);
    const evs = evalsOf(agentId).filter((e) => new Date(e.dateIso) >= since);
    const st = cfg.criteria.map((c) => criterionStats(evs, c, cfg)).filter((s) => s.avg != null).sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));
    return { strengths: st.filter((s) => (s.avg ?? 0) >= 85).slice(0, 3), development: [...st].reverse().filter((s) => (s.avg ?? 0) < 85).slice(0, 3) };
  }, [agentId, evalsOf, cfg]);
  const myNotes = notes.filter((n) => n.agentId === agentId);
  const myMonthly = monthly.filter((m) => m.agentId === agentId);

  return (
    <div className="flex flex-col gap-6">
      <Card className="p-6 flex flex-col md:flex-row gap-5 md:items-center">
        <div className="flex items-center gap-4 flex-1 min-w-0">
          <Avatar name={p.name} size={56} />
          <div className="min-w-0">
            <p className="font-display text-headline-lg">{p.name}</p>
            <p className="font-label text-label-lg text-on-surface-muted">{teamName(p.teamId)} • TL {person(leader)?.name}</p>
          </div>
        </div>
        <div className="flex items-center gap-4 p-4 rounded-md md:max-w-md" style={{ background: `${def?.color ?? "#64748B"}12` }}>
          <LevelBadge id={lvl} size="lg" />
          <div className="min-w-0"><p className="font-title text-title-md">{def?.name ?? "Seviye atanmadı"}</p><p className="font-body text-body-sm text-on-surface-subtle line-clamp-3">{def?.summary}</p></div>
        </div>
      </Card>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          { icon: "headset_mic", color: "#00684A", label: "Hizmet kalitesi (3 ay)", value: <ScoreBadge score={sig.evalScore} size="lg" />, sub: sig.stable ? "istikrarlı" : "dalgalı" },
          { icon: "workspace_premium", color: "#2563EB", label: "Karnem", value: fmt1(sig.karnem), sub: "net puan" },
          { icon: "badge", color: "#7C3AED", label: "Kıdem", value: tenureLabel(sig.tenure), sub: p.active === false ? "pasif" : "aktif" },
          { icon: "sentiment_dissatisfied", color: "#B91C1C", label: "Şikâyet (3 ay)", value: sig.complaints, sub: "adet" },
        ].map((x) => (
          <Card key={x.label} className="p-4 flex items-center gap-3">
            <IconTile icon={x.icon} color={x.color} size={44} />
            <div className="min-w-0"><p className="font-label text-label-sm text-on-surface-muted">{x.label}</p><div className="font-display text-headline-md tabular-nums">{x.value}</div><p className="font-label text-label-sm text-text-muted">{x.sub}</p></div>
          </Card>
        ))}
      </div>

      {(can("coach.setLevel") || can("coach.orgDistribution")) && (
        <Card className="p-6 flex flex-col gap-4 border-[#7C3AED]/30 bg-[#7C3AED]/[0.03]">
          <SectionHead icon="auto_awesome" title="Yapay zekâ seviye önerisi" color="#7C3AED" right={ai.level === lvl ? <Pill tone="success">Mevcut seviyeyle aynı</Pill> : <Pill tone="warning">Mevcut: {lvl}</Pill>} />
          <div className="flex items-center gap-4">
            <LevelBadge id={ai.level} size="lg" />
            <p className="font-body text-body-md flex-1">{ai.reason}</p>
          </div>
          {can("coach.setLevel") && (
            <div className="flex flex-col gap-3 pt-3 border-t border-outline-variant">
              <span className="font-label text-label-sm text-on-surface-muted">Son karar Kalite'de • seçilen seviye ve öneri birlikte kaydedilir</span>
              <div className="flex flex-wrap items-center gap-2">
                {levelDefs.map((l) => (
                  <button key={l.id} type="button" onClick={() => setChoice(l.id)} aria-pressed={(choice ?? ai.level) === l.id}
                    className={cx("px-3 py-2 rounded-md border font-label text-label-lg transition-colors", (choice ?? ai.level) === l.id ? "text-white border-transparent" : "border-outline-variant hover:bg-surface-subtle")}
                    style={(choice ?? ai.level) === l.id ? { background: l.color } : undefined}>
                    {l.id}{l.id === ai.level && <span className="ml-1 opacity-80">★</span>}
                  </button>
                ))}
                <input className={cx(inputCls, "flex-1 min-w-[180px]")} value={decisionNote} onChange={(e) => setDecisionNote(e.target.value)} placeholder={(choice ?? ai.level) !== ai.level ? "Farklı seviye gerekçesi (önerilir)" : "Not (opsiyonel)"} />
                <Button onClick={() => { const pick = choice ?? ai.level; decideLevel(agentId, pick, ai.level, decisionNote.trim() || undefined); setChoice(null); setDecisionNote(""); }}>
                  <Icon name={(choice ?? ai.level) === ai.level ? "check" : "edit"} className="text-[18px]" /> {(choice ?? ai.level) === ai.level ? "Öneriyi onayla" : `${choice} olarak kaydet`}
                </Button>
              </div>
            </div>
          )}
          {history.length > 0 && (
            <details className="pt-2">
              <summary className="font-label text-label-lg cursor-pointer">Karar geçmişi ({history.length})</summary>
              <ul className="mt-3 flex flex-col gap-2">
                {[...history].reverse().map((h, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-3 font-body text-body-sm">
                    <LevelBadge id={h.level} />
                    <span className="text-on-surface-muted">öneri: <b>{h.suggested ?? "—"}</b></span>
                    {h.suggested && h.suggested !== h.level && <Pill tone="warning">Öneriden farklı</Pill>}
                    <span>{person(h.decidedById)?.name} • {relDay(h.at)}</span>
                    {h.note && <span className="text-on-surface-muted italic">“{h.note}”</span>}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {(["strength", "development"] as const).map((kind) => {
          const autoList = kind === "strength" ? auto.strengths : auto.development;
          const manual = myNotes.filter((n) => n.kind === kind);
          return (
            <Card key={kind} className="p-6 flex flex-col gap-4">
              <SectionHead icon={kind === "strength" ? "thumb_up" : "trending_up"} title={kind === "strength" ? "Güçlü yönler" : "Gelişim alanları"} color={kind === "strength" ? "#047857" : "#D97706"} />
              {autoList.map((s) => {
                const micro = kind === "development" ? CRITERION_MICRO_LINK[s.criterion.id] : undefined;
                return (
                  <div key={s.criterion.id} className="flex items-center gap-3 p-3 rounded-md bg-surface-subtle">
                    <Icon name="insights" className="text-[18px] text-on-surface-muted" />
                    <div className="flex-1 min-w-0">
                      <p className="font-label text-label-lg">{s.criterion.name}</p>
                      <p className="font-label text-label-sm text-on-surface-muted">Çağrı değerlendirmeden • %{Math.round(s.topShare * 100)} {s.top.label}</p>
                      {micro && <Link href={micro.href} className="font-label text-label-sm text-primary hover:underline inline-flex items-center gap-1 mt-1"><Icon name="bolt" className="text-[14px]" />Mikro öğrenme: {micro.title}</Link>}
                    </div>
                    <ScoreBadge score={s.avg != null ? Math.round(s.avg) : null} />
                  </div>
                );
              })}
              {manual.map((n) => (
                <div key={n.id} className="flex items-start gap-3 p-3 rounded-md border border-outline-variant">
                  <Icon name="edit_note" className="text-[18px] text-on-surface-muted mt-0.5" />
                  <div className="flex-1"><p className="font-body text-body-md">{n.text}</p><p className="font-label text-label-sm text-text-muted">{person(n.authorId)?.name} • {relDay(n.at)}</p></div>
                </div>
              ))}
              {!autoList.length && !manual.length && <EmptyState icon="inbox" text="Henüz kayıt yok." />}
            </Card>
          );
        })}
      </div>
      {can("coach.addNote") && (
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (noteText.trim()) { addNote(agentId, noteKind, noteText.trim()); setNoteText(""); } }}>
          <Segmented value={noteKind} onChange={setNoteKind} items={[{ key: "strength", label: "Güçlü yön" }, { key: "development", label: "Gelişim alanı" }]} />
          <input className={cx(inputCls, "flex-1 min-w-[220px]")} value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Not ekle…" />
          <Button type="submit" disabled={!noteText.trim()}><Icon name="add" className="text-[18px]" /> Ekle</Button>
        </form>
      )}

      <Card className="p-6 flex flex-col gap-4">
        <SectionHead icon="event_note" title="Aylık koçluk notları" color="#2563EB" />
        {can("coach.addNote") && (
          <div className="flex flex-col gap-2">
            <textarea className={inputCls} rows={2} value={monthText} onChange={(e) => setMonthText(e.target.value)} placeholder="Bu ay şu kriterde düşüş var, şu konuya odaklanalım…" />
            <div className="flex justify-end"><Button disabled={!monthText.trim()} onClick={() => { addMonthly(agentId, monthText.trim()); setMonthText(""); }}><Icon name="add" className="text-[18px]" /> Bu aya not ekle</Button></div>
          </div>
        )}
        <ol className="relative flex flex-col gap-4 pl-6 before:absolute before:left-2 before:top-1 before:bottom-1 before:w-0.5 before:bg-outline-variant">
          {myMonthly.map((m) => {
            const [y, mo] = m.month.split("-").map(Number);
            return (
              <li key={m.id} className="relative">
                <span className="absolute -left-[22px] top-1 w-3 h-3 rounded-full bg-primary ring-4 ring-surface-card" />
                <p className="font-label text-label-sm text-on-surface-muted">{new Date(y, mo - 1, 1).toLocaleDateString("tr-TR", { month: "long", year: "numeric" })} • {person(m.authorId)?.name}</p>
                <p className="font-body text-body-md">{m.text}</p>
              </li>
            );
          })}
          {!myMonthly.length && <p className="font-body text-body-sm text-on-surface-muted">Henüz koçluk notu yok.</p>}
        </ol>
      </Card>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// MT listesi (TL / Kalite / Yönetici)
// ═════════════════════════════════════════════════════════════════════════
export function CoachGrid({ agentIds, onSelect, showSuggestion }: { agentIds: string[]; onSelect: (id: string) => void; showSuggestion?: boolean }) {
  const { currentLevel, suggest, signals } = useQuality();
  const { person, teamName } = useTraining();
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {agentIds.map((id) => {
        const p = person(id)!;
        const lvl = currentLevel(id);
        const ai = showSuggestion ? suggest(id) : null;
        const s = signals(id);
        return (
          <button key={id} type="button" onClick={() => onSelect(id)} className="text-left">
            <Card className={cx("p-4 flex flex-col gap-3 h-full hover:shadow-md transition-shadow", p.active === false && "opacity-60")}>
              <div className="flex items-center gap-3">
                <Avatar name={p.name} size={40} />
                <div className="flex-1 min-w-0"><p className="font-title text-title-md truncate">{p.name}</p><p className="font-label text-label-sm text-on-surface-muted truncate">{teamName(p.teamId)} • {tenureLabel(s.tenure)}</p></div>
                <LevelBadge id={lvl} />
              </div>
              <div className="flex items-center gap-2 font-label text-label-sm text-on-surface-muted">
                <ScoreBadge score={s.evalScore} /> <span>kalite</span>
                <span className="ml-2 inline-flex items-center gap-1"><Icon name="sentiment_dissatisfied" className="text-[14px]" />{s.complaints}</span>
                {ai && ai.level !== lvl && <Pill tone="warning" className="ml-auto"><Icon name="auto_awesome" className="text-[12px]" />YZ: {ai.level}</Pill>}
              </div>
            </Card>
          </button>
        );
      })}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Kalite: seviye tanımları
// ═════════════════════════════════════════════════════════════════════════
export function LevelDefinitions({ editable }: { editable: boolean }) {
  const { levels, update, reset } = useSettings();
  const set = (id: string, patch: Partial<LevelDef>) => update("levels", levels.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  return (
    <div className="flex flex-col gap-4">
      <p className="font-body text-body-sm text-on-surface-muted inline-flex items-center gap-1.5"><Icon name="info" className="text-[16px]" />Seviyeler work grubu tanımı, vardiya planlama ve ileride ücret/performans eşleştirmesi için referanstır (bu fazda bilgi amaçlı).</p>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {levels.map((l) => (
          <Card key={l.id} className="p-5 flex flex-col gap-3" >
            <div className="flex items-center gap-3">
              <LevelBadge id={l.id} size="lg" />
              {editable ? <input className={inputCls} value={l.name} onChange={(e) => set(l.id, { name: e.target.value })} aria-label="Seviye adı" /> : <p className="font-title text-title-md">{l.name}</p>}
              {editable && <input type="color" value={l.color} onChange={(e) => set(l.id, { color: e.target.value })} aria-label="Renk" className="w-10 h-10 rounded border border-outline-variant" />}
            </div>
            {editable ? (
              <>
                <Field label="Tanım"><textarea className={inputCls} rows={3} value={l.summary} onChange={(e) => set(l.id, { summary: e.target.value })} /></Field>
                <Field label="Kriterler (her satır bir kriter)"><textarea className={inputCls} rows={3} value={l.criteria.join("\n")} onChange={(e) => set(l.id, { criteria: e.target.value.split("\n") })} /></Field>
              </>
            ) : (
              <>
                <p className="font-body text-body-md text-on-surface-subtle">{l.summary}</p>
                <ul className="flex flex-col gap-1">{l.criteria.filter(Boolean).map((c) => <li key={c} className="font-body text-body-sm inline-flex items-center gap-2"><Icon name="check" className="text-[16px]"/>{c}</li>)}</ul>
              </>
            )}
          </Card>
        ))}
      </div>
      {editable && <div><Button variant="secondary" onClick={() => reset("levels")}><Icon name="restart_alt" className="text-[18px]" /> Varsayılana dön</Button></div>}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Planlama: salt-okunur etiketler
// ═════════════════════════════════════════════════════════════════════════
export function PlanningLevels() {
  const { levels } = useSettings();
  const { currentLevel } = useQuality();
  const { person } = useTraining();
  const [view, setView] = useState<"agent" | "team">("agent");
  const [filter, setFilter] = useState("");
  const agents = PEOPLE.filter((p) => p.role === "Agent" && (!filter || currentLevel(p.id) === filter));
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-2 font-label text-label-lg text-on-surface-muted"><Icon name="lock" className="text-[18px]" /> Yalnızca seviye etiketleri görünür; koçluk içeriği ve notlar bu rolde gizlidir.</div>
      <div className="flex flex-wrap gap-2">
        <Segmented value={view} onChange={setView} items={[{ key: "agent", label: "MT bazında" }, { key: "team", label: "Takım bazında" }]} />
        <Segmented value={filter} onChange={setFilter} items={[{ key: "", label: "Tüm seviyeler" }, ...levels.map((l) => ({ key: l.id, label: l.id }))]} />
      </div>
      {view === "agent" ? (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead><tr className="text-left border-b border-outline-variant">{["MT", "Takım lideri", "Seviye"].map((h) => <th key={h} className="px-4 py-3 font-label text-label-sm text-on-surface-muted uppercase">{h}</th>)}</tr></thead>
            <tbody>
              {agents.map((a) => {
                const t = TEAMS.find((x) => x.id === a.teamId);
                return (
                  <tr key={a.id} className="border-b border-outline-variant last:border-0">
                    <td className="px-4 py-3"><PersonLine id={a.id} sub={t?.name} /></td>
                    <td className="px-4 py-3 font-label text-label-lg">{person(t?.leaderId)?.name}</td>
                    <td className="px-4 py-3"><LevelBadge id={currentLevel(a.id)} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {TEAMS.map((t) => {
            const ids = agents.filter((a) => a.teamId === t.id).map((a) => a.id);
            return (
              <Card key={t.id} className="p-5 flex flex-col gap-3">
                <div><p className="font-title text-title-md">{t.name}</p><p className="font-label text-label-sm text-on-surface-muted">TL {person(t.leaderId)?.name} • {ids.length} MT</p></div>
                <LevelDistribution agentIds={ids} />
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Yönetici / Kalite: organizasyon geneli seviye dağılımı
// ═════════════════════════════════════════════════════════════════════════
export function OrgLevelDistribution() {
  const agents = PEOPLE.filter((p) => p.role === "Agent" && p.active !== false);
  const teamOf = (id: string) => TEAMS.find((t) => t.id === PEOPLE.find((p) => p.id === id)?.teamId);
  const groups: { title: string; icon: string; rows: { label: string; sub?: string; ids: string[] }[] }[] = [
    { title: "Lokasyon", icon: "location_on", rows: LOCATIONS.map((l) => ({ label: l.name, ids: agents.filter((a) => teamOf(a.id)?.locationId === l.id).map((a) => a.id) })) },
    { title: "In-house / Outsource", icon: "domain", rows: (["inhouse", "outsource"] as Sourcing[]).map((k) => ({ label: SOURCING_LABEL[k], ids: agents.filter((a) => teamOf(a.id)?.sourcing === k).map((a) => a.id) })) },
    { title: "Takım", icon: "groups", rows: TEAMS.map((t) => ({ label: t.name, sub: `${LOCATIONS.find((l) => l.id === t.locationId)?.name} • ${SOURCING_LABEL[t.sourcing]}`, ids: agents.filter((a) => a.teamId === t.id).map((a) => a.id) })) },
  ];
  return (
    <div className="flex flex-col gap-5">
      <Card className="p-6 flex flex-col gap-3">
        <SectionHead icon="stacked_bar_chart" title={`Organizasyon geneli • ${agents.length} aktif MT`} />
        <LevelDistribution agentIds={agents.map((a) => a.id)} />
      </Card>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {groups.map((g) => (
          <Card key={g.title} className="p-6 flex flex-col gap-4">
            <SectionHead icon={g.icon} title={g.title} color="#2563EB" />
            {g.rows.map((r) => (
              <div key={r.label} className="flex flex-col gap-1.5">
                <div className="flex justify-between"><span className="font-label text-label-lg">{r.label}</span><span className="font-label text-label-sm text-on-surface-muted">{r.ids.length} MT</span></div>
                {r.sub && <span className="font-label text-label-sm text-text-muted -mt-1">{r.sub}</span>}
                <LevelDistribution agentIds={r.ids} compact />
              </div>
            ))}
          </Card>
        ))}
      </div>
    </div>
  );
}
