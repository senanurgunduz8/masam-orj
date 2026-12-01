using AgentHub.Application.Common;
using AgentHub.Domain;
using AgentHub.Domain.Entities;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AgentHub.Application.Features.Kpi;

public record MetricWhatIf(
    string Key, string Label, double Current, double Target, bool HigherIsBetter,
    bool OnTrack, double? RequiredDailyAvg, bool Attainable, int DaysRemaining);

public record KpiSummaryDto(
    DateOnly From, DateOnly To, int DaysWorked,
    double Fcr, double Nps, double Aht, double Quality, int Calls,
    Dictionary<string, double> Targets,
    IReadOnlyList<KpiPoint> Trend,
    IReadOnlyList<MetricWhatIf> WhatIf);

public record MetricSet(double Fcr, double Nps, double Aht, double Quality, int Calls)
{
    public static MetricSet Of(IReadOnlyCollection<KpiRecord> r) => r.Count == 0
        ? new MetricSet(0, 0, 0, 0, 0)
        : new MetricSet(
            Math.Round(r.Average(x => x.Fcr), 1),
            Math.Round(r.Average(x => x.Nps), 0),
            Math.Round(r.Average(x => x.AhtSeconds), 0),
            Math.Round(r.Average(x => x.QualityScore), 0),
            r.Sum(x => x.CallCount));
}

public static class KpiCalculator
{
    public static Dictionary<string, double> Targets(KpiRecord? latest) =>
        latest is null ? new() : JsonUtil.Parse<Dictionary<string, double>>(latest.TargetsJson);

    /// <summary>What-if: the daily average needed for the rest of the month to land on target.</summary>
    public static KpiSummaryDto Summarize(IReadOnlyList<KpiRecord> monthRecords, IReadOnlyList<KpiRecord> trendRecords, DateOnly today)
    {
        var from = new DateOnly(today.Year, today.Month, 1);
        var to = from.AddMonths(1).AddDays(-1);
        var daysRemaining = 0;
        for (var d = today.AddDays(1); d <= to; d = d.AddDays(1))
            if (d.DayOfWeek != DayOfWeek.Sunday) daysRemaining++;

        var m = MetricSet.Of(monthRecords);
        var targets = Targets(monthRecords.OrderBy(r => r.Date).LastOrDefault() ?? trendRecords.OrderBy(r => r.Date).LastOrDefault());
        var n = monthRecords.Count;

        MetricWhatIf Calc(string key, string label, double current, bool higher, double min, double max)
        {
            var target = targets.GetValueOrDefault(key);
            var onTrack = higher ? current >= target : current <= target;
            double? required = null;
            var attainable = true;
            if (daysRemaining > 0 && n > 0 && target > 0)
            {
                var req = (target * (n + daysRemaining) - current * n) / daysRemaining;
                required = Math.Round(req, 1);
                attainable = req >= min && req <= max;
            }
            return new MetricWhatIf(key, label, current, target, higher, onTrack, required, attainable, daysRemaining);
        }

        var whatIf = new List<MetricWhatIf>
        {
            Calc("fcr", "İlk Temasta Çözüm (FCR)", m.Fcr, true, 0, 100),
            Calc("nps", "NPS", m.Nps, true, -100, 100),
            Calc("aht", "Ort. Görüşme Süresi (AHT)", m.Aht, false, 90, 1200),
            Calc("quality", "Kalite Puanı", m.Quality, true, 0, 100),
        };

        var trend = trendRecords.OrderBy(r => r.Date)
            .Select(r => new KpiPoint(r.Date, r.Fcr, r.Nps, r.AhtSeconds, r.QualityScore)).ToList();

        return new KpiSummaryDto(from, today, n, m.Fcr, m.Nps, m.Aht, m.Quality, m.Calls, targets, trend, whatIf);
    }

    public static async Task<KpiSummaryDto> ForUserAsync(IAppDbContext db, Guid userId, DateOnly today, CancellationToken ct)
    {
        var monthStart = new DateOnly(today.Year, today.Month, 1);
        var trendStart = today.AddDays(-13);
        var start = monthStart < trendStart ? monthStart : trendStart;
        var records = await db.KpiRecords.AsNoTracking()
            .Where(r => r.UserId == userId && r.Date >= start && r.Date <= today).ToListAsync(ct);
        return Summarize(
            records.Where(r => r.Date >= monthStart).ToList(),
            records.Where(r => r.Date >= trendStart).ToList(),
            today);
    }
}

public record GetMyKpiQuery : IRequest<KpiSummaryDto>;

public class GetMyKpiHandler(IAppDbContext db, IAccessScope scope, IClock clock) : IRequestHandler<GetMyKpiQuery, KpiSummaryDto>
{
    public async Task<KpiSummaryDto> Handle(GetMyKpiQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        return await KpiCalculator.ForUserAsync(db, me.Id, TrTime.Today(clock.UtcNow), ct);
    }
}

public record GetAgentKpiQuery(Guid UserId) : IRequest<KpiSummaryDto>;

public class GetAgentKpiHandler(IAppDbContext db, IAccessScope scope, IClock clock) : IRequestHandler<GetAgentKpiQuery, KpiSummaryDto>
{
    public async Task<KpiSummaryDto> Handle(GetAgentKpiQuery r, CancellationToken ct)
    {
        await scope.EnsureCanSeeAsync(r.UserId, Module.Kpi, ct);
        return await KpiCalculator.ForUserAsync(db, r.UserId, TrTime.Today(clock.UtcNow), ct);
    }
}

// ---------- Hierarchy / Team performance matrix ----------

public record Crumb(Guid Id, string Name, string Type);
public record AgentRow(Guid UserId, string Name, string SkillGroup, MetricSet Metrics, int OpenTrainings, int Level);
public record UnitRow(Guid TeamId, string Name, string Type, int AgentCount, MetricSet Metrics, bool HasChildren, IReadOnlyList<AgentRow> Agents);
public record HierarchyDto(IReadOnlyList<Crumb> Breadcrumb, Guid SelectedTeamId, string ScopeLabel, int VisibleAgentCount, MetricSet Totals, IReadOnlyList<UnitRow> Units);

public record GetHierarchyQuery(Guid? TeamId) : IRequest<HierarchyDto>;

public class GetHierarchyHandler(IAppDbContext db, IAccessScope scope, IClock clock) : IRequestHandler<GetHierarchyQuery, HierarchyDto>
{
    public async Task<HierarchyDto> Handle(GetHierarchyQuery r, CancellationToken ct)
    {
        var me = await scope.CurrentAsync(ct);
        var level = AccessPolicy.For(Module.Kpi, me.Role);
        if (level is AccessLevel.Self or AccessLevel.None) throw new ForbiddenException();

        var root = await scope.RootTeamAsync(Module.Kpi, ct) ?? throw new ForbiddenException();
        var allowed = await scope.SubtreeTeamIdsAsync(root, ct);
        var selectedId = r.TeamId ?? root;
        if (!allowed.Contains(selectedId)) throw new ForbiddenException("Seçilen birim yetki alanınız dışında.");

        var teams = await scope.AllTeamsAsync(ct);
        var byId = teams.ToDictionary(t => t.Id);

        // Breadcrumb: root → selected
        var path = new List<Crumb>();
        for (Guid? cur = selectedId; cur != null; cur = byId[cur.Value].ParentTeamId)
        {
            var t = byId[cur.Value];
            path.Insert(0, new Crumb(t.Id, t.Name, t.Type.ToString()));
            if (t.Id == root) break;
        }

        var today = TrTime.Today(clock.UtcNow);
        var since = today.AddDays(-29);
        var agents = await db.Users.AsNoTracking().Where(u => u.Role == Role.Agent && u.TeamId != null).ToListAsync(ct);
        var subtreeSelected = await scope.SubtreeTeamIdsAsync(selectedId, ct);
        var agentIds = agents.Where(a => subtreeSelected.Contains(a.TeamId!.Value)).Select(a => a.Id).ToList();
        var records = await db.KpiRecords.AsNoTracking()
            .Where(k => agentIds.Contains(k.UserId) && k.Date >= since).ToListAsync(ct);
        var recordsByUser = records.GroupBy(k => k.UserId).ToDictionary(g => g.Key, g => g.ToList());
        var openTrainings = await db.UserTrainings.AsNoTracking()
            .Where(t => agentIds.Contains(t.UserId) && t.Status == UserTrainingStatus.Assigned)
            .GroupBy(t => t.UserId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.Count, ct);

        var children = teams.Where(t => t.ParentTeamId == selectedId).OrderBy(t => t.Name).ToList();
        if (children.Count == 0) children.Add(byId[selectedId]);

        var units = new List<UnitRow>();
        foreach (var unit in children)
        {
            var sub = await scope.SubtreeTeamIdsAsync(unit.Id, ct);
            var unitAgents = agents.Where(a => sub.Contains(a.TeamId!.Value)).OrderBy(a => a.FullName).ToList();
            var unitRecords = unitAgents.SelectMany(a => recordsByUser.GetValueOrDefault(a.Id) ?? new()).ToList();
            var directAgents = unit.Type == TeamType.Team
                ? unitAgents.Select(a => new AgentRow(a.Id, a.FullName, a.SkillGroup,
                    MetricSet.Of(recordsByUser.GetValueOrDefault(a.Id) ?? new()), openTrainings.GetValueOrDefault(a.Id), a.Level)).ToList()
                : new List<AgentRow>();
            units.Add(new UnitRow(unit.Id, unit.Name, unit.Type.ToString(), unitAgents.Count, MetricSet.Of(unitRecords),
                teams.Any(t => t.ParentTeamId == unit.Id), directAgents));
        }

        var roleLabel = me.Role switch
        {
            Role.TeamLeader => "Takım Lideri Kapsamı",
            Role.Quality => "Kalite Sorumluluk Alanı",
            Role.Planning => "Planlama (Salt Okunur)",
            _ => "Genel Merkez Kapsamı",
        };
        return new HierarchyDto(path, selectedId, $"{roleLabel} • {byId[selectedId].Name}", agentIds.Count, MetricSet.Of(records), units);
    }
}

// ---------- Audience options (announcement targeting) ----------

public record AudienceOption(Guid? TeamId, string Label, string? SkillGroup, int AgentCount);

public record GetAudienceOptionsQuery : IRequest<IReadOnlyList<AudienceOption>>;

public class GetAudienceOptionsHandler(IAppDbContext db, IAccessScope scope) : IRequestHandler<GetAudienceOptionsQuery, IReadOnlyList<AudienceOption>>
{
    public async Task<IReadOnlyList<AudienceOption>> Handle(GetAudienceOptionsQuery r, CancellationToken ct)
    {
        var teams = await scope.AllTeamsAsync(ct);
        var agents = await db.Users.AsNoTracking().Where(u => u.Role == Role.Agent).ToListAsync(ct);
        var result = new List<AudienceOption> { new(null, "Tüm Organizasyon", null, agents.Count) };
        foreach (var t in teams.OrderBy(t => t.Type).ThenBy(t => t.Name).Where(t => t.ParentTeamId != null))
        {
            var sub = await scope.SubtreeTeamIdsAsync(t.Id, ct);
            result.Add(new AudienceOption(t.Id, t.Name, null, agents.Count(a => a.TeamId != null && sub.Contains(a.TeamId.Value))));
        }
        foreach (var g in agents.GroupBy(a => a.SkillGroup).OrderBy(g => g.Key))
            result.Add(new AudienceOption(null, $"Yetkinlik: {g.Key}", g.Key, g.Count()));
        return result;
    }
}

// ---------- Visible agents (pickers for evaluation / assignment) ----------

public record GetVisibleAgentsQuery(Module Module) : IRequest<IReadOnlyList<PersonRef>>;

public class GetVisibleAgentsHandler(IAppDbContext db, IAccessScope scope) : IRequestHandler<GetVisibleAgentsQuery, IReadOnlyList<PersonRef>>
{
    public async Task<IReadOnlyList<PersonRef>> Handle(GetVisibleAgentsQuery r, CancellationToken ct)
    {
        var visible = await scope.VisibleUserIdsAsync(r.Module, ct);
        var users = await db.Users.AsNoTracking().Include(u => u.Team)
            .Where(u => u.Role == Role.Agent && visible.Contains(u.Id)).ToListAsync(ct);
        return users.OrderBy(u => u.Team!.Name).ThenBy(u => u.FullName).Select(PersonRef.From).ToList();
    }
}
