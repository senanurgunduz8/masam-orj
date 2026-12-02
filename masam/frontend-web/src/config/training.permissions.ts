/**
 * Eğitim, Çağrı Değerlendirme ve Koçluk — rol/yetki eşleştirmesi için TEK yapılandırma noktası.
 *
 * Bir rolün neyi görüp neyi yapabileceğini değiştirmek için yalnızca bu
 * dosyadaki `ROLE_ACCESS` tablosunu düzenlemek yeterlidir. Arayüz, buton ve
 * sekmeleri doğrudan `can(role, capability)` ile buradan okur; yetkisi olmayan
 * aksiyonların butonları hiç çizilmez.
 */
import type { Role } from "@/lib/types";

export type Capability =
  // ── Görme ──────────────────────────────────────────────
  | "view.content"          // eğitim içerikleri (video, doküman, sınav soruları, ödev metni)
  | "view.catalog"          // online eğitim kataloğu
  | "view.schedule"         // sınıf içi / eğitim takvimi (kim, ne zaman, nerede, ne kadar)
  | "view.progress"         // ilerleme, tamamlama oranları
  | "view.examResults"      // sınav ve test sonuçları
  | "view.attendance"       // devamlılık
  | "view.competencies"     // yetkinlikler
  | "view.interactions"     // soru-cevap, yorum, feedback
  | "view.notices"          // Planlama → Kalite bildirimleri
  | "view.tracking"         // Kalite takip paneli
  // ── Yapma ──────────────────────────────────────────────
  | "act.takeTraining"      // eğitim başlatma/izleme/tamamlama, sınav ve mikro öğrenme çözme
  | "act.submitHomework"
  | "act.ask"               // soru sorma
  | "act.answer"            // soru cevaplama
  | "act.comment"
  | "act.feedback"          // açık/anonim eğitim değerlendirmesi
  | "act.createTraining"    // online, sınıf içi, mikro öğrenme (görev) oluşturma
  | "act.assign"            // tekil / çoklu / ekip bazlı atama
  | "act.uploadMaterial"    // doküman ve ödev yükleme
  | "act.replyFeedback"     // feedback'e cevap verme
  | "act.closeTask"         // mikro öğrenme görevini "kapatıldı" işaretleme
  | "act.sendNotice"        // çakışma / müsaitlik bildirimi gönderme
  | "act.resolveNotice"     // gelen bildirimi "okundu/ele alındı" işaretleme
  // ── Çağrı Değerlendirme ───────────────────────────────
  | "eval.view"             // ekranı ve menüyü görme
  | "eval.ranking"          // genel sıralamadaki yerini görme
  | "eval.objection"        // çağrı bazında TL'ye itiraz / geri bildirim gönderme
  | "eval.replyObjection"   // itirazları cevaplama
  | "eval.startFeedback"    // MT'ye kriter bazlı geri bildirim başlatma
  | "eval.manageCriteria"   // kriter ekleme/çıkarma, seçenek seti ve ağırlık
  | "eval.manageKpi"        // Karnem KPI ağırlıkları ve şikâyet cezası
  | "eval.executive"        // yönetici özeti (lokasyon, in-house/outsource, kıdem…)
  // ── Koçluk ────────────────────────────────────────────
  | "coach.viewContent"     // güçlü yön, gelişim alanı, koçluk notları, sinyaller
  | "coach.addNote"         // koçluk notu / güçlü-gelişim notu ekleme
  | "coach.setLevel"        // M1–M4 etiketleme, YZ önerisini onay/ret
  | "coach.editLevels"      // seviye tanımlarını düzenleme
  | "coach.orgDistribution"; // organizasyon geneli seviye dağılımı

/** Hangi kayıtların görüleceği: kendi, kendi ekibi, herkes. */
export type DataScope = "self" | "team" | "all";

export interface RoleAccess {
  label: string;
  scope: DataScope;
  capabilities: Capability[];
  /** Mikro öğrenme sekmesinin bu roldeki adı (Kalite tarafında "Görev"). */
  microLabel: string;
}

export const ROLE_ACCESS: Record<Role, RoleAccess> = {
  Agent: {
    label: "MT",
    scope: "self",
    microLabel: "Mikro öğrenme",
    capabilities: [
      "view.content", "view.catalog", "view.schedule", "view.progress", "view.examResults", "view.competencies", "view.interactions",
      "act.takeTraining", "act.submitHomework", "act.ask", "act.answer", "act.comment", "act.feedback",
      "eval.view", "eval.ranking", "eval.objection", "coach.viewContent",
    ],
  },
  TeamLeader: {
    label: "Takım Lideri",
    scope: "team",
    microLabel: "Mikro öğrenme",
    // Yalnızca gözlemci: hiçbir "act.*" yetkisi yok.
    capabilities: ["view.content", "view.catalog", "view.schedule", "view.progress", "view.examResults", "view.attendance", "view.competencies",
      // Çağrı değerlendirmede ekibine itiraz cevabı ve geri bildirim; koçlukta not ekleme (seviye değiştiremez).
      "eval.view", "eval.replyObjection", "eval.startFeedback", "coach.viewContent", "coach.addNote"],
  },
  Planning: {
    label: "Planlama",
    scope: "all",
    microLabel: "Mikro öğrenme",
    // İçerik görmez; takvim + yetkinlik + bildirim gönderme. Çağrı Değerlendirme'yi hiç görmez;
    // Koçluk'ta yalnızca seviye etiketlerini salt-okunur görür (coach.viewContent yok).
    capabilities: ["view.schedule", "view.competencies", "act.sendNotice"],
  },
  Quality: {
    label: "Kalite",
    scope: "all",
    microLabel: "Görevler",
    capabilities: [
      "view.content", "view.catalog", "view.schedule", "view.progress", "view.examResults", "view.attendance", "view.competencies",
      "view.interactions", "view.notices", "view.tracking",
      "act.createTraining", "act.assign", "act.uploadMaterial", "act.answer", "act.replyFeedback", "act.closeTask", "act.resolveNotice",
      "eval.view", "eval.manageCriteria", "eval.manageKpi",
      "coach.viewContent", "coach.addNote", "coach.setLevel", "coach.editLevels", "coach.orgDistribution",
    ],
  },
  HQ: {
    label: "Yönetici",
    scope: "all",
    microLabel: "Görevler",
    // Tamamen salt-okunur: her şeyi görür, hiçbir "act.*" yetkisi yok.
    capabilities: [
      "view.content", "view.catalog", "view.schedule", "view.progress", "view.examResults", "view.attendance", "view.competencies",
      "view.interactions", "view.notices", "view.tracking",
      "eval.view", "eval.executive", "coach.viewContent", "coach.orgDistribution",
    ],
  },
};

export const TRAINING_ROLES: Role[] = ["Agent", "TeamLeader", "Planning", "Quality", "HQ"];

export const can = (role: Role, capability: Capability) => ROLE_ACCESS[role].capabilities.includes(capability);
