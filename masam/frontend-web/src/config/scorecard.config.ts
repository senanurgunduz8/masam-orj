/**
 * Karnem (MT kişisel KPI karnesi) — TEK yapılandırma noktası.
 *
 * Ağırlıklar, metrik → puan dönüşüm kuralları ve şikâyet cezası yalnızca burada
 * tanımlanır. Hesaplama `src/lib/scorecard.ts` içindedir ve bu dosyadaki değerleri
 * okur; ağırlık/kural değiştirmek için başka bir dosyaya dokunmak gerekmez.
 *
 * ─── Dönüşüm kuralı ──────────────────────────────────────────────────────────
 * Her alt kalem için `best` ve `worst` eşikleri verilir:
 *   - Değer `best` veya daha iyiyse  → ağırlığın %100'ü
 *   - Değer `worst` veya daha kötüyse → %0
 *   - Arada doğrusal (lineer) dağıtılır.
 * `direction: "lower"` ise küçük değer iyidir (best < worst),
 * `direction: "higher"` ise büyük değer iyidir (best > worst).
 *
 * ⚠️ VARSAYIM: Aşağıdaki tüm `best` / `worst` eşikleri ve şikâyet cezası kuralları
 * iş birimi tarafından henüz NETLEŞTİRİLMEDİ. Mock hesaplama için makul tahminlerdir;
 * kesinleştiğinde yalnızca bu dosyadaki sayılar güncellenmelidir.
 */

export type Direction = "higher" | "lower";

export interface ScoreRule {
  direction: Direction;
  /** Bu değer (veya daha iyisi) ağırlığın tamamını alır. */
  best: number;
  /** Bu değer (veya daha kötüsü) 0 puan alır. */
  worst: number;
}

export interface MetricConfig {
  key: string;
  label: string;
  unit: string;
  /** Toplam 100 üzerinden ağırlık. */
  weight: number;
  rule: ScoreRule;
}

export interface ClusterConfig {
  key: string;
  label: string;
  /** Material Symbols ikon adı. */
  icon: string;
  /** Kümenin rengi (ikon, ilerleme çubuğu). */
  color: string;
  /** Toplam 100 üzerinden ağırlık; alt kalem ağırlıklarının toplamına eşit olmalı. */
  weight: number;
  metrics: MetricConfig[];
}

export const SCORECARD_TOTAL = 100;

export const SCORECARD_CLUSTERS: ClusterConfig[] = [
  {
    key: "nps",
    label: "NPS",
    icon: "sentiment_satisfied",
    color: "#00684A",
    weight: 50,
    metrics: [
      {
        key: "nps",
        label: "Müşteri geri bildirimi (NPS)",
        unit: "",
        weight: 50,
        // VARSAYIM: NPS -100..+100 ölçeğinde. 70 ve üzeri tam puan, 0 ve altı 0 puan.
        rule: { direction: "higher", best: 70, worst: 0 },
      },
    ],
  },
  {
    key: "numeric",
    label: "Sayısal veriler",
    icon: "timer",
    color: "#2563EB",
    weight: 30,
    metrics: [
      {
        key: "holdPerCall",
        label: "Çağrı başına ort. hold süresi",
        unit: "sn",
        weight: 6,
        // VARSAYIM: tüm çağrılara bölünmüş hold süresi. ≤15 sn tam puan, ≥60 sn 0 puan.
        rule: { direction: "lower", best: 15, worst: 60 },
      },
      {
        key: "holdRate",
        label: "Hold oranı",
        unit: "%",
        weight: 8,
        // VARSAYIM: hold'a alınan çağrı oranı. ≤%5 tam puan, ≥%25 0 puan.
        rule: { direction: "lower", best: 5, worst: 25 },
      },
      {
        key: "avgHold",
        label: "Ortalama hold süresi",
        unit: "sn",
        weight: 5,
        // VARSAYIM: yalnızca hold'a alınan çağrılardaki ortalama süre. ≤30 sn tam puan, ≥120 sn 0 puan.
        rule: { direction: "lower", best: 30, worst: 120 },
      },
      {
        key: "transferRate",
        label: "Transfer oranı",
        unit: "%",
        weight: 11,
        // VARSAYIM: başka birime aktarılan çağrı oranı. ≤%3 tam puan, ≥%15 0 puan.
        rule: { direction: "lower", best: 3, worst: 15 },
      },
    ],
  },
  {
    key: "quality",
    label: "Hizmet kalitesi",
    icon: "verified",
    color: "#7C3AED",
    weight: 20,
    metrics: [
      {
        key: "speechAnalytics",
        label: "Konuşma analizi skoru",
        unit: "/100",
        weight: 10,
        // VARSAYIM: 0-100 ölçeğinde skor. ≥90 tam puan, ≤50 0 puan.
        rule: { direction: "higher", best: 90, worst: 50 },
      },
      {
        key: "realTime",
        label: "Real time skoru",
        unit: "/100",
        weight: 10,
        // VARSAYIM: 0-100 ölçeğinde skor. ≥90 tam puan, ≤50 0 puan.
        rule: { direction: "higher", best: 90, worst: 50 },
      },
    ],
  },
];

export const COMPLAINT_PENALTY = {
  /** Gelen her şikâyet toplam puandan bu kadar düşer. */
  pointsPerComplaint: 1,
  /**
   * VARSAYIM: Şikâyet cezası için üst sınır yok (null). Bir tavan istenirse
   * buraya sayı yazılır (ör. 10 → en fazla 10 puan düşülür).
   */
  maxPenalty: null as number | null,
  /** VARSAYIM: Net puan bu değerin altına inmez (negatif puan olmaz). */
  netFloor: 0,
};

/**
 * Puan bantları (gösterge rengi ve etiketi). VARSAYIM: eşikler tasarım tercihidir.
 * Yukarıdan aşağı ilk sağlanan bant kullanılır.
 */
export const SCORE_BANDS = [
  { min: 85, label: "Çok iyi", color: "#047857" },
  { min: 70, label: "İyi", color: "#00684A" },
  { min: 50, label: "Gelişmeli", color: "#D97706" },
  { min: 0, label: "Kritik", color: "#B91C1C" },
] as const;
