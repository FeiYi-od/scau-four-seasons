# SPDX-License-Identifier: GPL-3.0-only
"""Resolve coincident architectural planes on export, without a depth bias.

A slab and the ceiling hung below it, or a brick shell and a stone return,
can own exactly the same plane. Keep the finish in the shared area and
triangulate the remainder in the source UV frame. This affects the GLB
only. Floor, step and railing contacts come from the uncut source solids.
"""
from collections import defaultdict

import numpy as np
import shapely as sh


def clear_tower(p,uv,stair):
    # Trim the end bay of the rotunda inside the main stair enclosure.
    # The survey model built these two wings independently. The final
    # pilotis, soffit and arc shell must stop within the connecting walls.
    margin = stair['wall_t'] / 2
    bounds = [(1, stair['y0']+margin, 1), (0, stair['x1']-margin, -1),
              (0, stair['x0']+margin, 1), (1, stair['y1']-margin, -1)]
    hit = np.ones(len(p), dtype=bool)
    for i, b, sign in bounds:
        hit &= ((p[:, :, i]-b)*sign > 0).any(1)
    if not hit.any():
        return p, uv
    out = []
    for tri in np.concatenate([p[hit], uv[hit]], axis=2):
        poly = list(tri)
        for i, b, sign in bounds:
            inner, outer = [], []
            for j, v in enumerate(poly):
                u = poly[j-1]
                a, d = (u[i]-b)*sign, (v[i]-b)*sign
                if a*d < 0:
                    cross = u + (v-u)*(a/(a-d))
                    inner.append(cross)
                    outer.append(cross)
                if d <= 0:
                    outer.append(v)
                if d >= 0:
                    inner.append(v)
            for j in range(1, len(outer)-1):
                out.append([outer[0], outer[j], outer[j+1]])
            poly = inner
            if len(inner) < 3:
                break
    if not out:
        return p[~hit], uv[~hit]
    r = np.array(out)
    a,b,c = r[:, :, :3].round(5).transpose(1,0,2)
    r = r[np.linalg.norm(np.cross(b-a,c-a),axis=1)>1e-10]
    return np.vstack((p[~hit], r[:,:,:3])), np.vstack((uv[~hit], r[:,:,3:]))


def order(key):
    collection, name, *_ = key
    # The public-facing finish precedes a host slab. Detail can cover a
    # finish (e.g. handrail sockets, landing trim) but never erase it all.
    detail = any(word in name for word in ('frame', 'sill', 'skirting', 'coping', 'nosing', 'light', 'trim'))
    return (not detail, not collection.startswith(('11', '12', '13', '16')), 'core' in name)


def overlaps(points):
    # Vertex precision must match the final glTF position stream. Rounded
    # lattice coordinates make straight, shared diagonal edges exact.
    p = np.rint(points * 100000)
    for axis in range(3):
        ids, = np.where(np.ptp(p[:, :, axis], axis=1) == 0)
        if len(ids) < 2:
            continue
        planes = p[ids, 0, axis]
        axes = [(axis+1) % 3, (axis+2) % 3]
        polys = sh.polygons(p[ids][:, :, axes])
        left, right = sh.STRtree(polys).query(polys)
        keep = (left < right) & (planes[left] == planes[right])
        left, right = left[keep], right[keep]
        areas = sh.area(sh.intersection(polys[left], polys[right]))
        # Tolerate only rounding slivers at a clipped diagonal (< 1 mm²).
        by_face = defaultdict(list)
        for a, b in zip(left[areas > 1e4], right[areas > 1e4]):
            by_face[b].append(a)
        for b, covers in by_face.items():
            yield ids[b], axes, polys[b], polys[sorted(covers)]


def carve(parts):
    keys = sorted(parts, key=order)
    p = np.vstack([parts[k][0] for k in keys])
    uv = np.vstack([parts[k][1] for k in keys])
    edited = {}
    for i, axes, face, cover in overlaps(p):
        remaining = face.difference(sh.union_all(cover))
        cut = []
        for tri in sh.get_parts(sh.constrained_delaunay_triangles(remaining)):
            if tri.area > 10:
                cut.append(np.asarray(tri.exterior.coords)[:3])
        if not cut:
            edited[i] = None
            continue
        # Recover barycentric weights. Reverse a split triangle if necessary
        # so front/back lighting and the original material UVs are preserved.
        xy = np.asarray(face.exterior.coords)[:3]
        base = xy[1:] - xy[:1]
        weights = (np.array(cut)-xy[0]) @ np.linalg.inv(base)
        backwards = np.linalg.det(weights[:, 1:]-weights[:, :1]) < 0
        weights[backwards] = weights[backwards, ::-1]
        xyz = (weights @ (p[i, 1:]-p[i, :1]) + p[i, 0]).round(5)
        coords = weights @ (uv[i, 1:]-uv[i, :1]) + uv[i, 0]
        valid = np.linalg.norm(np.cross(xyz[:, 1]-xyz[:, 0], xyz[:, 2]-xyz[:, 0]), axis=1) > 1.e-10
        edited[i] = (xyz[valid], coords[valid]) if valid.any() else None
    offset = 0
    for key in keys:
        points, tex = parts[key]
        rows = []
        for j in range(len(points)):
            if offset+j not in edited:
                rows.append((points[j:j+1], tex[j:j+1]))
            elif edited[offset+j] is not None:
                rows.append(edited[offset+j])
        offset += len(points)
        if rows:
            parts[key] = tuple(np.concatenate(batch) for batch in zip(*rows))
        else:
            del parts[key]
    return len(edited)
