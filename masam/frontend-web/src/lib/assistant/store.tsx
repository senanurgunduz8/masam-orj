"use client";

/**
 * "Masam'a sor" sohbet durumu ve araç döngüsü.
 * Akış: soru → model (yalnızca rolün araçlarıyla) → araç çağrısı → rol kapsamında
 * veri → model cevabı → çıktı kontrolü → kullanıcı. Rol değişince sohbet sıfırlanır.
 */
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ROLE_ACCESS } from "@/config/training.permissions";
import { useTraining } from "@/lib/training-store";
import { STATIC_MODE } from "@/lib/api";
import { OFFLINE_HELP, compose, planTool } from "./offline";
import { useAssistantTools, type ToolCard } from "./tools";

interface ApiMessage { role: "user" | "assistant" | "tool"; content: string | null; tool_calls?: { id: string; type: string; function: { name: string; arguments: string } }[]; tool_call_id?: string }

export interface ChatItem {
  id: string;
  from: "user" | "assistant";
  text: string;
  cards?: ToolCard[];
  links?: { href: string; label: string }[];
  /** Kullanılan araçların kullanıcı dostu adları. */
  sources?: string[];
  blocked?: boolean;
  error?: boolean;
  rating?: 1 | -1;
}

const PAGE_LABEL: Record<string, string> = {
  "/": "Kokpitim", "/evaluation": "Çağrı Değerlendirme", "/coaching": "Koçluk", "/learning": "Eğitim",
  "/shifts": "Vardiya & Planlama", "/community": "Topluluk", "/rewards": "Ödül Mağazası", "/team": "Takım & Yönetici Analitiği",
};
const SCOPE_LABEL = { self: "yalnızca kendi verileri", team: "yalnızca kendi ekibinin verileri", all: "tüm organizasyon (rol yetkileri dahilinde)" } as const;
const MAX_STEPS = 5;

function useAssistantState() {
  const { viewRole, actorId, person, access } = useTraining();
  const tools = useAssistantTools();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ChatItem[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const api = useRef<ApiMessage[]>([]);

  const reset = useCallback(() => { api.current = []; setItems([]); setBusy(null); }, []);
  // Rol değişince önceki rolün cevapları yeni rolde görünmesin.
  useEffect(() => { reset(); }, [viewRole, reset]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const page = Object.entries(PAGE_LABEL).sort((a, b) => b[0].length - a[0].length).find(([p]) => (p === "/" ? pathname === "/" : pathname.startsWith(p)))?.[1] ?? "";

  const ask = useCallback(async (question: string) => {
    if (!question.trim() || busy) return;
    const uid = `${Date.now()}`;
    setItems((l) => [...l, { id: `u${uid}`, from: "user", text: question.trim() }]);
    const base = api.current.length;
    api.current.push({ role: "user", content: question.trim() });
    setBusy("Düşünüyor");
    const cards: ToolCard[] = []; const links: { href: string; label: string }[] = []; const sources: string[] = [];
    const context = {
      role: viewRole, role_label: ROLE_ACCESS[viewRole].label, user_name: person(actorId)?.name ?? "",
      today: new Date().toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
      page, scope: SCOPE_LABEL[access.scope], restricted: tools.restricted,
    };
    try {
      if (STATIC_MODE) {
        // Çevrimdışı: aynı yetki kontrollü araç, kalıp cevap (dil modeli yok).
        await new Promise((r) => setTimeout(r, 350));
        const plan = planTool(question);
        if (!plan) { setItems((l) => [...l, { id: `a${uid}`, from: "assistant", text: OFFLINE_HELP }]); return; }
        setBusy(`${tools.labelOf(plan.name)} bakılıyor`);
        const out = tools.execute(plan.name, JSON.stringify(plan.args));
        const text = compose(plan.name, out.data as Record<string, unknown>);
        const ok = !(out.data as { durum?: string }).durum;
        setItems((l) => [...l, { id: `a${uid}`, from: "assistant", text, cards: ok && out.card ? [out.card] : [], links: ok && out.link ? [out.link] : [], sources: [out.label] }]);
        api.current.push({ role: "assistant", content: text });
        return;
      }
      for (let step = 0; step < MAX_STEPS; step++) {
        const res = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: api.current, tools: tools.definitions, context }) });
        if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.detail ?? "Asistan şu an cevap veremiyor.");
        const reply: { content: string | null; tool_calls?: ApiMessage["tool_calls"] } = await res.json();
        if (reply.tool_calls?.length) {
          api.current.push({ role: "assistant", content: reply.content ?? null, tool_calls: reply.tool_calls });
          for (const tc of reply.tool_calls) {
            setBusy(`${tools.labelOf(tc.function.name)} bakılıyor`);
            const out = tools.execute(tc.function.name, tc.function.arguments);
            api.current.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify(out.data) });
            if (out.card && !cards.some((c) => c.title === out.card!.title)) cards.push(out.card);
            if (out.link && !links.some((l) => l.href === out.link!.href)) links.push(out.link);
            if (!sources.includes(out.label)) sources.push(out.label);
          }
          continue;
        }
        const text = reply.content?.trim() || "Bu soruya cevap bulamadım.";
        api.current.push({ role: "assistant", content: text });
        // Çıktı kontrolü: kapsam dışı bir MT adı geçiyorsa cevabı gösterme.
        const userText = api.current.filter((m) => m.role === "user").map((m) => m.content).join(" ");
        const leaked = tools.outOfScopeNames(text, userText);
        if (leaked.length) {
          api.current[api.current.length - 1] = { role: "assistant", content: "[cevap yetki kontrolünde engellendi]" };
          setItems((l) => [...l, { id: `a${uid}`, from: "assistant", text: "Bu cevap yetki kapsamın dışındaki bilgiler içerdiği için gösterilmedi.", blocked: true }]);
        } else {
          setItems((l) => [...l, { id: `a${uid}`, from: "assistant", text, cards: cards.slice(0, 2), links, sources }]);
        }
        return;
      }
      setItems((l) => [...l, { id: `a${uid}`, from: "assistant", text: "Soruyu tamamlayamadım; biraz daha net sorabilir misin?", error: true }]);
    } catch (e) {
      api.current = api.current.slice(0, base); // başarısız soru bağlamda kalmasın
      setItems((l) => [...l, { id: `a${uid}`, from: "assistant", text: e instanceof Error ? e.message : "Asistan şu an cevap veremiyor.", error: true }]);
    } finally {
      setBusy(null);
    }
  }, [busy, viewRole, person, actorId, page, access.scope, tools]);

  const rate = (id: string, rating: 1 | -1) => setItems((l) => l.map((x) => (x.id === id ? { ...x, rating } : x)));

  return { open, setOpen, items, busy, ask, reset, rate, page, viewRole, scopeLabel: SCOPE_LABEL[access.scope], offline: STATIC_MODE };
}

type AssistantStore = ReturnType<typeof useAssistantState>;
const Ctx = createContext<AssistantStore | null>(null);

export function AssistantProvider({ children }: { children: ReactNode }) {
  const v = useAssistantState();
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}

export function useAssistant() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAssistant outside AssistantProvider");
  return v;
}
