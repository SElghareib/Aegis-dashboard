import logging
import time

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from .core.config import get_settings
from .core.database import Base, SessionLocal, engine, get_db
from .routers import approvals, auth, documents, integrations, runs, workspaces

settings = get_settings()
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

# Local development and tests are zero-configuration. Production runs Alembic explicitly.
if not settings.is_production:
    Base.metadata.create_all(bind=engine)

# The downloadable Compose demo is ready to use on first boot. Keep this opt-in
# to ENVIRONMENT=demo so deployed production instances never create sample users
# or synthetic business data implicitly.
if settings.ENVIRONMENT.strip().lower() == "demo":
    from scripts.seed_demo import seed_demo_data

    with SessionLocal() as seed_session:
        try:
            seeded = seed_demo_data(seed_session)
            seed_session.commit()
            logging.info("Aegis demo data ready: %s", seeded)
        except Exception:
            seed_session.rollback()
            logging.exception("Aegis demo initialization failed")
            raise

app = FastAPI(
    title=settings.APP_NAME,
    version="0.2.0",
    description="Private, grounded AI knowledge workspace",
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None if settings.is_production else "/redoc",
    openapi_url=None if settings.is_production else "/openapi.json",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
app.include_router(integrations.router, prefix=settings.API_V1_PREFIX)
app.include_router(workspaces.router, prefix=settings.API_V1_PREFIX)
app.include_router(documents.router, prefix=settings.API_V1_PREFIX)
app.include_router(runs.router, prefix=settings.API_V1_PREFIX)
app.include_router(approvals.router, prefix=settings.API_V1_PREFIX)


@app.middleware("http")
async def request_context(request: Request, call_next):
    started = time.perf_counter()
    response = await call_next(request)
    response.headers["X-Process-Time-Ms"] = str(round((time.perf_counter() - started) * 1000, 2))
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if request.url.path.startswith(settings.API_V1_PREFIX):
        response.headers["Cache-Control"] = "no-store"
    if request.url.scheme == "https":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


@app.exception_handler(SQLAlchemyError)
async def database_error(request: Request, exc: SQLAlchemyError):
    logging.exception("Database request failed: %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "A database error occurred"})


@app.get("/health/live")
def live():
    return {"status": "alive"}


@app.get("/health/ready")
def ready(db=Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ready"}


@app.get("/")
def root():
    return {"name": settings.APP_NAME, "version": app.version, "docs": None if settings.is_production else "/docs"}
