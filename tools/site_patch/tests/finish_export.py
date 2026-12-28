# SPDX-License-Identifier: GPL-3.0-only
"""Append material assets, export a single multi-finish object, verify the actual GLB."""
import argparse
import json
from pathlib import Path
import struct
import sys

import bpy
import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from finishes import CAT, KIT, catalogue
from record import require, sha


def verify(path, rows):
    data = path.read_bytes()
    magic, version, total, count, kind = struct.unpack_from("<4sIII4s", data)
    require((magic, version, total, kind) == (b"glTF", 2, len(data), b"JSON"), "GLB 文件头不符")
    doc = json.loads(data[20:20+count])
    require(not doc.get("images") and not doc.get("textures"), "缩略图进入了 GLB")
    node, = doc["nodes"]
    require(node["name"] == "WushanFinishes" and not {"translation", "rotation", "scale", "matrix"} & node.keys(),
            "独立件的坐标系发生变化")
    parts = doc["meshes"][node["mesh"]]["primitives"]
    require(len(parts) == len(rows) == len(doc["materials"]), "混合材质面被合并或漏导")
    keys = list(rows)
    seen = set()
    for part in parts:
        mat = doc["materials"][part["material"]]
        key = mat["extras"]["wushanFinish"]
        require(key not in seen and key in rows, "重复或错误的地面标识")
        seen.add(key)
        rgb = mat["pbrMetallicRoughness"]["baseColorFactor"]
        np.testing.assert_allclose(rgb, [*rows[key]["baseColorLinear"], 1.], atol=1e-6, rtol=0)
        tone = rows[key]["tone"]
        if tone:
            encoded = [12.92*v if v <= .0031308 else 1.055*v**(1/2.4) - .055 for v in rgb[:3]]
            require(bytes(round(255*v) for v in encoded).hex() == tone.lower(), "显示色与图册不符")
        else:
            require(rgb[:3] == [0.5]*3, "无指定色的地坪须使用中性预览")
        # Blender X east / Y north / Z up maps to glTF X east / Y up / Z south.
        pos = doc["accessors"][part["attributes"]["POSITION"]]
        i = keys.index(key)
        np.testing.assert_allclose([pos["min"], pos["max"]],
                                   [[i*.5, i*.01, -2], [(i+1)*.5, i*.01, -1]], atol=1e-6)
        require(doc["accessors"][part["indices"]]["count"] == 6, "每块应为两个三角形")
    print("GLB 导出核对完成", sorted(seen), len(data), sha(path))


def exercise(folder, kit, out):
    require(not out.exists() and out.suffix == ".glb", "请指定新 GLB")
    meta = json.loads((folder / "metadata.json").read_bytes())
    rows = catalogue(kit.read_bytes())
    library = folder / meta["library"]
    require(sha(kit) == meta["kitSHA256"] and list(rows.values()) == meta["materials"] and
            sha(library) == meta["sha256"], "图册、回执或材质库过期")
    source = bpy.data.objects["Cube"]
    unchanged = (source.data, tuple(source.data.materials), source.matrix_world.copy())
    with bpy.data.libraries.load(str(library), link=False) as (src, _):
        require(not src.objects and not src.meshes and not src.images and not src.scenes, "混入场景资源")
    with bpy.data.libraries.load(str(library), link=False, assets_only=True) as (src, dst):
        require(len(src.materials) == len(rows), "资产库内的材质数量异常")
        dst.materials = [r["material"] for r in rows.values()]
    mesh = bpy.data.meshes.new("FinishPanels")
    points = [(x, y, .01*i) for i in range(len(rows))
              for x, y in [(i*.5, 1), ((i+1)*.5, 1), ((i+1)*.5, 2), (i*.5, 2)]]
    mesh.from_pydata(points, [], [tuple(range(k, k+4)) for k in range(0, len(points), 4)])
    for i, (key, mat) in enumerate(zip(rows, dst.materials, strict=True)):
        require(mat and mat.get("wushanFinish") == key and mat.asset_data.catalog_id == CAT, "原材质标识已丢失")
        preview = mat.preview_ensure()
        require(tuple(preview.image_size) == (128, 128), "缺少资产缩略图")
        if rows[key]["channel"] and meta["previewSitefitSHA256"]:
            require(np.ptp(preview.image_pixels_float[::4]) > 0, "纹理参考异常")
        mesh.materials.append(mat)
        mesh.polygons[i].material_index = i
    obj = bpy.data.objects.new("WushanFinishes", mesh)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", export_yup=True,
                              export_materials="EXPORT", export_extras=True, use_selection=True)
    require(unchanged == (source.data, tuple(source.data.materials), source.matrix_world) and
            sha(library) == meta["sha256"], "原件被修改")
    verify(out, rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--library", type=Path, required=True)
    parser.add_argument("--kit", type=Path, default=KIT)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    exercise(args.library.resolve(), args.kit.resolve(strict=True), args.out.resolve())
