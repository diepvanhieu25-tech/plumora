"""ORM models for the Recommendation & Online RL bounded context (schema: rec_ai_svc)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.types import JSON, Uuid

from app.db.base import Base


class RecommendationLogModel(Base):
    """Audit log of GNN-PPO / Guardrail / Fallback v2 recommendations served to learners."""

    __tablename__ = "recommendation_logs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), nullable=False, index=True)
    domain_slug: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        default="backend",
        index=True,
    )
    recommended_concept_slug: Mapped[str | None] = mapped_column(String(64), nullable=True)
    recommended_mode: Mapped[str | None] = mapped_column(String(32), nullable=True)
    state_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    graph_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    policy_source: Mapped[str] = mapped_column(String(32), nullable=False)
    state_source: Mapped[str] = mapped_column(String(32), nullable=False)
    guardrail_applied: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    unmasked_valid: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    predicted_value_v: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    behavior_prob: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    outcome_status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending")
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    checkpoint_sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )


class RlExperienceBufferModel(Base):
    """Verified Experience Buffer for Safe Micro-batch Online RL (INV-ONLINE-RL-01, D-46, D-47)."""

    __tablename__ = "rl_experience_buffer"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), unique=True, nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), nullable=False, index=True)
    domain_slug: Mapped[str] = mapped_column(String(64), nullable=False)
    concept_slug: Mapped[str] = mapped_column(String(64), nullable=False)
    action_mode: Mapped[str] = mapped_column(String(32), nullable=False)
    reward: Mapped[float] = mapped_column(Float, nullable=False)
    graph_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    content_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    behavior_prob: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    goal_mastered: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    cohort_type: Mapped[str] = mapped_column(String(16), nullable=False, default="standard")
    node_order_json: Mapped[list[str]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
        default=list,
    )
    adj_snapshot_json: Mapped[dict[str, Any]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
        default=dict,
    )
    has_lab_mask_json: Mapped[list[bool]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
        default=list,
    )
    obs_before_json: Mapped[dict[str, Any] | list[list[float]]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
    )
    obs_after_json: Mapped[dict[str, Any] | list[list[float]]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )


class ModelRegistryModel(Base):
    """Safe Model Registry supporting Safety Gate, Learning Curves & 1-Click Rollback (D-46, D-47)."""

    __tablename__ = "model_registry"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    version_tag: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    checkpoint_path: Mapped[str] = mapped_column(String(255), nullable=False)
    checkpoint_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    num_layers: Mapped[int] = mapped_column(Integer, nullable=False, default=3)
    kl_divergence: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    gate_verdict: Mapped[str] = mapped_column(String(16), nullable=False, default="BLOCKED")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    retrain_recommended: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    eval_metrics_json: Mapped[dict[str, Any]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
        default=dict,
    )
    training_history_json: Mapped[dict[str, Any]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
        default=dict,
    )
    benchmark_4tier_json: Mapped[dict[str, Any]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
        default=dict,
    )
    sanity_checks_json: Mapped[dict[str, Any]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
        default=dict,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )
    activated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class LlmUsageLogModel(Base):
    """Telemetry log for Shared LLM Gateway calls, fallback rate, latency, and token quota (D-45)."""

    __tablename__ = "llm_usage_logs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    caller_feature: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    model_name: Mapped[str] = mapped_column(String(64), nullable=False, default="deterministic")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="fallback")
    latency_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    tokens_total: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    error_summary: Mapped[str | None] = mapped_column(String(240), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )


class OnlineEvalRunModel(Base):
    """Automated Safety Evaluation Gate run audit log (200-episode gate)."""

    __tablename__ = "online_eval_runs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    candidate_model_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("model_registry.id", ondelete="CASCADE"),
        nullable=False,
    )
    gate_verdict: Mapped[str] = mapped_column(String(16), nullable=False)
    invalid_action_rate_unmasked: Mapped[float] = mapped_column(Float, nullable=False)
    masked_violation_rate: Mapped[float] = mapped_column(Float, nullable=False)
    mean_reward_ratio_vs_prod: Mapped[float] = mapped_column(Float, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )


class BackOfficeNotificationModel(Base):
    """Persistent DB-backed Back-Office alerts for CMS, RL Ops, Cohort & System (D-62)."""

    __tablename__ = "backoffice_notifications"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    dedupe_key: Mapped[str | None] = mapped_column(String(160), unique=True, nullable=True, default=None)
    category: Mapped[str] = mapped_column(String(32), nullable=False, default="system")
    severity: Mapped[str] = mapped_column(String(16), nullable=False, default="warning")
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    target_role: Mapped[str] = mapped_column(String(16), nullable=False, default="all", index=True)
    target_view: Mapped[str] = mapped_column(String(48), nullable=False)
    target_tab: Mapped[str | None] = mapped_column(String(32), nullable=True, default=None)
    domain_slug: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)
    concept_slug: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)
    action_url: Mapped[str | None] = mapped_column(String(256), nullable=True, default=None)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    dismissed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )


class OnlineRlJobModel(Base):
    """Persistent multi-worker-safe async Online RL micro-batch job state (D-83)."""

    __tablename__ = "online_rl_jobs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="queued", index=True)
    progress_pct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    stage_detail: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    batch_size: Mapped[int] = mapped_column(Integer, nullable=False, default=128)
    kl_target_max: Mapped[float] = mapped_column(Float, nullable=False, default=0.02)
    triggered_by_user_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), nullable=True, default=None)
    candidate_model_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), nullable=True, default=None)
    result_json: Mapped[dict[str, Any] | None] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=True,
        default=None,
    )
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )
    finished_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        default=None,
    )
