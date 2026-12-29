# SPDX-License-Identifier: GPL-3.0-only
"""Reopen and validate a local or georeferenced build. Optionally render previews."""

import argparse
import json
import sys
from pathlib import Path

import bpy as b
import numpy as np
from mathutils import Matrix, Vector

assert b.app.background and not b.data.filepath, "Use a fresh Blender background session."
cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument("out", type=Path)
cli.add_argument("--preview", action="store_true")
cli.add_argument("--optix", action="store_true")
options = cli.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
out = options.out.resolve()
b.ops.wm.open_mainfile(filepath=str(out / "candidate.blend"))
s = b.context.scene
assert s.render.engine == "CYCLES" and s.unit_settings.system == "METRIC"
assert not b.data.libraries and not b.utils.blend_paths(absolute=True, packed=False)
assert s.camera.name == "Match" and s.render.resolution_x * 9 == s.render.resolution_y * 16
site = json.loads((Path(__file__).parent / "assembly.json").read_text(encoding="utf8"))
assert not s["installed"] and json.loads(s["registration"]) == site["reference"]
assert s["frame"] in ("local", "R74.4 reference")
T = Matrix.Identity(4)
if s["frame"] != "local":
    from math import radians

    T = Matrix.Translation(site["reference"]["origin"]) @ Matrix.Rotation(
        radians(site["reference"]["yawDeg"]), 4, "Z"
    )
assert (s.camera.location - T @ Vector(site["cameraLocal"])).length < 0.001
inv = T.inverted()
cams = sorted(o.name for o in s.objects if o.type == "CAMERA")
assert cams == sorted(site["views"])
for m in b.data.meshes:
    v = np.empty(3 * len(m.vertices), dtype=np.float32)
    m.vertices.foreach_get("co", v)
    assert np.isfinite(v).all() and not m.validate(clean_customdata=False), m.name
report = dict(
    scene=s.name,
    frame=s["frame"],
    objects=len(s.objects),
    meshes=len(b.data.meshes),
    cameras=cams,
    materials=len(b.data.materials),
)

assert not [o for o in s.objects if o.type == "FONT"]
assert not [f for f in b.data.fonts if f.filepath and f.filepath != "<builtin>"]
characters = [
    o
    for o in s.objects
    if o.name.startswith("白色招牌字") and o.type == "MESH" and len(o.data.vertices) > 20
]
assert len(characters) == 5
assert (
    "".join(o["原始文字"] for o in sorted(characters, key=lambda o: (inv @ o.matrix_world.translation).x))
    == "便民服务站"
)
assert len(s.collection.children) == 3
report["sign"] = "便民服务站"


assert not site["replace"] and not site["installed"]
align = site["alignment"]


# Measure both rows of built posts, including the 21 mm front trim.
def posts(prefix):
    points = [o.matrix_world.translation.copy() for o in s.objects if o.name.startswith(prefix)]
    assert len(points) == 3
    return sorted(points, key=lambda p: (inv @ p).x)


front = posts("立柱 · 包角")
rear = posts("背面包角")
assert abs((front[-1] - front[0]).length - align["width"]) < 0.001
for a, z in zip(front, rear):
    assert abs((z - a).length - 0.021 - align["depth"]) < 0.001
center = (front[0] + front[-1]) * 0.5
assert (inv @ center - Vector((0, -0.021, 1.407))).length < 0.001
facing = (front[0] - rear[0]).normalized()
if s["frame"] != "local":
    assert facing.x < -0.99 and -0.05 < facing.y < 0
    x, y = align["landmarkCornerXY"]
    assert center.x > x and center.y < y
report["frontNormalXY"] = [round(v, 5) for v in facing.xy]

print(report, flush=True)
(out / "check.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf8")
if options.preview:
    if options.optix:
        p = b.context.preferences.addons["cycles"].preferences
        p.compute_device_type = "OPTIX"
        p.refresh_devices()
        assert any(d.type == "OPTIX" for d in p.devices)
        for d in p.devices:
            d.use = d.type == "OPTIX"
        s.cycles.device = "GPU"
    s.render.resolution_x = 1600
    s.render.resolution_y = 900
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = "PNG"
    s.cycles.samples = 12
    s.cycles.use_denoising = True
    for name in site["views"]:
        s.camera = s.objects[name]
        s.render.filepath = str(out / (name + ".png"))
        b.ops.render.render(write_still=True)
