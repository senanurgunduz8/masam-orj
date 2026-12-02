const TZ = "Europe/Istanbul";

export const time = (iso?: string) =>
  iso ? new Date(iso).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }) : "";

export const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("tr-TR", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });

export const dateTime = (iso?: string) => (iso ? `${dayLabel(iso)} ${time(iso)}` : "");

export function relative(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "az önce";
  if (diff < 3600) return `${Math.floor(diff / 60)} dk önce`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} sa önce`;
  return `${Math.floor(diff / 86400)} gün önce`;
}

export const num = (n: number, digits = 0) => n.toLocaleString("tr-TR", { maximumFractionDigits: digits, minimumFractionDigits: digits });

export function minutesUntil(iso?: string) {
  if (!iso) return null;
  return Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 60000));
}

export const roleLabel: Record<string, string> = {
  Agent: "Müşteri Temsilcisi", TeamLeader: "Takım Lideri", Planning: "Planlama", Quality: "Kalite & Eğitim", HQ: "Yönetici",
};
export const roleShort: Record<string, string> = { Agent: "MT", TeamLeader: "TL", Planning: "Planlama", Quality: "Kalite", HQ: "Yönetici" };

export const requestTypeLabel: Record<string, string> = { Leave: "İzin", Excuse: "Mazeret", Swap: "Vardiya Takası", BreakMove: "Mola Kaydırma" };
export const requestStatusLabel: Record<string, string> = {
  PendingTeamLeader: "TL ön onayında", PendingPlanning: "Planlama onayında", Approved: "Onaylandı", Rejected: "Reddedildi", Cancelled: "İptal",
};
export const activityLabel: Record<string, string> = { Break: "Mola", Lunch: "Öğle", Training: "Eğitim", Coaching: "Koçluk" };

/** Local Istanbul date (yyyy-mm-dd) for an ISO timestamp. */
export const localDate = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
