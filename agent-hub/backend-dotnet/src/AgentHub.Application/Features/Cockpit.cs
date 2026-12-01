using AgentHub.Application.Common;
using AgentHub.Application.Features.Kpi;
using AgentHub.Domain;
using AgentHub.Domain.Entities;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AgentHub.Application.Features.Cockpit;

/// <summary>Prioritised card in the dynamic daily Action Stream (PRD M1).</summary>
public record ActionCard(string Id, string Kind, int Priority, string Title, string Body, string Link, string Cta, int? Xp, DateTime CreatedAtUtc);

public record CockpitDto(
    UserDto User, ShiftDto? TodayShift, DateTime? NextBreakUtc,
    IReadOnlyList<ActionCard> ActionStream, KpiSummaryDto? Kpi, IReadOnlyList<NextBestAction> Insights,
    bool PulseAnsweredToday);

public record GetCockpitQuery : IRequest<CockpitDto>;

public class GetCockpitHandler(IAppDbContext db, IAccessScope scope, IAiCoachClient ai, IClock clock) : IRequestHandler<GetCockpitQuery, CockpitDto>
{
    public async Task<CockpitDto> Handle(GetCockpitQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var now = clock.UtcNow;
        var today = TrTime.Today(now);
        var dayStart = TrTime.StartOfLocalDayUtc(today);
        var cards = new List<ActionCard>();

        var shift = await db.Shifts.AsNoTracking().Include(s => s.Activities)
            .Where(s => s.UserId == me.Id && s.EndUtc >= now && s.StartUtc < dayStart.AddDays(1))
            .OrderBy(s => s.StartUtc).FirstOrDefaultAsync(ct);
        var nextBreak = shift?.Activities.Where(a => a.Type is ShiftActivityType.Break or ShiftActivityType.Lunch && a.StartUtc > now)
            .OrderBy(a => a.StartUtc).FirstOrDefault()?.StartUtc;

        KpiSummaryDto? kpi = null;
        IReadOnlyList<NextBestAction> insights = Array.Empty<NextBestAction>();

        if (me.Role == Role.Agent)
        {
            await AddAgentCardsAsync(me, cards, now, ct);
            kpi = await KpiCalculator.ForUserAsync(db, me.Id, today, ct);

            var latestCoaching = await db.CoachingSessions.AsNoTracking().Where(s => s.AgentId == me.Id)
                .OrderByDescending(s => s.CreatedAtUtc).FirstOrDefaultAsync(ct);
            var weak = latestCoaching == null ? new List<WeakArea>() :
                JsonUtil.Parse<Dictionary<string, int>>(latestCoaching.CriteriaScoresJson)
                    .Where(kv => kv.Value < 75).OrderBy(kv => kv.Value)
                    .Select(kv => new WeakArea(kv.Key, kv.Value, 75 - kv.Value)).ToList();
            var pending = await db.UserTrainings.AsNoTracking().Include(t => t.Training)
                .Where(t => t.UserId == me.Id && t.Status == UserTrainingStatus.Assigned).ToListAsync(ct);
            insights = await ai.NextBestActionsAsync(new NextBestActionRequest(me.FullName, kpi.Trend, kpi.Targets, weak,
                pending.Select(p => new TrainingCandidate(p.Id, p.Training!.Title, p.Training.Competency, p.Training.DurationMinutes, p.Training.XpReward)).ToList()), ct);
        }
        else
        {
            await AddManagerCardsAsync(me, cards, ct);
        }

        var user = await db.Users.AsNoTracking().FirstAsync(u => u.Id == me.Id, ct);
        if (me.Role is Role.Agent or Role.TeamLeader && user.LastPulseDate != today)
            cards.Add(new ActionCard("pulse", "social", 40, "Bugün enerjin nasıl?", "Tek tıkla anonim nabız anketini yanıtla.", "/community", "Yanıtla", 5, now));

        return new CockpitDto(UserDto.From(me), shift == null ? null : ShiftDto.From(shift, me.FullName), nextBreak,
            cards.OrderBy(c => c.Priority).ThenByDescending(c => c.CreatedAtUtc).ToList(), kpi, insights, user.LastPulseDate == today);
    }

    private async Task AddAgentCardsAsync(User me, List<ActionCard> cards, DateTime now, CancellationToken ct)
    {
        // Critical: announcements awaiting "Read & Understood"
        var acked = await db.AnnouncementReads.Where(x => x.UserId == me.Id && x.AcknowledgedAtUtc != null).Select(x => x.AnnouncementId).ToListAsync(ct);
        var critical = await db.Announcements.AsNoTracking().Where(a => a.RequiresAck && !acked.Contains(a.Id)).ToListAsync(ct);
        foreach (var a in critical)
        {
            var sub = a.AudienceTeamId != null ? await scope.SubtreeTeamIdsAsync(a.AudienceTeamId.Value, ct) : null;
            var targeted = (a.AudienceTeamId == null || (me.TeamId != null && sub!.Contains(me.TeamId.Value)))
                           && (a.AudienceSkillGroup == null || a.AudienceSkillGroup == me.SkillGroup);
            if (targeted)
                cards.Add(new ActionCard($"ann-{a.Id}", "critical", 0, "Onaylaman gereken duyuru", a.Title, $"/?announcement={a.Id}", "Oku & Onayla", 10, a.PublishedAtUtc));
        }

        var coaching = await db.CoachingSessions.AsNoTracking().Include(s => s.Coach)
            .Where(s => s.AgentId == me.Id && s.Status == CoachingStatus.AwaitingAgent).ToListAsync(ct);
        foreach (var s in coaching)
            cards.Add(new ActionCard($"coach-{s.Id}", "development", 10, "Yeni koçluk notu eklendi",
                $"{s.Coach!.FullName}, {s.CallId} numaralı çağrını değerlendirdi ({s.OverallScore}/100).", "/coaching", "İncele & İmzala", 15, s.CreatedAtUtc));

        var trainings = await db.UserTrainings.AsNoTracking().Include(t => t.Training)
            .Where(t => t.UserId == me.Id && t.Status == UserTrainingStatus.Assigned).ToListAsync(ct);
        foreach (var t in trainings)
        {
            var overdue = t.DueAtUtc < now;
            cards.Add(new ActionCard($"train-{t.Id}", "learning", overdue ? 5 : 20,
                overdue ? "Süresi geçen mikro-eğitim" : (t.Source == TrainingSource.AI ? "AI koçun bir eğitim önerdi" : "Atanmış mikro-eğitim"),
                $"{t.Training!.Title} • {t.Training.DurationMinutes} dk", $"/learning/{t.Id}", "Başla", t.Training.XpReward, t.AssignedAtUtc));
        }

        var since = now.AddDays(-3);
        var decided = await db.ShiftRequests.AsNoTracking()
            .Where(x => (x.RequesterId == me.Id || x.TargetUserId == me.Id) && x.DecidedAtUtc >= since).ToListAsync(ct);
        foreach (var d in decided)
            cards.Add(new ActionCard($"shift-{d.Id}", "operation", 30,
                d.Status == ShiftRequestStatus.Approved ? "Vardiya talebin onaylandı" : "Vardiya talebin sonuçlandı",
                $"{Shifts.CreateShiftRequestHandler.Label(d.Type)} talebi: {(d.Status == ShiftRequestStatus.Approved ? "Planlama tarafından onaylandı" : "reddedildi")}.",
                "/shifts", "Takvimi Gör", null, d.DecidedAtUtc ?? d.CreatedAtUtc));

        var kudos = await db.SocialPosts.AsNoTracking().Include(p => p.Author)
            .Where(p => p.Type == PostType.Kudos && p.RecipientId == me.Id && p.CreatedAtUtc >= since).ToListAsync(ct);
        foreach (var k in kudos)
            cards.Add(new ActionCard($"kudos-{k.Id}", "social", 35, $"{k.Author!.FullName} sana kudos gönderdi",
                $"{KudosBadges.Find(k.BadgeCode)?.Name}: \"{k.Content}\"", "/community", "Gör", null, k.CreatedAtUtc));
    }

    private async Task AddManagerCardsAsync(User me, List<ActionCard> cards, CancellationToken ct)
    {
        var now = clock.UtcNow;
        if (me.Role is Role.TeamLeader or Role.HQ)
        {
            var visible = await scope.VisibleUserIdsAsync(Module.Shifts, ct);
            var pending = await db.ShiftRequests.CountAsync(x => x.Status == ShiftRequestStatus.PendingTeamLeader && visible.Contains(x.RequesterId), ct);
            if (pending > 0) cards.Add(new ActionCard("tl-approvals", "critical", 0, $"{pending} vardiya talebi ön onayını bekliyor", "Takımından gelen izin/takas talepleri.", "/shifts", "İncele", null, now));
            var flagged = await db.SocialPosts.CountAsync(p => p.ModerationStatus == ModerationStatus.Flagged, ct);
            if (flagged > 0) cards.Add(new ActionCard("moderation", "development", 15, $"{flagged} paylaşım moderasyon bekliyor", "AI moderasyonu tarafından işaretlendi.", "/community", "Moderasyon", null, now));
        }
        if (me.Role is Role.Planning or Role.HQ)
        {
            var pending = await db.ShiftRequests.CountAsync(x => x.Status == ShiftRequestStatus.PendingPlanning, ct);
            if (pending > 0) cards.Add(new ActionCard("plan-approvals", "critical", 0, $"{pending} talep Planlama onayında", "TL ön onayı alınmış talepler.", "/shifts", "Onayla", null, now));
            var slots = await db.UserTrainings.CountAsync(t => t.SlotStatus == SlotStatus.Needed && t.Status == UserTrainingStatus.Assigned, ct);
            if (slots > 0) cards.Add(new ActionCard("slots", "operation", 10, $"{slots} Eğitim Slotu İhtiyacı", "Kalite/Eğitim atamaları için off-phone slot planlayın.", "/shifts", "Slot Ata", null, now));
        }
        if (me.Role is Role.Quality or Role.TeamLeader or Role.HQ)
        {
            var visible = await scope.VisibleUserIdsAsync(Module.Coaching, ct);
            var awaiting = await db.CoachingSessions.CountAsync(s => s.Status == CoachingStatus.AwaitingAgent && visible.Contains(s.AgentId), ct);
            if (awaiting > 0) cards.Add(new ActionCard("coach-wait", "development", 20, $"{awaiting} koçluk formu MT imzası bekliyor", "360° koçluk döngüsü açık kalemler.", "/coaching", "Takip Et", null, now));
        }
        var redemptions = await db.RewardRedemptions.CountAsync(x => x.Status == RedemptionStatus.Pending && (me.Role == Role.HQ || x.Reward!.ApproverRole == me.Role), ct);
        if (redemptions > 0) cards.Add(new ActionCard("rewards", "operation", 25, $"{redemptions} ödül talebi onay bekliyor", "Operasyonel teşvik onay akışı.", "/rewards", "Onayla", null, now));
    }
}
