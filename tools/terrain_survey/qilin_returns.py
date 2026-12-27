# SPDX-License-Identifier: GPL-3.0-only
"""Close the three masked turf cuts by the north Qilin brick wall.

The 2 mm lattice clips the tips inside the mask, off the inclined lips.
A plan view misses both the wedges at the near edge and the residual side
below the far edge. Work only on the signed, already stitched fragment.
"""

from hashlib import sha256

import numpy as np
import shapely as sh
from game_relief import FACES, packed
from rim_geometry import SCALE, Unbound, outside, sample, side_faces

SITE = "7de2724a6469aa4e"
OWNER = ["eec49b837c676005", 7, 0, 2583, 972]
FRAME = [972, 1225, -14, -687, 0.002]
LIPS = (109, 110, 111, 544)
MASK = "001ce7e7c8519706ef3d21052078c696a70b4dabf9e9db8943b3868b2f5a47ea"
SOURCE = "7e782192e67425c39bfa5cbf9331c858d48c7913d0f62c5974895acd5dc709df"
STITCHED = "66b150707042ae0d68a0dcec4ee989583dc4f958d1ec9c0938933e769418c1ee"
SEALED = "c9ca974eee961d623604ee2dfdfb1ef3bc8e3a878cd6e976ddefc1ec860e18c8"
CORNER = "3f848b483f3ad5269a366b2048daee1b8472137b84f755176dd90a766b426554"
WEST = "3a4808f0418d2567b44c551ada830ee2b95879892f6103da34d6d345f142c96b"
JOINED = "651b869d85e376a8610f6138b2f4ea65e24d598076c80159ce5e1d814c4d4998"


def _signed(data, signature):
    if sha256(packed(data)).hexdigest() != signature:
        raise Unbound("changed Qilin wall opening or grass profile")


def _normal(mesh):
    return np.cross(mesh[:, 1] - mesh[:, 0], mesh[:, 2] - mesh[:, 0])


def _meet(mesh, tip, edge, unit=4):
    """Move a whole fan to the closest non-folding XZ knot on its donor."""
    start, end = edge[:2, ::2]
    step = end - start
    step //= np.gcd.reduce(abs(step))
    at = (tip[::2] - start) @ step / (step @ step)
    mask = np.all(mesh == tip, axis=2)
    # At the eastern cut the nearest knot collapses a thin end triangle.
    for j in sorted((int(np.floor(at)), int(np.ceil(at))), key=lambda j: abs(j - at)):
        knot = start + j * step
        if np.linalg.norm(knot - tip[::2]) * unit > 10:
            continue
        trial = mesh.copy()
        trial[:, :, ::2][mask] = knot
        if np.all(_normal(trial[mask.any(1)])[:, 1] > 0):
            mesh[:] = trial
            return
    raise Unbound("folded Qilin turf tip")


def _tails(mesh, chord):
    """Finish only cut ends within one lattice tick of the original long edge."""
    start, end = chord
    delta = end - start
    top = _normal(mesh)[:, 1] > 0
    boundary = dict.fromkeys(
        (tuple(a), tuple(b))
        for tri in mesh[top]
        for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True)
    )
    panels = []
    for a, b in boundary:
        if (b, a) in boundary:
            continue
        points = np.array([b, a])
        d = points[:, ::2] - start[::2]
        at = d @ delta[::2] / (delta[::2] @ delta[::2])
        gap = np.linalg.norm(d - at[:, None] * delta[::2], axis=1).max()
        if gap >= 1 or min(at) < 0 or max(at) > 1:
            continue
        low = outside(start[1] + at * delta[1], points[:, 1], 1)
        if gap < 1e-8 and not top.all():
            # Existing side on the chord. Direct its outer Y toward the
            # real slope, never move the upper seam or stack another side.
            for p, y in zip(points, low, strict=True):
                mask = (
                    ~top[:, None]
                    & (mesh[:, :, 1] != p[1])
                    & np.all(mesh[:, :, ::2] == p[::2], axis=2)
                )
                if not mask.any() or np.max(abs(mesh[:, :, 1][mask] - y)) > 1:
                    raise Unbound("lost Qilin side")
                mesh[:, :, 1][mask] = y
        else:
            # Reuse the paired-return construction on just this edge.
            upper = points[[0, 1, 0]]
            depart = upper[:, 1].copy()
            arrive = depart.copy()
            depart[0], arrive[1] = low
            panels.extend(side_faces(upper, depart, arrive))
    return panels


def _seal(payload, donors):
    _signed(payload, STITCHED)
    _signed([p.ravel().tolist() for p in donors], SOURCE)
    west, middle, east, far = donors
    mesh = np.reshape(payload, (-1, 3, 3)).copy()
    _meet(mesh, mesh[12, 0], west)
    _meet(mesh, mesh[0, 0], middle)
    # Exact 3D knots on the lip behind the mask. Split at the brick pier,
    # retaining the interruption between the two visible openings.
    left = west[0] + (west[1] - west[0]) // 4
    pier = middle[0] + (middle[1] - middle[0]) * 3 // 10
    wedges = [
        [left, mesh[12, 0], west[1]],
        [middle[0], mesh[15, 2], pier],
        [pier, mesh[0, 0], middle[1]],
        [east[0], mesh[3, 2], east[1]],
    ]
    tails = _tails(mesh, far[1:])
    result = np.vstack([mesh, wedges, tails])
    n = _normal(result)
    if n[:, 1].min() < 0 or n[len(mesh) :, 1].any() or not n.any(axis=1).all():
        raise Unbound("invalid Qilin return")
    _signed(result.ravel().tolist(), SEALED)
    return result


def _wall(tape, floor):
    # Tape's overlap filter excludes vertical faces. Read the original
    # wall, not the window or just a hypothetical plane above the slab.
    slot = tape.chunk[floor]
    first = sum(row[-1] for row in tape.rows[:slot])
    count = tape.rows[slot][-1]
    ids = np.memmap(tape.folder / "ordinals.u32", dtype="<u4", mode="r")
    mask = np.flatnonzero(ids[first : first + count] == 657)
    if len(mask) != 1:
        raise Unbound("missing Qilin west wall")
    face = np.memmap(tape.folder / "visible.bin", dtype=FACES, mode="r")[
        first + mask[0]
    ]
    wall = np.rint(face["p"].astype(float) * SCALE).astype("i8")
    if (
        face["face"] != 657
        or face["ink"].tolist() != [222, 223, 215, 0]
        or not np.array_equal(wall[:2], tape.p[floor, [0, 2]])
        or wall[2].tolist() != [2394622, -14544, -1288830]
    ):
        raise Unbound("changed Qilin west wall")
    return wall[0, 0]


def _fork(a, b, near, far, stop):
    # The two opposite chords start 1 mm apart in Y; their remote ends
    # differ by 1 mm in X as well. Take the first common XZ knot inside
    # that narrow wedge at the wall (4 mm behind its front), never extend
    # a plane across the entire building.
    v = np.array([b, far]) - np.array([a, near])
    for x in range(stop, stop + 5):
        at = (x - a[0]) / v[:, 0]
        z = a[2] + at * v[:, 2]
        if np.ceil(z[0]) <= z[1]:
            levels = np.array([a[1], near[1]]) + at * v[:, 1]
            ys = outside(levels, levels[::-1], 1)
            low, high = ([x, y, int(np.ceil(z[0]))] for y in ys)
            return [[a, high, near], [a, low, high]]
    raise Unbound("changed Qilin grass fork")


def _corner(tape, i, poly, gate):
    """Return the west 1 mm cut to the wall, not the sill 1.1 m above it."""
    page = OWNER[0]
    ids = []
    for key, chunk, face in [
        (page, 2, 99),
        (page, 7, 544),
        (page, 8, 928),
        (page, 3, 656),
        ("8e4146c433f07972", 11, 81),
    ]:
        found = [
            j
            for j in tape.hits[i]
            if tape.order[j] == face and tape.rows[tape.chunk[j]][:2] == [key, chunk]
        ]
        if len(found) != 1:
            raise Unbound("missing Qilin west course")
        ids.append(found[0])
    _signed(
        [
            [
                int(tape.parent[j]),
                tape.rows[tape.chunk[j]][:5],
                tape.p[j].ravel().tolist(),
                tape.paint[j].tolist(),
            ]
            for j in ids
        ],
        CORNER,
    )
    host, _, _, floor, sill = ids
    slot = tape.chunk[host]
    frame = tape.frames[slot]
    if frame[:5] != [282, 1179, -15, -695, 0.001] or frame[6] or frame[5] < 282:
        raise Unbound("changed Qilin west frame")
    payload = tape.patches.get(slot, {}).get(host)
    _signed(payload, WEST)
    origin = np.array(frame[1:4]) * SCALE
    wall = _wall(tape, floor)
    stop = (wall - origin[0]) // 2
    lip, opposite, fork = (tape.p[ids[:3]] - origin) // 2
    mesh = np.reshape(payload, (-1, 3, 3)).copy()
    _meet(mesh, mesh[0, 0], lip, 2)
    a, b = lip[:2]
    _, top, end = mesh[0]

    # Advance the two *original* chords to the wall. Round into the
    # aperture on each side and take heights from the measured bed.
    def contact(other, rounding):
        z = a[2] + rounding((other[2] - a[2]) * (stop - a[0]) / (other[0] - a[0]))
        xyz = np.array([stop, 0, z], dtype="i8")
        xyz[1] = round((tape.bed((2 * xyz + origin)[None, ::2])[0] - origin[1]) / 2)
        return xyz

    u, v = contact(b, np.ceil), contact(opposite[1], np.floor)
    patch = np.vstack([mesh, [[end, top, u], [u, top, v]]])
    out = np.vstack(
        [
            patch,
            _tails(patch, lip[:2]),
            _tails(patch, opposite[2:0:-1]),
            _fork(a, opposite[0], fork[1], fork[0], stop),
        ]
    )
    _signed(out.ravel().tolist(), JOINED)
    surface = patch * 2 + origin
    prior = np.reshape(payload, (-1, 3, 3)) * 2 + origin
    before = sh.union_all(sh.polygons(prior[:, :, ::2]))
    faces = sh.polygons(surface[:, :, ::2])
    region = sh.union_all(faces)
    # Only the window projection had truncated this part of the signed
    # outline. Check occupation at actual foot height all the way to the wall.
    limit = poly.intersection(sh.box(*poly.bounds[:2], wall, poly.bounds[3]))
    extra = limit.difference(gate).area / SCALE**2
    gain = (region.area - before.area) / SCALE**2
    n = _normal(out)
    if (
        gain != 0.0022075
        or not region.covers(before)
        or not poly.covers(region)
        or region.bounds[2] != wall
        or sh.area(faces).sum() != region.area
        or tape.p[sill, :, 1].min() - surface[:, :, 1].max() < SCALE
        or not n.any(axis=1).all()
        or n[:5, 1].min() <= 0
        or n[5:, 1].any()
    ):
        raise Unbound("changed Qilin west footprint")
    tape.clear(i, limit, surface[:, :, 1])
    probes = np.vstack([sample(tri) for tri in surface] + [surface.mean(1)])
    drift = float(np.max(abs(tape.check(probes) - probes[:, 1])) / SCALE)
    if not drift <= 0.085:
        raise Unbound("unsupported Qilin west apron")
    return payload, out, extra, gain, drift


def close(tape, sites, done):
    """After Tape.stitch, before binding panels or computing command stamps."""
    from ground_rims import opening, outline

    ids = [i for i, row in enumerate(sites) if row[0] == SITE]
    chunks = [i for i, row in enumerate(tape.rows) if row[:5] == OWNER]
    if len(ids) != 1 or len(chunks) != 1:
        raise Unbound("missing Qilin opening or owner")
    i, chunk = ids[0], chunks[0]
    row, frame = sites[i], tape.frames[chunk]
    _signed(row, MASK)
    if (
        frame[:5] != FRAME
        or frame[5] < FRAME[0]
        or frame[6]
        or done.get(SITE, {}).get("stamp") != row[1]
    ):
        raise Unbound("changed Qilin frame or opening")
    origin = np.array(frame[1:4]) * SCALE
    unit = round(frame[4] * SCALE)
    donors = []
    for face in LIPS:
        hits = np.flatnonzero((tape.chunk == chunk) & (tape.order == face))
        if len(hits) != 1:
            raise Unbound("missing Qilin donor")
        k = hits[0]
        xyz, remainder = np.divmod(tape.p[k] - origin, unit)
        if (
            remainder.any()
            or tape.parent[k] != face
            or tape.paint[k].tolist() != [153, 183, 97, 4] * 3
        ):
            raise Unbound("changed Qilin grass owner")
        donors.append(xyz)
    payload = tape.patches.get(chunk, {}).get(k)
    result = _seal(payload, donors)
    before = np.reshape(payload, (-1, 3, 3))
    old = before[_normal(before)[:, 1] > 0] * unit + origin
    top = result[_normal(result)[:, 1] > 0] * unit + origin
    prior = sh.union_all(sh.polygons(old[:, :, ::2]))
    faces = sh.polygons(top[:, :, ::2])
    region = sh.union_all(faces)
    gained = (region.area - prior.area) / SCALE**2
    # Original courses are exact. Only the decimal mask coordinates have
    # a micron of serialization uncertainty. Recheck all real occluders.
    if (
        gained != 0.001576
        or not region.covers(prior)
        or not outline(row).covers(region)
        or not opening(row).buffer(0.002).covers(region)
        or sh.area(faces).sum() != region.area
    ):
        raise Unbound("Qilin cut left its original aperture")
    tape.clear(i, region, top[:, :, 1])
    probes = np.vstack([sample(tri) for tri in top] + [top.mean(1)])
    drift = float(np.max(np.abs(tape.check(probes) - probes[:, 1])) / SCALE)
    if not drift <= 0.085:
        raise Unbound("unsupported Qilin cut")
    west, corner, extra, gain, diff = _corner(tape, i, outline(row), opening(row))
    entry = done[SITE]
    entry["faces"] += len(result) - len(before) + len(corner) - len(west) // 9
    entry["area"] += extra
    entry["missing"] += extra - gain - gained
    entry["drift"] = max(entry["drift"], drift, diff)
    payload[:] = result.ravel().tolist()
    west[:] = corner.ravel().tolist()
