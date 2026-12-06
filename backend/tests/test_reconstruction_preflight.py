import json

from PIL import Image

from scripts.reconstruction_preflight import inspect_samples, run


def test_preflight_never_claims_reconstruction_success(monkeypatch):
    monkeypatch.setattr("scripts.reconstruction_preflight.credentials_present", lambda: {"MESHY_API_KEY": True})
    monkeypatch.setattr("scripts.reconstruction_preflight.shutil.which", lambda _: "/test/engine")
    result = run()
    assert result["gate"] == "blocked"
    assert result["reconstruction_runs"] == 0
    assert result["visual_quality"] == "not_measured"


def test_sample_provenance_and_duplicates_are_checked(tmp_path):
    # Synthetic images test tooling only, never reconstruction quality.
    image = Image.new("RGB", (64, 64), "red")
    image.save(tmp_path / "same.jpg")
    manifest = tmp_path / "manifest.json"
    manifest.write_text(json.dumps({"buildings": [{"id": "fixture", "real_building": False,
        "owner_permission": False, "photos": [{"view": view, "path": "same.jpg"}
            for view in ("front", "left", "right", "rear", "angle_left")]}]}))
    result = inspect_samples(manifest)[0]
    assert not result["input_check_passed"]
    assert "Real-building provenance is unconfirmed." in result["issues"]
    assert "Duplicate decoded photo content." in result["issues"]
    assert result["generation_status"] == "not_run"


def test_sample_paths_cannot_escape_manifest_directory(tmp_path):
    manifest = tmp_path / "manifest.json"
    manifest.write_text(json.dumps({"buildings": [{"id": "fixture", "photos": [{"view": "front", "path": "../outside.jpg"}]}]}))
    result = inspect_samples(manifest)[0]
    assert "Photo path must stay inside the manifest folder." in result["issues"]
