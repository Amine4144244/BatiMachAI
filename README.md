# BatiMatch AI

AI-powered construction procurement platform for Morocco.

## Local Development Setup

### 1. Environment
Copy `.env.example` to `.env`, set `JWT_SECRET`, and configure your NVIDIA Build `LLM_API_KEY`.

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
