using AgentHub.Domain;
using AgentHub.Domain.Entities;
using AgentHub.Domain.Events;
using Microsoft.EntityFrameworkCore;

namespace AgentHub.Application.Common;

public interface IGamificationService
{
    /// <summary>Appends ledger entries, updates balances, level and badges. Caller saves.</summary>
    Task AwardAsync(Guid userId, int xp, int coins, string sourceEvent, string description, Guid? referenceId, CancellationToken ct);
    Task SpendAsync(Guid userId, int coins, string sourceEvent, string description, Guid? referenceId, CancellationToken ct);
}

public class GamificationService(IAppDbContext db, ILeaderboard leaderboard, INotifier notifier, IEventBus bus, IClock clock)
    : IGamificationService
{
    private static readonly (int Level, string Code, string Name)[] LevelBadges =
    {
        (5, "level_5", "Yükselen Yıldız"),
        (10, "level_10", "Deneyimli Temsilci"),
        (15, "level_15", "Usta Temsilci"),
    };

    public async Task AwardAsync(Guid userId, int xp, int coins, string sourceEvent, string description, Guid? referenceId, CancellationToken ct)
    {
        if (xp <= 0 && coins <= 0) return;
        var user = await db.Users.FirstAsync(u => u.Id == userId, ct);
        var oldLevel = user.Level;

        if (xp > 0)
        {
            db.Ledger.Add(new LedgerEntry { UserId = userId, Kind = LedgerKind.Earn, Currency = Currency.XP, Amount = xp, SourceEvent = sourceEvent, Description = description, ReferenceId = referenceId, CreatedAtUtc = clock.UtcNow });
            user.Xp += xp;
            user.Level = User.LevelFor(user.Xp);
        }
        if (coins > 0)
        {
            db.Ledger.Add(new LedgerEntry { UserId = userId, Kind = LedgerKind.Earn, Currency = Currency.Coin, Amount = coins, SourceEvent = sourceEvent, Description = description, ReferenceId = referenceId, CreatedAtUtc = clock.UtcNow });
            user.Coins += coins;
        }

        if (user.Level > oldLevel)
        {
            foreach (var badge in LevelBadges.Where(b => b.Level > oldLevel && b.Level <= user.Level))
                db.UserBadges.Add(new UserBadge { UserId = userId, Code = badge.Code, Name = badge.Name });
            await notifier.NotifyUsersAsync(new[] { userId }, $"Seviye {user.Level}! 🎉", "Tebrikler, yeni seviyeye ulaştın.", "level", "/rewards", ct);
        }

        await leaderboard.SetScoreAsync(userId, user.Xp);
        await bus.PublishAsync(new PointsAwarded(userId, xp, coins, sourceEvent), ct);
    }

    public async Task SpendAsync(Guid userId, int coins, string sourceEvent, string description, Guid? referenceId, CancellationToken ct)
    {
        var user = await db.Users.FirstAsync(u => u.Id == userId, ct);
        if (user.Coins < coins) throw new ValidationException("Yetersiz coin bakiyesi.");
        user.Coins -= coins;
        db.Ledger.Add(new LedgerEntry { UserId = userId, Kind = LedgerKind.Spend, Currency = Currency.Coin, Amount = coins, SourceEvent = sourceEvent, Description = description, ReferenceId = referenceId, CreatedAtUtc = clock.UtcNow });
    }
}

/// <summary>
/// Event-driven rules engine (PRD M5). Every business event flows through here:
/// in-process gamification rules run first, then the event is published to the bus for the AI service.
/// </summary>
public interface IEventDispatcher
{
    Task DispatchAsync(IntegrationEvent evt, CancellationToken ct);
}

public class EventDispatcher(IAppDbContext db, IGamificationService game, IEventBus bus, IClock clock) : IEventDispatcher
{
    public const int StreakTarget = 5;

    public async Task DispatchAsync(IntegrationEvent evt, CancellationToken ct)
    {
        switch (evt)
        {
            case AnnouncementAcknowledged e:
                await game.AwardAsync(e.UserId, 10, 2, "ANNOUNCEMENT_ACK", "Duyuru onayı", e.AnnouncementId, ct);
                await UpdateStreakAsync(e.UserId, ct);
                break;

            case TrainingCompleted e:
                var training = await db.Trainings.FirstAsync(t => t.Id == e.TrainingId, ct);
                await game.AwardAsync(e.UserId, training.XpReward, training.CoinReward, "TRAINING_COMPLETED", training.Title, training.Id, ct);
                if (e.QuizScore == 100)
                    await game.AwardAsync(e.UserId, 10, 0, "QUIZ_PERFECT", "Kusursuz quiz bonusu", training.Id, ct);
                break;

            case KudosSent e:
                await game.AwardAsync(e.ToUserId, 20, 5, "KUDOS_RECEIVED", "Kudos aldın", null, ct);
                var today = TrTime.StartOfLocalDayUtc(TrTime.Today(clock.UtcNow));
                var sentToday = await db.Ledger.CountAsync(l => l.UserId == e.FromUserId && l.SourceEvent == "KUDOS_SENT" && l.CreatedAtUtc >= today, ct);
                if (sentToday < 3) // anti-farming: sender reward capped per day
                    await game.AwardAsync(e.FromUserId, 5, 0, "KUDOS_SENT", "Takdir gönderdin", null, ct);
                break;

            case CoachingEvaluated:
                break; // AI service consumes this to update competency profile.
        }

        await db.SaveChangesAsync(ct);
        await bus.PublishAsync(evt, ct);
    }

    /// <summary>Personal streak: acknowledging announcements on consecutive days.</summary>
    private async Task UpdateStreakAsync(Guid userId, CancellationToken ct)
    {
        var user = await db.Users.FirstAsync(u => u.Id == userId, ct);
        var today = TrTime.Today(clock.UtcNow);
        if (user.LastStreakDate == today) return;
        user.StreakDays = user.LastStreakDate == today.AddDays(-1) ? user.StreakDays + 1 : 1;
        user.LastStreakDate = today;
        if (user.StreakDays % StreakTarget == 0)
        {
            await game.AwardAsync(userId, 50, 20, "STREAK_BONUS", $"{user.StreakDays} günlük seri bonusu", null, ct);
            db.UserBadges.Add(new UserBadge { UserId = userId, Code = $"streak_{user.StreakDays}", Name = $"{user.StreakDays} Gün Seri" });
        }
    }
}
