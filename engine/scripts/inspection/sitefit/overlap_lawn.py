# SPDX-License-Identifier: MIT
"""Which grass polygons actually break the paved surface in this capture?

A footing can run through a grass slope below real stairs. Use the exact
local lawn plane for occlusion, not the road graph, a fixed offset at a
centroid, or the bounds of the nearest building.
"""

from collections import Counter
from hashlib import sha256

import numpy as np
import shapely as sh
from fixed import require
from overlap import sites
from overlap_cells import EPS, NEAR, surfaces, window
from overlap_faces import planes, samples
from section import read
from void_cover import EYE, Occlusion, water_surface
from void_faces import BATCH

LAWN = 0x99B76104
COVER = 0.0005
BLEND = 101.5


class AboveLawn(Occlusion):
    def __init__(self, cells, soil):
        super().__init__(cells, None)
        self.soil = soil

    def covered(self, ids, common, eq):
        # Use only cover above the planting bed. A slab it pierces, a
        # ceiling overhead or the other floor of a bridge cannot hide it.
        gap = eq - self.soil[ids]
        lo, hi = samples(common, gap)
        return window(common, gap, lo, hi, COVER, EYE)

    def native(self, mesh):
        # Broad-phase in contiguous runs. Avoid allocating ~11 million
        # GEOS polygons to test a handful of small residuals.
        for start in range(0, len(mesh.v), BATCH):
            part = mesh.v[start : start + BATCH]
            p = part["p"]
            offsets = np.arange(0, len(p), 64)
            lo = np.minimum.reduceat(p.min(1), offsets)
            hi = np.maximum.reduceat(p.max(1), offsets)
            hits, _ = self.tree.query(sh.box(lo[:, 0], lo[:, 2], hi[:, 0], hi[:, 2]))
            if not len(hits):
                continue
            indices = (offsets[np.unique(hits), None] + np.arange(64)).ravel()
            indices = indices[indices < len(p)]
            # A second piece of turf may be higher. It does not restore
            # the paving and must not be used as a cover.
            ink = part["ink"][indices].copy().view(">u4").ravel()
            self.add(p[indices[ink != LAWN]].astype(float), "wsp")


def intrusion(tape, batch, colours):
    """Clip at the true height difference and at a blended stone's paint edge."""
    u, v, cells = (np.concatenate(col) for col in zip(*batch, strict=True))
    ink = tape.v["ink"][tape.indices[u]].copy().view(">u4").ravel()
    pick = np.flatnonzero(ink == LAWN)
    if not len(pick):
        return None
    u, v, cells = u[pick], v[pick], cells[pick]
    gap = tape.equations[u] - tape.equations[v]
    lo, hi = samples(cells, gap)
    cells = window(cells, gap, lo, hi, NEAR, EYE)
    use = (hi > NEAR) & (sh.area(cells) > EPS)
    u, v, cells = u[use], v[use], cells[use]
    if not len(u):
        return None
    paint = colours[tape.indices[v]]
    tags = paint & 255
    mixed = (tags[:, 0] >= 100) & (tags[:, 0] <= 103)
    if mixed.any():
        # Same 100..103 barycentric field as the renderer and GrassGrid.
        # Never infer three weights from the first swatch.
        codes = tags[mixed]
        require(((codes >= 100) & (codes <= 103)).all(), "Incomplete apron weights")
        p = tape.p[v[mixed]].copy()
        p[:, :, 1] = codes
        eq = planes(p)
        subset = cells[mixed]
        low, high = samples(subset, eq)
        cells[mixed] = window(subset, eq, low, high, None, BLEND)
    land = sh.area(cells) > EPS
    return (u[land], v[land], cells[land]) if land.any() else None


def uncovered(selected, mask, water):
    u, v, cells = selected
    areas = surfaces(np.asarray([mask.exposed(i) for i in range(len(cells))]))
    if not water.is_empty:
        areas = sh.difference(areas, water, grid_size=1e-6)
    parts, parents = sh.get_parts(surfaces(areas), return_index=True)
    keep = sh.area(parts) > EPS
    if not keep.any():
        return []
    ids = parents[keep]
    return [(u[ids], v[ids], parts[keep])]


def exposed(tape, selected, mask, water, minimum):
    batch = uncovered(selected, mask, water)
    return list(sites(tape, "soil-above", batch, minimum, Counter())) if batch else []


def visible(tape, batch, root, fixed):
    """Return *unclustered* exposed polygons, including subthreshold pieces.

    Validate this map even when it has no conflicts. An empty baseline
    cannot be a shortcut past a wrong fixed inventory or terrain layer.
    """
    from ground_voids import context

    meta = tape.meta
    assets = read(fixed)
    context(tape, root, assets)
    world = meta["authoringWorld"]
    require(read(root / "content/campus/atlas.json")["source"] == meta["source"], "Wrong map source")
    require(all(assets.get(k, world) == world for k in ("authoringWorld", "world")), "Wrong fixed model world")
    water = root / "content/campus/hydrology.json"
    proof = {
        "world": world,
        "source": meta["source"],
        "geometry": meta["geometry"],
        "contact": meta["contact"],
        "navigation": meta["navigation"],
        "layers": meta["layers"],
        "fixedSHA256": sha256(fixed.read_bytes()).hexdigest(),
        "waterSHA256": sha256(water.read_bytes()).hexdigest(),
        "pieces": 0,
        "coverTriangles": {},
    }
    path = tape.folder / "corners.bin"
    require(path.stat().st_size == len(tape.v) * 12, "Mismatched apron corners")
    if not batch:
        return proof, []
    colours = np.memmap(path, mode="r", dtype=">u4").reshape(-1, 3)
    selected = intrusion(tape, batch, colours)
    if selected is None:
        return proof, []
    u, _, cells = selected
    cover = AboveLawn(cells, tape.equations[u])
    cover.native(tape)
    cover.fronts(tape)
    cover.models(tape, assets, root)
    proof.update(pieces=len(u), coverTriangles=dict(cover.count))
    return proof, uncovered(selected, cover, water_surface(read(water)))
