namespace AgentHub.Domain.Events;

/// <summary>Integration events published to the event bus (RabbitMQ) — consumed by the Python AI service.</summary>
public abstract record IntegrationEvent
{
    public Guid EventId { get; init; } = Guid.NewGuid();
    public DateTime OccurredAtUtc { get; init; } = DateTime.UtcNow;
    public string EventType => GetType().Name;
}

public record TrainingCompleted(Guid UserId, Guid TrainingId, string Competency, int QuizScore) : IntegrationEvent;

public record CoachingEvaluated(Guid AgentId, Guid SessionId, Dictionary<string, int> CriteriaScores, int OverallScore) : IntegrationEvent;

public record AnnouncementAcknowledged(Guid UserId, Guid AnnouncementId) : IntegrationEvent;

public record KudosSent(Guid FromUserId, Guid ToUserId, string BadgeCode) : IntegrationEvent;

public record ShiftRequestDecided(Guid RequestId, Guid RequesterId, string Status) : IntegrationEvent;

public record PointsAwarded(Guid UserId, int Xp, int Coins, string SourceEvent) : IntegrationEvent;
