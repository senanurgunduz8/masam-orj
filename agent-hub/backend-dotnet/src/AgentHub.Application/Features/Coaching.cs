using AgentHub.Application.Common;
using AgentHub.Domain;
using AgentHub.Domain.Entities;
using AgentHub.Domain.Events;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AgentHub.Application.Features.Coaching;

public record CriterionScore(string Key, string Label, int Score);
public record AssignedTrainingRef(Guid UserTrainingId, string Title, string Status, string Source);

public record CoachingSessionDto(
    Guid Id, PersonRef Agent, PersonRef Coach, string CallId, IReadOnlyList<CriterionScore> Criteria, int OverallScore,
    string Strengths, string DevelopmentAreas, string ActionPlan, string? AiSuggestion, string? AgentFeedback,
    string Status, DateTime CreatedAtUtc, DateTime? AcknowledgedAtUtc, IReadOnlyList<AssignedTrainingRef> Trainings);

public record CriterionDef(string Key, string Label);

internal static class CoachingMapping
{
    public static async Task<List<CoachingSessionDto>> MapAsync(IAppDbContext db, List<CoachingSession> sessions, CancellationToken ct)
    {
        var ids = sessions.Select(s => s.Id).ToList();
        var trainings = await db.UserTrainings.AsNoTracking().Include(t => t.Training)
            .Where(t => t.CoachingSessionId != null && ids.Contains(t.CoachingSessionId.Value)).ToListAsync(ct);
        return sessions.Select(s =>
        {
            var scores = JsonUtil.Parse<Dictionary<string, int>>(s.CriteriaScoresJson);
            return new CoachingSessionDto(s.Id, PersonRef.From(s.Agent!), PersonRef.From(s.Coach!), s.CallId,
                scores.Select(kv => new CriterionScore(kv.Key, QualityCriteria.Labels.GetValueOrDefault(kv.Key, kv.Key), kv.Value)).ToList(),
                s.OverallScore, s.Strengths, s.DevelopmentAreas, s.ActionPlan, s.AiSuggestion, s.AgentFeedback,
                s.Status.ToString(), s.CreatedAtUtc, s.AcknowledgedAtUtc,
                trainings.Where(t => t.CoachingSessionId == s.Id)
                    .Select(t => new AssignedTrainingRef(t.Id, t.Training!.Title, t.Status.ToString(), t.Source.ToString())).ToList());
        }).ToList();
    }
}

public record GetCriteriaQuery : IRequest<IReadOnlyList<CriterionDef>>;

public class GetCriteriaHandler : IRequestHandler<GetCriteriaQuery, IReadOnlyList<CriterionDef>>
{
    public Task<IReadOnlyList<CriterionDef>> Handle(GetCriteriaQuery r, CancellationToken ct) =>
        Task.FromResult<IReadOnlyList<CriterionDef>>(QualityCriteria.Labels.Select(kv => new CriterionDef(kv.Key, kv.Value)).ToList());
}

public record GetCoachingSessionsQuery(Guid? AgentId) : IRequest<IReadOnlyList<CoachingSessionDto>>;

public class GetCoachingSessionsHandler(IAppDbContext db, IAccessScope scope) : IRequestHandler<GetCoachingSessionsQuery, IReadOnlyList<CoachingSessionDto>>
{
    public async Task<IReadOnlyList<CoachingSessionDto>> Handle(GetCoachingSessionsQuery r, CancellationToken ct)
    {
        var visible = await scope.VisibleUserIdsAsync(Module.Coaching, ct);
        if (visible.Count == 0) throw new ForbiddenException("Koçluk notlarına erişiminiz yok.");
        var q = db.CoachingSessions.AsNoTracking().Include(s => s.Agent).ThenInclude(u => u!.Team).Include(s => s.Coach)
            .Where(s => visible.Contains(s.AgentId));
        if (r.AgentId != null) q = q.Where(s => s.AgentId == r.AgentId);
        var sessions = await q.OrderByDescending(s => s.CreatedAtUtc).Take(50).ToListAsync(ct);
        return await CoachingMapping.MapAsync(db, sessions, ct);
    }
}

/// <summary>
/// 360° coaching loop (PRD M3): evaluation → Python AI detects weak criteria → micro-trainings auto-assigned
/// → draft development suggestion attached → Planning notified for an off-phone training slot.
/// </summary>
public record CreateEvaluationCommand(
    Guid AgentId, string CallId, Dictionary<string, int> CriteriaScores,
    string Strengths, string DevelopmentAreas, string ActionPlan) : IRequest<CoachingSessionDto>;

public class CreateEvaluationHandler(IAppDbContext db, IAccessScope scope, IAiCoachClient ai, INotifier notifier, IEventDispatcher events, IClock clock)
    : IRequestHandler<CreateEvaluationCommand, CoachingSessionDto>
{
    public async Task<CoachingSessionDto> Handle(CreateEvaluationCommand r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        if (me.Role is not (Role.Quality or Role.TeamLeader or Role.HQ)) throw new ForbiddenException("Değerlendirme yalnızca Kalite ekibi veya TL tarafından girilir.");
        await scope.EnsureCanSeeAsync(r.AgentId, Module.Coaching, ct);
        var agent = await db.Users.Include(u => u.Team).FirstOrDefaultAsync(u => u.Id == r.AgentId && u.Role == Role.Agent, ct)
                    ?? throw new NotFoundException("Temsilci");
        if (r.CriteriaScores.Count == 0) throw new ValidationException("En az bir kriter puanlanmalı.");
        var scores = r.CriteriaScores.Where(kv => QualityCriteria.Labels.ContainsKey(kv.Key))
            .ToDictionary(kv => kv.Key, kv => Math.Clamp(kv.Value, 0, 100));

        var catalog = await db.Trainings.AsNoTracking().ToListAsync(ct);
        var openIds = await db.UserTrainings.Where(t => t.UserId == agent.Id && t.Status == UserTrainingStatus.Assigned)
            .Select(t => t.TrainingId).ToListAsync(ct);

        var analysis = await ai.AnalyzeEvaluationAsync(new EvaluationAnalysisRequest(
            agent.FullName, scores, r.DevelopmentAreas,
            catalog.Select(t => new TrainingCandidate(t.Id, t.Title, t.Competency, t.DurationMinutes, t.XpReward)).ToList(),
            openIds), ct);

        var session = new CoachingSession
        {
            AgentId = agent.Id, CoachId = me.Id, CallId = r.CallId?.Trim() ?? "", CriteriaScoresJson = JsonUtil.Write(scores),
            OverallScore = (int)Math.Round(scores.Values.Average()), Strengths = r.Strengths ?? "", DevelopmentAreas = r.DevelopmentAreas ?? "",
            ActionPlan = r.ActionPlan ?? "", AiSuggestion = analysis.DraftSuggestion, CreatedAtUtc = clock.UtcNow,
        };
        db.CoachingSessions.Add(session);

        var assigned = new List<string>();
        foreach (var trainingId in analysis.RecommendedTrainingIds.Where(id => !openIds.Contains(id)).Take(2))
        {
            var training = catalog.FirstOrDefault(t => t.Id == trainingId);
            if (training == null) continue;
            db.UserTrainings.Add(new UserTraining
            {
                UserId = agent.Id, TrainingId = training.Id, Source = TrainingSource.AI, AssignedById = me.Id,
                CoachingSessionId = session.Id, AssignedAtUtc = clock.UtcNow, DueAtUtc = clock.UtcNow.AddDays(7),
                Note = "Kalite değerlendirmesine göre AI tarafından önerildi.",
            });
            assigned.Add(training.Title);
        }
        await db.SaveChangesAsync(ct);

        await notifier.NotifyUsersAsync(new[] { agent.Id }, "Yeni koçluk notu",
            $"{me.FullName} {session.CallId} numaralı çağrını değerlendirdi. İncele ve imzala.", "coaching", "/coaching", ct);
        if (assigned.Count > 0)
            await notifier.NotifyRoleAsync(Role.Planning, "Eğitim Slotu İhtiyacı",
                $"{agent.FullName} için {assigned.Count} mikro-eğitim atandı ({string.Join(", ", assigned)}). Off-phone slot planlayın.", "training-slot", "/shifts", ct);

        await events.DispatchAsync(new CoachingEvaluated(agent.Id, session.Id, scores, session.OverallScore), ct);

        session.Agent = agent;
        session.Coach = me;
        return (await CoachingMapping.MapAsync(db, new() { session }, ct))[0];
    }
}

public record AcknowledgeCoachingCommand(Guid Id, string? Feedback) : IRequest<CoachingSessionDto>;

public class AcknowledgeCoachingHandler(IAppDbContext db, IAccessScope scope, IGamificationService game, INotifier notifier, IClock clock)
    : IRequestHandler<AcknowledgeCoachingCommand, CoachingSessionDto>
{
    public async Task<CoachingSessionDto> Handle(AcknowledgeCoachingCommand r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var s = await db.CoachingSessions.Include(x => x.Agent).ThenInclude(u => u!.Team).Include(x => x.Coach)
            .FirstOrDefaultAsync(x => x.Id == r.Id, ct) ?? throw new NotFoundException("Koçluk notu");
        if (s.AgentId != me.Id) throw new ForbiddenException("Yalnızca ilgili temsilci imzalayabilir.");
        if (s.Status == CoachingStatus.Acknowledged) throw new ValidationException("Bu not zaten imzalanmış.");
        s.Status = CoachingStatus.Acknowledged;
        s.AgentFeedback = r.Feedback?.Trim();
        s.AcknowledgedAtUtc = clock.UtcNow;
        await game.AwardAsync(me.Id, 15, 0, "COACHING_ACK", "Koçluk formu imzalandı", s.Id, ct);
        await db.SaveChangesAsync(ct);
        await notifier.NotifyUsersAsync(new[] { s.CoachId }, "Koçluk formu imzalandı",
            $"{me.FullName}: \"Anladım / Uygulayacağım\"{(string.IsNullOrWhiteSpace(r.Feedback) ? "" : $" — {r.Feedback}")}", "coaching", "/coaching", ct);
        return (await CoachingMapping.MapAsync(db, new() { s }, ct))[0];
    }
}
