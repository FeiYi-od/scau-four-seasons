# SPDX-License-Identifier: GPL-3.0-only
"""TS-007. Support the replacement west entry and the retained R60 hall.

The older west flight is visible only up to the approach. Its remaining
85847d soffits under the new paving are not treads. Conversely, both sets of
R60 stone steps inside the portal and the 28 outer steps still have real
risers, but the old wall export omitted their bearing faces.
"""
from hashlib import sha256

import numpy as np

from entry_planting import west_planter
from grade_surface import Grade
from historic_steps import strip
from survey import ROOT, read
from taishan import zhiyuan as model

HOST = "campus.plot.205495147"
SOURCE = "src/districts/taishan/zhiyuan.py#front"
A = "928831d579b90848"
B = "a33217810ff89a31"
C = "48a86ba74b82e287"
WEST = (B, 20, 3787)
SOUTH = (B, 23, 5394)
FAR = ("5a1fe19999b500a2", 26, 7892)
PORCH = (A, 13, 9368)
LOW = (A, 15, 14163)
HIGH = (A, 16, 16306)
ANCHOR = [*WEST, 1338]


class Courses:
    def __init__(self, site):
        self.site = site
        self.signature = {}
        self.tris = []

    def face(self, page, f, colour):
        i, index = self.site.face([*page, f])
        old, ink = self.site.sample(i, index)
        _, x, y, z, q, _, mask = self.site.frames[i]
        t = np.array(old).reshape(3, 3) * q + [x, y, z]
        if mask or q > .002 or bytes(ink).hex() != colour + "00":
            raise ValueError(f"changed Zhiyuan finish {page}/{f}")
        self.signature[(*page, f)] = ink + old
        return t

    def flat(self, page, f, colour, other=None):
        second, g = (page, f+1) if other is None else other
        p = np.stack([self.face(page, f, colour), self.face(second, g, colour)])
        normal = np.cross(p[:, 1]-p[:, 0], p[:, 2]-p[:, 0])
        corners = np.unique(np.rint(p.reshape(-1, 3) * 100).astype(int), axis=0)
        if len(corners) != 4 or (normal[:, 1] <= 0).any() or np.ptp(corners[:, 1]):
            raise ValueError(f"changed Zhiyuan slab {page}/{f}")
        a, b, c, d = corners
        if (a[0] != b[0] or a[2] != c[2] or c[0] != d[0] or b[2] != d[2]):
            raise ValueError("non-rectangular Zhiyuan floor")
        return np.array([*a, d[0], d[2]]) / 100

    def span(self, za, zb, course):
        a, b = [[(x, y, z) for x, y in course] for z in (za, zb)]
        strip(self.tris, a, b)

    def floor(self, slab):
        # Split the broad, continuous dining-room floor on contact tile
        # boundaries. No contact slab extends outside its original footprint.
        a, y, u, b, v = slab
        xs = [a, *np.arange(np.floor(a/32+1)*32, b, 32), b]
        zs = [u, *np.arange(np.floor(u/32+1)*32, v, 32), v]
        for lo, hi in zip(zs, zs[1:]):
            self.span(lo, hi, [(x, y) for x in xs])

    def rows(self, spans, colour="a09c91"):
        # R78's top and bottom skins alternate. Select the tops by source
        # ordinal and require the full shared row on both materials.
        rows = {}
        for page, start, n in spans:
            for j in range(n):
                for x, y, z in self.face(page, start + 2*j, colour):
                    row = rows.setdefault(round(z, 2), {})
                    if abs(row.setdefault(round(x, 2), y) - y) > .002:
                        raise ValueError("open Zhiyuan kerb")
        if any(len(row) != 2 for row in rows.values()):
            raise ValueError("incomplete Zhiyuan strip")
        return {z: sorted(row.items()) for z, row in sorted(rows.items())}


def front(bed, grade, plaza):
    rows = bed.rows([(WEST, 1312, 31), (SOUTH, 1729, 3)])
    bottom = bed.flat(PORCH, 1720, "95958f")
    top = bed.flat(PORCH, 1724, "95958f")
    origin = -model.ANCHOR[1]
    if (bottom[3] != top[0] or top[3] != plaza[0] or
            list(rows) != sorted(round(origin-y, 2) for y in model.levels(-2.05, 2.05))):
        raise ValueError("different Zhiyuan west portal")
    # Only the noses of the first four tilted slabs remain exposed.
    # Their backs run down into the old road. Read the actual end heights
    # at both sides of each slab rather than inferring a uniform pitch.
    noses = []
    for page, ordinal in [(WEST, 80), (PORCH, 1149), (PORCH, 1157), (PORCH, 1165)]:
        pair = np.vstack([bed.face(page, ordinal+i, "85847d") for i in range(2)])
        edge = np.unique(pair[pair[:, 0] == pair[:, 0].min()], axis=0)
        if len(edge) != 2 or np.ptp(edge[:, 2]) < 4.1:
            raise ValueError("changed Zhiyuan roadside noses")
        noses.append(edge[np.argsort(edge[:, 2])])
    profiles = []
    for z, ((x, y), (end, lo)) in rows.items():
        if abs(y - lo - .461 - model.edge(origin-z)[1]) > .004 or end != bottom[0]:
            raise ValueError("different Zhiyuan west ramp")
        # Ease onto the 28 cm front face, with more than 2.6 m between
        # this approach and the marked travel stop on the original asphalt.
        edge = noses[0][0, 0]-.33
        foot = float(grade(np.array([[edge, 0, z]]))[0])
        exposed = [(t[0, 0], np.interp(z, t[:, 2], t[:, 1]), z) for t in noses]
        # In the crown of the approach the soil grid reaches up to
        # the bottom step. Do not create a second floor inside that lip.
        lip = max(lo, float(grade(np.array([[end-.15, 0, z]]))[0]))
        profiles.append([(edge, foot, z), *exposed, (x, y, z), (end-.15, lip, z),
                         (end+.11, bottom[1], z),
                         ((top[0]+top[3])/2, top[1], z), (plaza[0], plaza[1], z)])
    for a, b in zip(profiles, profiles[1:]):
        strip(bed.tris, a, b)


def hall(bed, plaza):
    # Pairs assembled from the two halves of the same original floor.
    slabs = [bed.flat(PORCH, 1262, "b6b1a3", (PORCH, 1621)),
             bed.flat(PORCH, 1257, "b6b1a3", (PORCH, 1616)),
             bed.flat(PORCH, 1544, "b6b1a3"),
             bed.flat(LOW, 1935, "b6b1a3", (LOW, 1946)),
             bed.flat(LOW, 763, "b6b1a3", (LOW, 1941)),
             bed.flat((C, 0, 0), 604, "b6b1a3", ((C, 2, 4065), 757))]
    for slab in slabs:
        bed.floor(slab)
    # Two red stone steps at the door. Their entire rise is in the slab
    # above the old wall-urban sill; keep the original glass and pillars.
    first, last, deep = [bed.flat(PORCH, f, "825f55") for f in (822, 830, 1538)]
    west, y, za, _, zb = slabs[2]
    level = plaza[1]
    a = [(first[0]-.175, level), ((first[0]+first[3])/2, first[1]),
         ((last[0]+last[3])/2, last[1]), (deep[0], deep[1]), (west, y)]
    bed.span(za, zb, [(plaza[0], level), *a])
    bed.span(zb, slabs[3][4], [(plaza[0], level), (slabs[3][0], level)])


def outside(bed, plaza):
    first = [bed.flat(LOW, 788+8*j, "c4c6c1") for j in range(14)]
    last = [bed.flat(HIGH, f, "c4c6c1") for f in
            (182, 1330, 1338, 1346, 1352, *range(1382, 1447, 8))]
    top = bed.flat(HIGH, 1454, "c4c6c1")
    stairs = first + last
    if (len(stairs) != 28 or np.max(abs(np.diff(np.array(stairs)[:, 1])-.169)) > .012 or
            any(t[2] != 441.17 or t[4] != 446.91 for t in stairs)):
        raise ValueError("changed Zhiyuan external stair")
    z0, z1 = first[0][[2, 4]]
    # Begin loading each tread just ahead of its centre so the capsule
    # rolls past the original vertical nosings. Keep the 1.2 m
    # intermediate landing level between both flights, without missing a
    # step at the page split (the first step in the upper flight is #182).
    profile = [(plaza[0], plaza[1]), (first[0][0]-.21, plaza[1])]
    for i, (x, y, _, r, _) in enumerate(stairs):
        if i == 13:
            profile.extend([(x+.07, y), (r-.21, y)])
        else:
            profile.append((x+.07, y))
    bed.span(z0, z1, [*profile, (top[0], top[1])])
    bed.floor(top)
    # The original tiled floor continues beneath the stairs from the
    # first open soffit. Keep it at the real height so a low riser stops
    # the capsule instead of allowing a descent into buried ground.
    start = next(t[0] for t in stairs if t[1]-.40 > plaza[1])
    base = bed.flat(PORCH, 911, "c5c5ba", (LOW, 1965))
    bed.span(z0, z1, [(start, plaza[1]), (plaza[3], plaza[1]),
                      (plaza[3]+.16, base[1]), (base[3], base[1])])


def promenade(bed, plaza):
    # The outer stair is reached from the inner side of the original
    # retaining wall. Leave the wall and roadway completely independent.
    curb = bed.rows([(SOUTH, 1793, 94), (FAR, 696, 28)], "c4c6c1")
    slope = bed.rows([(SOUTH, 2361, 94), (FAR, 868, 28)])
    if (slope.keys() != curb.keys() or
            list(slope) != sorted(round(-model.ANCHOR[1]-y, 2)
                                  for y in model.levels(-21.119, -6.11))):
        raise ValueError("different Zhiyuan promenade")
    edge = [bed.face(LOW, f, "95958f") for f in (743, 744)]
    path = [bed.face(LOW, f, "a09c91") for f in (775, 776)]

    def level(tris, x, z):
        for face in tris:
            a, b, c = face
            v = np.array([x, z]) - a[::2]
            u, t = np.linalg.solve(np.array([b-a, c-a])[:, ::2].T, v)
            if min(u, t, 1-u-t) >= -.0001:
                return a[1] + u*(b[1]-a[1]) + t*(c[1]-a[1])
        raise ValueError("missing outer landing")

    # Follow the narrow open route between the poster and the planter.
    def inside(z):
        return [(747.88, level(edge, 747.88, z), z),
                (748.08, level(path, 748.08, z), z),
                (748.86, level(path, 748.86, z), z),
                (plaza[0], plaza[1] if z <= plaza[4] else level(path, plaza[0], z), z)]

    strip(bed.tris, inside(432.40), inside(min(slope)))
    profiles = []
    for z, ((a, ha), (b, hb)) in slope.items():
        (x, y), rim = curb[z]
        if rim != (a, ha):
            raise ValueError("split Zhiyuan curb")
        # Approach the retained granite edging with a short transition
        # across its actual rise. The inside strip twists about a diagonal
        # of the long R60 slab, not the interpolated roadside grade.
        at = 747.43
        low = ha + (hb-ha)*(at-a)/(b-a)
        profiles.append([(x, y, z), (a, ha, z), (at, low, z),
                         *inside(z)])
    for a, b in zip(profiles, profiles[1:]):
        strip(bed.tris, a, b)


def entrance(site):
    source = read(ROOT / "src/districts/taishan/zhiyuan.json")["sites"][0]
    if (source["ids"] != [model.ID] or source["id"] != model.SITE
            or source["xy"] != list(model.ANCHOR) or len(source["removeParts"]) != 3):
        raise ValueError("changed Zhiyuan source")
    f = site.meta["frame"]
    grade = Grade(site.capture, f, site.grid.reshape(f["rows"], f["cols"]))
    bed = Courses(site)
    plaza = bed.flat(PORCH, 836, "a09c91", (LOW, 781))
    front(bed, grade, plaza)
    hall(bed, plaza)
    outside(bed, plaza)
    promenade(bed, plaza)
    stamp = sha256(repr(sorted(bed.signature.items())).encode("ascii")).hexdigest()
    if stamp != "a80233a67d62339e5b54677ebd2eac83db2ad2e815b3c0270065390b1bb72b9c":
        raise ValueError("changed Zhiyuan replacement, stair or dining slab")
    if len(bed.tris) != 1152:
        raise ValueError("incomplete Zhiyuan supports")
    tree, planter = west_planter(site)
    return dict(host=HOST, source=SOURCE, anchor=ANCHOR, triangles=bed.tris,
                trees=[tree], planters={tree[0]: planter})
