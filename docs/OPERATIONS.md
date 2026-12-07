# Operations

## Configuration

Copy `.env.example` to `.env`. Never commit `.env`.

| Variable | Default | Notes |
|---|---|---|
| `ENVIRONMENT` | `development` | Set `production` to require migrations and enforce secret validation |
| `DATABASE_URL` | `sqlite:///./aegis.db` | PostgreSQL URL in Docker/deployed environments |
| `SECRET_KEY` | development placeholder | Must be replaced in production |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` | Token lifetime |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated exact origins |
| `MAX_UPLOAD_BYTES` | `1048576` | Upload cap |
| `POSTGRES_PASSWORD` | Compose local fallback | Set a real password outside throwaway local use |
| `TEST_DATABASE_URL` | empty | Disposable PostgreSQL database for integration tests |

`NEXT_PUBLIC_API_URL` is a frontend build-time variable. There are no external AI provider settings.

## Local SQLite

```bash
cd backend
uvicorn app.main:app --reload --port 8000
```

Development mode bootstraps schema automatically.

## Docker / PostgreSQL

```bash
cp .env.example .env
# Set SECRET_KEY and POSTGRES_PASSWORD.
docker compose up --build
```

Startup order: PostgreSQL health check → Alembic migration job → API readiness check → frontend.

Manual migration commands:

```bash
cd backend
export DATABASE_URL=postgresql+psycopg2://aegis:password@localhost:5432/aegis
alembic upgrade head
alembic downgrade base  # destructive; disposable environments only
```

## Health checks

```bash
curl http://localhost:8000/health/live
curl http://localhost:8000/health/ready
```

Readiness executes `SELECT 1`. Liveness does not depend on the database.

## Deployment checklist

1. Use a managed PostgreSQL database and least-privilege credentials.
2. Run `alembic upgrade head` as a controlled deployment job.
3. Set a high-entropy secret and exact CORS origins.
4. Serve over HTTPS and restrict network access.
5. Configure log aggregation without document bodies or tokens.
6. Add ingress/API rate limiting.
7. Configure encrypted backups and test restoration.
8. Follow the [local-only policy](LOCAL_ONLY.md) and avoid third-party session replay/analytics on authenticated pages.

## Current limitations

The Compose deployment is single-instance. Automated backups, rollback automation, horizontal scaling, and production alerting are not yet implemented. Those gaps are explicit in the roadmap.
