# SPDX-License-Identifier: GPL-3.0-only
"""Recover a reviewed R74.4 carriageway where the old deck fade kept the low bed.

Run road_recovery.py NAME FIT_CAPTURE PAVEMENT.GZ for source review only.
The authoring capture is from capture.ts --authoring --relief-plan. Verify
upper and lower levels, edges, projected obstacles and saves before adopting
the printed signatures. Rebuilds use only the reviewed local control knots.
"""

import json
from dataclasses import dataclass
from hashlib import sha256
from itertools import product
from pathlib import Path

import numpy as np
import shapely as sh

from road_spline import RoadSpline

ASPHALT, STRIPE, EDGE = "797b7705", "e2dfa900", "b5ad9900"
PAINTS = (ASPHALT, STRIPE, EDGE)
TURF = ("89936f09", "99b76104")


@dataclass(frozen=True)
class Region:
    source: str
    polygon: list
    paints: tuple = PAINTS
    blocks: tuple = ()
    supports: tuple = (ASPHALT,)
    joins: tuple = ()
    partial: tuple = ()
    shared: tuple = ()
    links: tuple = ()
    seats: tuple = ()

    @property
    def file(self):
        name = self.source.removeprefix("tools/terrain_survey/").removesuffix(".py#fit")
        if not name.isidentifier() or self.source != f"tools/terrain_survey/{name}.py#fit":
            raise ValueError("invalid road recipe")
        return Path(__file__).with_name(name + ".json")


def align_shared(site, edits, shared):
    """One altitude for the same road vertex written on 0.5 mm and 1 mm pages.

    Match exact *original* XYZ first. Never round the entire road or merge
    two source heights by proximity. Other measurements and paint stay put.
    """
    anchors = {}
    for point in shared:
        grid = np.asarray(point) * 2000
        key = tuple(np.rint(grid).astype(int))
        if len(key) != 3 or max(abs(grid - key)) > 1e-6 or key in anchors:
            raise ValueError("invalid shared road vertex")
        anchors[key] = []
    for page, chunk, _, _, old, new, ink in edits:
        if bytes(ink).hex() not in (ASPHALT, EDGE):
            continue
        _, x, y, z, step, *_ = site.frames[site.index[page, chunk]]
        for j in (0, 3, 6):
            key = tuple(np.rint(([x, y, z] + np.array(old[j:j+3]) * step) * 2000).astype(int))
            if key in anchors:
                anchors[key].append((new, j+1, y, step))
    for point, group in anchors.items():
        heights = {round((y+row[j]*q)*2000) for row, j, y, q in group if q == .001}
        if len(heights) != 1 or {q for *_, q in group} != {.0005, .001}:
            raise ValueError("missing or divergent common road lattice")
        target = heights.pop()
        for row, j, y, q in group:
            n = (target*.0005-y)/q
            if (target <= point[1] or abs(n-round(n)) > 1e-6 or abs(round(n)) > 32767
                    or abs(round(n)-row[j])*q > .0005):
                raise ValueError("incompatible shared road level")
            row[j] = round(n)


def exact(point):
    raw = np.array(point, dtype=float)*2000
    if raw.shape != (3,) or not np.isfinite(raw).all() or max(abs(raw-np.rint(raw))) > 1e-6:
        raise ValueError("invalid original road point")
    return tuple(np.rint(raw).astype(int))


def support_change(site, nodes, corners):
    """The same surveyed triangles before and after this road alone."""
    from grade_surface import Grade

    frame = site.meta["frame"]
    grid = site.grid.reshape(frame["rows"], frame["cols"])
    after = grid.copy()
    for key, _, new in nodes:
        after.flat[key] = new
    points = np.array(list(corners))/2000
    prior = Grade(site.capture, frame, grid)(points)
    final = Grade(site.capture, frame, after)(points)
    return points, prior, final


def join_corners(site, edits, pending, links, fixed, nodes):
    # Match the entire original XYZ, not just the plan coordinates. The
    # 0.5 mm allowance is one step on the finest participating WSP page.
    donors = {}
    for page, chunk, _, _, old, new, ink in edits:
        if bytes(ink).hex() not in (ASPHALT, EDGE):
            continue
        _, x, y, z, step, *_ = site.frames[site.index[page, chunk]]
        for a, b in zip(np.reshape(old, (3, 3)), np.reshape(new, (3, 3)), strict=True):
            if a[1] != b[1]:
                key = tuple(np.rint(([x, y, z] + a*step)*2000).astype(int))
                donors.setdefault(key, set()).add(round((y+b[1]*step)*2000))
    # Some turf knots were originally graded below a kerb with the same
    # XZ. Bind both original elevations explicitly, never by a taller search.
    aliases, adjacent = {}, {}
    for x, z, turf, kerb in links:
        a, b = exact((x, turf, z)), exact((x, kerb, z))
        if a in donors or a in aliases:
            raise ValueError("unbound road link")
        if b in donors:
            aliases[a] = donors[b]
        elif fixed.get(b) and b[1] > a[1]:
            # The stone was already at grade. Require a shared original
            # edge and support raised by THIS profile at the turf corner.
            aliases[a] = {b[1]}
            adjacent[a] = fixed[b]
        else:
            raise ValueError("unbound road link")
    if adjacent:
        _, prior, final = support_change(site, nodes, adjacent)
        for point, old_y, y in zip(adjacent, prior, final, strict=True):
            kerb, = aliases[point]
            if not (y > old_y and abs(y*2000-kerb) < abs(y*2000-point[1])):
                raise ValueError("unchanged or unrelated road support")
    missing = set(aliases)
    offsets = list(product((-1, 0, 1), repeat=3))
    for i, addr, old in pending:
        page, chunk, _, fragment, size, _ = site.blocks[i]
        _, x, y, z, step, _, masked = site.frames[i]
        revised = old.copy()
        corners = np.rint((old*step + [x, y, z])*2000).astype(int)
        for j, (u, v, w) in enumerate(corners):
            targets = {round((h*.0005-y)/step) for a, b, c in offsets
                       for h in donors.get((u+a, v+b, w+c), ())}
            if (u, v, w) in aliases:
                targets.update(round((h*.0005-y)/step) for h in aliases[u, v, w])
                missing.discard((u, v, w))
                neighbours = adjacent.get((u, v, w))
                if neighbours and any((a, c) in neighbours for a, _, c in corners):
                    del adjacent[u, v, w]
            if not targets:
                continue
            if len(targets) != 1:
                raise ValueError("ambiguous road join")
            revised[j, 1] = targets.pop()
        if np.array_equal(revised, old):
            continue
        face = int(site.ids[addr])
        if (masked or face >= size or face != site.faces[addr]["face"]
                or np.any(abs(revised) > 32767) or np.any(revised[:, 1] < old[:, 1])):
            raise ValueError("invalid road join")
        edits.append([page, chunk, fragment, face, old.ravel().tolist(), revised.ravel().tolist(),
                      site.faces[addr]["ink"].tolist()])
    if missing or adjacent:
        raise ValueError("unbound turf link")


def seat_corners(site, terrain, nodes, seats, found):
    """Seat the named edge corners on the two surveyed triangles below.

    A partially weighted spline must not lift a vertex or a support sample.
    Re-evaluate its actual floor only when the approved dry road nodes just
    changed it. No interpolation between unrelated pages or support layers.
    """
    points, prior, final = support_change(site, nodes, seats)
    if not np.all(np.isfinite(final) & (final > prior) & (final > points[:, 1])):
        raise ValueError("road edge without recovered support")
    for point, grade in zip(seats, final, strict=True):
        rows = found.get(point)
        if not rows:
            raise ValueError("missing original road seat")
        step = max(site.frames[i][4] for i, *_ in rows)
        y = round(grade/step)*step
        for i, addr, j in rows:
            page, chunk, _, fragment, size, _ = site.blocks[i]
            _, _, oy, _, q, _, masked = site.frames[i]
            face = int(site.ids[addr])
            at = 3*j + 1
            if masked or face >= size or face != site.faces[addr]["face"]:
                raise ValueError("derived road seat")
            key = page, chunk, face
            if key not in terrain:
                old = site.local(i, site.faces[addr]["p"]).ravel().tolist()
                terrain[key] = [page, chunk, fragment, face, old, old.copy(), site.faces[addr]["ink"].tolist()]
            old, revised = terrain[key][4:6]
            value = (y-oy)/q
            if (old[at] != revised[at] or abs(round(value)-value) > 1e-6
                    or abs(round(value)) > 32767 or round(value) <= old[at]):
                raise ValueError("incompatible road seat")
            revised[at] = round(value)


def records(site, zone, spline):
    area = sh.Polygon(zone.polygon)
    if (area.is_empty or not area.is_valid or area.area <= 0 or not set(zone.paints) <= set(PAINTS)
            or not set(zone.supports) <= set(zone.paints) & {ASPHALT, EDGE}
            or not set(zone.joins) <= set(TURF)
            or ASPHALT not in zone.paints or not sh.box(*site.meta["rect"]).covers(area)):
        raise ValueError("invalid or incomplete road footprint")
    sh.prepare(area)
    left, near, right, far = area.bounds
    asphalt, terrain, pending = [], [], []
    remaining = set(map(tuple, zone.partial))
    fixed = {exact((x, y, z)): set() for x, z, _, y in zone.links}
    seats, found = {}, {}
    for point, tones in zone.seats:
        key = exact(point)
        if (key in seats or not tones or not set(tones) <= {ASPHALT, EDGE, *TURF}
                or not sh.intersects_xy(area, point[0], point[2])):
            raise ValueError("invalid road seat")
        seats[key] = {int(t, 16) for t in tones}
    named = {tone for tones in seats.values() for tone in tones}
    allowed = set(zone.blocks)
    for i, (page, chunk, band, fragment, size, _) in enumerate(site.blocks):
        if allowed and (page, chunk) not in allowed:
            continue
        _, x, y, z, step, _, masked = site.frames[i]
        radius = 32768 * step
        if (band > 2 or step > .002 or x+radius < left or x-radius > right
                or z+radius < near or z-radius > far):
            continue
        span = site.rows(i)
        faces = site.faces[span]
        ink = faces["ink"].copy().view(">u4").ravel()
        if seats:
            match = np.flatnonzero(np.isin(ink, list(named)))
            xyz = site.local(i, faces["p"][match])*step + [x, y, z]
            for r, j in zip(*np.where(sh.intersects_xy(area, xyz[:, :, 0], xyz[:, :, 2])), strict=True):
                point = tuple(np.rint(xyz[r, j]*2000).astype(int))
                if point in seats and int(ink[match[r]]) in seats[point]:
                    found.setdefault(point, []).append((i, span.start + match[r], j))
        if zone.joins:
            matched = np.flatnonzero(np.isin(ink, [int(color, 16) for color in zone.joins]))
            turf = site.local(i, faces["p"][matched])
            coords = turf*step + [x, y, z]
            near_road = sh.intersects_xy(area, coords[:, :, 0], coords[:, :, 2]).any(axis=1)
            pending.extend((i, span.start + matched[j], turf[j]) for j in np.flatnonzero(near_road))
        selection = np.flatnonzero(np.isin(ink, [int(color, 16) for color in zone.paints]))
        if not len(selection):
            continue
        old = site.local(i, faces["p"][selection])
        points = old*step + [x, y, z]
        xz = points[:, :, ::2].round(6)
        inside = sh.intersects_xy(area, xz[:, :, 0], xz[:, :, 1])
        roads = np.isin(ink[selection], [int(color, 16) for color in zone.supports])
        if roads.any():
            asphalt.extend(sh.polygons(xz[roads]))
        if not inside.any():
            continue
        h, weight = spline.sample(xz[inside])
        # grade.js gave urban_near paint a 12 mm clearance above the
        # wearing course. Do not transfer it to the bare edge or support.
        rows, corners = np.nonzero(inside)
        h += .012 * (ink[selection[rows]] == int(STRIPE, 16))
        lift = h - points[rows, corners, 1]
        use = (weight >= 1-1e-10) & (lift > .001)
        for corner in zone.partial:
            pick = np.all(xz[inside] == corner, axis=1) & (weight >= 1-1e-9) & (lift > .001)
            if pick.any():
                remaining.discard(tuple(corner))
                use |= pick
        revised = old.copy()
        revised[rows[use], corners[use], 1] = np.rint((h[use]-y)/step).astype(int)
        if np.any(abs(revised) > 32767):
            raise ValueError("road outside source frame")
        if fixed and EDGE in zone.supports:
            # Only original, stationary kerb corners on this signed footprint.
            stable = inside & (ink[selection, None] == int(EDGE, 16)) & (old[:, :, 1] == revised[:, :, 1])
            for r, j in zip(*np.where(stable), strict=True):
                key = exact(points[r, j])
                if key not in fixed:
                    continue
                addr = span.start + selection[r]
                face = int(site.ids[addr])
                if masked or face >= size or face != site.faces[addr]["face"]:
                    raise ValueError("derived road edge")
                ends = {tuple(np.rint(q*2000).astype(int)) for q in xz[r]}
                fixed[key].update(ends - {(key[0], key[2])})
        for j in np.unique(rows[use]):
            addr = span.start + selection[j]
            face = int(site.ids[addr])
            if masked or face >= size or face != site.faces[addr]["face"]:
                raise ValueError(f"not an original road face {page}/{chunk}/{face}")
            terrain.append([page, chunk, fragment, face, old[j].ravel().tolist(),
                            revised[j].ravel().tolist(), faces["ink"][selection[j]].tolist()])
    if remaining:
        raise ValueError("unbound pavement edge")
    if not terrain or not asphalt:
        raise ValueError("missing original road or no recovery")
    if zone.shared:
        align_shared(site, terrain, zone.shared)
    # Resolve each grid node against the actual asphalt (and only where
    # explicitly reviewed, a kerb), never its box, a buffer or a painted line.
    ground = sh.STRtree(asphalt)
    f = site.meta["frame"]
    if [f[k] for k in ("x", "z", "cell", "cols", "rows")] != [-1600, -1152, 2, 1601, 993]:
        raise ValueError("unexpected road frame")
    xx, zz = [np.arange(np.ceil(lo/2), np.floor(hi/2)+1, dtype=int)*2
              for lo, hi in ((left, right), (near, far))]
    q = np.stack(np.meshgrid(xx, zz), axis=-1).reshape(-1, 2)
    q = q[sh.intersects_xy(area, *q.T)]
    q = q[np.unique(ground.query(sh.points(q), predicate="intersects")[0])]
    h, weight = spline.sample(q)
    keys = (q[:, 0] + 1600)//2 + 1601*((q[:, 1] + 1152)//2)
    prior = site.grid[keys]
    use = (weight >= 1-1e-10) & (np.rint(h*100) > prior)
    nodes = np.column_stack((keys[use], prior[use], np.rint(h[use]*100))).astype(int).tolist()
    if not nodes:
        raise ValueError("missing depressed asphalt nodes")
    if pending or zone.links:
        join_corners(site, terrain, pending, zone.links, fixed, nodes)
    if seats:
        rows = {(item[0], item[1], item[3]): item for item in terrain}
        if len(rows) != len(terrain):
            raise ValueError("repeated road face")
        seat_corners(site, rows, nodes, seats, found)
        terrain = list(rows.values())
    return sorted(terrain), nodes


def packed(data):
    return json.dumps(data, separators=(",", ":"), allow_nan=False).encode()


def receipt(window, edits, nodes):
    return sha256(packed([window, edits, nodes])).hexdigest()


def recover(site, zone, expected):
    window = json.loads(zone.file.read_bytes())
    edits, nodes = records(site, zone, RoadSpline.restore(window))
    if receipt(window, edits, nodes) != expected:
        raise ValueError("changed road source or support " + zone.source)
    return [row[:-1] for row in edits], nodes


def client(zone, edits, nodes):
    # The original contact ids can be interleaved with other authors'
    # points. Only the named runs belong to this profile.
    runs = []
    for k, _, _ in nodes:
        if runs and runs[-1][0] + runs[-1][1] == k:
            runs[-1][1] += 1
        else:
            runs.append([k, 1])
    values = [[page, chunk, first, i, ink, old, new[1::3]]
              for page, chunk, first, i, old, new, ink in edits]
    h = 2166136261
    for b in packed([values, nodes]):
        h = (h ^ b)*16777619 & 0xffffffff
    return [zone.source, runs, h]


def review():
    import argparse
    import importlib

    from entrance_bake import Passage

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("name")
    parser.add_argument("capture", type=Path)
    parser.add_argument("pavement", type=Path)
    args = parser.parse_args()
    if not args.name.isidentifier():
        parser.error("name a local road module")
    zone = importlib.import_module(args.name).ZONE
    if zone.file.stem != args.name:
        parser.error("wrong source owner")
    original = RoadSpline.read(args.pavement)
    window = original.window(sh.Polygon(zone.polygon).bounds, zone.partial)
    site = Passage(args.capture)
    edits, nodes = records(site, zone, RoadSpline.restore(window))
    if (edits, nodes) != records(site, zone, original):
        raise ValueError("incomplete window: inspect partially weighted outer knots")
    if zone.file.exists() and json.loads(zone.file.read_bytes()) != window:
        raise ValueError("existing road window differs " + str(zone.file))
    if not zone.file.exists():
        zone.file.write_bytes(packed(window) + b"\n")
    print(len(edits), "faces,", len(nodes), "grid nodes")
    print("RECEIPT =", repr(receipt(window, edits, nodes)))
    print(packed(client(zone, edits, nodes)).decode())


if __name__ == "__main__":
    review()
