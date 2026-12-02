/**
 * MOCK veri — Performans Yönetimi alanı için. Gerçek API bağlantısı yapılana
 * kadar Kokpit bu sabit değerleri kullanır.
 */
import type { ScorecardInput } from "@/lib/scorecard";

export const MOCK_PERIOD_LABEL = "Aralık 2026 • ay başından beri";

/** MT'nin bu dönemki gerçekleşen değerleri (anahtarlar scorecard.config.ts ile aynı). */
export const MOCK_SCORECARD_INPUT: ScorecardInput = {
  values: {
    nps: 52,
    holdPerCall: 22,
    holdRate: 9,
    avgHold: 48,
    transferRate: 6.5,
    speechAnalytics: 84,
    realTime: 78,
  },
  complaints: 2,
};

/** Son 6 ayın net karne puanı (eskiden yeniye). */
export const MOCK_SCORE_HISTORY: { month: string; score: number }[] = [
  { month: "Tem", score: 64 },
  { month: "Ağu", score: 68 },
  { month: "Eyl", score: 66 },
  { month: "Eki", score: 71 },
  { month: "Kas", score: 73 },
  { month: "Ara", score: 0 }, // Bu ay: karneden hesaplanıp doldurulur.
];

/** Dönem hedefi (net puan). VARSAYIM: 80. */
export const MOCK_SCORE_TARGET = 80;

/** Uzun vadeli kilometre taşları (mock). */
export const MOCK_GOALS: { icon: string; label: string; current: number; target: number; unit: string }[] = [
  { icon: "school", label: "Çeyrek eğitim planı", current: 7, target: 10, unit: "modül" },
  { icon: "psychology", label: "Koçluk görüşmeleri", current: 2, target: 3, unit: "görüşme" },
  { icon: "workspace_premium", label: "Sertifika: Kredi Kartı Uzmanı", current: 60, target: 100, unit: "%" },
];
