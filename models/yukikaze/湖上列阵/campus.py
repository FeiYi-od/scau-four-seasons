# SPDX-License-Identifier: MIT
"""Read the original Wushan contact grid, trees and packed campus pages."""

import gzip
import hashlib
import json
from pathlib import Path

import numpy as np
import shapely as sh


def unpack(data):
    offset = 4 + int.from_bytes(data[:4], "little")
    return json.loads(data[4:offset]), memoryview(data)[offset:]


def signed16(data, n):
    lo, hi = np.frombuffer(data, "u1", 2 * n).reshape(2, n).astype("<i2")
    return lo + (hi << 8)


class Terrain:
    def __init__(self, engine):
        self.engine = Path(engine)
        self.atlas = json.loads(
            (self.engine / "content/campus/atlas.json").read_bytes()
        )
        meta, buf = unpack(gzip.decompress(self.read(self.atlas["contact"])))
        self.cell = meta["step"]
        self.x = np.arange(0, meta["width"] + 1, self.cell) + meta["x"]
        self.z = np.arange(0, meta["height"] + 1, self.cell) + meta["z"]
        w, h = len(self.x), len(self.z)
        self.height = signed16(buf, w * h).reshape(h, w).cumsum(1, dtype="<i2")
        size = (w * h + 7) // 8
        wet = np.frombuffer(buf, "u1", size, 2 * w * h)
        self.wet = np.unpackbits(wet, bitorder="little")[: w * h].reshape(h, w)
        pos = 2 * w * h + size + ((w - 1) * (h - 1) + 7) // 8
        n = meta["trees"]
        self.trees = np.stack(
            [signed16(buf[pos + 2 * n * j :], n) for j in range(6)], axis=1
        )

    def read(self, file):
        path = self.engine / "public" / file["path"]
        if path.exists():
            data = path.read_bytes()
        else:
            pages = sorted(path.parent.glob(path.stem + ".[0-9][0-9][0-9].wsp"))
            data = b"".join(page.read_bytes() for page in pages)
        if hashlib.sha256(data).hexdigest() != file["sha256"]:
            raise ValueError(f"Campus asset missing or out of date: {path.name}")
        return data

    def obstacles(self, lake, level):
        x0, z0, x1, z1 = lake.bounds
        ix = np.flatnonzero((self.x >= x0) & (self.x <= x1))
        iz = np.flatnonzero((self.z >= z0) & (self.z <= z1))
        x, z = np.meshgrid(self.x[ix], self.z[iz])
        index = np.ix_(iz, ix)
        blocked = (self.wet[index] == 0) | (self.height[index] > (level + 0.17) * 100)
        inside = sh.contains_xy(lake, x, z) & blocked
        x, z = x[inside], z[inside]
        r = self.cell / 2
        obstacles = sh.union_all(sh.box(x - r, z - r, x + r, z + r))
        trees = self.trees
        x, z = trees[:, 0] * 0.1, trees[:, 2] * 0.1
        near = (x > x0 - 20) & (x < x1 + 20) & (z > z0 - 20) & (z < z1 + 20)
        crowns = sh.buffer(sh.points(x[near], z[near]), trees[near, 3] * 0.01)
        return obstacles.union(sh.union_all(crowns[sh.intersects(crowns, lake)]))

    def geometry(self):
        info = self.atlas["geometry"]
        if "storage" not in info:
            return self.read(info)
        storage = info["storage"]
        chunks = [self.read(storage[k]) for k in ("base", "revision")]
        data = b"".join(chunks[i][pos : pos + n] for i, pos, n in storage["spans"])
        if hashlib.sha256(data).hexdigest() != info["sha256"]:
            raise ValueError("Campus scene checksum mismatch")
        return data

    def fragments(self, sites, max_level=1, all_materials=False):
        """Decode the colour layers around the lake districts."""
        header, pages = unpack(self.geometry())
        offset = 0
        for level, _, _, _, x0, _, z0, x1, _, z1, length, _ in header["pages"]:
            blob = pages[offset : offset + length]
            offset += length
            if level > max_level or not any(
                x0 - 460 < x < x1 + 460 and z0 - 460 < z < z1 + 460 for x, z in sites
            ):
                continue
            chunks, raw = unpack(gzip.decompress(blob))
            pos = 0
            for count, x, y, z, step, material in chunks:
                chunk = raw[pos:]
                pos += count * (27 if material >= 2 else 22)
                if material != 0 and not all_materials:
                    continue
                split = (
                    np.frombuffer(chunk, "u1", 18 * count)
                    .reshape(9, 2, count)
                    .astype("<i2")
                )
                triangles = (split[:, 0] + (split[:, 1] << 8)).T.reshape(count, 3, 3)
                triangles[:, 1:, :] += triangles[:, 0:1, :]
                verts = triangles.astype("f") * step + np.array([x, y, z], "f")
                rgb = None
                if material == 0:
                    rgb = (
                        np.frombuffer(chunk, "u1", 4 * count, 18 * count)
                        .reshape(4, count)
                        .T[:, :3]
                    )
                yield level, verts, rgb

    def above_water(self, surfaces):
        """Find overhanging WSP geometry even when a grid sample missed it."""
        # A shore margin already protects the outer 3 m. Keep a 2 m
        # interior for intersection tests so tiny edge meshes can be skipped.
        interior = [shape.buffer(-2) for shape, level in surfaces]
        sites = [p.centroid.coords[0] for p in interior]
        boxes = [shape.bounds for shape in interior]
        result = [[] for _ in surfaces]
        for shape in interior:
            sh.prepare(shape)
        for _, v, _ in self.fragments(sites, max_level=2, all_materials=True):
            low, high = v.min(1), v.max(1)
            lo, hi = low.min(0), high.max(0)
            for i, (_, level) in enumerate(surfaces):
                x0, z0, x1, z1 = boxes[i]
                if (
                    hi[0] < x0
                    or lo[0] > x1
                    or hi[2] < z0
                    or lo[2] > z1
                    or hi[1] < level + 0.17
                ):
                    continue
                near = (
                    (low[:, 0] <= x1)
                    & (high[:, 0] >= x0)
                    & (low[:, 2] <= z1)
                    & (high[:, 2] >= z0)
                    & (high[:, 1] > level + 0.17)
                )
                if not np.any(near):
                    continue
                faces = sh.convex_hull(sh.polygons(v[near, :, 0::2]))
                result[i].extend(faces[sh.intersects(interior[i], faces)])
        # Include vertical walls, whose projections are only line segments.
        return [sh.union_all(sh.buffer(parts, 0.025, quad_segs=2)) for parts in result]

    def scenery(self, lakes):
        """Keep trees, relief and the coloured building/shore mesh around each row."""
        sites = [
            np.mean(lake["fit"]["centers"], axis=0) for lake in lakes if lake["fit"]
        ]
        vertices, colors = [], []
        for level, v, rgb in self.fragments(sites):
            center = v.mean(1)
            distance2 = np.minimum.reduce(
                [(center[:, 0] - x) ** 2 + (center[:, 2] - z) ** 2 for x, z in sites]
            )
            area = (
                np.linalg.norm(np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]), axis=1)
                / 2
            )
            ix = (
                np.rint((center[:, 0] - self.x[0]) / self.cell)
                .astype(int)
                .clip(0, len(self.x) - 1)
            )
            iz = (
                np.rint((center[:, 2] - self.z[0]) / self.cell)
                .astype(int)
                .clip(0, len(self.z) - 1)
            )
            height = v[:, :, 1].max(1) - self.height[iz, ix] * 0.01
            close = (distance2 < 195**2) & (area > 0.09) & (height > 0.13)
            far = (distance2 < 435**2) & (area > 1.5) & (height > 1.4)
            keep = (close | far) & (area < 12500)
            if np.any(keep):
                vertices.append(v[keep])
                colors.append(rgb[keep])
        v = np.concatenate(vertices)
        rgb = np.concatenate(colors)
        # Signed centimetres in the Wushan map coordinate system. The campus
        # spans kilometres, so use 32-bit positions and transpose the bytes.
        coordinates = (
            np.rint(v.reshape(-1, 9) * 100).astype("<i4").view("u1").reshape(-1, 36)
        )
        tree_x, tree_z = self.trees[:, 0] * 0.1, self.trees[:, 2] * 0.1
        trees = self.trees[
            np.minimum.reduce([(tree_x - x) ** 2 + (tree_z - z) ** 2 for x, z in sites])
            < 420**2
        ]
        ground = self.height.copy()
        # Recess wet samples in the preview only. Deck and dry grid samples
        # remain unchanged, and the source hydrology triangles form the top.
        for lake in lakes:
            poly = sh.union_all(sh.polygons(np.asarray(lake["faces"])[:, :, [0, 2]]))
            region = sh.contains_xy(poly, self.x[None, :], self.z[:, None])
            wet = region & (self.wet > 0) & (ground < (lake["level"] + 0.17) * 100)
            ground[wet] = np.minimum(ground[wet], round(lake["level"] * 100) - 60)
        shape = {
            "origin": [int(self.x[0]), int(self.z[0])],
            "step": self.cell,
            "cols": len(self.x),
            "rows": len(self.z),
            "triangles": len(v),
            "trees": len(trees),
        }
        geometry = np.concatenate([coordinates, rgb], 1).T.copy().tobytes()
        return shape, ground.tobytes() + trees.tobytes() + geometry

    def plate(self):
        meta, pixels = unpack(
            gzip.decompress(
                (self.engine / "public/campus/overflight.bin.gz").read_bytes()
            )
        )
        if meta["geometry"] != self.atlas["geometry"]["sha256"]:
            raise ValueError("Campus map image does not match the geometry")
        return pixels[: meta["albedo"]]
