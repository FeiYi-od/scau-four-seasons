# SPDX-License-Identifier: GPL-3.0-only
"""Check camera states, portable resources, mesh orientation and glTF import."""

from pathlib import Path
import sys

import bmesh
import bpy

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from build import stats


def inspect(root):
    values = stats(root)
    for ob in root.children_recursive:
        if ob.type != "MESH":
            continue
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        # glTF emits separate positions either side of a hard normal seam.
        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-8)
        assert all(e.is_manifold and e.is_contiguous for e in bm.edges), ob.name
        assert bm.calc_volume(signed=True) > 0, ob.name
        bm.free()
    print(values, flush=True)
    return values["bounds_m"]


def main():
    assert bpy.app.background and not bpy.data.filepath and "--factory-startup" in sys.argv
    folder = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
    bpy.ops.wm.open_mainfile(filepath=str(folder / "Campus-Cart.blend"), use_scripts=False)
    scene = bpy.context.scene
    assert not bpy.data.libraries
    assert not [i for i in bpy.data.images if i.filepath and not i.packed_file]
    for n in range(1, 5):
        scene.frame_set(n)
        assert scene.camera.name.startswith(f"{n:02} ")
        assert scene.objects["Studio.Studio"].hide_render == (n == 1)
        assert scene.objects["Lane.Road"].hide_render == (n != 1)
        assert (bpy.data.lights["灯下"].energy > 0) == (n == 1)
    bounds = inspect(scene.objects["Campus-Cart"])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(folder / "Campus-Cart.glb"), merge_vertices=True)
    glb = inspect(bpy.context.scene.objects["Campus-Cart"])
    for a, b in zip(bounds, glb):
        assert all(abs(x - y) < 0.0002 for x, y in zip(a, b)), (bounds, glb)
    assert sum(o.name.startswith("Swivel.") for o in bpy.context.scene.objects) == 4
    assert sum(o.name.startswith("Hub.") for o in bpy.context.scene.objects) == 4
    assert not [o for o in bpy.context.scene.objects if o.type in ("LIGHT", "CAMERA")]
    print("Portable files and four shots verified.")


if __name__ == "__main__":
    main()
