# SPDX-License-Identifier: MIT
"""Indexed WSP contact polygons, in engine XZ metres. Heights are never rasterised."""

from pathlib import Path

import numpy as np
import shapely as sh

from landscape_kit import PAD_CODE, ROAD_CODES, WALK_CODES
from section import VISIBLE, read

# Keep survey swatches separate from paint and curbs sharing the road tag.
# See groundPaint.ts, src/campus/{master,settle}.py and landmarks/landmarks.py.
SOIL, ROAD, WALK, PAD, BRICK, STEP, FINISH, PAINT, SLATE = range(1, 10)
NAMES = ("", "soil", "road", "walk", "pad", "brick", "quartz", "finish", "stripe", "slate")
SWATCHES = {
    ROAD: ROAD_CODES,
    WALK: WALK_CODES,
    PAD: (PAD_CODE,),
    BRICK: (0xA49B8A00, 0x978F8200, 0x9C8E7E00, 0x72675A00),
    STEP: (0xE0D8C800,),
    PAINT: (0xE2DFA900,),
    # landscape.deck() uses slate over water. Without the upper slab the
    # scanner calls the concrete pier cap the walking surface. Keep this
    # as a swatch (other objects use it too), not an asserted bridge ID.
    SLATE: (0x777C7C00,),
}


def kinds(ink):
    code = ink[:, 3]
    key = ink.view(">u4").ravel()
    use = np.zeros(len(key), dtype="u1")
    use[np.isin(code, [4, 7, 8, 9])] = SOIL
    for i, colours in SWATCHES.items():
        for c in colours:
            use[key == c] = i
    use[(code >= 100) & (code <= 103) & (key >> 8 == 0xAEAA99)] = PAD
    use[np.isin(code, [81, 82, 87, 88, 89])] = FINISH
    return use


def strict(a, b):
    """Reject common vertices and edges before asking GEOS for the overlap.
    Projected winding is clockwise for an upward-facing triangle.
    """
    use = np.ones(len(a), bool)
    for left, right in ((a, b), (b, a)):
        for j in range(3):
            u = left[:, j]
            dx, dz = (left[:, j - 1] - u).T
            inside = np.zeros(len(a), bool)
            for v in right.transpose(1, 0, 2):
                inside |= dx * (v[:, 1] - u[:, 1]) > dz * (v[:, 0] - u[:, 0])
            use &= inside
    return use


def planes(p):
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    return np.c_[-n[:, ::2], (n * p[:, 0]).sum(1)] / n[:, 1, None]


def samples(cells, plane):
    xz, ids = sh.get_coordinates(cells, return_index=True)
    delta = (xz * plane[ids, :2]).sum(1) + plane[ids, 2]
    offsets = np.r_[0, np.flatnonzero(np.diff(ids)) + 1]
    return np.minimum.reduceat(delta, offsets), np.maximum.reduceat(delta, offsets)


def active_frames(folder, meta, rows):
    """Accept only final draws. A fine-distance inventory adds two fields
    to each frame but keeps the same complete surface and corner stream."""
    info = read(folder / "fragment-frames.json")
    frames = info["frames"]
    if (not meta.get("authoringWorld") or meta["format"] != 1 or info["native"]
            or info["geometry"] != meta["geometry"] or len(frames) != len(rows)):
        raise ValueError("Expected final capture.ts --authoring, without --relief-plan")
    order, index = folder / "ordinals.u32", folder / "masks.json"
    if not order.exists() and not index.exists() and all(len(r) == 5 for r in frames):
        return frames
    if not order.is_file() or not index.is_file():
        raise ValueError("Expected final capture.ts --authoring, without --relief-plan")
    masks = read(index)
    if (masks["profile"] != 2 or masks["world"] != meta["authoringWorld"]
            or masks["geometry"] != meta["geometry"] or masks["relief"] != meta["layers"][-1]["sha256"]
            or order.stat().st_size != sum(row[5] for row in rows) * 4
            or any(len(r) != 7 or r[5] < r[0] or type(r[6]) is not bool for r in frames)):
        raise ValueError("Invalid final course inventory")
    return [row[:5] for row in frames]


class Tape:
    def __init__(self, folder, box=None):
        self.folder = folder = Path(folder)
        m = self.meta = read(folder / "capture.json")
        self.rows = read(folder / "visible.json")
        active_frames(folder, m, self.rows)
        if any(len(r) != 6 or r[4] < 1 or r[5] < 1 for r in self.rows):
            raise ValueError("Invalid geometry block")
        self.ends = np.cumsum([r[5] for r in self.rows], dtype=np.int64)
        raw = folder / "visible.bin"
        size = self.ends[-1] if self.rows else 0
        if raw.stat().st_size != VISIBLE.itemsize * int(size):
            raise ValueError("Incomplete visible geometry")
        v = self.v = np.memmap(raw, mode="r", dtype=VISIBLE) if size else np.empty(0, dtype=VISIBLE)
        self.box = list(m["rect"] if box is None else box)
        x, z, X, Z = self.box
        a, b, c, d = m["rect"]
        if not (a <= x < X <= c and b <= z < Z <= d):
            raise ValueError("Expected positive box within capture")
        self.clip = sh.box(x, z, X, Z)
        parts, labels = [], []
        for at in range(0, len(v), 131072):
            data = v[at : at + 131072]
            label = kinds(data["ink"])
            k = np.flatnonzero(label)
            p = data["p"][k]
            lo, hi = p.min(1), p.max(1)
            ok = (lo[:, 0] < X) & (lo[:, 2] < Z) & (hi[:, 0] > x) & (hi[:, 2] > z)
            k, p = k[ok], p[ok].astype(float)
            n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
            # Only the upper skin. Do not count a brick's underside, kerb
            # wall or degenerates retired in place by a mounted overlay.
            up = (n[:, 1] > 1e-9) & ((label[k] == SOIL) | (np.hypot(n[:, 0], n[:, 2]) < n[:, 1]))
            parts.append(k[up] + at)
            labels.append(label[k[up]])
        self.indices = np.concatenate(parts) if parts else np.empty(0, dtype=int)
        self.kind = np.concatenate(labels) if labels else np.empty(0, dtype="u1")
        self.hard = np.flatnonzero((self.kind != SOIL) & (self.kind != PAINT))
        self.p = v["p"][self.indices].astype(float)
        self.xz = self.p[:, :, ::2].copy()
        self.equations = planes(self.p)
        self.polys = sh.polygons(self.xz[self.hard])
        self.tree = sh.STRtree(self.polys)

    def source(self, i):
        at = int(self.indices[i])
        page, chunk, band, fragment, size, _ = self.rows[np.searchsorted(self.ends, at, side="right")]
        face = int(self.v["face"][at])
        if face >= size:
            raise ValueError("Unknown source triangle")
        return {
            "page": page,
            "chunk": chunk,
            "band": band,
            "fragment": fragment,
            "face": face,
            "ink": bytes(self.v["ink"][at]).hex(),
            "material": NAMES[self.kind[i]],
        }

    def contacts(self):
        """Scan each soil vs paving or paving vs paving pair exactly once."""
        for start in range(0, len(self.kind), 16384):
            batch = self.xz[start : start + 16384]
            i, j = self.tree.query(sh.polygons(batch))
            i += start
            j = self.hard[j]
            one = np.where(self.kind[i] == PAINT, self.kind[j] == ROAD, (self.kind[i] == SOIL) | (i < j))
            i, j = i[one], j[one]
            for a in range(0, len(i), 50000):
                u, v = i[a : a + 50000], j[a : a + 50000]
                k = strict(self.xz[u], self.xz[v])
                u, v = u[k], v[k]
                if not len(u):
                    continue
                cells = sh.intersection(sh.polygons(self.xz[u]), sh.polygons(self.xz[v]))
                x, z, X, Z = self.box
                bounds = sh.bounds(cells)
                cut = (bounds[:, 0] < x) | (bounds[:, 1] < z) | (bounds[:, 2] > X) | (bounds[:, 3] > Z)
                cells[cut] = sh.intersection(cells[cut], self.clip)
                ok = sh.area(cells) > 1e-9
                if ok.any():
                    u, v, cells = u[ok], v[ok], cells[ok]
                    lo, hi = samples(cells, self.equations[u] - self.equations[v])
                    yield u, v, cells, lo, hi
