# SPDX-License-Identifier: MIT
"""Bake the existing fleet generators into the public Wushan vehicle GLB convention.

Executed by Blender in a disposable scene. Body, steering and wheels each have a
single draw mesh with linear vertex colour and per-vertex roughness/metalness.
"""

import json
import struct
import sys
from collections import defaultdict
from pathlib import Path

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src/campus/addons"))
import build_fleet

# Blender (+X forward, +Y left, +Z up) -> game (-Z forward, -X left, +Y up).
AXES = np.array([[0, -1, 0], [0, 0, 1], [-1, 0, 0]], dtype=float)
BIKE = {
    "Steering": "steering",
    "Frame": "frame",
    "FrontWheel": "front",
    "RearWheel": "rear",
    "VehicleStop": "stop",
    "VehicleHeadlamp": "headlamp",
    "VehicleGrip": "grip",
    "VehicleSeat": "seat",
    "VehicleFoot": "foot",
}
PARENTS = {"FrontWheel": "Steering", "VehicleGrip": "Steering"}


# SideStand pivots in game space. The runtime stows this named node while riding.
STANDS = {
    "scooter": [-0.09, 0.136, -0.087],
    "e2-plus": [-0.0745, 0.087, -0.087],
    "b110s": [-0.127, 0.211, 0.169],
    "e125s": [-0.127, 0.211, 0.169],
    "nqi": [-0.143, 0.203, 0.227],
    "uqi": [-0.143, 0.203, 0.227],
    "delivery": [-0.17, 0.211, 0.145],
}


TELEMETRY = {
    "中间挡位框",
    "空挡指示竖段",
    "空挡指示斜段",
    *("点阵 · " + s for s in ("GEAR", "LAP", "01", "KPH", "000", "PIT", "ERS 95")),
}


def xyz(p):
    return np.round(np.asarray(p, dtype=float), 6).tolist()


def column(data, prop, dim, dtype=np.float32):
    result = np.empty(len(data) * dim, dtype=dtype)
    data.foreach_get(prop, result)
    return result.reshape(-1, dim)


class Model:
    def __init__(self, key):
        self.key = key
        self.data = bytearray()
        self.doc = {
            "asset": {"version": "2.0", "generator": "SCAU fleet / gamekit"},
            "scene": 0,
            "scenes": [{"nodes": []}],
            "nodes": [],
            "meshes": [],
            "materials": [],
            "accessors": [],
            "bufferViews": [],
        }
        self.ids = {}
        self.triangles = 0

    def array(self, data, component, size, *, bounds=False, normalized=False):
        a = np.ascontiguousarray(
            data, dtype={5126: "<f4", 5123: "<u2", 5125: "<u4"}[component]
        )
        views, items = self.doc["bufferViews"], self.doc["accessors"]
        item = {
            "bufferView": len(views),
            "count": a.size // size,
            "componentType": component,
            "type": "SCALAR" if size == 1 else "VEC" + str(size),
        }
        if bounds:
            item.update(min=a.min(axis=0).tolist(), max=a.max(axis=0).tolist())
        if normalized:
            item["normalized"] = True
        views.append(
            {"buffer": 0, "byteOffset": len(self.data), "byteLength": a.nbytes}
        )
        self.data.extend(a.tobytes())
        self.data.extend(bytes(-len(self.data) % 4))
        items.append(item)
        return len(items) - 1

    def part(self, name, center, parent=None, door=None):
        extras = {"ws_part": BIKE.get(name, name)}
        if name == "SideStand":
            extras = {}
        if door:
            extras["ws_door"] = door
        nodes = self.doc["nodes"]
        self.ids[name] = len(nodes)
        link = nodes[self.ids[parent]] if parent else self.doc["scenes"][0]
        link.setdefault("children" if parent else "nodes", []).append(len(nodes))
        nodes.append({"name": name, "translation": xyz(center), "extras": extras})

    def mesh(self, name, points, normals, finish, indices):
        if not np.isfinite(points).all() or not np.isfinite(normals).all():
            raise ValueError("Invalid vertices: " + name)
        attrib = {
            "POSITION": self.array(points, 5126, 3, bounds=True),
            "NORMAL": self.array(normals, 5126, 3),
            "COLOR_0": self.array(finish[:, :4], 5123, 4, normalized=True),
            "_WS_PBR": self.array(finish[:, 4:], 5123, 2, normalized=True),
        }
        item = {
            "attributes": attrib,
            "indices": self.array(indices, 5125 if len(points) >= 65535 else 5123, 1),
            "material": len(self.doc["materials"]),
        }
        params = {"roughnessFactor": 0.46, "metallicFactor": 0.23}
        mat = {
            "name": self.key + "-" + name,
            "pbrMetallicRoughness": params,
            "doubleSided": True,
        }
        if name == "glassFront":
            params.update(
                baseColorFactor=[1, 1, 1, 0.16],
                roughnessFactor=0.13,
                metallicFactor=0.06,
            )
            mat["alphaMode"] = "BLEND"
        if name in ("headlamp", "VehicleHeadlamp"):
            mat["emissiveFactor"] = [0.48, 0.45, 0.39]
        self.doc["materials"].append(mat)
        self.doc["nodes"][self.ids[name]]["mesh"] = len(self.doc["meshes"])
        self.doc["meshes"].append({"name": name, "primitives": [item]})
        self.triangles += len(indices)

    def binary(self):
        self.doc["buffers"] = [{"byteLength": len(self.data)}]
        header = json.dumps(self.doc, separators=(",", ":"), allow_nan=False).encode()
        header += b" " * (-len(header) % 4)
        return (
            struct.pack(
                "<4sIIII",
                b"glTF",
                2,
                28 + len(header) + len(self.data),
                len(header),
                0x4E4F534A,
            )
            + header
            + struct.pack("<I4s", len(self.data), b"BIN\x00")
            + self.data
        )


def bucket(obj, cabin, wheels, key):
    """Route children by the generator's joint hierarchy, never by mesh order."""
    group = obj.parent
    while group:
        if group in wheels:
            return wheels[group]
        if group.get("kind") == "steering_wheel":
            return "steering"
        if group.get("kind") == "steer":
            if not cabin:
                return "Steering"
            if key in ("tricycle", "courier"):
                return "steering"
        group = group.parent
    name = obj.name.split(".")[0]
    if not cabin and name in (
        "侧脚撑",
        "脚撑底脚",
        "侧撑",
        "侧撑底脚",
        "驻车脚架",
        "脚撑板",
        "驻车回位弹簧",
        "撑脚",
        "侧撑拉簧",
    ):
        return "SideStand"
    if key == "tractor":
        if name.startswith(("方向盘", "转向辐条", "轮辐杆")):
            return "steering"
        if name.startswith(("登车踏板", "踏板筋", "踏板支撑")):
            return "stepL" if obj.matrix_world.translation.y > 0 else "stepR"
    if "风挡玻璃" in obj.data.materials[0].name:
        return "glassFront"
    if any(
        k in name
        for k in (
            "刹车灯",
            "尾灯光带",
            "组合尾灯",
            "贯穿式尾灯",
            "雨灯 LED",
            "尾灯灯带",
        )
    ):
        return "brake" if cabin else "VehicleStop"
    if any(
        k in name for k in ("日行灯", "同心光圈", "前照灯芯", "水平光带", "头灯灯芯")
    ):
        return "headlamp" if cabin else "VehicleHeadlamp"
    return "body" if cabin else "Frame"


def simplify(rows, origin, cell):
    # Spatial welding per material. Retain a separate normal at hard creases.
    pos, nrm, material = (np.concatenate(data) for data in zip(*rows))
    keys = np.empty((len(pos), 7), dtype=np.int32)
    keys[:, :3] = np.rint(pos / cell)
    keys[:, 3:6] = np.rint(nrm * 0.89)
    keys[:, 6] = material
    packed = keys.view("V28").ravel()
    _, first, ix = np.unique(packed, return_index=True, return_inverse=True)
    ix = ix.reshape(-1)

    def average(values):
        return np.column_stack([np.bincount(ix, weights=a) for a in values.T])

    points = average(pos) / np.bincount(ix)[:, None]
    normals = average(nrm)
    normals /= np.maximum(1e-10, np.linalg.norm(normals, axis=1, keepdims=True))
    faces = ix.reshape(-1, 3)
    a, b, c = points[faces].transpose((1, 0, 2))
    face_n = np.cross(b - a, c - a)
    keep = np.linalg.norm(face_n, axis=1) > 1e-10
    keep &= (face_n * normals[faces].sum(axis=1)).sum(axis=1) > 0
    faces = faces[keep]
    used, faces = np.unique(faces, return_inverse=True)
    return (
        points[used] - origin,
        normals[used],
        material[first[used]],
        faces.reshape(-1, 3),
    )


def bake(v, spec):
    key, cabin = spec["id"], spec.get("cabin")
    graph = bpy.context.evaluated_depsgraph_get()
    model = Model(key)
    wheels = {}
    mount = {("body" if cabin else "Frame"): np.zeros(3)}
    steer = "steering" if cabin else "Steering"
    for obj in v.collection.objects:
        kind = obj.get("kind")
        p = AXES @ obj.matrix_world.translation
        if kind == "wheel":
            front = obj.parent.get("kind") == "steer"
            if cabin:
                part = "wheel" + ("F" if front else "R") + ("L" if p[0] <= 0 else "R")
            else:
                part = "FrontWheel" if front else "RearWheel"
            if part in mount:
                raise ValueError("Wheel positions overlap")
            wheels[obj] = part
            mount[part] = p
        if kind == "steering_wheel" or (
            kind == "steer" and (not cabin or key in ("courier", "tricycle"))
        ):
            mount[steer] = p
    if key == "tractor":
        mount[steer] = [0, 1.278, 0.245]
    if not cabin:
        mount["SideStand"] = STANDS[key]
        for part in ("grip", "seat", "foot"):
            mount["Vehicle" + part.title()] = spec[part]
    groups = defaultdict(list)
    colors, indices = [], {}
    for obj in v.collection.objects:
        if obj.type != "MESH":
            continue
        # Replace the F1 display's baked neutral/000 readout with live telemetry.
        if key == "formula" and obj.name.split(".")[0] in TELEMETRY:
            continue
        part = bucket(obj, cabin, wheels, key)
        geo = obj.evaluated_get(graph)
        mesh = geo.data
        matrix = np.asarray(obj.matrix_world)
        transform = AXES @ matrix[:3, :3]
        pos = column(mesh.vertices, "co", 3) @ transform.T + AXES @ matrix[:3, 3]
        if np.linalg.norm(np.ptp(pos, axis=0)) < 0.013 and part != "steering":
            continue
        loops = column(mesh.loop_triangles, "loops", 3, np.int32).ravel()
        if np.linalg.det(transform) < 0:
            loops = loops.reshape(-1, 3)[:, ::-1].reshape(-1)
        vertices = column(mesh.loops, "vertex_index", 1, np.int32).ravel()[loops]
        normal = column(mesh.corner_normals, "vector", 3)[loops] @ np.linalg.inv(
            transform
        )
        normal /= np.maximum(1e-10, np.linalg.norm(normal, axis=1, keepdims=True))
        slots = []
        for mat in mesh.materials:
            if mat not in indices:
                inputs = mat.node_tree.nodes["Principled BSDF"].inputs
                rgb = list(inputs["Base Color"].default_value)[:3]
                if "碳纤" in mat.name:
                    rgb = [0.016, 0.019, 0.022]
                indices[mat] = len(colors)
                colors.append(
                    [
                        *rgb,
                        1,
                        inputs["Roughness"].default_value,
                        inputs["Metallic"].default_value,
                    ]
                )
            slots.append(indices[mat])
        if len(slots) == 1:
            paints = np.full(len(loops), slots[0], np.int32)
        else:
            paints = np.repeat(
                np.take(
                    slots, column(mesh.loop_triangles, "material_index", 1, np.int32)
                ),
                3,
            )
        groups[part].append((pos[vertices], normal, paints))
        mount.setdefault(part, np.zeros(3))
    palette = np.rint(np.clip(colors, 0, 1) * 65535).astype(np.uint16)
    bounds = []
    for name, p in mount.items():
        parent = None if cabin or name == "Frame" else PARENTS.get(name, "Frame")
        door = None
        if name in ("stepR", "stepL"):
            side = 1 if name == "stepR" else -1
            door = {"side": side, "travel": [side * 0.101, -0.087, 0]}
        model.part(
            name, p if parent is None else np.subtract(p, mount[parent]), parent, door
        )
        if name not in groups:
            if name not in ("VehicleSeat", "VehicleGrip", "VehicleFoot"):
                raise ValueError("Missing part " + name)
            continue
        cell = 0.006 if key in ("scooter", "e2-plus") else 0.013 if cabin else 0.009
        if name in ("steering", "Steering", "brake", "headlamp"):
            cell = 0.005
        if key == "formula" and name == "steering":
            cell = 0.0014
        pos, normal, mats, faces = simplify(groups[name], p, cell)
        if not len(faces):
            raise ValueError("Empty part " + name)
        bounds.extend([pos.min(axis=0) + p, pos.max(axis=0) + p])
        model.mesh(name, pos, normal, palette[mats], faces)
    # The contact pivots are in ground coordinates even when the wheel is a child.
    front = next(mount[part] for part in ("wheelFL", "FrontWheel") if part in mount)
    back = next(mount[part] for part in ("wheelRL", "RearWheel") if part in mount)
    # Keep the collision box symmetric about the original hub coordinate frame.
    extent = np.max(np.abs(bounds), axis=0)
    info = {
        "front": xyz(front),
        "rear": xyz(back),
        "pivot": xyz(mount[steer]),
        "size": xyz(extent * [2, 1, 2]),
        "nodes": len(mount),
        "instances": len(groups),
        "triangles": model.triangles,
    }
    return model.binary(), info


def main(folder):
    specs = json.loads((ROOT / "game/rides/vehicles.json").read_text("utf-8"))
    data = {}
    models = {row[0]: row for row in build_fleet.MODELS}
    for spec in specs["vehicles"]:
        key, title, make, _, _ = models[spec["id"]]
        bpy.ops.wm.read_factory_settings(use_empty=True)
        v = build_fleet.Vehicle(title)
        make(v)
        if key == "formula":
            # Clearance for the player's knees and visibility from the low eye point.
            wheel = next(
                o for o in v.collection.objects if o.get("kind") == "steering_wheel"
            )
            wheel.location.x += 0.044
            wheel.location.z += 0.047
        bpy.context.view_layer.update()
        binary, data[key] = bake(v, spec)
        (folder / (key + ".glb")).write_bytes(binary)
        print(f"{key}: {data[key]['triangles']} tris", flush=True)
    (folder / "rigs.json").write_text(
        json.dumps(data, allow_nan=False), encoding="utf-8"
    )


if __name__ == "__main__":
    main(Path(sys.argv[-1]))
