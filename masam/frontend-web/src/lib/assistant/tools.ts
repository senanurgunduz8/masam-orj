"use client";

/**
 * "Masam'a sor" araçları. YETKİ SINIRI BURADADIR, modelde değil:
 *  1. Her araç `training.permissions.ts` içindeki bir yetkiye ve kapsam kuralına bağlıdır;
 *     rolün yetkisi olmayan araçlar modele HİÇ gösterilmez (`definitions`).
 *  2. Araç çalışırken kişi parametresi rol kapsamına göre doğrulanır
 *     (MT → yalnızca kendisi, TL → yalnızca ekibi, diğerleri → herkes). Kapsam dışı
 *     isteklerde veri değil "kapsam_disi" döner.
 *  3. Alan düzeyinde gizleme: ör. Planlama seviye etiketini görür, koçluk içeriğini görmez;
 *     anonim feedback'lerde kimlik hiç yoktur; müşteri verisi hiçbir araçtan dönmez.
 *  4. Araçlar yalnızca okur; hiçbir işlem yapmaz.
 */
import { useCallback, useMemo } from "react";
import type { Capability } from "@/config/training.permissions";
import { conversationScore, criterionStats, inPeriod, periodLabel, previousPeriod, type Period } from "@/lib/evaluation/scoring";
import { COMPLAINTS_3M, KARNEM_NET } from "@/lib/mock/coaching";
import { LOCATIONS, PEOPLE, SOURCING_LABEL, TEAMS, type Person } from "@/lib/mock/org";
import { shiftFor } from "@/lib/mock/shifts";
import { useQuality } from "@/lib/quality-store";
import { useSettings } from "@/lib/settings-store";
import { useTraining } from "@/lib/training-store";

export interface ToolCard { kind: "score" | "list" | "level"; title: string; value?: string; sub?: string; color?: string; rows?: { label: string; value: string; color?: string }[] }
export interface ToolOutput { data: unknown; card?: ToolCard; link?: { href: string; label: string } }

interface ToolSpec {
  name: string;
  label: string; // kullanıcıya gösterilen "…bakılıyor" metni
  description: string;
  parameters: Record<string, unknown>;
  /** Bu yetki yoksa araç modele hiç gösterilmez. */
  capability?: Capability;
  /** true: yalnızca ekip/organizasyon kapsamı olan roller (MT göremez). */
  needsGroupScope?: boolean;
  run: (args: Record<string, string | undefined>) => ToolOutput;
}

const PERIOD_ENUM = ["bu_ay", "gecen_ay", "bu_ceyrek", "gecen_ceyrek", "bu_yil"];
const periodParam = { type: "string", enum: PERIOD_ENUM, description: "Dönem. Varsayılan bu_ay." };
const personParam = { type: "string", description: "Kişinin adı veya adı-soyadı. Kullanıcı kendisini soruyorsa boş bırak." };

function toPeriod(p?: string): Period {
  const n = new Date();
  const q = Math.floor(n.getMonth() / 3) + 1;
  switch (p) {
    case "gecen_ay": return n.getMonth() === 0 ? { year: n.getFullYear() - 1, quarter: 4, month: 11 } : { year: n.getFullYear(), quarter: Math.floor((n.getMonth() - 1) / 3) + 1, month: n.getMonth() - 1 };
    case "bu_ceyrek": return { year: n.getFullYear(), quarter: q, month: -1 };
    case "gecen_ceyrek": return q === 1 ? { year: n.getFullYear() - 1, quarter: 4, month: -1 } : { year: n.getFullYear(), quarter: q - 1, month: -1 };
    case "bu_yil": return { year: n.getFullYear(), quarter: 0, month: -1 };
    default: return { year: n.getFullYear(), quarter: q, month: n.getMonth() };
  }
}

const norm = (s: string) => s.toLocaleLowerCase("tr-TR").replace(/\s+/g, " ").trim();
const r1 = (n: number | null | undefined) => (n == null ? null : Math.round(n * 10) / 10);
const DENY = (neden: string) => ({ data: { durum: "kapsam_disi", neden } });

export function useAssistantTools() {
  const { viewRole, actorId, access, can, scopeAgents, person, teamName, enrollments, online, classroom, micro } = useTraining();
  const q = useQuality();
  const { criteria, level } = useSettings();
  const cfg = q.cfg;

  const inScope = useCallback((id: string) => scopeAgents.some((a) => a.id === id), [scopeAgents]);

  /** Kişi adını rol kapsamında çözer. Kapsam dışı kişiler için kimlik bilgisi bile döndürülmez. */
  const resolve = useCallback((name?: string): { agent?: Person; error?: ToolOutput } => {
    if (!name || !name.trim()) {
      if (viewRole === "Agent") return { agent: person(actorId) };
      return { error: { data: { durum: "kisi_gerekli", neden: "Hangi müşteri temsilcisini sorduğunu belirt." } } };
    }
    const n = norm(name);
    const all = PEOPLE.filter((p) => p.role === "Agent");
    const matches = all.filter((p) => norm(p.name) === n || norm(p.name).startsWith(n) || norm(p.name).split(" ").includes(n));
    if (viewRole === "Agent") {
      if (matches.length === 1 && matches[0].id === actorId) return { agent: matches[0] };
      return { error: DENY("MT yalnızca kendi verilerini görebilir.") };
    }
    const scoped = matches.filter((m) => inScope(m.id));
    if (!scoped.length) return { error: matches.length ? DENY("Bu kişi kullanıcının kapsamında değil.") : { data: { durum: "bulunamadi" } } };
    if (scoped.length > 1) return { error: { data: { durum: "birden_fazla_eslesme", secenekler: scoped.map((s) => s.name) } } };
    return { agent: scoped[0] };
  }, [viewRole, actorId, person, inScope]);

  const evalLink = (id: string) => (viewRole === "Agent" ? "/evaluation?tab=mine" : `/evaluation?tab=team&agent=${id}`);

  const specs: ToolSpec[] = useMemo(() => [
    {
      name: "puan_ozeti", label: "Çağrı değerlendirme puanına", capability: "eval.view",
      description: "Bir MT'nin konuşma analizi skoru (çağrı değerlendirme), önceki döneme göre değişimi ve en çok düşen/yükselen kriterler. 'Puanım neden düştü' gibi sorular için.",
      parameters: { type: "object", properties: { kisi: personParam, donem: periodParam } },
      run: ({ kisi, donem }) => {
        const { agent, error } = resolve(kisi); if (error) return error;
        const p = toPeriod(donem); const prev = previousPeriod(p)!;
        const evs = q.evalsOf(agent!.id);
        const cur = evs.filter((e) => inPeriod(e.dateIso, p)), before = evs.filter((e) => inPeriod(e.dateIso, prev));
        const cs = conversationScore(cur, cfg), ps = conversationScore(before, cfg);
        const changes = criteria.map((c) => ({ kriter: c.name, simdi: r1(criterionStats(cur, c, cfg).avg), once: r1(criterionStats(before, c, cfg).avg) }))
          .filter((x) => x.simdi != null && x.once != null).map((x) => ({ ...x, fark: r1(x.simdi! - x.once!) }));
        const drops = [...changes].sort((a, b) => (a.fark ?? 0) - (b.fark ?? 0)).slice(0, 3);
        const rises = [...changes].sort((a, b) => (b.fark ?? 0) - (a.fark ?? 0)).slice(0, 2);
        const delta = cs.score != null && ps.score != null ? r1(cs.score - ps.score) : null;
        return {
          data: { kisi: agent!.name, donem: periodLabel(p), skor: cs.score, onceki_donem: periodLabel(prev), onceki_skor: ps.score, degisim: delta, otomatik_ort: r1(cs.auto), takim_lideri_ort: r1(cs.manual), degerlendirme_sayisi: cs.count, en_cok_dusen_kriterler: drops, en_cok_yukselen_kriterler: rises, not: "Skor = (otomatik + takım lideri ortalaması) / 2" },
          card: { kind: "score", title: `${agent!.name} • ${periodLabel(p)}`, value: cs.score?.toLocaleString("tr-TR") ?? "—", sub: delta != null ? `${delta >= 0 ? "▲" : "▼"} ${Math.abs(delta).toLocaleString("tr-TR")} (${periodLabel(prev)})` : undefined, rows: drops.map((d) => ({ label: d.kriter, value: `${(d.fark ?? 0) > 0 ? "+" : ""}${(d.fark ?? 0).toLocaleString("tr-TR")}`, color: (d.fark ?? 0) < 0 ? "#B91C1C" : "#047857" })) },
          link: { href: evalLink(agent!.id), label: "Çağrı Değerlendirme'de aç" },
        };
      },
    },
    {
      name: "kriter_siralamasi", label: "Kriter sıralamasına", capability: "eval.view", needsGroupScope: true,
      description: "Kullanıcının kapsamındaki MT'leri belirli bir değerlendirme kriterinde sıralar (ör. 'ekibimde empati kriteri en düşük kim').",
      parameters: { type: "object", properties: { kriter: { type: "string", description: `Kriter adı. Seçenekler: ${criteria.map((c) => c.name).join(", ")}` }, sira: { type: "string", enum: ["en_dusuk", "en_yuksek"] }, donem: periodParam }, required: ["kriter"] },
      run: ({ kriter, sira, donem }) => {
        const c = criteria.find((x) => norm(x.name).includes(norm(kriter ?? "")) || norm(kriter ?? "").includes(norm(x.name).split(" ")[0]));
        if (!c) return { data: { durum: "kriter_bulunamadi", kriterler: criteria.map((x) => x.name) } };
        const p = toPeriod(donem);
        const rows = scopeAgents.filter((a) => a.active !== false).map((a) => ({ kisi: a.name, ekip: teamName(a.teamId), ortalama: r1(criterionStats(q.evalsOf(a.id).filter((e) => inPeriod(e.dateIso, p)), c, cfg).avg) }))
          .filter((x) => x.ortalama != null).sort((a, b) => (sira === "en_yuksek" ? (b.ortalama ?? 0) - (a.ortalama ?? 0) : (a.ortalama ?? 0) - (b.ortalama ?? 0)));
        return {
          data: { kriter: c.name, donem: periodLabel(p), sira: sira ?? "en_dusuk", kapsam: access.scope === "team" ? "kullanıcının ekibi" : "tüm organizasyon", liste: rows.slice(0, 5) },
          card: { kind: "list", title: `${c.name} • ${sira === "en_yuksek" ? "en yüksek" : "en düşük"}`, rows: rows.slice(0, 5).map((x) => ({ label: x.kisi, value: x.ortalama!.toLocaleString("tr-TR") })) },
          link: { href: "/evaluation?tab=team", label: "Çağrı Değerlendirme'de aç" },
        };
      },
    },
    {
      name: "ekip_puanlari", label: "Ekip puanlarına", capability: "eval.view", needsGroupScope: true,
      description: "Kullanıcının kapsamındaki MT'lerin konuşma analizi skorları (en yüksekten düşüğe). İsteğe bağlı ekip adıyla süzülür.",
      parameters: { type: "object", properties: { ekip: { type: "string", description: `Ekip adı (opsiyonel). ${TEAMS.map((t) => t.name).join(", ")}` }, donem: periodParam } },
      run: ({ ekip, donem }) => {
        const p = toPeriod(donem);
        const t = ekip ? TEAMS.find((x) => norm(x.name).includes(norm(ekip)) || norm(ekip).includes(norm(x.name).split(" ")[0])) : undefined;
        if (ekip && t && !scopeAgents.some((a) => a.teamId === t.id)) return DENY("Bu ekip kullanıcının kapsamında değil.");
        const rows = scopeAgents.filter((a) => a.active !== false && (!t || a.teamId === t.id))
          .map((a) => ({ kisi: a.name, ekip: teamName(a.teamId), skor: q.conversationScoreOf(a.id, (e) => inPeriod(e.dateIso, p)) }))
          .filter((x) => x.skor != null).sort((a, b) => (b.skor ?? 0) - (a.skor ?? 0));
        const team = conversationScore(scopeAgents.filter((a) => !t || a.teamId === t.id).flatMap((a) => q.evalsOf(a.id)).filter((e) => inPeriod(e.dateIso, p)), cfg).score;
        return {
          data: { donem: periodLabel(p), grup_skoru: team, mt_sayisi: rows.length, liste: rows },
          card: { kind: "list", title: `${t?.name ?? (access.scope === "team" ? "Ekibim" : "Tüm MT'ler")} • ${periodLabel(p)}`, value: team?.toLocaleString("tr-TR"), rows: rows.slice(0, 6).map((x) => ({ label: x.kisi, value: x.skor!.toLocaleString("tr-TR") })) },
          link: { href: "/evaluation?tab=team", label: "Çağrı Değerlendirme'de aç" },
        };
      },
    },
    {
      name: "vardiya", label: "Vardiya planına", capability: "view.schedule",
      description: "Bir MT'nin belirli bir gündeki vardiyası, molaları ve o gün eğitimi olup olmadığı.",
      parameters: { type: "object", properties: { kisi: personParam, tarih: { type: "string", description: "'bugun', 'yarin' veya YYYY-AA-GG. Varsayılan bugun." } } },
      run: ({ kisi, tarih }) => {
        const { agent, error } = resolve(kisi); if (error) return error;
        const d = new Date();
        if (tarih === "yarin") d.setDate(d.getDate() + 1);
        else if (tarih && /^\d{4}-\d{2}-\d{2}$/.test(tarih)) { const [y, m, day] = tarih.split("-").map(Number); d.setFullYear(y, m - 1, day); }
        const s = shiftFor(agent!.id, d);
        const ds = d.toDateString();
        const trainings = classroom.filter((c) => c.participantIds.includes(agent!.id) && new Date(c.startIso).toDateString() === ds)
          .map((c) => ({ egitim: c.title, saat: `${new Date(c.startIso).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}–${new Date(c.endIso).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}`, yer: c.room }));
        const day = d.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" });
        return {
          data: { kisi: agent!.name, gun: day, vardiya: s ? `${s.start}–${s.end}` : "vardiya yok (izin/hafta sonu)", molalar: s?.breaks ?? [], egitimler: trainings },
          card: { kind: "list", title: `${agent!.name} • ${day}`, value: s ? `${s.start}–${s.end}` : "Vardiya yok", rows: [...(s?.breaks ?? []).map((b) => ({ label: b.label, value: `${b.start}–${b.end}` })), ...trainings.map((t) => ({ label: `🎓 ${t.egitim}`, value: t.saat, color: "#D97706" }))] },
          link: { href: "/shifts", label: "Vardiya ekranını aç" },
        };
      },
    },
    {
      name: "seviye", label: "Yetkinlik seviyesine",
      description: "Bir MT'nin koçluk yetkinlik seviyesi (M1–M4) ve seviye tanımı.",
      parameters: { type: "object", properties: { kisi: personParam } },
      run: ({ kisi }) => {
        const { agent, error } = resolve(kisi); if (error) return error;
        const l = level(q.currentLevel(agent!.id));
        return {
          data: { kisi: agent!.name, seviye: l?.id ?? "atanmamış", seviye_adi: l?.name, ...(can("coach.viewContent") ? { tanim: l?.summary } : {}) },
          card: { kind: "level", title: agent!.name, value: l?.id ?? "—", sub: l?.name, color: l?.color },
          link: { href: "/coaching", label: "Koçluk ekranını aç" },
        };
      },
    },
    {
      name: "seviye_dagilimi", label: "Seviye dağılımına", needsGroupScope: true,
      description: "Kapsamdaki MT'lerin M1–M4 seviye dağılımı; isteğe bağlı ekip veya seviye ile süzülür (seviye verilirse o seviyedeki kişiler listelenir).",
      parameters: { type: "object", properties: { ekip: { type: "string" }, seviye: { type: "string", enum: ["M1", "M2", "M3", "M4"] } } },
      run: ({ ekip, seviye }) => {
        const t = ekip ? TEAMS.find((x) => norm(x.name).includes(norm(ekip)) || norm(ekip).includes(norm(x.name).split(" ")[0])) : undefined;
        if (ekip && t && !scopeAgents.some((a) => a.teamId === t.id)) return DENY("Bu ekip kullanıcının kapsamında değil.");
        const pool = scopeAgents.filter((a) => a.active !== false && (!t || a.teamId === t.id));
        const counts = ["M1", "M2", "M3", "M4"].map((id) => ({ seviye: id, adet: pool.filter((a) => q.currentLevel(a.id) === id).length }));
        return {
          data: { grup: t?.name ?? "kapsamın tamamı", dagilim: counts, ...(seviye ? { kisiler: pool.filter((a) => q.currentLevel(a.id) === seviye).map((a) => ({ kisi: a.name, ekip: teamName(a.teamId) })) } : {}) },
          card: { kind: "list", title: `Seviye dağılımı • ${t?.name ?? "kapsam"}`, rows: counts.map((c) => ({ label: c.seviye, value: `${c.adet} MT`, color: level(c.seviye)?.color })) },
          link: { href: "/coaching", label: "Koçluk ekranını aç" },
        };
      },
    },
    {
      name: "kocluk_ozeti", label: "Koçluk notlarına", capability: "coach.viewContent",
      description: "Bir MT'nin güçlü yönleri, gelişim alanları ve son koçluk notları.",
      parameters: { type: "object", properties: { kisi: personParam } },
      run: ({ kisi }) => {
        const { agent, error } = resolve(kisi); if (error) return error;
        const since = new Date(); since.setMonth(since.getMonth() - 3);
        const evs = q.evalsOf(agent!.id).filter((e) => new Date(e.dateIso) >= since);
        const st = criteria.map((c) => criterionStats(evs, c, cfg)).filter((s) => s.avg != null).sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));
        const notes = q.notes.filter((n) => n.agentId === agent!.id).map((n) => ({ tur: n.kind === "strength" ? "güçlü yön" : "gelişim alanı", not: n.text }));
        const monthly = q.monthly.filter((m) => m.agentId === agent!.id).slice(0, 2).map((m) => ({ ay: m.month, not: m.text }));
        const ai = can("coach.setLevel") || can("coach.orgDistribution") ? q.suggest(agent!.id) : undefined;
        return {
          data: { kisi: agent!.name, seviye: q.currentLevel(agent!.id), guclu_kriterler: st.slice(0, 3).map((s) => s.criterion.name), gelisim_kriterleri: [...st].reverse().slice(0, 3).map((s) => s.criterion.name), notlar: notes, aylik_notlar: monthly, ...(ai ? { yz_onerisi: ai.reason } : {}) },
          link: { href: "/coaching", label: "Koçluk ekranını aç" },
        };
      },
    },
    {
      name: "egitim_durumu", label: "Eğitim durumuna", capability: "view.progress",
      description: "Bir MT'nin bekleyen/tamamlanan online eğitimleri, yaklaşan sınıf içi eğitimleri ve açık mikro öğrenmeleri.",
      parameters: { type: "object", properties: { kisi: personParam } },
      run: ({ kisi }) => {
        const { agent, error } = resolve(kisi); if (error) return error;
        const es = enrollments.filter((e) => e.agentId === agent!.id);
        const title = (id: string) => online.find((o) => o.id === id)?.title;
        const pending = es.filter((e) => e.status !== "completed").map((e) => ({ egitim: title(e.trainingId), durum: e.status === "in_progress" ? "devam ediyor" : "başlanmadı", son_tarih: e.dueIso?.slice(0, 10) }));
        const upcoming = classroom.filter((c) => c.participantIds.includes(agent!.id) && new Date(c.endIso) > new Date()).map((c) => ({ egitim: c.title, tarih: c.startIso.slice(0, 10), yer: c.room }));
        const openMicro = micro.filter((m) => m.agentId === agent!.id && (m.status === "assigned" || m.status === "in_progress")).map((m) => ({ konu: m.title, son_tarih: m.dueIso.slice(0, 10) }));
        return {
          data: { kisi: agent!.name, bekleyen_online: pending, tamamlanan_online: es.filter((e) => e.status === "completed").length, yaklasan_sinif_ici: upcoming, acik_mikro_ogrenme: openMicro },
          card: { kind: "list", title: `${agent!.name} • eğitimler`, rows: [...pending.map((p) => ({ label: p.egitim ?? "", value: p.durum })), ...upcoming.map((u) => ({ label: `🎓 ${u.egitim}`, value: u.tarih.split("-").reverse().join(".") })), ...openMicro.map((m) => ({ label: `⚡ ${m.konu}`, value: "mikro" }))].slice(0, 6) },
          link: { href: viewRole === "Agent" ? "/learning" : "/learning?tab=tracking", label: "Eğitim ekranını aç" },
        };
      },
    },
    {
      name: "karne", label: "Karnem'e", capability: "eval.view",
      description: "Bir MT'nin Karnem (performans yönetimi) net puanı ve son 3 aydaki şikâyet sayısı. Karnem, çağrı değerlendirmeden farklıdır.",
      parameters: { type: "object", properties: { kisi: personParam } },
      run: ({ kisi }) => {
        const { agent, error } = resolve(kisi); if (error) return error;
        return {
          data: { kisi: agent!.name, karne_net_puan: KARNEM_NET[agent!.id] ?? null, sikayet_son_3_ay: COMPLAINTS_3M[agent!.id] ?? 0, not: "Karnem: NPS %50, sayısal veriler %30, hizmet kalitesi %20; her şikâyet 1 puan düşürür." },
          card: { kind: "score", title: `${agent!.name} • Karnem`, value: KARNEM_NET[agent!.id]?.toLocaleString("tr-TR") ?? "—", sub: `${COMPLAINTS_3M[agent!.id] ?? 0} şikâyet (3 ay)` },
          link: { href: "/", label: "Kokpit'te aç" },
        };
      },
    },
    {
      name: "itirazlar", label: "İtiraz ve geri bildirimlere", capability: "eval.view",
      description: "Çağrı değerlendirme itirazları ve takım lideri geri bildirimleri (kapsamdaki kişiler için).",
      parameters: { type: "object", properties: { durum: { type: "string", enum: ["acik", "tumu"] } } },
      run: ({ durum }) => {
        const list = q.threads.filter((t) => inScope(t.agentId) && (durum !== "acik" || t.status === "open"));
        return {
          data: { adet: list.length, liste: list.slice(0, 8).map((t) => ({ tur: t.kind === "objection" ? "itiraz" : "TL geri bildirimi", kisi: person(t.agentId)?.name, durum: t.status === "open" ? "cevap bekliyor" : "cevaplandı", ilk_mesaj: t.messages[0]?.text })) },
          link: { href: viewRole === "Agent" ? "/evaluation?tab=threads" : "/evaluation?tab=threads", label: "Yazışmaları aç" },
        };
      },
    },
    {
      name: "mikro_gorevler", label: "Mikro öğrenme görevlerine", capability: "view.progress", needsGroupScope: true,
      description: "Kapsamdaki mikro öğrenme görevleri ve sonuçları (bekleyen, tamamlanan, kapatılan).",
      parameters: { type: "object", properties: { durum: { type: "string", enum: ["bekleyen", "tamamlanan", "kapatilan", "tumu"], description: "bekleyen: MT henüz bitirmedi • tamamlanan: MT bitirdi, Kalite'nin kapatmasını bekliyor • kapatilan: Kalite kapattı" } } },
      run: ({ durum }) => {
        const map: Record<string, string[]> = { bekleyen: ["assigned", "in_progress"], tamamlanan: ["completed"], kapatilan: ["closed"] };
        const list = micro.filter((m) => inScope(m.agentId) && (!durum || durum === "tumu" || map[durum]?.includes(m.status)));
        return {
          data: { adet: list.length, liste: list.slice(0, 10).map((m) => ({ kisi: person(m.agentId)?.name, konu: m.topic, durum: { assigned: "bekliyor", in_progress: "devam ediyor", completed: "tamamlandı, kapatılmayı bekliyor", closed: "kapatıldı" }[m.status], skor: m.score ?? "henüz yok" })) },
          link: { href: "/learning?tab=micro", label: "Görevleri aç" },
        };
      },
    },
    {
      name: "organizasyon_ozeti", label: "Organizasyon özetine", capability: "eval.executive",
      description: "Organizasyon geneli çağrı kalitesi: lokasyon, in-house/outsource ve ekip bazında skorlar.",
      parameters: { type: "object", properties: { lokasyon: { type: "string", description: LOCATIONS.map((l) => l.name).join(", ") }, tip: { type: "string", enum: ["inhouse", "outsource"] }, donem: periodParam } },
      run: ({ lokasyon, tip, donem }) => {
        const p = toPeriod(donem); const prev = previousPeriod(p)!;
        const loc = lokasyon ? LOCATIONS.find((l) => norm(l.name) === norm(lokasyon)) : undefined;
        const teams = TEAMS.filter((t) => (!loc || t.locationId === loc.id) && (!tip || t.sourcing === tip));
        const evsOf = (tids: string[], per: Period) => PEOPLE.filter((a) => a.role === "Agent" && tids.includes(a.teamId ?? "")).flatMap((a) => q.evalsOf(a.id)).filter((e) => inPeriod(e.dateIso, per));
        const ids = teams.map((t) => t.id);
        const now = conversationScore(evsOf(ids, p), cfg).score, before = conversationScore(evsOf(ids, prev), cfg).score;
        const perTeam = teams.map((t) => ({ ekip: t.name, lokasyon: LOCATIONS.find((l) => l.id === t.locationId)?.name, tip: SOURCING_LABEL[t.sourcing], skor: conversationScore(evsOf([t.id], p), cfg).score, onceki: conversationScore(evsOf([t.id], prev), cfg).score }));
        const worst = criteria.map((c) => ({ kriter: c.name, simdi: r1(criterionStats(evsOf(ids, p), c, cfg).avg), once: r1(criterionStats(evsOf(ids, prev), c, cfg).avg) }))
          .filter((x) => x.simdi != null && x.once != null).map((x) => ({ ...x, fark: r1(x.simdi! - x.once!) })).sort((a, b) => (a.fark ?? 0) - (b.fark ?? 0)).slice(0, 3);
        return {
          data: { grup: [loc?.name, tip ? SOURCING_LABEL[tip as "inhouse"] : null].filter(Boolean).join(" ") || "tüm organizasyon", donem: periodLabel(p), skor: now, onceki_donem: periodLabel(prev), onceki_skor: before, degisim: now != null && before != null ? r1(now - before) : null, ekipler: perTeam, en_cok_dusen_kriterler: worst },
          card: { kind: "score", title: `${[loc?.name, tip ? SOURCING_LABEL[tip as "inhouse"] : null].filter(Boolean).join(" ") || "Organizasyon"} • ${periodLabel(p)}`, value: now?.toLocaleString("tr-TR") ?? "—", sub: now != null && before != null ? `${now >= before ? "▲" : "▼"} ${Math.abs(r1(now - before)!).toLocaleString("tr-TR")} (${periodLabel(prev)})` : undefined, rows: perTeam.map((t) => ({ label: t.ekip, value: t.skor?.toLocaleString("tr-TR") ?? "—" })) },
          link: { href: "/evaluation?tab=summary", label: "Yönetici özetini aç" },
        };
      },
    },
  ], [resolve, q, cfg, criteria, scopeAgents, teamName, access.scope, classroom, enrollments, online, micro, level, can, person, inScope, viewRole]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Modelin kullanıcıya "şuraya bak" diye önermemesi için rolün erişemediği konular. */
  const TOPIC: Record<string, string> = {
    puan_ozeti: "çağrı değerlendirme puanları", kriter_siralamasi: "kriter sıralamaları", ekip_puanlari: "ekip puanları", vardiya: "vardiyalar",
    seviye: "yetkinlik seviyeleri", seviye_dagilimi: "seviye dağılımı", kocluk_ozeti: "koçluk notları, güçlü yönler ve gelişim alanları",
    egitim_durumu: "eğitim durumu", karne: "Karnem", itirazlar: "itiraz ve geri bildirimler", mikro_gorevler: "mikro öğrenme görevleri", organizasyon_ozeti: "organizasyon geneli özet",
  };

  /** Rolün görebileceği araçlar — model yalnızca bunları bilir. */
  const allowed = useMemo(() => specs.filter((s) => (!s.capability || can(s.capability)) && (!s.needsGroupScope || access.scope !== "self")), [specs, can, access.scope]);

  const definitions = useMemo(() => allowed.map((s) => ({ type: "function", function: { name: s.name, description: s.description, parameters: s.parameters } })), [allowed]);

  /** Aracı çalıştırır. Rolün izni olmayan bir araç istenirse (model uydurduysa bile) veri dönmez. */
  const execute = useCallback((name: string, rawArgs: string): ToolOutput & { label: string } => {
    const spec = allowed.find((s) => s.name === name);
    if (!spec) return { label: name, data: { durum: "yetkisiz", neden: "Bu rolün bu bilgiye erişim yetkisi yok." } };
    let args: Record<string, string | undefined> = {};
    try { args = JSON.parse(rawArgs || "{}"); } catch { /* boş argüman */ }
    try { return { label: spec.label, ...spec.run(args) }; }
    catch { return { label: spec.label, data: { durum: "hata" } }; }
  }, [allowed]);

  const labelOf = useCallback((name: string) => specs.find((s) => s.name === name)?.label ?? name, [specs]);

  /**
   * Çıktı kontrolü: kapsam dışındaki MT adları cevapta geçiyor mu?
   * Kullanıcının kendi yazdığı adlar (ör. "Sena'nın puanı?" sorusuna verilen ret) sızıntı sayılmaz.
   */
  const outOfScopeNames = useCallback((text: string, userText = "") => {
    const t = norm(text), u = norm(userText);
    return PEOPLE.filter((p) => p.role === "Agent" && !inScope(p.id) && t.includes(norm(p.name)) && !u.includes(norm(p.name).split(" ")[0])).map((p) => p.name);
  }, [inScope]);

  const restricted = specs.filter((s) => !allowed.includes(s)).map((s) => TOPIC[s.name]).filter(Boolean).join(", ");

  return { definitions, execute, labelOf, outOfScopeNames, restricted, toolNames: allowed.map((a) => a.name) };
}
