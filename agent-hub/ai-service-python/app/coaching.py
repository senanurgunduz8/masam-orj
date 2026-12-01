"""Smart coaching: weakness detection, training recommendation and next-best-action generation.

Deliberately transparent, rule + scoring based so Quality teams can audit every recommendation.
The scoring functions are the seam where a trained model can be plugged in later.
"""

from statistics import mean

from .nlp import normalize
from .schemas import (
    EvaluationAnalysis,
    EvaluationAnalysisRequest,
    KpiPoint,
    NextBestAction,
    NextBestActionRequest,
    TrainingCandidate,
    WeakArea,
)

TARGET_SCORE = 75

LABELS: dict[str, str] = {
    "greeting_verification": "Karşılama & Doğrulama",
    "empathy": "Empati",
    "objection_handling": "İtiraz Karşılama",
    "cross_sell": "Çapraz Satış",
    "hold_management": "Bekletme Yönetimi",
    "compliance": "Mevzuat & KVKK",
    "resolution": "Çözüm Odaklılık",
}

# Free-text cues in the evaluator's "development areas" note → competency.
KEYWORDS: dict[str, tuple[str, ...]] = {
    "objection_handling": ("itiraz", "pes ", "ikna", "aidat"),
    "cross_sell": ("taksit", "satış", "satis", "teklif", "kampanya", "ürün öner"),
    "hold_management": ("beklet", "sessiz", "uzun süre"),
    "empathy": ("empati", "gergin", "sinirli", "kaba", "ton"),
    "greeting_verification": ("doğrula", "dogrula", "adres", "otp", "kimlik"),
    "compliance": ("kvkk", "veri", "mevzuat", "üçüncü kişi"),
    "resolution": ("tekrar ara", "çözüm", "cozum", "transfer", "yönlendir"),
}

ACTION_TIPS: dict[str, str] = {
    "greeting_verification": "Adresi müşteriye okumak yerine müşteriden söylemesini iste.",
    "empathy": "Gerilen anlarda önce duyguyu adlandır, sonra yol haritası ver.",
    "objection_handling": "İtirazda LAER uygula: dinle, kabul et, keşfet, yanıtla.",
    "cross_sell": "Asıl talep çözüldükten sonra tek cümlelik, ihtiyaca bağlı bir köprü teklifi yap.",
    "hold_management": "Bekletmeden önce izin al ve süre ver; 45 saniyede hatta dön.",
    "compliance": "Üçüncü kişilere bilgi verme; asgari veri ilkesini uygula.",
    "resolution": "Çağrı sonunda özetle ve bir sonraki soruyu öngör.",
}


def detect_weak_areas(scores: dict[str, int], notes: str = "") -> list[WeakArea]:
    text = normalize(notes)
    mentioned = {c for c, words in KEYWORDS.items() if any(w in text for w in words)}
    weak = []
    for key, score in scores.items():
        gap = TARGET_SCORE - score
        # A criterion just above target but explicitly called out in the notes still counts as weak.
        if gap > 0 or (key in mentioned and score < TARGET_SCORE + 10):
            weak.append(WeakArea(competency=key, score=score, gap=max(gap, 1)))
    return sorted(weak, key=lambda w: (-w.gap, w.score))


def rank_trainings(weak: list[WeakArea], catalog: list[TrainingCandidate], exclude: set, notes: str = "") -> list[TrainingCandidate]:
    text = normalize(notes)
    gap_by = {w.competency: w.gap for w in weak}
    scored: list[tuple[float, TrainingCandidate]] = []
    for t in catalog:
        if t.id in exclude or t.competency not in gap_by:
            continue
        score = gap_by[t.competency] * 2.0
        score += 5 if any(w in text for w in KEYWORDS.get(t.competency, ())) else 0
        score += max(0, 5 - t.duration_minutes)  # prefer bite-sized modules
        scored.append((score, t))
    scored.sort(key=lambda x: -x[0])
    picked, seen = [], set()
    for _, t in scored:
        if t.competency in seen:
            continue
        picked.append(t)
        seen.add(t.competency)
    return picked


def analyze_evaluation(req: EvaluationAnalysisRequest) -> EvaluationAnalysis:
    weak = detect_weak_areas(req.criteria_scores, req.development_areas)
    recs = rank_trainings(weak, req.catalog, set(req.exclude_training_ids), req.development_areas)[:2]

    if not weak:
        draft = f"{req.agent_name} tüm kriterlerde hedef seviyede. Güçlü yönleri takım içinde örnek çağrı olarak paylaşılabilir."
    else:
        first_name = req.agent_name.split()[0]
        parts = ", ".join(f"{LABELS.get(w.competency, w.competency)} ({w.score})" for w in weak[:2])
        tips = " ".join(ACTION_TIPS[w.competency] for w in weak[:2] if w.competency in ACTION_TIPS)
        modules = " ve ".join(f"'{t.title}' ({t.duration_minutes} dk)" for t in recs)
        draft = f"{first_name}, öncelikli gelişim alanların: {parts}. {tips}"
        if modules:
            draft += f" Önerilen mikro-eğitim: {modules}."
    return EvaluationAnalysis(weak_areas=weak, recommended_training_ids=[t.id for t in recs], draft_suggestion=draft)


def _avg(points: list[KpiPoint], attr: str) -> float:
    return mean(getattr(p, attr) for p in points) if points else 0.0


def next_best_actions(req: NextBestActionRequest) -> list[NextBestAction]:
    """Turns raw KPI trends into 1–3 concrete, rewarded actions (the 'beyond dashboard' principle)."""
    actions: list[tuple[int, NextBestAction]] = []
    history = sorted(req.kpi_history, key=lambda p: p.date)
    recent, prior = history[-3:], history[:-3]
    pending = list(req.pending_trainings)

    def training_for(*competencies: str) -> TrainingCandidate | None:
        for c in competencies:
            for t in pending:
                if t.competency == c:
                    return t
        return None

    def add(rank: int, title: str, body: str, priority: str, training: TrainingCandidate | None, xp: int = 10):
        if training is not None and training in pending:
            pending.remove(training)
        actions.append((rank, NextBestAction(
            title=title, body=body, priority=priority, xp=training.xp_reward if training else xp,
            action_type="training" if training else "tip", action_id=training.id if training else None)))

    # 1. AHT drift over the last 3 days
    if len(recent) == 3 and prior:
        delta = _avg(recent, "aht_seconds") - _avg(prior, "aht_seconds")
        rising = all(b.aht_seconds >= a.aht_seconds for a, b in zip(recent, recent[1:]))
        if delta > 20 or (rising and delta > 10):
            t = training_for("hold_management", "cross_sell", "resolution")
            hint = f" Şu {t.duration_minutes} dakikalık mikro-rehberi incele ve +{t.xp_reward} XP kazan." if t else " Bekletmeden önce süre vermeyi dene."
            add(0, "Görüşme süren uzuyor",
                f"Son 3 günde ortalama görüşme süren {delta:.0f} sn arttı ({_avg(recent, 'aht_seconds'):.0f} sn).{hint}",
                "high", t)

    # 2. FCR gap
    fcr_target = req.targets.get("fcr")
    if fcr_target and recent and _avg(recent, "fcr") < fcr_target:
        t = training_for("resolution", "objection_handling")
        add(1, "İlk temasta çözümü yükselt",
            f"FCR'ın %{_avg(recent, 'fcr'):.1f}, hedef %{fcr_target:.0f}. Kapanışta özet + teyit almak tekrar aramayı azaltır.",
            "medium", t, xp=15)

    # 3. Quality weak areas from the latest evaluation
    for w in req.weak_areas[:1]:
        t = training_for(w.competency)
        if t:
            add(2, f"{LABELS.get(w.competency, w.competency)} becerini güçlendir",
                f"Son kalite değerlendirmende bu kriter {w.score} puan. {ACTION_TIPS.get(w.competency, '')}", "medium", t)

    # 4. NPS gap
    nps_target = req.targets.get("nps")
    if nps_target and recent and _avg(recent, "nps") < nps_target - 5:
        add(3, "Müşteri deneyimine odaklan",
            f"NPS {_avg(recent, 'nps'):.0f} (hedef {nps_target:.0f}). Bugün her çağrıda bir empati cümlesi kullan.",
            "low", training_for("empathy"), xp=10)

    if not actions:
        add(9, "Harika gidiyorsun! 🎯", "Tüm göstergelerin hedefte. Bir takım arkadaşına kudos göndererek seriyi sürdür.", "low", None, xp=5)

    actions.sort(key=lambda a: a[0])
    return [a for _, a in actions[:3]]
