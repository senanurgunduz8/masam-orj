"use client";

/**
 * Çalışma zamanı yapılandırması: değerlendirme kriterleri, seçenek setleri,
 * M1–M4 seviye tanımları ve Karnem KPI ağırlıkları. Varsayılanlar
 * `config/quality.config.ts` ve `config/scorecard.config.ts` dosyalarından gelir;
 * Kalite'nin arayüzden yaptığı değişiklikler burada tutulur ve tarayıcıda
 * saklanır (localStorage). Tüm ekranlar ayarları buradan okur.
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { DEFAULT_CRITERIA, DEFAULT_LEVELS, DEFAULT_OPTION_SETS, type Criterion, type LevelDef, type OptionSet } from "@/config/quality.config";
import { COMPLAINT_PENALTY, SCORECARD_CLUSTERS, type ClusterConfig } from "@/config/scorecard.config";

export interface PenaltyConfig { pointsPerComplaint: number; maxPenalty: number | null; netFloor: number }

export interface Settings {
  criteria: Criterion[];
  optionSets: OptionSet[];
  levels: LevelDef[];
  scorecard: ClusterConfig[];
  penalty: PenaltyConfig;
}

const KEY = "masam.settings.v1";
const defaults = (): Settings => ({
  criteria: DEFAULT_CRITERIA, optionSets: DEFAULT_OPTION_SETS, levels: DEFAULT_LEVELS,
  scorecard: SCORECARD_CLUSTERS, penalty: { ...COMPLAINT_PENALTY },
});

function load(): Settings {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) return { ...defaults(), ...JSON.parse(raw) };
  } catch { /* depolama yoksa varsayılanla devam */ }
  return defaults();
}

function useSettingsState() {
  const [s, setS] = useState<Settings>(defaults);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { setS(load()); setLoaded(true); }, []);
  useEffect(() => {
    if (!loaded) return;
    try { window.localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* yok say */ }
  }, [s, loaded]);

  const update = useCallback(<K extends keyof Settings>(k: K, v: Settings[K]) => setS((x) => ({ ...x, [k]: v })), []);
  const reset = useCallback((k?: keyof Settings) => setS((x) => (k ? { ...x, [k]: defaults()[k] } : defaults())), []);
  const optionSet = useCallback((id: string) => s.optionSets.find((o) => o.id === id) ?? s.optionSets[0], [s.optionSets]);
  const level = useCallback((id?: string) => s.levels.find((l) => l.id === id), [s.levels]);

  return { ...s, update, reset, optionSet, level };
}

export type SettingsStore = ReturnType<typeof useSettingsState>;
const Ctx = createContext<SettingsStore | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const v = useSettingsState();
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}

export function useSettings() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSettings outside SettingsProvider");
  return v;
}
