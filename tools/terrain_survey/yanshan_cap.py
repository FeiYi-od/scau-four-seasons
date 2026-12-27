# SPDX-License-Identifier: GPL-3.0-only
"""The five Yanshan Road coping stones beside dormitory 5.

makebeams() gives the uphill cut a 300 mm retaining wall, then a 340 mm
cap whose top is 75 mm above the masonry. Only the two upright sides of
the masonry made it into wall-ground. A foot can otherwise sink between
the two faces when stepping onto the wall from the higher lawn.
"""

from hashlib import sha256

import numpy as np

CAP = ("e05d06181054e78f", 13, 168)
WALL = ("db327f2c07a2981a", 3, 306)
SOURCE = "src/campus/terrain743/details.py#makebeams"
HOST = "campus.plot.969710168"
STAMP = "de7f5eb6dc9ace61cc290d0801a4947d0615356859e726babb19cad3a0fbfcf5"


def entrance(site):
    stamp = sha256()

    def points(address, indices):
        faces = []
        for face in indices:
            i, k = site.face([*address, face])
            coords, ink = site.sample(i, k)
            stamp.update(np.array(coords, "<i2").tobytes() + bytes(ink))
            faces.append(site.faces[k]["p"].astype(float))
        return np.round(faces, 3)

    caps = points(CAP, range(210, 240)).reshape(5, 6, 3, 3)
    walls = points(WALL, range(1895, 1915)).reshape(5, 4, 3, 3)
    if stamp.hexdigest() != STAMP:
        raise ValueError("changed Yanshan 5 coping or masonry")
    # Compare the real corners of both long sides. The neighbouring
    # wall ends deliberately overlap by 18 mm on each side of the join.
    top = caps[:, :2]
    a, b, c = top[:, 0].transpose(1, 0, 2)
    d = top[:, 1, 2]
    wall = walls[:, [1, 1, 3, 3], [2, 1, 2, 1]]
    offset = np.stack((a, b, c, d), axis=1)-wall
    # In each pair the same diagonal is shared by both triangles.
    if (not np.array_equal(top[:, 1, :2], top[:, 0, ::2])
            or not np.array_equal(b[:-1], a[1:]) or not np.array_equal(c[:-1], d[1:])
            or abs((c[:, 2]-b[:, 2])-.34).max() > .0011
            or abs((d[:, 2]-a[:, 2])-.34).max() > .0011
            or abs(offset[:, :, 0] - [-.018, .018, .018, -.018]).max() > .0011
            or abs(offset[:, :, 2] - [-.020, -.020, .020, .020]).max() > .0011
            or abs(offset[:, :, 1] - .075).max() > .0011):
        raise ValueError("detached Yanshan 5 cap")
    # Both 20 mm drips overhang free space. Carry load down to the
    # masonry. Across the last stone thickness on the uphill side, join
    # the walking plane to the original wall head as a single step.
    # This leaves the outer face unchanged and the old approach clear.
    crown = np.stack((a, b, c, d), axis=1)
    crown[:, :, 2] = wall[:, :, 2]
    shoulder = crown[:, 2:].copy()
    shoulder[:, :, 1] = wall[:, 2:, 1]
    depth = crown[:, 2:, 1] - caps[:, 4, :2, 1]
    if abs(depth - .080).max() > .0011:
        raise ValueError("changed Yanshan 5 coping depth")
    crown[:, 2:, 2] -= depth
    vertices = np.concatenate((crown, shoulder), axis=1)
    triangles = vertices[:, [[0, 1, 2], [0, 2, 3], [3, 2, 4], [3, 4, 5]]]
    return dict(host=HOST, source=SOURCE, anchor=[*CAP, 210], triangles=triangles.reshape(-1, 3, 3))
