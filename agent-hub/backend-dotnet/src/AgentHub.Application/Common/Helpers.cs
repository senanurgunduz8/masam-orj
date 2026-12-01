using System.Text.Json;

namespace AgentHub.Application.Common;

public static class JsonUtil
{
    public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);

    public static T Parse<T>(string? json) where T : new()
    {
        if (string.IsNullOrWhiteSpace(json)) return new T();
        try { return JsonSerializer.Deserialize<T>(json, Options) ?? new T(); }
        catch (JsonException) { return new T(); }
    }

    public static string Write<T>(T value) => JsonSerializer.Serialize(value, Options);
}

/// <summary>Türkiye is fixed UTC+3 (no DST). Business dates are evaluated in local time.</summary>
public static class TrTime
{
    public static readonly TimeSpan Offset = TimeSpan.FromHours(3);
    public static DateTime ToLocal(DateTime utc) => utc + Offset;
    public static DateOnly Today(DateTime utcNow) => DateOnly.FromDateTime(utcNow + Offset);
    public static DateTime LocalToUtc(DateOnly date, int hour, int minute = 0) =>
        DateTime.SpecifyKind(date.ToDateTime(new TimeOnly(hour, minute)) - Offset, DateTimeKind.Utc);
    public static DateTime StartOfLocalDayUtc(DateOnly date) => LocalToUtc(date, 0);
}

public static class QualityCriteria
{
    public static readonly IReadOnlyDictionary<string, string> Labels = new Dictionary<string, string>
    {
        ["greeting_verification"] = "Karşılama & Doğrulama",
        ["empathy"] = "Empati",
        ["objection_handling"] = "İtiraz Karşılama",
        ["cross_sell"] = "Çapraz Satış",
        ["hold_management"] = "Bekletme Yönetimi",
        ["compliance"] = "Mevzuat & KVKK",
        ["resolution"] = "Çözüm Odaklılık",
    };
}

public static class KudosBadges
{
    public record Badge(string Code, string Name, string Icon, string Value);

    public static readonly IReadOnlyList<Badge> All = new[]
    {
        new Badge("customer_hero", "Müşteri Kahramanı", "military_tech", "Müşteri Odaklılık"),
        new Badge("lifesaver", "Hızır Gibi Yetişti", "bolt", "Takım Dayanışması"),
        new Badge("team_player", "Takım Oyuncusu", "groups", "Birlikte Başarı"),
        new Badge("problem_solver", "Çözüm Ustası", "lightbulb", "Sahiplenme"),
        new Badge("calm_master", "Sakinlik Ustası", "self_improvement", "Profesyonellik"),
    };

    public static Badge? Find(string? code) => All.FirstOrDefault(b => b.Code == code);
}
