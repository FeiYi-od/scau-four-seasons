# SPDX-License-Identifier: MIT
"""Local R78 checks. Run with python3 -B src/districts/taishan/test_model.py."""
import json
import math
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from scene import MeshCollector
from taishan import model


def quads(site, name):
    for part in site["parts"]:
        if part["name"] == name:
            for face in part["faces"]:
                if len(face) == 4:
                    yield [part["verts"][i] for i in face]


class Taishan(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.m = MeshCollector()
        cls.m.district = "taishan"
        model.build(cls.m)
        cls.ids = {f"ts-dorm-{n:02}": pad for n, pad, *_ in model.DORMS}
        cls.ids["ts-park-78"] = "205502535"

    def test_registry(self):
        status = json.loads((HERE/"status.json").read_text(encoding="utf-8"))
        self.assertEqual({k: self.m.sites[k]["pad"] for k in self.ids}, self.ids)
        self.assertTrue(set(self.ids.values()).issubset(status["replaceIds"]))
        entries = {entry["id"]: entry for entry in status["sites"]}
        for key in self.ids:
            self.assertEqual(list(self.m.sites[key]["xy"]), entries[key]["xy"])
            self.assertIn(self.ids[key], entries[key]["ids"])
        reports = [r for r in self.m.report() if r["id"] in self.ids]
        self.assertEqual(sum(r["triangles"] for r in reports), status["localCheck"]["triangles"])

    def test_no_unused_vertices_or_repeated_faces(self):
        for key in self.ids:
            seen = set()
            for part in self.m.sites[key]["parts"]:
                pts = [tuple(round(v, 6) for v in p) for p in part["verts"]]
                used = set()
                for face in part["faces"]:
                    used.update(face)
                    shape = tuple(sorted(pts[i] for i in face))
                    self.assertTrue(shape not in seen, (key, part["name"]))
                    seen.add(shape)
                self.assertEqual(len(used), len(pts), (key, part["name"]))

    def test_pedestrian_clearance(self):
        # Test each face conservatively against a 2.8-metre central walking strip.
        # On the two western sites, stop before the first downward step.
        for row in model.DORMS:
            b = model.Frame(MeshCollector(), row)
            key = f"ts-dorm-{b.n:02}"
            end = {3: 39.62, 4: 36.89}.get(b.n, b.w)
            for part in self.m.sites[key]["parts"]:
                pts = [(b.c*(x-b.x)+b.s*(y-b.y), -b.s*(x-b.x)+b.c*(y-b.y),
                        z-b.sill) for x, y, z in part["verts"]]
                for face in part["faces"]:
                    x, y, z = zip(*(pts[i] for i in face))
                    if min(z) > 2.45 or max(z) < .09:
                        continue
                    if min(x) > end or max(x) < -2.1:
                        continue
                    self.assertTrue(min(y) >= 1.40 or max(y) <= -1.40, (key, part["name"]))

    def test_steps(self):
        for index, levels, rise in ((3, 35, 5.90), (4, 30, 5.05)):
            site = self.m.sites[f"ts-dorm-{index:02}"]
            top = [v[0][2] for v in quads(site, "东侧花岗岩台阶")
                   if max(p[2] for p in v) - min(p[2] for p in v) < 1e-7]
            self.assertEqual(len(top), levels+1)
            self.assertAlmostEqual(top[0]-top[-1], rise)
            self.assertTrue(all(math.isclose(a-b, rise/levels) for a, b in zip(top, top[1:])))

    def test_thresholds_against_verge_samples(self):
        # Reference heights are the R74.4 verge triangles at y=-1, 0, +1
        # near each gate, in door-local metres. The centre strip is two metres wide.
        targets = {3: (-.18124, -.20450, -.22894), 4: (-.57721, -.63697, -.69686),
                   7: (-.21932, -.22811, -.23707)}
        for row in model.DORMS:
            b = model.Frame(MeshCollector(), row)
            if b.n not in targets:
                continue
            site = self.m.sites[f"ts-dorm-{b.n:02}"]
            points = [(b.c*(x-b.x)+b.s*(y-b.y), -b.s*(x-b.x)+b.c*(y-b.y), z-b.sill)
                      for part in site["parts"] if part["name"] == "西侧接路铺装"
                      for x, y, z in part["verts"] if z > b.sill-1.5]
            for t, target in enumerate(targets[b.n], -1):
                x, y, z = min((p for p in points if abs(p[1]-t) < .0001), key=lambda p: p[0])
                self.assertTrue(.005 < z-target < .009, (b.n, t, z, target))

    def test_visible_entrance_parts(self):
        for n, letters in ((4, "泰山社区学生服务中心崇高理想家国情怀过硬本领务实精神4"),
                           (7, "7"), (8, "明德书苑辅导员工作室")):
            names = {p["name"] for p in self.m.sites[f"ts-dorm-{n:02}"]["parts"]}
            self.assertTrue({"金属立字 · "+c for c in letters} <= names)
        names = {p["name"] for p in self.m.sites["ts-dorm-03"]["parts"]}
        self.assertNotIn("金属立字 · 3", names)
        self.assertTrue({"橙门穿孔金属折面", "蓝色水桶瓶身", "东阶沿墙扶手"} <= names)

    def test_no_embedded_vehicles_and_clear_parking_cells(self):
        # R57 vehicle instances belong to the whole-school assembly. This source
        # must not produce additional bikes, or fill their marked spaces.
        site = self.m.sites["ts-park-78"]
        for part in site["parts"]:
            self.assertFalse(any(s in part["name"] for s in ("电动车", "电瓶车", "车轮", "车把")))
            for face in part["faces"]:
                pts = [part["verts"][i] for i in face]
                z = [p[2]-.815 for p in pts]
                if max(z) < .021 or min(z) >= 2.199:
                    continue
                x = [p[0]-892.921 for p in pts]
                y = [abs(p[1]+523.2) for p in pts]
                if max(y) < 2.21 or min(y) > 5.77 or max(x) < 0.:
                    continue
                for j in range(9):
                    for i in range(4):
                        if j == i == 0 and min(y) > 4.08:
                            continue  # red box at the outside corner
                        cx = j*4.872+.72+i*1.064
                        self.assertTrue(max(x) < cx-.36 or min(x) > cx+.36,
                                        (part["name"], j, i))

    def test_parking_paint_and_slope_cover(self):
        site = self.m.sites["ts-park-78"]

        def points(label):
            return [p for part in site["parts"] if part["name"] == label for p in part["verts"]]

        floor = max(p[2] for p in points("停车区地坪"))
        self.assertAlmostEqual(floor, .815)
        paint = points("车道黄线")
        self.assertEqual(len(paint), 16)
        self.assertAlmostEqual(max(p[2] for p in paint)-floor, .0015)
        self.assertLess(min(p[2] for p in paint), floor)
        for k in (-1, 1):
            ys = [k*(p[1]-site["xy"][1]) for p in paint if k*(p[1]-site["xy"][1]) > 0.]
            self.assertAlmostEqual(max(ys)-min(ys), .101)
            self.assertAlmostEqual(max(ys)+min(ys), 2*1.957)

        # The iron cover touches only the oldest south-west ramp triangle.
        # Check the reference plane by its three actual vertices, independent
        # of the construction function and of the absolute R74.4 elevation.
        ramp = next(part for part in site["parts"] if part["name"] == "车棚坡口")
        a, b, c = [ramp["verts"][i] for i in ramp["faces"][1]]
        dx, dy = b[0]-a[0], b[1]-a[1]
        ux, uy = c[0]-a[0], c[1]-a[1]
        det = dx*uy-dy*ux
        offsets = []
        for part in site["parts"]:
            if not part["name"].startswith("检查盖"):
                continue
            for x, y, z in part["verts"]:
                s = ((x-a[0])*uy-(y-a[1])*ux)/det
                t = ((y-a[1])*dx-(x-a[0])*dy)/det
                self.assertTrue(s > 0. and t > 0. and s+t < 1.)
                offsets.append(z-(a[2]+s*(b[2]-a[2])+t*(c[2]-a[2])))
        self.assertLess(min(offsets), 0.)
        self.assertAlmostEqual(max(offsets), .00495)

    def test_cycle_aisle(self):
        site = self.m.sites["ts-park-78"]
        for part in site["parts"]:
            if part["name"] in ("车棚坡口", "停车区地坪", "车棚两侧接坡"):
                continue
            for face in part["faces"]:
                transverse = [part["verts"][i][1]-site["xy"][1] for i in face]
                self.assertTrue(min(transverse) >= 1.50 or max(transverse) <= -1.50,
                                part["name"])


if __name__ == "__main__":
    unittest.main()
