# BatiMatch AI — Project Context & Engineering Decisions

Persistent reference for multi-session development across backend, frontend, AI agent, and UI/UX conventions.

## Architecture & Stack

- **Monorepo Layout**:
  - `backend/` — FastAPI + SQLAlchemy 2 + PostgreSQL 16 (`pgvector/pgvector:pg16`, local Docker or Neon PostgreSQL) + Alembic + `pyjwt[crypto]` + Argon2 (`argon2-cffi`) + `boto3` (Cloudflare R2) + OpenAI SDK (NVIDIA Build API).
  - `frontend/` — React 19 + TypeScript (`~5.7.2`, strict `tsc -b`) + Vite 6 (`envDir: ".."`) + Tailwind CSS v4 + TanStack Query v5 + React Router 7 + `motion` (`motion/react`) + `@neondatabase/auth`.
  - `uploads/` — Local upload root (`uploads/public` mounted at `/uploads/public` when `STORAGE_BACKEND=local`, `uploads/private` for verification documents); production stores files in Cloudflare R2 (`STORAGE_BACKEND=r2`).
  - `docker-compose.yml` (local `batimatch-postgres`), `docker-compose.prod.yml` (full containerized stack targeting Neon + R2 with Nginx SSE support), `graphify-out/` (codebase knowledge graph).

## Completed Work

1. **Database Schema & Migrations (`backend/app/models/`, `backend/alembic/`)**:
   - Models organized across `identity.py`, `catalogue.py`, `chat.py`, `procurement.py`, and `operations.py`.
   - Dev seeding via `backend/scripts/seed.py` (demo password `BatiMatch2026!` for `admin@batimatch.ma`, `buyer@batimatch.ma`, `contact@atlas-materiaux.ma`, `ventes@maghreb-acier.ma`).

2. **Public, Auth, RFQ, Supplier & Admin APIs (`backend/app/api/`)**:
   - Routers registered in `backend/app/main.py`: `auth.py`, `files.py`, `public.py`, `chat.py`, `rfqs.py`, `supplier.py`, `admin.py`, plus `GET /api/health` and security response headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).
   - Storage service (`backend/app/services/storage.py`) and rate limiting (`backend/app/core/rate_limit.py`).
   - Automated test suite in `backend/tests/` covering `test_health.py`, `test_auth.py`, `test_public.py`, `test_agent_chat.py`, `test_rfqs.py`, `test_supplier.py`, `test_admin.py`, `test_storage.py`, and `test_hardening.py`.

3. **AI Procurement Orchestrator (`backend/app/agent/`)**:
   - Tool-calling loop in `orchestrator.py` yielding SSE events, paired with deterministic catalog/quotation tools in `tools.py` (`extract_requirements_tool`, `search_suppliers_tool`, `get_supplier_details_tool`, `compare_suppliers_tool`, `prepare_rfq_draft_tool`, `get_quotation_status_tool`, `compare_quotations_tool`).
   - Output sanitizer (`clean_agent_text` + `SYSTEM_PROMPT`) strips Markdown syntax (`**`, `__`, `#`, backticks, list dashes `-`, `" / "` separators) and emojis so assistant prose renders as clean plain text while structured blocks render data.

4. **Frontend Portals & Public Site (`frontend/src/pages/`)**:
   - **Public** (`pages/public/`): `HomePage.tsx`, `SuppliersPage.tsx`, `SupplierProfilePage.tsx`, `MaterialsPage.tsx`, `HowItWorksPage.tsx`, `BecomeSupplierPage.tsx`, `LoginPage.tsx`, `AuthCallbackPage.tsx`.
   - **Buyer App** (`pages/app/`): `ChatWorkspacePage.tsx`, `BuyerRfqsPage.tsx`, `BuyerRfqDetailPage.tsx`.
   - **Supplier Portal** (`pages/supplier/`, role `supplier`): `SupplierDashboardPage.tsx`, `SupplierProfilePage.tsx`, `SupplierProductsPage.tsx`, `SupplierRequestsPage.tsx`, `SupplierRequestDetailPage.tsx`, `SupplierQuotationsPage.tsx`, `SupplierAnalyticsPage.tsx`.
   - **Admin Dashboard** (`pages/admin/`, role `admin`): `AdminOverviewPage.tsx`, `AdminVerificationPage.tsx`, `AdminSuppliersPage.tsx`, `AdminUsersPage.tsx`, `AdminCatalogPage.tsx`, `AdminRfqsLogsPage.tsx`.

5. **Supplier Logo & Product Image Uploads (`backend/app/api/supplier.py`, `public.py`, `pages/supplier/`)**:
   - Added `_validate_public_media` in `backend/app/api/supplier.py` and updated supplier profile/product endpoints to store public `supplier_logo` and `product_image` uploads; exposed `logo_url` and `image_url` in `backend/app/schemas/public.py` and `backend/app/api/public.py`.
   - Added upload/preview/remove controls and table thumbnails in `SupplierProfilePage.tsx` and `SupplierProductsPage.tsx`, rendered on `SupplierCard.tsx`, `MaterialCard.tsx`, and `pages/public/SupplierProfilePage.tsx`.

6. **Editorial Public & Buyer RFQ Redesign (`design.md`, `frontend/src/index.css`, `pages/public/`, `pages/app/`)**:
   - Adopted the structural, typographic, and elevation system from `design.md` mapped onto BatiMatch's palette (`#FFFFFF` canvas, `#F8F9FA` tint shells, `#0C0600` dark espresso stages/footer, `#F97316` / `#EB7215` accents, espresso-alpha hairlines `rgba(12,6,0,0.08–0.28)`).
   - Added `Geist Mono` + `Inter` (`400`/`500` regular/medium display & UI discipline), `.ed-*` CSS classes in `frontend/src/index.css`, `EditorialPrimitives.tsx` (`RollText`, pill controls, `StageVideo`), and `EditorialStackShowcase.tsx` (4 sticky `.ed-scard` panels with bottom-docked animated miniature UIs).
   - Integrated 3 muted looping videos (`frontend/public/videos/hero.mp4`, `operations.mp4`, `proof.mp4` with `frontend/public/images/*.jpg` posters) across `HomePage.tsx`, `HowItWorksPage.tsx`, and `LoginPage.tsx`.
   - Replaced `"Fournisseurs actifs sur la plateforme"` on `HomePage.tsx` with a horizontal spotlight carousel of live verified suppliers, grounded API counters, and an asymmetric 5/7 native `<details>` FAQ accordion while preserving the hero `Assistant IA` / `Filtres rapides` bar (`QUICK_PROMPTS` + `AuthModal`).
   - Redesigned `PublicHeader.tsx` (72px sticky adaptive bar), `PublicFooter.tsx`, `PublicLayout.tsx`, `SupplierCard.tsx`, `MaterialCard.tsx`, `Button.tsx`, all public pages (`Home`, `Suppliers`, `SupplierProfile`, `Materials`, `HowItWorks`, `BecomeSupplier`, `Login`), and buyer RFQ pages (`BuyerRfqsPage.tsx`, `BuyerRfqDetailPage.tsx`).

7. **Code Review & Hardening Fixes**:
   - Extracted `load_media_urls` and `collect_unused_media_key` into `backend/app/services/media.py` to remove N+1 `MediaFile` queries in `backend/app/api/supplier.py` and clean up orphaned files/rows when replacing, clearing, or deleting logos/images.
   - Enforced `media.purpose == "supplier_doc"` on `attach_supplier_document`, typed `conversation_id: uuid.UUID` in `get_public_conversation_preview`, passed `media_urls` in `ask_supplier_assistant`, and bounded uploads to 64 KiB chunks in `backend/app/api/files.py` (`_read_bounded_upload`).
   - Added shared `startSupplierQuoteConversation` in `frontend/src/lib/api.ts`, mutation error/in-flight guards across `BuyerRfqDetailPage.tsx`, `SupplierProfilePage.tsx`, `SupplierProductsPage.tsx`, `SupplierCard.tsx`, and `pages/public/SupplierProfilePage.tsx`, internal redirect sanitization in `LoginPage.tsx`, and `aria-hidden` / `tabIndex={-1}` on duplicate marquee items in `HomePage.tsx`.

8. **Production Infrastructure (Neon PostgreSQL + Cloudflare R2, `PRODUCTION_IMPLEMENTATION.md`)**:
   - Updated `backend/app/core/config.py` (`environment`, `direct_database_url`, `cookie_secure`, `storage_backend`, `r2_*`, `validate_production_settings`), `backend/app/core/database.py` (`build_engine_kwargs`), `backend/alembic/env.py`, and `backend/app/api/auth.py` (`cookie_secure` + `_delete_auth_cookie`).
   - Refactored `backend/app/services/storage.py` (`StorageService`, `LocalDiskStorage`, `R2StorageService`) with provisioned `WEUR` buckets (`batimatch-public` with `r2.dev` enabled; `batimatch-private` private), `StreamingResponse` downloads in `backend/app/api/files.py`, conditional `/uploads/public` mount in `backend/app/main.py`, proxy-aware `backend/Dockerfile`, gzip/cache/SSE headers in `frontend/nginx.conf`, and `backend/scripts/bootstrap_prod.py`.

9. **Hybrid Google Auth via Neon Auth / Better Auth**:
   - Added `a8c4e12f901b_oauth_nullable_password.py` (`users.password_hash` nullable, `auth_provider`, unique `external_auth_id`), JWKS JWT verification (`verify_neon_auth_token` supporting `EdDSA`/`RS256`/`ES256` in `backend/app/core/security.py`), and `POST /api/auth/neon` (`NeonAuthExchangeRequest` in `backend/app/schemas/auth.py`).
   - Integrated `@neondatabase/auth` on the frontend (`frontend/src/lib/neonAuth.ts`, `GoogleAuthButton.tsx`, `AuthCallbackPage.tsx`, `LoginPage.tsx`, `AuthModal.tsx`, `auth.tsx`, `App.tsx`, `frontend/Dockerfile` `ARG VITE_NEON_AUTH_URL`).

10. **Typing Fix & Codebase Knowledge Graph**:
    - Fixed `Generator` import in `backend/app/api/chat.py` (`from collections.abc import Generator`).
    - Generated persistent codebase knowledge graph in `graphify-out/` (`GRAPH_REPORT.md`, `graph.json`, `graph.html`).

11. **6-Digit OTP Email Verification & Multi-Transport Email Service**:
    - Added `EmailVerificationToken` (`email_verification_tokens`) in `backend/app/models/identity.py` + `b4c9e2a1f830_add_email_verification_tokens.py`, HMAC-SHA256 OTP helpers in `backend/app/core/security.py`, and `EmailService` (`ConsoleEmailService`, `ResendEmailService`, `SmtpEmailService`) in `backend/app/services/email.py` (with `httpx` moved into runtime dependencies in `backend/pyproject.toml`, config & prod validation in `backend/app/core/config.py`, and env vars in `.env.example` / `docker-compose.prod.yml`).
    - Added `POST /api/auth/verify-email` (15-minute expiry, single-use, 5-attempt lockout) and `POST /api/auth/resend-verification` (30-second cooldown, rate-limited) in `backend/app/api/auth.py`; hooked OTP dispatch into buyer registration and `submit_supplier_application`; added `require_verified_email` and `require_verified_supplier` in `backend/app/api/deps.py` to gate AI chat (`public.py`, `chat.py`), buyer RFQs/quotations (`rfqs.py`), and supplier quotation responses (`supplier.py`).
    - Added `EmailVerificationOtpForm.tsx`, `EmailVerificationBanner.tsx` (rendered above `PublicHeader` in `PublicLayout.tsx` so `.ed-hero-ov` `margin-top: -72px` leaves no white gap, plus `SupplierLayout.tsx` and `ChatWorkspacePage.tsx`), `verifyEmailOtp`/`resendVerificationOtp` in `frontend/src/lib/auth.tsx`, inline OTP steps in `AuthModal.tsx`, `LoginPage.tsx`, and `BecomeSupplierPage.tsx`, and an inline verification gate in `ChatWorkspacePage.tsx`.

12. **State-Aware Supplier Onboarding & Buyer Upgrade**:
    - Extracted `SupplierApplicationBase` + `SupplierUpgradeRequest` in `backend/app/schemas/public.py` and `_create_supplier_for_user` + `POST /api/public/supplier-applications/upgrade` in `backend/app/api/public.py` to promote authenticated `buyer` accounts to `supplier` (blocking `admin` with `403` and existing `supplier` accounts/memberships with `409`), preserving `email_verified` and refreshing session tokens.
    - Updated `BecomeSupplierPage.tsx` to hide email/password and pre-fill profile fields for logged-in buyers, show portal cards for existing `supplier`/`admin` accounts, and keep full signup + `"Déjà inscrit ? Se connecter"` for logged-out visitors; added coverage in `test_auth.py`, `test_rfqs.py`, and `test_public.py`.

## Current Decisions & Guardrails

- **Automatic Product Images**: Product images are resolved from their category via `services/category_images.py`, with eight bundled illustrative SVGs plus a generic fallback in `frontend/public/images/products/categories/`. Admins replace/reset category images under Admin Catalogue (`PUT /api/admin/categories/{id}/image`, upload purpose `category_image`, admin only). Suppliers cannot upload `product_image` files or supply a non-null `image_file_id`; their form previews the selected category image. Legacy product image references remain stored but no longer control displayed images. Migration: `b2e35a8c0d14_category_images.py`.

- **Verified Email Required for AI Chat & RFQ/Quotation Actions**: Unauthenticated visitors cannot create AI conversations (`AuthModal` prompts login/signup). Authenticated unverified users (`email_verified=False`) can log in, see the verification banner, and manage their profile/documents, while `require_verified_email` (`403`) gates `POST /api/public/conversations`, `GET /api/public/conversations/{id}`, `POST /api/conversations`, `POST /api/conversations/{id}/messages`, buyer RFQ/quotation actions, and supplier quotation submissions/declines.
- **Email Verification & Transport Policy**: Uses 6-digit HMAC-SHA256 OTPs (`15` min expiry, `5` attempts max, `30s` resend cooldown) stored in `email_verification_tokens`. `EMAIL_BACKEND` supports `console` (dev/test terminal logging), `resend` (requires a verified domain on Resend or testing with the Resend account's own email for `onboarding@resend.dev`), and `smtp` (e.g., Gmail `smtp.gmail.com:587` with a 16-char Google App Password, or port `465` `SMTP_SSL`). Restart `uvicorn` after `.env` changes since `get_settings()` caches config.
- **State-Aware Supplier Upgrade**: `User.role` is single-valued (`buyer | supplier | admin`). Logged-in buyers upgrade in place via `POST /api/public/supplier-applications/upgrade` without re-entering email/password or resetting `email_verified`; `AuthContext` refreshes via `applyAuthResponse`.
- **Hybrid Google OAuth & Admin Password-Only**: Neon Auth (`VITE_NEON_AUTH_URL`) handles Google OAuth and `POST /api/auth/neon` exchanges the verified JWT (`emailVerified` / `email_verified` required, `banned` rejected) for BatiMatch cookies/tokens, creating/linking passwordless `buyer` accounts while rejecting `admin` OAuth logins (`403`, admin accounts require password login).
- **Neon Pooled vs. Direct Connections & Prod Fail-Fast**: App queries use pooled `DATABASE_URL` (`prepare_threshold=None` on `-pooler` hosts, `connect_timeout=10`, `pool_recycle=300` via `build_engine_kwargs`); Alembic migrations use `DIRECT_DATABASE_URL`. `validate_production_settings` blocks startup in production if secrets/DB/R2/email settings are missing or unsafe.
- **Two-Bucket Cloudflare R2 Storage**: `R2StorageService` isolates public media (`batimatch-public`, direct `r2.dev`/CDN URL) from verification documents (`batimatch-private`, public access disabled, streamed only via authenticated `/api/files/private/...`).
- **Test DB & Email Isolation**: `backend/tests/conftest.py` sets `ENVIRONMENT="test"`, `EMAIL_BACKEND="console"`, and defaults `DATABASE_URL` to local Postgres (overridable via `TEST_DATABASE_URL`) so `pytest` never mutates Neon or sends live emails. *(Note: pre-existing `test_neon_google_auth_exchange_guards_and_passwordless_user` in `test_auth.py` currently fails `422` vs `403` because `"unverified-tok"` is 14 chars while `NeonAuthExchangeRequest.token` enforces `min_length=16`.)*
- **Zero-Hallucination & Deterministic Quotes**: Never fabricate suppliers, prices, stock, or delivery lead times in agent responses or public landing copy; unconfirmed prices must display as `"Prix sur demande"`. Hero KPIs, category marquee, and supplier spotlight cards pull exclusively from live API data, and RFQ submissions always require explicit user confirmation (`prepare_rfq_draft`).
- **Plain-Text Agent Prose**: Keep `clean_agent_text()` and plain-prose `SYSTEM_PROMPT` rules active so chat bubbles do not expose raw Markdown tokens or emojis.
- **Chat UI Preservation Boundary**: Do **not** alter the AI Chat Workspace (`ChatWorkspacePage.tsx`, `ConversationSidebar.tsx`, `ContextPanel.tsx`, `StructuredBlocks.tsx`) during styling or animation updates; preserved `--color-navy`, `--color-orange`, `--color-offwhite`, `--color-concrete` CSS tokens remain defined in `frontend/src/index.css`.
- **Editorial Scope & Portal Boundary**: Public pages and Buyer RFQ pages use the scoped `.ed-shell` editorial system (`Inter` weight `400`/`500`, `24px`/`18px` `#F8F9FA` + `#FFFFFF` shells, compact hero `h1` `.ed-h-xl` sized to keep the preserved hero search bar above the fold). `Supplier` and `Admin` portal pages still use the earlier `Plus Jakarta Sans` + React Bits (`Noise`/`Beams`) layout until explicitly scheduled for alignment.
- **Animation & Media Choice**: Use `motion` (`import ... from "motion/react"`), not `motion-v`, wrapped in `<MotionConfig reducedMotion="user">`. Keep `ButtonProps` compatible with `ButtonHTMLAttributes<HTMLButtonElement>`, and ensure `<StageVideo>` pauses/falls back to poster images under `prefers-reduced-motion`.
- **Codebase Graph & Local Infra**: Query `graphify-out/` (`GRAPH_REPORT.md`, `graph.json`) when navigating architecture/cross-file dependencies. If local API endpoints return `503 Service Unavailable` (`ConnectionTimeout` on port `5432`), start local Postgres via `docker compose up -d postgres`.
- **Platform Notes (Windows + PowerShell)**: PowerShell 5.1 does not support `&&`; separate sequential commands with `;`.

## Common Commands

```powershell
# Start local PostgreSQL & run migrations / bootstrap
docker compose up -d postgres
cd backend; .venv\Scripts\python.exe -m alembic upgrade head
cd backend; .venv\Scripts\python.exe -m scripts.bootstrap_prod

# Backend server (port 8000) & test suite
cd backend; .venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
cd backend; .venv\Scripts\python.exe -m pytest -v

# Frontend dev server (port 5173) & production typecheck/build
cd frontend; npm run dev
cd frontend; npm run build

# Full production stack (connects to Neon + Cloudflare R2 from root .env)
docker compose -f docker-compose.prod.yml up -d --build
```
