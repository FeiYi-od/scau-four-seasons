# SPDX-License-Identifier: MIT
"""Offline regression tests. A cached public runtime enables the full grid checks."""
import csv
from itertools import pairwise
import math
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build
import huashan as hs
from runtime import ROOT, Release
from road_preview import _read, read_navigation

PLAN = build.read(ROOT, "game/roads/huashan.json")
BASE = build.CACHE / build.read(ROOT, "game/runtime.lock.json")["commit"]
CSV = ROOT / "docs/progress/districts/roads.csv"


class Roads(unittest.TestCase):
    def test_footprints(self):
        subset = hs.footprints()
        source = ROOT / subset["source"]
        original = build.read(ROOT, subset["source"], limit=2**21) if source.is_file() else None
        for group, count in (("buildings", 26), ("sport", 16)):
            rows = subset[group]
            self.assertEqual(len(rows), count)
            self.assertEqual(len({r["id"] for r in rows}), count)
            if original:
                by_id = {r["id"]: r for r in original[group]}
                for row in rows:
                    self.assertEqual(row, {k: by_id[row["id"]][k] for k in row})

    @unittest.skipUnless(CSV.is_file(), "仅完整检出含十区清单")
    def test_district(self):
        with CSV.open(encoding="utf-8-sig", newline="") as fp:
            ways = {r["底图道路编号"]+".0" for r in csv.DictReader(fp) if r["归口 Agent"] == "huashan"}
        self.assertEqual(hs.check(PLAN), ways)

    def test_bad_reference(self):
        with self.assertRaises(ValueError):
            hs.check(dict(PLAN, bendsEN={"865860586.0": [[-1300, 300], [-1300, 300]]}))
        with self.assertRaises(ValueError):
            hs.check(dict(PLAN, detours={"unknown": [0, 1]}))
        with self.assertRaises(ValueError):
            hs.tie([[-1000, -320], [-980, -320]], [-997, -324])
        with self.assertRaises(ValueError):
            hs.tie([[-995, -320], [-995, -320]], [-995, -320])
        plan = dict(PLAN, detours={"613986259.0": [0, 2]})
        with self.assertRaisesRegex(ValueError, "613986259"):
            hs.rebuild([[key, "", 4, "service", [[-910, -240], [-906, -236]]]
                        for key in hs.check(plan)], plan)

    def test_shared_node(self):
        lane = [[-1000, -320], [-980, -320]]
        self.assertEqual(hs.tie(lane, [-995, -320.1]), [-995, -320])
        hs.tie(lane, [-995, -320])
        self.assertEqual(len(lane), 3)

    @unittest.skipUnless(BASE.is_dir(), "首次完整构建后复测网格")
    def test_runtime(self):
        site = Release(BASE)
        atlas = site.world["atlas"]
        bed = next(row for row in atlas["layers"] if row["path"] == "campus/roadbed.bin.gz")
        ground = hs.Ground(*_read(site, atlas["contact"]), _read(site, bed)[0]["roadbed"])
        meta, before = read_navigation(BASE)
        ways = hs.check(PLAN)
        rebuilt = hs.rebuild(meta["roads"], PLAN)
        lines = {key: line for key, _, _, _, line in rebuilt}
        hs.fit_bridge(lines[hs.BRIDGE], ground)
        hs.fit_sports(ground)
        after = hs.weights(before, rebuilt, ways, ground)
        self.assertEqual(len(rebuilt), len(meta["roads"])+1+len(PLAN["approaches"])+len(PLAN["pathsEN"]))
        self.assertEqual(len(lines), len(rebuilt))
        self.assertAlmostEqual(ground.height(-1223, -354), -4.38, places=2)
        for old, new in zip(meta["roads"], rebuilt):
            self.assertEqual(old[:2]+old[3:4], new[:2]+new[3:4])
            self.assertEqual(new[2], PLAN["pavement"].get(old[0], old[2]))
            if old[0] not in ways:
                self.assertEqual(old, new)
        for name, (parent, _) in PLAN["approaches"].items():
            self.assertIn(lines["hs.link."+name][0], lines[parent])
        for name, (parent, last, _, _) in PLAN["pathsEN"].items():
            self.assertIn(lines["hs.path."+name][0], lines[parent])
            if last:
                self.assertIn(lines["hs.path."+name][-1], lines[last])
        self.assertAlmostEqual(ground.height(-1404, -170), -6.38)
        self.assertAlmostEqual(ground.height(-1384, -290), -6.38)
        # The only reopened cells are the bridge and graded pool approach.
        permitted = {(z+1152)*3201+x+1600 for x, z, _ in hs.corridor(lines[hs.BRIDGE], 1.15)
                     if not ground.lake(x, z)}
        permitted.update((z+1152)*3201+x+1600 for x,z,_ in hs.corridor(lines["hs.path.pool"],1.15)
                         if -1369 <= x <= -1356 and -204 <= z <= -197 and not ground.lake(x,z))
        for i, (a, b) in enumerate(zip(before, after)):
            if i >= 3201*1985:
                break
            if a == b:
                continue
            if not a & 63:
                self.assertIn(i, permitted)
                self.assertTrue(b & 128)
            self.assertEqual(a & b & 192, a & 192)
        reference = bytearray(after)
        hs.portals(reference, ((x, z) for z in range(248) for x in range(400)))
        self.assertTrue(reference == after)
        # Travel direction does not change nearest-metre rounding. Sample every
        # centimetre, including both endpoints and the split activity path.
        for key, line in lines.items():
            if key not in ways and not key.startswith("hs."):
                continue
            for a, b in pairwise(line):
                steps = math.ceil(math.dist(a, b)*100)
                self.assertGreater(steps, 0)
                for j in range(steps+1):
                    x, z = hs.interpolate(a, b, j/steps)
                    cell = (math.floor(z+.5)+1152)*3201+math.floor(x+.5)+1600
                    if not after[cell] & 63:
                        self.fail(f"{key} 在 {x:.2f}, {z:.2f} 经过禁行格")


if __name__ == "__main__":
    unittest.main()
