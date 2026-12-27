# SPDX-License-Identifier: MIT
"""Repack only the touched Huashan draw groups, preserving old material bindings."""
from contextlib import redirect_stdout
import gzip
import io
import json
import math
from pathlib import Path

import numpy as np

from district import Source, pack_model
from gzip_stamp import HS48_OS, pinned
from rebase import compact, digest
from survey import ENGINE, HERE, read

AUTHOR = Path("content/authoring/huashan")
INDEX = AUTHOR / "index.json"
DECK = Path("src/adapters/commonsDecks.json")
ROOTS = Path("src/view/botany/pathRoots.json")
STEMS = Path("src/view/botany/treeProfiles.json")
PACK = Path("content/packs/campus.hsroads.json")
# Keep the four replacements attached to independently streamed models.
HOST = {"east": "hscourts", "west": "hsapron", "court": "hscourtyard", "gallery": "hsreturns"}
LABELS = {"east": "华山 12、13 栋 · 东门与前场", "west": "华山 12、13 栋 · 西院与湖侧台阶",
          "court": "华山 11、12 栋 · 下院与上平台", "gallery": "华山 12、13 栋 · 西端外廊"}


def pretty(obj):
    return (json.dumps(obj, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode()


def fields_for(points, colors):
    points = np.asarray(points, dtype="<f4")
    a, b, c = points.astype(float).transpose(1, 0, 2)
    n = np.cross(b - a, c - a)
    length = np.linalg.norm(n, axis=1)
    if (length < 1e-10).any():
        invalid = np.flatnonzero(length < 1e-10)
        raise ValueError(f"{len(invalid)} degenerate triangles after float32 storage: "
                         + repr(points[invalid[:2]].tolist()))
    normal = np.zeros((len(n), 4), "i1")
    normal[:, :3] = np.rint(127 * n / length[:, None]).astype("i1")
    s = np.asarray(colors, dtype=float) / 255
    linear = np.where(s <= .04045, s / 12.92, ((s + .055) / 1.055) ** 2.4)
    rgba = np.full((len(n), 4), 255, "u1")
    rgba[:, :3] = np.rint(255 * linear).astype("u1")
    fields = {"POSITION": points.reshape(-1, 3), "NORMAL": normal.repeat(3, axis=0),
              "COLOR_0": rgba.repeat(3, axis=0)}
    # Share only exact position, normal and paint tuples. Never weld a hard edge.
    data = np.column_stack([v.view("u1") for v in fields.values()])
    _, ids, ix = np.unique(data.view("V20").ravel(), return_index=True, return_inverse=True)
    return {k: v[ids] for k, v in fields.items()}, ix.reshape(-1, 3)


def generated(scene, tag, key, slot, signature):
    # The source lower court stores the roof under "shelters" and the
    # parked two-wheelers under "ten". Keep that split and the same source.
    split = getattr(scene, "canopy_start", len(scene.triangles))
    lo, hi = (0, split) if key == HOST[tag] else (split, len(scene.triangles))
    if not (0 <= lo < hi <= len(scene.triangles)):
        raise ValueError("Empty or invalid shelter group")
    for j in range(lo, hi, 21000):
        name = f"{key}-hs1113-{tag}-{(j-lo) // 21000}"
        end = min(j+21000, hi)
        fields, indices = fields_for(scene.triangles[j:end], scene.colors[j:end])
        obj = {"id": "huashan-" + name[2:], "name": LABELS[tag], "role": "building",
               "source": f"engine/scripts/inspection/hs1113/{tag}.py", "sha256": signature}
        yield name, fields, indices, obj, "shell", slot


def west_finishes(scene, src, signature, receipt):
    """Package the local tile, brick and foliage patterns only in the west GLB."""
    for label, (png, triangles) in scene.west_finishes.items():
        if label not in ("pavers", "ceramic", "groundcover") or not png.startswith(b"\x89PNG"):
            raise ValueError("Unexpected west courtyard material")
        view = len(src.doc["bufferViews"])
        src.doc["bufferViews"].append(dict(buffer=0, byteOffset=len(src.buf), byteLength=len(png)))
        src.buf += png
        image = len(src.doc.setdefault("images", []))
        src.doc["images"].append(dict(bufferView=view, mimeType="image/png"))
        sampler = len(src.doc.setdefault("samplers", []))
        src.doc["samplers"].append(dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497))
        texture = len(src.doc.setdefault("textures", []))
        src.doc["textures"].append(dict(source=image, sampler=sampler))
        slot = len(src.doc["materials"])
        src.doc["materials"].append({
            "name": "Huashan / west " + label, "doubleSided": True,
            "pbrMetallicRoughness": dict(metallicFactor=0, roughnessFactor=1,
                                          baseColorTexture=dict(index=texture))})
        points, uv, rgb = zip(*triangles)
        p = np.asarray(points, dtype="<f4")
        coords = np.asarray(uv, dtype="<f4").reshape(-1, 2)
        if p.shape != (len(p), 3, 3) or len(coords) != p.size//3 or not np.isfinite(coords).all():
            raise ValueError("Invalid local projection")
        fields, tri = fields_for(p, rgb)
        # Preserve both UV seams and hard edges. The board under a rounded
        # seat keeps a different chart to its tiled top.
        vertices = tri.ravel()
        labels = np.column_stack((vertices, coords.view("<u4")))
        _, first, ix = np.unique(labels, axis=0, return_index=True, return_inverse=True)
        fields = {k: v[vertices[first]] for k, v in fields.items()}
        fields["TEXCOORD_0"] = coords[first]
        name = "hsapron-hs1113-west-" + label
        obj = dict(id="huashan-" + name[2:], name=LABELS["west"], role="building",
                   source="engine/scripts/inspection/hs1113/west.py", sha256=signature)
        receipt.setdefault("textured", {})[name] = len(p)
        yield name, fields, ix.reshape(-1, 3), obj, "shell", slot


def remap_uv(fields, indices, fn):
    """Split only the UV boundary. Face order and all XYZ/normal samples are invariant."""
    p = fields["POSITION"][indices].astype(float)
    select, uv = fn(p, fields["TEXCOORD_0"][indices].astype(float))
    if select.shape != (len(indices),) or select.dtype != bool or not select.any():
        raise ValueError("Invalid local texture selection")
    if uv.shape != (int(select.sum()), 3, 2) or not np.isfinite(uv).all():
        raise ValueError("Invalid local UVs")
    # Combine the original vertex ordinal and the complete new UV into the
    # new index. Even a hard-edge seam on a coincident point is preserved.
    old = indices[select].ravel()
    xy = uv.reshape(-1, 2).astype("<f4")
    sig = np.column_stack((old, xy.view("<u4")))
    _, first, inverse = np.unique(sig, axis=0, return_index=True, return_inverse=True)
    result = {k: np.vstack((v, xy[first] if k == "TEXCOORD_0" else v[old[first]]))
              for k, v in fields.items()}
    buf = indices.astype("u4")
    buf[select] = len(fields["POSITION"]) + inverse.reshape(-1, 3)
    return result, buf, int(select.sum())


def repack(scenes, cuts, owner, hs, out, receipt, pins):
    index = read(ENGINE / INDEX)
    expected = set(cuts) | {HOST[k] for k, s in scenes.items() if s.triangles}
    changed, remap, textured = {}, {}, {}
    for tag, scene in scenes.items():
        if hasattr(scene, "canopy_start"):
            if tag != "court":
                raise ValueError("Only the lower court can extend its canopy parking")
            expected.add("hscanopy")
        for key, batch in scene.textured.items():
            if key in textured or not batch:
                raise ValueError("Duplicate or empty texture patch " + key[1])
            textured[key] = (tag, batch)
            expected.add(key[0])
        for key, fn in scene.projections.items():
            if key in remap:
                raise ValueError("Two projections on the same node " + key[1])
            remap[key] = (tag, fn)
            expected.add(key[0])
    for item in index["sites"]:
        key = item["asset"]
        if key not in expected:
            continue
        model = Path("public/models") / (key + ".glb.gz")
        archive = AUTHOR / (item["id"] + ".json.gz")
        old = (ENGINE / model).read_bytes()
        original = (ENGINE / archive).read_bytes()
        if (digest(old) != hs["models"][key] or hs["models"][key] != item["glbSHA256"]
                or digest(original) != item["digest"]):
            raise ValueError(f"Stale native asset or source page {key}")
        src = Source(gzip.decompress(old))
        page = json.loads(gzip.decompress(original))
        if page["glbSHA256"] != digest(old):
            raise ValueError("Mismatched source page " + key)
        objects = {obj["id"]: obj for obj in page["objects"]}
        draws, pending = [], dict(cuts.get(key, {}))
        for node, fields, indices, slot in src.draws:
            span, = node["extras"]["sourceSpans"]
            obj = objects[span[2]]
            name = node["name"]
            if name in pending:
                omit = pending.pop(name)
                if "-road_mesh-" in name:
                    raise ValueError(f"{name}: road strips require a fresh ground projection")
                mask = np.ones(len(indices), dtype=bool)
                mask[sorted(omit)] = False
                indices = indices[mask]
                if not len(indices):
                    continue
                obj = dict(obj, edit="engine/scripts/inspection/hs1113/" + owner[name] + ".py")
                # The draw remains attributable to its original generator. Do not
                # advertise the old contiguous source ranges for its clipped copy.
                obj.pop("ranges", None)
            if (key, name) in remap:
                tag, fn = remap.pop((key, name))
                fields, indices, count = remap_uv(fields, indices, fn)
                receipt.setdefault("projected", {})[name] = count
                obj = dict(obj, edit="engine/scripts/inspection/hs1113/" + tag + ".py")
            if (key, name) in textured:
                tag, batch = textured.pop((key, name))
                xyz, uv = zip(*batch)
                p = np.asarray(xyz, dtype="<f4")
                normal = np.cross(p[:, 1]-p[:, 0], p[:, 2]-p[:, 0])
                length = np.linalg.norm(normal, axis=1)
                if (length < 1e-9).any() or "TEXCOORD_0" not in fields:
                    raise ValueError("Invalid textured replacement " + name)
                normals = np.zeros((len(p), 4), dtype="i1")
                normals[:, :3] = np.rint(127*normal/length[:, None]).astype("i1")
                first = len(fields["POSITION"])
                patch = {"POSITION": p.reshape(-1, 3), "NORMAL": normals.repeat(3, axis=0),
                         "TEXCOORD_0": np.asarray(uv, dtype="<f4").reshape(-1, 2),
                         "COLOR_0": np.full((3*len(p), 4), 255, dtype="u1")}
                fields = {k: np.vstack((v, patch[k])) for k, v in fields.items()}
                indices = np.vstack((indices, first + np.arange(3*len(p)).reshape(-1, 3)))
                obj = dict(obj, edit="engine/scripts/inspection/hs1113/" + tag + ".py")
                obj.pop("ranges", None)
                receipt.setdefault("textured", {})[name] = len(p)
            draws.append((name, fields, indices, obj, node["extras"]["siteZone"], slot))
        if pending:
            raise ValueError("Unknown model draw " + str(list(pending)))
        for tag, scene in scenes.items():
            parking = key == "hscanopy" and tag == "court" and hasattr(scene, "canopy_start")
            if not (parking or key == HOST[tag]) or not scene.triangles:
                continue
            if key == "hsreturns" and tag == "gallery":
                if [m["name"] for m in src.doc["materials"]] != [
                        "Huashan / red facing brick", "Huashan / turf"]:
                    raise ValueError("Unexpected material set on the west wing")
                src.doc["materials"].append({"name": "Huashan", "doubleSided": True,
                                             "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 1}})
            slot = next(i for i, m in enumerate(src.doc["materials"]) if m["name"] == "Huashan")
            draws.extend(generated(scene, tag, key, slot, pins[f"{tag}.py"]))
            if tag == "west" and key == HOST["west"] and hasattr(scene, "west_finishes"):
                draws.extend(west_finishes(scene, src, pins["west.py"], receipt))
        # pack_model writes this same notice. Do not append it twice per bake.
        credit = " | Huashan lower courts / 349aa44"
        src.doc["asset"]["copyright"] = src.doc["asset"]["copyright"].removesuffix(credit)
        blob, objects, bounds, materials = pack_model(src, draws)
        if len(blob) >= 1_350_000:
            raise ValueError(f"{key} archive {len(blob)} bytes exceeds its regional draw budget")
        signed = {"source": item["source"] + " · 华山 11–13 栋实景校正",
                  "sha256": digest(compact({"previous": item["sha256"], "inputs": pins})),
                  "glbSHA256": digest(blob)}
        page.update(signed, objects=objects, materials=materials)
        out[archive] = pinned(gzip.compress(compact(page), compresslevel=8, mtime=0), HS48_OS)
        out[model] = blob
        n = sum(obj["triangles"] for obj in objects)
        receipt["assets"][key] = {"before": item["triangles"], "after": n, "bytes": len(blob),
                                   "source": digest(old), "sha256": signed["glbSHA256"]}
        item.update(signed, digest=digest(out[archive]), bytes=len(out[archive]), triangles=n, bounds=bounds)
        changed[key] = (digest(old), signed["glbSHA256"])
        hs["models"][key] = digest(blob)
        for row in hs["placements"]:
            if row["asset"] == key:
                row["sha256"] = digest(blob)
        a, b, c, d = hs["regions"][key]
        hs["regions"][key] = [min(a, math.floor(bounds[0][0])), min(b, math.floor(bounds[0][2])),
                               max(c, math.ceil(bounds[1][0])), max(d, math.ceil(bounds[1][2]))]
    if remap or textured:
        raise ValueError("Unknown texture targets " + str(list(remap) + list(textured)))
    if set(changed) != expected:
        raise ValueError("Missing source group " + repr(expected - set(changed)))
    if changed:
        out[INDEX] = pretty(index)
    return changed


def masks(changed, out, stage, fit_change):
    """Reselect face-addressed surface finishes using the original compiler."""
    deck = read(ENGINE / DECK)
    if set(deck) & set(changed):
        from commons import MINERAL, SURFACES, build as build_decks
        required = [PACK, Path("content/authoring/districts/index.json")]
        models = read(ENGINE / PACK)["models"]
        required += [Path("public") / models[k] for k in deck]
        for p in required:
            dest = stage / p
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(out[p] if p in out else (ENGINE / p).read_bytes())
        # The lower western pad retires all three mineral faces while leaving
        # the planted bank and every road finish intact. Re-select the bank
        # without requiring the former platform to be painted a second time.
        bank = "hsyard-west-bank"
        prior = SURFACES[bank]
        if "hsyard" in changed:
            path = Path("public") / models["hsyard"]
            part, = [draw for draw in Source(gzip.decompress(out[path])).draws if draw[0]["name"] == bank]
            _, fields, ix, _ = part
            ink = fields["COLOR_0"][ix, :3]
            if not np.any(np.all(ink == list(bytes.fromhex("867f6f")), axis=(1, 2))):
                SURFACES[bank] = (prior[0], {k: v for k, v in prior[1].items() if k != MINERAL})
        try:
            with redirect_stdout(io.StringIO()):
                fresh = build_decks(stage)
        finally:
            SURFACES[bank] = prior
        if fresh.keys() != deck.keys() or any(fresh[k] != deck[k] for k in deck if k not in changed):
            raise ValueError("Unrelated surface mask changes")
        out[DECK] = compact(fresh) + b"\n"
    roots = read(ENGINE / ROOTS)
    # The root masks consume only -road_mesh- blocks. Reuse follows the
    # explicit no-road-cut guard above and a comparison of the ink geometry.
    for group in roots["groups"]:
        key = group["asset"]
        if key not in changed:
            continue
        old, new = changed[key]
        if group["sha256"] != old:
            raise ValueError("Unrelated root changes for " + key)
        path = Path("public/models") / (key + ".glb.gz")
        def strips(blob):
            for node, fields, faces, _ in Source(gzip.decompress(blob)).draws:
                if "-road_mesh-" in node["name"]:
                    yield node["name"], digest(fields["POSITION"][faces].tobytes()), digest(fields["COLOR_0"][faces].tobytes())
        if list(strips((ENGINE / path).read_bytes())) != list(strips(out[path])):
            raise ValueError("Rebuild changed path roots for " + key)
        group["sha256"] = new
    if fit_change:
        if roots["fit"] != fit_change[0]:
            raise ValueError("Stale root fit")
        roots["fit"] = fit_change[1]
    if roots != read(ENGINE / ROOTS):
        out[ROOTS] = compact(roots) + b"\n"

    before = data = (ENGINE / STEMS).read_bytes()
    for profile in json.loads(data)["forest"]:
        key = profile["asset"]
        if key not in changed:
            continue
        old, new = changed[key]
        if profile["sha256"] != old or data.count(old.encode()) != 1:
            raise ValueError("Unexpected tree source")
        for trunk in profile["trunks"]:
            from survey import BOX
            x, z = trunk["x"], trunk["z"]
            if BOX[0] <= x <= BOX[2] and BOX[1] <= z <= BOX[3]:
                raise ValueError("Check changed tree host " + key)
        data = data.replace(old.encode(), new.encode())
    if before != data:
        out[STEMS] = data
