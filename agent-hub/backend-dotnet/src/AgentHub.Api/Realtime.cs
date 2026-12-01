using AgentHub.Application.Common;
using AgentHub.Domain;
using AgentHub.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace AgentHub.Api;

/// <summary>WebSocket push channel. Each connection joins user-, role- and team-groups.</summary>
[Authorize]
public class NotificationsHub : Hub
{
    public override async Task OnConnectedAsync()
    {
        var user = Context.User!;
        await Groups.AddToGroupAsync(Context.ConnectionId, $"user:{Context.UserIdentifier}");
        var role = user.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;
        if (role != null) await Groups.AddToGroupAsync(Context.ConnectionId, $"role:{role}");
        await Groups.AddToGroupAsync(Context.ConnectionId, "all");
        await base.OnConnectedAsync();
    }
}

public class SignalRNotifier(IHubContext<NotificationsHub> hub, IAppDbContext db, IClock clock) : INotifier
{
    public async Task NotifyUsersAsync(IEnumerable<Guid> userIds, string title, string body, string type = "info", string? link = null, CancellationToken ct = default)
    {
        var ids = userIds.Distinct().ToList();
        if (ids.Count == 0) return;
        var items = ids.Select(id => new Notification { UserId = id, Title = title, Body = body, Type = type, Link = link, CreatedAtUtc = clock.UtcNow }).ToList();
        db.Notifications.AddRange(items);
        await db.SaveChangesAsync(ct);
        foreach (var n in items)
            await hub.Clients.Group($"user:{n.UserId}").SendAsync("notification",
                new { n.Id, n.Title, n.Body, n.Type, n.Link, n.CreatedAtUtc, read = false }, ct);
    }

    public async Task NotifyRoleAsync(Role role, string title, string body, string type = "info", string? link = null, CancellationToken ct = default)
    {
        var ids = await db.Users.Where(u => u.Role == role).Select(u => u.Id).ToListAsync(ct);
        await NotifyUsersAsync(ids, title, body, type, link, ct);
    }

    public Task BroadcastAsync(string channel, object payload, CancellationToken ct = default) =>
        hub.Clients.Group("all").SendAsync(channel, payload, ct);
}

public class SubClaimUserIdProvider : IUserIdProvider
{
    public string? GetUserId(HubConnectionContext connection) =>
        connection.User?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
}
