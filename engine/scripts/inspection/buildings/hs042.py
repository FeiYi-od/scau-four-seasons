# SPDX-License-Identifier: GPL-3.0-only
"""HS-042 south approaches, metres in the Blender export's unplaced Y-up glTF frame.

Run once per source primitive before the game's rigid transform. Recompute normals
for the sloped cheek walls and railings. The only textured primitive (1, 0) stays
in source order and is translated with its stone base, so the original UVs apply.
"""

import numpy as np

SOURCE = "25f97c72924775ed7b69c87bddbb2d107df181337839a96faa22fc323c3d1674"

# Half-open source triangle ranges, zero-based. Never include the surrounding
# road, lamp-posts, standalone lawns or palms. The red steps are independent
# runs, each 4 m clear, flanking the school plaque and its beds.
KEEP = {
    (1, 0): ((0, 2),),
    (1, 1): ((0, 10),),
    (5, 3): ((0, 12), (24, 36)),
    (6, 3): ((84, 108), (192, 216)),
    (6, 4): ((0, 72),),
    (6, 5): ((0, 352),),
    (6, 6): ((0, 12),),
}
COUNTS = {1: (2, 10), 5: (112, 1008, 9000, 60), 6: (12, 60, 80, 216, 168, 352, 1392, 24, 12)}

# Current 1 m bed survey 410842e46116. At each original fitting's anchor the
# ground is higher than the source forecourt (-1.45 m). Use one rigid shift
# per island. The landing remains at Y=0. These are local vertical offsets.
PLAQUE = 1.08994                       # (0, 41.84)
BEDS = (1.0985, 1.1226)                # (±5.875, 41.15), west then east
TOES = {8.66: (1.0784, 1.0801), 12.94: (1.0958, 1.0889)}  # (±X, 42.76)


def repair(node: int, primitive: int, triangles: np.ndarray) -> np.ndarray:
    """Filter this source's mixed site meshes. No mutation of input arrays."""
    if (node, primitive) == (9, 2):
        # White 9.1 covers the inner 2.35 m. Keep the outer 15 cm concrete
        # lip and every other face of the foundation, including its riser.
        if len(triangles) != 60 or not np.allclose(triangles[10:12, :, 1], 0):
            raise ValueError("HS-042: changed concrete sill")
        out = triangles.copy()
        edge = out[10:12, :, 2]
        edge[edge < 39.5] = 39.5
        return out
    if node not in COUNTS:
        return triangles
    key = node, primitive
    if len(triangles) != COUNTS[node][primitive]:
        raise ValueError("HS-042: changed source primitive " + str(key))
    if key not in KEEP:
        return triangles[:0]
    out = np.concatenate([triangles[lo:hi] for lo, hi in KEEP[key]])
    x, y, z = out.transpose(2, 0, 1)
    if node == 1 or key == (6, 6):
        y += PLAQUE
    elif key == (6, 3):
        # The seven lowest treads on each side are buried. Bring the top
        # tread back to the concrete lip and meet the second tread flush.
        z[np.isclose(z, 39.68, rtol=0, atol=.0001)] = 39.65
        z[np.isclose(z, 40.02, rtol=0, atol=.0001)] = 40.04
    else:
        for side, sign in enumerate((-1, 1)):
            u = sign * x
            bed = (u > 3.2) & (u <= 8.51)
            y[bed & (y > -1.49)] += BEDS[side]
            for offset, rise in TOES.items():
                face = (abs(u - offset) < .145) & (y > -1.44)
                y[face] += (z[face] - 39.45) * (rise[side] / (42.76 - 39.45))
    return out


def roof(part):
    """Trim the doubled return on both curved ends, retaining every roof contact."""
    from dataclasses import replace
    from .coplanar import _clip, audit

    # Each of the two ends has a lower and an upper fan. Its last two
    # triangles double back inside it. The exposed tips must survive.
    fans = {j: start for start in (0, 13, 56, 69) for j in (start + 11, start + 12)}
    t = part.triangles
    if part.key != "9.3" or len(t) != 172 or part.uv is None or part.colors is not None:
        raise ValueError("HS-042: changed curved roof")
    masks = {}
    for _, i, _, j, axis, opposed, _ in audit([part]):
        if not opposed or axis not in ("+y", "-y") or j not in fans or not fans[j] <= i < fans[j] + 11:
            raise ValueError("HS-042: unexpected roof overlap")
        # Only the downward-wound half of an overlap is trimmed. Upward
        # triangles are the original roof supports, in their original order.
        if axis == "+y":
            i, j = j, i
        masks.setdefault(i, []).append((part.key, j, t[j]))
    if sum(map(len, masks.values())) != 40:
        raise ValueError("HS-042: changed roof return")

    # The reversed returns share normals with their fans. Isolate just
    # those corners so both sides shade consistently after subtraction.
    corners = part.faces[list(fans)].ravel()
    faces = part.faces.copy()
    faces[list(fans)] = len(part.position) + np.arange(len(corners)).reshape(-1, 3)
    isolated = replace(part, faces=faces,
                       position=np.vstack((part.position, part.position[corners])),
                       normal=np.vstack((part.normal, -part.normal[corners])),
                       uv=np.vstack((part.uv, part.uv[corners])))
    trimmed, _ = _clip(isolated, masks)
    return trimmed
