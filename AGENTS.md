# BatiMatch AI — Project Context & Engineering Decisions

Persistent reference for multi-session development across backend, frontend, AI agent, and UI/UX conventions.

## Architecture & Stack

- **Monorepo Layout**:
  - `backend/` — FastAPI + SQLAlchemy 2 + PostgreSQL 16 (`pgvector/pgvector:pg16`) + Alembic + PyJWT + Argon2 (`argon2-cffi`) + OpenAI SDK (NVIDIA Build API).
  - `frontend/` — React 19 + TypeScript (`~5.7.2`, strict `tsc -b`) + Vite 6 + Tailwind CSS v4 + TanStack Query v5 + React Router 7 + `motion` (`motion/react`).
  - `uploads/` — Local upload root (`uploads/public` mounted at `/uploads/public`, `uploads/private` for verification documents).
  - `docker-compose.yml` (local `batimatch-postgres`), `docker-compose.prod.yml` (full containerized stack with Nginx SSE support and `uploads_data` volume).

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
   - **Public** (`pages/public/`): `HomePage.tsx`, `SuppliersPage.tsx`, `SupplierProfilePage.tsx`, `MaterialsPage.tsx`, `HowItWorksPage.tsx`, `BecomeSupplierPage.tsx`, `LoginPage.tsx`.
   - **Buyer App** (`pages/app/`): `ChatWorkspacePage.tsx`, `BuyerRfqsPage.tsx`, `BuyerRfqDetailPage.tsx`.
   - **Supplier Portal** (`pages/supplier/`, role `supplier`): `SupplierDashboardPage.tsx`, `SupplierProfilePage.tsx`, `SupplierProductsPage.tsx`, `SupplierRequestsPage.tsx`, `SupplierRequestDetailPage.tsx`, `SupplierQuotationsPage.tsx`, `SupplierAnalyticsPage.tsx`.
   - **Admin Dashboard** (`pages/admin/`, role `admin`): `AdminOverviewPage.tsx`, `AdminVerificationPage.tsx`, `AdminSuppliersPage.tsx`, `AdminUsersPage.tsx`, `AdminCatalogPage.tsx`, `AdminRfqsLogsPage.tsx`.

5. **Supplier Logo & Product Image Uploads (`backend/app/api/supplier.py`, `public.py`, `pages/supplier/`)**:
   - Added `_validate_public_media` in `backend/app/api/supplier.py` and updated supplier profile/product endpoints to store public `supplier_logo` and `product_image` uploads; exposed `logo_url` and `image_url` in `backend/app/schemas/public.py` and `backend/app/api/public.py` (`_load_media_urls`).
   - Added upload/preview/remove controls and table thumbnails in `SupplierProfilePage.tsx` and `SupplierProductsPage.tsx`, rendered on `SupplierCard.tsx`, `MaterialCard.tsx`, and `pages/public/SupplierProfilePage.tsx`.

6. **Editorial Public & Buyer RFQ Redesign (`design.md`, `frontend/src/index.css`, `pages/public/`, `pages/app/`)**:
   - Adopted the structural, typographic, and elevation system from `design.md` mapped onto BatiMatch's palette (`#FFFFFF` canvas, `#F8F9FA` tint shells, `#0C0600` dark espresso stages/footer, `#F97316` / `#EB7215` accents, espresso-alpha hairlines `rgba(12,6,0,0.08–0.28)`).
   - Added `Geist Mono` + `Inter` (`400`/`500` regular/medium display & UI discipline), `.ed-*` CSS classes in `frontend/src/index.css`, `EditorialPrimitives.tsx` (`RollText`, pill controls, `StageVideo`), and `EditorialStackShowcase.tsx` (4 sticky `.ed-scard` panels with bottom-docked animated miniature UIs).
   - Integrated 3 muted looping videos (`frontend/public/videos/hero.mp4`, `operations.mp4`, `proof.mp4` with `frontend/public/images/*.jpg` posters) across `HomePage.tsx`, `HowItWorksPage.tsx`, and `LoginPage.tsx`.
   - Replaced `"Fournisseurs actifs sur la plateforme"` on `HomePage.tsx` with a horizontal spotlight carousel of live verified suppliers, grounded API counters, and an asymmetric 5/7 native `<details>` FAQ accordion while preserving the hero `Assistant IA` / `Filtres rapides` bar (`QUICK_PROMPTS` + `AuthModal`).
   - Redesigned `PublicHeader.tsx` (72px sticky adaptive bar), `PublicFooter.tsx`, `PublicLayout.tsx`, `SupplierCard.tsx`, `MaterialCard.tsx`, `Button.tsx`, all public pages (`Home`, `Suppliers`, `SupplierProfile`, `Materials`, `HowItWorks`, `BecomeSupplier`, `Login`), and buyer RFQ pages (`BuyerRfqsPage.tsx`, `BuyerRfqDetailPage.tsx`).

## Current Decisions & Guardrails

- **Authentication Required for AI Agent**: Creating conversations (`POST /api/public/conversations`) and all chat endpoints (`/api/conversations/*`) enforce `Depends(get_current_user)`. On the frontend, unauthenticated AI search prompts open `AuthModal` rather than creating guest conversations.
- **Zero-Hallucination & Deterministic Quotes**: Never fabricate suppliers, prices, stock, or delivery lead times in agent responses or public landing copy; unconfirmed prices must display as `"Prix sur demande"`. Hero KPIs, category marquee, and supplier spotlight cards pull exclusively from live API data, and RFQ submissions always require explicit user confirmation (`prepare_rfq_draft`).
- **Plain-Text Agent Prose**: Keep `clean_agent_text()` and plain-prose `SYSTEM_PROMPT` rules active so chat bubbles do not expose raw Markdown tokens or emojis.
- **Chat UI Preservation Boundary**: Do **not** alter the AI Chat Workspace (`ChatWorkspacePage.tsx`, `ConversationSidebar.tsx`, `ContextPanel.tsx`, `StructuredBlocks.tsx`) during styling or animation updates; preserved `--color-navy`, `--color-orange`, `--color-offwhite`, `--color-concrete` CSS tokens remain defined in `frontend/src/index.css`.
- **Editorial Scope & Portal Boundary**: Public pages and Buyer RFQ pages use the scoped `.ed-shell` editorial system (`Inter` weight `400`/`500`, `24px`/`18px` `#F8F9FA` + `#FFFFFF` shells, compact hero `h1` `.ed-h-xl` sized to keep the preserved hero search bar above the fold). `Supplier` and `Admin` portal pages still use the earlier `Plus Jakarta Sans` + React Bits (`Noise`/`Beams`) layout until explicitly scheduled for alignment.
- **Animation & Media Choice**: Use `motion` (`import ... from "motion/react"`), not `motion-v`, wrapped in `<MotionConfig reducedMotion="user">`. Keep `ButtonProps` compatible with `ButtonHTMLAttributes<HTMLButtonElement>`, and ensure `<StageVideo>` pauses/falls back to poster images under `prefers-reduced-motion`.
- **Local Infrastructure Note**: If API endpoints return `503 Service Unavailable` with `ConnectionTimeout` on port `5432`, start the database container via `docker compose up -d postgres`.
- **Platform Notes (Windows + PowerShell)**: PowerShell 5.1 does not support `&&`; separate sequential commands with `;`.

## Common Commands

```powershell
# Start PostgreSQL
docker compose up -d postgres

# Backend server (port 8000) & test suite
cd backend; .venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
cd backend; .venv\Scripts\python.exe -m pytest -v

# Frontend dev server (port 5173) & production typecheck/build
cd frontend; npm run dev
cd frontend; npm run build
```
