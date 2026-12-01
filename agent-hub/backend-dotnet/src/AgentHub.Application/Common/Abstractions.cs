using AgentHub.Domain;
using AgentHub.Domain.Entities;
using AgentHub.Domain.Events;
using Microsoft.EntityFrameworkCore;

namespace AgentHub.Application.Common;

public interface IAppDbContext
{
    DbSet<Team> Teams { get; }
    DbSet<User> Users { get; }
    DbSet<KpiRecord> KpiRecords { get; }
    DbSet<Shift> Shifts { get; }
    DbSet<ShiftActivity> ShiftActivities { get; }
    DbSet<ShiftRequest> ShiftRequests { get; }
    DbSet<Announcement> Announcements { get; }
    DbSet<AnnouncementRead> AnnouncementReads { get; }
    DbSet<CoachingSession> CoachingSessions { get; }
    DbSet<Training> Trainings { get; }
    DbSet<UserTraining> UserTrainings { get; }
    DbSet<SocialPost> SocialPosts { get; }
    DbSet<PostLike> PostLikes { get; }
    DbSet<PulseResponse> PulseResponses { get; }
    DbSet<LedgerEntry> Ledger { get; }
    DbSet<UserBadge> UserBadges { get; }
    DbSet<Reward> Rewards { get; }
    DbSet<RewardRedemption> RewardRedemptions { get; }
    DbSet<Notification> Notifications { get; }
    Task<int> SaveChangesAsync(CancellationToken ct = default);
}

public interface ICurrentUser
{
    bool IsAuthenticated { get; }
    Guid UserId { get; }
    Role Role { get; }
}

public interface INotifier
{
    /// <summary>Persists the notification and pushes it in real time (SignalR).</summary>
    Task NotifyUsersAsync(IEnumerable<Guid> userIds, string title, string body, string type = "info", string? link = null, CancellationToken ct = default);
    Task NotifyRoleAsync(Role role, string title, string body, string type = "info", string? link = null, CancellationToken ct = default);
    /// <summary>Lightweight broadcast without persistence (e.g. "feed changed").</summary>
    Task BroadcastAsync(string channel, object payload, CancellationToken ct = default);
}

public interface IEventBus
{
    Task PublishAsync(IntegrationEvent evt, CancellationToken ct = default);
}

public interface ILeaderboard
{
    Task SetScoreAsync(Guid userId, int xp);
    /// <summary>Returns (userId, xp) ordered descending, optionally restricted to a set of users.</summary>
    Task<IReadOnlyList<(Guid UserId, int Xp)>> TopAsync(int take, IReadOnlyCollection<Guid>? among = null);
}

public interface ITokenService
{
    string CreateToken(User user);
}

public interface IUserAuthenticator
{
    /// <summary>Returns the matching user or null. Demo mode: any seeded employee number; LDAP mode: directory bind.</summary>
    Task<User?> AuthenticateAsync(string employeeNo, string password, CancellationToken ct);
    bool IsDemoMode { get; }
}

public interface IClock
{
    DateTime UtcNow { get; }
}

public class SystemClock : IClock
{
    public DateTime UtcNow => DateTime.UtcNow;
}

public class AppException(int status, string message) : Exception(message)
{
    public int Status { get; } = status;
}

public class ForbiddenException(string message = "Bu işlem için yetkiniz yok.") : AppException(403, message);
public class NotFoundException(string what) : AppException(404, $"{what} bulunamadı.");
public class ValidationException(string message) : AppException(400, message);
