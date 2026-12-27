# SPDX-License-Identifier: GPL-3.0-only
"""Join the west lip of the Qilin underpass to its signed approach.

The first cross section of the landscape strand is over the earlier
asphalt. Their 208 mm centre step was also imprinted on the survey grid.
Only the first wearing course, its closing edge and the one interior
vertex of the approach may move. Keep both welded kerbs, both retaining
walls, the soffit and all higher crossings in their original positions.
"""

import json
from hashlib import sha256

import numpy as np
import shapely as sh
from review_plantings import planes

SOURCE = "tools/terrain_survey/qilin_portal.py#fit"
PAGE, CHUNK, FRAGMENT = "ee2b5d48a328e41b", 6, 2803
RAW = "fb31b33e970bb52747d097e5de0b63a226db54d8ed20aa4d42f3c8b1fbbd18a9"
FACES = (546, 547, 555, 556, 557, 653, 658, 660, 661, 663, 666, 925, 927, 928, 929, 930, 954, 957, 958, 959)
# Old vertices in world millimetres. Duplicate copies in neighbouring
# triangles, including the visible headwall, must move together.
LIP = np.array(
    [
        [435700, -12109, -188000],
        [434700, -11864, -190700],
        [436100, -11880, -186500],
        [437400, -11874, -182300],
        [436050, -11869, -186500],
    ]
)
# XZ in metres, previous survey centimetres, upper asphalt triangle.
BED = (
    (436, -190, -1193, 660),
    (434, -188, -1210, 546),
    (436, -188, -1186, 660),
    (438, -188, -1195, 658),
    (436, -186, -1211, 557),
    (438, -186, -1194, 661),
    (436, -184, -1210, 557),
    (438, -184, -1193, 661),
)


def profile(mm):
    """Resolve the two untouched approach edges on this 1 mm page."""

    def fixed(x, z):
        y = np.unique(mm[(mm[:, :, 0] == x) & (mm[:, :, 2] == z), 1])
        if len(y) != 1:
            raise ValueError("missing Qilin approach corner")
        return int(y[0])

    north, south = fixed(435200, -190000), fixed(436900, -183000)
    # The skew cut runs across the old crown. Allow 14 mm at its elevated
    # northern corner and 5 mm at the south to clear the entire overlap.
    # Tuck the separate, 50 mm offset closing edge below the new crown.
    target = [south - 3, north + 14, south + 5, south + 5, south - 7]
    new = mm.copy()
    for point, y in zip(LIP, target, strict=True):
        take = (mm == point).all(2)
        if not take.any():
            raise ValueError("missing Qilin lip")
        new[take, 1] = y
    return new


def section(site):
    i = site.index[PAGE, CHUNK]
    if site.blocks[i][2:5] != [0, FRAGMENT, 960] or site.frames[i][4] != 0.001 or site.frames[i][6]:
        raise ValueError("changed Qilin portal fragment")
    ids = [site.face([PAGE, CHUNK, FRAGMENT, face])[1] for face in FACES]
    signed = [[face, *site.sample(i, k)] for face, k in zip(FACES, ids, strict=True)]
    if sha256(json.dumps(signed, separators=(",", ":")).encode()).hexdigest() != RAW:
        raise ValueError("changed Qilin portal source")
    old = np.rint(site.faces["p"][ids].astype(float) * 1000).astype(int)
    new = profile(old)
    if np.count_nonzero(old != new) != 24 or not (new != old).any((1, 2)).all():
        raise ValueError("incomplete Qilin portal weld")
    return i, ids, signed, new * 0.001


def fit(site):
    i, _, signed, new = section(site)
    return [
        [PAGE, CHUNK, FRAGMENT, face, old, site.local(i, p).ravel().tolist()]
        for (face, old, _), p in zip(signed, new, strict=True)
    ]


def carry(site, i, p):
    """Use the very same adjusted triangles for the yellow strand."""
    if site.blocks[i][:2] == [PAGE, CHUNK]:
        _, ids, _, xyz = section(site)
        p[np.asarray(ids) - site.rows(i).start] = xyz


def samples(xz, top):
    if not sh.covers(sh.polygons(top[:, :, ::2]), sh.points(xz)).all():
        raise ValueError("Qilin support left its source asphalt")
    return np.rint((planes(top) * np.c_[xz, np.ones(len(xz))]).sum(1) * 100).astype(int)


def contact(capture):
    # The active contact ordinal counts only installed faces. Reject a
    # changed portal, even if the WSP and survey happened to be unchanged.
    rows = json.loads((capture / "active.json").read_bytes())
    at = [i for i, row in enumerate(rows) if row[0] == "surface.wall-ground.13.-6"]
    if len(at) != 1 or rows[at[0]][1:] != [43, "wall-ground", False]:
        raise ValueError("changed Qilin portal contact")
    offset = (sum(row[1] for row in rows[: at[0]]) + 40) * 36
    part = np.memmap(capture / "active.bin", mode="r", offset=offset, dtype="<f4", shape=(3, 9))
    if np.rint(part.astype(float) * 100).astype(int).tolist() != [
        [43740, -1245, -18230, 43740, -1187, -18230, 43605, -1216, -18650],
        [43470, -1244, -19070, 43605, -1187, -18650, 43605, -1216, -18650],
        [43605, -1187, -18650, 43470, -1186, -19070, 43470, -1244, -19070],
    ]:
        raise ValueError("changed Qilin portal contact face")


def grid(site):
    contact(site.capture)
    _, _, _, p = section(site)
    x, z, old, faces = np.array(BED).T
    frame = site.meta["frame"]
    if (frame["x"], frame["z"], frame["cell"], frame["cols"]) != (-1600, -1152, 2, 1601):
        raise ValueError("changed Qilin survey lattice")
    keys = (z - frame["z"]) // 2 * frame["cols"] + (x - frame["x"]) // 2
    new = samples(np.c_[x, z], p[[FACES.index(face) for face in faces]])
    if (site.grid[keys] != old).any() or (new == old).any() or abs(new - old).max() > 16:
        raise ValueError("stale Qilin portal survey")
    return np.c_[keys, old, new].tolist()
