namespace AgentHub.Domain;

/// <summary>PRD §3 — five hierarchical roles.</summary>
public enum Role { Agent = 1, TeamLeader = 2, Planning = 3, Quality = 4, HQ = 5 }

public enum TeamType { Directorate, Region, Team }

public enum ShiftActivityType { Break, Lunch, Training, Coaching }

public enum ShiftRequestType { Leave, Excuse, Swap, BreakMove }

/// <summary>Two-step workflow: TL pre-approval, then Planning final approval.</summary>
public enum ShiftRequestStatus { PendingTeamLeader, PendingPlanning, Approved, Rejected, Cancelled }

public enum AnnouncementPriority { Standard, Critical }

public enum AnnouncementCategory { General, Campaign, Shift, Training }

public enum CoachingStatus { AwaitingAgent, Acknowledged }

public enum TrainingSource { Manual, AI }

public enum UserTrainingStatus { Assigned, Completed }

public enum SlotStatus { Needed, Scheduled }

public enum PostType { Post, Kudos, Motivation }

public enum ModerationStatus { Approved, Flagged, Removed }

public enum LedgerKind { Earn, Spend }

public enum Currency { XP, Coin }

public enum RewardCategory { Operational, Voucher, Surprise }

public enum RedemptionStatus { Pending, Approved, Rejected }
