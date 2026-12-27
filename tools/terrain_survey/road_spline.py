# SPDX-License-Identifier: GPL-3.0-only
"""Read the original R74.4 pavement grade in game coordinates.

Pinned by scripts/campus/decode.mjs at d6991615, web/source/web/pavement.gz.
This is the design spline *before* the legacy deck-protection fade. Coverage
is a mask, never permission to move an overpass, water, building or soil.
"""

import gzip
from hashlib import sha256

import numpy as np

SOURCE = "4bd7201efae0c061e878060eba71a82906e2a76eaee3469a95be6f684b618eb2"
DATUM = 6.13


def cubic(t):
    u = 1 - t
    return u**3, 4 - 6*t*t + 3*t**3, 4 - 6*u*u + 3*u**3, t**3


class RoadSpline:
    def __init__(self, x, z, knots, mask=None):
        self.origin = np.array([x, z], float)
        self.knots = np.asarray(knots)
        self.mask = np.full(self.knots.shape, 255, "u1") if mask is None else mask

    @classmethod
    def read(cls, path):
        raw = path.read_bytes()
        if sha256(raw).hexdigest() != SOURCE:
            raise ValueError("different pavement source")
        data = gzip.decompress(raw)
        w, h, count = 1780, 1140, int.from_bytes(data[8:12], "little")
        at = 12 + w*h
        mask = np.frombuffer(data, "u1", w*h, 12).reshape(h, w)
        lo = np.frombuffer(data, "u1", count, at).astype(int)
        hi = np.frombuffer(data, "i1", count, at + count).astype(int)
        knots = np.zeros_like(mask, dtype=np.int16)
        knots[mask != 0] = lo + 256*hi
        for i in range(1, w):
            knots[:, i] += knots[:, i-1] * (mask[:, i] != 0)
        return cls(-1779, -1269, knots, mask)

    def window(self, bounds, partial=()):
        """Extract only the original control knots touched by a local footprint."""
        low, high = np.floor((np.asarray(bounds).reshape(2, 2) - self.origin) * .5).astype(int)
        if np.any(low < 1) or np.any(high >= self.knots.shape[::-1] - np.array([2, 2])):
            raise ValueError("pavement window outside source")
        first, stop = low - 1, high + 3
        rows = np.s_[first[1]:stop[1], first[0]:stop[0]]
        # Only fully owned knots are eligible. Never extrapolate through
        # an unloaded shoulder or use a partial mask as an absolute grade.
        knots = np.where(self.mask[rows] == 255, self.knots[rows], None)
        data = {"source": SOURCE, "origin": (self.origin + 2*first).astype(int).tolist(),
                "knots": knots.tolist()}
        if partial:
            # A reviewed corner can graze a partially weighted outer knot.
            # Retain its real mask and value, never promote it to full weight.
            edge = set()
            for point in partial:
                _, w = self.sample(point)
                i, j = np.floor((np.asarray(point) - self.origin) * .5).astype(int) - first
                if w < 1-1e-9 or i < 1 or j < 1 or i+2 >= knots.shape[1] or j+2 >= knots.shape[0]:
                    raise ValueError("insufficient pavement coverage")
                for r in range(j-1, j+3):
                    for c in range(i-1, i+3):
                        m = self.mask[rows][r, c]
                        if 0 < m < 255:
                            edge.add((int(r), int(c), int(m), int(self.knots[rows][r, c])))
            data["edge"] = [list(row) for row in sorted(edge)]
        return data

    @classmethod
    def restore(cls, window):
        if window["source"] != SOURCE:
            raise ValueError("wrong road revision")
        values = np.array(window["knots"], dtype=float)
        if values.ndim != 2 or min(values.shape) < 4:
            raise ValueError("incomplete road knots")
        mask = np.where(np.isfinite(values), 255, 0)
        for r, c, weight, y in window.get("edge", []):
            if mask[r, c] or not 0 < weight < 255:
                raise ValueError("invalid pavement edge")
            values[r, c], mask[r, c] = y, weight
        return cls(*window["origin"], np.nan_to_num(values), mask)

    def sample(self, xz):
        """Return design Y metres (NaN outside) and coverage [0,1] for (...,2) XZ."""
        q = (np.asarray(xz) - self.origin) * .5
        if q.shape[-1] != 2 or not np.isfinite(q).all():
            raise ValueError("expected finite XZ points")
        w, h = self.knots.shape[::-1]
        i, j = np.floor(q).astype(int).reshape(-1, 2).T
        inside = (i >= 1) & (j >= 1) & (i < w-2) & (j < h-2)
        u, v = q.reshape(-1, 2).T
        cols, rows = cubic(u[inside] - i[inside]), cubic(v[inside] - j[inside])
        k, l = i[inside], j[inside]
        weight, y = np.zeros((2, len(k)))
        for b, row in enumerate(rows, -1):
            for a, col in enumerate(cols, -1):
                sample = (l+b, k+a)
                m = row * col * self.mask[sample]
                weight += m
                y += m * self.knots[sample]
        grade = np.full(len(i), np.nan)
        cover = np.zeros(len(i))
        grade[inside] = np.divide(y, weight, out=np.full_like(y, np.nan), where=weight >= .001)*.001 - DATUM
        cover[inside] = np.minimum(weight / (36*255), 1)
        shape = q.shape[:-1]
        return grade.reshape(shape), cover.reshape(shape)
