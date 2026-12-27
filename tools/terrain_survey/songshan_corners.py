# SPDX-License-Identifier: GPL-3.0-only
"""Stitch the three planted stone aprons on Songshan residences 51, 54, 55.

The coarse stone still followed the old platform, up to 0.67 m above the
walkable ground. The adjoining fine lawn used both that height and the
new survey. Keep the porch wall, the real upper stairs and their supports
in place. Re-cut the signed ground triangles in their own millimetre grid.
"""

from collections import Counter
from hashlib import sha256
from math import gcd
from typing import NamedTuple

import numpy as np
import shapely as sh
from rim_geometry import SCALE, Unbound
from scipy.spatial import Delaunay
from survey import read

PAGE = "3017366fbec78485"
BOUNDS = ((-64, -104, -55, -99), (-27, -84, -21, -80), (-32, -112, -26, -107))


class Corner(NamedTuple):
    plot: str
    chunk: int
    first: int
    frame: tuple
    faces: tuple
    signature: str
    # A face and vertex index identify each common foot. All copies move.
    feet: tuple
    # Long side of stone and the grass triangle which stops short of it.
    lip: tuple
    # Original wall-ground toe(s) in world centimetres: x,z,X,Z,base,top.
    wall: tuple
    extension: tuple = ()

    @property
    def end(self):
        return (self.extension or self.wall)[2]


CORNERS = (
    Corner(
        "967559683", 6, 8726, (4188, -72, 15, -118),
        (37, 38, 39, 54, 272, 274, 293, 337, 348, *range(2045, 2054), 2056, 2059, 2069, 2070, 2072,
         2073, 2078, 2096, 2098, 2132, 2175, 2176, 2177, 2246, 2250, 2251, 2319, 3107, 3108, *range(3111, 3115)),
        "0101000ad30d6803d825ba84ac5fbbb6dabe161d39fbda048f7aad4248c052aa",
        ((37, 0), (37, 1), (2069, 1), (2073, 2), (2098, 2), (2175, 1), (2246, 1), (3107, 2),
         (2045, 0), (2045, 2), (2046, 2), (2048, 2), (2050, 2)),
        (293, 2, 3108), (-6041, -10354, -5842, -10399, 573, 756),
    ),
    Corner(
        "967559687", 17, 29623, (5550, -31, 10, -72),
        (181, 183, 184, 186, 784, 786, 787, 788, 866, 949, 950, 951, 952, 959, 962, 999, 1001, 1797, 1902,
         *range(3623, 3633), 3648),
        "dcf72da833e8fd17f1a3a8095e7713b30cb7ef8d4287c5fa12f4ffa60726c308",
        ((181, 0), (3631, 1), (784, 2), (788, 0), (3630, 1), (3625, 0), (950, 0), (3625, 1),
         (950, 2), (3624, 1), (952, 2), (999, 1), (3623, 2)),
        (183, 1, 3631), (-2559, -8396, -2362, -8440, 146, 311), (-2364, -8439, -2167, -8483, 48, 311),
    ),
    Corner(
        "967559686", 14, 24291, (4383, -24, 11, -113),
        (19, 120, 121, 122, *range(1736, 1746), 1752, 1754, 1790, 1842, 1843, 1845, 1846, 1877, 1887, 1888,
         2475, 2529, *range(2873, 2879), 2886, 2911, 2915, 2916, 2973, *range(3493, 3497), 3499, 3500, 3504, 3505),
        "8b444538e1a497bc3a3926d0805328fc21a6083108ec86bd2d82c1402f0040c6",
        ((19, 2), (3499, 2), (1887, 1), (1845, 2), (1842, 2), (1754, 2), (1745, 2), (1741, 1), (1744, 1),
         (1741, 2), (1739, 2), (1737, 2), (1736, 2), (3499, 1), (2874, 0), (2874, 2), (3494, 1), (2878, 0),
         (3493, 0), (2911, 1), (19, 0)),
        (121, 1, 3500), (-3207, -11125, -3009, -11169, 255, 441), (-3011, -11169, -2813, -11213, 130, 441),
    ),
)


def source(tape, corner):
    block = next((i for i, v in enumerate(tape.rows) if v[:2] == [PAGE, corner.chunk]), None)
    if (
        block is None or PAGE in tape.reserved or tape.rows[block][2:5] != [0, corner.first, corner.frame[0]]
        or tape.frames[block][:5] != [*corner.frame, 0.001] or tape.frames[block][6]
    ):
        raise Unbound("changed Songshan ground frame")
    ids = np.flatnonzero((tape.chunk == block) & np.isin(tape.order, corner.faces))
    ids = ids[np.argsort(tape.order[ids])]
    if (
        tape.order[ids].tolist() != list(corner.faces) or not np.array_equal(tape.parent[ids], tape.order[ids])
        or np.any(tape.p[ids] % 2)
    ):
        raise Unbound("missing Songshan ground parent")
    xyz = tape.p[ids] // 2
    records = np.column_stack((xyz.reshape(-1, 9), tape.order[ids], tape.paint[ids]))
    if sha256(records.astype("<i4").tobytes()).hexdigest() != corner.signature:
        raise Unbound("changed Songshan stone, grass or blend weights")
    return dict(zip(corner.faces, xyz, strict=True))


def validate_walls(folder):
    rows = read(folder / "active.json")
    raw = np.memmap(folder / "active.bin", mode="r", dtype="<f4").reshape(-1, 3, 3)
    start = 0
    found = set()
    for key, count, kind, support in rows:
        if kind == "wall-ground" and not support and key in {
            "surface.wall-ground.-2.-4", "surface.wall-ground.-1.-3", "surface.wall-ground.-1.-4"
        }:
            sides = np.rint(raw[start:start+count] * 100).astype("i8")
            found.update(tuple(v) for v in sides.reshape(-1, 9))
        start += count
    required = set()
    for corner in CORNERS:
        for side in filter(None, (corner.wall, corner.extension)):
            a, b, c, d, low, high = side
            required.add((a, low, b, c, high, d, c, low, d))
            required.add((a, low, b, a, high, b, c, high, d))
    if len(raw) != start or not required <= found:
        raise Unbound("changed Songshan porch wall")


def reach(xz, site):
    """Signed distance from the porch front. Keep the original sheltered side."""
    a, b, c, d = (v * 10 for v in site.wall[:4])
    x, z = xz.T
    across = ((z - b) * (c - a) - (x - a) * (d - b)) / np.hypot(c - a, d - b)
    return np.maximum(across, np.minimum(x - site.end * 10, across + 700))


def edges(loop):
    return zip(loop, loop[1:] + loop[:1], strict=True)


def stations(polygons):
    """Use identical stops on both sides of the T joints in the fine grass."""
    all_points = np.unique(np.vstack(list(polygons.values()))[:, ::2], axis=0)
    runs = {}
    for face, points in polygons.items():
        ring = []
        for a, b in edges(list(points[:, ::2])):
            u, v = b - a
            dx, dz = (all_points - a).T
            t = dx * u + dz * v
            idx = np.flatnonzero((dx * v == dz * u) & (t >= 0) & (t < u * u + v * v))
            ring.extend(map(tuple, all_points[idx[np.argsort(t[idx])]]))
        runs[face] = ring
    return runs


def triangulate(boundary, site, interior):
    shape = sh.Polygon(boundary)
    if not shape.is_valid or sh.is_ccw(shape.exterior):
        raise Unbound("invalid Songshan contour")
    if len(boundary) == 3:
        return np.array(boundary), np.array([[0, 1, 2]])
    xz = np.array(boundary)
    if interior and shape.area > 1600000:
        x, z, u, v = map(int, shape.bounds)
        grid = np.mgrid[x//600*600:u:600, z//600*600:v:600].reshape(2, -1).T
        inner = sh.contains_xy(shape.buffer(-135), *grid.T) & (reach(grid, site) > 0)
        xz = np.vstack([xz, grid[inner]])
    path = Delaunay(xz).simplices[:, ::-1]
    path = path[sh.contains_xy(shape, *xz[path].mean(1).T)]
    a, b = (xz[path[:, j]] - xz[path[:, 0]] for j in (1, 2))
    area = a[:, 1] * b[:, 0] - a[:, 0] * b[:, 1]
    if (area <= 0).any() or area.sum() != 2 * shape.area or len(np.unique(path)) != len(xz):
        raise Unbound("incomplete Songshan panel")
    path = np.take_along_axis(path, (path.argmin(1)[:, None] + np.arange(3)) % 3, axis=1)
    return xz, np.asarray(sorted(path.tolist()))


def fit(cells, site, grade):
    feet = {tuple(cells[f][i, ::2]) for f, i in site.feet}
    slab, side, grass = site.lip
    a, b = cells[slab][[side, (side + 1) % 3]]
    foot, mark = cells[grass][:2]
    if not np.array_equal(foot, b):
        raise Unbound("disconnected Songshan planting")
    polygons = cells.copy()
    polygons[slab] = np.insert(cells[slab], side + 1, mark, axis=0)
    strip = sh.Polygon(polygons[slab][:, ::2])
    old = sh.Polygon(cells[slab][:, ::2])
    if old.difference(strip).area > 0.001 or strip.area - old.area > 1300:
        raise Unbound("changed Songshan lip")
    loops = stations(polygons)
    donors = Counter(tuple(sorted(e)) for poly in loops.values() for e in edges(poly))
    west = tuple(sorted((tuple(a[::2]), tuple(mark[::2]))))
    known = {tuple(p[::2]): p[1] for tri in cells.values() for p in tri}
    result = {}
    for f, ring in loops.items():
        boundary, locked = [], {}
        own = {tuple(p[::2]): p[1] for p in cells[f]}
        for u, v in edges(ring):
            boundary.append(u)
            if u not in feet:
                locked[u] = own.get(u, known[u])
            key = tuple(sorted((u, v)))
            if donors[key] != 2 and key != west:
                continue
            # Only exact stations on the parent lattice. The old outside
            # endpoints belong to the next portion of the block.
            if not (u in feet or v in feet):
                continue
            # Subdivide in one direction even on a half-step tie.
            delta = np.array(key[1]) - key[0]
            total = gcd(*delta)
            parts = min(total, int(np.ceil(np.linalg.norm(delta) / 620)))
            # At 51 the 0.125 m planting grid crosses this oblique
            # apron. Retain all five native intervals along the lip.
            if site.chunk == 6 and key == west:
                if total != 5:
                    raise Unbound("changed Songshan west stations")
                parts = total
            stops = range(1, parts) if u == key[0] else range(parts - 1, 0, -1)
            for j in stops:
                boundary.append(tuple(key[0] + delta * round(j * total / parts) // total))
        interior = f in (slab, 37, 39, 54, 3108, 337, 348, 274, 272, 19,
                         120, 122, 3496, 3505, 181, 184, 186, 3629)
        xz, path = triangulate(boundary, site, interior)
        u = cells[f][0]
        delta = cells[f][1:] - u
        pitch = np.linalg.solve(delta[:, ::2].astype(float), delta[:, 1])
        prior = (xz - u[::2]) @ pitch + u[1]
        levels = grade(xz)
        # The 20 mm toe remains on the measured wall. Meet grade before
        # the actor's foot can reach the front of that wall.
        weight = np.clip((reach(xz, site) - 20) / 90, 0, 1)
        y = np.rint(np.round(prior + (levels - prior) * weight, 6)).astype("i8")
        for j, pt in enumerate(map(tuple, xz)):
            if pt in locked:
                y[j] = locked[pt]
            elif site.chunk == 14 and pt == tuple(cells[19][0, ::2]):
                # Two heights at (-26.2,-108). Retain the lower, .769 m
                # shared corner of the neighbouring lawn, not 1.139 m.
                y[j] = cells[19][0, 1]
        result[f] = np.column_stack([xz[:, 0], y, xz[:, 1]])[path]
    return result


def close_ends(faces, chunk):
    """Join the four split outer tips to their untouched neighbours.

    Only the last station differs. Turn down the upper turf to the exact
    lower endpoint. Keep both original elevations and zero plan area.
    """
    pairs = {6: ((3111, 38, 174), (39, 272, 25)), 17: ((3629, 184, 29),), 14: ((19, 122, 7),)}
    for high, low, step in pairs[chunk]:
        below = {(tuple(b[::2]), tuple(a[::2])): (b, a) for tri in faces[low] for a, b in edges(list(tri))}
        sides = []
        for tri in faces[high]:
            for a, b in edges(list(tri)):
                lower = below.get((tuple(a[::2]), tuple(b[::2])))
                if lower is not None and a[1] - lower[0][1] == step and b[1] == lower[1][1]:
                    sides.append([b, a, lower[0]])
        if len(sides) != 1:
            raise Unbound("changed Songshan outside tip")
        faces[high] = np.vstack((faces[high], sides))


def panels(tape):
    validate_walls(tape.folder)

    def grade(xz):
        # Match the lawn's 5 mm clearance under the walkable surface.
        return tape.bed(2 * xz) * 1000 / SCALE - 5

    for corner in CORNERS:
        cells = source(tape, corner)
        origin = np.asarray(corner.frame[1:]) * 1000
        groups = fit(cells, corner, grade)
        if corner.chunk == 6:
            import songshan_apron as apron
            adjacent = source(tape, corner._replace(faces=apron.NEIGHBOURS, signature=apron.SIGNATURE))
            apron.join(groups, cells, adjacent, grade)
        close_ends(groups, corner.chunk)
        for face, batch in groups.items():
            local = batch - origin
            if abs(local).max() >= 32768:
                raise Unbound("Songshan panel outside original lattice")
            yield PAGE, corner.chunk, face, local
