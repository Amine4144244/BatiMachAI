# Supplier map and approximate 3D buildings

## Goal and product contract

Give signed-in buyers a map of supplier locations with the same supplier facts available in the existing directory. A supplier can confirm a map pin and submit five or six exterior photos. An approved supplier may then appear with an *illustrative* 3D building model. The model is not a survey, proof of premises, or a promise of stock or delivery.

The first release must be useful without generated models. A supplier with an approved location but no model gets a normal marker. The map shows verified, active suppliers only; the existing directory's visibility rules do not change. Do not show a precise location until the supplier has explicitly opted in and an admin has approved it. A supplier can withdraw location consent, which removes the public point and model.

## Existing integration points

- `Supplier` in `backend/app/models/catalogue.py` stores city, region and optional address, but no coordinates or model.
- `POST /api/public/supplier-applications` and `/upgrade` in `backend/app/api/public.py` create the account and pending supplier. `/api/files/upload` requires authentication, so photo upload belongs **after** account creation, in a guided onboarding step reachable from the supplier portal.
- `backend/app/services/storage.py` currently accepts public `supplier_logo` and `product_image`, and private `supplier_doc` and `rfq_attachment`. Add dedicated media purposes; do not reuse document or product-image purposes.
- `backend/app/api/admin.py` and `frontend/src/pages/admin/AdminVerificationPage.tsx` provide the existing review flow.
- `frontend/src/App.tsx` defines routes; `frontend/src/components/layout/PublicHeader.tsx` links to the supplier directory. Add the buyer map alongside it without changing the AI chat workspace.

## Step-by-step implementation

### 1. Set up Mapbox and the initial map page

Implementation status: initial page, lazy Mapbox loading, buyer route guard, verified supplier list with pagination, navigation links, failure states and build configuration are implemented. Production build and existing Google-auth regression tests pass. Signed-out route access was checked in the browser. Token-enabled rendering and buyer-page visual checks remain pending: the documented demo buyer credentials were rejected by the running backend. Add the public token to root `.env`, restart Vite, and open `/app/suppliers/map` while signed in as a buyer. See `PRODUCTION_IMPLEMENTATION.md` for token restrictions and deployment setup.

Create a Mapbox account and a URL-restricted **public** browser token for local and production origins. Add `VITE_MAPBOX_PUBLIC_TOKEN` to the root `.env.example`, production build arguments and deployment documentation. Never put a secret token in Vite variables. Add Mapbox GL JS and its CSS to the frontend, then create a lazy-loaded `/app/suppliers/map` buyer route linked from the supplier directory/navigation and protected with the existing buyer role guard. Use the public editorial layout, a list beside the map, keyboard-accessible supplier cards and a usable list fallback if WebGL or Mapbox fails. Initialize the map only when the page opens to limit map loads.

**Done when:** the page loads in local development with a token; missing token, network failure and unsupported WebGL produce clear fallback states; no supplier point is inferred from a city name.

### 2. Store a confirmed, consented supplier location

Implementation status: added nullable location fields and database constraints, separate review/consent timestamps, supplier-owned `GET/PUT/DELETE /api/supplier/location`, and a location card in the supplier profile. The card supports clicking/dragging a Mapbox pin, numeric coordinates as an accessible fallback, precision/label, explicit consent and withdrawal. Each save returns to pending review. Public responses still omit coordinates; buyer map publication and admin approval are later steps. Apply Alembic head before running the updated backend. Automated validation results and deployment details are recorded in `PRODUCTION_IMPLEMENTATION.md`.

Add an Alembic migration for nullable supplier longitude/latitude (bounded to valid geographic ranges), location precision/label, consent timestamp, and a separate location-review state. Keep the existing textual address. Add an authenticated supplier endpoint to set or withdraw a location and a UI with a draggable pin and explicit confirmation. A typed address may help move the map, but the supplier must confirm the pin. Do not persist temporary Mapbox geocoding results; if automatic geocoding is later required, use Mapbox's permanent geocoding option and account for its billing requirements. Backfill no coordinates by guessing from existing cities.

**Done when:** a supplier can save, revise and withdraw a confirmed pin; invalid coordinates and non-owner updates are rejected; existing suppliers continue to work without a pin.

### 3. Publish a bounded map API

Implementation status: `GET /api/suppliers/map` now requires a buyer session and finite bounding coordinates. Filters match the directory. Responses contain only active, verified suppliers with approved, consented locations and no withdrawal. At most 200 points are returned; dense viewports use database-side grid clusters whose counts cover all matches. A partial location index is included in migration `d8b32f95a710`; `model_url` remains null until approved model storage exists. Upgrade/downgrade/reapply checks and 38 map/location/supplier/public API tests pass in the isolated local database. See `backend/SUPPLIER_MAP_API.md` for the full contract. This step publishes the API; frontend viewport/marker integration and admin location approval are still outstanding.

Add `GET /api/suppliers/map` with buyer authentication, a geographic bounding box and optional filters consistent with the directory (category, city, type). Return only active, verified suppliers whose confirmed location is approved and consent is current. Return id, name, slug, categories, city, verification flag, coordinates and optional approved model URL; never expose private photo URLs or verification documents. Use an indexed query and a response limit; cluster or aggregate when the viewport contains too many points. Use the same profile link and grounded supplier information as the directory.

**Done when:** hidden/pending/withdrawn locations never appear; bounds and filters work; dense views remain responsive; map cards link to the correct profiles.

### 4. Collect five or six building photos after signup

Implementation status: private six-view collection, authenticated owner uploads/previews, fixed view order, immediate progress saves, duplicate detection, replacement/deletion/withdrawal cleanup, metadata removal and explicit photo consent are implemented. Signup/upgrade success links to `/supplier/building-photos`, also available from the profile and supplier navigation. Five validated distinct photos plus consent mark the collection ready for a future generation request; registration remains optional and no model job is started. Migration `e9c43a06b820`, Pillow dependency, and 55 related backend tests were verified locally. See `backend/BUILDING_PHOTOS.md` for the contract, deployment, and remaining visual/operational limitations.

Add a `supplier_building_photo` purpose to storage as **private** media, with existing MIME, size, content validation and chunked upload limits. Add a supplier-owned photo association with order/view label and a maximum of six active files. In a new post-registration step and on the supplier profile, guide the supplier to capture front, left, right, rear and two angled views where safe and available. Permit saving progress and replacing images. Require five accepted photos before requesting model generation, but do **not** block supplier registration or listing on photos. Strip EXIF/location metadata before storage or public processing, and use consent text for model generation and publication.

**Done when:** both password signup and Google buyer-to-supplier upgrade reach the same photo step; only the owner/admin can read source photos; invalid, oversized, duplicate or excess uploads fail safely; replacement and withdrawal clean up unused media.

### 5. Run a small reconstruction feasibility test

Current status: **local approximate GLB produced; automatic generation and map rendering untested**. The user confirmed that a recognizable, approximate building is the objective. The five separate BatiMatch concept PNGs were used as manual visual references for a local procedural warehouse model (`backend/experiments/reconstruction/batimatch-store-demo.glb`) and inspected preview. Its 6,444-byte GLB is self-contained and uses 396 triangles. It is a fixed concept asset with invented dimensions and no signage texture, not an automatic conversion of arbitrary supplier photos. A reconstruction API key is not necessary for this procedural route. The optional image-to-3D vendor comparison and real-photo fidelity study remain documented in `backend/experiments/reconstruction/FEASIBILITY.md`; they no longer block the illustrative concept. Production generation still needs a parameterized shape/scale/orientation input, review, durable jobs, and Mapbox validation.

For production, make the procedural building template accept reviewed attributes such as footprint, height, roof, front orientation, entrance and loading-door placement. Let submitted photos guide supplier/admin review; do not infer precise dimensions from them. Compare an image-to-3D provider only if better visual detail is worth its cost and handling terms. Five or six photos do **not** establish reliable photogrammetry of an entire building. Record any provider choice and expected cost here before integrating it.

**Gate:** proceed to automated generation only after a parameterized template or selected provider yields reviewable assets at map scale, with explicit approximate labeling. The current fixed demo satisfies file-format feasibility only. The map can release with pins and photo galleries first.

### 6. Add asynchronous model generation and review

Create a `supplier_building_models` record or equivalent with supplier id, source-photo ids, generation version, job state (`queued`, `processing`, `needs_review`, `approved`, `failed`), failure reason, artifact key, and reviewer timestamps. Queue generation in a durable worker rather than a FastAPI request or short-lived background task; the current project has no job queue, so select the smallest production-compatible worker and retry mechanism at this stage. Keep photos and unapproved GLB artifacts private. Validate generated file type, size, polygon/texture budget and origin before publishing. Save a small approved GLB in public storage and expose its URL only after admin approval. A new model must not replace the live one until approved; withdrawal removes it from the map promptly.

**Done when:** duplicate requests cannot create competing active models; worker failures are visible and retryable; unapproved or withdrawn artifacts are inaccessible through public APIs; stale jobs cannot publish over newer submissions.

### 7. Render models selectively on the map

Start with clustered point markers at regional zoom. At a close zoom and for a selected supplier, load only its approved GLB using a Mapbox model layer or a Three.js custom layer if the chosen output requires it. Place and scale it from the confirmed pin and reviewed dimensions/orientation; label it “Représentation approximative.” Keep a marker if the model is unavailable or fails to render. Cap simultaneous model count, avoid loading all GLBs in a viewport, and respect reduced-motion settings.

**Done when:** models remain anchored while panning/zooming; a slow or invalid asset cannot break the map; mobile and low-power devices retain a functional supplier list and markers.

### 8. Review, test and release

Extend the admin verification screen to inspect the pin, source photos and model preview, and to approve/reject location and model separately from the existing company verification decision. Add backend tests for role/ownership, coordinates, consent withdrawal, publication filters, upload limits, worker state transitions and stale results. Add frontend checks for list/map synchronization, filtering, failure fallback and model selection. Run backend tests, frontend build, migrations against a disposable database, and a local browser pass with seeded suppliers before deploying. Release the pin map first, then enable photo intake, then turn on generation behind a feature flag after the feasibility gate.

## Decisions to confirm before implementation

1. **Confirmed:** the desired 3D result is an illustrative, recognizable approximation. A faithful reconstruction is outside this feature's goal.
2. Should buyers see exact supplier premises or an approximate location? The plan assumes exact coordinates are shown only after supplier consent and admin review.

## External dependencies and cost checks

Mapbox renders 3D GLB/glTF models through model layers or custom rendering: https://docs.mapbox.com/style-spec/guides/using-3d-models/ and https://docs.mapbox.com/mapbox-gl-js/example/add-3d-model/ . Mapbox bills web map loads: https://www.mapbox.com/pricing . Temporary geocoding results cannot be stored; permanent geocoding has separate terms and billing prerequisites: https://docs.mapbox.com/help/dive-deeper/understand-temporary-vs-permanent-geocoding/ . Mapbox provides map rendering and geocoding; a separate reconstruction service or pipeline is needed to turn photos into a building model.
