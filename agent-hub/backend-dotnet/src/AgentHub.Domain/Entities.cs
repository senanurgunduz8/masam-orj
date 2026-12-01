namespace AgentHub.Domain.Entities;

public abstract class Entity
{
    public Guid Id { get; set; } = Guid.NewGuid();
}

/// <summary>Org tree node. Unlimited depth via ParentTeamId.</summary>
public class Team : Entity
{
    public string Name { get; set; } = "";
    public TeamType Type { get; set; }
    public Guid? ParentTeamId { get; set; }
    public Team? Parent { get; set; }
    public List<Team> Children { get; set; } = new();
    public string? SkillGroup { get; set; }
}

public class User : Entity
{
    public string EmployeeNo { get; set; } = "";
    public string FullName { get; set; } = "";
    public string Email { get; set; } = "";
    public Role Role { get; set; }
    /// <summary>Home team (agents, TLs).</summary>
    public Guid? TeamId { get; set; }
    public Team? Team { get; set; }
    /// <summary>Root of the user's responsibility area (Quality / Planning / HQ). Falls back to TeamId.</summary>
    public Guid? ScopeTeamId { get; set; }
    public string SkillGroup { get; set; } = "";
    public int Level { get; set; } = 1;
    public int Xp { get; set; }
    public int Coins { get; set; }
    public int StreakDays { get; set; }
    public DateOnly? LastStreakDate { get; set; }
    public DateOnly? LastPulseDate { get; set; }

    public const int XpPerLevel = 200;
    public static int LevelFor(int xp) => xp / XpPerLevel + 1;
}

public class KpiRecord : Entity
{
    public Guid UserId { get; set; }
    public DateOnly Date { get; set; }
    /// <summary>First Contact Resolution, percent.</summary>
    public double Fcr { get; set; }
    public int Nps { get; set; }
    public int AhtSeconds { get; set; }
    public int QualityScore { get; set; }
    public int CallCount { get; set; }
    /// <summary>JSONB: {"fcr":85,"nps":70,"aht":260,"quality":90}</summary>
    public string TargetsJson { get; set; } = "{}";
}

public class Shift : Entity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public DateTime StartUtc { get; set; }
    public DateTime EndUtc { get; set; }
    public List<ShiftActivity> Activities { get; set; } = new();
}

public class ShiftActivity : Entity
{
    public Guid ShiftId { get; set; }
    public ShiftActivityType Type { get; set; }
    public DateTime StartUtc { get; set; }
    public DateTime EndUtc { get; set; }
    public string? Label { get; set; }
}

public class ShiftRequest : Entity
{
    public Guid RequesterId { get; set; }
    public User? Requester { get; set; }
    public ShiftRequestType Type { get; set; }
    public ShiftRequestStatus Status { get; set; } = ShiftRequestStatus.PendingTeamLeader;
    public Guid? ShiftId { get; set; }
    public Guid? TargetUserId { get; set; }
    public Guid? TargetShiftId { get; set; }
    public DateTime? RequestedStartUtc { get; set; }
    public DateTime? RequestedEndUtc { get; set; }
    public string Reason { get; set; } = "";
    public string? SlaImpact { get; set; }
    public Guid? TeamLeaderApproverId { get; set; }
    public Guid? PlanningApproverId { get; set; }
    public string? DecisionNote { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? DecidedAtUtc { get; set; }
}

public class Announcement : Entity
{
    public string Title { get; set; } = "";
    public string Body { get; set; } = "";
    public AnnouncementPriority Priority { get; set; }
    public AnnouncementCategory Category { get; set; }
    /// <summary>Audience = subtree of this team (null = whole organization).</summary>
    public Guid? AudienceTeamId { get; set; }
    /// <summary>Optional skill-group filter (e.g. only CreditCard agents).</summary>
    public string? AudienceSkillGroup { get; set; }
    public bool RequiresAck { get; set; }
    public Guid PublishedById { get; set; }
    public DateTime PublishedAtUtc { get; set; } = DateTime.UtcNow;
}

public class AnnouncementRead : Entity
{
    public Guid AnnouncementId { get; set; }
    public Guid UserId { get; set; }
    public DateTime ReadAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? AcknowledgedAtUtc { get; set; }
}

public class CoachingSession : Entity
{
    public Guid AgentId { get; set; }
    public User? Agent { get; set; }
    public Guid CoachId { get; set; }
    public User? Coach { get; set; }
    public string CallId { get; set; } = "";
    /// <summary>JSONB: criterion key → score (0-100).</summary>
    public string CriteriaScoresJson { get; set; } = "{}";
    public int OverallScore { get; set; }
    public string Strengths { get; set; } = "";
    public string DevelopmentAreas { get; set; } = "";
    public string ActionPlan { get; set; } = "";
    public string? AiSuggestion { get; set; }
    public string? AgentFeedback { get; set; }
    public CoachingStatus Status { get; set; } = CoachingStatus.AwaitingAgent;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? AcknowledgedAtUtc { get; set; }
}

public class Training : Entity
{
    public string Title { get; set; } = "";
    public string Description { get; set; } = "";
    /// <summary>Quality criterion this module improves (e.g. "objection_handling").</summary>
    public string Competency { get; set; } = "";
    public int DurationMinutes { get; set; }
    public int XpReward { get; set; }
    public int CoinReward { get; set; }
    /// <summary>JSON array of cards: [{title, body, kind}]</summary>
    public string ContentJson { get; set; } = "[]";
    /// <summary>JSON array: [{question, options[], answerIndex}]</summary>
    public string QuizJson { get; set; } = "[]";
}

public class UserTraining : Entity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public Guid TrainingId { get; set; }
    public Training? Training { get; set; }
    public TrainingSource Source { get; set; }
    public Guid? AssignedById { get; set; }
    public Guid? CoachingSessionId { get; set; }
    public string? Note { get; set; }
    public DateTime AssignedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime DueAtUtc { get; set; }
    public UserTrainingStatus Status { get; set; } = UserTrainingStatus.Assigned;
    public int? QuizScore { get; set; }
    public DateTime? CompletedAtUtc { get; set; }
    /// <summary>Training–shift sync (PRD M2): Planning must schedule an off-phone slot.</summary>
    public SlotStatus SlotStatus { get; set; } = SlotStatus.Needed;
    public DateTime? SlotStartUtc { get; set; }
}

public class SocialPost : Entity
{
    public Guid AuthorId { get; set; }
    public User? Author { get; set; }
    public PostType Type { get; set; }
    public string Content { get; set; } = "";
    public Guid? RecipientId { get; set; }
    public User? Recipient { get; set; }
    public string? BadgeCode { get; set; }
    public ModerationStatus ModerationStatus { get; set; } = ModerationStatus.Approved;
    public string? ModerationReason { get; set; }
    public double? Sentiment { get; set; }
    public int LikeCount { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class PostLike : Entity
{
    public Guid PostId { get; set; }
    public Guid UserId { get; set; }
}

/// <summary>Anonymised: only aggregated per team (min group size enforced in queries).</summary>
public class PulseResponse : Entity
{
    public Guid UserId { get; set; }
    public Guid? TeamId { get; set; }
    public DateOnly Date { get; set; }
    public int Energy { get; set; }
}

/// <summary>Append-only transactional ledger for XP and Coins.</summary>
public class LedgerEntry : Entity
{
    public Guid UserId { get; set; }
    public LedgerKind Kind { get; set; }
    public Currency Currency { get; set; }
    public int Amount { get; set; }
    public string SourceEvent { get; set; } = "";
    public string? Description { get; set; }
    public Guid? ReferenceId { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class UserBadge : Entity
{
    public Guid UserId { get; set; }
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
    public DateTime AwardedAtUtc { get; set; } = DateTime.UtcNow;
}

public class Reward : Entity
{
    public string Name { get; set; } = "";
    public string Description { get; set; } = "";
    public int CostCoins { get; set; }
    public RewardCategory Category { get; set; }
    /// <summary>Who approves the redemption (e.g. Planning for extra break time).</summary>
    public Role ApproverRole { get; set; }
    public string Icon { get; set; } = "redeem";
    public int Stock { get; set; }
}

public class RewardRedemption : Entity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public Guid RewardId { get; set; }
    public Reward? Reward { get; set; }
    public RedemptionStatus Status { get; set; } = RedemptionStatus.Pending;
    public Guid? DecidedById { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? DecidedAtUtc { get; set; }
}

public class Notification : Entity
{
    public Guid UserId { get; set; }
    public string Title { get; set; } = "";
    public string Body { get; set; } = "";
    public string Type { get; set; } = "info";
    public string? Link { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ReadAtUtc { get; set; }
}
