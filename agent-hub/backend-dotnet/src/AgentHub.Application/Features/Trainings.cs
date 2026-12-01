using AgentHub.Application.Common;
using AgentHub.Domain;
using AgentHub.Domain.Entities;
using AgentHub.Domain.Events;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AgentHub.Application.Features.Trainings;

public class ContentCard { public string Title { get; set; } = ""; public string Body { get; set; } = ""; public string Kind { get; set; } = "text"; }
public class QuizQuestion { public string Question { get; set; } = ""; public List<string> Options { get; set; } = new(); public int AnswerIndex { get; set; } public string? Explanation { get; set; } }

public record TrainingDto(Guid Id, string Title, string Description, string Competency, string CompetencyLabel, int DurationMinutes, int XpReward, int CoinReward);

public record UserTrainingDto(
    Guid Id, TrainingDto Training, string Source, string Status, string? Note, DateTime AssignedAtUtc, DateTime DueAtUtc,
    int? QuizScore, DateTime? CompletedAtUtc, string SlotStatus, DateTime? SlotStartUtc, string? AssignedByName);

public record PlayerQuestion(int Index, string Question, IReadOnlyList<string> Options);
public record TrainingPlayerDto(UserTrainingDto Assignment, IReadOnlyList<ContentCard> Cards, IReadOnlyList<PlayerQuestion> Quiz);

public record QuizFeedback(int Index, bool Correct, int AnswerIndex, string? Explanation);
public record CompleteTrainingResult(bool Passed, int Score, int Correct, int Total, int XpAwarded, int CoinsAwarded, IReadOnlyList<QuizFeedback> Feedback);

internal static class TrainingMapping
{
    public static TrainingDto Dto(Training t) => new(t.Id, t.Title, t.Description, t.Competency,
        QualityCriteria.Labels.GetValueOrDefault(t.Competency, t.Competency), t.DurationMinutes, t.XpReward, t.CoinReward);

    public static UserTrainingDto Dto(UserTraining ut, string? assignedBy) => new(ut.Id, Dto(ut.Training!), ut.Source.ToString(), ut.Status.ToString(),
        ut.Note, ut.AssignedAtUtc, ut.DueAtUtc, ut.QuizScore, ut.CompletedAtUtc, ut.SlotStatus.ToString(), ut.SlotStartUtc, assignedBy);
}

public record GetCatalogQuery : IRequest<IReadOnlyList<TrainingDto>>;

public class GetCatalogHandler(IAppDbContext db) : IRequestHandler<GetCatalogQuery, IReadOnlyList<TrainingDto>>
{
    public async Task<IReadOnlyList<TrainingDto>> Handle(GetCatalogQuery r, CancellationToken ct) =>
        (await db.Trainings.AsNoTracking().OrderBy(t => t.Title).ToListAsync(ct)).Select(TrainingMapping.Dto).ToList();
}

public record GetMyTrainingsQuery : IRequest<IReadOnlyList<UserTrainingDto>>;

public class GetMyTrainingsHandler(IAppDbContext db, IAccessScope scope) : IRequestHandler<GetMyTrainingsQuery, IReadOnlyList<UserTrainingDto>>
{
    public async Task<IReadOnlyList<UserTrainingDto>> Handle(GetMyTrainingsQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var list = await db.UserTrainings.AsNoTracking().Include(t => t.Training).Where(t => t.UserId == me.Id)
            .OrderBy(t => t.Status).ThenBy(t => t.DueAtUtc).ToListAsync(ct);
        var assigners = await db.Users.Where(u => list.Select(l => l.AssignedById).Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.FullName, ct);
        return list.Select(t => TrainingMapping.Dto(t, t.AssignedById != null ? assigners.GetValueOrDefault(t.AssignedById.Value) : null)).ToList();
    }
}

public record GetTrainingPlayerQuery(Guid UserTrainingId) : IRequest<TrainingPlayerDto>;

public class GetTrainingPlayerHandler(IAppDbContext db, IAccessScope scope) : IRequestHandler<GetTrainingPlayerQuery, TrainingPlayerDto>
{
    public async Task<TrainingPlayerDto> Handle(GetTrainingPlayerQuery r, CancellationToken ct)
    {
        var ut = await db.UserTrainings.AsNoTracking().Include(t => t.Training).FirstOrDefaultAsync(t => t.Id == r.UserTrainingId, ct)
                 ?? throw new NotFoundException("Eğitim");
        await scope.EnsureCanSeeAsync(ut.UserId, Module.Training, ct);
        var cards = JsonUtil.Parse<List<ContentCard>>(ut.Training!.ContentJson);
        var quiz = JsonUtil.Parse<List<QuizQuestion>>(ut.Training.QuizJson);
        return new TrainingPlayerDto(TrainingMapping.Dto(ut, null), cards,
            quiz.Select((q, i) => new PlayerQuestion(i, q.Question, q.Options)).ToList()); // answers never leave the server
    }
}

public record CompleteTrainingCommand(Guid UserTrainingId, IReadOnlyList<int> Answers) : IRequest<CompleteTrainingResult>;

public class CompleteTrainingHandler(IAppDbContext db, IAccessScope scope, IEventDispatcher events, IClock clock)
    : IRequestHandler<CompleteTrainingCommand, CompleteTrainingResult>
{
    public const int PassScore = 67;

    public async Task<CompleteTrainingResult> Handle(CompleteTrainingCommand r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var ut = await db.UserTrainings.Include(t => t.Training).FirstOrDefaultAsync(t => t.Id == r.UserTrainingId, ct)
                 ?? throw new NotFoundException("Eğitim");
        if (ut.UserId != me.Id) throw new ForbiddenException();
        if (ut.Status == UserTrainingStatus.Completed) throw new ValidationException("Bu eğitim zaten tamamlandı.");

        var quiz = JsonUtil.Parse<List<QuizQuestion>>(ut.Training!.QuizJson);
        var feedback = quiz.Select((q, i) =>
        {
            var given = i < r.Answers.Count ? r.Answers[i] : -1;
            return new QuizFeedback(i, given == q.AnswerIndex, q.AnswerIndex, q.Explanation);
        }).ToList();
        var correct = feedback.Count(f => f.Correct);
        var score = quiz.Count == 0 ? 100 : (int)Math.Round(100.0 * correct / quiz.Count);
        var passed = score >= PassScore;

        if (passed)
        {
            ut.Status = UserTrainingStatus.Completed;
            ut.QuizScore = score;
            ut.CompletedAtUtc = clock.UtcNow;
            await db.SaveChangesAsync(ct);
            await events.DispatchAsync(new TrainingCompleted(me.Id, ut.TrainingId, ut.Training.Competency, score), ct);
        }
        var bonus = passed && score == 100 ? 10 : 0;
        return new CompleteTrainingResult(passed, score, correct, quiz.Count,
            passed ? ut.Training.XpReward + bonus : 0, passed ? ut.Training.CoinReward : 0, feedback);
    }
}

public record AssignTrainingCommand(Guid UserId, Guid TrainingId, string? Note, int DueInDays) : IRequest<UserTrainingDto>;

public class AssignTrainingHandler(IAppDbContext db, IAccessScope scope, INotifier notifier, IClock clock) : IRequestHandler<AssignTrainingCommand, UserTrainingDto>
{
    public async Task<UserTrainingDto> Handle(AssignTrainingCommand r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        if (me.Role is not (Role.Quality or Role.TeamLeader or Role.HQ)) throw new ForbiddenException("Eğitim ataması Kalite/Eğitim ekibi, TL veya Genel Merkez tarafından yapılır.");
        await scope.EnsureCanSeeAsync(r.UserId, Module.Training, ct);
        var agent = await db.Users.FirstOrDefaultAsync(u => u.Id == r.UserId && u.Role == Role.Agent, ct) ?? throw new NotFoundException("Temsilci");
        var training = await db.Trainings.FirstOrDefaultAsync(t => t.Id == r.TrainingId, ct) ?? throw new NotFoundException("Eğitim");
        if (await db.UserTrainings.AnyAsync(t => t.UserId == agent.Id && t.TrainingId == training.Id && t.Status == UserTrainingStatus.Assigned, ct))
            throw new ValidationException("Bu eğitim temsilciye zaten atanmış.");

        var ut = new UserTraining
        {
            UserId = agent.Id, TrainingId = training.Id, Training = training, Source = TrainingSource.Manual, AssignedById = me.Id,
            Note = r.Note?.Trim(), AssignedAtUtc = clock.UtcNow, DueAtUtc = clock.UtcNow.AddDays(Math.Clamp(r.DueInDays, 1, 30)),
        };
        db.UserTrainings.Add(ut);
        await db.SaveChangesAsync(ct);
        await notifier.NotifyUsersAsync(new[] { agent.Id }, "Yeni mikro-eğitim atandı",
            $"{me.FullName}: \"{training.Title}\" ({training.DurationMinutes} dk • +{training.XpReward} XP)", "training", "/learning", ct);
        await notifier.NotifyRoleAsync(Role.Planning, "Eğitim Slotu İhtiyacı",
            $"{agent.FullName} için \"{training.Title}\" ({training.DurationMinutes} dk) off-phone slot bekliyor.", "training-slot", "/shifts", ct);
        return TrainingMapping.Dto(ut, me.FullName);
    }
}
