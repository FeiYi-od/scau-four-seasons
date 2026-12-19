# SPDX-License-Identifier: GPL-3.0-only
"""Canonical object identities and geometry witnesses, in Blender's XYZ space."""
import hashlib
import json
import math
from collections import defaultdict
from pathlib import Path

import bpy
import numpy as np

ID = "wushan_patch_id"
SEAL = "wushan_patch_manifest"
ROLE = "wushan_patch_role"
DRAWABLE = {"MESH", "CURVE", "SURFACE", "FONT", "META"}
EDITABLE = DRAWABLE | {"EMPTY"}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(value):
    body = json.dumps(value, ensure_ascii=False, allow_nan=False, sort_keys=True,
                      separators=(",", ":")).encode()
    return hashlib.sha256(body).hexdigest()


def sha(path):
    with Path(path).open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def write(path, value):
    with Path(path).open("x", encoding="utf-8") as stream:
        json.dump(value, stream, indent=2, ensure_ascii=False, allow_nan=False)
        stream.write("\n")


def identity(obj):
    """Independent of the revision, scene, object order and display collection."""
    custom = obj.get("wushan_id")
    if isinstance(custom, str) and custom.strip():
        return custom
    return "wsp." + digest(["object.v1", obj.name_full])[:24]


def memberships():
    # Object.users_collection can walk the whole database on every call.
    result = defaultdict(list)
    for group in bpy.data.collections:
        for obj in group.objects:
            result[obj].append(group.name_full)
    for scene in bpy.data.scenes:
        for obj in scene.collection.objects:
            result[obj].append("scene/" + scene.name_full)
    return {obj: sorted(groups) for obj, groups in result.items()}


def units(scene):
    u = scene.unit_settings
    require(math.isfinite(u.scale_length) and u.scale_length > 0, "底本单位比例无效")
    return {"system": u.system, "metersPerUnit": u.scale_length, "display": u.length_unit,
            "axes": ["+X", "+Y", "+Z up"]}


def union(boxes):
    boxes = np.asarray(list(boxes))
    require(boxes.size > 0, "选取范围为空")
    return [boxes[:, 0].min(0).tolist(), boxes[:, 1].max(0).tolist()]


def matrix(m):
    return [[round(float(x), 7) for x in row] for row in m]


def positions(mesh):
    result = np.empty(len(mesh.vertices)*3, "f4")
    mesh.vertices.foreach_get("co", result)
    return result.reshape(-1, 3)


def world_points(obj, points, scale):
    m = np.asarray(obj.matrix_world, dtype="f8")
    return (points @ m[:3, :3].T + m[:3, 3]) * scale


def box(obj, scale):
    # AABB of the transformed local bounding box, including evaluated modifiers.
    if obj.type == "EMPTY":
        p = np.asarray(obj.matrix_world.translation) * scale
        return [p.tolist(), p.tolist()]
    p = world_points(obj, np.asarray(obj.bound_box), scale)
    require(np.isfinite(p).all(), f"对象的世界边界无效 {obj.name}")
    return np.round([p.min(0), p.max(0)], 6).tolist()


def scalar(v):
    if isinstance(v, (str, int, bool, type(None))):
        return v
    if isinstance(v, float):
        return round(v, 7)
    if isinstance(v, bpy.types.ID):
        return [v.bl_rna.identifier, v.name_full]
    if isinstance(v, set):
        return sorted(v)
    if hasattr(v, "items"):
        return {str(k): scalar(x) for k, x in v.items()}
    try:
        return [scalar(x) for x in v]
    except TypeError:
        return type(v).__name__


def settings(item):
    return {p.identifier: scalar(getattr(item, p.identifier))
            for p in item.bl_rna.properties
            if (not p.is_readonly and p.type != "COLLECTION"
                and p.identifier not in {"rna_type", "show_expanded", "is_active", "select"})}


def node_witness(tree, seen):
    if not tree or tree in seen:
        return None
    seen.add(tree)
    rows = []
    for node in tree.nodes:
        props = settings(node)
        for key in ("location", "width", "height", "hide", "show_options", "location_absolute"):
            props.pop(key, None)
        ramp = getattr(node, "color_ramp", None)
        if ramp:
            props["ramp"] = [(e.position, list(e.color)) for e in ramp.elements]
        nested = getattr(node, "node_tree", None)
        sockets = [(s.identifier, scalar(s.default_value)) for s in (*node.inputs, *node.outputs)
                   if hasattr(s, "default_value")]
        rows.append((node.name, node.bl_idname, props, sockets, node_witness(nested, seen)))
    links = [(l.from_node.name, l.from_socket.identifier, l.to_node.name, l.to_socket.identifier)
             for l in tree.links]
    return [sorted(rows), sorted(links)]


def mesh_signature(mesh):
    """Hash actual arrays. Equal counts or equal AABBs do not imply equal geometry."""
    h = hashlib.sha256()

    def field(rows, name, width=1, dtype="i4"):
        data = np.empty(len(rows) * width, dtype)
        rows.foreach_get(name, data)
        if data.dtype.kind == "f":
            require(np.isfinite(data).all(), f"网格有无穷值或 NaN {mesh.name}")
        h.update(data)

    h.update(np.array([len(mesh.vertices), len(mesh.edges), len(mesh.loops), len(mesh.polygons)],
                      "<u8"))
    field(mesh.vertices, "co", 3, "f4")
    field(mesh.edges, "vertices", 2)
    field(mesh.loops, "vertex_index")
    field(mesh.polygons, "loop_start")
    field(mesh.polygons, "material_index")
    field(mesh.polygons, "use_smooth", 1, "?")
    # Include UVs, colours and authored custom attributes. Blender changes
    # hidden selection attributes while switching between object and edit mode.
    types = {"FLOAT": ("value", 1, "f4"), "INT": ("value", 1, "i4"),
             "BOOLEAN": ("value", 1, "?"), "FLOAT2": ("vector", 2, "f4"),
             "FLOAT_VECTOR": ("vector", 3, "f4"), "FLOAT_COLOR": ("color", 4, "f4"),
             "BYTE_COLOR": ("color", 4, "f4")}
    for attr in sorted(mesh.attributes, key=lambda a: a.name):
        if attr.name.startswith(".") or attr.name in {"position", "material_index", "sharp_face"}:
            continue
        h.update(json.dumps([attr.name, attr.domain, attr.data_type]).encode())
        if attr.data_type in types:
            field(attr.data, *types[attr.data_type])
        else:
            h.update(digest([scalar(getattr(item, "value", None)) for item in attr.data]).encode())
    return h.hexdigest()


class Witness:
    def __init__(self):
        self.geometry = {}
        self.materials = {}

    def data(self, obj):
        data = obj.data
        if data not in self.geometry:
            if obj.type == "MESH":
                value = mesh_signature(data)
            elif obj.type in {"CURVE", "SURFACE"}:
                value = digest([settings(data), [[settings(s), [settings(v) for v in s.points],
                                [settings(v) for v in s.bezier_points]] for s in data.splines]])
            elif obj.type in {"META", "FONT"}:
                value = digest(settings(data))
            else:
                value = None
            self.geometry[data] = value
        return self.geometry[data]

    def material(self, mat):
        if not mat:
            return None
        if mat not in self.materials:
            self.materials[mat] = digest([settings(mat), node_witness(mat.node_tree, set())])
        return self.materials[mat]

    def describe(self, obj, scale):
        materials = [[slot.link, slot.material.name_full if slot.material else None,
                      self.material(slot.material)] for slot in obj.material_slots]
        depends = [obj.parent_type, obj.parent_bone, matrix(obj.matrix_parent_inverse),
                   obj.instance_collection.name_full if obj.instance_collection else None,
                   [settings(m) for m in obj.modifiers], [settings(c) for c in obj.constraints],
                   dict((k, scalar(obj[k])) for k in obj.keys() if k not in {ID, ROLE}),
                   obj.rotation_mode, list(obj.delta_location), list(obj.delta_scale),
                   list(obj.delta_rotation_euler), list(obj.delta_rotation_quaternion)]
        blocker = (obj.library or obj.animation_data or obj.constraints or obj.instance_collection
                   or getattr(obj.data, "shape_keys", None) or getattr(obj.data, "animation_data", None))
        return {"id": obj.get(ID) or identity(obj), "name": obj.name_full, "type": obj.type,
                "world": matrix(obj.matrix_world), "basis": matrix(obj.matrix_basis),
                "boundsM": box(obj, scale), "geometry": self.data(obj), "materials": materials,
                "parent": obj.parent.name_full if obj.parent else None, "dependencies": digest(depends),
                "mesh": obj.data.name_full if obj.data else None,
                "modifiers": [m.type for m in obj.modifiers], "protected": bool(blocker),
                "vertices": len(obj.data.vertices) if obj.type == "MESH" else None,
                "polygons": len(obj.data.polygons) if obj.type == "MESH" else None,
                "locked": bool(obj.hide_select and all(obj.lock_location)
                               and all(obj.lock_rotation) and all(obj.lock_scale))}


def assets():
    result = []
    for kind, items in [("image", bpy.data.images), ("font", bpy.data.fonts),
                        ("library", bpy.data.libraries)]:
        for item in items:
            if not item.filepath or item.filepath == "<builtin>":
                continue
            packed = getattr(item, "packed_file", None)
            path = Path(bpy.path.abspath(item.filepath, library=item.library))
            result.append({"type": kind, "name": item.name_full, "file": path.name,
                           "state": "packed" if packed else ("external" if path.is_file() else "missing"),
                           "sha256": hashlib.sha256(packed.data).hexdigest() if packed else
                                     (sha(path) if path.is_file() else None)})
    return sorted(result, key=lambda row: (row["type"], row["name"]))
