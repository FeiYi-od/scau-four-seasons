# SPDX-License-Identifier: MIT
"""Run with Python 3.13. Add --campus /path/to/newcampus for the 744 audit."""
from collections import Counter, defaultdict
from math import atan2, cos, dist, sin
from pathlib import Path
import argparse
import json
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from scene import MeshCollector, cross, sub


class Probe(MeshCollector):
    """Inspect every solid before the common material batching step."""
    def __init__(self):
        super().__init__()
        self.seen = set()
        self.solids = defaultdict(list)

    def mesh(self, group, verts, faces, material):
        super().mesh(group, verts, faces, material)
        edges = Counter()
        q = [sub(v, verts[0]) for v in verts]
        volume = 0.
        for f in faces:
            edges.update(zip(f, f[1:] + f[:1]))
            key = tuple(sorted(verts[i] for i in f))
            assert key not in self.seen, (group, "duplicate face")
            self.seen.add(key)
            for j in range(1, len(f)-1):
                normal = cross(q[f[j]], q[f[j+1]])
                volume += sum(a*b for a, b in zip(q[f[0]], normal)) / 6.
        assert all(n == edges[b,a] == 1 for (a,b), n in edges.items()), (group, "open edge")
        assert volume > 1.e-9, (group, "inverted or flat solid", volume)
        self.solids[self.current["id"]].append((group, verts))


def checked_model():
    m = Probe().add("huashan")
    state = json.loads((HERE/"status.json").read_text(encoding="utf8"))
    assert {s["id"] for s in state["sites"]} == set(m.sites)
    assert sum(r["triangles"] for r in m.report()) <= 60000
    for entry in state["sites"]:
        sid = entry["id"]
        site = m.sites[sid]
        assert site["pad"] in entry["ids"] and tuple(entry["xy"]) == site["xy"]
        assert site["name"] == entry["name"]
        assert dist(entry["view"][:2], entry["view"][2:]) > 4
    for sid, (start, end, low, high) in {
        "huashan-teach1": ((-774.216,177.842),(-854.958,180.124),37.15,43.55),
        "huashan-teach2": ((-1193.923,171.707),(-1124.895,176.436),29.7,37.9),
        "huashan-wood": ((-1132.237,191.586),(-1175.173,192.461),16.71,24.72),
    }.items():
        dx, dy = end[0]-start[0], end[1]-start[1]
        for name, body in m.solids[sid]:
            if min(p[2] for p in body) > 2.50:
                continue
            u = [((x-start[0])*dx+(y-start[1])*dy)/dist(start,end) for x,y,z in body]
            assert max(u) < low or min(u) > high, (sid, name, "door")
    pool = m.solids["huashan-pool"]
    for label, body in pool:
        x, y, h = zip(*body)
        assert max(x) <= -1371.1 and min(y) >= 135.10, (label, "744 edge transition")
        if min(h) < 2.25:
            assert (max(x) < -1392.1 or min(x) > -1389.0 or
                    max(y) < 176.7 or min(y) > 182.7), (label, "service steps")
        if label.startswith("廊棚"):
            assert max(h) < 3.24, "service overhang"
    assert sum(k == "廊棚方管柱" for k, _ in pool) == 29
    print("closed solids", sum(map(len, m.solids.values())),
          "triangles", sum(q["triangles"] for q in m.report()))
    for r in m.report():
        print(r["id"], r["groups"], r["triangles"])
    return m


def audit_campus(m, root):
    """Exact footprint distances to the archived drive and foot meshes.

    These checks use NumPy and Shapely 2. No original asset is changed.
    """
    import numpy as np
    import shapely as sh
    geo = json.loads((root/"geo/base.json").read_text(encoding="utf8"))
    folder = root/"terrain74/final744/newcampus/terrain74/model"
    pads = json.loads((folder/"pad.json").read_text(encoding="utf8"))
    moves = json.loads((folder/"moves.json").read_text(encoding="utf8"))
    for key in ("华山 · 泳池 693294863", "华山 · 泳池 693383728", "华山 · 泳池铺装"):
        assert abs(moves[key][1]-pads["921932536"][-1]) < 1e-5
    hulls = {}
    deck = []
    for sid, bodies in m.solids.items():
        selected = []
        for name, body in bodies:
            outer = sh.MultiPoint([p[:2] for p in body]).convex_hull
            if min(p[2] for p in body) < 2.50:
                selected.append(outer)
                # Old rail crests reach 1.014 m. Do not project the
                # overhead girders down into the pool ladder envelope.
                if sid == "huashan-pool" and min(p[2] for p in body) < 1.10:
                    deck.append(outer)
        hulls[sid] = sh.union_all(selected)
    # Independent lane and sidewalk meshes, with multilevel overlaps kept
    # in plan. Include every triangle that touches the expanded site bounds.
    for layer in ("drive", "verge", "foot", "stairs"):
        data = np.load(folder/(layer+".npz"))
        points, tris = data["p"][:, :2], data["t"]
        x, y = points.T
        for sid, bounds in hulls.items():
            a,b,c,d = bounds.bounds
            keep = (x>a-12) & (x<c+12) & (y>b-12) & (y<d+12)
            near = points[tris[keep[tris].any(axis=1)]]
            if not len(near):
                continue
            occupied = sh.union_all(sh.polygons(near))
            margin = bounds.distance(occupied)
            assert margin > .07, (sid, layer, margin)
            print(sid, layer, round(margin,3))
    deck = sh.union_all(deck)
    sport = {x["id"]: x["xy"] for x in geo["sport"]}
    assert sh.Polygon(sport[693383729]).covers(deck)
    for i in (693294863,693383728):
        # Same local axes as the existing fields.py. Test the coping and
        # eight rail positions at their actual stem offsets, not just water.
        pts = np.asarray(sport[i][:-1])
        center = pts.mean(0)
        x, y = pts[2] - pts[1] + pts[3] - pts[0]
        angle = atan2(y, x)
        w = (dist(pts[2],pts[1]) + dist(pts[3],pts[0])) / 2
        length = (dist(pts[1],pts[0]) + dist(pts[2],pts[3])) / 2
        def world(u,v):
            return (center[0] + cos(angle)*u - sin(angle)*v,
                    center[1] + sin(angle)*u + cos(angle)*v)
        rails = [sh.LineString([world(s*(w/2-.24),v),world(s*(w/2+.55),v)]).buffer(.035)
                 for s in (-1,1) for t in (-1,1) for delta in (-.27,.27)
                 for v in [t*(length/2-2.4)+delta]]
        water = deck.distance(sh.Polygon(pts))
        ladder = deck.distance(sh.union_all(rails))
        assert water > .43 and ladder > .02, (i,water,ladder)
        print(i, "water", round(water,3), "coping", round(water-.43,3),
              "handrails", round(ladder,3))
    bed = np.load(folder/"final.npz")["bed"]
    for y in (135,161,181):
        heights = [float(bed[(1269-y)//2, (x+1779)//2]) for x in (-1371,-1369,-1365)]
        print("east section", y, [round(h,3) for h in heights])


def test_model():
    checked_model()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--campus", type=Path)
    opts = parser.parse_args()
    tested = checked_model()
    if opts.campus:
        audit_campus(tested, opts.campus)
