"""Offline readiness check for the real-building reconstruction trial.

This does not generate a model, contact a provider, or establish visual quality.
Run from backend: python -m scripts.reconstruction_preflight --manifest ...
"""
import argparse
import hashlib
import json
import os
import shutil
from pathlib import Path

from PIL import Image, ImageStat

VIEWS = {"front", "left", "right", "rear", "angle_left", "angle_right"}
KEYS = ("MESHY_API_KEY", "TRIPO_API_KEY")


def credentials_present() -> dict[str, bool]:
    # Inspect presence only; never output credentials or load database settings.
    values = {key: bool(os.environ.get(key)) for key in KEYS}
    env = Path(__file__).resolve().parents[2] / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8-sig").splitlines():
            key, separator, value = line.partition("=")
            key = key.strip()
            if separator and key in KEYS and key not in os.environ:
                values[key] = bool(value.strip().strip("\"'"))
    return values


def inspect_samples(manifest_path: Path) -> list[dict]:
    manifest = json.loads(manifest_path.read_text(encoding="utf-8-sig"))
    buildings = manifest.get("buildings", [])
    if not buildings:
        raise ValueError("Manifest needs at least one real building.")
    root = manifest_path.resolve().parent
    reports = []
    seen_ids = set()
    for building in buildings:
        identifier = building.get("id")
        if not isinstance(identifier, str) or not identifier.strip() or identifier in seen_ids:
            raise ValueError("Each building needs a unique nonempty id.")
        seen_ids.add(identifier)
        issues = []
        photos = building.get("photos", [])
        if not 5 <= len(photos) <= 6:
            issues.append("Requires five or six photos.")
        if building.get("real_building") is not True:
            issues.append("Real-building provenance is unconfirmed.")
        if building.get("owner_permission") is not True:
            issues.append("Owner permission for this trial is unconfirmed.")
        records, views, hashes = [], set(), set()
        for photo in photos:
            view = photo.get("view")
            if view not in VIEWS or view in views:
                issues.append("Unknown or repeated view label.")
            views.add(view)
            relative = Path(photo.get("path", ""))
            path = (root / relative).resolve()
            if relative.is_absolute() or not path.is_relative_to(root):
                issues.append("Photo path must stay inside the manifest folder.")
                continue
            try:
                # Same normalized image processing as supplier uploads. Originals
                # are only read in memory and never exported by this command.
                from app.services.building_photos import prepare_building_photo
                import mimetypes
                content = path.read_bytes() if path.stat().st_size <= 10 * 1024 * 1024 else b""
                clean, fingerprint = prepare_building_photo(content, path.name, mimetypes.guess_type(path.name)[0], 10 * 1024 * 1024)
                from io import BytesIO
                with Image.open(BytesIO(clean)) as image:
                    width, height = image.size
                    small = image.convert("L")
                    small.thumbnail((256, 256))
                    luminance = ImageStat.Stat(small).mean[0]
                warnings = []
                if min(width, height) < 512:
                    warnings.append("Low resolution: manually review detail.")
                if luminance < 40 or luminance > 220:
                    warnings.append("Exposure needs manual review.")
                if fingerprint in hashes:
                    issues.append("Duplicate decoded photo content.")
                hashes.add(fingerprint)
                records.append({"view": view, "width": width, "height": height, "pixel_hash": fingerprint,
                                "normalized_sha256": hashlib.sha256(clean).hexdigest(),
                                "mean_luminance": round(luminance, 2), "warnings": warnings})
            except Exception as exc:
                # Exception strings can contain local paths: output only a class.
                issues.append(f"Unreadable or invalid photo ({type(exc).__name__}).")
        if "front" not in views:
            issues.append("Front view is required for provider comparison.")
        reports.append({"id": identifier, "scenario": building.get("scenario"), "issues": issues,
                        "photos": records, "input_check_passed": not issues,
                        "provider_subset": [view for view in ("front", "left", "rear", "right") if view in views],
                        "generation_status": "not_run", "visual_quality": "not_measured"})
    return reports


def run(manifest_path: Path | None = None) -> dict:
    engines = {name: shutil.which(name) is not None for name in ("colmap", "blender", "meshroom_batch")}
    credentials = credentials_present()
    result = {"kind": "offline_preflight_only", "gate": "blocked", "reconstruction_runs": 0,
              "visual_quality": "not_measured", "credentials_present": credentials, "local_engines": engines,
              "buildings": [], "blockers": []}
    if manifest_path is None:
        result["blockers"].append("No real-building sample manifest provided.")
    else:
        result["buildings"] = inspect_samples(manifest_path)
        if not all(building["input_check_passed"] for building in result["buildings"]):
            result["blockers"].append("Sample input checks failed.")
    if not any(engines.values()) and not any(credentials.values()):
        result["blockers"].append("No local reconstruction engine or candidate API credential configured.")
    # Even valid inputs are not evidence that a building can be reconstructed.
    result["blockers"].append("Real generated artifacts, measured costs/latency, terms checks and visual review are required before step 6.")
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    try:
        result = run(args.manifest)
    except (ValueError, OSError, TypeError, AttributeError) as exc:
        parser.exit(2, f"Invalid manifest ({type(exc).__name__}).\n")
    payload = json.dumps(result, indent=2, ensure_ascii=False) + "\n"
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(payload, encoding="utf-8")
    print(payload, end="")
    return 2  # Quality gate intentionally cannot pass on preflight evidence.


if __name__ == "__main__":
    raise SystemExit(main())
