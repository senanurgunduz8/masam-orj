using AgentHub.Domain;
using AgentHub.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace AgentHub.Application.Common;

public enum Module { Kpi, Shifts, Coaching, Training, Gamification, Pulse }

public enum AccessLevel { None, Self, Team, Scope, All }

/// <summary>
/// PRD §3 hierarchical data privacy matrix (read access). Write rules are enforced in each command handler.
/// Team  = subtree of the user's home team (Team Leader).
/// Scope = subtree of the user's responsibility root (ScopeTeamId ?? TeamId).
/// </summary>
public static class AccessPolicy
{
    private static readonly Dictionary<(Module, Role), AccessLevel> Matrix = new()
    {
        [(Module.Kpi, Role.Agent)] = AccessLevel.Self,
        [(Module.Kpi, Role.TeamLeader)] = AccessLevel.Team,
        [(Module.Kpi, Role.Planning)] = AccessLevel.All,       // read-only, capacity planning
        [(Module.Kpi, Role.Quality)] = AccessLevel.Scope,
        [(Module.Kpi, Role.HQ)] = AccessLevel.All,

        [(Module.Shifts, Role.Agent)] = AccessLevel.Self,
        [(Module.Shifts, Role.TeamLeader)] = AccessLevel.Team,
        [(Module.Shifts, Role.Planning)] = AccessLevel.All,
        [(Module.Shifts, Role.Quality)] = AccessLevel.All,     // read-only, for training planning
        [(Module.Shifts, Role.HQ)] = AccessLevel.All,

        [(Module.Coaching, Role.Agent)] = AccessLevel.Self,
        [(Module.Coaching, Role.TeamLeader)] = AccessLevel.Team,
        [(Module.Coaching, Role.Planning)] = AccessLevel.None,
        [(Module.Coaching, Role.Quality)] = AccessLevel.Scope,
        [(Module.Coaching, Role.HQ)] = AccessLevel.All,

        [(Module.Training, Role.Agent)] = AccessLevel.Self,
        [(Module.Training, Role.TeamLeader)] = AccessLevel.Team,
        [(Module.Training, Role.Planning)] = AccessLevel.All,
        [(Module.Training, Role.Quality)] = AccessLevel.Scope,
        [(Module.Training, Role.HQ)] = AccessLevel.All,

        [(Module.Gamification, Role.Agent)] = AccessLevel.Self,
        [(Module.Gamification, Role.TeamLeader)] = AccessLevel.Team,
        [(Module.Gamification, Role.Planning)] = AccessLevel.All,
        [(Module.Gamification, Role.Quality)] = AccessLevel.Scope,
        [(Module.Gamification, Role.HQ)] = AccessLevel.All,

        [(Module.Pulse, Role.Agent)] = AccessLevel.None,
        [(Module.Pulse, Role.TeamLeader)] = AccessLevel.Team,
        [(Module.Pulse, Role.Planning)] = AccessLevel.None,
        [(Module.Pulse, Role.Quality)] = AccessLevel.None,
        [(Module.Pulse, Role.HQ)] = AccessLevel.All,
    };

    public static AccessLevel For(Module module, Role role) =>
        Matrix.TryGetValue((module, role), out var level) ? level : AccessLevel.None;
}

public interface IAccessScope
{
    Task<User> CurrentAsync(CancellationToken ct = default);
    Task<IReadOnlyList<Team>> AllTeamsAsync(CancellationToken ct = default);
    Task<HashSet<Guid>> SubtreeTeamIdsAsync(Guid rootTeamId, CancellationToken ct = default);
    /// <summary>Root team of what the current user may see for a module (null = whole org, or nothing if level is Self/None).</summary>
    Task<Guid?> RootTeamAsync(Module module, CancellationToken ct = default);
    Task<HashSet<Guid>> VisibleUserIdsAsync(Module module, CancellationToken ct = default);
    Task EnsureCanSeeAsync(Guid userId, Module module, CancellationToken ct = default);
}

public class AccessScope(IAppDbContext db, ICurrentUser currentUser) : IAccessScope
{
    private User? _me;
    private List<Team>? _teams;

    public async Task<User> CurrentAsync(CancellationToken ct = default)
    {
        if (!currentUser.IsAuthenticated) throw new AppException(401, "Oturum bulunamadı.");
        return _me ??= await db.Users.Include(u => u.Team).FirstOrDefaultAsync(u => u.Id == currentUser.UserId, ct)
                       ?? throw new AppException(401, "Kullanıcı bulunamadı.");
    }

    public async Task<IReadOnlyList<Team>> AllTeamsAsync(CancellationToken ct = default) =>
        _teams ??= await db.Teams.AsNoTracking().ToListAsync(ct);

    public async Task<HashSet<Guid>> SubtreeTeamIdsAsync(Guid rootTeamId, CancellationToken ct = default)
    {
        var teams = await AllTeamsAsync(ct);
        var result = new HashSet<Guid> { rootTeamId };
        var queue = new Queue<Guid>(new[] { rootTeamId });
        while (queue.Count > 0)
        {
            var id = queue.Dequeue();
            foreach (var child in teams.Where(t => t.ParentTeamId == id))
                if (result.Add(child.Id)) queue.Enqueue(child.Id);
        }
        return result;
    }

    public async Task<Guid?> RootTeamAsync(Module module, CancellationToken ct = default)
    {
        var me = await CurrentAsync(ct);
        return AccessPolicy.For(module, me.Role) switch
        {
            AccessLevel.Team => me.TeamId,
            AccessLevel.Scope => me.ScopeTeamId ?? me.TeamId,
            AccessLevel.All => (await AllTeamsAsync(ct)).FirstOrDefault(t => t.ParentTeamId == null)?.Id,
            _ => null,
        };
    }

    public async Task<HashSet<Guid>> VisibleUserIdsAsync(Module module, CancellationToken ct = default)
    {
        var me = await CurrentAsync(ct);
        var level = AccessPolicy.For(module, me.Role);
        switch (level)
        {
            case AccessLevel.None: return new HashSet<Guid>();
            case AccessLevel.Self: return new HashSet<Guid> { me.Id };
            case AccessLevel.All:
                return (await db.Users.Select(u => u.Id).ToListAsync(ct)).ToHashSet();
            default:
                var root = await RootTeamAsync(module, ct);
                if (root is null) return new HashSet<Guid> { me.Id };
                var teamIds = await SubtreeTeamIdsAsync(root.Value, ct);
                var ids = await db.Users.Where(u => u.TeamId != null && teamIds.Contains(u.TeamId.Value))
                    .Select(u => u.Id).ToListAsync(ct);
                var set = ids.ToHashSet();
                set.Add(me.Id);
                return set;
        }
    }

    public async Task EnsureCanSeeAsync(Guid userId, Module module, CancellationToken ct = default)
    {
        var visible = await VisibleUserIdsAsync(module, ct);
        if (!visible.Contains(userId)) throw new ForbiddenException("Bu kullanıcının verisi yetki alanınız dışında.");
    }
}
