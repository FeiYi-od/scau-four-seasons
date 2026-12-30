# SPDX-License-Identifier: GPL-3.0-only
"""Re-identify a superseded authored facade on the original WSP and wall grid.

Plot ownership alone does not include the old district dressing. Match all
three corners to one authored polygon of the same colour; no bounding-box
deletion, even on mixed wall pages. Use original (pre-placement) face numbers.
"""
from runpy import run_path

import numpy as np
from scipy.spatial import cKDTree

from common import binary
from inspection.districts.seams import decode
from inspection.shells import scene_frames
from structures.layer import pair
from .legacy_steps import _no_foreign
from .source import ROOT, digest, require

_DISTRICTS = ROOT.parent / "src/districts"
_SCHOOLS = {
    "HS-031": ("huashan-teach1", "614119192", "_teach1", 3.87),
    "HS-042": ("huashan-teach2", "362332924", "_teach2", 2.67),
}


def _polygons(site, base, select):
    colour = run_path(str(_DISTRICTS / "scene.py"))["color"]
    vertices, membership, budget = [], [], []
    for part in site["parts"]:
        paint = colour(part["material"])
        for ordinal, face in enumerate(part["faces"]):
            if select is not None and not select(part, ordinal):
                continue
            address = (len(budget), paint)
            for corner in face:
                vertices.append(part["verts"][corner])
                membership.append(address)
            budget.append(len(face)-2)
    require(budget, "Empty district facade: " + site["id"])
    xyz = np.asarray(vertices)[:, [0, 2, 1]] * [1., 1., -1.] + [0., base, 0.]
    return xyz, membership, np.asarray(budget)


def resolve(survey, site, base: float, select=None):
    """Resolve MeshCollector.sites[name], optionally filtering by (part, polygon index)."""
    vertices, membership, budget = _polygons(site, base, select)
    box = [vertices.min(0)-.03, vertices.max(0)+.03]
    lo, hi = box
    tree = cKDTree(vertices)
    counts = np.zeros_like(budget)
    visual, triangles = [], []

    def near(x, z, right, bottom):
        return x <= hi[0] and z <= hi[2] and right >= lo[0] and bottom >= lo[2]

    first = at = 0
    for page in survey.wsp["pages"]:
        n, x, _, z, right, _, bottom, size = page[3:11]
        if near(x, z, right, bottom):
            raw = binary({"pages": [page]}, survey.buffer[at:at+size])
            index = first
            for _, q, centre, step, rgb, ink in scene_frames(raw):
                pts = q*step+centre
                candidate = ink == 0
                if site["id"] == "ts-zhiyuan":
                    # Two glass paints in the original R78 district patch.
                    pane = ((rgb[:, 0] == [214, 228, 229]).all(1)
                            | (rgb[:, 0] == [245, 250, 248]).all(1))
                    candidate |= (ink == 6) & pane
                ids = np.flatnonzero(candidate & ((pts >= lo) & (pts <= hi)).all((1, 2)))
                # Original positions have gone through both source and WSP quantisation.
                neighbours = tree.query_ball_point(pts[ids], .0035, p=np.inf)
                for i, corners in zip(ids, neighbours, strict=True):
                    if not all(map(len, corners)):
                        continue
                    common = set.intersection(*({membership[k] for k in row} for row in corners))
                    hits = [k for k, paint in common if paint == tuple(rgb[i, 0])]
                    if not hits:
                        continue
                    require(len(hits) == 1, "Ambiguous legacy polygon: " + site["id"])
                    counts[hits[0]] += 1
                    visual.append(index+i)
                    triangles.append(pts[i])
                index += len(pts)
            require(index == first+n, "Partial WSP page")
        at += size
        first += n
    require(np.array_equal(counts, budget), "Review authored district polygons: " + site["id"])

    physical = []
    p = np.asarray(triangles)
    target = np.ones(p.shape[:2])
    first, at = 0, survey.offset
    for i, j, kind, n, x, z, right, bottom in survey.header["pages"]:
        if kind == "wall-districts" and near(x, z, right, bottom):
            old = decode(survey.contact[at:at+18*n], n, i, j)
            # pair projects the original third corner onto its source edge,
            # then checks all three centimetre corners, including their Y.
            _, matched, _ = pair(p, old, target)
            physical.extend(first+matched)
        first += n
        at += 18*n
    return np.asarray(visual, dtype=np.int64), np.asarray(physical, dtype=np.int64)


def facade(survey, spec):
    """Add independent signed claims to the reviewed plot, keeping its prior seal."""
    declaration = spec.get("facade")
    code = spec["id"]
    if code in _SCHOOLS:
        name, parcel, author, base = _SCHOOLS[code]
        require(parcel == spec["parcel"], "Wrong school parcel")
        collector = run_path(str(_DISTRICTS/"scene.py"))["MeshCollector"]()
        run_path(str(_DISTRICTS/"huashan/model.py"))[author](collector)
        site = collector.sites[name]
        ids = resolve(survey, site, base)
    elif code == "QB-020":
        from .old_gym import supplement
        site = dict(id="qilin-north-hall", pad="1091015028")
        ids = supplement(survey, spec["parcel"])
    else:
        require(declaration is None, "Unrecognised district facade")
        return (np.empty(0, dtype=np.int64), np.empty(0, dtype=np.int64))
    host = "campus.plot." + spec["parcel"]
    require(declaration and declaration["site"] == site["id"] and site["pad"] == spec["parcel"],
            "Wrong district facade for " + host)
    for key, rows in zip(("mesh", "contact"), ids, strict=True):
        _no_foreign(survey, host, key, rows)
    seal = digest(b"".join(rows.astype("<u4").tobytes() for rows in ids))
    expected = dict(site=site["id"], counts=list(map(len, ids)), seal=seal)
    require(declaration == expected, f"Review facade of {host}: {expected}")
    return ids
