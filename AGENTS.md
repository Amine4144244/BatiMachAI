# BatiMatch AI — Persistent Project Context

Keep this file concise and current. Inspect relevant code before changing behavior; this handoff is not a substitute for source inspection.

## Architecture

- Monorepo: `backend/` uses FastAPI, SQLAlchemy 2, PostgreSQL 16, Alembic, JWT/Argon2 auth, Cloudflare R2, and an AI procurement agent. `frontend/` uses React 19, TypeScript, Vite 6, Tailwind v4, TanStack Query, React Router 7, and `motion/react`.
- API routers: `backend/app/api/`; models: `backend/app/models/`; services: `backend/app/services/`. Frontend public, buyer, supplier, and admin pages: `frontend/src/pages/`. Local files use `uploads/`; production uses separate public and private R2 buckets.
- Local PostgreSQL: `docker-compose.yml`. Production Neon/R2 stack: `docker-compose.prod.yml`. `graphify-out/` contains a codebase graph.

## Completed Work

- Public supplier and materials catalogue; buyer AI chat and RFQs; supplier product, profile, request, and quotation portal; admin verification and catalogue tools. The AI agent grounds supplier, price, stock, and quote output in stored data.
- Buyer chat uses PostgreSQL catalogue embeddings with hybrid product search, streamed status/answer events, and numbered catalogue citations. The chat shows source images and supplier details in a right sidebar; citation hover reveals the source. During processing, `@yogesharc/thinking-orbs` maps real status events to reasoning, searching, and working states in `ChatWorkspacePage.tsx`. The assistant chat mark now renders the licensed `@aicss/react` `AiBotAvatar` (neutral, idle) as the AI chat logo in place of the Sparkles icon; the streaming processing indicator remains the status-tied `@yogesharc/thinking-orbs` Orb.
- Password and Google sign-in through Neon Auth with backend token exchange. Six-digit email OTP verification gates AI chat and RFQ/quotation actions. Logged-in buyers can upgrade to supplier without losing email verification.
- Consented supplier locations and admin review; bounded public map API; Mapbox buyer map; building photo upload; asynchronous approximate 3D model generation and admin review; selective model rendering; public supplier profile mini map and building image.
- Editorial design for public and buyer RFQ pages. Supplier and admin portals retain earlier styling. The public supplier profile has a hero, map, catalogue, and details sections.
- Category-assigned product images: eight bundled SVG illustrations and a generic fallback in `frontend/public/images/products/categories/`. Admins replace/reset category images under Admin Catalogue through `PUT /api/admin/categories/{id}/image`. Only admins upload `category_image` media. Suppliers cannot upload product images or set a non-null `image_file_id`. Legacy product media references stay stored but do not control displayed images. Migration: `b2e35a8c0d14_category_images.py`.
- Product cards place illustrative labels outside the artwork. Public supplier profile image areas are 210px desktop and 180px mobile; inspect actual rendering when changing card layout.
- Chat workspace composer redesigned to a clean two-part shadcn-style layout: auto-resizing `Textarea` (shadcn) plus a single circular `bm-prompt-button` with an arrow (`Send` icon). File attachment button removed; prompt send button is now `variant="primary" size="md"`, 44×44px, 12px border-radius. Composer uses `flex items-end gap-2`, border-radius `16px`, with orange focus ring. Auto-resize driven by `composerTextareaRef` reacting to `input` changes. `tsc -b` and `vite build` pass cleanly.
- Supplier profile comments: verified-email buyers leave rated comments (1–5 stars) on a public supplier profile via `GET/POST /api/public/suppliers/{slug}/comments`; backed by a `supplier_comments` table (migration `f4d9e2c1b7a3_supplier_comments.py`) and a `Supplier.comments` relationship. Rendered in a "Commentaires & avis" section below "Informations pratiques"/"Assistance fournisseur" with a thin card border and padding. Phone number added to the "Informations pratiques" contact list.

## Current Decisions

- Never invent suppliers, prices, stock, delivery times, or testimonials. Show `Prix sur demande` for unconfirmed prices. RFQ submission requires explicit buyer confirmation.
- Google OAuth creates or links buyers only; admins use password login. Unverified users may sign in and manage their profile but cannot use gated AI/RFQ/quotation actions.
- `User.role` is `buyer | supplier | admin`. Buyer-to-supplier upgrade happens in place. Supplier locations require consent and admin approval before publication.
- Keep the AI chat prose sanitizer and plain-text output rules. Do not restyle Chat Workspace components during unrelated work. Use `motion/react` with reduced-motion support.
- Keep AI processing indicators tied to actual streamed status events; do not present invented reasoning. Preserve source numbering and only cite catalogue records returned by tools. The orb package handles reduced motion.
- App queries use pooled `DATABASE_URL`; Alembic uses `DIRECT_DATABASE_URL`. Production config fails fast if required secrets/services are missing. Public and private media stay in separate R2 buckets.
- Tests use local PostgreSQL and console email via `backend/tests/conftest.py`; never point tests at Neon or send live email. Apply local migrations first. A known older auth test uses a token shorter than its schema minimum and may fail 422 versus 403.
- `get_settings()` caches environment config; restart Uvicorn after `.env` changes. If local API database access times out, start Postgres with `docker compose up -d postgres`. Mapbox telemetry blocked by a browser extension is separate from map/model loading.
- Windows PowerShell 5.1 does not support `&&`; use separate commands.

## Common Commands

```powershell
docker compose up -d postgres
cd backend; .venv\Scripts\python.exe -m alembic upgrade head
cd backend; .venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
cd backend; .venv\Scripts\python.exe -m pytest -v
cd frontend; npm run dev
cd frontend; npm run build
```
