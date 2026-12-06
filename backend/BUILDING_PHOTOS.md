# Private building-photo collection

The optional onboarding page `/supplier/building-photos` is linked from the supplier signup success screen, the supplier sidebar and the profile page. Both new password registrations and authenticated buyer-to-supplier upgrades use that success screen. Uploads are available before email verification so suppliers can finish their profile; chat and quotation verification gates remain unchanged.

## Collection API

All collection operations act on the signed-in supplier's **owner** membership. They accept no supplier id or pre-existing media id, which prevents attaching somebody else's image. Administrators can download a source image through the existing authenticated file endpoint; an admin collection-review UI is a later step.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/api/supplier/building-photos` | Return ordered private-photo references, `consent_at` and `ready_for_generation`. |
| PUT | `/api/supplier/building-photos/{view}` | Multipart `file`: create or replace one labeled view. Saves progress immediately. |
| DELETE | `/api/supplier/building-photos/{view}` | Remove that view, its unused media row and storage object; reset consent. |
| PUT | `/api/supplier/building-photos/consent` | JSON `{"consent": true}`: require five distinct validated photos and record consent for future model generation and reviewed publication. |
| DELETE | `/api/supplier/building-photos` | Withdraw consent and remove all source photos and associated media. |

The six allowed view slots, in order, are `front`, `left`, `right`, `rear`, `angle_left`, `angle_right`. Unique database constraints on supplier/view and supplier/pixel hash plus a supplier row lock serialize modifications and enforce the cap. A photograph repeated in a different slot is rejected; sending the same image to its existing slot is idempotent. Replacing or deleting a photo resets consent. A collection with five or six photos and current consent reports `ready_for_generation=true`; it does not start a model job. The generation endpoint does not exist yet and must enforce this gate when implemented.

## Image handling and privacy

`supplier_building_photo` is an image-only private storage purpose. The dedicated upload route uses the existing bounded chunk reader and extension/magic/MIME validation, then Pillow decodes a single-frame JPEG/PNG/WebP of at most 24 megapixels. It applies EXIF orientation and re-encodes a new JPEG without original EXIF, GPS, XMP, comments, filename or color-profile metadata. Both incoming and processed file sizes must fit the configured upload limit. The original image is never stored or sent to R2. Pixel hashes reject exact decoded-image duplicates; visually similar or rephotographed views are not automatically recognized.

The generic upload/delete endpoints cannot bypass collection association or removal. Private downloads require the current owner membership or admin access, including after uploader membership changes, and send `Cache-Control: private, no-store`. Frontend previews fetch with the existing bearer-token refresh flow and use temporary object URLs that are revoked when removed/unmounted. Collection query keys include the user id to avoid reusing another account's collection after login changes. No source-photo data is added to public profile or map responses.

New files are removed if the database transaction fails. Replaced/deleted files are removed after commit using the existing storage service pattern. Storage-provider failures during this final deletion can leave unreferenced objects requiring operational cleanup; a durable storage cleanup queue remains future work. Withdrawal removes authorization/media references before storage deletion, so an orphaned private object cannot be downloaded through the application. This phase creates no public model.

## Deploy and verify

Install updated backend dependencies (`Pillow>=12.0.0`) and apply migration `e9c43a06b820` before restarting the backend. For Docker, rebuild the backend image so Pillow is installed. The migration adds `supplier_building_photos` and nullable `suppliers.building_photo_consent_at`, without backfilling photos or consent.

For local tests explicitly pin **both** `DATABASE_URL` and `DIRECT_DATABASE_URL`, plus `TEST_DATABASE_URL`, to the isolated database; never depend on an empty direct URL being inherited. Upgrade/downgrade/reapply and 55 building-photo/storage/supplier/public/location/map API tests passed there. Tests cover private access and lost membership, duplicate views, limits, formats, EXIF/GPS removal and orientation, animation/pixel rejection, consent, replacement, withdrawal and database-failure cleanup. Nine frontend tests covering Google auth and authenticated binary downloads/token refresh passed, as did the frontend production build. Browser verification against a temporary isolated frontend was attempted, but its address timed out in the browser tool; visual confirmation remains outstanding. No remote migration was run for photo collection.
