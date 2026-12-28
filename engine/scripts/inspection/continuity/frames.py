# SPDX-License-Identifier: MIT
"""Find the exact resident fallback triangles for a replacement in a signed WSP."""
import gzip
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from roster import read, to_game

HERE = Path(__file__).resolve().parent
ENGINE = HERE.parents[2]
sys.path.insert(0, str(HERE.parent))
from shells import signed_scene, unpack  # noqa: E402


def spans(ids):
    output = []
    for i in sorted(ids):
        if output and sum(output[-1]) == i:
            output[-1][1] += 1
        else:
            output.append([int(i), 1])
    return output


def pieces(atlas, bounds):
    # Decode just mesh pages overlapping the source, preserving the exact
    # signed chunk/fragment addresses. Printed panels and physics are
    # separate layers and cannot be retired through this path.
    header, raw = unpack(signed_scene(ENGINE/'public/campus', atlas['geometry']))
    west, north, east, south = bounds
    pos = 0
    for level, _, _, _, x0, _, z0, x1, _, z1, size, key in header['pages']:
        buf = raw[pos:pos+size]
        pos += size
        if x1 < west or z1 < north or x0 > east or z0 > south:
            continue
        parts, data = unpack(gzip.decompress(buf))
        cursor = fragment = 0
        for chunk, (n, x, y, z, step, paint) in enumerate(parts):
            if paint == 0:
                xyz = np.frombuffer(data, 'u1', n*18, cursor).reshape(18, n).T.copy()
                q = xyz.view('<i2').reshape(n, 3, 3)
                q[:, 1:] += q[:, :1]
                ink = np.frombuffer(data, 'u1', n*4, cursor+n*18).reshape(4, n).T
                yield (key, chunk, fragment, n), q*step+[x, y, z], ink
            cursor += n * (22 if paint < 2 else 27)
            fragment += n
        if cursor != len(data):
            raise ValueError('Unexpected WSP payload')


class Survey:
    def __init__(self, bounds):
        atlas = read(ENGINE / 'content/campus/atlas.json')
        self.geometry = atlas['geometry']['sha256']
        parts = list(pieces(atlas, bounds))
        self.rows = [p[0] for p in parts]
        self.offset = np.cumsum([0]+[r[-1] for r in self.rows])
        self.points = np.concatenate([p[1] for p in parts])
        self.inks = np.concatenate([p[2] for p in parts])
        self.low = self.points.min(1)
        self.high = self.points.max(1)
        self.bounds = bounds

    def locate(self, faces, shift, allowance=.0027):
        # The old exporter rounds first to a millimetre and then quantises
        # once more per tile. Test *all* corners, including reversed faces.
        # One curved sign crossed a vertical grade transition. Its maximum
        # measured vertical drift is 18 mm; the XZ test remains unchanged.
        raw = to_game(faces, shift)
        t = np.array([.0027, allowance, .0027])
        inside = np.all((self.low >= raw.min((0, 1))-t) &
                        (self.high <= raw.max((0, 1))+t), axis=1)
        ids = np.flatnonzero(inside)
        tree = cKDTree((raw/t).reshape(-1, 9))
        part = self.points[ids]/t
        valid = np.zeros(len(ids), dtype=bool)
        for perm in ((0, 1, 2), (1, 2, 0), (2, 0, 1), (0, 2, 1), (2, 1, 0), (1, 0, 2)):
            missing = ~valid
            if not missing.any():
                break
            query = part[missing][:, perm, :].reshape(-1, 9)
            d, _ = tree.query(query, p=np.inf, distance_upper_bound=1)
            valid[missing] = np.isfinite(d)
        return set(map(int, ids[valid]))

    def addresses(self, ids):
        grouped = defaultdict(set)
        for i in ids:
            k = int(np.searchsorted(self.offset, i, side='right')-1)
            grouped[self.rows[k]].add(int(i-self.offset[k]))
        return [[*row, spans(indices)] for row, indices in sorted(grouped.items())]
