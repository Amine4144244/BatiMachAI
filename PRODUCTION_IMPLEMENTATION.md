# BatiMatch AI — Production Implementation Plan (Neon PostgreSQL + Cloudflare R2)

Step-by-step engineering plan to move **BatiMatch AI** from local Docker development to production using:
- **Managed PostgreSQL:** Neon (with `pgvector`, TLS, and pooled + direct connections)
- **Object Storage:** Cloudflare R2 (separate public and private buckets)
- **Compute:** Containerized FastAPI backend + Nginx/React frontend (`docker-compose.prod.yml` behind TLS)

---

## Architecture Target

```text
Browser (HTTPS)
   │
   ├── Static SPA + /api/* SSE proxy ──▶ Nginx (frontend) ──▶ FastAPI + Uvicorn (backend)
   │                                                               │             │
   │                                        Pooled TLS (psycopg3) ─┘             ├─▶ R2 Private Bucket (supplier_doc, rfq_attachment)
   │                                                                             │    served only via GET /api/files/{id} after RBAC
   └── Public Logos & Product Photos ──▶ Cloudflare R2 Public Bucket (CDN) ◀─────┘
                                           (https://media.batimatch.ma/...)

Pre-deploy CI / Admin Job ──▶ Direct TLS ──▶ Neon PostgreSQL (alembic upgrade head + category/admin bootstrap)
```

---

## Mapbox buyer map

Supplier location storage uses migration `c7a91e42d680`. From `backend`, run `.venv/Scripts/python.exe -m alembic upgrade head` and restart the backend before using the location card on `/supplier/profile`. This migration is additive: existing suppliers have no coordinates, no consent and `unsubmitted` review status. Location approval/publication is not yet enabled. `GET/PUT/DELETE /api/supplier/location` operates only on the signed-in supplier's membership; saves set `pending`, and withdrawal clears coordinates, label, precision and consent while recording a withdrawal timestamp. Public directory/profile schemas do not expose these fields.

Validation: 25 supplier-location, supplier and public API tests passed against a separate local PostgreSQL database. Migration upgrade/downgrade/reapply checks and the frontend production build passed. The token-enabled supplier map picker still needs a browser check with a supplier account.

For isolated migration tests, explicitly set **both** `DATABASE_URL` and `DIRECT_DATABASE_URL` to the local test database URL, plus `TEST_DATABASE_URL` for pytest. Do not rely on an empty direct URL being inherited by subprocesses: it may fall back to the root `.env` value.

The buyer-only page is `/app/suppliers/map`. Its supplier list uses live verified directory data; supplier pins will be enabled after location confirmation and review are implemented.

1. Create a Mapbox account at [Mapbox](https://www.mapbox.com/) and create a public browser access token starting with `pk.`. Restrict its allowed URLs to your development origins (for example `http://localhost:5173/*`) and actual production domain. Keep the required public map/style/font read scopes. Never use an `sk.` secret token in frontend configuration.
2. Put `VITE_MAPBOX_PUBLIC_TOKEN=pk.your_public_token` in the **root** `.env`. Restart Vite after changing the file. A blank or non-public token leaves the supplier list available with a map-unavailable message.
3. For production, `docker-compose.prod.yml` passes this value as a frontend build argument. Rebuild the frontend image after changing it: `docker compose -f docker-compose.prod.yml up -d --build frontend`. It is embedded in the browser bundle, so it must be a public token.
4. Check the page as a buyer, then check logout and supplier/admin access restrictions. Verify map rendering, attribution, zoom controls, supplier profile links and mobile layout. Block Mapbox requests or disable WebGL to verify the fallback; supplier list errors have their own retry button.

Mapbox is initialized only on the map page. No geocoding, supplier coordinate inference or building models are included in this first step. See [SUPPLIER_MAP_IMPLEMENTATION.md](SUPPLIER_MAP_IMPLEMENTATION.md) for the following phases.

## Step 1 — Provision External Infrastructure

### 1.1 Neon PostgreSQL
1. Create a Neon project in the **EU region closest to Morocco and your backend server** (co-locate backend compute and Neon in the same AWS region to avoid adding 30–80 ms per SQL query).
2. Enable `pgvector` (note: [164b710bff5b_initial_schema.py](file:///c:/Project/BatiMatch/backend/alembic/versions/164b710bff5b_initial_schema.py#L23) runs `CREATE EXTENSION IF NOT EXISTS vector`).
3. Disable scale-to-zero / auto-suspend on the production compute branch to prevent cold-start timeouts.
4. Record **two** connection strings (both with `?sslmode=require`):
   - `DATABASE_URL`: Neon **pooled** (`-pooler`) URL for runtime FastAPI traffic (`postgresql+psycopg://...`).
   - `DIRECT_DATABASE_URL`: Neon **direct** (non-pooler) URL for Alembic migrations.

### 1.2 Cloudflare R2 (Two-Bucket Isolation)
Create **two** R2 buckets instead of one so private KYC documents (`supplier_doc`) can never be exposed by URL guessing:
1. `batimatch-public`:
   - Attach custom public domain (e.g. `https://media.batimatch.ma`) with Cloudflare CDN caching enabled.
   - Stores `supplier_logo` and `product_image`.
2. `batimatch-private`:
   - **Public access disabled.**
   - Stores `supplier_doc` (RC, ICE, Patente) and `rfq_attachment`.
   - Served exclusively through [files.py](file:///c:/Project/BatiMatch/backend/app/api/files.py) (`GET /api/files/{file_id}`) after `_user_can_access_private_file`.
3. Create an R2 API Token with Object Read & Write permissions scoped to those two buckets.

---

## Step 2 — Harden Settings, Cookies & Proxy Headers

### 2.1 Update [config.py](file:///c:/Project/BatiMatch/backend/app/core/config.py) and [.env.example](file:///c:/Project/BatiMatch/.env.example)
Add explicit production configuration fields:
- `environment: Literal["development", "test", "production"] = "development"`
- `direct_database_url: str | None = None`
- `cookie_secure: bool = False` (set `true` in production)
- `storage_backend: Literal["local", "r2"] = "local"`
- `r2_endpoint_url: str = ""`
- `r2_access_key_id: str = ""`
- `r2_secret_access_key: str = ""`
- `r2_public_bucket: str = ""`
- `r2_private_bucket: str = ""`
- `r2_public_base_url: str = ""` (e.g. `https://media.batimatch.ma`)
- `trusted_proxy_headers: bool = False`

Add a Pydantic `@model_validator(mode="after")` that **fails fast on startup** when `environment == "production"` if:
- `jwt_secret` equals `"dev-only-jwt-secret-change-before-production"` or is shorter than 32 characters.
- `cookie_secure` is `False`.
- `frontend_url` is `http://localhost` or `http://localhost:5173`.
- `storage_backend == "r2"` and any required `r2_*` variable is empty.

### 2.2 Secure Auth Cookies in [auth.py](file:///c:/Project/BatiMatch/backend/app/api/auth.py)
- Update `_set_refresh_cookie` (`L39-L48`) and `ensure_guest_session` (`L91-L102`) to pass `secure=settings.cookie_secure` and `samesite="lax"`.
- Update `response.delete_cookie(...)` calls (`L143`, `L184`, `L253`) with matching `path` and `secure` attributes.

### 2.3 Fix Real Client IP for Rate Limiting ([rate_limit.py](file:///c:/Project/BatiMatch/backend/app/core/rate_limit.py))
- Currently `enforce_rate_limit` keys on `request.client.host`. Behind Nginx ([nginx.conf](file:///c:/Project/BatiMatch/frontend/nginx.conf#L14-L15)), `request.client.host` is the Nginx container IP unless Uvicorn runs with `--proxy-headers --forwarded-allow-ips='*'`.
- Update Uvicorn launch flags in [Dockerfile](file:///c:/Project/BatiMatch/backend/Dockerfile#L19) to include `--proxy-headers` (and optionally add `limit_req_zone` in [nginx.conf](file:///c:/Project/BatiMatch/frontend/nginx.conf) if running multiple backend workers, or migrate `SlidingWindowRateLimiter` to Redis).

---

## Step 3 — Wire Neon PostgreSQL Safely

### 3.1 Update Engine Options in [database.py](file:///c:/Project/BatiMatch/backend/app/core/database.py)
Update `create_engine(...)`:
- Increase PostgreSQL `connect_timeout` from `2` to `10` seconds to tolerate transient network jitter.
- Pass `prepare_threshold=None` in `connect_args` when `settings.database_url` uses a `-pooler` host (required for `psycopg` v3 under PgBouncer transaction pooling).
- Configure explicit SQLAlchemy pooling:
  - `pool_pre_ping=True`
  - `pool_recycle=300` (5 minutes, avoiding stale TLS sockets closed by Neon)
  - `pool_size=5`, `max_overflow=10`

### 3.2 Use Direct Connection in [alembic/env.py](file:///c:/Project/BatiMatch/backend/alembic/env.py)
- Change line 14 from:
  ```python
  config.set_main_option("sqlalchemy.url", settings.database_url)
  ```
  to:
  ```python
  config.set_main_option("sqlalchemy.url", settings.direct_database_url or settings.database_url)
  ```
- This ensures DDL locks and `CREATE EXTENSION IF NOT EXISTS vector` always run over Neon's direct connection rather than PgBouncer.

### 3.3 Separate Migration Execution from App Startup
- In [backend/Dockerfile](file:///c:/Project/BatiMatch/backend/Dockerfile#L19), change `CMD` to start only the server:
  ```dockerfile
  CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips=*"]
  ```
- Run `alembic upgrade head` as an explicit pre-deploy step (`docker compose -f docker-compose.prod.yml run --rm backend alembic upgrade head`) so scaling to >1 backend container never runs concurrent migrations.

---

## Step 4 — Implement Cloudflare R2 Storage Backend

### 4.1 Add `boto3` Dependency
- Add `"boto3>=1.35.0"` to `dependencies` in [pyproject.toml](file:///c:/Project/BatiMatch/backend/pyproject.toml).

### 4.2 Refactor `StorageService` in [storage.py](file:///c:/Project/BatiMatch/backend/app/services/storage.py)
1. Keep shared validation (`ALLOWED_PURPOSES`, `_detect_magic_mime`, `_sanitize_filename`, size checks, MIME/extension checks) in a common helper or base method so `LocalDiskStorage` and `R2StorageService` enforce identical security rules.
2. Replace `resolve_path(storage_key) -> Path` on `StorageService` with storage-agnostic methods:
   - `public_url(storage_key: str) -> str`
   - `open_stream(storage_key: str) -> tuple[Iterator[bytes], int | None]` (or `read_bytes` / `presigned_download_url`)
   - `save(...) -> StoredObject`
   - `delete(storage_key: str) -> None`
3. Implement `R2StorageService(StorageService)`:
   - Uses `boto3.client("s3", endpoint_url=..., aws_access_key_id=..., aws_secret_access_key=..., region_name="auto")`.
   - Routes `PUBLIC_PURPOSES` (`supplier_logo`, `product_image`) to `r2_public_bucket` and `PRIVATE_PURPOSES` (`supplier_doc`, `rfq_attachment`) to `r2_private_bucket` (for example by inspecting `storage_key.startswith("public/")` vs `"private/"`).
   - `public_url(storage_key)` returns `f"{r2_public_base_url.rstrip('/')}/{storage_key}"`.
   - `save(...)` sets `ContentType=detected_mime` and `CacheControl="public, max-age=31536000, immutable"` on public objects (since `storage_key` contains a `uuid4().hex` prefix).
   - `delete(storage_key)` deletes from the matching bucket (`ClientError` 404 ignored safely).
4. Update `get_storage_service()` factory to return `R2StorageService` when `settings.storage_backend == "r2"` and `LocalDiskStorage` otherwise (keeping all existing pytest fixtures unchanged).

### 4.3 Update [files.py](file:///c:/Project/BatiMatch/backend/app/api/files.py) and [main.py](file:///c:/Project/BatiMatch/backend/app/main.py)
1. In `upload_file` ([files.py](file:///c:/Project/BatiMatch/backend/app/api/files.py#L48)):
   - Replace hardcoded `f"/uploads/{stored.storage_key}"` with `storage.public_url(stored.storage_key)` when `stored.is_public` is `True`.
2. In `download_file` ([files.py](file:///c:/Project/BatiMatch/backend/app/api/files.py#L86-L108)):
   - Keep `_user_can_access_private_file` check unchanged.
   - Stream content via `StreamingResponse(stream, media_type=media.mime_type, headers={"Content-Disposition": f'inline; filename="{media.original_filename}"'})` (or `FileResponse` for `LocalDiskStorage` / R2 presigned URL redirect with `307` and `Cache-Control: no-store`). Streaming via `storage.open_stream(...)` works identically across both backends and avoids exposing raw R2 URLs.
3. In [main.py](file:///c:/Project/BatiMatch/backend/app/main.py#L62-L65):
   - Only mount `/uploads/public` `StaticFiles` when `settings.storage_backend == "local"`.

### 4.4 Add Storage Tests
- Add unit tests in [test_storage.py](file:///c:/Project/BatiMatch/backend/tests/test_storage.py) using a fake/stubbed S3 client verifying:
  - Public purposes go to `r2_public_bucket` and generate `https://media.batimatch.ma/public/...` URLs.
  - Private purposes go to `r2_private_bucket` and generate `/api/files/{file_id}` URLs.
  - Bad magic bytes / oversize uploads are rejected before any `put_object` call.
  - `delete` targets the correct bucket.

---

## Step 5 — Production Compose, TLS & Nginx

### 5.1 Update [docker-compose.prod.yml](file:///c:/Project/BatiMatch/docker-compose.prod.yml)
- Remove the `postgres` service (and `depends_on: postgres`) so production connects exclusively to Neon.
- Remove `uploads_data` volume once `STORAGE_BACKEND=r2` is active.
- Pass all production env vars (`ENVIRONMENT=production`, `DATABASE_URL`, `DIRECT_DATABASE_URL`, `JWT_SECRET`, `COOKIE_SECURE=true`, `FRONTEND_URL`, `LLM_API_KEY`, `STORAGE_BACKEND=r2`, `R2_*`).
- Add a `healthcheck` on `backend` (`curl`/`python` hitting `http://localhost:8000/api/health`).

### 5.2 Configure HTTPS & Security Headers in [nginx.conf](file:///c:/Project/BatiMatch/frontend/nginx.conf)
- Put TLS termination in front of the `frontend` container (Cloudflare Proxy / Caddy / Nginx + Certbot) and redirect HTTP `80` → HTTPS `443`.
- Keep `proxy_buffering off;` and `proxy_read_timeout 180s;` on `/api/` for AI SSE streaming.
- Add HSTS (`Strict-Transport-Security`) at the TLS edge once HTTPS is verified.

---

## Step 6 — Production Data Bootstrap & Optional Asset Migration

1. **Create `backend/scripts/bootstrap_prod.py`:**
   - Do **not** run `backend/scripts/seed.py` in production (it seeds demo users with `BatiMatch2026!`).
   - `bootstrap_prod.py` must idempotently insert only:
     - The 8 base material categories (`CATEGORIES_DATA` imported from `seed.py`).
     - An initial `admin` user from `ADMIN_EMAIL` / `ADMIN_PASSWORD` env vars (skipping if already present).
2. **Existing Upload Migration (only if migrating existing data):**
   - Upload existing files from `uploads/public/` and `uploads/private/` to `R2_PUBLIC_BUCKET` / `R2_PRIVATE_BUCKET` preserving `storage_key`.
   - Update existing public rows in `media_files` so `url` switches from `/uploads/public/...` to `https://<R2_PUBLIC_BASE_URL>/public/...`.

---

## Step 7 — Deployment & Verification Sequence

1. **Pre-deploy checks (CI / local):**
   - `cd backend; .venv\Scripts\python.exe -m pytest -v`
   - `cd frontend; npm run build`
2. **Apply schema & bootstrap on Neon (direct connection):**
   ```bash
   docker compose -f docker-compose.prod.yml run --rm backend alembic upgrade head
   docker compose -f docker-compose.prod.yml run --rm backend python scripts/bootstrap_prod.py
   ```
3. **Start production services:**
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
4. **Post-deploy smoke tests:**
   - `GET https://<domain>/api/health` → `200` with `"database": "connected"`.
   - Login as admin → verify `Set-Cookie` has `HttpOnly; Secure; SameSite=Lax`.
   - Upload a supplier logo (`supplier_logo`) → confirm URL starts with `https://<R2_PUBLIC_BASE_URL>/public/` and loads with `200`.
   - Upload a private RC document (`supplier_doc`) → confirm URL is `/api/files/{id}`, returns `401` unauthenticated, `403` from another buyer/supplier, and `200` for the owning supplier/admin.
   - Run an AI procurement query → confirm SSE streaming works cleanly through Nginx and RFQ creation/comparison behaves deterministically.
