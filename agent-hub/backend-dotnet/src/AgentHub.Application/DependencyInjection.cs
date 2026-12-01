using AgentHub.Application.Common;
using Microsoft.Extensions.DependencyInjection;

namespace AgentHub.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddMediatR(cfg => cfg.RegisterServicesFromAssembly(typeof(DependencyInjection).Assembly));
        services.AddScoped<IAccessScope, AccessScope>();
        services.AddScoped<IGamificationService, GamificationService>();
        services.AddScoped<IEventDispatcher, EventDispatcher>();
        services.AddSingleton<IClock, SystemClock>();
        return services;
    }
}
