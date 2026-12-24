"""user-auth-service (Port 8001, schema: auth_svc)."""

from fastapi import FastAPI

from app.core.config import settings
from app.modules.auth.router import admin_users_router
from app.modules.auth.router import router as auth_router
from services._runtime import register_common_middleware_and_handlers, register_health_routes

_IS_PROD = settings.app_env.strip().lower() == "production"
app = FastAPI(
    title="Plumora user-auth-service",
    version="2.0.0",
    docs_url=None if _IS_PROD else "/docs",
    redoc_url=None if _IS_PROD else "/redoc",
    openapi_url=None if _IS_PROD else "/openapi.json",
)
register_common_middleware_and_handlers(app, service_name="user-auth-service")
register_health_routes(app, service_name="user-auth-service", schema_name="auth_svc")
app.include_router(auth_router)
app.include_router(admin_users_router)
