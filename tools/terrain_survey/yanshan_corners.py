# SPDX-License-Identifier: GPL-3.0-only
"""Close the L-shaped joints where Yanshan's planted strips meet the tiles.

The short outer lawn edges end partway along a long tile. Across each
corner the dense and sparse banks also have different subdivisions.
Only add vertical faces, ending at the real retaining wall or the shared
grass vertex. All coordinates in the solver are native WSP integers.
"""

from hashlib import sha256

import numpy as np

from yanshan_bank import BANK, side

# Short frontage, inside and outside profiles, wall panel (if any), and
# the mm digest of all these original parents in increasing ordinal order.
CORNERS = {
    BANK: [
        (1250, [567, 601, 650], [1250], 1313, "8ac8a81689d8d830cb65ee07c5bc0a1bec4a45bde90e3b85caeea233aa1be4b3"),
        (1249, [1106, 1156, 1188], [1249, 1246], 1301, "6234d6146753e7e79e7893eb2363e0f831e4ac96f22cabd58f8be6afa43f17c9"),
    ],
    ("db327f2c07a2981a", 3, 306): [
        (1788, [218], [1789, 1790, 1782, 1783], 1907, "e1c7881fb4bf2fcfbe47b404744d5e630402c230f4c7d5c6f5f3f3e06a2b3e56"),
        (1787, [650], [1787, 1792], 1899, "47ecb0782b1c76bbe770f038afc2f0c97118751f9c57706e64728da2e7ced155"),
    ],
    ("db327f2c07a2981a", 10, 3273): [
        (546, [490, 526], [546, 548], None, "1a8152aec4f9528e6f8b9371f83500d529095155030718eefac9049e24d28244"),
    ],
    ("db327f2c07a2981a", 18, 7564): [
        (1084, [991, 1023, 1059], [1084, 1082], 1146, "7209cac995cea1defdda796dbc18d445c1441cd5ede2dfdb9ca843f9162f55f3"),
    ],
}


def join(a, b, c, d):
    """Split at a profile crossing rather than making a folded quad."""
    u, v = c[1] - a[1], d[1] - b[1]
    if u * v < 0:
        mid = np.rint(a + (b - a) * (u / (u - v))).astype(int)
        return [[mid, a, c], [b, mid, d]]
    return side(a, b, c, d) if u or v else []


def fill(front, inner, outer, wall, deck):
    x = inner[0, 0]
    z = inner[0, 2]
    # The first edge goes from the cut to an existing sidewalk corner.
    (end,) = front[(front[:, 0] != x) & (front[:, 2] == z)]
    height = deck[:, :, 1][(deck[:, :, 0] == end[0]) & (deck[:, :, 2] == z)]
    if not len(height) or not np.array_equal(outer[0], front[(front[:, 0] == x) & (front[:, 2] == z)].squeeze()):
        raise ValueError("unbound Yanshan corner")
    foot = end.copy()
    foot[1] = np.floor(height.min() + 1e-8)
    if wall is None:
        if not np.array_equal(inner[-1], outer[-1]):
            raise ValueError("unterminated Yanshan bank")
        stop = inner[-1, 2]
    else:
        a, b = wall[:2]
        t = (x - a[0]) / (b[0] - a[0])
        stop = int(np.ceil(a[2] + t * (b[2] - a[2])))
        if not 0 < t < 1 or stop <= z or stop > min(inner[-1, 2], outer[-1, 2]):
            raise ValueError("detached Yanshan wall")
    faces = join(inner[0], foot, outer[0], end)
    # Merge both sets of breakpoints and keep the original slopes on
    # either side of the seam. The inner course may change sides.
    breaks = np.unique(np.r_[inner[:, 2], outer[:, 2], stop])
    at = breaks[breaks <= stop]

    def sample(line):
        y = np.interp(at, line[:, 2], line[:, 1])
        return np.column_stack([np.full(len(at), x), np.rint(y).astype(int), at])

    left, right = sample(inner), sample(outer)
    for i in range(1, len(at)):
        faces.extend(join(left[i - 1], left[i], right[i - 1], right[i]))
    result = np.array(faces)
    # Face the road along X, then face the lower bed along Z.
    if end[0] < x:
        result[:2] = result[:2, ::-1]
    else:
        result[2:] = result[2:, ::-1]
    normal = np.cross(result[:, 1] - result[:, 0], result[:, 2] - result[:, 0])
    if np.any(normal[:, 1]) or np.any(~normal.any(1)) or np.any(normal[:2, 2] >= 0):
        raise ValueError("invalid Yanshan vertical joint")
    return result


def close_corners(key, raw, ordinal, ids, frame, deck, fan, pending):
    step = frame[4]
    origin = frame[1:4]
    hard = np.round((deck - origin) / step, 6)
    edge = int(round(hard[:, :, 2].max()))
    edits = {r[0]: r for r in pending}
    claimed = {r[0] for r in fan[7]} | {q // 8 for q in fan[6]}
    for host, left, right, wall, stamp in CORNERS[key]:
        faces = sorted({host, *left, *right} | ({wall} if wall is not None else set()))
        rows = ids[np.isin(ordinal[ids], faces)]
        mm = np.rint(raw["p"][rows].astype(float) * 1000).astype("<i4")
        expected = [[126, 119, 106, 41] if index == wall else [153, 183, 97, 4] for index in faces]
        if (
            not np.array_equal(ordinal[rows], faces)
            or not np.array_equal(raw["face"][rows], faces)
            or not np.array_equal(raw["ink"][rows], expected)
            or claimed.intersection(faces)
            or host in edits
            or left[0] not in edits
            or sha256(mm.tobytes()).hexdigest() != stamp
        ):
            raise ValueError("changed Yanshan corner")
        source = dict(zip(faces, np.rint((mm * .001 - origin) / step).astype(int), strict=True))
        xs, count = np.unique(source[left[0]][:, 0], return_counts=True)
        (x,) = xs[count == 2]

        def profile(chain):
            points = np.vstack([np.reshape(edits[k][2], (-1, 3)) if k in edits else source[k] for k in chain])
            line = np.unique(points[(points[:, 0] == x) & (points[:, 2] >= edge)], axis=0)
            line = line[np.argsort(line[:, 2])]
            if line[0, 2] != edge or (np.diff(line[:, 2]) <= 0).any():
                raise ValueError("ambiguous Yanshan corner")
            return line

        front = source[host]
        patch = fill(front, profile(left), profile(right), source.get(wall), hard)
        # Only the inner cut owns the joint. The short frontage is also
        # incident on the next strip's existing automatic returns.
        edits[left[0]][2].extend(patch.ravel().tolist())
