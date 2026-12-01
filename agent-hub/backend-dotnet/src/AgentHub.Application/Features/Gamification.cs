using AgentHub.Application.Common;
using AgentHub.Domain;
using AgentHub.Domain.Entities;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AgentHub.Application.Features.Gamification;

public record LedgerDto(Guid Id, string Kind, string Currency, int Amount, string SourceEvent, string? Description, DateTime CreatedAtUtc);
public record BadgeEarnedDto(string Code, string Name, DateTime AwardedAtUtc);
public record WalletDto(int Xp, int Coins, int Level, int XpIntoLevel, int XpPerLevel, int StreakDays, int StreakTarget,
    IReadOnlyList<BadgeEarnedDto> Badges, IReadOnlyList<LedgerDto> Ledger);
public record LeaderboardRow(int Rank, PersonRef User, int Xp, int Level, bool IsMe);
public record TeamLeagueRow(int Rank, Guid TeamId, string TeamName, int Members, int WeeklyXp, double XpPerMember, bool IsMine);
public record RewardDto(Guid Id, string Name, string Description, int CostCoins, string Category, string ApproverRole, string Icon, int Stock);
public record RedemptionDto(Guid Id, PersonRef User, RewardDto Reward, string Status, DateTime CreatedAtUtc, DateTime? DecidedAtUtc);

internal static class GameMapping
{
    public static RewardDto Dto(Reward r) => new(r.Id, r.Name, r.Description, r.CostCoins, r.Category.ToString(), r.ApproverRole.ToString(), r.Icon, r.Stock);
    public static RedemptionDto Dto(RewardRedemption x) => new(x.Id, PersonRef.From(x.User!), Dto(x.Reward!), x.Status.ToString(), x.CreatedAtUtc, x.DecidedAtUtc);
}

public record GetWalletQuery : IRequest<WalletDto>;

public class GetWalletHandler(IAppDbContext db, IAccessScope scope) : IRequestHandler<GetWalletQuery, WalletDto>
{
    public async Task<WalletDto> Handle(GetWalletQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var badges = await db.UserBadges.AsNoTracking().Where(b => b.UserId == me.Id).OrderByDescending(b => b.AwardedAtUtc).ToListAsync(ct);
        var ledger = await db.Ledger.AsNoTracking().Where(l => l.UserId == me.Id).OrderByDescending(l => l.CreatedAtUtc).Take(25).ToListAsync(ct);
        return new WalletDto(me.Xp, me.Coins, me.Level, me.Xp % User.XpPerLevel, User.XpPerLevel, me.StreakDays, EventDispatcher.StreakTarget,
            badges.Select(b => new BadgeEarnedDto(b.Code, b.Name, b.AwardedAtUtc)).ToList(),
            ledger.Select(l => new LedgerDto(l.Id, l.Kind.ToString(), l.Currency.ToString(), l.Amount, l.SourceEvent, l.Description, l.CreatedAtUtc)).ToList());
    }
}

/// <summary>All-time XP leaderboard backed by Redis sorted sets (DB fallback).</summary>
public record GetLeaderboardQuery(string Scope) : IRequest<IReadOnlyList<LeaderboardRow>>;

public class GetLeaderboardHandler(IAppDbContext db, IAccessScope scope, ILeaderboard leaderboard) : IRequestHandler<GetLeaderboardQuery, IReadOnlyList<LeaderboardRow>>
{
    public async Task<IReadOnlyList<LeaderboardRow>> Handle(GetLeaderboardQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        IReadOnlyCollection<Guid> among;
        if (r.Scope == "team" && me.TeamId != null)
            among = await db.Users.Where(u => u.TeamId == me.TeamId && u.Role == Role.Agent).Select(u => u.Id).ToListAsync(ct);
        else
            among = await db.Users.Where(u => u.Role == Role.Agent).Select(u => u.Id).ToListAsync(ct);

        var top = await leaderboard.TopAsync(10, among);
        var ids = top.Select(t => t.UserId).ToList();
        var users = await db.Users.AsNoTracking().Include(u => u.Team).Where(u => ids.Contains(u.Id)).ToDictionaryAsync(u => u.Id, ct);
        return top.Where(t => users.ContainsKey(t.UserId)).Select((t, i) =>
            new LeaderboardRow(i + 1, PersonRef.From(users[t.UserId]), t.Xp, User.LevelFor(t.Xp), t.UserId == me.Id)).ToList();
    }
}

/// <summary>Team leagues: weekly XP per member — reduces individual pressure (PRD M5).</summary>
public record GetTeamLeagueQuery : IRequest<IReadOnlyList<TeamLeagueRow>>;

public class GetTeamLeagueHandler(IAppDbContext db, IAccessScope scope, IClock clock) : IRequestHandler<GetTeamLeagueQuery, IReadOnlyList<TeamLeagueRow>>
{
    public async Task<IReadOnlyList<TeamLeagueRow>> Handle(GetTeamLeagueQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var since = clock.UtcNow.AddDays(-7);
        var teams = (await scope.AllTeamsAsync(ct)).Where(t => t.Type == TeamType.Team).ToList();
        var agents = await db.Users.AsNoTracking().Where(u => u.Role == Role.Agent && u.TeamId != null).ToListAsync(ct);
        var weekly = await db.Ledger.AsNoTracking().Where(l => l.Currency == Currency.XP && l.Kind == LedgerKind.Earn && l.CreatedAtUtc >= since)
            .GroupBy(l => l.UserId).Select(g => new { g.Key, Xp = g.Sum(x => x.Amount) }).ToDictionaryAsync(x => x.Key, x => x.Xp, ct);

        return teams.Select(t =>
            {
                var members = agents.Where(a => a.TeamId == t.Id).ToList();
                var xp = members.Sum(m => weekly.GetValueOrDefault(m.Id));
                return (t, members.Count, xp, per: members.Count == 0 ? 0 : Math.Round((double)xp / members.Count, 1));
            })
            .OrderByDescending(x => x.per)
            .Select((x, i) => new TeamLeagueRow(i + 1, x.t.Id, x.t.Name, x.Count, x.xp, x.per, x.t.Id == me.TeamId)).ToList();
    }
}

public record GetRewardsQuery : IRequest<IReadOnlyList<RewardDto>>;

public class GetRewardsHandler(IAppDbContext db) : IRequestHandler<GetRewardsQuery, IReadOnlyList<RewardDto>>
{
    public async Task<IReadOnlyList<RewardDto>> Handle(GetRewardsQuery r, CancellationToken ct) =>
        (await db.Rewards.AsNoTracking().OrderBy(x => x.CostCoins).ToListAsync(ct)).Select(GameMapping.Dto).ToList();
}

public record GetMyRedemptionsQuery : IRequest<IReadOnlyList<RedemptionDto>>;

public class GetMyRedemptionsHandler(IAppDbContext db, IAccessScope scope) : IRequestHandler<GetMyRedemptionsQuery, IReadOnlyList<RedemptionDto>>
{
    public async Task<IReadOnlyList<RedemptionDto>> Handle(GetMyRedemptionsQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var list = await db.RewardRedemptions.AsNoTracking().Include(x => x.User).ThenInclude(u => u!.Team).Include(x => x.Reward)
            .Where(x => x.UserId == me.Id).OrderByDescending(x => x.CreatedAtUtc).Take(20).ToListAsync(ct);
        return list.Select(GameMapping.Dto).ToList();
    }
}

public record RedeemRewardCommand(Guid RewardId) : IRequest<RedemptionDto>;

public class RedeemRewardHandler(IAppDbContext db, IAccessScope scope, IGamificationService game, INotifier notifier, IClock clock)
    : IRequestHandler<RedeemRewardCommand, RedemptionDto>
{
    public async Task<RedemptionDto> Handle(RedeemRewardCommand r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var reward = await db.Rewards.FirstOrDefaultAsync(x => x.Id == r.RewardId, ct) ?? throw new NotFoundException("Ödül");
        if (reward.Stock <= 0) throw new ValidationException("Bu ödülün stoğu tükendi.");
        await game.SpendAsync(me.Id, reward.CostCoins, "REWARD_REDEEM", reward.Name, reward.Id, ct);
        reward.Stock--;
        var redemption = new RewardRedemption { UserId = me.Id, User = me, RewardId = reward.Id, Reward = reward, CreatedAtUtc = clock.UtcNow };
        db.RewardRedemptions.Add(redemption);
        await db.SaveChangesAsync(ct);
        await notifier.NotifyRoleAsync(reward.ApproverRole, "Ödül talebi onay bekliyor", $"{me.FullName}: {reward.Name}", "reward", "/rewards", ct);
        return GameMapping.Dto(redemption);
    }
}

public record GetPendingRedemptionsQuery : IRequest<IReadOnlyList<RedemptionDto>>;

public class GetPendingRedemptionsHandler(IAppDbContext db, IAccessScope scope) : IRequestHandler<GetPendingRedemptionsQuery, IReadOnlyList<RedemptionDto>>
{
    public async Task<IReadOnlyList<RedemptionDto>> Handle(GetPendingRedemptionsQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        if (me.Role == Role.Agent) return Array.Empty<RedemptionDto>();
        var list = await db.RewardRedemptions.AsNoTracking().Include(x => x.User).ThenInclude(u => u!.Team).Include(x => x.Reward)
            .Where(x => x.Status == RedemptionStatus.Pending && (me.Role == Role.HQ || x.Reward!.ApproverRole == me.Role))
            .OrderBy(x => x.CreatedAtUtc).ToListAsync(ct);
        return list.Select(GameMapping.Dto).ToList();
    }
}

public record DecideRedemptionCommand(Guid Id, bool Approve) : IRequest<RedemptionDto>;

public class DecideRedemptionHandler(IAppDbContext db, IAccessScope scope, IGamificationService game, INotifier notifier, IClock clock)
    : IRequestHandler<DecideRedemptionCommand, RedemptionDto>
{
    public async Task<RedemptionDto> Handle(DecideRedemptionCommand r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var x = await db.RewardRedemptions.Include(z => z.User).ThenInclude(u => u!.Team).Include(z => z.Reward)
            .FirstOrDefaultAsync(z => z.Id == r.Id, ct) ?? throw new NotFoundException("Talep");
        if (me.Role != Role.HQ && x.Reward!.ApproverRole != me.Role) throw new ForbiddenException();
        if (x.Status != RedemptionStatus.Pending) throw new ValidationException("Talep zaten sonuçlanmış.");
        x.Status = r.Approve ? RedemptionStatus.Approved : RedemptionStatus.Rejected;
        x.DecidedById = me.Id;
        x.DecidedAtUtc = clock.UtcNow;
        if (!r.Approve)
        {
            x.Reward!.Stock++;
            await game.AwardAsync(x.UserId, 0, x.Reward.CostCoins, "REWARD_REFUND", $"İade: {x.Reward.Name}", x.Id, ct);
        }
        await db.SaveChangesAsync(ct);
        await notifier.NotifyUsersAsync(new[] { x.UserId }, r.Approve ? "Ödülün onaylandı 🎁" : "Ödül talebin reddedildi",
            r.Approve ? x.Reward!.Name : $"{x.Reward!.Name} — coin'lerin iade edildi.", "reward", "/rewards", ct);
        return GameMapping.Dto(x);
    }
}
