/** MOCK vardiya planı — ekip bazlı standart vardiyalar (asistan ve ileride Vardiya ekranı için). */
import { PEOPLE } from "./org";

interface Pattern { start: string; end: string; breaks: { label: string; start: string; end: string }[] }

const PATTERN: Record<string, Pattern> = {
  t1: { start: "09:00", end: "18:00", breaks: [{ label: "Kısa mola", start: "11:00", end: "11:15" }, { label: "Öğle arası", start: "13:00", end: "13:45" }, { label: "Kısa mola", start: "15:30", end: "15:45" }] },
  t2: { start: "08:00", end: "17:00", breaks: [{ label: "Kısa mola", start: "10:00", end: "10:15" }, { label: "Öğle arası", start: "12:00", end: "12:45" }, { label: "Kısa mola", start: "14:30", end: "14:45" }] },
  t3: { start: "10:00", end: "19:00", breaks: [{ label: "Kısa mola", start: "12:00", end: "12:15" }, { label: "Öğle arası", start: "14:00", end: "14:45" }, { label: "Kısa mola", start: "16:30", end: "16:45" }] },
  t4: { start: "12:00", end: "21:00", breaks: [{ label: "Kısa mola", start: "14:00", end: "14:15" }, { label: "Akşam arası", start: "17:00", end: "17:45" }, { label: "Kısa mola", start: "19:15", end: "19:30" }] },
};

/** Bir MT'nin belirli gündeki vardiyası. VARSAYIM: hafta sonu ve pasif MT'ler için vardiya yok. */
export function shiftFor(agentId: string, date: Date) {
  const p = PEOPLE.find((x) => x.id === agentId);
  if (!p || p.active === false) return null;
  const day = date.getDay();
  if (day === 0 || day === 6) return null;
  return PATTERN[p.teamId ?? "t1"] ?? PATTERN.t1;
}
