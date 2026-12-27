# SPDX-License-Identifier: GPL-3.0-only
"""Cut a bed on the original WSP lattice, retaining every parent and verge."""

import itertools

import numpy as np
import shapely as sh
from stitch import odd


def area2(p):
    a, b, c = p
    return (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])


def recess(source, profile, depth):
    """Only the common footprint is inset. A returned bed has a bottom and
    sides even if the upper road page has not streamed in yet. All inputs
    are in integer units of the parent fragment, including the requested depth.
    """
    a = np.asarray(source, dtype=np.int64)
    if a.shape != (3, 3) or depth <= 0 or depth != round(depth) or not area2(a):
        raise ValueError("invalid inlay source")
    if not profile.is_valid or profile.area <= 0:
        raise ValueError("empty or folded paving profile")
    plane = sh.Polygon(a[:, ::2])
    inner = sh.intersection(plane, profile, grid_size=1)
    if not inner.area:
        return None
    if inner.equals(plane):
        out = a[None].copy()
        out[:, :, 1] -= int(depth)
        if np.max(abs(out)) > 32767:
            raise ValueError("inlay outside WSP frame")
        return out
    outer = sh.difference(plane, profile, grid_size=1)
    sign = area2(a)
    offset = np.array([0, depth, 0], dtype=np.int64)
    # Both owners share each cut. Recover Y on the original plane before
    # lowering one side, independent of input winding or triangle order.
    normal = np.cross(a[1] - a[0], a[2] - a[0])

    def point(x, z):
        x, z = int(x), int(z)
        d = (x - a[0, 0]) * normal[0] + (z - a[0, 2]) * normal[2]
        return np.array([x, int(np.rint(a[0, 1] - d / normal[1])), z])

    result = []
    for shape, drop in ((outer, 0), (inner, offset)):
        for tri in sh.get_parts(sh.constrained_delaunay_triangles(shape)):
            t = np.array([point(*q) for q in sh.get_coordinates(tri)[:3]]) - drop
            if area2(t) * sign < 0:
                t = t[[0, 2, 1]]
            if area2(t):
                result.append(t)
    # Only the shared cut is exposed. A source edge buried under the next
    # triangle must not sprout a duplicate wall inside the paving.
    if outer.area:
        joint = sh.intersection(sh.boundary(sh.get_parts(inner)), sh.boundary(outer), grid_size=1)
        # Use oriented inner rings for the winding of the side returns.
        shared = sh.union_all(joint)
        for poly in sh.get_parts(sh.orient_polygons(inner, exterior_cw=sign > 0)):
            if poly.area <= 0:
                continue
            for ring in [poly.exterior, *poly.interiors]:
                coords = sh.get_coordinates(ring)
                for start, end in itertools.pairwise(coords):
                    if not shared.covers(sh.LineString([start, end])):
                        continue
                    p, q = point(*start), point(*end)
                    result.extend([np.stack([p, q, q - offset]), np.stack([p, q - offset, p - offset])])
    projected = sum(abs(area2(t)) for t in result)
    if not result or abs(projected - abs(sign)) > 2 * plane.length or not odd(result):
        raise ValueError("incomplete or unaddressable paving bed")
    out = np.array(result, dtype=np.int64)
    if np.max(abs(out)) > 32767 or len(out) > 127:
        raise ValueError("inlay exceeds WSP frame or fan size")
    return out
