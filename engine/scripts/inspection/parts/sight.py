# SPDX-License-Identifier: MIT
"""Candidate-centred, floor-supported observers for read-only export inspection."""
import numpy as np

from ..shells import source_frames
from .basis import area


class Neighborhood:
    """Compact broadphase for the paired site's static blocker geometry."""
    def __init__(self, pair, site, frame):
        origin, step = frame[:2]
        groups = []
        for tag in ('site-' + site, 'site-base'):
            for _, q, centre, unit, rgb, kind in source_frames(pair, tag):
                if not (np.array_equal(centre, origin) and np.array_equal(unit, step)):
                    continue
                c = np.where(kind[:, None] >= 70, [133, 137, 135], rgb[:, 0]).astype('u1')
                groups.append((q, c))
        q, self.color = map(np.concatenate, zip(*groups))
        self.p = (q * step + origin).astype('f4')
        self.low = self.p.min(1)
        self.high = self.p.max(1)
        self.bands = []
        middle = (self.low[:, 0] + self.high[:, 0]) * .5
        radius = (self.high[:, 0] - self.low[:, 0]) * .5
        for ids in np.split(np.argsort(radius), np.searchsorted(np.sort(radius), [.3, 2, 8])):
            if len(ids):
                index = ids[middle[ids].argsort()]
                self.bands.append((radius[ids].max(), middle[index], index))

    def near(self, anchor, distance):
        picked = []
        for radius, x, index in self.bands:
            lo, hi = np.searchsorted(x, anchor[0] + (distance + radius) * np.array([-1, 1]))
            ids = index[lo:hi]
            use = (self.high[ids] >= anchor - distance).all(1) & (self.low[ids] <= anchor + distance).all(1)
            picked.append(ids[use])
        found = np.concatenate(picked)
        return self.p[found], self.color[found]


def candidates(p, active):
    """A large assembly may cover a whole floor. Select dense local groups."""
    v = p[active]
    centre, surface = v.mean(1), area(v)
    middle = np.average(centre, axis=0, weights=surface)
    if np.ptp(centre, axis=0).max() < 2:
        return [middle]
    _, ids = np.unique(np.floor((centre - centre.min(0)) / 1.5), axis=0, return_inverse=True)
    ids = ids.ravel()
    weight = np.bincount(ids, weights=surface)
    order = np.argsort(-weight, kind='stable')
    chosen = []
    for cell in order:
        sample = ids == cell
        point = np.average(centre[sample], axis=0, weights=surface[sample])
        if all(np.linalg.norm(point - old) > 2 for old in chosen):
            chosen.append(point)
        if len(chosen) == 2:
            break
    return chosen


def standing(p, anchor, bottom):
    """Require a solid supporting triangle and a clear vertical body envelope."""
    if not len(p):
        return []
    # All calculations are near the origin. No map-specific floor heights.
    p = p.astype('f8') - anchor
    lo, hi = p.min(1), p.max(1)
    normal = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    flat = (abs(normal[:, 1]) > .1) & (abs(normal[:, 1]) > .95 * np.linalg.norm(normal, axis=1))
    feet = flat & (lo[:, 1] < .12) & (hi[:, 1] > -3)
    ground, n = p[feet], normal[feet]
    views = []
    for radius in (1.05, 1.85):
        for theta in np.arange(8) * np.pi / 4:
            x, z = radius * np.array([np.cos(theta), np.sin(theta)])
            a = ground[:, :, 0] - x
            b = ground[:, :, 2] - z
            signed = a * np.roll(b, 1, axis=1) - b * np.roll(a, 1, axis=1)
            inside = (signed >= 0).all(1) | (signed <= 0).all(1)
            if not inside.any():
                continue
            y = ground[:, 0, 1] + (a[:, 0] * n[:, 0] + b[:, 0] * n[:, 2]) / n[:, 1]
            levels = np.unique(y[inside])
            for floor in levels[np.argsort(abs(levels + anchor[1] - bottom))]:
                if not -3 < floor < .12:
                    continue
                # Reject walls, furniture and overhead obstructions. AABB
                # rejection is conservative for diagonal or overhanging faces.
                blocked = ((lo[:, 0] < x + .16) & (hi[:, 0] > x - .16) &
                           (lo[:, 2] < z + .16) & (hi[:, 2] > z - .16) &
                           (lo[:, 1] < floor + 1.76) & (hi[:, 1] > floor + .09))
                if blocked.any():
                    continue
                views.append(dict(eye=(anchor + [x, floor + 1.6, z]).round(6).tolist(),
                                  target=anchor.round(6).tolist(), fov=62))
                break
    return views


def sample(context, p, c, ids, anchor):
    """Keep both observed neighbours and missing self-occluders."""
    nearby, colors = context.near(anchor, 4)
    extra = (ids > 0) & (p.min(1) <= anchor + 4).all(1) & (p.max(1) >= anchor - 4).all(1)
    if not extra.any():
        return None
    original = np.concatenate((nearby, p[extra]))
    views = standing(original, anchor, p[:, :, 1].min())
    if not views:
        return None
    buf = np.zeros((len(original), 44), 'u1')
    buf[:, :36] = np.ascontiguousarray(original - anchor, dtype='<f4').view('u1').reshape(-1, 36)
    buf[:len(nearby), 36:39] = colors
    buf[len(nearby):, 36:39] = c[extra]
    buf[len(nearby):, 40:42] = ids[extra, None].astype('<u2').view('u1')
    return views, buf
