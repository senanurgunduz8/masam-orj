namespace AgentHub.Application.Common;

/// <summary>Client for the Python 3.13 FastAPI coaching service. Implementations must degrade gracefully.</summary>
public interface IAiCoachClient
{
    Task<EvaluationAnalysis> AnalyzeEvaluationAsync(EvaluationAnalysisRequest request, CancellationToken ct);
    Task<IReadOnlyList<NextBestAction>> NextBestActionsAsync(NextBestActionRequest request, CancellationToken ct);
    Task<ModerationResult> ModerateAsync(string text, CancellationToken ct);
}

public record TrainingCandidate(Guid Id, string Title, string Competency, int DurationMinutes, int XpReward);

public record EvaluationAnalysisRequest(
    string AgentName,
    Dictionary<string, int> CriteriaScores,
    string DevelopmentAreas,
    IReadOnlyList<TrainingCandidate> Catalog,
    IReadOnlyList<Guid> ExcludeTrainingIds);

public record WeakArea(string Competency, int Score, int Gap);

public record EvaluationAnalysis(
    IReadOnlyList<WeakArea> WeakAreas,
    IReadOnlyList<Guid> RecommendedTrainingIds,
    string DraftSuggestion,
    string Source);

public record KpiPoint(DateOnly Date, double Fcr, int Nps, int AhtSeconds, int QualityScore);

public record NextBestActionRequest(
    string AgentName,
    IReadOnlyList<KpiPoint> KpiHistory,
    Dictionary<string, double> Targets,
    IReadOnlyList<WeakArea> WeakAreas,
    IReadOnlyList<TrainingCandidate> PendingTrainings);

public record NextBestAction(string Title, string Body, string Priority, int Xp, string? ActionType, Guid? ActionId);

public record ModerationResult(string Decision, string? Reason, double Sentiment);
