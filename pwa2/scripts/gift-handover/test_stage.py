import hashlib
import io
import json
import unittest
from zipfile import ZipFile
from stage import ROOT, ROLE_SUFFIXES, stage_bundle
from pathlib import Path

def sample(change=lambda gift: None, corrupt=False):
    source = io.BytesIO()
    gid = "test_gift"
    media = b"fixture only"
    gift = {"id": gid, "name": "Fixture", "coins": 50, "durationSeconds": 5, "resolution": "1280x720", "files": {}}
    with ZipFile(source, "w") as archive:
        for role, suffix in ROLE_SUFFIXES.items():
            path = gid + "/" + suffix.format(id=gid)
            gift["files"][role] = {"path": path, "bytes": len(media), "sha256": hashlib.sha256(media).hexdigest()}
            archive.writestr(ROOT + path, b"wrong media!" if corrupt and role == "thumbnail" else media)
        change(gift)
        archive.writestr(ROOT + "gift_manifest.json", json.dumps({"pack": "fameverse-live-gift-handover", "version": "1.0", "gifts": [gift]}))
    source.seek(0)
    return source

class StageTests(unittest.TestCase):
    def test_valid_draft_never_publishes_or_approves_price(self):
        bundle = sample(lambda g: g.update(catalog_id="not-authorized", approved_coins=1, active=True))
        with ZipFile(bundle) as archive:
            source_bytes = archive.read(ROOT + "gift_manifest.json")
            original = json.loads(source_bytes)["gifts"][0]
        result = stage_bundle(bundle)
        draft = result["drafts"][0]
        self.assertFalse(result["publishable"])
        self.assertFalse(draft["active"])
        self.assertIsNone(draft["approved_coins"])
        self.assertIsNone(draft["catalog_id"])
        self.assertEqual(draft["proposed_coins"], 50)
        self.assertEqual(draft["source_manifest_coins"], original["coins"])
        self.assertEqual(draft["source_id"], original["id"])
        self.assertEqual(draft["files"], original["files"])
        self.assertEqual(result["source_manifest_sha256"], hashlib.sha256(source_bytes).hexdigest())
        self.assertEqual(draft["visibility"], "CEO_REVIEW_ONLY")
        self.assertEqual(draft["status"], "DRAFT")

    def test_saved_eight_gift_drafts_preserve_owner_handover_values_without_activation(self):
        result = json.loads(Path(__file__).with_name("drafts-dec23.json").read_text())
        expected = {"purple_crystal_butterfly": 100, "amethyst_rose": 50,
                    "crystal_heart": 50, "purple_shooting_star": 50,
                    "royal_crown": 200, "mystic_dolphin": 300,
                    "amethyst_dragon": 400, "royal_phoenix": 500}
        self.assertRegex(result["source_manifest_sha256"], r"^[0-9a-f]{64}$")
        self.assertEqual(len(result["drafts"]), len(expected))
        self.assertEqual({d["source_id"]: d["source_manifest_coins"] for d in result["drafts"]}, expected)
        self.assertFalse(result["publishable"])
        for draft in result["drafts"]:
            self.assertFalse(draft["active"])
            self.assertIsNone(draft["catalog_id"])
            self.assertIsNone(draft["approved_coins"])
            self.assertEqual(draft["proposed_coins"], draft["source_manifest_coins"])
            self.assertEqual(set(draft["files"]), set(ROLE_SUFFIXES))

    def test_rejects_missing_media(self):
        with self.assertRaises(ValueError):
            stage_bundle(sample(lambda g: g["files"].pop("thumbnail")))

    def test_rejects_corrupt_media(self):
        with self.assertRaises(ValueError):
            stage_bundle(sample(corrupt=True))

    def test_rejects_unexpected_paths(self):
        with self.assertRaises(ValueError):
            stage_bundle(sample(lambda g: g["files"]["thumbnail"].update(path="../outside.png")))

if __name__ == "__main__":
    unittest.main()
