/**
 * Tek dosyalık (çevrimdışı) Masam için backend taklidi.
 * `fixtures.json` içindeki kayıtlı cevapları döner; tarihleri dosyanın açıldığı
 * güne kaydırır ve sık kullanılan işlemleri (onay, beğeni, talep vb.) bellekte uygular.
 */
import fixtures from "./fixtures.json";
import type { Post, ShiftRequest } from "@/lib/types";

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
interface UserFixture { user: Json; endpoints: Record<string, Json> }
const F = fixtures as unknown as { recordedAt: string; demoUsers: Json[]; users: Record<string, UserFixture> };

const TOKEN_KEY = "masam.token";
const DAY = 86400000;
const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
/** Kayıt gününden bugüne geçen gün sayısı — tüm tarihler bu kadar ileri kaydırılır. */
const DELTA = Math.round((startOfDay(new Date()) - startOfDay(new Date(F.recordedAt))) / DAY);

const ISO = /"(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)"/g;
function shiftDates<T>(v: T): T {
  if (!DELTA) return v;
  return JSON.parse(JSON.stringify(v).replace(ISO, (_, iso: string) => `"${new Date(new Date(iso).getTime() + DELTA * DAY).toISOString()}"`));
}
const ymd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });

/** Kullanıcı başına, tarihleri kaydırılmış ve değiştirilebilir veri kopyası. */
const state: Record<string, Record<string, Json>> = {};
function db(no: string) {
  if (!state[no]) state[no] = shiftDates(structuredClone(F.users[no].endpoints));
  return state[no];
}

export class MockApiError extends Error { constructor(public status: number, message: string) { super(message); } }

function currentNo(): string | null {
  try { const t = localStorage.getItem(TOKEN_KEY); return t?.startsWith("static:") ? t.slice(7) : null; } catch { return null; }
}

function lookup(no: string, path: string): Json {
  const d = db(no);
  if (path in d) return d[path];
  const [base, query = ""] = path.split("?");
  const qs = new URLSearchParams(query);
  if (base === "shifts/me") return d["shifts/me"] ?? [];
  if (base === "shifts/team") {
    // İstenen günü kayıt gününe geri çevir.
    const want = qs.get("date"); if (!want) return [];
    const back = new Date(`${want}T12:00:00`); back.setDate(back.getDate() - DELTA);
    const raw = F.users[no].endpoints[`shifts/team?date=${ymd(back)}`];
    return raw ? shiftDates(raw) : [];
  }
  if (base === "community/people") {
    const q = (qs.get("q") ?? "").toLocaleLowerCase("tr-TR");
    return (d["community/people?q="] ?? []).filter((p: Json) => p.name.toLocaleLowerCase("tr-TR").includes(q));
  }
  if (base === "kpi/hierarchy") return d["kpi/hierarchy"];
  if (base.startsWith("trainings/")) {
    const k = Object.keys(d).find((x) => x.startsWith("trainings/") && x !== "trainings/catalog");
    return k ? d[k] : null;
  }
  return base.endsWith("s") || base.includes("/") ? [] : null;
}

const now = () => new Date().toISOString();
// crypto.randomUUID her tarayıcıda file:// altında bulunmayabilir.
const rid = () => `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;

export async function mockApi(path: string, init?: { method?: string; body?: unknown }): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 60)); // gerçekçi kısa gecikme
  const method = init?.method ?? (init?.body !== undefined ? "POST" : "GET");
  const body = (init?.body ?? {}) as Json;

  if (path === "auth/demo-users") return F.demoUsers;
  if (path === "auth/login") {
    const no = Object.keys(F.users).find((k) => k.toLowerCase() === String(body.employeeNo ?? "").trim().toLowerCase());
    if (!no) throw new MockApiError(401, `Bu demo dosyasında yalnızca şu kullanıcılar var: ${Object.keys(F.users).join(", ")}`);
    localStorage.setItem(TOKEN_KEY, `static:${no}`);
    return { token: `static:${no}`, user: db(no)["auth/me"] ?? F.users[no].user };
  }

  const no = currentNo();
  if (!no || !F.users[no]) throw new MockApiError(401, "Oturum bulunamadı");
  const d = db(no);
  const me = d["auth/me"];
  const meRef = { id: me.id, name: me.fullName, role: me.role, teamName: me.teamName };

  if (method === "GET") return lookup(no, path);

  // ── İşlemler (bellekte) ─────────────────────────────────────────────
  let m: RegExpExecArray | null;
  if (path === "notifications/read-all") {
    if (d.notifications) { d.notifications.unread = 0; d.notifications.items.forEach((n: Json) => (n.read = true)); }
    return {};
  }
  if ((m = /^announcements\/([^/]+)\/ack$/.exec(path))) {
    (d.announcements ?? []).forEach((a: Json) => { if (a.id === m![1]) a.acknowledgedAtUtc = a.readAtUtc = now(); });
    if (d.cockpit) d.cockpit.actionStream = d.cockpit.actionStream.filter((c: Json) => c.id !== `ann-${m![1]}`);
    me.xp += 10;
    return {};
  }
  if (path === "community/pulse") {
    if (d.cockpit) { d.cockpit.pulseAnsweredToday = true; d.cockpit.actionStream = d.cockpit.actionStream.filter((c: Json) => c.id !== "pulse"); }
    me.xp += 5;
    return {};
  }
  if (path === "community/posts" || path === "community/kudos") {
    const kudos = path === "community/kudos";
    const recipient = kudos ? (d["community/people?q="] ?? []).find((p: Json) => p.id === body.recipientId) : undefined;
    const badge = kudos ? (d["community/badges"] ?? []).find((b: Json) => b.code === body.badgeCode) : undefined;
    const p: Post = { id: rid(), type: kudos ? "Kudos" : body.type ?? "Post", author: meRef, recipient, badge, content: kudos ? body.message : body.content, likeCount: 0, likedByMe: false, createdAtUtc: now(), moderationStatus: "Approved" };
    for (const k of ["community/feed?take=40&kudosOnly=false", ...(kudos ? ["community/feed?take=40&kudosOnly=true"] : [])]) d[k] = [p, ...(d[k] ?? [])];
    return p;
  }
  if ((m = /^community\/posts\/([^/]+)\/like$/.exec(path))) {
    let count = 0;
    for (const k of Object.keys(d).filter((x) => x.startsWith("community/feed"))) {
      (d[k] as Json[]).forEach((p) => { if (p.id === m![1]) { p.likedByMe = !p.likedByMe; p.likeCount += p.likedByMe ? 1 : -1; count = p.likeCount; } });
    }
    return count;
  }
  if ((m = /^community\/posts\/([^/]+)\/moderate$/.exec(path))) {
    for (const k of Object.keys(d).filter((x) => x.startsWith("community/feed"))) (d[k] as Json[]).forEach((p) => { if (p.id === m![1]) p.moderationStatus = body.approve ? "Approved" : "Rejected"; });
    return {};
  }
  if ((m = /^gamification\/rewards\/([^/]+)\/redeem$/.exec(path))) {
    const r = (d["gamification/rewards"] ?? []).find((x: Json) => x.id === m![1]);
    if (r && d["gamification/wallet"]) {
      if (d["gamification/wallet"].coins < r.costCoins) throw new MockApiError(400, "Yetersiz coin");
      d["gamification/wallet"].coins -= r.costCoins; me.coins -= r.costCoins;
      d["gamification/redemptions/me"] = [{ id: rid(), user: meRef, reward: r, status: "Pending", createdAtUtc: now() }, ...(d["gamification/redemptions/me"] ?? [])];
    }
    return {};
  }
  if ((m = /^gamification\/redemptions\/([^/]+)\/decision$/.exec(path))) {
    d["gamification/redemptions/pending"] = (d["gamification/redemptions/pending"] ?? []).filter((x: Json) => x.id !== m![1]);
    return {};
  }
  if (path === "shifts/requests") {
    const shift = (d["shifts/me"] ?? []).find((s: Json) => s.id === body.shiftId);
    const req: ShiftRequest = { id: rid(), type: body.type, status: "PendingTeamLeader", requester: meRef, shift: shift ? { id: shift.id, startUtc: shift.startUtc, endUtc: shift.endUtc } as Json : undefined, requestedStartUtc: body.requestedStartUtc, requestedEndUtc: body.requestedEndUtc, reason: body.reason ?? "", createdAtUtc: now() };
    const cur = d["shifts/requests"] ?? { mine: [], toApprove: [] };
    d["shifts/requests"] = { ...cur, mine: [req, ...cur.mine] };
    return req;
  }
  if ((m = /^shifts\/requests\/([^/]+)\/decision$/.exec(path))) {
    const cur = d["shifts/requests"];
    if (cur) d["shifts/requests"] = { ...cur, toApprove: cur.toApprove.filter((x: Json) => x.id !== m![1]) };
    return {};
  }
  if ((m = /^shifts\/training-slots\/([^/]+)$/.exec(path))) {
    d["shifts/training-slots"] = (d["shifts/training-slots"] ?? []).filter((x: Json) => (x.userTrainingId ?? x.id) !== m![1]);
    return {};
  }
  if ((m = /^trainings\/([^/]+)\/complete$/.exec(path))) {
    const answers: number[] = body.answers ?? [];
    me.xp += 50;
    return { passed: true, score: 100, correct: answers.length, total: answers.length, xpAwarded: 50, coinsAwarded: 10, feedback: answers.map((a, i) => ({ index: i, correct: true, answerIndex: a })) };
  }
  // Diğer yazma işlemleri (duyuru yayınlama, eğitim atama…) demo'da başarıyla sonuçlanır.
  return {};
}
