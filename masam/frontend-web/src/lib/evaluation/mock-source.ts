/**
 * MOCK değerlendirme kaynağı: son 12 ay için deterministik (her açılışta aynı)
 * otomatik, takım lideri ve real time değerlendirmeleri üretir.
 */
import { DEFAULT_CRITERIA, DEFAULT_OPTION_SETS } from "@/config/quality.config";
import { PEOPLE, TEAMS, tenureMonths } from "@/lib/mock/org";
import type { CallEvaluation, DateRange, EvaluationSource, EvalType } from "./types";

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

/** Bazı MT'ler için hikâyeyi belirgin kılan beceri ayarları. */
const SKILL_OVERRIDE: Record<string, number> = { a1: 0.84, a4: 0.9, a9: 0.94, a15: 0.92, a3: 0.62, a12: 0.58, a8: 0.66 };
/** Kriterlerin genel zorluğu (+ kolay, − zor). */
const CRITERION_EASE: Record<string, number> = { acilis: 0.1, kapanis: 0.05, dogrulama: 0.08, hiz: -0.1, ihtiyac: -0.06, iletisim: -0.03, bilgi: -0.02, empati: 0 };

function generate(): CallEvaluation[] {
  const out: CallEvaluation[] = [];
  const now = new Date();
  const five = DEFAULT_OPTION_SETS.find((o) => o.id === "five")!.options;
  const agents = PEOPLE.filter((p) => p.role === "Agent");

  for (const a of agents) {
    const r = rng(hash(a.id));
    const tenure = tenureMonths(a);
    const skill = SKILL_OVERRIDE[a.id] ?? clamp(0.62 + Math.min(tenure, 48) / 48 * 0.24 + (r() - 0.5) * 0.12, 0.5, 0.95);
    const drift = (r() - 0.4) * 0.012; // aylık eğilim
    const bias = Object.fromEntries(DEFAULT_CRITERIA.map((c) => [c.id, (CRITERION_EASE[c.id] ?? 0) + (r() - 0.5) * 0.16]));
    const hire = a.hireDate ? new Date(a.hireDate) : new Date(2000, 0, 1);
    const leader = TEAMS.find((t) => t.id === a.teamId)?.leaderId;

    for (let i = 11; i >= 0; i--) {
      const mStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      if (mStart < new Date(hire.getFullYear(), hire.getMonth(), 1)) continue;
      // Pasif MT'ler son 3 ayda çağrı almıyor.
      if (a.active === false && i < 3) continue;
      const daysInMonth = new Date(mStart.getFullYear(), mStart.getMonth() + 1, 0).getDate();
      const maxDay = i === 0 ? now.getDate() : daysInMonth;
      const plan: EvalType[] = ["auto", "auto", "auto", "auto", "auto", "auto", "tl", ...(r() > 0.5 ? (["tl"] as EvalType[]) : []), "realtime"];
      plan.forEach((type, k) => {
        const day = 1 + Math.floor(r() * maxDay);
        const d = new Date(mStart.getFullYear(), mStart.getMonth(), day, 9 + Math.floor(r() * 9), Math.floor(r() * 60));
        const monthIdx = 11 - i;
        const results: Record<string, string> = {};
        for (const c of DEFAULT_CRITERIA) {
          // Hikâye: Elif bu ay "Empati ve ses tonu" kriterinde düşüş yaşıyor (TL geri bildirimi örneği).
          const story = a.id === "a1" && c.id === "empati" && i === 0 ? -0.45 : 0;
          const p = skill + bias[c.id] + drift * monthIdx + story + (r() - 0.5) * 0.28 + (type === "tl" ? -0.03 : 0);
          if (c.optionSetId === "binary") results[c.id] = r() < 0.05 ? "na" : r() < clamp(p + 0.12, 0, 0.99) ? "ok" : "fail";
          else results[c.id] = five[clamp(Math.round(p * 5 - 0.9), 0, 4)].id;
        }
        const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
        out.push({
          id: `ev-${a.id}-${monthIdx}-${k}`,
          callId: `${ymd}-${1000 + Math.floor(r() * 9000)}`,
          agentId: a.id, dateIso: d.toISOString(), type,
          evaluatorId: type === "tl" ? leader : undefined,
          results, durationSec: 90 + Math.floor(r() * 420),
        });
      });
    }
  }
  return out.sort((x, y) => y.dateIso.localeCompare(x.dateIso));
}

let cache: CallEvaluation[] | null = null;

export const mockEvaluationSource: EvaluationSource = {
  name: "Mock (örnek veri)",
  async listEvaluations(range: DateRange) {
    cache ??= generate();
    return cache.filter((e) => e.dateIso >= range.fromIso && e.dateIso <= range.toIso);
  },
};
