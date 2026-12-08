"""Behavioral tests for Plumora v10.1 Back-Office Model Cleanup, User Provenance & Delete APIs (D-66)."""

from __future__ import annotations

import uuid
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.core.config import REPO_ROOT
from app.db.models import (
    BackOfficeNotificationModel,
    ModelRegistryModel,
    RecommendationLogModel,
    RlExperienceBufferModel,
    UserModel,
    UserNodeCompetencyModel,
)
from app.db.session import SessionLocal
from app.main import app


def _login_staff(client: TestClient, username: str, password: str = "PlumoraDemo#2026") -> dict[str, str]:
    portal = "admin" if "admin" in username else "expert"
    res = client.post(
        "/api/v1/auth/login",
        json={"username": username, "password": password, "portal": portal},
    )
    assert res.status_code == 200, res.text
    client.cookies.clear()
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_v10_1_model_delete_and_cleanup_blocked_lifecycle() -> None:
    """AC-V101-01: Blocks deleting active/base models (409), deletes BLOCKED candidate + resolves alert."""
    cand_dir = REPO_ROOT / "rl" / "artifacts" / "candidates"
    cand_dir.mkdir(parents=True, exist_ok=True)
    vtag = f"gnn_ppo_online_testdel_{uuid.uuid4().hex[:6]}"
    cand_zip = cand_dir / f"{vtag}.zip"
    cand_zip.write_bytes(b"fake-candidate-zip")
    notif_id: uuid.UUID | None = None

    try:
        with TestClient(app) as client:
            admin_headers = _login_staff(client, "admin")
            expert_headers = _login_staff(client, "expert")

            status_res = client.get("/api/v2/admin/online-rl/status", headers=admin_headers)
            assert status_res.status_code == 200
            active_id = status_res.json()["active_model"]["model_id"]

            # Active model cannot be deleted
            del_active = client.delete(f"/api/v2/admin/models/{active_id}", headers=admin_headers)
            assert del_active.status_code == 409
            assert del_active.json()["detail"]["error_code"] in (
                "CANNOT_DELETE_ACTIVE_MODEL",
                "CANNOT_DELETE_BASE_MODEL",
            )

            # Seed a BLOCKED candidate + matching unresolved notification
            with SessionLocal() as db:
                cand = ModelRegistryModel(
                    id=uuid.uuid4(),
                    version_tag=vtag,
                    checkpoint_path=str(Path("rl/artifacts/candidates") / f"{vtag}.zip"),
                    checkpoint_sha256="a" * 64,
                    kl_divergence=0.04,
                    gate_verdict="BLOCKED",
                    is_active=False,
                )
                notif = BackOfficeNotificationModel(
                    id=uuid.uuid4(),
                    dedupe_key=f"rl:blocked:{vtag}",
                    category="rl_ops",
                    severity="critical",
                    title=f"Blocked {vtag}",
                    message="Test",
                    target_role="admin",
                    target_view="admin_ai_center",
                )
                db.add_all([cand, notif])
                db.commit()
                cand_id = str(cand.id)
                notif_id = notif.id

            # Expert forbidden
            assert client.delete(f"/api/v2/admin/models/{cand_id}", headers=expert_headers).status_code == 403

            # Admin deletes BLOCKED candidate cleanly
            del_res = client.delete(f"/api/v2/admin/models/{cand_id}", headers=admin_headers)
            assert del_res.status_code == 200
            body = del_res.json()
            assert body["deleted_model_id"] == cand_id
            assert body["file_removed"] is True
            assert not cand_zip.exists()

            with SessionLocal() as db:
                assert db.get(ModelRegistryModel, uuid.UUID(cand_id)) is None
                n_row = db.get(BackOfficeNotificationModel, notif_id)
                assert n_row is not None and n_row.resolved_at is not None

            # Test cleanup-blocked removes seeded blocked batch
            vtag2 = f"gnn_ppo_online_batchdel_{uuid.uuid4().hex[:6]}"
            with SessionLocal() as db:
                cand2 = ModelRegistryModel(
                    id=uuid.uuid4(),
                    version_tag=vtag2,
                    checkpoint_path=f"rl/artifacts/candidates/{vtag2}.zip",
                    checkpoint_sha256="b" * 64,
                    kl_divergence=0.05,
                    gate_verdict="BLOCKED",
                    is_active=False,
                )
                db.add(cand2)
                db.commit()
            clean_res = client.post("/api/v2/admin/models/cleanup-blocked", headers=admin_headers)
            assert clean_res.status_code == 200
            assert vtag2 in clean_res.json()["deleted_versions"]
    finally:
        cand_zip.unlink(missing_ok=True)
        if notif_id is not None:
            with SessionLocal() as db:
                db.execute(delete(BackOfficeNotificationModel).where(BackOfficeNotificationModel.id == notif_id))
                db.commit()


def test_v10_1_admin_users_provenance_and_safe_delete() -> None:
    """AC-V101-02/D-68: Lists provenance; guards admin self-delete (422) and non-self admin delete (409), deletes any learner."""
    with TestClient(app) as client:
        admin_headers = _login_staff(client, "admin")
        users_res = client.get("/api/v2/admin/users", headers=admin_headers)
        assert users_res.status_code == 200
        users = users_res.json()["users"]
        assert len(users) >= 1
        assert "email" in users[0] and "email_verified" in users[0] and "auth_provider" in users[0]

        admin_list = client.get("/api/v2/admin/users?role=admin", headers=admin_headers).json()["users"]
        admin_row = next(u for u in admin_list if u["role"] == "admin")
        assert admin_row["cohort_type"] == "standard"
        assert client.delete(f"/api/v2/admin/users/{admin_row['id']}", headers=admin_headers).status_code == 422

        # Another admin user is still protected with 409 PROTECTED_ACCOUNT
        other_admin_id = uuid.uuid4()
        with SessionLocal() as db:
            db.add(
                UserModel(
                    id=other_admin_id,
                    username=f"it_adm_{uuid.uuid4().hex[:6]}",
                    display_name="Other Admin",
                    password_hash="x",
                    role="admin",
                    cohort_type="standard",
                )
            )
            db.commit()
        try:
            assert client.delete(f"/api/v2/admin/users/{other_admin_id}", headers=admin_headers).status_code == 409
        finally:
            with SessionLocal() as db:
                db.execute(delete(UserModel).where(UserModel.id == other_admin_id))
                db.commit()

        # Create temporary test account with email + cross-schema telemetry and delete via admin API
        uname = f"it_deluser_{uuid.uuid4().hex[:6]}"
        uemail = f"{uname}@example.com"
        reg = client.post(
            "/api/v1/auth/register",
            json={
                "username": uname,
                "email": uemail,
                "display_name": "Temp Test",
                "password": "StrongPassword!123",
            },
        )
        client.cookies.clear()
        assert reg.status_code in (200, 201), reg.text
        with SessionLocal() as db:
            u_row = db.scalars(select(UserModel).where(UserModel.username == uname)).first()
            assert u_row is not None
            uid_uuid = u_row.id
            uid = str(uid_uuid)
            db.add(
                UserNodeCompetencyModel(
                    user_id=uid_uuid,
                    concept_slug="net-internet",
                    depth_level_norm=0.5,
                    stability_s=2.0,
                )
            )
            db.add(
                RecommendationLogModel(
                    id=uuid.uuid4(),
                    user_id=uid_uuid,
                    domain_slug="backend",
                    recommended_concept_slug="net-internet",
                    recommended_mode="Learn_New",
                    policy_source="gnn_ppo",
                    state_source="postgres_fallback",
                    guardrail_applied=False,
                    checkpoint_sha256="c" * 64,
                )
            )
            db.add(
                RlExperienceBufferModel(
                    id=uuid.uuid4(),
                    event_id=uuid.uuid4(),
                    user_id=uid_uuid,
                    domain_slug="backend",
                    concept_slug="net-internet",
                    action_mode="Learn_New",
                    reward=1.0,
                    obs_before_json={"nodes": []},
                    obs_after_json={"nodes": []},
                )
            )
            db.commit()

        email_search = client.get(f"/api/v2/admin/users?q={uemail}", headers=admin_headers)
        assert email_search.status_code == 200
        assert any(u["username"] == uname for u in email_search.json()["users"])

        del_u = client.delete(f"/api/v2/admin/users/{uid}", headers=admin_headers)
        assert del_u.status_code == 200
        assert del_u.json()["username"] == uname
        with SessionLocal() as db:
            assert db.get(UserModel, uid_uuid) is None
            assert (
                db.scalars(select(UserNodeCompetencyModel).where(UserNodeCompetencyModel.user_id == uid_uuid)).first()
                is None
            )
            assert (
                db.scalars(select(RecommendationLogModel).where(RecommendationLogModel.user_id == uid_uuid)).first()
                is None
            )
            assert (
                db.scalars(select(RlExperienceBufferModel).where(RlExperienceBufferModel.user_id == uid_uuid)).first()
                is None
            )


def test_v10_1_model_delete_blocks_path_traversal_outside_candidates(tmp_path: Path) -> None:
    """AC-V101-01 security: Refuse unlinking files outside rl/artifacts/candidates (P3-7)."""
    outside_file = tmp_path / "protected_base.zip"
    outside_file.write_bytes(b"must-not-unlink")
    vtag = f"gnn_ppo_online_escape_{uuid.uuid4().hex[:6]}"
    with SessionLocal() as db:
        cand = ModelRegistryModel(
            id=uuid.uuid4(),
            version_tag=vtag,
            checkpoint_path=str(outside_file),
            checkpoint_sha256="d" * 64,
            kl_divergence=0.05,
            gate_verdict="BLOCKED",
            is_active=False,
        )
        db.add(cand)
        db.commit()
        cand_id = str(cand.id)

    with TestClient(app) as client:
        admin_headers = _login_staff(client, "admin")
        res = client.delete(f"/api/v2/admin/models/{cand_id}", headers=admin_headers)
        assert res.status_code == 200
        assert res.json()["file_removed"] is False
    assert outside_file.exists()
