# SPDX-License-Identifier: GPL-3.0-only
"""Read SCAU-Hospital.blend in a separate process. Export the architecture + interiors for integration."""

import json
import struct
from pathlib import Path

import bpy

root = Path(__file__).resolve().parent / "out"
s = bpy.context.scene
assert s.get("building_id", "").startswith("YS-016")
bpy.ops.object.select_all(action="DESELECT")
objs = [o for o in s.objects if o.type == "MESH" and not o.name.startswith("SITE_")]
for ob in objs:
    ob.select_set(True)
for m in bpy.data.materials:
    if not m.node_tree:
        continue
    p = m.node_tree.nodes.get("Principled BSDF")
    if not p:
        continue
    base = p.inputs["Base Color"]
    if base.is_linked:
        for link in list(base.links):
            m.node_tree.links.remove(link)
        base.default_value = m.diffuse_color[:]
    for link in list(p.inputs["Normal"].links):
        m.node_tree.links.remove(link)
f = root / "YS-016-architecture.glb"
bpy.ops.export_scene.gltf(
    filepath=str(f),
    export_format="GLB",
    export_cameras=False,
    export_lights=False,
    export_yup=True,
    export_apply=False,
    export_extras=False,
    export_materials="EXPORT",
    use_selection=True,
)
raw = f.read_bytes()
assert len(raw) == struct.unpack_from("<I", raw, 8)[0]
data = json.loads(raw[20 : 20 + struct.unpack_from("<I", raw, 12)[0]])
assert len(data["nodes"]) == len(objs)
assert all(not o.get("name", "").startswith("SITE_") for o in data["nodes"])
print(
    "Architecture",
    len(objs),
    "nodes;",
    sum(len(o.data.polygons) for o in objs),
    "base faces;",
    len(raw),
    "bytes.",
)


# Separate hardscape for users with an existing campus terrain. Leave the
# planting, background lawn, parked vehicles, building signage and walls out.
bpy.ops.object.select_all(action="DESELECT")
omit = (
    "常绿乔木",
    "棕榈",
    "校园基底",
    "三根旗杆",
    "北停车场",
    "共享两轮车",
    "北门 ·",
    "林下地被",
    "入口 ·",
    "岛上景观",
    "落客岛",
    "院名",
    "北门校道 ·",
    "南院 ·",
)
roads = [
    o for o in s.objects if o.type == "MESH" and o.name.startswith("SITE_") and not o.name[5:].startswith(omit)
]
for ob in roads:
    ob.select_set(True)
f = root / "YS-016-roads.glb"
bpy.ops.export_scene.gltf(
    filepath=str(f),
    export_format="GLB",
    export_cameras=False,
    export_lights=False,
    export_yup=True,
    export_apply=False,
    export_extras=False,
    export_materials="EXPORT",
    use_selection=True,
)
raw = f.read_bytes()
assert len(raw) == struct.unpack_from("<I", raw, 8)[0]
data = json.loads(raw[20 : 20 + struct.unpack_from("<I", raw, 12)[0]])
names = {i["name"] for i in data["nodes"]}
assert names == {o.name for o in roads}
assert {"SITE_机动车环路", "SITE_北门校道", "SITE_北院铺地", "SITE_急救黄网、出租泊位、斑马线与导向"} <= names
assert not any(e.get("uri") for key in ("images", "buffers") for e in data.get(key, []))
print("Roads", len(roads), "nodes", sum(len(o.data.polygons) for o in roads), "base faces", len(raw), "bytes.")


# Dedicated interior package, including signage. Keep the floor indices.
bpy.ops.object.select_all(action="DESELECT")
inside = [o for o in s.objects if o.type == "MESH" and o.name[:4] in {"IN%d_" % i for i in range(1, 7)}]
for ob in inside:
    ob.select_set(True)
f = root / "YS-016-interior.glb"
bpy.ops.export_scene.gltf(
    filepath=str(f),
    export_format="GLB",
    export_cameras=False,
    export_lights=False,
    export_yup=True,
    export_apply=False,
    export_extras=False,
    export_materials="EXPORT",
    use_selection=True,
)
raw = f.read_bytes()
assert len(raw) == struct.unpack_from("<I", raw, 8)[0]
data = json.loads(raw[20 : 20 + struct.unpack_from("<I", raw, 12)[0]])
assert {o.name for o in inside} == {n["name"] for n in data["nodes"]}
assert not any(e.get("uri") for key in ("images", "buffers") for e in data.get(key, []))
print("Interiors", len(inside), "nodes", len(raw), "bytes.")
