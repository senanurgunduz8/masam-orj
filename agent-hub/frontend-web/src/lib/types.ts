// Mirrors the .NET DTOs (camelCase JSON).

export type Role = "Agent" | "TeamLeader" | "Planning" | "Quality" | "HQ";

export interface User {
  id: string; employeeNo: string; fullName: string; email: string; role: Role;
  teamId?: string; teamName?: string; skillGroup: string;
  level: number; xp: number; coins: number; streakDays: number; xpIntoLevel: number; xpPerLevel: number;
}
export interface PersonRef { id: string; name: string; role: Role; teamName?: string }
export interface DemoUser { employeeNo: string; fullName: string; role: Role; teamName?: string }

export interface ShiftActivity { id: string; type: "Break" | "Lunch" | "Training" | "Coaching"; startUtc: string; endUtc: string; label?: string }
export interface Shift { id: string; userId: string; userName: string; startUtc: string; endUtc: string; activities: ShiftActivity[] }

export interface KpiPoint { date: string; fcr: number; nps: number; ahtSeconds: number; qualityScore: number }
export interface MetricWhatIf {
  key: string; label: string; current: number; target: number; higherIsBetter: boolean;
  onTrack: boolean; requiredDailyAvg?: number; attainable: boolean; daysRemaining: number;
}
export interface KpiSummary {
  from: string; to: string; daysWorked: number; fcr: number; nps: number; aht: number; quality: number; calls: number;
  targets: Record<string, number>; trend: KpiPoint[]; whatIf: MetricWhatIf[];
}
export interface ActionCard { id: string; kind: string; priority: number; title: string; body: string; link: string; cta: string; xp?: number; createdAtUtc: string }
export interface NextBestAction { title: string; body: string; priority: "high" | "medium" | "low"; xp: number; actionType?: string; actionId?: string }
export interface Cockpit {
  user: User; todayShift?: Shift; nextBreakUtc?: string; actionStream: ActionCard[];
  kpi?: KpiSummary; insights: NextBestAction[]; pulseAnsweredToday: boolean;
}

export interface MetricSet { fcr: number; nps: number; aht: number; quality: number; calls: number }
export interface AgentRow { userId: string; name: string; skillGroup: string; metrics: MetricSet; openTrainings: number; level: number }
export interface UnitRow { teamId: string; name: string; type: string; agentCount: number; metrics: MetricSet; hasChildren: boolean; agents: AgentRow[] }
export interface Hierarchy {
  breadcrumb: { id: string; name: string; type: string }[]; selectedTeamId: string; scopeLabel: string;
  visibleAgentCount: number; totals: MetricSet; units: UnitRow[];
}
export interface AudienceOption { teamId?: string; label: string; skillGroup?: string; agentCount: number }

export interface ShiftBrief { id: string; startUtc: string; endUtc: string }
export interface ShiftRequest {
  id: string; type: "Leave" | "Excuse" | "Swap" | "BreakMove"; status: string; requester: PersonRef; target?: PersonRef;
  shift?: ShiftBrief; targetShift?: ShiftBrief; requestedStartUtc?: string; requestedEndUtc?: string;
  reason: string; slaImpact?: string; decisionNote?: string; createdAtUtc: string; decidedAtUtc?: string;
}
export interface SlotSuggestion { startUtc: string; endUtc: string; risk: string; concurrentOffPhone: number }
export interface TrainingSlotNeed { userTrainingId: string; user: PersonRef; trainingTitle: string; durationMinutes: number; dueAtUtc: string; source: string; suggestions: SlotSuggestion[] }

export interface Announcement {
  id: string; title: string; body: string; priority: "Standard" | "Critical"; category: string; requiresAck: boolean;
  publishedAtUtc: string; publisherName: string; audienceLabel: string; readAtUtc?: string; acknowledgedAtUtc?: string;
}
export interface AnnouncementTracking {
  id: string; title: string; priority: string; category: string; publishedAtUtc: string; audienceLabel: string;
  audienceCount: number; readCount: number; ackCount: number; pendingNames: string[];
}

export interface CriterionScore { key: string; label: string; score: number }
export interface CoachingSession {
  id: string; agent: PersonRef; coach: PersonRef; callId: string; criteria: CriterionScore[]; overallScore: number;
  strengths: string; developmentAreas: string; actionPlan: string; aiSuggestion?: string; agentFeedback?: string;
  status: "AwaitingAgent" | "Acknowledged"; createdAtUtc: string; acknowledgedAtUtc?: string;
  trainings: { userTrainingId: string; title: string; status: string; source: string }[];
}

export interface Training { id: string; title: string; description: string; competency: string; competencyLabel: string; durationMinutes: number; xpReward: number; coinReward: number }
export interface UserTraining {
  id: string; training: Training; source: "Manual" | "AI"; status: "Assigned" | "Completed"; note?: string;
  assignedAtUtc: string; dueAtUtc: string; quizScore?: number; completedAtUtc?: string; slotStatus: string; slotStartUtc?: string; assignedByName?: string;
}
export interface TrainingPlayer {
  assignment: UserTraining; cards: { title: string; body: string; kind: string }[];
  quiz: { index: number; question: string; options: string[] }[];
}
export interface CompleteResult {
  passed: boolean; score: number; correct: number; total: number; xpAwarded: number; coinsAwarded: number;
  feedback: { index: number; correct: boolean; answerIndex: number; explanation?: string }[];
}

export interface Badge { code: string; name: string; icon: string; value: string }
export interface Post {
  id: string; type: "Post" | "Kudos" | "Motivation"; author: PersonRef; recipient?: PersonRef; badge?: Badge; content: string;
  likeCount: number; likedByMe: boolean; createdAtUtc: string; moderationStatus: string; moderationReason?: string;
}
export interface PulseRow { teamId: string; teamName: string; todayCount: number; todayAvg?: number; weekAvg?: number; alert: boolean; note: string }

export interface Wallet {
  xp: number; coins: number; level: number; xpIntoLevel: number; xpPerLevel: number; streakDays: number; streakTarget: number;
  badges: { code: string; name: string; awardedAtUtc: string }[];
  ledger: { id: string; kind: string; currency: "XP" | "Coin"; amount: number; sourceEvent: string; description?: string; createdAtUtc: string }[];
}
export interface LeaderboardRow { rank: number; user: PersonRef; xp: number; level: number; isMe: boolean }
export interface TeamLeagueRow { rank: number; teamId: string; teamName: string; members: number; weeklyXp: number; xpPerMember: number; isMine: boolean }
export interface Reward { id: string; name: string; description: string; costCoins: number; category: string; approverRole: Role; icon: string; stock: number }
export interface Redemption { id: string; user: PersonRef; reward: Reward; status: string; createdAtUtc: string; decidedAtUtc?: string }

export interface NotificationItem { id: string; title: string; body: string; type: string; link?: string; createdAtUtc: string; read: boolean }
