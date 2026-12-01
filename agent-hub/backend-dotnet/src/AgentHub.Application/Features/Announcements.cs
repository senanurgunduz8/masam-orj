using AgentHub.Application.Common;
using AgentHub.Domain;
using AgentHub.Domain.Entities;
using AgentHub.Domain.Events;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AgentHub.Application.Features.Announcements;

public record AnnouncementDto(
    Guid Id, string Title, string Body, string Priority, string Category, bool RequiresAck,
    DateTime PublishedAtUtc, string PublisherName, string AudienceLabel, DateTime? ReadAtUtc, DateTime? AcknowledgedAtUtc);

public record AnnouncementTrackingDto(
    Guid Id, string Title, string Priority, string Category, DateTime PublishedAtUtc, string AudienceLabel,
    int AudienceCount, int ReadCount, int AckCount, IReadOnlyList<string> PendingNames);

internal static class AudienceResolver
{
    /// <summary>Users targeted by an announcement (agents and TLs inside the audience subtree, filtered by skill group).</summary>
    public static async Task<List<User>> ResolveAsync(IAppDbContext db, IAccessScope scope, Announcement a, CancellationToken ct)
    {
        var q = db.Users.AsNoTracking().Where(u => u.Role == Role.Agent || u.Role == Role.TeamLeader);
        if (a.AudienceSkillGroup != null) q = q.Where(u => u.SkillGroup == a.AudienceSkillGroup || u.Role == Role.TeamLeader);
        var users = await q.ToListAsync(ct);
        if (a.AudienceTeamId != null)
        {
            var sub = await scope.SubtreeTeamIdsAsync(a.AudienceTeamId.Value, ct);
            users = users.Where(u => u.TeamId != null && sub.Contains(u.TeamId.Value)).ToList();
        }
        return users;
    }

    public static bool Targets(Announcement a, User u, HashSet<Guid>? audienceTeams) =>
        (a.AudienceTeamId == null || (u.TeamId != null && audienceTeams != null && audienceTeams.Contains(u.TeamId.Value)))
        && (a.AudienceSkillGroup == null || a.AudienceSkillGroup == u.SkillGroup || u.Role == Role.TeamLeader);

    public static string Label(Announcement a, IReadOnlyList<Team> teams) =>
        (a.AudienceTeamId == null ? "Tüm Organizasyon" : teams.FirstOrDefault(t => t.Id == a.AudienceTeamId)?.Name ?? "?")
        + (a.AudienceSkillGroup != null ? $" • {a.AudienceSkillGroup}" : "");
}

public record GetMyAnnouncementsQuery : IRequest<IReadOnlyList<AnnouncementDto>>;

public class GetMyAnnouncementsHandler(IAppDbContext db, IAccessScope scope) : IRequestHandler<GetMyAnnouncementsQuery, IReadOnlyList<AnnouncementDto>>
{
    public async Task<IReadOnlyList<AnnouncementDto>> Handle(GetMyAnnouncementsQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var teams = await scope.AllTeamsAsync(ct);
        var all = await db.Announcements.AsNoTracking().OrderByDescending(a => a.PublishedAtUtc).Take(50).ToListAsync(ct);
        var publishers = await db.Users.AsNoTracking().Where(u => all.Select(a => a.PublishedById).Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.FullName, ct);
        var reads = await db.AnnouncementReads.AsNoTracking().Where(x => x.UserId == me.Id).ToDictionaryAsync(x => x.AnnouncementId, ct);

        var result = new List<AnnouncementDto>();
        foreach (var a in all)
        {
            // Agents/TLs see only targeted announcements; publishers & HQ see everything.
            if (me.Role is Role.Agent or Role.TeamLeader)
            {
                var sub = a.AudienceTeamId != null ? await scope.SubtreeTeamIdsAsync(a.AudienceTeamId.Value, ct) : null;
                if (!AudienceResolver.Targets(a, me, sub)) continue;
            }
            reads.TryGetValue(a.Id, out var read);
            result.Add(new AnnouncementDto(a.Id, a.Title, a.Body, a.Priority.ToString(), a.Category.ToString(), a.RequiresAck,
                a.PublishedAtUtc, publishers.GetValueOrDefault(a.PublishedById, "?"), AudienceResolver.Label(a, teams),
                read?.ReadAtUtc, read?.AcknowledgedAtUtc));
        }
        return result;
    }
}

public record PublishAnnouncementCommand(
    string Title, string Body, AnnouncementPriority Priority, AnnouncementCategory Category,
    Guid? AudienceTeamId, string? AudienceSkillGroup) : IRequest<AnnouncementTrackingDto>;

public class PublishAnnouncementHandler(IAppDbContext db, IAccessScope scope, INotifier notifier, IClock clock)
    : IRequestHandler<PublishAnnouncementCommand, AnnouncementTrackingDto>
{
    public async Task<AnnouncementTrackingDto> Handle(PublishAnnouncementCommand r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        // PRD §3: Planning → shift announcements, Quality/Training → training announcements, HQ → everything.
        var allowed = me.Role switch
        {
            Role.HQ => true,
            Role.Planning => r.Category == AnnouncementCategory.Shift,
            Role.Quality => r.Category == AnnouncementCategory.Training,
            _ => false,
        };
        if (!allowed) throw new ForbiddenException("Bu kategoride duyuru yayınlama yetkiniz yok.");
        if (string.IsNullOrWhiteSpace(r.Title)) throw new ValidationException("Başlık zorunludur.");

        var a = new Announcement
        {
            Title = r.Title.Trim(), Body = r.Body?.Trim() ?? "", Priority = r.Priority, Category = r.Category,
            AudienceTeamId = r.AudienceTeamId, AudienceSkillGroup = string.IsNullOrWhiteSpace(r.AudienceSkillGroup) ? null : r.AudienceSkillGroup,
            RequiresAck = r.Priority == AnnouncementPriority.Critical, PublishedById = me.Id, PublishedAtUtc = clock.UtcNow,
        };
        db.Announcements.Add(a);
        await db.SaveChangesAsync(ct);

        var audience = await AudienceResolver.ResolveAsync(db, scope, a, ct);
        await notifier.NotifyUsersAsync(audience.Select(u => u.Id),
            a.Priority == AnnouncementPriority.Critical ? $"KRİTİK: {a.Title}" : a.Title,
            a.RequiresAck ? "Okuyup \"Okudum & Anladım\" onayı vermen gerekiyor." : "Yeni duyuru yayınlandı.",
            a.Priority == AnnouncementPriority.Critical ? "critical" : "announcement", "/", ct);

        var teams = await scope.AllTeamsAsync(ct);
        return new AnnouncementTrackingDto(a.Id, a.Title, a.Priority.ToString(), a.Category.ToString(), a.PublishedAtUtc,
            AudienceResolver.Label(a, teams), audience.Count, 0, 0, Array.Empty<string>());
    }
}

public record MarkAnnouncementCommand(Guid Id, bool Acknowledge) : IRequest<Unit>;

public class MarkAnnouncementHandler(IAppDbContext db, IAccessScope scope, IEventDispatcher events, IClock clock) : IRequestHandler<MarkAnnouncementCommand, Unit>
{
    public async Task<Unit> Handle(MarkAnnouncementCommand r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var a = await db.Announcements.FirstOrDefaultAsync(x => x.Id == r.Id, ct) ?? throw new NotFoundException("Duyuru");
        var read = await db.AnnouncementReads.FirstOrDefaultAsync(x => x.AnnouncementId == r.Id && x.UserId == me.Id, ct);
        if (read == null)
        {
            read = new AnnouncementRead { AnnouncementId = a.Id, UserId = me.Id, ReadAtUtc = clock.UtcNow };
            db.AnnouncementReads.Add(read);
        }
        var newlyAcked = false;
        if (r.Acknowledge && read.AcknowledgedAtUtc == null)
        {
            read.AcknowledgedAtUtc = clock.UtcNow; // audit trail
            newlyAcked = true;
        }
        await db.SaveChangesAsync(ct);
        if (newlyAcked && me.Role == Role.Agent)
            await events.DispatchAsync(new AnnouncementAcknowledged(me.Id, a.Id), ct);
        return Unit.Value;
    }
}

/// <summary>Read-receipt tracking for publishers (HQ/Planning/Quality) and team follow-up for TLs.</summary>
public record GetAnnouncementTrackingQuery : IRequest<IReadOnlyList<AnnouncementTrackingDto>>;

public class GetAnnouncementTrackingHandler(IAppDbContext db, IAccessScope scope, IClock clock)
    : IRequestHandler<GetAnnouncementTrackingQuery, IReadOnlyList<AnnouncementTrackingDto>>
{
    public async Task<IReadOnlyList<AnnouncementTrackingDto>> Handle(GetAnnouncementTrackingQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        if (me.Role == Role.Agent) throw new ForbiddenException();
        var teams = await scope.AllTeamsAsync(ct);
        var since = clock.UtcNow.AddDays(-30);
        var list = await db.Announcements.AsNoTracking().Where(a => a.PublishedAtUtc >= since)
            .OrderByDescending(a => a.PublishedAtUtc).Take(15).ToListAsync(ct);
        HashSet<Guid>? teamFilter = me.Role == Role.TeamLeader ? await scope.VisibleUserIdsAsync(Module.Kpi, ct) : null;

        var result = new List<AnnouncementTrackingDto>();
        foreach (var a in list)
        {
            var audience = await AudienceResolver.ResolveAsync(db, scope, a, ct);
            if (teamFilter != null) audience = audience.Where(u => teamFilter.Contains(u.Id)).ToList();
            if (audience.Count == 0) continue;
            var ids = audience.Select(u => u.Id).ToList();
            var reads = await db.AnnouncementReads.AsNoTracking().Where(x => x.AnnouncementId == a.Id && ids.Contains(x.UserId)).ToListAsync(ct);
            var done = (a.RequiresAck ? reads.Where(x => x.AcknowledgedAtUtc != null) : reads).Select(x => x.UserId).ToHashSet();
            var pending = audience.Where(u => !done.Contains(u.Id)).Select(u => u.FullName).OrderBy(n => n).Take(20).ToList();
            result.Add(new AnnouncementTrackingDto(a.Id, a.Title, a.Priority.ToString(), a.Category.ToString(), a.PublishedAtUtc,
                AudienceResolver.Label(a, teams), audience.Count, reads.Count, reads.Count(x => x.AcknowledgedAtUtc != null), pending));
        }
        return result;
    }
}
