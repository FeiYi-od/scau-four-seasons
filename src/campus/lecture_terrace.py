# SPDX-License-Identifier: GPL-3.0-only
"""TS-004, east lecture hall. Recover the walk from the installed WSP.

The district catalogue associates map way 205495143 with the fourth
teaching building. Its later granite plinth replaces clocktower.room's
third stair. The day60/terrace script is not in the public tree. The
input below is the present geometry, not an unverified reconstruction
of that script or a field survey. Material names for the two flights
are pavement and terrace (addons/kit/finish60.py).
"""
import numpy as np
from scipy.spatial import cKDTree

# page, chunk, fragment, first top triangle, finish, ordered source stamp
NORTH = ("595642edea0d8482", 4, 2361, 3596, "958e8400", 3104892838)
SOUTH = ("13cbf0019aaa2b2e", 6, 10117, 626, "d3cec000", 1611473848)
CENTRE = np.array([771.81, 5.618, 587.21])
CORE = "9da09b00"
COURT_EDGE = 783.84  # first R74.3 paving slab; metres in world X
# Existing paving under the toe and immediately alongside its enclosing
# cheeks. The west grey slab also carries the original seat in front of
# the north flight. Continue the approach to the seat and its two pairs
# of soles, keeping the tree well (779,555) and its grid triangle fixed.
PAVING = [
    (["9c978e00", "aaa7a000"], [(774, 564, 564), (776, 556, 564), (778, 558, 564),
                                (780, 558, 564), (782, 552, 566), (784, 554, 562)]),
    (["b6b5b000", "abaea900", "b3b4b300", "b9b9b100", "afaeaa00", "b4b2ab00"],
     [(776, 610, 612), (778, 610, 616), (780, 608, 618), (782, 608, 616), (784, 612, 616)]),
]


def station(xyz):
    """A visible top consists of two triangles sharing one diagonal."""
    points, n = np.unique(xyz.reshape(-1, 3), axis=0, return_counts=True)
    normals = np.cross(xyz[:, 1]-xyz[:, 0], xyz[:, 2]-xyz[:, 0])
    if (sorted(n) != [1, 1, 2, 2] or np.ptp(points[:, 1]) > .001
            or np.any(normals[:, 1] < .7)):
        raise ValueError("invalid TS-004 stone")
    return points.mean(axis=0), points


class Flight:
    def __init__(self, site, spec):
        page, chunk, fragment, first, finish, expected = spec
        strips, raw = [], []
        for i in range(22):
            triangles = []
            for face in (first-4*i, first-4*i+1):
                block, j = site.face([page, chunk, fragment, face])
                local, ink = site.sample(block, j)
                if bytes(ink).hex() != finish:
                    raise ValueError("changed TS-004 tread material")
                raw.append([face, *ink, *local])
                triangles.append(site.faces[j]["p"].astype(float))
            strips.append(station(np.asarray(triangles)))
        stamp = 0
        for row in sorted(raw):
            for value in row:
                stamp = (stamp*31+value) & 0xffffffff
        if stamp != expected:
            raise ValueError("changed TS-004 source corners")
        centres = np.array([p for p, _ in strips])
        direction, self.origin = np.polyfit(np.arange(22), centres, 1)
        dx, dz = direction[::2]/np.linalg.norm(direction[::2])
        self.axes = np.array([[dz, 0, -dx], [0, 1, 0], [dx, 0, dz]])
        offsets = self.local(np.array([q for _, q in strips]))
        self.half = float(np.median(np.abs(offsets[:, :, 0])))-.012
        self.levels = self.local(centres)[:, 1:]
        self.length = self.levels[-1, 1]
        self.mouth = []
        if (not np.allclose(np.diff(self.levels[:, 0]), .1634, atol=.003)
                or abs(self.levels[-1, 0]-CENTRE[1]) > .003):
            raise ValueError("lost TS-004 sill")

    def local(self, p):
        return (p-self.origin*[1, 0, 1]) @ self.axes.T

    def world(self, u, y, d):
        return self.origin*[1, 0, 1]+np.array([u, y, d]) @ self.axes

    def split(self, a, b):
        u, _, d = self.local(a)
        v, _, e = self.local(b)
        if max(abs(d-self.length), abs(e-self.length)) < 1.8:
            for side in (-self.half, self.half):
                if min(u, v) < side < max(u, v):
                    yield (side-u)/(v-u)

    def join(self, point):
        u, _, d = self.local(point)
        if abs(u) <= self.half+.00001 and abs(d-self.length) < .4:
            # Part of the top cap rests on the rim. End both supports
            # along the same line and store each contact face once.
            p = self.world(u, CENTRE[1], max(self.length, d))
            self.mouth.append(p)
            return p
        return point

    def extend(self, mesh):
        top = sorted(self.mouth, key=lambda p: self.local(p)[0])
        lateral = self.local(top)[:, 0]
        if not np.allclose(lateral[[0, -1]], [-self.half, self.half]):
            raise ValueError("unseated TS-004 stair")
        # All 22 centres are collinear, so keep one grade. Rounding a
        # separate edge per tread to centimetres produces abrupt changes
        # at the risers. Leave 30 mm on the last cap to weld the rim.
        for y, d in [[CENTRE[1], self.length-.03], self.levels[0], [2.02, -.32]]:
            row = [self.world(u, y, d) for u in lateral]
            for a, b, c, e in zip(top, top[1:], row, row[1:]):
                mesh.extend([[a, b, c], [c, b, e]])
            top = row


def solid(fragments, colour, height, rx, rz, phase):
    """Require all 96 corners, including the half-sector offset at the cap."""
    take = (fragments["ink"] == list(bytes.fromhex(colour))).all(1)
    points = fragments["p"][take]
    points = points[(np.abs(points[:, :, 1]-height) < .003).all(1)]
    t = (np.arange(96)+phase)*np.pi/48
    ring = np.array([CENTRE[0]+rx*np.cos(t), np.full(96, height), CENTRE[2]-rz*np.sin(t)]).T
    if not len(points) or cKDTree(points.reshape(-1, 3)).query(ring)[0].max() > .0045:
        raise ValueError("changed TS-004 foundation")
    return ring


def approach(site, fragments):
    frame = site.meta["frame"]
    for finishes, columns in PAVING:
        take = np.zeros(len(fragments), dtype=bool)
        for colour in finishes:
            take |= (fragments["ink"] == list(bytes.fromhex(colour))).all(1)
        p = fragments["p"][take]
        p = p[(abs(p[:, :, 1]-2.024) < .003).all(1)]
        p = p[np.cross(p[:, 1]-p[:, 0], p[:, 2]-p[:, 0])[:, 1] > 0]
        edge = np.roll(p, -1, axis=1)-p
        for x, first, last in columns:
            for z in range(first, last+1, 2):
                k = (x-frame["x"])//2 + (z-frame["z"])//2*frame["cols"]
                old = int(site.grid[k])
                side = edge[:, :, 2]*(x-p[:, :, 0])-edge[:, :, 0]*(z-p[:, :, 2])
                if frame["cell"] != 2 or not 177 <= old < 201 or not (side >= -.00001).all(1).any():
                    raise ValueError(f"stale TS-004 paving {x}/{z}/{old}")
                yield [k, old, 201]


def seat_layer(site, block, pair, delta):
    strip = []
    for face in pair:
        _, j = site.face([*block, face+delta])
        if bytes(site.faces[j]["ink"]).hex() != "d3cec000":
            raise ValueError("changed TS-004 seating stone")
        strip.append(site.faces[j]["p"])
    p = np.asarray(strip, dtype=float)
    return station(p[:, ::-1] if delta else p)


def seating(site, fragments):
    """Top stones and the two matching horizontal faces of their solid
    backing. The fixed seating is above these slabs, not another floor.
    Read both chunks: the row at x=767.834 is a real page seam.
    """
    cores = fragments["p"][(fragments["ink"] == list(bytes.fromhex("a19f9600"))).all(1)]
    cores = cores[np.ptp(cores[:, :, 1], axis=1) < .001].astype(float)
    stations = []
    for page, chunk, fragment, first, second, n in (
        ("595642edea0d8482", 7, 8505, 3554, 3601, 12),
        ("d810aa6d7dcbda68", 21, 27692, 5840, 5869, 7),
    ):
        for i in range(n):
            block = [page, chunk, fragment]
            pair = [first+4*i, second+4*i]
            top, points = seat_layer(site, block, pair, 0)
            bed, below = seat_layer(site, block, pair, -1)
            x0, x1 = points[0, 0], points[-1, 0]
            shape = np.array([[x, z] for x in [x0, x1] for z in [575., 599.42]])
            same = (np.abs(cores[:, :, 0].min(1)-x0) < .001) & (np.abs(cores[:, :, 0].max(1)-x1) < .001)
            sides = cores[same]
            if (len(sides) != 4 or abs(x1-x0-1.038) > .001 or abs(top[1]-bed[1]-.039) > .0015
                    or not np.allclose(points[:, ::2], shape, atol=.0002, rtol=0)
                    or not np.array_equal(points[:, ::2], below[:, ::2])):
                raise ValueError("unseated TS-004 slab")
            for y, direction in ((CENTRE[1], -1), (bed[1], 1)):
                pair = sides[(np.abs(sides[:, :, 1]-y) < .001).all(1)]
                if len(pair) != 2 or not np.array_equal(station(pair[:, ::direction])[1][:, ::2], below[:, ::2]):
                    raise ValueError("missing TS-004 seating fill")
            stations.append([top[0], top[1]])
    tops = [5772, 5924, 6078, 6230, 6384, 6538, 6690, 6844, 6996, 7150,
            7302, 7456, 7608, 7760, 7914, 8066, 8220, 8372, 8526]
    if not np.allclose(stations, [[779.771-1.038*i, y/1000] for i, y in enumerate(tops)],
                       atol=.0002, rtol=0):
        raise ValueError("shifted TS-004 seating")
    return np.asarray(stations)


def auditorium(site, fragments, rim):
    """Triangulate the open ring only; never leave a parallel floor under
    the solid seats. Keep the real side walls and a grade through the row
    centres, meeting the lobby at the foot and levelling at the top stone.
    """
    rows = seating(site, fragments)
    start, end = rows[0, 0]+.519, rows[-1, 0]-.519
    corners = np.array([[x, CENTRE[1], z] for x in (start, end) for z in (575., 599.42)])
    ring = np.asarray(rim)
    next_ring = np.roll(ring, -1, axis=0)
    nearest = cKDTree(corners).query((ring+next_ring)/2)[1]
    mesh = [[a, b, corners[i]] for a, b, i in zip(ring, next_ring, nearest)]
    joins = [j for j, i in enumerate(nearest) if i != nearest[j-1]]
    if len(joins) != 4:
        raise ValueError("invalid TS-004 seating perimeter")
    for j in joins:
        mesh.append([ring[j], corners[nearest[j]], corners[nearest[j-1]]])
    edges = [[start, CENTRE[1]], rows[0], rows[-1], [end, rows[-1, 1]]]
    for (x, y), (u, h) in zip(edges, edges[1:]):
        a, b = [[x, y, z] for z in (575., 599.42)]
        c, d = [[u, h, z] for z in (575., 599.42)]
        mesh.extend([[c, b, a], [d, b, c]])
    # Check the actual packed centimetres. A reversed fan or a missed
    # corner must not create a pocket underneath a valid slab.
    packed = np.rint(np.round(mesh, 3)*100).astype(np.int64)
    areas = np.cross(packed[:, 1]-packed[:, 0], packed[:, 2]-packed[:, 0])[:, 1]
    border = np.rint(np.round(ring, 3)*100).astype(np.int64)
    expected = np.cross(border, np.roll(border, -1, axis=0))[:, 1].sum()
    if np.any(areas <= 0) or areas.sum() != expected:
        raise ValueError("folded or incomplete TS-004 seating")
    return mesh


def entrance(site, fragments):
    """The two openings lead onto one continuous load-bearing plate.
    Do not cut out the open doorways, replace the walls, or detach the
    raked auditorium seating from the floor below it.
    """
    flights = [Flight(site, s) for s in (NORTH, SOUTH)]
    edge = outline(fragments)
    rim = []
    for a, b in zip(edge, np.roll(edge, -1, axis=0)):
        for t in [0., *sorted(s for f in flights for s in f.split(a, b))]:
            point = a+(b-a)*t
            for f in flights:
                point = f.join(point)
            rim.append(point)
    mesh = auditorium(site, fragments, rim)
    for f in flights:
        f.extend(mesh)
    # 1.708 m underside to 8.526 m high stone, outward-rounded to cm.
    return dict(host="campus.plot.205495146", key="205495143",
                source="src/campus/lecture_terrace.py#entrance", anchor=list(NORTH[:4]),
                fillCM=682, triangles=np.round(mesh, 3).tolist(), coarse=list(approach(site, fragments)))


def outline(fragments):
    """Two cuts at the exact R74.3 paving edge. Share the same vertices
    on both sides so centimetre packing cannot open a diagonal seam.
    """
    solid(fragments, CORE, 1.708, 20.44, 22.82, 0)
    solid(fragments, CORE, 5.554, 20.441, 22.821, .5)
    edge = solid(fragments, "b0aa9f00", 5.617, 20.459, 22.839, .5)
    edge[:, 1] = CENTRE[1]
    rim = []
    for a, b in zip(edge, np.roll(edge, -1, axis=0)):
        rim.append(a)
        if min(a[0], b[0]) < COURT_EDGE < max(a[0], b[0]):
            point = a + (b-a) * ((COURT_EDGE-a[0])/(b[0]-a[0]))
            point[0] = COURT_EDGE
            rim.append(point)
    if len(rim) != 98:
        raise ValueError("missing TS-004 court seam")
    return np.asarray(rim)


def court_edge(fragments):
    """Order the contiguous east arc from the north shoulder to the south."""
    rim = outline(fragments)
    side = rim[rim[:, 0] >= COURT_EDGE]
    side = side[np.argsort(side[:, 2])]
    if not np.all(side[[0, -1], 0] == COURT_EDGE) or not np.all(np.diff(side[:, 2]) > 0):
        raise ValueError("disconnected TS-004 court seam")
    return side
