using AgentHub.Application.Common;
using AgentHub.Application.Features.Announcements;
using AgentHub.Application.Features.Auth;
using AgentHub.Application.Features.Coaching;
using AgentHub.Application.Features.Cockpit;
using AgentHub.Application.Features.Community;
using AgentHub.Application.Features.Gamification;
using AgentHub.Application.Features.Kpi;
using AgentHub.Application.Features.Notifications;
using AgentHub.Application.Features.Shifts;
using AgentHub.Application.Features.Trainings;
using AgentHub.Domain;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AgentHub.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public abstract class ApiController(ISender mediator) : ControllerBase
{
    protected ISender Mediator => mediator;
}

public class AuthController(ISender m) : ApiController(m)
{
    public record LoginBody(string EmployeeNo, string? Password);

    [AllowAnonymous, HttpPost("login")]
    public Task<LoginResult> Login(LoginBody body) => Mediator.Send(new LoginCommand(body.EmployeeNo, body.Password ?? ""));

    [AllowAnonymous, HttpGet("demo-users")]
    public Task<IReadOnlyList<DemoUserDto>> DemoUsers() => Mediator.Send(new GetDemoUsersQuery());

    [HttpGet("me")]
    public Task<UserDto> Me() => Mediator.Send(new GetMeQuery());
}

public class CockpitController(ISender m) : ApiController(m)
{
    [HttpGet]
    public Task<CockpitDto> Get() => Mediator.Send(new GetCockpitQuery());
}

public class KpiController(ISender m) : ApiController(m)
{
    [HttpGet("me")]
    public Task<KpiSummaryDto> Mine() => Mediator.Send(new GetMyKpiQuery());

    [HttpGet("agents/{userId:guid}")]
    public Task<KpiSummaryDto> Agent(Guid userId) => Mediator.Send(new GetAgentKpiQuery(userId));

    [HttpGet("hierarchy")]
    public Task<HierarchyDto> Hierarchy([FromQuery] Guid? teamId) => Mediator.Send(new GetHierarchyQuery(teamId));

    [HttpGet("agents")]
    public Task<IReadOnlyList<PersonRef>> Agents([FromQuery] Module module = Module.Coaching) => Mediator.Send(new GetVisibleAgentsQuery(module));

    [HttpGet("audiences")]
    public Task<IReadOnlyList<AudienceOption>> Audiences() => Mediator.Send(new GetAudienceOptionsQuery());
}

public class ShiftsController(ISender m) : ApiController(m)
{
    public record CreateRequestBody(ShiftRequestType Type, Guid? ShiftId, Guid? TargetShiftId, DateTime? RequestedStartUtc, DateTime? RequestedEndUtc, string Reason);
    public record DecisionBody(bool Approve, string? Note);
    public record ScheduleBody(DateTime StartUtc);

    [HttpGet("me")]
    public Task<IReadOnlyList<ShiftDto>> Mine([FromQuery] DateTime? from, [FromQuery] DateTime? to) =>
        Mediator.Send(new GetMyShiftsQuery((from ?? DateTime.UtcNow.AddDays(-1)).ToUniversalTime(), (to ?? DateTime.UtcNow.AddDays(14)).ToUniversalTime()));

    [HttpGet("team")]
    public Task<IReadOnlyList<ShiftDto>> Team([FromQuery] DateOnly? date) =>
        Mediator.Send(new GetTeamShiftsQuery(date ?? TrTime.Today(DateTime.UtcNow)));

    [HttpGet("requests")]
    public Task<ShiftRequestsDto> Requests() => Mediator.Send(new GetShiftRequestsQuery());

    [HttpPost("requests")]
    public Task<ShiftRequestDto> Create(CreateRequestBody b) =>
        Mediator.Send(new CreateShiftRequestCommand(b.Type, b.ShiftId, b.TargetShiftId, b.RequestedStartUtc?.ToUniversalTime(), b.RequestedEndUtc?.ToUniversalTime(), b.Reason));

    [HttpPost("requests/{id:guid}/decision")]
    public Task<ShiftRequestDto> Decide(Guid id, DecisionBody b) => Mediator.Send(new DecideShiftRequestCommand(id, b.Approve, b.Note));

    [HttpGet("{shiftId:guid}/swap-candidates")]
    public Task<IReadOnlyList<ShiftDto>> SwapCandidates(Guid shiftId) => Mediator.Send(new GetSwapCandidatesQuery(shiftId));

    [HttpGet("training-slots")]
    public Task<IReadOnlyList<TrainingSlotNeedDto>> TrainingSlots() => Mediator.Send(new GetTrainingSlotNeedsQuery());

    [HttpPost("training-slots/{userTrainingId:guid}")]
    public Task<Unit> Schedule(Guid userTrainingId, ScheduleBody b) => Mediator.Send(new ScheduleTrainingSlotCommand(userTrainingId, b.StartUtc.ToUniversalTime()));
}

public class AnnouncementsController(ISender m) : ApiController(m)
{
    public record PublishBody(string Title, string Body, AnnouncementPriority Priority, AnnouncementCategory Category, Guid? AudienceTeamId, string? AudienceSkillGroup);

    [HttpGet]
    public Task<IReadOnlyList<AnnouncementDto>> Mine() => Mediator.Send(new GetMyAnnouncementsQuery());

    [HttpPost]
    public Task<AnnouncementTrackingDto> Publish(PublishBody b) =>
        Mediator.Send(new PublishAnnouncementCommand(b.Title, b.Body, b.Priority, b.Category, b.AudienceTeamId, b.AudienceSkillGroup));

    [HttpPost("{id:guid}/read")]
    public Task<Unit> Read(Guid id) => Mediator.Send(new MarkAnnouncementCommand(id, false));

    [HttpPost("{id:guid}/ack")]
    public Task<Unit> Ack(Guid id) => Mediator.Send(new MarkAnnouncementCommand(id, true));

    [HttpGet("tracking")]
    public Task<IReadOnlyList<AnnouncementTrackingDto>> Tracking() => Mediator.Send(new GetAnnouncementTrackingQuery());
}

public class CoachingController(ISender m) : ApiController(m)
{
    public record EvaluationBody(Guid AgentId, string CallId, Dictionary<string, int> CriteriaScores, string Strengths, string DevelopmentAreas, string ActionPlan);
    public record AckBody(string? Feedback);

    [HttpGet("criteria")]
    public Task<IReadOnlyList<CriterionDef>> Criteria() => Mediator.Send(new GetCriteriaQuery());

    [HttpGet]
    public Task<IReadOnlyList<CoachingSessionDto>> List([FromQuery] Guid? agentId) => Mediator.Send(new GetCoachingSessionsQuery(agentId));

    [HttpPost("evaluations")]
    public Task<CoachingSessionDto> Evaluate(EvaluationBody b) =>
        Mediator.Send(new CreateEvaluationCommand(b.AgentId, b.CallId, b.CriteriaScores, b.Strengths, b.DevelopmentAreas, b.ActionPlan));

    [HttpPost("{id:guid}/acknowledge")]
    public Task<CoachingSessionDto> Acknowledge(Guid id, AckBody b) => Mediator.Send(new AcknowledgeCoachingCommand(id, b.Feedback));
}

public class TrainingsController(ISender m) : ApiController(m)
{
    public record CompleteBody(List<int> Answers);
    public record AssignBody(Guid UserId, Guid TrainingId, string? Note, int DueInDays = 7);

    [HttpGet("catalog")]
    public Task<IReadOnlyList<TrainingDto>> Catalog() => Mediator.Send(new GetCatalogQuery());

    [HttpGet("me")]
    public Task<IReadOnlyList<UserTrainingDto>> Mine() => Mediator.Send(new GetMyTrainingsQuery());

    [HttpGet("{userTrainingId:guid}")]
    public Task<TrainingPlayerDto> Player(Guid userTrainingId) => Mediator.Send(new GetTrainingPlayerQuery(userTrainingId));

    [HttpPost("{userTrainingId:guid}/complete")]
    public Task<CompleteTrainingResult> Complete(Guid userTrainingId, CompleteBody b) => Mediator.Send(new CompleteTrainingCommand(userTrainingId, b.Answers));

    [HttpPost("assign")]
    public Task<UserTrainingDto> Assign(AssignBody b) => Mediator.Send(new AssignTrainingCommand(b.UserId, b.TrainingId, b.Note, b.DueInDays));
}

public class CommunityController(ISender m) : ApiController(m)
{
    public record PostBody(string Content, PostType Type = PostType.Post);
    public record KudosBody(Guid RecipientId, string BadgeCode, string Message);
    public record ModerateBody(bool Approve);
    public record PulseBody(int Energy);

    [HttpGet("feed")]
    public Task<IReadOnlyList<PostDto>> Feed([FromQuery] int take = 30, [FromQuery] bool kudosOnly = false) => Mediator.Send(new GetFeedQuery(take, kudosOnly));

    [HttpGet("badges")]
    public Task<IReadOnlyList<BadgeDto>> Badges() => Mediator.Send(new GetBadgesQuery());

    [HttpGet("people")]
    public Task<IReadOnlyList<PersonRef>> People([FromQuery] string? q) => Mediator.Send(new SearchPeopleQuery(q));

    [HttpPost("posts")]
    public Task<PostDto> Post(PostBody b) => Mediator.Send(new CreatePostCommand(b.Content, b.Type));

    [HttpPost("kudos")]
    public Task<PostDto> Kudos(KudosBody b) => Mediator.Send(new SendKudosCommand(b.RecipientId, b.BadgeCode, b.Message));

    [HttpPost("posts/{id:guid}/like")]
    public Task<int> Like(Guid id) => Mediator.Send(new ToggleLikeCommand(id));

    [HttpPost("posts/{id:guid}/moderate")]
    public Task<Unit> Moderate(Guid id, ModerateBody b) => Mediator.Send(new ModeratePostCommand(id, b.Approve));

    [HttpPost("pulse")]
    public Task<Unit> Pulse(PulseBody b) => Mediator.Send(new SubmitPulseCommand(b.Energy));

    [HttpGet("pulse/summary")]
    public Task<IReadOnlyList<PulseSummaryRow>> PulseSummary() => Mediator.Send(new GetPulseSummaryQuery());
}

public class GamificationController(ISender m) : ApiController(m)
{
    public record DecisionBody(bool Approve);

    [HttpGet("wallet")]
    public Task<WalletDto> Wallet() => Mediator.Send(new GetWalletQuery());

    [HttpGet("leaderboard")]
    public Task<IReadOnlyList<LeaderboardRow>> Leaderboard([FromQuery] string scope = "team") => Mediator.Send(new GetLeaderboardQuery(scope));

    [HttpGet("team-league")]
    public Task<IReadOnlyList<TeamLeagueRow>> TeamLeague() => Mediator.Send(new GetTeamLeagueQuery());

    [HttpGet("rewards")]
    public Task<IReadOnlyList<RewardDto>> Rewards() => Mediator.Send(new GetRewardsQuery());

    [HttpPost("rewards/{id:guid}/redeem")]
    public Task<RedemptionDto> Redeem(Guid id) => Mediator.Send(new RedeemRewardCommand(id));

    [HttpGet("redemptions/me")]
    public Task<IReadOnlyList<RedemptionDto>> MyRedemptions() => Mediator.Send(new GetMyRedemptionsQuery());

    [HttpGet("redemptions/pending")]
    public Task<IReadOnlyList<RedemptionDto>> Pending() => Mediator.Send(new GetPendingRedemptionsQuery());

    [HttpPost("redemptions/{id:guid}/decision")]
    public Task<RedemptionDto> Decide(Guid id, DecisionBody b) => Mediator.Send(new DecideRedemptionCommand(id, b.Approve));
}

public class NotificationsController(ISender m) : ApiController(m)
{
    [HttpGet]
    public Task<NotificationListDto> List() => Mediator.Send(new GetNotificationsQuery());

    [HttpPost("{id:guid}/read")]
    public Task<Unit> Read(Guid id) => Mediator.Send(new MarkNotificationsReadCommand(id));

    [HttpPost("read-all")]
    public Task<Unit> ReadAll() => Mediator.Send(new MarkNotificationsReadCommand(null));
}
