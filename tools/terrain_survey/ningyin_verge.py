# SPDX-License-Identifier: GPL-3.0-only
"""Join the two lawns beside service way 858352688.0, west of Ningyin.

Runs after ordinary ground edges and before their binary packing. The
wall, landings, original grade, bridge and the adjacent street stay put.
Coordinates below are millimetres in the measured world frame.
"""

from hashlib import sha256

import numpy as np
import shapely as sh
from claims import reservations
from entrance_bake import Passage
from game_relief import packed
from grade_breaks import crossing_errors, internal_errors
from grade_surface import Grade
from ningyin_bed import fit_bed

PAGE, CHUNK, FIRST = "fcf5ce569cfe27bf", 12, 19476
# The lower strip is a separate course under the paving. It must not be
# lifted wholesale or turned into a second layer on the walking surface.
STRIP = (2453, 2479, 2480, 2481, 2499, 2500, 2501, 2508, 2511, 2528, 2529)
SOURCE = (
    11,
    22,
    120,
    121,
    122,
    123,
    336,
    337,
    *STRIP,
    2533,
    2543,
    2553,
    3751,
    3752,
    3753,
    3756,
    3757,
    3799,
)
RIM = "0c9f7ee4462402182817cdf425680b49d6467496f87bc7c773a8b57cb3359a37"
GRID = "244ec848296d6172ff2d492d89f03ccfce8392e4f3d1963a811b56a0fbbc4145"
FAN = "6280f6eedc0aec16747e1b994043cb2d741fd3cbd5a1011f3141bfb75bbdb1a7"
EDGES = "6463a5e2e25c210f5bf11c12a5104036b8acf048b3d0738caf667bcc4ce90a8f"
RESULT = "63000c7dc674d28b8d79f4466f446b541b7b55897fff14bbcd4e0cebad623b19"
DETAIL = "32b924b78663932d"
# Signed L0 and L1 paving faces at the east walk. The L1 patches are
# complementary to the L0 top, so dropping either exposes the ground plane.
WALK = ((PAGE, CHUNK, FIRST, 363), (DETAIL, 47, 13605, 15), (DETAIL, 49, 13944, 6))
# The second break lies inside the *same* 0.5 mm course. Its overhang is
# only 2.5 mm, enough to expose a thin stripe of the distant background.
# Original local coordinates on 47, also used to sign the sealed rim.
STEP = {
    11: [[-6000, -1927, 10000], [-4400, -2276, 16400], [-6800, -1600, 3600]],
    4: [[-6800, -1600, 3600], [-5600, -1943, 10000], [-5000, -1961, 9800]],
    5: [[-5600, -1943, 10000], [-4400, -2276, 16400], [-5000, -1961, 9800]],
}
LIPS = "b9264a69f8c13bf1c6f693504caa5375fbcf485ce1c742613a1cb388dd837b35"
SLAB = "68324b94b3ce7a1c4a392832a9a2396c23d201563772bcaec56b920bdfcb0776"
FINE_EDGES = {
    47: "0683e133ac3d479feff4dc8572e13a44c9ec832a9f4c25dd362f6b9bd3bcb8fb",
    49: "c3f8e0e3dfc41b9e0ead903e2f897568250e7478b970354261e067ccd67a3e51",
}


def signature(v):
    return sha256(np.asarray(v, dtype="<i4").tobytes()).hexdigest()


def rounded(p):
    return np.rint(p).astype(np.int64)


def at_x(a, b, x):
    return rounded(a + (b - a) * ((x - a[0]) / (b[0] - a[0])))


def at_z(a, b, z):
    return rounded(a + (b - a) * ((z - a[2]) / (b[2] - a[2])))


def west(v):
    """Cut the grass against both original stones. The old long chord
    ran under the adjacent lawn and left the visible strip unsupported.
    The two cuts on 337 match the 1 mm lattice of the lower course.
    """
    _, lip, start = v[3756]
    _, north, bend = v[336]
    _, end, inner = v[337]
    old, corner, _ = v[3751]
    foot, knot, _ = v[2543]
    _, tie, _ = v[2553]
    # Lower outer chain a → c → d → e → f → g → h and the high return j.
    a, b, c = v[2453]
    _, d, _ = v[2479]
    _, _, e = v[2480]
    _, _, f = v[2499]
    _, _, g = v[2501]
    _, _, h = v[2508]
    _, j, _ = v[2528]

    left = at_x(bend, end, a[0])
    bottom = at_z(a, b, left[2])
    axis = end - bend
    alpha, beta = np.linalg.solve(
        np.stack([axis[::2], (h - g)[::2]], axis=1), (h - bend)[::2]
    )
    right = rounded(bend + alpha * axis)
    if not np.array_equal(right[::2], rounded(h + beta * (g - h))[::2]):
        raise ValueError("unpaired Ningyin paving intersection")
    # Return to the original line at the very next integral XZ point.
    # Split the remaining straight edge once for paired pick ordinals.
    n = np.gcd.reduce(abs(axis[::2]))
    resume = bend + rounded(axis * (np.ceil(alpha * n) / n))
    mid = (resume + end) // 2
    side = (left + bottom) // 2
    curb = at_z(left, foot, b[2])
    edit = {
        337: [
            [bend, left, inner],
            [left, right, inner],
            [right, resume, inner],
            [resume, mid, inner],
            [mid, end, inner],
        ],
        3756: [[start, bend, lip], [start, corner, bend], [bend, lip, north]],
        3757: [
            [corner, tie, knot],
            [corner, knot, foot],
            [corner, foot, curb],
            [corner, curb, left],
            [corner, left, bend],
        ],
    }
    # The two sheets already have a vertex at this XZ. The upper one
    # matches the survey. Reuse its exact height for the three neighbours.
    for i in (3751, 3752, 3753):
        q = v[i].copy()
        q[np.all(q == old, axis=1)] = tie
        edit[i] = [q]
    # Keep the original outer boundary of the quarter-metre strip. Six
    # lower triangles remain under the stone. The returns are vertical.
    edit.update(
        {
            2453: [[a, bottom, c]],
            2479: [[c, bottom, e]],
            2481: [[c, e, d]],
            2500: [[bottom, right, e], [left, side, right], [side, bottom, right]],
            2501: [[right, f, e]],
            2511: [[right, g, f]],
            2480: [[left, curb, right]],
            2499: [[curb, foot, j]],
            2508: [[curb, j, h]],
            2528: [[curb, h, right]],
            2529: [[right, h, g]],
        }
    )
    return edit


def east(v, grade):
    """Follow the short stations, not a new slope across the 13 m chord."""
    a, b, c = v[120]
    _, d, _ = v[121]
    _, e, _ = v[122]
    _, end, _ = v[123]
    start, lip, raw = v[3799]
    # The existing signed corner move of -4 mm on 3799 is applied later.
    # Its addressed edge 2 -> 0 has to survive in the original slot.
    if not np.array_equal(raw - [0, 4, 0], a):
        raise ValueError("changed Ningyin grass weld")
    b = b.copy()
    axis = start + (lip - start) * ((c[2] - start[2]) / (lip[2] - start[2]))
    mid = rounded((axis + (b + d) * 0.5) / 2)
    # Use the same 5 mm bedding as neighbouring draped turf.
    b[1], mid[1] = rounded(grade(np.array([b, mid]) / 1000) * 1000) - 5
    return {
        120: [[a, b, c]],
        121: [[b, d, c]],
        3799: [
            [start, b, raw],
            [start, mid, b],
            [mid, d, b],
            [mid, e, d],
            [mid, lip, e],
            [start, lip, mid],
            [e, lip, end],
        ],
    }


def projection(groups):
    triangles = np.concatenate(list(groups.values()))
    panels = sh.polygons(triangles[:, :, ::2])
    area = sh.area(panels)
    cover = sh.union_all(panels[area > 0])
    return cover, area.sum() - cover.area


def peak(groups, ids, grade):
    # Check all extrema, including the 0.5 m road subdivisions.
    def height(points):
        return grade(points / 4) * 4

    p = np.concatenate([groups[i] for i in ids]) / 250
    return 250 * max(
        abs(height(p) - p[:, :, 1]).max(),
        crossing_errors(p, height).max(),
        internal_errors(p, height).max(),
    )


def verify(source, edits, grade):
    fitted = {i: p.copy() for i, p in edits.items()}
    fitted[3799][0, 2, 1] -= 4
    p = np.concatenate(list(fitted.values()))
    normal = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    if np.any(normal[:, 1] < 0) or not normal.any(axis=1).all():
        raise ValueError("folded Ningyin bank")
    before = {i: q[None] for i, q in source.items()}
    old, double = projection(before)
    new, overlap = projection({**before, **fitted})
    added = sorted(a for a in sh.area(sh.get_parts(new - old)) if a > 0.001)
    if (
        len(added) != 2
        or not np.allclose(added, [935000 / 3, 480000], atol=0.001, rtol=0)
        or (old - new).area > 0.001
        or overlap > double - 266000
    ):
        raise ValueError("different Ningyin footprints")
    west_mm = peak(fitted, (337, 3751, 3756, 3757, 2480, 2499, 2508, 2528), grade)
    east_mm = peak(fitted, (120, 121, 3799), grade)
    if not (west_mm < 21 and east_mm < 37):
        raise ValueError("distant Ningyin verge")
    return {
        "sealed": round(float(sum(added)) / 1e6, 9),
        "westMm": round(float(west_mm), 4),
        "eastMm": round(float(east_mm), 4),
        "overlapRemoved": round(float(double - overlap) / 1e6, 9),
    }


def assemble(v, grade):
    if signature([v[i] for i in SOURCE]) != RIM:
        raise ValueError("changed Ningyin bank source")
    edits = {i: np.asarray(t) for i, t in (west(v) | east(v, grade)).items()}
    if (
        sha256(packed([[i, p.tolist()] for i, p in sorted(edits.items())])).hexdigest()
        != RESULT
    ):
        raise ValueError("changed Ningyin bank panels")
    return edits, verify(v, edits, grade)


def returns(top, north, south, drop):
    """Match both half-mm stones to the unsplit millimetre slab.

    The coarse and fine edges coincide in plan. Only their shared midpoint
    differs in Y. Two vertical returns meet there, facing the lower walk.
    """
    _, end, start = top
    low = north[2]
    high = (start + end) // 2
    if not (
        np.array_equal(north[1:], [start, low])
        and np.array_equal(south[:2], [low, end])
        and np.array_equal(start + end, 2 * high)
        and np.array_equal(high - low, [0, drop, 0])
    ):
        raise ValueError("unmatched Ningyin stone rims")
    return np.array([[start, high, low], [high, end, low]])


def stone(top, north, south):
    points = np.vstack(([top], returns(top, north, south, 34)))
    if np.any(points % 2):
        raise ValueError("inexact Ningyin stone return")
    return points // 2


def walk_row(site, spec, colors):
    fine = {(DETAIL, i) for i in FINE_EDGES}
    edges = [r for r in spec["groundEdges"] if tuple(r[:2]) in fine]
    if (
        len(edges) != 2
        or {r[1]: sha256(packed(r)).hexdigest() for r in edges} != FINE_EDGES
        or any(tuple(r[:2]) in fine for r in spec["fans"])
        or any((r["page"], r["chunk"]) in fine for r in spec["entries"]["blocks"])
    ):
        raise ValueError("occupied Ningyin stone rims")
    faces = []
    for address in WALK:
        index, at = site.face(address)
        level = int(address[0] == DETAIL)
        frame = site.frames[index]
        if (
            site.blocks[index][2] != level
            or frame[4] != 0.001 / (1 + level)
            or frame[6]
            or not np.all(colors[at] == [181, 173, 153, 0])
        ):
            raise ValueError("changed Ningyin stone source")
        faces.append(rounded(site.faces[at]["p"].astype(float) * 2000))
    if signature(faces) != LIPS:
        raise ValueError("changed Ningyin stone endpoints")
    for face, expected in STEP.items():
        index, at = site.face((DETAIL, 47, 13605, face))
        if not np.array_equal(
            site.local(index, site.faces[at]["p"]), expected
        ) or not np.all(colors[at] == [181, 173, 153, 0]):
            raise ValueError("changed Ningyin fine stone")
    t = stone(*faces)
    q = site.local(site.index[PAGE, CHUNK], t / 1000)
    row = [363, q[0].ravel().tolist(), q.ravel().tolist()]
    if sha256(packed(row)).hexdigest() != SLAB:
        raise ValueError("changed Ningyin stone panel")
    return row


def step_rim():
    # The previous course has 326 parents and 12 other signed edge returns.
    # Attach both small sides to 11, keeping the existing deck untouched.
    top, north, south = (np.array(STEP[f]) for f in (11, 4, 5))
    sides = returns(top, np.roll(north, 1, axis=0), south, 5).ravel().tolist()
    stamp = 11
    for value in [*top.ravel().tolist(), 181, 173, 153, 0, *sides]:
        stamp = (stamp * 31 + value) & 0xFFFFFFFF
    return [DETAIL, 47, 13605, 326, 350, 500, [[11, 11, stamp, sides]]]


def retain(spec, edits, courses, report):
    """Before sealing rims, retain both fine blocks only with the signed return."""
    claimed = [
        r
        for f in spec.get("fans", [])
        if f[:2] == [PAGE, CHUNK]
        for r in f[7]
        if r[0] == 363
    ]
    if not claimed:
        return
    owners = {(page, i, face) for page, i, _, face in WALK}
    if (
        len(claimed) != 1
        or sha256(packed(claimed[0])).hexdigest() != SLAB
        or any((r[0], r[1], p[1]) in owners for r in edits for p in r[6])
    ):
        raise ValueError("unbound Ningyin stone course")
    current = dict(courses)
    if len(current) != len(courses):
        raise ValueError("duplicate Ningyin ground course")
    step = step_rim()
    active = [r for r in edits if r[:2] == step[:2]]
    if active and active != [step]:
        raise ValueError("occupied Ningyin fine course")
    if not active:
        edits.append(step)
        report["blocks"] = len(edits)
        report["parents"] = sum(len(r[6]) for r in edits)
        report["faces"] = sum(len(p[3]) // 9 for r in edits for p in r[6])
    current[DETAIL] = sorted(set(current.get(DETAIL, ())) | set(FINE_EDGES))
    courses[:] = [[key, ids] for key, ids in sorted(current.items())]
    report["detail"] = sum(len(r[1]) for r in courses)
    report["stamp"] = sha256(packed([edits, courses])).hexdigest()


def fit(mesh, spec):
    key = [PAGE, CHUNK]
    fans = [v for v in spec["fans"] if v[:2] == key]
    edges = [v for v in spec["groundEdges"] if v[:2] == key]
    region = sh.box(-661, -363.3, -649.8, -346.4)
    if (
        len(fans) != 1
        or len(edges) != 1
        or sha256(packed(fans[0])).hexdigest() != FAN
        or sha256(packed(edges[0])).hexdigest() != EDGES
        or any([r["page"], r["chunk"]] == key for r in spec["entries"]["blocks"])
        or any(
            PAGE in r["pages"]
            or DETAIL in r["pages"]
            or region.intersects(sh.box(*r["bounds"]))
            for r in reservations()
        )
    ):
        raise ValueError("occupied Ningyin bank")

    site = Passage(mesh)
    k = site.index[PAGE, CHUNK]
    if site.blocks[k][2:5] != [0, FIRST, 4551] or site.frames[k] != [
        4551,
        -656,
        9,
        -359,
        0.001,
        4553,
        False,
    ]:
        raise ValueError("changed Ningyin bank frame")
    colors = np.memmap(
        site.capture / "corners.bin",
        dtype="u1",
        mode="r",
        shape=(len(site.faces), 3, 4),
    )
    source = {}
    for i in SOURCE:
        _, at = site.face((PAGE, CHUNK, FIRST, i))
        ink = [181, 173, 153, 0] if i in (336, 337) else [153, 183, 97, 4]
        if site.faces[at]["ink"].tolist() != ink or not np.all(colors[at] == ink):
            raise ValueError("changed Ningyin bank material")
        source[i] = rounded(site.faces[at]["p"].astype(float) * 1000)
    frame = site.meta["frame"]
    grade = Grade(mesh, frame, site.grid.reshape(frame["rows"], frame["cols"]))
    x, z = np.meshgrid(np.arange(-1323, -1298), np.arange(-728, -691))
    if signature(rounded(grade(np.stack([x, x * 0, z], axis=-1) / 2) * 10000)) != GRID:
        raise ValueError("changed Ningyin bank support")
    edits, report = assemble(source, grade)
    rows = [
        [
            i,
            site.local(k, source[i] / 1000).ravel().tolist(),
            site.local(k, t / 1000).ravel().tolist(),
        ]
        for i, t in sorted(edits.items())
    ]
    rows.append(walk_row(site, spec, colors))
    extra = sum(len(r[2]) // 9 - 1 for r in rows)
    if extra != 20 or any(len(r[2]) % 18 != 9 for r in rows):
        raise ValueError("unpaired Ningyin bank")
    # Append without renumbering a prior child or any original WSP ordinal.
    bed = fit_bed(site, k, colors, grade, edges[0], spec, edits)
    fans[0][7].extend(rows)
    fans[0][5] += extra
    edges[0][4] += extra
    return dict(
        page=PAGE,
        chunk=CHUNK,
        parents=len(rows),
        extra=extra,
        stoneMm=17,
        bed=bed,
        **report,
    )
