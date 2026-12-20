# SPDX-License-Identifier: GPL-3.0-only
"""Reopen the Blender projects, test camera cuts, and import each .glb into an empty scene."""

import bpy as b
import sys, json, math, struct
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_rig

args = sys.argv[sys.argv.index("--") + 1 :]
path = Path(args[0]).resolve()
assert b.app.background and not b.data.filepath


def verify():
    name = "Zijing-04"
    stats = json.loads((path / (name + ".json")).read_text("utf-8"))
    assert all(stats[i]["degenerate"] == 0 for i in ("coach", "chassis", "seats", "fare", "taishan", "station"))
    b.ops.wm.open_mainfile(filepath=str(path / (name + ".blend")), load_ui=False, use_scripts=False)
    scene = b.context.scene
    assert not b.data.libraries
    assert not [
        f
        for f in b.data.fonts
        if f.filepath and f.users and not f.packed_file and f.filepath != "<builtin>"
    ]
    assert not [
        im for im in b.data.images if im.source == "FILE" and im.filepath and not im.packed_file
    ]
    check = 9
    assert scene.cycles.device == "CPU" and not scene.cycles.denoising_use_gpu
    assert len(scene.timeline_markers) == check
    for i in range(1, check + 1):
        scene.frame_set(i)
        assert scene.camera.name.startswith("%02d " % i)

    assert len([o for o in scene.objects if o.type == "MESH"]) == stats["mesh_objects"]
    for me in b.data.meshes:
        assert not me.validate(verbose=False), me.name
        assert me.materials[:] and None not in me.materials[:]
        assert all(math.isfinite(v) for pt in me.vertices for v in pt.co)
        assert all(0 <= p.material_index < len(me.materials) for p in me.polygons)
    check_rig.check_pivots(scene)
    check_rig.check_fare(scene)
    check_rig.check_equipment(scene)
    check_rig.operate_equipment(scene)
    check_rig.drive(scene)
    check_rig.check_replay(scene)
    print("BLEND REOPEN OK", check, stats["linked_triangles"], flush=True)
    for pr in ("Zijing-04.glb", "Taishan-9.glb", "Zijing-04-Scene.glb"):
        f = path / pr
        with f.open("rb") as stream:
            magic, v, n, l, t = struct.unpack("<4sIII4s", stream.read(20))
            assert magic == b"glTF" and v == 2 and n == f.stat().st_size and t == b"JSON"
            gl = json.loads(stream.read(l))
            assert not any("uri" in r for r in gl["buffers"] + gl.get("images", []))
            size, typ = struct.unpack("<I4s", stream.read(8))
            assert typ == b"BIN\x00" and size + stream.tell() == n
            assert all(bv.get("byteOffset", 0) + bv["byteLength"] <= size for bv in gl["bufferViews"])
            for mesh in gl["meshes"]:
                for group in mesh["primitives"]:
                    assert "POSITION" in group["attributes"]
                    assert group["material"] < len(gl["materials"])
            roots = gl["scenes"][gl["scene"]]["nodes"]
            assert len(roots) == (3 if "Scene" in pr else 1)
            if "Zijing" in pr:
                check_rig.check_glb(gl)
                assert sum(o["name"].startswith("Fare.QR") for o in gl["nodes"]) == 16
                assert sum(o["name"].startswith("Hub.") for o in gl["nodes"]) == 4
                for name in ("shuttle_glass", "shuttle_vinyl", "shuttle_tint"):
                    assert any(
                        name + ".GLB" == m.get("name") and m.get("alphaMode") == "BLEND"
                        for m in gl["materials"]
                    ), name
        b.ops.wm.read_factory_settings(use_empty=True)
        assert "FINISHED" in b.ops.import_scene.gltf(filepath=str(f))
        if "Zijing" in pr:
            check_rig.check_pivots(b.context.scene)
            check_rig.check_equipment(b.context.scene, exported=True)
        meshobj = [o for o in b.context.scene.objects if o.type == "MESH"]
        assert len(meshobj) > 25
        assert len(meshobj) == sum("mesh" in node for node in gl["nodes"])
        if "Scene" in pr:
            assert len(meshobj) == stats["mesh_objects"]
        assert all(all(math.isfinite(t) for t in xy) for ob in meshobj for xy in ob.bound_box)
        print("GLB IMPORT OK", f.name, len(meshobj), len(b.data.meshes), flush=True)


verify()
print("ALL CHECKS PASSED")
