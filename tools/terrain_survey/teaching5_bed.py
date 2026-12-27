# SPDX-License-Identifier: GPL-3.0-only
"""Runhua A. Reuse the south court and its fine sidewalk, including the planted stone blend."""

from collections import defaultdict

import numpy as np
import shapely as sh
from admin_bed import append_panels
from apron_grade import fit
from claims import reservations
from entrance_bake import Passage
from game_relief import ENGINE
from grade_surface import Grade
from stair_paving import contact_cells
from street_clearance import constraints
from survey import read

PLOT = "957193796"
EDGE = ("ea33fa1ba04080a2", 39)
B = ("b605f66b80d689f3", 8)
J = ("6a014eaeda065c35", 4)
PANELS = [
    (
        *B,
        9458,
        [
            *range(5),
            8,
            9,
            10,
            11,
            18,
            24,
            25,
            26,
            27,
            28,
            29,
            30,
            133,
            183,
            263,
            265,
            *range(134, 153),
            156,
            157,
            158,
            159,
            164,
            168,
            169,
            173,
            177,
            178,
            179,
            206,
            207,
            208,
            212,
            213,
            217,
            240,
            241,
            242,
            249,
            250,
            251,
            252,
        ],
    ),
    (
        B[0],
        15,
        30600,
        [0, 1, 2, 15, 16, 21, 22, 23, 24, 294, 302, 303, 304, 305, *range(308, 318), *range(337, 344)],
    ),
    (*J, 1231, [*range(14), 16, 17, 18, 20, 23, 26, 28, 30, 32, 37, 38, 43, 56, 62, *range(226, 237)]),
    (J[0], 9, 3175, [27, 52, 53, 54, 55, 456, 457]),
]


def portal():
    b = next(r for r in read(ENGINE / "content/campus/plots.json") if r["key"] == PLOT)
    return sh.union_all([sh.Polygon(r[0], r[1:]) for r in b["shape"]])


def footprint(geom, pt):
    d = sh.distance(sh.points(pt[:, ::2]), geom.boundary)
    inside = sh.contains_xy(geom, *pt[:, ::2].T)
    return np.where(inside, d, 0)


def xyz(s, bid, i):
    _, x, y, z, q, *_ = s.frames[bid]
    return np.array([x, y, z]) + s.local(bid, s.faces[i]["p"]) * q


def local(site):
    refs = {}
    p = {}
    for page, chunk, frag, faces in PANELS:
        for face in faces:
            i, k = site.face((page, chunk, frag, face))
            refs[k] = i
            p[k] = np.round(xyz(site, i, k), 3)
    return refs, p


def tie(site, ps):
    tr = {i: v.copy() for i, v in ps.items()}
    i, j = site.face((*EDGE, 16806, 4))
    outer = xyz(site, i, j)
    lip = outer[2]
    rise = xyz(site, i, site.face((*EDGE, 16806, 5))[1])[1]
    fixed = {}
    for table, nums in ((J, [63, 64]), (B, [24, 28, 29, 26, 18, 9])):
        for n in nums:
            h, k = site.face((*table, site.blocks[site.index[table]][3], n))
            for x, y, z in np.round(xyz(site, h, k), 3):
                if (x, z) in [
                    (689.7, -253.1),
                    (690.0, -252.4),
                    (715.1, -263.2),
                    (715.5, -259.9),
                    (714.7, -266.4),
                    (714.3, -269.7),
                    (719.1, -270.4),
                    (721.9, -260.2),
                ]:
                    fixed[x, z] = y
    for v in tr.values():
        for row in v:
            x, y, z = row
            if (x, z) == (688.7, -258.7):
                row[:] = [lip[0], np.floor(lip[1] * 1000) / 1000, lip[2]]
            elif (x, z) == (688.7, -261.7):
                row[1] = np.round(np.interp(z, [rise[2], lip[2]], [rise[1], lip[1]]), 3)
            elif (x, z) in fixed:
                row[1] = fixed[x, z]
    return tr, fixed


def falloff(p, geom):
    x, _, z = p.T
    r = footprint(geom, p)
    # The return at 722,-270 bends north. A straight cutoff lies across a
    # dip in the bed and used to leave the outer half of a plate airborne.
    turn = np.clip((x - 717) / 2, 0, 1) * 4
    mask = np.minimum.reduce([(725.2 - x) / 1.1, (z + 269.6 + turn) / 1.2, (1.7 - r) / 1.25])
    return np.clip(mask, 0, 1)


INDEX = ENGINE / "src/content/teaching5Bed.json"
COURT = sh.box(688.5, -268.2, 724.01, -252.18).union(sh.box(719.55, -272.4, 724.01, -267.5))


def drift(grade, parts, geo):
    """Maximum over the common vertices of the two triangulations in the exposed court."""
    deck = np.vstack([t.reshape(-1, 3, 3) for t in parts.values()])
    pos, delta, _ = constraints(contact_cells(grade, deck), deck)
    outside = ~sh.contains_xy(geo, *pos.T) & sh.intersects_xy(COURT, *pos.T)
    if not outside.any():
        raise ValueError("court not exposed")
    return float(abs(delta[outside]).max())


def bake(site):
    refs, ps = local(site)
    geo = portal()
    frame = site.meta["frame"]
    grade = Grade(site.capture, frame, site.grid.reshape(frame["rows"], frame["cols"]))
    tr, fixed = tie(site, ps)
    # The narrow tongue was drawn to Z -258.7 instead of the original
    # sidewalk elbow at -259.5. Only the 400 cm² opening changes in plan.
    before, after = [sh.union_all(sh.polygons(np.array(list(a.values()))[:, :, ::2])) for a in (ps, tr)]
    gap = sh.Polygon([(688.7, -259.5), (688.7, -258.7), (688.6, -255.6)])
    if before.union(gap).symmetric_difference(after).area > 1e-8 or before.intersection(gap).area > 1e-8:
        raise ValueError("changed Runhua sidewalk")
    patches = fit(tr, grade, fixed, lambda p: falloff(p, geo), COURT.difference(geo.buffer(-0.35)))
    error = drift(grade, patches, geo)
    if error > 0.0251:
        raise ValueError("Runhua court no longer follows support")
    return (
        refs,
        patches,
        {
            "plot": PLOT,
            "closed": round(gap.area, 6),
            "beforeM": round(drift(grade, ps, geo), 6),
            "afterM": round(error, 6),
        },
    )


def panels(site):
    reserved = {page for owner in reservations() for page in owner["pages"]}
    for page, chunk, *_ in PANELS:
        i = site.index[page, chunk]
        if page in reserved or site.frames[i][4] != 0.001 or site.frames[i][6]:
            raise ValueError("protected court")
    refs, patches, report = bake(site)
    corners = np.memmap(site.capture / "corners.bin", dtype="u1", mode="r", shape=(len(site.faces), 12))
    result = defaultdict(list)
    for k, i in refs.items():
        old, ink = site.sample(i, k)
        paint = corners[k].tolist()
        if (
            ink[:3] not in ([174, 170, 153], [153, 183, 97])
            or paint[:4] != ink
            or any(paint[t : t + 3] != ink[:3] for t in (4, 8))
        ):
            raise ValueError("unexpected court finish")
        patch = site.local(i, patches[k]).ravel().tolist()
        if old != patch:
            result[i].append((int(site.ids[k]), paint, old, patch))
    report["parents"] = sum(map(len, result.values()))
    report["added"] = sum(len(p) // 9 - 1 for rows in result.values() for _, _, _, p in rows)
    return result, report


def fit_bed(mesh, spec):
    site = Passage(mesh)
    groups, report = panels(site)
    # The existing Qilin road verge shares two fragments, but none of
    # the source ordinals. Recompute only the input length of those edits.
    by_key = {(row["page"], row["chunk"]): row for row in spec["entries"]["blocks"]}
    base = {tuple(f[:2]): f[4] + f[5] for f in spec["fans"]}
    for block, changes in groups.items():
        key = tuple(site.blocks[block][:2])
        if key not in by_key:
            continue
        entry = by_key[key]
        if (
            key[0] != J[0]
            or key[1] not in (4, 9)
            or entry["extension"]
            or entry["before"] != base[key]
            or any(e[0] >= entry["size"] for e in entry["edits"])
            or {e[0] for e in entry["edits"]} & {r[0] for r in changes}
        ):
            raise ValueError("occupied Runhua court")
        entry["before"] += sum(len(ch[3]) // 9 - 1 for ch in changes)
    if append_panels(site, spec["fans"], groups) != read(INDEX):
        raise ValueError("changed Runhua court or source weights")
    return report
