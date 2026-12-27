# SPDX-License-Identifier: MIT
"""Grade and road context. Neither the survey nor the road hints replace the rendered geometry."""

import gzip
import json
from hashlib import sha256
from pathlib import Path

import numpy as np
import shapely as sh

from section import read

NAVIGATION = Path(__file__).resolve().parents[3] / "public/campus/navigation.bin.gz"


def diagonal(a, b, c, d, u, v):
    # Match the client's two triangles, not a bilinear saddle.
    return a + (b - a) * u + (c - a) * v + (a + d - b - c) * np.maximum(0, u + v - 1)


class Ground:
    def __init__(self, tape, navigation=NAVIGATION):
        self.frame = f = tape.meta["frame"]
        w, h = f["cols"], f["rows"]
        self.grid = np.fromfile(tape.folder / "survey.i16", "<i2").astype(float)
        data = read(tape.folder / "road-grade.json")
        if (
            self.grid.size != w * h
            or f["cell"] <= 0
            or w < 2
            or h < 2
            or [data["cols"], data["rows"], data["divisions"]] != [w, h, 4]
        ):
            raise ValueError("Incomplete authoring heightfield")
        patches = np.asarray(data["patches"], dtype=np.int64).reshape(-1, 26)
        keys = patches[:, 0]
        if (
            np.any(np.diff(keys) <= 0)
            or np.any(keys < 0)
            or np.any(keys >= w * (h - 1))
            or np.any(keys % w == w - 1)
        ):
            raise ValueError("Invalid road patch")
        self.index = np.zeros(w * h, dtype=np.int32)
        self.index[keys] = np.arange(len(keys)) + 1
        self.offsets = np.vstack([np.zeros((1, 25)), patches[:, 1:]])
        self.boundary = None
        self.tree = None
        if tape.meta.get("navigation"):
            packed = Path(navigation).read_bytes()
            if sha256(packed).hexdigest() != tape.meta["navigation"]:
                raise ValueError("Navigation and captured world do not match")
            blob = gzip.decompress(packed)
            nav = json.loads(blob[4 : 4 + int.from_bytes(blob[:4], "little")])
            self.boundary = sh.union_all([sh.Polygon(line) for line in nav["boundary"]])
            sh.prepare(self.boundary)
            self.roads = nav["roads"]
            self.lines = np.array([sh.LineString(row[4]) for row in self.roads], dtype=object)
            if len(self.lines):
                self.tree = sh.STRtree(self.lines)
            self.widths = np.array([row[2] for row in self.roads])

    def height(self, xz):
        f = self.frame
        w = f["cols"]
        x, z = ((xz - [f["x"], f["z"]]) / f["cell"]).T
        i = np.floor(x).astype(int).clip(0, w - 2)
        j = np.floor(z).astype(int).clip(0, f["rows"] - 2)
        k = i + w * j
        u = (x - i).clip(0, 1)
        v = (z - j).clip(0, 1)
        base = diagonal(*(self.grid[k + t] for t in (0, 1, w, w + 1)), u, v)
        a = (u * 4).astype(int).clip(0, 3)
        b = (v * 4).astype(int).clip(0, 3)
        patch = self.index[k]
        tweak = diagonal(*(self.offsets[patch, a + 5 * b + t] for t in (0, 1, 5, 6)), u * 4 - a, v * 4 - b)
        return (base + tweak) * 0.01

    def describe(self, xz):
        """Find witnesses on a registered carriageway even outside campus polygons."""
        scope = np.full(len(xz), "survey", dtype=object)
        road = [None] * len(xz)
        if self.boundary is not None:
            scope[:] = np.where(sh.contains_xy(self.boundary, *xz.T), "campus", "outside")
        if self.tree is not None:
            points = sh.points(xz)
            closest = self.tree.nearest(points)
            distances = sh.distance(points, self.lines[closest])
            for i in np.flatnonzero(distances <= self.widths[closest] * 0.5 + 1):
                k = closest[i]
                key, name, width, role, _ = self.roads[k]
                if distances[i] <= width * 0.5 and scope[i] == "outside":
                    scope[i] = "approach"
                road[i] = {
                    "id": key,
                    "name": name,
                    "type": role,
                    "offset": round(float(distances[i]), 3),
                    "width": width,
                }
        return scope, road
