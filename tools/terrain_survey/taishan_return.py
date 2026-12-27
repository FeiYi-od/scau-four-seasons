# SPDX-License-Identifier: GPL-3.0-only
"""Bring the existing Taishan 5 west grass return to the stair-side paver.

The masked, signed opening is only a few mm wide. Its generated end
stops one mm short along Z, exposing the base of a 3.225 m chord.
Keep the native mask, the paver and the lawn exactly as measured.
"""

from hashlib import sha256

import numpy as np
import shapely as sh

from game_relief import packed
from rim_geometry import SCALE, Unbound, outside, sample, side_faces, vertices

SITE = "af3edaf3a1abfb13"
HOST = ["595642edea0d8482", 30, 0, 48794, 273]
# Original mask, ordered 3D donors and the first-pass interior lattice.
SOURCE = "8ca508abd76ae20233387183243a709117e7c696996d5e11fc754fc4ce8d6a71"


def connect(patch, stone):
    """Both original courses are in mm. Adjust the interior lattice only."""
    roof = patch.copy()
    tip, end = roof[0, 1].copy(), roof[2, 2]
    a, b = stone
    if not np.array_equal(b[::2], end[::2]) or not b[0] < tip[0] < a[0]:
        raise Unbound("changed stair-side chord")
    mate = b + (a - b) * ((tip[0] - b[0]) / (a[0] - b[0]))
    if mate[2] - tip[2] != 1 or abs(mate[1] - tip[1]) > 78:
        raise Unbound("changed Taishan stone lip")
    copies = (roof == tip).all(2)
    if copies.sum() != 4:
        raise Unbound("changed masked grass fan")
    roof[:, :, 2][copies] += 1
    # The mask split two cells of the same opening. Join their adjacent
    # integer stations, never extrapolate into the occupied stair.
    roof[0, 2] = roof[11, 2]
    top = np.vstack([roof, [[roof[11, 2], roof[0, 1], roof[11, 0]]]])
    if np.any(np.cross(top[:, 1] - top[:, 0], top[:, 2] - top[:, 0])[:, 1] <= 0):
        raise Unbound("folded grass cut")
    lip = np.array([end, roof[0, 1]])
    lower = outside([b[1], mate[1]], lip[:, 1], 1)
    sides = side_faces(lip, [lower[0], lip[1, 1]], [lip[0, 1], lower[1]])
    return top, sides


def close(tape, sites, done):
    from ground_rims import opening, outline

    for i, row in enumerate(sites):
        if row[0] != SITE:
            continue
        poly = outline(row)
        owner, _, _, stamp = tape.locate(i, vertices(poly))
        face = owner[0]
        slot = tape.chunk[face]
        frame = tape.frames[slot]
        payload = tape.patches.get(slot, {}).get(face)
        if (stamp != row[1] or tape.rows[slot][:5] != HOST or frame[:5] != [273, 880, -3, 631, .001]
                or frame[6] or tape.parent[face] != 135 or tape.parent[owner[-1]] != 82
                or sha256(packed([row, tape.p[owner].tolist(), payload])).hexdigest() != SOURCE):
            raise Unbound("changed Taishan west reservation")
        origin = np.rint(np.asarray(frame[1:4]) * SCALE).astype("i8")
        unit = round(frame[4] * SCALE)
        old = np.reshape(payload, (-1, 3, 3))
        stone, remainder = np.divmod(tape.p[owner[-1], :2] - origin, unit)
        if remainder.any():
            raise Unbound("off-lattice Taishan stone")
        top, sides = connect(old, stone)
        prior = sh.union_all(sh.polygons((old * unit + origin)[:, :, ::2]))
        triangles = top * unit + origin
        faces = sh.polygons(triangles[:, :, ::2])
        area = sh.union_all(faces)
        gain = area.area - prior.area
        # The clipping catalogue serialises the model mask to microns.
        # The physical donor outline itself must be respected exactly.
        if (gain != 45.5 * unit**2 or not area.covers(prior) or not poly.covers(area)
                or not opening(row).buffer(.002).covers(area) or sh.area(faces).sum() != area.area):
            raise Unbound("Taishan joint crossed the stair mask")
        tape.clear(i, area, triangles[:, :, 1])
        probes = np.vstack([sample(t) for t in triangles] + [triangles.mean(1)])
        drift = float(np.max(abs(tape.check(probes) - probes[:, 1])) / SCALE)
        if drift > .033:
            raise Unbound("unsupported Taishan return")
        result = np.vstack([top, sides])
        entry = done[SITE]
        entry.update(faces=len(result), drift=drift, missing=opening(row).difference(area).area / SCALE**2)
        payload[:] = result.ravel().tolist()
