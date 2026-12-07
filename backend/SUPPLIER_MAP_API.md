# Bounded supplier map API

`GET /api/suppliers/map` requires a BatiMatch buyer bearer token. Guests receive 401; supplier and admin accounts receive 403, matching the buyer-only map page. Browsing the map does not require the email-verification gate used for chat and RFQ actions.

## Request

Example: `/api/suppliers/map?west=-10&south=30&east=-5&north=36&limit=100`

| Parameter | Contract |
| --- | --- |
| `west`, `east` | Required, finite longitude from -180 to 180. Equal bounds are invalid. `west > east` crosses the antimeridian; `west=180&east=-180` is an invalid empty span. Use -180 to 180 for the whole world. |
| `south`, `north` | Required, finite latitude from -90 to 90; south must be less than north. Boundary points are included. |
| `limit` | Integer from 1 to 200, default 100; caps returned points or cluster cells. |
| `q` | Optional directory-style text search: company name, description, city, or active product name. Maximum 150 characters. |
| `city` | Optional company city **or delivery city**, case-insensitive, matching the directory. Maximum 100 characters. This does not move or replace the confirmed map pin. |
| `region` | Optional company region, maximum 120 characters. |
| `category` | Optional category slug matched through an active product, maximum 100 characters. |
| `supplier_type` | Optional supplier type, maximum 64 characters. |
| `delivery_available` | Optional boolean, default false; true requires an available delivery zone. |

The map always requires `is_active=true`, company verification `verified`, location review `approved`, non-null coordinates/consent timestamp, and no withdrawal timestamp. There is no option to bypass these publication conditions.

## Response

Every successful response includes `Cache-Control: private, no-store`. Consumers should discard prior viewport results when refetching, particularly after filters change. Do not persist supplier positions in browser storage.

```json
{
  "mode": "points",
  "bbox": [-10, 30, -5, 36],
  "limit": 100,
  "total": 0,
  "items": [],
  "clusters": []
}
```

If `total <= limit`, `items` contains all matching supplier points, ordered by company name and id. Each point includes `id`, `name`, `slug`, `city`, `supplier_type`, distinct active-product category names in `categories`, `is_verified=true`, `latitude`, `longitude`, `location_precision`, `location_label`, and nullable `model_url` and `model_bearing_deg`. Link the supplier using `/suppliers/{slug}`. A location marked `approximate` is a supplier-selected representative pin, not a surveyed building position. Model URL and bearing are present only for an approved model with current photo consent; older approved models use a 0° bearing. No private media, contact details, consent timestamps, documents, or review notes are returned.

If `total > limit`, `mode` is `clusters`, `items` is empty, and `clusters` contains viewport-relative grid aggregates:

```json
{
  "id": "0:0",
  "latitude": 33.5,
  "longitude": -7.5,
  "count": 12
}
```

Cluster coordinates are averages of approved points in a cell, **not a supplier location**. At most `limit` cells are returned; their counts sum to `total`. Aggregation happens in PostgreSQL rather than fetching all suppliers/products into application memory. Cluster ids identify cells only within that response's bounding box and limit; do not treat them as globally stable ids. Zoom/refetch a smaller bounding box to reveal individual suppliers. Coincident suppliers can remain grouped even at high zoom; the directory remains the fallback for their individual profiles. No result is silently truncated or offset-paginated.

## Migration and verification

Migration `d8b32f95a710` adds a partial B-tree index over latitude/longitude for approved, verified, active, consented locations. It introduces no PostGIS dependency or supplier data backfill. The planner may choose a sequential scan for a small dataset or world-scale bounds. On an existing large production table, schedule index creation in a suitable maintenance window because regular index creation can block writes.

From `backend`, run `.venv/Scripts/python.exe -m alembic upgrade head` against the intended database, then restart the backend. Tests cover auth, bounds, eligibility, filters, privacy, withdrawal, clustering beyond the cap, and antimeridian centroids. Migration upgrade/downgrade/reapply and 38 related API tests passed against the isolated local database with **both** connection URLs explicitly pinned there. No remote migration was run for step 3.

The buyer map consumes this endpoint for visible bounds; the verified nationwide directory list remains its fallback. Admin location approval remains a later workflow, so pending supplier submissions are intentionally absent from this API.
