# SPDX-License-Identifier: GPL-3.0-only
"""Recover three dropped exterior courses from the mounted landmark meshes.

Coordinates in landmarks.py are plan metres before placement. Keep horizontal
dimensions from the builder. Sample heights only on the active, named WSP
triangles, including the bell pavilion's inclined six-sided floor. The stone
aprons outside the original floating toes are game additions, not a survey.
"""
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from game_relief import FACES
from survey import read

STONE = (168, 156, 139, 0)
QUARTZ = (224, 216, 200, 0)
RED = (153, 95, 82, 0)
STAR = ("c4d17d1313187fe9", 10, 5283)
EXHIBIT = ("63af8dde86fdf726", 7, 6628)
BELL = ("df90bca4c170f936", 4, 400)
BASE = ("e9b5a9f1b576b82d", 1, 178)


class Scene:
    """Read only the needed blocks. Avoid a second campus-sized face index."""

    def __init__(self, capture):
        data = read(capture / "capture.json")
        self.frame = f = data["frame"]
        self.grid = np.memmap(capture / "survey.i16", dtype="<i2", mode="r")
        self.blocks = {}
        v = np.memmap(capture / "visible.bin", dtype=FACES, mode="r")
        ids = np.memmap(capture / "ordinals.u32", dtype="<u4", mode="r")
        frames = read(capture / "fragment-frames.json")["frames"]
        at = 0
        for block, frame in zip(read(capture / "visible.json"), frames, strict=True):
            page, chunk, level, fragment, count, length = block
            key = (page, chunk, fragment)
            if key in (STAR, EXHIBIT, BELL, BASE):
                if key in self.blocks or frame[6] or (key != BELL and (level != 0 or frame[4] > .002)):
                    raise ValueError("changed historic entrance block")
                rows = v[at:at+length]
                original = ids[at:at+length] < count
                self.blocks[key] = rows[original]
            at += length
        if (not data.get("authoringWorld") or at != len(v) or at != len(ids)
                or len(self.grid) != f["cols"] * f["rows"]):
            raise ValueError("expected complete --authoring --relief-plan capture")

    def take(self, key, face, count, ink):
        block = self.blocks[key]
        rows = block[(block["face"] >= face) & (block["face"] < face + count)]
        if (not np.array_equal(rows["face"], np.arange(face, face + count))
                or not np.all(rows["ink"] == ink)):
            raise ValueError(f"missing landmark faces {key}/{face}")
        return rows["p"].astype(float)

    def soil(self, key, xz, ink):
        """Project onto the original turf or paving, never a roof or riser."""
        return self.project(self.blocks[key], xz, ink)

    @staticmethod
    def project(v, xz, ink):
        """Bind every probe to one unambiguous finished height, including
        a shared edge whose two halves belong to different pages."""
        a, b, c = v["p"][np.all(v["ink"] == ink, axis=1)].astype(float).transpose(1, 0, 2)
        b -= a
        c -= a
        x, z = np.array(xz, float).T[:, :, None]
        x = x - a[:, 0]
        z = z - a[:, 2]
        det = b[:, 0] * c[:, 2] - b[:, 2] * c[:, 0]
        up = det < -1e-7
        denom = np.where(up, det, 1.)
        u = (x * c[:, 2] - z * c[:, 0]) / denom
        w = (z * b[:, 0] - x * b[:, 2]) / denom
        valid = up & (u >= -1e-5) & (w >= -1e-5) & (u+w <= 1.00001)
        values = a[:, 1] + u * b[:, 1] + w * c[:, 1]
        lo = np.where(valid, values, np.inf).min(axis=1)
        hi = np.where(valid, values, -np.inf).max(axis=1)
        if not np.isfinite(hi).all() or np.any(hi-lo > .01):
            raise ValueError(f"missing or ambiguous apron surface {np.array(xz)[~np.isfinite(hi)]}")
        return hi

    def regrade(self, key, xz, ink):
        f = self.frame
        after = self.soil(key, xz, ink)
        out = []
        for (x, z), y in zip(xz, after, strict=True):
            i, j = (x - f["x"]) / f["cell"], (z - f["z"]) / f["cell"]
            if not (i.is_integer() and j.is_integer() and 0 < i < f["cols"]-1 and 0 < j < f["rows"]-1):
                raise ValueError("unexpected contact lattice")
            k = int(j * f["cols"] + i)
            before, target = int(self.grid[k]), round(y * 100)
            if not 0 < before - target <= 54:
                raise ValueError(f"review changed entrance grade at {x},{z}")
            out.append([k, before, target])
        return out


@dataclass(frozen=True)
class Flight:
    # Builder's SITES placement, run start, depth and width before the 14 mm nosing.
    key: str
    builder: str
    block: tuple
    x: float
    north: float
    angle: float
    start: float
    depth: float
    width: float
    rise: float
    faces: range

    def world(self, u, y, d):
        a = np.radians(self.angle)
        c, s = np.cos(a), np.sin(a)
        return np.array([self.x + c*u + s*d, y, -self.north - s*u + c*d])

    def treads(self, scene):
        """Pair the exact two finish faces. Require all expected corners."""
        n = len(self.faces)
        run = self.depth/n
        levels = []
        for j, face in enumerate(self.faces):
            t = scene.take(self.block, face, 2, RED if self.block == BELL else QUARTZ)
            corners = t[[0, 0, 1, 1], [0, 1, 1, 2]]
            d = self.start + (j+.5)*run + .011
            u = self.width*.5 + .007
            expected = [self.world(side*u, 0, d+end*(run*.5+.011))
                        for side, end in [(-1,1), (1,1), (1,-1), (-1,-1)]]
            if (np.max(np.abs(np.asarray(expected)[:, [0,2]] - corners[:, [0,2]])) > .009
                    or not np.array_equal(t[0, [0, 2]], t[1, [0, 1]])):
                raise ValueError(f"changed step outline {self.key}/{face}")
            left, right = corners[[0, 3], 1].mean(), corners[[1, 2], 1].mean()
            levels.append([d, (left+right)*.5, (right-left)/(2*u)])
        levels = np.array(levels)
        if (np.max(np.abs(np.diff(levels[:, 1])+self.rise/n)) > .012
                or np.max(np.abs(levels[:, 2])) > .055):
            raise ValueError(f"recheck risers {self.key}")
        return levels

    def entry(self):
        return dict(host="campus.landmark.chime" if self.block == BELL else "campus.plot."+self.key,
                    key=self.key, source="src/campus/landmarks/landmarks.py#"+self.builder,
                    anchor=[*self.block, self.faces[-1]], triangles=[])


def strip(out, a, b, color=None):
    """Rows run left to right, back to front. Weld at source millimetres."""
    for x, y, p, q in zip(a[:-1], a[1:], b[:-1], b[1:], strict=True):
        for tri in ((x, p, y), (y, p, q)):
            points = np.round(tri, 3).tolist()
            out.append(points if color is None else [points, list(color)])


def course(f, out, us, levels):
    rows = [[f.world(u, y + u * slope, d) for u in us] for d, y, slope in levels]
    for a, b in zip(rows, rows[1:]):
        strip(out, a, b)
    return rows


def observatory(scene):
    f = Flight("360701428", "observatory", STAR, -780.9024, 313.1, 5.50010,
               5.437, 2.87, 11.837, 1.31, range(858, 923, 8))
    item = f.entry()
    mesh, apron = item["triangles"], []
    levels = f.treads(scene)
    porch = scene.take(STAR, 1270, 2, (185, 181, 166, 0))
    median = scene.take(STAR, 779, 2, STONE)
    if np.max(np.abs(porch[:, :, 1] - levels[0, 1])) > .005:
        raise ValueError("observatory porch datum")
    mesh.extend(porch.round(3).tolist())
    # The original top nosing ends 27 mm before the sill. Retain the stone
    # divider and side walls. Lateral access stops inside the two stone rails.
    for us in ([-5.55, -.647], [.647, 5.55]):
        course(f, mesh, us, [[5.41, levels[0, 1], 0], *levels, [8.32, 10.49, 0], [8.55, 10.41, 0]])
    mesh.extend(median.round(3).tolist())
    strip(mesh, [f.world(u, 10.59, 8.32) for u in (-.647, .647)],
          [f.world(u, 10.41, 8.55) for u in (-.647, .647)])

    # The toe floats above the lawn by 0.5–1.0 m. Reuse its stone material
    # for a drained forecourt that meets the grass outside both stair runs.
    lawn = (153, 183, 97, 4)
    us = np.linspace(-6.10, 6.10, 13)
    s = np.array([f.world(u, 0, 11.8) for u in us])
    h = scene.soil(STAR, s[:, [0, 2]], lawn)
    if np.min(h) < 9.30 or np.max(h) > 10.1:
        raise ValueError("changed observatory toe")
    first = [f.world(u, 10.43, 8.30) for u in us]
    second = [f.world(u, 10.41, 8.55) for u in us]
    outer = [f.world(u, y+.02, 11.80) for u, y in zip(us, h)]
    strip(apron, first, second, STONE)
    strip(mesh, second, outer)
    for i in range(len(us)-1):
        strip(apron, second[i:i+2], outer[i:i+2],
              STONE if i in (0, len(us)-2) else (184, 177, 161, 0))
    # Side and end returns close the exposed footing down into the turf.
    for i in (0, -1):
        edge = [f.world(us[i], 10.43, 5.40), first[i], second[i], outer[i]]
        if i == -1:
            edge.reverse()
        strip(apron, edge, [p * [1, 0, 1] + [0, 9.2, 0] for p in edge], STONE)
    strip(apron, outer, [p * [1, 0, 1] + [0, 9.2, 0] for p in outer], STONE)
    item["apron"] = apron
    item["coarse"] = scene.regrade(STAR, [(x, z) for z in range(-306, -297, 2)
                                          for x in range(-786, -773, 2)], lawn)
    return item


def museum(scene):
    f = Flight("205503560", "museum", EXHIBIT, -681.03628, -18.81989, -2.023029,
               22.386, 1.742, 4.344, .706, range(561, 578, 4))
    levels = f.treads(scene)
    item = f.entry()
    us = [-2.17, 2.17]
    # Keep the actual bars at 22.40 m. There is no passage into the shell.
    course(f, item["triangles"], us,
           [[f.start, levels[0, 1], 0], *levels, [24.35, 1.35, 0], [24.68, 1.17, 0]])
    # Retire the coarse three-node approximation of the flight. Both sides
    # share the same narrow paving strip underneath the true treads.
    item["coarse"] = scene.regrade(EXHIBIT, [(x, 42) for x in (-684, -682, -680)], (174, 170, 153, 0))
    apron = []
    upper = [f.world(u, 1.35, 24.12) for u in us]
    lower = [f.world(u, 1.35, 24.53) for u in us]
    strip(apron, upper, lower, STONE)
    strip(apron, lower, [f.world(u, 1.10, 24.53) for u in us], STONE)
    for i in (0, -1):
        edge = [upper[i], lower[i]]
        if i == -1:
            edge.reverse()
        strip(apron, edge, [p - [0, .25, 0] for p in edge], STONE)
    item["apron"] = apron
    return item


def bell(scene):
    f = Flight("3749349564", "bell", BELL, -1014.92, -81.19, 4.15,
               2.007, 1.875, 2.286, .948, range(193, 234, 8))
    levels = f.treads(scene)
    item = f.entry()
    # LS-002 has no plot. Match the six-sided floor to its real four
    # triangles on a different page; its surface is not a flat hexagon.
    floor = scene.take(BASE, 222, 4, RED)
    if abs(floor[:, :, 1].min() - levels[0, 1] + 1.15 * levels[0, 2]) > .01:
        raise ValueError("bell pavilion threshold")
    item["triangles"].extend(floor.round(3).tolist())
    course(f, item["triangles"], [-1.15, 1.15],
           [[2.005, *levels[0, 1:]], *levels, [4.11, -2.90, .045]])
    return item


def entrances(capture: Path) -> list[dict]:
    scene = Scene(capture)
    entries = [observatory(scene), museum(scene), bell(scene)]
    for entry in entries:
        a, b, c = np.asarray(entry["triangles"]).transpose(1, 0, 2)
        if np.any(np.cross(b-a, c-a)[:, 1] <= 0):
            raise ValueError("inverted entrance "+entry["key"])
    return entries
