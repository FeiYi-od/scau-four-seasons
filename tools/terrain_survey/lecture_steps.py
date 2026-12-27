# SPDX-License-Identifier: GPL-3.0-only
"""TS-002/003. Register the two existing north stairs of the lecture halls.

The old export started inside the solid oval. Only the steps and their
sloping rails move. The original quartz ring, glazing, kerbs and the east
hall are independent. A new Blender export already uses the corrected axes.
"""
import sys
from collections import defaultdict
from math import cos, sin, tau

import numpy as np
from scipy.spatial import cKDTree

from historic_steps import strip
from survey import ROOT, read

sys.path.insert(0, str(ROOT / "src/campus"))
try:
    import clocktower as model
    import lecture_terrace
finally:
    sys.path.pop(0)

HOST = "campus.plot.205495146"
KIND = "relief-steps-205495146"
SOURCE = "src/campus/clocktower.py#room"
HALLS = (205495149, 205495154)
BASE = 1.970  # mounted datum, from the underside and top of both rings
CAP, CORE, RAIL = (tuple(bytes.fromhex(s)) for s in ("b9b5a600", "a89c8b00", "989e9700"))
SHIFT = np.array(model.STAIR_CM)
ANCHOR = ["c6161f8a926b3d01", 10, 5699, 12]
# Grid vertices backing the narrow passages on each side and the first
# 1.1 m of pavement in front. (x, first z, last z), not an area fill.
APRONS = {
    205495149: [(704, 558, 560), (706, 556, 562), (708, 556, 562),
                (710, 556, 562), (712, 558, 560)],
    205495154: [(738, 560, 562), (740, 558, 564), (742, 556, 564),
                (744, 558, 564), (746, 558, 564)],
}


class Flight:
    def __init__(self, src, legacy):
        self.src = src
        self.x, z, self.rx, self.rz, _ = model.HALLS[src]
        self.z = -z
        self.base = model.BASE[list(model.HALLS).index(src)]
        self.n = round(self.base / .161)
        self.length = .282*self.n
        dx, my, angle, dy = model.stair_axis(src, legacy=legacy)
        self.origin = np.array([self.x+dx, BASE+dy, self.z-my])
        self.axes = np.array([[cos(angle), 0, -sin(angle)], [0, 1, 0], [sin(angle), 0, cos(angle)]])

    def world(self, u, y, d):
        return self.origin + np.array([u, y, d]) @ self.axes

    def local(self, points):
        return (points-self.origin) @ self.axes.T

    def steps(self, points, colours=None):
        """Every vertex must belong to a source slab corner. A local box
        alone includes 18 pieces of the oval's concrete outer rim."""
        u, y, d = self.local(points).transpose(2, 0, 1)
        tolerance = .008 if colours is None else .0045
        # On the outer vertical of a projecting cap all three vertices
        # sit at j*.282+.304. The level fixes j even on this narrow lip.
        j = np.rint((1-y.max(1)/(self.base+.032))*self.n)
        core = np.rint(d/.282)
        ends = (abs(core*.282-d) < tolerance) & (core >= 0) & (core <= self.n)
        core_y = (abs(y-.012) < tolerance) | (abs(
            (1-(y+.048)/(self.base+.032))*self.n -
            np.rint((1-(y+.048)/(self.base+.032))*self.n)
        ) < tolerance*self.n/(self.base+.032))
        body = (ends & core_y & (abs(abs(u)-1.917) < tolerance)).all(1)
        if colours is None:
            return body
        height = (self.base+.032)*(1-j[:, None]/self.n)
        lip = d-.282*j[:, None]
        cap = ((abs(abs(u)-1.924) < tolerance)
               & (np.minimum(abs(lip), abs(lip-.304)) < tolerance)
               & (np.minimum(abs(y-height), abs(y-height+.048)) < tolerance)).all(1)
        beam = ((abs(abs(u)-1.91) < .042) & (np.minimum(abs(d), abs(d-self.length)) < .042)
                & (abs(y-1.054-self.base*(d < .1)) < .042)).all(1)
        beam &= np.ptp(d, axis=1) > self.length-.09
        return ((body & (colours == CORE).all(1)) | (cap & (colours == CAP).all(1))
                | (beam & (colours == RAIL).all(1)))

    def support(self, mesh, fragments):
        # Service walk outside the glass wall. Follow the 72 original
        # segments, including the narrow exposed concrete edge.
        def ring(offset, y):
            return [[self.x+(self.rx+offset)*cos(tau*i/72), BASE+self.base+y,
                     self.z-(self.rz+offset)*sin(tau*i/72)] for i in range(73)]
        inside = np.array(ring(-3.25, .033))
        quartz = np.array(ring(-.039, .033))
        edge = np.array(ring(.042, 0))
        # The full-height fill is valid only over a real solid plinth.
        # Test the surveyed underside, concrete rim and upper quartz.
        for colour, expected in [((224, 216, 200, 0), quartz), (CAP, [*edge, *ring(-.008, -self.base-.24)])]:
            points = fragments["p"][(fragments["ink"] == colour).all(1)]
            if not len(points) or cKDTree(points.reshape(-1, 3)).query(expected)[0].max() > .0045:
                raise ValueError(f"changed lecture plinth {self.src}")
        lip = self.local(quartz)
        line = []
        # Cut only the support boundary where the cap enters the ring.
        # No competing lower floor, no T-junction at either stair cheek.
        for j in range(72):
            a, b = lip[j:j+2]
            split = [0., 1.]
            if min(a[2], b[2]) > -.5 and a[0] < b[0]:
                split[1:1] = [(u-a[0])/(b[0]-a[0]) for u in (-1.917, 1.917) if a[0] < u < b[0]]
            for first, last in zip(split, split[1:]):
                def section(r):
                    return [r[j]+t*(r[j+1]-r[j]) for t in (first, last)]
                q = section(quartz)
                strip(mesh, section(inside), q)
                u, _, d = self.local(np.mean(q, axis=0))
                if d > -.12 and abs(u) < 1.917:
                    if not line:
                        line.append(q[0])
                    line.append(q[1])
                else:
                    strip(mesh, q, section(edge))
        lateral = self.local(line)[:, 0]
        if not np.allclose(lateral[[0, -1]], [-1.917, 1.917]):
            raise ValueError("misaligned lecture landing")
        # Meet the quartz along the actual curve. The first tread extends
        # to .304, including the portion bearing on the slab. Then use
        # each tread centre and the existing .054 m pavement.
        rows = [(.228, self.base+.032)]
        rows.extend((.152+.282*i, (self.base+.032)*(1-i/self.n)) for i in range(1, self.n))
        rows.append((self.length+.147, BASE+.054-self.origin[1]))
        for d, y in rows:
            row = [self.world(u, y, d) for u in lateral]
            strip(mesh, line, row)
            line = row

    def posts(self, anchors):
        # Old WSP discarded the 32 mm uprights. Keep their six-sided
        # section and parent them to the original handrail on that side.
        for u in (-1.91, 1.91):
            for d, y, h, r in model.stair_posts(self.base, self.length):
                # Section.wire uses Blender's orthogonal to +Z, i.e.
                # (1,1,0)/sqrt(2), and winds bottom-to-top outwards.
                base = [self.world(u+r*cos(t), y, d-r*sin(t)) for t in
                        (tau*(i/6+1/8) for i in range(7))]
                for a, b in zip(base, base[1:]):
                    yield anchors[u > 0], [b+[0, h, 0], a+[0, h, 0], a, b], list(RAIL)

    def feet(self, site, fragments):
        # The courtyard's two alternating paving tones cover both flanks.
        # A tree well, lawn or changed panel is not a replacement witness.
        frame = site.meta["frame"]
        colours, points = fragments["ink"], fragments["p"]
        paved = ((colours == [156, 151, 142, 0]).all(1) | (colours == [170, 167, 160, 0]).all(1))
        apron = points[paved & (abs(points[:, :, 1]-(BASE+.054)) < .003).all(1)]
        apron = apron[np.cross(apron[:, 1]-apron[:, 0], apron[:, 2]-apron[:, 0])[:, 1] > 0]
        edge = np.roll(apron, -1, axis=1)-apron
        for x, first, last in APRONS[self.src]:
            for z in range(first, last+1, 2):
                col, row = (x-frame["x"])//2, (z-frame["z"])//2
                k = col + row*frame["cols"]
                old = int(site.grid[k])
                side = edge[:, :, 2]*(x-apron[:, :, 0])-edge[:, :, 0]*(z-apron[:, :, 2])
                if frame["cell"] != 2 or not 185 <= old <= 201 or not (side >= -.00001).all(1).any():
                    raise ValueError(f"stale lecture paving {x}/{z}/{old}")
                # Stay 14 mm below the paving. The nearest tree well
                # (707,554) is on an untouched grid row.
                if old < 201:
                    yield [k, old, 201]


def nearby(site, x, z, radius):
    # Bound memory even for a full-campus capture.
    for i, (_, ox, _, oz, q, *_) in enumerate(site.frames):
        if max(abs(x-ox), abs(z-oz)) <= radius+32768*q and q <= .004:
            span = site.rows(i)
            yield i, span, site.faces[span]


def visible(site, flight):
    x, _, z = flight.origin
    for i, span, tris in nearby(site, x, z, 7):
        close = (np.abs(tris["p"][:, 0, 0]-x) < 7) & (np.abs(tris["p"][:, 0, 2]-z) < 7)
        if not np.any(close):
            continue
        matches = np.flatnonzero(close)
        selected = tris[matches]
        for offset in matches[flight.steps(selected["p"], selected["ink"])]:
            at = int(span.start+offset)
            if site.ids[at] != int(site.faces[at]["face"]):
                raise ValueError("derived lecture stair")
            yield i, at


def contacts(site, flights):
    tape = np.memmap(site.capture/"active.bin", mode="r", dtype="<f4").reshape(-1, 3, 3)
    start = 0
    for name, count, family, floor in read(site.capture/"active.json"):
        points = tape[start:start+count]
        start += count
        if floor or family not in ("wall-urban", "wall-urban_near"):
            continue
        for f in flights:
            x, _, z = f.origin
            if not np.any((abs(points[:, 0, 0]-x) < 7) & (abs(points[:, 0, 2]-z) < 7)):
                continue
            for j in np.flatnonzero(f.steps(points)):
                cm = np.rint(points[j].astype(float)*100).astype(int)
                yield [name, int(j), cm.ravel().tolist(), (cm+SHIFT).ravel().tolist()]


def stamp(rows):
    n = 0
    for row in sorted(rows):
        for value in row:
            n = (31*n+int(value)) & 0xffffffff
    return len(rows), n


def fingerprints(faces, walls):
    values = defaultdict(list)
    for page, chunk, frag, face, ink, old in faces:
        values[f"{page}/{chunk}/{frag}"].append([face, *ink, *old])
    for name, face, old, _ in walls:
        values[name].append([face, *old])
    return {key: stamp(rows) for key, rows in sorted(values.items())}


def east_faces(site):
    return np.concatenate([rows for _, _, rows in nearby(site, 771.81, 587.21, 34)])


def east_terrace(site):
    return lecture_terrace.entrance(site, east_faces(site))


def east_court_edge(site):
    return lecture_terrace.court_edge(east_faces(site))


def lecture_halls(site):
    flights = [Flight(src, False) for src in HALLS]
    previous = [Flight(src, True) for src in HALLS]
    triangles, grades, terrain, posts, witness = [], [], [], [], []
    states = set()
    for f, old in zip(flights, previous):
        original, corrected = list(visible(site, old)), list(visible(site, f))
        if bool(original) == bool(corrected):
            raise ValueError(f"unknown lecture alignment {f.src}/{len(original)}/{len(corrected)}")
        states.add(bool(original))
        frame = old if original else f
        anchors, tops = {}, defaultdict(list)
        for i, at in original or corrected:
            p, c, _, frag, *_ = site.blocks[i]
            face = int(site.ids[at])
            address = [p, c, frag, face]
            sample, ink = site.sample(i, at)
            coords = frame.local(site.faces[at]["p"])
            if tuple(ink) == CAP and np.ptp(coords[:, 1]) < .001:
                j = round(coords[:, 2].min()/.282)
                if abs(coords[0, 1]-(f.base+.032)*(1-j/f.n)) < .0045:
                    tops[j].append(address)
            if tuple(ink) == RAIL:
                anchors.setdefault(bool(coords[0, 0] > 0), address)
            if original:
                witness.append([*address, ink, sample])
                delta = SHIFT*.01/site.frames[i][4]
                new = np.array(sample).reshape(3, 3)+np.rint(delta).astype(int)
                if abs(new).max() >= 32768 or not np.allclose(delta, np.rint(delta)):
                    raise ValueError(f"lecture outside local frame {address}")
                terrain.append([*address, sample, new.ravel().tolist()])
        if sorted(tops) != list(range(f.n)) or any(len(top) != 2 for top in tops.values()) or len(anchors) != 2:
            raise ValueError(f"missing lecture step/rail {f.src}/{sorted(tops)}")
        if f.src == HALLS[0]:
            anchor = min(tops[0])
        if original:
            posts.extend(f.posts(anchors))
        fragments = np.concatenate([rows for _, _, rows in nearby(site, f.x, f.z, 25)])
        f.support(triangles, fragments)
        grades.extend(f.feet(site, fragments))
    if len(states) != 1:
        raise ValueError("mixed lecture generations")
    legacy = states.pop()
    walls = list(contacts(site, previous if legacy else flights))
    if legacy:
        if anchor != ANCHOR or fingerprints(witness, walls) != LEGACY:
            raise ValueError(f"changed lecture source {anchor} {fingerprints(witness, walls)}")
    else:
        if len(walls) != 208 or any(contacts(site, previous)):
            raise ValueError("stale lecture contact tape")
        walls = []
    return dict(host=HOST, source=SOURCE, anchor=anchor, fillCM=303, triangles=triangles,
                coarse=grades, terrain=terrain, walls=walls, posts=posts)


# Hash the ordered (ordinal, ink, raw corners) per WSP fragment and
# (active ordinal, world cm) per wall page, before applying any change.
LEGACY = {
    "c6161f8a926b3d01/5/4524": (38, 2635042564),
    "c6161f8a926b3d01/10/5699": (197, 1379072331),
    "c6161f8a926b3d01/36/10308": (300, 1656916110),
    "d810aa6d7dcbda68/10/8709": (44, 216451925),
    "d810aa6d7dcbda68/18/22380": (60, 977805587),
    "dc4caa23e1656a29/48/11692": (1, 3346107537),
    "surface.wall-urban.21.17": (1, 789801968),
    "surface.wall-urban.22.17": (71, 698120972),
    "surface.wall-urban.23.17": (104, 3471101214),
    "surface.wall-urban_near.22.17": (16, 4182152076),
    "surface.wall-urban_near.23.17": (16, 2245467409),
}


def validate(site, part):
    """Require the entire signed pair, including the contact tape."""
    rows = []
    if part["host"] != HOST or part["anchor"] != ANCHOR or part["source"] != SOURCE:
        raise ValueError("unknown lecture stair host")
    for p, c, f, j, old, new in part["terrain"]:
        i, at = site.face([p, c, f, j])
        rows.append([p, c, f, j, site.sample(i, at)[1], old])
        delta = (np.asarray(new)-old).reshape(3, 3)*site.frames[i][4]
        if not np.allclose(delta, SHIFT*.01):
            raise ValueError("non-rigid lecture change")
    if fingerprints(rows, part["walls"]) != LEGACY:
        raise ValueError("incomplete lecture change")
