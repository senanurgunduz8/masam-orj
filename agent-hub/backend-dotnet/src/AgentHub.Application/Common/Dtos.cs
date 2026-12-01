using AgentHub.Domain;
using AgentHub.Domain.Entities;

namespace AgentHub.Application.Common;

public record PersonRef(Guid Id, string Name, string Role, string? TeamName)
{
    public static PersonRef From(User u) => new(u.Id, u.FullName, u.Role.ToString(), u.Team?.Name);
}

public record UserDto(
    Guid Id, string EmployeeNo, string FullName, string Email, string Role,
    Guid? TeamId, string? TeamName, string SkillGroup,
    int Level, int Xp, int Coins, int StreakDays, int XpIntoLevel, int XpPerLevel)
{
    public static UserDto From(User u) => new(
        u.Id, u.EmployeeNo, u.FullName, u.Email, u.Role.ToString(),
        u.TeamId, u.Team?.Name, u.SkillGroup,
        u.Level, u.Xp, u.Coins, u.StreakDays, u.Xp % User.XpPerLevel, User.XpPerLevel);
}

public record LoginResult(string Token, UserDto User);

public record DemoUserDto(string EmployeeNo, string FullName, string Role, string? TeamName);

public record ShiftActivityDto(Guid Id, string Type, DateTime StartUtc, DateTime EndUtc, string? Label);

public record ShiftDto(Guid Id, Guid UserId, string UserName, DateTime StartUtc, DateTime EndUtc, IReadOnlyList<ShiftActivityDto> Activities)
{
    public static ShiftDto From(Shift s, string userName) => new(
        s.Id, s.UserId, userName, s.StartUtc, s.EndUtc,
        s.Activities.OrderBy(a => a.StartUtc).Select(a => new ShiftActivityDto(a.Id, a.Type.ToString(), a.StartUtc, a.EndUtc, a.Label)).ToList());
}
