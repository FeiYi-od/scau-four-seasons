# SPDX-License-Identifier: GPL-3.0-only
"""The north lawn and apron of Songshan residence 1 (plot 966503333).

Original WSP d7e4, chunk 10. The two grass strips end at different stations
on x=-203. An uncut 7 m chord leaves two holes where the stone turns east.
The authored grid already carries the player. Subdivide only the original
faces, preserving the stone palette, entrance buffer and tree positions.
"""

from copy import deepcopy
from hashlib import sha256
from types import SimpleNamespace

import numpy as np
import shapely as sh
from admin_bed import append_panels
from claims import reservations
from game_relief import ENGINE
from lawn_faces import SCALE, Lawn, audit, cover, measure, replace_sides
from scipy.spatial import Delaunay
from songshan_crest import install, place, profile
from songshan_lawn import cells
from street_clearance import constraints, lower
from survey import read

PAGE = "d7e487be30af80ea"
CHUNK = 10
KEY = PAGE, CHUNK
STONE = (293, 294, 295, 296, 298)
WEST = (
    876,
    894,
    957,
    961,
    962,
    1052,
    1055,
    1056,
    1102,
    1103,
    1105,
    1106,
    1123,
    1125,
    1270,
    1272,
)
EAST = (2749, 2754, 2801, 2802, 2803, 2804, 2808, 2809, 2810, 2815, 2816, 2817, 2823)
TURF = (70, 71, 81, 82, 83, 198, 216, 217, 236, *WEST, *EAST, 2751, 1271)


def knit(grass, stone, grade):
    # Millimetre stations on the vertical split at X=-203. Both original
    # subdivisions survive. The three intermediate divisions let both sides
    # use complete pairs of children without introducing a hanging vertex.
    cuts = [
        97000,
        97500,
        97600,
        97685,
        97705,
        97715,
        97935,
        97960,
        98000,
        98050,
        98135,
        98175,
        98385,
        98395,
        98435,
        98500,
        98750,
        98875,
        99000,
        99035,
    ]

    def sample(x, z, delta=-0.005):
        pt = np.array([x, 0, z], int)
        pt[1] = round((grade(pt[None] / SCALE)[0] + delta) * 1000) * 2
        return pt

    xx = -203000 * 2
    ledge = {z: sample(xx, z * 2) for z in cuts}
    ledge[97000] = grass[876][0, 0].copy()
    ledge[99035] = sample(xx, 198070, 0.002)

    def contour(row):
        out = []
        for a, b in zip(row, np.roll(row, -1, axis=0), strict=True):
            if a[0] != xx:
                out.append(a)
                continue
            z = int(a[2] // 2)
            out.append(ledge[z])
            if b[0] == xx:
                finish = int(b[2] // 2)
                step = 1 if z < finish else -1
                for k in range(cuts.index(z) + step, cuts.index(finish), step):
                    out.append(ledge[cuts[k]])
        return np.array(out)

    for i in (*WEST, *EAST):
        if i not in (1272, 2801, 2802, 2803, 2804, 2823):
            grass[i] = contour(grass[i][0])[None]
    pivot = sample(-400800, 195800)
    grass[236][0, 0] = pivot
    for pt in grass[2815].reshape(-1, 3):
        if pt[0] == pivot[0]:
            pt[1] = pivot[1]
    # 2823 was one 7 m chord. Its northern side missed the dogleg at
    # X=-200.4. Its southern edge crossed both 198 and 2804.
    d, c, a = grass[198][0]
    w, q = ledge[99000], ledge[99035]
    turn, base = ledge[98385], ledge[98395]
    grass[2823] = np.array([[ledge[98135], pivot, d, c, turn, ledge[98175]]])
    grass[2803] = np.array([[base, a, turn]])
    grass[2804] = np.array([[c, turn, a]])
    grass[2802] = contour(np.array([a, base, w]))[None]
    grass[2801] = np.array([[w, q, a]])
    link = np.array([-406250, 6278, 198124])
    # The last 62 mm of the shared bank meet panel 1271. Snap both
    # copies, then continue the original *buried* edge to z=99.125.
    # Splitting the neighbour avoids a 0.47 mm T-joint at this corner.
    v, corner, end = grass.pop(1271)[0]
    hidden = cells([v, corner, end, [-406250, 6274, 198180], link])
    grass[1270][0, 1] = link
    grass[1272] = np.array([[w, link, q]])
    foot = sample(-406600, 198200, 0.002)
    for row in stone.values():
        for pt in row[0]:
            if np.array_equal(pt[::2], foot[::2]):
                pt[1] = foot[1]
            if np.array_equal(pt[::2], a[::2]):
                pt[1] = a[1]
    lower = stone[295][0, 2]
    stone[295] = np.array([[a, q, link, sample(-406500, 198178, 0.003), foot, lower]])
    part = {**grass, **stone}
    rings = {i: row[0] for i, row in part.items()}

    def edges(ring):
        for start, end in zip(ring, np.roll(ring, -1, axis=0), strict=True):
            yield start, end, tuple(sorted((tuple(start), tuple(end))))

    links = {}
    for i, ring in rings.items():
        for start, end, key in edges(ring):
            links.setdefault(key, []).append(i)
    sections = {}
    for key, pair in links.items():
        (x, _, z), (u, _, v) = key
        if len(pair) == 1 and (pair[0] != 296 or x != -413800 or u != -406600):
            continue
        if u - x < 1250:
            continue
        low, high = x // 500 * 500 + 500, u
        cuts = np.arange(low, high, 500)
        cuts = cuts[(cuts >= x + 180) & (cuts <= u - 180)]
        if x == -406000 and u in (-399200, -399000) and 196700 <= z <= 198100:
            cuts = np.arange(-405500, -399100, 500)
            cuts = cuts[cuts <= -400000]
            cuts = np.r_[cuts, -399800]
        elif len(cuts) % 2:
            cuts = np.delete(cuts, -1 if u - cuts[-1] < cuts[0] - x else 0)
        if len(pair) == 1:
            cuts = x + np.rint((cuts - x) / 18).astype(int) * 18
        if len(cuts):
            sections[key] = np.array(
                [
                    sample(
                        k,
                        z + round((k - x) * (v - z) / (2 * (u - x))) * 2,
                        0.003 if set(pair) <= set(STONE) else -0.005,
                    )
                    for k in cuts
                ]
            )
    # Shared course along the original D to A line. The east 18 cm of
    # kerb finishes at the first station, the rest meets on the surface.
    bevel = np.array(
        [
            sample(-392000 - 18 * k, 195000 + 4 * k, 0.0)
            for k in (20, 60, 110, 165, 220, 270, 320, 370)
        ]
    )
    for i in (198, 294):
        k = 0 if i == 294 else 2
        row = rings[i]
        edge = tuple(sorted((tuple(row[k]), tuple(row[(k + 1) % 3]))))
        sections[edge] = bevel[::-1]
    cross = tuple(sorted((tuple(foot), tuple(lower))))
    sections[cross] = np.vstack(
        [
            sample(-406480, 198230, 0.005),
            sample(-406394, 198250, 0.005),
            sections[cross],
        ]
    )
    for key, pair in links.items():
        (x, _, z), (u, _, v) = key
        if len(pair) == 2 and x == u and abs(z - v) > 1600:
            ns = np.arange(min(z, v) // 1000 * 1000 + 1000, max(z, v), 1000)
            if len(ns) % 2:
                ns = np.r_[ns, min(z, v) + 340]
            ns = np.sort(ns)[:: 1 if z < v else -1]
            sections[key] = np.array(
                [sample(x, k, 0.002 if set(pair) <= set(STONE) else -0.005) for k in ns]
            )
    for i, ring in rings.items():
        path = []
        for start, end, key in edges(ring):
            path.append(start)
            if key in sections:
                path.extend(sections[key][:: 1 if tuple(start) == key[0] else -1])
        part[i] = top(np.array(path), grade, i, sample)
    link = part[294]
    for j, row in enumerate(link):
        for k in range(3):
            if np.array_equal(row[k], stone[294][0, 0]) and np.array_equal(
                row[(k + 1) % 3], bevel[0]
            ):
                link[[0, j]] = link[[j, 0]]
                link[0] = np.roll(link[0], -k, axis=0) if k else link[0]
    if not np.array_equal(link[0, 1], bevel[0]):
        raise ValueError("changed kerb")
    for key in grass:
        grass[key] = part[key]
    for key in stone:
        stone[key] = part[key]
    grass[1271] = hidden


def top(ring, grade, i, sample):
    polygon = sh.Polygon(ring[:, ::2])
    if not polygon.is_valid:
        raise ValueError(("shape", i, sh.is_valid_reason(polygon)))
    if i == 83:
        return cells(ring)
    x, z, u, v = polygon.bounds
    region = polygon.buffer(-80)
    y = 0.003 if i in STONE else -0.005
    extra = [
        sample(a, b, y)
        for a in range(int(x) // 1000 * 1000 + 1000, int(u), 1000)
        for b in range(int(z) // 1000 * 1000 + 1000, int(v), 1000)
        if sh.contains_xy(region, a, b)
    ]
    if i in (293, 295):
        extra.append(sample(-406500 if i == 293 else -406250, 198250, 0.004))
    if not extra:
        return cells(ring)
    pts = np.vstack([ring, *extra])
    rows = Delaunay(pts[:, ::2] - pts[0, ::2]).simplices[:, ::-1]
    centres = pts[rows].mean(1)
    rows = rows[sh.contains_xy(polygon, centres[:, 0], centres[:, 2])]
    coords = pts[rows]
    if sh.area(sh.polygons(coords[:, :, ::2])).sum() != polygon.area:
        raise ValueError(
            ("outside", i, sh.area(sh.polygons(coords[:, :, ::2])).sum(), polygon.area)
        )
    order = np.take_along_axis(
        rows, (rows.argmin(1)[:, None] + np.arange(3)) % 3, axis=1
    )
    return pts[sorted(order.tolist())]


def inspect(bank, grade, backing):
    # The last blade of 1271 continues under the stone. Its upper end
    # shares a literal edge with 1270. Check the overlap separately from
    # the abutting tops so that it cannot hide a new crack.
    def strip(rows):
        return {i: p for i, p in rows.items() if i != 1271}

    lawn = SimpleNamespace(
        old=strip(bank.old), panels=strip(bank.panels), step=bank.step, edges=bank.edges
    )
    result = audit([lawn], grade, [], 0.1372564189189, 0.402)
    hidden = bank.panels[1271]
    start = bank.panels[1270][0, :2]
    if not np.array_equal(hidden[0, [0, 2]], start) or not sh.union_all(
        cover({1271: hidden})
    ).equals(sh.Polygon(bank.old[1271][0, :, ::2])):
        raise ValueError("changed Songshan west tie")
    apron = {i: bank.panels[i] for i in STONE}
    under = np.vstack([hidden, *backing.values()])
    if (
        constraints(np.vstack(list(apron.values())) / SCALE, under / SCALE)[1].max()
        > 1e-8
    ):
        raise ValueError("grass above Songshan stone")
    # The northern chord is now graded jointly with the opposite lot.
    # Require the same tolerance here as over the rest of the lawn.
    for subset, limit, label in (
        ({i: bank.panels[i] for i in TURF}, 0.057, "turf"),
        (apron, 0.083, "stone"),
    ):
        actual = float(abs(measure(subset, grade)[1]).max())
        if actual > limit:
            raise ValueError("unseated Songshan " + label)
        result[label + "ErrorM"] = round(actual, 6)
    before = sh.union_all(cover({**bank.old, **backing}))
    after = sh.union_all(cover({**bank.panels, **backing}))
    if abs((after - before).area / SCALE**2 - 0.13722972973) > 1e-8:
        raise ValueError("changed Songshan tie area")
    result["openingM2"] = 0.13722972973
    result["buriedChildren"] = len(hidden)
    return result


def bed(site, spec, grade):
    bank = Lawn(
        site,
        spec,
        KEY,
        (
            14826,
            TURF,
            [],
            "09528edac70500f8f919fb5b199c7d04d29d9571707d331b1140e21dad4c577b",
        ),
    )
    if any(row[0] in STONE for row in bank.block[7]) or any(
        i // 8 in STONE for i in bank.block[6]
    ):
        raise ValueError("occupied Songshan stone")
    corners = np.memmap(site.capture / "corners.bin", mode="r", dtype="u1").reshape(
        -1, 12
    )
    samples = {}
    stone = {}
    for number in STONE:
        slot, row = site.face((PAGE, CHUNK, 14826, number))
        original, ink = site.sample(slot, row)
        if ink != [174, 170, 153, 0] or corners[row].tolist() != ink * 3:
            raise ValueError("changed Songshan apron palette")
        samples[number] = (ink * 3, original)
        stone[number] = bank.origin + bank.step * np.array(original).reshape(1, 3, 3)
    if (
        sha256(np.vstack(list(stone.values())).astype("<i4").tobytes()).hexdigest()
        != "7776109fbea8e1b32f54aeae6c82f52609f1311c1fc0c1a9eaa84d92a5e3abec"
    ):
        raise ValueError("changed Songshan apron")
    bank.old.update(stone)
    stone = deepcopy(stone)
    crest = place(site, spec, bank, grade)
    knit(bank.panels, stone, grade)
    rise = profile(site, crest, bank, grade)
    old = {
        tuple(corner[::2] // 2) for number in STONE for corner in bank.old[number][0]
    }
    under = []
    for i in (1235, 1236, 1243, 1244, 1248):
        _, k = site.face((PAGE, CHUNK, 14826, i))
        if site.faces[k]["ink"].tolist() != [153, 183, 97, 4]:
            raise ValueError("changed apron underlay")
        under.append(site.faces[k]["p"])
    under = np.rint(np.array(under).astype(float) * SCALE) / SCALE
    surface = np.vstack([stone[296], stone[298]]) / SCALE
    # Preserve at least 8 mm clearance above the five old buried
    # south-west triangles. Resolve against the actual intersection,
    # not just the new vertices, while holding the apron corners.
    flip = np.array([1, -1, 1])
    raised, info = lower(under * flip, surface * flip, old, -204.9)
    adjusted = raised * flip
    if info["peakMM"] > 32 or constraints(adjusted, under)[1].max() > -0.008:
        raise ValueError("buried forecourt exposed")
    stone[296], stone[298] = np.split(
        np.rint(adjusted * SCALE).astype(int), [len(stone[296])]
    )
    added = bank.finish(None)
    # The published children at 252, 2317, 2739, 2740, 2752 and 2757
    # keep their original order. Build the separate stone batch before
    # appending it so the panel sort never renumbers a former child.
    rows = []
    for number, deck in stone.items():
        patch, rem = np.divmod(deck - bank.origin, bank.step)
        if (
            rem.any()
            or abs(patch).max() >= 32768
            or len(patch) > 127
            or len(patch) % 2 != 1
        ):
            raise ValueError("bad Songshan stone cell")
        rows.append((number, *samples[number], patch.ravel().tolist()))
    batch = []
    signature = append_panels(site, batch, {bank.slot: rows})
    bank.block[7].extend(batch[0][7])
    extra = batch[0][5]
    bank.block[5] += extra
    bank.edges[4] += extra
    bank.panels.update(stone)
    replace_sides(
        site, bank.slot, bank.edges, bank.panels, {7: {882: ((68, 59), (68, 0))}}
    )
    backing = {}
    for i in (1268, 1269):
        _, k = site.face((PAGE, CHUNK, 14826, i))
        if site.faces[k]["ink"].tolist() != [153, 183, 97, 4]:
            raise ValueError("changed Songshan west lip")
        backing[i] = np.rint(site.faces[k]["p"].astype(float) * SCALE).astype(int)[None]
    result = inspect(bank, grade, backing)
    result.update(added=added + extra + rise["additional"], crest=rise)
    return bank, signature, result, crest


def fit_bed(site, spec, grade):
    bank, signature, report, crest = bed(site, spec, grade)
    if signature != read(ENGINE / "src/content/songshanBed.json"):
        raise ValueError("changed Songshan paving signature")
    window = sh.union_all(cover(bank.panels))
    for claim in reservations():
        if PAGE in claim["pages"] or sh.box(
            *(np.asarray(claim["bounds"]) * SCALE)
        ).intersects(window):
            raise ValueError("reserved Songshan lawn")
    bank.commit(spec)
    install(crest)
    return report
