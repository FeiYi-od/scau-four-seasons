# SPDX-License-Identifier: GPL-3.0-only
"""Recover the existing R60 library south stair and forecourt in-place.

design.library made the structural flight. The bevelled libdetail.stairs
prisms in front of it use the same datum, but a strip of the detail layer
already follows a different terrain profile in the source WSP. Restore its
four surviving stair faces and six paving faces per affected stone. Never
move the signed ascent, its nosings, the plaque or any horizontal corner.
"""
from collections import defaultdict
from hashlib import sha256

import numpy as np
import shapely as sh

from southwest import level
from street_clearance import constraints
from survey import read

SOURCE = "src/campus/libdetail.py#stairs"
MAIN = "d7276bd282ea2425"
FINE = "24b8db454592da46"
PALE, TILE, GREY = 0xCBC1B100, 0xB9B3AC00, 0x8E877C00
ANGLE = np.deg2rad(11.73)
ROT = np.array([[np.cos(ANGLE), -np.sin(ANGLE)], [-np.sin(ANGLE), -np.cos(ANGLE)]])
DATUM = 4.05
COURT_CM = round(100 * (DATUM + .039 + .114 / 2))


def local(xz):
    """Inverse of libdetail.world in game XZ (north is negative Z)."""
    return (np.asarray(xz) + [496, 19]) @ ROT + [9.92, 0]


def read_part(site, page, chunk):
    i = site.index[page, chunk]
    n, x, y, z, q, _, mask = site.frames[i]
    band = 0 if page == MAIN else 1
    if mask or site.blocks[i][2] != band or site.blocks[i][4] != n or q != (.0005 if band else .001):
        raise ValueError("changed library frame")
    span = site.rows(i)
    faces = site.faces[span]
    p = (site.local(i, faces["p"]) * q + [x, y, z]).round(4)
    return i, span.start, faces["ink"].copy().view(">u4").ravel(), p


def stones(site):
    """Recover parent prisms from the library's authored local layout.

    The leading and trailing rims of adjacent steps are only 1 mm apart.
    Winding identifies the owner. The two triangles of a single rim
    can also live in different fragments.
    """
    grouped = defaultdict(list)
    for chunk in (0, 3, 13, 15):
        i, first, ink, p = read_part(site, FINE, chunk)
        xz = local(p[:, :, ::2])
        dx, dz = np.ptp(xz, axis=1).T
        u, v = ((xz.max(1) + xz.min(1)) * .5).T
        t = p.copy()
        t[:, :, ::2] = xz
        nx, ny, nz = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]).T
        for stair in (True, False):
            # libdetail removes 4.5 mm per edge on steps and 4 mm on tiles.
            # The library XZ projection reverses winding on the top caps.
            w, d = (1.968, .504) if stair else (1.483, .733)
            wide, deep = abs(dx - w) < .004, abs(dz - d) < .004
            cap, rim = wide & deep, wide & (dz < .004)
            side = (dx < .004) & deep & (not stair)
            face = np.where(cap, np.where(ny < 0, "top", "base"),
                            np.where(rim, np.where(nz > 0, "front", "back"),
                                     np.where(nx > 0, "left", "right")))
            centre_u = u + side * np.sign(nx) * .7455
            centre_v = v + rim * np.sign(nz) * (.2565 if stair else .3705)
            if stair:
                j = np.rint(centre_u / 1.985 + 6.5).astype(int)
                k = np.rint((centre_v + 33.813) / .512).astype(int)
                selected = (7 <= j) & (j <= 11) & (0 <= k) & (k < 6) & np.isin(ink, [PALE, TILE])
                x, z = (j - 6.5) * 1.985, -33.813 + k * .512
            else:
                j = np.rint((centre_u + 5.25) / 1.5).astype(int)
                k = np.rint((-centre_v - 34.432) / .75).astype(int)
                selected = (3 <= j) & (j <= 10) & (0 <= k) & (k < 20) & np.isin(ink, [PALE, TILE, GREY])
                x, z = -5.25 + j * 1.5, -34.432 - k * .75
            for at in np.flatnonzero(selected & (cap | rim | side)):
                if max(abs(x[at] - centre_u[at]), abs(z[at] - centre_v[at])) > .002:
                    raise ValueError("misplaced library stone")
                key = stair, int(k[at]), int(j[at]), str(face[at])
                grouped[key].append((i, first + at, p[at]))
    if len(grouped) != 30 * 4 + 160 * 6 or any(len(g) != 2 for g in grouped.values()):
        raise ValueError("incomplete library stones")
    return grouped


def restore(p, stair, k, face):
    """Keep the original edge bevel, including separate Y for its rims."""
    q = p.copy()
    base = DATUM + (.146 * (k + 1) if stair else 0)
    if face in ("top", "base"):
        lo, hi = (-.005, .029) if stair else (-.018, .096)
        q[:, :, 1] = base + (hi if face == "top" else lo)
    else:
        lo, hi = (-.0005, .0245) if stair else (-.014, .092)
        # Redundant corners can differ by 1 mm in X or Z in the source.
        # Group by end of the long axis, preserving that original XZ.
        along = local(p[:, :, ::2])[:, :, 1 if face in ("left", "right") else 0]
        left = along < (along.min() + along.max()) / 2
        for match in (left, ~left):
            y = p[:, :, 1][match]
            if (len(y) != 3 or np.ptp(p[match][:, ::2], axis=0).max() > .0011
                    or abs(np.ptp(y) - (hi - lo)) > .0021
                    or np.minimum(y - y.min(), y.max() - y).max() > .0011):
                raise ValueError("damaged library bevel")
            q[:, :, 1][match] = base + np.where(y < (y.min() + y.max()) / 2, lo, hi)
    q = q.round(4)
    if abs(q - p).max() > .131:
        raise ValueError("changed library height")
    return q


def foundation(site):
    """The visible L0 bed is 8 mm below the finish, even in tile joints."""
    i, first, ink, p = read_part(site, MAIN, 0)
    ids = site.ids[site.rows(i)]
    base = np.isin(ids, [1037, 1038])
    step = np.isin(ids, [1427, 1428])
    if (base.sum() != 2 or np.any(ink[base] != 0x817D7600) or np.any(p[base, :, 1] != 4.138)
            or step.sum() != 2 or np.any(ink[step] != 0xD8CEBA00) or np.any(p[step, :, 1] != 4.196)):
        raise ValueError("changed library datum")
    bed = p[base]
    footprint = sh.union_all(sh.polygons(bed[:, :, ::2]))
    turf = np.flatnonzero(ink == 0x99B76104)
    before = p[turf]
    inside = sh.intersects_xy(footprint, before[:, :, 0], before[:, :, 2])
    after = before.copy()
    after[:, :, 1][inside] = np.minimum(4.134, before[:, :, 1][inside])
    move = (before != after).any((1, 2))
    if (move.sum() != 14 or constraints(bed, after)[1].max() > -.003999
            or np.max(before - after) > .095):
        raise ValueError("changed library grass")
    return bed, [(i, first + turf[j], before[j], after[j]) for j in np.flatnonzero(move)]


def geometry(site):
    bed, changes = foundation(site)
    for (stair, k, _, face), refs in stones(site).items():
        p = np.array([v for _, _, v in refs])
        q = restore(p, stair, k, face)
        # Keep flat faces within the measured 1 mm source quantisation.
        if abs(p - q).max() > .00101:
            changes.extend((i, j, v, w) for (i, j, v), w in zip(refs, q, strict=True) if np.any(v != w))
    stamp = sha256(np.rint(bed * 1000).astype("<i4").tobytes())
    edits = []
    for i, j, p, q in changes:
        page, chunk, _, fragment, *_ = site.blocks[i]
        face = int(site.ids[j])
        old, ink = site.sample(i, j)
        new = site.local(i, q).ravel().tolist()
        if p.shape != (3, 3) or old[::3] != new[::3] or old[2::3] != new[2::3]:
            raise ValueError("displaced library edge")
        stamp.update(np.array([chunk, fragment, face, *ink, *old, *new], dtype="<i4").tobytes())
        edits.append([page, chunk, fragment, face, old, new])
    if stamp.hexdigest() != "6ebacab59cd940aeb4dce48d2f02d6387743ad99c65746af09989e8dadd43163":
        raise ValueError("changed library panels " + stamp.hexdigest())
    return edits


def approach(site):
    """The same source adds 6 by 11 stone courses descending to the road.
    Keep their existing slope and sample the stone where it spans asphalt."""
    i, _, ink, p = read_part(site, MAIN, 0)
    xz = local(p[:, :, ::2])
    width, depth = np.ptp(xz, axis=1).T
    u, v = ((xz.min(1) + xz.max(1)) * .5).T
    up = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1]
    tile = (np.isin(ink, [TILE, GREY]) & (up > 1.) & (abs(width - 1.48) < .004)
            & (abs(depth - .982) < .004) & (u > 0) & (u < 8) & (v > -60) & (v < -49))
    ids = site.ids[site.rows(i)]
    # Restrict the grid transition to the first two structural treads.
    toe = np.isin(ids, [1427, 1428, 1435, 1436])
    if (tile.sum() != 132 or toe.sum() != 4 or np.any(ink[toe] != 0xD8CEBA00)
            or np.any(up[toe] < 14)):
        raise ValueError("changed library approach")
    return p[tile], p[toe]


def grid(site):
    """Re-seat existing ground nodes only inside the actual source stone.
    Never add a stacked support, drill through asphalt, or change an
    exterior node to fit an assumed rectangular boundary.
    """
    bed, _ = foundation(site)
    slope, toe = approach(site)
    frame = site.meta["frame"]
    if frame["cell"] != 2 or frame["x"] % 2 or frame["z"] % 2:
        raise ValueError("unexpected library lattice")
    extent = np.concatenate((bed, toe, slope)).reshape(-1, 3)[:, ::2]
    x, z = np.meshgrid(*(np.arange(2 * int(np.ceil(a.min() / 2)), a.max(), 2, dtype=int) for a in extent.T))
    n = (z - frame["z"]) // 2 * frame["cols"] + (x - frame["x"]) // 2
    if set(n.flat).intersection(row[0] for row in read(site.capture / "road-grade.json")["patches"]):
        raise ValueError("road subdivision at library")
    x, z, n = x.ravel(), z.ravel(), n.ravel()
    old = site.grid[n]
    new = old.copy()
    points = np.column_stack((x, old * .01, z))
    slab = np.isfinite(level(bed, points))
    first = np.isfinite(level(toe, points)) & (old > COURT_CM)
    new[slab | first] = COURT_CM
    y = level(slope, points)
    # One lattice node falls exactly inside a 12 mm mortar joint. Its
    # two adjacent stone lips agree to 3 mm. Stay inside the original run.
    hull = sh.multipoints(slope.reshape(-1, 3)[:, ::2]).convex_hull
    joint = sh.intersects_xy(hull, x, z) & ~np.isfinite(y)
    if joint.sum() != 1:
        raise ValueError("changed library joints")
    rests = level(slope, points[joint] + [[-.032, 0, 0], [.032, 0, 0]])
    if not np.isfinite(rests).all() or np.ptp(rests) > .003:
        raise ValueError("changed library joint")
    y[joint] = rests.mean()
    ramp = np.isfinite(y)
    new[ramp] = np.rint(y[ramp] * 100)
    if (slab.sum() != 84 or ramp.sum() != 25 or first.sum() != 5
            or np.any(slab & ramp) or abs(new - old).max() > 46):
        raise ValueError("outside library paving")
    moved = new != old
    edits = np.column_stack((n, old, new))[moved]
    stamp = sha256(np.rint(np.concatenate((slope, toe)) * 1000).astype("<i4").tobytes())
    stamp.update(edits.astype("<i4").tobytes())
    if stamp.hexdigest() != "1a7606bc33e2e84b06ebb1ebe4b38d7f91c32259996d327ab38056b79ed0f109":
        raise ValueError("changed library support " + stamp.hexdigest())
    return edits.tolist()


def fit(site):
    return geometry(site), grid(site)
