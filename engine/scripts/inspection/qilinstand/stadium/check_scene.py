# SPDX-License-Identifier: GPL-3.0-only
"""Check the saved Blender scene independently of its generator."""

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
import numpy as np


def ensure(ok, message):
    if not ok:
        raise ValueError(message)


def projected_box(scene, camera, obj):
    points = [world_to_camera_view(scene, camera, obj.matrix_world @ Vector(v)) for v in obj.bound_box]
    ensure(all(p.z > 0 for p in points), "Detail behind the camera")
    return min(p.x for p in points), max(p.x for p in points)


def positions(obj):
    out = np.empty((len(obj.data.vertices), 3), dtype=np.float32)
    obj.data.vertices.foreach_get("co", out.ravel())
    return out


def check():
    scene = bpy.context.scene
    objects = scene.objects
    ensure(not bpy.utils.blend_paths(absolute=True), "External project dependency")
    ensure(not bpy.data.libraries, "External libraries")
    ensure(
        all(i.type in {"RENDER_RESULT", "COMPOSITING"} or i.source == "GENERATED" for i in bpy.data.images),
        "Unexpected image dependency",
    )
    track = objects["400 米跑道 · 八道与排水"]
    ensure(abs(track["首道测量线_m"] - 400.0) < 0.01, "First lane length")
    ensure(
        np.allclose(np.ptp(positions(track)[:, :2], axis=0), [93.76, 178.15], atol=0.003), "Track extent"
    )
    for side in ("南", "北"):
        banks = [ob for ob in objects if ob.name.startswith(side + "侧 · 蓝色看台")]
        ensure(
            len(banks) == 18 and all(positions(ob)[:, 2].min() <= 0 for ob in banks), side + "侧看台底边"
        )
    if "铭文 · 豪群基金会公益球场" not in objects:
        print("Warning: optional CJK plaque title unavailable")
    else:
        ensure(len(objects["铭文 · 豪群基金会公益球场"].data.vertices) > 100, "Plaque outline")
    for key, count in (
        ("篮球场 · 红蓝面层", 6),
        ("排球场 · 红绿面层", 2),
        ("北梯 · 九级蓝色防滑梯", 1),
        ("一体弯管 · 双侧圆弧及下翻收头", 1),
        ("说明牌前 · 蓝桶", 1),
        ("运动用品柜", 0),
        ("泵房", 0),
    ):
        ensure(sum(ob.name.startswith(key) for ob in objects) == count, key)
    # Three longitudinal paint lines separate two lanes. The second,
    # more distant board must not cross the track-side lane.
    stripes = sorted(positions(ob)[:, 0].mean() for ob in objects if ob.name.startswith("助跑带白线"))
    ensure(
        len(stripes) == 3 and np.allclose(stripes, [97.595, 98.815, 100.035], atol=0.001),
        "Runway stripe spacing",
    )
    boards = sorted(
        (float(v[:, 1].mean()), float(v[:, 0].mean()), float(np.ptp(v[:, 0])))
        for v in (positions(ob) for ob in objects if ob.name.startswith("起跳板"))
    )
    ensure(
        len(boards) == 3
        and np.allclose(
            boards, [[-24.8, 98.205, 1.175], [-24.8, 99.425, 1.175], [-18.8, 99.425, 1.175]], atol=0.001
        ),
        "Takeoff board positions",
    )
    scene.frame_set(5)
    screen = objects["东侧计分屏"]
    hull = positions(screen)
    mid = float(hull[:, 1].mean())
    ensure(40.55 - mid < mid + 26.80, "Screen should be nearer to the floodlight than the sand")
    projected = [
        world_to_camera_view(scene, scene.camera, screen.matrix_world @ Vector(v)) for v in screen.bound_box
    ]
    u, v = np.array([pt[:2] for pt in projected]).T
    # Reference frame at 1250 x 703: screen spans x=495..548, y=151..251.
    ensure(
        np.allclose([u.min(), u.max(), 1 - v.max(), 1 - v.min()], [0.396, 0.438, 0.215, 0.357], atol=0.009),
        "Screen silhouette at 03:02",
    )
    for frame in [1, 4, 5, 7, 8, 9, 14, 15, 16, 17, 18, 26, 27, 28, 60, 65, 68]:
        scene.frame_set(frame)
        label = f"视角 {frame:02d}" if frame < 60 else f"西直道 {frame} s"
        ensure(scene.camera.name == label, f"Camera {frame}")
    # The hand-held camera looking along the track excludes the two objects.
    # Turning to the gap between courts should reveal both, not hide them.
    for key in ("排球场北侧 · 黄门柜", "排球场北侧 · 红色窄柱"):
        obj = objects[key]
        ensure(not obj.hide_render, key)
        ensure(-32.94 < obj.location.y < -26.10, "Not on the grass strip")
        for frame in (5, 26):
            scene.frame_set(frame)
            left, right = projected_box(scene, scene.camera, obj)
            ensure(left > 1 if frame == 5 else 0 < left < right < 1, (key, frame, left, right))
            print(key, frame, "screen X", round(left, 3), round(right, 3))
    scene.frame_set(1)
    fine = objects["精细砂 · 落地区"]
    preview = objects["跳远砂床"]
    ensure(preview.hide_render and not fine.hide_render, "Duplicated sand")
    xyz = positions(fine)
    ensure(np.isfinite(xyz).all() and np.min(xyz[:, 2]) > -0.045, "Sand below turf")
    ensure(np.ptp(xyz[:, 2]) > 0.04, "Flat sand")
    reduced = xyz.reshape(1591, 673, 3)[::6, ::6].reshape(-1, 3)
    ensure(np.allclose(positions(preview), reduced, rtol=0, atol=1e-6), "Different sand profiles")
    grains = objects["精细砂 · 石英与边缘浮砂"]["particle_count"]
    ensure(grains > 300000 and len(xyz) > 1000000, "Incomplete sand detail")
    finishes = sum(bool(m.get("qilin_finish")) for m in bpy.data.materials)
    ensure(finishes >= 10, "Missing aggregate or paint material")
    ensure(
        all(
            not (96 < ob.location.x < 117 and -116 < ob.location.y < -62)
            for ob in objects
            if ob.name.startswith("场外绿带")
        ),
        "Tree at equipment room",
    )
    print(
        "PASS",
        len(objects),
        "objects",
        len(scene.timeline_markers),
        "cameras",
        len(xyz),
        "sand vertices",
        grains,
        "grains",
        finishes,
        "surface finishes",
    )


if __name__ == "__main__":
    check()
