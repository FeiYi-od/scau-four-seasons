# SPDX-License-Identifier: GPL-3.0-only
"""Road/terrain-only path, without the full R60.1 model or production materials."""
import json
from pathlib import Path

import numpy as np


def prepare(folder, seeds):
    initial = folder / "initial"
    initial.mkdir()
    bases = folder / "bases"
    bases.mkdir()
    lookup = {}
    with np.load(seeds) as values:
        (bases / "doors.json").write_bytes(values["doors"].tobytes())
        for key in values.files:
            if key == "doors" or key.endswith((".t", ".m")):
                continue
            record = {"p": values[key]}
            for suffix in ("t", "m"):
                if key + "." + suffix in values:
                    record[suffix] = values[key + "." + suffix]
            lookup[key] = f"{len(lookup)}.npz"
            np.savez(initial / lookup[key], **record)
    (initial / "map.json").write_text(json.dumps(lookup), encoding="utf-8")


def lakes():
    from base74 import waters, polygon
    import shapely as sh

    heights = json.loads(Path("lake-levels.json").read_text(encoding="utf-8"))
    for i, lake in enumerate(waters):
        outline = polygon(lake)
        z = heights[str(lake.get("id", 0))] - .55
        tri = sh.constrained_delaunay_triangles(outline)
        xy = sh.get_coordinates(tri).reshape(-1, 4, 2)[:, :3]
        xy, faces = np.unique(xy.reshape(-1, 2), axis=0, return_inverse=True)
        faces = faces.reshape(-1, 3)
        pts = xy[faces]
        reversed_face = np.linalg.det(pts[:, 1:] - pts[:, :1]) < 0
        faces[reversed_face] = faces[reversed_face, ::-1]
        np.savez(f"model/water-{i}.npz", p=np.c_[xy, np.full(len(xy), z)], t=faces,
                 name=lake.get("name") or f"水面 {i + 1}")


if __name__ == "__main__":
    lakes()
