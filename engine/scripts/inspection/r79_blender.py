# SPDX-License-Identifier: MIT
"""Read only the four R79 collections in memory. Never save the source file.

Run in Blender's factory background session. See docs/r79-blender.md.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

import numpy as np


SCENE = "00 · R79 五山四区合景"
RECORD = "R79 · 装配记录.json"
GROUP = "R79 · 四区新增与替换"
DATUM = 6.13
FRAME = "Three XYZ metres [east,up-datum,-north]"
ROTATION = np.array([[1., 0., 0.], [0., 0., 1.], [0., -1., 0.]])
OFFSET = np.array([0., -DATUM, 0.])
ROLES = {
    "stair": "踏步|台阶|楼梯|梯段|踏面|梯级|踏板|阶梯|stair|step_",
    "entry": "入口|出入口|门洞|进门|大门|门廊|门厅|门扇|门套|门框|出口|entrance|portal|door",
    "roof": "屋面|屋顶|顶棚|顶盖|大屋|瓦顶|坡顶|脊瓦|天窗|檐口|女儿墙|roof|parapet",
    "seat": "座椅|坐凳|椅|板凳|座板|凳|坐板|bench|chair|seat",
    "table": "桌|茶几|table|desk",
    "rail": "栏杆|栏板|护栏|扶手|rail|balustrade",
    "window": "窗|玻璃|window|glazing",
    "floor": "地面|地板|铺地|楼板|平台|走廊|地坪|floor|paving",
    "wall": "墙|wall",
    "column": "柱|column",
}


def role(label):
    # Name evidence only. In particular, an entry includes frames and lintels.
    return next((r for r, pattern in ROLES.items() if re.search(pattern, label, re.I)), "other")


def key(site, name):
    return site + "." + hashlib.sha256(name.encode("utf-8")).hexdigest()[:20]


def save(path, data):
    encoded = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    temp = path.with_suffix(".json.tmp")
    temp.write_text(encoded + "\n", encoding="utf-8")
    temp.replace(path)


def digest(path):
    # Blender 5.2 for macOS bundles a software SHA implementation. Let the
    # system tool use the hardware path on multi-gigabyte source files.
    if sys.platform == "darwin" and Path("/usr/bin/openssl").exists():
        with path.open("rb") as src:
            return subprocess.check_output(
                ["/usr/bin/openssl", "dgst", "-sha256", "-binary"], stdin=src).hex()
    h = hashlib.sha256()
    with path.open("rb") as src:
        for chunk in iter(lambda: src.read(4 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def material_info(mat):
    if mat is None:
        return dict(name=None, base=[.8, .8, .8, 1], transmission=0, roughness=.5,
                    metallic=0, shader="unassigned")
    base = list(mat.diffuse_color)
    shader = None
    if mat.node_tree:
        shader = next((n for n in mat.node_tree.nodes
                       if n.type in ("BSDF_PRINCIPLED", "BSDF_GLASS")), None)
    fields = shader.inputs if shader else {}
    linked = []

    def read(name, fallback):
        field = fields.get(name)
        if field is not None:
            if not field.is_linked:
                return field.default_value
            linked.append(name)
        return fallback

    glass = shader and shader.type == "BSDF_GLASS"
    color = list(read("Color" if glass else "Base Color", base))
    color[3] = read("Alpha", color[3])
    return dict(name=mat.name, base=color, transmission=read("Transmission Weight", 1 if glass else 0),
                roughness=read("Roughness", mat.roughness), metallic=read("Metallic", mat.metallic),
                shader=shader.type if shader else "viewport", linked=linked)


def attribute(collection, field, dtype, width=3):
    result = np.empty((len(collection), width), dtype=dtype)
    collection.foreach_get(field, result.ravel())
    return result


def local_triangles(mesh):
    mesh.calc_loop_triangles()
    tri = mesh.loop_triangles
    points = attribute(mesh.vertices, "co", np.float32)
    vertices = attribute(tri, "vertices", np.int32)
    normals = attribute(mesh.corner_normals, "vector", np.float32)
    loops = attribute(tri, "loops", np.int32)
    slots = attribute(tri, "material_index", np.int32, 1).ravel()
    return points, vertices, normals, loops, slots


def world_triangles(local, matrix):
    points, vertices, normals, loops, slots = local
    basis = ROTATION @ matrix[:3, :3]
    origin = ROTATION @ matrix[:3, 3] + OFFSET
    if np.linalg.det(basis) < 0:
        vertices = vertices[:, [0, 2, 1]]
        loops = loops[:, [0, 2, 1]]
    xyz = (points @ basis.T + origin).astype("<f4")[vertices]
    directions = normals @ np.linalg.inv(basis)
    directions /= np.maximum(1e-16, np.linalg.norm(directions, axis=1, keepdims=True))
    return xyz, directions.astype("<f4")[loops], slots


TAISHAN = {
    "TS18": ("taishan-maker18", ["TS-012"]),
    "TS09_10": ("taishan-eastpool", ["TS-009", "TS-010"]),
    "TS08": ("taishan-weststand", ["TS-008"]),
}
RETIRED = {
    "south-huarui": "693383712",
    "south-ruting": "693481410",
    "south-linfeng": None,
    "center-archives": "614119183",
    "center-tianjiabing": "205485826",
    "center-zhuyuan-east": "竹园宾馆",
    "taishan-maker18": "205502513",
    "taishan-eastpool": "泰山 · 泳池",
    "taishan-weststand": "泰山 · 西看台",
    "qilin-south-32": "1159609637",
    "qilin-south-35": "1159609635",
    "qilin-south-36": "1159609640",
}


def identify(zone, col):
    if zone == "taishan":
        site, codes = TAISHAN[col.name.split()[0]]
        return site, codes, None
    root, = (o for o in col.objects if o.type == "EMPTY" and o.get("site"))
    return root["site"], [], root


def extents(points):
    points = points.reshape((-1, 3))
    return [points.min(axis=0).tolist(), points.max(axis=0).tolist()]


def export(site, zone, codes, root, col, retired, header, graph, out, *, mesh_only=False, expand=False):
    mats, materials, rows, chunks, cache = {}, [], [], [], {}
    references = {}
    start = raw = 0
    evaluated = header["geometry"] == "evaluated"
    groups = {obj.name: child.name for child in col.children_recursive for obj in child.objects}
    for obj in sorted(col.all_objects, key=lambda o: o.name):
        if mesh_only and (obj.type != "MESH" or obj.hide_render):
            continue
        if obj.type not in {"MESH", "EMPTY", "LIGHT"} or obj.is_instancer:
            raise ValueError(("Unsupported component", obj.name, obj.type))
        ev = obj.evaluated_get(graph)
        transform = np.asarray(ev.matrix_world)
        row = dict(id=key(site, obj.name), name=obj.name, type=obj.type, start=start,
                   mesh=None, role="other", materials=[], triangles=0)
        rows.append(row)
        if obj.name in groups:
            row["collection"] = groups[obj.name]
        if obj.parent:
            row["parent"] = obj.parent.name
        if obj.type != "MESH":
            p = (ROTATION @ transform[:3, 3] + OFFSET).tolist()
            row["bounds"] = [p, p]
            continue
        row["role"] = role(obj.get("part", obj.name))
        row["mesh"] = obj.data.name
        if row.get("collection") == "423 · 座椅":
            row["role"] = "seat"
        raw += len(obj.data.loop_triangles)
        row["rawTriangles"] = len(obj.data.loop_triangles)
        obj_data = ev if evaluated else obj
        for mat in [s.material for s in obj_data.material_slots] or [None]:
            name = mat.name if mat else None
            if name not in mats:
                mats[name] = len(materials)
                materials.append(material_info(mat))
            row["materials"].append(mats[name])
        # Reference another object only when both geometry and material slots agree.
        # Never assume the same result for two evaluated modifier stacks.
        ref = (obj.data.name, tuple(row["materials"]))
        reusable = not expand and not (evaluated and obj.modifiers)
        if reusable and ref in references:
            index, matrix = references[ref]
            master = rows[index]
            basis = np.eye(4)
            basis[:3, :3] = ROTATION
            basis[:3, 3] = OFFSET
            relative = (basis @ transform) @ np.linalg.inv(basis @ matrix)
            pts = cache[obj.data.name][0]
            vertices = pts @ (ROTATION @ transform[:3, :3]).T + ROTATION @ transform[:3, 3] + OFFSET
            row.update(bounds=extents(vertices.astype("<f4")), start=master["start"],
                       triangles=master["triangles"], instanceOf=index, relative=relative[:3].tolist())
            continue
        if reusable and obj.data.users > 1:
            references[ref] = (len(rows) - 1, transform)
            if obj.data.name not in cache:
                cache[obj.data.name] = local_triangles(obj_data.data)
            local = cache[obj.data.name]
        else:
            local = local_triangles(obj_data.data)
        pos, normal, slots = world_triangles(local, transform)
        size = len(pos)
        if size == 0 or not np.isfinite(pos).all() or not np.isfinite(normal).all():
            raise ValueError(("Empty or invalid geometry", obj.name))
        row.update(bounds=extents(pos), triangles=size)
        indices = np.full(size, len(rows) - 1, dtype="<u4")
        chunks.append((pos, normal, indices, np.asarray(row["materials"], dtype="<u4")[slots]))
        start += size

    path = out / (site + ".bin")
    temp = path.with_suffix(".bin.tmp")
    with temp.open("wb") as stream:
        for layer in zip(*chunks):
            for item in layer:
                stream.write(item.tobytes())
    if temp.stat().st_size != 80 * start:
        raise ValueError("Bad geometry payload")
    temp.replace(path)
    bounds = extents(np.array([row["bounds"] for row in rows if row["triangles"]]))
    if root:
        pivot = (ROTATION @ np.array(root.matrix_world)[:3, 3] + OFFSET).tolist()
    else:
        pivot = np.mean(bounds, axis=0).tolist()
        pivot[1] = bounds[0][1]
    counts = dict(objects=len(rows), meshes=sum(o["type"] == "MESH" for o in rows),
                  instances=sum("instanceOf" in o for o in rows), materials=len(materials),
                  uniqueMeshes=len({o["mesh"] for o in rows if o["mesh"]}),
                  triangles=start, expandedTriangles=sum(o["triangles"] for o in rows), rawTriangles=raw)
    result = dict(**header, id=site, zone=zone, codes=codes, name=col.name.split(" / ")[-1],
                  collection=col.name, parcel=str(root["parcel"]) if root else None,
                  pivot=pivot, pivotSource=root.name if root else "bounds-base",
                  bounds=bounds, retired=retired, counts=counts, materials=materials,
                  objects=rows, binarySha256=digest(path))
    save(path.with_suffix(".json"), result)
    print("SITE", site, counts, flush=True)
    return result


def main():
    import bpy
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--include-evaluated", action="store_true")
    parser.add_argument("--catalog", type=Path, default=Path("content/authoring/r79.json"))
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    path = args.source.resolve()
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    if bpy.data.filepath or not bpy.app.background:
        raise ValueError("Use a clean background session with no file open")
    catalog = json.loads(args.catalog.read_text(encoding="utf-8"))
    by_id = {s["id"]: s for s in catalog["sites"]}
    sha = digest(path)
    if sha != catalog["blend"]:
        raise ValueError("The Blender file does not match the R79 catalog")
    print("SOURCE", sha, flush=True)
    with bpy.data.libraries.load(str(path), link=True) as (source, target):
        if SCENE not in source.scenes or GROUP not in source.collections or RECORD not in source.texts:
            raise ValueError("Missing R79 scene, collection or assembly record")
        names = set(source.objects)
        target.collections = [GROUP]
        target.texts = [RECORD]
    record = json.loads(target.texts[0].as_string())
    group = target.collections[0]
    bpy.context.scene.collection.children.link(group)
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    header = dict(schema=1, sha256=sha, scene=SCENE, base=record["base"],
                  coordinateFrame=FRAME, datum=DATUM)
    queue = {}
    registered = set()
    touched = set()
    retired_names = set()
    for zone, info in record["zones"].items():
        parent = group.children[info["collection"]]
        expected = catalog["groups"][zone]
        if expected["retired"] != info["hidden"] or expected["adjusted"] != info.get("touched", []):
            raise ValueError(("Old-shell list changed", zone))
        touched.update(expected["adjusted"])
        retired_names.update(expected["retired"])
        if len(parent.all_objects) != info["objects"] or info["objects"] != expected["objects"]:
            raise ValueError(("Object count mismatch", zone))
        for col in parent.children:
            site, codes, root = identify(zone, col)
            if (codes and codes != by_id[site]["codes"]) or zone != by_id[site]["zone"]:
                raise ValueError(("Unexpected survey id or zone", site))
            codes = by_id[site]["codes"]
            for obj in col.all_objects:
                if obj.name in registered or obj.hide_render:
                    raise ValueError(("Duplicate or hidden object", obj.name))
                registered.add(obj.name)
            token = RETIRED[site]
            retired = [name for name in info["hidden"] if token and token in name]
            if site in queue:
                raise ValueError(("Duplicate site", site))
            queue[site] = (zone, codes, root, col, retired)
    claimed = [name for _, _, _, _, retired in queue.values() for name in retired]
    if sorted(claimed) != sorted(retired_names) or set(record["replacements"]) != touched:
        raise ValueError("Retired or adjusted objects were not accounted for exactly once")
    if registered & (retired_names | touched) or not (retired_names | touched) <= names:
        raise ValueError("Old shell present in new collection or missing from source library")
    if not set(record["replacements"].values()) <= names:
        raise ValueError("Missing adjusted object")
    if len(registered) != sum(g["objects"] for g in catalog["groups"].values()):
        raise ValueError("Objects missing from site collections")
    if set(queue) != set(RETIRED) or set(queue) != set(by_id):
        raise ValueError("Site coverage changed")
    modes = ["raw", "evaluated"] if args.include_evaluated else ["raw"]
    for mode in modes:
        dest = out / mode
        dest.mkdir(exist_ok=True)
        header["geometry"] = mode
        sites = [export(site, *queue[site], header, graph, dest) for site in sorted(queue)]
        save(dest / "index.json", dict(**header, sites=sites, replacements=record["replacements"]))


if __name__ == "__main__":
    main()
