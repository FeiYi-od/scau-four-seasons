# SPDX-License-Identifier: GPL-3.0-only
"""Return the stone walk to the lowered bank at the Huashan arch.

The survey lowered grass 79 under hsarch-banks. Its other edge is exposed
along slab 156. Both originally used the same two endpoints. The seven
subedges must remain on that line even on the 2 mm WSP grid.
"""

import numpy as np

from paved_walks import read_faces


def close(turf, slab, pieces):
    """Work in the shared fragment's integer units. Keep the entire top."""
    a, b = turf[:2]
    if not np.array_equal(slab[1:], [b, a]):
        raise ValueError("unmatched Huashan walk and turf")
    delta = (b - a)[::2]
    steps = np.gcd.reduce(abs(delta))
    if steps != 50 or len(pieces) != 13:
        raise ValueError("different Huashan bank subdivision")
    # The independently rounded interpolants can lie on either side of
    # the true rim. Choose the nearest *collinear* grid points instead.
    old = np.rint(np.linspace(a[::2], b[::2], 8)).astype(np.int64)
    stations = np.rint(np.linspace(0, steps, 8)).astype(np.int64)
    new = a[::2] + stations[:, None] * (delta // steps)
    fitted = pieces.copy()
    chain = []
    for src, dst in zip(old, new, strict=True):
        where = (pieces[:, :, ::2] == src).all(2)
        levels = np.unique(pieces[:, :, 1][where])
        if len(levels) != 1:
            raise ValueError("split or missing Huashan bank vertex")
        fitted[:, :, 0][where], fitted[:, :, 2][where] = dst
        chain.append([dst[0], levels[0], dst[1]])
    chain = np.array(chain)
    start = fitted.reshape(-1, 3)
    end = np.roll(fitted, -1, axis=1).reshape(-1, 3)
    for u, v in zip(chain[:-1], chain[1:], strict=True):
        if np.count_nonzero((start == u).all(1) & (end == v).all(1)) != 1:
            raise ValueError("missing directed Huashan turf edge")
    depth = a[1] + (b[1] - a[1]) * stations / steps - chain[:, 1]
    if not np.array_equal(chain[-1], b) or depth[:-1].min() <= 0 or depth.max() > 51:
        raise ValueError("Huashan kerb outside surveyed depth")
    # Use the original straight edge once, in reverse. Split the exposed
    # end vertically so the fan contains an even number of extra faces.
    mid = (a + chain[0]) // 2
    sides = np.array([[a, chain[1], mid], [mid, chain[1], chain[0]],
                      *[[a, v, u] for u, v in zip(chain[1:-1], chain[2:], strict=True)]])
    normal = np.cross(sides[:, 1] - sides[:, 0], sides[:, 2] - sides[:, 0])
    upward = np.cross(fitted[:, 1] - fitted[:, 0], fitted[:, 2] - fitted[:, 0])[:, 1]
    if np.any(normal[:, 1]) or np.any(normal @ [delta[1], 0, -delta[0]] <= 0) or upward.min() <= 0:
        raise ValueError("folded Huashan bank or kerb")
    return fitted, np.concatenate(([slab], sides))


def align(surface, blocks, recipe, flags, reserved, rows, source, final, parents):
    """Bind the two parents before the ordinary clearance and fan checks."""
    slab_rows, top = read_faces(surface, blocks, [recipe], flags, reserved, ink=0)
    (slab, _, _), = slab_rows
    block = surface.chunks[slab]
    (key, _, section), = [row for row in rows if surface.chunks[row[0]] == block
                         and surface.ordinal[row[0]] == recipe["turf"]]
    _, x, y, z, q, *_ = surface.frames[block]
    if section.stop != section.start + 1 or q != .002:
        raise ValueError("different Huashan turf parent")
    use = parents == section.start
    fitted, patch = close(surface.local(key, source[section.start]), surface.local(slab, top[0]),
                          surface.local(key, final[use]))
    final[use] = fitted * q + [x, y, z]
    return slab_rows, patch * q + [x, y, z], np.zeros(len(patch), dtype=int)
