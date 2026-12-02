from uuid import uuid4

from fastapi.testclient import TestClient

from app.events import CompetencyStore
from app.main import app
from app.nlp import detect_pii, moderate, summarize

client = TestClient(app)


def catalog():
    return [
        {"id": str(uuid4()), "title": "LAER", "competency": "objection_handling", "duration_minutes": 3, "xp_reward": 50},
        {"id": str(uuid4()), "title": "Çapraz Satış", "competency": "cross_sell", "duration_minutes": 3, "xp_reward": 50},
        {"id": str(uuid4()), "title": "Empati", "competency": "empathy", "duration_minutes": 2, "xp_reward": 40},
    ]


def test_analyze_recommends_weakest_competencies():
    cat = catalog()
    res = client.post("/v1/coaching/analyze", json={
        "agent_name": "Elif Yılmaz",
        "criteria_scores": {"cross_sell": 58, "objection_handling": 66, "empathy": 90},
        "development_areas": "Taksit ihtiyacı kaçırıldı",
        "catalog": cat,
        "exclude_training_ids": [],
    })
    assert res.status_code == 200
    body = res.json()
    assert [w["competency"] for w in body["weak_areas"]] == ["cross_sell", "objection_handling"]
    assert body["recommended_training_ids"] == [cat[1]["id"], cat[0]["id"]]
    assert "Elif" in body["draft_suggestion"]


def test_analyze_respects_exclusions():
    cat = catalog()
    res = client.post("/v1/coaching/analyze", json={
        "agent_name": "Can", "criteria_scores": {"cross_sell": 50}, "catalog": cat, "exclude_training_ids": [cat[1]["id"]],
    }).json()
    assert res["recommended_training_ids"] == []


def test_next_best_actions_detects_aht_drift():
    hist = [{"date": f"2026-11-{d:02d}", "fcr": 86, "nps": 75, "aht_seconds": 240, "quality_score": 90} for d in range(10, 20)]
    hist += [{"date": f"2026-11-{d:02d}", "fcr": 86, "nps": 75, "aht_seconds": a, "quality_score": 90} for d, a in [(20, 270), (21, 285), (22, 300)]]
    training = {"id": str(uuid4()), "title": "Bekletme", "competency": "hold_management", "duration_minutes": 2, "xp_reward": 40}
    res = client.post("/v1/coaching/next-best-actions", json={
        "agent_name": "Elif", "kpi_history": hist, "targets": {"fcr": 85, "nps": 72, "aht": 260},
        "weak_areas": [], "pending_trainings": [training],
    }).json()
    assert res[0]["priority"] == "high"
    assert res[0]["action_id"] == training["id"]
    assert res[0]["xp"] == 40


def test_next_best_actions_positive_when_on_target():
    hist = [{"date": f"2026-11-{d:02d}", "fcr": 90, "nps": 80, "aht_seconds": 240, "quality_score": 95} for d in range(10, 20)]
    res = client.post("/v1/coaching/next-best-actions", json={"agent_name": "X", "kpi_history": hist, "targets": {"fcr": 85, "nps": 72}}).json()
    assert len(res) == 1 and res[0]["priority"] == "low"


def test_pii_blocked():
    assert detect_pii("kart 4111 1111 1111 1111 sorunlu") is not None   # Luhn-valid test card
    assert detect_pii("TCKN 10000000146") is not None                   # checksum-valid test TCKN
    assert detect_pii("IBAN TR33 0006 1005 1978 6457 8413 26") is not None
    assert detect_pii("Çağrı 12345 numaralı kayıt") is None
    assert moderate("Müşterinin kartı 4111111111111111").decision == "block"


def test_toxic_flagged_and_positive_allowed():
    assert moderate("Bu vardiya sistemi tam bir saçmalık").decision == "flag"
    ok = moderate("Teşekkürler, harika bir destekti 👏")
    assert ok.decision == "allow" and ok.sentiment > 0


def test_summarize_keeps_order():
    text = "Kart aidatı itirazı geldi. Hava güzeldi. Aidat itirazı LAER ile çözüldü. Müşteri memnun kaldı."
    assert summarize(text, 2).startswith("Kart aidatı")


def test_competency_store_smoothing():
    s = CompetencyStore()
    s.apply("CoachingEvaluated", {"agentId": "a", "criteriaScores": {"empathy": 60}})
    s.apply("CoachingEvaluated", {"agentId": "a", "criteriaScores": {"empathy": 80}})
    assert s.profile("a")["scores"]["empathy"] == 68.0
    s.apply("TrainingCompleted", {"userId": "a", "competency": "empathy", "quizScore": 100})
    assert s.profile("a")["scores"]["empathy"] == 73.0


def test_assistant_masks_pii():
    from app.assistant import mask_pii
    out = mask_pii("TCKN 12345678901, kart 4543 1234 5678 9012, tel 0532 123 45 67, a@b.com")
    assert "12345678901" not in out and "4543" not in out and "0532" not in out and "a@b.com" not in out


def test_assistant_system_prompt_pins_role():
    from app.assistant import AssistantContext, system_prompt
    p = system_prompt(AssistantContext(role="Agent", role_label="MT", user_name="Elif", today="2026-12-02", scope="yalnızca kendi verileri"))
    assert "DEĞİŞMEZ" in p and "yalnızca kendi verileri" in p
