"""Plumora v11.1 Stage 4 RED/GREEN tests: Notification hygiene (#19) & Placement QuickCheck separation (#7)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from app.db.models import (
    DepthQuestionModel,
    SessionLocal,
    UserLearningPathModel,
    UserModel,
    UserNodeCompetencyModel,
    UserNotificationModel,
)
from app.main import app
from app.modules.assessment.services.notifications import (
    emit_milestone_notification_if_needed,
    emit_user_notification,
    list_user_notifications,
)


def _register_learner(client: TestClient, prefix: str) -> tuple[uuid.UUID, dict[str, str]]:
    uname = f"{prefix}_{uuid.uuid4().hex[:8]}"
    res = client.post(
        "/api/v1/auth/register",
        json={"username": uname, "display_name": "V11.1 Stage4 User", "password": "StrongPassword!123"},
    )
    assert res.status_code in (200, 201), res.text
    uid = uuid.UUID(str(res.json()["user"]["id"]))
    return uid, {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_v11_1_notification_hygiene_auto_resolve_snooze_and_domain_filter() -> None:
    """AC-V11.1-13 (#19): Milestones stay historical, completions resolve stale actions, shrinking reminders don't resurrect."""
    with TestClient(app) as client:
        uid, headers = _register_learner(client, "v11_1_notif")
        try:
            with SessionLocal() as db:
                user = db.get(UserModel, uid)
                assert user is not None
                db.add(
                    UserLearningPathModel(
                        user_id=uid,
                        domain_slug="frontend",
                        goal_blueprint_slug="frontend-engineer",
                        path_mode="focused_domain",
                        goal_type="full_domain",
                        target_concept_slugs_json=[],
                        status="active",
                    )
                )
                now = datetime.now(UTC)
                # Two Frontend nodes due for Ebbinghaus review, plus one snoozed node
                db.add_all([
                    UserNodeCompetencyModel(
                        user_id=uid,
                        concept_slug="fe-dom-events",
                        depth_level_norm=0.75,
                        peak_depth_level_norm=0.75,
                        highest_verified_tier=5,
                        placement_cleared=True,
                        playbook_completed_at=now - timedelta(days=20),
                        confidence=0.9,
                        stability_s=1.5,
                        last_practiced_at=now - timedelta(days=10),
                        code_practice_score=1.0,
                        effective_mastery=0.45,
                    ),
                    UserNodeCompetencyModel(
                        user_id=uid,
                        concept_slug="fe-js-async",
                        depth_level_norm=0.75,
                        peak_depth_level_norm=0.75,
                        highest_verified_tier=5,
                        placement_cleared=True,
                        playbook_completed_at=now - timedelta(days=20),
                        confidence=0.9,
                        stability_s=1.5,
                        last_practiced_at=now - timedelta(days=10),
                        code_practice_score=0.0,
                        effective_mastery=0.45,
                    ),
                    UserNodeCompetencyModel(
                        user_id=uid,
                        concept_slug="web-http",
                        depth_level_norm=0.75,
                        peak_depth_level_norm=0.75,
                        highest_verified_tier=5,
                        placement_cleared=True,
                        playbook_completed_at=now - timedelta(days=20),
                        confidence=0.9,
                        stability_s=1.5,
                        last_practiced_at=now - timedelta(days=10),
                        review_snoozed_until=now + timedelta(hours=12),
                        code_practice_score=1.0,
                        effective_mastery=0.45,
                    ),
                ])
                # Seed an active lab_unlock & remediation for fe-dom-events + an out-of-domain backend item
                emit_milestone_notification_if_needed(
                    db,
                    user_id=uid,
                    domain_slug="frontend",
                    concept_slug="fe-dom-events",
                    depth_before=0.5,
                    depth_after=0.75,
                    has_lab=True,
                    concept_title="DOM Events",
                )
                emit_user_notification(
                    db,
                    user_id=uid,
                    category="remediation",
                    severity="warning",
                    title="Cần củng cố: DOM Events",
                    body="Củng cố lại lỗi nền tảng.",
                    action_url="/domains/frontend/concepts/fe-dom-events/playbook",
                    dedupe_key="remediation:fe-dom-events",
                )
                emit_user_notification(
                    db,
                    user_id=uid,
                    category="lab_unlocked",
                    severity="info",
                    title="Lab Backend",
                    body="Ngoài domain mục tiêu hiện tại",
                    action_url="/domains/backend/concepts/db-relational/code-sandbox",
                    dedupe_key="lab_unlock:db-relational",
                )
                # Existing read Ebbinghaus notification with higher previous count ("3 ...")
                eb_row = emit_user_notification(
                    db,
                    user_id=uid,
                    category="spaced_review",
                    severity="warning",
                    title="3 chủ đề đến hạn củng cố trí nhớ",
                    body="Cũ",
                    action_url="/domains/frontend/concepts/fe-dom-events/depth-probe?mode=spaced_review",
                    dedupe_key="ebbinghaus_active",
                )
                assert eb_row is not None
                eb_row.is_read = True
                db.commit()

                # Complete Lab (depth_after=1.0) + Domain complete: should resolve lab_unlock + remediation
                # and emit mastery_100 + domain_complete already marked as read (historical).
                emit_milestone_notification_if_needed(
                    db,
                    user_id=uid,
                    domain_slug="frontend",
                    concept_slug="fe-dom-events",
                    depth_before=0.75,
                    depth_after=1.0,
                    has_lab=True,
                    concept_title="DOM Events",
                    domain_completed=True,
                )
                db.commit()

                payload = list_user_notifications(db, user)
                items = payload["notifications"]

                # Out-of-domain lab_unlock filtered out
                assert all(
                    not (it["category"] == "lab_unlocked" and "/domains/backend/" in (it["action_url"] or ""))
                    for it in items
                ), items

                # Historical mastery_100 and domain_complete don't inflate unread count
                mastery_rows = [it for it in items if "100%" in it["title"]]
                assert mastery_rows and all(it["is_read"] is True for it in mastery_rows), mastery_rows

                # Resolved lab_unlock & remediation are marked read
                resolved_fe = [
                    it
                    for it in items
                    if it["category"] in ("lab_unlocked", "remediation")
                    and "fe-dom-events" in (it["action_url"] or "")
                ]
                assert resolved_fe and all(it["is_read"] is True for it in resolved_fe), resolved_fe

                # Shrinking Ebbinghaus reminder (from 3 -> 2, with snoozed web-http excluded) keeps is_read=True!
                eb_items = [it for it in items if it["category"] == "spaced_review"]
                assert len(eb_items) == 1
                assert eb_items[0]["title"].startswith("2 "), eb_items[0]
                assert eb_items[0]["is_read"] is True, "Shrinking due count must NOT resurrect read reminder"
                assert payload["unread_count"] == 0, payload
        finally:
            _ = headers
            with SessionLocal() as db:
                db.query(UserNotificationModel).filter(UserNotificationModel.user_id == uid).delete()
                db.query(UserNodeCompetencyModel).filter(UserNodeCompetencyModel.user_id == uid).delete()
                db.query(UserLearningPathModel).filter(UserLearningPathModel.user_id == uid).delete()
                u = db.get(UserModel, uid)
                if u is not None:
                    db.delete(u)
                db.commit()


def test_v11_1_placement_does_not_stamp_explicit_playbook_completion() -> None:
    """AC-V11.1-05 (#7): Adaptive Placement sets placement_cleared without faking playbook_completed_at."""
    with TestClient(app) as client:
        uid, headers = _register_learner(client, "v11_1_plqc")
        try:
            start_res = client.post("/api/v2/domains/backend/placement/start", headers=headers)
            assert start_res.status_code == 201, start_res.text
            s_data = start_res.json()
            q = s_data["current_question"]
            assert q is not None

            with SessionLocal() as db:
                pq = db.get(DepthQuestionModel, uuid.UUID(str(q["question_id"])))
                assert pq is not None
                correct_key = pq.correct_option_key

            ans_res = client.post(
                f"/api/v2/domains/backend/placement/{s_data['session_id']}/answer",
                headers=headers,
                json={
                    "submission_id": str(uuid.uuid4()),
                    "question_id": q["question_id"],
                    "selected_option": correct_key,
                },
            )
            assert ans_res.status_code == 200, ans_res.text

            detail_res = client.get(
                f"/api/v2/domains/backend/concepts/{q['concept_slug']}",
                headers=headers,
            )
            assert detail_res.status_code == 200, detail_res.text
            node = detail_res.json()["node"]
            assert node["placement_cleared"] is True
            assert node["playbook_explicitly_completed"] is False
            checks = (node.get("diagram_dsl_json") or {}).get("micro_checks") or []
            if checks:
                assert "correct_index" not in checks[0]
                assert "explanation" not in checks[0]
        finally:
            with SessionLocal() as db:
                db.query(UserNodeCompetencyModel).filter(UserNodeCompetencyModel.user_id == uid).delete()
                u = db.get(UserModel, uid)
                if u is not None:
                    db.delete(u)
                db.commit()


def test_v11_1_legacy_milestone_notifications_auto_resolve_and_unread_parity() -> None:
    """Legacy unread milestone/mastery rows auto-resolve and unread_count stays bounded by unread items."""
    with TestClient(app) as client:
        uid, headers = _register_learner(client, "v11_1_legnot")
        try:
            with SessionLocal() as db:
                user = db.get(UserModel, uid)
                assert user is not None
                db.add_all([
                    UserNotificationModel(
                        id=uuid.uuid4(),
                        user_id=uid,
                        category="mastery_milestone",
                        severity="info",
                        dedupe_key="mastery_100:net-internet",
                        title="Cán mốc 100% Internet",
                        body="Đã hoàn tất chủ đề Internet",
                        action_url="/learn/domains/backend/concepts/net-internet/probe",
                        is_read=False,
                    ),
                    UserNotificationModel(
                        id=uuid.uuid4(),
                        user_id=uid,
                        category="mastery_milestone",
                        severity="info",
                        dedupe_key="domain_complete:backend",
                        title="Hoàn tất Backend",
                        body="Đã hoàn tất chuyên ngành Backend",
                        action_url="/learn/domains/backend/roadmap",
                        is_read=False,
                    ),
                    UserNotificationModel(
                        id=uuid.uuid4(),
                        user_id=uid,
                        category="ebbinghaus_review",
                        severity="warning",
                        dedupe_key="ebbinghaus_review:web-http",
                        title="Đến hạn ôn tập HTTP",
                        body="Cần ôn tập ngay",
                        action_url="/learn/domains/backend/concepts/web-http/probe",
                        is_read=False,
                    ),
                ])
                db.commit()

            res = client.get("/api/v2/notifications?limit=25", headers=headers)
            assert res.status_code == 200, res.text
            body = res.json()
            assert body["unread_count"] == 1
            unread_items = [n for n in body["notifications"] if not n["is_read"]]
            assert len(unread_items) == 1
            assert unread_items[0]["category"] == "ebbinghaus_review"
            assert unread_items[0]["title"] == "Đến hạn ôn tập HTTP"
            milestone_items = [n for n in body["notifications"] if n["category"] == "mastery_milestone"]
            assert len(milestone_items) == 2
            assert all(m["is_read"] is True for m in milestone_items)
        finally:
            with SessionLocal() as db:
                db.query(UserNotificationModel).filter(UserNotificationModel.user_id == uid).delete()
                u = db.get(UserModel, uid)
                if u is not None:
                    db.delete(u)
                db.commit()
