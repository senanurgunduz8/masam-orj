"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { Shell } from "@/components/Shell";
import { Button, Card, ErrorBox, Icon, Loading, Pill, inputCls, cx } from "@/components/ui";
import { NoAccess, PersonLine, RoleSwitcher, Tabs } from "@/components/training/common";
import { PeriodFilter } from "@/components/evaluation/parts";
import { AgentScoreGrid, CriteriaAdmin, EvalOverview, ExecutiveSummary, KarnemNote, KpiSettings, ThreadsPanel } from "@/components/evaluation/views";
import type { Period } from "@/lib/evaluation/scoring";
import { TEAMS } from "@/lib/mock/org";
import { useQuality } from "@/lib/quality-store";
import { useTraining } from "@/lib/training-store";

type Tab = "summary" | "overview" | "team" | "threads" | "criteria" | "settings" | "mine";

function EvaluationInner() {
  const { viewRole, can, actorId, scopeAgents, person, teamName } = useTraining();
  const { loading, error, evaluations, threads, sourceName } = useQuality();
  const params = useSearchParams();
  const router = useRouter();
  const now = new Date();
  const [period, setPeriod] = useState<Period>({ year: now.getFullYear(), quarter: 0, month: -1 });
  const [selected, setSelected] = useState<string | null>(params.get("agent"));
  const [teamFilter, setTeamFilter] = useState("");
  useEffect(() => { setSelected(params.get("agent")); }, [viewRole, params]);

  const years = useMemo(() => [...new Set(evaluations.map((e) => new Date(e.dateIso).getFullYear()))].sort((a, b) => b - a), [evaluations]);
  const isAgent = viewRole === "Agent";
  const tabs: { key: Tab; label: string; icon: string; count?: number }[] = isAgent
    ? [{ key: "mine", label: "Değerlendirmelerim", icon: "query_stats" }, { key: "threads", label: "Geri bildirimler", icon: "forum", count: threads.filter((t) => t.agentId === actorId && t.kind === "feedback" && t.status === "open").length }]
    : [
      ...(can("eval.executive") ? [{ key: "summary" as const, label: "Yönetici özeti", icon: "dashboard" }] : []),
      { key: "team", label: viewRole === "TeamLeader" ? "Ekibim" : "MT'ler", icon: "groups" },
      { key: "overview", label: "Genel bakış", icon: "query_stats" },
      ...(viewRole === "TeamLeader" ? [{ key: "threads" as const, label: "İtirazlar & geri bildirimler", icon: "forum", count: threads.filter((t) => scopeAgents.some((a) => a.id === t.agentId) && t.kind === "objection" && t.status === "open").length }] : []),
      ...(can("eval.manageCriteria") ? [{ key: "criteria" as const, label: "Kriterler", icon: "tune" }] : []),
      ...(can("eval.manageKpi") ? [{ key: "settings" as const, label: "Ayarlar", icon: "settings" }] : []),
    ];
  const raw = params.get("tab") as Tab | null;
  const tab = raw && tabs.some((t) => t.key === raw) ? raw : tabs[0].key;
  const setTab = (k: Tab) => { setSelected(null); router.replace(`/evaluation?tab=${k}`, { scroll: false }); };

  if (!can("eval.view")) return <Shell title="Çağrı Değerlendirme" badge={<RoleSwitcher />}><NoAccess text="Bu rol Çağrı Değerlendirme ekranını göremez." /></Shell>;

  const pool = scopeAgents.filter((a) => !teamFilter || a.teamId === teamFilter);
  const showPeriod = tab !== "criteria" && tab !== "settings" && tab !== "threads";

  return (
    <Shell title="Çağrı Değerlendirme" badge={<RoleSwitcher />}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex-1 min-w-0"><Tabs value={tab} onChange={setTab} items={tabs} /></div>
          {showPeriod && <div className="mb-2"><PeriodFilter value={period} onChange={setPeriod} years={years.length ? years : [now.getFullYear()]} /></div>}
        </div>
        {viewRole === "HQ" && <div className="flex items-center gap-2 font-label text-label-lg text-on-surface-muted -mt-2"><Icon name="visibility" className="text-[18px]" /> Salt-okunur görünüm</div>}
        {error && <ErrorBox message={error} />}
        {loading ? <Loading /> : (
          <>
            {tab === "mine" && <><KarnemNote /><EvalOverview agentIds={[actorId]} period={period} rankFor={can("eval.ranking") ? actorId : undefined} /></>}
            {tab === "threads" && <ThreadsPanel agentIds={isAgent ? [actorId] : scopeAgents.map((a) => a.id)} />}
            {tab === "summary" && <ExecutiveSummary period={period} />}
            {tab === "overview" && (
              <>
                {viewRole !== "TeamLeader" && (
                  <select className={cx(inputCls, "!w-auto self-start")} value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)} aria-label="Ekip">
                    <option value="">Tüm ekipler</option>{TEAMS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                )}
                <EvalOverview agentIds={pool.map((a) => a.id)} period={period} />
              </>
            )}
            {tab === "team" && (selected ? (
              <div className="flex flex-col gap-5">
                <Card className="p-4 flex flex-wrap items-center gap-3">
                  <Button variant="ghost" onClick={() => setSelected(null)}><Icon name="arrow_back" className="text-[18px]" /> {viewRole === "TeamLeader" ? "Ekibim" : "MT'ler"}</Button>
                  <PersonLine id={selected} sub={teamName(person(selected)?.teamId)} size={36} />
                  <Pill tone="neutral" className="ml-auto"><Icon name="visibility" className="text-[12px]" /> MT'nin ekranı</Pill>
                </Card>
                <EvalOverview agentIds={[selected]} period={period} rankFor={selected} feedbackAgentId={selected} />
              </div>
            ) : (
              <>
                {viewRole !== "TeamLeader" && (
                  <select className={cx(inputCls, "!w-auto self-start")} value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)} aria-label="Ekip">
                    <option value="">Tüm ekipler</option>{TEAMS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                )}
                <AgentScoreGrid agentIds={pool.map((a) => a.id)} period={period} onSelect={setSelected} />
              </>
            ))}
            {tab === "criteria" && <CriteriaAdmin />}
            {tab === "settings" && <KpiSettings />}
          </>
        )}
        <p className="font-label text-label-sm text-text-muted inline-flex items-center gap-1"><Icon name="cloud_sync" className="text-[14px]" /> Veri kaynağı: {sourceName}</p>
      </div>
    </Shell>
  );
}

export default function EvaluationPage() {
  return <Suspense fallback={<Loading />}><EvaluationInner /></Suspense>;
}
