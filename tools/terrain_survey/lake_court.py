# SPDX-License-Identifier: GPL-3.0-only
"""Reconcile the east stone court between Huashan 2 and 3 with d03.1.

The adjacent Blender surfaces were fitted to different terrain revisions.
Use the original stone finish, the mounted walk and the active surveyed
grade. Only the covered end of the court goes under the through path.
"""
from pathlib import Path

import numpy as np

from game_relief import ENGINE
from paved_walks import CLEARANCE, read_faces
from review_plantings import inside_box, overlap
from shore_road import road_primitive
from street_clearance import constraints, graded, lower
from survey import read

# road_mesh._lake_court: paver, transverse joint, kerb and 870 mm skirt.
FINISH = {147: 84, 105: 95, 106: 98, 48: 98 - 870}
LO, HI = [-1169, -10, -312], [-1160, 10, -295]


def tie_in(points, faces, pavers, walk):
    """One common displacement across each station, including the skirt.

    The crossing ends between two rows. Use the actual intersection limit
    to calculate the minimum underlap, blending out by the first free row.
    """
    xz, gap, _ = constraints(walk, points[faces])
    rows = np.unique(points[pavers, 2])
    if not len(xz) or not rows[0] < max(xz[:, 1]) < rows[-1]:
        raise ValueError("changed court approach")
    j = np.searchsorted(rows, max(xz[:, 1]), side="right")
    z0, z1 = rows[j - 1 : j + 1]

    def weight(z):
        return np.clip((z1 - z) / (z1 - z0), 0, 1)

    drop = np.ceil(np.max((gap + CLEARANCE) / weight(xz[:, 1])) * 1000)
    if not 0 < drop <= 90:
        raise ValueError("cannot tie the court to the walk")
    result = points.copy()
    result[:, 1] -= np.rint(weight(points[:, 2]) * drop) * .001
    return result


def rows(before, after):
    a, b = [np.rint(pts * 1000).astype(int) for pts in (before, after)]
    ids = np.flatnonzero(a[:, 1] != b[:, 1])
    if not len(ids) or np.any(a[:, ::2] != b[:, ::2]):
        raise ValueError("changed court footprint")
    return np.column_stack([ids, a[ids], b[ids, 1]]).tolist()


def base_mesh(grade):
    x, z = np.meshgrid(np.arange(-1168.5, -1161.9, .5), np.arange(-308.5, -305.4, .5))
    p = np.stack([x, 0 * x, z], axis=2)
    p[:, :, 1] = grade(p)
    a, b, c, d = p[:-1, :-1], p[1:, :-1], p[:-1, 1:], p[1:, 1:]
    return np.stack([a, b, c, b, d, c], 2).reshape(-1, 3, 3)


def tie_borders(cm, grade):
    """Contact triangles are packed in centimetres. Close the last band
    against the deployed half-metre subdivision, including diagonal folds.
    """
    base = base_mesh(grade)
    if abs(grade(base.mean(1)) - base[:, :, 1].mean(1)).max() > .0001:
        raise ValueError("different local survey grid")
    xz, gap, j = constraints(base, cm * .01)
    border = cm[:, :, ::2]
    lo, hi = border.min((0, 1)), border.max((0, 1))
    edge = np.any((border == lo) | (border == hi), 2)
    outer = np.any((abs(xz * 100 - lo) < .001) | (abs(xz * 100 - hi) < .001), 1)
    keys, lookup = np.unique(border.reshape(-1, 2), axis=0, return_inverse=True)
    lookup = lookup.reshape(-1, 3)
    drop = np.zeros(len(keys))
    np.maximum.at(drop, lookup[j[outer]], gap[outer, None])
    if drop.max() > .035:
        raise ValueError("unsupported court border")
    out = cm.copy()
    out[:, :, 1] -= np.where(edge, np.ceil(drop[lookup] * 100), 0).astype(int)
    xz, gap, _ = constraints(base, out * .01)
    edge = np.any((abs(xz * 100 - lo) < .001) | (abs(xz * 100 - hi) < .001), 1)
    if gap.max() > .105 or gap[edge].max() > .0001:
        raise ValueError("court border not tied to grade")
    return out * 10


def landing(stone, grade):
    """The old survey loses 95 cm over the final two metres, and kinks
    sharply at the crest. Fit a shallow parabolic vertical curve within
    the original 84 mm stone thickness. Taper to the survey at each side.
    """
    x, _, z = stone.transpose(2, 0, 1)
    stations = np.unique(z)
    if len(stations) != 7 or len(np.unique(x)) != 12 or len(stone) != 132:
        raise ValueError("different paving stations")
    ends = []
    for station in (stations[0], stations[-2]):
        pts = stone.copy()
        pts[:, :, 2] = station
        ends.append(grade(pts))
    h0, h1 = ends
    t = (z - stations[0]) / (stations[-2] - stations[0])
    base = grade(stone)
    curve = h0 + (h1 - h0) * t + .035 * 4 * t * (1 - t)
    # Keep a full unchanged band past the top. Blend over one survey
    # interval by the central path, one stone width by the outer kerb.
    west = np.clip((x - x.min()) / 2, 0, 1)
    east = np.clip((x.max() - x) / .555, 0, 1)
    supported = stone.copy()
    rise = np.clip(curve - base, 0., .074) * west * east
    supported[:, :, 1] = base + np.where(t >= 1, 0., rise)
    cm = np.rint(supported * 100).astype(int)
    if np.max(abs(grade(cm * .01) - cm[:, :, 1] * .01)) > .084:
        raise ValueError("support outside original stone")
    return tie_borders(cm, grade)


def fit_court(atlas, parts, road, grade, surface, blocks, flags, reserved):
    plan = read(Path(__file__).with_name("paved_walks.json"))
    bed = plan["courtBed"]
    _, soil = read_faces(surface, blocks, [bed], flags, reserved)
    changes = {p["part"]: p for p in parts}
    if road["part"] != "hslane-road_mesh-0":
        raise ValueError("different shore road")

    def primitive(name):
        asset = plan["sources"][name.split("-")[0]]
        return road_primitive(ENGINE, atlas, {**asset, "part": name})

    def install(part, delta):
        name = part.node["name"]
        asset = plan["sources"][name.split("-")[0]]
        if name in changes:
            raise ValueError("court overlaps another correction")
        patch = {**asset, "part": name, "vertices": len(part.local), "rows": delta}
        if name == road["part"]:
            if road["sha256"] != asset["sha256"] or road["rows"][0][0] <= delta[-1][0]:
                raise ValueError("different lake road")
            road["rows"] = delta + road["rows"]
            patch = road
        else:
            parts.append(patch)
        return graded(part, patch)

    entrance = "hslane-entries-mesh"
    walk = graded(primitive(entrance), changes.get(entrance))
    walk = walk[inside_box(walk, LO, HI)]
    # The east court is cut diagonally between two streamed Blender assets.
    # Grade both halves at once, including all 47 duplicate paving corners.
    sources = []
    vertices, faces, tones = [], [], []
    for key, first, end in [("hslane", 0, 521), ("hslake", 492, 900)]:
        part = primitive(key + "-road_mesh-0")
        xyz = part.positions()
        inside = (part.index >= first) & (part.index < end)
        if np.any(inside.any(1) != inside.all(1)):
            raise ValueError("court spans another road")
        idx = part.index[inside.all(1)]
        ids = idx[inside_box(xyz[idx], LO, HI)]
        faces.append(ids.astype(int) - first + sum(map(len, vertices)))
        vertices.append(xyz[first:end])
        sources.append((part, xyz, first, end))
        tones.append(np.rint(part.attrib("COLOR_0")[first:end, 0] * 255).astype(int))
    xyz, tri, tone = map(np.concatenate, (vertices, faces, tones))
    if len(np.unique(xyz[tone == 147], axis=0)) != 12 * 33:
        raise ValueError("split stone court")
    mm = np.rint(grade(xyz) * 1000) + [FINISH[t] for t in tone]
    delta = xyz[:, 1] * 1000 - mm
    if np.count_nonzero(delta > 1) != 227 or delta.min() < -1 or not 603 <= delta.max() <= 605:
        raise ValueError("different supporting grade under the stone court")
    adjusted = xyz.copy()
    adjusted[:, 1] = mm * .001
    adjusted = tie_in(adjusted, tri, tone == 147, walk)
    # Unedited float32 vertices stay at their original precision in the
    # runtime. Check exact positions, not an idealized all-rounded deck.
    unchanged = np.rint(adjusted[:, 1] * 1000) == np.rint(xyz[:, 1] * 1000)
    adjusted[unchanged, 1] = xyz[unchanged, 1]
    at, count = 0, 0
    for part, old, first, end in sources:
        new = old.copy()
        new[first:end] = adjusted[at:at + end - first]
        change = rows(old, new)
        install(part, change)
        count += len(change)
        at += end - first
    stone = adjusted[tri]
    deck = stone[(tone[tri] == 147).all(1)]
    apron = landing(deck[((deck[:, :, 2] > -308.10) & (deck[:, :, 2] < -305.55)).all(1)], grade)
    support = apron * .001
    if (constraints(support, soil)[1].max() > -CLEARANCE or
            constraints(stone, soil)[1].max() > -CLEARANCE or
            constraints(stone, support)[1].max() >= 0 or
            constraints(walk, support)[1].max() >= 0):
        raise ValueError("unexpected turf under the stone court")

    # All copies of each verge corner must move together across both
    # primitives. Check against the final paving, not the old slope.
    cover = np.concatenate([walk, stone])
    grasses = [primitive(k + "-verge-0") for k in ("hslane", "hslake")]
    band = np.concatenate([g.positions()[g.index] for g in grasses])
    inside = inside_box(band, LO, HI)
    site = band[inside]
    target = cover.copy()
    target[:, :, 1] -= .004  # lower() reserves 8 mm, here require 12 mm.
    moved, _ = lower(target, site, set(), HI[0])
    levels = {tuple(p): v for p, v in zip(site.reshape(-1, 3), moved[:, :, 1].ravel(), strict=True)}
    revised, n = [], 0
    for grass in grasses:
        old = grass.positions()
        new = old.copy()
        new[:, 1] = [levels.get(tuple(p), p[1]) for p in old]
        change = rows(old, new)
        revised.append(install(grass, change))
        n += len(change)
    checks = {"vertices": len(np.unique(apron.reshape(-1, 3), axis=0)),
              "supportFaces": len(apron),
              "maxSupportM": round(float(max(constraints(base_mesh(grade), support)[1])), 5)}
    for name, a, b, c in [("court", walk, xyz[tri], stone), ("verge", cover, site, np.concatenate(revised)[inside])]:
        before, after = [overlap(a, mesh, LO, HI) for mesh in (b, c)]
        if before["aboveM2"] <= 0 or after["highestM"] > -.010:
            raise ValueError("unverified court junction")
        checks[name] = {"before": before, "after": after}
    return ({**checks, "courtVertices": count, "vergeVertices": n},
            [*bed["block"][:2], [], apron, "shore"])
