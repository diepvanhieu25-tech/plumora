"""Tests for WP-07 Lab submission history persistence & read-only restoration."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient

from app.db.models import CodeChallengeModel, SessionLocal, UserNodeCompetencyModel
from app.main import app
from app.modules.auth.models import UserModel
from app.modules.auth.security import create_access_token, hash_password
from app.modules.content.seed_v2_loader import seed_phase3_v2_data


def _auth_headers(user: UserModel) -> dict[str, str]:
    tok = create_access_token(user.id, user.username, role=user.role)
    return {"Authorization": f"Bearer {tok}"}


def test_lab_history_persists_all_attempts_and_isolates_by_user() -> None:
    suffix = uuid.uuid4().hex[:8]
    with SessionLocal() as db:
        seed_phase3_v2_data(db)
        ch = (
            db.query(CodeChallengeModel)
            .filter(
                CodeChallengeModel.concept_slug == "net-internet",
                CodeChallengeModel.is_active.is_(True),
            )
            .first()
        )
        assert ch is not None
        ch_id = str(ch.id)
        ch_lang = ch.language
        passing_code = ch.solution_code
        assert passing_code

        learner1 = UserModel(
            id=uuid.uuid4(),
            username=f"lab_hist_1_{suffix}",
            display_name="Lab Hist 1",
            password_hash=hash_password("StrongPass!2026"),
            role="learner",
            email_verified=True,
        )
        learner2 = UserModel(
            id=uuid.uuid4(),
            username=f"lab_hist_2_{suffix}",
            display_name="Lab Hist 2",
            password_hash=hash_password("StrongPass!2026"),
            role="learner",
            email_verified=True,
        )
        db.add_all([learner1, learner2])
        db.add(
            UserNodeCompetencyModel(
                user_id=learner1.id,
                concept_slug="net-internet",
                depth_level_norm=0.75,
                peak_depth_level_norm=0.75,
                highest_verified_tier=5,
                depth_label="Hiểu bản chất",
                confidence=0.85,
                stability_s=3.0,
            )
        )
        db.commit()
        headers1 = _auth_headers(learner1)
        headers2 = _auth_headers(learner2)

    client = TestClient(app)

    wrong_code = "def parse_url(url):\n    return {'scheme': 'bad', 'host': 'bad'}\n"
    r_fail = client.post(
        "/api/v2/concepts/net-internet/code-sandbox/submit",
        headers=headers1,
        json={
            "submission_id": str(uuid.uuid4()),
            "challenge_id": ch_id,
            "language": ch_lang,
            "source_code": wrong_code,
            "latency_ms": 1500,
        },
    )
    assert r_fail.status_code == 200, r_fail.text
    assert r_fail.json()["code_score"] < 1.0

    r_pass = client.post(
        "/api/v2/concepts/net-internet/code-sandbox/submit",
        headers=headers1,
        json={
            "submission_id": str(uuid.uuid4()),
            "challenge_id": ch_id,
            "language": ch_lang,
            "source_code": passing_code,
            "latency_ms": 2200,
        },
    )
    assert r_pass.status_code == 200, r_pass.text
    assert r_pass.json()["code_score"] >= 1.0

    r_hist = client.get(
        "/api/v2/concepts/net-internet/lab-history",
        headers=headers1,
    )
    assert r_hist.status_code == 200, r_hist.text
    items = r_hist.json()["attempts"]
    assert len(items) == 2
    passed_flags = [it["passed"] for it in items]
    assert True in passed_flags and False in passed_flags
    assert any(it.get("submitted_code") == wrong_code for it in items)
    assert any(it.get("submitted_code") == passing_code for it in items)

    r_ch = client.get(
        "/api/v2/concepts/net-internet/code-challenge",
        headers=headers1,
    )
    assert r_ch.status_code == 200, r_ch.text
    ch_json = r_ch.json()
    assert ch_json["already_passed"] is True
    assert ch_json["last_passed_code"] == passing_code
    assert ch_json["last_passed_result"] is not None
    assert ch_json["last_passed_result"]["passed_tests"] == ch_json["last_passed_result"]["total_tests"]

    r_other = client.get(
        "/api/v2/concepts/net-internet/lab-history",
        headers=headers2,
    )
    assert r_other.status_code == 200
    assert r_other.json()["attempts"] == []
