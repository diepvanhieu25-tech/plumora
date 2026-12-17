"""Shared LLM Gateway Adapter with timeout, circuit breaker, daily quota guard & deterministic fallback (D-45)."""

from __future__ import annotations

import json
import logging
import os
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class LlmGatewayCallResult:
    """Result envelope for a Shared LLM Gateway call."""

    ok: bool
    payload: dict[str, Any] | None
    model_name: str
    status: str  # "llm_ok" | "fallback" | "timeout" | "quota_exceeded" | "circuit_open"
    latency_ms: int
    tokens_total: int
    error: str | None = None


class SharedLlmGatewayAdapter:
    """Centralized OpenAI-compatible LLM adapter with 8s timeout, circuit breaker & daily quota guard."""

    _consecutive_failures: int = 0
    _circuit_open_until: float = 0.0
    _quota_day: str = ""
    _daily_requests: int = 0
    _daily_tokens: int = 0

    CIRCUIT_FAILURE_THRESHOLD: int = 3
    CIRCUIT_COOLDOWN_SECONDS: float = 60.0

    def __init__(self, timeout_s: float | None = None) -> None:
        if timeout_s is not None:
            self.timeout_s = float(timeout_s)
        else:
            self.timeout_s = float(os.environ.get("PLUMORA_LLM_TIMEOUT_S", "8.0"))
        self.max_daily_requests = int(os.environ.get("PLUMORA_LLM_DAILY_REQ_LIMIT", "500"))
        self.max_daily_tokens = int(os.environ.get("PLUMORA_LLM_DAILY_TOKEN_LIMIT", "250000"))

    @classmethod
    def reset_runtime_state(cls) -> None:
        """Reset in-memory circuit breaker and quota counters (used by tests)."""
        cls._consecutive_failures = 0
        cls._circuit_open_until = 0.0
        cls._quota_day = ""
        cls._daily_requests = 0
        cls._daily_tokens = 0

    @classmethod
    def _roll_daily_quota(cls) -> None:
        today = datetime.now(UTC).strftime("%Y-%m-%d")
        if cls._quota_day != today:
            cls._quota_day = today
            cls._daily_requests = 0
            cls._daily_tokens = 0

    @classmethod
    def get_runtime_health(cls) -> dict[str, Any]:
        """Return safe non-secret LLM Gateway status for Admin LLM Monitor."""
        cls._roll_daily_quota()
        api_url = os.environ.get("PLUMORA_LLM_API_URL", "").strip()
        api_key = os.environ.get("PLUMORA_LLM_API_KEY", "").strip()
        model = os.environ.get("PLUMORA_LLM_MODEL", "gemini-3.8-flash").strip() or "gemini-3.8-flash"
        now = time.monotonic()
        return {
            "configured": bool(api_url and api_key),
            "model_name": model,
            "timeout_s": float(os.environ.get("PLUMORA_LLM_TIMEOUT_S", "8.0")),
            "circuit_open": now < cls._circuit_open_until,
            "consecutive_failures": cls._consecutive_failures,
            "daily_requests_used": cls._daily_requests,
            "daily_tokens_used": cls._daily_tokens,
            "daily_request_limit": int(os.environ.get("PLUMORA_LLM_DAILY_REQ_LIMIT", "500")),
            "daily_token_limit": int(os.environ.get("PLUMORA_LLM_DAILY_TOKEN_LIMIT", "250000")),
        }

    def _record_usage_safe(
        self,
        db: Session | None,
        caller_feature: str,
        res: LlmGatewayCallResult,
    ) -> None:
        """Write to rec_ai_svc.llm_usage_logs locally if privileged, else forward via internal REST."""
        if db is not None:
            try:
                from app.modules.recommendation.models import LlmUsageLogModel

                bind = db.get_bind()
                has_tbl = True
                if bind is not None and bind.dialect.name == "postgresql":
                    has_tbl = bool(
                        db.execute(text("SELECT to_regclass('llm_usage_logs') IS NOT NULL")).scalar()
                    )
                if has_tbl:
                    with db.begin_nested():
                        db.add(
                            LlmUsageLogModel(
                                caller_feature=caller_feature[:48],
                                model_name=res.model_name[:64],
                                status=res.status[:24],
                                latency_ms=res.latency_ms,
                                tokens_total=res.tokens_total,
                            )
                        )
                    return
            except SQLAlchemyError:
                pass

        from app.shared.events.internal_client import record_llm_usage_internal

        record_llm_usage_internal(
            caller_feature=caller_feature,
            model_name=res.model_name,
            status=res.status,
            latency_ms=res.latency_ms,
            tokens_total=res.tokens_total,
        )

    def call_json(
        self,
        *,
        caller_feature: str,
        system_prompt: str,
        user_payload: dict[str, Any],
        db: Session | None = None,
        temperature: float = 0.1,
    ) -> LlmGatewayCallResult:
        """Invoke configured OpenAI-compatible JSON endpoint with timeout, circuit breaker & quota."""
        cls = type(self)
        cls._roll_daily_quota()

        api_url = os.environ.get("PLUMORA_LLM_API_URL", "").strip()
        api_key = os.environ.get("PLUMORA_LLM_API_KEY", "").strip()
        model = os.environ.get("PLUMORA_LLM_MODEL", "gemini-3.8-flash").strip() or "gemini-3.8-flash"

        if not api_url or not api_key:
            res = LlmGatewayCallResult(
                ok=False,
                payload=None,
                model_name="deterministic",
                status="fallback",
                latency_ms=0,
                tokens_total=0,
                error="LLM API key/URL not configured",
            )
            self._record_usage_safe(db, caller_feature, res)
            return res

        if not api_url.startswith(("http://", "https://")):
            res = LlmGatewayCallResult(
                ok=False,
                payload=None,
                model_name=model,
                status="fallback",
                latency_ms=0,
                tokens_total=0,
                error="PLUMORA_LLM_API_URL must start with http:// or https://",
            )
            self._record_usage_safe(db, caller_feature, res)
            return res

        now = time.monotonic()
        if now < cls._circuit_open_until:
            res = LlmGatewayCallResult(
                ok=False,
                payload=None,
                model_name=model,
                status="circuit_open",
                latency_ms=0,
                tokens_total=0,
                error="LLM circuit breaker is open",
            )
            self._record_usage_safe(db, caller_feature, res)
            return res

        if (
            cls._daily_requests >= self.max_daily_requests
            or cls._daily_tokens >= self.max_daily_tokens
        ):
            res = LlmGatewayCallResult(
                ok=False,
                payload=None,
                model_name=model,
                status="quota_exceeded",
                latency_ms=0,
                tokens_total=0,
                error="Daily LLM quota limit reached",
            )
            self._record_usage_safe(db, caller_feature, res)
            return res

        body = {
            "model": model,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": json.dumps(user_payload, ensure_ascii=False)},
            ],
            "temperature": temperature,
        }
        req = urllib.request.Request(  # noqa: S310
            api_url,
            data=json.dumps(body).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
            },
            method="POST",
        )
        t0 = time.monotonic()
        try:
            with urllib.request.urlopen(req, timeout=self.timeout_s) as resp:  # noqa: S310
                raw = json.loads(resp.read().decode("utf-8"))
            latency_ms = int((time.monotonic() - t0) * 1000)
            content_str = raw["choices"][0]["message"]["content"]
            parsed = json.loads(content_str)
            usage = raw.get("usage") or {}
            tokens_total = int(usage.get("total_tokens", 0))

            cls._consecutive_failures = 0
            cls._daily_requests += 1
            cls._daily_tokens += max(0, tokens_total)

            res = LlmGatewayCallResult(
                ok=True,
                payload=parsed if isinstance(parsed, dict) else {"result": parsed},
                model_name=model,
                status="llm_ok",
                latency_ms=latency_ms,
                tokens_total=tokens_total,
            )
            self._record_usage_safe(db, caller_feature, res)
            return res
        except TimeoutError as exc:
            latency_ms = int((time.monotonic() - t0) * 1000)
            cls._consecutive_failures += 1
            if cls._consecutive_failures >= cls.CIRCUIT_FAILURE_THRESHOLD:
                cls._circuit_open_until = time.monotonic() + cls.CIRCUIT_COOLDOWN_SECONDS
            res = LlmGatewayCallResult(
                ok=False,
                payload=None,
                model_name=model,
                status="timeout",
                latency_ms=latency_ms,
                tokens_total=0,
                error=str(exc),
            )
            self._record_usage_safe(db, caller_feature, res)
            return res
        except (urllib.error.URLError, OSError, KeyError, ValueError, TypeError) as exc:
            latency_ms = int((time.monotonic() - t0) * 1000)
            cls._consecutive_failures += 1
            if cls._consecutive_failures >= cls.CIRCUIT_FAILURE_THRESHOLD:
                cls._circuit_open_until = time.monotonic() + cls.CIRCUIT_COOLDOWN_SECONDS
            logger.warning("LLM Gateway fallback (%s): %s", caller_feature, exc)
            res = LlmGatewayCallResult(
                ok=False,
                payload=None,
                model_name=model,
                status="fallback",
                latency_ms=latency_ms,
                tokens_total=0,
                error=str(exc),
            )
            self._record_usage_safe(db, caller_feature, res)
            return res
