# SPDX-License-Identifier: GPL-3.0-only
"""Open generated files in a disposable background process, then re-import GLBs."""

import json
import math
import sys
from pathlib import Path

import bpy as b
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1 :]
directory = Path(args[0]).resolve()
assert b.app.background and not b.data.filepath and "--disable-autoexec" in sys.argv
summary = {}
reference = None
modes = ["candidate"]
if (directory / "before.blend").is_file():
    modes.append("before")
if (directory / "photo.blend").is_file():
    modes.append("photo")


def point(v):
    return [round(i, 5) for i in v]


def check_approaches(scene, frame, mode):
    deps = b.context.evaluated_depsgraph_get()

    def height(x, y, z):
        # First upward-facing tread below a clear approach at knee height.
        ok, p, normal, idx, ob, mat = scene.ray_cast(
            deps, frame @ Vector((x, y, z + 0.58)), (0, 0, -1), distance=1.95
        )
        assert ok and normal.z > 0.0, (x, y, p, normal)
        return p.z - frame.translation.z

    results = {}
    for direction, first, last, y, level in [
        ("west", -22.45 if mode == "candidate" else -22.75, -18.96, -1.18, 0),
        ("east", 33.04 if mode == "candidate" else 24, 17.57, -1.27, 0 if mode == "candidate" else -3.32),
    ]:
        profiles = []
        for offset in (-0.48, 0, 0.48):
            k = math.ceil(abs(last - first) / 0.024)
            heights = [height(first + (last - first) * j / k, y + offset, level) for j in range(k + 1)]
            jump = max(abs(a - b) for a, b in zip(heights, heights[1:]))
            assert jump < 0.185 and abs(heights[-1] - level) < 0.02, (direction, jump, heights[-1])
            profiles.append(point((heights[0], heights[-1], jump)))
        results[direction] = profiles
    return results


for mode in modes:
    b.ops.wm.open_mainfile(filepath=str(directory / (mode + ".blend")), load_ui=False, use_scripts=False)
    scene = b.context.scene
    assert scene["mode"] == mode
    assert not b.data.libraries and not [
        i for i in b.data.images if i.source == "FILE" and not i.packed_file and i.filepath
    ]
    assert not [o for o in scene.objects if o.type == "FONT"]
    assert len([m for m in scene.timeline_markers if m.camera]) == 4
    scene.frame_set(1)
    b.context.view_layer.update()
    cam = scene.camera
    sun = next(o for o in scene.objects if o.type == "LIGHT")
    state = (
        [list(row) for row in cam.matrix_world],
        cam.data.lens,
        cam.data.shift_y,
        [list(row) for row in sun.matrix_world],
        sun.data.energy,
        list(sun.data.color),
        sun.data.angle,
    )
    if mode == "candidate":
        reference = state
    elif mode == "before":
        assert state == reference
        summary[mode] = {"matched_view_and_sun": True}
        continue
    objects = [o for o in scene.objects if o.name.startswith("LS-012") and o.type == "MESH"]
    root = b.data.objects["LS-012 · 中心"]
    assert len(objects) > 180
    assert abs(root.location.x + 629.342713) < 0.0001 and abs(root.location.y + 91.559838) < 0.0001
    assert abs(root.location.z - 5.047082) < 0.0001
    assert all(o.parent == root and not o.hide_render for o in objects)
    assert all(not o.data.validate() for o in objects)
    physical = [o for o in objects if ".Approach." not in o.name]
    pts = [o.matrix_world @ Vector(v) for o in physical for v in o.bound_box]
    projected = [world_to_camera_view(scene, cam, p) for p in pts]
    extremes = [
        min(v.x for v in projected),
        max(v.x for v in projected),
        min(v.y for v in projected),
        max(v.y for v in projected),
    ]
    assert min(extremes[0], extremes[2]) > -0.025 and max(extremes[1], extremes[3]) < 1.025, extremes
    stats = dict(
        objects=len(objects),
        roof_world_z=round(max(p.z for p in pts), 4),
        main_view_bounds=point(extremes),
        approaches=check_approaches(scene, root.matrix_world, mode),
    )
    glb = directory / (mode + ".glb")
    if glb.exists():
        b.ops.wm.read_factory_settings(use_empty=True)
        b.ops.import_scene.gltf(filepath=str(glb))
        objs = list(b.context.scene.objects)
        assert all(o.name.startswith("LS-012") for o in objs)
        assert (b.data.objects["LS-012 · 中心"].matrix_world.translation).length < 0.0001
        stats["glb_meshes"] = sum(o.type == "MESH" for o in objs)
        assert stats["glb_meshes"] == len(objects)
    summary[mode] = stats
print("LS-012", json.dumps(summary, ensure_ascii=False))
(directory / "verified.json").write_text(json.dumps(summary, indent=2), encoding="utf8")
