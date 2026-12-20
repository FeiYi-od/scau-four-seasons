# SPDX-License-Identifier: MIT
"""Verify the small R79 sign page without any local Blender or triangle files."""
import gzip
import hashlib
import json
from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1] / "content/authoring"
TAG = "taishan-eastlab-signs"


class EastLabSigns(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index, = json.loads((ROOT / "signs/index.json").read_bytes())["sites"]
        cls.data = (ROOT / "signs" / (TAG + ".json.gz")).read_bytes()
        cls.page = json.loads(gzip.decompress(cls.data))
        cls.rows = [label for obj in cls.page["objects"] for label in obj["labels"]]

    def test_catalog_and_host(self):
        self.assertEqual(self.index["digest"], hashlib.sha256(self.data).hexdigest())
        self.assertEqual(self.index["bytes"], len(self.data))
        self.assertEqual(self.index["id"], TAG)
        self.assertEqual(self.page["id"], TAG)
        host, = [s for s in json.loads((ROOT / "blender/index.json").read_bytes())["sites"]
                 if s["id"] == "taishan-eastlab"]
        for name in ["codes", "sha256", "zone", "parcel"]:
            self.assertEqual(self.index[name], host[name])
        self.assertEqual(len(self.rows), 79)
        self.assertEqual(len(self.page["objects"]), 12)
        self.assertNotIn("glbSHA256", self.page)

    def test_source_ranges_and_names(self):
        ids = set()
        count = 0
        for obj in self.page["objects"]:
            self.assertEqual(obj["start"], count)
            self.assertEqual(obj["role"], "sign")
            for label in obj["labels"]:
                suffix = hashlib.sha256(label["name"].encode("utf-8")).hexdigest()[:20]
                self.assertEqual(label["id"], TAG + "." + suffix)
                self.assertEqual(label["sourceId"], label["source"] + "." + suffix)
                self.assertNotIn(label["id"], ids)
                ids.add(label["id"])
                self.assertEqual(label["start"], count)
                self.assertGreater(label["triangles"], 0)
                count += label["triangles"]
                self.assertNotIn("屏幕", label["collection"])
                self.assertNotIn("实梯行", label["collection"])
                self.assertIn(label["font"], self.page["fonts"])
                self.assertIn(label["material"], obj["materials"])
                outer, inner = obj["bounds"], label["bounds"]
                for k in range(3):
                    self.assertLessEqual(outer[0][k], inner[0][k])
                    self.assertGreaterEqual(outer[1][k], inner[1][k])
            self.assertEqual(count, obj["start"] + obj["triangles"])
        self.assertEqual(count, self.index["counts"]["triangles"])
        self.assertLess(count, 19000)

    def test_room_sign_and_landing_numbers(self):
        by_name = {label["name"]: label for label in self.rows}
        self.assertEqual(by_name["423 · 廊侧门牌"]["text"], "423")
        self.assertEqual(by_name["423 · 房名"]["text"], "计算机室")
        self.assertEqual(by_name["东实 · 入口题名"]["text"].replace(" ", ""), "东区实验楼")
        for floor in range(1, 7):
            self.assertEqual(by_name[f"实梯景 · {floor}F 楼层"]["text"], str(floor))
        plaques = [label for label in self.rows if "layout" in label]
        self.assertEqual(len(plaques), 5)
        for plaque in plaques:
            b = plaque["bounds"]
            self.assertGreater(plaque["layout"]["sourceWidth"], 1.13)
            self.assertAlmostEqual(b[1][0] - b[0][0], .64, delta=.0011)


if __name__ == "__main__":
    unittest.main()
