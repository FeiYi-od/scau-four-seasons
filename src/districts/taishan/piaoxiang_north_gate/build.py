# SPDX-License-Identifier: GPL-3.0-only
"""泰山 · 北大门管控口装配入口（兼容独立空场景与底本上下文双模式）。

对外暴露 `install_geometry(parent=None, ...)`，支持包内相对导入与顶层隔离导入。
默认保守不隐藏北侧 14 栋候选灰楼，且对走廊内 3 根冲突旧路灯添加非破坏 `MASK` 修改器。
保存 `.blend` 前自动将外部文件贴图打包进工程，避免跨机丢图。

CLI:
  独立空场景:
    blender --factory-startup --disable-autoexec -b --python-exit-code 1 -P build.py -- \\
      <out_dir> [--overwrite] [--procedural-foliage] [--r74-blend <path>] [--verify-out <json>]
  上下文副本:
    blender --factory-startup --disable-autoexec -b --python-exit-code 1 -P build.py -- \\
      --context <base.blend> --out <out.blend> [--overwrite] [--r74-blend <path>] \\
      [--procedural-foliage] [--hide-north-placeholders] [--no-mask-old-lamps] [--verify-out <json>]
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
from typing import Any, Dict, List, Optional, Sequence, Tuple

import bmesh
import bpy
from mathutils import Vector

_HERE = Path(__file__).resolve().parent


def _load_sibling(name: str):
    if __package__:
        return __import__(f"{__package__}.{name}", fromlist=[name])
    if str(_HERE) not in sys.path:
        sys.path.insert(0, str(_HERE))
    try:
        return __import__(name)
    except ImportError:
        mod_path = _HERE / f"{name}.py"
        spec = importlib.util.spec_from_file_location(f"_png_local_{name}", mod_path)
        if spec is None or spec.loader is None:
            raise ImportError(f"无法加载同目录模块: {mod_path}")
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return mod


C = _load_sibling("config")
T = _load_sibling("textures")
EAST_GATE = _load_sibling("east_gate")
WEST_CANOPY = _load_sibling("west_canopy")
SOUTH_LANE = _load_sibling("south_lane")
FOLIAGE = _load_sibling("foliage")

__all__ = ["install_geometry", "apply_conflict_lamp_mask", "main"]

TERRAIN_OBJ_NAME = "五山地貌 · DSM 滤波与场坪修正"
ROAD_OBJ_NAME = "校园车行道"
REF_GROUND_OBJ_NAME = "NG_Standalone_RefGround"
LAMP_VG_NAME = "NG_Hide_Conflict_Lamps"
LAMP_MASK_MOD_NAME = "NG_Mask_Conflict_Lamps"
STANDALONE_BLEND_NAME = "taishan-piaoxiang-north-gate.blend"
CAMERA_COLLECTION_NAME = C.CAMERA_COLLECTION_NAME


def _is_inside_package(path: Path) -> bool:
    try:
        resolved = path.resolve()
        pkg = _HERE.resolve()
        return resolved == pkg or pkg in resolved.parents
    except OSError:
        return False


def _is_context_scene() -> bool:
    return (
        bpy.data.objects.get(TERRAIN_OBJ_NAME) is not None
        or bpy.data.objects.get(ROAD_OBJ_NAME) is not None
    )


def _remove_existing_owned_collections() -> None:
    """只回收署名北门的装配树。旧版仅根带签名，新版逐件标记。"""
    def retire(col, legacy):
        def ours(item):
            return item.library is None and item.get("owner_tag", C.OWNER_TAG if legacy else None) == C.OWNER_TAG

        for child in list(col.children):
            if child.users > 1:
                col.children.unlink(child)
            elif ours(child):
                retire(child, legacy)

        for obj in list(col.objects):
            if len(obj.users_collection) > 1 or ours(obj):
                col.objects.unlink(obj)
                if obj.users == 0:
                    bpy.data.objects.remove(obj, do_unlink=False)

        if not col.objects and not col.children:
            bpy.data.collections.remove(col)
        elif col.get("owner_tag") == C.OWNER_TAG:
            # 作者后来在集合里插入了自己的独有对象，保留它与原有层次。
            del col["owner_tag"]

    roots = [col for col in bpy.data.collections if C.is_gate_root(col)]
    for root in roots:
        retire(root, not root.get("ng_members_tagged"))


def _mark_members(root: bpy.types.Collection) -> None:
    for child in root.children_recursive:
        child["owner_tag"] = C.OWNER_TAG
        child["ng_child"] = True
    for obj in root.all_objects:
        obj["owner_tag"] = C.OWNER_TAG
    root["ng_members_tagged"] = True


def _lateral_bilinear_z(layout: Dict[str, Any], s: float, n: float) -> float:
    samples = sorted(layout["profile_samples"], key=lambda r: float(r["s"]))
    s_list = [float(r["s"]) for r in samples]
    lat_rows = [
        sorted((float(k), float(v["z"])) for k, v in r["lateral"].items())
        for r in samples
    ]

    def _interp_1d(xs: Sequence[float], ys: Sequence[float], x: float) -> float:
        if x <= xs[0]:
            return ys[0]
        if x >= xs[-1]:
            return ys[-1]
        for idx in range(len(xs) - 1):
            if xs[idx] <= x <= xs[idx + 1]:
                span = xs[idx + 1] - xs[idx]
                t = (x - xs[idx]) / span if span > 1e-9 else 0.0
                return ys[idx] * (1.0 - t) + ys[idx + 1] * t
        return ys[-1]

    s_clamped = max(s_list[0], min(s_list[-1], s))
    i0, i1, ts = 0, 0, 0.0
    if s_clamped >= s_list[-1]:
        i0 = i1 = len(s_list) - 1
    elif s_clamped > s_list[0]:
        for idx in range(len(s_list) - 1):
            if s_list[idx] <= s_clamped <= s_list[idx + 1]:
                i0, i1 = idx, idx + 1
                ts = (s_clamped - s_list[i0]) / max(s_list[i1] - s_list[i0], 1e-9)
                break

    z0 = _interp_1d([p[0] for p in lat_rows[i0]], [p[1] for p in lat_rows[i0]], n)
    z1 = _interp_1d([p[0] for p in lat_rows[i1]], [p[1] for p in lat_rows[i1]], n)
    base_z = z0 * (1.0 - ts) + z1 * ts

    if s < s_list[0]:
        base_z -= min(28.0, s_list[0] - s) * 0.045
    if s > s_list[-1]:
        # 68 m 以南延用末 4 m 平均纵坡平滑外推，避免远端陡落。
        tail_dz = lat_rows[-1][4][1] - lat_rows[-2][4][1]
        tail_ds = max(s_list[-1] - s_list[-2], 1e-6)
        base_z += min(32.0, s - s_list[-1]) * (tail_dz / tail_ds)
    if n > 15.0 and s < 50.0:
        slope_w = max(0.0, min(1.0, (50.0 - s) / 30.0))
        base_z -= min(22.0, n - 15.0) * 0.025 * slope_w
    return base_z


def _get_or_create_ref_ground_material() -> bpy.types.Material:
    name = "M_NG_Standalone_RefGround"
    existing = bpy.data.materials.get(name)
    if existing is not None:
        return existing

    mat = bpy.data.materials.new(name=name)
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_out.location = (520, 0)
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.location = (220, 0)
    n_bsdf.inputs["Roughness"].default_value = 0.94
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = 0.20

    n_geom = nodes.new("ShaderNodeNewGeometry")
    n_geom.location = (-560, 0)
    n_noise = nodes.new("ShaderNodeTexNoise")
    n_noise.location = (-320, 0)
    n_noise.inputs["Scale"].default_value = 0.35
    n_noise.inputs["Detail"].default_value = 5.0
    n_noise.inputs["Roughness"].default_value = 0.65

    n_mix = nodes.new("ShaderNodeMix")
    n_mix.data_type = "RGBA"
    n_mix.location = (-40, 80)
    n_mix.inputs["A"].default_value = (0.125, 0.122, 0.108, 1.0)
    n_mix.inputs["B"].default_value = (0.175, 0.168, 0.150, 1.0)

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.location = (-40, -160)
    n_bump.inputs["Strength"].default_value = 0.12
    n_bump.inputs["Distance"].default_value = 0.02

    links.new(n_geom.outputs["Position"], n_noise.inputs["Vector"])
    links.new(n_noise.outputs["Fac"], n_mix.inputs["Factor"])
    links.new(n_mix.outputs["Result"], n_bsdf.inputs["Base Color"])
    links.new(n_noise.outputs["Fac"], n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])
    return mat


def _build_standalone_ref_ground(
    root_col: bpy.types.Collection,
    layout: Dict[str, Any],
) -> bpy.types.Object:
    """独立空场景轻量参考地面（略低于场坪与铺装基准，避免悬空且不穿插）。"""
    s_vals = [round(-44.0 + 2.5 * i, 2) for i in range(58)]  # -44 .. 98.5 m
    n_vals = [round(-28.0 + 2.5 * j, 2) for j in range(30)]  # -28 .. 44.5 m

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    grid: List[List[bmesh.types.BMVert]] = []
    for s in s_vals:
        row_v: List[bmesh.types.BMVert] = []
        for n in n_vals:
            x, y = C.sn_to_xy(s, n)
            gz = _lateral_bilinear_z(layout, s, n)
            # 在主铺装走廊内适当压低 0.12 m，避免与 B01/B05/B06 产生共面闪烁。
            in_corridor = (-19.2 <= s <= 69.0 and -6.0 <= n <= 12.6)
            dz = -0.12 if in_corridor else -0.04
            row_v.append(bm.verts.new(Vector((x, y, gz + dz))))
        grid.append(row_v)

    for i in range(len(s_vals) - 1):
        for j in range(len(n_vals) - 1):
            f = bm.faces.new((
                grid[i][j],
                grid[i + 1][j],
                grid[i + 1][j + 1],
                grid[i][j + 1],
            ))
            f.smooth = True
            for loop in f.loops:
                co = loop.vert.co
                loop[uv_layer].uv = (co.x * 0.1, co.y * 0.1)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        if f.normal.z < 0.0:
            f.normal_flip()

    mesh = bpy.data.meshes.new(REF_GROUND_OBJ_NAME)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(_get_or_create_ref_ground_material())
    mesh.update()

    obj = bpy.data.objects.new(REF_GROUND_OBJ_NAME, mesh)
    obj["asset_id"] = REF_GROUND_OBJ_NAME
    obj["owner_tag"] = C.OWNER_TAG
    root_col.objects.link(obj)
    return obj


def _project_xy_to_sn(x: float, y: float) -> Tuple[float, float]:
    """与走廊直段及弯道一致的迭代投影（远端外点安全落于范围外）。"""
    x0, y0, tx0, ty0, nx0, ny0, _ = C.road_frame(4.0)
    s = 4.0 + (x - x0) * tx0 + (y - y0) * ty0
    n = (x - x0) * nx0 + (y - y0) * ny0
    for _ in range(4):
        s_clamped = max(-20.0, min(110.0, s))
        xs, ys, tx, ty, nx, ny, _ = C.road_frame(s_clamped)
        ds = (x - xs) * tx + (y - ys) * ty
        n = (x - xs) * nx + (y - ys) * ny
        s = s_clamped + ds
        if abs(ds) < 1e-4:
            break
    return float(s), float(n)


def apply_conflict_lamp_mask(*, enable: bool = True) -> Dict[str, Any]:
    """对 `行道路灯` 走廊内连通部件施加/移除非破坏反向顶点组 `MASK` 修改器。"""
    obj = bpy.data.objects.get(C.LAMP_OBJ_NAME)
    if obj is None or obj.type != "MESH":
        return {"present": False, "enabled": False}

    old_mod = obj.modifiers.get(LAMP_MASK_MOD_NAME)
    if old_mod is not None:
        obj.modifiers.remove(old_mod)
    old_vg = obj.vertex_groups.get(LAMP_VG_NAME)
    if old_vg is not None:
        obj.vertex_groups.remove(old_vg)

    if not enable:
        bpy.context.view_layer.update()
        return {"present": True, "enabled": False, "hidden_vertex_count": 0, "hidden_pole_count": 0}

    obj.hide_viewport = False
    obj.hide_render = False

    me = obj.data
    mw = obj.matrix_world
    n_verts = len(me.vertices)

    parent = list(range(n_verts))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for edge in me.edges:
        ra = find(edge.vertices[0])
        rb = find(edge.vertices[1])
        if ra != rb:
            parent[ra] = rb

    comps: Dict[int, List[int]] = {}
    for idx in range(n_verts):
        comps.setdefault(find(idx), []).append(idx)

    s_min, s_max = C.LAMP_MASK_S_RANGE
    n_min, n_max = C.LAMP_MASK_N_RANGE

    hide_indices: List[int] = []
    hidden_poles = 0
    hidden_components = 0
    for comp_verts in comps.values():
        pts = [mw @ me.vertices[i].co for i in comp_verts]
        z_min = min(p.z for p in pts)
        z_max = max(p.z for p in pts)
        bottom_pts = [p for p in pts if p.z <= z_min + 0.50]
        cx = sum(p.x for p in bottom_pts) / len(bottom_pts)
        cy = sum(p.y for p in bottom_pts) / len(bottom_pts)
        s_val, n_val = _project_xy_to_sn(cx, cy)
        if s_min <= s_val <= s_max and n_min <= n_val <= n_max:
            hide_indices.extend(comp_verts)
            hidden_components += 1
            if (z_max - z_min) > 1.5:
                hidden_poles += 1

    vg = obj.vertex_groups.new(name=LAMP_VG_NAME)
    if hide_indices:
        vg.add(hide_indices, 1.0, "REPLACE")

    mod = obj.modifiers.new(name=LAMP_MASK_MOD_NAME, type="MASK")
    mod.mode = "VERTEX_GROUP"
    mod.vertex_group = LAMP_VG_NAME
    mod.invert_vertex_group = True
    mod.show_viewport = True
    mod.show_render = True

    bpy.context.view_layer.update()
    return {
        "present": True,
        "enabled": True,
        "modifier_name": LAMP_MASK_MOD_NAME,
        "vertex_group_name": LAMP_VG_NAME,
        "hidden_component_count": hidden_components,
        "hidden_pole_count": hidden_poles,
        "hidden_vertex_count": len(hide_indices),
    }


def _sanitize_rgba_alpha_materials(new_materials) -> List[str]:
    """只修复本次新建材质，底本已有材质和贴图均不可原地改写。"""
    fixed: List[str] = []
    for mat in new_materials:
        if not mat.node_tree:
            continue
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf is None:
            continue
        bc_links = bsdf.inputs["Base Color"].links
        al_links = bsdf.inputs["Alpha"].links
        if not (bc_links and al_links):
            continue
        n_bc = bc_links[0].from_node
        n_al = al_links[0].from_node
        if n_bc.type != "TEX_IMAGE" or n_al.type != "TEX_IMAGE":
            continue
        if not (n_bc.image and n_al.image):
            continue
        same_img = (n_bc.image == n_al.image) or (
            n_bc.image.filepath and os.path.normcase(bpy.path.abspath(n_bc.image.filepath))
            == os.path.normcase(bpy.path.abspath(n_al.image.filepath))
        )
        if same_img and n_bc.image.depth == 32 and al_links[0].from_socket.name == "Color":
            nt.links.remove(al_links[0])
            nt.links.new(n_bc.outputs["Alpha"], bsdf.inputs["Alpha"])
            if n_al != n_bc and not any(output.is_linked for output in n_al.outputs):
                nt.nodes.remove(n_al)
            if n_bc.image.colorspace_settings.name != "sRGB":
                n_bc.image = n_bc.image.copy()
                n_bc.image.colorspace_settings.name = "sRGB"
            fixed.append(mat.name)
    return fixed


def _pack_external_images() -> Dict[str, int]:
    """将磁盘存在的外部贴图打包进当前 `.blend`，跳过虚拟/已打包图像。"""
    packed = 0
    already = 0
    skipped = 0
    for img in bpy.data.images:
        if img.source != "FILE" or img.name in ("Render Result", "Viewer Node"):
            continue
        if img.packed_file is not None:
            already += 1
            continue
        abs_p = bpy.path.abspath(img.filepath)
        if abs_p and os.path.isfile(abs_p):
            try:
                img.pack()
                packed += 1
            except RuntimeError:
                skipped += 1
        else:
            skipped += 1
    return {"packed": packed, "already_packed": already, "skipped": skipped}


def _install_preview_cameras(context_mode: bool) -> Dict[str, bpy.types.Object]:
    """在独立集合中写入 3 个晴天机位（上下文模式另加 5 组校准实拍机位）。"""
    scene = bpy.context.scene
    col = bpy.data.collections.get(CAMERA_COLLECTION_NAME)
    if col is None:
        col = bpy.data.collections.new(CAMERA_COLLECTION_NAME)
        col["owner_tag"] = C.OWNER_TAG
        scene.collection.children.link(col)

    def _upsert(name: str, matrix_world, focal_mm: float, sensor_w: float) -> bpy.types.Object:
        obj = bpy.data.objects.get(name)
        if obj is not None and obj.type == "CAMERA":
            cam_data = obj.data
        else:
            cam_data = bpy.data.cameras.new(name)
            obj = bpy.data.objects.new(name, cam_data)
            col.objects.link(obj)
        cam_data.lens = float(focal_mm)
        cam_data.sensor_width = float(sensor_w)
        cam_data.sensor_fit = "HORIZONTAL"
        cam_data.clip_start = 0.15
        cam_data.clip_end = 2500.0
        obj.matrix_world = matrix_world
        return obj

    from mathutils import Matrix

    layout = C.load_layout()
    cam_map: Dict[str, bpy.types.Object] = {}
    for spec in layout["cameras_daylight_3"]:
        name = spec["name"]
        loc, tgt, focal = C.CAMERAS[name]
        loc_v = Vector(loc)
        tgt_v = Vector(tgt)
        rot_q = (tgt_v - loc_v).normalized().to_track_quat("-Z", "Y")
        mw = Matrix.Translation(loc_v) @ rot_q.to_matrix().to_4x4()
        cam_map[name] = _upsert(f"NG_Cam_{name}", mw, focal, spec.get("sensor_width_mm", 36.0))

    if context_mode:
        cams_real = layout["cameras_real_5"]
        real_specs = (
            ("n2s_t002", "n2s_t002", False),
            ("n2s_t006", "n2s_t006", False),
            ("n2s_t009", "n2s_t009", False),
            ("n2s_t014", "n2s_t014", False),
            ("s2n_t085_raw", "s2n_t085", False),
            ("s2n_t085_aligned", "s2n_t085", True),
        )
        for out_key, src_key, use_aligned in real_specs:
            spec = cams_real[src_key]
            pose = spec["aligned_in_n2s_frame"] if use_aligned else spec
            r = pose["rotation_matrix_blender"]
            loc = pose["location"]
            mw = Matrix((
                (r[0][0], r[0][1], r[0][2], loc[0]),
                (r[1][0], r[1][1], r[1][2], loc[1]),
                (r[2][0], r[2][1], r[2][2], loc[2]),
                (0.0, 0.0, 0.0, 1.0),
            ))
            cam_map[out_key] = _upsert(f"NG_Cam_{out_key}", mw, spec["focal_mm"], spec["sensor_width_mm"])

    scene.camera = cam_map.get("n2s_t006") if context_mode else cam_map.get("daylight_02_checkpoint_closeup")
    return cam_map


def install_geometry(
    parent: Optional[bpy.types.Collection] = None,
    *,
    tex_dir: str | Path | None = None,
    r74_blend: str | Path | bool | None = None,
    allow_foliage_fallback: bool = True,
    hide_north_placeholders: bool = False,
    mask_old_lamps: bool = True,
) -> bpy.types.Collection:
    """装配泰山北大门全部几何、植被与可选上下文适配，返回带 `owner_tag` 的根集合。"""
    resolved_tex_dir = (
        Path(tex_dir).resolve()
        if tex_dir is not None
        else Path(C.default_texture_cache_dir()).resolve()
    )
    if _is_inside_package(resolved_tex_dir):
        raise ValueError(f"拒绝将贴图缓存写入源码目录: {resolved_tex_dir}")

    T.ensure_textures(resolved_tex_dir, C.LAYOUT_PATH)
    layout = C.load_layout()

    _remove_existing_owned_collections()
    existing_materials = set(bpy.data.materials)

    root_parent = parent if parent is not None else bpy.context.scene.collection
    root_col = bpy.data.collections.new(C.COLLECTION_NAME)
    root_col["owner_tag"] = C.OWNER_TAG
    root_parent.children.link(root_col)

    context_mode = _is_context_scene()
    if context_mode:
        for name in C.CANDIDATE_PLACEHOLDER_OBJS:
            obj = bpy.data.objects.get(name)
            if obj is not None:
                obj.hide_viewport = bool(hide_north_placeholders)
                obj.hide_render = bool(hide_north_placeholders)
        missing_keep = [
            name
            for name in C.PROTECTED_OBJS
            if (obj := bpy.data.objects.get(name)) is None or obj.hide_viewport or obj.hide_render
        ]
        if missing_keep:
            raise RuntimeError(f"必保对象缺失或被隐藏: {missing_keep}")
        apply_conflict_lamp_mask(enable=mask_old_lamps)
    else:
        _build_standalone_ref_ground(root_col, layout)

    EAST_GATE.build_east_gate(
        layout_path=C.LAYOUT_PATH,
        tex_dir=resolved_tex_dir,
        collection_name=C.EAST_GATE_COLLECTION_NAME,
        parent_collection=root_col,
    )
    WEST_CANOPY.build_west_canopy(
        layout_path=C.LAYOUT_PATH,
        tex_dir=resolved_tex_dir,
        collection_name=C.WEST_CANOPY_COLLECTION_NAME,
        parent_collection=root_col,
    )
    SOUTH_LANE.build_south_lane(
        layout_path=C.LAYOUT_PATH,
        tex_dir=resolved_tex_dir,
        collection_name=C.SOUTH_LANE_COLLECTION_NAME,
        parent_collection=root_col,
    )
    FOLIAGE.build_foliage(
        layout_path=C.LAYOUT_PATH,
        tex_dir=resolved_tex_dir,
        r74_blend=r74_blend,
        collection_name=C.FOLIAGE_COLLECTION_NAME,
        parent_collection=root_col,
        allow_fallback=allow_foliage_fallback,
    )

    _mark_members(root_col)
    _sanitize_rgba_alpha_materials(set(bpy.data.materials) - existing_materials)
    bpy.context.view_layer.update()
    return root_col


def _font_license_tag(font_file: str, font_name: str) -> str:
    probe = f"{font_file} {font_name}".lower()
    if any(tok in probe for tok in ("noto", "inter", "sourcehan", "source han", "liberation")):
        return "SIL OFL 1.1"
    if "dejavu" in probe:
        return "Bitstream Vera / DejaVu"
    if "wqy" in probe or "wenquanyi" in probe:
        return "GPL-2.0-with-font-exception / Apache-2.0"
    return "system_fallback"


def _summarize_font_info(raw: Dict[str, Any]) -> Dict[str, Any]:
    cjk_file = Path(str(raw.get("cjk_source") or raw.get("cjk_bold") or "")).name
    lat_file = Path(str(raw.get("latin_source") or raw.get("latin_bold") or "")).name
    cjk_name = str(raw.get("cjk_name", ""))
    lat_name = str(raw.get("latin_name", ""))
    return {
        "cjk_file": cjk_file,
        "cjk_name": cjk_name,
        "cjk_loader": str(raw.get("cjk_loader", "")),
        "cjk_synthetic_bold": bool(raw.get("cjk_synthetic_bold", False)),
        "cjk_license": _font_license_tag(cjk_file, cjk_name),
        "latin_file": lat_file,
        "latin_name": lat_name,
        "latin_loader": str(raw.get("latin_loader", "")),
        "latin_bold_variation": raw.get("latin_bold_variation"),
        "latin_synthetic_italic": bool(raw.get("latin_synthetic_italic", False)),
        "latin_license": _font_license_tag(lat_file, lat_name),
    }


def _collect_font_provenance(tex_dir: Path) -> Dict[str, Any]:
    cache_dir = tex_dir / "_font_cache"
    try:
        return _summarize_font_info(T.resolve_fonts(cache_dir=cache_dir))
    except ModuleNotFoundError:
        pass
    except Exception as exc:
        return {"error": str(exc)}

    env = os.environ.copy()
    try:
        local_res = bpy.utils.resource_path("LOCAL")
        if local_res:
            datafiles = Path(local_res) / "datafiles"
            if datafiles.is_dir():
                env.setdefault("BLENDER_SYSTEM_DATAFILES", str(datafiles))
    except Exception:
        pass

    one_liner = (
        "import json, pathlib, sys; "
        "sys.path.insert(0, sys.argv[1]); "
        "import textures; "
        "print(json.dumps(textures.resolve_fonts(cache_dir=pathlib.Path(sys.argv[2])), ensure_ascii=False))"
    )
    for cand in (shutil.which("python3"), shutil.which("python")):
        if not cand:
            continue
        try:
            res = subprocess.run(
                [cand, "-c", one_liner, str(_HERE), str(cache_dir)],
                capture_output=True,
                text=True,
                timeout=30,
                env=env,
                check=False,
            )
            if res.returncode == 0 and res.stdout.strip():
                return _summarize_font_info(json.loads(res.stdout.strip().splitlines()[-1]))
        except Exception:
            continue
    return {"error": "unable_to_resolve_font_provenance"}


def _parse_args(argv: Sequence[str]) -> argparse.Namespace:
    ap = argparse.ArgumentParser(description="泰山北大门管控口 Blender 装配入口（独立 / 上下文双模式）")
    ap.add_argument("out_dir", nargs="?", default=None, help="独立模式输出目录")
    ap.add_argument("--context", dest="context_blend", default=None, help="上下文底本 .blend 路径")
    ap.add_argument("--out", dest="out_blend", default=None, help="上下文模式输出 .blend 路径")
    ap.add_argument("--tex-dir", default=None, help="外部贴图缓存目录（默认位于输出目录 _textures_cache）")
    ap.add_argument("--r74-blend", default=None, help="显式指定 Wushan-R74.4.blend 树库路径")
    ap.add_argument("--procedural-foliage", action="store_true", help="强制使用程序化植被降级模式")
    ap.add_argument("--hide-north-placeholders", action="store_true", help="上下文模式可逆隐藏 14 栋候选灰楼")
    ap.add_argument("--no-mask-old-lamps", action="store_true", help="上下文模式跳过旧路灯 MASK 遮罩")
    ap.add_argument("--overwrite", action="store_true", help="允许覆盖已存在的输出 .blend")
    ap.add_argument("--verify-out", default=None, help="可选：装配后立即校验并写出 JSON 报告")
    return ap.parse_args(list(argv))


def main(argv: Optional[Sequence[str]] = None) -> int:
    if argv is None:
        raw = sys.argv
        argv = raw[raw.index("--") + 1 :] if "--" in raw else []
    args = _parse_args(argv)
    t0 = time.time()

    context_mode = bool(args.context_blend)
    if context_mode:
        if not args.out_blend:
            raise SystemExit("上下文模式必须提供 --out <out.blend>")
        base_blend = Path(args.context_blend).expanduser().resolve()
        out_blend = Path(args.out_blend).expanduser().resolve()
        if not base_blend.is_file():
            raise FileNotFoundError(f"找不到上下文底本: {base_blend}")
        if out_blend == base_blend:
            raise ValueError("拒绝原地覆盖只读底本 .blend")
        out_dir = out_blend.parent
    else:
        if not args.out_dir:
            raise SystemExit("独立模式必须提供 <out_dir> 参数，或使用 --context <base.blend> --out <out.blend>")
        out_dir = Path(args.out_dir).expanduser().resolve()
        out_blend = out_dir / STANDALONE_BLEND_NAME

    if _is_inside_package(out_blend) or _is_inside_package(out_dir):
        raise ValueError(f"拒绝将生成产物写入源码目录: {out_dir}")
    if out_blend.exists() and not args.overwrite:
        raise FileExistsError(f"输出文件已存在（加 --overwrite 可覆盖）: {out_blend}")

    tex_dir = (
        Path(args.tex_dir).expanduser().resolve()
        if args.tex_dir
        else Path(C.default_texture_cache_dir(out_dir)).resolve()
    )
    if _is_inside_package(tex_dir):
        raise ValueError(f"拒绝将贴图缓存写入源码目录: {tex_dir}")

    out_dir.mkdir(parents=True, exist_ok=True)
    if context_mode:
        print(f"[build] 打开只读底本: {base_blend}", flush=True)
        bpy.ops.wm.open_mainfile(filepath=str(base_blend))
    else:
        print("[build] 初始化独立空场景", flush=True)
        bpy.ops.wm.read_factory_settings(use_empty=True)

    foliage_src: str | Path | bool | None = False if args.procedural_foliage else args.r74_blend
    root_col = install_geometry(
        tex_dir=tex_dir,
        r74_blend=foliage_src,
        allow_foliage_fallback=True,
        hide_north_placeholders=bool(args.hide_north_placeholders),
        mask_old_lamps=not bool(args.no_mask_old_lamps),
    )
    _install_preview_cameras(context_mode=context_mode)

    pack_stats = _pack_external_images()
    print(f"[build] 贴图打包: {pack_stats}", flush=True)

    bpy.ops.wm.save_as_mainfile(filepath=str(out_blend), compress=True)
    size_mb = round(out_blend.stat().st_size / (1024 * 1024), 2)
    print(
        f"[build] 已保存 {out_blend} ({size_mb} MB, objects={len(root_col.all_objects)}, "
        f"耗时={time.time() - t0:.2f}s)",
        flush=True,
    )

    if args.verify_out:
        verify_mod = _load_sibling("verify")
        report = verify_mod.run_checks(
            root=root_col,
            context_mode=context_mode,
            expect_placeholders_hidden=bool(args.hide_north_placeholders),
            expect_lamps_masked=bool(context_mode and not args.no_mask_old_lamps),
        )
        report["fonts"] = _collect_font_provenance(tex_dir)
        v_path = Path(args.verify_out).expanduser().resolve()
        if _is_inside_package(v_path):
            raise ValueError(f"拒绝将校验报告写入源码目录: {v_path}")
        v_path.parent.mkdir(parents=True, exist_ok=True)
        v_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"[build] 校验报告已写入: {v_path} (ok={report['ok']})", flush=True)
        if not report["ok"]:
            return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
