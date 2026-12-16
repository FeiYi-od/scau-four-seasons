# SPDX-License-Identifier: MIT
"""Run python3 -B src/districts/center/library_test.py, optionally with R74_INDEX set."""
import json
import math
import os
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from center import library as lib
from scene import MeshCollector


class Library(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.m = MeshCollector()
        cls.m.district = "center"
        lib.build(cls.m)
        cls.metadata = json.loads((HERE/"library.json").read_text(encoding="utf-8"))
        cls.west = cls.m.sites["center-lib-west"]
        cls.info = cls.m.sites["center-lib-info"]

    def test_anchors_and_original_components(self):
        self.assertEqual({s["id"] for s in self.metadata["sites"]}, set(self.m.sites))
        self.assertFalse(self.metadata.get("replaceIds"))
        for row in self.metadata["sites"]:
            site = self.m.sites[row["id"]]
            self.assertEqual(list(site["xy"]), row["xy"])
            self.assertEqual([site["pad"]], row["ids"])
            self.assertFalse(row.get("replaceIds") or row.get("replaceNames"))
            for cut in row["removeParts"]:
                self.assertTrue(cut["name"].endswith(" ｜ "+site["pad"]))
                last = 0
                for first, stop in cut["ranges"]:
                    self.assertTrue(last <= first < stop <= cut["verts"])
                    last = stop
                if os.environ.get("R74_INDEX"):
                    source = Path(os.environ["R74_INDEX"])/(site["pad"]+".json")
                    objects = json.loads(source.read_text(encoding="utf-8"))
                    obj = next(o for o in objects if o["name"] == cut["name"])
                    self.assertTrue(obj["vis"])
                    self.assertEqual(len(obj["verts"]), cut["verts"])
                    deleted = {i for start, end in cut["ranges"] for i in range(start, end)}
                    self.assertLess(len(deleted), cut["verts"]/4)
                    for face in obj["faces"]:
                        self.assertIn(sum(i in deleted for i in face), (0, len(face)))

    def test_no_orphans_or_duplicate_faces(self):
        for site in self.m.sites.values():
            seen = set()
            for part in site["parts"]:
                pts = [tuple(round(k, 5) for k in p) for p in part["verts"]]
                used = set()
                for f in part["faces"]:
                    face = tuple(sorted(pts[i] for i in f))
                    self.assertNotIn(face, seen, part["name"])
                    seen.add(face)
                    used.update(f)
                self.assertEqual(len(used), len(pts))

    def test_window_bays_and_terrace(self):
        def count(name):
            return sum(len(p["verts"])//8 for p in self.west["parts"] if p["name"] == name)
        self.assertEqual(count("中段夹胶玻璃"), 2*3*5)
        self.assertEqual(count("外推夹胶玻璃"), 6*3*5)
        self.assertGreater(count("气窗金属执手"), 0)
        self.assertEqual(count("底廊夹胶玻璃"), 30)
        self.assertEqual(count("底廊陶砖柱"), 6)
        x, y, _ = lib.point(-43.13, -.65, 0)
        for part in self.west["parts"]:
            for i, j, z in part["verts"]:
                self.assertGreater(math.hypot(i-x, j-y), 2.33, part["name"])

    def test_fitted_curve_and_end_caps(self):
        for t, xy in enumerate(lib.ARC):
            self.assertLess(math.dist(lib.arc(t)[:2], xy), 1e-7)
        m = MeshCollector()
        m.site("sweep", "test", (0, 0))
        lib.sweep(m, "sample", 0, 6, -4.26, -4.14, 1., 2.5, "brick")
        part = m.current["parts"][0]
        directed = {}
        for f in part["faces"]:
            for a, b in zip(f, f[1:]+f[:1]):
                directed[a, b] = directed.get((a, b), 0)+1
        for a, b in directed:
            self.assertEqual((directed[a, b], directed[b, a]), (1, 1))

    def test_stair_levels(self):
        parts = [p for p in self.info["parts"] if p["name"] == "台阶防滑踏面"]
        zz = []
        for part in parts:
            for start in range(0, len(part["verts"]), 8):
                zz.append(max(p[2] for p in part["verts"][start:start+8]))
        self.assertEqual(len(zz), 19*4)
        zz = sorted(set(zz))
        self.assertEqual(len(zz), 19)
        self.assertAlmostEqual(zz[-1], lib.HALL_FLOOR)
        expected = (lib.HALL_FLOOR-lib.STAIR_Z)/19
        for a, b in zip([lib.STAIR_Z]+zz, zz):
            self.assertAlmostEqual(b-a, expected)


if __name__ == "__main__":
    unittest.main()
