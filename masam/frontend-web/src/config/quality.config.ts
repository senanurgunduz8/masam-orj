/**
 * Çağrı Değerlendirme & Koçluk — VARSAYILAN yapılandırma.
 *
 * Kriterler, değerlendirme seçenekleri (barem), kriter ağırlıkları, M1–M4
 * seviye tanımları ve düşük kriter → mikro öğrenme eşleştirmesi burada.
 * Uygulama açılışta bu değerleri `settings-store` içine yükler; Kalite'nin
 * arayüzden yaptığı değişiklikler o store'u (ve tarayıcıda saklanan kopyasını)
 * günceller. "Varsayılana dön" bu dosyaya geri döner.
 */

export interface EvalOption {
  id: string;
  label: string;
  /** 0–100 arası puan. `null` = "Geçerli değil" (hesaba katılmaz). */
  score: number | null;
  color: string;
}
export interface OptionSet { id: string; name: string; options: EvalOption[] }
export interface Criterion { id: string; name: string; description: string; weight: number; optionSetId: string }

/**
 * 5'li barem. VARSAYIM: barem puanları 20/40/60/80/100 olarak eşit aralıklı
 * kabul edildi; kesin puan karşılıkları netleşince yalnızca burası değişir.
 */
export const BAREM: EvalOption[] = [
  { id: "b1", label: "Gelişmesi gerekli", score: 20, color: "#B91C1C" },
  { id: "b2", label: "Gayretli", score: 40, color: "#EA580C" },
  { id: "b3", label: "Başarılı", score: 60, color: "#D97706" },
  { id: "b4", label: "Çok başarılı", score: 80, color: "#65A30D" },
  { id: "b5", label: "Mükemmel", score: 100, color: "#047857" },
];

export const DEFAULT_OPTION_SETS: OptionSet[] = [
  { id: "five", name: "5'li barem", options: BAREM },
  {
    id: "binary", name: "Başarılı / Başarısız / Geçerli değil", options: [
      { id: "ok", label: "Başarılı", score: 100, color: "#047857" },
      { id: "fail", label: "Başarısız", score: 0, color: "#B91C1C" },
      { id: "na", label: "Geçerli değil", score: null, color: "#94A3B8" },
    ],
  },
  {
    id: "yesno", name: "Evet / Hayır", options: [
      { id: "yes", label: "Evet", score: 100, color: "#047857" },
      { id: "no", label: "Hayır", score: 0, color: "#B91C1C" },
    ],
  },
];

/** Varsayılan kriterler — ağırlıklar toplamı 100. */
export const DEFAULT_CRITERIA: Criterion[] = [
  { id: "acilis", name: "Açılış ve selamlama", description: "Standart açılış cümlesi, kurum ve isim beyanı", weight: 10, optionSetId: "five" },
  { id: "ihtiyac", name: "Müşteri ihtiyacının tespiti", description: "Doğru sorularla talebin netleştirilmesi", weight: 20, optionSetId: "five" },
  { id: "iletisim", name: "İletişim ihtiyacı karşılandı mı", description: "Müşterinin talebi ilk temasta çözüldü mü", weight: 20, optionSetId: "five" },
  { id: "bilgi", name: "Doğru ve eksiksiz bilgi", description: "Ürün/işlem bilgisinin doğruluğu", weight: 20, optionSetId: "five" },
  { id: "hiz", name: "Konuşma hızı kuralına uyum", description: "Dakikadaki kelime sayısı hedef aralıkta mı", weight: 10, optionSetId: "five" },
  { id: "empati", name: "Empati ve ses tonu", description: "Nezaket, sabır ve ses tonunun uygunluğu", weight: 10, optionSetId: "five" },
  { id: "dogrulama", name: "Kimlik doğrulama", description: "2 adımlı doğrulamanın eksiksiz yapılması", weight: 5, optionSetId: "binary" },
  { id: "kapanis", name: "Kapanış", description: "Ek ihtiyaç sorusu ve standart kapanış", weight: 5, optionSetId: "five" },
];

// ── Koçluk: yetkinlik seviyeleri ───────────────────────────────────────
export interface LevelDef { id: string; name: string; summary: string; criteria: string[]; color: string }

export const DEFAULT_LEVELS: LevelDef[] = [
  { id: "M1", name: "M1 • Gelişen", color: "#64748B",
    summary: "Kıdemi düşük, gelişim ihtiyacı olan MT. Daha basit çağrılar (ör. şifre işlemleri), standart vardiyalar, lokasyonda ve koç/kontrol desteğiyle çalışır.",
    criteria: ["Kıdem < 6 ay veya değerlendirme skoru < 80", "Yakın koçluk ve kontrol desteği", "Basit işlem çağrıları"] },
  { id: "M2", name: "M2 • Yetkin", color: "#2563EB",
    summary: "Standart ürün ve işlem çağrılarını bağımsız yönetir; skorları istikrarlıdır.",
    criteria: ["Değerlendirme skoru 80–87", "Kıdem 6 ay+", "Şikâyet adedi düşük"] },
  { id: "M3", name: "M3 • Uzman", color: "#7C3AED",
    summary: "Karmaşık ürün sorularını ve satış/elde tutma çağrılarını yönetir; ekip içinde örnek gösterilir.",
    criteria: ["Değerlendirme skoru 87–93", "Kıdem 1 yıl+", "Karne puanı 75+"] },
  { id: "M4", name: "M4 • Usta", color: "#047857",
    summary: "En yetkin MT. Zor müşteriler, itiraz karşılama, şikâyet çözümü ve özel müşteri görüşmeleri.",
    criteria: ["Değerlendirme skoru 93+", "Kıdem 1 yıl+", "Son 3 ayda en fazla 1 şikâyet"] },
];

/** Düşük çıkan kriter için Eğitim modülünde önerilen mikro öğrenme. */
export const CRITERION_MICRO_LINK: Record<string, { title: string; href: string }> = {
  acilis: { title: "Standart açılış cümlesi (3 dk)", href: "/learning?tab=micro" },
  ihtiyac: { title: "Doğru soru sorma teknikleri (4 dk)", href: "/learning?tab=micro" },
  iletisim: { title: "İlk temasta çözüm (4 dk)", href: "/learning?tab=micro" },
  bilgi: { title: "Kart aidatı bilgilendirmesi (4 dk)", href: "/learning?tab=micro" },
  hiz: { title: "Konuşma hızı ve anlaşılırlık (3 dk)", href: "/learning?tab=micro" },
  empati: { title: "Doğru bekletme ve empati (3 dk)", href: "/learning?tab=micro" },
  dogrulama: { title: "Kimlik doğrulama adımları (3 dk)", href: "/learning?tab=micro" },
  kapanis: { title: "Etkili kapanış (2 dk)", href: "/learning?tab=micro" },
};
