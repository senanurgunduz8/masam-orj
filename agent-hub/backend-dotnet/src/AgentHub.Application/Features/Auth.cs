using AgentHub.Application.Common;
using AgentHub.Domain;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace AgentHub.Application.Features.Auth;

public record LoginCommand(string EmployeeNo, string Password) : IRequest<LoginResult>;

public class LoginHandler(IUserAuthenticator auth, ITokenService tokens, IAppDbContext db) : IRequestHandler<LoginCommand, LoginResult>
{
    public async Task<LoginResult> Handle(LoginCommand r, CancellationToken ct)
    {
        var user = await auth.AuthenticateAsync(r.EmployeeNo.Trim(), r.Password, ct)
                   ?? throw new AppException(401, "Sicil no veya şifre hatalı.");
        user.Team ??= user.TeamId == null ? null : await db.Teams.FirstOrDefaultAsync(t => t.Id == user.TeamId, ct);
        return new LoginResult(tokens.CreateToken(user), UserDto.From(user));
    }
}

public record GetMeQuery : IRequest<UserDto>;

public class GetMeHandler(IAccessScope scope) : IRequestHandler<GetMeQuery, UserDto>
{
    public async Task<UserDto> Handle(GetMeQuery r, CancellationToken ct) => UserDto.From(await scope.CurrentAsync(ct));
}

/// <summary>Role simulation (PRD §7 step 3) — only available in Demo auth mode.</summary>
public record GetDemoUsersQuery : IRequest<IReadOnlyList<DemoUserDto>>;

public class GetDemoUsersHandler(IAppDbContext db, IUserAuthenticator auth) : IRequestHandler<GetDemoUsersQuery, IReadOnlyList<DemoUserDto>>
{
    public async Task<IReadOnlyList<DemoUserDto>> Handle(GetDemoUsersQuery r, CancellationToken ct)
    {
        if (!auth.IsDemoMode) return Array.Empty<DemoUserDto>();
        var users = await db.Users.Include(u => u.Team).OrderBy(u => u.Role).ThenBy(u => u.EmployeeNo).ToListAsync(ct);
        return users.Select(u => new DemoUserDto(u.EmployeeNo, u.FullName, u.Role.ToString(), u.Team?.Name)).ToList();
    }
}
