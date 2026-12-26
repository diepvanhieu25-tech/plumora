"""Safe Model Registry Cleanup: delete blocked/obsolete candidate checkpoints & resolve alerts (D-66)."""

from __future__ import annotations

import os
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT
from app.core.observability import emit_audit_event
from app.db.models import (
    BackOfficeNotificationModel,
    ModelRegistryModel,
    OnlineEvalRunModel,
)
from app.modules.recommendation.gnn_loader import is_allowed_checkpoint_path
from app.modules.recommendation.services.model_registry import (
    BASE_VERSION_TAG,
    _acquire_model_registry_lock,
)


def _is_candidate_artifact_path(resolved: Path) -> bool:
    """Only delete candidate zip files inside candidates dir — never delete root base artifacts."""
    if not is_allowed_checkpoint_path(resolved):
        return False
    allowed_cand_roots = [(REPO_ROOT / "rl" / "artifacts" / "candidates").resolve()]
    cand_env = os.getenv("PLUMORA_CANDIDATES_DIR", "").strip()
    if cand_env:
        allowed_cand_roots.append(Path(cand_env).resolve())
    return any(resolved.is_relative_to(root) for root in allowed_cand_roots)


def _remove_model_row_and_artifacts(db: Session, row: ModelRegistryModel) -> bool:
    """Delete candidate eval runs, resolve blocked notification, unlink candidate file, & delete row."""
    db.execute(delete(OnlineEvalRunModel).where(OnlineEvalRunModel.candidate_model_id == row.id))
    now = datetime.now(UTC)
    notif = db.scalars(
        select(BackOfficeNotificationModel).where(
            BackOfficeNotificationModel.dedupe_key == f"rl:blocked:{row.version_tag}",
            BackOfficeNotificationModel.resolved_at.is_(None),
        )
    ).first()
    if notif is not None:
        notif.resolved_at = now
        notif.updated_at = now

    file_removed = False
    if row.checkpoint_path:
        raw_p = Path(row.checkpoint_path)
        resolved = (raw_p if raw_p.is_absolute() else (REPO_ROOT / raw_p)).resolve()
        if _is_candidate_artifact_path(resolved) and resolved.is_file():
            resolved.unlink(missing_ok=True)
            file_removed = True

    db.delete(row)
    return file_removed


def delete_candidate_model(
    db: Session,
    model_id: uuid.UUID,
    *,
    actor_id: str = "admin",
) -> dict[str, Any]:
    """Delete a non-active, non-base candidate checkpoint from registry and candidate disk cache."""
    _acquire_model_registry_lock(db)
    target = db.get(ModelRegistryModel, model_id)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "MODEL_NOT_FOUND", "message": "Không tìm thấy phiên bản mô hình."},
        )
    if target.is_active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "CANNOT_DELETE_ACTIVE_MODEL",
                "message": "Không thể xóa mô hình đang được kích hoạt phục vụ học viên.",
            },
        )
    if target.version_tag in (BASE_VERSION_TAG, "gnn_ppo_v6_base"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "CANNOT_DELETE_BASE_MODEL",
                "message": "Không thể xóa checkpoint nền tảng mặc định của hệ thống.",
            },
        )

    version_tag = target.version_tag
    file_removed = _remove_model_row_and_artifacts(db, target)
    db.commit()
    emit_audit_event(
        action="admin.model_delete",
        actor_id=actor_id,
        role="admin",
        resource=f"model_registry:{model_id}",
        outcome="success",
        details={"version_tag": version_tag, "file_removed": file_removed},
    )
    return {
        "deleted_model_id": str(model_id),
        "version_tag": version_tag,
        "file_removed": file_removed,
    }


def cleanup_blocked_models(
    db: Session,
    *,
    actor_id: str = "admin",
) -> dict[str, Any]:
    """Delete all non-active BLOCKED candidate models and clean their disk files & alerts."""
    _acquire_model_registry_lock(db)
    rows = db.scalars(
        select(ModelRegistryModel).where(
            ModelRegistryModel.gate_verdict == "BLOCKED",
            ModelRegistryModel.is_active.is_(False),
            ModelRegistryModel.version_tag.notin_([BASE_VERSION_TAG, "gnn_ppo_v6_base"]),
        )
    ).all()
    deleted_versions: list[str] = []
    files_removed = 0
    for row in rows:
        deleted_versions.append(row.version_tag)
        if _remove_model_row_and_artifacts(db, row):
            files_removed += 1
    db.commit()
    emit_audit_event(
        action="admin.model_cleanup_blocked",
        actor_id=actor_id,
        role="admin",
        resource="model_registry",
        outcome="success",
        details={"deleted_count": len(deleted_versions), "versions": deleted_versions},
    )
    return {
        "deleted_count": len(deleted_versions),
        "deleted_versions": deleted_versions,
        "files_removed": files_removed,
    }
