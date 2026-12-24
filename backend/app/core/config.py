"""Configuration settings for Plumora FastAPI Modular Monolith."""

from __future__ import annotations

import logging
import secrets
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger(__name__)
REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env.local."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env", ".env.local", "../.env.local"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    api_host: str = "127.0.0.1"
    api_port: int = 8000
    frontend_origin: str = "http://127.0.0.1:5173"
    jwt_secret_key: str = ""

    database_url: str = (
        "postgresql+psycopg://plumora_app:plumora_dev_pass_local_only@127.0.0.1:5432/plumora_dev"
    )
    redis_url: str = "redis://127.0.0.1:6379/0"
    redis_state_ttl_seconds: int = 3600

    session_cookie_name: str = "__Host-plumora_session"
    enable_dev_presets: bool = False
    rl_checkpoint_path: str = str(REPO_ROOT / "rl" / "artifacts" / "gnn_ppo_v6_1_base.zip")
    rl_manifest_path: str = str(REPO_ROOT / "rl" / "artifacts" / "manifest_v6_1.json")

    # v5.1 Email Delivery (Gmail SMTP STARTTLS + Google App Password) & OAuth 2.0 PKCE
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_name: str = "Plumora Learning"
    oauth_google_client_id: str = ""
    oauth_google_client_secret: str = ""
    oauth_github_client_id: str = ""
    oauth_github_client_secret: str = ""
    default_learner_cohort: str = "standard"
    pilot_invite_code: str = ""
    allow_local_register: bool = True
    require_pilot_invite_code: bool = False

    @property
    def cookie_secure(self) -> bool:
        """Only require HTTPS Secure flag in production per RFC 6265bis."""
        return self.app_env.strip().lower() == "production"

    @property
    def effective_session_cookie_name(self) -> str:
        """__Host- prefix is strictly required by browser standards to have Secure flag over HTTPS.

        In development / local testing (HTTP), using '__Host-' causes browsers to reject the cookie.
        We dynamically use '__Host-plumora_session' in production (HTTPS) and 'plumora_session' in dev/test.
        """
        if self.cookie_secure:
            return "__Host-plumora_session"
        return "plumora_session"


def _is_placeholder_secret(value: str) -> bool:
    """Return True if a secret value still contains an unreplaced CHANGE_ME template marker."""
    norm = value.strip().lower()
    return norm.startswith("change_me") or "change_me_" in norm


def resolve_jwt_secret(app_settings: Settings | None = None) -> str:
    """Resolve JWT secret safely from resolved Settings as single source of truth.

    Priority order:
    1. Process environment variables
    2. .env.local / .env files
    3. jwt_secret.txt (if present)

    In production: strictly refuses to start if secret is missing, placeholder, or < 32 chars.
    In development: generates an ephemeral instance-isolated secret with warning.
    """
    resolved_settings = app_settings if app_settings is not None else Settings()
    secret = resolved_settings.jwt_secret_key.strip()

    if not secret:
        secret_file = Path("jwt_secret.txt")
        if secret_file.exists():
            file_secret = secret_file.read_text(encoding="utf-8").strip()
            if file_secret:
                secret = file_secret

    if resolved_settings.app_env.strip().lower() == "production":
        if not secret:
            raise RuntimeError("JWT_SECRET_KEY must be set in production environment.")
        if len(secret) < 32:
            raise RuntimeError("JWT_SECRET_KEY in production must be at least 32 characters long.")
        if secret.startswith("plumora_local_dev_secret_key"):
            raise RuntimeError("Default development JWT_SECRET_KEY is forbidden in production.")
        if _is_placeholder_secret(secret):
            raise RuntimeError("Placeholder CHANGE_ME JWT_SECRET_KEY is forbidden in production.")
        return secret

    if secret:
        return secret

    logger.warning("Generating ephemeral secret for development/testing. Instance-isolated!")
    return secrets.token_hex(32)


def validate_production_secrets(
    app_settings: Settings | None = None,
    *,
    check_database: bool = True,
) -> None:
    """Fail fast at startup if production uses default dev/placeholder DB passwords or JWT secrets."""
    resolved_settings = app_settings if app_settings is not None else Settings()
    if resolved_settings.app_env.strip().lower() != "production":
        return
    resolve_jwt_secret(resolved_settings)
    if check_database:
        lower_db_url = resolved_settings.database_url.lower()
        forbidden_db_tokens = ("plumora_dev_pass_local_only", "plumora_dev_pass_change_me", "change_me")
        if any(tok in lower_db_url for tok in forbidden_db_tokens):
            raise RuntimeError("Default or placeholder database password is forbidden in production.")


settings = Settings()
