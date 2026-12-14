from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import OperationalError

from app.api.admin import router as admin_router
from app.api.auth import router as auth_router
from app.api.chat import router as chat_router
from app.api.files import router as files_router
from app.api.public import router as public_router
from app.api.rfqs import router as rfqs_router
from app.api.supplier import router as supplier_router
from app.api.supplier_map import router as supplier_map_router
from app.api.building_photos import router as building_photos_router
from app.api.building_models import supplier_router as supplier_building_models_router, admin_router as admin_building_models_router, preview_router as building_model_preview_router
from app.core.config import get_settings
from app.core.database import check_db_connection
from app.core.cache import init_cache

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_cache(settings.redis_url)
    if settings.storage_backend == "local":
        upload_root = settings.resolved_upload_dir
        (upload_root / "public").mkdir(parents=True, exist_ok=True)
        (upload_root / "private").mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(
    title="BatiMatch AI API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(OperationalError)
async def db_operational_error_handler(_request: Request, _exc: OperationalError):
    return JSONResponse(
        status_code=503,
        content={
            "detail": "Base de données temporairement indisponible. Vérifiez que PostgreSQL est démarré."
        },
    )


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response

if settings.storage_backend == "local":
    _public_uploads = settings.resolved_upload_dir / "public"
    _public_uploads.mkdir(parents=True, exist_ok=True)
    app.mount("/uploads/public", StaticFiles(directory=str(_public_uploads)), name="public_uploads")

app.include_router(auth_router)
app.include_router(files_router)
app.include_router(public_router)
app.include_router(chat_router)
app.include_router(rfqs_router)
app.include_router(supplier_router)
app.include_router(supplier_map_router)
app.include_router(building_photos_router)
app.include_router(supplier_building_models_router)
app.include_router(admin_building_models_router)
app.include_router(building_model_preview_router)
app.include_router(admin_router)


@app.get("/api/health")
def health_check():
    db_ok, db_error = check_db_connection()
    payload = {
        "status": "ok" if db_ok else "degraded",
        "service": "batimatch-api",
        "database": "connected" if db_ok else "disconnected",
        "upload_dir": str(settings.resolved_upload_dir),
    }
    if db_error:
        payload["detail"] = db_error
    return JSONResponse(status_code=200 if db_ok else 503, content=payload)
