# SPDX-License-Identifier: GPL-3.0-only
"""Close measured returns on the original Songshan 11 turf faces.

The long cuts join chains of shorter grass edges. The western cut
also meets a regraded path. Keep the original top, normals and pick parent.
Coordinates are in whole millimetres in this WSP block.
"""
import numpy as np


def boundary(a, b, faces):
    """Clip the oppositely directed edge chain to the actual host span."""
    axis = (b - a)[::2]
    length = np.linalg.norm(axis)
    if not length:
        raise ValueError("empty verge span")
    segments = []
    for tri in faces:
        for p, q in zip(tri, np.roll(tri, 1, axis=0), strict=True):
            xz = (np.array([p, q]) - a)[:, ::2]
            if np.max(np.abs(xz @ [-axis[1], axis[0]])) > .71 * length:
                continue
            start, end = xz @ axis / (length * length)
            lo, hi = max(start, 0.), min(end, 1.)
            if hi - lo < .00001:
                continue
            u = (np.array([lo, hi]) - start) / (end - start)
            pair = p + u[:, None] * (q - p)
            pair[:, ::2] = np.rint(pair[:, ::2])
            segments.append((lo, hi, pair))
    segments.sort(key=lambda r: r[0])
    result = []
    for _, _, (p, q) in segments:
        if result and not np.array_equal(result[-1], p):
            raise ValueError("overlapping or incomplete verge chain")
        result.extend([q] if result else [p, q])
    if (len(result) < 2 or not np.array_equal(result[0][::2], a[::2])
            or not np.array_equal(result[-1][::2], b[::2])):
        raise ValueError("open verge endpoint")
    return np.array(result)


def rim_faces(a, b, path):
    """Join the whole original edge to the graded rim, no rounded T-joints."""
    rim = np.rint(boundary(a, b, path)).astype(int)
    if len(rim) != 4:
        raise ValueError("changed path rim")
    ring = np.vstack([b, rim[::-1]])
    sides = [[q, p, a] for p, q in zip(ring[:-1], ring[1:], strict=True)]
    rise = np.cross(b - a, [0, 1, 0])
    if min(np.dot(np.cross(p - a, q - a), rise) for q, p, _ in sides) <= 0:
        raise ValueError("path no longer above turf")
    return sides


def grass_faces(a, b, grass):
    """Retain the top chord. Round the sides towards the inside of the
    original turf to avoid opening a sub-millimetre slit at a short edge.
    """
    short = boundary(a, b, grass)
    if len(short) != len(grass) + 1:
        raise ValueError("changed grass chain")
    axis = 0 if a[0] != b[0] else 2
    if not np.all(short[:, 2 - axis] == a[2 - axis]):
        raise ValueError("off-axis grass chain")
    t = (short[:, axis] - a[axis]) / (b[axis] - a[axis])
    h = a[1] + t * (b[1] - a[1])
    if max(abs(h - short[:, 1])) > 20:
        raise ValueError("unrelated verge elevations")
    # The ordering can reverse within a millimetre of a shared endpoint.
    # Bound both profiles on each real interval without crossing the sides.
    low, high = [np.rint(short).astype(int) for _ in range(2)]
    low[:, 1] = np.floor(np.minimum(h, short[:, 1]) + 1e-7)
    high[:, 1] = np.ceil(np.maximum(h, short[:, 1]) - 1e-7)
    sides = []
    for i in range(len(short) - 1):
        p, q = low[i:i + 2]
        r, s = high[i:i + 2]
        sides.extend([[p, r, q], [q, s, r]])
    return sides


def end_faces(a, b, c, road, grass):
    """The grass grid continues under the path past the L-shaped cut.
    Close that last segment to the measured height of the paving above.
    """
    from southwest import level

    line = grass.reshape(-1, 3)
    foot = line[(line[:, 0] == a[0]) & (line[:, 2] < a[2])]
    if len(foot) != 1 or a[2] - foot[0, 2] > 125:
        raise ValueError("missing verge end")
    p = foot[0]
    r = p.copy()
    value = level(road.astype(float), p[None].astype(float))[0]
    if not 0 < value - p[1] < 30:
        raise ValueError("verge end outside path")
    r[1] = np.ceil(value)
    q = np.rint(boundary(c, a, grass)[-1]).astype(int)
    s = np.rint(boundary(a, b, road)[0]).astype(int)
    return [[p, r, q], [q, s, r]]


def close_verges(record, surface, index, hard, final, parents, turf, soil, lawn):
    page, chunk, rows = record["vergeEdges"]
    slot = index[page, chunk]

    def row(group, face):
        choices = np.flatnonzero((surface.chunks[group] == slot) & (surface.ordinal[group] == face))
        if len(choices) != 1:
            raise ValueError("missing path neighbour")
        return choices[0]

    def mm(m):
        return np.rint(m * 1000).astype(int)

    for host, edge, garden, road in rows:
        k = row(turf, host)
        if surface.frames[slot][4] != .001 or not np.array_equal(soil[k], lawn[k]):
            raise ValueError("altered verge parent")
        top = mm(soil[k])
        neighbours = [row(turf, j) for j in garden]
        for j in neighbours:
            if not np.array_equal(soil[j], lawn[j]):
                raise ValueError("changed verge neighbour")
            # Sign the read-only neighbour, including its third corner.
            yield turf[j], soil[j], soil[j][None]
        grass = mm(lawn[neighbours])
        sides = grass_faces(top[edge], top[(edge + 1) % 3], grass)
        if road is not None:
            ribbon = mm(final[parents == row(hard, road)])
            sides.extend(rim_faces(top[0], top[1], ribbon))
            sides.extend(end_faces(*top, ribbon, grass))
        yield turf[k], soil[k], np.array([top, *sides]) / 1000
