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
from huashan_scene import Scene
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
        plan = dict(PLAN, bendsEN={}, detours={"613986259.0": [0, 2]})
        with self.assertRaisesRegex(ValueError, "613986259"):
            hs.rebuild([[key, "", 4, "service", [[-910, -240], [-906, -236]]]
                        for key in hs.check(plan)], plan)

    def test_shared_node(self):
        lane = [[-1000, -320], [-980, -320]]
        self.assertEqual(hs.tie(lane, [-995, -320.1]), [-995, -320])
        hs.tie(lane, [-995, -320])
        self.assertEqual(len(lane), 3)

    @unittest.skipUnless(BASE.is_dir(), "首次完整构建后核对原树位")
    def test_tree_moves(self):
        site = Release(BASE)
        atlas = site.world["atlas"]
        header, data = _read(site, atlas["contact"])
        bed = next(row for row in atlas["layers"] if row["path"] == "campus/roadbed.bin.gz")
        base = _read(site,bed)[0]["roadbed"]
        ground = hs.Ground(header,data,base)
        lines = hs.rebuild(read_navigation(BASE)[0]["roads"],PLAN)
        hs.fit_sports(ground)
        hs.grade_paths(ground,lines)
        count = header["trees"]
        offset = 1601*993*2+math.ceil(1601*993/8)+1600*992//8
        raised = {idx:y for idx,_,y in base["roots"]}
        lamps = [(x,-y) for arr in PLAN["lampsEN"].values() for x,y,_ in arr]
        for idx,x,y,z,u,v,w in hs.tree_moves():
            original = []
            for j in range(3):
                d = offset+idx+2*j*count
                value = (data[d]+256*data[d+count]+32768)%65536-32768
                original.append(value*(1 if j==1 else 10))
            original[1] = raised.get(idx,original[1])
            self.assertEqual(original,[x,y,z])
            q = (u/100,w/100)
            self.assertFalse(ground.lake(*q))
            self.assertLessEqual(abs(ground.height(*q)-v/100),.00501)
            self.assertGreater(min(math.dist(q,p) for p in lamps),2.35)

    def test_clearance(self):
        import road_mesh
        def distance(p, a, b):
            t = sum((q-x)*(y-x) for q,x,y in zip(p,a,b))/math.dist(a,b)**2
            return math.dist(p,hs.interpolate(a,b,max(0,min(t,1))))

        # Check both directions of the closest-point tests around the lamp
        # footing at the southeast bend and two building corners.
        plots = {r["id"]:r["xy"] for r in hs.footprints()["buildings"]}
        pole = [[-1344.25,225.9],[-1342.7,225.9],[-1342.7,227.45],
                [-1344.25,227.45],[-1344.25,225.9]]
        for key, shape in [("865860585.0",pole), ("865860585.0",plots[693341427]),
                           ("693383718.0",plots[614119144])]:
            line = PLAN["bendsEN"][key]
            half = PLAN["pavement"][key]/2
            for path, border in [(line,shape),(shape,line)]:
                for p in path:
                    self.assertGreater(min(distance(p,a,b) for a,b in pairwise(border)), half+.12)
            normals = road_mesh.joins(line,2*half)
            for side in (-1,1):
                edge = [[x+side*half*u,y+side*half*v] for (x,y),(u,v) in zip(line,normals)]
                for p in shape:
                    self.assertGreater(min(distance(p,a,b) for a,b in pairwise(edge)),.10)

        poles = [p[:2] for fixtures in PLAN["lampsEN"].values() for p in fixtures]
        for i,p in enumerate(poles):
            for q in poles[i+1:]:
                self.assertGreater(math.dist(p,q),23.9)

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
        hs.grade_paths(ground, rebuilt)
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
        for x in (-1432,-1434):
            for y in range(130,140):
                self.assertLess(abs(ground.height(x,-y)-ground.height(x,-y-1)),.26)
        # Bridge, pool approach and the former stair walls on three road segments.
        permitted = {(z+1152)*3201+x+1600 for x, z, _ in hs.corridor(lines[hs.BRIDGE], 1.15)
                     if not ground.lake(x, z)}
        permitted.update((z+1152)*3201+x+1600 for x,z,_ in hs.corridor(lines["hs.path.pool"],1.15)
                         if -1369 <= x <= -1356 and -204 <= z <= -197 and not ground.lake(x,z))
        for key, spans in hs.CLEARED_ROAD.items():
            permitted.update((z+1152)*3201+x+1600 for x,z,_ in hs.corridor(lines[key],1.15)
                             if any(a <= x <= b and c <= z <= d for a,b,c,d in spans))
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


class Section(Scene):
    """Cross-sections in survey metres without the game cache or a renderer."""

    def __init__(self, probes, axis=2):
        self.axis = axis
        self.steps = []
        self.barriers = []
        self.hits = {point: [] for point in probes}
        self.ground = lambda x, y: 0.
        self.pads = {record["id"]: 0. for record in hs.footprints()["buildings"]}

    def mesh(self, vertices, faces, color):
        # Intersect a line parallel to the chosen axis with the same triangle
        # fan as Scene.mesh. Project first for barycentric coordinates.
        k = self.axis
        i, j = (k+1) % 3, (k+2) % 3
        for x, y in self.hits:
            if all(p[i] < x for p in vertices) or all(p[i] > x for p in vertices):
                continue
            if all(p[j] < y for p in vertices) or all(p[j] > y for p in vertices):
                continue
            for face in faces:
                a = vertices[face[0]]
                for s, t in pairwise(face[1:]):
                    b, c = vertices[s], vertices[t]
                    u, v = b[i]-a[i], b[j]-a[j]
                    w, z = c[i]-a[i], c[j]-a[j]
                    det = u*z-v*w
                    if abs(det) < 1e-9:
                        continue
                    r = ((x-a[i])*z-(y-a[j])*w)/det
                    q = (u*(y-a[j])-v*(x-a[i]))/det
                    if min(r, q, 1-r-q) >= 0:
                        self.hits[x,y].append(a[k]+r*(b[k]-a[k])+q*(c[k]-a[k]))


class Silhouettes(unittest.TestCase):
    buildings = {r["id"]:r for r in hs.footprints()["buildings"]}

    def test_track_entrance(self):
        # On a 2.5 m plinth, both flights climb away from the bookshop.
        dorms = hs.huashan_dorms
        section = Section([])
        ring = self.buildings[dorms.BLOCKS[1]]["xy"][:-1]
        center = dorms.Edge(section, ring[23], ring[24])
        dorms._terraces(section, 1, ring, 2.5, 6, "#ca8476", {})
        flights = [[], []]
        for tri in section.steps:
            self.assertGreater(dorms._cross(*tri), 0)
            self.assertEqual(len({p[2] for p in tri}), 1)
            u = sum(center.local(p)[0] for p in tri)/3
            self.assertFalse(0 < u < center.length)
            flights[int(u > 0)].append((u,tri[0][2]))
        for direction, steps in zip((-1,1),flights):
            self.assertTrue(steps)
            self.assertAlmostEqual(steps[-1][1], 2.5)
            for (u,z),(v,h) in pairwise(steps):
                if h != z:
                    self.assertGreater((v-u)*direction, 0)
                    self.assertTrue(0 < h-z <= .165)
        self.assertNotIn("d04.3", PLAN["approaches"])
        x, z = PLAN["approaches"]["d01.1"][1][-1]
        along, depth = center.local((x,-z))
        self.assertAlmostEqual(along, center.length/2, delta=.1)
        self.assertTrue(1.7 < depth < 3.15)

    @unittest.skipUnless(BASE.is_dir(), "首次完整构建后核对入口页面")
    def test_retired_stair_contacts(self):
        import huashan_pages as pages
        site = Release(BASE)
        atlas = site.world["atlas"]
        arch = next(r for r in atlas["layers"] if r["path"] == "campus/architecture.bin.gz")
        header, data = _read(site, arch)
        targets = {f"campus.plot.{key}" for mod in hs.MODELS for key in mod.IDS}
        targets.add(f"campus.plot.{hs.huashan_dorms.ANNEX_ID}")
        removed = pages._removed_entries(targets)
        drops, boxes = pages._entry_cuts(site, atlas, header, data, removed, True)
        self.assertEqual(len({r['id'] for r in drops}), len(drops))
        self.assertEqual(len(boxes), 31)
        index = {r['id']:r['drop'] for r in drops}
        self.assertEqual(index["surface.architecture-entry-3-693341427.-42.-8"], [[0,62]])
        self.assertNotIn("surface.architecture-entry-1-693341426.-40.-8", index)
        # Preserve the first twelve building shell faces and the light base.
        self.assertEqual(index["surface.wall-ground.-42.-8"], [[23,327]])
        for row in drops:
            last = 0
            for start, count in row["drop"]:
                self.assertGreaterEqual(start,last)
                self.assertGreater(count,0)
                last = start+count
                self.assertLessEqual(last,row["faces"])

    def test_gallery_and_terraces(self):
        for key, center, roof in [(614119148, (-955.45,263.32), (-988,248)),
                                  (614119150, (-1003.83,320.48), (-1014,307))]:
            section = Section([center, roof])
            hs.huashan_dorms._terraces(section, 8 if key == 614119148 else 10,
                                      self.buildings[key]["xy"][:-1], 0., 6, "#ca8476", {})
            self.assertFalse(section.hits[center])
            self.assertGreater(max(section.hits[roof]), 17)
        steps = [(-1339.41,215.66), (-1333.,216.48), (-1324.13,217.52)]
        section = Section(steps)
        hs.huashan_dorms._terraces(section, 4, self.buildings[693341427]["xy"][:-1],
                                  0., 6, "#ca8476", {})
        for a, b in pairwise(steps):
            self.assertGreater(max(section.hits[b])-max(section.hits[a]), 2.8)

    def test_bridge_and_podium(self):
        section = Section([(112.48, h) for h in (3,10,15,21)], axis=0)
        hs.huashan_south.engineering(section, self.buildings[693341416])
        for (_, h), hits in section.hits.items():
            self.assertEqual(any(-1319 < x < -1297 for x in hits), h in (3,21))
        court, roof = (-944.75,507.94), (-953.12,525.08)
        section = Section([court,roof])
        hs.huashan_north.courtyard(section, self.buildings[8503652])
        self.assertFalse(section.hits[court])
        self.assertTrue(3 < max(section.hits[roof]) < 5)

    def test_pool_house_and_stand(self):
        # An open roof drum has a low floor inside its rim. The wall flanks
        # project past the entrance, which is recessed behind the turn rail.
        sport = hs.huashan_sport
        house = self.buildings[921932536]
        roof = Section([(-1386.22,185.32), (-1381.26,179.35)])
        sport.changing_room(roof, house)
        for hits in roof.hits.values():
            self.assertTrue(3.7 < max(hits)-sport.LEVEL < 4)
        facade = Section([(y, sport.LEVEL+1.45) for y in (180.25,175.14)], axis=0)
        sport.changing_room(facade, house)
        entry, flank = facade.hits.values()
        self.assertGreater(min(entry)-min(flank), 1.)
        section = Section([(-1428.60,166.61), (-1427.1,166.61), (-1425.,166.61)])
        hs.huashan_sport.pool_stand(section)
        for a, b in pairwise(section.hits.values()):
            self.assertGreater(max(a), max(b))


if __name__ == "__main__":
    unittest.main()
