using AgentHub.Application.Common;
using AgentHub.Domain;
using AgentHub.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace AgentHub.Infrastructure.Persistence;

/// <summary>
/// Deterministic demo data simulating all five roles (PRD §7 step 2).
/// Demo logins: A1001 (MT), TL100 (TL), P001 (Planlama), Q001 (Kalite), HQ001 (Genel Merkez).
/// </summary>
public static class SeedData
{
    private static readonly string[] AgentNames =
    {
        "Elif Yılmaz", "Ayşe Çelik", "Can Öztürk", "Deniz Şahin", "Emre Koç", "Gizem Aksoy",
        "Hakan Yıldız", "İrem Polat", "Kerem Aslan", "Leyla Erdem", "Murat Kılıç", "Nazlı Güneş",
        "Oğuz Kurt", "Pınar Özdemir", "Serkan Avcı", "Tuğba Çetin", "Umut Kaplan", "Yasemin Doğan",
        "Barış Tekin", "Cansu Ünal", "Ece Karaca", "Furkan Bulut", "Hande Işık", "Onur Bozkurt",
    };

    public static async Task SeedAsync(AppDbContext db, CancellationToken ct = default)
    {
        if (await db.Users.AnyAsync(ct)) return;
        var rnd = new Random(42);
        var now = DateTime.UtcNow;
        var today = TrTime.Today(now);

        // ---------- Org tree ----------
        var hq = new Team { Name = "Genel Müdürlük Çağrı Merkezi", Type = TeamType.Directorate };
        var ist = new Team { Name = "İstanbul Bölgesi", Type = TeamType.Region, ParentTeamId = hq.Id };
        var ank = new Team { Name = "Ankara Bölgesi", Type = TeamType.Region, ParentTeamId = hq.Id };
        var teams = new[]
        {
            new Team { Name = "Kredi Kartı Ekibi", Type = TeamType.Team, ParentTeamId = ist.Id, SkillGroup = "KrediKarti" },
            new Team { Name = "Bireysel Bankacılık Ekibi", Type = TeamType.Team, ParentTeamId = ist.Id, SkillGroup = "Bireysel" },
            new Team { Name = "Dolandırıcılık & İtiraz Ekibi", Type = TeamType.Team, ParentTeamId = ank.Id, SkillGroup = "Dolandiricilik" },
            new Team { Name = "Ticari Destek Ekibi", Type = TeamType.Team, ParentTeamId = ank.Id, SkillGroup = "Ticari" },
        };
        db.Teams.AddRange(hq, ist, ank);
        db.Teams.AddRange(teams);

        // ---------- Users ----------
        string Email(string name) => name.ToLowerInvariant()
            .Replace('ı', 'i').Replace('ş', 's').Replace('ğ', 'g').Replace('ü', 'u').Replace('ö', 'o').Replace('ç', 'c')
            .Replace(' ', '.') + "@banka.local";

        var agents = new List<User>();
        for (var i = 0; i < AgentNames.Length; i++)
        {
            var team = teams[i / 6];
            var xp = i == 0 ? 2450 : rnd.Next(300, 2800);
            agents.Add(new User
            {
                EmployeeNo = $"A{1001 + i}", FullName = AgentNames[i], Email = Email(AgentNames[i]), Role = Role.Agent,
                TeamId = team.Id, SkillGroup = team.SkillGroup!, Xp = xp, Level = User.LevelFor(xp), Coins = i == 0 ? 340 : xp / 6,
                StreakDays = i == 0 ? 4 : rnd.Next(0, 6), LastStreakDate = today.AddDays(-1),
            });
        }
        var leaders = new[]
        {
            new User { EmployeeNo = "TL100", FullName = "Burak Demir", Role = Role.TeamLeader, TeamId = teams[0].Id, SkillGroup = "KrediKarti" },
            new User { EmployeeNo = "TL101", FullName = "Seda Yalçın", Role = Role.TeamLeader, TeamId = teams[1].Id, SkillGroup = "Bireysel" },
            new User { EmployeeNo = "TL102", FullName = "Volkan Er", Role = Role.TeamLeader, TeamId = teams[2].Id, SkillGroup = "Dolandiricilik" },
            new User { EmployeeNo = "TL103", FullName = "Aslı Kara", Role = Role.TeamLeader, TeamId = teams[3].Id, SkillGroup = "Ticari" },
        };
        var planning = new User { EmployeeNo = "P001", FullName = "Selin Kaya", Role = Role.Planning, TeamId = hq.Id, ScopeTeamId = hq.Id, SkillGroup = "Planlama" };
        var quality = new User { EmployeeNo = "Q001", FullName = "Mert Aydın", Role = Role.Quality, TeamId = hq.Id, ScopeTeamId = ist.Id, SkillGroup = "Kalite" };
        var hqAdmin = new User { EmployeeNo = "HQ001", FullName = "Zeynep Arslan", Role = Role.HQ, TeamId = hq.Id, ScopeTeamId = hq.Id, SkillGroup = "GenelMerkez" };
        foreach (var u in leaders.Concat(new[] { planning, quality, hqAdmin })) { u.Email = Email(u.FullName); u.Level = 1; }
        db.Users.AddRange(agents);
        db.Users.AddRange(leaders);
        db.Users.AddRange(planning, quality, hqAdmin);

        var elif = agents[0];
        var ayse = agents[1];
        var can = agents[2];

        // ---------- KPI records (45 days, no Sundays) ----------
        foreach (var (a, idx) in agents.Select((a, idx) => (a, idx)))
        {
            var fraud = a.SkillGroup == "Dolandiricilik";
            var targets = JsonUtil.Write(new Dictionary<string, double> { ["fcr"] = 85, ["nps"] = 72, ["aht"] = fraud ? 300 : 260, ["quality"] = 90 });
            double baseFcr = rnd.Next(76, 92);
            var baseNps = rnd.Next(60, 82);
            var baseAht = (fraud ? 290 : 235) + rnd.Next(-20, 45);
            var baseQa = rnd.Next(80, 97);
            for (var d = 44; d >= 0; d--)
            {
                var date = today.AddDays(-d);
                if (date.DayOfWeek == DayOfWeek.Sunday) continue;
                var aht = baseAht + rnd.Next(-25, 25);
                if (idx == 0 && d <= 2) aht += 45 + (3 - d) * 10; // Elif: AHT rising over last 3 days → NBA demo
                db.KpiRecords.Add(new KpiRecord
                {
                    UserId = a.Id, Date = date,
                    Fcr = Math.Round(Math.Clamp(baseFcr + rnd.NextDouble() * 8 - 4 - (idx == 0 ? 3 : 0), 50, 99), 1),
                    Nps = Math.Clamp(baseNps + rnd.Next(-8, 8), -100, 100),
                    AhtSeconds = aht, QualityScore = Math.Clamp(baseQa + rnd.Next(-6, 5), 40, 100),
                    CallCount = rnd.Next(38, 72), TargetsJson = targets,
                });
            }
        }

        // ---------- Shifts (−7 … +13 days) ----------
        var shiftsByAgent = new Dictionary<Guid, List<Shift>>();
        foreach (var (a, idx) in agents.Select((a, idx) => (a, idx)))
        {
            var list = new List<Shift>();
            for (var d = -7; d <= 13; d++)
            {
                var date = today.AddDays(d);
                if (date.DayOfWeek == DayOfWeek.Sunday || (idx + d) % 7 == 3 && idx != 0) continue; // rotating day off
                var startHour = idx == 0 ? 9 : new[] { 8, 9, 10, 12 }[(idx + Math.Abs(d)) % 4];
                var start = TrTime.LocalToUtc(date, startHour);
                var shift = new Shift { UserId = a.Id, StartUtc = start, EndUtc = start.AddHours(9) };
                shift.Activities.Add(new ShiftActivity { Type = ShiftActivityType.Break, StartUtc = start.AddHours(2), EndUtc = start.AddHours(2).AddMinutes(15), Label = "Kısa mola" });
                shift.Activities.Add(new ShiftActivity { Type = ShiftActivityType.Lunch, StartUtc = start.AddHours(4), EndUtc = start.AddHours(4).AddMinutes(45), Label = "Öğle arası" });
                shift.Activities.Add(new ShiftActivity { Type = ShiftActivityType.Break, StartUtc = start.AddHours(6).AddMinutes(30), EndUtc = start.AddHours(6).AddMinutes(45), Label = "Kısa mola" });
                if (idx == 0 && d == 0)
                    shift.Activities.Add(new ShiftActivity { Type = ShiftActivityType.Coaching, StartUtc = start.AddHours(7), EndUtc = start.AddHours(7).AddMinutes(20), Label = "TL birebir koçluk" });
                list.Add(shift);
            }
            db.Shifts.AddRange(list);
            shiftsByAgent[a.Id] = list;
        }

        // ---------- Trainings ----------
        var catalog = TrainingCatalog.Build();
        db.Trainings.AddRange(catalog);
        Training Tr(string competency, int nth = 0) => catalog.Where(t => t.Competency == competency).ElementAt(nth);

        // ---------- Coaching (360° loop) ----------
        var c1 = new CoachingSession
        {
            AgentId = elif.Id, CoachId = quality.Id, CallId = "CALL-88213", CreatedAtUtc = now.AddDays(-10), Status = CoachingStatus.Acknowledged,
            AcknowledgedAtUtc = now.AddDays(-9), AgentFeedback = "Anladım, doğrulama sırasına dikkat edeceğim.",
            CriteriaScoresJson = JsonUtil.Write(new Dictionary<string, int> { ["greeting_verification"] = 70, ["empathy"] = 88, ["objection_handling"] = 80, ["cross_sell"] = 76, ["hold_management"] = 85, ["compliance"] = 92, ["resolution"] = 84 }),
            OverallScore = 82, Strengths = "Sıcak karşılama, net ses tonu.", DevelopmentAreas = "Adres teyidinde adres müşteriye okundu.",
            ActionPlan = "Doğrulama akışı mikro-eğitimini tamamla.", AiSuggestion = "Karşılama & Doğrulama puanı hedefin 20 puan altında. 'Kimlik Doğrulama & Adres Teyidi' modülü önerildi.",
        };
        var c2 = new CoachingSession
        {
            AgentId = elif.Id, CoachId = quality.Id, CallId = "CALL-90417", CreatedAtUtc = now.AddDays(-1), Status = CoachingStatus.AwaitingAgent,
            CriteriaScoresJson = JsonUtil.Write(new Dictionary<string, int> { ["greeting_verification"] = 92, ["empathy"] = 84, ["objection_handling"] = 66, ["cross_sell"] = 58, ["hold_management"] = 71, ["compliance"] = 95, ["resolution"] = 80 }),
            OverallScore = 78, Strengths = "Doğrulama akışı kusursuz, KVKK hassasiyeti yüksek.",
            DevelopmentAreas = "Limit artışı talebinde taksit ihtiyacı sinyali kaçırıldı; aidat itirazında erken pes edildi.",
            ActionPlan = "Limit artışı sonrası köprü cümlesi kullan; itirazda LAER uygula.",
            AiSuggestion = "En düşük 2 kriter: Çapraz Satış (58) ve İtiraz Karşılama (66). Son 3 çağrıda limit artışı sürecinde bekletme süresi uzamış. Önerilen: 'Kredi Kartı Limit Artışında Çapraz Satış' (3 dk) ve 'İtiraz Karşılamada LAER Tekniği' (3 dk).",
        };
        var c3 = new CoachingSession
        {
            AgentId = can.Id, CoachId = leaders[0].Id, CallId = "CALL-90233", CreatedAtUtc = now.AddDays(-3), Status = CoachingStatus.AwaitingAgent,
            CriteriaScoresJson = JsonUtil.Write(new Dictionary<string, int> { ["greeting_verification"] = 85, ["empathy"] = 62, ["objection_handling"] = 74, ["cross_sell"] = 80, ["hold_management"] = 64, ["compliance"] = 90, ["resolution"] = 72 }),
            OverallScore = 75, Strengths = "Ürün bilgisi güçlü.", DevelopmentAreas = "Bekletmeler uzun, empati cümleleri eksik.", ActionPlan = "Bekletme yönetimi modülü.",
            AiSuggestion = "Empati (62) ve Bekletme Yönetimi (64) gelişim alanı.",
        };
        db.CoachingSessions.AddRange(c1, c2, c3);

        db.UserTrainings.AddRange(
            new UserTraining { UserId = elif.Id, TrainingId = Tr("greeting_verification").Id, Source = TrainingSource.AI, AssignedById = quality.Id, CoachingSessionId = c1.Id, AssignedAtUtc = now.AddDays(-10), DueAtUtc = now.AddDays(-3), Status = UserTrainingStatus.Completed, QuizScore = 100, CompletedAtUtc = now.AddDays(-8), SlotStatus = SlotStatus.Scheduled, SlotStartUtc = now.AddDays(-8) },
            new UserTraining { UserId = elif.Id, TrainingId = Tr("cross_sell").Id, Source = TrainingSource.AI, AssignedById = quality.Id, CoachingSessionId = c2.Id, AssignedAtUtc = now.AddDays(-1), DueAtUtc = now.AddDays(6), Note = "Kalite değerlendirmesine göre AI tarafından önerildi." },
            new UserTraining { UserId = elif.Id, TrainingId = Tr("objection_handling").Id, Source = TrainingSource.AI, AssignedById = quality.Id, CoachingSessionId = c2.Id, AssignedAtUtc = now.AddDays(-1), DueAtUtc = now.AddDays(6), Note = "Kalite değerlendirmesine göre AI tarafından önerildi." },
            new UserTraining { UserId = can.Id, TrainingId = Tr("hold_management").Id, Source = TrainingSource.Manual, AssignedById = leaders[0].Id, CoachingSessionId = c3.Id, AssignedAtUtc = now.AddDays(-3), DueAtUtc = now.AddDays(4), Note = "Bekletmeleri 45 sn altına indirelim." },
            new UserTraining { UserId = agents[13].Id, TrainingId = Tr("compliance").Id, Source = TrainingSource.Manual, AssignedById = hqAdmin.Id, AssignedAtUtc = now.AddDays(-2), DueAtUtc = now.AddDays(10) });

        // ---------- Announcements ----------
        var a1 = new Announcement
        {
            Title = "Q4 Kredi Kartı Limit Artış Kampanyası", Category = AnnouncementCategory.Campaign, Priority = AnnouncementPriority.Critical, RequiresAck = true,
            Body = "1-31 Aralık arasında limit artışı talep eden müşterilere 6 taksit + %2 nakit iade sunulacaktır. Uygunluk: son 6 ay gecikmesiz ödeme. Script: 'Limitiniz güncellendi, bu ay yapacağınız harcamalarda 6 taksit ve %2 iade fırsatı da tanımlı.'",
            AudienceTeamId = teams[0].Id, PublishedById = hqAdmin.Id, PublishedAtUtc = now.AddHours(-5),
        };
        var a2 = new Announcement
        {
            Title = "OTP Sesli Doğrulama Süreci Güncellendi", Category = AnnouncementCategory.General, Priority = AnnouncementPriority.Critical, RequiresAck = true,
            Body = "Sesli OTP artık güvenlik sorusundan SONRA istenmektedir. Sıra dışı OTP talepleri denetimde bulgu olarak raporlanacaktır.",
            PublishedById = hqAdmin.Id, PublishedAtUtc = now.AddDays(-2),
        };
        var a3 = new Announcement
        {
            Title = "Yılbaşı Haftası Vardiya Planı Yayınlandı", Category = AnnouncementCategory.Shift, Priority = AnnouncementPriority.Standard,
            Body = "29 Aralık - 2 Ocak vardiyaları sisteme yüklendi. Takas talepleri 20 Aralık'a kadar açılabilir.", PublishedById = planning.Id, PublishedAtUtc = now.AddDays(-1),
        };
        var a4 = new Announcement
        {
            Title = "Aralık Mikro-Eğitim Takvimi", Category = AnnouncementCategory.Training, Priority = AnnouncementPriority.Standard,
            Body = "Bu ay odak: İtiraz Karşılama ve KVKK. Her modül 3 dk, tamamlayanlara +50 XP.", PublishedById = quality.Id, PublishedAtUtc = now.AddDays(-3),
        };
        db.Announcements.AddRange(a1, a2, a3, a4);
        foreach (var (a, idx) in agents.Select((a, idx) => (a, idx)))
        {
            if (idx > 0 && idx < 6 && idx != 2) db.AnnouncementReads.Add(new AnnouncementRead { AnnouncementId = a1.Id, UserId = a.Id, ReadAtUtc = now.AddHours(-4), AcknowledgedAtUtc = now.AddHours(-4) });
            if (idx % 5 != 4) db.AnnouncementReads.Add(new AnnouncementRead { AnnouncementId = a2.Id, UserId = a.Id, ReadAtUtc = now.AddDays(-2).AddHours(idx % 6), AcknowledgedAtUtc = idx % 4 == 3 ? null : now.AddDays(-2).AddHours(idx % 6) });
            if (idx % 3 != 0) db.AnnouncementReads.Add(new AnnouncementRead { AnnouncementId = a3.Id, UserId = a.Id, ReadAtUtc = now.AddHours(-20) });
        }

        // ---------- Shift requests ----------
        var elifShifts = shiftsByAgent[elif.Id].Where(s => s.StartUtc > now.AddDays(1)).ToList();
        var ayseShift = shiftsByAgent[ayse.Id].First(s => s.StartUtc > now.AddDays(2) && s.StartUtc.Date != elifShifts[1].StartUtc.Date);
        var canShift = shiftsByAgent[can.Id].First(s => s.StartUtc > now.AddDays(3));
        db.ShiftRequests.AddRange(
            new ShiftRequest { RequesterId = ayse.Id, Type = ShiftRequestType.Swap, Status = ShiftRequestStatus.PendingPlanning, ShiftId = ayseShift.Id, TargetUserId = elif.Id, TargetShiftId = elifShifts[1].Id, Reason = "Hastane randevum var.", SlaImpact = "Nötr (aynı yetkinlik grubu, %0 açık)", TeamLeaderApproverId = leaders[0].Id, CreatedAtUtc = now.AddHours(-20) },
            new ShiftRequest { RequesterId = can.Id, Type = ShiftRequestType.Leave, Status = ShiftRequestStatus.PendingTeamLeader, ShiftId = canShift.Id, Reason = "Ailevi sebeplerle yarım gün izin.", SlaImpact = "+1 yedek MT gerekli (yüksek risk)", CreatedAtUtc = now.AddHours(-6) },
            new ShiftRequest { RequesterId = elif.Id, Type = ShiftRequestType.BreakMove, Status = ShiftRequestStatus.Approved, ShiftId = elifShifts[0].Id, Reason = "Öğle arasını 30 dk kaydırmak istiyorum.", SlaImpact = "Düşük (mola kaydırma)", TeamLeaderApproverId = leaders[0].Id, PlanningApproverId = planning.Id, CreatedAtUtc = now.AddDays(-2), DecidedAtUtc = now.AddHours(-10), RequestedStartUtc = elifShifts[0].StartUtc.AddHours(2).AddMinutes(30), RequestedEndUtc = elifShifts[0].StartUtc.AddHours(2).AddMinutes(45) });

        // ---------- Community ----------
        db.SocialPosts.AddRange(
            new SocialPost { AuthorId = ayse.Id, RecipientId = elif.Id, Type = PostType.Kudos, BadgeCode = "lifesaver", Content = "Kart bloke çağrısında sistemi hemen gösterdin, müşteri 2 dakikada çözüme ulaştı. Teşekkürler!", LikeCount = 7, CreatedAtUtc = now.AddHours(-18), Sentiment = 0.8 },
            new SocialPost { AuthorId = leaders[0].Id, RecipientId = can.Id, Type = PostType.Kudos, BadgeCode = "customer_hero", Content = "Bugün 3 zorlu aidat itirazını tek çağrıda çözdün 👏", LikeCount = 12, CreatedAtUtc = now.AddDays(-1).AddHours(-3), Sentiment = 0.9 },
            new SocialPost { AuthorId = agents[8].Id, Type = PostType.Motivation, Content = "Haftanın ipucu: Bekletmeden önce süre vermek müşteriyi gerçekten sakinleştiriyor. Denedim, NPS'im 6 puan arttı!", LikeCount = 15, CreatedAtUtc = now.AddDays(-2), Sentiment = 0.7 },
            new SocialPost { AuthorId = elif.Id, RecipientId = agents[3].Id, Type = PostType.Kudos, BadgeCode = "team_player", Content = "Yoğun saatte molanı kaydırıp kuyruğa destek verdin, harikasın!", LikeCount = 5, CreatedAtUtc = now.AddDays(-2).AddHours(-5), Sentiment = 0.85 },
            new SocialPost { AuthorId = hqAdmin.Id, Type = PostType.Post, Content = "Kasım ayında FCR hedefimizi %86,4 ile aştık. Tüm ekiplere teşekkürler! 🎯", LikeCount = 34, CreatedAtUtc = now.AddDays(-3), Sentiment = 0.9 },
            new SocialPost { AuthorId = agents[14].Id, Type = PostType.Post, Content = "Bu vardiya sistemi tam bir saçmalık, kimse bizi dinlemiyor.", ModerationStatus = ModerationStatus.Flagged, ModerationReason = "Olumsuz/agresif dil — TL incelemesi bekliyor", CreatedAtUtc = now.AddHours(-2), Sentiment = -0.7 });

        // ---------- Pulse (Fraud team shows burnout signal) ----------
        foreach (var (a, idx) in agents.Select((a, idx) => (a, idx)))
        {
            var fraud = a.SkillGroup == "Dolandiricilik";
            for (var d = 6; d >= 1; d--)
                if (rnd.NextDouble() < 0.8)
                    db.PulseResponses.Add(new PulseResponse { UserId = a.Id, TeamId = a.TeamId, Date = today.AddDays(-d), Energy = fraud ? rnd.Next(1, 4) : rnd.Next(3, 6) });
            if (idx != 0 && rnd.NextDouble() < 0.6)
            {
                db.PulseResponses.Add(new PulseResponse { UserId = a.Id, TeamId = a.TeamId, Date = today, Energy = fraud ? rnd.Next(1, 4) : rnd.Next(3, 6) });
                a.LastPulseDate = today;
            }
        }

        // ---------- Gamification ledger ----------
        var sources = new[] { ("KPI_TARGET_HIT", "Günlük FCR hedefi"), ("TRAINING_COMPLETED", "Mikro-eğitim"), ("ANNOUNCEMENT_ACK", "Duyuru onayı"), ("KUDOS_RECEIVED", "Kudos aldın"), ("STREAK_BONUS", "Seri bonusu") };
        foreach (var a in agents)
        {
            var remaining = a.Xp;
            var k = 0;
            while (remaining > 0)
            {
                var amt = Math.Min(remaining, rnd.Next(20, remaining > 400 ? 400 : 120));
                var (src, desc) = sources[rnd.Next(sources.Length)];
                var at = k < 6 ? now.AddDays(-rnd.NextDouble() * 6) : now.AddDays(-7 - rnd.Next(0, 60));
                db.Ledger.Add(new LedgerEntry { UserId = a.Id, Kind = LedgerKind.Earn, Currency = Currency.XP, Amount = amt, SourceEvent = src, Description = desc, CreatedAtUtc = at });
                remaining -= amt;
                k++;
            }
            db.Ledger.Add(new LedgerEntry { UserId = a.Id, Kind = LedgerKind.Earn, Currency = Currency.Coin, Amount = a.Coins, SourceEvent = "OPENING_BALANCE", Description = "Açılış bakiyesi", CreatedAtUtc = now.AddDays(-60) });
            if (a.Level >= 5) db.UserBadges.Add(new UserBadge { UserId = a.Id, Code = "level_5", Name = "Yükselen Yıldız", AwardedAtUtc = now.AddDays(-30) });
            if (a.Level >= 10) db.UserBadges.Add(new UserBadge { UserId = a.Id, Code = "level_10", Name = "Deneyimli Temsilci", AwardedAtUtc = now.AddDays(-12) });
        }
        db.UserBadges.Add(new UserBadge { UserId = elif.Id, Code = "quiz_master", Name = "Quiz Ustası", AwardedAtUtc = now.AddDays(-8) });

        var rewards = new[]
        {
            new Reward { Name = "Kahve Çeki", Description = "Kampüs kafede geçerli 1 kahve.", CostCoins = 80, Category = RewardCategory.Voucher, ApproverRole = Role.HQ, Icon = "local_cafe", Stock = 200 },
            new Reward { Name = "Ekstra 15 Dk Mola Hakkı", Description = "SLA uygunluğuna göre Planlama onayıyla kullanılır.", CostCoins = 120, Category = RewardCategory.Operational, ApproverRole = Role.Planning, Icon = "timer", Stock = 50 },
            new Reward { Name = "Yemek Çeki (150 TL)", Description = "Anlaşmalı restoranlarda geçerli.", CostCoins = 200, Category = RewardCategory.Voucher, ApproverRole = Role.HQ, Icon = "restaurant", Stock = 100 },
            new Reward { Name = "Gelecek Hafta Vardiya Seçim Önceliği", Description = "Haftalık vardiya seçiminde ilk sırada tercih hakkı.", CostCoins = 300, Category = RewardCategory.Operational, ApproverRole = Role.Planning, Icon = "event_available", Stock = 10 },
            new Reward { Name = "Sürpriz Hediye Kutusu", Description = "Genel Merkez'den sürpriz hediye.", CostCoins = 500, Category = RewardCategory.Surprise, ApproverRole = Role.HQ, Icon = "featured_seasonal_and_gifts", Stock = 20 },
            new Reward { Name = "Yarım Gün Erken Çıkış", Description = "Düşük yoğunluklu bir günde, Planlama onayıyla.", CostCoins = 800, Category = RewardCategory.Operational, ApproverRole = Role.Planning, Icon = "directions_walk", Stock = 5 },
        };
        db.Rewards.AddRange(rewards);
        db.RewardRedemptions.Add(new RewardRedemption { UserId = agents[4].Id, RewardId = rewards[1].Id, CreatedAtUtc = now.AddHours(-3) });

        db.Notifications.AddRange(
            new Notification { UserId = elif.Id, Title = "Yeni koçluk notu", Body = "Mert Aydın CALL-90417 numaralı çağrını değerlendirdi.", Type = "coaching", Link = "/coaching", CreatedAtUtc = now.AddDays(-1) },
            new Notification { UserId = elif.Id, Title = "Ayşe Çelik sana kudos gönderdi! Hızır Gibi Yetişti", Body = "Kart bloke çağrısında sistemi hemen gösterdin…", Type = "kudos", Link = "/community", CreatedAtUtc = now.AddHours(-18) },
            new Notification { UserId = elif.Id, Title = "KRİTİK: Q4 Kredi Kartı Limit Artış Kampanyası", Body = "Okuyup \"Okudum & Anladım\" onayı vermen gerekiyor.", Type = "critical", Link = "/", CreatedAtUtc = now.AddHours(-5) });

        await db.SaveChangesAsync(ct);
    }
}
