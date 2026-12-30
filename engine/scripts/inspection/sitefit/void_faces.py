# SPDX-License-Identifier: MIT
"""Find closed gaps in the final WSP skin, retaining every rim's parent.

The finest measured XZ step is half a millimetre. Work on that lattice
before cancelling reverse edges. Matching an edge removes it only from the
line arrangement, never from the coverage test. This keeps the cost of
noding proportional to seams instead of all six million half-edges.
"""

from pathlib import Path

import numpy as np
import shapely as sh

from overlap_faces import PAINT, SOIL, active_frames, kinds
from section import VISIBLE, read

SCALE = 2000
BATCH = 131072


def lattice(p):
    return np.rint(p.astype(float) * SCALE).astype(np.int32)


def rim_edges(xz):
    """Keep unmatched occurrences, including T-junctions and overlapping skins."""
    if not len(xz):
        return np.empty(0, dtype=int)
    vertex = (xz[:, :, 0].astype("i8") << 32) | (xz[:, :, 1].astype("i8") & 0xFFFFFFFF)
    _, names = np.unique(vertex, return_inverse=True)
    a = names.ravel()
    b = np.roll(names.reshape(-1, 3), -1, axis=1).ravel()
    pair = (np.minimum(a, b) << 32) | np.maximum(a, b)
    order = np.argsort(pair, kind="stable")
    start = np.flatnonzero(np.r_[True, np.diff(pair[order]) != 0])
    balance = np.add.reduceat(np.where((a < b)[order], 1, -1), start)
    return order[start[balance != 0]]


def open_cells(xz, lines, minimum):
    """Each cell has constant coverage. Reject the exterior and all filled cells.

    A single union or XOR of the rim lines would incorrectly open a hole
    under two overlapping courses. Query the complete triangles instead.
    """
    if not len(lines):
        return np.empty(0, dtype=object)
    noded = sh.get_parts(sh.union_all(lines))
    cells = sh.get_parts(sh.polygonize(noded))
    cells = cells[sh.area(cells) >= minimum]
    tree = sh.STRtree(sh.point_on_surface(cells))
    covered = np.zeros(len(cells), dtype=bool)
    for start in range(0, len(xz), BATCH):
        _, hits = tree.query(sh.polygons(xz[start:start + BATCH] / SCALE), predicate="intersects")
        covered[hits] = True
    return cells[~covered]


class Mesh:
    def __init__(self, folder):
        self.folder = folder = Path(folder)
        self.meta = m = read(folder / "capture.json")
        self.rows = rows = read(folder / "visible.json")
        frames = active_frames(folder, m, rows)
        if not rows:
            raise ValueError('Empty scene')
        for item, frame in zip(rows, frames, strict=True):
            if (len(item) != 6 or len(frame) != 5 or frame[0] != item[4] or item[5] <= 0
                    or frame[4] <= 0 or any(not float(v * SCALE).is_integer() for v in frame[1:])):
                raise ValueError("Invalid fragment or unsupported WSP lattice")
        self.ends = np.cumsum([r[-1] for r in rows])
        self.bands = np.array([r[2] for r in rows])
        raw = folder / "visible.bin"
        if raw.stat().st_size != self.ends[-1] * VISIBLE.itemsize:
            raise ValueError("Incomplete WSP capture")
        self.v = np.memmap(raw, mode="r", dtype=VISIBLE)
        self.skin = np.zeros(len(self.v), dtype=bool)
        # An underlay can be split into many triangles by groundBackdrop.
        # Exclude the signed parent, not grass of the very same material.
        self.backdrop = np.concatenate([
            np.arange(self.ends[k] - row[-1], self.ends[k])
            for k, row in enumerate(rows) if row[:2] == ["f647a6b352435262", 4]
        ] + [np.empty(0, dtype=int)])

    def surfaces(self):
        """Original and re-cut top faces used by both coverage and side checks."""
        for start in range(0, len(self.v), BATCH):
            end = min(start + BATCH, len(self.v))
            lo, hi = self.ends.searchsorted([start, end - 1], side="right")
            if self.bands[lo:hi + 1].min() > 1:
                continue
            data = self.v[start:end]
            paint = data["ink"].copy()
            key = paint.view(">u4").ravel()
            tag = kinds(paint)
            # Bands 0 and 1 can contain opposite halves of a single walkway.
            # Neither thin paint nor branches sharing k4 establish ground.
            land = (tag != 0) & (tag != PAINT) & ((tag != SOIL) | (paint[:, 3] != 4) | (key == 0x99B76104))
            ix = np.flatnonzero(land | (key == 0xB3AB9200))
            ix = ix[self.bands[self.ends.searchsorted(ix + start, side="right")] <= 1]
            p = lattice(data["p"][ix, :, ::2]).astype(np.int64)
            a, b = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]
            # Keep narrow sloping terrain for closure. Only a truly vertical
            # triangle has zero projected area. Check walkable rims separately.
            self.skin[ix[a[:, 1] * b[:, 0] > a[:, 0] * b[:, 1]] + start] = True
        self.skin[self.backdrop] = False
        return np.flatnonzero(self.skin)

    def find(self, minimum):
        ids = self.surfaces()
        xz = lattice(self.v["p"][ids, :, ::2])
        edge = rim_edges(xz)
        self.parents = ids[edge // 3]
        self.sides = edge % 3
        segment = xz.reshape(-1, 2)[np.column_stack([edge, edge // 3 * 3 + (edge + 1) % 3])]
        self.tree = sh.STRtree(sh.linestrings(segment / SCALE))
        return open_cells(xz, self.tree.geometries, minimum)

    def source(self, i):
        page, chunk, band, fragment, size, _ = self.rows[self.ends.searchsorted(i, side="right")]
        face = int(self.v["face"][i])
        if face >= size:
            raise ValueError("Invalid WSP face lineage")
        return dict(page=page, chunk=chunk, band=band, fragment=fragment, face=face,
                    ink=bytes(self.v["ink"][i]).hex())

    def rim(self, cell):
        # Recover parent edges clipped by other outlines. The tolerance is
        # for matching a noded subsegment only. Never dilate covered area.
        corridor = cell.boundary.buffer(1e-6)
        indices = self.tree.query(corridor, predicate="intersects")
        lengths = sh.length(sh.intersection(self.tree.geometries[indices], corridor))
        answer = []
        for at in np.argsort(-lengths):
            if lengths[at] < .0001:
                break
            j = indices[at]
            i, side = self.parents[j], int(self.sides[j])
            tri = lattice(self.v["p"][i]) / SCALE
            normal = np.cross(tri[1] - tri[0], tri[2] - tri[0])
            answer.append(dict(**self.source(i), side=side, length=round(float(lengths[at]), 6),
                               up=round(float(normal[1] / np.linalg.norm(normal)), 5),
                               edge=tri[[side, (side + 1) % 3]].tolist()))
        return answer
