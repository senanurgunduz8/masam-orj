#!/usr/bin/env node
/**
 * Tek dosyalık (çevrimdışı) Masam için örnek veri kaydedici.
 * Çalışan backend'e (http://localhost:5080) beş demo kullanıcıyla giriş yapar,
 * ekranların kullandığı GET uçlarının cevaplarını `src/static/fixtures.json`
 * dosyasına yazar. Tek dosyalık sürüm bu cevapları backend yerine kullanır.
 *
 * Kullanım: node scripts/record-fixtures.mjs   (backend çalışıyor olmalı)
 */
import { writeFileSync, mkdirSync } from "node:fs";

const API = process.env.API_URL ?? "http://localhost:5080";
const USERS = ["A1001", "TL100", "P001", "Q001", "HQ001"];

async function call(path, token, init = {}) {
  const r = await fetch(`${API}/api/${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (!r.ok) return { __status: r.status };
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

const ymd = (d) => d.toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" });

const out = { recordedAt: new Date().toISOString(), demoUsers: await call("auth/demo-users"), users: {} };

for (const no of USERS) {
  const login = await call("auth/login", null, { method: "POST", body: JSON.stringify({ employeeNo: no, password: "demo" }) });
  const token = login.token;
  const user = login.user;
  const res = {};
  const get = async (p) => { if (!(p in res)) res[p] = await call(p, token); return res[p]; };

  const base = [
    "auth/me", "notifications", "cockpit", "announcements", "announcements/tracking", "kpi/audiences", "kpi/hierarchy",
    "community/badges", "community/pulse/summary", "community/people?q=", "community/feed?take=40&kudosOnly=false", "community/feed?take=40&kudosOnly=true",
    "gamification/rewards", "gamification/wallet", "gamification/redemptions/me", "gamification/redemptions/pending", "gamification/team-league",
    "gamification/leaderboard?scope=team", "gamification/leaderboard?scope=org",
    "shifts/requests", "shifts/training-slots", "trainings/catalog",
  ];
  for (const p of base) await get(p);

  // Ekip vardiyaları: bugünden -3 / +13 gün
  for (let i = -3; i <= 13; i++) { const d = new Date(); d.setDate(d.getDate() + i); await get(`shifts/team?date=${ymd(d)}`); }

  // Kişisel vardiyalar (sorgu parametresi zamana bağlı; tek kayıt tutulur)
  if (user.role === "Agent") {
    const f = new Date(); f.setHours(0, 0, 0, 0); const t = new Date(f.getTime() + 14 * 86400000);
    res["shifts/me"] = await call(`shifts/me?from=${f.toISOString()}&to=${t.toISOString()}`, token);
    for (const s of Array.isArray(res["shifts/me"]) ? res["shifts/me"] : []) await get(`shifts/${s.id}/swap-candidates`);
  }

  // KPI hiyerarşisinde alt kırılımlar
  const h = res["kpi/hierarchy"];
  for (const u of h?.units ?? []) {
    const sub = await get(`kpi/hierarchy?teamId=${u.teamId}`);
    for (const u2 of sub?.units ?? []) await get(`kpi/hierarchy?teamId=${u2.teamId}`);
  }

  // Eski mikro-öğrenme oynatıcısı (Kokpit kartlarından açılan /learning/{id})
  const ids = new Set();
  for (const c of res.cockpit?.actionStream ?? []) { const m = /^\/learning\/([0-9a-f-]{36})/.exec(c.link ?? ""); if (m) ids.add(m[1]); }
  for (const id of ids) await get(`trainings/${id}`);

  for (const k of Object.keys(res)) if (res[k] && typeof res[k] === "object" && "__status" in res[k]) delete res[k];
  out.users[no] = { user, endpoints: res };
  console.log(`${no} (${user.role}): ${Object.keys(res).length} uç kaydedildi`);
}

mkdirSync(new URL("../src/static/", import.meta.url), { recursive: true });
writeFileSync(new URL("../src/static/fixtures.json", import.meta.url), JSON.stringify(out));
console.log("→ src/static/fixtures.json");
