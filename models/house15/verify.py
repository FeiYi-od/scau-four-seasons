# SPDX-License-Identifier: GPL-3.0-only
"""Reopen LS-013 and optionally verify the isolated R74.4 reference without editing it."""

import argparse
import json
import math
import sys
from itertools import pairwise
from pathlib import Path

import bpy as b
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
from mathutils.bvhtree import BVHTree

if not b.app.background or b.data.filepath or "--disable-autoexec" not in sys.argv:
    raise RuntimeError("Run in a fresh background process with --disable-autoexec")
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("directory", type=Path)
parser.add_argument(
    "--site", type=Path, help="optional extracted LS-013 site.blend, including locked references"
)
parser.add_argument("--render", action="store_true")
parser.add_argument("--optix", action="store_true")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
out = args.directory.resolve()
has_old = (out / "before.blend").is_file()
shots = [("candidate", "Overview", "after"), ("candidate", "Detail", "side"), ("candidate", "Side", "east")]
if has_old:
    shots.insert(0, ("before", "Overview", "before"))
for path in [out / "verified.json"] + ([out / (n + ".png") for _, _, n in shots] if args.render else []):
    if path.exists():
        raise FileExistsError(path)
summary = {}


def values(seq):
    return [round(float(v), 6) for v in seq]


def open_scene(path):
    b.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
    b.context.view_layer.update()
    return b.context.scene


entries = [("west", -20.50, -18.137, -0.96, -1.74, -19.685), ("east", 20.67, 18.16, -1.27, 0, 20.0245)]


def check_approaches(scene, pose):
    deps = b.context.evaluated_depsgraph_get()
    ans = {}
    for name, start, end, y, z, _ in entries:
        step = 0
        count = math.ceil(abs(end - start) / 0.02)
        for j in range(27):
            ys = y - 0.52 + 0.04 * j
            line = []
            for k in range(count + 1):
                x = start + (end - start) * k / count
                origin = pose @ Vector((x, ys, z + 0.6))
                hit, p, n, _, ob, _ = scene.ray_cast(deps, origin, (0, 0, -1), distance=1.5)
                assert hit and n.z > 0.7, (name, x, ys, ob, n)
                line.append(p.z - pose.translation.z)
                p.z += 0.04
                clear = scene.ray_cast(deps, p, (0, 0, 1), distance=1.96)
                assert not clear[0], (name, x, ys, clear[4])
            step = max(step, max(abs(a - b) for a, b in pairwise(line)))
            assert abs(line[-1] - z) < 0.012, (name, ys, line[-1])
        assert step < 0.185, (name, step)
        ans[name] = {
            "samples": 27 * (count + 1),
            "max_step_m": round(step, 5),
            "width_m": 1.04,
            "clear_height_m": 2.0,
        }
    return ans


def read_scene(mode):
    scene = open_scene(out / (mode + ".blend"))
    assert scene["mode"] == mode and scene.unit_settings.system == "METRIC"
    assert not b.data.libraries
    # Appending the old house records the source file as library_weak_reference.
    # These provenance pointers are not dependencies.
    weak = {
        Path(b.path.abspath(a.library_weak_reference.filepath)).resolve()
        for c in (b.data.meshes, b.data.materials, b.data.node_groups, b.data.objects)
        for a in c
        if a.library_weak_reference
    }
    assert not {Path(v).resolve() for v in b.utils.blend_paths(absolute=True, packed=False)} - weak
    assert all(not i.filepath or i.packed_file for i in b.data.images)
    assert all(not m.validate(clean_customdata=False) for m in b.data.meshes)
    cams = [scene.objects[n] for n in ("Overview", "Detail", "Side", "Slope", "Match")]
    sun = next(o for o in scene.objects if o.type == "LIGHT")
    return scene, (
        [(o.matrix_world.copy(), o.data.lens, o.data.shift_y) for o in cams],
        sun.matrix_world.copy(),
        sun.data.energy,
        list(sun.data.color),
        sun.data.angle,
        scene.world.node_tree.nodes.get("Background").inputs[1].default_value,
        scene.view_settings.look,
        scene.view_settings.exposure,
    )


def render(scene, key, filename):
    scene.camera = scene.objects[key]
    c = scene.cycles
    c.samples = 18
    if args.optix:
        prefs = b.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "OPTIX"
        prefs.refresh_devices()
        for dev in prefs.devices:
            dev.use = dev.type == "OPTIX"
        assert any(d.use for d in prefs.devices)
        c.device = "GPU"
        c.denoiser = "OPTIX"
        c.denoising_use_gpu = True
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    scene.render.filepath = str(out / (filename + ".png"))
    b.ops.render.render(write_still=True)


scene, state = read_scene("candidate")
root = scene.objects["LS-013 · 中心"]
pose = root.matrix_world.copy()
assert (pose.translation - Vector((-730.496, -88.794, 4.21429585))).length < 0.0002
assert abs(pose.to_euler().z - math.radians(-0.68451239)) < 0.00001
objects = list(b.data.collections["LS-013 · 十五号楼"].objects)
assert all(o == root or (o.parent == root and o.type == "MESH" and not o.hide_render) for o in objects)
points = [o.matrix_world @ Vector(p) for o in objects if o.type == "MESH" for p in o.bound_box]
projected = [world_to_camera_view(scene, scene.camera, p) for p in points]
bbox = values(
    [
        min(v.x for v in projected),
        max(v.x for v in projected),
        min(v.y for v in projected),
        max(v.y for v in projected),
    ]
)
assert min(bbox[::2]) >= 0 and max(bbox[1::2]) <= 1, bbox
summary["candidate"] = {
    "objects": len(objects) - 1,
    "bbox": bbox,
    "top_z_m": round(max(p.z for p in points), 5),
    "approaches": check_approaches(scene, pose),
}
print(summary, flush=True)
if has_old:
    scene, reference = read_scene("before")
    assert state == reference
    ref = b.data.collections["REF · 383469181"]
    assert len(ref.objects) == 3 and not any(o.name.startswith("LS-013") for o in scene.objects)
    summary["before"] = {"matched_cameras_and_sun": True, "source_objects": len(ref.objects)}
if args.site:
    site = open_scene(args.site)
    # Local BVHs for measurement only. Site extraction objects stay locked.
    inv = pose.inverted()

    def reference_mesh(suffix):
        obj = next(o for o in site.objects if o.name.startswith("参照 ") and o.name.endswith(suffix))
        matrix = inv @ obj.matrix_world
        mesh = obj.data
        return BVHTree.FromPolygons(
            [matrix @ v.co for v in mesh.vertices], [p.vertices[:] for p in mesh.polygons]
        )

    layers = {
        k: reference_mesh(k)
        for k in (
            "路缘石及慢行带",
            "校园车行道",
            "路牙、边沟与排水箅",
            "水平散水",
            "立面至地基",
            "承托与接地踏步",
            "防滑刻边",
        )
    }

    def contact(name, x, y):
        p = layers[name].ray_cast((x, y, 1), (0, 0, -1), 6)[0]
        return None if p is None else p.z

    results = {}
    for direction, _, _, y, z, edge in entries:
        x = edge + math.copysign(0.016, edge)
        half = 1.885 if x < 0 else 2.76
        center = y if x < 0 else -1.17
        heights = []
        outer = z - 0.16 if x < 0 else z - 0.28
        for j in range(101):
            v = center + half * (j / 50 - 1)
            hit = contact("路缘石及慢行带", x, v)
            assert (
                hit is not None
                and contact("校园车行道", x, v) is None
                and contact("路牙、边沟与排水箅", x, v) is None
            ), (direction, x, v)
            heights.append(hit)
        assert max(heights) < outer and outer - min(heights) < 0.185
        results[direction] = {
            "x": x,
            "local_y_m": values((center - half, center + half)),
            "verge_world_z_m": values(
                (min(heights) + pose.translation.z, max(heights) + pose.translation.z)
            ),
            "step_m": values((outer - max(heights), outer - min(heights))),
            "samples": len(heights),
        }
    overlap = contact("水平散水", -18.50, -0.96)
    results["west_conflict_above_threshold_m"] = round(overlap + 1.74, 5)
    for side in ("north", "south"):
        limits = []
        for suffix in ("承托与接地踏步", "防滑刻边"):
            obj = next(o for o in site.objects if o.name.endswith(suffix))
            points = [
                obj.matrix_world @ v.co
                for v in obj.data.vertices
                if ((inv @ obj.matrix_world) @ v.co).y * (1 if side == "north" else -1) > 0
            ]
            if points:
                limits.append(
                    [
                        suffix,
                        values(min(p[i] for p in points) for i in range(3)),
                        values(max(p[i] for p in points) for i in range(3)),
                    ]
                )
        results[side + "_retained"] = limits
    summary["host"] = results
if args.render:
    current = None
    for mode, key, name in shots:
        if mode != current:
            scene = open_scene(out / (mode + ".blend"))
            current = mode
        render(scene, key, name)
print("LS-013", json.dumps(summary, ensure_ascii=False), flush=True)
(out / "verified.json").write_text(
    json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf8"
)
