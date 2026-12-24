"""Admin LLM Observability analytics, Ping Test & Circuit Breaker controls (D-82)."""

from __future__ import annotations

import math
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.recommendation.models import LlmUsageLogModel
from app.shared.llm_gateway import SharedLlmGatewayAdapter

# Conservative blended pricing estimate (USD per 1M total tokens, ~75% input / ~25% output on Gemini Flash)
_BLENDED_USD_PER_1M_TOKENS = 1.50
_USD_TO_VND_RATE = 25_400


def _estimate_cost(total_tokens: int) -> tuple[float, int]:
    usd = (max(0, total_tokens) / 1_000_000.0) * _BLENDED_USD_PER_1M_TOKENS
    return round(usd, 6), int(round(usd * _USD_TO_VND_RATE))


def _percentile(values: list[int], pct: float) -> int:
    if not values:
        return 0
    ordered = sorted(values)
    idx = max(0, min(len(ordered) - 1, math.ceil((pct / 100.0) * len(ordered)) - 1))
    return int(ordered[idx])


def _aggregate_rows(rows: list[LlmUsageLogModel]) -> dict[str, Any]:
    total = len(rows)
    llm_ok = sum(1 for r in rows if r.status == "llm_ok")
    fallback = sum(1 for r in rows if r.status == "fallback")
    timeout = sum(1 for r in rows if r.status == "timeout")
    quota_exc = sum(1 for r in rows if r.status == "quota_exceeded")
    circuit_open = sum(1 for r in rows if r.status == "circuit_open")
    tokens = sum(int(r.tokens_total or 0) for r in rows)
    ok_latencies = [int(r.latency_ms or 0) for r in rows if r.status == "llm_ok" and (r.latency_ms or 0) >= 0]
    all_latencies = ok_latencies or [int(r.latency_ms or 0) for r in rows if (r.latency_ms or 0) > 0]
    avg_lat = int(round(sum(all_latencies) / len(all_latencies))) if all_latencies else 0
    p95_lat = _percentile(all_latencies, 95.0)
    cost_usd, cost_vnd = _estimate_cost(tokens)
    return {
        "total_calls": total,
        "llm_ok_calls": llm_ok,
        "fallback_calls": fallback,
        "timeout_calls": timeout,
        "quota_exceeded_calls": quota_exc,
        "circuit_open_calls": circuit_open,
        "success_rate": round(llm_ok / total, 4) if total > 0 else 0.0,
        "avg_latency_ms": avg_lat,
        "p95_latency_ms": p95_lat,
        "total_tokens": tokens,
        "estimated_cost_usd": cost_usd,
        "estimated_cost_vnd": cost_vnd,
    }


def _build_feature_breakdown(rows: list[LlmUsageLogModel]) -> list[dict[str, Any]]:
    buckets: dict[str, list[LlmUsageLogModel]] = {}
    for r in rows:
        buckets.setdefault(r.caller_feature, []).append(r)

    out: list[dict[str, Any]] = []
    for feature, items in buckets.items():
        tokens = sum(int(x.tokens_total or 0) for x in items)
        lats = [int(x.latency_ms or 0) for x in items if x.status == "llm_ok"]
        avg_lat = int(round(sum(lats) / len(lats))) if lats else 0
        cost_usd, cost_vnd = _estimate_cost(tokens)
        out.append(
            {
                "caller_feature": feature,
                "total_calls": len(items),
                "llm_ok_calls": sum(1 for x in items if x.status == "llm_ok"),
                "fallback_calls": sum(1 for x in items if x.status != "llm_ok"),
                "total_tokens": tokens,
                "avg_latency_ms": avg_lat,
                "estimated_cost_usd": cost_usd,
                "estimated_cost_vnd": cost_vnd,
            }
        )
    out.sort(key=lambda item: (item["total_tokens"], item["total_calls"]), reverse=True)
    return out


def _aware_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def get_admin_llm_observability(db: Session, limit: int = 40) -> dict[str, Any]:
    """Return runtime status, 24h & all-time aggregates, per-feature breakdown, and recent LLM logs."""
    safe_limit = max(1, min(100, int(limit)))
    all_rows = list(
        db.scalars(
            select(LlmUsageLogModel)
            .order_by(LlmUsageLogModel.created_at.desc())
            .limit(2000)
        ).all()
    )
    cutoff_24h = datetime.now(UTC) - timedelta(hours=24)
    rows_24h = [r for r in all_rows if _aware_utc(r.created_at) >= cutoff_24h]

    recent_logs = [
        {
            "id": str(r.id),
            "created_at": _aware_utc(r.created_at).isoformat(),
            "caller_feature": r.caller_feature,
            "model_name": r.model_name,
            "status": r.status,
            "latency_ms": int(r.latency_ms or 0),
            "tokens_total": int(r.tokens_total or 0),
            "error_summary": r.error_summary,
        }
        for r in all_rows[:safe_limit]
    ]

    return {
        "runtime": SharedLlmGatewayAdapter.get_runtime_health(),
        "summary_24h": _aggregate_rows(rows_24h),
        "summary_all": _aggregate_rows(all_rows),
        "by_feature": _build_feature_breakdown(all_rows),
        "recent_logs": recent_logs,
        "pricing_note": (
            f"Ước tính tham khảo theo đơn giá gộp ~${_BLENDED_USD_PER_1M_TOKENS:.2f}/1M token "
            f"(1 USD ≈ {_USD_TO_VND_RATE:,} VNĐ, tính trên 2.000 lượt gần nhất); đối chiếu chính xác trên GCP Billing Reports."
        ),
    }


def reset_admin_llm_circuit() -> dict[str, Any]:
    """Reset shared Redis circuit breaker without clearing daily token/request quota."""
    SharedLlmGatewayAdapter.reset_circuit_breaker()
    return {
        "reset": True,
        "runtime": SharedLlmGatewayAdapter.get_runtime_health(),
    }


def ping_admin_llm_gateway(db: Session) -> dict[str, Any]:
    """Send a minimal JSON ping through SharedLlmGatewayAdapter to verify live third-party LLM health."""
    gw = SharedLlmGatewayAdapter(timeout_s=15.0, max_tokens=512, reasoning_effort="low")
    res = gw.call_json(
        caller_feature="admin_llm_ping",
        system_prompt='Return JSON ONLY: {"pong": true}',
        user_payload={"ping": "plumora_admin_health"},
        db=db,
        temperature=0.0,
    )
    db.commit()
    return {
        "ok": res.ok,
        "status": res.status,
        "model_name": res.model_name,
        "latency_ms": res.latency_ms,
        "tokens_total": res.tokens_total,
        "error_summary": res.error,
        "runtime": SharedLlmGatewayAdapter.get_runtime_health(),
    }
