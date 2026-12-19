# SPDX-License-Identifier: GPL-3.0-only
"""Open the saved project in background first. Read only. Writes verification.json."""

import json
import math
import struct
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent / "out"
s = bpy.context.scene
meshes = [o for o in s.objects if o.type == "MESH"]
data = list(set(o.data for o in meshes))
inside = json.loads((ROOT / "interior.json").read_text("utf8"))
assert len(s.timeline_markers) == 11 + len(inside)
assert all(m.camera and m.camera.type == "CAMERA" for m in s.timeline_markers)
assert all(o.type != "FONT" for o in s.objects)
paths = bpy.utils.blend_paths()
assert not paths, paths
assert not bpy.data.libraries and not [i for i in bpy.data.images if i.source == "FILE" and not i.packed_file]
errors = []
for me in data:
    if not all(math.isfinite(n) for v in me.vertices for n in v.co):
        errors.append([me.name, "nonfinite"])
    if not me.polygons or not me.materials:
        errors.append([me.name, "unassigned"])
    test = me.copy()
    if test.validate(clean_customdata=False):
        errors.append([me.name, "invalid mesh topology"])
    bpy.data.meshes.remove(test)


def bbox(name):
    o = next(o for o in meshes if name in o.name)
    pts = [o.matrix_world @ Vector(pt) for pt in o.bound_box]
    return [list(map(lambda i: round(fn(v[i] for v in pts), 4), range(3))) for fn in (min, max)]


for k in ("门诊", "急诊", "预防接种门诊", "发热门诊", "华南农业大学医院", "导医台", "护士站"):
    assert any(k in o.name for o in meshes), k
assert min(o.location.z for o in s.objects if o.type == "CAMERA") > 1
assert all((o.scale.x * o.scale.y * o.scale.z) > 0 for o in meshes)
glb = ROOT / "SCAU-Hospital.glb"
raw = glb.read_bytes()
magic, version, length, size, typ = struct.unpack("<4sIII4s", raw[:20])
assert (magic, version, length, typ) == (b"glTF", 2, len(raw), b"JSON")
spec = json.loads(raw[20 : 20 + size])
assert not any(e.get("uri") for key in ("images", "buffers") for e in spec.get(key, []))
assert all(
    v["byteLength"] + v.get("byteOffset", 0) <= spec["buffers"][0]["byteLength"] for v in spec["bufferViews"]
)
assert len(spec["nodes"]) >= len(meshes)
by_group = {
    c.name: sum(len(o.data.polygons) for o in c.objects if o.type == "MESH") for c in bpy.data.collections
}
views = {m.frame: m.camera["slug"] for m in s.timeline_markers}
assert set(views.values()) == set(inside) | {
    "overview",
    "front",
    "west",
    "plan",
    "sign",
    "detail",
    "hall",
    "nurse",
    "roads",
    "dropoff",
    "southwest",
    "courtyard",
    "north",
}
interior = {i: [o for o in meshes if o.name.startswith("IN%d_" % i)] for i in range(1, 7)}
assert all(interior.values())
for k, v in inside.items():
    c = next(m.camera for m in s.timeline_markers if m.camera["slug"] == k)
    assert (c.location - Vector(v[1])).length < 0.001
    assert abs(c.data.lens - v[3]) < 0.001
# Verify actual object transforms and service counts, independent of camera labels.
counter_report = {}
for title, count in [("挂号收费", 2), ("取药窗口", 3)]:
    counters = [o for o in interior[1] if o.get("职能") == title]
    assert sorted(o.get("窗口序号") for o in counters) == list(range(1, count + 1))
    signs = [o for o in interior[1] if o.name.split(".")[0] == "IN1_" + title]
    assert len(signs) == 1
    sign = signs[0]
    normal = sign.matrix_world.to_3x3() @ Vector((0, 0, 1))
    if title == "挂号收费":
        assert sign.location.x < -6 and -15.2 < sign.location.y < -11.3 and normal.x > 0.99
        assert all(ob.location.x < -6 and ob.location.y < -11.3 for ob in counters)
    else:
        assert abs(sign.location.x) < 0.1 and sign.location.y > 5 and normal.y < -0.99
        assert all(abs(ob.location.x) < 0.1 and ob.location.y > 5 for ob in counters)
    counter_report[title] = dict(
        windows=count,
        sign_position=list(round(v, 3) for v in sign.location),
        count_confirmed=(title == "挂号收费"),
    )
report = dict(
    lobby_counters=counter_report,
    indoor_meshes_by_floor={i: len(v) for i, v in interior.items()},
    blender=bpy.app.version_string,
    objects=len(s.objects),
    mesh_objects=len(meshes),
    unique_meshes=len(data),
    unique_vertices=sum(len(m.vertices) for m in data),
    unique_polygons=sum(len(m.polygons) for m in data),
    placed_base_polygons=sum(len(o.data.polygons) for o in meshes),
    per_collection=by_group,
    glb_bytes=length,
    glb_nodes=len(spec["nodes"]),
    glb_meshes=len(spec["meshes"]),
    glb_placed_triangles=sum(
        spec["accessors"][p["indices"]]["count"] // 3
        for n in spec["nodes"]
        if "mesh" in n
        for p in spec["meshes"][n["mesh"]]["primitives"]
    ),
    exterior_box_metres=bbox("六层体量"),
    camera_frames=views,
    external_files=paths,
    errors=errors,
)
print(json.dumps(report, ensure_ascii=False, indent=2))
(ROOT / "verification.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf8")
assert not errors, errors
print("All geometry and portability checks passed.")
