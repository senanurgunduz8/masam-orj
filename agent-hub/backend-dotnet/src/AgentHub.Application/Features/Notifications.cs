using AgentHub.Application.Common;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AgentHub.Application.Features.Notifications;

public record NotificationDto(Guid Id, string Title, string Body, string Type, string? Link, DateTime CreatedAtUtc, bool Read);
public record NotificationListDto(int Unread, IReadOnlyList<NotificationDto> Items);

public record GetNotificationsQuery : IRequest<NotificationListDto>;

public class GetNotificationsHandler(IAppDbContext db, ICurrentUser me) : IRequestHandler<GetNotificationsQuery, NotificationListDto>
{
    public async Task<NotificationListDto> Handle(GetNotificationsQuery r, CancellationToken ct)
    {
        var items = await db.Notifications.AsNoTracking().Where(n => n.UserId == me.UserId)
            .OrderByDescending(n => n.CreatedAtUtc).Take(30).ToListAsync(ct);
        var unread = await db.Notifications.CountAsync(n => n.UserId == me.UserId && n.ReadAtUtc == null, ct);
        return new NotificationListDto(unread, items.Select(n => new NotificationDto(n.Id, n.Title, n.Body, n.Type, n.Link, n.CreatedAtUtc, n.ReadAtUtc != null)).ToList());
    }
}

public record MarkNotificationsReadCommand(Guid? Id) : IRequest<Unit>;

public class MarkNotificationsReadHandler(IAppDbContext db, ICurrentUser me, IClock clock) : IRequestHandler<MarkNotificationsReadCommand, Unit>
{
    public async Task<Unit> Handle(MarkNotificationsReadCommand r, CancellationToken ct)
    {
        var q = db.Notifications.Where(n => n.UserId == me.UserId && n.ReadAtUtc == null);
        if (r.Id != null) q = q.Where(n => n.Id == r.Id);
        foreach (var n in await q.ToListAsync(ct)) n.ReadAtUtc = clock.UtcNow;
        await db.SaveChangesAsync(ct);
        return Unit.Value;
    }
}
