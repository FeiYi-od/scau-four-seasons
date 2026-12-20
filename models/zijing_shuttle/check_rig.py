# SPDX-License-Identifier: GPL-3.0-only
"""Mechanical and glTF assertions for the independently editable shuttle rig."""
import math
from mathutils import Matrix, Vector, Quaternion
from mathutils.bvhtree import BVHTree
from bpy_extras.object_utils import world_to_camera_view
import bpy

import chassis
import rig
import seats
import equipment


def same(a, b, eps=1e-5):
    return (Vector(a) - Vector(b)).length < eps


def expected_seats():
    """Independent reference layout, driver followed by the 16 numbered seats."""
    yield 0, 0.42
    yield 0, -0.38
    for row in range(1, 6):
        for x in (0.42, 0.0, -0.42):
            yield row, x


def check_pivots(scene):
    root = scene.objects["Zijing.04"]
    for name, pos in chassis.CENTRES.items():
        hub = scene.objects["Hub." + name]
        assert len(hub.children) > 3
        assert same(hub.matrix_world.translation, pos)
        if name.startswith("F"):
            assert hub.parent.name == "Steer." + name and hub.parent.parent == root
            assert hub.location.length < 1e-6
        else:
            assert hub.parent == root
    cushions = [obj for obj in root.children if obj.name.startswith("Benches.Cushions.")]
    assert len(cushions) == 1
    cushion, _, _ = shell(cushions, lambda obj: obj.matrix_local)
    assert root["passenger_capacity"] == 16 and root["front_passengers"] == 1
    assert sum(child.name.startswith("Seat.") for child in root.children) == 16
    for i, (row, x) in enumerate(expected_seats()):
        anchor = scene.objects[f"Seat.{i:02}" if i else "Driver"]
        entry = scene.objects[anchor["entry"]]
        assert anchor.parent == root and entry.parent == root
        assert anchor["row"] == entry["row"] == (row + 1)
        assert entry.location.x < -0.98 and entry.location.z == 0
        assert abs(anchor.location.y - seats.ROWS[row]) < 1e-5
        assert abs(anchor.location.x - x) < 1e-5
        # The anchor sits on the cushion and 400 mm of width have support,
        # including at the rounded outer edge of each bench.
        for dx in (-0.20, 0.0, 0.20):
            pos = anchor.location + Vector((dx, 0, 0.05))
            hit, _, _, _ = cushion.ray_cast(pos, (0, 0, -1), 0.10)
            assert hit is not None and abs(hit.z - anchor.location.z) < (0.03 if dx else 1e-5)
        direction = anchor.matrix_local.to_3x3() @ Vector((0, -1, 0))
        assert same(direction, (0, 1 if i >= 14 else -1, 0))
    for name, pos in rig.MOUNTS.items():
        assert scene.objects[name].parent == root and same(scene.objects[name].location, pos)
    hand = scene.objects["SteeringWheel"]
    assert hand.parent == root and same(hand.location, seats.WHEEL_ORIGIN)
    assert same(hand.matrix_local.to_3x3() @ Vector((0, 0, 1)), (0, math.sin(seats.TILT), math.cos(seats.TILT)))
    assert {child.name.rsplit(".", 1)[0] for child in hand.children if child.type == "MESH"} == rig.HAND_PARTS
    for name, x in (("Grip.L", 0.187), ("Grip.R", -0.187)):
        grip = scene.objects[name]
        assert grip.parent == hand and same(grip.location, (x, 0.0, 0.0))
    for name in ("Accelerator", "Brake"):
        pedal = scene.objects["Pedal." + name]
        assert pedal.parent == root and abs(pedal.location.z - 0.42364) < 0.0001


def shell(objects, transform):
    verts, faces, source = [], [], []
    for obj in objects:
        offset = len(verts)
        mat = transform(obj)
        verts.extend(mat @ v.co for v in obj.data.vertices)
        obj.data.calc_loop_triangles()
        for tri in obj.data.loop_triangles:
            faces.append(tuple(index + offset for index in tri.vertices))
            source.append(obj.name)
    return BVHTree.FromPolygons(verts, faces, all_triangles=True), source, verts


def drive(scene):
    root = scene.objects["Zijing.04"]
    hand = scene.objects["SteeringWheel"]
    # In local vehicle space compare tyres to the chassis, floor, seats,
    # liners, suspension and body. The axle must mate with the hub.
    fixed = [o for o in root.children if o.type == "MESH" and min(p[2] for p in o.bound_box) < 0.60]
    static, labels, _ = shell(fixed, lambda ob: ob.matrix_local)
    count = 0
    highest_gap = 0.0
    for angle, d in ((0, 0), (0, 2.31), (0, -1.5), (26, 0.0), (-26, 0.0),
                     (26, 2.2), (-26, -1.37), (12, 4.82), (-12, 0.34), (40, 1.08)):
        root[rig.STEERING], root[rig.DISTANCE] = float(angle), float(d)
        root.update_tag()
        bpy.context.view_layer.update()
        a = math.radians(min(26, max(angle, -26)))
        k = math.tan(a) / 3.385
        theta = k * d
        rear = root.matrix_world @ Vector((0, 1.75, 0))
        expected = ((1 - math.cos(theta)) / k, 1.75 - math.sin(theta) / k, 0) if k else (0, 1.75 - d, 0)
        assert same(rear, expected) and abs(root.rotation_euler.z - theta) < 1e-5, (rear, expected)
        turn = Matrix.Rotation(-seats.TILT, 3, "X") @ Matrix.Rotation(12 * a, 3, "Z")
        for axis in ((1, 0, 0), (0, 0, 1)):
            assert same(hand.matrix_local.to_3x3() @ Vector(axis), turn @ Vector(axis))
        inv = root.matrix_world.inverted()
        for name, pos in chassis.CENTRES.items():
            hub = scene.objects["Hub." + name]
            assert same(inv @ hub.matrix_world.translation, pos)
            scale = 1 - k * pos[0]
            if name.startswith("F"):
                expected = math.atan(math.tan(a) / scale)
                assert abs(hub.parent.rotation_euler.z - expected) < 1e-5
                scale = math.hypot(scale, math.tan(a))
            assert abs(hub.rotation_euler.x - d * scale / 0.285) < 1e-5
            rubber = [o for o in hub.children if o.name.split(".")[1] in
                      ("Tyre", "Tread", "Moulding", "Sipes", "Bead")]
            assert len(rubber) == 5
            moving, tags, verts = shell(rubber, lambda ob: inv @ ob.matrix_world)
            overlap = moving.overlap(static)
            assert not overlap, (angle, d, name, {(tags[i], labels[j]) for i, j in overlap})
            gap = min(v.z for v in verts)
            assert -0.00001 <= gap <= 0.00016, (angle, d, name, gap)
            highest_gap = max(highest_gap, gap)
            count += 1
    root[rig.STEERING], root[rig.DISTANCE] = 0.0, 0.0
    root.update_tag()
    bpy.context.view_layer.update()
    for obj in scene.objects:
        if obj.animation_data:
            for fcurve in obj.animation_data.drivers:
                assert fcurve.driver.is_simple_expression and fcurve.driver.is_valid
    print("DRIVE OK", count, "tyre poses, maximum gap (m)", highest_gap, flush=True)


def check_glb(gl):
    nodes = {node["name"]: node for node in gl["nodes"]}
    root = nodes["Zijing.04"]
    assert root["extras"]["forward"] == "+Z" and not gl.get("animations")
    for key, value in rig.SHARED.items():
        assert root["extras"][key] == value

    def child(parent, name):
        node = nodes[name]
        assert any(gl["nodes"][idx] == node for idx in parent["children"]), name
        return node

    def rot(node, axis):
        x, y, z, w = node.get("rotation", [0, 0, 0, 1])
        return Quaternion((w, x, y, z)) @ Vector(axis)

    def yup(pos):
        return pos[0], pos[2], -pos[1]

    for name, pos in chassis.CENTRES.items():
        parent = root
        if name.startswith("F"):
            parent = child(root, "Steer." + name)
            assert parent["extras"]["local_axis"] == "Y"
            assert same(parent["translation"], yup(pos))
        hub = child(parent, "Hub." + name)
        assert hub["extras"]["local_axis"] == "X"
        assert same(hub.get("translation", [0, 0, 0]), yup(pos) if parent == root else (0, 0, 0))
        assert len(hub["children"]) > 3
    for i in range(17):
        for state in ("Open", "Closed"):
            belt = child(root, f"Belt.{i:02}.{state}")
            assert belt["extras"]["seat"] == ("Driver" if i == 0 else f"Seat.{i:02}")
            expect = 1.0 if state == "Open" else equipment.STOWED
            assert belt["children"] and same(belt.get("scale", [1] * 3), [expect] * 3)
            for index in belt["children"]:
                assert same(gl["nodes"][index].get("scale", [1] * 3), (1, 1, 1))
    radio = child(root, "Radio.Handset")
    for key in ("Plug", "PTT", "TX", "RX"):
        part = child(radio, "Radio." + key)
        for index in part.get("children", []):
            assert same(gl["nodes"][index].get("scale", [1] * 3), (1, 1, 1))
            assert same(gl["nodes"][index].get("translation", [0] * 3), (0, 0, 0))
    assert same(radio["extras"]["raised_gltf"], yup(equipment.RAISED))
    assert child(root, "Radio.Cable")["extras"]["gltf_axis"] == "Y"
    hand = child(root, "SteeringWheel")
    assert hand["extras"]["local_axis"] == "Y"
    assert same(hand["translation"], yup(seats.WHEEL_ORIGIN))
    assert same(rot(hand, (0, 1, 0)), (0, math.cos(seats.TILT), -math.sin(seats.TILT)))
    assert root["extras"]["passenger_capacity"] == 16 and "Seat.17" not in nodes
    for i, (row, x) in enumerate(expected_seats()):
        seat = child(root, f"Seat.{i:02}" if i else "Driver")
        entry = child(root, seat["extras"]["entry"])
        assert entry["extras"]["row"] == seat["extras"]["row"] == (row + 1)
        assert same(rot(entry, (0, 0, 1)), (1, 0, 0))
        assert same(rot(seat, (0, 0, 1)), (0, 0, -1 if i >= 14 else 1))
        assert abs(seat["translation"][0] - x) < 1e-5
        assert abs(seat["translation"][2] + seats.ROWS[row]) < 1e-5
    for name, pos in rig.MOUNTS.items():
        assert same(child(root, name)["translation"], yup(pos))


def check_fare(scene):
    cards = [obj for obj in scene.objects if obj.name.startswith("Fare.QR")]
    assert len(cards) == 16
    root = scene.objects["Zijing.04"]
    scene.frame_set(8)
    camera = scene.camera
    assert camera.name.startswith("08 ")
    # Project all four corners of the complete placard, including the number.
    for i in range(1, 17):
        obj = scene.objects[f"Fare.QR{i:02}.fare_ink"]
        assert obj.parent == root and obj.type == "MESH"
        if i == 1:
            assert all(p.normal.z > 0.99 for p in obj.data.polygons)
            assert all(-0.46 < v.co.x < -0.30 and -2.33 < v.co.y < -2.215
                       and 0.9245 < v.co.z < 0.928 for v in obj.data.vertices)
            continue
        sign = -1 if i >= 14 else 1
        assert all(p.normal.y * sign > 0.99 for p in obj.data.polygons)
        if i in (5, 6, 7):
            x = scene.objects[f"Seat.{i:02}"].location.x
            for dx in (-0.078, 0.078):
                for dz in (-0.051, 0.051):
                    point = Vector((x + dx, obj.data.vertices[0].co.y, 1.085 + dz))
                    projected = world_to_camera_view(scene, camera, point)
                    assert 0.02 < projected.x < 0.98 and 0.02 < projected.y < 0.98
                    assert projected.z > camera.data.clip_start
    print("FARE OK", len(cards), "seat plates, camera 08 framing", flush=True)


def check_equipment(scene, exported=False):
    ob = scene.objects
    root = ob["Zijing.04"]
    assert root["lap_belts"] == 17 and root["radio_channel"] == 1
    for i in range(17):
        anchor = ob["Driver" if i == 0 else f"Seat.{i:02}"]
        for state in ("Open", "Closed"):
            belt = ob[f"Belt.{i:02}.{state}"]
            assert belt.parent == root and belt["seat"] == anchor.name and belt.children
            assert same(belt.location, anchor.location)
            hidden = equipment.STOWED if exported else 0.0
            assert same(belt.scale, (1.0 if state == "Open" else hidden,) * 3)
            for part in belt.children:
                assert same(part.scale, (1, 1, 1))
                assert same(part.location, (0, 0, 0))
    radio = ob["Radio.Handset"]
    assert radio.parent == root and same(radio.location, seats.MIC_ORIGIN)
    for name in ("PTT", "TX", "RX"):
        part = ob["Radio." + name]
        assert part.parent == radio and part.children
    assert same(ob["Radio.Plug"].matrix_world.translation, seats.MIC_PLUG)


def operate_equipment(scene):
    """Exercise independently latched seats, half-duplex PTT, and cord tracking."""
    ob = scene.objects
    root = ob["Zijing.04"]
    anchors = [ob["Driver" if i == 0 else f"Seat.{i:02}"] for i in range(17)]
    cable = ob["Radio.Cable"]
    for step, (lift, tx, rx) in enumerate(
        ((0.0, False, False), (0.35, False, True), (1.0, True, True), (1.0, True, False), (0.0, False, False))
    ):
        for i, anchor in enumerate(anchors):
            anchor[equipment.LATCH] = step in (1, 2) and i % 2 == step - 1
            anchor.update_tag()
        root[equipment.LIFT] = lift
        root[equipment.TALK] = tx
        root[equipment.HEAR] = rx
        root.update_tag()
        bpy.context.view_layer.update()
        for i, anchor in enumerate(anchors):
            closed = float(anchor[equipment.LATCH])
            assert same(ob[f"Belt.{i:02}.Closed"].scale, (closed,) * 3)
            assert same(ob[f"Belt.{i:02}.Open"].scale, (1 - closed,) * 3)
        assert same(ob["Radio.TX"].scale, (float(tx),) * 3)
        assert same(ob["Radio.RX"].scale, (float(rx and not tx),) * 3)
        ptt = Vector(seats.MIC_PTT) - Vector(seats.MIC_ORIGIN) + Vector(seats.MIC_PRESS) * float(tx)
        assert same(ob["Radio.PTT"].location, ptt)
        if lift == 1.0:
            assert same(ob["Radio.Handset"].location, equipment.RAISED)
        tip = cable.matrix_world @ Vector((0, 0, cable["rest_m"]))
        assert same(tip, ob["Radio.Plug"].matrix_world.translation)
        assert same(cable.matrix_world.translation, seats.MIC_REEL)
    print("EQUIPMENT OK 17 lap belts, handset, PTT, TX/RX and cable", flush=True)


def check_replay(scene):
    # Insert temporary in-memory test keys. No action is stored in the asset.
    root = scene.objects["Zijing.04"]
    for frame, d in ((1, 0.0), (7, 3.0)):
        root[rig.DISTANCE] = d
        root.keyframe_insert(data_path=f'["{rig.DISTANCE}"]', frame=frame)
    for frame, d in ((7, 3.0), (1, 0.0), (4, 1.5)):
        scene.frame_set(frame)
        assert abs(root.location.y + d) < 1e-5
        assert abs(scene.objects["Hub.FL"].rotation_euler.x - d / rig.RADIUS) < 1e-5
    print("REPLAY OK", flush=True)
