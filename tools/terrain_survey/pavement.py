# SPDX-License-Identifier: GPL-3.0-only
"""Keep the original R74.3 thresholds visible over their grass bed.

landscape.py emits pavers over a 1.65 m apron around building footprints.
The subsoil was sampled more finely than the stone. Only the observed
aprons below are registered. Stair treads, the support lattice, walls and
paver vertices remain intact. In particular the much steeper retaining
slopes under the dining hall steps are *not* walking surfaces.
"""

from hashlib import sha256

import numpy as np

from review_plantings import planes
from southwest import level, lower
from street_clearance import constraints

SOURCE = "src/campus/landscape.py#scatterface"
FACULTY = "9b6281fdb8939ffd"
RESIDENCE = "c3ce87a6f63f027e"
CAFE = "6b238447cac1d1ff"
SONGSHAN = "d7e487be30af80ea"
HUASHAN = "b3405fd77b75ca5d"
GRASS = 0x99B76104
GRANITE = (0xAEAA9900, 0xAEAA9964, 0xAEAA9966, 0xAEAA9967)
# The two approaches to building 966503341 use different courses. The
# north walk and its separate landing overlap the lawn. The south stair
# opens directly onto the granite, concrete and asphalt of the lane.
FINISHES = {
    "songshan-north": (0xAA947A00, 0xA19F9728),
    "songshan-south": (0xAEAA9900, 0xAEAA9964, 0xB5AD9900, 0x797B7705),
}
# page, chunk, LOD, fragment, size, source pitch in mm, soil host, pavers
SITES = {
    "faculty": (
        (FACULTY, 5, 0, 1375, 3270, 1, False, (167, 169, 172)),
        (FACULTY, 11, 0, 6191, 2312, 1, True, (345, 353, 356, 357, 358, 359)),
    ),
    "residence": (
        (RESIDENCE, 10, 0, 9079, 870, 1, True, (302, 364, 379, 380, 386, 387, 389)),
        (RESIDENCE, 19, 0, 26294, 1712, 2, True, (303, 305, 309, 310, 394, 395, 400, 401, 403, 404, 405, 406, 407)),
        ("9013446cb425db8c", 32, 1, 776, 278, .5, False, (0, 1, 4)),
    ),
    "cafe": (
        (CAFE, 8, 0, 3397, 2001, 2, True, (177, 178, 179, 204, 205, 206, 207, 208, 211, 212)),
    ),
    "songshan-north": (
        (SONGSHAN, 7, 0, 7226, 6950, 1, True,
         (481, 486, 488, 493, 495, 497, 510, 512, 517, 4869, 4870)),
        ("40529b78ddae2afe", 43, 1, 3758, 264, .5, False, (0, 2)),
    ),
    "songshan-south": (
        (SONGSHAN, 7, 0, 7226, 6950, 1, True,
         (384, 386, 387, 389, 534, 536, 538, 539, 608, 610, 615, 646, 648)),
        ("19b19288d0081b22", 14, 1, 464, 323, .5, False, (11, 12)),
    ),
    # The granite beside the third and fourth stairs of building
    # 693341426 is distinct from the hsporch walkway at their feet.
    "huashan-3": (
        (HUASHAN, 12, 0, 5919, 3137, 1, True, (106, 113, 114, 115, 116, 119)),
    ),
    "huashan-4": (
        (HUASHAN, 5, 0, 2222, 1158, 1, True, (77, 78)),
        (HUASHAN, 12, 0, 5919, 3137, 1, True, (138, 141)),
    ),
}
# The four original grass corners shared with the east concrete approach.
# Follow every incident parent rather than splitting a vertex at this joint.
JOINT = ((-90500, 3223, 354000), (-90500, 3276, 354250),
         (-90250, 3199, 354000), (-90250, 3244, 354250))
SIDE = (367, 368, 369)
KEYS = {
    "songshan-north": "48ca841211d7879b4c0aff7db48f5e2c7f49776ae39e4ec8aefcf80f36f572c6",
    "songshan-south": "89f400e8aa36760186c0c4e0574d8341c8c0318f19cfa716e137af675806cb61",
    "huashan-3": "1f4e5e9519df459ceef00b774796377e8204b96083fbfbddb49fc5ae7dc7764e",
    "huashan-4": "a5045cf272667a9dd9193f8e25535d6cff51c9dd0fe3ca9221f24a8445498764",
    "faculty": "51251a47969d9e16930e50bf43b95e4e7fa111688ffcedd350a8dbe7a2852c56",
    "residence": "6d937be43bac927b7488f155737c7d599b8330c717a6abd442b4c5f8929483fd",
    "cafe": "70f063b3cc425e581834339a8e23a0b75862d484f7ec38d32b587ff734a2821d",
}


def apron_sides(beds, entries, block, first, ordinals, locked):
    """Allow side closure only for these measured beds after their cut.

    The north apron meets two unchanged stone edges. Treating its entire
    grass ring as absent would reopen both joints. All earlier reservations
    and occupied faces keep precedence over this visual-only pass.
    """
    # The south and north stone joints retain their old vertical returns.
    # The matched grass triangles moved only at their opposite vertex.
    if block["page"] == "595642edea0d8482":
        from teaching_court import SOURCE as COURT

        joints = {
            (3, 1862): (61, [3250, -519, -13000, 1900, -382, -11450, 3300, -494, -10450],
                        [-519, -461, -494]),
            (10, 16348): (7, [16400, -13332, -2400, 19300, -13437, -600, 19300, -14201, -6000],
                          [-13332, -13437, -14722]),
        }
        joint = joints.get((block["chunk"], block.get("fragment")))
        if not joint:
            return
        for face, ink, old, new, recipe in block["edits"]:
            if face != joint[0] or entries["recipes"][recipe] != COURT:
                continue
            if ink != [153, 183, 97, 4] or (face, old, new) != joint:
                raise ValueError("changed east court paving edge")
            for n in np.flatnonzero(np.asarray(ordinals) == face):
                if not locked[first+n]:
                    beds[first+n] = old, new
        return
    if (block["page"], block["chunk"]) not in ((SONGSHAN, 7), (HUASHAN, 5), (HUASHAN, 12)):
        return
    available = {int(face): first + n for n, face in enumerate(ordinals)
                 if not locked[first + n]}
    for face, swatch, old, heights, recipe in block["edits"]:
        if face not in available or entries["recipes"][recipe] != SOURCE:
            continue
        if (swatch != [153, 183, 97, 4] or len(heights) != 3
                or any(not 0 <= a-b <= 288 for a, b in zip(old[1::3], heights, strict=True))):
            raise ValueError("invalid apron return")
        beds[available[face]] = old, heights


def parents(site, name):
    """Resolve the quantised stone and its incident one-ring before any fans."""
    hard, soft = [], []
    digest = sha256()
    for page, chunk, lod, frag, size, mm, turf, stones in SITES[name]:
        i = site.index[page, chunk]
        _, x, y, z, q, _, masked = site.frames[i]
        if (site.blocks[i][2:5] != [lod, frag, size] or q * 1000 != mm or masked):
            raise ValueError("changed apron frame " + name)
        span = site.rows(i)
        rows = site.faces[span]
        ink = rows["ink"].copy().view(">u4").ravel()
        slab = np.isin(site.ids[span], stones)
        if (not np.array_equal(site.ids[span][slab], stones)
                or not np.isin(ink[slab], FINISHES.get(name, GRANITE)).all()):
            raise ValueError("changed threshold " + name)
        use = slab | ((ink == GRASS) & turf)
        p = np.round(site.local(i, rows["p"][use]) * q + [x, y, z], 4)
        up = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1]
        for k, t, dy in zip(np.flatnonzero(use), p, up, strict=True):
            if dy > .00001:
                (hard if slab[k] else soft).append((i, span.start + k, t))
            elif slab[k]:
                raise ValueError("folded granite")
    deck = np.array([t for _, _, t in hard])
    bed = np.array([t for _, _, t in soft])
    _, d, j = constraints(deck, bed)
    hits = np.unique(j[d > -.006])
    if not len(hits):
        raise ValueError("no apron interference " + name)
    keys = set(map(tuple, bed[hits, :, ::2].reshape(-1, 2)))
    if name == "faculty":
        keys.update((x / 1000, z / 1000) for x, _, z in JOINT)
    selected = [row for row in soft if any(tuple(v) in keys for v in row[2][:, ::2])]
    for i, k, p in hard + selected:
        digest.update(np.array([site.blocks[i][3], site.ids[k]], dtype="<i4").tobytes())
        digest.update(site.faces[k]["ink"].tobytes())
        digest.update(np.rint(p * 2000).astype("<i4").tobytes())
    if digest.hexdigest() != KEYS[name]:
        raise ValueError("changed apron source " + name + " " + digest.hexdigest())
    return deck, selected


def approach(site, fans, mesh, walk=None):
    """The concrete kerb is owned by stair_paving. Read its split surface
    and propagate its nine shared corners, without changing any fan. A
    standalone build has no such split to add to the granite.
    """
    i = site.index[FACULTY, 11]
    _, x, y, z, q, *_ = site.frames[i]
    rows = {r[0]: r for p, c, *_, repairs in fans if (p, c) == (FACULTY, 11)
            for r in repairs}
    if not rows.keys() & set(SIDE):
        return [], set()
    if not rows.keys() >= set(SIDE):
        raise ValueError("partial east approach")
    deck, fixed = [], {}
    xyz = np.rint(mesh * 1000).astype(int)
    touched = np.any([np.all(xyz == k, axis=2) for k in JOINT], axis=0).any(1)
    if touched.sum() != 12:
        raise ValueError("missing east lawn parents")
    corners = set(map(tuple, xyz[touched].reshape(-1, 3)))
    origin = np.rint(np.array([x, y, z]) * 1000).astype(int)
    for parent, row in rows.items():
        if parent in SIDE:
            _, at = site.face([FACULTY, 11, 6191, parent])
            old, ink = site.sample(i, at)
            if len(row) != 3 or old != row[1] or ink != [181, 173, 153, 0]:
                raise ValueError("changed east kerb")
            deck.extend(np.reshape(row[2], (-1, 3, 3)) * q + [x, y, z])
        elif len(row) == 3 and len(row[2]) == 9:
            old, new = np.reshape(row[1], (3, 3)), np.reshape(row[2], (3, 3))
            for j, (a, b) in enumerate(zip(old, new, strict=True)):
                key = tuple(a + origin)
                if key in corners and a[1] != b[1]:
                    _, at = site.face([FACULTY, 11, 6191, parent])
                    sample, ink = site.sample(i, at)
                    # One shared corner belongs to the deeper concrete
                    # bed. Require its exact signed height on both sides.
                    at_walk = walk is not None and parent in walk and walk[parent][j] == b[1] + origin[1]
                    if (sample != row[1] or ink != [153, 183, 97, 4] or key in JOINT
                            or np.any(a[::2] != b[::2]) or a[1] <= b[1]
                            or (a[1] - b[1] > 120 and not at_walk)
                            or fixed.setdefault(key, b[1] + origin[1]) != b[1] + origin[1]):
                        raise ValueError("inconsistent east lawn")
    if len(fixed) != 9 or not deck:
        raise ValueError("incomplete east approach")
    locks = set()
    for p, v in zip(xyz.reshape(-1, 3), mesh.reshape(-1, 3), strict=True):
        if tuple(p) in fixed:
            v[1] = fixed[tuple(p)] / 1000
            locks.add(tuple(v))
    return np.round(deck, 3), locks


def settle(deck, soil, pitch, locked):
    """Excavate the covered lawn just below the measured tops. Constrain
    all corners of every overlap and snap shared heights down together on
    both WSP pitches. Avoid moving any exposed grass unless an intersected
    edge needs it. The adjoining approach guarantees 4 mm clearance.
    """
    def bounds(v):
        h = level(deck, v)
        over = np.isfinite(h)
        want = np.where(over, np.maximum(0, v[:, 1] - h + .006), 0)
        keep = np.array([tuple(p) not in locked for p in v])
        limit = np.where(over, np.minimum(.288, want + .025), .288)
        return want, limit * keep, np.where(over, 1., 4.)

    result = lower(deck, soil, pitch, .288, .004, bounds)
    # Two quantisations of the same XZ sometimes differ by a millimetre.
    # The parent is now reserved, so its prior ground-edge weld will be
    # skipped. Reconcile the complete ring, including untouched corners.
    flat = result.reshape(-1, 3)
    _, ids = np.unique(flat[:, ::2], axis=0, return_inverse=True)
    ids = ids.ravel()
    v = np.full(len(ids), np.inf)
    np.minimum.at(v, ids, flat[:, 1])
    split = np.isin(ids, ids[flat[:, 1] != v[ids]])
    flat[split, 1] = np.floor(v[ids[split]] / pitch + 1.e-7) * pitch
    return np.round(result, 3)


def fit_one(site, fans, name):
    deck, refs = parents(site, name)
    old = np.array([p for _, _, p in refs])
    soil = old.copy()
    locks = set()
    if name == "faculty":
        import faculty_walk

        def read_fragment(page, chunk):
            span = site.rows(site.index[page, chunk])
            return site.ids[span], site.faces[span]

        walk = faculty_walk.limits(read_fragment)
        kerb, locks = approach(site, fans, soil, walk)
        if len(kerb):
            deck = np.concatenate([deck, kerb])
    pitch = max(site.frames[i][4] for i, _, _ in refs)
    new = settle(deck, soil, pitch, locks)
    changed = (new != old).any((1, 2))
    if (not changed.any() or not np.all(new[:, :, 1] <= old[:, :, 1])
            or (old - new).max() > .288001
            or constraints(deck, new)[1].max() > -.003999
            or np.linalg.norm(planes(new[changed])[:, :2], axis=1).max()
            > np.linalg.norm(planes(old[changed])[:, :2], axis=1).max()):
        raise ValueError("invalid apron bed " + name)
    edits = []
    for at in np.flatnonzero(changed):
        i, k, _ = refs[at]
        page, chunk, _, fragment, *_ = site.blocks[i]
        before, _ = site.sample(i, k)
        after = site.local(i, new[at]).ravel().tolist()
        edits.append([page, chunk, fragment, int(site.ids[k]), before, after])
    if name == "faculty":
        faculty_walk.finish(site, fans, walk, edits)
    return edits


def fit(site, fans):
    return [row for name in SITES for row in fit_one(site, fans, name)]
