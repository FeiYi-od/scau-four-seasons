# SPDX-License-Identifier: MIT
"""Separate elevation disagreements, actual horizontal gaps and line-of-sight witnesses."""
import numpy as np
import shapely as sh

from .geometry import highest, Rays, wall_tops
from .source import BED, RETAINING, DATUM


MIN_GAP = .025
EYE = 1.58
STANCES = (.85, 1.48, 2.30, 3.70)


def locate_rim(scene, rays, boundary):
    """Only measure a cut where we observe a matching outside face and inside bed."""
    xy, no, bed = boundary.xy, boundary.outward, boundary.bed
    p = scene.points
    floor = scene.swatch(BED) & (np.abs(p[:, :, 2] - bed).max(axis=1) < .004)
    wall = scene.swatch(RETAINING) & (abs(p[:, :, 2].min(axis=1) - bed) < .004)
    if not floor.any():
        raise ValueError('No matching bed. Recheck DS01 colours and site floor datum')
    cap, wall_ids = wall_tops(boundary, p, np.flatnonzero(wall))
    i, _, j = rays.vertical(xy - no * .005)
    covered = np.zeros(len(xy), dtype=bool)
    covered[i[floor[j]]] = True
    i, z, j = rays.vertical(xy + no * .005)
    # A reconstructed outside fragment inherits both paint and kind from ground.
    # The one repaint in retire.py changes grass into red paving. Test geometry
    # as well, otherwise lintels directly over a saw cut can become a "road".
    ground = scene.layer('ground')
    keys = scene.ink @ [1, 256, 65536] + scene.kind.astype(np.int64) * (1 << 24)
    brick = 168 + 125 * 256 + 107 * 65536
    matches = np.isin(keys[j], np.r_[keys[ground], brick])
    land = ground[j] | (scene.layer('site-base')[j] & matches)
    use = land & ~floor[j] & ~wall[j] & (scene.kind[j] < 10)
    i, z, j = i[use], z[use], j[use]
    points = p[j, :, :2]
    outside = ~sh.contains_xy(boundary.polygon, *points.mean(1).T)
    touches = sh.distance(boundary.polygon.boundary, sh.points(points)).min(axis=1) < .004
    keep = outside & touches & covered[i]
    rim, ids = highest(len(xy), i[keep], z[keep], j[keep])
    return cap, wall_ids, rim, ids


def witness(rays, boundary, indices, direction, gap):
    """Find a geometric camera placement. No controller or collision claims."""
    xy, normal = boundary.xy[indices], boundary.outward[indices] * direction
    target = gap[indices]
    behind, before = rays.clearance(xy, boundary.outward[indices], target,
                                    np.zeros(len(xy)), -.65, .40)
    valid = (behind < -.65) & (before > .40)
    eyes = np.full((len(xy), 3), np.nan)
    depth = np.zeros(len(xy))
    for step in STANCES:
        pos = xy + normal * step
        i, z, _ = rays.vertical(pos)
        below = z <= target[i] + .15
        foot = np.full(len(xy), -np.inf)
        lid = np.full(len(xy), np.inf)
        np.maximum.at(foot, i[below], z[below])
        np.minimum.at(lid, i[~below], z[~below])
        stand = valid & (lid - foot > 1.78) & (foot > boundary.bed - 5.)
        if not stand.any():
            continue
        rise = (foot[stand] + EYE - target[stand]) / step
        rear, front = rays.clearance(xy[stand], normal[stand], target[stand],
                                     rise, -3., step - .01)
        use = (rear < -.40) & (front > step - .01) & (-rear > depth[stand])
        chosen = np.flatnonzero(stand)[use]
        depth[chosen] = -rear[use]
        eyes[chosen] = np.c_[pos[chosen], foot[chosen] + EYE]
    return valid, depth, eyes


def spans(mask, rings):
    """Return connected runs. Close each individual ring, never bridge adjacent rings."""
    for ring in np.unique(rings):
        whole = np.flatnonzero(rings == ring)
        ids = whole[mask[whole]]
        if not len(ids):
            continue
        parts = np.split(ids, np.flatnonzero(np.diff(ids) > 1) + 1)
        if len(parts) > 1 and ids[0] == whole[0] and ids[-1] == whole[-1]:
            parts[0] = np.r_[parts.pop(), parts[0]]
        yield from parts


def three(point):
    x, north, z = point
    return [round(float(v), 5) for v in (x, z - DATUM, -north)]


def audit(site, scene, boundary):
    rays = Rays(scene.points)
    cap, walls, rim, face = locate_rim(scene, rays, boundary)
    weights, bed = boundary.lengths, boundary.bed
    seen = np.isfinite(rim)
    if not seen.any():
        raise ValueError('Cannot identify any cut edges for ' + site['id'])
    def metres(mask):
        return round(float(weights[mask].sum()), 3)
    report = dict(site=site['id'], name=site.get('name'), samples=len(weights),
                  perimeterM=metres(slice(None)), observedM=metres(seen),
                  unobservedM=metres(~seen), bedY=round(bed-DATUM, 5),
                  modes={}, segments=[])
    rows = []
    for label, delta, center, side in [('below', bed-rim, (bed+rim)/2, 1),
                                        ('above', rim-cap, (cap+rim)/2, -1)]:
        candidates = seen & (delta > MIN_GAP)
        ids = np.flatnonzero(candidates)
        valid = np.zeros(len(weights), dtype=bool)
        depth = np.zeros(len(weights))
        eyes = np.full((len(weights), 3), np.nan)
        if len(ids):
            valid[ids], depth[ids], eyes[ids] = witness(rays, boundary, ids, side, center)
        passed = depth > 0
        report['modes'][label] = dict(candidateM=metres(candidates), horizontalM=metres(valid),
                                      sightM=metres(passed), clear3mM=metres(depth > 3))
        def describe(i):
            return dict(sample=int(i), target=three([*boundary.xy[i], center[i]]),
                        eye=three(eyes[i]) if passed[i] else None,
                        deltaM=round(float(delta[i]), 5), groundY=round(float(rim[i])-DATUM, 5),
                        wallY=round(float(cap[i])-DATUM, 5), rimFace=scene.ref(face[i]),
                        wallFace=scene.ref(walls[i]), clear3m=bool(depth[i] > 3))
        for i in ids:
            rows.append(dict(site=site['id'], mode=label, horizontal=bool(valid[i]),
                             intervalM=round(float(weights[i]), 6), **describe(i)))
        for run in spans(passed, boundary.ring):
            middle = run[np.searchsorted(np.cumsum(weights[run]), weights[run].sum()/2)]
            report['segments'].append(dict(mode=label, lengthM=metres(run),
                                            maxDeltaM=round(float(delta[run].max()), 5),
                                            **describe(middle)))
    report['segments'].sort(key=lambda r: -r['lengthM'])
    return report, rows
