# SPDX-License-Identifier: GPL-3.0-only
"""Return the cut lips of surveyed pavement to their own original chords.

An integer hull inside a model reservation can approach a donor by less
than a quantum without lying on its exact line. Keep the whole original
footprint and mask. A measured height step needs an upright here too.
"""

from hashlib import sha256

import numpy as np

from game_relief import packed
from profile_courses import check_sides
from rim_geometry import SCALE, Unbound, outside, sample, side_faces, vertices

# Opening ID -> course owner and digest of mask, donors and first-pass patch.
# Huashan 19, both stair sides of Huashan 5 and the Wenshi lawn.
CUTS = {
    "709bdd74d6b50ced": (451, "e982be2cbd04cc39378ff21b"),
    "5a6cf9db68c1345f": (59, "2c9f474bab38a7006bdf217c"),
    "24a2987aadc413ab": (2, "74524e1c90da0c5473009792"),
    "1d4084ff247e727a": (1134, "f9ff76fccf8efb9724c79178"),
}


def lips(patch):
    """Directed outer edges, never an interior triangulation diagonal."""
    edges = {}
    for tri in patch:
        for i in range(3):
            edge = tri[[i, (i + 1) % 3]]
            key = tuple(sorted(map(tuple, edge)))
            if key in edges:
                edges[key] = None
            else:
                edges[key] = edge
    return [e for e in edges.values() if e is not None]


def mate(edge, line, unit):
    a, b = line
    v = b - a
    w = edge - a
    den = v[::2] @ v[::2]
    at = w[:, ::2] @ v[::2]
    if not 0 <= at[1] < at[0] <= den:
        return
    # Both points lie inside the void, within one station of the same
    # chord. Reject transversal mask ends and already exact contacts.
    gap = w[:, 0] * v[2] - w[:, 2] * v[0]
    if max(gap) > 0 or min(gap) >= 0 or min(gap) ** 2 > den * unit**2:
        return
    # The tangent of the deviation must stay below one percent.
    if 100 * abs(gap[0] - gap[1]) > at[0] - at[1]:
        return
    y = a[1] + v[1] * (at / den)
    heights = edge[:, 1]
    delta = heights - y
    if max(abs(delta)) <= unit:
        return
    if (np.prod(delta) < 0 and min(abs(delta)) > 1e-8) or max(abs(delta)) > 0.26 * SCALE:
        raise Unbound("new crossing on a clipped edge")
    return outside(y, heights, unit)


def upright(edge, levels):
    a, b = edge[:, 1]
    patch = side_faces(edge, [levels[0], b], [a, levels[1]])
    normal = np.cross(patch[:, 1] - patch[:, 0], patch[:, 2] - patch[:, 0])
    if not len(patch) or not normal.any(1).all() or normal[:, 1].any():
        raise Unbound("folded cut edge")
    return patch


def returns(tape, index, row, source, expected):
    from ground_rims import outline

    loop = vertices(outline(row))
    owner, departing, arriving, stamp = tape.locate(index, loop)
    hosts = [i for i in owner if tape.parent[i] == source and tape.order[i] == source]
    if stamp != row[1] or len(hosts) != 1:
        raise Unbound("lost cut owner")
    host = hosts[0]
    k = tape.chunk[host]
    frame = tape.frames[k]
    prior = tape.patches.get(k, {}).get(host)
    signed = [row, tape.p[owner].tolist(), tape.paint[owner].tolist(), frame[:5], prior]
    if frame[6] or sha256(packed(signed)).hexdigest()[:24] != expected:
        raise Unbound("changed cut profile " + row[0])
    origin = np.array(frame[1:4]) * SCALE
    unit = round(frame[4] * SCALE)
    tops = np.asarray(prior).reshape(-1, 3, 3) * unit + origin
    normals = np.cross(tops[:, 1] - tops[:, 0], tops[:, 2] - tops[:, 0])
    edges = lips(tops[normals[:, 1] > 0])
    ends = np.roll(loop, -1, axis=0)
    starts = np.column_stack([loop[:, 0], departing, loop[:, 1]])
    stops = np.column_stack([ends[:, 0], np.roll(arriving, -1), ends[:, 1]])
    donors = np.stack([starts, stops], axis=1)
    pending = []
    for edge in edges:
        options = [y for line in donors if (y := mate(edge, line, unit)) is not None]
        if not options:
            continue
        if len(options) != 1:
            raise Unbound("ambiguous cut contact")
        points = sample(edge)
        if np.max(abs(tape.check(points) - points[:, 1])) > 0.04 * SCALE:
            raise Unbound("unsupported cut")
        delta = upright(edge, options[0]) - origin
        panel, remainder = np.divmod(delta, unit)
        if remainder.any() or panel.min() < -32768 or panel.max() > 32767:
            raise Unbound("invalid cut frame")
        pending.append(((edge[:, ::2].ravel(), expected), host, panel, tape.hits[index]))
    if not pending:
        raise Unbound("missing cut lips")
    return pending


def close(tape, sites, done):
    pending = []
    for index, row in enumerate(sites):
        if row[0] in CUTS:
            pieces = returns(tape, index, row, *CUTS[row[0]])
            done[row[0]]["faces"] += sum(len(p) for _, _, p, _ in pieces)
            pending.extend(pieces)
    # Check both the original WSP and every return emitted so far.
    check_sides(tape, pending)
    for _, host, panel, _ in pending:
        tape.add(host, panel)
