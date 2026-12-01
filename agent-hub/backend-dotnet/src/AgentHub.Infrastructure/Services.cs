using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using AgentHub.Application.Common;
using AgentHub.Domain;
using AgentHub.Domain.Entities;
using AgentHub.Domain.Events;
using AgentHub.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using RabbitMQ.Client;
using StackExchange.Redis;
using Role = AgentHub.Domain.Role;

namespace AgentHub.Infrastructure;

// ---------------- Authentication ----------------

/// <summary>
/// Auth:Mode = "Demo" → any seeded employee number logs in (role simulation).
/// Auth:Mode = "Ldap" → plug in an LDAP/AD bind here (System.DirectoryServices.Protocols) before going live.
/// </summary>
public class DirectoryAuthenticator(AppDbContext db, IConfiguration config, ILogger<DirectoryAuthenticator> log) : IUserAuthenticator
{
    public bool IsDemoMode => !string.Equals(config["Auth:Mode"], "Ldap", StringComparison.OrdinalIgnoreCase);

    public async Task<User?> AuthenticateAsync(string employeeNo, string password, CancellationToken ct)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.EmployeeNo == employeeNo, ct);
        if (user == null) return null;
        if (IsDemoMode) return user;
        log.LogWarning("LDAP mode configured but no directory binding implemented; rejecting login for {EmployeeNo}", employeeNo);
        return null;
    }
}

// ---------------- Event bus ----------------

public class LoggingEventBus(ILogger<LoggingEventBus> log) : IEventBus
{
    public Task PublishAsync(IntegrationEvent evt, CancellationToken ct = default)
    {
        log.LogInformation("[event] {Type} {Payload}", evt.EventType, JsonSerializer.Serialize(evt, evt.GetType(), JsonUtil.Options));
        return Task.CompletedTask;
    }
}

/// <summary>Publishes integration events to a topic exchange; routing key = event type (e.g. "TrainingCompleted").</summary>
public sealed class RabbitMqEventBus : IEventBus, IDisposable
{
    public const string Exchange = "agenthub.events";
    private readonly IConnection _connection;
    private readonly IModel _channel;
    private readonly object _lock = new();
    private readonly ILogger<RabbitMqEventBus> _log;

    public RabbitMqEventBus(string uri, ILogger<RabbitMqEventBus> log)
    {
        _log = log;
        var factory = new ConnectionFactory { Uri = new Uri(uri), AutomaticRecoveryEnabled = true };
        _connection = factory.CreateConnection("agenthub-backend");
        _channel = _connection.CreateModel();
        _channel.ExchangeDeclare(Exchange, ExchangeType.Topic, durable: true);
    }

    public Task PublishAsync(IntegrationEvent evt, CancellationToken ct = default)
    {
        try
        {
            var body = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(evt, evt.GetType(), JsonUtil.Options));
            lock (_lock)
            {
                var props = _channel.CreateBasicProperties();
                props.ContentType = "application/json";
                props.DeliveryMode = 2;
                props.Type = evt.EventType;
                props.MessageId = evt.EventId.ToString();
                _channel.BasicPublish(Exchange, evt.EventType, props, body);
            }
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "Failed to publish {Type}", evt.EventType); // transaction already committed; transactional outbox is a Faz-4 item
        }
        return Task.CompletedTask;
    }

    public void Dispose()
    {
        _channel.Dispose();
        _connection.Dispose();
    }
}

// ---------------- Leaderboard ----------------

public class DbLeaderboard(AppDbContext db) : ILeaderboard
{
    public Task SetScoreAsync(Guid userId, int xp) => Task.CompletedTask;

    public async Task<IReadOnlyList<(Guid UserId, int Xp)>> TopAsync(int take, IReadOnlyCollection<Guid>? among = null)
    {
        var q = db.Users.AsNoTracking().Where(u => u.Role == Role.Agent);
        if (among != null) q = q.Where(u => among.Contains(u.Id));
        var rows = await q.OrderByDescending(u => u.Xp).Take(take).Select(u => new { u.Id, u.Xp }).ToListAsync();
        return rows.Select(r => (r.Id, r.Xp)).ToList();
    }
}

/// <summary>Real-time leaderboard on a Redis sorted set (ZADD / ZREVRANGE).</summary>
public class RedisLeaderboard(IConnectionMultiplexer redis) : ILeaderboard
{
    public const string Key = "agenthub:leaderboard:xp";

    public async Task SetScoreAsync(Guid userId, int xp) => await redis.GetDatabase().SortedSetAddAsync(Key, userId.ToString(), xp);

    public async Task<IReadOnlyList<(Guid UserId, int Xp)>> TopAsync(int take, IReadOnlyCollection<Guid>? among = null)
    {
        var db = redis.GetDatabase();
        if (among == null)
        {
            var top = await db.SortedSetRangeByRankWithScoresAsync(Key, 0, take - 1, Order.Descending);
            return top.Select(e => (Guid.Parse(e.Element!), (int)e.Score)).ToList();
        }
        var members = among.Select(id => (RedisValue)id.ToString()).ToArray();
        var scores = await db.SortedSetScoresAsync(Key, members);
        return among.Zip(scores).Where(x => x.Second.HasValue)
            .Select(x => (x.First, (int)x.Second!.Value)).OrderByDescending(x => x.Item2).Take(take).ToList();
    }

    public static async Task WarmAsync(IConnectionMultiplexer redis, AppDbContext db)
    {
        var users = await db.Users.Where(u => u.Role == Role.Agent).Select(u => new { u.Id, u.Xp }).ToListAsync();
        await redis.GetDatabase().SortedSetAddAsync(Key, users.Select(u => new SortedSetEntry(u.Id.ToString(), u.Xp)).ToArray());
    }
}

// ---------------- Python AI coaching service client ----------------

/// <summary>Calls the FastAPI service; every call has a deterministic rule-based fallback so the core never depends on AI uptime.</summary>
public class AiCoachClient(HttpClient http, ILogger<AiCoachClient> log) : IAiCoachClient
{
    private static readonly JsonSerializerOptions Snake = new(JsonSerializerDefaults.Web) { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower };

    public async Task<EvaluationAnalysis> AnalyzeEvaluationAsync(EvaluationAnalysisRequest req, CancellationToken ct)
    {
        try
        {
            var res = await http.PostAsJsonAsync("/v1/coaching/analyze", req, Snake, ct);
            res.EnsureSuccessStatusCode();
            return (await res.Content.ReadFromJsonAsync<EvaluationAnalysis>(Snake, ct))! with { Source = "python-ai" };
        }
        catch (Exception ex)
        {
            log.LogWarning("AI analyze unavailable ({Message}); using rule-based fallback", ex.Message);
            var weak = req.CriteriaScores.Where(kv => kv.Value < 75).OrderBy(kv => kv.Value)
                .Select(kv => new WeakArea(kv.Key, kv.Value, 75 - kv.Value)).ToList();
            var recs = weak.Select(w => req.Catalog.FirstOrDefault(c => c.Competency == w.Competency && !req.ExcludeTrainingIds.Contains(c.Id)))
                .Where(c => c != null).Select(c => c!.Id).Distinct().Take(2).ToList();
            var text = weak.Count == 0 ? "Tüm kriterler hedef seviyede. Güçlü yönleri pekiştirmeye devam."
                : $"Gelişim alanları: {string.Join(", ", weak.Select(w => $"{QualityCriteria.Labels.GetValueOrDefault(w.Competency, w.Competency)} ({w.Score})"))}.";
            return new EvaluationAnalysis(weak, recs, text, "fallback");
        }
    }

    public async Task<IReadOnlyList<NextBestAction>> NextBestActionsAsync(NextBestActionRequest req, CancellationToken ct)
    {
        try
        {
            var res = await http.PostAsJsonAsync("/v1/coaching/next-best-actions", req, Snake, ct);
            res.EnsureSuccessStatusCode();
            return await res.Content.ReadFromJsonAsync<List<NextBestAction>>(Snake, ct) ?? new();
        }
        catch (Exception ex)
        {
            log.LogWarning("AI NBA unavailable ({Message}); using fallback", ex.Message);
            return req.PendingTrainings.Take(2).Select(t => new NextBestAction(
                $"{t.Title} modülünü tamamla", $"{t.DurationMinutes} dakikalık mikro-eğitim seni bekliyor.", "medium", t.XpReward, "training", t.Id)).ToList();
        }
    }

    public async Task<ModerationResult> ModerateAsync(string text, CancellationToken ct)
    {
        try
        {
            var res = await http.PostAsJsonAsync("/v1/nlp/moderate", new { text }, Snake, ct);
            res.EnsureSuccessStatusCode();
            return (await res.Content.ReadFromJsonAsync<ModerationResult>(Snake, ct))!;
        }
        catch (Exception ex)
        {
            log.LogWarning("AI moderation unavailable ({Message}); applying local PII guard", ex.Message);
            var digits = new string(text.Where(char.IsDigit).ToArray());
            return digits.Length >= 11 ? new ModerationResult("block", "Olası müşteri verisi (kart/TCKN) tespit edildi.", 0) : new ModerationResult("allow", null, 0);
        }
    }
}
