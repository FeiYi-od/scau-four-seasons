# SPDX-License-Identifier: GPL-3.0-only
"""Regrade the two existing swept ramps without moving their plan boundaries.

The mounted road comes from src/seasons/places.py#landmarks (32 sections).
Follow the jointed profile from src/campus/terrain743/porcharc.py#sweep on
that exact footprint. Both strips are double-sided. The east one has the
opposite winding. The lower street is a separate component of the same ink.
"""

import numpy as np
from scipy.integrate import cumulative_trapezoid
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

from grade_surface import Grade as Street
from historic_steps import strip
from survey import read

X, Z = -491.27, 225.82
ROAD = (114, 117, 117, 5)
KERB = (174, 172, 163, 0)
PAGES = {
    "c10edcb156120466", "fb7d6d8e144dfdd6", "bb47686de87be47c",
    "2f0117155162c7ae", "5fd4bc558eb48bdb", "56af66fc19258803",
}
WALL = {"surface.wall-built.-17.6": 85, "surface.wall-built.-16.6": 29,
        "surface.wall-built.-15.6": 114}


def swept_faces(site, colour):
    indices, blocks = [], []
    for i, block in enumerate(site.blocks):
        if block[0] not in PAGES:
            continue
        span = site.rows(i)
        data = site.faces[span]
        match = np.flatnonzero(np.all(data["ink"] == colour, axis=1))
        p = data[match]["p"]
        lo, hi = p.min(axis=1), p.max(axis=1)
        hits = match[(lo[:, 0] >= X-41.51) & (hi[:, 0] <= X+41.51) &
                     (lo[:, 2] >= Z-17.41) & (hi[:, 2] <= Z+.01) &
                     (lo[:, 1] >= -1.75) & (hi[:, 1] <= 1.05)]
        indices.extend(span.start + hits)
        blocks.extend([i]*len(hits))
    indices = np.asarray(indices)
    faces = site.faces[indices]["p"].astype(float)
    # Recover only the two components spanning the porch and the drive.
    # Adjacency tolerates the *combined* two WSP lattice roundings.
    pair = cKDTree(faces.reshape(-1, 3)).query_pairs(.0031, output_type="ndarray")//3
    graph = csr_matrix((np.ones(len(pair)), (pair[:, 0], pair[:, 1])), shape=(len(faces),)*2)
    n, labels = connected_components(graph, directed=False)
    take = []
    for i in range(n):
        ids = np.flatnonzero(labels == i)
        group = faces[ids]
        if group[:, :, 1].max() < .85 or group[:, :, 2].max() < Z-.01:
            continue
        take.extend(ids)
    return np.array(blocks)[take], indices[take], faces[take]


def section(points):
    """Invert the authored offset ellipses. The interpolated chord vertices
    are within 1 cm of the arc. Snap only exact station and border samples."""
    x = abs(points[..., 0]-X)-11.5
    z = Z-points[..., 2]
    d = np.zeros_like(x)
    for _ in range(6):
        a, b = 27+d, 14.4+d
        i, j = (x/a)**2, (z/b)**2
        d += (i+j-1)/(2*(i/a+j/b))
    t = np.arctan2(x/a, z/b)*64/np.pi
    if t.min() < -.01 or t.max() > 32.01 or np.max(abs(d)) > 3.02:
        raise ValueError("unexpected forecourt sweep")
    t = np.where(abs(t-np.rint(t)) < .01, np.rint(t), t)
    for offset in (-3, -2.69, 0, 2.69, 3):
        d = np.where(abs(d-offset) < .02, offset, d)
    return t, d


def smooth(t):
    f = np.clip(t, 0, 1)
    return f*f*(3-2*f)


def profile():
    # Reference design, in metres from the street. Ease the turn at both
    # ends; account for the tighter inside radius at the bottom.
    a = np.linspace(.172, np.pi/2, 1101)
    length = cumulative_trapezoid(np.hypot(27*np.sin(a), 14.4*np.cos(a)), a, initial=0)
    s = np.linspace(0, length[-1], 156)
    t = np.interp(s, length, a)
    curvature = 27*14.4/np.hypot(27*np.sin(t), 14.4*np.cos(t))**3
    speed = smooth(s/5.2)*smooth((s[-1]-s)/4.1)*(1-2.60*curvature)
    rise = cumulative_trapezoid(speed, s, initial=0)
    station = np.arange(0, 32.5, .5)
    angle = (32-station)*np.pi/64
    ratio = np.interp(angle, t, rise/rise[-1])
    u = np.interp(angle, t, s)
    crown = .015*smooth(u/3.4)*smooth((s[-1]-u)/3.6)
    curb = .084*smooth((u-.6)/2.4)*smooth((s[-1]-u)/.74)
    return ratio, crown, curb


def plan(side, station, offset):
    a = station*np.pi/64
    return X+side*(11.5+(27+offset)*np.sin(a)), Z-(14.4+offset)*np.cos(a)


def paving(site, side):
    # Same points on the old stone path as the outside lip of the ramp.
    # At 28 the path ends in the shared street paving. Read the actual
    # depth of the asphalt finish there instead of assuming an offset.
    if side < 0:
        path = ["c10edcb156120466", 11, 2681]
        patches = [[*path, k] for k in [142, 142, 142, 143]]
        patches.append(["bb47686de87be47c", 21, 14825, 1])
    else:
        path = ["fb7d6d8e144dfdd6", 16, 11299]
        patches = [[*path, k] for k in [121, 122, 122, 139]]
        patches.append(["2f0117155162c7ae", 54, 61760, 4])
    y = []
    for j, address in enumerate(patches, 24):
        _, at = site.face(address)
        face = site.faces[at]
        ink = (174, 170, 153, 0) if j < 28 else (181, 173, 153, 0)
        x, z = plan(side, j, 2.69)
        p = face["p"].astype(float)
        w = np.linalg.solve(np.vstack([p[:, 0], p[:, 2], np.ones(3)]), [x, z, 1])
        if not np.all(face["ink"] == ink) or w.min() < 0:
            raise ValueError("changed paving below the ramp toe")
        y.append(w @ p[:, 1])
    return np.array(y)


class Grade:
    def __init__(self, site, deck, porch):
        self.ratio, self.crown, self.curb = profile()
        self.foot = {}
        self.shoulder = {}
        self.porch = porch
        tree = cKDTree(deck[:, :, [0, 2]].reshape(-1, 2))
        for sign in (-1, 1):
            bottom = []
            for d in (-2.69, 0, 2.69):
                i = tree.query_ball_point(plan(sign, 28, d), .005)
                levels = deck[:, :, 1].ravel()[i]
                if not i or np.ptp(levels) > .003 or abs(levels.mean()+1.68) > .03:
                    raise ValueError("changed south plaza pavement")
                bottom.append(levels.mean())
            self.foot[sign] = np.asarray(bottom)
            self.shoulder[sign] = np.zeros(33)
            stone = paving(site, sign)
            finish = bottom[2]-stone[-1]
            # Keep the original cross-section above the diagonal stone
            # path at the foot. Unmodified stone can otherwise cut through
            # the outside 60 cm of the cambered asphalt by up to 7 mm.
            lane = self.height(sign, np.arange(24, 28), 2.69)
            extra = np.maximum(0., stone[:-1]+finish-lane)
            if not .005 < finish < .014 or np.max(extra) > .025:
                raise ValueError("changed asphalt to stone joint")
            self.shoulder[sign][24:28] = extra

    def height(self, side, t, d, edge=False):
        u = np.clip(d, -2.69, 2.69)
        lo = np.interp(u, [-2.69, 0, 2.69], self.foot[side])
        end = self.porch[:, int(side > 0)]
        top = np.interp(Z-14.4-u, end[:, 2], end[:, 1]) - .008
        def sample(values):
            return np.interp(t, np.linspace(0, 32, len(values)), values)

        return (lo+(top-lo)*sample(self.ratio) - sample(self.crown)*(u/2.69)**2 +
                sample(self.shoulder[side])*np.maximum(0, u/2.69) + edge*sample(self.curb))

    def contact(self, mesh, side, street):
        # The caster and the pedestrian sole see the same camber. Use a
        # short bevel over the 84 mm nosing. End at the real slab edge.
        d = np.array([-3., -2.72, -2.55, 0., 2.55, 2.72, 3.])
        # The short transition at the crest changes grade fastest. Keep
        # the half sections of the authoring curve there for the wheels.
        samples = np.r_[0., 1., 1.5, 2., 2.5, np.arange(3., 29.)]
        station = np.repeat(samples[:, None], len(d), axis=1)
        x, z = plan(side, station, d)
        h = self.height(side, station, d, abs(d) >= 2.72)
        x[0] = X+side*12.14
        edge = self.porch[:, int(side > 0)]
        h[0] = np.interp(z[0], edge[:, 2], edge[:, 1])
        rows = np.stack([x, h, z], axis=2)
        # WSP asphalt has a 7-13 mm finish above its physical road.
        # Blend back onto the road's actual centimetre samples so each
        # tyre can roll across the full seam without catching that lip.
        road = street(np.round(rows[-1], 2))
        delta = road-h[-1]
        if np.max(abs(delta)) > .04:
            raise ValueError("changed road underneath administrative ramp")
        rows[:, :, 1] += smooth((station-25)/3)*delta
        for a, b in zip(rows[:-1], rows[1:], strict=True):
            strip(mesh, a[::side], b[::side])


def write_edit(site, entry, i, pos, heights):
    page, chunk, _, fragment, *_ = site.blocks[i]
    old, _ = site.sample(i, pos)
    xyz = site.faces[pos]["p"].astype(float)
    xyz[:, 1] = heights
    new = site.local(i, xyz).ravel().tolist()
    if old != new:
        entry.setdefault("terrain", []).append([page, chunk, fragment, int(site.ids[pos]), old, new])


def restore_risers(item, deck, t, offset, heights, side):
    """The old clamp merged the lower kerbs into the road. The retained
    caps and wearing course still share vertices in plan. Stitch only
    the missing risers at those vertices, including split chord edges."""
    def add(tri):
        # Wind each edge towards the road on both bends.
        tri = tri if side * d > 0 else tri[::-1]
        item["apron"].append([np.round(tri, 3).tolist(), list(ROAD)])

    for d, start in [(-2.69, 18), (2.69, 25.5)]:
        mask = (offset == d) & (t >= start-.01) & (t <= 28)
        rail = np.min(abs(offset), axis=1) >= 2.67
        upper = mask & rail[:, None] & (np.max(abs(offset), axis=1) > 2.8)[:, None]
        lower = mask & ~rail[:, None]
        keys = np.rint(2*t)
        corners = []
        for k in np.unique(keys[upper]):
            def vertex(which):
                hit = which & (keys == k)
                xyz = deck[hit]
                if not len(xyz) or np.max(np.ptp(xyz[:, ::2], axis=0)) > .003:
                    raise ValueError("changed kerb seam")
                x, z = xyz[:, ::2].mean(axis=0)
                return (x, heights[hit].mean(), z)

            high = vertex(upper)
            # One retained outside riser stops at mid-chord on top
            # and at station 26 on the road. Close the half triangle.
            low = None if k == 51 and d > 0 else vertex(lower)
            corners.append((high, low))
        if len(corners) != (12 if d < 0 else 4):
            raise ValueError("changed forecourt kerb stations")
        for (a, b), (c, e) in zip(corners[:-1], corners[1:], strict=True):
            if b is not None:
                add([a, b, e])
            if abs(c[1] - e[1]) > .002:
                add([a, e, c])


def roads(site, item, porch):
    blocks, indices, deck = swept_faces(site, ROAD)
    if len(deck) != 1628:
        raise ValueError(f"changed asphalt strip count {len(deck)}")
    grade = Grade(site, deck, porch)
    f = site.meta["frame"]
    street = Street(site.capture, f, site.grid.reshape(f["rows"], f["cols"]))
    j, d = section(deck)
    rail = np.min(abs(d), axis=1) >= 2.67
    raised = np.repeat(rail[:, None], 3, axis=1)
    riser = np.all(abs(d) == 2.69, axis=1)
    if riser.sum() != 176:
        raise ValueError("changed administrative kerb")
    # In places.py the inner vertical faces run from the raised corner
    # down to the wearing course. The outer faces use reversed endpoints.
    for i in np.flatnonzero(riser):
        if j[i].min() == 25:
            raised[i] = [True, j[i, 0] == 25, False]
            continue
        pair = [True, False, j[i, 1] == j[i, 2]]
        raised[i] = pair if d[i, 0] < 0 else np.logical_not(pair)
    for side in (-1, 1):
        which = np.flatnonzero(side*(deck[:, 0, 0]-X) > 0)
        y = grade.height(side, j[which], d[which], raised[which])
        y = np.where(j[which] >= 28, deck[which, :, 1], y)
        for k, h in zip(which, y, strict=True):
            write_edit(site, item, blocks[k], indices[k], h)
        restore_risers(item, deck[which], j[which], d[which], y, side)
        grade.contact(item["triangles"], side, street)
    return grade


def side_profile(site, grade):
    # Match the rounded collision vertices through the same visible wall.
    # Keep the low, unexposed skirt below the paving, also at the toe.
    blocks, ids, walls = swept_faces(site, KERB)
    if len(walls) != 256:
        raise ValueError("changed forecourt side stones")
    station = np.arange(33)
    controls = [(side, r) for side in (-1, 1) for r in (-3, 3)]
    xz = np.stack([np.column_stack(plan(side, station, r)) for side, r in controls]).reshape(-1, 2)
    tree = cKDTree(xz)
    distance, ix = tree.query(walls[:, :, [0, 2]])
    if distance.max() > .005 or np.any(np.ptp(ix, axis=1) != 1):
        raise ValueError("changed side stone footprint")
    old = np.empty((len(xz), 2))
    for i in range(len(xz)):
        values = walls[:, :, 1][ix == i]
        old[i] = [values.min(), values.max()]
    top = np.concatenate([grade.height(side, station, r, True) for side, r in controls])
    f = site.meta["frame"]
    a, b = (xz - [f["x"], f["z"]]).T/f["cell"]
    k = np.floor(a).astype(int) + np.floor(b).astype(int)*f["cols"]
    g, c = site.grid, f["cols"]
    floor = np.minimum.reduce([g[k], g[k+1], g[k+c], g[k+c+1]])*.01
    bottom = np.minimum.reduce([old[:, 0], floor-.05, top-.115])
    current = np.stack([bottom, top], axis=1)

    def shift(p, station_ids, tolerance):
        if np.max(np.ptp(station_ids, axis=1)) > 1:
            raise ValueError("wall crosses two sections")
        delta = abs(old[station_ids] - p[:, :, 1, None])
        which = delta.argmin(axis=2)
        if np.max(delta.min(axis=2)) > tolerance or np.any(np.ptp(which, axis=1) != 1):
            raise ValueError("unexpected side wall height")
        return current[station_ids, which]

    return tree, blocks, ids, shift(walls, ix, .003), shift


def align_walls(site, item, grade):
    tree, blocks, ids, levels, shift = side_profile(site, grade)
    for i, pos, h in zip(blocks, ids, levels, strict=True):
        write_edit(site, item, i, pos, h)
    active = np.memmap(site.capture/"active.bin", mode="r", dtype="<f4").reshape(-1, 3, 3)
    at, edits, counts = 0, [], {}
    for key, count, family, support in read(site.capture/"active.json"):
        page = active[at:at+count]
        at += count
        if key not in WALL:
            continue
        if family != "wall-built" or support or key in counts:
            raise ValueError("changed forecourt wall family")
        distance, ix = tree.query(page[:, :, [0, 2]])
        valid = (distance.max(axis=1) < .009) & (np.ptp(ix, axis=1) == 1)
        counts[key] = int(valid.sum())
        edited = shift(page[valid], ix[valid], .011)
        for j, y in zip(np.flatnonzero(valid), edited, strict=True):
            old = np.rint(page[j].astype(float)*100).astype(int)
            new = old.copy()
            new[:, 1] = np.rint(y*100)
            edits.append([key, int(j), old.ravel().tolist(), new.ravel().tolist()])
    if counts != WALL or at != len(active):
        raise ValueError("incomplete forecourt walls")
    item["walls"] = edits


def connect(site, item, porch):
    grade = roads(site, item, porch+[X, 0, 194.52])
    align_walls(site, item, grade)
