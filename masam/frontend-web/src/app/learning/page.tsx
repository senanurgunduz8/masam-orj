"use client";

import { Suspense } from "react";
import { Shell } from "@/components/Shell";
import { Loading } from "@/components/ui";
import { RoleSwitcher } from "@/components/training/common";
import { AgentView, ManagementView, PlanningView, TeamLeaderView } from "@/components/training/views";
import { useTraining } from "@/lib/training-store";

function LearningInner() {
  const { viewRole } = useTraining();
  return (
    <Shell title="Eğitim" badge={<RoleSwitcher />}>
      {viewRole === "Agent" && <AgentView />}
      {viewRole === "TeamLeader" && <TeamLeaderView />}
      {viewRole === "Planning" && <PlanningView />}
      {(viewRole === "Quality" || viewRole === "HQ") && <ManagementView />}
    </Shell>
  );
}

export default function LearningPage() {
  return <Suspense fallback={<Loading />}><LearningInner /></Suspense>;
}
