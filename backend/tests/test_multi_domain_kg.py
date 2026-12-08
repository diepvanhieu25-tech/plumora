"""Behavioral RED tests for PL3-KG-01: Multi-Domain Knowledge Graph & Shared Node Sync."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient

from app.db.models import UserNodeCompetencyModel
from app.db.session import SessionLocal
from app.main import app


def _register_learner(client: TestClient) -> uuid.UUID:
    uname = f"kg_lrn_{uuid.uuid4().hex[:8]}"
    res = client.post(
        "/api/v1/auth/register",
        json={"username": uname, "display_name": "KG Test Learner", "password": "StrongPassword!123"},
    )
    assert res.status_code in (200, 201), res.text
    return uuid.UUID(str(res.json()["user"]["id"]))


def test_pl3_kg_01_list_domains_returns_backend_frontend_devops() -> None:
    """GET /api/v2/domains returns 3 seeded domains with node counts and shared node counts."""
    with TestClient(app) as client:
        _register_learner(client)
        res = client.get("/api/v2/domains")
        assert res.status_code == 200
        body = res.json()
        domains = {d["slug"]: d for d in body["domains"]}
        assert {"backend", "frontend", "devops"}.issubset(domains.keys())
        assert domains["backend"]["total_nodes"] == 12
        assert domains["frontend"]["total_nodes"] == 10
        assert domains["frontend"]["shared_nodes_count"] == 4
        assert domains["devops"]["total_nodes"] == 9
        # 6 shared nodes in devops under v5.0 D-44 (os-basics, net-internet, web-http, docker-containers, cache-redis, sec-api)
        assert domains["devops"]["shared_nodes_count"] == 6
        assert "user_summary" in domains["backend"]


def test_pl3_kg_01_shared_node_competency_syncs_across_domains() -> None:
    """Mastering a shared node (e.g. net-internet) in backend immediately reflects in frontend & devops."""
    with TestClient(app) as client:
        user_id = _register_learner(client)
        with SessionLocal() as db:
            for c_slug in ("net-internet", "os-basics", "web-http", "db-relational"):
                db.add(
                    UserNodeCompetencyModel(
                        user_id=user_id,
                        concept_slug=c_slug,
                        depth_level_norm=1.0,
                        effective_mastery=1.0,
                        confidence=0.95,
                        stability_s=5.4,
                    )
                )
            db.commit()
        fe_res = client.get("/api/v2/domains/frontend/roadmap")
        assert fe_res.status_code == 200
        fe_nodes = {n["slug"]: n for n in fe_res.json()["nodes"]}
        assert fe_nodes["net-internet"]["is_shared"] is True
        assert fe_nodes["net-internet"]["depth_level_norm"] >= 0.75
        assert fe_nodes["web-http"]["is_shared"] is True
        assert fe_nodes["web-http"]["depth_level_norm"] >= 0.75
        # api-rest depends on web-http, so it must be eligible immediately in frontend
        assert fe_nodes["api-rest"]["is_eligible"] is True

        devops_res = client.get("/api/v2/domains/devops/roadmap")
        assert devops_res.status_code == 200
        devops_nodes = {n["slug"]: n for n in devops_res.json()["nodes"]}
        assert devops_nodes["os-basics"]["depth_level_norm"] >= 0.75
        assert devops_nodes["docker-containers"]["is_eligible"] is True


def test_pl3_kg_01_dag_cycle_detection_returns_422() -> None:
    """DAG cycle validator detects cycles and returns cycle path."""
    from app.modules.content.dag_validator import DagCycleError, validate_dag_acyclic

    nodes = ["a", "b", "c"]
    edges = [("b", "a"), ("c", "b"), ("a", "c")]
    try:
        validate_dag_acyclic(nodes, edges)
        raise AssertionError("Expected DagCycleError for cyclic graph")
    except DagCycleError as exc:
        assert exc.error_code == "DAG_CYCLE_DETECTED"
        assert len(exc.cycle_path) >= 2
