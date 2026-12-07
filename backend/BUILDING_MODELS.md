# Approximate supplier building models

Step 6 uses the existing private photo collection and a PostgreSQL-backed job table. It generates a **procedural approximation**: the supplier supplies estimated width, depth, height, accent colour, storefront/warehouse facade and a front bearing for map placement. The private photos are shown to the reviewer but are not converted into geometry or embedded in the GLB. There is no vendor API or credit charge. This distinction must remain visible in the supplier UI and buyer map label.

## Run locally

1. Apply `alembic upgrade head` with both `DATABASE_URL` and `DIRECT_DATABASE_URL` pointing to the intended local database. The new revision is `f0a61d32c985`.
2. Start the FastAPI server and run `python -m app.workers.building_models` as a **separate** long-running process from `backend/`. The API only enqueues rows; it never generates inside a request or FastAPI background task.
3. A supplier owner uploads at least five different views including `front`, records photo consent, enters estimated building attributes, then requests a model on `/supplier/building-photos`.
4. The worker stores a private self-contained GLB. The admin opens `/admin/building-models`, compares its 3D preview with the private source photos, and approves or rejects it. Approval creates a separate public GLB; only then can the buyer map API return `model_url` for an otherwise eligible supplier.

`docker-compose.prod.yml` starts a `building-model-worker` service using the same backend image and environment. With R2 storage, both services share the same buckets. If production is configured with local storage, a shared persistent upload volume is required before running the worker in a separate container.

## API and state

- `GET/POST /api/supplier/building-models`: owner-only model history and idempotent request. POST requires current photo consent and at least five photos including front; the input specification is bounded by Pydantic. The request is rate limited and returns `202`.
- `GET /api/admin/building-models`: bounded admin queue. `POST /api/admin/building-models/{id}/review` approves or rejects; rejection needs a note. Admin decisions are audited.
- `GET /api/building-models/{id}/preview`: owner/admin-only private GLB download, with no-store headers. The admin UI fetches this with its auth token and renders it from a temporary blob URL. Private photo downloads remain on the existing owner/admin file route.
- `GET /api/suppliers/map`: exposes `model_url` only for an approved model with a current photo-consent timestamp, and only when the supplier's company and location visibility checks pass.

Jobs move through `queued → processing → needs_review → approved/rejected`. A worker claims rows using `FOR UPDATE SKIP LOCKED`, records a 120-second lease and retries transient failures up to three times with a short backoff. A lost worker's expired lease can be reclaimed. A new request supersedes an active candidate; an existing approved model stays live until the new one is approved. The database enforces at most one active candidate and one approved model per supplier. The worker and reviewer recheck photo IDs, hashes and consent before finalizing. Replacing/deleting photos or withdrawing photo consent supersedes pending jobs and withdraws approved models immediately in the database, then deletes their storage objects.

Generated GLBs are bounded to 5 MiB and checked for glTF 2 structure, embedded resources and a triangle budget before saving or publishing. The current template has a simple flat roof and two facade choices; it does not infer dimensions, roof shape, window layout or exact signage from photos. Admin rejection and a new supplier request are the correction path. The map renderer and on-map performance are part of step 7, not verified here.

Storage deletion happens after database commit. If the object store fails at that point, an orphaned object can remain until an operator removes it; direct R2/CDN URLs might remain cached after withdrawal. Production cleanup/reconciliation and cache policy should be resolved before relying on instant URL revocation. The map API stops exposing withdrawn URLs immediately.

## Verification

In the isolated local PostgreSQL database `batimatch_models_check_20261207`, revision `f0a61d32c985` upgraded, downgraded and re-upgraded. A fresh local database (`batimatch_models_final_20261207`) migrated and seeded successfully; the final model/photo/map suite passed with 31 tests. The admin review UI rendered a generated GLB and five private source photos in the local browser. No model was approved or published during that check. The full backend suite had one pre-existing Google-auth test failure: `unverified-tok` is shorter than the request's 16-character minimum, so validation returns 422 before the expected 403. The frontend production build passed. Re-run these checks after changing the generator or review flow.
