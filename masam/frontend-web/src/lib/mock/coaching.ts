/**
 * MOCK veri — Koçluk ve değerlendirme etkileşimleri: seviye geçmişi, koçluk
 * notları, şikâyet adetleri, karne puanları, itiraz/geri bildirim yazışmaları.
 */
import { at } from "./training";

export interface LevelDecision { level: string; suggested?: string; decidedById: string; at: string; note?: string }
export interface CoachNote { id: string; agentId: string; kind: "strength" | "development"; text: string; authorId: string; at: string }
export interface MonthlyNote { id: string; agentId: string; month: string; text: string; authorId: string; at: string }
export interface ThreadMessage { authorId: string; text: string; at: string }
export interface Thread {
  id: string;
  /** objection: MT → TL itiraz/geri bildirim • feedback: TL → MT kriter bazlı geri bildirim */
  kind: "objection" | "feedback";
  agentId: string; leaderId: string; evalId?: string; criterionId?: string;
  messages: ThreadMessage[]; status: "open" | "answered"; createdAt: string;
}

/** Son 3 ayda gelen şikâyet adedi. */
export const COMPLAINTS_3M: Record<string, number> = {
  a1: 2, a2: 1, a3: 3, a4: 0, a5: 1, a6: 0, a7: 2, a8: 4, a9: 0,
  a10: 1, a11: 0, a12: 3, a13: 2, a14: 1, a15: 0, a16: 1, a17: 2, a18: 1,
};

/** Karnem net puanı (son dönem). */
export const KARNEM_NET: Record<string, number> = {
  a1: 73.9, a2: 78, a3: 61, a4: 88, a5: 70, a6: 82, a7: 69, a8: 58, a9: 91,
  a10: 72, a11: 80, a12: 55, a13: 66, a14: 71, a15: 89, a16: 75, a17: 63, a18: 68,
};

const lv = (level: string, offset: number, suggested?: string, note?: string): LevelDecision => ({ level, suggested, decidedById: "q1", at: at(offset), note });

/** Seviye geçmişi (son eleman = güncel seviye). */
export const LEVEL_HISTORY: Record<string, LevelDecision[]> = {
  a1: [lv("M1", -900), lv("M2", -400, "M2"), lv("M3", -60, "M3")],
  a2: [lv("M1", -240), lv("M2", -40, "M2")],
  a3: [lv("M1", -150, "M1")],
  a4: [lv("M3", -500), lv("M4", -120, "M4")],
  a5: [lv("M2", -200, "M2")],
  a6: [lv("M2", -600), lv("M3", -90, "M3")],
  a7: [lv("M2", -100, "M1", "Satış performansı nedeniyle M2'de tutuldu.")],
  a8: [lv("M1", -200, "M1")],
  a9: [lv("M3", -1200), lv("M4", -300, "M4")],
  a10: [lv("M1", -90), lv("M2", -20, "M2")],
  a11: [lv("M2", -400, "M2")],
  a12: [lv("M1", -120, "M1")],
  a13: [lv("M2", -500, "M2")],
  a14: [lv("M1", -300, "M1")],
  a15: [lv("M3", -700), lv("M4", -200, "M4")],
  a16: [lv("M2", -300, "M2")],
  a17: [lv("M1", -200, "M1")],
  a18: [lv("M3", -400, "M3")],
};

export const COACH_NOTES: CoachNote[] = [
  { id: "cn1", agentId: "a1", kind: "strength", text: "Kampanya bilgisini müşteriye çok net aktarıyor.", authorId: "tl1", at: at(-20) },
  { id: "cn2", agentId: "a1", kind: "development", text: "Yoğun saatlerde ses tonu sertleşebiliyor; nefes ve tempo çalışalım.", authorId: "q1", at: at(-5) },
  { id: "cn3", agentId: "a3", kind: "development", text: "İhtiyaç tespitinde soru sayısı az; açık uçlu sorular kullanmalı.", authorId: "tl1", at: at(-12) },
  { id: "cn4", agentId: "a8", kind: "development", text: "Doğrulama adımlarını atlama eğilimi var.", authorId: "q1", at: at(-8) },
  { id: "cn5", agentId: "a4", kind: "strength", text: "Zor müşterilerde sakin kalıyor; yeni MT'lere örnek.", authorId: "tl1", at: at(-30) },
];

const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const lastMonth = () => { const d = new Date(); d.setMonth(d.getMonth() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };

export const MONTHLY_NOTES: MonthlyNote[] = [
  { id: "mn1", agentId: "a1", month: lastMonth(), text: "Kasım'da genel skor istikrarlı. Konuşma hızı kriterinde iki çağrıda 'Başarılı'ya düştün; kısa cümlelerle tempoyu koru.", authorId: "q1", at: at(-25) },
  { id: "mn2", agentId: "a1", month: thisMonth(), text: "Bu ay 'Empati ve ses tonu' kriterinde düşüş var. Haftalık birebir görüşmede birlikte çağrı örneklerine bakalım.", authorId: "tl1", at: at(0) },
  { id: "mn3", agentId: "a3", month: lastMonth(), text: "İhtiyaç tespiti ve doğru bilgi kriterlerine odaklanalım; mikro öğrenmeleri tamamla.", authorId: "tl1", at: at(-28) },
  { id: "mn4", agentId: "a12", month: lastMonth(), text: "Kimlik doğrulama hataları devam ediyor. Kontrol listesiyle çalış.", authorId: "q1", at: at(-26) },
];

export const THREADS: Thread[] = [
  { id: "th1", kind: "objection", agentId: "a1", leaderId: "tl1", evalId: "ev-a1-10-6", status: "answered", createdAt: at(-14),
    messages: [
      { authorId: "a1", text: "Bu çağrıda müşteri hattan düştüğü için kapanışı yapamadım; kapanış kriterinin değerlendirme dışı bırakılmasını rica ediyorum.", at: at(-14) },
      { authorId: "tl1", text: "Kaydı kontrol ettim, haklısın. Kalite ekibine düzeltme için ilettim.", at: at(-13) },
    ] },
  { id: "th2", kind: "objection", agentId: "a2", leaderId: "tl1", evalId: "ev-a2-11-6", status: "open", createdAt: at(-1),
    messages: [{ authorId: "a2", text: "Müşteri ihtiyacını ilk dakikada tespit ettim ama 'Gayretli' verilmiş. Tekrar bakabilir misin?", at: at(-1) }] },
  { id: "th3", kind: "objection", agentId: "a3", leaderId: "tl1", evalId: "ev-a3-11-0", status: "open", createdAt: at(0),
    messages: [{ authorId: "a3", text: "Konuşma hızı otomatik ölçümde yüksek çıkmış; müşteri acele ettiği için hızlı konuştum.", at: at(0) }] },
  { id: "th4", kind: "feedback", agentId: "a5", leaderId: "tl1", criterionId: "hiz", status: "answered", createdAt: at(-6),
    messages: [
      { authorId: "tl1", text: "Konuşma hızı kriterinde son iki ayda 'Başarılı'dan 'Gayretli'ye düştün. Bu hafta birlikte bakalım mı?", at: at(-6) },
      { authorId: "a5", text: "Tamam, perşembe öğleden sonra uygunum.", at: at(-5) },
    ] },
];
