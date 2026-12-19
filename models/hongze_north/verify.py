# SPDX-License-Identifier: GPL-3.0-only
"""Reopen a generated blend in the background and check scene, cameras and optional GLBs."""

from pathlib import Path
import json, math, struct
import bpy as b
from mathutils import Vector

D = b.data
scene = b.context.scene
root = Path(D.filepath).parent
assert b.app.background and D.filepath
assert not D.libraries and not [
    im for im in D.images if im.source == "FILE" and not im.packed_file and im.filepath
]
assert len(scene.timeline_markers) == 9
for i in range(1, 10):
    scene.frame_set(i)
    assert scene.camera.name.startswith("%02d " % i), (scene.camera.name, i)
scene.frame_set(1)
meshes = [ob for ob in scene.objects if ob.type == "MESH"]
assert all(o.data.materials[:] and None not in o.data.materials[:] for o in meshes)
for me in D.meshes:
    assert not me.validate(verbose=True), me.name
    assert all(all(math.isfinite(z) for z in v.co) for v in me.vertices), me.name
    assert all(0 <= p.material_index < len(me.materials) for p in me.polygons), me.name
details = {}
for code, x, y in [("LS-011", 0.0, 0.0), ("LS-010", -49.224, -1.883), ("SITE", 0.0, 0.0)]:
    ob = next(o for o in scene.objects if o.type == "EMPTY" and o.name.startswith(code))
    assert (ob.location - Vector((x, y, 0))).length < 1e-4
    items = [o for o in meshes if o.parent == ob]
    assert len(items) > 30
    points = [o.matrix_world @ Vector(p) for o in items for p in o.bound_box]
    bounds = [[round(fn(p[j] for p in points), 3) for j in range(3)] for fn in [min, max]]
    if code != "SITE":
        assert abs(bounds[0][2]) < 0.05
        assert 9 < bounds[1][2] < 15
    details[code] = dict(
        instances=len(items), bounds_m=bounds, triangles=sum(len(o.data.loop_triangles) for o in items)
    )
print("REOPEN OK", len(meshes), "mesh objects", len(D.meshes), "unique mesh data blocks")
print(json.dumps(details, ensure_ascii=False))
for path in sorted(root.glob("*.glb")):
    with path.open("rb") as stream:
        magic, ver, nbytes, length, kind = struct.unpack("<4sIII4s", stream.read(20))
        assert magic == b"glTF" and ver == 2 and path.stat().st_size == nbytes and kind == b"JSON"
        desc = json.loads(stream.read(length))
        assert not any("uri" in v for v in desc["buffers"] + desc.get("images", []))
        binary_size, kind = struct.unpack("<I4s", stream.read(8))
        assert kind == b"BIN\x00" and binary_size + stream.tell() == nbytes
        for v in desc["bufferViews"]:
            assert v["byteLength"] + v.get("byteOffset", 0) <= binary_size
        for mesh in desc["meshes"]:
            for pr in mesh["primitives"]:
                assert "POSITION" in pr["attributes"] and "material" in pr
                assert pr["material"] < len(desc["materials"])
        roots = [desc["nodes"][i] for i in desc["scenes"][0]["nodes"]]
        if path.stem in ("LS-010", "LS-011"):
            assert (
                len(roots) == 1
                and roots[0]["name"].startswith(path.stem)
                and "translation" not in roots[0]
            )
        else:
            assert len(roots) == 3
        print("GLB OK", path.name, "meshes", len(desc["meshes"]), "materials", len(desc["materials"]))
    b.ops.wm.read_factory_settings(use_empty=True)
    assert "FINISHED" in b.ops.import_scene.gltf(filepath=str(path))
    meshes = [o for o in b.context.scene.objects if o.type == "MESH"]
    assert len(meshes) > 50 and all(
        all(math.isfinite(v) for p in o.bound_box for v in p) for o in meshes
    )
    print("GLB IMPORT OK", path.name, len(meshes))
print("ALL CHECKS PASSED")
