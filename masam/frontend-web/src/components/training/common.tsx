"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ROLE_ACCESS, TRAINING_ROLES } from "@/config/training.permissions";
import { COMPETENCIES, type MicroTask, type OnlineEnrollment, type Question, type TrainingType } from "@/lib/mock/training";
import { useTraining } from "@/lib/training-store";
import { Avatar, Button, Card, Icon, Pill, cx } from "@/components/ui";

export const TYPE_META: Record<TrainingType, { label: string; icon: string; color: string }> = {
  online: { label: "Online", icon: "play_circle", color: "#2563EB" },
  classroom: { label: "Sınıf içi", icon: "groups", color: "#D97706" },
  micro: { label: "Mikro öğrenme", icon: "bolt", color: "#7C3AED" },
};

export const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("tr-TR", { weekday: "short", day: "numeric", month: "short" });
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
export const fmtRange = (a: string, b: string) => `${fmtTime(a)}–${fmtTime(b)}`;
export const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();
export const minutesBetween = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
export const durationLabel = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} sa${min % 60 ? ` ${min % 60} dk` : ""}` : `${min} dk`);
export function relDay(iso: string) {
  const d = Math.round((new Date(iso).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
  return d === 0 ? "Bugün" : d === 1 ? "Yarın" : d === -1 ? "Dün" : d > 0 ? `${d} gün sonra` : `${-d} gün önce`;
}

/** Türkçe tamlayan eki: Sena → Sena'nın, Gizem → Gizem'in. */
export function genitive(name: string) {
  const vowels = [...name.toLocaleLowerCase("tr-TR")].filter((c) => "aeıioöuü".includes(c));
  const v = vowels[vowels.length - 1] ?? "e";
  const suf = "aı".includes(v) ? "ın" : "ei".includes(v) ? "in" : "ou".includes(v) ? "un" : "ün";
  return `${name}'${"aeıioöuü".includes(name.slice(-1).toLocaleLowerCase("tr-TR")) ? "n" : ""}${suf}`;
}

/** Geçici demo rol seçici: yalnızca Eğitim modülünün görünümünü değiştirir. */
export function RoleSwitcher() {
  const { viewRole, setViewRole } = useTraining();
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="font-label text-label-sm text-on-surface-muted inline-flex items-center gap-1"><Icon name="science" className="text-[14px]" /> Demo rol</span>
      <div role="radiogroup" aria-label="Görünüm rolü" className="inline-flex p-1 rounded-full bg-surface-muted gap-0.5 flex-wrap">
        {TRAINING_ROLES.map((r) => (
          <button key={r} type="button" role="radio" aria-checked={viewRole === r} onClick={() => setViewRole(r)}
            className={cx("px-3 py-1 rounded-full font-label text-label-sm transition-colors",
              viewRole === r ? "bg-surface-card text-on-surface shadow-sm" : "text-on-surface-muted hover:text-on-surface")}>
            {ROLE_ACCESS[r].label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Tabs<K extends string>({ items, value, onChange }: { items: { key: K; label: string; icon: string; count?: number }[]; value: K; onChange: (k: K) => void }) {
  return (
    <div role="tablist" className="flex gap-1 border-b border-outline-variant overflow-x-auto">
      {items.map((t) => {
        const active = t.key === value;
        return (
          <button key={t.key} role="tab" type="button" aria-selected={active} onClick={() => onChange(t.key)}
            className={cx("inline-flex items-center gap-2 px-4 py-3 -mb-px border-b-2 font-label text-label-lg whitespace-nowrap transition-colors",
              active ? "border-primary text-primary" : "border-transparent text-on-surface-muted hover:text-on-surface")}>
            <Icon name={t.icon} className="text-[20px]" filled={active} />
            {t.label}
            {t.count != null && t.count > 0 && <span className={cx("min-w-5 h-5 px-1.5 rounded-full inline-flex items-center justify-center text-label-sm tabular-nums", active ? "bg-primary text-on-primary" : "bg-surface-muted text-on-surface-muted")}>{t.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Segmented<K extends string>({ items, value, onChange }: { items: { key: K; label: string; count?: number }[]; value: K; onChange: (k: K) => void }) {
  return (
    <div className="inline-flex p-1 rounded-md bg-surface-muted gap-0.5">
      {items.map((t) => (
        <button key={t.key} type="button" onClick={() => onChange(t.key)} aria-pressed={t.key === value}
          className={cx("px-3 py-1.5 rounded font-label text-label-lg transition-colors", t.key === value ? "bg-surface-card shadow-sm text-on-surface" : "text-on-surface-muted hover:text-on-surface")}>
          {t.label}{t.count != null && <span className="ml-1.5 tabular-nums text-on-surface-muted">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function IconTile({ icon, color, size = 40 }: { icon: string; color: string; size?: number }) {
  return (
    <span className="rounded-md flex items-center justify-center shrink-0" style={{ width: size, height: size, background: `${color}1A`, color }}>
      <Icon name={icon} filled className={size >= 44 ? "text-[24px]" : "text-[20px]"} />
    </span>
  );
}

export function Stat({ icon, color, label, value, sub }: { icon: string; color: string; label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <Card className="p-4 flex items-center gap-4">
      <IconTile icon={icon} color={color} size={44} />
      <div className="min-w-0 flex flex-col gap-1">
        <span className="font-label text-label-sm text-on-surface-muted uppercase tracking-wide">{label}</span>
        <span className="font-display text-headline-md tabular-nums leading-none">{value}</span>
        {sub && <span className="font-body text-body-sm text-on-surface-muted">{sub}</span>}
      </div>
    </Card>
  );
}

export function Bar({ value, color = "#00684A", thin }: { value: number; color?: string; thin?: boolean }) {
  return (
    <div className={cx("w-full rounded-full bg-surface-muted overflow-hidden", thin ? "h-1.5" : "h-2")}>
      <div className="h-full rounded-full transition-all duration-surface-enter" style={{ width: `${Math.max(value > 0 ? 3 : 0, Math.min(100, value))}%`, background: color }} />
    </div>
  );
}

export function CompetencyChip({ id, muted }: { id: string; muted?: boolean }) {
  const c = COMPETENCIES.find((x) => x.id === id);
  if (!c) return null;
  return (
    <span className={cx("inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap", muted && "opacity-50")}
      style={{ background: `${c.color}14`, color: c.color }}>
      <Icon name={c.icon} className="text-[14px]" /> {c.name}
    </span>
  );
}

export function TypePill({ type }: { type: TrainingType }) {
  const t = TYPE_META[type];
  return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-label-sm" style={{ background: `${t.color}14`, color: t.color }}><Icon name={t.icon} className="text-[14px]" /> {t.label}</span>;
}

export function OnlineStatusPill({ e }: { e?: OnlineEnrollment }) {
  if (!e) return <Pill tone="neutral">Katalog</Pill>;
  if (e.status === "completed") return <Pill tone="success"><Icon name="check" className="text-[12px]" /> Tamamlandı</Pill>;
  const overdue = e.dueIso && new Date(e.dueIso) < new Date();
  if (e.status === "in_progress") return <Pill tone={overdue ? "error" : "primary"}>{overdue ? "Gecikti" : "Devam ediyor"}</Pill>;
  return <Pill tone={overdue ? "error" : "warning"}>{overdue ? "Gecikti" : "Başlanmadı"}</Pill>;
}

export const MICRO_STATUS: Record<MicroTask["status"], { label: string; tone: "warning" | "primary" | "success" | "neutral" }> = {
  assigned: { label: "Bekliyor", tone: "warning" },
  in_progress: { label: "Devam ediyor", tone: "primary" },
  completed: { label: "Tamamlandı", tone: "success" },
  closed: { label: "Kapatıldı", tone: "neutral" },
};

export function PersonLine({ id, sub, size = 28 }: { id?: string; sub?: ReactNode; size?: number }) {
  const { person } = useTraining();
  const p = person(id);
  if (!p) return null;
  return (
    <div className="flex items-center gap-2 min-w-0">
      <Avatar name={p.name} size={size} />
      <div className="min-w-0">
        <p className="font-label text-label-lg truncate">{p.name}</p>
        {sub && <p className="font-body text-body-sm text-on-surface-muted truncate">{sub}</p>}
      </div>
    </div>
  );
}

export function BackLink({ href = "/learning", label = "Eğitim" }: { href?: string; label?: string }) {
  return <Link href={href} className="inline-flex items-center gap-1 font-label text-label-lg text-on-surface-muted hover:text-on-surface"><Icon name="arrow_back" className="text-[18px]" /> {label}</Link>;
}

/** İçerik görme yetkisi olmayan roller için bilgilendirme. */
export function NoAccess({ text = "Bu rol eğitim içeriklerini göremez." }: { text?: string }) {
  return (
    <Card className="p-10 flex flex-col items-center gap-3 text-center">
      <IconTile icon="lock" color="#475569" size={52} />
      <p className="font-headline text-headline-md">İçerik kapalı</p>
      <p className="font-body text-body-md text-on-surface-muted max-w-md">{text}</p>
    </Card>
  );
}

/** Mock oynatıcı: video / ses / metin içerik. "Oynat" ile kısa bir ilerleme simüle edilir. */
export function MockPlayer({ kind, title, text, done, onDone, disabled }: { kind: "video" | "ses" | "okuma" | "metin"; title: string; text?: string; done?: boolean; onDone?: () => void; disabled?: boolean }) {
  const [p, setP] = useState(done ? 100 : 0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  useEffect(() => { if (done) setP(100); }, [done]);
  const play = () => {
    if (timer.current || disabled) return;
    timer.current = setInterval(() => setP((v) => {
      const n = Math.min(100, v + 8);
      if (n >= 100 && timer.current) { clearInterval(timer.current); timer.current = null; onDone?.(); }
      return n;
    }), 120);
  };
  if (kind === "okuma" || kind === "metin") {
    return (
      <div className="rounded-md border border-outline-variant bg-surface-subtle p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2 text-on-surface-muted"><Icon name="article" className="text-[20px]" /><span className="font-label text-label-lg">{title}</span></div>
        <p className="font-body text-body-md text-on-surface-subtle leading-relaxed">{text ?? "Bu bölüm okuma materyalidir. İçerik örnek (mock) olarak gösterilmektedir; gerçek içerik eğitim yönetim sisteminden gelecektir."}</p>
        {onDone && !disabled && <div className="flex justify-end">{done ? <Pill tone="success"><Icon name="check" className="text-[12px]" /> Okundu</Pill> : <Button onClick={onDone}><Icon name="done" className="text-[18px]" /> Okudum</Button>}</div>}
      </div>
    );
  }
  const audio = kind === "ses";
  return (
    <div className={cx("rounded-md overflow-hidden", audio ? "bg-[#1E293B]" : "bg-[#0F172A]")}>
      <div className={cx("relative flex items-center justify-center", audio ? "h-32" : "aspect-video")}>
        {audio
          ? <div className="flex items-end gap-1 h-12">{Array.from({ length: 28 }).map((_, i) => <span key={i} className="w-1.5 rounded-full bg-white/30" style={{ height: `${20 + ((i * 37) % 80)}%`, background: i / 28 * 100 < p ? "#F59E0B" : undefined }} />)}</div>
          : <Icon name="movie" className="text-[64px] text-white/15" />}
        {p < 100 && !disabled && (
          <button type="button" onClick={play} aria-label="Oynat" className="absolute inset-0 flex items-center justify-center group">
            <span className="w-16 h-16 rounded-full bg-white/90 group-hover:bg-white flex items-center justify-center shadow-lg"><Icon name="play_arrow" className="text-[36px] text-[#0F172A]" filled /></span>
          </button>
        )}
        {p >= 100 && <span className="absolute top-3 right-3"><Pill tone="success"><Icon name="check" className="text-[12px]" /> İzlendi</Pill></span>}
      </div>
      <div className="px-4 py-3 flex items-center gap-3">
        <Icon name={audio ? "headphones" : "smart_display"} className="text-[18px] text-white/60" />
        <span className="font-label text-label-lg text-white/90 flex-1 truncate">{title}</span>
        <div className="w-32 h-1 rounded-full bg-white/20 overflow-hidden"><div className="h-full bg-[#F59E0B]" style={{ width: `${p}%` }} /></div>
      </div>
    </div>
  );
}

/** Çoktan seçmeli sınav. `readOnly` ise doğru cevaplar işaretli gösterilir (Kalite/Yönetici). */
export function Quiz({ questions, onSubmit, submitLabel = "Gönder", readOnly }: { questions: Question[]; onSubmit?: (a: Record<string, number>) => void; submitLabel?: string; readOnly?: boolean }) {
  const [a, setA] = useState<Record<string, number>>({});
  const ready = questions.every((q) => a[q.id] != null);
  return (
    <div className="flex flex-col gap-5">
      {questions.map((q, i) => (
        <fieldset key={q.id} className="flex flex-col gap-2">
          <legend className="font-label text-label-lg mb-2"><span className="text-on-surface-muted tabular-nums mr-1">{i + 1}.</span> {q.text}</legend>
          {q.options.map((o, oi) => {
            const sel = a[q.id] === oi;
            const correct = readOnly && oi === q.correct;
            return (
              <label key={oi} className={cx("flex items-center gap-3 p-3 rounded-md border transition-colors",
                readOnly ? "cursor-default" : "cursor-pointer hover:bg-surface-subtle",
                sel ? "border-primary bg-primary-container/50" : correct ? "border-success bg-success-container" : "border-outline-variant")}>
                <input type="radio" name={q.id} className="text-primary focus:ring-primary" disabled={readOnly} checked={readOnly ? correct : sel} onChange={() => setA((x) => ({ ...x, [q.id]: oi }))} />
                <span className="font-body text-body-md">{o}</span>
                {correct && <Icon name="check_circle" filled className="ml-auto text-[18px] text-success" />}
              </label>
            );
          })}
        </fieldset>
      ))}
      {!readOnly && onSubmit && <div className="flex justify-end"><Button disabled={!ready} onClick={() => onSubmit(a)} className="py-2 px-4"><Icon name="send" className="text-[18px]" /> {submitLabel}</Button></div>}
    </div>
  );
}

export function SectionHead({ icon, title, color = "#00684A", right }: { icon: string; title: string; color?: string; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <div className="flex items-center gap-3">
        <IconTile icon={icon} color={color} size={36} />
        <h2 className="font-headline text-headline-md">{title}</h2>
      </div>
      {right}
    </div>
  );
}

export function EmptyState({ icon = "inbox", text }: { icon?: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-on-surface-muted">
      <Icon name={icon} className="text-[32px]" />
      <p className="font-body text-body-md text-center">{text}</p>
    </div>
  );
}

export function Stars({ value, onChange, size = 20 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  return (
    <div className="inline-flex gap-0.5" role={onChange ? "radiogroup" : undefined} aria-label="Puan">
      {[1, 2, 3, 4, 5].map((v) => (
        <button key={v} type="button" disabled={!onChange} onClick={() => onChange?.(v)} aria-label={`${v} yıldız`}
          className={cx("inline-flex", onChange ? "cursor-pointer" : "cursor-default", v <= value ? "text-amber" : "text-outline")}>
          <Icon name="star" filled className={size >= 24 ? "text-[28px]" : "text-[18px]"} />
        </button>
      ))}
    </div>
  );
}
