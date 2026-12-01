using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using AgentHub.Application.Common;
using AgentHub.Domain;
using AgentHub.Domain.Entities;
using Microsoft.IdentityModel.Tokens;

namespace AgentHub.Api;

public class JwtOptions
{
    public string Issuer { get; set; } = "agenthub";
    public string Audience { get; set; } = "agenthub-web";
    public string SigningKey { get; set; } = "";
    public int ExpiryMinutes { get; set; } = 600;

    public SymmetricSecurityKey Key => new(Encoding.UTF8.GetBytes(SigningKey));
}

public class TokenService(JwtOptions options) : ITokenService
{
    public string CreateToken(User user)
    {
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.FullName),
            new(ClaimTypes.Role, user.Role.ToString()),
            new("employee_no", user.EmployeeNo),
            new("skill_group", user.SkillGroup),
        };
        if (user.TeamId != null) claims.Add(new Claim("team_id", user.TeamId.Value.ToString()));
        var token = new JwtSecurityToken(options.Issuer, options.Audience, claims,
            expires: DateTime.UtcNow.AddMinutes(options.ExpiryMinutes),
            signingCredentials: new SigningCredentials(options.Key, SecurityAlgorithms.HmacSha256));
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}

public class HttpCurrentUser(IHttpContextAccessor accessor) : ICurrentUser
{
    private ClaimsPrincipal? Principal => accessor.HttpContext?.User;
    public bool IsAuthenticated => Principal?.Identity?.IsAuthenticated == true;
    public Guid UserId => Guid.TryParse(Principal?.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : Guid.Empty;
    public Role Role => Enum.TryParse<Role>(Principal?.FindFirstValue(ClaimTypes.Role), out var r) ? r : Role.Agent;
}

/// <summary>Maps application exceptions to RFC 7807 problem responses.</summary>
public class ErrorHandlingMiddleware(RequestDelegate next, ILogger<ErrorHandlingMiddleware> log)
{
    public async Task Invoke(HttpContext ctx)
    {
        try { await next(ctx); }
        catch (AppException ex)
        {
            ctx.Response.StatusCode = ex.Status;
            await ctx.Response.WriteAsJsonAsync(new { status = ex.Status, title = ex.Message });
        }
        catch (Exception ex)
        {
            log.LogError(ex, "Unhandled error");
            ctx.Response.StatusCode = 500;
            await ctx.Response.WriteAsJsonAsync(new { status = 500, title = "Beklenmeyen bir hata oluştu." });
        }
    }
}
