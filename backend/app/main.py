from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api import account, admin_extra, auth, catalog, orders, suppliers, support
from app.core.config import get_settings


def create_app() -> FastAPI:
    s = get_settings()
    app = FastAPI(title="KiteCommerce API", version="0.1.0",
                  docs_url=None if s.environment == "production" else "/docs", redoc_url=None)
    app.add_middleware(CORSMiddleware, allow_origins=s.cors_origins, allow_credentials=True,
                       allow_methods=["GET", "POST", "PATCH", "DELETE"], allow_headers=["Authorization", "Content-Type"])

    @app.middleware("http")
    async def security_headers(request, call_next):
        resp = await call_next(request)
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("X-Frame-Options", "DENY")
        resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return resp

    @app.exception_handler(Exception)
    async def unhandled(request, exc):  # never leak internals
        return JSONResponse({"detail": "Internal server error"}, status_code=500)

    @app.get("/health")
    def health():
        return {"status": "ok"}

    for r in (auth.router, account.router, support.router, support.admin, admin_extra.router, suppliers.router,
              catalog.admin, catalog.public, orders.shop, orders.admin):
        app.include_router(r, prefix="/api/v1")
    Path(s.media_dir).mkdir(parents=True, exist_ok=True)
    app.mount(s.media_url_prefix, StaticFiles(directory=s.media_dir), name="media")
    return app


app = create_app()
