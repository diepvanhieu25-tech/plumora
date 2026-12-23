"""WP-01 (AC-V11.4-01) TDD tests: DAG archived/edges guards, Learner draft isolation & CMS checks."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient

from app.db.models import (
    CodeChallengeModel,
    DepthQuestionModel,
    DomainModel,
    GradingRubricModel,
    SessionLocal,
)
from app.main import app
from app.modules.content.repository import ContentRepository


def _login(client: TestClient, username: str, password: str, portal: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/login",
        json={"username": username, "password": password, "portal": portal},
    )
    assert res.status_code == 200, f"Login failed for {username}: {res.text}"
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _register_learner(client: TestClient) -> dict[str, str]:
    uname = f"wp01_lrn_{uuid.uuid4().hex[:8]}"
    res = client.post(
        "/api/v1/auth/register",
        json={"username": uname, "display_name": "WP01 Learner", "password": "StrongPassword!123"},
    )
    assert res.status_code in (200, 201), res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _seed_ready_node(client: TestClient, headers: dict[str, str], slug: str, c_slug: str) -> None:
    dsl = {
        "title": "Sample Diagram",
        "nodes": [{"id": "n1", "label": "A", "role": "client"}, {"id": "n2", "label": "B", "role": "service"}],
        "edges": [{"from": "n1", "to": "n2", "label": "call"}],
        "steps": [{"step": 1, "active_nodes": ["n1", "n2"], "caption": "Step 1"}],
    }
    assert client.patch(
        f"/api/v2/expert/concepts/{c_slug}/diagram",
        headers=headers,
        json={"diagram_dsl_json": dsl},
    ).status_code == 200
    for tier in range(1, 6):
        if tier <= 2:
            q_payload = {
                "depth_tier": tier,
                "task_type": "mcq",
                "prompt": f"Tier {tier} question prompt for {c_slug}?",
                "options": {"A": "Opt A", "B": "Opt B", "C": "Opt C", "D": "Opt D"},
                "correct_option_key": "A",
            }
        else:
            q_payload = {
                "depth_tier": tier,
                "task_type": "troubleshooting" if tier == 3 else "teach_back",
                "prompt": f"Tier {tier} open prompt for {c_slug}?",
                "rubric": {
                    "criteria": [
                        {"name": "Root mechanism", "weight": 1.0, "required_keywords": ["queue", "timeout"]}
                    ],
                    "reference_explanation": "Explain queue pressure and bounded timeout clearly.",
                },
            }
        assert client.post(
            f"/api/v2/expert/concepts/{c_slug}/questions",
            headers=headers,
            json=q_payload,
        ).status_code == 201
    assert client.post(
        f"/api/v2/expert/concepts/{c_slug}/code-challenges",
        headers=headers,
        json={
            "title": f"Lab {c_slug}",
            "language": "python",
            "lab_type": "code_fix",
            "prompt": "Fix function f(x) to return x + 1 cleanly.",
            "buggy_starter_code": "def f(x):\n    return x\n",
            "solution_code": "def f(x):\n    return x + 1\n",
            "test_cases": [{"name": "basic", "call": "f(2)", "expected": 3, "is_hidden": False}],
        },
    ).status_code == 201


def _cleanup_domain(slug: str, c_slugs: list[str]) -> None:
    with SessionLocal() as db:
        q_ids = list(
            db.query(DepthQuestionModel.id).filter(DepthQuestionModel.concept_slug.in_(c_slugs)).all()
        )
        if q_ids:
            db.query(GradingRubricModel).filter(
                GradingRubricModel.question_id.in_([x[0] for x in q_ids])
            ).delete(synchronize_session=False)
        db.query(DepthQuestionModel).filter(DepthQuestionModel.concept_slug.in_(c_slugs)).delete(
            synchronize_session=False
        )
        db.query(CodeChallengeModel).filter(CodeChallengeModel.concept_slug.in_(c_slugs)).delete(
            synchronize_session=False
        )
        dom = db.get(DomainModel, slug)
        if dom is not None:
            db.delete(dom)
        db.commit()


def test_wp01_archived_node_excluded_from_get_graph_and_put_graph_succeeds() -> None:
    """After deprecate (archived), GET /graph separates archived_nodes & PUT /graph does NOT 500."""
    slug = f"wp01_arch_{uuid.uuid4().hex[:6]}"
    c_old = f"{slug}-old"
    c_keep = f"{slug}-keep"
    c_new = f"{slug}-new"
    try:
        with TestClient(app) as client:
            headers = _login(client, "expert", "PlumoraDemo#2026", "expert")
            assert client.post(
                "/api/v2/expert/domains",
                headers=headers,
                json={"slug": slug, "title": "Archive Test", "description": "Test"},
            ).status_code == 201

            long_md = (
                "## 1. Overview\n" + ("Detailed systems content for engineering readiness and safety. " * 3)
                + "\n\n## 2. Mechanics\n" + ("Internal data flows, invariants, and failure boundaries. " * 3)
                + "\n\n## 3. Tradeoffs\n" + ("Production tradeoffs across latency, durability, and complexity. " * 3)
            )
            assert client.put(
                f"/api/v2/expert/domains/{slug}/graph",
                headers=headers,
                json={
                    "nodes": [
                        {"slug": c_old, "title": "Old Node", "tier": 1, "is_shared": False, "lesson_markdown": long_md},
                        {"slug": c_keep, "title": "Keep Node", "tier": 2, "is_shared": False, "lesson_markdown": long_md},
                    ],
                    "edges": [{"concept_slug": c_keep, "prereq_slug": c_old}],
                },
            ).status_code == 200
            _seed_ready_node(client, headers, slug, c_old)
            _seed_ready_node(client, headers, slug, c_keep)
            assert client.patch(f"/api/v2/expert/domains/{slug}/concepts/{c_old}/publish", headers=headers).status_code == 200
            assert client.patch(f"/api/v2/expert/domains/{slug}/concepts/{c_keep}/publish", headers=headers).status_code == 200
            assert client.patch(f"/api/v2/expert/domains/{slug}/publish", headers=headers).status_code == 200

            dep_res = client.post(
                f"/api/v2/expert/domains/{slug}/concepts/{c_old}/deprecate",
                headers=headers,
                json={"rewire_edges": {c_keep: []}, "reason": "Retire legacy concept"},
            )
            assert dep_res.status_code == 200, dep_res.text

            g_res = client.get(f"/api/v2/expert/domains/{slug}/graph", headers=headers)
            assert g_res.status_code == 200
            g_body = g_res.json()
            assert {n["slug"] for n in g_body["nodes"]} == {c_keep}
            assert any(n["slug"] == c_old for n in g_body.get("archived_nodes", []))

            # Re-submitting active graph + new node succeeds (no HTTP 500 PK collision)
            put_ok = client.put(
                f"/api/v2/expert/domains/{slug}/graph",
                headers=headers,
                json={
                    "nodes": [
                        {"slug": c_keep, "title": "Keep Node", "tier": 1, "is_shared": False},
                        {"slug": c_new, "title": "New Node", "tier": 2, "is_shared": False, "lesson_markdown": long_md},
                    ],
                    "edges": [{"concept_slug": c_new, "prereq_slug": c_keep}],
                },
            )
            assert put_ok.status_code == 200, put_ok.text

            # Explicitly trying to reuse archived slug returns 409 ARCHIVED_CONCEPT_IMMUTABLE
            put_conflict = client.put(
                f"/api/v2/expert/domains/{slug}/graph",
                headers=headers,
                json={
                    "nodes": [
                        {"slug": c_old, "title": "Old Node Revived", "tier": 1, "is_shared": False},
                        {"slug": c_keep, "title": "Keep Node", "tier": 1, "is_shared": False},
                    ],
                    "edges": [],
                },
            )
            assert put_conflict.status_code == 409
            assert put_conflict.json()["detail"]["error_code"] == "ARCHIVED_CONCEPT_IMMUTABLE"
    finally:
        _cleanup_domain(slug, [c_old, c_keep, c_new])


def test_wp01_put_graph_requires_edges_and_blocks_silent_edge_wipe() -> None:
    """Omitting edges returns 422; clearing all edges on a published domain requires allow_clear_edges."""
    slug = f"wp01_wipe_{uuid.uuid4().hex[:6]}"
    c1 = f"{slug}-c1"
    c2 = f"{slug}-c2"
    try:
        with TestClient(app) as client:
            headers = _login(client, "expert", "PlumoraDemo#2026", "expert")
            assert client.post(
                "/api/v2/expert/domains",
                headers=headers,
                json={"slug": slug, "title": "Wipe Guard Domain", "description": "Test"},
            ).status_code == 201
            long_md = (
                "## 1. Overview\n" + ("Detailed systems content for engineering readiness and safety. " * 3)
                + "\n\n## 2. Mechanics\n" + ("Internal data flows, invariants, and failure boundaries. " * 3)
                + "\n\n## 3. Tradeoffs\n" + ("Production tradeoffs across latency, durability, and complexity. " * 3)
            )
            nodes_payload = [
                {"slug": c1, "title": "Root Node", "tier": 1, "is_shared": False, "lesson_markdown": long_md},
                {"slug": c2, "title": "Child Node", "tier": 2, "is_shared": False, "lesson_markdown": long_md},
            ]
            edges_payload = [{"concept_slug": c2, "prereq_slug": c1}]
            assert client.put(
                f"/api/v2/expert/domains/{slug}/graph",
                headers=headers,
                json={"nodes": nodes_payload, "edges": edges_payload},
            ).status_code == 200
            _seed_ready_node(client, headers, slug, c1)
            _seed_ready_node(client, headers, slug, c2)
            assert client.patch(f"/api/v2/expert/domains/{slug}/concepts/{c1}/publish", headers=headers).status_code == 200
            assert client.patch(f"/api/v2/expert/domains/{slug}/concepts/{c2}/publish", headers=headers).status_code == 200
            assert client.patch(f"/api/v2/expert/domains/{slug}/publish", headers=headers).status_code == 200

            # Missing edges key -> 422
            r_missing = client.put(
                f"/api/v2/expert/domains/{slug}/graph",
                headers=headers,
                json={"nodes": nodes_payload},
            )
            assert r_missing.status_code == 422

            # Empty edges on published domain without allow_clear_edges -> 422 GRAPH_EDGES_WIPE_BLOCKED
            r_wipe = client.put(
                f"/api/v2/expert/domains/{slug}/graph",
                headers=headers,
                json={"nodes": nodes_payload, "edges": []},
            )
            assert r_wipe.status_code == 422
            assert r_wipe.json()["detail"]["error_code"] == "GRAPH_EDGES_WIPE_BLOCKED"

            # Explicit allow_clear_edges=True succeeds
            r_allow = client.put(
                f"/api/v2/expert/domains/{slug}/graph",
                headers=headers,
                json={"nodes": nodes_payload, "edges": [], "allow_clear_edges": True},
            )
            assert r_allow.status_code == 200
    finally:
        _cleanup_domain(slug, [c1, c2])


def test_wp01_learner_cannot_access_draft_domain_or_draft_archived_concept() -> None:
    """Learners get 404 on draft domains, draft concepts, and archived concepts; repo hides them."""
    slug = f"wp01_priv_{uuid.uuid4().hex[:6]}"
    c_draft = f"{slug}-c1"
    try:
        with TestClient(app) as exp_client, TestClient(app) as lrn_client:
            exp_hdrs = _login(exp_client, "expert", "PlumoraDemo#2026", "expert")
            lrn_hdrs = _register_learner(lrn_client)
            assert exp_client.post(
                "/api/v2/expert/domains",
                headers=exp_hdrs,
                json={"slug": slug, "title": "Private Draft Domain", "description": "Hidden"},
            ).status_code == 201
            assert exp_client.put(
                f"/api/v2/expert/domains/{slug}/graph",
                headers=exp_hdrs,
                json={
                    "nodes": [{"slug": c_draft, "title": "Hidden Concept", "tier": 1, "is_shared": False, "lesson_markdown": "## Secret\nDraft content"}],
                    "edges": [],
                },
            ).status_code == 200

            assert lrn_client.get(f"/api/v2/domains/{slug}/roadmap", headers=lrn_hdrs).status_code == 404
            assert lrn_client.get(f"/api/v2/domains/{slug}/concepts/{c_draft}", headers=lrn_hdrs).status_code == 404

            with SessionLocal() as db:
                assert ContentRepository(db).get_concept_node(c_draft, domain_slug=slug) is None
    finally:
        _cleanup_domain(slug, [c_draft])


def test_wp01_cms_guards_last_question_orphan_slug_lab_lines_and_weekly_minutes() -> None:
    """CMS enforces published last-question protection, valid concept_slug, >=4 review lines, <=1200 mins."""
    slug = f"wp01_cms_{uuid.uuid4().hex[:6]}"
    c_pub = f"{slug}-pub"
    try:
        with TestClient(app) as client:
            headers = _login(client, "expert", "PlumoraDemo#2026", "expert")
            assert client.post(
                "/api/v2/expert/domains",
                headers=headers,
                json={"slug": slug, "title": "CMS Guard Domain", "description": "Guards"},
            ).status_code == 201
            long_md = (
                "## 1. Overview\n" + ("Engineering depth content covering core principles clearly. " * 3)
                + "\n\n## 2. Mechanics\n" + ("Internal data flows, invariants, and failure boundaries. " * 3)
                + "\n\n## 3. Tradeoffs\n" + ("Production tradeoffs across latency, durability, and complexity. " * 3)
            )
            assert client.put(
                f"/api/v2/expert/domains/{slug}/graph",
                headers=headers,
                json={"nodes": [{"slug": c_pub, "title": "Pub Concept", "tier": 1, "is_shared": False, "lesson_markdown": long_md}], "edges": []},
            ).status_code == 200
            _seed_ready_node(client, headers, slug, c_pub)
            assert client.patch(f"/api/v2/expert/domains/{slug}/concepts/{c_pub}/publish", headers=headers).status_code == 200

            # 1. Deleting last active question of tier 1 on published concept -> 409
            q_list = client.get(f"/api/v2/expert/concepts/{c_pub}/questions", headers=headers).json()["questions"]
            t1_q = next(q for q in q_list if q["depth_tier"] == 1)
            r_del = client.delete(f"/api/v2/expert/questions/{t1_q['id']}", headers=headers)
            assert r_del.status_code == 409
            assert r_del.json()["detail"]["error_code"] == "LAST_PUBLISHED_QUESTION_BLOCKED"

            # 2. Creating question/lab for missing concept_slug -> 404 CONCEPT_NOT_FOUND
            r_q404 = client.post(
                "/api/v2/expert/concepts/nonexistent-concept-xyz/questions",
                headers=headers,
                json={
                    "depth_tier": 1,
                    "task_type": "mcq",
                    "prompt": "Orphan question prompt?",
                    "options": {"A": "1", "B": "2"},
                    "correct_option_key": "A",
                },
            )
            assert r_q404.status_code == 404
            assert r_q404.json()["detail"]["error_code"] == "CONCEPT_NOT_FOUND"

            r_l404 = client.post(
                "/api/v2/expert/concepts/nonexistent-concept-xyz/code-challenges",
                headers=headers,
                json={
                    "title": "Orphan Lab",
                    "language": "python",
                    "lab_type": "code_fix",
                    "prompt": "Fix orphan lab prompt.",
                    "buggy_starter_code": "def f(x): return x",
                    "solution_code": "def f(x): return x + 1",
                    "test_cases": [{"name": "t1", "call": "f(1)", "expected": 2}],
                },
            )
            assert r_l404.status_code == 404
            assert r_l404.json()["detail"]["error_code"] == "CONCEPT_NOT_FOUND"

            # 3. PR Review with < 4 artifact_lines -> 422
            r_short_lab = client.post(
                f"/api/v2/expert/concepts/{c_pub}/code-challenges",
                headers=headers,
                json={
                    "title": "Too Short Review",
                    "language": "python",
                    "lab_type": "pr_review",
                    "prompt": "Review lines prompt.",
                    "lab_config": {
                        "artifact_lines": ["line 1", "line 2", "line 3"],
                        "buggy_lines": [2],
                        "root_cause_options": [{"id": "c1", "label": "Cause 1"}, {"id": "c2", "label": "Cause 2"}],
                        "correct_causes": ["c1"],
                        "rubric_criteria": [{"name": "Fix", "weight": 1.0, "required_keywords": ["fix"]}],
                    },
                },
            )
            assert r_short_lab.status_code == 422

            # 4. Blueprint default_weekly_minutes > 1200 -> 422
            r_bp_big = client.post(
                "/api/v2/expert/goal-blueprints",
                headers=headers,
                json={
                    "slug": f"bp_{uuid.uuid4().hex[:6]}",
                    "title": "Overloaded Blueprint",
                    "primary_domain_slug": "backend",
                    "goal_nodes": ["net-internet"],
                    "default_weekly_minutes": 1800,
                },
            )
            assert r_bp_big.status_code == 422
    finally:
        _cleanup_domain(slug, [c_pub])
