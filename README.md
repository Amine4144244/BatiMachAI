# BatiMatch AI

AI-powered construction procurement platform for Morocco.

## Local Development Setup

### 1. Environment
Copy `.env.example` to `.env`, set `JWT_SECRET`, and configure your NVIDIA Build `LLM_API_KEY`.
For clear French chat requests, `LLM_FAST_MODEL` uses a compact NVIDIA model for tool selection and the final answer. Arabic and Darija requests continue through `LLM_MODEL`. Set `LLM_FAST_MODEL=` to use the primary model for every request.

### 2. PostgreSQL (with pgvector)
```bash
docker compose up -d postgres
```

### 3. Backend (FastAPI + Alembic + Seed)
```bash
cd backend
uv venv --python 3.12
uv pip install -e ".[dev]"
.venv\Scripts\alembic.exe upgrade head
.venv\Scripts\python.exe -m scripts.seed
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
- Health check: `http://localhost:8000/api/health`
- Tests: `.venv\Scripts\python.exe -m pytest -v`

For building model generation, run the worker in a second terminal from `backend/`:
```powershell
.venv\Scripts\python.exe -m app.workers.building_models
```
The API saves generation requests as queued jobs. The worker creates a private GLB; an admin then reviews it at `/admin/building-models` before it appears on the buyer map. Uploading photos alone does not start generation.

For semantic catalogue search, run the embedding worker in another terminal from `backend/`:
```powershell
.venv\Scripts\python.exe -m app.workers.catalogue_embeddings
```
It backfills product vectors and refreshes changed products. Chat falls back to keyword search while vectors are unavailable. The worker uses `EMBEDDING_MODEL` and `LLM_API_KEY`; the default NVIDIA model returns 1024-dimensional vectors for French and Arabic catalogue queries.
Apply the latest Alembic migration before starting the API and worker. When changing embedding models, clear `catalogue_product_embeddings` and let the worker rebuild it; the configured model must return 1024 dimensions.

Chat search results show whether lexical or hybrid retrieval ran. The embedding worker records a heartbeat in `catalogue_indexer_heartbeat`; apply the latest migration before restarting it. If the worker or semantic lookup is unavailable, catalogue search continues with lexical results.

### 4. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
App URL: `http://localhost:5173` (proxies `/api` and `/uploads` to `http://127.0.0.1:8000`).

### 5. Demo Accounts (seeded by `scripts.seed`)
Password for all dev demo accounts: `BatiMatch2026!`
- **Admin:** `admin@batimatch.ma` (`/admin/dashboard`)
- **Buyer:** `buyer@batimatch.ma` (`/app/rfqs`, `/app/chat`)
- **Supplier 1:** `contact@atlas-materiaux.ma` (`/supplier/dashboard`)
- **Supplier 2:** `ventes@maghreb-acier.ma` (`/supplier/dashboard`)

## Production Deployment (Docker Compose)
```bash
docker compose -f docker-compose.prod.yml up -d --build
```
`uploads_data` persists uploaded logos, product images, and verification documents across backend container restarts, while Nginx disables proxy buffering for SSE chat streaming.
