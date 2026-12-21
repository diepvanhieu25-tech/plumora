"""Plumora v11.4 (D-77) WP-11 & WP-12 tests: Missing CMS CRUD endpoints, locks, and Admin create staff."""

from __future__ import annotations

import os
import time
import uuid

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db.models import (
    CodeChallengeModel,
    DepthQuestionModel,
    DomainConceptMapModel,
    GradingRubricModel,
    SessionLocal,
    UserLearningPathModel,
)
from app.main import app


def _login(client: TestClient, username: str, portal: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/login",
        json={
            "username": username,
            "password": os.environ.get("PLUMORA_DEV_PW", "PlumoraDemo#2026"),
            "portal": portal,
        },
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_v11_4_domain_update_delete_draft_and_published_lock() -> None:
    """WP-11: Expert can update domain metadata & delete draft domain; deleting published domain returns 409."""
    slug = f"qa-draft-dom-{int(time.time())}"
    with TestClient(app) as client:
        hdrs = _login(client, "expert", "expert")

        create_res = client.post(
            "/api/v2/expert/domains",
            headers=hdrs,
            json={"slug": slug, "title": "QA Draft Domain", "description": "Initial"},
        )
        assert create_res.status_code == 201, create_res.text

        patch_res = client.patch(
            f"/api/v2/expert/domains/{slug}",
            headers=hdrs,
            json={"title": "QA Draft Updated", "description": "Updated metadata"},
        )
        assert patch_res.status_code == 200, patch_res.text
        assert patch_res.json()["title"] == "QA Draft Updated"

        # Published domain cannot be deleted
        locked_res = client.delete("/api/v2/expert/domains/backend", headers=hdrs)
        assert locked_res.status_code == 409, locked_res.text
        assert locked_res.json()["detail"]["error_code"] == "PUBLISHED_DOMAIN_LOCKED"

        # Draft domain deletes cleanly
        del_res = client.delete(f"/api/v2/expert/domains/{slug}", headers=hdrs)
        assert del_res.status_code == 200, del_res.text
        assert del_res.json() == {"deleted": True, "slug": slug}


def test_v11_4_blueprint_delete_and_lab_archive_guards() -> None:
    """WP-11: Delete Goal Blueprint works; archiving the last active lab on a published concept returns 409."""
    bp_slug = f"qa-bp-{int(time.time())}"
    draft_dom = f"qa-lab-dom-{int(time.time())}"
    draft_concept = f"qa-lab-concept-{int(time.time())}"

    with TestClient(app) as client:
        hdrs = _login(client, "expert", "expert")

        # 1. Blueprint create + delete
        bp_res = client.post(
            "/api/v2/expert/goal-blueprints",
            headers=hdrs,
            json={
                "slug": bp_slug,
                "title": "QA Temp Blueprint",
                "description": "Temp",
                "target_role": "Backend Engineer",
                "primary_domain_slug": "backend",
                "path_mode": "focused_domain",
                "goal_nodes": ["net-internet"],
                "default_weekly_minutes": 180,
                "is_published": False,
            },
        )
        assert bp_res.status_code == 201, bp_res.text
        del_bp = client.delete(f"/api/v2/expert/goal-blueprints/{bp_slug}", headers=hdrs)
        assert del_bp.status_code == 200, del_bp.text
        assert del_bp.json()["deleted"] is True

        # 2. Last active lab on published concept returns 409
        with SessionLocal() as db:
            pub_lab = db.scalars(
                select(CodeChallengeModel).where(
                    CodeChallengeModel.concept_slug == "net-internet",
                    CodeChallengeModel.is_active.is_(True),
                )
            ).first()
            assert pub_lab is not None
            pub_lab_id = pub_lab.id

        lock_res = client.delete(
            f"/api/v2/expert/concepts/net-internet/code-challenges/{pub_lab_id}",
            headers=hdrs,
        )
        assert lock_res.status_code == 409, lock_res.text
        assert lock_res.json()["detail"]["error_code"] == "LAST_ACTIVE_LAB_LOCKED"

        # 3. Draft concept lab can be created & archived cleanly, then draft domain deleted
        assert (
            client.post(
                "/api/v2/expert/domains",
                headers=hdrs,
                json={"slug": draft_dom, "title": "Draft Lab Domain"},
            ).status_code
            == 201
        )
        assert (
            client.put(
                f"/api/v2/expert/domains/{draft_dom}/graph",
                headers=hdrs,
                json={
                    "nodes": [
                        {
                            "slug": draft_concept,
                            "title": "Draft Lab Concept",
                            "tier": 1,
                            "is_shared": False,
                            "lesson_markdown": "## Test\n\nContent for draft concept lab archive test.",
                        }
                    ],
                    "edges": [],
                    "allow_clear_edges": True,
                },
            ).status_code
            == 200
        )
        lab_res = client.post(
            f"/api/v2/expert/concepts/{draft_concept}/code-challenges",
            headers=hdrs,
            json={
                "title": "Draft Archivable Lab",
                "language": "python",
                "lab_type": "code_fix",
                "prompt": "Fix double function to return x * 2.",
                "buggy_starter_code": "def double(x):\n    return x\n",
                "solution_code": "def double(x):\n    return x * 2\n",
                "test_cases": [{"name": "t1", "call": "double(4)", "expected": 8, "is_hidden": False}],
            },
        )
        assert lab_res.status_code == 201, lab_res.text
        lab_id = lab_res.json()["item_id"]

        arch_res = client.delete(
            f"/api/v2/expert/concepts/{draft_concept}/code-challenges/{lab_id}",
            headers=hdrs,
        )
        assert arch_res.status_code == 200, arch_res.text
        assert arch_res.json()["archived"] is True

        assert client.delete(f"/api/v2/expert/domains/{draft_dom}", headers=hdrs).status_code == 200


def test_v11_4_admin_create_staff_user_and_cleanup() -> None:
    """WP-11: Admin can create expert staff user, duplicate fails with 409, role=learner fails 422, new user logs in."""
    suffix = uuid.uuid4().hex[:8]
    staff_username = f"qa_staff_{suffix}"
    staff_pw = "StaffPass!2026"
    created_id: str | None = None

    with TestClient(app) as client:
        hdrs = _login(client, "admin", "admin")
        try:
            # Reject invalid role='learner'
            bad_res = client.post(
                "/api/v2/admin/users",
                headers=hdrs,
                json={
                    "username": f"{staff_username}_bad",
                    "display_name": "Bad Role",
                    "password": staff_pw,
                    "role": "learner",
                },
            )
            assert bad_res.status_code == 422, bad_res.text

            # Create expert user
            create_res = client.post(
                "/api/v2/admin/users",
                headers=hdrs,
                json={
                    "username": staff_username,
                    "display_name": "QA Expert Staff",
                    "email": f"{staff_username}@example.com",
                    "password": staff_pw,
                    "role": "expert",
                    "cohort_type": "qa_internal",
                },
            )
            assert create_res.status_code == 201, create_res.text
            user_obj = create_res.json()["user"]
            created_id = user_obj["id"]
            assert user_obj["role"] == "expert"
            assert user_obj["cohort_type"] == "qa_internal"
            assert user_obj["email_verified"] is True

            # Duplicate username returns 409
            dup_res = client.post(
                "/api/v2/admin/users",
                headers=hdrs,
                json={
                    "username": staff_username,
                    "display_name": "Duplicate",
                    "password": staff_pw,
                    "role": "expert",
                },
            )
            assert dup_res.status_code == 409, dup_res.text

            # Created staff can log in on expert portal
            login_res = client.post(
                "/api/v1/auth/login",
                json={"username": staff_username, "password": staff_pw, "portal": "expert"},
            )
            assert login_res.status_code == 200, login_res.text
        finally:
            if created_id:
                client.delete(f"/api/v2/admin/users/{created_id}", headers=hdrs)


def test_v11_4_gate3_regression_guards_and_orphan_cleanup() -> None:
    """Gate 3 regression: blueprint delete locks, question routine edit, draft domain orphan cleanup, blank title 422, dangling edge 422."""
    suffix = uuid.uuid4().hex[:8]
    draft_dom = f"qa-orph-{suffix}"
    draft_concept = f"qa-orph-c-{suffix}"
    bp_pub = f"qa-bp-pub-{suffix}"
    bp_used = f"qa-bp-used-{suffix}"

    with TestClient(app) as client:
        expert_hdrs = _login(client, "expert", "expert")
        admin_hdrs = _login(client, "admin", "admin")

        # 1. Whitespace-only domain title rejected (G3-07)
        ws_create = client.post(
            "/api/v2/expert/domains",
            headers=admin_hdrs,
            json={"slug": f"qa-ws-{suffix}", "title": "   ", "description": "bad"},
        )
        assert ws_create.status_code == 422, ws_create.text

        # 2. Dangling edge slug rejected (G3-09)
        assert (
            client.post(
                "/api/v2/expert/domains",
                headers=admin_hdrs,
                json={"slug": draft_dom, "title": "QA Orphan Domain"},
            ).status_code
            == 201
        )
        ws_patch = client.patch(
            f"/api/v2/expert/domains/{draft_dom}",
            headers=admin_hdrs,
            json={"title": "   ", "description": "bad"},
        )
        assert ws_patch.status_code == 422, ws_patch.text

        dangling_res = client.put(
            f"/api/v2/expert/domains/{draft_dom}/graph",
            headers=admin_hdrs,
            json={
                "nodes": [
                    {
                        "slug": draft_concept,
                        "title": "Orphan Concept",
                        "tier": 1,
                        "is_shared": False,
                        "lesson_markdown": "## Orphan\n\nContent for orphan cleanup test.",
                    }
                ],
                "edges": [{"concept_slug": draft_concept, "prereq_slug": "non-existent-slug"}],
            },
        )
        assert dangling_res.status_code == 422, dangling_res.text
        assert dangling_res.json()["detail"]["error_code"] == "INVALID_GRAPH_EDGE"

        # 3. Draft domain with draft-only concept (question+rubric+lab) + shared concept ('net-internet')
        assert (
            client.put(
                f"/api/v2/expert/domains/{draft_dom}/graph",
                headers=admin_hdrs,
                json={
                    "nodes": [
                        {
                            "slug": draft_concept,
                            "title": "Orphan Concept",
                            "tier": 1,
                            "is_shared": False,
                            "lesson_markdown": "## Orphan\n\nContent for orphan cleanup test.",
                        },
                        {
                            "slug": "net-internet",
                            "title": "Internet",
                            "tier": 1,
                            "is_shared": True,
                        },
                    ],
                    "edges": [],
                    "allow_clear_edges": True,
                },
            ).status_code
            == 200
        )
        q_res = client.post(
            f"/api/v2/expert/concepts/{draft_concept}/questions",
            headers=expert_hdrs,
            json={
                "depth_tier": 3,
                "task_type": "troubleshooting",
                "prompt": "Explain orphan cleanup?",
                "rubric": {
                    "criteria": [{"name": "Core", "weight": 1.0, "required_keywords": ["orphan"]}],
                    "reference_explanation": "Delete unreferenced concept rows.",
                },
            },
        )
        assert q_res.status_code == 201, q_res.text
        orphan_q_id = uuid.UUID(q_res.json()["item_id"])

        lab_res = client.post(
            f"/api/v2/expert/concepts/{draft_concept}/code-challenges",
            headers=expert_hdrs,
            json={
                "title": "Orphan Lab",
                "language": "python",
                "lab_type": "code_fix",
                "prompt": "Return x + 1.",
                "buggy_starter_code": "def inc(x):\n    return x\n",
                "solution_code": "def inc(x):\n    return x + 1\n",
                "test_cases": [{"name": "t1", "call": "inc(1)", "expected": 2, "is_hidden": False}],
            },
        )
        assert lab_res.status_code == 201, lab_res.text

        # Admin updates & deletes draft domain -> orphan content cleaned, shared concept intact
        assert (
            client.patch(
                f"/api/v2/expert/domains/{draft_dom}",
                headers=admin_hdrs,
                json={"title": "QA Orphan Renamed", "description": "Admin edit"},
            ).status_code
            == 200
        )
        assert client.delete(f"/api/v2/expert/domains/{draft_dom}", headers=admin_hdrs).status_code == 200

        with SessionLocal() as db:
            assert db.get(DepthQuestionModel, orphan_q_id) is None
            assert (
                db.scalars(
                    select(GradingRubricModel).where(GradingRubricModel.question_id == orphan_q_id)
                ).first()
                is None
            )
            assert (
                db.scalars(
                    select(CodeChallengeModel).where(CodeChallengeModel.concept_slug == draft_concept)
                ).first()
                is None
            )
            assert (
                db.scalars(
                    select(DepthQuestionModel).where(DepthQuestionModel.concept_slug == "net-internet")
                ).first()
                is not None
            )

        # 4. Routine edit of sole active question on a published concept succeeds; deactivate/move blocked (G3-01)
        sole_dom = f"qa-sole-{suffix}"
        sole_concept = f"qa-sole-c-{suffix}"
        assert (
            client.post(
                "/api/v2/expert/domains",
                headers=admin_hdrs,
                json={"slug": sole_dom, "title": "QA Sole Q Domain"},
            ).status_code
            == 201
        )
        assert (
            client.put(
                f"/api/v2/expert/domains/{sole_dom}/graph",
                headers=admin_hdrs,
                json={
                    "nodes": [
                        {
                            "slug": sole_concept,
                            "title": "Sole Q Concept",
                            "tier": 1,
                            "is_shared": False,
                            "lesson_markdown": "## Sole\n\nContent for sole question edit guard test.",
                        }
                    ],
                    "edges": [],
                    "allow_clear_edges": True,
                },
            ).status_code
            == 200
        )
        sole_q_res = client.post(
            f"/api/v2/expert/concepts/{sole_concept}/questions",
            headers=expert_hdrs,
            json={
                "depth_tier": 3,
                "task_type": "troubleshooting",
                "prompt": "Initial sole question prompt?",
                "rubric": {
                    "criteria": [{"name": "Core", "weight": 1.0, "required_keywords": ["sole"]}],
                    "reference_explanation": "Reference answer for sole question.",
                },
            },
        )
        assert sole_q_res.status_code == 201, sole_q_res.text
        sole_q_id = sole_q_res.json()["item_id"]
        with SessionLocal() as db:
            row_c = db.get(DomainConceptMapModel, (sole_dom, sole_concept))
            assert row_c is not None
            row_c.lifecycle_status = "published"
            db.commit()
        try:
            sole_payload = {
                "depth_tier": 3,
                "task_type": "troubleshooting",
                "prompt": "Edited sole question prompt?",
                "rubric": {
                    "criteria": [{"name": "Core", "weight": 1.0, "required_keywords": ["sole"]}],
                    "reference_explanation": "Updated reference answer.",
                },
                "is_active": True,
            }
            ok_edit = client.put(
                f"/api/v2/expert/questions/{sole_q_id}", headers=expert_hdrs, json=sole_payload
            )
            assert ok_edit.status_code == 200, ok_edit.text
            deact_edit = client.put(
                f"/api/v2/expert/questions/{sole_q_id}",
                headers=expert_hdrs,
                json={**sole_payload, "is_active": False},
            )
            assert deact_edit.status_code == 409, deact_edit.text
            assert deact_edit.json()["detail"]["error_code"] == "LAST_PUBLISHED_QUESTION_BLOCKED"
            move_edit = client.put(
                f"/api/v2/expert/questions/{sole_q_id}",
                headers=expert_hdrs,
                json={**sole_payload, "depth_tier": 4},
            )
            assert move_edit.status_code == 409, move_edit.text
            assert move_edit.json()["detail"]["error_code"] == "LAST_PUBLISHED_QUESTION_BLOCKED"
        finally:
            with SessionLocal() as db:
                row_c = db.get(DomainConceptMapModel, (sole_dom, sole_concept))
                if row_c is not None:
                    row_c.lifecycle_status = "draft"
                    db.commit()
            client.delete(f"/api/v2/expert/domains/{sole_dom}", headers=admin_hdrs)

        # 5. Goal Blueprint delete guards: published -> 409, learner-referenced -> 409 (Fix 1)
        assert (
            client.post(
                "/api/v2/expert/goal-blueprints",
                headers=expert_hdrs,
                json={
                    "slug": bp_pub,
                    "title": "QA Published BP",
                    "description": "Temp",
                    "target_role": "Backend",
                    "primary_domain_slug": "backend",
                    "path_mode": "focused_domain",
                    "goal_nodes": ["net-internet"],
                    "default_weekly_minutes": 180,
                    "is_published": True,
                },
            ).status_code
            == 201
        )
        pub_del = client.delete(f"/api/v2/expert/goal-blueprints/{bp_pub}", headers=expert_hdrs)
        assert pub_del.status_code == 409, pub_del.text
        assert pub_del.json()["detail"]["error_code"] == "PUBLISHED_BLUEPRINT_LOCKED"
        assert (
            client.put(
                f"/api/v2/expert/goal-blueprints/{bp_pub}",
                headers=expert_hdrs,
                json={
                    "slug": bp_pub,
                    "title": "QA Published BP",
                    "description": "Temp",
                    "target_role": "Backend",
                    "primary_domain_slug": "backend",
                    "path_mode": "focused_domain",
                    "goal_nodes": ["net-internet"],
                    "default_weekly_minutes": 180,
                    "is_published": False,
                },
            ).status_code
            == 200
        )
        assert client.delete(f"/api/v2/expert/goal-blueprints/{bp_pub}", headers=expert_hdrs).status_code == 200

        # Draft blueprint referenced by a learner path returns 409 BLUEPRINT_IN_USE_BY_LEARNERS
        assert (
            client.post(
                "/api/v2/expert/goal-blueprints",
                headers=expert_hdrs,
                json={
                    "slug": bp_used,
                    "title": "QA Referenced BP",
                    "description": "Temp",
                    "target_role": "Backend",
                    "primary_domain_slug": "backend",
                    "path_mode": "focused_domain",
                    "goal_nodes": ["net-internet"],
                    "default_weekly_minutes": 180,
                    "is_published": False,
                },
            ).status_code
            == 201
        )
        fake_user_id = uuid.uuid4()
        path_id = uuid.uuid4()
        with SessionLocal() as db:
            db.add(
                UserLearningPathModel(
                    id=path_id,
                    user_id=fake_user_id,
                    domain_slug="backend",
                    goal_blueprint_slug=bp_used,
                    goal_type="target_concept",
                    target_concept_slugs_json=["net-internet"],
                    weekly_minutes=180,
                    active_graph_version=1,
                    status="active",
                )
            )
            db.commit()
        try:
            used_del = client.delete(f"/api/v2/expert/goal-blueprints/{bp_used}", headers=expert_hdrs)
            assert used_del.status_code == 409, used_del.text
            assert used_del.json()["detail"]["error_code"] == "BLUEPRINT_IN_USE_BY_LEARNERS"
        finally:
            with SessionLocal() as db:
                row = db.get(UserLearningPathModel, path_id)
                if row is not None:
                    db.delete(row)
                    db.commit()
        assert client.delete(f"/api/v2/expert/goal-blueprints/{bp_used}", headers=expert_hdrs).status_code == 200
