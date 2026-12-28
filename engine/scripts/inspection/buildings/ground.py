# SPDX-License-Identifier: MIT
"""Local measurements of the mounted surface. Never use the roof as a ground sample."""
from pathlib import Path
from functools import lru_cache
import json

import numpy as np
import shapely as sh

from .source import pose, require


@lru_cache(maxsize=4)
def refinement(folder, shape):
    """Read the final half-metre road offsets, not the original ungraded grid."""
    source = json.loads((folder/"road-grade.json").read_bytes())
    require((source["rows"], source["cols"]) == shape and source["divisions"] == 4,
            "Road subdivisions changed")
    patches = np.asarray(source["patches"], dtype=np.int32).reshape(-1, 26)
    keys = patches[:, 0]
    require(np.all(np.diff(keys) > 0), "Out-of-order road samples")
    return keys, patches[:, 1:]


def sample(q, a, b, c, d):
    u, v = q.T
    return a+(b-a)*u+(c-a)*v+(a+d-b-c)*np.maximum(0., u+v-1)


class Ground:
    def __init__(self, spec, base, grid, xyz, ink):
        self.origin, self.turn = pose(spec)
        self.base = np.asarray(base, float)
        self.fine = None
        self.grid = np.asarray(grid, float)
        self.xyz = np.asarray(xyz, float)
        self.ink = np.asarray(ink)
        self.local = (self.xyz-self.origin)@self.turn
        flat = self.local[:, :, [0, 2]]
        self.tree = sh.STRtree(sh.polygons(flat))
        matrix = np.concatenate((flat, np.ones((*flat.shape[:2], 1))), axis=2)
        self.planes = np.linalg.solve(matrix, self.local[:, :, 1:2]).reshape(-1, 3)

    @classmethod
    def crop(cls, folder, spec, bounds):
        """Keep actual terrain, apron and path faces. Exclude shell, hardware and old stairs."""
        folder = Path(folder)
        if (folder/"capture.json").is_file():
            meta = json.loads((folder/"capture.json").read_bytes())
            box = meta["frame"]
            require([box["x"], box["z"], box["cell"]] == [-1600, -1152, 2], "Survey frame changed")
            base = [box["x"], box["z"]]
            grid = np.fromfile(folder/"survey.i16", "<i2").reshape(box["rows"], box["cols"])*.01
            catalog = json.loads((folder/"visible.json").read_bytes())
            xyz, ink = [], []
            dtype = np.dtype([("index", "<u4"), ("color", "u1", 4), ("p", "<f4", (3, 3))])
            left, top, right, bottom = bounds
            with (folder/"visible.bin").open("rb") as f:
                for _, _, lod, _, _, count in catalog:
                    if lod:
                        f.seek(count*dtype.itemsize, 1)
                        continue
                    block = np.fromfile(f, dtype, count)
                    p = block["p"]
                    keep = ((p[:, :, 0].max(1) >= left) & (p[:, :, 0].min(1) <= right)
                            & (p[:, :, 2].max(1) >= top) & (p[:, :, 2].min(1) <= bottom))
                    if keep.any():
                        xyz.append(p[keep])
                        ink.append(block["color"][keep])
                require(f.tell() == (folder/"visible.bin").stat().st_size, "Incomplete terrain tape")
            require(xyz, "No visible terrain in registration")
            xyz, ink = map(np.concatenate, (xyz, ink))
        else:
            # Small, lossless region cut from the same survey tape.
            with np.load(folder/(spec["id"]+".npz"), allow_pickle=False) as p:
                base, grid = p["origin"], p["grid"]
                levels = np.asarray([r[2] for r in json.loads(str(p["chunks"]))])
                keep = levels[p["chunk"]] == 0
                xyz, ink = p["q"][keep], p["ink"][keep]
        t = xyz.astype(float)
        cross = np.cross(t[:, 1]-t[:, 0], t[:, 2]-t[:, 0])
        top = (abs(cross[:, 1]) > .65*np.linalg.norm(cross, axis=1)) & (abs(cross[:, 1]) > 1e-7)
        # Numeric material codes are from R74's signed palette. The
        # unnumbered rock is also used on plinths, so match its colour.
        hues = ink[:, :3].astype(int)@[65536, 256, 1]
        codes = ink[:, 3]
        surface = np.isin(codes, [4, 5, 6, 7, 8, 88, 89, 90, 100, 101, 102, 103])
        surface |= (codes == 0) & np.isin(hues, [0xaeaa99, 0xb5ad99, 0xaa947a])
        keep = top & surface
        require(keep.any(), "Review the local terrain classification")
        ground = cls(spec, base, grid, xyz[keep], ink[keep])
        if (folder/"capture.json").is_file():
            ground.fine = refinement(folder, grid.shape)
        return ground

    def bed(self, xz):
        """The installed two-triangle grade in the parcel frame. No bilinear interpolation."""
        xz = np.asarray(xz).reshape(-1, 2)
        at = xz@self.turn[np.ix_([0, 2], [0, 2])].T+self.origin[[0, 2]]
        ij = (at-self.base)/2
        i, j = np.floor(ij).astype(int).T
        require(i.min() >= 0 and j.min() >= 0 and i.max()+1 < self.grid.shape[1]
                and j.max()+1 < self.grid.shape[0], "Ground sample outside registration")
        uv = ij-np.floor(ij)
        a, b = self.grid[j, i], self.grid[j, i+1]
        c, d = self.grid[j+1, i], self.grid[j+1, i+1]
        y = sample(uv, a, b, c, d)-self.origin[1]
        if self.fine is not None and len(self.fine[0]):
            ids, patch = self.fine
            cells = j*self.grid.shape[1]+i
            k = np.minimum(np.searchsorted(ids, cells), len(ids)-1)
            use = ids[k] == cells
            if use.any():
                where = uv[use]*4
                x, z = np.floor(where).astype(int).T
                n = z*5+x
                at = k[use]
                y[use] += sample(where-np.floor(where), patch[at, n], patch[at, n+1],
                                 patch[at, n+5], patch[at, n+6])*.01
        return y

    def measure(self, xz):
        xz = np.asarray(xz).reshape(-1, 2)
        grade = self.bed(xz)
        active = grade.copy()
        hits, ids = self.tree.query(sh.points(xz), predicate="intersects")
        if len(hits):
            y = (self.planes[ids, :2]*xz[hits]).sum(1)+self.planes[ids, 2]
            keep = (abs(y-grade[hits]) < .50)
            np.maximum.at(active, hits[keep], y[keep])
        return active

    def summary(self, xz):
        xz = np.asarray(xz).reshape(-1, 2)
        obs = self.measure(xz)
        return dict(minimum=float(obs.min()), maximum=float(obs.max()),
                    range=float(np.ptp(obs)), measured=len(xz))
