using AgentHub.Application.Common;
using AgentHub.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using StackExchange.Redis;

namespace AgentHub.Infrastructure;

public static class DependencyInjection
{
    /// <summary>
    /// Database:Provider = "Postgres" (production / docker-compose) or "Sqlite" (zero-dependency local dev).
    /// Redis and RabbitMQ are optional; when their connection strings are empty the in-process fallbacks are used.
    /// </summary>
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration config)
    {
        var provider = config["Database:Provider"] ?? "Sqlite";
        services.AddDbContext<AppDbContext>(o =>
        {
            if (provider.Equals("Postgres", StringComparison.OrdinalIgnoreCase))
                o.UseNpgsql(config.GetConnectionString("Postgres"));
            else
                o.UseSqlite(config.GetConnectionString("Sqlite") ?? "Data Source=agenthub.db");
        });
        services.AddScoped<IAppDbContext>(sp => sp.GetRequiredService<AppDbContext>());
        services.AddScoped<IUserAuthenticator, DirectoryAuthenticator>();

        var redis = config.GetConnectionString("Redis");
        if (!string.IsNullOrWhiteSpace(redis))
        {
            services.AddSingleton<IConnectionMultiplexer>(_ => ConnectionMultiplexer.Connect(redis + ",abortConnect=false"));
            services.AddScoped<ILeaderboard, RedisLeaderboard>();
        }
        else services.AddScoped<ILeaderboard, DbLeaderboard>();

        var rabbit = config.GetConnectionString("RabbitMq");
        if (!string.IsNullOrWhiteSpace(rabbit))
            services.AddSingleton<IEventBus>(sp => new RabbitMqEventBus(rabbit, sp.GetRequiredService<ILogger<RabbitMqEventBus>>()));
        else services.AddSingleton<IEventBus, LoggingEventBus>();

        services.AddHttpClient<IAiCoachClient, AiCoachClient>(c =>
        {
            c.BaseAddress = new Uri(config["AiService:BaseUrl"] ?? "http://localhost:8000");
            c.Timeout = TimeSpan.FromSeconds(4);
        });
        return services;
    }

    public static async Task InitialiseDatabaseAsync(this IServiceProvider services)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        // MVP: schema from the model. Switch to `dotnet ef migrations` before the first production release.
        await db.Database.EnsureCreatedAsync();
        await SeedData.SeedAsync(db);
        var redis = scope.ServiceProvider.GetService<IConnectionMultiplexer>();
        if (redis != null) await RedisLeaderboard.WarmAsync(redis, db);
    }
}
