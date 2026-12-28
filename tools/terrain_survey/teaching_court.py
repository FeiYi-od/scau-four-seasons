# SPDX-License-Identifier: GPL-3.0-only
"""R74.3 East Court as mounted, retaining the two ten-riser flights on
each side, the central planted bank and the north/south roadway.

The survey locks the entire east court to the laboratory at 205381523
(terrain743/place.py). The 2.86 m total fall is the model's design value,
not a survey mark. Restore it only on the matching WSP paving and treads.
"""

import numpy as np

import court_coping
import taishan_apron
from historic_steps import strip
from grade_surface import Grade
from lecture_steps import east_court_edge

PAGE = "595642edea0d8482"
ANCHOR = [PAGE, 3, 1862, 234]
HOST = "campus.plot.205381523"
SOURCE = "src/campus/terrain743/terrace743.py#bed_under"
TURF = [153, 183, 97, 4]
CONCRETE = [116, 119, 112, 0]
TOP = 2.024
LOW = -.836
NORTH = 550.16
SOUTH = 622.84
WEST = 797.776
EAST = 806.58
BANDS = [(NORTH, 572.28, 21), (603.88, SOUTH, 18)]
FINISH = ["ecf1334e96941ead", "13cbf0019aaa2b2e"]
WING = [(783.84, 621.342), (787., 622.972), (790.16, 624.604),
        (790.908, 624.99), (793.32, 626.466)]


def slab(site, faces, bounds, height, ink=CONCRETE, *, underside=False, end=None):
    """Both triangles must still form the measured horizontal slab."""
    x0, z0, x1, z1 = bounds
    corners = np.array([[x0, height, z0], [x0, height, z1], [x1, height, z0],
                        [x1, height, z1 if end is None else end]])
    seen = []
    for chunk, fragment, ordinal in faces:
        _, at = site.face([PAGE, chunk, fragment, ordinal])
        face = site.faces[at]
        p = face["p"].astype(float)
        distances = np.max(abs(p[:, None]-corners), axis=2)
        normal = np.cross(p[1]-p[0], p[2]-p[0])
        if (not np.all(face["ink"] == ink) or np.max(distances.min(axis=1)) > .0021
                or (normal[1] >= 0 if underside else normal[1] <= 0)):
            raise ValueError("changed east court slab")
        seen.extend(distances.argmin(axis=1))
    if np.bincount(seen).tolist() not in ([2, 1, 1, 2], [1, 2, 2, 1]):
        raise ValueError("incomplete east court slab")


def court_survey(site):
    slab(site, [(3, 1862, 234), (18, 31104, 894)], [EAST, NORTH, 822.98, SOUTH], -.850)
    slab(site, [(4, 2361, 1049), (7, 8505, 4556)], [793.32, 547, WEST, SOUTH], 2.01)
    slab(site, [(4, 2361, 4027), (4, 2361, 4028)], [WEST, 547, 806.43, NORTH], 2.01)
    slab(site, [(7, 8505, 4558), (7, 8505, 4644)], [WEST, 572.28, 798.08, 603.88], 2.01)
    # Both high verges have solid, closed foundations down to -1.216 m.
    # In particular the north verge is not an underpass at the old grade.
    slab(site, [(3, 1862, 170), (3, 1862, 171)], [WEST, 547, 806.43, NORTH], -1.214, underside=True)
    slab(site, [(6, 8113, 170), (6, 8113, 175)], [WEST, 572.28, 798.08, 603.88], -1.216,
         underside=True)
    for i, (a, b) in enumerate([(4626, 4627), (1034, 4633), (1038, 4637), (1042, 4643)]):
        x, z = WING[i]
        x1, z1 = WING[i+1]
        slab(site, [(7, 8505, a), (7, 8505, b)], [x, 605.994, x1, z], 2.01, end=z1)
    # The fourth stone from the east carries both feet of the original
    # timber bench. The high court mesh ends at 783.84. Its neighbour must
    # still be present for TS-004's coarse approach to take the next row.
    slab(site, [(4, 2361, 3989), (7, 8505, 3989)],
         [780.68, 547, 783.84, 606], TOP, [170, 167, 160, 0])
    for i, left in enumerate([783.84, 787., 790.16]):
        slab(site, [(4, 2361, 4011+i), (7, 8505, 4011+i)],
             [left, 547, left+3.16, 606], TOP, [156, 151, 142, 0])
    # Identify the *actual* cut stone, including the narrow gaps between
    # slabs, before inferring any support from the source dimensions.
    palette = [[168, 169, 166, 0], [162, 166, 167, 0], [174, 173, 169, 0]]
    finish = []
    for i, b in enumerate(site.blocks):
        if b[0] not in FINISH:
            continue
        faces = site.faces[site.rows(i)]
        pick = np.any([np.all(faces["ink"] == col, axis=1) for col in palette], axis=0)
        finish.extend(faces["p"][pick])
    p = np.array(finish, dtype=float)
    centre = p.mean(axis=1)
    for (start, end, n), (chunk, frag, face) in zip(
            BANDS, [(4, 2361, 4068), (7, 8505, 4684)], strict=True):
        slab(site, [(chunk, frag, face), (chunk, frag, face+1)],
             [801.474, start, 803.142, end], .574)
        for j, x in enumerate([797.924, *np.arange(9)*.38+798.256,
                                *np.arange(9)*.38+803.356]):
            y = TOP - .143*(j if j <= 9 else j+1)
            pick = ((abs(centre[:, 0]-x) < .13) & (centre[:, 2] >= start) &
                    (centre[:, 2] <= end) & (abs(centre[:, 1]-y) < .003))
            q = p[pick]
            if (len(q) != 2*n or abs(q[:, :, 1]-y).max() > .002 or
                    abs(q[:, :, 2].min()-start-.073) > .003 or
                    abs(end-q[:, :, 2].max()-.073) > .003 or
                    abs((q[:, :, 0].min()+q[:, :, 0].max())*.5-x) > .002):
                raise ValueError(f"changed east court tread at {x}, {start} ({len(q)})")


def terraces():
    """Horizontal top of the actual finish at each authored level. The
    clipped polygon tests use the concrete below the dry joints as well."""
    yield 783.84, 547., WEST, 621.34, 2.01
    yield 787., 621.34, WEST, SOUTH, 2.01
    yield WEST, 547., 806.43, NORTH, 2.01
    yield WEST, 572.28, 798.08, 603.88, 2.01
    for a, b, _ in BANDS:
        yield WEST, a, 798.06, b, 2.01
        for k in range(9):
            x = 798.06 + k*.38
            yield x, a, x+.38, b, TOP-.143*(k+1)-.020
            x = 803.16 + k*.38
            yield x, a, x+.38, b, TOP-.143*(k+11)-.020
        yield 801.48, a, 803.16, b, .574
    yield EAST, NORTH, 822.98, SOUTH, -.850


def support(site):
    mesh = []

    def section(x, y, a, b, n=1):
        return np.column_stack((np.full(n+1, x), np.full(n+1, y), np.linspace(a, b, n+1)))

    def flat(x1, x2, z1, z2, y=TOP):
        n = max(1, round((z2-z1)/9))
        strip(mesh, section(x1, y, z1, z2, n), section(x2, y, z1, z2, n))

    # Follow the angled southern wing. End at the real steps of the east
    # lecture hall, not in the rooms behind the portico.
    # The 96-sided solid TS-004 plinth occupies part of the older paving.
    # Exclude only its interior; the outer arcade remains at court level.
    edge = east_court_edge(site)
    if edge[0, 0] != 783.84 or not 547. < edge[0, 2] < edge[-1, 2] < 606.:
        raise ValueError("changed east court boundary")
    flat(783.84, WEST, 547., edge[0, 2])
    edge[:, 1] = TOP
    outer = edge.copy()
    outer[:, 0] = WEST
    strip(mesh, edge, outer)
    flat(783.84, WEST, edge[-1, 2], 606.)
    for (x1, a), (x2, b) in zip(WING[:-1], WING[1:], strict=True):
        strip(mesh, section(x1, TOP, 606., a, 2), section(x2, TOP, 606., b, 2))
    flat(793.32, WEST, 606., SOUTH)
    flat(WEST, 806.43, 547., NORTH)
    flat(WEST, 798.08, 572.28, 603.88)
    for a, b, _ in BANDS:
        # Land on stone centres, leaving a full-width flat rest platform.
        stations = [(WEST, TOP), (797.924, TOP)]
        stations.extend((798.256+.38*k, TOP-.143*(k+1)) for k in range(9))
        stations.extend([(801.65, TOP-1.43), (802.995, TOP-1.43)])
        stations.extend((803.356+.38*k, TOP-.143*(k+11)) for k in range(9))
        stations.append((806.76, LOW))
        rows = [section(x, h, a, b, 3) for x, h in stations]
        for left, right in zip(rows[:-1], rows[1:], strict=True):
            strip(mesh, left, right)
    flat(EAST, 806.76, 572.28, 603.88, LOW)
    # Keep the diagonals within each streamed 32 m tile. Splitting a
    # diagonal across two colliders lets a tyre sweep see one triangle
    # while the hub's downward ray picks the other. R78 retains the NE lip.
    for a, b in [(NORTH, 551.35), (551.35, 576.), (576., 608.), (608., SOUTH)]:
        flat(806.76, 814., a, b, LOW)
        flat(814., 821.48, a, b, LOW)
        if a >= 551.35:
            flat(821.48, 822.98, a, b, LOW)
    return mesh


def limits(p, plates):
    """Clip a triangle to each tread in plan. Since the difference of
    the two planes is affine, its extrema occur at the clipped corners.
    Return those corners as weights on the three original WSP nodes."""
    xz = p[:, ::2]
    for x0, z0, x1, z1, y in plates:
        corners = np.eye(3)
        for axis, sign, edge in [(0, 1, x0), (0, -1, x1), (1, 1, z0), (1, -1, z1)]:
            d = (corners @ xz[:, axis]-edge)*sign
            if np.all(d < 0):
                break
            if np.all(d >= 0):
                continue
            new = []
            for i, row in enumerate(corners):
                if (d[i-1] < 0) != (d[i] < 0):
                    ratio = d[i-1]/(d[i-1]-d[i])
                    new.append(corners[i-1]+ratio*(row-corners[i-1]))
                if d[i] >= 0:
                    new.append(row)
            corners = np.asarray(new)
        else:
            for w in corners:
                yield w, y


# The exterior fans use a different pitch and diagonal from the 2 m
# foot grid.  Tie the first outside ring back to the stone at z=622.84
# and the unmodified bank at z=630.  Each (source, fit) pair is in mm.
# A 1 mm copy of a 2 mm corner can round to a different *height* bin,
# so identify this ring by shared XZ and check every copy independently.
LAWN = {
    (800.4, 623.2): (990, 798),
    (803.3, 619.6): (-380, -400),
    (803.3, 625.): (798, 278),
    (806.2, 621.3): (128, -1140),
    (806.2, 624.): (214, -832),
    (806.2, 626.7): (519, 130),
    (809.1, 623.1): (-734, -922),
    (814.8, 621.2): (-770, -1010),
    (815.2, 628.5): (-1242, -1060),
    # At the north end put the cut under the concrete, not under the
    # exposed line of the planter. The latter meets the original low lip.
    (806.2, 552.3): (-826, -1780),
    (809., 549.2): (148, -866),
}


def tie_lawn(p, y, plates):
    changed = np.zeros(len(p), dtype=bool)
    for (x, z), (source, target) in LAWN.items():
        joint = (abs(p[:, :, 0]-x) < .0001) & (abs(p[:, :, 2]-z) < .0001)
        if not joint.any() or np.any(abs(p[:, :, 1][joint]*1000-source) > 1.1):
            raise ValueError(f"changed East Court bank at {x}, {z}")
        changed |= joint.any(axis=1)
        y[joint] = target / 1000
    for k in np.flatnonzero(changed):
        for w, top in limits(p[k], plates):
            if w @ y[k] > top-.008:
                raise ValueError(f"exposed East Court foundation at {w @ p[k]}")
    return changed


def soil(site):
    """Retain all original triangles, including the bank between flights.
    Remove intrusions into real paving. Between the two flights the actual
    high and low verges (798.00, 1.994) and (806.58, -.866) define a 1:3
    grass slope. Carry the plane under the buried edge until the next WSP
    vertex, otherwise the alternating diagonals leave visible saw teeth.
    Shared vertices change together, even across WSP fragments."""
    ids, owner = [], []
    for i, b in enumerate(site.blocks):
        if b[0] != PAGE:
            continue
        rows = site.rows(i)
        v = site.faces[rows]
        grass = np.flatnonzero(np.all(v["ink"] == TURF, axis=1))
        ids.extend(grass+rows.start)
        owner.extend([i]*len(grass))
    p = site.faces[ids]["p"].astype(float)
    # Use a shared 2 mm lattice for the coarser court and its neighbours.
    xyz, inverse = np.unique(np.rint(p.reshape(-1, 3)*500).astype(int), axis=0, return_inverse=True)
    ix = inverse.reshape(-1, 3)
    x, before, z = xyz.T/500
    h = before.copy()
    bank = (x >= 797.9) & (x <= 809.3) & (z > 572.28) & (z < 603.88)
    # The two outer rows share vertices with stone-bearing WSP faces.
    # Include only the common fans within 1.2 m of a foundation edge.
    shared = np.zeros_like(bank)
    shared[ix[bank[ix].any(axis=1)]] = True
    border = shared & (x >= 797.9) & (x <= 806.5) & (z >= 571.1) & (z <= 605.)
    touched = bank | border
    h[touched] = np.minimum(before[touched]+.59, 1.994-np.maximum(0., x[touched]-798.)/3)
    mobility = np.ones_like(x)
    # The original exposed, planted strip has priority over the invisible
    # sub-base inside the lower concrete slab. Preserve off-site corners.
    mobility[bank] = .12
    mobility[(x > 806.58) & (z > NORTH) & (z < SOUTH)] = 5
    mobility[(x < 798.) | (z < 549.) | (z > 624.)] = .15
    mobility[(x < 780.) | (x > 815.9) | (z < 545.) | (z > 627.)] = 0
    lower = np.maximum(before-2.31, -2.05)
    plates = np.asarray(list(terraces()))
    for r, triangle in enumerate(p):
        lo, hi = triangle.min(axis=0), triangle.max(axis=0)
        take = ((plates[:, 0] <= hi[0]) & (plates[:, 1] <= hi[2]) &
                (plates[:, 2] >= lo[0]) & (plates[:, 3] >= lo[2]) & (plates[:, 4] < h[ix[r]].max()+.02))
        q = ix[r]
        for w, y in limits(triangle, plates[take]):
            # Monotone projections onto successive clearance constraints.
            # Already verified inequalities cannot be invalidated later.
            for _ in range(4):
                over = w @ h[q]-y+.016
                if over < .000001:
                    break
                move = w*mobility[q]*(h[q] > lower[q]+.00001)
                if move @ w < 1.e-8:
                    raise ValueError(f"east court soil crosses a protected edge at {w @ triangle}")
                h[q] = np.maximum(lower[q], h[q]-move*(over/(w @ move)))
    moved = abs(h-before) > .0001
    y = np.where(moved[ix], h[ix], p[:, :, 1])
    tied = tie_lawn(p, y, plates)
    edits = []
    for k in np.flatnonzero(np.any(moved[ix], axis=1) | tied):
        slot, pos = owner[k], ids[k]
        page, chunk, _, frag, *_ = site.blocks[slot]
        old, _ = site.sample(slot, pos)
        v = p[k].copy()
        v[:, 1] = y[k]
        new = site.local(slot, v).ravel().tolist()
        if new != old:
            edits.append([page, chunk, frag, int(site.ids[pos]), old, new])
    return edits


def street_skin(site):
    """R74.3 platform(): retain the through street as a buried sub-base.
    The southern asphalt and both levels of its verge protruded by up to
    61 mm. Match the original knots on both sides of fragment boundaries.
    North and south ends still meet their own road, not a new overlay."""
    asphalt = [121, 123, 119, 5]
    verge = [181, 173, 153, 0]
    # Millimetres over the actual metre plan. Keep the original road/verge crossfall.
    seam = {
        (816., 548.): (-912, -878), (817.7, 550.5): (-846, -864),
        (820.6, 548.): (-980, -894), (820.3, 551.): (-896, -858),
        (816., 553.1): (-950, -864), (817.1, 553.1): (-950, -860),
        (819.4, 553.1): (-950, -860),
        (816.2, 617.5): (-798, -880), (816.8, 617.5): (-804, -880),
        (818.1, 617.5): (-808, -880), (819., 618.5): (-778, -880),
        (816.2, 622.): (-816, -858), (818.7, 622.): (-816, -858),
        (820.9, 620.5): (-934, -864), (820.6, 624.): (-912, -866),
        (816.3, 626.5): (-1063, -972), (816.9, 626.5): (-904, -948),
        (818.1, 626.5): (-1003, -948), (819.4, 626.5): (-1005, -948),
        (820.3, 627.5): (-1061, -1018),
    }
    # The finer verge is a separate course all the way to the asphalt
    # edge. Share its top with the coarse verge, not the former roadbed.
    # (coarse original, fine original, fitted), millimetres. The same
    # knots occur on both sides of a tile and at two quantisation scales.
    shoulder = {
        (815.2, 622.7): (-852, -985, -866), (815.6, 622.): (-872, -1047, -872),
        (816., 622.): (-824, -1044, -870), (816.2, 622.): (None, -1049, -858),
        (815.4, 625.2): (None, -1159, -910), (815.2, 628.5): (-1315, -1314, -1060),
        (815.6, 626.5): (-1059, -1247, -942), (815.7, 626.5): (None, -1248, -946),
        (815.9, 626.5): (-1062, -1250, -952), (816., 626.5): (None, -1240, -956),
        (816.1, 626.5): (None, -1241, -960), (816.2, 626.5): (None, -1242, -966),
        (816.3, 626.5): (None, -1232, -972),
    }
    required = {(x, z, band) for (x, z), row in shoulder.items()
                for band, y in enumerate(row[:2]) if y is not None}
    changes, found = [], set()
    for i, block in enumerate(site.blocks):
        page, chunk, _, frag, *_ = block
        if not ((page == PAGE and chunk in (3, 6, 9, 15, 18, 20)) or
                (page == FINISH[1] and chunk in (42, 44, 57, 61)) or (page == FINISH[0] and chunk == 59)):
            continue
        span = site.rows(i)
        faces = site.faces[span]
        for local in np.flatnonzero(np.all(faces["ink"] == asphalt, axis=1) |
                                    np.all(faces["ink"] == verge, axis=1)):
            pos = span.start + local
            old, ink = site.sample(i, pos)
            p = faces["p"][local].astype(float)
            for row in p:
                x, y, z = np.round(row, 3)
                if ink == asphalt and (x, z) in seam:
                    base, target = seam[x, z]
                    if abs(round(y*1000)-base) > 1:
                        raise ValueError("changed East Court street")
                    row[1] = target/1000
                    found.add((x, z))
                if ink == verge and (x, z) == (820.6, 548.) and round(y*1000) in (-952, -1049):
                    row[1] = y+.086
                if ink == verge and 815.2 <= x <= 816.2 and 617.5 <= z <= 622.7 and -.87 < y < -.77:
                    row[1] = -.87
                if ink == verge and (x, z) in shoulder:
                    band = int(page == FINISH[1])
                    base = shoulder[x, z][band]
                    if base is None or abs(round(y*1000)-base) > 1:
                        raise ValueError(f"changed East Court verge at {x}, {z}")
                    required.discard((x, z, band))
                    row[1] = shoulder[x, z][2]/1000
            new = site.local(i, p).ravel().tolist()
            if old != new:
                changes.append([page, chunk, frag, int(site.ids[pos]), old, new])
    if found != set(seam) or required:
        raise ValueError("missing East Court street")
    return changes


# Rejoin the two-metre grade on the same three outside rows. Do not
# continue the under-slab bench into the garden. The first row has very
# little crossfall: this keeps the approach parallel to the parapet.
SOUTH_BED = {
    (802, 624): (86, 47), (804, 624): (58, -13), (806, 624): (25, -81),
    (808, 624): (-8, -79), (810, 624): (-37, -85), (812, 624): (-68, -81),
    (802, 626): (111, 89), (804, 626): (82, 27), (806, 626): (46, -13),
    (808, 626): (9, -8), (810, 626): (-35, -38),
    (804, 628): (109, 89), (806, 628): (75, 60), (808, 628): (34, 25),
}


def street_bed(site):
    # Coarse support must stay inside the solid old concrete. The outer
    # north and south retaining faces back the cuts on the two end rows.
    # Only the crossing under the plaza covers Taishan Road.
    f = site.meta["frame"]
    rows = []
    # Start and finish the straight at the actual stone lip. The three
    # street columns retain the longitudinal fall to both outer roads.
    # The two kerb walls end at -0.84 m. Rounding the original -0.836 m
    # lip down exposes the wall on the approach side of each joint. Keep
    # the lead node on the first whole centimetre clearing the lip, and
    # interpolate to the existing ramp. At z=550.16 / 622.84 this places
    # the contact 4.4 / 1.8 mm from the measured concrete, respectively.
    lip = int(np.ceil(100 * LOW))
    approaches = {546: -103, 550: lip, 552: -85, 622: lip, 624: -84,
                  626: -91, 628: -105, 630: -119}
    for z in range(546, 631, 2):
        for x in range(784, 821, 2):
            j = (z-f["z"])//f["cell"]
            i = (x-f["x"])//f["cell"]
            k = int(j*f["cols"]+i)
            old = int(site.grid[k])
            # Banyan 3077 is centred on this one east-west edge inside
            # the raised paving. Fill to its concrete bed, retaining the
            # original two-dimensional trunk address.
            if z == 556 and x in (788, 790):
                if old != (158 if x == 788 else 144):
                    raise ValueError("changed banyan foundation")
                rows.append([k, old, 201])
                continue
            if (x, z) in SOUTH_BED:
                prior, top = SOUTH_BED[x, z]
                if old != prior:
                    raise ValueError("changed East Court south bank")
                rows.append([k, old, top])
                continue
            if 816 <= x <= 820 and z in approaches:
                top = approaches[z]
                if old != top:
                    rows.append([k, old, top])
                continue
            if z < 548 or z > 624:
                continue
            if x >= 814:
                if not 550 <= z <= 622:
                    continue
                top = -87 if z >= 620 else -85
            elif x >= 806:
                if z < 550:
                    continue
                # A diagonal starts one row before the exposed bank.
                top = -91
                if x == 808 and 572 <= z <= 602:
                    top = -134
                if x == 806 and 574 <= z <= 602:
                    top = -67
            elif x >= 798 and z >= 550:
                index = (x-798)//2
                if 574 <= z <= 602:
                    top = [199, 133, 66, -1][index]
                else:
                    top = [173, 94, 34, -18][index]
            else:
                if z == 624:
                    continue
                top = 199
            if old > top:
                rows.append([k, old, top])
    return rows


def kerb_returns(site):
    """The two long joins converge at the fitted knots. Keep the other
    ends exactly on the existing paver, grass and asphalt. At the finer
    stone end round the vertical return half a millimetre into its bed."""
    anchor = [PAGE, 9, 16248, 30]
    verge = [181, 173, 153, 0]
    records = [
        (anchor, verge, [815.2, -1.315, 628.5], [815.3, -1.298, 634.2]),
        ([PAGE, 9, 16248, 2], TURF, [815.2, -1.242, 628.5], [815.3, -1.278, 634.2]),
        ([FINISH[1], 61, 55678, 15], verge, [816.3, -1.2325, 626.5], [816.3, -1.3285, 631.]),
        ([PAGE, 20, 32987, 170], [121, 123, 119, 5], [816.3, -1.063, 626.5], [816.3, -1.312, 631.]),
    ]
    ends = []
    for addr, ink, a, b in records:
        i, j = site.face(addr)
        tri = site.local(i, site.faces[j]["p"])
        corners = site.local(i, [a, b])
        if not np.all(site.faces[j]["ink"] == ink) or not (tri[:, None] == corners).all(2).any(0).all():
            raise ValueError(f"changed east court kerb at {addr}")
        ends.append(b)
    ends[2][1] = float(np.floor(ends[2][1]*1000)/1000)
    return dict(apronAnchor=anchor, apron=[
        ([ends[0], ends[1], [815.2, -1.060, 628.5]], verge),
        ([ends[2], ends[3], [816.3, -.972, 626.5]], verge),
    ])


def exterior_banks(site, fans, lawn, coarse):
    """Keep every wing corner in place. Split only the stretched grass
    chords on both sides of each grade break. The paired cuts are exact
    WSP lattice points so neither side owns a T junction. In particular
    the southern corner beneath the adjacent plinth stays at 1.448 m."""
    f = site.meta["frame"]
    grid = site.grid.copy()
    for k, _, height in coarse:
        grid[k] = height
    grade = Grade(site.capture, f, grid.reshape(f["rows"], f["cols"]))
    plates = np.asarray(list(terraces()))

    def split(chunk, fragment, frame, corners, knots, rows, *, fitted=()):
        block = site.index[PAGE, chunk]
        if site.frames[block] != frame or any(row[:2] == [PAGE, chunk] for row in fans):
            raise ValueError("changed East Court grass frame")
        pins = np.array([[x, 0., z] for x, z in knots])
        pins[:, 1] = grade(pins) - .005
        points = np.vstack([corners, site.local(block, pins)])
        original = points.copy()
        for corner, y in fitted:
            points[corner, 1] = y
        edits, added = [], 0
        for ordinal, source, indices in rows:
            address = [PAGE, chunk, fragment, ordinal]
            _, face = site.face(address, derived=ordinal >= frame[0])
            old, ink = site.sample(block, face)
            # The two children of tree 3130's pre-existing earth fan
            # must still be children of 57. Never move its root vertex.
            parent = 57 if chunk == 3 and ordinal in (503, 504) else ordinal
            if site.faces[face]["face"] != parent or ink != TURF or old != original[source].ravel().tolist():
                raise ValueError(f"changed East Court turf at {address}")
            border = points[source]
            if old != border.ravel().tolist():
                # Carry over the signed under-slab cuts without rebinding
                # the original face or changing the protected low course.
                joint, = (r for r in lawn if r[:4] == address)
                if joint[4] != old or joint[5] != border.ravel().tolist():
                    raise ValueError("unbound north planter corner")
                lawn.remove(joint)
            patch = points[indices]
            if chunk == 3 and ordinal >= frame[0]:
                for tri in patch*frame[4] + frame[1:4]:
                    if any(w @ tri[:, 1] > y-.008 for w, y in limits(tri, plates)):
                        raise ValueError("grass over the north landing")
            area = np.cross(patch[:, 1]-patch[:, 0], patch[:, 2]-patch[:, 0])[:, 1]
            total = np.cross(border[1]-border[0], border[2]-border[0])[1]
            if np.any(area <= 0) or int(area.sum()) != total or len(patch) % 2 != 1:
                raise ValueError(f"open or folded East Court lawn at {address}")
            edits.append([ordinal, old, patch.ravel().tolist()])
            added += len(patch)-1
        fans.append([PAGE, chunk, fragment, frame[0], frame[5], added, [], edits])

    # North. Paired knots at the x+z=1360 grade break cross from
    # grass parent 55 into the existing tree fan. The low rim stays
    # below the brown planting bed and the two original returns remain.
    split(3, 1862, [499, 808, 0, 574, .002, 505, False],
          [[3250, -519, -13000], [1950, -359, -14500], [1200, -145, -13100],
           [500, 60, -13000], [500, 74, -12400], [2100, -431, -12600], [1900, -382, -11450]],
          [(812.04, 547.88), (810.81, 547.82), (810., 548.), (812., 548.),
           (810., 548.5), (811.75, 548.25), (809.24, 549.032),
           (809.33, 549.128), (810.1, 548.96), (810.76, 548.816), (811.2, 548.72),
           (809.352, 549.156), (810.04, 549.07), (810.6, 549.), (811., 548.95), (810.25, 549.64)],
          [(12, [0, 1, 2], [[0, 1, 7], [7, 1, 8], [8, 1, 2]]),
           (21, [0, 2, 3], [[0, 7, 10], [10, 7, 8], [10, 8, 9], [9, 8, 2], [9, 2, 3]]),
           (55, [0, 3, 4], [[0, 10, 12], [10, 9, 12], [9, 3, 12], [3, 11, 12], [3, 4, 13],
                            [3, 13, 11], [11, 13, 14], [13, 4, 14], [11, 14, 15], [11, 15, 12],
                            [15, 16, 12], [16, 17, 12], [17, 0, 12]]),
           (503, [0, 4, 5], [[14, 4, 18], [15, 14, 18], [15, 18, 19], [16, 15, 19], [16, 19, 20],
                             [17, 16, 20], [17, 20, 21], [0, 17, 21], [0, 21, 5]]),
           (504, [4, 6, 5], [[4, 6, 22], [6, 5, 22], [5, 21, 22], [21, 20, 22],
                             [20, 19, 22], [19, 18, 22], [18, 4, 22]])],
          fitted=[(4, -433), (6, -461)])
    # Upper north corner. Preserve the edge under the concrete wing.
    split(4, 2361, [4841, 783, 12, 560, .002, 4843, False],
          [[12400, -5648, -7600], [11600, -5283, -6150], [13700, -6145, -6100], [13000, -5940, -6000]],
          [(808.216, 547.748), (809.644, 547.782)],
          [(19, [0, 1, 2], [[0, 1, 4], [0, 4, 5], [0, 5, 2]]),
           (148, [2, 1, 3], [[2, 5, 3], [5, 4, 3], [4, 1, 3]])])
    # South. Two pairs of shared points tie the lawn to the grade
    # between the unmodified retaining face and the old kerb.
    split(10, 16348, [2088, 784, 15, 631, .001, 2088, False],
          [[25100, -13552, 2900], [28000, -15571, -800], [25100, -14878, -2500],
           [22200, -13495, 1100], [28000, -15529, 1900]],
          [(809.1, 632.5), (809.1, 630.), (810.202, 632.494), (811.304, 631.088)],
          [(10, [0, 1, 2], [[0, 7, 5], [5, 7, 8], [5, 8, 6], [6, 8, 1], [6, 1, 2]]),
           (13, [3, 0, 2], [[3, 0, 5], [3, 5, 6], [3, 6, 2]]),
           (15, [0, 4, 1], [[0, 4, 7], [7, 4, 8], [8, 4, 1]])])


def east_court(site, fans):
    court_survey(site)
    lawn, coarse = soil(site), street_bed(site)
    exterior_banks(site, fans, lawn, coarse)
    return dict(host=HOST, key="205381523", source=SOURCE, anchor=ANCHOR, fillCM=324,
                triangles=taishan_apron.fit(site, support(site)), terrain=lawn+street_skin(site), coarse=coarse,
                joints=court_coping.joints(site, FINISH),
                # Record the pre-drape root so insertions retain WSP source ordinals.
                trees=[[3077, [78900, 151, 55600], [78900, 55600]]], **kerb_returns(site))


def validate_ground(site, i, part, ink, new, shift):
    """Extra depth belongs to the original court turf alone."""
    page, chunk, _, fragment, *_ = site.blocks[i]
    _, ox, oy, oz, q, *_ = site.frames[i]
    p = np.asarray(new).reshape(3, 3)*q+[ox, oy, oz]
    x, y, z = p[shift < -.81].T
    up = p[shift > 0]
    design = 1.994 - np.maximum(0., up[:, 0]-798.)/3
    # Only two finer copies of the very same cut survive beyond the low
    # slab. Each shares exactly one deep corner with chunk 6, faces 39/40.
    shoulder = ((chunk, fragment) in {(9, 16248), (10, 16348)} and q == .001 and
                len(x) == 1 and np.allclose([x[0], y[0], z[0], shift.min()],
                                           [806.2, -.832, 624., -1.046], atol=.0001, rtol=0))
    if (part.get("host") != HOST or part.get("anchor") != ANCHOR or part.get("source") != SOURCE or
            page != PAGE or (not shoulder and (q != .002 or (chunk, fragment) not in
                                              {(3, 1862), (4, 2361), (6, 8113), (7, 8505)})) or
            ink != TURF or np.any(shift > .591) or not len(x) or shift.min() < -2.31 or
            np.any((up[:, 0] < 797.89) | (up[:, 0] > 806.51) | (up[:, 2] < 571.09) |
                   (up[:, 2] > 605.01) | (up[:, 1] > design+.002)) or
            np.any((x < 798.) | (x > 811.) | (z < 549.) | (z > 624.) | (y < -2.051) | (y > 1.3))):
        raise ValueError("unbound east court trim")


def validate_grid(site, k, old, new):
    f = site.meta["frame"]
    x = f["x"] + k % f["cols"] * f["cell"]
    z = f["z"] + k // f["cols"] * f["cell"]
    bank = 574 <= z <= 602
    caps = {800: 133 if bank else 94, 802: 66 if bank else 34, 804: -1 if bank else -18,
            806: -67 if bank else -91, 808: -134 if 572 <= z <= 602 else -91, 810: -91}
    if (x, z) in SOUTH_BED:
        caps[x] = SOUTH_BED[x, z][1]
    if (site.grid[k] != old or new != caps.get(x) or not 550 <= z <= 624 or
            not 80 < old-new <= 240 or (x < 802 and bank)):
        raise ValueError("unbound east court grade")
