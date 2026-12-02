/**
 * MOCK veri — Eğitim modülü. Gerçek API bağlantısı yapılana kadar tüm
 * Eğitim ekranları bu verilerle (ve training-store içindeki oturum içi
 * değişikliklerle) çalışır. Tarihler bugüne göre göreli üretilir.
 */
import type { Role } from "@/lib/types";

// ── Tipler ──────────────────────────────────────────────────────────────
export type TrainingType = "online" | "classroom" | "micro";

export interface Competency { id: string; name: string; icon: string; color: string }
export interface Team { id: string; name: string; leaderId: string }
export interface Person { id: string; name: string; role: Role; teamId?: string; title?: string }
export interface Question { id: string; text: string; options: string[]; correct: number }

export interface Chapter { id: string; title: string; minutes: number; kind: "video" | "okuma" | "ses" }
export interface OnlineTraining {
  id: string; type: "online"; title: string; summary: string; description: string;
  durationMin: number; xp: number; competencyIds: string[]; chapters: Chapter[];
  exam?: { passScore: number; questions: Question[] };
  icon: string; color: string; createdById: string;
}
export interface OnlineEnrollment {
  agentId: string; trainingId: string;
  /** true: Kalite atadı ("Bana atanan"); false: MT katalogdan kendisi başladı. */
  assigned: boolean; assignedIso?: string; dueIso?: string;
  doneChapterIds: string[];
  status: "not_started" | "in_progress" | "completed";
  examScore?: number; examAttempts: number; completedIso?: string;
  lastActivityIso?: string;
  /** Devamlılık: son 14 günde eğitime giriş yapılan gün sayısı. */
  activeDays14: number;
}

export interface DocFile { id: string; name: string; sizeKb: number; kind: "pdf" | "pptx" | "xlsx" | "docx"; uploadedIso: string }
export interface Homework { title: string; description: string; dueIso: string }
export interface ClassroomSession {
  id: string; type: "classroom"; title: string; description: string;
  trainerId: string; room: string; startIso: string; endIso: string;
  xp: number; competencyIds: string[]; participantIds: string[];
  documents: DocFile[]; homework?: Homework;
  submissions: Record<string, { text: string; at: string }>;
  attendance: Record<string, "present" | "absent">;
}

export interface MicroTask {
  id: string; type: "micro"; title: string; topic: string;
  /** Görevin açılma sebebi (ör. şikâyet no). */
  reason: string;
  contentKind: "video" | "ses" | "metin"; content: string; durationMin: number;
  xp: number; competencyIds: string[]; questions: Question[]; passScore: number;
  agentId: string; assignedById: string; assignedIso: string; dueIso: string;
  status: "assigned" | "in_progress" | "completed" | "closed";
  score?: number; completedIso?: string; closedIso?: string;
}

export interface QAItem { id: string; sessionId: string; authorId: string; text: string; at: string; answers: { id: string; authorId: string; text: string; at: string }[] }
export interface CommentItem { id: string; sessionId: string; authorId: string; text: string; at: string }
/**
 * Anonim feedback'te `authorId` HİÇ saklanmaz (undefined) — böylece hiçbir rol,
 * Kalite ve Yönetici dahil, gönderenin kimliğini arayüzde göremez.
 */
export interface FeedbackItem { id: string; sessionId: string; rating: number; text: string; at: string; anonymous: boolean; authorId?: string; reply?: { authorId: string; text: string; at: string } }

export interface PlanningNotice {
  id: string; kind: "conflict" | "availability"; agentId: string; sessionId?: string;
  fromDate?: string; toDate?: string; message: string; senderId: string; at: string; read: boolean;
}

// ── Tarih yardımcıları ─────────────────────────────────────────────────
/** Bugünden `offset` gün sonra, yerel saatle HH:MM. */
export function at(offset: number, hhmm = "09:00"): string {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}
export const ymd = (offset: number) => at(offset).slice(0, 10);

// ── Referans veriler ───────────────────────────────────────────────────
export const COMPETENCIES: Competency[] = [
  { id: "kk", name: "Kredi Kartı Ürünleri", icon: "credit_card", color: "#2563EB" },
  { id: "itiraz", name: "İtiraz Yönetimi", icon: "forum", color: "#D97706" },
  { id: "sikayet", name: "Şikâyet Yönetimi", icon: "support_agent", color: "#B91C1C" },
  { id: "kvkk", name: "KVKK & Bilgi Güvenliği", icon: "shield_lock", color: "#0891B2" },
  { id: "empati", name: "Empatik İletişim", icon: "favorite", color: "#DB2777" },
  { id: "satis", name: "Çapraz Satış", icon: "trending_up", color: "#047857" },
  { id: "dijital", name: "Dijital Kanallar", icon: "smartphone", color: "#7C3AED" },
  { id: "mevzuat", name: "Bankacılık Mevzuatı", icon: "gavel", color: "#475569" },
];

export const TEAMS: Team[] = [
  { id: "t1", name: "Kredi Kartı Ekibi", leaderId: "tl1" },
  { id: "t2", name: "Bireysel Bankacılık Ekibi", leaderId: "tl2" },
];

export const PEOPLE: Person[] = [
  // Ekip 1
  { id: "a1", name: "Elif Yılmaz", role: "Agent", teamId: "t1" },
  { id: "a2", name: "Sena Aksoy", role: "Agent", teamId: "t1" },
  { id: "a3", name: "Can Öztürk", role: "Agent", teamId: "t1" },
  { id: "a4", name: "Deniz Şahin", role: "Agent", teamId: "t1" },
  { id: "a5", name: "Ece Arslan", role: "Agent", teamId: "t1" },
  // Ekip 2
  { id: "a6", name: "Burcu Demirtaş", role: "Agent", teamId: "t2" },
  { id: "a7", name: "Emre Yalçın", role: "Agent", teamId: "t2" },
  { id: "a8", name: "Gizem Koç", role: "Agent", teamId: "t2" },
  { id: "a9", name: "Oğuz Tan", role: "Agent", teamId: "t2" },
  // Roller
  { id: "tl1", name: "Burak Demir", role: "TeamLeader", teamId: "t1" },
  { id: "tl2", name: "Ayşe Kaplan", role: "TeamLeader", teamId: "t2" },
  { id: "p1", name: "Selin Kaya", role: "Planning" },
  { id: "q1", name: "Mert Aydın", role: "Quality", title: "Eğitmen" },
  { id: "hq1", name: "Zeynep Arslan", role: "HQ" },
];

/** Rol seçicide her rol için kullanılan demo kişi. */
export const DEMO_ACTOR: Record<Role, string> = { Agent: "a1", TeamLeader: "tl1", Planning: "p1", Quality: "q1", HQ: "hq1" };

/** Eğitimden bağımsız, önceden sahip olunan yetkinlikler (işe giriş, eski eğitimler). */
export const BASE_COMPETENCIES: Record<string, string[]> = {
  a1: ["kk", "kvkk"], a2: ["kk", "kvkk", "satis"], a3: ["kvkk"], a4: ["kk", "kvkk", "itiraz", "empati"], a5: ["kvkk", "dijital"],
  a6: ["kvkk", "mevzuat"], a7: ["kvkk", "dijital", "satis"], a8: ["kvkk"], a9: ["kvkk", "mevzuat", "empati"],
};

// ── Online eğitimler ───────────────────────────────────────────────────
const q = (id: string, text: string, options: string[], correct: number): Question => ({ id, text, options, correct });

export const ONLINE: OnlineTraining[] = [
  {
    id: "on1", type: "online", title: "Kredi Kartı Ürünleri 360°", summary: "Kart tipleri, limit, faiz ve kampanya kurgusu",
    description: "Bankamızın tüm kredi kartı ailesini, limit ve faiz hesaplamalarını ve aktif kampanyaları uçtan uca öğrenirsin. Gerçek çağrı kayıtlarından örneklerle müşteriye doğru ürünü önermeyi pekiştirir.",
    durationMin: 95, xp: 150, competencyIds: ["kk", "satis"], icon: "credit_card", color: "#2563EB", createdById: "q1",
    chapters: [
      { id: "c1", title: "Kart ailesi ve segmentler", minutes: 20, kind: "video" },
      { id: "c2", title: "Limit ve faiz hesaplama", minutes: 25, kind: "video" },
      { id: "c3", title: "Kampanya kurgusu", minutes: 20, kind: "okuma" },
      { id: "c4", title: "Çağrı örnekleri", minutes: 30, kind: "ses" },
    ],
    exam: { passScore: 70, questions: [
      q("e1", "Asgari ödeme tutarı neye göre hesaplanır?", ["Kart limitine", "Dönem borcuna", "Son harcamaya"], 1),
      q("e2", "Limit artışı talebinde ilk kontrol edilen nedir?", ["Gelir belgesi ve skor", "Kart rengi", "Şube adı"], 0),
      q("e3", "Kampanya katılımı hangi kanaldan onaylanır?", ["Sadece şube", "Mobil, internet ve çağrı merkezi", "Sadece SMS"], 1),
    ] },
  },
  {
    id: "on2", type: "online", title: "KVKK ve Bilgi Güvenliği 2026", summary: "Yıllık zorunlu güncelleme eğitimi",
    description: "Kişisel verilerin korunması kanunu kapsamında çağrı sırasında doğrulama, veri paylaşımı ve kayıt kuralları. Yıllık zorunlu eğitimdir.",
    durationMin: 45, xp: 80, competencyIds: ["kvkk", "mevzuat"], icon: "shield_lock", color: "#0891B2", createdById: "q1",
    chapters: [
      { id: "c1", title: "Temel kavramlar", minutes: 15, kind: "video" },
      { id: "c2", title: "Çağrıda kimlik doğrulama", minutes: 15, kind: "video" },
      { id: "c3", title: "İhlal senaryoları", minutes: 15, kind: "okuma" },
    ],
    exam: { passScore: 80, questions: [
      q("e1", "Müşteri doğrulaması tamamlanmadan hangi bilgi paylaşılabilir?", ["Hesap bakiyesi", "Genel ürün bilgisi", "Son işlemler"], 1),
      q("e2", "Üçüncü kişi adına arayan biri için doğru adım nedir?", ["Bilgiyi vermek", "Vekâlet/yetki kontrolü yapmak", "Çağrıyı kapatmak"], 1),
    ] },
  },
  {
    id: "on3", type: "online", title: "Zor Müşteriyle Empatik İletişim", summary: "Ses tonu, aktif dinleme ve sakinleştirme",
    description: "Gergin müşteri çağrılarında aktif dinleme, yansıtma ve çözüm odaklı dil kullanımı. Rol oyunları ve ses kayıtlarıyla desteklenir.",
    durationMin: 60, xp: 100, competencyIds: ["empati", "sikayet"], icon: "favorite", color: "#DB2777", createdById: "q1",
    chapters: [
      { id: "c1", title: "Aktif dinleme", minutes: 20, kind: "video" },
      { id: "c2", title: "Yansıtma teknikleri", minutes: 20, kind: "ses" },
      { id: "c3", title: "Çözüm dili", minutes: 20, kind: "okuma" },
    ],
  },
  {
    id: "on4", type: "online", title: "Mobil ve İnternet Şubesi Rehberliği", summary: "Müşteriyi dijital kanala yönlendirme",
    description: "Müşterinin işlemini mobil uygulama ve internet şubesinden adım adım tamamlamasına rehberlik etme. Ekran paylaşımı ve sık sorulan sorular.",
    durationMin: 40, xp: 70, competencyIds: ["dijital"], icon: "smartphone", color: "#7C3AED", createdById: "q1",
    chapters: [
      { id: "c1", title: "Mobil uygulama turu", minutes: 15, kind: "video" },
      { id: "c2", title: "Sık sorulan sorular", minutes: 10, kind: "okuma" },
      { id: "c3", title: "Yönlendirme senaryoları", minutes: 15, kind: "video" },
    ],
    exam: { passScore: 70, questions: [
      q("e1", "Şifresini unutan müşteriyi nereye yönlendirirsin?", ["Şubeye", "Mobilde 'Şifremi unuttum' akışına", "E-postaya"], 1),
    ] },
  },
  {
    id: "on5", type: "online", title: "İtiraz Karşılama Teknikleri", summary: "LAER modeli ile itirazı fırsata çevir",
    description: "Dinle–Kabul et–Keşfet–Yanıtla (LAER) modeliyle satış ve elde tutma çağrılarında itirazları yönetme.",
    durationMin: 50, xp: 90, competencyIds: ["itiraz", "satis"], icon: "forum", color: "#D97706", createdById: "q1",
    chapters: [
      { id: "c1", title: "LAER modeli", minutes: 20, kind: "video" },
      { id: "c2", title: "Sık itirazlar", minutes: 15, kind: "okuma" },
      { id: "c3", title: "Canlı örnekler", minutes: 15, kind: "ses" },
    ],
    exam: { passScore: 70, questions: [
      q("e1", "LAER'de ilk adım nedir?", ["Yanıtla", "Dinle", "Keşfet"], 1),
      q("e2", "'Aidat çok yüksek' itirazında en iyi ilk tepki?", ["Hemen indirim teklif etmek", "Endişeyi kabul edip ihtiyacı sormak", "Konuyu değiştirmek"], 1),
    ] },
  },
];

const enr = (agentId: string, trainingId: string, p: Partial<OnlineEnrollment>): OnlineEnrollment => ({
  agentId, trainingId, assigned: true, assignedIso: at(-10), dueIso: at(7), doneChapterIds: [], status: "not_started", examAttempts: 0, activeDays14: 0, ...p,
});

export const ENROLLMENTS: OnlineEnrollment[] = [
  // Elif (a1)
  enr("a1", "on1", { doneChapterIds: ["c1", "c2"], status: "in_progress", lastActivityIso: at(-1), activeDays14: 5 }),
  enr("a1", "on2", { dueIso: at(3), activeDays14: 0 }),
  enr("a1", "on4", { assigned: false, doneChapterIds: ["c1", "c2", "c3"], status: "completed", examScore: 100, examAttempts: 1, completedIso: at(-6), lastActivityIso: at(-6), activeDays14: 3 }),
  // Ekip 1
  enr("a2", "on1", { doneChapterIds: ["c1", "c2", "c3", "c4"], status: "completed", examScore: 87, examAttempts: 1, completedIso: at(-3), lastActivityIso: at(-3), activeDays14: 7 }),
  enr("a2", "on2", { doneChapterIds: ["c1"], status: "in_progress", dueIso: at(3), lastActivityIso: at(-2), activeDays14: 2 }),
  enr("a3", "on1", { doneChapterIds: ["c1"], status: "in_progress", lastActivityIso: at(-8), activeDays14: 1 }),
  enr("a3", "on2", { dueIso: at(3) }),
  enr("a4", "on1", { doneChapterIds: ["c1", "c2", "c3", "c4"], status: "completed", examScore: 67, examAttempts: 2, completedIso: at(-1), lastActivityIso: at(-1), activeDays14: 6 }),
  enr("a4", "on2", { doneChapterIds: ["c1", "c2", "c3"], status: "completed", examScore: 100, examAttempts: 1, completedIso: at(-4), lastActivityIso: at(-4), activeDays14: 4 }),
  enr("a5", "on1", { status: "not_started", activeDays14: 0 }),
  enr("a5", "on2", { doneChapterIds: ["c1", "c2"], status: "in_progress", dueIso: at(3), lastActivityIso: at(0), activeDays14: 4 }),
  // Ekip 2
  enr("a6", "on2", { doneChapterIds: ["c1", "c2", "c3"], status: "completed", examScore: 90, examAttempts: 1, completedIso: at(-5), lastActivityIso: at(-5), activeDays14: 3 }),
  enr("a6", "on3", { doneChapterIds: ["c1"], status: "in_progress", lastActivityIso: at(-1), activeDays14: 3 }),
  enr("a7", "on2", { dueIso: at(3) }),
  enr("a7", "on5", { doneChapterIds: ["c1", "c2"], status: "in_progress", lastActivityIso: at(-2), activeDays14: 4 }),
  enr("a8", "on2", { doneChapterIds: ["c1", "c2", "c3"], status: "completed", examScore: 80, examAttempts: 1, completedIso: at(-2), lastActivityIso: at(-2), activeDays14: 5 }),
  enr("a8", "on3", { status: "not_started" }),
  enr("a9", "on2", { doneChapterIds: ["c1", "c2", "c3"], status: "completed", examScore: 93, examAttempts: 1, completedIso: at(-7), lastActivityIso: at(-7), activeDays14: 2 }),
  enr("a9", "on5", { assigned: false, doneChapterIds: ["c1", "c2", "c3"], status: "completed", examScore: 75, examAttempts: 1, completedIso: at(-9), lastActivityIso: at(-9), activeDays14: 2 }),
];

// ── Sınıf içi eğitimler ────────────────────────────────────────────────
const doc = (id: string, name: string, kind: DocFile["kind"], sizeKb: number, offset = -1): DocFile => ({ id, name, kind, sizeKb, uploadedIso: at(offset, "14:00") });

export const CLASSROOM: ClassroomSession[] = [
  {
    id: "cl1", type: "classroom", title: "Şikâyet Yönetimi Atölyesi", trainerId: "q1",
    description: "Gerçek şikâyet vakaları üzerinden kök neden analizi ve geri kazanım konuşması. Grup çalışması ve rol oyunlarıyla.",
    room: "Eğitim Salonu B • 3. kat", startIso: at(0, "10:00"), endIso: at(0, "12:00"), xp: 120,
    competencyIds: ["sikayet", "empati"], participantIds: ["a1", "a2", "a3", "a6", "a7"],
    documents: [doc("d1", "Atölye sunumu.pdf", "pdf", 2400, 0), doc("d2", "Vaka çalışma kâğıdı.docx", "docx", 180, 0)],
    homework: { title: "Kendi şikâyet vakanı analiz et", description: "Son 2 haftada aldığın bir şikâyet çağrısını kök neden – çözüm – geri kazanım başlıklarıyla 5-6 cümlede anlat.", dueIso: at(3, "18:00") },
    submissions: { a2: { text: "Kart aidatı şikâyeti: kök neden kampanya bilgisinin eksik verilmesi…", at: at(0, "12:30") } },
    attendance: {},
  },
  {
    id: "cl2", type: "classroom", title: "Yeni Kampanya Bilgilendirmesi: Yılbaşı", trainerId: "q1",
    description: "Aralık–Ocak dönemi kart kampanyalarının detayları, uygunluk kuralları ve sık sorulan sorular.",
    room: "Toplantı Odası 2 • 1. kat", startIso: at(3, "14:00"), endIso: at(3, "15:30"), xp: 60,
    competencyIds: ["kk", "satis"], participantIds: ["a1", "a2", "a3", "a4", "a5"],
    documents: [], submissions: {}, attendance: {},
  },
  {
    id: "cl3", type: "classroom", title: "Mevzuat Güncellemesi Q4", trainerId: "q1",
    description: "Son çeyrekte yürürlüğe giren bankacılık mevzuatı değişiklikleri ve çağrı merkezine etkileri.",
    room: "Eğitim Salonu A • 3. kat", startIso: at(6, "09:30"), endIso: at(6, "11:30"), xp: 80,
    competencyIds: ["mevzuat"], participantIds: ["a6", "a7", "a8", "a9", "a1"],
    documents: [], submissions: {}, attendance: {},
  },
  {
    id: "cl4", type: "classroom", title: "Çapraz Satış Masterclass", trainerId: "q1",
    description: "İhtiyaç analizi ile doğru ürünü doğru anda önerme. En başarılı temsilcilerden canlı çağrı analizleri.",
    room: "Eğitim Salonu B • 3. kat", startIso: at(-7, "13:00"), endIso: at(-7, "16:00"), xp: 120,
    competencyIds: ["satis", "itiraz"], participantIds: ["a1", "a2", "a4", "a5", "a7", "a8"],
    documents: [doc("d3", "Masterclass sunumu.pdf", "pdf", 3100, -7), doc("d4", "İhtiyaç analizi soru seti.xlsx", "xlsx", 95, -7)],
    homework: { title: "3 çapraz satış senaryosu yaz", description: "Kendi müşteri profillerinden 3 senaryo için açılış cümlesi ve ürün önerisi yaz.", dueIso: at(-2, "18:00") },
    submissions: {
      a1: { text: "1) Maaş müşterisi + kredi kartı: 'Maaşınız yattığında…'", at: at(-4, "20:10") },
      a4: { text: "Senaryo 1: Emekli müşteri – otomatik ödeme talimatı…", at: at(-3, "11:00") },
      a7: { text: "Öğrenci müşteri için dijital kart önerisi…", at: at(-2, "17:40") },
    },
    attendance: { a1: "present", a2: "present", a4: "present", a5: "absent", a7: "present", a8: "present" },
  },
  {
    id: "cl5", type: "classroom", title: "Dijital Kanal Yönlendirme Pratiği", trainerId: "q1",
    description: "Ekran paylaşımlı müşteri yönlendirme pratikleri.",
    room: "Eğitim Salonu A • 3. kat", startIso: at(-14, "10:00"), endIso: at(-14, "12:00"), xp: 60,
    competencyIds: ["dijital"], participantIds: ["a3", "a5", "a6", "a9"],
    documents: [doc("d5", "Yönlendirme kontrol listesi.pdf", "pdf", 420, -14)], submissions: {},
    attendance: { a3: "present", a5: "present", a6: "absent", a9: "present" },
  },
];

// ── Mikro öğrenme / Görevler ───────────────────────────────────────────
const microQs: Record<string, Question[]> = {
  ucret: [
    q("m1", "Müşteri kart aidatını sorduğunda ilk ne yapmalısın?", ["Genel tarifeyi okumak", "Müşterinin kart tipini ve kampanya durumunu kontrol etmek", "Şubeye yönlendirmek"], 1),
    q("m2", "Yanlış ücret bilgisi verdiğini fark edersen?", ["Çağrıyı kapatmak", "Hemen düzeltip özür dilemek ve kayda geçmek", "Bir sonraki çağrıda söylemek"], 1),
    q("m3", "Aidat iadesi talebinde doğru kanal hangisi?", ["Talep kaydı açmak", "Müşteriye e-posta atmasını söylemek", "Reddetmek"], 0),
  ],
  dogrulama: [
    q("m1", "Kimlik doğrulama kaç adımda tamamlanır?", ["1", "2", "3"], 1),
    q("m2", "Doğrulama tamamlanmadan bakiye paylaşılabilir mi?", ["Evet", "Hayır", "Müşteri ısrar ederse"], 1),
  ],
  bekletme: [
    q("m1", "Müşteriyi beklemeye alırken ne söylemelisin?", ["Hiçbir şey", "Neden ve yaklaşık ne kadar bekleyeceğini", "Sadece 'bir saniye'"], 1),
    q("m2", "Bekletme 60 sn'yi geçerse?", ["Hatta dönüp bilgi vermek", "Beklemeye devam etmek", "Çağrıyı aktarmak"], 0),
  ],
};

const micro = (id: string, agentId: string, kind: "ucret" | "dogrulama" | "bekletme", p: Partial<MicroTask>): MicroTask => {
  const base: Record<string, Pick<MicroTask, "title" | "topic" | "contentKind" | "content" | "durationMin" | "competencyIds">> = {
    ucret: { title: "Kart aidatı bilgilendirmesi", topic: "Yanlış ücret bilgisi", contentKind: "video", durationMin: 4, competencyIds: ["kk", "sikayet"],
      content: "Kart aidatları kart tipine ve kampanyaya göre değişir. Müşteriye tutar söylemeden önce sistemde kart tipini ve aktif kampanyayı kontrol et. Hatalı bilgi verdiysen aynı çağrıda düzelt ve kayda geçir." },
    dogrulama: { title: "Kimlik doğrulama adımları", topic: "Eksik doğrulama", contentKind: "metin", durationMin: 3, competencyIds: ["kvkk"],
      content: "Her çağrıda 2 adımlı doğrulama zorunludur: (1) T.C. kimlik no + doğum tarihi, (2) kayıtlı telefona gelen tek kullanımlık kod veya güvenlik sorusu. Doğrulama tamamlanmadan hesap bilgisi paylaşılmaz." },
    bekletme: { title: "Doğru bekletme (hold) yönetimi", topic: "Uzun bekletme", contentKind: "ses", durationMin: 3, competencyIds: ["empati"],
      content: "Müşteriyi beklemeye almadan önce nedenini ve yaklaşık süreyi söyle. 60 saniyeyi geçen bekletmelerde hatta dönüp bilgi ver. Gereksiz bekletme hold oranını ve müşteri memnuniyetini olumsuz etkiler." },
  };
  return {
    id, type: "micro", ...base[kind], xp: 30, questions: microQs[kind], passScore: 70,
    reason: "", agentId, assignedById: "q1", assignedIso: at(-2), dueIso: at(2), status: "assigned", ...p,
  };
};

export const MICRO: MicroTask[] = [
  micro("mi1", "a1", "ucret", { reason: "Şikâyet #48213 • yanlış aidat tutarı" }),
  micro("mi2", "a1", "bekletme", { reason: "Kalite değerlendirmesi • uzun hold", status: "completed", score: 100, completedIso: at(-1, "15:20") }),
  micro("mi3", "a2", "dogrulama", { reason: "Real time uyarı • doğrulama atlandı", status: "completed", score: 50, completedIso: at(-1, "11:05") }),
  micro("mi4", "a3", "ucret", { reason: "Şikâyet #48190 • yanlış aidat tutarı", status: "in_progress" }),
  micro("mi5", "a6", "bekletme", { reason: "Kalite değerlendirmesi • uzun hold", status: "closed", score: 100, completedIso: at(-5), closedIso: at(-4) }),
  micro("mi6", "a7", "dogrulama", { reason: "Şikâyet #48002 • bilgi paylaşımı", status: "completed", score: 100, completedIso: at(0, "09:40") }),
  micro("mi7", "a9", "ucret", { reason: "Şikâyet #48251 • yanlış aidat tutarı", dueIso: at(-1) }),
];

// ── Etkileşim ──────────────────────────────────────────────────────────
export const QA: QAItem[] = [
  { id: "qa1", sessionId: "cl4", authorId: "a2", text: "Masterclass'taki ihtiyaç analizi sorularını müşteri acele ediyorsa kısaltabilir miyiz?", at: at(-7, "15:10"),
    answers: [{ id: "an1", authorId: "q1", text: "Evet, ilk 3 soru yeterli. Soru setinde kısa versiyonu işaretledim.", at: at(-6, "09:30") }, { id: "an2", authorId: "a4", text: "Ben ilk iki soruyla da iyi sonuç aldım.", at: at(-6, "10:15") }] },
  { id: "qa2", sessionId: "cl1", authorId: "a6", text: "Atölyeye kendi çağrı kaydımızla mı gelmeliyiz?", at: at(-1, "16:00"), answers: [] },
  { id: "qa3", sessionId: "cl4", authorId: "a7", text: "Sunumdaki dönüşüm oranları hangi döneme ait?", at: at(-6, "13:00"), answers: [] },
];

export const COMMENTS: CommentItem[] = [
  { id: "co1", sessionId: "cl4", authorId: "a1", text: "Canlı çağrı analizleri çok faydalıydı, teşekkürler!", at: at(-7, "16:20") },
  { id: "co2", sessionId: "cl4", authorId: "a8", text: "Bir sonraki oturumda dijital ürünlere de değinilebilir.", at: at(-6, "10:00") },
  { id: "co3", sessionId: "cl5", authorId: "a3", text: "Kontrol listesi masamda asılı 🙂", at: at(-13, "09:10") },
];

export const FEEDBACK: FeedbackItem[] = [
  { id: "fb1", sessionId: "cl4", rating: 5, text: "Örnekler gerçek hayattan, hemen uygulayabildim.", at: at(-7, "17:00"), anonymous: false, authorId: "a2",
    reply: { authorId: "q1", text: "Teşekkürler Sena, sonuçlarını merak ediyorum!", at: at(-6, "09:00") } },
  { id: "fb2", sessionId: "cl4", rating: 3, text: "Süre biraz uzundu, araya bir mola daha konabilir.", at: at(-7, "17:30"), anonymous: true },
  { id: "fb3", sessionId: "cl4", rating: 4, text: "Sunum dokümanı önceden paylaşılsa daha iyi hazırlanırdık.", at: at(-6, "08:45"), anonymous: true },
  { id: "fb4", sessionId: "cl5", rating: 4, text: "Pratik odaklı olması güzeldi.", at: at(-14, "12:30"), anonymous: false, authorId: "a9" },
];

export const NOTICES: PlanningNotice[] = [
  { id: "n1", kind: "conflict", agentId: "a2", sessionId: "cl2", message: "Sena'nın eğitimi yılbaşı kampanyası yoğunluğu nedeniyle operasyonel ihtiyaçla çakışıyor. Bir sonraki oturuma alınabilir mi?", senderId: "p1", at: at(-1, "11:20"), read: false },
  { id: "n2", kind: "availability", agentId: "a8", fromDate: ymd(8), toDate: ymd(12), message: "Gizem bu tarihler arasında sabah vardiyasında; 09:00–12:00 arası eğitim alabilir.", senderId: "p1", at: at(-2, "15:45"), read: false },
  { id: "n3", kind: "conflict", agentId: "a7", sessionId: "cl3", message: "Emre'nin eğitim günü yıllık izninin ilk günü ile çakışıyor.", senderId: "p1", at: at(-4, "10:00"), read: true },
];
