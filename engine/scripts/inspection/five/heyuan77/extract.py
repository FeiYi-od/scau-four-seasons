# SPDX-License-Identifier: GPL-3.0-only
"""Build QN-006 from source. Read metre geometry without render-only bevels."""
from pathlib import Path
import json
import runpy
import sys

import bpy
import numpy as np

sys.dont_write_bytecode = True
out = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
author = Path(__file__).resolve().parents[2] / "heyuan"
font = Path(bpy.utils.resource_path("LOCAL")) / "datafiles/fonts/Noto Sans CJK Regular.woff2"
sys.argv = ["blender", "--", str(out), "--preview", "--font", str(font)]
runpy.run_path(str(author / "build.py"), run_name="__main__")
bpy.context.view_layer.update()

parts = []
palette = {}
meshes = []
colours = []
end = 0
for ob in bpy.context.scene.objects:
    if ob.type != "MESH":
        continue
    me = ob.data
    group = ob.users_collection[0].name.split()[0]
    if group in {"06", "17", "63", "64", "65", "66", "90"}:
        continue
    m = ob.active_material
    if not m or not len(me.polygons):
        continue
    palette[m.name] = [*m.diffuse_color, m.roughness, m.metallic]
    xyz = np.empty(len(me.vertices) * 3, dtype=np.float32)
    me.vertices.foreach_get("co", xyz)
    w = np.asarray(ob.matrix_world, dtype=np.float32)
    xyz = xyz.reshape(-1, 3) @ w[:3, :3].T + w[:3, 3]
    me.calc_loop_triangles()
    ids = np.empty(len(me.loop_triangles) * 3, dtype=np.int32)
    me.loop_triangles.foreach_get("vertices", ids)
    geo = xyz[ids.reshape(-1, 3)]
    # Food counters and displays use several face materials within a single batch.
    if len(me.materials) > 1:
        slots = np.empty(len(me.polygons), dtype=np.int32)
        which = np.empty(len(me.loop_triangles), dtype=np.int32)
        me.polygons.foreach_get("material_index", slots)
        me.loop_triangles.foreach_get("polygon_index", which)
        swatches = np.array([list(slot.diffuse_color) for slot in me.materials])
        colour = swatches[slots[which]]
    else:
        colour = np.broadcast_to(m.diffuse_color[:], (len(geo), 4))
    colours.append(np.rint(np.clip(colour, 0, 1)*255).astype("u1"))
    parts.append([group, ob.name, m.name, end, end + len(geo)])
    meshes.append(geo)
    end += len(geo)
assert len(parts) > 8000 and end > 200000
np.save(out / "colours.npy", np.concatenate(colours))
np.save(out / "source.npy", np.concatenate(meshes))
(out / "parts.json").write_text(json.dumps([palette, parts], ensure_ascii=False))
print("QN-006", len(parts), end)
