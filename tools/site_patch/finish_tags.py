# SPDX-License-Identifier: GPL-3.0-only
"""Read Blender GLB material tags and the original, unbatched primitive addresses.

Bounds are in the exported glTF scene (metres, +Y), before campus placement.
An eligible tag identifies a static index range. It does not approve a grade,
a collision layer or a shader change. Untagged art retains its own material.
"""
import argparse
from collections import Counter
import hashlib
import json
import math
from pathlib import Path
import struct
import sys

if __package__:
    from . import anchor
else:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import anchor
    sys.path.pop(0)

KIT = Path(__file__).resolve().parents[2] / "engine/src/content/landscape-kit.json"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def item(rows, index, kind):
    require(isinstance(rows, list) and type(index) is int and 0 <= index < len(rows), f"Invalid {kind} index {index!r}")
    return rows[index]


def unique(pairs):
    data = dict(pairs)
    require(len(data) == len(pairs), "Duplicate GLB JSON key")
    return data


def document(path):
    # Same single JSON + embedded BIN envelope and size cap as model_budget.
    size = path.stat().st_size
    require(28 <= size <= 256 * 1024**2, "Expected one uncompressed GLB (up to 256 MiB)")
    raw = path.read_bytes()
    magic, ver, total, n, tag = struct.unpack_from("<4sIII4s", raw)
    require((magic, ver, total, tag) == (b"glTF", 2, len(raw), b"JSON")
            and not n % 4 and n+28 <= total, "Invalid GLB 2 JSON header")
    length, tag = struct.unpack_from("<I4s", raw, 20+n)
    require(tag == b"BIN\0" and not length % 4 and n+28+length == total, "Invalid GLB BIN")
    doc = json.loads(raw[20:20+n], object_pairs_hook=unique)
    require(doc["asset"]["version"] == "2.0" and len(doc["buffers"]) == 1
            and not any("uri" in a for a in doc["buffers"]+doc.get("images", [])), "Expected self-contained glTF 2")
    used = doc["buffers"][0]["byteLength"]
    require(type(used) is int and 0 < used <= length <= used+3, "Invalid buffer length")
    return doc, memoryview(raw)[28+n:28+n+used], hashlib.sha256(raw).hexdigest()


def vector(values, n, label="transform"):
    require(len(values) == n and all(type(x) in (float, int) and math.isfinite(x) for x in values),
            "Invalid glTF "+label)
    return values


def local_matrix(node):
    if "matrix" in node:
        require(not {"translation", "rotation", "scale"}.intersection(node), "Ambiguous matrix and TRS")
        values = vector(node["matrix"], 16)
        m = [values[i::4] for i in range(4)]  # glTF stores columns.
        require(m[3] == [0, 0, 0, 1], "Non-affine node")
        return m
    t = vector(node.get("translation", [0]*3), 3)
    scale = vector(node.get("scale", [1]*3), 3)
    x, y, z, w = vector(node.get("rotation", [0, 0, 0, 1]), 4)
    require(abs(math.hypot(x, y, z, w)-1) < .0001, "Invalid unit quaternion")
    rot = [[1-2*(y*y+z*z), 2*(x*y-w*z), 2*(x*z+w*y)],
           [2*(x*y+w*z), 1-2*(x*x+z*z), 2*(y*z-w*x)],
           [2*(x*z-w*y), 2*(y*z+w*x), 1-2*(x*x+y*y)]]
    return anchor.pose([[a*b for a, b in zip(row, scale)] for row in rot], t)


def placements(doc):
    nodes, scenes = doc["nodes"], doc.get("scenes", [])
    active = item(scenes, doc.get("scene", 0), "scene")["nodes"] if scenes else []
    animated = {c["target"].get("node") for a in doc.get("animations", []) for c in a["channels"]}
    children = [j for n in nodes for j in n.get("children", [])]
    for j in children + active:
        item(nodes, j, "node")
    child_set = set(children)
    require(len(child_set) == len(children) and child_set.isdisjoint(active)
            and len(active) == len(set(active)), "Repeated node or multiple parents")
    active = set(active)
    result = {}
    todo = [(j, None, [] if j in active else ["outside-scene"]) for j in range(len(nodes)) if j not in child_set]
    while todo:
        j, parent, inherited = todo.pop()
        node, reasons = nodes[j], inherited.copy()
        m = local_matrix(node)
        if parent:
            columns = anchor.columns(m)
            m = [[anchor.dot(r, c) for c in columns] for r in parent]
        if "matrix" in node:
            reasons.append("matrix-transform")
        # Even two negative axes with a positive determinant are rejected
        # by authoredFinishes. Check the entire parent chain.
        if any(v < 0 for v in node.get("scale", [])):
            reasons.append("negative-scale")
        if not all(math.isfinite(x) for r in m for x in r):
            raise ValueError("Non-finite world transform")
        if not anchor.dot(m[0][:3], anchor.cross(m[1], m[2])):
            reasons.append("singular-transform")
        # Animation pointers without a target node cannot be scoped safely.
        if j in animated or None in animated:
            reasons.append("animated")
        if "EXT_mesh_gpu_instancing" in node.get("extensions", {}):
            reasons.append("gpu-instancing")
        result[j] = (m, reasons)
        todo.extend((k, m, reasons) for k in node.get("children", []))
    require(len(result) == len(nodes), "Node cycle")
    return result


class Unsupported(ValueError):
    """A valid feature outside the static indexed profile."""


def accessor(doc, buf, a, position):
    fmt = {5126: "<fff"} if position else {5121: "<B", 5123: "<H", 5125: "<I"}
    if "sparse" in a or "bufferView" not in a:
        raise Unsupported("sparse-or-implicit-accessor")
    if a["componentType"] not in fmt or a.get("normalized") or a["type"] != ("VEC3" if position else "SCALAR"):
        raise Unsupported("unsupported-position" if position else "unsupported-index")
    view = item(doc["bufferViews"], a["bufferView"], "bufferView")
    if "EXT_meshopt_compression" in view.get("extensions", {}):
        raise Unsupported("compressed-view")
    unpack = struct.Struct(fmt[a["componentType"]])
    start, length = view.get("byteOffset", 0), view["byteLength"]
    offset, stride, count = a.get("byteOffset", 0), view.get("byteStride", unpack.size), a["count"]
    align = 4 if position else unpack.size
    require(view["buffer"] == 0 and all(type(n) is int for n in (start, length, offset, stride))
            and 0 <= start < start+length <= len(buf) and offset >= 0
            and not (start+offset) % align and not offset % align and unpack.size <= stride <= 252
            and ("byteStride" not in view or position and stride % 4 == 0)
            and offset+(count-1)*stride+unpack.size <= length, "Invalid accessor layout or bounds")
    return lambda k: unpack.unpack_from(buf, start+offset+k*stride)


def normal_matrix(matrix):
    """Same inverse transpose as authoredFinishes.ts#geometryIssue."""
    a, b, c = matrix[:3]
    axes = [anchor.cross(b, c), anchor.cross(c, a), anchor.cross(a, b)]
    determinant = anchor.dot(a, axes[0])
    if not math.isfinite(determinant) or determinant <= 0:
        return None
    inverse = 1 / determinant
    return [[v*inverse for v in row] for row in axes]


def face_issue(normal, a, b, c):
    # Work with local edges first: millimetre triangles can be translated
    # kilometres, and nonuniform ancestor scales change the final incline.
    local = anchor.cross([x-y for x, y in zip(b, a)], [x-y for x, y in zip(c, a)])
    world = [anchor.dot(row, local) for row in normal]
    area = math.sqrt(anchor.dot(world, world))
    if not area or not math.isfinite(area):
        return "degenerate-face"
    if world[1] < .8*area:
        return "not-top"


def extent(doc, buf, positions, indices, matrix, problems, mode):
    # Bounds must follow only this primitive's referenced vertices. Blender
    # can share a POSITION accessor between several material slots.
    vertex = accessor(doc, buf, positions, True)
    n = positions["count"]
    used = bytearray(n) if indices else None
    if indices:
        index = accessor(doc, buf, indices, False)
        # Only an otherwise eligible, tagged triangle list needs a face pass.
        normal = None if problems else normal_matrix(matrix)
        if not problems and normal is None:
            problems.append("invalid-transform")
        a = b = None
        for k in range(indices["count"]):
            i = index(k)[0]
            require(i < n, "Index outside POSITION")
            used[i] = 1
            if mode == 4 and k % 3 == 2 and (a == b or i in (a, b)) and "degenerate-index" not in problems:
                problems.append("degenerate-index")
            if not problems and k % 3 == 2:
                issue = face_issue(normal, vertex(a), vertex(b), vertex(i))
                if issue:
                    problems.append(issue)
            a, b = b, i
    lo, hi = [math.inf]*3, [-math.inf]*3
    shift = [row[3] for row in matrix[:3]]
    for i in range(n):
        if used is not None and not used[i]:
            continue
        xyz = anchor.transform(matrix[:3], vertex(i), shift)
        for k, v in enumerate(xyz):
            require(math.isfinite(v), "Non-finite vertex")
            lo[k], hi[k] = min(lo[k], v), max(hi[k], v)
    return [lo, hi]


def primitive(doc, buf, matrix, prim, problems):
    pos = prim["attributes"]["POSITION"]
    positions = item(doc["accessors"], pos, "POSITION")
    indices = item(doc["accessors"], prim["indices"], "indices") if "indices" in prim else None
    count = (indices if indices is not None else positions)["count"]
    require(all(type(v) is int and v > 0 for v in [count, positions["count"]]), "Invalid vertex count")
    mode = prim.get("mode", 4)
    require(type(mode) is int and 0 <= mode <= 6 and (mode != 4 or count % 3 == 0), "Invalid primitive count")
    faces = count//3 if mode == 4 else max(0, count-2) if mode in (5, 6) else 0
    if mode != 4:
        problems.append("non-triangle-list")
    if indices is None:
        problems.append("non-indexed")
    if prim.get("targets") or any(k.startswith(("JOINTS_", "WEIGHTS_")) for k in prim["attributes"]):
        problems.append("deformable")
    if prim.get("extensions"):
        problems.append("primitive-extension")
    if "untagged" not in problems:
        keys = {k.lower() for k in prim["attributes"]}
        if keys & {"color_0", "color"}:
            problems.append("vertex-colors")
        if keys & {"surfacedeck", "ink", "panecorner"}:
            problems.append("signed-deck")
    bounds = None
    if "gpu-instancing" not in problems and "KHR_draco_mesh_compression" not in prim.get("extensions", {}):
        try:
            bounds = extent(doc, buf, positions, indices, matrix, problems, mode)
        except Unsupported as exc:
            problems.append(str(exc))
    basis = "rest" if {"animated", "deformable"}.intersection(problems) else "scene"
    return dict(vertices=positions["count"], triangles=faces, mode=mode, boundsM=bounds,
                boundsMode=basis if bounds else "unavailable",
                positionAccessor=pos, indexAccessor=prim.get("indices"))


def material(mat, ids):
    extra = mat.get("extras")
    if not isinstance(extra, dict) or "wushanFinish" not in extra:
        return None, ["untagged"]
    tag = extra["wushanFinish"]
    reasons = []
    if not isinstance(tag, str) or tag not in ids:
        reasons.append("unknown-finish")
    if not isinstance(mat.get("name"), str) or not mat["name"]:
        reasons.append("unnamed-material")
    pbr = mat.get("pbrMetallicRoughness", {})
    alpha = vector(pbr.get("baseColorFactor", [1]*4), 4, "baseColorFactor")[3]
    if mat.get("alphaMode", "OPAQUE") != "OPAQUE" or alpha != 1:
        reasons.append("non-opaque")
    # glTF defaults to metalness 1 even if the whole PBR object is absent.
    if pbr.get("metallicFactor", 1) != 0:
        reasons.append("metallic")
    if any(vector(mat.get("emissiveFactor", [0]*3), 3, "emissiveFactor")):
        reasons.append("emissive")
    if any(k.endswith("Texture") for row in [mat, pbr] for k in row):
        reasons.append("authored-texture")
    if mat.get("extensions"):
        reasons.append("material-extension")
    return tag if isinstance(tag, str) else None, reasons


def stats(rows):
    counts = Counter(r["status"] for r in rows)
    return dict(primitives=len(rows), triangles=sum(r["triangles"] for r in rows),
                tagged=len(rows)-counts["untagged"], eligible=counts["eligible"],
                blocked=counts["blocked"], untagged=counts["untagged"])


def inspect_finishes(path: Path, kit: dict) -> dict:
    """Inventory scene primitives. A bad GLB envelope or reference raises ValueError."""
    try:
        return inspect(path, kit)
    except (KeyError, IndexError, AttributeError, TypeError, OverflowError, struct.error) as exc:
        raise ValueError(f"Malformed GLB or landscape kit ({exc})") from exc


def inspect(path, kit):
    ids = [kit["streets"]["asphalt"]["id"], *(r["id"] for r in kit["finishes"])]
    require((kit["schema"], kit["units"], kit["up"]) == (1, "m", "+Y")
            and len(ids) == len(set(ids)) == 7 and all(isinstance(i, str) and i for i in ids),
            "Invalid landscape finish kit")
    doc, buf, digest = document(path)
    nodes, meshes, mats = doc["nodes"], doc["meshes"], doc.get("materials", [])
    placed = placements(doc)
    users = Counter(n["mesh"] for n in nodes if "mesh" in n)
    names = Counter(n.get("name") for n in nodes)
    rows, groups = [], [[] for _ in mats]
    for i, node in enumerate(nodes):
        if "mesh" not in node:
            continue
        key = node["mesh"]
        mesh = item(meshes, key, "mesh")
        matrix, reasons = placed[i]
        if users[key] > 1:
            reasons.append("shared-mesh")
        if not isinstance(node.get("name"), str) or not node["name"] or names[node["name"]] > 1:
            reasons.append("ambiguous-node-name")
        if "skin" in node or "weights" in node or "weights" in mesh:
            reasons.append("deformable")
        for j, prim in enumerate(mesh["primitives"]):
            m = prim.get("material")
            mat = item(mats, m, "material") if "material" in prim else {}
            finish, issues = material(mat, ids)
            problems = reasons+issues
            details = primitive(doc, buf, matrix, prim, problems)
            status = "untagged" if "untagged" in problems else "blocked" if problems else "eligible"
            row = dict(node=node.get("name", f"#{i}"), nodeIndex=i, mesh=key, meshName=mesh.get("name"),
                       primitive=j, material=m, materialName=mat.get("name"), finish=finish,
                       status=status, eligible=not problems, reasons=list(dict.fromkeys(problems)), **details)
            rows.append(row)
            if m is not None:
                groups[m].append(row)
    require(rows, "GLB contains no mesh primitives")
    materials = []
    for i, (m, group) in enumerate(zip(mats, groups)):
        finish, reasons = material(m, ids)
        if not group:
            reasons.append("unused-material")
        materials.append(dict(material=i, name=m.get("name"), finish=finish, **stats(group),
                              reasons=sorted(set(reasons) | {s for r in group for s in r["reasons"]})))
    summary = stats(rows)
    return dict(schema=1, name=path.name, sha256=digest, units="m", up="+Y", ok=not summary["blocked"],
                summary=summary, materials=materials, primitives=rows)


def main():
    cli = argparse.ArgumentParser(description="核对 Blender GLB 原始图元的公共铺装材质与场景坐标")
    cli.add_argument("model", type=Path)
    cli.add_argument("--out", type=Path, help="新的 JSON 文件，省略时输出到终端")
    args = cli.parse_args()
    try:
        report = inspect_finishes(args.model, json.loads(KIT.read_bytes()))
        data = json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False)
        if args.out:
            with args.out.open("x", encoding="utf-8") as stream:
                print(data, file=stream)
        else:
            print(data)
    except (ValueError, OSError) as exc:
        cli.error(str(exc))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
