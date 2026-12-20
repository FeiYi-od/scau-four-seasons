# SPDX-License-Identifier: MIT
"""Sample mesh clearance independently of the controller and its collision boxes."""
from argparse import ArgumentParser
from hashlib import sha256
import json
from pathlib import Path

import numpy as np

from geometry import (FIVE, PACKET, RAW_SHA, RISE, RUN, SIX, SLAB, START, TOP,
                      Upgrade, lab, local, model)


def require(ok, message):
    if not ok:
        raise ValueError(message)


def geometry(stream):
    layers = []
    for obj, pos, *rest in stream:
        lo, hi = obj["bounds"]
        if lo[0] > 790 or hi[0] < 764 or lo[2] > 550 or hi[2] < 533:
            continue
        # The room threshold is in the corridor envelope, beyond the desks.
        if "423" in obj.get("collection", "") and "墙体" not in obj["collection"]:
            continue
        q = local(pos)
        low, high = q.min(1), q.max(1)
        lab_band = (low[:, 0] < 19) & (low[:, 1] < 3.68)
        stairs = (low[:, 0] < 2) & (low[:, 1] < 11.04)
        mask = (lab_band | stairs) & (high[:, 0] > -4.6) & (high[:, 1] > -1.)
        if mask.any():
            layers.append((obj["name"], q[mask], low[mask], high[mask]))
    return layers


def hits(layers, x, y):
    """Vertical line through source triangles, including the back of slabs."""
    result = []
    for name, q, low, high in layers:
        ok = (low[:, 0] <= x) & (high[:, 0] >= x) & (low[:, 1] <= y) & (high[:, 1] >= y)
        for a, b, c in q[ok]:
            u, w = b-a, c-a
            det = u[0]*w[1]-u[1]*w[0]
            if abs(det) < 1.e-10:
                continue
            s = ((x-a[0])*w[1]-(y-a[1])*w[0])/det
            r = ((y-a[1])*u[0]-(x-a[0])*u[1])/det
            if min(r, s, 1-r-s) >= -1.e-6:
                result.append((float(a[2]+u[2]*s+w[2]*r), name))
    return sorted(result)


def air(layers, x, y, top):
    rays = hits(layers, x, y)
    support = max(z for z, _ in rays if z < top+.02)
    ceiling, obj = next(((z, key) for z, key in rays if z > top+.02), (top+100., None))
    require(abs(support-top) < .004, ("Floor changed", x, y, top, support))
    return round(ceiling-support, 5), obj


def stair_layers(stream):
    """Canonical local coordinates for the three south and mirrored north cores."""
    groups = [[] for _ in range(6)]
    for obj, p, *_ in stream:
        name = obj["name"]
        if not name.startswith(("东实 · 剪力墙与回转平台", "东实 · 防滑梯级和立板",
                                "东实 · 楼梯扶手与压边", "东实 · 柱间识别", "东实 · 门厅与三阶",
                                "东实 · 楼板与走廊梁柱", "六楼至屋顶")):
            continue
        local_p = local(p)
        for i, layers in enumerate(groups):
            north = i >= 3
            core_x = lab.CORES[5-i if north else i]-lab.A
            q = local_p.copy()
            q[:, :, 0] -= core_x
            if north:
                q[:, :, 0] *= -1
                q[:, :, 1] = lab.DEPTH-q[:, :, 1]
            keep = ((q[:, :, 0].min(1) < 2.) & (q[:, :, 0].max(1) > -4.)
                    & (q[:, :, 1].min(1) < 11.) & (q[:, :, 1].max(1) > -1.))
            if keep.any():
                q = q[keep]
                layers.append((name, q, q.min(1), q.max(1)))
    return groups


def check_cores(path, paths, bodies):
    rows = []
    before, after = stair_layers(model.raw(path)), stair_layers(Upgrade(True)(path))
    for i, (course, original, mounted) in enumerate(zip(paths, before, after, strict=True)):
        tag = course["id"]
        old = air(original, -2.552, 9.674, FIVE+lab.H/2)[0]
        levels = [air(mounted, -2.552, 9.674, lab.ENTRY+lab.H*(k+.5))[0] for k in range(5)]
        require(old == 1.707 and 3.5 < min(levels) <= max(levels) < 6., ("Low landing", tag, old, levels))
        closed = any(key.startswith(SLAB) for _, key in hits(mounted, -.532, 7.50))
        require(closed == (i != 2) == (not course["roof"]), ("Unexpected roof cut", tag))
        if closed:
            require(bodies[tag+".cap"]["body"]["size"] == [1.993, .208, .28]
                    and bodies[tag+".guard"]["body"]["size"] == [1.954, 1.078, .054], ("Cap", tag))
        portal = min(air(mounted, x, .36, lab.ENTRY)[0] for x in [-.78, 0, .78])
        require(2.42 <= portal < 2.43, ("Entrance", tag, portal))
        rows.append(dict(id=tag, old=old, turns=levels, closed=closed, portal=portal))
    return rows


def check_corridors(path, paths):
    """Conservatively sweep a 440 mm square through the fourth-floor mesh.
    Every triangle bounding box must be clear from ankle to above head height.
    """
    corridors = []
    for obj, p, *_ in model.raw(path):
        lo, hi = obj["bounds"]
        if lo[1] > lab.Y+lab.FOUR+1.85 or hi[1] < lab.Y+lab.FOUR+.06:
            continue
        v = local(p)
        low, high = v.min(1), v.max(1)
        mask = (low[:, 2] < lab.FOUR+1.85) & (high[:, 2] > lab.FOUR+.06)
        if mask.any():
            corridors.append((obj["name"], low[mask, :2], high[mask, :2]))
    count = 0
    for route in paths:
        points = local(np.array(route["room"]))[:, :2]
        for a, b in zip(points, points[1:]):
            # Slab intersection of each line segment with the inflated boxes.
            d = b-a
            delta = np.where(abs(d) < 1e-10, 1e-10, d)
            for name, lo, hi in corridors:
                mask = np.all((lo < np.maximum(a,b)+.22) & (hi > np.minimum(a,b)-.22), axis=1)
                if not mask.any():
                    continue
                t0, t1 = (lo[mask]-.22-a)/delta, (hi[mask]+.22-a)/delta
                enter, leave = np.minimum(t0,t1).max(1), np.maximum(t0,t1).min(1)
                hit = np.maximum(enter,0.) <= np.minimum(leave,1.)
                require(not hit.any(), ("Visible obstruction", route["id"], name, a, b,
                                         lo[mask][hit][:2], hi[mask][hit][:2]))
            count += 1
    return count


def verify(folder, study):
    path = folder / "taishan-eastlab"
    original = geometry(model.raw(path))
    evidence = json.loads((study/"source.json").read_bytes())["roof"]
    upgrade = Upgrade("cores" in evidence)
    mounted = geometry(upgrade(path))
    projection = json.loads((study/"projection.json").read_bytes())
    require(evidence["source"] == RAW_SHA and evidence["status"] == "game-addition", "Wrong edition")
    require(sha256(json.dumps(evidence, sort_keys=True).encode()).hexdigest() ==
            projection["roof"]["digest"], "Wrong physical or renderer projection")
    require(projection["sha256"] == sha256((study/"public/models/eastlab.glb.gz").read_bytes()).hexdigest(),
            "Changed study GLB")
    bodies = {e["id"]: e for e in json.loads((study/"content/packs/eastlab.json").read_bytes())["entities"]}
    for key in evidence["contact"]["retired"]:
        require(key not in bodies, ("Overlapping source body", key))
    ids = {i for group in projection["batches"].values() for i in group}
    require(all(o["id"] in ids for o in evidence["objects"]+evidence["changed"]), "Missing GLB source IDs")
    require(all(o["id"].startswith(PACKET+".") for o in evidence["objects"]), "Unmarked game additions")
    require(all(key in bodies for key in evidence["contact"]["added"]),
            "Missing game bodies")
    original_gap = air(original, -2.552, 9.674, FIVE+lab.H/2)[0]
    gap = air(mounted, -2.552, 9.674, FIVE+lab.H/2)[0]
    require(original_gap == 1.707 and gap > 3.5, ("Landing clearance", original_gap, gap))
    require(any(name == SLAB for _, name in hits(original, -.532, 7.5)), "Missing baseline roof")
    missing = 0
    samples = []
    for leg, cx in enumerate((-2.552, -.532)):
        for i in range(12):
            body = bodies[f"east.access.run{leg}.t{i}"]
            require("stair" not in body and body["body"]["shape"] == "box", "Virtual tread support")
            x, y, z = local(np.array(body["p"]))
            expected = SIX+(i+1+12*leg)*RISE
            require(abs(z+body["body"]["size"][1]/2-expected) < 1.e-5, "Tread height")
            require(abs(x-cx) < 1.e-5 and abs(y-(START+(11-i if leg else i)*RUN+RUN/2)) < 1.e-5,
                    "Tread center")
            for dx in (-.42, 0., .42):
                x0 = x+dx
                missing += sum(name == SLAB for _, name in hits(mounted, x0, y))
                height, obstacle = air(mounted, x0, y, expected)
                require(height > 2.2, ("Low tread ceiling", i, x0, y, obstacle, height))
                samples.append(height)
    require(not missing, "The original roof still covers the stair void")
    portals = {}
    for name, x, y, sill, width in [
            ("south", 0., .36, lab.ENTRY, .78),
            ("423", lab.LAB-lab.A+5.41, 3.384, lab.FOUR+.014, .36),
            ("roof", -.765, 4.634, TOP+.014, .36)]:
        heights = [air(mounted, x+dx, y, sill)[0] for dx in (-width, 0., width)]
        require(min(heights) >= 2. and max(heights) < 2.5, ("Portal changed", name, heights))
        portals[name] = dict(sampleWidth=width*2, height=min(heights), top=round(lab.Y+sill, 3))
    extra = {}
    if "cores" in evidence:
        extra["cores"] = check_cores(path, evidence["cores"], bodies)
        extra["corridors"] = check_corridors(path, evidence["cores"])
    return dict(**extra, schema=1, status=evidence["status"], sha256=projection["sha256"],
                priorClearance=original_gap, newClearance=gap, treadRays=len(samples),
                minTreadClearance=min(samples), roofHits=missing, portals=portals)


def fixture(study):
    """Standalone controller test, cut directly from the final two storeys."""
    data = json.loads((study/"content/packs/eastlab.json").read_bytes())
    roof = json.loads((study/"source.json").read_bytes())["roof"]
    entities = [e for e in data["entities"] if (
        e["id"].startswith("east.access.") and ".entry" not in e["id"] and ".handle" not in e["id"]
        or e["id"].startswith("east.s.core3.f5.") or e["id"].startswith("east.s.core3.side")
        or e["id"] in {"east.s.f5.gallery", "east.s.f6.gallery", "east.s.core3.rear", "east.s.rail0"})]
    route = roof["route"]
    idx = next(i for i, p in enumerate(route) if abs(p[1] - (lab.Y+FIVE)) < .00001)
    return dict(schema=1, source=roof["source"], status=roof["status"], entities=entities, route=route[idx:])


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("study", type=Path)
    parser.add_argument("--save-fixture", action="store_true")
    args = parser.parse_args()
    result = verify(args.folder, args.study)
    target = Path(__file__).with_name("flight.fixture.json")
    sample = fixture(args.study)
    if args.save_fixture:
        lab.save(target, sample)
    else:
        require(json.loads(target.read_bytes()) == sample, "Refresh the controller fixture")
    print(json.dumps(result))
