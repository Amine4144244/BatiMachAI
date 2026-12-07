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

Implementation status: initial page, lazy Mapbox loading, buyer route guard, verified supplier list with pagination, navigation links, failure states and build configuration are implemented. Step 7 connected the viewport API, markers, clusters and selected model rendering. A local browser check with the configured public token confirmed the buyer map renders; signed-out route access returns the login gate. See `PRODUCTION_IMPLEMENTATION.md` for token restrictions and deployment setup.

Create a Mapbox account and a URL-restricted **public** browser token for local and production origins. Add `VITE_MAPBOX_PUBLIC_TOKEN` to the root `.env.example`, production build arguments and deployment documentation. Never put a secret token in Vite variables. Add Mapbox GL JS and its CSS to the frontend, then create a lazy-loaded `/app/suppliers/map` buyer route linked from the supplier directory/navigation and protected with the existing buyer role guard. Use the public editorial layout, a list beside the map, keyboard-accessible supplier cards and a usable list fallback if WebGL or Mapbox fails. Initialize the map only when the page opens to limit map loads.

**Done when:** the page loads in local development with a token; missing token, network failure and unsupported WebGL produce clear fallback states; no supplier point is inferred from a city name.

### 2. Store a confirmed, consented supplier location

Implementation status: added nullable location fields and database constraints, separate review/consent timestamps, supplier-owned `GET/PUT/DELETE /api/supplier/location`, and a location card in the supplier profile. The card supports clicking/dragging a Mapbox pin, numeric coordinates as an accessible fallback, precision/label, explicit consent and withdrawal. Each save returns to pending review. Public responses still omit coordinates; buyer map publication and admin approval are later steps. Apply Alembic head before running the updated backend. Automated validation results and deployment details are recorded in `PRODUCTION_IMPLEMENTATION.md`.

Add an Alembic migration for nullable supplier longitude/latitude (bounded to valid geographic ranges), location precision/label, consent timestamp, and a separate location-review state. Keep the existing textual address. Add an authenticated supplier endpoint to set or withdraw a location and a UI with a draggable pin and explicit confirmation. A typed address may help move the map, but the supplier must confirm the pin. Do not persist temporary Mapbox geocoding results; if automatic geocoding is later required, use Mapbox's permanent geocoding option and account for its billing requirements. Backfill no coordinates by guessing from existing cities.

**Done when:** a supplier can save, revise and withdraw a confirmed pin; invalid coordinates and non-owner updates are rejected; existing suppliers continue to work without a pin.

### 3. Publish a bounded map API

Implementation status: `GET /api/suppliers/map` requires a buyer session and finite bounding coordinates. Filters match the directory. Responses contain only active, verified suppliers with approved, consented locations and no withdrawal. At most 200 points are returned; dense viewports use database-side grid clusters whose counts cover all matches. A partial location index is included in migration `d8b32f95a710`; current-consent approved model URLs and bearing are returned where eligible. The viewport frontend integration is completed in step 7. Location review is separate from company review; pending locations remain hidden until the admin location-review endpoint/UI is shipped.

Add `GET /api/suppliers/map` with buyer authentication, a geographic bounding box and optional filters consistent with the directory (category, city, type). Return only active, verified suppliers whose confirmed location is approved and consent is current. Return id, name, slug, categories, city, verification flag, coordinates and optional approved model URL; never expose private photo URLs or verification documents. Use an indexed query and a response limit; cluster or aggregate when the viewport contains too many points. Use the same profile link and grounded supplier information as the directory.

**Done when:** hidden/pending/withdrawn locations never appear; bounds and filters work; dense views remain responsive; map cards link to the correct profiles.

### 4. Collect five or six building photos after signup

Implementation status: private six-view collection, authenticated owner uploads/previews, fixed view order, immediate progress saves, duplicate detection, replacement/deletion/withdrawal cleanup, metadata removal and explicit photo consent are implemented. Signup/upgrade success links to `/supplier/building-photos`, also available from the profile and supplier navigation. Five validated distinct photos plus consent make the collection eligible for the separate step 6 generation request; registration remains optional. Migration `e9c43a06b820`, Pillow dependency, and 55 related backend tests were verified locally. See `backend/BUILDING_PHOTOS.md` for the contract, deployment, and remaining visual/operational limitations.

Add a `supplier_building_photo` purpose to storage as **private** media, with existing MIME, size, content validation and chunked upload limits. Add a supplier-owned photo association with order/view label and a maximum of six active files. In a new post-registration step and on the supplier profile, guide the supplier to capture front, left, right, rear and two angled views where safe and available. Permit saving progress and replacing images. Require five accepted photos before requesting model generation, but do **not** block supplier registration or listing on photos. Strip EXIF/location metadata before storage or public processing, and use consent text for model generation and publication.

**Done when:** both password signup and Google buyer-to-supplier upgrade reach the same photo step; only the owner/admin can read source photos; invalid, oversized, duplicate or excess uploads fail safely; replacement and withdrawal clean up unused media.

### 5. Run a small reconstruction feasibility test

Current status: **procedural generation, asynchronous review, and local Mapbox rendering implemented and verified**. The user confirmed a recognizable approximation is the objective. The local procedural warehouse experiment remains a fixed concept asset; production generation accepts supplier estimated attributes and private photos remain admin review references. No reconstruction API is used. See steps 6 and 7 and `backend/BUILDING_MODELS.md` for the implementation limits and test evidence.

For production, make the procedural building template accept reviewed attributes such as footprint, height, roof, front orientation, entrance and loading-door placement. Let submitted photos guide supplier/admin review; do not infer precise dimensions from them. Compare an image-to-3D provider only if better visual detail is worth its cost and handling terms. Five or six photos do **not** establish reliable photogrammetry of an entire building. Record any provider choice and expected cost here before integrating it.

**Gate:** proceed to automated generation only after a parameterized template or selected provider yields reviewable assets at map scale, with explicit approximate labeling. The current fixed demo satisfies file-format feasibility only. The map can release with pins and photo galleries first.

### 6. Add asynchronous model generation and review

Implementation status: PostgreSQL-backed leased jobs, bounded procedural GLB generation, separate worker process/container, supplier request form, private owner/admin preview, admin 3D/photo review, approval/rejection audit, and publication gating are implemented. The supplier enters approximate dimensions, accent colour and storefront/warehouse facade; photos are **private review references**, not automatically reconstructed into geometry. Active jobs are superseded by newer inputs, consent/photo changes withdraw published models, and a previous approved model remains live while a new unchanged-photo request awaits approval. Migration `f0a61d32c985`, deployment commands, privacy limitations and test evidence are in `backend/BUILDING_MODELS.md`.

Create a `supplier_building_models` record or equivalent with supplier id, source-photo ids, generation version, job state (`queued`, `processing`, `needs_review`, `approved`, `failed`), failure reason, artifact key, and reviewer timestamps. Queue generation in a durable worker rather than a FastAPI request or short-lived background task; the current project has no job queue, so select the smallest production-compatible worker and retry mechanism at this stage. Keep photos and unapproved GLB artifacts private. Validate generated file type, size, polygon/texture budget and origin before publishing. Save a small approved GLB in public storage and expose its URL only after admin approval. A new model must not replace the live one until approved; withdrawal removes it from the map promptly.

**Done when:** duplicate requests cannot create competing active models; worker failures are visible and retryable; unapproved or withdrawn artifacts are inaccessible through public APIs; stale jobs cannot publish over newer submissions.

### 7. Render models selectively on the map

Implementation status: the buyer map now requests the bounded API for its visible extent, renders point/cluster layers, and offers an accessible viewport supplier selector. Selecting an eligible supplier at zoom 16 or higher loads only that approved GLB into a native Mapbox model layer. The marker stays present during loading/failure; the client caps the download at 5 MiB and times out after 12 seconds. The supplier supplies an optional front bearing (0° north by default for older approved models); the map labels every model as approximate. The local browser showed the approved test model anchored and scaling with zoom, and its loaded state stayed stable after the timeout window. The persistent nationwide directory remains the fallback. The reviewed location and model used for the browser check existed only in an isolated local test database; no production location or model was published. Public R2/CDN model URLs need CORS permission for the frontend origin; otherwise the marker fallback appears. The production frontend build and 31 focused backend tests passed against a clean isolated local database.

Start with clustered point markers at regional zoom. At a close zoom and for a selected supplier, load only its approved GLB using a Mapbox model layer or a Three.js custom layer if the chosen output requires it. Place and scale it from the confirmed pin and reviewed dimensions/orientation; label it “Représentation approximative.” Keep a marker if the model is unavailable or fails to render. Cap simultaneous model count, avoid loading all GLBs in a viewport, and respect reduced-motion settings.

**Done when:** models remain anchored while panning/zooming; a slow or invalid asset cannot break the map; mobile and low-power devices retain a functional supplier list and markers.

### 8. Review, test and release

Implementation status: full backend suite (88 passed), frontend production build, and migration from an empty isolated local PostgreSQL database are checked. The admin verification screen now has a separate location queue and approve/reject endpoint; rejection requires a reason, decisions are audited, and company verification remains unchanged. The admin also has the separate model photo/3D review queue. Before a production release, configure production Mapbox origin restrictions and public-token CORS for the model bucket, confirm R2/worker health and rollback procedure, apply migration `f0a61d32c985` to the intended database, deploy API/frontend/worker together, and smoke-test location withdrawal and model visibility. No production migration or deployment was performed. Roll out consented pins first; enable optional photos and model generation in a later controlled phase.

## Decisions to confirm before implementation

1. **Confirmed:** the desired 3D result is an illustrative, recognizable approximation. A faithful reconstruction is outside this feature's goal.
2. Should buyers see exact supplier premises or an approximate location? The plan assumes exact coordinates are shown only after supplier consent and admin review.

## External dependencies and cost checks

Mapbox renders 3D GLB/glTF models through model layers or custom rendering: https://docs.mapbox.com/style-spec/guides/using-3d-models/ and https://docs.mapbox.com/mapbox-gl-js/example/add-3d-model/ . Mapbox bills web map loads: https://www.mapbox.com/pricing . Temporary geocoding results cannot be stored; permanent geocoding has separate terms and billing prerequisites: https://docs.mapbox.com/help/dive-deeper/understand-temporary-vs-permanent-geocoding/ . Mapbox provides map rendering and geocoding; a separate reconstruction service or pipeline is needed to turn photos into a building model.
