"""Pydantic schemas for Admin Portal endpoints (SCR-18..SCR-20)."""

from __future__ import annotations

import uuid
from typing import Any

from pydantic import BaseModel, Field


class MicroBatchTrainRequest(BaseModel):
    """Trigger Safe Micro-batch Online RL fine-tuning (SCR-18)."""

    batch_size: int = Field(default=128, ge=1, le=2048)
    kl_target_max: float = Field(default=0.02, gt=0.0, le=0.05)


class ModelActionRequest(BaseModel):
    """Activate or Rollback model request (SCR-19)."""

    reason: str = Field(default="Admin action", min_length=1, max_length=255)


class ModelRegistryItemOut(BaseModel):
    """Model registry entry exposing full Safety Gate eval_metrics, Learning Curves & Sanity Checks."""

    model_id: uuid.UUID
    version_tag: str
    checkpoint_sha256: str
    kl_divergence: float
    gate_verdict: str
    is_active: bool
    retrain_recommended: bool = False
    created_at: str
    activated_at: str | None = None
    eval_metrics: dict[str, Any] = Field(default_factory=dict)
    training_history: dict[str, Any] = Field(default_factory=dict)
    benchmark_4tier: dict[str, Any] = Field(default_factory=dict)
    sanity_checks: dict[str, Any] = Field(default_factory=dict)


class PolicySanityCheckRequest(BaseModel):
    """Run 5 Pedagogical Monotonicity Sanity Checks on selected RL checkpoint (D-47, D-73)."""

    domain_slug: str = Field(default="backend", min_length=1, max_length=64)
    checkpoint_model_id: uuid.UUID | None = None


class OnlineRlStatusResponse(BaseModel):
    """Response for GET /api/v2/admin/online-rl/status."""

    buffer_count: int
    total_buffer_count: int = 0
    new_samples_since_last_train: int = 0
    last_online_train_at: str | None = None
    recommended_batch_preset: int = 128
    kl_target_max: float
    active_model: ModelRegistryItemOut | None
    models: list[ModelRegistryItemOut]
    benchmark_report: dict[str, Any] | None = None


class PolicyInspectRequest(BaseModel):
    """Admin-only Policy Inspector & What-If Time Simulation Clock request."""

    domain_slug: str = Field(default="backend", min_length=1, max_length=64)
    user_id: uuid.UUID | None = None
    simulated_time_offset_days: float = Field(default=0.0, ge=0.0, le=365.0)
    checkpoint_model_id: uuid.UUID | None = None
