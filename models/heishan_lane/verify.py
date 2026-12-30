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
# Conservative local bound for planted and parked objects along the straight section.
hits = []
objects = (
    o
    for c in s.collection.children[0].children
    if c.name.startswith(("02 ", "05 ", "06 ", "07 ", "08 "))
    for o in c.objects
    if o.type == "MESH"
)
for o in objects:
    if o.name.startswith(("草叶", "缓坡", "远坡", "树下转弯", "林下弯道", "车坪灯", "树下散植")):
        continue
    pts = [inv @ o.matrix_world @ Vector(v) for v in o.bound_box]
    ax, ay, az = map(min, zip(*pts))
    bx, by, bz = map(max, zip(*pts))
    if bx > -1.14 and ax < 1.14 and by > 1 and ay < 53 and az < 2.1 and bz > 0.055:
        real = [inv @ o.matrix_world @ v.co for v in o.data.vertices]
        if any(-1.14 < x < 1.14 and 1 < y < 53 and 0.055 < z < 2.1 for x, y, z in real):
            hits.append(o.name)
assert not hits, hits

report["bikes"] = sum(o.name.startswith("共享电单车") for o in s.objects)
report["intrusions"] = hits
assert len(s.collection.children[0].children) == 10


assert not site["replace"] and not site["installed"]
align = site["alignment"]

assert report["bikes"] == 368
# The wall starts 10 mm below the ground-plane registration point.
shell = s.objects["体量、山墙和屋檐"]
anchor = Vector(align["southeastLocal"]) - Vector((0, 0, 0.010))
vertices = [shell.matrix_world @ v.co for v in shell.data.vertices]
corner = min(vertices, key=lambda v: (v - T @ anchor).length)
assert (corner - T @ anchor).length < 0.001, (corner, T @ anchor)
if s["frame"] != "local":
    east = Vector(align["southeastXY"])
    west = Vector(align["westEndXY"])
    assert (corner.xy - east).length < 0.002
    # Check the direction, without stretching a partial facade to fill the block.
    axis = (T.to_3x3() @ Vector((0, 1, 0))).xy
    assert axis.dot((west - east).normalized()) > 0.99999
report["cornerXY"] = [round(v, 4) for v in corner.xy]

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
