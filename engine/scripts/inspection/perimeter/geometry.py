# SPDX-License-Identifier: MIT
"""Double-sided segment queries in metres. Internal axes are east, north, up."""
from dataclasses import dataclass
import math

import numpy as np
import shapely as sh


@dataclass
class Perimeter:
    polygon: object
    xy: np.ndarray
    outward: np.ndarray
    lengths: np.ndarray
    ring: np.ndarray
    bed: float


def perimeter(site, step):
    """Split each straight edge exactly. Weight observations by length, never by count."""
    if not math.isfinite(step) or not .025 <= step <= .5:
        raise ValueError('Use a sample step between 0.025 and 0.5 m')
    t = site['placement']
    c = math.cos(t['angle']) * t['scale']
    s = math.sin(t['angle']) * t['scale']
    shift = np.array(t['translation'])
    shapes = [sh.make_valid(sh.Polygon(np.array(loop) @ [[c, s], [-s, c]] + shift[:2]))
              for loop in site['terrain']]
    area = sh.union_all(shapes)
    if area.is_empty or not area.is_valid or not area.area:
        raise ValueError('Invalid terrain polygon for ' + site['id'])
    rings = []
    for part in sh.get_parts(area):
        if part.geom_type != 'Polygon':
            continue
        for loop in (part.exterior, *part.interiors):
            points = sh.get_coordinates(sh.segmentize(loop, step))
            delta = np.diff(points, axis=0)
            lengths = np.linalg.norm(delta, axis=1)
            valid = lengths > 1e-8
            xy = ((points[:-1] + points[1:]) * .5)[valid]
            direction = delta[valid, ::-1] * [1, -1] / lengths[valid, None]
            if loop.is_ccw != (loop == part.exterior):
                direction *= -1
            rings.append(np.c_[xy, direction, lengths[valid], np.full(len(xy), len(rings))])
    samples = np.concatenate(rings)
    bed = shift[2] + min(f[0] for f in site['floors']) - .12
    return Perimeter(area, samples[:, :2], samples[:, 2:4], samples[:, 4],
                     samples[:, 5].astype(int), float(bed))


def cross2(a, b):
    return a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]


def highest(size, samples, heights, ids):
    """Maximum intercept and a reproducible primitive contributing that height."""
    result = np.full(size, -np.inf)
    np.maximum.at(result, samples, heights)
    winner = np.full(size, np.iinfo(np.int64).max, dtype=np.int64)
    same = heights == result[samples]
    np.minimum.at(winner, samples[same], ids[same])
    winner[~np.isfinite(result)] = -1
    return result, winner


def wall_tops(boundary, points, faces):
    """Intersect each sample normal with wall edges, including tapered triangles."""
    segments = points[faces][:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2, 3)
    ids = np.repeat(faces, 3)
    xy, direction = boundary.xy, boundary.outward
    heights = np.full(len(xy), boundary.bed)
    refs = np.full(len(xy), -1)
    if len(segments):
        index = sh.STRtree(sh.linestrings(segments[:, :, :2]))
        i, j = index.query(sh.box(*(np.c_[xy - .004, xy + .004].T)))
        a = segments[j, 0]
        delta = segments[j, 1] - a
        offsets = a[:, :2] - xy[i]
        den = cross2(direction[i], delta)
        den[abs(den) < 1.e-10] = np.nan
        u = cross2(offsets, direction[i]) / den
        along = cross2(offsets, delta) / den
        valid = (u >= -1e-7) & (u <= 1.0000001) & (abs(along) <= .004)
        z = a[:, 2] + delta[:, 2] * u
        cap, hit = highest(len(xy), i[valid], z[valid], ids[j[valid]])
        higher = cap > heights
        heights[higher] = cap[higher]
        refs[higher] = hit[higher]
    return heights, refs


def dot(a, b):
    return np.einsum('ij,ij->i', a, b)


class Rays:
    """One horizontal spatial index. Always test the original 3D faces, both sides."""
    def __init__(self, points):
        self.points = points
        lo, hi = points.min(1), points.max(1)
        self.zmin, self.zmax = lo[:, 2], hi[:, 2]
        self.index = sh.STRtree(sh.box(lo[:, 0], lo[:, 1], hi[:, 0], hi[:, 1]))

    def vertical(self, xy):
        i, j = self.index.query(sh.points(xy))
        a, b, c = self.points[j].transpose(1, 0, 2)
        b -= a
        c -= a
        d = xy[i] - a[:, :2]
        det = cross2(b, c)
        det[abs(det) < 1.e-10] = np.nan
        u, v = cross2(d, c) / det, cross2(b, d) / det
        inside = (u >= -1e-8) & (v >= -1e-8) & (u + v <= 1.00000001)
        z = a[:, 2] + u * b[:, 2] + v * c[:, 2]
        return i[inside], z[inside], j[inside]

    def clearance(self, xy, outward, z, rise, near, far):
        """Ray origin is the potential opening. Distances are horizontal metres."""
        if not near < 0 < far:
            raise ValueError('Segments must straddle the tested aperture')
        a, b = xy + outward * near, xy + outward * far
        i, j = self.index.query(sh.box(*np.c_[np.minimum(a, b), np.maximum(a, b)].T))
        low, high = z[i] + near * rise[i], z[i] + far * rise[i]
        possible = (np.minimum(low, high) <= self.zmax[j]) & (np.maximum(low, high) >= self.zmin[j])
        i, j = i[possible], j[possible]
        d = np.c_[outward[i], rise[i]]
        a, b, c = self.points[j].transpose(1, 0, 2)
        b -= a
        c -= a
        delta = np.c_[xy[i], z[i]] - a
        r, q = np.cross(d, c), np.cross(delta, b)
        det = dot(r, b)
        det[abs(det) < 1.e-10] = np.nan
        u, v, along = dot(delta, r) / det, dot(d, q) / det, dot(c, q) / det
        hit = ((u >= -1e-8) & (v >= -1e-8) & (u + v <= 1.00000001)
               & (along >= near) & (along <= far))
        behind = np.full(len(xy), -np.inf)
        before = np.full(len(xy), np.inf)
        negative = hit & (along < 0)
        positive = hit & (along >= 0)
        np.maximum.at(behind, i[negative], along[negative])
        np.minimum.at(before, i[positive], along[positive])
        return behind, before
