# Building reconstruction trial — step 5

Status: **local illustrative GLB produced; automatic photo-to-model and Mapbox rendering remain untested**.

## Corrected objective and local result, 6 December 2026

The user clarified that the desired map asset is an **approximate 3D representation**, not a faithful reconstruction of a real building. Real-world photo provenance and survey accuracy are therefore not prerequisites for this *concept feasibility* test. The five separate BatiMatch concept views below were used as **manual visual references** for a fixed procedural prototype; no image-to-3D service was called.

Run `python -m experiments.reconstruction.stylized_demo` from `backend` to regenerate `batimatch-store-demo.glb`, then `python -m experiments.reconstruction.preview_stylized_demo` for `batimatch-store-demo-preview.png`. The model has a flat roof, light corrugated-colored shell, dark front fascia, orange front corners, glass storefront, side windows, and rear service/loading doors. The GLB is 6,444 bytes, self-contained, with 33 box nodes, 8 materials and 396 triangles. Its header, chunk lengths and JSON structure were parsed locally, and the geometry preview was inspected. The dimension values (approximately 18 × 24 × 6.5 scene units) were chosen for illustration; the photos contain no measured scale. The preview has no BatiMatch lettering or photo textures and is deliberately simple.

**What this establishes:** an approximate warehouse asset can be produced locally in GLB form without a reconstruction API, then reviewed before publication. **What it does not establish:** automatic inference of dimensions/roof/orientation from arbitrary supplier photos, recognizable output for every supplier, Mapbox placement/performance, or an approved production generator. A scalable procedural path would need supplier-entered or reviewer-confirmed shape, footprint, height and front orientation; photos remain reference material. A hosted image-to-3D provider is optional if its visual results justify cost and privacy terms. A real-building accuracy study below is now optional research, not a gate for this illustrative product.

## Observed result, 6 December 2026

The offline preflight ran and produced `preflight-2026-12-06.json`. It records **zero reconstruction runs** and **visual quality not measured**. No folder of real, multi-view supplier-building photos has been supplied; the user confirmed that no trial folder exists yet. No Meshy or Tripo API credential or COLMAP/Blender/Meshroom command was found. The machine reports an NVIDIA RTX 4060 Laptop GPU with 8,188 MiB VRAM, but no local reconstruction workload was attempted. This hardware observation does not establish engine compatibility or quality.

The user has configured a Mapbox key. Mapbox renders maps and already-created models; it does not replace the photo-to-model engine. No source images were transmitted to a generation service and no paid generation task was submitted. Production integration, a selected provider and a per-building measured cost remain undecided.

## Supplied illustrative images, 6 December 2026

The user supplied five JPEG files in `New folder (2)` and confirmed that they are illustrative or generated examples. They are not evidence of one real supplier building. A visual inspection shows inconsistent company signs and different facade/loading-bay layouts; assigning them the `front`, `left`, `right`, and `rear` slots of one building would manufacture a multi-view set. No provider-ready real-building manifest was created.

All five files were 2752 × 1536 pixels, 3.62–3.93 MB each. The existing `prepare_building_photo` upload processor accepted all five in memory. Their file SHA-256 prefixes differed (`e179dcdb`, `89480141`, `d817acadb`, `eed42ded`, `0fab2e58`); no EXIF block was present. This verified basic format and size acceptance only. It did not establish pixel-level distinctness, view overlap, real-world provenance, supplier ownership, or reconstruction quality. These five files were subsequently replaced in the user-supplied folder by the four files below. Neither set was uploaded or added to the application database.

## Replacement four-image set, 6 December 2026

At that inspection the folder contained four JPEGs. All were 2752 × 1536 pixels and 3.09–3.41 MB. `prepare_building_photo` accepted each in memory, their file hashes differed, and none had an EXIF block. The set shared a “Builders Supply Co.” sign, corrugated warehouse facade, lumber racks, entrance and loading bays, making it a more coherent *illustration* of one building than the first set. Two images were near-front views, one concentrated on the adjoining long side, and the file named rear showed a receiving area and side wall; a complete rear facade was not demonstrated. Visual consistency did not verify that these were real photos of the same physical building, or provide reliable overlap/geometry for photogrammetry. Provenance and supplier permission for this replacement set were not independently confirmed. These files have since been replaced by the concept sheet below.

That set had **four** images, below BatiMatch's five-to-six-photo collection requirement. It could not pass the current offline preflight manifest, which also requires confirmed real-building provenance and owner permission. Four images fit the maximum number of inputs in the documented Meshy/Tripo multiview requests, but no reconstruction engine or key is configured, and no vendor task has been run. The displayed views also did not supply a trustworthy four-sided `[front, left, back, right]` set. Those files could exercise image handling and an explicitly labeled illustrative prototype; they could not establish a supplier-building accuracy result.

## Five-panel BatiMatch concept sheet, 6 December 2026

At that inspection the folder contained one PNG, `BatiMatch AI Store Views.png` (1536 × 1024 pixels, 2.43 MB). Its five labeled panels showed front, right, back, left and three-quarter views of a black-and-orange BatiMatch storefront. The frontage, sign, roofline and white corrugated walls were visually more consistent than either preceding set, so it is a useful *concept reference* for a stylized map asset. The back panel is a plain service facade with a door and roller shutter. The right and three-quarter panels are similar front-right views; the left panel shows the other long side. Panel-level geometric accuracy and view overlap remain unverified, and the image is a rendered concept rather than evidence of a real supplier premises.

The existing supplier flow counts uploaded files, so this composite was **one image, not five photos**. Its captions, panel borders and background would also contaminate a direct image-to-3D request. The whole PNG passed `prepare_building_photo` in memory, but accepting the file only validated format/size. The user subsequently separated the panels as described below. The composite was never uploaded or submitted to a reconstruction service.

## Five separate concept views, 6 December 2026

The folder now contains five PNGs separated from the concept sheet: `gvgsvgv.png` (front, 514 × 501), `fiifr.png` (left, 707 × 514), `xgvgvgx.png` (right, 527 × 499), `wttsts.png` (back, 480 × 500), and `bfbfhr.png` (three-quarter, 823 × 516). Each file is under 1 MB, has a distinct file hash and passes `prepare_building_photo` in memory. As separate files, they meet the supplier UI's **five-file count** and view-slot shape. They are nevertheless crops from one rendered concept: each retains its caption, and all have a shorter image dimension below 512 pixels. Those limitations may reduce generation quality and should be removed or improved before any illustrative provider trial. No crops were modified, uploaded, or submitted.

These images are suitable for testing the upload workflow or as an explicitly labeled concept input. They do not establish real-building provenance, permission from a real supplier, photo overlap, or reconstruction accuracy. The optional preflight gate for a real building remains blocked. A fixed procedural GLB has now been generated from manually selected concept cues; provider latency and billed cost remain unmeasured.

## Candidate comparison

These are documentation findings, **not measured building results**. Prices/terms must be checked again when choosing the actual account and request configuration.

| Candidate | Input and output constraints | Trial cost baseline | Decision for the trial |
| --- | --- | --- | --- |
| Meshy multi-image v2, fixed `meshy-7.5` | One to four input images; front first. GLB is supported. The six-photo collection cannot be submitted wholesale. | Standard geometry with 2K texture: 30 credits/request; optional low-poly output adds 10 credits. Account/API access requirements apply separately. | Candidate for an illustrative model. Select four real views and retain remaining photos for independent checking. No integration selected yet. |
| Tripo multiview, documented `P1-20260311` configuration | Four ordered input slots: front, left, back, right. Front cannot be omitted; at least two images. `face_limit` can target 48–20,000 faces. | P1 standard-textured multiview: 50 credits/request; the documented conversion is 100 credits/USD. Extra processing/conversion can add charges. | Candidate for comparison, especially low-poly output. Verify current API-version support before writing an adapter. |
| Local COLMAP reconstruction | Requires overlapping, textured views with consistent lighting; the tutorial recommends each object be seen in at least three images. Sparse/dense outputs still need meshing/export preparation for a map-ready GLB. | No hosted generation credits, but local processing time, installation, cleanup and export work are unmeasured. | A control for reconstruction from observations. Five or six disjoint facade photos are not evidence of sufficient overlap. |
| Attribute-based stylized building | Supplier-confirmed dimensions/shape and photos guide a simple illustrative asset. It must be labeled approximate, with dimensions/roof/rotation reviewed. | Compute and manual review cost unmeasured. | Fallback if photo-derived candidates fail. A box made without photos is not a successful reconstruction result. |

Input/format sources: [Meshy v2 multi-image API](https://docs.meshy.ai/en/api/v2/multi-image-to-3d), [Tripo P1 multiview parameters](https://docs.tripo3d.ai/model-generation/multiview-to-model-p1-20260311.html), [COLMAP capture guidance](https://colmap.github.io/tutorial.html).

Price sources: [Meshy API pricing](https://docs.meshy.ai/en/api/pricing), [Tripo API pricing and conversion rate](https://docs.tripo3d.ai/get-started/pricing.html). These are planning estimates in provider credits, not account charges observed in this project.

## Retention and commercial-use checks before sending supplier photos

- Meshy's terms distinguish paid-plan content ownership/privacy options and enterprise arrangements. Its terms describe non-enterprise API output deletion after three days, while its API marketing page describes a Studio exception. Resolve the actual account tier's policy before relying on a retention window; generated-output expiry does not establish input-photo deletion or training exclusion. See [terms](https://www.meshy.ai/terms-of-use), [API offering](https://www.meshy.ai/api), and [enterprise arrangements](https://www.meshy.ai/enterprise).
- Tripo's published API asset policy effective 1 December 2026 describes seven-day generated-asset retention and enterprise exceptions. Its task documentation distinguishes upload tokens from generated-output expiry. Confirm source-photo deletion, private commercial use and training treatment for the chosen paid account against the current agreement. See [asset retention notice](https://developers.tripo3d.ai/en/blog/asset-retention-policy), [task lifecycle](https://developers.tripo3d.ai/en/docs/task-lifecycle), [terms](https://www.tripo3d.ai/terms), and [privacy policy](https://www.tripo3d.ai/privacy).
- Use only supplier-authorized trial images. Source-photo consent in BatiMatch is separate from the provider account's contractual terms. Keep source files private; use a provider-supported direct upload or data URI rather than opening the R2 private bucket. Record the selected subset, model version and task id locally. Do not put keys, source URLs or signed downloads in committed reports.

## Optional real-photo fidelity study

The following is a **proposed pilot**, not an approved spending budget or an already executed experiment.

1. Capture five real sets of five or six views: a daylight warehouse, a storefront, an occluded facade, a low-light building, and a building in a dense Moroccan street. Start with one daylight warehouse as the first smoke run; add the challenge cases only after it produces a reviewable artifact.
2. Use the existing supplier photo screen or an authorized local folder. Capture the same building from different positions, with overlapping visible sections, without unsafe access or trespassing. Include a clear front view; do not invent a rear/roof view that cannot be captured. Keep the same lighting within a set. An absent rear view must be recorded, not silently substituted.
3. Copy `manifest.example.json` into the local photo folder. Fill each building's opaque id, scenario, real-provenance and owner-permission flags and relative file paths. Do not include supplier personal contact data. Keep real photos and generated reports containing photo hashes outside Git.
4. Run the offline check from `backend`:

   ```powershell
   .venv\Scripts\python.exe -m scripts.reconstruction_preflight --manifest C:\Path\To\Trial\manifest.json --output C:\Path\To\Trial\preflight.json
   ```

   The command reads files locally, applies the existing normalized-image checks in memory, reports duplicate content/resolution/exposure warnings and selects the available cardinal views. It does not upload or generate anything. Review warnings manually: image statistics do not measure viewpoint overlap or prove a usable reconstruction. The command exits 2 because input preflight alone cannot pass the reconstruction gate.
5. Choose a candidate with a configured account, reviewed terms, authorization to transmit these specific images, and a run budget. Keep its key in root `.env`; the Mapbox key remains separate. Prefer a fixed model version instead of `latest` so repeat runs are comparable.
6. Submit the same four cardinal views to both candidate services where available. For Tripo, preserve the documented `[front, left, back, right]` slot order; map BatiMatch's `rear` label to `back`. Do not silently fill missing slots with a different facade. For Meshy, front stays first. Retain unused angled views as held-out references. Do not use AI-generated missing views as evidence that the real building was reconstructed.
7. Do two independent runs per candidate per set, recording the exact model/options/seed, selected-view hashes, job state, measured end-to-end seconds, actual billed credits, downloaded artifact hash and any manual cleanup minutes. At the full five-set pilot this is 10 runs per provider, at most 20 jobs. With the baseline options above, that estimates 300 Meshy credits and 500 Tripo P1 credits (USD 5 at the documented Tripo conversion), excluding subscriptions, taxes, failed/retry behavior and optional processing. Do not submit the full batch until the first smoke run is reviewed and the budget is agreed.
8. Inspect each resulting GLB in a local viewer from front, both sides, rear and above, and compare against both submitted and held-out photographs. Check the model at a map-style pitched view and at approximately 64px and 128px display sizes. Separately measure Mapbox rendering/load performance during step 7; a viewer inspection cannot establish map performance.

## Proposed acceptance gate for an optional high-fidelity provider trial

These are project trial targets to ratify with the first real sample, not claims about vendor capability:

- Recognizability: building owner and a second reviewer independently score silhouette/roof, facade layout, entrances/loading areas and held-out-view agreement from 0 (wrong) to 3 (recognizable). Every reviewed aspect must score at least 2 for that run to pass.
- Critical errors: reject materially wrong entrances/loading access, a reconstructed neighbor presented as the supplier premises, floating/inverted geometry, or large uncovered holes. Unseen surfaces remain uncertain even if the model looks plausible.
- Artifact budget: a self-contained GLB with a practical target of at most 5 MiB, 20,000 triangles and 2K textures. Record original and post-processing sizes; cleanup time counts toward cost. These budgets require confirmation on target mobile hardware.
- Operational targets: record latency and cost for every attempt, including failures; proposed initial ceiling is 10 minutes elapsed per completed asset and 10 minutes of manual correction. Do not label a vendor compliant before measuring both runs of each scenario.
- Pilot gate: at least 8 of 10 runs for the same provider pass, covering at least one successful result in every scenario, with no unresolved source-rights/retention issue. A small pilot is directional evidence, not a production reliability guarantee.
- If neither provider passes, keep step 6 photo-to-model automation disabled. Continue with pins and the separate source-photo UI, and evaluate an explicitly reviewed stylized fallback. Do not make private source photos public as a fallback.

## Results ledger

| Measurement | Current evidence |
| --- | --- |
| Illustrative images checked | First set: 5 JPEGs; second set: 4 JPEGs; concept sheet: 1 PNG; current set: 5 separate PNGs; all accepted by the upload image processor |
| Real building sets | 0 provided; supplied images were confirmed illustrative/generated |
| Local approximate GLB | Produced: 6,444 bytes; 33 box nodes; 396 triangles; no external resources |
| Model preview | Generated and inspected locally; simple geometry, no sign texture |
| Provider reconstruction tasks | 0 submitted |
| Recognition / held-out-view quality | Not measured |
| GLB size and topology | Measured for procedural demo only; scale is illustrative |
| Mapbox compatibility and placement | Not measured |
| Latency and actual billed cost | Not measured |
| Selected production provider | None |
| Current gate | Stylized GLB format demonstrated; automatic photo-to-model and map rendering still need a separate trial before production generation |

Three unit tests pass for the offline checker, including refusal to treat preflight as reconstruction success, provenance/duplicate detection, and path containment. Their generated images are synthetic test fixtures and contribute no evidence about building reconstruction.
