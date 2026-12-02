/**
 * MOCK organizasyon verisi — ekipler, lokasyonlar, kişiler. Eğitim, Çağrı
 * Değerlendirme ve Koçluk modülleri aynı organizasyonu paylaşır.
 */
import type { Role } from "@/lib/types";

export type Sourcing = "inhouse" | "outsource";
export interface Location { id: string; name: string }
export interface Team { id: string; name: string; leaderId: string; locationId: string; sourcing: Sourcing }
export interface Person {
  id: string; name: string; role: Role; teamId?: string; title?: string;
  /** İşe giriş tarihi (yyyy-mm-dd) — kıdem buradan hesaplanır. */
  hireDate?: string;
  /** Pasif: ayrılmış / uzun izinde. */
  active?: boolean;
}

export const LOCATIONS: Location[] = [
  { id: "ist", name: "İstanbul" },
  { id: "ank", name: "Ankara" },
];

export const SOURCING_LABEL: Record<Sourcing, string> = { inhouse: "In-house", outsource: "Outsource" };

export const TEAMS: Team[] = [
  { id: "t1", name: "Kredi Kartı Ekibi", leaderId: "tl1", locationId: "ist", sourcing: "inhouse" },
  { id: "t2", name: "Bireysel Bankacılık Ekibi", leaderId: "tl2", locationId: "ist", sourcing: "inhouse" },
  { id: "t3", name: "Kart Destek Ekibi", leaderId: "tl3", locationId: "ank", sourcing: "outsource" },
  { id: "t4", name: "Dijital Kanallar Ekibi", leaderId: "tl4", locationId: "ank", sourcing: "inhouse" },
];

const mt = (id: string, name: string, teamId: string, hireDate: string, active = true): Person => ({ id, name, role: "Agent", teamId, hireDate, active });

export const PEOPLE: Person[] = [
  // Ekip 1 — İstanbul, in-house
  mt("a1", "Elif Yılmaz", "t1", "2023-04-10"),
  mt("a2", "Sena Aksoy", "t1", "2025-04-01"),
  mt("a3", "Can Öztürk", "t1", "2026-05-15"),
  mt("a4", "Deniz Şahin", "t1", "2021-09-01"),
  mt("a5", "Ece Arslan", "t1", "2024-11-20"),
  // Ekip 2 — İstanbul, in-house
  mt("a6", "Burcu Demirtaş", "t2", "2022-02-14"),
  mt("a7", "Emre Yalçın", "t2", "2025-08-01"),
  mt("a8", "Gizem Koç", "t2", "2026-02-03"),
  mt("a9", "Oğuz Tan", "t2", "2019-06-17"),
  // Ekip 3 — Ankara, outsource
  mt("a10", "Kaan Polat", "t3", "2025-10-06"),
  mt("a11", "Merve Güneş", "t3", "2024-03-11"),
  mt("a12", "Tolga Erdem", "t3", "2026-07-01"),
  mt("a13", "Seda Kurt", "t3", "2023-01-09", false),
  mt("a14", "Barış Uçar", "t3", "2025-12-01"),
  // Ekip 4 — Ankara, in-house
  mt("a15", "Nazlı Aydemir", "t4", "2020-10-12"),
  mt("a16", "Hakan Er", "t4", "2024-06-24"),
  mt("a17", "İrem Bulut", "t4", "2026-03-16"),
  mt("a18", "Serkan Özer", "t4", "2022-12-05", false),
  // Roller
  { id: "tl1", name: "Burak Demir", role: "TeamLeader", teamId: "t1" },
  { id: "tl2", name: "Ayşe Kaplan", role: "TeamLeader", teamId: "t2" },
  { id: "tl3", name: "Murat Çelik", role: "TeamLeader", teamId: "t3" },
  { id: "tl4", name: "Pınar Ateş", role: "TeamLeader", teamId: "t4" },
  { id: "p1", name: "Selin Kaya", role: "Planning" },
  { id: "q1", name: "Mert Aydın", role: "Quality", title: "Eğitmen" },
  { id: "hq1", name: "Zeynep Arslan", role: "HQ" },
];

/** Kıdem (ay) — bugüne göre. */
export function tenureMonths(p?: Person) {
  if (!p?.hireDate) return 0;
  const h = new Date(p.hireDate), n = new Date();
  return Math.max(0, (n.getFullYear() - h.getFullYear()) * 12 + n.getMonth() - h.getMonth());
}

export const tenureLabel = (m: number) => (m < 12 ? `${m} ay` : `${Math.floor(m / 12)} yıl${m % 12 ? ` ${m % 12} ay` : ""}`);

/** Kıdem grupları (Yönetici filtresi). VARSAYIM: 0-6 ay, 6-12 ay, 1-3 yıl, 3+ yıl. */
export const TENURE_BUCKETS = [
  { id: "0-6", label: "0–6 ay", min: 0, max: 6 },
  { id: "6-12", label: "6–12 ay", min: 6, max: 12 },
  { id: "12-36", label: "1–3 yıl", min: 12, max: 36 },
  { id: "36+", label: "3+ yıl", min: 36, max: Infinity },
];
