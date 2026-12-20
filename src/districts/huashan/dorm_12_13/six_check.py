# SPDX-License-Identifier: GPL-3.0-only
"""重新打开六人间副本，检查实际网格、床位比例和墙体接触。"""

import collections
import json
import bpy
import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

s = bpy.context.scene
rooms = {r["bay"]: r for r in json.loads(bpy.data.texts["HS17 rooms.json"].as_string())}
assert len(rooms) == 152
for role in ("hinged_door", "washbench"):
    keys = [o["bay"] for o in s.objects if o.get("role") == role]
    assert len(keys) == 152 and set(keys) == set(rooms)
canopy_gaps = []
for key, rw in rooms.items():
    parent = s.objects["HS17 " + key]
    assert (
        parent.rotation_euler.z == 0 if rw["d"] == 1 else abs(parent.rotation_euler.z - 3.14159265) < 0.0001
    )
    ceiling = s.objects[parent.name + " soffit"]
    ceiling_z = min((ceiling.matrix_world @ Vector(p)).z for p in ceiling.bound_box)
    for hand in "LR":
        centers = []
        for j in range(1, 4):
            identity = parent.name + " " + hand + str(j)
            loft = s.objects[identity + " Loft"]
            corners = [loft.matrix_world @ Vector(p) for p in loft.bound_box]
            gap = ceiling_z - max(p.z for p in corners)
            assert abs(gap - 0.05) < 0.00002, (identity, gap)
            canopy_gaps.append(gap)
            centers.append((min(q.y for q in corners) + max(q.y for q in corners)) / 2)
            for part in ("Loft", "Study", "Locker", "Chair"):
                ob = s.objects[identity + " " + part]
                mode = rw["code"]["LR".index(hand) * 3 + j - 1]
                assert ob.data.name == "HS17 | " + part + ("" if part == "Loft" else mode)
                assert max(abs(q - 1) for q in ob.matrix_world.to_scale()) < 1e-6
        assert all(
            abs((y - rw["y"]) * rw["d"] - 2.36 - (i + 0.5) * 2.03) < 0.00002 for i, y in enumerate(centers)
        )
assert all(ob.scale[:] == (1.0, 1.0, 1.0) for ob in s.objects if ob.name.startswith("HS17 "))

sources = collections.defaultdict(list)
for o in s.objects:
    if (
        o.type == "MESH"
        and o.name.startswith(("HS_12栋_", "HS_13栋_"))
        and o.name.split("_")[3] in ("01", "02", "03", "04", "05")
    ):
        sources[o.name[3:5] + "/" + o.name.split("_")[2]].append(o)
assert len([i for i in bpy.data.images if i.source == "FILE" and not i.packed_file]) == 0
counts = collections.Counter()
examples = {}
widths = []
issues = []
pairs = []
frames = []
# 取两扇门下半部的门芯，避开包边、门把手、玻璃和门槛。
doors = {o["bay"]: o for o in s.objects if o.get("role") == "hinged_door"}
gaps = {}
panels = {}
(brick,) = (n for n in bpy.data.materials["HS|room_floor"].node_tree.nodes if n.type == "TEX_BRICK")
assert brick.offset == 0 and brick.squash == 1
assert brick.inputs["Scale"].default_value == 1
for dimension in ("Brick Width", "Row Height"):
    assert abs(brick.inputs[dimension].default_value - 0.5) < 1e-6


def measure_gap(row, trees):
    key = row["bay"]
    leaf = doors[key]
    if leaf.data not in panels:
        bm = bmesh.new()
        bm.from_mesh(leaf.data)
        panels[leaf.data] = BVHTree.FromBMesh(bm)
        bm.free()
    # 仅对射线作逆变换，保留场景中已打开的阳台门。
    inverse = (Matrix.Translation(leaf.location) @ Matrix.Rotation(leaf["closed_angle"], 4, "Z")).inverted()
    front, facade = next((o, t) for o, t in trees if "_02_立面" in o.name)
    direction = Vector((0, row["d"], 0))
    origin = Vector((row["x"], row["y"], row["z"] + 0.45)) + 4 * direction
    _, _, fa, a = facade.ray_cast(origin, -direction)
    _, _, fb, b = panels[leaf.data].ray_cast(inverse @ origin, inverse.to_3x3() @ direction)
    assert fa is not None and fb is not None, key
    assert front.data.materials[front.data.polygons[fa].material_index].name == "HS|door_cream"
    assert leaf.data.materials[leaf.data.polygons[fb].material_index].name == "HS|door_white"
    assert abs(a + b - 8.75) < 0.00005, (key, a + b)
    assert abs((a + b) / brick.inputs["Row Height"].default_value - 17.5) < 0.0001
    gaps[key] = a + b


samples = {}
skirts = {}
for k, row in rooms.items():
    tag, fl, i = k.split("/")
    adj = rooms.get(tag + "/" + fl + "/" + str(int(i) + 1))
    if adj:
        pairs.append(adj["x"] - row["x"] - 3.416)
assert max(abs(t - 0.12) for t in pairs) < 0.000001
for prefix in sorted({k[:5] for k in rooms}):
    targets = sources[prefix]
    assert len(targets) >= 4, (prefix, len(targets))
    trees = []
    for o in targets:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.transform(o.matrix_world)
        trees.append((o, BVHTree.FromBMesh(bm)))
        bm.free()
    for k, row in rooms.items():
        if k[:5] != prefix:
            continue
        measure_gap(row, trees)
        parent = s.objects["HS17 " + k]
        assert parent["code"] == row["code"]
        ts = list(trees)
        skirt = s.objects["HS17 " + k + " entry"]
        bm = bmesh.new()
        bm.from_mesh(skirt.data)
        bm.transform(skirt.matrix_world)
        sktr = BVHTree.FromBMesh(bm)
        bm.free()
        skirts[k] = []
        for depth in (2.40, 3.375, 4.39, 5.405, 6.42, 7.435, 8.40):
            for hsk in (0.02, 0.065):
                p = Vector((row["x"], row["y"] + depth * row["d"], row["z"] + hsk))
                faces = [sktr.ray_cast(p, Vector((sign, 0, 0)), 2.0) for sign in (-1, 1)]
                assert all(
                    pt is not None
                    and abs(dis - 1.7) < 0.00004
                    and skirt.data.materials[skirt.data.polygons[idx].material_index].name == "HS17 | edge"
                    for pt, no, idx, dis in faces
                ), (k, depth, hsk, faces)
                skirts[k].append(sum(hit[3] for hit in faces))
        for ob in parent.children:
            if " return " in ob.name:
                bm = bmesh.new()
                bm.from_mesh(ob.data)
                bm.transform(ob.matrix_world)
                ts.append((ob, BVHTree.FromBMesh(bm)))
                bm.free()
        for d in [0.014, 0.12, 0.43, 0.91, 1.42, 2.25, 2.37, 3.375, 4.39, 5.405, 6.42, 7.435, 8.36, 8.44]:
            for h in (0.05, 1.24, 2.17, 2.84):
                p = Vector((row["x"], row["y"] + d * row["d"], row["z"] + h))
                for sign in (-1, 1):
                    hits = []
                    for obj, tr in ts:
                        point, no, idx, dst = tr.ray_cast(p, Vector((sign, 0, 0)), 2.1)
                        if point is not None:
                            hits.append(
                                (
                                    dst,
                                    obj.name,
                                    obj.data.materials[obj.data.polygons[idx].material_index].name,
                                )
                            )
                    result = min(hits) if hits else (9, "missing", "missing")
                    if d == 8.44 and result[2] == "HS|metal_white" and abs(result[0] - 0.44) < 0.00002:
                        frames.append((k, h, sign))
                        hits = []
                        for obj, tr in ts:
                            point, no, idx, dst = tr.ray_cast(
                                p + Vector((sign * 0.55, 0, 0)), Vector((sign, 0, 0)), 1.6
                            )
                            if point is not None:
                                hits.append(
                                    (
                                        dst + 0.55,
                                        obj.name,
                                        obj.data.materials[obj.data.polygons[idx].material_index].name,
                                    )
                                )
                        result = min(hits) if hits else (9, "missing", "missing")
                    samples.setdefault(k, []).append(result[0])
                    widths.append(result[0])
                    if abs(result[0] - 1.708) > 0.00005:
                        issues.append((k, d, h, sign, result))
        for j, slot in enumerate(("L1", "L2", "L3", "R1", "R2", "R3")):
            for part in ("Loft", "Study", "Chair", "Locker"):
                obj = s.objects[parent.name + " " + slot + " " + part]
                assert all(abs(f - 1) < 0.000001 for f in obj.matrix_world.to_scale())
                assert obj.parent == parent and obj["mode"] == int(row["code"][j])
                corners = [obj.matrix_world @ Vector(p) for p in obj.bound_box]
                if part == "Loft":
                    assert abs(max(p.y for p in corners) - min(p.y for p in corners) - 2.018) < 0.00002
                assert abs(min(p.z for p in corners) - row["z"]) < 0.001
                assert all(
                    abs(p.x - row["x"]) < 1.70801 and 0 < (p.y - row["y"]) * row["d"] < row["depth"]
                    for p in corners
                )
        assert all(tuple(o.scale) == (1.0, 1.0, 1.0) for o in parent.children)
        assert abs(row["depth"] - 8.45) < 1e-6 and row["front"] == 2.36 and row["pitch"] == 2.03
        overhead = s.objects[parent.name + " ceiling"]
        bm = bmesh.new()
        bm.from_mesh(overhead.data)
        bm.transform(overhead.matrix_world)
        overhead_tree = BVHTree.FromBMesh(bm)
        bm.free()
        for obj in parent.children:
            if obj.type != "MESH":
                continue
            bm = bmesh.new()
            bm.from_mesh(obj.data)
            bm.transform(obj.matrix_world)
            tr = BVHTree.FromBMesh(bm)
            bm.free()
            if obj.name.endswith(" Loft"):
                assert not tr.overlap(overhead_tree), (obj.name, "空调管线或灯具")
            for o, tree in trees:
                hit = tr.overlap(tree)
                if not hit:
                    continue
                for i in {i for j, i in hit}:
                    p = o.data.polygons[i]
                    label = (
                        obj.name.split()[-1],
                        o.name.split("_")[3],
                        o.data.materials[p.material_index].name,
                    )
                    if (
                        label[-1] == "HS|room_floor"
                        and abs(max(o.data.vertices[ii].co.z for ii in p.vertices) - row["z"]) < 0.0001
                    ):
                        continue
                    counts[label] += 1
                    examples.setdefault(label, (obj.name, tuple(round(v, 3) for v in p.center)))
    print("checked", prefix, flush=True)
print(
    "SKIRTING",
    sum(map(len, skirts.values())),
    min(map(min, skirts.values())),
    max(map(max, skirts.values())),
)
print(
    "MEASURE",
    len(widths),
    "pairs",
    len(pairs),
    "range",
    min(widths),
    max(widths),
    "issues",
    len(issues),
    issues[:6],
)
print("Measured trim", len(frames), "on", len(set(a[0] for a in frames)), "doors")


print("TOTAL", len(rooms), len({r["code"] for r in rooms.values()}))
assert not issues, issues[:3]
for label in counts:
    assert label[0] not in {"Loft", "Chair", "Study", "Locker"}, (label, examples[label])
assert len(samples) == 152 and len(widths) == 17024

assert sum(map(len, skirts.values())) == 2128
assert len(pairs) == 124
assert len(gaps) == 152
assert len(canopy_gaps) == 912
print("CANOPY CLEARANCE", len(canopy_gaps), min(canopy_gaps), max(canopy_gaps))
print("CLOSED PANELS", len(gaps), min(gaps.values()), max(gaps.values()))
print("PASS 152 rooms, 912 beds, scale 1:1")
