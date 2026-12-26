"""API Gateway (Port 8000) routing traffic to 4 isolated Plumora Microservices."""

from __future__ import annotations

import asyncio
import ipaddress
import os
import posixpath
import re
import time
import uuid
from collections import defaultdict, deque
from collections.abc import Awaitable, Callable
from http.cookiejar import CookieJar
from typing import Any
from urllib.parse import unquote

import httpx
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from redis.exceptions import RedisError

from app.core.config import settings, validate_production_secrets
from app.core.observability import REQUEST_ID_CTX, configure_json_logging
from app.db.redis_pool import get_redis_client
from app.middleware import apply_security_headers, register_exception_handlers

configure_json_logging("api-gateway")


class _StatelessNoOpCookieJar(CookieJar):
    """Prevent shared reverse-proxy client from storing or bleeding upstream session cookies across users."""

    def extract_cookies(self, response: Any, request: Any) -> None:
        return None

    def add_cookie_header(self, request: Any) -> None:
        return None


def build_gateway_http_client(
    transport: httpx.AsyncBaseTransport | None = None,
) -> httpx.AsyncClient:
    """Create a connection-pooled, cookie-stateless httpx.AsyncClient for API Gateway proxying."""
    client = httpx.AsyncClient(
        timeout=30.0,
        limits=httpx.Limits(max_connections=200, max_keepalive_connections=80),
        transport=transport,
    )
    client.cookies.jar = _StatelessNoOpCookieJar()
    return client


def _build_cors_origins(frontend_origin: str, app_env: str) -> list[str]:
    """Allow strictly frontend_origin in production; include Vite dev origin outside production."""
    primary = frontend_origin.strip()
    if app_env.strip().lower() == "production":
        return [primary] if primary else []
    origins = [primary] if primary else []
    if "http://localhost:5173" not in origins:
        origins.append("http://localhost:5173")
    return origins


def _resolve_upstream_timeout(full_path: str) -> float:
    """Assign route-appropriate proxy timeouts for slow Online RL and AI Copilot endpoints."""
    if full_path.endswith("/online-rl/micro-batch"):
        return 90.0
    if full_path.endswith("/copilot/draft-concept"):
        return 95.0
    return 30.0


_IS_PROD = settings.app_env.strip().lower() == "production"
validate_production_secrets(settings, check_database=False)
app = FastAPI(
    title="Plumora API Gateway",
    version="4.0.0",
    description="Unified BFF / Reverse-Proxy Gateway for Plumora 4-Microservice Architecture",
    docs_url=None if _IS_PROD else "/docs",
    redoc_url=None if _IS_PROD else "/redoc",
    openapi_url=None if _IS_PROD else "/openapi.json",
)
register_exception_handlers(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_build_cors_origins(settings.frontend_origin, settings.app_env),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-CSRF-Token", "Idempotency-Key", "X-Request-ID"],
    expose_headers=["X-Request-ID"],
)

_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")
_MEM_RATE_BUCKETS: dict[str, deque[float]] = defaultdict(deque)
_DOMAIN_ASSESS_RE = re.compile(
    r"^/api/v2/domains/[^/]+/(?:placement(?:/.*)?|learning-path(?:/.*)?|concepts/[^/]+/playbook/complete)$"
)
_LLM_SUBMIT_RE = re.compile(
    r"^/api/v2/(?:assessments/[^/]+/submit|concepts/[^/]+/engineering-lab/review-submit)$"
)
_DEFAULT_TRUSTED_PROXY_CIDRS = "127.0.0.1/32,::1/128,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16"


def _is_trusted_proxy(ip_str: str) -> bool:
    try:
        ip_obj = ipaddress.ip_address(ip_str.strip())
    except ValueError:
        return False
    raw_cidrs = os.environ.get("TRUSTED_PROXY_IPS", _DEFAULT_TRUSTED_PROXY_CIDRS)
    for token in raw_cidrs.split(","):
        cidr = token.strip()
        if not cidr:
            continue
        try:
            if "/" in cidr:
                if ip_obj in ipaddress.ip_network(cidr, strict=False):
                    return True
            elif ip_obj == ipaddress.ip_address(cidr):
                return True
        except ValueError:
            continue
    return False


def _extract_client_ip(request: Request) -> str:
    peer_ip = request.client.host if request.client else "unknown"
    xff = request.headers.get("x-forwarded-for")
    if xff and peer_ip != "unknown" and _is_trusted_proxy(peer_ip):
        hops = [h.strip() for h in xff.split(",") if h.strip()]
        for hop in reversed(hops):
            if not _is_trusted_proxy(hop):
                return hop
        if hops:
            return hops[0]
    return peer_ip


def _normalize_rate_limit_path(raw_path: str) -> str:
    """Normalize trailing/repeated slashes and percent-encoding before rate-limit rule matching."""
    no_query = raw_path.split("?", 1)[0]
    decoded = unquote(no_query)
    collapsed = "/" + decoded.lstrip("/")
    normalized = posixpath.normpath(collapsed)
    return normalized.rstrip("/") or "/"


def _match_rate_limit_rule(path: str) -> tuple[str, int, str] | None:
    if path in (
        "/api/v1/auth/login",
        "/api/v1/auth/register",
        "/api/v1/auth/verify-email",
        "/api/v1/auth/resend-verification",
    ):
        return (
            "auth",
            int(os.environ.get("GATEWAY_AUTH_RATE_LIMIT_PER_MIN", "20")),
            "Too many authentication requests. Please retry later.",
        )
    if path.startswith("/api/v2/concepts/") and (
        path.endswith("/code-sandbox/submit") or path.endswith("/code-sandbox/run")
    ):
        return (
            "sandbox",
            int(os.environ.get("GATEWAY_SANDBOX_RATE_LIMIT_PER_MIN", "30")),
            "Too many Code Sandbox submissions. Please retry later.",
        )
    if _LLM_SUBMIT_RE.fullmatch(path):
        return (
            "llm_submit",
            int(os.environ.get("GATEWAY_LLM_SUBMIT_RATE_LIMIT_PER_MIN", "25")),
            "Too many assessment/review submissions. Please retry later.",
        )
    if path.endswith("/copilot/draft-concept"):
        return (
            "copilot",
            int(os.environ.get("GATEWAY_COPILOT_RATE_LIMIT_PER_MIN", "6")),
            "Too many AI Copilot draft requests. Please retry later.",
        )
    return None


def _check_sliding_window_rate_limit(bucket_key: str, limit: int, window_s: int = 60) -> tuple[bool, int]:
    """Return (allowed, retry_after_s) using Redis ZSET sliding window with in-memory fallback."""
    if limit <= 0:
        return True, 0
    now = time.time()
    cutoff = now - window_s
    member = f"{now:.6f}:{uuid.uuid4().hex[:8]}"
    try:
        client = get_redis_client(decode_responses=True, socket_timeout=0.2)
        pipe = client.pipeline()
        pipe.zremrangebyscore(bucket_key, 0, cutoff)
        pipe.zcard(bucket_key)
        _, current_count = pipe.execute()
        if int(current_count) >= limit:
            oldest = client.zrange(bucket_key, 0, 0, withscores=True)
            retry_after = max(1, int(window_s - (now - float(oldest[0][1])))) if oldest else window_s
            return False, retry_after
        pipe2 = client.pipeline()
        pipe2.zadd(bucket_key, {member: now})
        pipe2.expire(bucket_key, window_s + 5)
        pipe2.execute()
        return True, 0
    except RedisError:
        dq = _MEM_RATE_BUCKETS[bucket_key]
        while dq and dq[0] <= cutoff:
            dq.popleft()
        if len(dq) >= limit:
            retry_after = max(1, int(window_s - (now - dq[0])))
            return False, retry_after
        dq.append(now)
        return True, 0

_GATEWAY_CLIENT = build_gateway_http_client()

_HOP_BY_HOP_HEADERS: frozenset[str] = frozenset(
    {
        "connection",
        "keep-alive",
        "proxy-authenticate",
        "proxy-authorization",
        "te",
        "trailers",
        "transfer-encoding",
        "upgrade",
        "content-length",
        "content-encoding",
    }
)

AUTH_URL = os.environ.get("AUTH_SERVICE_URL", "http://user-auth-service:8001")
CONTENT_URL = os.environ.get("CONTENT_SERVICE_URL", "http://content-kg-service:8002")
ASSESS_URL = os.environ.get("ASSESSMENT_SERVICE_URL", "http://assessment-grader-service:8003")
REC_URL = os.environ.get("RECOMMENDATION_SERVICE_URL", "http://recommendation-ai-service:8004")


@app.middleware("http")
async def security_headers_middleware(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    """Attach X-Request-ID, enforce sliding-window rate limits, and set mandatory security headers."""
    incoming_rid = request.headers.get("x-request-id", "").strip()
    request_id = incoming_rid if _REQUEST_ID_RE.fullmatch(incoming_rid) else str(uuid.uuid4())
    request.state.request_id = request_id
    rid_tok = REQUEST_ID_CTX.set(request_id)
    try:
        if request.method == "POST":
            rule = _match_rate_limit_rule(_normalize_rate_limit_path(request.url.path))
            if rule is not None:
                bucket_prefix, limit_val, err_msg = rule
                client_ip = _extract_client_ip(request)
                allowed, retry_after = await asyncio.to_thread(
                    _check_sliding_window_rate_limit,
                    f"plumora:rl:{bucket_prefix}:{client_ip}",
                    limit_val,
                    60,
                )
                if not allowed:
                    return JSONResponse(
                        status_code=429,
                        content={
                            "detail": {
                                "error_code": "RATE_LIMITED",
                                "message": err_msg,
                            }
                        },
                        headers={"Retry-After": str(retry_after), "X-Request-ID": request_id},
                    )

        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return apply_security_headers(request, response)
    finally:
        REQUEST_ID_CTX.reset(rid_tok)


def _resolve_upstream(path: str) -> str | None:
    """Route /api/v1/auth/* and /api/v2/* to their owning microservice; reject removed v1 routes."""
    if path.startswith(("/api/v1/auth", "/api/v2/admin/users")):
        return AUTH_URL
    if path.startswith("/api/v1/"):
        return None
    if path.startswith(("/api/v2/expert", "/api/v2/goal-blueprints")) or (
        path.startswith("/api/v2/domains") and not _DOMAIN_ASSESS_RE.fullmatch(path)
    ):
        return CONTENT_URL
    if path.startswith(("/api/v2/recommendations", "/api/v2/admin", "/api/v2/backoffice")):
        return REC_URL
    if path.startswith(
        (
            "/api/v2/assessments",
            "/api/v2/attempts",
            "/api/v2/concepts",
            "/api/v2/domains",
            "/api/v2/learning-paths",
            "/api/v2/onboarding",
            "/api/v2/notifications",
        )
    ):
        return ASSESS_URL
    return None


async def _probe_service(url: str) -> str:
    try:
        resp = await _GATEWAY_CLIENT.get(f"{url.rstrip('/')}/health/ready", timeout=2.0)
        return "up" if 200 <= resp.status_code < 300 else "degraded"
    except httpx.HTTPError:
        return "down"


@app.get("/api/v1/health")
async def aggregated_health() -> JSONResponse:
    """Aggregate downstream microservice health probes at the API Gateway edge."""
    probes = await asyncio.gather(
        _probe_service(AUTH_URL),
        _probe_service(CONTENT_URL),
        _probe_service(ASSESS_URL),
        _probe_service(REC_URL),
    )
    services_status = {
        "auth": probes[0],
        "content_kg": probes[1],
        "assessment_grader": probes[2],
        "recommendation_ai": probes[3],
    }
    overall = "ok" if all(v == "up" for v in services_status.values()) else "degraded"
    return JSONResponse(
        status_code=200 if overall == "ok" else 503,
        content={
            "status": overall,
            "mode": "microservices",
            "services": services_status,
        },
    )


@app.api_route("/api/{rest:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH"])
async def proxy_api(request: Request, rest: str) -> Response:
    """Reverse-proxy /api/* requests to the responsible microservice, preserving multi Set-Cookie headers."""
    raw_path_bytes = request.scope.get("raw_path")
    raw_path_str = (
        raw_path_bytes.decode("latin-1", errors="replace")
        if isinstance(raw_path_bytes, (bytes, bytearray))
        else request.url.path
    )
    raw_no_query = raw_path_str.split("?", 1)[0]
    decoded_once = unquote(raw_no_query)
    fully_decoded = decoded_once
    for _ in range(4):
        nxt = unquote(fully_decoded)
        if nxt == fully_decoded:
            break
        fully_decoded = nxt

    # Block multi-layer percent-encoding (%25...), path traversal, backslashes, or control chars before routing
    segments = [seg for seg in fully_decoded.split("/") if seg]
    rest_segments = [seg for seg in rest.split("/") if seg]
    if (
        "%" in decoded_once
        or "%" in rest
        or "\\" in fully_decoded
        or any(ord(ch) < 32 for ch in fully_decoded)
        or any(seg in (".", "..") for seg in segments)
        or any(seg in (".", "..") for seg in rest_segments)
    ):
        return JSONResponse(
            status_code=400,
            content={
                "detail": {
                    "error_code": "INVALID_PATH",
                    "message": "Path traversal or multi-encoded path segments are not allowed.",
                }
            },
        )

    full_path = posixpath.normpath(f"/api/{rest.lstrip('/')}")
    if not full_path.startswith("/api/"):
        return JSONResponse(
            status_code=400,
            content={
                "detail": {
                    "error_code": "INVALID_PATH",
                    "message": "Normalized path must stay within /api/.",
                }
            },
        )

    norm_segments = [seg for seg in full_path.split("/") if seg]
    if any(seg.lower() == "internal" for seg in norm_segments) or full_path.lower().startswith(
        "/api/v2/internal"
    ):
        return JSONResponse(
            status_code=403,
            content={
                "detail": {
                    "error_code": "INTERNAL_ENDPOINT_FORBIDDEN",
                    "message": "Internal endpoints are not publicly accessible.",
                }
            },
        )
    upstream = _resolve_upstream(full_path)
    if upstream is None:
        return JSONResponse(
            status_code=404,
            content={
                "detail": {
                    "error_code": "ROUTE_NOT_FOUND",
                    "message": f"API route '{full_path}' does not exist.",
                }
            },
        )

    target_url = f"{upstream}{full_path}"
    if request.url.query:
        target_url = f"{target_url}?{request.url.query}"

    body = await request.body()
    req_headers = [
        (k, v)
        for k, v in request.headers.raw
        if k.decode("latin-1").lower() not in {"host", "content-length", "x-request-id"}
    ]
    req_headers.append((b"x-request-id", str(getattr(request.state, "request_id", "")).encode("latin-1")))
    upstream_timeout = _resolve_upstream_timeout(full_path)
    try:
        resp = await _GATEWAY_CLIENT.request(
            method=request.method,
            url=target_url,
            headers=req_headers,
            content=body,
            timeout=upstream_timeout,
        )
    except httpx.TimeoutException:
        return JSONResponse(
            status_code=504,
            content={
                "detail": {
                    "error_code": "UPSTREAM_TIMEOUT",
                    "message": "Upstream microservice timed out.",
                }
            },
        )
    except httpx.HTTPError:
        return JSONResponse(
            status_code=502,
            content={
                "detail": {
                    "error_code": "UPSTREAM_UNAVAILABLE",
                    "message": "Upstream microservice is temporarily unavailable.",
                }
            },
        )

    out = Response(content=resp.content, status_code=resp.status_code)
    for k, v in resp.headers.multi_items():
        if k.lower() not in _HOP_BY_HOP_HEADERS:
            out.headers.append(k, v)
    return out
