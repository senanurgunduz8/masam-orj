"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { ROLE_ACCESS } from "@/config/training.permissions";
import { useAssistant, type ChatItem } from "@/lib/assistant/store";
import type { ToolCard } from "@/lib/assistant/tools";
import type { Role } from "@/lib/types";
import { MasamMark } from "./Logo";
import { Icon, cx } from "./ui";

/** Rol ve ekrana göre önerilen sorular. */
const SUGGESTIONS: Record<Role, { all: string[]; byPage?: Record<string, string[]> }> = {
  Agent: {
    all: ["Bu ay neden puanım düştü?", "Yarın vardiyam ne zaman?", "Hangi eğitimlerim bekliyor?"],
    byPage: { "Koçluk": ["Seviyem ne, gelişim alanlarım neler?"], "Kokpitim": ["Karnem kaç, şikâyetim var mı?"] },
  },
  TeamLeader: {
    all: ["Ekibimde empati kriteri en düşük kim?", "Cevap bekleyen itiraz var mı?", "Ekibimin bu ayki puanları nasıl?"],
    byPage: { "Koçluk": ["Ekibimin seviye dağılımı nasıl?"], "Eğitim": ["Can Öztürk'ün bekleyen eğitimleri neler?"] },
  },
  Planning: {
    all: ["Yarın Elif Yılmaz'ın vardiyası ne?", "M3 ve üstü kaç kişi var?", "Kart Destek Ekibinin seviye dağılımı nasıl?"],
  },
  Quality: {
    all: ["Bu ay konuşma hızı kriterinde en düşük 5 kişi kim?", "Tamamlanan ve kapatılmayı bekleyen mikro öğrenmeler hangileri?", "Sena Aksoy'un koçluk özeti nedir?"],
  },
  HQ: {
    all: ["Ankara outsource son çeyrekte nasıl gitti?", "Bu çeyrek en çok düşen kriter hangisi?", "Organizasyonda M4 kaç kişi?"],
  },
};

/** Basit ve güvenli biçimlendirme: **kalın** ve "- " maddeleri (HTML enjekte edilmez). */
function RichText({ text }: { text: string }) {
  const inline = (s: string): ReactNode[] => s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <b key={i}>{part.slice(2, -2)}</b> : <Fragment key={i}>{part}</Fragment>);
  const lines = text.split("\n");
  const out: ReactNode[] = []; let bullets: string[] = [];
  const flush = () => { if (bullets.length) { out.push(<ul key={`u${out.length}`} className="list-disc pl-5 flex flex-col gap-1">{bullets.map((b, i) => <li key={i}>{inline(b)}</li>)}</ul>); bullets = []; } };
  lines.forEach((l) => {
    const m = l.match(/^\s*[-•*]\s+(.*)/);
    if (m) bullets.push(m[1]);
    else { flush(); if (l.trim()) out.push(<p key={`p${out.length}`}>{inline(l.replace(/^#+\s*/, ""))}</p>); }
  });
  flush();
  return <div className="flex flex-col gap-2 font-body text-body-md leading-relaxed">{out}</div>;
}

function Card({ c }: { c: ToolCard }) {
  return (
    <div className="rounded-md border border-outline-variant bg-surface-card p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-label-sm text-on-surface-muted truncate">{c.title}</span>
        {c.kind === "level" && c.value
          ? <span className="h-7 min-w-9 px-1.5 rounded-md inline-flex items-center justify-center font-display text-label-lg text-white" style={{ background: c.color ?? "#64748B" }}>{c.value}</span>
          : c.value && <span className="font-display text-headline-md tabular-nums text-primary">{c.value}</span>}
      </div>
      {c.sub && <span className={cx("font-label text-label-sm", c.sub.startsWith("▼") ? "text-error" : c.sub.startsWith("▲") ? "text-success" : "text-on-surface-muted")}>{c.sub}</span>}
      {c.rows && c.rows.length > 0 && (
        <ul className="flex flex-col divide-y divide-outline-variant">
          {c.rows.map((r, i) => (
            <li key={i} className="flex items-center justify-between gap-3 py-1.5 font-label text-label-sm">
              <span className="truncate">{r.label}</span><span className="tabular-nums font-semibold" style={{ color: r.color }}>{r.value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Message({ m, onRate }: { m: ChatItem; onRate: (r: 1 | -1) => void }) {
  if (m.from === "user") return <div className="self-end max-w-[85%] rounded-lg rounded-br-sm bg-primary text-on-primary px-3.5 py-2.5 font-body text-body-md">{m.text}</div>;
  return (
    <div className="self-start max-w-[95%] flex gap-2">
      <MasamMark size={28} className="mt-0.5" />
      <div className="flex flex-col gap-2 min-w-0">
        <div className={cx("rounded-lg rounded-tl-sm px-3.5 py-2.5", m.blocked ? "bg-warning-container text-on-warning-container" : m.error ? "bg-error-container text-on-error-container" : "bg-surface-subtle")}>
          {m.blocked && <Icon name="shield" className="text-[16px] mr-1" />}<RichText text={m.text} />
        </div>
        {m.cards?.map((c, i) => <Card key={i} c={c} />)}
        {!!m.links?.length && (
          <div className="flex flex-wrap gap-1.5">
            {m.links.map((l) => <Link key={l.href} href={l.href} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-primary/30 text-primary font-label text-label-sm hover:bg-primary-container"><Icon name="open_in_new" className="text-[14px]" />{l.label}</Link>)}
          </div>
        )}
        {!m.error && !m.blocked && (
          <div className="flex items-center gap-2 font-label text-label-sm text-text-muted">
            {!!m.sources?.length && <span className="inline-flex items-center gap-1 truncate"><Icon name="database" className="text-[14px]" />{m.sources.join(", ").toLocaleLowerCase("tr-TR")} bakıldı</span>}
            <span className="ml-auto inline-flex gap-1">
              {([1, -1] as const).map((r) => (
                <button key={r} type="button" aria-label={r === 1 ? "Faydalı" : "Faydalı değil"} onClick={() => onRate(r)}
                  className={cx("w-6 h-6 rounded inline-flex items-center justify-center hover:bg-surface-muted", m.rating === r && "text-primary")}>
                  <Icon name={r === 1 ? "thumb_up" : "thumb_down"} filled={m.rating === r} className="text-[14px]" />
                </button>
              ))}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function AskMasam() {
  const { open, setOpen, items, busy, ask, reset, rate, page, viewRole, scopeLabel, offline } = useAssistant();
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [items, busy]);
  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 50); }, [open]);

  const s = SUGGESTIONS[viewRole];
  const suggestions = [...(s.byPage?.[page] ?? []), ...s.all].slice(0, 4);
  const send = (q: string) => { ask(q); setText(""); };

  return (
    <>
      {!open && (
        <button type="button" onClick={() => setOpen(true)} aria-label="Masam'a sor"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 pl-3 pr-4 h-12 rounded-full bg-primary text-on-primary shadow-lg hover:bg-primary-hover transition-colors">
          <Icon name="auto_awesome" filled className="text-[22px]" />
          <span className="font-label text-label-lg">Masam'a sor</span>
          <kbd className="hidden md:inline font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/15">⌘K</kbd>
        </button>
      )}
      {open && (
        <aside role="dialog" aria-label="Masam'a sor" className="fixed z-50 inset-y-0 right-0 w-full sm:w-[440px] bg-surface-card border-l border-outline-variant shadow-2xl flex flex-col">
          <header className="px-4 py-3 border-b border-outline-variant flex items-center gap-3">
            <span className="w-9 h-9 rounded-md bg-primary text-on-primary flex items-center justify-center"><Icon name="auto_awesome" filled className="text-[20px]" /></span>
            <div className="flex-1 min-w-0">
              <p className="font-headline text-title-md">Masam'a sor</p>
              <p className="font-label text-label-sm text-on-surface-muted truncate inline-flex items-center gap-1"><Icon name="lock" className="text-[12px]" />{ROLE_ACCESS[viewRole].label} • {scopeLabel}</p>
            </div>
            {items.length > 0 && <button type="button" onClick={reset} title="Yeni sohbet" aria-label="Yeni sohbet" className="w-9 h-9 rounded-md hover:bg-surface-subtle inline-flex items-center justify-center text-on-surface-muted"><Icon name="edit_square" className="text-[20px]" /></button>}
            <button type="button" onClick={() => setOpen(false)} aria-label="Kapat" className="w-9 h-9 rounded-md hover:bg-surface-subtle inline-flex items-center justify-center text-on-surface-muted"><Icon name="close" className="text-[22px]" /></button>
          </header>

          <div className="flex-1 overflow-y-auto px-4 py-5 flex flex-col gap-4">
            {items.length === 0 && (
              <div className="flex flex-col gap-4 py-4">
                <div className="flex flex-col items-center text-center gap-2">
                  <MasamMark size={48} />
                  <p className="font-headline text-headline-md">Merhaba, nasıl yardımcı olayım?</p>
                  <p className="font-body text-body-sm text-on-surface-muted max-w-xs">Puanların, vardiyan, eğitimlerin ve koçluk bilgilerin hakkında soru sorabilirsin. Yalnızca rolünün görebildiği verilerle cevap veririm.</p>
                </div>
                <div className="flex flex-col gap-2">
                  {suggestions.map((q) => (
                    <button key={q} type="button" onClick={() => send(q)} className="text-left px-3.5 py-2.5 rounded-md border border-outline-variant hover:border-primary hover:bg-primary-container/40 font-body text-body-md inline-flex items-center gap-2">
                      <Icon name="arrow_outward" className="text-[16px] text-primary" />{q}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {items.map((m) => <Message key={m.id} m={m} onRate={(r) => rate(m.id, r)} />)}
            {busy && (
              <div className="self-start flex items-center gap-2 text-on-surface-muted font-label text-label-sm">
                <MasamMark size={28} /><Icon name="progress_activity" className="animate-spin text-[16px]" />{busy}…
              </div>
            )}
            <div ref={end} />
          </div>

          <form className="p-3 border-t border-outline-variant flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(text); }}>
            <textarea ref={input} rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder="Bir soru sor…" aria-label="Soru"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }}
              className="flex-1 resize-none max-h-32 rounded-md border-outline-variant bg-surface-subtle font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary" />
            <button type="submit" disabled={!text.trim() || !!busy} aria-label="Gönder" className="w-10 h-10 rounded-md bg-primary text-on-primary inline-flex items-center justify-center disabled:opacity-40"><Icon name="send" className="text-[20px]" /></button>
          </form>
          <p className="px-4 pb-2 font-label text-[10px] text-text-muted">{offline
            ? "Çevrimdışı demo: yapay zekâ yerine yetki kontrollü hazır cevaplar. Canlı asistan için Masam sunucusuyla açın."
            : "Yapay zekâ hata yapabilir; kararlarını ilgili ekrandan doğrula. Sorular denetim için kayda alınır."}</p>
        </aside>
      )}
    </>
  );
}
