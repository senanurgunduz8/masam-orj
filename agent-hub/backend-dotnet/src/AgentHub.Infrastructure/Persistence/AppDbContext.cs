using AgentHub.Application.Common;
using AgentHub.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace AgentHub.Infrastructure.Persistence;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options), IAppDbContext
{
    public DbSet<Team> Teams => Set<Team>();
    public DbSet<User> Users => Set<User>();
    public DbSet<KpiRecord> KpiRecords => Set<KpiRecord>();
    public DbSet<Shift> Shifts => Set<Shift>();
    public DbSet<ShiftActivity> ShiftActivities => Set<ShiftActivity>();
    public DbSet<ShiftRequest> ShiftRequests => Set<ShiftRequest>();
    public DbSet<Announcement> Announcements => Set<Announcement>();
    public DbSet<AnnouncementRead> AnnouncementReads => Set<AnnouncementRead>();
    public DbSet<CoachingSession> CoachingSessions => Set<CoachingSession>();
    public DbSet<Training> Trainings => Set<Training>();
    public DbSet<UserTraining> UserTrainings => Set<UserTraining>();
    public DbSet<SocialPost> SocialPosts => Set<SocialPost>();
    public DbSet<PostLike> PostLikes => Set<PostLike>();
    public DbSet<PulseResponse> PulseResponses => Set<PulseResponse>();
    public DbSet<LedgerEntry> Ledger => Set<LedgerEntry>();
    public DbSet<UserBadge> UserBadges => Set<UserBadge>();
    public DbSet<Reward> Rewards => Set<Reward>();
    public DbSet<RewardRedemption> RewardRedemptions => Set<RewardRedemption>();
    public DbSet<Notification> Notifications => Set<Notification>();

    protected override void ConfigureConventions(ModelConfigurationBuilder b)
    {
        b.Properties<Enum>().HaveConversion<string>().HaveMaxLength(32);
        // All timestamps are UTC; SQLite loses DateTimeKind, Npgsql requires Kind=Utc for timestamptz.
        b.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
    }

    private class UtcDateTimeConverter() : Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter<DateTime, DateTime>(
        v => v.Kind == DateTimeKind.Utc ? v : v.Kind == DateTimeKind.Unspecified ? DateTime.SpecifyKind(v, DateTimeKind.Utc) : v.ToUniversalTime(),
        v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

    protected override void OnModelCreating(ModelBuilder b)
    {
        var isNpgsql = Database.ProviderName?.Contains("Npgsql") == true;
        void Jsonb<T>(System.Linq.Expressions.Expression<Func<T, string>> prop) where T : class
        {
            var p = b.Entity<T>().Property(prop);
            if (isNpgsql) p.HasColumnType("jsonb");
        }

        b.Entity<Team>(e =>
        {
            e.HasOne(t => t.Parent).WithMany(t => t.Children).HasForeignKey(t => t.ParentTeamId).OnDelete(DeleteBehavior.Restrict);
            e.Property(t => t.Name).HasMaxLength(120);
        });

        b.Entity<User>(e =>
        {
            e.HasIndex(u => u.EmployeeNo).IsUnique();
            e.HasOne(u => u.Team).WithMany().HasForeignKey(u => u.TeamId).OnDelete(DeleteBehavior.Restrict);
            e.Property(u => u.FullName).HasMaxLength(120);
        });

        b.Entity<KpiRecord>(e => e.HasIndex(k => new { k.UserId, k.Date }).IsUnique());
        Jsonb<KpiRecord>(k => k.TargetsJson);

        b.Entity<Shift>(e =>
        {
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId);
            e.HasMany(s => s.Activities).WithOne().HasForeignKey(a => a.ShiftId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(s => new { s.UserId, s.StartUtc });
        });

        b.Entity<ShiftRequest>(e =>
        {
            e.HasOne(r => r.Requester).WithMany().HasForeignKey(r => r.RequesterId);
            e.HasIndex(r => r.Status);
        });

        b.Entity<AnnouncementRead>(e => e.HasIndex(r => new { r.AnnouncementId, r.UserId }).IsUnique());

        b.Entity<CoachingSession>(e =>
        {
            e.HasOne(s => s.Agent).WithMany().HasForeignKey(s => s.AgentId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(s => s.Coach).WithMany().HasForeignKey(s => s.CoachId).OnDelete(DeleteBehavior.Restrict);
        });
        Jsonb<CoachingSession>(s => s.CriteriaScoresJson);
        Jsonb<Training>(t => t.ContentJson);
        Jsonb<Training>(t => t.QuizJson);

        b.Entity<UserTraining>(e =>
        {
            e.HasOne(t => t.User).WithMany().HasForeignKey(t => t.UserId);
            e.HasOne(t => t.Training).WithMany().HasForeignKey(t => t.TrainingId);
            e.HasIndex(t => new { t.UserId, t.Status });
        });

        b.Entity<SocialPost>(e =>
        {
            e.HasOne(p => p.Author).WithMany().HasForeignKey(p => p.AuthorId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(p => p.Recipient).WithMany().HasForeignKey(p => p.RecipientId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(p => p.CreatedAtUtc);
        });
        b.Entity<PostLike>(e => e.HasIndex(l => new { l.PostId, l.UserId }).IsUnique());
        b.Entity<PulseResponse>(e => e.HasIndex(p => new { p.TeamId, p.Date }));
        b.Entity<LedgerEntry>(e => e.HasIndex(l => new { l.UserId, l.CreatedAtUtc }));

        b.Entity<RewardRedemption>(e =>
        {
            e.HasOne(r => r.User).WithMany().HasForeignKey(r => r.UserId);
            e.HasOne(r => r.Reward).WithMany().HasForeignKey(r => r.RewardId);
        });
        b.Entity<Notification>(e => e.HasIndex(n => new { n.UserId, n.CreatedAtUtc }));
    }
}
