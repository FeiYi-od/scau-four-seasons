# SPDX-License-Identifier: GPL-3.0-only
"""Run on the reopened study model to detect coordinate loss in the Blender export."""
import json
import os
from pathlib import Path

import bpy
import numpy as np

folder = Path(os.environ["T"]) / "model"
counts = {}
for obj in bpy.context.scene.objects:
    if obj.type != "MESH":
        continue
    key = obj["R74"]
    points = np.empty((len(obj.data.vertices), 3), dtype="f")
    obj.data.vertices.foreach_get("co", points.ravel())
    if key == "bed":
        expected = np.load(folder / "final.npz")["bed"]
        np.testing.assert_array_equal(points[:, 2], expected.ravel())
    else:
        np.testing.assert_array_equal(points, np.load(folder / (key + ".npz"))["p"].astype("f"))
    counts[key] = len(points)
if not {"bed", "drive", "verge", "foot", "paving"}.issubset(counts):
    raise RuntimeError("地形或路面缺失")
(folder / "ground-verified.json").write_text(json.dumps(counts, indent=2))
print("回读通过，已核对地形高度和道路、桥隧、水面坐标。", len(counts))
