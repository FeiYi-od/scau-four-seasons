# SPDX-License-Identifier: MIT
"""Run with python3 -B src/districts/chashan/test_model.py. No Blender required."""
import collections
import gzip
import json
import math
from pathlib import Path
import runpy
import struct
import unittest


HERE = Path(__file__).resolve().parent
SCENE = runpy.run_path(str(HERE.parent / "scene.py"))
MODEL = runpy.run_path(str(HERE / "model.py"))
STATUS = json.loads((HERE / "status.json").read_text(encoding="utf-8"))["sites"][0]


class Probe(SCENE["MeshCollector"]):
    def __init__(self):
        super().__init__()
        self.solids = []

    def mesh(self, group, verts, faces, material):
        super().mesh(group, verts, faces, material)
        self.solids.append((group, verts, faces))


class CheckFront(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.m = Probe().add("chashan")

    def test_anchor_and_inventory(self):
        site, = self.m.sites.values()
        self.assertEqual((site["id"], site["name"], [site["pad"]]),
                         (STATUS["id"], STATUS["name"], STATUS["ids"]))
        self.assertLess(math.dist(site["xy"], STATUS["xy"]), .002)
        report, = self.m.report()
        self.assertLess(report["triangles"], 60000)
        for key in ("triangles", "groups"):
            self.assertEqual(report[key], STATUS["geometry"][key])
        count = collections.Counter(group for group, *_ in self.m.solids)
        for group, metric in (("粉灰栏板", "enclosed_balconies"), ("青绿斜雨篷", "awnings"),
                              ("外机壳", "condensers"), ("浅灰石窗台", "window_surrounds")):
            self.assertEqual(count[group], STATUS["geometry"][metric])
        self.assertEqual(count["外机壳"], count["外机圆形风口"])
        self.assertEqual(count["外机壳"]*2, count["外机托架"])

    def test_closed_and_outward(self):
        signatures = set()
        sub, cross = SCENE["sub"], SCENE["cross"]
        for group, points, faces in self.m.solids:
            key = tuple(sorted(points))
            self.assertNotIn(key, signatures)
            signatures.add(key)
            centre = [sum(t)/len(t) for t in zip(*points)]
            edges = collections.Counter()
            for face in faces:
                a, b, c = (points[i] for i in face[:3])
                normal = cross(sub(b, a), sub(c, a))
                self.assertGreater(sum(x*y for x, y in zip(normal, sub(a, centre))), 1e-8, group)
                edges.update(zip(face, face[1:] + face[:1]))
            self.assertTrue(all(n == edges[b, a] == 1 for (a, b), n in edges.items()), group)

    def test_clear_existing_canopies_and_lane(self):
        # The central canopies in structures.bin reach 2.33 m out and 3.575 m high.
        # Way 400487951 has an estimated half-width of 3.6 m.
        a, b = (-169.626, -594.683), (-193.331, -689.264)
        dx, dy = b[0]-a[0], b[1]-a[1]
        for group, verts, _ in self.m.solids:
            for x, y, z in verts:
                self.assertTrue(.87 < z < 22.48)
                signed = (dx*(y-a[1]) - dy*(x-a[0]))/math.dist(a, b)
                self.assertGreater(signed - 3.6, 2.4)
        for p, q, _ in MODEL["FRONTS"]:
            front = MODEL["Front"](None, p, q)
            for group, verts, _ in self.m.solids:
                if min(v[2] for v in verts) > 3.575:
                    continue
                u = [(x-p[0])*front.c + (y-p[1])*front.s - front.length/2 for x,y,_ in verts]
                self.assertTrue(min(u) > 1.93 or max(u) < -1.93, group)

    def test_web_viewpoints(self):
        # This grid is a modelling reference, independent of the retired client.
        reference = HERE.parents[1] / "campus" / "reference"
        campus = reference / "campus.gz"
        if not reference.parent.is_dir() and not (HERE.parents[2] / "wushan.py").is_file():
            self.skipTest("Standalone district checkout without campus data")
        self.assertTrue(campus.is_file(), "Missing campus reference grid")
        with gzip.open(campus, "rb") as f:
            w, h, step, _, x0, y0 = struct.unpack("<6H", f.read(12))
            f.seek(12 + 2*math.ceil(w/step)*math.ceil(h/step))
            mask = f.read()
        self.assertEqual(STATUS["view"], STATUS["views"][0]["view"])
        for item in STATUS["views"]:
            x, y, _, _ = item["view"]
            i, j = math.floor((x+x0)*2+.5), math.floor((y+y0)*2+.5)
            self.assertTrue(step <= i < w-step and step <= j < h-step)
            k = i + j*w
            self.assertEqual(mask[k >> 3] & (1 << (k & 7)), 0)


if __name__ == "__main__":
    unittest.main()
