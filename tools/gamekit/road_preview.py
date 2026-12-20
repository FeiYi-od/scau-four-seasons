# SPDX-License-Identifier: MIT
"""Install Huashan roads in a fresh, local gamekit build. No changes to the engine."""
from __future__ import annotations

import gzip
import json
from pathlib import Path
import struct
import tempfile

from runtime import DIRECTORY, ROOT, Release, regular, sha


def _json(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def _filename(ref):
    return ref["path"].removesuffix(".gz") + "." + ref["sha256"][:12] + ".gz"


def _read(site, ref):
    name = _filename(ref)
    data = regular(site.root, name).read_bytes()
    integrity = {"bytes": len(data), "sha256": sha(data)}
    if site.manifest["files"].get(name) != integrity or ref != dict(integrity, path=ref["path"]):
        raise ValueError(f"底图资源校验失败 {name}")
    raw = gzip.decompress(data)
    size = int.from_bytes(raw[:4], "little")
    head = json.loads(raw[4:4+size])
    if head.get("schema") != 1 or not 0 < size <= 8_000_000:
        raise ValueError(f"底图资源结构不兼容 {name}")
    return head, raw[4+size:]


def _navigation(site):
    head, body = _read(site, site.world["atlas"]["navigation"])
    if (site.script != "engine.c4c943616944.js"
            or (head["x"], head["z"], head["cols"], head["rows"]) != (-1600, -1152, 3201, 1985)
            or len(body) != 3201 * 1985 + 3200 * 1984 // 32):
        raise ValueError("运行版路网结构已变化，请先核对底图")
    return head, body


def read_navigation(staged: Path):
    """Return navigation metadata and the full cost + portal byte array."""
    return _navigation(Release(staged))


def _add_model(world, glb, triangles):
    if len(glb) < 20:
        raise ValueError("路面模型无效")
    magic, version, size, length, kind = struct.unpack_from("<4sIII4s", glb)
    if magic != b"glTF" or version != 2 or size != len(glb) or kind != b"JSON" or 20+length > size:
        raise ValueError("路面模型需要 GLB 2.0")
    doc = json.loads(glb[20:20+length])
    if (len(doc["nodes"]) != 1 or len(doc["meshes"]) != 1 or doc["nodes"][0].get("mesh") != 0
            or triangles <= 0 or any("uri" in item for item in doc["buffers"] + doc.get("images", []))):
        raise ValueError("路面需为内嵌资源的单节点单网格模型，且三角面数大于零")
    entity, pack = "district.hsroads", "campus.hsroads"
    if "hsreal" in world["models"] or entity in world["index"] or pack in world["packs"]:
        raise ValueError("华山路面 ID 已占用")
    data = gzip.compress(glb, mtime=0)
    ref = dict(path="models/hsreal.glb.gz", bytes=len(data), sha256=sha(data),
               rawBytes=len(glb), nodes=1, triangles=triangles, instances=1)
    world["models"]["hsreal"] = ref
    world["packs"].append(pack)
    source = dict(pack=pack, file="tools/gamekit/road_preview.py")
    world["index"][entity] = dict(source, pointer=f'/entities/{len(world["entities"])}')
    world["index"]["asset.hsreal"] = dict(source, pointer="/models/hsreal")
    world["refs"]["asset.hsreal"] = [entity]
    world["entities"].append(dict(id=entity, name="华山 · 路网、校舍与运动区", p=[0, 0, 0],
                                  view=dict(kind="model", asset="hsreal")))
    return _filename(ref), data


def install(staged: Path, roads, cost, glb, triangles, *, refine, grid, buildings, obstacles,
            road_cover, poles, trees, steps=(), walls=(), colleges=()):
    """Update only a disposable build.py output. Return its new map path."""
    root = staged.resolve()
    if (staged.is_symlink() or (root / ".git").exists() or root.is_relative_to(ROOT / "game")
            or root.is_relative_to(ROOT / ".wushan-parts" / "gamekit")):
        raise ValueError("请使用独立的新预览目录")
    site = Release(root)
    world = dict(site.world)
    atlas = world["atlas"]
    nav = atlas["navigation"]
    head, original = _navigation(site)
    if nav["sha256"] != "441e57f8a521f6a44afda3dc20abb01d2b907187860160fda6e2e6260d9fedb7":
        raise ValueError("需要锁定版的全新路网副本")
    if (len(cost) != len(original) or not 0 < len(roads) <= 10000
            or len({r[0] for r in roads}) != len(roads)
            or any(len(r) != 5 or r[2] <= 0 or not 2 <= len(r[4]) <= 8000
                   or any(len(p) != 2 for p in r[4]) for r in roads)):
        raise ValueError("道路或寻路网格结构不符")
    manifest = site.manifest
    campus = manifest["maps"]["campus"]
    surface = campus["surface"]
    files = manifest["files"]
    pending = {}

    def encode(ref, old, header, body):
        if old != _filename(ref):
            raise ValueError(f"底图清单不一致 {old}")
        meta = _json(header).encode()
        data = gzip.compress(struct.pack("<I", len(meta)) + meta + body, mtime=0)
        ref.update(bytes=len(data), sha256=sha(data))
        name = _filename(ref)
        pending[name] = data
        del files[old]
        site.html = site.html.replace('href="./'+old+'"', 'href="./'+name+'"')
        return name

    # The engine links roadbed to navigation, then placement surveys to roadbed.
    # Preserve support triangles and the original grade unless refine is provided.
    previous = nav["sha256"]
    head["roads"] = roads
    surface["navigation"] = encode(nav, surface["navigation"], head, bytes(cost))
    layers = atlas["layers"]
    names = surface["layers"]
    by_path = {layer["path"]: i for i, layer in enumerate(layers)}
    i = by_path["campus/roadbed.bin.gz"]
    bed = layers[i]
    header, body = _read(site, bed)
    if header["roadbed"]["navigation"] != previous:
        raise ValueError("路基与原始导航不匹配")
    previous = bed["sha256"]
    header["roadbed"]["navigation"] = nav["sha256"]
    header["roadbed"]["grid"] = grid
    from huashan_pages import make_layer
    name, pending_data = _add_model(world, glb, triangles)
    campus["paths"]["hsreal"] = name
    pending[name] = pending_data
    cut = make_layer(site, buildings, "hsreal", sha(pending_data), road_cover=road_cover,
                     roadbed=header["roadbed"], trees=trees, steps=steps)
    if refine is not None:
        # Half-metre samples are offsets in cm. Original 2 m vertices stay fixed.
        last = -1
        if not 0 < len(refine) <= 50000:
            raise ValueError("路基细分采样数量不符")
        for key, offset in refine:
            if (type(key) is not int or type(offset) is not int or not last < key < 6401*3969
                    or not 0 < abs(offset) <= 250 or (key % 6401 % 4 == key // 6401 % 4 == 0)):
                raise ValueError(f"路基细分采样无效 {key}")
            last = key
        header["roadbed"]["refine"] = refine
    names[i] = encode(bed, names[i], header, body)
    for layer in ("districts", "central", "taishan"):
        i = by_path[f"campus/{layer}.bin.gz"]
        header, body = _read(site, layers[i])
        for placement in header["placements"]:
            if "survey" in placement:
                survey = placement["survey"]
                if survey["road"] != previous:
                    raise ValueError(f"分区与原始路基不匹配 {layer}")
                survey["road"] = bed["sha256"]
        names[i] = encode(layers[i], names[i], header, body)
    ref = dict(path="campus/hsreal.bin.gz", sha256=sha(cut), bytes=len(cut))
    layers.append(ref)
    names.append(_filename(ref))
    pending[_filename(ref)] = cut
    # Retain the inventory name and ID. Let the game map find the same
    # college by its filmed and current names as well as its historic name.
    if 614119153 in buildings:
        chemistry = next(e for e in world["entities"] if e["id"] == "campus.plot.614119153")
        labels = chemistry["plot"].setdefault("aliases", [])
        labels.extend(dict(name=name, kind="label", source="game/roads/huashan-colleges.md")
                      for name in ("农林化学馆", "电子工程学院", "人工智能学院", "人工智能与低空技术学院")
                      if not any(a["name"] == name for a in labels))
    objects = (("barrier", "华山运动区围界", "huashan_sport", obstacles),
               ("wall", "华山挡墙与庭院边界", "huashan_dorms", walls),
               ("college", "二、三号楼墙体和石栏", "huashan_colleges", colleges),
               ("lamp", "华山校道路灯", "road_mesh", poles))
    entries = ((f"hsreal.{kind}.{j}", label, source, item)
               for kind, label, source, items in objects for j, item in enumerate(items))
    for key, label, source, ((x, y, z), (w, d, h), angle) in entries:
        if key in world["index"] or min(w, d, h) <= 0:
            raise ValueError(f"无效场地碰撞 {key}")
        world["index"][key] = dict(pack="campus.hsroads", file=f"tools/gamekit/{source}.py",
                                   pointer=f'/entities/{len(world["entities"])}')
        world["entities"].append(dict(id=key, name=label, p=[x,z,-y], yaw=angle,
                                      body=dict(mode="fixed", shape="box", size=[w,h,d], friction=.72)))
    return finish(site, world, pending, "hsroads")


def finish(site, world, pending, prefix):
    """Commit changed, content-addressed files to a disposable staged build."""
    root, manifest = site.root, site.manifest
    files = manifest["files"]
    for name, data in pending.items():
        files[name] = dict(bytes=len(data), sha256=sha(data))

    # Use the same save isolation and manifest assembly as a normal pack build.
    world.pop("upgrades", None)
    world["version"] = sha(_json(world).encode())
    world["compatibility"] = sha((prefix + "/save/" + world["version"]).encode())
    encoded = _json(manifest).replace("<", "\\u003c")
    site.html = DIRECTORY.sub(lambda m: m[1]+encoded+m[3], site.html)
    path, pending_map, html = site.assemble(world)
    pending[path] = pending_map
    # Content-addressed files first. Swap the sole live entry point last.
    for name, data in pending.items():
        target = root / name
        if target.resolve() != target or not target.is_relative_to(root):
            raise ValueError(f"预览资源路径无效 {name}")
        if not target.exists():
            with target.open("xb") as stream:
                stream.write(data)
        if regular(root, name).read_bytes() != data:
            raise ValueError(f"预览资源写入失败 {name}")
    with tempfile.TemporaryDirectory(dir=root) as folder:
        entry = Path(folder) / "play.html"
        entry.write_bytes(html)
        entry.replace(root / "play.html")
    return path
