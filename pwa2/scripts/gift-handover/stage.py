"""Offline, read-only Fameverse gift handover staging. Never publishes or changes prices."""
import argparse
import hashlib
import json
import re
from pathlib import PurePosixPath
from zipfile import ZipFile

ROOT = "Fameverse_Live_Gift_Handover/"
ROLE_SUFFIXES = {
    "transparentWebM": "{id}.webm",
    "originalVideo": "{id}_original.mp4",
    "iphonePreview": "{id}_preview_iphone.mp4",
    "originalAudio": "{id}_audio.m4a",
    "thumbnail": "{id}_thumbnail.png",
    "fallbackColor": "fallback/{id}_color.mp4",
    "fallbackAlphaMatte": "fallback/{id}_alpha_matte.mp4",
}

def stage_bundle(bundle):
    with ZipFile(bundle) as archive:
        names = archive.namelist()
        if len(set(names)) != len(names):
            raise ValueError("Duplicate archive entries")
        manifest_bytes = archive.read(ROOT + "gift_manifest.json")
        manifest = json.loads(manifest_bytes)
        if manifest.get("pack") != "fameverse-live-gift-handover" or manifest.get("version") != "1.0":
            raise ValueError("Unsupported handover")
        gifts = manifest.get("gifts")
        if not isinstance(gifts, list) or not gifts:
            raise ValueError("Missing gifts")
        ids = set()
        drafts = []
        for gift in gifts:
            gid = gift["id"]
            if not isinstance(gid, str) or not re.fullmatch(r"[a-z0-9_]+", gid) or gid in ids:
                raise ValueError("Invalid or duplicate gift ID")
            ids.add(gid)
            if not isinstance(gift["name"], str) or not gift["name"].strip():
                raise ValueError("Missing gift name")
            if type(gift["coins"]) is not int or gift["coins"] <= 0:
                raise ValueError("Invalid proposed price")
            files = gift["files"]
            if set(files) != set(ROLE_SUFFIXES):
                raise ValueError("Incomplete media roles")
            for role, suffix in ROLE_SUFFIXES.items():
                asset = files[role]
                expected = gid + "/" + suffix.format(id=gid)
                if asset["path"] != expected or ".." in PurePosixPath(expected).parts:
                    raise ValueError("Unexpected asset path")
                info = archive.getinfo(ROOT + expected)
                if type(asset["bytes"]) is not int or info.file_size != asset["bytes"] or info.file_size <= 0:
                    raise ValueError("Asset size mismatch")
                digest = hashlib.sha256()
                with archive.open(info) as source:
                    for block in iter(lambda: source.read(1024 * 1024), b""):
                        digest.update(block)
                if digest.hexdigest() != asset["sha256"]:
                    raise ValueError("Asset hash mismatch")
            drafts.append({
                "source_id": gid, "name": gift["name"],
                "proposed_coins": gift["coins"], "source_manifest_coins": gift["coins"],
                "duration_seconds": gift["durationSeconds"],
                "resolution": gift["resolution"], "files": files,
                "catalog_id": None, "approved_coins": None, "active": False,
                "visibility": "CEO_REVIEW_ONLY", "status": "DRAFT",
                "audio_source": "embedded_webm_only",
                "ios_transparency": "REQUIRES_ENGINE_ACCEPTANCE",
            })
        return {"version": 1, "source": manifest["pack"],
                "source_manifest_sha256": hashlib.sha256(manifest_bytes).hexdigest(),
                "publishable": False, "drafts": drafts}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle")
    args = parser.parse_args()
    print(json.dumps(stage_bundle(args.bundle), indent=2))
