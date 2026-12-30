# SPDX-License-Identifier: GPL-3.0-only
"""Static Heyuan GLB. Start Blender in background mode with heyuan.blend
already open. Pass the output path after --. No render or scene edit.

This follows the local qilinstand/stadium preview protocol. The coordinates
are metres, X right, Y up, -Z into the entrance. The 90-series surrounding
buildings and trees belong only to the Cycles comparison. Only explicitly
marked, already packed PNG posters are included in the optional photo model.
"""

import argparse
import json
import struct
import sys
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
from tempfile import NamedTemporaryFile

import bpy
import numpy as np


def packed_poster(src):
    """Only use the embedded colour image, never a path or preview thumbnail."""
    key = src["poster_id"]
    if not isinstance(key, str) or not key or not key.isascii() or not src.node_tree:
        raise ValueError("Invalid poster material " + src.name)
    images = [n for n in src.node_tree.nodes if n.type == "TEX_IMAGE"]
    bsdf = [n for n in src.node_tree.nodes if n.type == "BSDF_PRINCIPLED"]
    if len(images) != 1 or len(bsdf) != 1:
        raise ValueError("Expected one image and one Principled material for " + key)
    links = bsdf[0].inputs["Base Color"].links
    if len(links) != 1 or links[0].from_node != images[0]:
        raise ValueError("Poster is not connected to Base Color: " + key)
    image = images[0].image
    if not image or not image.packed_file:
        raise ValueError("Pack the poster PNG in the Blender file: " + key)
    blob = bytes(image.packed_file.data)
    if not blob.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError("Expected packed PNG: " + key)
    return key, blob


def material(src, texture=None):
    # The generators record linear tint, roughness, metallic and opacity on
    # every viewport material. Do not sample the Cycles noise network at one
    # point. Only poster materials have a texture and a neutral multiplier.
    tint = list(src.diffuse_color)
    name = src.name
    if name == "透明软胶":
        tint[3] = 1.0  # variable opacity at the hem is in COLOR_0
    pbr = {
        "baseColorFactor": tint,
        "metallicFactor": min(src.metallic, 0.59),
        "roughnessFactor": max(src.roughness, 0.2),
    }
    result = {"name": name, "pbrMetallicRoughness": pbr, "doubleSided": True}
    if "display_id" in src:
        result["extras"] = {"display_id": src["display_id"]}
    if texture is not None:
        result["extras"] = {"poster_id": src["poster_id"]}
        pbr["baseColorFactor"] = [1.0] * 4
        pbr["baseColorTexture"] = {"index": texture}
        pbr["metallicFactor"] = 0.0
    elif src.diffuse_color[3] < 1:
        result["alphaMode"] = "BLEND"
    if src.node_tree:
        p = next((n for n in src.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if p and (strength := p.inputs["Emission Strength"].default_value) > 0:
            if texture is not None:
                emission = p.inputs["Emission Color"].links
                if not emission or emission[0].from_node.type != "TEX_IMAGE":
                    return result
                result["emissiveTexture"] = {"index": texture}
                c = [1.0] * 3
            else:
                c = p.inputs["Emission Color"].default_value
            # Core glTF 2 viewers may not support KHR_materials_emissive_strength.
            result["emissiveFactor"] = [min(1.0, strength * v) for v in c[:3]]
    return result


def grab(items, attr, width=1, dtype="i"):
    result = np.empty((len(items), width), dtype=dtype)
    items.foreach_get(attr, result.ravel())
    return result if width > 1 else result.ravel()


def extract(groups, group, matrix, mesh):
    mesh.calc_loop_triangles()
    if not mesh.loop_triangles:
        return
    transform = np.asarray(matrix, dtype="f")[[0, 2, 1], :].copy()
    transform[2] *= -1
    basis = transform[:, :3]
    pos = grab(mesh.vertices, "co", 3, "f") @ basis.T + transform[:, 3]
    faces = grab(mesh.loop_triangles, "loops", 3)
    if np.linalg.det(basis) < 0:
        faces = faces[:, ::-1]
    vi = grab(mesh.loops, "vertex_index")
    # Vertex normals alone round off lettering and flat stair fronts.
    normal = grab(mesh.corner_normals, "vector", 3, "f") @ np.linalg.inv(basis)
    length = np.linalg.norm(normal, axis=1)
    normal[length < 1.0e-8] = [0, 1, 0]
    normal /= np.where(length < 1.0e-8, 1.0, length)[:, None]
    if not (np.isfinite(pos).all() and np.isfinite(normal).all()):
        raise ValueError("Nonfinite geometry: " + mesh.name)
    keys = vi.astype(np.int64)
    for channel in normal.T:
        keys = (keys << 13) + (np.rint(channel * 4000).astype(np.int64) + 4000)
    materials = grab(mesh.loop_triangles, "material_index")
    for mi in np.unique(materials):
        src = mesh.materials[int(mi)]
        corners = faces[materials == mi]
        a, b, c = pos[vi[corners]].transpose(1, 0, 2)
        valid = np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1.0e-12
        if not valid.any():
            continue
        loops = corners[valid].ravel()
        uv = None
        if "poster_id" in src:
            # UVs are per loop. Two coplanar faces can use different image
            # corners at the same vertex, so never weld across a UV seam.
            layer = mesh.uv_layers.active
            if not layer:
                raise ValueError("Missing poster UVs: " + mesh.name)
            selected, indices = np.unique(loops, return_inverse=True)
            uv = grab(layer.uv, "vector", 2, "f")[selected]
            uv[:, 1] = 1.0 - uv[:, 1]  # Blender lower left -> glTF upper left
            if not np.isfinite(uv).all():
                raise ValueError("Nonfinite poster UVs: " + mesh.name)
        else:
            _, which, indices = np.unique(
                keys[loops], return_index=True, return_inverse=True
            )
            selected = loops[which]
        groups[group, src].append(
            (pos[vi[selected]], normal[selected], indices.ravel(), uv)
        )


def collect():
    groups = defaultdict(list)
    graph = bpy.context.evaluated_depsgraph_get()
    for obj in bpy.context.scene.objects:
        if obj.hide_render or obj.type not in {"MESH", "CURVE", "FONT"}:
            continue
        active = [
            c.name
            for c in obj.users_collection
            if not c.hide_render and not c.name.startswith("90")
        ]
        if not active:
            continue
        group = min(active)
        # Tiny bevels repeated across paving, kiosks and fasteners have
        # negligible effect in real time. All other modifiers are applied.
        if obj.type == "MESH" and all(
            m.type == "BEVEL" and m.width < 0.005 for m in obj.modifiers
        ):
            extract(groups, group, obj.matrix_world, obj.data)
        else:
            evaluated = obj.evaluated_get(graph)
            try:
                extract(groups, group, evaluated.matrix_world, evaluated.to_mesh())
            finally:
                evaluated.to_mesh_clear()
    return groups


def curtain_color(points):
    # A height-dependent tint reproduces the opaque dust along the lower edge.
    x, y, z = points.T
    dirt = 0.275 + 0.061 * np.sin(19 * x + 13 * z) * np.cos(18 * y + 6 * x)
    rgba = np.ones((len(points), 4), dtype="f")
    rgba[:, 3] = 0.77 - 0.45 * np.clip((y + dirt - 0.38) / 0.58, 0, 1)
    return rgba


def encode(source, groups):
    data = bytearray()
    materials = {}
    doc = {
        "asset": {
            "version": "2.0",
            "generator": "engine/scripts/inspection/heyuan/export_glb.py",
            "extras": {
                "site": "QN-006",
                "sourceSha256": sha256(source.read_bytes()).hexdigest(),
            },
        },
        "scenes": [{"nodes": []}],
        "scene": 0,
        "nodes": [],
        "meshes": [],
        "materials": [],
        "bufferViews": [],
        "accessors": [],
    }

    def accessor(arr, *, bounds=False):
        arr = np.ascontiguousarray(arr, dtype=arr.dtype.newbyteorder("<"))
        data.extend(b"\x00" * (-len(data) % 4))
        entry = {
            "count": len(arr),
            "type": "SCALAR" if arr.ndim == 1 else "VEC" + str(arr.shape[1]),
            "componentType": {"f": 5126, "H": 5123, "I": 5125}[arr.dtype.char],
            "bufferView": len(doc["bufferViews"]),
        }
        if bounds:
            entry.update(min=arr.min(axis=0).tolist(), max=arr.max(axis=0).tolist())
        doc["bufferViews"].append(
            {
                "buffer": 0,
                "byteOffset": len(data),
                "byteLength": arr.nbytes,
                "target": 34963 if arr.ndim == 1 else 34962,
            }
        )
        data.extend(arr.tobytes())
        doc["accessors"].append(entry)
        return len(doc["accessors"]) - 1

    poster_ids = set()

    def embed(src):
        key, blob = packed_poster(src)
        if key in poster_ids:
            raise ValueError("Duplicate poster ID: " + key)
        if not poster_ids:
            doc["images"] = []
            doc["textures"] = []
            doc["samplers"] = [
                {"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}
            ]
        poster_ids.add(key)
        data.extend(b"\x00" * (-len(data) % 4))
        view = len(doc["bufferViews"])
        doc["bufferViews"].append(
            {"buffer": 0, "byteOffset": len(data), "byteLength": len(blob)}
        )
        data.extend(blob)
        index = len(doc["images"])
        doc["images"].append({"name": key, "mimeType": "image/png", "bufferView": view})
        doc["textures"].append({"sampler": 0, "source": index})
        return index

    total = 0
    for (group, src), chunks in groups.items():
        positions, normals, faces, uvs = zip(*chunks)
        xyz = np.concatenate(positions)
        offsets = np.cumsum([0] + [len(x) for x in positions])
        flat = np.concatenate([f + offset for f, offset in zip(faces, offsets)])
        indices = flat.astype("H" if len(xyz) <= 65535 else "I")
        total += len(indices) // 3
        attrs = {
            "POSITION": accessor(xyz, bounds=True),
            "NORMAL": accessor(np.concatenate(normals)),
        }
        if src.name == "透明软胶":
            attrs["COLOR_0"] = accessor(curtain_color(xyz))
        if "poster_id" in src:
            attrs["TEXCOORD_0"] = accessor(np.concatenate(uvs))
        if src not in materials:
            materials[src] = len(doc["materials"])
            texture = embed(src) if "poster_id" in src else None
            doc["materials"].append(material(src, texture))
        title = group + " / " + src.name
        primitive = {
            "attributes": attrs,
            "indices": accessor(indices),
            "material": materials[src],
        }
        doc["scenes"][0]["nodes"].append(len(doc["nodes"]))
        doc["nodes"].append({"name": title, "mesh": len(doc["meshes"])})
        doc["meshes"].append({"name": title, "primitives": [primitive]})
    data.extend(b"\x00" * (-len(data) % 4))
    doc["buffers"] = [{"byteLength": len(data)}]
    return doc, data, total


def main(argv):
    parser = argparse.ArgumentParser(
        description="Generate the standalone Heyuan preview"
    )
    parser.add_argument("output", type=Path)
    args = parser.parse_args(argv)
    src = Path(bpy.data.filepath)
    dest = args.output.expanduser().resolve()
    if not src.is_file() or dest.suffix.lower() != ".glb" or dest == src.resolve():
        parser.error("Open heyuan.blend and specify a separate .glb path after --")
    doc, data, total = encode(src, collect())
    if not total:
        raise ValueError("Empty scene")
    header = json.dumps(
        doc, ensure_ascii=False, allow_nan=False, separators=(",", ":")
    ).encode("utf8")
    header += b" " * (-len(header) % 4)
    size = 28 + len(header) + len(data)
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = None
    try:
        with NamedTemporaryFile(dir=dest.parent, delete=False) as handle:
            tmp = Path(handle.name)
            handle.write(
                struct.pack("<4sIII4s", b"glTF", 2, size, len(header), b"JSON")
            )
            handle.write(header)
            handle.write(struct.pack("<I4s", len(data), b"BIN\x00"))
            handle.write(data)
        if tmp.stat().st_size != size:
            raise ValueError("Incomplete GLB")
        tmp.replace(dest)
    finally:
        if tmp:
            tmp.unlink(missing_ok=True)
    print("HEYUAN", len(doc["nodes"]), "draws", total, "triangles", size, "bytes")


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
