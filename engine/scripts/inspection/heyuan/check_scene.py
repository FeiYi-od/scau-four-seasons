# SPDX-License-Identifier: GPL-3.0-only
"""Check the saved entrance study in background Blender, without rendering."""

import json
from math import isclose
from pathlib import Path

import bpy
import numpy as np


def require(condition, explanation):
    if not condition:
        raise ValueError(explanation)


scene = bpy.context.scene
require(
    bpy.app.background and bpy.data.filepath, "Open a saved .blend in background mode"
)
require(
    scene.unit_settings.system == "METRIC" and scene.unit_settings.scale_length == 1,
    "metres",
)
require(scene["scope"].startswith("QN-006 | 205491391 | local"), "wrong building")
require(not bpy.data.libraries, "external library")
require(not bpy.utils.blend_paths(absolute=True, packed=False), "external dependency")
require(
    not [
        im.name for im in bpy.data.images if im.source == "FILE" and not im.packed_file
    ],
    "external texture",
)
require(not [ob.name for ob in scene.objects if ob.type == "FONT"], "unconverted font")

if "poster_count" in scene:
    used = set()
    for obj in scene.objects:
        m = obj.active_material
        if m is None or "poster_id" not in m:
            continue
        used.add(m["poster_id"])
        images = [n.image for n in m.node_tree.nodes if n.type == "TEX_IMAGE"]
        require(len(images) == 1 and images[0].packed_file, "missing packed print")
        require(
            all(
                packed.filepath.replace("\\", "/")
                == "//prints/" + m["poster_id"] + ".png"
                for packed in images[0].packed_files
            ),
            "unexpected extraction path: " + obj.name,
        )
        uv = obj.data.uv_layers.active
        require(uv is not None and len(uv.data) > 0, "missing print UV")
        require(
            all(-1e-5 <= x <= 1.00001 for entry in uv.data for x in entry.uv),
            "out of bounds: " + obj.name,
        )
    require(len(used) == scene["poster_count"], "missing print materials")
    print("PASS", len(used), "packed poster images")

views = json.loads(
    Path(bpy.data.filepath).with_name("cameras.json").read_text(encoding="utf8")
)
require(len(scene.timeline_markers) == len(views) == 54, "lost viewpoints")
require(scene.frame_current == 7 and scene.camera.data.name == "006", "opening view")
matched = {"000", "002", "006", "010", "015", "018", "022", "028", "628", "878"}
for marker in scene.timeline_markers:
    cam = marker.camera
    index = cam.data.name
    require(marker.frame == int(index) + 1, "camera timing " + index)
    require(
        cam["video_second"] == (int(index) if index in matched else -1),
        "mislabelled view",
    )
    pose = views[index]
    require(np.allclose(cam.location, pose[:3], atol=1e-5), "camera position " + index)
    require(isclose(cam.data.lens, pose[6], abs_tol=1e-4), "lens " + index)


def matching(prefix):
    return [ob for ob in scene.objects if ob.name.startswith(prefix)]


for prefix, expected in [
    ("悬垂软帘", 14),
    ("背面金字", 4),
    ("疏散梯级", 70),
    ("留样盒贴", 18),
    ("食品留样牌", 1),
    ("入口摆帘", 11),
    ("帘夹", 14),
    ("帘扣", 28),
    ("门扇玻璃", 4),
    ("敞开门扇", 2),
    ("筒后壁", 120),
    ("折返梯 · 梯板", 7),
    ("防滑踏面", 105),
    ("灯笼顶座", 16),
    ("中庭 · 黑屏", 1),
    ("银灰铝板圆柱", 56),
]:
    found = len(matching(prefix))
    require(found == expected, f"{prefix}: expected {expected}, got {found}")
require(
    len(scene.objects["寄伞格 · 卷口管"].data.polygons) == 120 * 24 * 4, "umbrella rack"
)
require(len({ob.data for ob in matching("悬垂软帘")}) == 14, "individual curtains")
doors = sorted(ob.location.x for ob in matching("敞开门扇"))
require(doors[1] - doors[0] > 2.1, "central door blocked")
tops = sorted(
    round(ob.location.z + ob.dimensions.z / 2, 3) for ob in matching("防滑踏面")
)
target = sorted(
    [round((i + 1) * 0.16, 3) for i in range(60) for _ in range(1 if i < 15 else 2)]
)
require(tops == target, "missing or displaced stair treads")

vertices = 0
for me in bpy.data.meshes:
    if not me.users:
        continue
    xyz = np.empty(len(me.vertices) * 3, dtype=np.float32)
    me.vertices.foreach_get("co", xyz)
    require(len(xyz) > 0 and np.isfinite(xyz).all(), "invalid positions " + me.name)
    vertices += len(me.vertices)
for ob in scene.objects:
    require(
        np.isfinite(np.array(ob.matrix_world)).all(), "invalid transform " + ob.name
    )
print(
    f"PASS {len(scene.objects)} objects, {vertices} mesh vertices before modifiers, "
    f"{len(views)} cameras, 14 curtains, 120 umbrella tubes, 105 treads, 16 lanterns"
)

# Sample walking surfaces in the evaluated scene. The door curtains are
# intentionally present, so these are vertical probes, not a collision solver.
graph = bpy.context.evaluated_depsgraph_get()


def check_clearance(x, y, z):
    hit, point, normal, _, _, _ = scene.ray_cast(
        graph, (x, y, z + 0.06), (0, 0, -1), distance=0.08
    )
    require(
        hit and abs(point.z - z) < 0.006 and normal.z > 0.95,
        f"Missing support at {x:.3f} {y:.3f} {z:.3f}",
    )
    hit, _, _, _, ob, _ = scene.ray_cast(
        graph, (x, y, z + 0.035), (0, 0, 1), distance=1.82
    )
    require(not hit, f"Headroom at {x:.3f} {y:.3f} {z:.3f}: {ob}")


def samples():
    for i in range(8):
        yield 0.32, -13.45 - (i + 0.5) * 0.324, (i + 1) * 0.154
    for x in (-0.47, 0.47):
        for i in range(43):
            yield x, -13.2 + (i + 0.5) * 0.6, 0
    for j in range(15):
        u, h = 0.28 * (j + 0.5), (j + 1) * 0.16
        yield 0.38, 12.8 + u, h
        for side in (-1, 1):
            yield side * (2.4 + u), 18.56, 2.4 + h
            yield side * (6.6 - u), 15.78, 4.8 + h
            yield side * (2.4 + u), 18.56, 7.2 + h
    for side in (-1, 1):
        for x, y, z in (
            (1.11, 18.21, 2.4),
            (7.32, 16.27, 4.8),
            (1.25, 15.46, 7.2),
            (1.25, 18.61, 7.2),
            (7.8, 18.67, 9.6),
        ):
            yield side * x, y, z

    for level in (0, 4.8):
        for j in range(15):
            yield 15.465, 28.9 + (j + 0.5) * 0.3, level + (j + 1) * 0.16
            yield 18.535, 33.4 - (j + 0.5) * 0.3, level + 2.4 + (j + 1) * 0.16
        for x in (15.465, 17, 18.535):
            yield x, 34.4, level + 2.4
    for h in (0, 4.8, 9.6):
        yield 18.53, 27.82, h
        yield 15.51, 27.82, h
    for i in range(10):
        yield 35.2, 40 + (i + 0.5) * 0.32, -i * 0.164
    for i in range(22):
        yield 35.2, 33.1 + 0.31 * i, 0
    for i in range(8):
        yield 35.2, 43.3 + 0.47 * i, -1.64
    for i in range(9):
        yield 12.81, 27.75 + i * 1.13, 0
    for i in range(18):
        yield 14.91, 36.9 + i, 0
    # Other public entrance. The second landing descends toward the street.
    import sys

    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from wings import RIM, Bay

    bay = Bay(RIM[2], RIM[1])
    for i in range(10):
        yield bay.point(1.9, -9.3 - (i + 0.5) * 0.34, -0.164 * (i + 1))
    for i in range(32):
        yield bay.point(1.9, -9.04 + i * 0.376, -0.004 if i < 24 else 0)


probes = list(samples())
for pos in probes:
    check_clearance(*pos)
print(f"PASS {len(probes)} ground and headroom probes")
