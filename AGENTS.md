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

5. **UI Redesign & Motion Layer (`frontend/src/index.css`, `components/`)**:
   - Public pages and portal shells adopt the warm editorial palette (`#FFFFFF`, `#F8F9FA`, `#0C0600` dark espresso band, `#F97316` / `#EB7215` orange accents, `Plus Jakarta Sans` + `Inter`), dashed orange grid (`.bg-dashed-grid-fade`), animated search border (`.search-gradient-border`), and compact card/button typography (`SupplierCard.tsx`, `MaterialCard.tsx`, `Button.tsx`).
   - Added `motion` (`motion/react`) with `<MotionConfig reducedMotion="user">` in `frontend/src/App.tsx`, reusable `ScrollProgressBar` / `ScrollReveal` / `StaggerGrid` / `StaggerItem` in `frontend/src/components/ui/MotionPrimitives.tsx`, scroll parallax + staggered reveals + `AnimatePresence` B2B tabs in `HomePage.tsx`, and subtle hover/tap feedback on cards and buttons.

## Current Decisions & Guardrails

- **Authentication Required for AI Agent**: Creating conversations (`POST /api/public/conversations`) and all chat endpoints (`/api/conversations/*`) enforce `Depends(get_current_user)`. On the frontend, unauthenticated AI search prompts open `AuthModal` rather than creating guest conversations.
- **Zero-Hallucination & Deterministic Quotes**: Never fabricate suppliers, prices, stock, or delivery lead times in agent responses; unconfirmed prices must display as `"Prix sur demande"`. RFQ submissions always go through user confirmation (`prepare_rfq_draft`).
- **Plain-Text Agent Prose**: Keep `clean_agent_text()` and plain-prose `SYSTEM_PROMPT` rules active so chat bubbles do not expose raw Markdown tokens or emojis.
- **Chat UI Preservation Boundary**: Do **not** alter the AI Chat Workspace (`ChatWorkspacePage.tsx`, `ConversationSidebar.tsx`, `ContextPanel.tsx`, `StructuredBlocks.tsx`) during public/portal styling or animation updates; preserved `--color-navy`, `--color-orange`, `--color-offwhite`, `--color-concrete` CSS tokens remain defined in `frontend/src/index.css`.
- **Animation Library Choice**: Use `motion` (`import ... from "motion/react"`), not `motion-v` (Vue-only). Keep animations lightweight, GPU-friendly (`opacity`, `transform`), and wrapped in `MotionConfig reducedMotion="user"`. Keep `ButtonProps` compatible with `ButtonHTMLAttributes<HTMLButtonElement>`.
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
