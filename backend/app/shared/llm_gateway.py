"""Shared LLM Gateway Adapter with timeout, circuit breaker, daily quota guard & deterministic fallback (D-45)."""

from __future__ import annotations

import json
import logging
import os
import re
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from redis.exceptions import RedisError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.db.redis_pool import get_redis_client

logger = logging.getLogger(__name__)
_JSON_FENCE_RE = re.compile(r"^\s*```(?:json)?\s*\n?(.*?)\n?\s*```\s*$", re.DOTALL | re.IGNORECASE)
_QUERY_SECRET_RE = re.compile(r"(key|token|secret|api_key)=[^&\s]+", re.IGNORECASE)
_BEARER_SECRET_RE = re.compile(r"Bearer\s+\S+", re.IGNORECASE)


def _sanitize_error_summary(raw_error: str | None, api_key: str = "") -> str | None:
    """Return a concise secret-safe error summary (max 240 chars) for llm_usage_logs."""
    if not raw_error:
        return None
    cleaned = str(raw_error).strip()
    if api_key:
        cleaned = cleaned.replace(api_key, "[REDACTED]")
    cleaned = _QUERY_SECRET_RE.sub(r"\1=[REDACTED]", cleaned)
    cleaned = _BEARER_SECRET_RE.sub("Bearer [REDACTED]", cleaned)
    cleaned = " ".join(cleaned.split())
    return cleaned[:240] if cleaned else None


def _open_llm_redis() -> Any:
    return get_redis_client(decode_responses=True, socket_timeout=0.2)


def _strip_json_code_fence(raw_text: str) -> str:
    m = _JSON_FENCE_RE.match(raw_text)
    return m.group(1).strip() if m else raw_text.strip()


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

    def __init__(
        self,
        timeout_s: float | None = None,
        *,
        max_tokens: int | None = None,
        reasoning_effort: str | None = None,
        model_override: str | None = None,
    ) -> None:
        if timeout_s is not None:
            self.timeout_s = float(timeout_s)
        else:
            self.timeout_s = float(os.environ.get("PLUMORA_LLM_TIMEOUT_S", "8.0"))
        self.max_tokens = max_tokens
        self.reasoning_effort = reasoning_effort
        self.model_override = model_override.strip() if model_override else None
        self.max_daily_requests = int(os.environ.get("PLUMORA_LLM_DAILY_REQ_LIMIT", "500"))
        self.max_daily_tokens = int(os.environ.get("PLUMORA_LLM_DAILY_TOKEN_LIMIT", "250000"))

    @classmethod
    def reset_runtime_state(cls) -> None:
        """Reset in-memory and Redis circuit breaker and quota counters (used by tests)."""
        cls._consecutive_failures = 0
        cls._circuit_open_until = 0.0
        today = datetime.now(UTC).strftime("%Y-%m-%d")
        cls._quota_day = ""
        cls._daily_requests = 0
        cls._daily_tokens = 0
        try:
            client = _open_llm_redis()
            try:
                client.delete(
                    f"plumora:llm:quota:req:{today}",
                    f"plumora:llm:quota:tok:{today}",
                    "plumora:llm:circuit_open_until",
                    "plumora:llm:consecutive_failures",
                )
            finally:
                client.close()
        except (RedisError, OSError):
            pass

    @classmethod
    def _roll_daily_quota(cls) -> None:
        today = datetime.now(UTC).strftime("%Y-%m-%d")
        if cls._quota_day != today:
            cls._quota_day = today
            cls._daily_requests = 0
            cls._daily_tokens = 0

    @classmethod
    def _read_shared_quota(cls) -> tuple[int, int]:
        cls._roll_daily_quota()
        today = cls._quota_day
        try:
            client = _open_llm_redis()
            try:
                req_raw = client.get(f"plumora:llm:quota:req:{today}")
                tok_raw = client.get(f"plumora:llm:quota:tok:{today}")
                if req_raw is not None or tok_raw is not None:
                    return max(cls._daily_requests, int(req_raw or 0)), max(cls._daily_tokens, int(tok_raw or 0))
            finally:
                client.close()
        except (RedisError, OSError, ValueError):
            pass
        return cls._daily_requests, cls._daily_tokens

    @classmethod
    def _record_shared_usage(cls, tokens_total: int) -> None:
        cls._roll_daily_quota()
        today = cls._quota_day
        cls._consecutive_failures = 0
        cls._circuit_open_until = 0.0
        cls._daily_requests += 1
        cls._daily_tokens += max(0, tokens_total)
        try:
            client = _open_llm_redis()
            try:
                req_k = f"plumora:llm:quota:req:{today}"
                tok_k = f"plumora:llm:quota:tok:{today}"
                client.incrby(req_k, 1)
                client.expire(req_k, 172800)
                if tokens_total > 0:
                    client.incrby(tok_k, int(tokens_total))
                    client.expire(tok_k, 172800)
                client.delete("plumora:llm:consecutive_failures", "plumora:llm:circuit_open_until")
            finally:
                client.close()
        except (RedisError, OSError):
            pass

    @classmethod
    def reset_circuit_breaker(cls) -> None:
        """Reset only Redis & local circuit breaker keys, preserving daily quota counters."""
        cls._consecutive_failures = 0
        cls._circuit_open_until = 0.0
        try:
            client = _open_llm_redis()
            try:
                client.delete(
                    "plumora:llm:circuit_open_until",
                    "plumora:llm:consecutive_failures",
                )
            finally:
                client.close()
        except (RedisError, OSError):
            pass

    @classmethod
    def _read_shared_circuit(cls) -> tuple[bool, int, int]:
        """Return (circuit_open, consecutive_failures, cooldown_remaining_s) synced via Redis.

        When Redis is reachable, it is authoritative so cross-process reset-circuit clears
        stale in-memory state immediately on every microservice.
        """
        now_epoch = time.time()
        try:
            client = _open_llm_redis()
            try:
                f_raw = client.get("plumora:llm:consecutive_failures")
                u_raw = client.get("plumora:llm:circuit_open_until")
                fails = int(f_raw) if f_raw is not None else 0
                open_until = float(u_raw) if u_raw is not None else 0.0
                cls._consecutive_failures = fails
                cls._circuit_open_until = open_until
                remaining = max(0, int(open_until - now_epoch)) if open_until > now_epoch else 0
                return (open_until > now_epoch), fails, remaining
            finally:
                client.close()
        except (RedisError, OSError, ValueError):
            pass
        fails = cls._consecutive_failures
        open_until = cls._circuit_open_until
        remaining = max(0, int(open_until - now_epoch)) if open_until > now_epoch else 0
        return (open_until > now_epoch), fails, remaining

    @classmethod
    def _record_shared_failure(cls) -> None:
        """Increment failure counter & open shared circuit breaker across microservices."""
        now_epoch = time.time()
        fails = cls._consecutive_failures + 1
        try:
            client = _open_llm_redis()
            try:
                r_fails = int(client.incr("plumora:llm:consecutive_failures"))
                fails = r_fails
                ttl = int(cls.CIRCUIT_COOLDOWN_SECONDS) + 30
                client.expire("plumora:llm:consecutive_failures", ttl)
                cls._consecutive_failures = fails
                if fails >= cls.CIRCUIT_FAILURE_THRESHOLD:
                    open_until = now_epoch + cls.CIRCUIT_COOLDOWN_SECONDS
                    cls._circuit_open_until = open_until
                    client.set("plumora:llm:circuit_open_until", str(open_until), ex=ttl)
                return
            finally:
                client.close()
        except (RedisError, OSError, ValueError):
            pass
        cls._consecutive_failures = fails
        if fails >= cls.CIRCUIT_FAILURE_THRESHOLD:
            cls._circuit_open_until = now_epoch + cls.CIRCUIT_COOLDOWN_SECONDS

    @classmethod
    def get_runtime_health(cls) -> dict[str, Any]:
        """Return safe non-secret LLM Gateway status for Admin LLM Monitor."""
        used_req, used_tok = cls._read_shared_quota()
        circuit_open, failures, cooldown_remaining = cls._read_shared_circuit()
        api_url = os.environ.get("PLUMORA_LLM_API_URL", "").strip()
        api_key = os.environ.get("PLUMORA_LLM_API_KEY", "").strip()
        model = os.environ.get("PLUMORA_LLM_MODEL", "gemini-3.8-flash").strip() or "gemini-3.8-flash"
        return {
            "configured": bool(api_url and api_key),
            "model_name": model,
            "grader_model": os.environ.get("PLUMORA_LLM_GRADER_MODEL", "").strip() or model,
            "copilot_model": os.environ.get("PLUMORA_LLM_COPILOT_MODEL", "").strip() or model,
            "pregate_enabled": os.environ.get("PLUMORA_LLM_PREGATE_ENABLED", "true").lower() != "false",
            "timeout_s": float(os.environ.get("PLUMORA_LLM_TIMEOUT_S", "8.0")),
            "circuit_open": circuit_open,
            "circuit_cooldown_remaining_s": cooldown_remaining,
            "consecutive_failures": failures,
            "daily_requests_used": used_req,
            "daily_tokens_used": used_tok,
            "daily_request_limit": int(os.environ.get("PLUMORA_LLM_DAILY_REQ_LIMIT", "500")),
            "daily_token_limit": int(os.environ.get("PLUMORA_LLM_DAILY_TOKEN_LIMIT", "250000")),
        }

    def _record_usage_safe(
        self,
        db: Session | None,
        caller_feature: str,
        res: LlmGatewayCallResult,
        *,
        api_key: str = "",
    ) -> None:
        """Write to rec_ai_svc.llm_usage_logs locally if privileged, else forward via internal REST."""
        safe_err = _sanitize_error_summary(res.error, api_key=api_key)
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
                                error_summary=safe_err,
                            )
                        )
                    return
            except SQLAlchemyError:
                pass

        from app.shared.events.internal_client import record_llm_usage_internal

        fwd_kwargs: dict[str, Any] = {
            "caller_feature": caller_feature,
            "model_name": res.model_name,
            "status": res.status,
            "latency_ms": res.latency_ms,
            "tokens_total": res.tokens_total,
        }
        if safe_err is not None:
            fwd_kwargs["error_summary"] = safe_err
        record_llm_usage_internal(**fwd_kwargs)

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
        model = (
            self.model_override or os.environ.get("PLUMORA_LLM_MODEL", "gemini-3.8-flash")
        ).strip() or "gemini-3.8-flash"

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

        circuit_open, _, cooldown_remaining = cls._read_shared_circuit()
        if circuit_open:
            res = LlmGatewayCallResult(
                ok=False,
                payload=None,
                model_name=model,
                status="circuit_open",
                latency_ms=0,
                tokens_total=0,
                error=f"LLM circuit breaker is open ({cooldown_remaining}s remaining)",
            )
            self._record_usage_safe(db, caller_feature, res, api_key=api_key)
            return res

        used_req, used_tok = cls._read_shared_quota()
        if (
            used_req >= self.max_daily_requests
            or used_tok >= self.max_daily_tokens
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
            self._record_usage_safe(db, caller_feature, res, api_key=api_key)
            return res

        body: dict[str, Any] = {
            "model": model,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": json.dumps(user_payload, ensure_ascii=False)},
            ],
            "temperature": temperature,
        }
        if self.max_tokens is not None and self.max_tokens > 0:
            body["max_tokens"] = int(self.max_tokens)
        if self.reasoning_effort:
            body["reasoning_effort"] = self.reasoning_effort

        def _send_http(payload_dict: dict[str, Any]) -> dict[str, Any]:
            req = urllib.request.Request(  # noqa: S310
                api_url,
                data=json.dumps(payload_dict).encode("utf-8"),
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {api_key}",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=self.timeout_s) as resp:  # noqa: S310
                return dict(json.loads(resp.read().decode("utf-8")))

        t0 = time.monotonic()
        try:
            try:
                raw = _send_http(body)
            except urllib.error.HTTPError as http_exc:
                if http_exc.code == 400 and "reasoning_effort" in body:
                    logger.warning("LLM endpoint rejected reasoning_effort (HTTP 400); retrying without it.")
                    retry_body = {k: v for k, v in body.items() if k != "reasoning_effort"}
                    raw = _send_http(retry_body)
                else:
                    raise
            latency_ms = int((time.monotonic() - t0) * 1000)
            choice0 = (raw.get("choices") or [{}])[0]
            msg0 = choice0.get("message") or {}
            raw_content = msg0.get("content")
            if not isinstance(raw_content, str) or not raw_content.strip():
                finish_reason = str(choice0.get("finish_reason") or "unknown")
                raise ValueError(f"Empty LLM response content (finish_reason={finish_reason})")
            content_str = _strip_json_code_fence(raw_content)
            parsed = json.loads(content_str)
            usage = raw.get("usage") or {}
            tokens_total = int(
                usage.get("total_tokens")
                or (int(usage.get("prompt_tokens") or 0) + int(usage.get("completion_tokens") or 0))
            )

            cls._record_shared_usage(tokens_total)

            res = LlmGatewayCallResult(
                ok=True,
                payload=parsed if isinstance(parsed, dict) else {"result": parsed},
                model_name=model,
                status="llm_ok",
                latency_ms=latency_ms,
                tokens_total=tokens_total,
            )
            self._record_usage_safe(db, caller_feature, res, api_key=api_key)
            return res
        except TimeoutError as exc:
            latency_ms = int((time.monotonic() - t0) * 1000)
            cls._record_shared_failure()
            safe_err = _sanitize_error_summary(f"Timeout after {self.timeout_s:.1f}s: {exc}", api_key=api_key)
            res = LlmGatewayCallResult(
                ok=False,
                payload=None,
                model_name=model,
                status="timeout",
                latency_ms=latency_ms,
                tokens_total=0,
                error=safe_err,
            )
            self._record_usage_safe(db, caller_feature, res, api_key=api_key)
            return res
        except urllib.error.HTTPError as exc:
            latency_ms = int((time.monotonic() - t0) * 1000)
            cls._record_shared_failure()
            err_msg = _sanitize_error_summary(f"HTTP {exc.code} {exc.reason}", api_key=api_key)
            logger.warning("LLM Gateway HTTP error (%s): %s", caller_feature, err_msg)
            res = LlmGatewayCallResult(
                ok=False,
                payload=None,
                model_name=model,
                status="fallback",
                latency_ms=latency_ms,
                tokens_total=0,
                error=err_msg,
            )
            self._record_usage_safe(db, caller_feature, res, api_key=api_key)
            return res
        except (urllib.error.URLError, OSError, KeyError, ValueError, TypeError) as exc:
            latency_ms = int((time.monotonic() - t0) * 1000)
            cls._record_shared_failure()
            if isinstance(exc, urllib.error.URLError) and (
                isinstance(exc.reason, TimeoutError) or "timed out" in str(exc.reason).lower()
            ):
                safe_err = _sanitize_error_summary(
                    f"Timeout after {self.timeout_s:.1f}s: {exc.reason}",
                    api_key=api_key,
                )
                status_val = "timeout"
            else:
                safe_err = _sanitize_error_summary(str(exc), api_key=api_key)
                status_val = "fallback"
            logger.warning("LLM Gateway %s (%s): %s", status_val, caller_feature, safe_err)
            res = LlmGatewayCallResult(
                ok=False,
                payload=None,
                model_name=model,
                status=status_val,
                latency_ms=latency_ms,
                tokens_total=0,
                error=safe_err,
            )
            self._record_usage_safe(db, caller_feature, res, api_key=api_key)
            return res
