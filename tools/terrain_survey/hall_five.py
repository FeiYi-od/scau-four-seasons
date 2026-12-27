# SPDX-License-Identifier: GPL-3.0-only
"""Five: recover the R24 path cutoff and align the four published stairways.

Source plan: src/campus/landmarks/landmarks.py::five and ::steps.
The west relay uses the extents and stone rhythm of src/campus/underfoot24.py.
The datum is the current assembly's 614119155 threshold less 1.20 m.
"""

import itertools
import math

import numpy as np
from grade_surface import Grade
from historic_steps import Scene, strip
from paving_courses import joints

FRAME = ("e9b5a9f1b576b82d", 10, 3547)
PATH = ("f349b1fac3bb2edf", 8, 2820)
OX, OZ = -913.69472, 20.42507
C = math.cos(math.radians(4.150648))
S = math.sin(math.radians(4.150648))
BASE = 2.370
TOE = -11.389 - 2.82 - 0.022


def local(x, z):
    return (x - OX) * S + (z - OZ) * C, (x - OX) * C - (z - OZ) * S


def point(a, b, y):
    return np.array([OX + a * S + b * C, y, OZ + a * C - b * S])


def court_bed(site):
    """Feather a surveyed dip/crest into the toe. Keep everything outside
    the short runout, including the road, paths, floor and door unchanged."""
    f = site.meta["frame"]
    cols = f["cols"]
    h = site.grid.astype(int).reshape(-1, cols)
    k = np.arange(h.size).reshape(h.shape)
    xz = np.array([[-937, -3], [-911, 46]])
    (i, j), (r, t) = ((xz - [f["x"], f["z"]]) / f["cell"]).astype(int)
    keys = k[j : t + 1, i : r + 1].ravel()
    u, v = local(f["x"] + (keys % cols) * f["cell"], f["z"] + (keys // cols) * f["cell"])
    # Below the upper deck there is no reason to raise the historical
    # foundation. Only cut back the crest that used to cross the quartz.
    y = h.ravel()[keys] * 0.01
    lateral = np.clip((21.35 - abs(u)) / 2.5, 0, 1)
    fall = np.clip((v + 17.4) / 2.6, 0, 1) * np.clip((-v - 3.0) / 3.0, 0, 1)
    at_toe = np.clip(1.0 - np.maximum(0, abs(v + 14.0) - 0.9) / 2.25, 0, 1)
    target = np.minimum(y, BASE - 0.03)
    target += ((BASE - 0.03) - target) * at_toe
    # The last original paving row is fixed. Its cut is sloped across Z.
    x = f["x"] + (keys % cols) * f["cell"]
    in_path = (x <= -930) & (u > -4.8) & (u < 6.25)
    blend = np.where(in_path, 0.0, lateral * fall)
    revised = np.rint((y + blend * (target - y)) * 100).astype(int)
    coarse = [
        [int(k), int(old), int(new)]
        for k, old, new in zip(keys, h.ravel()[keys], revised, strict=True)
        if old != new
    ]
    h.ravel()[keys] = revised
    # The old motor approximated three risers with raised terrain nodes.
    # Read the actual surrounding paving under all three flights. A residual
    # high corner on the south side used to stand 8 cm over the first tread.
    blocks = [
        (FRAME[0], 13),
        (FRAME[0], 16),
        (FRAME[0], 19),
        ("645cd4cf10077d6d", 18),
        ("5ffa82621921b0f3", 1),
    ]
    skin = np.concatenate([site.faces[site.rows(site.index[b])] for b in blocks])
    # Use the actual stair footprints, never a fixed court-wide offset.
    nodes = []
    for z in range(-28, 71, 2):
        for x in range(-922, -889, 2):
            a, b = local(x, z)
            if (abs(a) < 4.22 and 18.29 < b < 20.982) or (44.77 < abs(a) < 48.022 and abs(b) < 1.965):
                nodes.append((x, z))
    rests = Scene.project(skin, nodes, (174, 170, 153, 0))
    for (x, z), level in zip(nodes, rests, strict=True):
        k = (x - f["x"] + (z - f["z"]) * cols) // f["cell"]
        prior = int(h.ravel()[k])
        cm = round(level * 100)
        if abs(prior - cm) > 41:
            raise ValueError(f"Five: paving changed under wing at {x},{z}")
        if prior - cm > 2:
            coarse.append([k, prior, cm])
            h.ravel()[k] = cm
    return coarse, Grade(site.capture, f, h)


def lawn(site, grade):
    """Move all copies of the same turf knot together, at its final grid
    sample. No rectangular cut in the grass or extra ground under the stairs."""
    block = site.index[FRAME[:2]]
    rows = site.rows(block)
    soil = site.faces[rows]
    used = np.flatnonzero(np.isin(soil["ink"][:, 3], [4, 7, 8]))
    p = soil["p"][used].astype(float)
    u, v = local(p[:, :, 0], p[:, :, 2])
    # Original shards are already assigned to this one material island.
    # Stay inside its verified interior and leave the outer boundary fixed.
    active = (abs(u) < 20.95) & (v < -3.5) & (v > -17.16)
    y = grade(p) - 0.005
    if np.any(active & (abs(y - p[:, :, 1]) > 0.76)):
        raise ValueError("Five: check for another floor or a new bank")
    changes = []
    target = p.copy()
    target[:, :, 1] = np.where(active, y, p[:, :, 1])
    for k in np.flatnonzero(active.any(1)):
        pos = rows.start + used[k]
        old, _ = site.sample(block, pos)
        new = site.local(block, target[k]).ravel().tolist()
        if new != old:
            changes.append([*FRAME, int(site.ids[pos]), old, new])
    return changes


def panels(site):
    """The source has boxes assembled upright, but some received an old
    corner elevation before export. Re-pair vertical edges by the source
    plan, also visiting their tiny end caps in other render bands."""
    bounds = []
    for i, (key, chunk, band, frag, count, _) in enumerate(site.blocks):
        _, x, y, z, q, *_ = site.frames[i]
        if (
            abs(OX - x) > q * 32768 + 27
            or abs(OZ - z) > q * 32768 + 50
            or abs(BASE - y) > q * 32768 + 2
            or band > 2
            or q > 0.002
        ):
            continue
        span = site.rows(i)
        p = site.faces[span]["p"]
        near = (
            (p[:, :, 0].min(1) > -931)
            & (p[:, :, 0].max(1) < -891)
            & (p[:, :, 2].min(1) > -29)
            & (p[:, :, 2].max(1) < 70)
        )
        near &= (p[:, :, 1].max(1) < 3.72) & (p[:, :, 1].min(1) > 2.07)
        bounds.extend((i, span.start + j) for j in np.flatnonzero(near))
    indices = np.array([idx for _, idx in bounds])
    faces = site.faces[indices]
    p = faces["p"].astype(float)
    a, b = local(p[:, :, 0], p[:, :, 2])
    considered = set()
    out = []

    slots = np.array([i for i, _ in bounds])
    addresses = slots == site.index[FRAME[:2]]

    # Adjacent boxes have coincident buried sides. At 1 cm precision a
    # coordinate alone cannot distinguish the nosing from the plinth.
    def slab(width, centre, length, lo, hi, rgb, start, n=8, bearing=False):
        sides = (abs(abs(a) - width * 0.5) < 0.009) & (abs(abs(b - centre) - length * 0.5) < 0.009)
        primary = addresses & (faces["face"] >= start) & (faces["face"] < start + n)
        across = np.ptp(b, axis=1) > length * 0.5
        # The lowest side risers are in a finer page than the treads.
        # Neighbouring risers have the same XZ but end 150 mm higher.
        thin = n == 4 and (rgb == white or (abs(p[:, :, 1].max(1) - (BASE + hi)) < 0.07))
        adjacent = ~addresses & (across | thin)
        take = np.flatnonzero((primary | adjacent) & sides.all(1) & np.all(faces["ink"] == [*rgb, 0], axis=1))
        if primary[take].sum() != n:
            raise ValueError(
                f"Five: mismatched WSP stair course at {start}, expected {n}, got {primary[take].sum()}"
            )
        if len(take) < 8:
            raise ValueError(f"Five: missing {width} x {length} stone at {centre}")
        align(take, 0, centre, lo, hi, bearing)

    def align(take, axis, centre, lo, hi, bearing=False):
        groups = (a[take] > axis).astype(int) * 2 + (b[take] > centre)
        old_y = p[take, :, 1]
        lift = np.zeros_like(old_y)
        for corner in range(4):
            mask = groups == corner
            at = old_y[mask]
            if (
                not at.size
                or np.ptp(at) < min(0.008, (hi - lo) * 0.6)
                or (hi - lo < 0.01 and np.ptp(at) > 0.006)
                or abs(at.min() - lo - BASE) > 0.12
                or abs(at.max() - hi - BASE) > 0.12
            ):
                raise ValueError(f"Five: incompatible step elevation {centre}/{corner}")
            # Solid cores must reach the outside bed even where it dips
            # below the nominal plinth. Do not extrude the thin stone caps.
            bottom = -0.30 if bearing else lo
            lift[mask] = np.where(at > (at.max() + at.min()) * 0.5, hi, bottom) + BASE
        for j, k in enumerate(take):
            i, idx = bounds[k]
            if idx in considered:
                raise ValueError(
                    f"Five: stair group intersects another course {axis, centre, site.blocks[i], int(site.ids[idx]), p[k]}"
                )
            considered.add(idx)
            old, _ = site.sample(i, idx)
            new = p[k].copy()
            new[:, 1] = lift[j]
            q = site.local(i, new).ravel().tolist()
            if q != old:
                page, chunk, _, fragment, *_ = site.blocks[i]
                out.append([page, chunk, fragment, int(site.ids[idx]), old, q])

    # R24 seats 21 narrow grey dividers 4 mm proud of the west deck.
    # The old corner drape left one end submerged up to 102 mm and
    # exposed the other. The thin returns stream separately at band 2.
    for j in range(-10, 11):
        axis = j * 1.68
        ends = (abs(abs(a - axis) - 0.0095) < 0.0015) & (abs(abs(b + 10.217) - 1.138) < 0.0015)
        strip_faces = np.flatnonzero(ends.all(1) & np.all(faces["ink"] == [141, 139, 128, 0], axis=1))
        if len(strip_faces) != 12:
            raise ValueError(f"Five: missing joint returns at {j}")
        align(strip_faces, axis, -10.217, 0.481, 0.485)

    rock, white, sand = [168, 156, 139], [224, 216, 200], [217, 182, 134]
    slab(19.8, -3.891, 4.85, -0.223, 1.063, rock, 496, 12)
    slab(20, -3.891, 5.04, 1.058, 1.20, white, 628)
    slab(36.72, -6.391, 9.87, -0.13, 0.416, rock, 508, 12)
    slab(36.85, -6.391, 9.99, 0.414, 0.481, white, 636, 12)
    for width, back, depth, count, low, high, ink in (
        (36.82, -11.389, 2.82, 6, 0.0, 0.481, white),
        (13.46, -6.410, 3.044, 7, 0.481, 1.20, sand),
    ):
        run = depth / count
        for j in range(count):
            top = low + (high - low) * (1 - j / count)
            mid = back - (j + 0.5) * run
            slab(
                width, mid, run, 0.012, top - 0.048, rock, (576 if not low else 520) + 8 * j, bearing=not low
            )
            slab(
                width + 0.014,
                mid - 0.011,
                run + 0.022,
                top - 0.048,
                top,
                ink,
                (648 if not low else 1017) + 8 * j,
            )
    # The side wings use four coarse faces per cap; the other eight
    # are streamed as detail. Reconstruct them in the entrance's axes.
    u, v = a, b
    for key, chunk, a, b, width, start, depth, body, cap, span in (
        ("645cd4cf10077d6d", 18, v, u, 3.93, -44.77, 3.23, 470, 532, 4),
        ("e9b5a9f1b576b82d", 19, v, -u, 3.93, -44.77, 3.23, 120, 182, 4),
        ("5ffa82621921b0f3", 1, u, -v, 8.44, -18.29, 2.67, 230, 296, 8),
    ):
        addresses = slots == site.index[key, chunk]
        run = depth / 8
        for j in range(8):
            mid = start - (j + 0.5) * run
            top = 1.20 - 0.15 * j
            size = 4 if span == 4 and j >= 6 else 8
            first = body + 8 * j - (4 if span == 4 and j == 7 else 0)
            slab(width, mid, run, 0.012, top - 0.048, rock, first, size, bearing=True)
            slab(width + 0.014, mid - 0.011, run + 0.022, top - 0.048, top, white, cap + span * j, span)
    return out


def link(site, edge):
    """Trim the R24 bay to the rotated, actually mounted toe. Share the
    measured last row. Never lay a sheet over the treads or the old tiles."""
    block, _ = site.face([*PATH, 2270])
    v = site.faces[site.rows(block)]["p"].reshape(-1, 3).astype(float)
    rim = v[(abs(v[:, 0] + 930) < 0.0002) & (v[:, 1] > 2.25) & (v[:, 1] < 2.4)]
    z, y = np.unique(rim[:, [2, 1]], axis=0).T
    if len(z) != 26 or abs(z[0] - 18.33) > 0.001 or abs(z[-1] - 26.64) > 0.001:
        raise ValueError("Five: remeasure the last original paving row")
    y = np.array([edge[round(v * 2000)] for v in z])
    apron = []
    # Use cuts of the original .614 m module. The last course tapers.
    stone = ([164, 155, 138, 0], [156, 142, 126, 0], [151, 143, 130, 0])
    joint = [107, 99, 88, 0]

    def vertex(u, v):
        # Exact edge in the .001 m WSP frame. The outer lip of the first
        # cap overhangs its stone body by .022 m.
        end = OX + (TOE + (v - OZ) * S) / C + 0.022
        t = min(1.0, u / (end + 930))
        h = np.interp(v, z, y)
        return np.array([-930 + (end + 930) * t, h + (BASE - h) * t, v])

    rows = [0.0, 0.607, 0.614, 1.221, 1.228, 1.835, 1.842, 4.0]
    for j, (zl, zh) in enumerate(itertools.pairwise(z)):
        for i, (a, b) in enumerate(itertools.pairwise(rows)):
            start = [vertex(a, zl), vertex(a, zh)]
            end = [vertex(b, zl), vertex(b, zh)]
            if min(end[0][0] - start[0][0], end[1][0] - start[1][0]) < 0.002:
                raise ValueError("Five: short paving module")
            ink = joint if j % 2 or i % 2 else stone[(i * 7 + j * 3 + j // 4) % 11 % 3]
            strip(apron, end, start, ink)
    for v in [z[0], z[-1]]:
        rail = [vertex(u, v) for u in rows]
        drop = [p - [0, 0.2, 0] for p in rail]
        strip(apron, rail if v == z[-1] else drop, drop if v == z[-1] else rail, stone[2])
    return apron


def profiles(grade, path):
    top = BASE + 1.2
    deck = BASE + 0.481
    out = []

    # Use the tread centres, joined by a continuous capsule track. Each
    # runout meets the existing bed. No vertical box in front of a flight.
    def flight(direction, u, start, run, count, h0, h1, dest, lead):
        def row(v, y):
            if direction == "west":
                return [point(a, v, y) for a in u]
            if direction == "rear":
                return [point(a, -v, y) for a in u]
            return [point(v if direction == "north" else -v, a, y) for a in u]

        fore = row(start - lead, 0.0)
        start_grade = grade(np.array(fore)) - 0.01 if lead else [h0] * len(fore)
        for p, y in zip(fore, start_grade, strict=True):
            p[1] = y
        if direction == "west" and start == TOE:
            # Match the exact centimetre runout to the same control line
            # as the last course. The path joins obliquely; the two side
            # ends of the flight must still join the lawn.
            seam = []
            for a, p in zip(u, fore, strict=True):
                if a in approach:
                    p[1] = max(p[1] + 0.02, BASE - 0.01)
                    seam.append(p)
            strip(out, [approach[a] for a in u if a in approach], seam)
        rows = [fore]
        for i in range(count):
            v = start + run * (i + 0.5) / count
            rows.append(row(v, h0 + (h1 - h0) * (i + 1) / count))
        rows.append(row(dest, h1))
        for a, b in itertools.pairwise(rows):
            strip(out, a, b)

    # Divide the lower terrace into independent side landings and one
    # central channel. No hidden walkable floor inside the upper steps.
    mid = 6.738
    last = {(round(p[2], 2), round(p[1], 2)) for tri in path for p in tri if p[0] == -930}
    if len(last) != 14:
        raise ValueError("Five: missing last row")
    approach = {(z - OZ + (TOE - 0.46) * S) / C: [-930.0, y, z] for z, y in sorted(last)}
    edges = [-18.41, -15, -12, -9, -mid, *approach, mid, 9, 12, 15, 18.41]
    flight("west", edges, TOE, 2.842, 6, BASE, deck, -9.48, 0.46)
    for u in ([-18.41, -10, -mid], [mid, 10, 18.41]):
        strip(out, [point(a, -9.48, deck) for a in u], [point(a, -6.41, deck) for a in u])
    for u in ([-18.41, -10], [10, 18.41]):
        strip(out, [point(a, -6.41, deck) for a in u], [point(a, -1.66, deck) for a in u])
    flight("west", [-mid, mid], -9.478, 3.068, 7, deck, top, -6.41, 0.0)
    strip(
        out,
        [point(a, -6.41, top) for a in [-10, -mid, mid, 10]],
        [point(a, -1.69, top) for a in [-10, -mid, mid, 10]],
    )
    flight("rear", [-4.2, 0.0, 4.2], -20.98, 2.69, 8, BASE, top, -18.14, 0.56)
    for side in ["north", "south"]:
        flight(side, [-1.96, 0.0, 1.96], -48.022, 3.252, 8, BASE, top, -44.76, 0.58)
    return out


def west_lane(site, grade, lawn_edits):
    from stone_course import obsolete_sides, refit

    # The 34 x 13 courtyard in settle.py pre-dates the current road. Verify
    # the surveyed kerb edge against all three segments, with their original
    # face addresses, before trimming the 9 complete columns on the street.
    kerb = np.array(
        [[-951.9, 0.314, 16.3], [-951.6, 0.327, 19.7], [-951.3, 0.337, 23.1], [-950.9, 0.357, 27.8]]
    )
    for k, face in enumerate([407, 406, 387]):
        i, n = site.face([*FRAME, face])
        t = site.faces[n]
        if (
            not np.all(t["ink"] == [181, 173, 153, 0])
            or np.max(np.min(np.max(abs(kerb[k : k + 2, None] - t["p"]), axis=2), axis=1)) > 0.0001
        ):
            raise ValueError("Five: remeasure the footway at the road")
    raw = site.faces[site.rows(i)]
    p = raw["p"].astype(float)
    for *_, face, old, new in lawn_edits:
        j = site.face([*FRAME, face], derived=True)[1] - site.start[i]
        _, x, y, z, q, *_ = site.frames[i]
        p[j] = np.array(new).reshape(3, 3) * q + [x, y, z]
    normal = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1]
    cover = (
        (p[:, :, 0].min(1) < -929.999)
        & (p[:, :, 0].max(1) > -952)
        & (p[:, :, 2].max(1) > 18.33)
        & (p[:, :, 2].min(1) < 26.64)
        & (normal > 0.00001)
    )
    soil = p[cover & np.all(raw["ink"] == [153, 183, 97, 4], axis=1)]
    if len(soil) != 49:
        raise ValueError("Five: changed soil at the crossing")
    blocks = [(PATH[0], 1, 35), PATH, ("00fa537ba6cd76c8", 6, 41), ("00fa537ba6cd76c8", 7, 75)]
    palette = [0xA49B8A00, 0x978F8200, 0x9C8E7E00, 0x72675A00]
    batches, tops, project, edge = refit(site, blocks, palette, 13, 34, 25, kerb, soil, grade)
    walls = obsolete_sides(site, "surface.wall-life.-30.0", batches, 334)
    fill = joints(site, blocks[:2], palette, 13, 34, 18, [107, 99, 88, 0], project)
    if len(fill) != 900:
        raise ValueError("Five: incomplete grout at the recut course")
    return tops, edge, fill, (walls, batches)


def west_court(site):
    coarse, grade = court_bed(site)
    turf = lawn(site, grade)
    tops, edge, fill, course = west_lane(site, grade, turf)
    # R24 cedars and palms were embedded in the treads. Keep the full tree
    # records, leave neighbouring crowns alone and return them to the lawn.
    trees = []
    for tree, before in [
        (662, [-92670, 228, 700]),
        (15988, [-92600, 238, 3900]),
        (15989, [-92800, 239, 300]),
    ]:
        a, b = local(before[0] * 0.01, before[2] * 0.01)
        if not (-14.3 < b < -11.4 and abs(a) < 18.46):
            raise ValueError("tree no longer intersects the quartz")
        x, _, z = point(a, -15.98 if tree != 662 else -15.41, 0)
        trees.append([tree, before, [round(x * 100), round(z * 100)]])
    return {
        "host": "campus.plot.614119155",
        "source": "src/campus/landmarks/landmarks.py#five",
        "anchor": [*FRAME, 694],
        "triangles": profiles(grade, tops) + tops,
        "apron": link(site, edge),
        "joints": fill,
        "course": course,
        "coarse": coarse,
        "terrain": panels(site) + turf,
        "trees": trees,
    }
