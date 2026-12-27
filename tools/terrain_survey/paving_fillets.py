# SPDX-License-Identifier: GPL-3.0-only
"""Return the edge of the Engineering 33 apron up to its two road profiles.

The original 491/492 stone surfaces are still present, below the grass. Close
only the narrow wedge between the raised asphalt, stone and earlier cap. Use
the exact existing stations and donor rather than a floating overlay.
"""

from hashlib import sha256

import numpy as np
import shapely as sh
from game_relief import packed
from rim_geometry import SCALE, Unbound

ASPHALT = ("47e72438f3984a44", 11)
STONE = ("0cbe0eeb08a75987", 51)
# Millimetres. The first and last legs include intermediate grade stations.
west_line = np.array(
    [
        [-1362000, -75600],
        [-1361730, -71010],
        [-1361730, -71000],
        [-1361776, -71000],
        [-1361776, -70986],
        [-1361770, -70862],
        [-1361800, -70500],
    ],
    dtype="i8",
)
DONOR = "9baa9bebef26495625b8357ac05d11a4fa06463bb2f8d6371628475b6416ac68"
APRON = "d1b840497b32b142efab44ccfc4e827da7bd9486d77a2227f7000bf5938e6db2"


def triangulate(neighbours):
    """Interpolate between original edges using no new or rounded vertices."""
    from paving_profiles import normal

    poly = sh.Polygon(west_line)
    verts = np.unique(neighbours.reshape(-1, 3), axis=0)
    xz = verts[:, ::2]
    path = []
    for a, b in zip(west_line, np.roll(west_line, -1, axis=0), strict=True):
        block = (xz - a) @ (b - a)
        ids = np.flatnonzero(
            (block >= 0) & (block < (b - a) @ (b - a)) & ((xz - a) @ [a[1] - b[1], b[0] - a[0]] == 0)
        )
        if not len(ids) or block[ids].min() or len(ids) != len(np.unique(block[ids])):
            raise Unbound("changed apron boundary")
        path.extend(verts[ids[np.argsort(block[ids])]])
    ring = np.array(path)
    if (
        len(ring) != 21
        or sha256(ring.astype("<i4").tobytes()).hexdigest()
        != "ac5c8f785a52f8fb33684d3f985af82dfbb21746cbea65760fedd6c4f37920af"
    ):
        raise Unbound("changed Engineering 33 profile stations")
    if sh.area(sh.intersection(sh.polygons(neighbours[:, :, ::2]), poly)).sum() > 0:
        raise Unbound("new surface occupies the apron")
    by_xz = {tuple(p[::2]): p for p in ring}
    parts = sh.get_parts(sh.constrained_delaunay_triangles(sh.Polygon(ring[:, ::2])))
    mesh = np.array([[by_xz[xy] for xy in face.exterior.coords[:3]] for face in parts])
    # Canonical order even if GEOS traverses the polygon the other way.
    flip = normal(mesh[:, :, ::2]) < 0
    mesh[flip] = mesh[flip, ::-1]
    order = np.lexsort((mesh[:, :, 2], mesh[:, :, 0]))[:, 0]
    mesh = mesh[np.arange(len(mesh))[:, None], (order[:, None] + np.arange(3)) % 3]
    mesh = mesh[np.lexsort(mesh.reshape(len(mesh), 9).T[::-1])]
    area = normal(mesh[:, :, ::2])
    if (
        len(mesh) != len(ring) - 2
        or area.min() <= 0
        or area.sum() != poly.area * 2
        or not sh.union_all(sh.polygons(mesh[:, :, ::2])).equals(poly)
    ):
        raise Unbound("incomplete paving return")
    return mesh


def close_end(roof, neighbours, apron, floor, q):
    """Square off the pointed green sliver at the junction with #550.

    Terminate on the *existing* vertical apron wall. Choose its closest
    native station past the bend, rounded down against the wall, and
    return the short exposed end below both old stone planes.
    """
    from math import gcd

    from paving_profiles import normal, skirt
    from review_plantings import planes

    def corner(mesh, xz):
        points = mesh.reshape(-1, 3)
        match = points[np.all(points[:, ::2] == xz, axis=1)]
        if not len(match) or np.ptp(match[:, 1]):
            raise Unbound("missing paving end station")
        return match[0]

    left = corner(roof, west_line[-1])
    start = corner(roof, west_line[-2])
    end = corner(apron, [-1361500, -65300])
    delta = end - start
    n = gcd(*map(int, delta[::2])) // q
    t = int(np.ceil((left[2] - start[2]) * n / delta[2]))
    tip = start + (delta * t // (n * q)) * q
    tri = np.array([left, tip, start])
    if (
        normal(tri[:, ::2]) != 19600
        or np.any(tip != [-1361750, 2028, -70450])
        or sh.area(sh.intersection(sh.polygons(neighbours[:, :, ::2]), sh.Polygon(tri[:, ::2]))).sum() > 0
    ):
        raise Unbound("changed road shoulder")
    # Both endpoints must be on the old stone, or the return could float.
    base = sh.union_all(sh.polygons(floor[:, :, ::2]))
    if not base.covers(sh.LineString(tri[:2, ::2])):
        raise Unbound("missing street below the return")
    y = np.c_[tri[:2, ::2], np.ones(2)] @ planes(floor).T
    low = (np.floor(y.min(1) / q).astype("i8") - 1) * q
    return tri, skirt(tri[:2], low)


def attach(scene, edits, tape, indices):
    from paving_profiles import inventory, ledger, normal
    from paving_soil import top

    donor = inventory(scene, [(*ASPHALT, 492), (*ASPHALT, 491)])
    if ledger(donor, [1]) != "b80f50947de12a22fb4e2421b514c139dd26b47bc6b1a90969a72aed6ac35392":
        raise Unbound("changed paving under the return")
    block = next((b for b in edits if tuple(b[:2]) == ASPHALT), None)
    cap = next((p for p in block[6] if p[0] == 492), None) if block else None
    if ledger(donor, [0]) != DONOR or sha256(packed(cap)).hexdigest() != APRON:
        raise Unbound("changed apron donor")
    x, y, z, step = donor.frames[donor.chunk[0]][1:5]
    origin = np.rint(np.array([x, y, z]) * 1000).astype("i8")
    q = round(step * 1000)
    before = np.array(cap[3]).reshape(-1, 3, 3) * q + origin
    deck = top(tape, indices) * 1000
    if not np.allclose(deck, deck.round(), atol=1e-6, rtol=0):
        raise Unbound("unexpected apron profiles")
    apron = before[normal(before[:, :, ::2]) > 0]
    neighbours = np.concatenate((apron, deck.round().astype("i8")))
    mesh = triangulate(neighbours)
    end, skirt = close_end(mesh, neighbours, apron, donor.p // (SCALE // 1000), q)
    mesh = np.concatenate((mesh, end[None]))
    levels = mesh.reshape(-1, 3) * (SCALE // 1000)
    poly = sh.union_all(sh.polygons(mesh[:, :, ::2] * (SCALE // 1000)))
    if (
        ASPHALT[0] in donor.reserved
        or STONE[0] in donor.reserved
        or len(donor.zones.query(poly, predicate="intersects"))
        or np.max(np.abs(donor.check(levels) - levels[:, 1])) > 0.04 * SCALE
    ):
        raise Unbound("invalid apron contact")
    mesh = np.concatenate((mesh, np.array(skirt)))
    patch = (mesh - origin) // q
    if np.any(patch * q + origin != mesh) or patch.min() < -32768 or patch.max() > 32767:
        raise Unbound("apron outside native lattice")
    donor.add(0, cap[3])
    if donor.commands() != [[*block[:6], [cap]]]:
        raise Unbound("stale apron")
    donor.add(0, patch)
    cap[:] = donor.commands()[0][6][0]
