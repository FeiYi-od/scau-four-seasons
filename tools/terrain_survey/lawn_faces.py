# SPDX-License-Identifier: GPL-3.0-only
"""Edit signed grass faces including the children already present before stitching."""

from copy import deepcopy
from hashlib import sha256

import numpy as np
import shapely as sh
from ground_edges import commands
from songshan_lawn import TURF, moves
from stair_paving import contact_cells
from street_clearance import constraints

# A coordinate is one half-millimetre. Some existing ends use the finer lattice.
SCALE = 2000


def stamp(site, slot, panels, records, weights=None):
    """Calculate the ground-edge checksum against the *rendered* first child.
    All unmodified faces keep their original ordinal and corner address.
    """
    if not len(records):
        return 0, []
    page, chunk, _, start, size, _ = site.blocks[slot]
    corners = np.array(sorted(records))
    numbers = corners // 3
    rows = [site.face((page, chunk, start, i), derived=i >= size)[1] for i in numbers]
    raw = site.faces[rows].copy()
    for k, i in enumerate(numbers):
        if i in panels:
            raw["p"][k] = panels[i][0] / SCALE
            if weights and i in weights:
                raw["ink"][k, 3] = weights[i]
    ids = np.arange(len(rows))
    return commands(
        ids * 3 + corners % 3,
        np.array([records[i] for i in corners]),
        ids,
        np.full(len(rows), slot),
        numbers,
        site.frames,
        raw,
    )[slot]


def replace_sides(site, slot, edges, panels, changes, weights=None):
    # A return with a null endpoint is triangular. Retire it when both
    # endpoints meet. A return is never a substitute for the walkable top.
    old = new = 0
    for i, step in zip((6, 7), (2, 3), strict=True):
        records = {int(k): tuple(v) for k, *v in moves(edges[i], step)}
        before, values = stamp(site, slot, {}, records)
        if values != edges[i]:
            raise ValueError("unrecognised turf seam order")
        old = (old * 65537 + before) & 0xFFFFFFFF
        for key, (prior, now) in changes.get(i, {}).items():
            if records.get(key) != prior:
                raise ValueError("changed turf edge command")
            if now is None:
                del records[key]
            else:
                records[key] = now
        if i == 6 and any(k // 3 in panels for k in records):
            raise ValueError("unexpected turf weld")
        after, edges[i] = stamp(site, slot, panels, records, weights)
        new = (new * 65537 + after) & 0xFFFFFFFF
    if old != edges[5]:
        raise ValueError("changed turf edge source")
    edges[5] = new


class Lawn:
    def __init__(self, site, spec, key, source):
        self.site = site
        self.key = key
        self.slot = slot = site.index[key]
        page, chunk, tier, start, size, _ = site.blocks[slot]
        self.frame = frame = site.frames[slot]
        self.origin = np.array(frame[1:4]) * SCALE
        self.step = round(frame[4] * SCALE)
        number, faces, splits, digest = source
        before = frame[5]
        existing = next((r for r in spec["fans"] if tuple(r[:2]) == key), None)
        self.original = existing
        self.block = block = deepcopy(
            existing or [page, chunk, start, size, before, 0, [], []]
        )
        self.edge = next(r for r in spec["groundEdges"] if tuple(r[:2]) == key)
        self.edges = deepcopy(self.edge)
        if (
            tier
            or frame[6]
            or start != number
            or block[2:5] != [start, size, before]
            or self.edges[2:5] != [start, size, before + block[5]]
            or any((r["page"], r["chunk"]) == key for r in spec["entries"]["blocks"])
            or any(code // 8 in faces for code in block[6])
        ):
            raise ValueError("changed grass source or entrance")
        rows = {r[0]: r for r in block[7]}
        if set(rows).intersection(faces) != set(splits):
            raise ValueError("already claimed turf")
        self.samples = {}
        self.old = {}
        sha = sha256(
            np.array([*self.origin, self.step, size, *faces], dtype="<i4").tobytes()
        )
        for i in faces:
            _, j = site.face((page, chunk, start, i))
            raw, ink = site.sample(slot, j)
            if ink != TURF:
                raise ValueError("not surveyed grass")
            self.samples[i] = raw
            sha.update(np.array(raw, dtype="<i2").tobytes())
            data = raw
            if i in rows:
                if len(rows[i]) != 3 or rows[i][1] != raw or len(rows[i][2]) != 27:
                    raise ValueError("changed initial grass split")
                data = rows[i][2]
                sha.update(np.array(data, dtype="<i2").tobytes())
            self.old[i] = self.origin + np.array(data).reshape(-1, 3, 3) * self.step
        self.digest = sha.hexdigest()
        if self.digest != digest:
            raise ValueError(f"stale lawn source {page}/{chunk}")
        self.panels = deepcopy(self.old)

    def finish(self, changes):
        panel = self.panels
        rows = {r[0]: r for r in self.block[7]}
        added = 0
        for i, tri in panel.items():
            local, rem = np.divmod(tri - self.origin, self.step)
            if (
                rem.any()
                or abs(local).max() >= 32768
                or len(tri) % 2 != 1
                or len(tri) > 127
            ):
                raise ValueError("invalid lawn lattice or child count")
            if i in rows:
                if len(tri) != len(self.old[i]) and i != next(reversed(rows)):
                    raise ValueError("would renumber an existing lawn split")
                rows[i][2] = local.ravel().tolist()
                added += len(tri) - len(self.old[i])
            else:
                self.block[7].append([i, self.samples[i], local.ravel().tolist()])
                added += len(tri) - 1
        self.block[5] += added
        self.edges[4] += added
        if changes:
            replace_sides(self.site, self.slot, self.edges, panel, changes)
        elif any(
            k // 3 in panel
            for i, step in ((6, 2), (7, 3))
            for k in np.cumsum(self.edges[i][::step]) - 1
        ):
            raise ValueError("unaccounted lawn edges")
        return added

    def commit(self, spec):
        if self.original is not None:
            self.original[:] = self.block
        else:
            spec["fans"].append(self.block)
        self.edge[:] = self.edges


def cover(panels):
    return sh.polygons(np.vstack(list(panels.values()))[:, :, ::2])


def measure(panels, grade):
    deck = np.vstack(list(panels.values())) / SCALE
    return constraints(contact_cells(grade, deck), deck)


def follow_grade(parts, grade):
    """Sample each shared course once. An exact integer station on the
    original segment prevents the new children crossing a third owner."""
    from collections import Counter

    from scipy.spatial import Delaunay
    from stair_paving import chain, interior, on_chord

    def edges(tri):
        return [
            tuple(sorted((tuple(p), tuple(q))))
            for p, q in zip(tri, np.roll(tri, -1, axis=0), strict=True)
        ]

    def points(xz):
        out = np.zeros((len(xz), 3), int)
        out[:, ::2] = xz
        out[:, 1] = np.rint((grade(out / SCALE) - 0.006) * 1000).astype(int) * 2
        return out

    counts = Counter(
        key
        for part in parts
        for panel in part.values()
        for tri in panel
        for key in edges(tri)
    )
    breaks = {}
    for key, n in counts.items():
        if n != 2:
            continue
        a, b = np.array(key)[:, ::2]
        stations = on_chord(a, b, chain(a, b, grade))
        if len(stations):
            breaks[key] = points(stations)

    def split(tri):
        xyz = [tri] + [breaks[k] for k in edges(tri) if k in breaks]
        inside = interior(tri[:, ::2] / SCALE)
        if len(inside):
            xyz.append(points(np.rint(inside * SCALE).astype(int)))
        if len(xyz) == 1:
            return tri[None]
        xyz = np.vstack(xyz)
        result = Delaunay(xyz[:, ::2] - xyz[0, ::2]).simplices[:, ::-1]
        order = np.take_along_axis(
            result, (result.argmin(1)[:, None] + np.arange(3)) % 3, axis=1
        )
        return xyz[sorted(order.tolist())]

    for part in parts:
        for i, deck in part.items():
            pieces = [split(tri) for tri in deck]
            part[i] = np.vstack([a[:1] for a in pieces] + [a[1:] for a in pieces])


def audit(parts, grade, occluder, opening, tolerance):
    """Compare unions, not sums. The Wens chord crossed five opposite
    triangles. Its western tip was painted again on top of parent 1133."""
    old = [cover(o.old) for o in parts]
    new = np.hstack([cover(o.panels) for o in parts])
    before = sh.union_all(np.hstack([*old, *occluder]))
    after = sh.union_all(np.hstack([new, *occluder]))
    if (
        abs(sh.area(new).sum() + sum(p.area for p in occluder) - after.area) > 1e-5
        or (before - after).area > 1e-5
        or abs((after - before).area / SCALE**2 - opening) > 1e-8
    ):
        raise ValueError("changed turf footprint")
    sides = {}
    peak = 0.0
    returns = set()
    for block in parts:
        tri = np.vstack(list(block.panels.values()))
        if np.any(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])[:, 1] <= 0):
            raise ValueError("inverted turf")
        peak = max(peak, float(abs(measure(block.panels, grade)[1]).max()))
        commands = {int(k): np.array([u, v]) for k, u, v in moves(block.edges[7], 3)}
        for number, faces in block.panels.items():
            for index, face in enumerate(faces):
                for j in range(3):
                    pair = face[[j, (j + 1) % 3]].copy()
                    key = tuple(sorted(tuple(pt[::2]) for pt in pair))
                    address = number * 3 + j
                    if index == 0 and address in commands:
                        returns.add(key)
                        pair[:, 1] += commands[address] * block.step
                    sides.setdefault(key, []).append(pair)
    exterior = []
    for key, rows in sides.items():
        if len(rows) == 1:
            exterior.append(sh.LineString(key))
        elif len(rows) != 2 or not np.array_equal(rows[0], rows[1][::-1]):
            raise ValueError("open turf return")
    if abs(sh.union_all(exterior).length - sh.union_all(new).length) > 1e-5:
        raise ValueError("unpaired turf split")
    if peak > tolerance:
        raise ValueError(f"unsupported lawn {peak}")
    return {
        "openingM2": opening,
        "topM2": sh.area(new).sum() / SCALE**2,
        "triangles": len(new),
        "pairs": len(sides) - len(exterior),
        "returns": len(returns),
        "maxErrorM": round(peak, 6),
    }
