"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { Button, Card, ErrorBox, Icon, Loading, Pill, inputCls, cx } from "@/components/ui";
import { RoleSwitcher, Segmented, Tabs } from "@/components/training/common";
import { CoachDetail, CoachGrid, LevelDefinitions, OrgLevelDistribution, PlanningLevels } from "@/components/coaching/views";
import { TEAMS } from "@/lib/mock/org";
import { useQuality } from "@/lib/quality-store";
import { useSettings } from "@/lib/settings-store";
import { useTraining } from "@/lib/training-store";

type Tab = "agents" | "levels" | "distribution";

function CoachingInner() {
  const { viewRole, can, actorId, scopeAgents } = useTraining();
  const { loading, error, currentLevel } = useQuality();
  const { levels } = useSettings();
  const params = useSearchParams();
  const router = useRouter();
  const [selected, setSelected] = useState<string | null>(null);
  const [team, setTeam] = useState("");
  const [level, setLevel] = useState("");
  useEffect(() => setSelected(null), [viewRole]);

  const shell = (children: React.ReactNode) => <Shell title="Koçluk" badge={<RoleSwitcher />}>{children}</Shell>;
  if (loading) return shell(<Loading />);
  if (error) return shell(<ErrorBox message={error} />);
  if (viewRole === "Agent") return shell(<CoachDetail agentId={actorId} />);
  if (!can("coach.viewContent")) return shell(<PlanningLevels />);

  const tabs: { key: Tab; label: string; icon: string }[] = [
    ...(can("coach.orgDistribution") && viewRole === "HQ" ? [{ key: "distribution" as const, label: "Seviye dağılımı", icon: "stacked_bar_chart" }] : []),
    { key: "agents", label: viewRole === "TeamLeader" ? "Ekibim" : "MT'ler", icon: "groups" },
    ...(can("coach.orgDistribution") && viewRole !== "HQ" ? [{ key: "distribution" as const, label: "Seviye dağılımı", icon: "stacked_bar_chart" }] : []),
    { key: "levels", label: "Seviye tanımları", icon: "military_tech" },
  ];
  const raw = params.get("tab") as Tab | null;
  const tab = raw && tabs.some((t) => t.key === raw) ? raw : tabs[0].key;
  const ids = scopeAgents.filter((a) => (!team || a.teamId === team) && (!level || currentLevel(a.id) === level)).map((a) => a.id);

  return shell(
    <div className="flex flex-col gap-6">
      <Tabs value={tab} onChange={(k) => { setSelected(null); router.replace(`/coaching?tab=${k}`, { scroll: false }); }} items={tabs} />
      {viewRole === "HQ" && <div className="flex items-center gap-2 font-label text-label-lg text-on-surface-muted -mt-2"><Icon name="visibility" className="text-[18px]" /> Salt-okunur görünüm</div>}
      {viewRole === "TeamLeader" && <div className="flex items-center gap-2 font-label text-label-lg text-on-surface-muted -mt-2"><Icon name="info" className="text-[18px]" /> Koçluk notu ekleyebilirsin; seviye etiketini Kalite belirler.</div>}

      {tab === "agents" && (selected ? (
        <div className="flex flex-col gap-4">
          <Button variant="ghost" className="self-start" onClick={() => setSelected(null)}><Icon name="arrow_back" className="text-[18px]" /> Listeye dön</Button>
          <CoachDetail agentId={selected} />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 items-center">
            {viewRole !== "TeamLeader" && (
              <select className={cx(inputCls, "!w-auto")} value={team} onChange={(e) => setTeam(e.target.value)} aria-label="Ekip">
                <option value="">Tüm ekipler</option>{TEAMS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            )}
            <Segmented value={level} onChange={setLevel} items={[{ key: "", label: "Tüm seviyeler" }, ...levels.map((l) => ({ key: l.id, label: l.id }))]} />
            {can("coach.setLevel") && <Pill tone="warning" className="ml-auto"><Icon name="auto_awesome" className="text-[12px]" /> YZ önerisi mevcut seviyeden farklı olanlar işaretli</Pill>}
          </div>
          {ids.length ? <CoachGrid agentIds={ids} onSelect={setSelected} showSuggestion={can("coach.setLevel")} /> : <Card className="p-6 text-center font-body text-body-md text-on-surface-muted">Filtreye uyan MT yok.</Card>}
        </>
      ))}
      {tab === "distribution" && <OrgLevelDistribution />}
      {tab === "levels" && <LevelDefinitions editable={can("coach.editLevels")} />}
    </div>,
  );
}

export default function CoachingPage() {
  return <Suspense fallback={<Loading />}><CoachingInner /></Suspense>;
}
