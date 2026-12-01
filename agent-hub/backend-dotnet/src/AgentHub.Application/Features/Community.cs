using AgentHub.Application.Common;
using AgentHub.Domain;
using AgentHub.Domain.Entities;
using AgentHub.Domain.Events;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AgentHub.Application.Features.Community;

public record BadgeDto(string Code, string Name, string Icon, string Value);

public record PostDto(
    Guid Id, string Type, PersonRef Author, PersonRef? Recipient, BadgeDto? Badge, string Content,
    int LikeCount, bool LikedByMe, DateTime CreatedAtUtc, string ModerationStatus, string? ModerationReason);

public record PulseSummaryRow(Guid TeamId, string TeamName, int TodayCount, double? TodayAvg, double? WeekAvg, bool Alert, string Note);

internal static class PostMapping
{
    public static BadgeDto? Badge(string? code) => KudosBadges.Find(code) is { } b ? new BadgeDto(b.Code, b.Name, b.Icon, b.Value) : null;

    public static PostDto Dto(SocialPost p, bool liked) => new(p.Id, p.Type.ToString(), PersonRef.From(p.Author!),
        p.Recipient != null ? PersonRef.From(p.Recipient) : null, Badge(p.BadgeCode), p.Content, p.LikeCount, liked,
        p.CreatedAtUtc, p.ModerationStatus.ToString(), p.ModerationReason);

    /// <summary>AI moderation: block customer PII (card no, TCKN, IBAN), flag toxic content for TL review.</summary>
    public static async Task ModerateAsync(IAiCoachClient ai, SocialPost post, CancellationToken ct)
    {
        var m = await ai.ModerateAsync(post.Content, ct);
        post.Sentiment = m.Sentiment;
        switch (m.Decision)
        {
            case "block": throw new ValidationException($"Paylaşım engellendi: {m.Reason}");
            case "flag":
                post.ModerationStatus = ModerationStatus.Flagged;
                post.ModerationReason = m.Reason;
                break;
        }
    }
}

public record GetBadgesQuery : IRequest<IReadOnlyList<BadgeDto>>;

public class GetBadgesHandler : IRequestHandler<GetBadgesQuery, IReadOnlyList<BadgeDto>>
{
    public Task<IReadOnlyList<BadgeDto>> Handle(GetBadgesQuery r, CancellationToken ct) =>
        Task.FromResult<IReadOnlyList<BadgeDto>>(KudosBadges.All.Select(b => new BadgeDto(b.Code, b.Name, b.Icon, b.Value)).ToList());
}

public record GetFeedQuery(int Take, bool KudosOnly) : IRequest<IReadOnlyList<PostDto>>;

public class GetFeedHandler(IAppDbContext db, IAccessScope scope) : IRequestHandler<GetFeedQuery, IReadOnlyList<PostDto>>
{
    public async Task<IReadOnlyList<PostDto>> Handle(GetFeedQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var moderator = me.Role is Role.TeamLeader or Role.HQ;
        var q = db.SocialPosts.AsNoTracking().Include(p => p.Author).ThenInclude(a => a!.Team).Include(p => p.Recipient).ThenInclude(a => a!.Team)
            .Where(p => p.ModerationStatus == ModerationStatus.Approved
                        || p.AuthorId == me.Id
                        || (moderator && p.ModerationStatus == ModerationStatus.Flagged));
        if (r.KudosOnly) q = q.Where(p => p.Type == PostType.Kudos);
        var posts = await q.OrderByDescending(p => p.CreatedAtUtc).Take(Math.Clamp(r.Take, 1, 100)).ToListAsync(ct);
        var ids = posts.Select(p => p.Id).ToList();
        var liked = (await db.PostLikes.Where(l => l.UserId == me.Id && ids.Contains(l.PostId)).Select(l => l.PostId).ToListAsync(ct)).ToHashSet();
        return posts.Select(p => PostMapping.Dto(p, liked.Contains(p.Id))).ToList();
    }
}

public record CreatePostCommand(string Content, PostType Type) : IRequest<PostDto>;

public class CreatePostHandler(IAppDbContext db, IAccessScope scope, IAiCoachClient ai, INotifier notifier, IClock clock) : IRequestHandler<CreatePostCommand, PostDto>
{
    public async Task<PostDto> Handle(CreatePostCommand r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        if (string.IsNullOrWhiteSpace(r.Content) || r.Content.Length > 1000) throw new ValidationException("Paylaşım 1-1000 karakter olmalı.");
        var post = new SocialPost { AuthorId = me.Id, Author = me, Type = r.Type == PostType.Kudos ? PostType.Post : r.Type, Content = r.Content.Trim(), CreatedAtUtc = clock.UtcNow };
        await PostMapping.ModerateAsync(ai, post, ct);
        db.SocialPosts.Add(post);
        await db.SaveChangesAsync(ct);
        if (post.ModerationStatus == ModerationStatus.Flagged)
        {
            var leaders = await db.Users.Where(u => u.Role == Role.TeamLeader && u.TeamId == me.TeamId).Select(u => u.Id).ToListAsync(ct);
            await notifier.NotifyUsersAsync(leaders, "Moderasyon bekleyen paylaşım", $"{me.FullName} paylaşımı incelemeye alındı: {post.ModerationReason}", "moderation", "/community", ct);
        }
        else await notifier.BroadcastAsync("feed", new { postId = post.Id }, ct);
        return PostMapping.Dto(post, false);
    }
}

public record SendKudosCommand(Guid RecipientId, string BadgeCode, string Message) : IRequest<PostDto>;

public class SendKudosHandler(IAppDbContext db, IAccessScope scope, IAiCoachClient ai, INotifier notifier, IEventDispatcher events, IClock clock)
    : IRequestHandler<SendKudosCommand, PostDto>
{
    public async Task<PostDto> Handle(SendKudosCommand r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        if (r.RecipientId == me.Id) throw new ValidationException("Kendine kudos gönderemezsin. 🙂");
        var badge = KudosBadges.Find(r.BadgeCode) ?? throw new ValidationException("Geçersiz rozet.");
        var recipient = await db.Users.Include(u => u.Team).FirstOrDefaultAsync(u => u.Id == r.RecipientId, ct) ?? throw new NotFoundException("Kullanıcı");
        var post = new SocialPost
        {
            AuthorId = me.Id, Author = me, RecipientId = recipient.Id, Recipient = recipient, Type = PostType.Kudos,
            BadgeCode = badge.Code, Content = string.IsNullOrWhiteSpace(r.Message) ? badge.Name : r.Message.Trim(), CreatedAtUtc = clock.UtcNow,
        };
        await PostMapping.ModerateAsync(ai, post, ct);
        db.SocialPosts.Add(post);
        await db.SaveChangesAsync(ct);
        await notifier.NotifyUsersAsync(new[] { recipient.Id }, $"{me.FullName} sana kudos gönderdi! {badge.Name}", post.Content, "kudos", "/community", ct);
        await events.DispatchAsync(new KudosSent(me.Id, recipient.Id, badge.Code), ct);
        await notifier.BroadcastAsync("feed", new { postId = post.Id }, ct);
        return PostMapping.Dto(post, false);
    }
}

public record ToggleLikeCommand(Guid PostId) : IRequest<int>;

public class ToggleLikeHandler(IAppDbContext db, IAccessScope scope) : IRequestHandler<ToggleLikeCommand, int>
{
    public async Task<int> Handle(ToggleLikeCommand r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var post = await db.SocialPosts.FirstOrDefaultAsync(p => p.Id == r.PostId, ct) ?? throw new NotFoundException("Paylaşım");
        var like = await db.PostLikes.FirstOrDefaultAsync(l => l.PostId == r.PostId && l.UserId == me.Id, ct);
        if (like == null) { db.PostLikes.Add(new PostLike { PostId = post.Id, UserId = me.Id }); post.LikeCount++; }
        else { db.PostLikes.Remove(like); post.LikeCount = Math.Max(0, post.LikeCount - 1); }
        await db.SaveChangesAsync(ct);
        return post.LikeCount;
    }
}

public record ModeratePostCommand(Guid PostId, bool Approve) : IRequest<Unit>;

public class ModeratePostHandler(IAppDbContext db, IAccessScope scope) : IRequestHandler<ModeratePostCommand, Unit>
{
    public async Task<Unit> Handle(ModeratePostCommand r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        if (me.Role is not (Role.TeamLeader or Role.HQ)) throw new ForbiddenException("Moderasyon yetkisi TL ve Genel Merkez'dedir.");
        var post = await db.SocialPosts.FirstOrDefaultAsync(p => p.Id == r.PostId, ct) ?? throw new NotFoundException("Paylaşım");
        post.ModerationStatus = r.Approve ? ModerationStatus.Approved : ModerationStatus.Removed;
        post.ModerationReason = r.Approve ? null : $"{me.FullName} tarafından kaldırıldı";
        await db.SaveChangesAsync(ct);
        return Unit.Value;
    }
}

public record SearchPeopleQuery(string? Query) : IRequest<IReadOnlyList<PersonRef>>;

public class SearchPeopleHandler(IAppDbContext db, IAccessScope scope) : IRequestHandler<SearchPeopleQuery, IReadOnlyList<PersonRef>>
{
    public async Task<IReadOnlyList<PersonRef>> Handle(SearchPeopleQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var users = await db.Users.AsNoTracking().Include(u => u.Team).Where(u => u.Id != me.Id).ToListAsync(ct);
        var q = r.Query?.Trim();
        return users
            .Where(u => string.IsNullOrEmpty(q) || u.FullName.Contains(q, StringComparison.CurrentCultureIgnoreCase))
            .OrderByDescending(u => u.TeamId == me.TeamId).ThenBy(u => u.FullName)
            .Take(20).Select(PersonRef.From).ToList();
    }
}

// ---------- Pulse check (anonymised) ----------

public record SubmitPulseCommand(int Energy) : IRequest<Unit>;

public class SubmitPulseHandler(IAppDbContext db, IAccessScope scope, IGamificationService game, IClock clock) : IRequestHandler<SubmitPulseCommand, Unit>
{
    public async Task<Unit> Handle(SubmitPulseCommand r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        if (r.Energy is < 1 or > 5) throw new ValidationException("Enerji 1-5 arasında olmalı.");
        var today = TrTime.Today(clock.UtcNow);
        var user = await db.Users.FirstAsync(u => u.Id == me.Id, ct);
        if (user.LastPulseDate == today) throw new ValidationException("Bugünkü nabız anketini zaten yanıtladın.");
        user.LastPulseDate = today;
        // Stored without free text; reports only expose team aggregates with n ≥ 3.
        db.PulseResponses.Add(new PulseResponse { UserId = me.Id, TeamId = me.TeamId, Date = today, Energy = r.Energy });
        await game.AwardAsync(me.Id, 5, 0, "PULSE_CHECK", "Gün içi nabız", null, ct);
        await db.SaveChangesAsync(ct);
        return Unit.Value;
    }
}

public record GetPulseSummaryQuery : IRequest<IReadOnlyList<PulseSummaryRow>>;

public class GetPulseSummaryHandler(IAppDbContext db, IAccessScope scope, IClock clock) : IRequestHandler<GetPulseSummaryQuery, IReadOnlyList<PulseSummaryRow>>
{
    public const int MinGroupSize = 3;

    public async Task<IReadOnlyList<PulseSummaryRow>> Handle(GetPulseSummaryQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var root = await scope.RootTeamAsync(Module.Pulse, ct) ?? throw new ForbiddenException("Nabız raporlarına erişiminiz yok.");
        var teamIds = await scope.SubtreeTeamIdsAsync(root, ct);
        var teams = (await scope.AllTeamsAsync(ct)).Where(t => teamIds.Contains(t.Id) && t.Type == TeamType.Team).ToList();
        var today = TrTime.Today(clock.UtcNow);
        var since = today.AddDays(-6);
        var responses = await db.PulseResponses.AsNoTracking()
            .Where(p => p.Date >= since && p.TeamId != null && teamIds.Contains(p.TeamId.Value)).ToListAsync(ct);

        return teams.OrderBy(t => t.Name).Select(t =>
        {
            var week = responses.Where(p => p.TeamId == t.Id).ToList();
            var day = week.Where(p => p.Date == today).ToList();
            double? todayAvg = day.Count >= MinGroupSize ? Math.Round(day.Average(p => p.Energy), 1) : null;
            double? weekAvg = week.Count >= MinGroupSize ? Math.Round(week.Average(p => p.Energy), 1) : null;
            var alert = (todayAvg ?? weekAvg ?? 5) <= 2.6;
            var note = day.Count < MinGroupSize ? $"Bugün yetersiz örneklem (n<{MinGroupSize}), anonimlik korunuyor" : alert ? "Tükenmişlik erken uyarısı" : "Normal";
            return new PulseSummaryRow(t.Id, t.Name, day.Count, todayAvg, weekAvg, alert, note);
        }).ToList();
    }
}
