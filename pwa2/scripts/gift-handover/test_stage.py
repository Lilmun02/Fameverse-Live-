import hashlib
import io
import json
import unittest
from zipfile import ZipFile
from stage import ROOT, ROLE_SUFFIXES, stage_bundle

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
        result = stage_bundle(sample())
        draft = result["drafts"][0]
        self.assertFalse(result["publishable"])
        self.assertFalse(draft["active"])
        self.assertIsNone(draft["approved_coins"])
        self.assertIsNone(draft["catalog_id"])
        self.assertEqual(draft["proposed_coins"], 50)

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
