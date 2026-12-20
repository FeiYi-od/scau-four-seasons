# SPDX-License-Identifier: MIT
"""Offline R79 source-to-entity checks. Does not require the private Blender project."""
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
import sys
import unittest

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts/inspection"))
from r79_blender import DATUM, FRAME, key, world_triangles
from r79_blender_audit import check_part, read
from r79_parts import pack


class Coordinates(unittest.TestCase):
    def setUp(self):
        pts = np.array([[0., 0., 0.], [1., 0., 0.], [0., 1., 0.]])
        loops = np.array([[0, 1, 2]])
        self.local = pts, loops, np.tile([0., 0., 1.], (3, 1)), loops, np.array([2])

    def test_engine_enu_and_winding(self):
        for mirror in [1., -1.]:
            m = np.diag([2. * mirror, .5, .25, 1.])
            m[:3, 3] = (-465.45, 95.30, 11.26)
            pos, n, slots = world_triangles(self.local, m)
            self.assertEqual(DATUM, 6.13)
            np.testing.assert_allclose(pos[0, 0], [-465.45, 5.13, -95.3])
            a, b, c = pos[0]
            normal = np.cross(b - a, c - a)
            self.assertGreater(float(np.dot(normal, n[0, 0])), 0)
            np.testing.assert_allclose(n[0], np.tile([0., 1., 0.], (3, 1)))
            self.assertEqual(slots.tolist(), [2])

    def test_rigid_check_detects_bent_window_header(self):
        part = dict(name="window", verts=[(-1, 0, 0), (1, 0, 0), (1, 0, 1), (-1, 0, 1)],
                    faces=[(0, 1, 2, 3)])
        expected = np.array([[[-1., 0., 0.], [1., 0., 0.], [1., 1., 0.]],
                             [[-1., 0., 0.], [1., 1., 0.], [-1., 1., 0.]]], np.float32)
        # The authored parent is stored in Blender as float32 before DATUM is subtracted.
        expected[:, :, 1] += float(np.float32(DATUM)) - DATUM
        result = check_part(part, (0, 0), DATUM, expected)
        self.assertEqual(result["horizontal"], 2)
        self.assertEqual(result["vertical"], 2)
        expected[1, 2, 1] += .02
        with self.assertRaisesRegex(ValueError, "Vertex mismatch"):
            check_part(part, (0, 0), DATUM, expected)


class Pages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.path = ROOT / "content/authoring/blender"
        cls.src = read(ROOT / "content/authoring/r79.json")
        cls.index = read(cls.path / "index.json")
        cls.sites = {site["id"]: site for site in cls.index["sites"]}

    def load(self, name):
        raw = (self.path / (name + ".json.gz")).read_bytes()
        self.assertEqual(hashlib.sha256(raw).hexdigest(), self.sites[name]["digest"])
        self.assertEqual(len(raw), self.sites[name]["bytes"])
        obj = json.loads(gzip.decompress(raw))
        self.assertEqual(obj["id"], name)
        return obj

    def test_coverage(self):
        self.assertEqual((self.index["datum"], self.index["coordinateFrame"]), (DATUM, FRAME))
        self.assertEqual(set(self.sites), {s["id"] for s in self.src["sites"]} | {"taishan-eastlab"})
        self.assertEqual(self.sites["taishan-eastpool"]["codes"], ["TS-009", "TS-010"])
        self.assertEqual(sum(len(s["retired"]) for s in self.sites.values()), 25)
        self.assertEqual(self.sites["center-archives"]["pivot"], [-465.45, 5.13, -95.3])
        self.assertEqual(self.sites["center-zhuyuan-east"]["pivot"][1], -2.525)

    def test_stable_ids_material_resolution_and_shared_meshes(self):
        identities = set()
        for name, site in self.sites.items():
            data = self.load(name)
            self.assertEqual(site["sha256"], self.src["blend"])
            self.assertEqual(len(data["materials"]), site["counts"]["materials"])
            self.assertEqual(len(data["objects"]), site["counts"]["objects"])
            stored = expanded = 0
            for i, obj in enumerate(data["objects"]):
                source = obj.get("source", name)
                self.assertEqual(obj["id"], key(source, obj["name"]))
                identities.add(obj["id"])
                self.assertNotIn("relative", obj)
                self.assertTrue(all(0 <= n < len(data["materials"]) for n in obj["materials"]))
                if "instanceOf" in obj:
                    self.assertLess(obj["instanceOf"], i)
                    master = data["objects"][obj["instanceOf"]]
                    for field in ("materials", "mesh", "start", "triangles"):
                        self.assertEqual(obj[field], master[field])
                else:
                    stored += obj["triangles"]
                expanded += obj["triangles"]
                if obj["type"] == "MESH" and obj.get("spatial", True):
                    for axis in range(3):
                        a, b = [ext[axis] for ext in obj["bounds"]]
                        self.assertLessEqual(site["bounds"][0][axis], a)
                        self.assertLessEqual(a, b)
                        self.assertLessEqual(b, site["bounds"][1][axis])
            self.assertEqual((stored, expanded), (site["counts"]["triangles"], site["counts"]["expandedTriangles"]))
        self.assertEqual(len(identities), 10877)

    def test_lab_roles_and_origin_template(self):
        items = self.load("taishan-eastlab")["objects"]
        counts = Counter(obj["role"] for obj in items)
        for role in ("seat", "monitor", "computer", "keyboard", "mouse"):
            self.assertEqual(counts[role], 48)
        prototype, = [obj for obj in items if obj.get("spatial") is False]
        self.assertEqual(prototype["role"], "prototype")
        self.assertGreater(self.sites["taishan-eastlab"]["bounds"][0][0], 620)
        self.assertEqual(sum(o.get("source") == "taishan-eastlab-lift" for o in items), 48)

    def test_deterministic_compression(self):
        data = self.load("taishan-eastpool")
        self.assertEqual(pack(data), pack(data))
        self.assertEqual(json.loads(gzip.decompress(pack(data))), data)


if __name__ == "__main__":
    unittest.main()
