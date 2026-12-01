using AgentHub.Application.Common;
using AgentHub.Domain;
using AgentHub.Domain.Entities;
using AgentHub.Domain.Events;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AgentHub.Application.Features.Shifts;

public record ShiftBrief(Guid Id, DateTime StartUtc, DateTime EndUtc);

public record ShiftRequestDto(
    Guid Id, string Type, string Status, PersonRef Requester, PersonRef? Target,
    ShiftBrief? Shift, ShiftBrief? TargetShift, DateTime? RequestedStartUtc, DateTime? RequestedEndUtc,
    string Reason, string? SlaImpact, string? DecisionNote, DateTime CreatedAtUtc, DateTime? DecidedAtUtc);

public record ShiftRequestsDto(IReadOnlyList<ShiftRequestDto> Mine, IReadOnlyList<ShiftRequestDto> ToApprove);

internal static class ShiftMapping
{
    public static async Task<List<ShiftRequestDto>> MapAsync(IAppDbContext db, List<ShiftRequest> requests, CancellationToken ct)
    {
        var userIds = requests.Select(r => r.RequesterId).Concat(requests.Where(r => r.TargetUserId != null).Select(r => r.TargetUserId!.Value)).Distinct().ToList();
        var users = await db.Users.Include(u => u.Team).Where(u => userIds.Contains(u.Id)).ToDictionaryAsync(u => u.Id, ct);
        var shiftIds = requests.SelectMany(r => new[] { r.ShiftId, r.TargetShiftId }).Where(x => x != null).Select(x => x!.Value).Distinct().ToList();
        var shifts = await db.Shifts.Where(s => shiftIds.Contains(s.Id)).ToDictionaryAsync(s => s.Id, ct);
        ShiftBrief? Brief(Guid? id) => id != null && shifts.TryGetValue(id.Value, out var s) ? new ShiftBrief(s.Id, s.StartUtc, s.EndUtc) : null;

        return requests.OrderByDescending(r => r.CreatedAtUtc).Select(r => new ShiftRequestDto(
            r.Id, r.Type.ToString(), r.Status.ToString(), PersonRef.From(users[r.RequesterId]),
            r.TargetUserId != null && users.TryGetValue(r.TargetUserId.Value, out var t) ? PersonRef.From(t) : null,
            Brief(r.ShiftId), Brief(r.TargetShiftId), r.RequestedStartUtc, r.RequestedEndUtc,
            r.Reason, r.SlaImpact, r.DecisionNote, r.CreatedAtUtc, r.DecidedAtUtc)).ToList();
    }
}

// ---------- Queries ----------

public record GetMyShiftsQuery(DateTime FromUtc, DateTime ToUtc) : IRequest<IReadOnlyList<ShiftDto>>;

public class GetMyShiftsHandler(IAppDbContext db, IAccessScope scope) : IRequestHandler<GetMyShiftsQuery, IReadOnlyList<ShiftDto>>
{
    public async Task<IReadOnlyList<ShiftDto>> Handle(GetMyShiftsQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var shifts = await db.Shifts.AsNoTracking().Include(s => s.Activities)
            .Where(s => s.UserId == me.Id && s.EndUtc >= r.FromUtc && s.StartUtc <= r.ToUtc)
            .OrderBy(s => s.StartUtc).ToListAsync(ct);
        return shifts.Select(s => ShiftDto.From(s, me.FullName)).ToList();
    }
}

public record GetTeamShiftsQuery(DateOnly Date) : IRequest<IReadOnlyList<ShiftDto>>;

public class GetTeamShiftsHandler(IAppDbContext db, IAccessScope scope) : IRequestHandler<GetTeamShiftsQuery, IReadOnlyList<ShiftDto>>
{
    public async Task<IReadOnlyList<ShiftDto>> Handle(GetTeamShiftsQuery r, CancellationToken ct)
    {
        var visible = await scope.VisibleUserIdsAsync(Module.Shifts, ct);
        var from = TrTime.StartOfLocalDayUtc(r.Date);
        var to = from.AddDays(1);
        var shifts = await db.Shifts.AsNoTracking().Include(s => s.Activities).Include(s => s.User)
            .Where(s => visible.Contains(s.UserId) && s.StartUtc >= from && s.StartUtc < to)
            .ToListAsync(ct);
        return shifts.OrderBy(s => s.StartUtc).ThenBy(s => s.User!.FullName)
            .Take(200).Select(s => ShiftDto.From(s, s.User!.FullName)).ToList();
    }
}

public record GetShiftRequestsQuery : IRequest<ShiftRequestsDto>;

public class GetShiftRequestsHandler(IAppDbContext db, IAccessScope scope) : IRequestHandler<GetShiftRequestsQuery, ShiftRequestsDto>
{
    public async Task<ShiftRequestsDto> Handle(GetShiftRequestsQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var mine = await db.ShiftRequests.Where(x => x.RequesterId == me.Id || x.TargetUserId == me.Id)
            .OrderByDescending(x => x.CreatedAtUtc).Take(30).ToListAsync(ct);

        var toApprove = new List<ShiftRequest>();
        if (me.Role is Role.TeamLeader or Role.HQ)
        {
            var visible = await scope.VisibleUserIdsAsync(Module.Shifts, ct);
            toApprove.AddRange(await db.ShiftRequests
                .Where(x => x.Status == ShiftRequestStatus.PendingTeamLeader && visible.Contains(x.RequesterId)).ToListAsync(ct));
        }
        if (me.Role is Role.Planning or Role.HQ)
            toApprove.AddRange(await db.ShiftRequests.Where(x => x.Status == ShiftRequestStatus.PendingPlanning).ToListAsync(ct));

        return new ShiftRequestsDto(await ShiftMapping.MapAsync(db, mine, ct), await ShiftMapping.MapAsync(db, toApprove.DistinctBy(x => x.Id).ToList(), ct));
    }
}

/// <summary>Shift-swap market: same skill group colleagues' upcoming shifts.</summary>
public record GetSwapCandidatesQuery(Guid ShiftId) : IRequest<IReadOnlyList<ShiftDto>>;

public class GetSwapCandidatesHandler(IAppDbContext db, IAccessScope scope, IClock clock) : IRequestHandler<GetSwapCandidatesQuery, IReadOnlyList<ShiftDto>>
{
    public async Task<IReadOnlyList<ShiftDto>> Handle(GetSwapCandidatesQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var mine = await db.Shifts.FirstOrDefaultAsync(s => s.Id == r.ShiftId && s.UserId == me.Id, ct) ?? throw new NotFoundException("Vardiya");
        var from = DateTime.SpecifyKind(mine.StartUtc.Date.AddDays(-3), DateTimeKind.Utc);
        var to = mine.StartUtc.Date.AddDays(4);
        var now = clock.UtcNow;
        var candidates = await db.Shifts.AsNoTracking().Include(s => s.User).Include(s => s.Activities)
            .Where(s => s.UserId != me.Id && s.User!.SkillGroup == me.SkillGroup && s.User.Role == Role.Agent
                        && s.StartUtc >= from && s.StartUtc <= to && s.StartUtc > now)
            .ToListAsync(ct);
        return candidates.Where(c => c.StartUtc != mine.StartUtc)
            .OrderBy(c => c.StartUtc).Take(30).Select(c => ShiftDto.From(c, c.User!.FullName)).ToList();
    }
}

// ---------- Commands ----------

public record CreateShiftRequestCommand(
    ShiftRequestType Type, Guid? ShiftId, Guid? TargetShiftId,
    DateTime? RequestedStartUtc, DateTime? RequestedEndUtc, string Reason) : IRequest<ShiftRequestDto>;

public class CreateShiftRequestHandler(IAppDbContext db, IAccessScope scope, INotifier notifier, IClock clock)
    : IRequestHandler<CreateShiftRequestCommand, ShiftRequestDto>
{
    public async Task<ShiftRequestDto> Handle(CreateShiftRequestCommand r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        if (me.Role != Role.Agent) throw new ForbiddenException("Talep yalnızca müşteri temsilcileri tarafından açılabilir.");
        if (string.IsNullOrWhiteSpace(r.Reason)) throw new ValidationException("Lütfen bir açıklama girin.");

        Shift? shift = null;
        if (r.ShiftId != null)
        {
            shift = await db.Shifts.FirstOrDefaultAsync(s => s.Id == r.ShiftId && s.UserId == me.Id, ct)
                    ?? throw new ValidationException("Vardiya size ait değil.");
            if (shift.StartUtc < clock.UtcNow) throw new ValidationException("Geçmiş vardiya için talep açılamaz.");
        }
        else if (r.Type != ShiftRequestType.Leave)
            throw new ValidationException("Bir vardiya seçin.");

        var req = new ShiftRequest
        {
            RequesterId = me.Id, Type = r.Type, ShiftId = r.ShiftId, Reason = r.Reason.Trim(),
            RequestedStartUtc = r.RequestedStartUtc, RequestedEndUtc = r.RequestedEndUtc, CreatedAtUtc = clock.UtcNow,
        };

        switch (r.Type)
        {
            case ShiftRequestType.Swap:
                var target = await db.Shifts.Include(s => s.User).FirstOrDefaultAsync(s => s.Id == r.TargetShiftId, ct)
                             ?? throw new ValidationException("Takas edilecek vardiyayı seçin.");
                if (target.UserId == me.Id) throw new ValidationException("Kendi vardiyanızla takas yapamazsınız.");
                if (target.User!.SkillGroup != me.SkillGroup)
                    throw new ValidationException("Vardiya takası yalnızca aynı yetkinlik grubundaki temsilcilerle yapılabilir.");
                req.TargetShiftId = target.Id;
                req.TargetUserId = target.UserId;
                req.SlaImpact = "Nötr (aynı yetkinlik grubu, %0 açık)";
                break;
            case ShiftRequestType.Leave:
            case ShiftRequestType.Excuse:
                var day = shift?.StartUtc ?? r.RequestedStartUtc ?? throw new ValidationException("Tarih seçin.");
                var dayStart = TrTime.StartOfLocalDayUtc(TrTime.Today(day));
                var coverage = await db.Shifts.CountAsync(s => s.User!.SkillGroup == me.SkillGroup && s.StartUtc >= dayStart && s.StartUtc < dayStart.AddDays(1), ct);
                req.SlaImpact = coverage <= 4 ? "+1 yedek MT gerekli (yüksek risk)" : $"Düşük risk ({coverage - 1} MT sahada kalır)";
                break;
            case ShiftRequestType.BreakMove:
                if (r.RequestedStartUtc is null || r.RequestedEndUtc is null) throw new ValidationException("Yeni mola saatini girin.");
                if (shift != null && (r.RequestedStartUtc < shift.StartUtc || r.RequestedEndUtc > shift.EndUtc))
                    throw new ValidationException("Mola vardiya saatleri içinde olmalı.");
                req.SlaImpact = "Düşük (mola kaydırma)";
                break;
        }

        db.ShiftRequests.Add(req);
        await db.SaveChangesAsync(ct);

        var leaders = await db.Users.Where(u => u.Role == Role.TeamLeader && u.TeamId == me.TeamId).Select(u => u.Id).ToListAsync(ct);
        await notifier.NotifyUsersAsync(leaders, "Yeni vardiya talebi", $"{me.FullName}: {Label(r.Type)} talebi ön onayını bekliyor.", "shift", "/shifts", ct);

        return (await ShiftMapping.MapAsync(db, new List<ShiftRequest> { req }, ct))[0];
    }

    public static string Label(ShiftRequestType t) => t switch
    {
        ShiftRequestType.Swap => "Vardiya takası",
        ShiftRequestType.Leave => "İzin",
        ShiftRequestType.Excuse => "Mazeret",
        _ => "Mola kaydırma",
    };
}

public record DecideShiftRequestCommand(Guid Id, bool Approve, string? Note) : IRequest<ShiftRequestDto>;

public class DecideShiftRequestHandler(IAppDbContext db, IAccessScope scope, INotifier notifier, IEventDispatcher events, IClock clock)
    : IRequestHandler<DecideShiftRequestCommand, ShiftRequestDto>
{
    public async Task<ShiftRequestDto> Handle(DecideShiftRequestCommand r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var req = await db.ShiftRequests.FirstOrDefaultAsync(x => x.Id == r.Id, ct) ?? throw new NotFoundException("Talep");
        var label = CreateShiftRequestHandler.Label(req.Type);

        if (req.Status == ShiftRequestStatus.PendingTeamLeader)
        {
            if (me.Role is not (Role.TeamLeader or Role.HQ)) throw new ForbiddenException("Ön onay Takım Lideri tarafından verilir.");
            await scope.EnsureCanSeeAsync(req.RequesterId, Module.Shifts, ct);
            req.TeamLeaderApproverId = me.Id;
            if (r.Approve)
            {
                req.Status = ShiftRequestStatus.PendingPlanning;
                await db.SaveChangesAsync(ct);
                await notifier.NotifyRoleAsync(Role.Planning, "Planlama onayı bekleniyor", $"{label} talebi TL ön onayından geçti.", "shift", "/shifts", ct);
                await notifier.NotifyUsersAsync(new[] { req.RequesterId }, "Talebin ön onay aldı", $"{label} talebin Planlama onayına iletildi.", "shift", "/shifts", ct);
                return (await ShiftMapping.MapAsync(db, new() { req }, ct))[0];
            }
        }
        else if (req.Status == ShiftRequestStatus.PendingPlanning)
        {
            if (me.Role is not (Role.Planning or Role.HQ)) throw new ForbiddenException("Nihai onay Planlama ekibi tarafından verilir.");
            req.PlanningApproverId = me.Id;
            if (r.Approve)
            {
                await ApplyAsync(req, ct);
                req.Status = ShiftRequestStatus.Approved;
            }
        }
        else throw new ValidationException("Bu talep zaten sonuçlanmış.");

        if (!r.Approve) req.Status = ShiftRequestStatus.Rejected;
        req.DecisionNote = r.Note;
        req.DecidedAtUtc = clock.UtcNow;
        await db.SaveChangesAsync(ct);

        var approved = req.Status == ShiftRequestStatus.Approved;
        var notify = new List<Guid> { req.RequesterId };
        if (req.TargetUserId != null) notify.Add(req.TargetUserId.Value);
        await notifier.NotifyUsersAsync(notify, approved ? "Talebin onaylandı ✅" : "Talebin reddedildi",
            $"{label} talebi {(approved ? "Planlama tarafından onaylandı, takvimin güncellendi." : "reddedildi.")} {r.Note}".Trim(),
            "shift", "/shifts", ct);
        await events.DispatchAsync(new ShiftRequestDecided(req.Id, req.RequesterId, req.Status.ToString()), ct);
        return (await ShiftMapping.MapAsync(db, new() { req }, ct))[0];
    }

    /// <summary>Approved requests update the schedule automatically.</summary>
    private async Task ApplyAsync(ShiftRequest req, CancellationToken ct)
    {
        switch (req.Type)
        {
            case ShiftRequestType.Swap:
                var a = await db.Shifts.FirstAsync(s => s.Id == req.ShiftId, ct);
                var b = await db.Shifts.FirstAsync(s => s.Id == req.TargetShiftId, ct);
                (a.UserId, b.UserId) = (b.UserId, a.UserId);
                break;
            case ShiftRequestType.Leave:
            case ShiftRequestType.Excuse:
                if (req.ShiftId != null)
                {
                    var s = await db.Shifts.Include(x => x.Activities).FirstOrDefaultAsync(x => x.Id == req.ShiftId, ct);
                    if (s != null)
                    {
                        db.ShiftActivities.RemoveRange(s.Activities);
                        db.Shifts.Remove(s);
                    }
                }
                break;
            case ShiftRequestType.BreakMove:
                var shift = await db.Shifts.Include(x => x.Activities).FirstAsync(x => x.Id == req.ShiftId, ct);
                var brk = shift.Activities.Where(x => x.Type == ShiftActivityType.Break).OrderBy(x => x.StartUtc).FirstOrDefault();
                if (brk != null && req.RequestedStartUtc != null && req.RequestedEndUtc != null)
                {
                    brk.StartUtc = req.RequestedStartUtc.Value;
                    brk.EndUtc = req.RequestedEndUtc.Value;
                }
                break;
        }
    }
}

// ---------- Training-slot synchronisation (PRD M2) ----------

public record SlotSuggestion(DateTime StartUtc, DateTime EndUtc, string Risk, int ConcurrentOffPhone);

public record TrainingSlotNeedDto(Guid UserTrainingId, PersonRef User, string TrainingTitle, int DurationMinutes, DateTime DueAtUtc, string Source, IReadOnlyList<SlotSuggestion> Suggestions);

public record GetTrainingSlotNeedsQuery : IRequest<IReadOnlyList<TrainingSlotNeedDto>>;

public class GetTrainingSlotNeedsHandler(IAppDbContext db, IAccessScope scope, IClock clock) : IRequestHandler<GetTrainingSlotNeedsQuery, IReadOnlyList<TrainingSlotNeedDto>>
{
    public async Task<IReadOnlyList<TrainingSlotNeedDto>> Handle(GetTrainingSlotNeedsQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        if (me.Role is not (Role.Planning or Role.HQ)) throw new ForbiddenException();
        var needs = await db.UserTrainings.AsNoTracking().Include(t => t.User).ThenInclude(u => u!.Team).Include(t => t.Training)
            .Where(t => t.SlotStatus == SlotStatus.Needed && t.Status == UserTrainingStatus.Assigned)
            .OrderBy(t => t.DueAtUtc).Take(30).ToListAsync(ct);

        var now = clock.UtcNow;
        var horizon = now.AddDays(7);
        var shifts = await db.Shifts.AsNoTracking().Include(s => s.Activities).Include(s => s.User)
            .Where(s => s.StartUtc >= now && s.StartUtc <= horizon).ToListAsync(ct);

        var result = new List<TrainingSlotNeedDto>();
        foreach (var need in needs)
        {
            var duration = TimeSpan.FromMinutes(Math.Max(15, need.Training!.DurationMinutes));
            var suggestions = new List<SlotSuggestion>();
            foreach (var shift in shifts.Where(s => s.UserId == need.UserId).OrderBy(s => s.StartUtc).Take(3))
            {
                var peers = shifts.Where(s => s.User!.SkillGroup == need.User!.SkillGroup && s.UserId != need.UserId).ToList();
                for (var t = shift.StartUtc.AddHours(1); t + duration <= shift.EndUtc.AddHours(-1); t = t.AddMinutes(30))
                {
                    var end = t + duration;
                    if (shift.Activities.Any(a => a.StartUtc < end && a.EndUtc > t)) continue;
                    var offPhone = peers.Count(p => p.Activities.Any(a => a.StartUtc < end && a.EndUtc > t));
                    var localHour = TrTime.ToLocal(t).Hour;
                    var peak = localHour is >= 10 and < 13; // typical inbound peak
                    var risk = peak ? "Yüksek" : offPhone >= 2 ? "Orta" : "Düşük";
                    suggestions.Add(new SlotSuggestion(t, end, risk, offPhone));
                }
            }
            var ranked = suggestions.OrderBy(s => s.Risk == "Düşük" ? 0 : s.Risk == "Orta" ? 1 : 2).ThenBy(s => s.ConcurrentOffPhone).ThenBy(s => s.StartUtc).Take(3).ToList();
            result.Add(new TrainingSlotNeedDto(need.Id, PersonRef.From(need.User!), need.Training.Title, need.Training.DurationMinutes, need.DueAtUtc, need.Source.ToString(), ranked));
        }
        return result;
    }
}

public record ScheduleTrainingSlotCommand(Guid UserTrainingId, DateTime StartUtc) : IRequest<Unit>;

public class ScheduleTrainingSlotHandler(IAppDbContext db, IAccessScope scope, INotifier notifier) : IRequestHandler<ScheduleTrainingSlotCommand, Unit>
{
    public async Task<Unit> Handle(ScheduleTrainingSlotCommand r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        if (me.Role is not (Role.Planning or Role.HQ)) throw new ForbiddenException();
        var ut = await db.UserTrainings.Include(t => t.Training).FirstOrDefaultAsync(t => t.Id == r.UserTrainingId, ct) ?? throw new NotFoundException("Eğitim ataması");
        var end = r.StartUtc.AddMinutes(Math.Max(15, ut.Training!.DurationMinutes));
        var shift = await db.Shifts.Include(s => s.Activities)
            .FirstOrDefaultAsync(s => s.UserId == ut.UserId && s.StartUtc <= r.StartUtc && s.EndUtc >= end, ct)
            ?? throw new ValidationException("Seçilen saat temsilcinin vardiyası içinde değil.");
        if (shift.Activities.Any(a => a.StartUtc < end && a.EndUtc > r.StartUtc))
            throw new ValidationException("Seçilen saat başka bir aktiviteyle çakışıyor.");

        db.ShiftActivities.Add(new ShiftActivity { ShiftId = shift.Id, Type = ShiftActivityType.Training, StartUtc = r.StartUtc, EndUtc = end, Label = ut.Training.Title });
        ut.SlotStatus = SlotStatus.Scheduled;
        ut.SlotStartUtc = r.StartUtc;
        await db.SaveChangesAsync(ct);
        await notifier.NotifyUsersAsync(new[] { ut.UserId }, "Eğitim slotun planlandı",
            $"\"{ut.Training.Title}\" için {TrTime.ToLocal(r.StartUtc):dd.MM HH:mm} saatinde off-phone süre ayrıldı.", "training", "/learning", ct);
        return Unit.Value;
    }
}
