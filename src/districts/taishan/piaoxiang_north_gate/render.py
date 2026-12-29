# SPDX-License-Identifier: GPL-3.0-only
"""泰山 · 北大门管控口 Cycles GPU 验收渲染脚本（OPTIX + OIDN + AgX）。

完整继承内存态 `OBJECT` 材质覆盖去重优化（杜绝 OptiX 重复 BVH 显存溢出），
不改写输入 `.blend`。支持：
  - `--mode daylight`：`MULTIPLE_SCATTERING` 晴空（旧版回退 `SINGLE_SCATTERING`/`NISHITA`），
    曝光 `+0.35 / +0.30 / +0.68 EV`。
  - `--mode overcast`：`+1.15 EV`、`AgX - Medium Low Contrast`、轻雾 `36–101 m / 0.11`，
    优先复用底本内嵌 `overcast_soil_puresky.hdr`，缺失时回退亮阴天程序天光；
    传 `--real-dir <dir>` 时自动生成实拍与渲染双联对比图。

CLI:
  blender --factory-startup --disable-autoexec -b <scene.blend> --python-exit-code 1 -P render.py -- \\
    --mode daylight --out <dir> [--views all|v1,v2] [--res 1920x1080] [--samples 128]
  blender --factory-startup --disable-autoexec -b <scene.blend> --python-exit-code 1 -P render.py -- \\
    --mode overcast --out <dir> [--views n2s_t006,n2s_t009,n2s_t014] [--res 1920x1080] [--samples 96] \\
    [--real-dir <dir>] [--compare-dir <dir>]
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


DAYLIGHT_CONFIG: Dict[str, Any] = {
    "preset": "guangzhou_nishita_daylight",
    "sky_type": "MULTIPLE_SCATTERING",
    "sun_disc": True,
    "sun_size_deg": 0.65,
    "sun_intensity": 0.80,
    "sun_elevation_deg": 44.0,
    "sun_rotation_deg": 55.0,
    "altitude_m": 45.0,
    "air_density": 1.15,
    "aerosol_density": 1.25,
    "ozone_density": 1.20,
    "ground_albedo": 0.25,
    "world_strength": 0.165,
    "view_transform": "AgX",
    "look": "AgX - Base Contrast",
    "exposure": 0.0,
    "gamma": 1.0,
    "samples": 128,
}

OVERCAST_CONFIG: Dict[str, Any] = {
    "preset": "guangzhou_overcast_hdri",
    "hdri_image": "overcast_soil_puresky.hdr",
    "z_rotation_rad": -0.17,
    "tint_rgb": [0.93, 0.98, 1.05],
    "world_strength": 1.48,
    "fallback_sky_rgb": [0.72, 0.76, 0.80],
    "view_transform": "AgX",
    "look": "AgX - Medium Low Contrast",
    "exposure": 1.15,
    "gamma": 1.0,
    "samples": 96,
    "mist_enabled": True,
    "mist_start_m": 36.0,
    "mist_depth_m": 65.0,
    "mist_falloff": "LINEAR",
    "mist_max_factor": 0.11,
    "mist_color_linear_rgba": [0.36, 0.38, 0.40, 1.0],
}

OVERCAST_SPECS: Tuple[Tuple[str, str, bool, str], ...] = (
    ("n2s_t002", "n2s_t002", False, "北门入口外视角 (n2s_t002)"),
    ("n2s_t006", "n2s_t006", False, "岗亭道闸与西执勤棚 (n2s_t006)"),
    ("n2s_t009", "n2s_t009", False, "刷卡闸机雨棚近景 (n2s_t009)"),
    ("n2s_t014", "n2s_t014", False, "南延直段与蓝墙入口 (n2s_t014)"),
    ("s2n_t085_raw", "s2n_t085", False, "东出口通道回望·原始位姿 (s2n_t085_raw)"),
    ("s2n_t085_aligned", "s2n_t085", True, "东出口通道回望·对齐位姿 (s2n_t085_aligned)"),
)

CAMERA_COLLECTION_NAME = "NG_Cameras"


def _is_inside_package(path: Path) -> bool:
    try:
        resolved = path.resolve()
        pkg = _HERE.resolve()
        return resolved == pkg or pkg in resolved.parents
    except OSError:
        return False


def _parse_res(text: str) -> Tuple[int, int]:
    parts = text.lower().split("x")
    if len(parts) != 2:
        raise ValueError(f"分辨率格式须为 WxH，例如 1920x1080，实际: {text}")
    w, h = int(parts[0]), int(parts[1])
    if w <= 0 or h <= 0:
        raise ValueError(f"分辨率必须为正整数: {text}")
    return w, h


def _configure_cycles_gpu(scene, res_x: int, res_y: int) -> Dict[str, Any]:
    import bpy

    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU"

    cp = bpy.context.preferences.addons["cycles"].preferences
    chosen_backend = None
    active_devices: List[Dict[str, Any]] = []
    for backend in ("OPTIX", "CUDA"):
        try:
            cp.compute_device_type = backend
            cp.get_devices()
            matched = [d for d in cp.devices if d.type == backend]
            if matched:
                for d in cp.devices:
                    d.use = (d.type == backend)
                chosen_backend = backend
                active_devices = [{"name": d.name, "type": d.type} for d in matched]
                break
        except Exception as exc:
            print(f"[render:gpu] backend {backend} unavailable: {exc}", flush=True)

    if chosen_backend is None:
        raise RuntimeError("未检测到可用的 OPTIX 或 CUDA GPU 设备")

    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 8
    scene.cycles.transparent_max_bounces = 24
    scene.cycles.volume_bounces = 0
    scene.cycles.sample_clamp_indirect = 10.0

    air_obj = bpy.data.objects.get("天河 · 空气")
    if air_obj is not None:
        air_obj.hide_render = True

    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    denoiser_used = "OPENIMAGEDENOISE"
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
        if hasattr(scene.cycles, "denoising_input_passes"):
            scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
        if hasattr(scene.cycles, "denoising_use_gpu"):
            scene.cycles.denoising_use_gpu = False
    except Exception:
        scene.cycles.denoiser = "OPTIX"
        denoiser_used = "OPTIX"

    scene.render.use_persistent_data = False
    if hasattr(scene.cycles, "use_auto_tile"):
        scene.cycles.use_auto_tile = True
        scene.cycles.tile_size = 1024
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"

    return {
        "backend": chosen_backend,
        "devices": active_devices,
        "denoiser": denoiser_used,
    }


def _sanitize_rgba_alpha_materials() -> List[str]:
    import bpy

    fixed: List[str] = []
    for mat in bpy.data.materials:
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
            os.path.normcase(bpy.path.abspath(n_bc.image.filepath))
            == os.path.normcase(bpy.path.abspath(n_al.image.filepath))
        )
        if same_img and n_bc.image.depth == 32 and al_links[0].from_socket.name == "Color":
            nt.links.remove(al_links[0])
            nt.links.new(n_bc.outputs["Alpha"], bsdf.inputs["Alpha"])
            if n_al != n_bc:
                nt.nodes.remove(n_al)
            n_bc.image.colorspace_settings.name = "sRGB"
            fixed.append(mat.name)
    return fixed


def _deduplicate_object_material_instancing(scene) -> Dict[str, int]:
    """仅在内存中将 `OBJECT` 材质覆盖合并为共享 `DATA` 变体网格，避免 OptiX 显存膨胀。"""
    import bpy

    variant_cache: Dict[Tuple[str, Tuple[Optional[str], ...]], Any] = {}
    converted = 0
    created = 0

    for obj in scene.objects:
        if obj.type != "MESH" or obj.hide_render or obj.data is None:
            continue
        if not any(slot.link == "OBJECT" for slot in obj.material_slots):
            continue

        orig_mesh = obj.data
        eff_mats = [slot.material for slot in obj.material_slots]
        mat_key = tuple(m.name if m is not None else None for m in eff_mats)
        cache_key = (orig_mesh.name, mat_key)

        target_mesh = variant_cache.get(cache_key)
        if target_mesh is None:
            orig_key = tuple(m.name if m is not None else None for m in orig_mesh.materials)
            if len(orig_key) == len(mat_key) and orig_key == mat_key:
                target_mesh = orig_mesh
            else:
                target_mesh = orig_mesh.copy()
                target_mesh.name = f"{orig_mesh.name}__nginst_{created}"
                for idx, mat in enumerate(eff_mats):
                    if idx < len(target_mesh.materials):
                        target_mesh.materials[idx] = mat
                    else:
                        target_mesh.materials.append(mat)
                created += 1
            variant_cache[cache_key] = target_mesh

        obj.data = target_mesh
        for slot in obj.material_slots:
            slot.link = "DATA"
        converted += 1

    bpy.context.view_layer.update()
    stats = {"converted_objects": converted, "unique_combos": len(variant_cache), "variants_created": created}
    print(f"[render:instancing] {stats}", flush=True)
    return stats


def _build_daylight_world():
    import bpy

    w_day = bpy.data.worlds.get("NG_World_Daylight") or bpy.data.worlds.new("NG_World_Daylight")
    w_day.use_fake_user = True
    nt = w_day.node_tree
    nt.nodes.clear()

    d_out = nt.nodes.new("ShaderNodeOutputWorld")
    d_out.location = (420, 0)
    d_bg = nt.nodes.new("ShaderNodeBackground")
    d_bg.location = (180, 0)
    d_bg.inputs["Strength"].default_value = float(DAYLIGHT_CONFIG["world_strength"])
    d_sky = nt.nodes.new("ShaderNodeTexSky")
    d_sky.location = (-160, 0)

    sky_types = [it.identifier for it in d_sky.bl_rna.properties["sky_type"].enum_items]
    chosen = DAYLIGHT_CONFIG["sky_type"]
    if chosen not in sky_types:
        chosen = "NISHITA" if "NISHITA" in sky_types else ("SINGLE_SCATTERING" if "SINGLE_SCATTERING" in sky_types else sky_types[0])
    d_sky.sky_type = chosen

    d_sky.sun_disc = bool(DAYLIGHT_CONFIG["sun_disc"])
    d_sky.sun_size = math.radians(float(DAYLIGHT_CONFIG["sun_size_deg"]))
    d_sky.sun_intensity = float(DAYLIGHT_CONFIG["sun_intensity"])
    d_sky.sun_elevation = math.radians(float(DAYLIGHT_CONFIG["sun_elevation_deg"]))
    d_sky.sun_rotation = math.radians(float(DAYLIGHT_CONFIG["sun_rotation_deg"]))
    d_sky.altitude = float(DAYLIGHT_CONFIG["altitude_m"])
    d_sky.air_density = float(DAYLIGHT_CONFIG["air_density"])
    if hasattr(d_sky, "aerosol_density"):
        d_sky.aerosol_density = float(DAYLIGHT_CONFIG["aerosol_density"])
    elif hasattr(d_sky, "dust_density"):
        d_sky.dust_density = float(DAYLIGHT_CONFIG["aerosol_density"])
    d_sky.ozone_density = float(DAYLIGHT_CONFIG["ozone_density"])
    if hasattr(d_sky, "ground_albedo"):
        d_sky.ground_albedo = float(DAYLIGHT_CONFIG["ground_albedo"])

    nt.links.new(d_sky.outputs["Color"], d_bg.inputs["Color"])
    nt.links.new(d_bg.outputs["Background"], d_out.inputs["Surface"])
    return w_day, chosen


def _build_overcast_world():
    import bpy

    w_ov = bpy.data.worlds.get("NG_World_Overcast") or bpy.data.worlds.new("NG_World_Overcast")
    w_ov.use_fake_user = True
    nt = w_ov.node_tree
    nt.nodes.clear()

    n_out = nt.nodes.new("ShaderNodeOutputWorld")
    n_out.location = (620, 0)
    n_bg = nt.nodes.new("ShaderNodeBackground")
    n_bg.location = (380, 0)
    n_bg.inputs["Strength"].default_value = float(OVERCAST_CONFIG["world_strength"])
    nt.links.new(n_bg.outputs["Background"], n_out.inputs["Surface"])

    hdri_img = bpy.data.images.get(OVERCAST_CONFIG["hdri_image"])
    if hdri_img is not None:
        source_mode = "embedded_hdri"
        n_tc = nt.nodes.new("ShaderNodeTexCoord")
        n_tc.location = (-520, 0)
        n_map = nt.nodes.new("ShaderNodeMapping")
        n_map.location = (-320, 0)
        n_map.inputs["Rotation"].default_value = (0.0, 0.0, float(OVERCAST_CONFIG["z_rotation_rad"]))
        n_env = nt.nodes.new("ShaderNodeTexEnvironment")
        n_env.location = (-80, 0)
        n_env.image = hdri_img

        n_mix = nt.nodes.new("ShaderNodeMix")
        n_mix.data_type = "RGBA"
        n_mix.blend_type = "MULTIPLY"
        n_mix.inputs["Factor"].default_value = 1.0
        tr, tg, tb = OVERCAST_CONFIG["tint_rgb"]
        n_mix.inputs[7].default_value = (tr, tg, tb, 1.0)
        n_mix.location = (180, 0)

        nt.links.new(n_tc.outputs["Generated"], n_map.inputs["Vector"])
        nt.links.new(n_map.outputs["Vector"], n_env.inputs["Vector"])
        nt.links.new(n_env.outputs["Color"], n_mix.inputs[6])
        nt.links.new(n_mix.outputs[2], n_bg.inputs["Color"])
    else:
        source_mode = "procedural_overcast_fallback"
        r, g, b = OVERCAST_CONFIG["fallback_sky_rgb"]
        n_tc = nt.nodes.new("ShaderNodeTexCoord")
        n_tc.location = (-460, 0)
        n_sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        n_sep.location = (-260, 0)
        n_map = nt.nodes.new("ShaderNodeMapRange")
        n_map.location = (-60, 0)
        n_map.clamp = True
        n_map.inputs["From Min"].default_value = -0.1
        n_map.inputs["From Max"].default_value = 0.85
        n_mix = nt.nodes.new("ShaderNodeMix")
        n_mix.data_type = "RGBA"
        n_mix.location = (160, 0)
        n_mix.inputs["A"].default_value = (r * 0.86, g * 0.88, b * 0.90, 1.0)
        n_mix.inputs["B"].default_value = (min(1.0, r * 1.12), min(1.0, g * 1.10), min(1.0, b * 1.10), 1.0)
        nt.links.new(n_tc.outputs["Generated"], n_sep.inputs["Vector"])
        nt.links.new(n_sep.outputs["Z"], n_map.inputs["Value"])
        nt.links.new(n_map.outputs["Result"], n_mix.inputs["Factor"])
        nt.links.new(n_mix.outputs["Result"], n_bg.inputs["Color"])

    w_ov.mist_settings.use_mist = True
    w_ov.mist_settings.start = float(OVERCAST_CONFIG["mist_start_m"])
    w_ov.mist_settings.depth = float(OVERCAST_CONFIG["mist_depth_m"])
    w_ov.mist_settings.falloff = str(OVERCAST_CONFIG["mist_falloff"])
    return w_ov, source_mode


def _enable_overcast_mist_compositor(scene, w_ov) -> None:
    import bpy

    scene.view_layers[0].use_pass_mist = True
    w_ov.mist_settings.use_mist = True
    w_ov.mist_settings.start = float(OVERCAST_CONFIG["mist_start_m"])
    w_ov.mist_settings.depth = float(OVERCAST_CONFIG["mist_depth_m"])
    w_ov.mist_settings.falloff = str(OVERCAST_CONFIG["mist_falloff"])

    if hasattr(scene, "compositing_node_group"):
        ng_name = "NG_Comp_Overcast_Mist"
        ng = bpy.data.node_groups.get(ng_name) or bpy.data.node_groups.new(ng_name, "CompositorNodeTree")
        ng.nodes.clear()
        has_out = any(
            getattr(it, "in_out", None) == "OUTPUT" and it.name == "Image"
            for it in ng.interface.items_tree
        )
        if not has_out:
            ng.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")

        n_rl = ng.nodes.new("CompositorNodeRLayers")
        n_rl.location = (-420, 0)
        n_rl.scene = scene

        n_map = ng.nodes.new("ShaderNodeMapRange")
        n_map.location = (-120, -180)
        n_map.clamp = True
        n_map.inputs["From Min"].default_value = 0.0
        n_map.inputs["From Max"].default_value = 1.0
        n_map.inputs["To Min"].default_value = 0.0
        n_map.inputs["To Max"].default_value = float(OVERCAST_CONFIG["mist_max_factor"])

        n_mix = ng.nodes.new("ShaderNodeMix")
        n_mix.location = (180, 0)
        n_mix.data_type = "RGBA"
        n_mix.blend_type = "MIX"
        n_mix.clamp_factor = True
        n_mix.inputs[7].default_value = tuple(OVERCAST_CONFIG["mist_color_linear_rgba"])

        n_out = ng.nodes.new("NodeGroupOutput")
        n_out.location = (440, 0)

        mist_sock = n_rl.outputs.get("Mist")
        if mist_sock is None:
            raise RuntimeError("CompositorNodeRLayers 缺少 Mist 输出端口")
        ng.links.new(mist_sock, n_map.inputs["Value"])
        ng.links.new(n_map.outputs["Result"], n_mix.inputs["Factor"])
        ng.links.new(n_rl.outputs["Image"], n_mix.inputs[6])
        ng.links.new(n_mix.outputs[2], n_out.inputs["Image"])

        scene.compositing_node_group = ng
        scene.render.use_compositing = True
    else:
        scene.render.use_compositing = False


def _ensure_cameras(C) -> Dict[str, Any]:
    import bpy
    from mathutils import Matrix, Vector

    scene = bpy.context.scene
    col = bpy.data.collections.get(CAMERA_COLLECTION_NAME)
    if col is None:
        col = bpy.data.collections.new(CAMERA_COLLECTION_NAME)
        col["owner_tag"] = C.OWNER_TAG
        scene.collection.children.link(col)

    def _upsert(name: str, matrix_world: Matrix, focal_mm: float, sensor_w: float):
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

    layout = C.load_layout()
    cam_map: Dict[str, Any] = {}
    for spec in layout["cameras_daylight_3"]:
        name = spec["name"]
        loc, tgt, focal = C.CAMERAS[name]
        loc_v = Vector(loc)
        tgt_v = Vector(tgt)
        rot_q = (tgt_v - loc_v).normalized().to_track_quat("-Z", "Y")
        mw = Matrix.Translation(loc_v) @ rot_q.to_matrix().to_4x4()
        cam_map[name] = _upsert(f"NG_Cam_{name}", mw, focal, spec.get("sensor_width_mm", 36.0))

    cams_real = layout["cameras_real_5"]
    for out_key, src_key, use_aligned, _label in OVERCAST_SPECS:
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
    return cam_map


def _find_python_with_pil() -> Optional[str]:
    for cand in (shutil.which("python3"), shutil.which("python")):
        if not cand:
            continue
        try:
            res = subprocess.run([cand, "-c", "import PIL; print('OK')"], capture_output=True, text=True, timeout=10, check=False)
            if res.returncode == 0 and "OK" in res.stdout:
                return cand
        except Exception:
            continue
    return None


def _compose_compare_pairs_pil(payload_path: Path) -> int:
    try:
        from PIL import Image, ImageDraw, ImageFont
    except ModuleNotFoundError:
        import site

        user_site = site.getusersitepackages()
        if user_site and user_site not in sys.path and Path(user_site).is_dir():
            sys.path.append(user_site)
        from PIL import Image, ImageDraw, ImageFont

    data = json.loads(payload_path.read_text(encoding="utf-8"))
    font_path = data.get("font_path") or ""
    if font_path and os.path.isfile(font_path):
        try:
            font = ImageFont.truetype(font_path, 24)
        except Exception:
            font = ImageFont.load_default()
    else:
        font = ImageFont.load_default()

    side_w, side_h, bar_h = 1280, 720, 48
    out_dir = Path(data["compare_dir"])
    out_dir.mkdir(parents=True, exist_ok=True)
    for item in data["pairs"]:
        real_p = Path(item["real"])
        ren_p = Path(item["render"])
        if not (real_p.is_file() and ren_p.is_file()):
            continue
        left = Image.open(real_p).convert("RGB").resize((side_w, side_h), Image.Resampling.LANCZOS)
        right = Image.open(ren_p).convert("RGB").resize((side_w, side_h), Image.Resampling.LANCZOS)
        canvas = Image.new("RGB", (side_w * 2, bar_h + side_h), (18, 22, 28))
        canvas.paste(left, (0, bar_h))
        canvas.paste(right, (side_w, bar_h))
        dr = ImageDraw.Draw(canvas)
        dr.rectangle([0, 0, side_w, bar_h], fill=(24, 30, 38))
        dr.rectangle([side_w, 0, side_w * 2, bar_h], fill=(20, 34, 46))
        dr.rectangle([side_w - 2, 0, side_w + 1, bar_h + side_h], fill=(235, 240, 245))
        dr.rectangle([0, bar_h - 2, side_w * 2, bar_h], fill=(90, 140, 180))
        dr.text((18, 10), item["left_label"], font=font, fill=(245, 248, 252))
        dr.text((side_w + 18, 10), item["right_label"], font=font, fill=(255, 242, 185))
        out_jpg = out_dir / f"pair_{item['key']}.jpg"
        canvas.save(out_jpg, format="JPEG", quality=93)
        print(f"[render:compare] saved {out_jpg}", flush=True)
    return 0


def _invoke_compare_pairs(
    out_dir: Path,
    compare_dir: Path,
    real_dir: Path,
    pairs: List[Dict[str, str]],
) -> None:
    if not pairs:
        return
    py_exe = _find_python_with_pil()
    if py_exe is None:
        print("[render:compare] 未找到含 Pillow 的 Python，跳过双联图拼接", flush=True)
        return

    env = os.environ.copy()
    font_path = ""
    try:
        import bpy

        local_res = bpy.utils.resource_path("LOCAL")
        if local_res:
            datafiles = Path(local_res) / "datafiles"
            if datafiles.is_dir():
                env.setdefault("BLENDER_SYSTEM_DATAFILES", str(datafiles))
                noto = datafiles / "fonts" / "Noto Sans CJK Regular.woff2"
                if noto.is_file():
                    font_path = str(noto)
    except Exception:
        pass

    payload_path = out_dir / "_compare_payload.json"
    payload_path.write_text(
        json.dumps({"compare_dir": str(compare_dir), "font_path": font_path, "pairs": pairs}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    try:
        res = subprocess.run([py_exe, "-I", str(Path(__file__).resolve()), "--compose-payload", str(payload_path)], env=env, check=False)
        if res.returncode != 0:
            raise RuntimeError(f"双联图合成失败，退出码={res.returncode}")
    finally:
        if payload_path.is_file():
            payload_path.unlink()


def _parse_args(argv: Sequence[str]) -> argparse.Namespace:
    ap = argparse.ArgumentParser(description="泰山北大门 Cycles GPU 验收渲染脚本")
    ap.add_argument("--mode", choices=["daylight", "overcast"], default="daylight")
    ap.add_argument("--out", default=None, help="输出渲染图目录（禁止指向 src/ 内）")
    ap.add_argument("--views", default="all", help="all 或逗号分隔视角名")
    ap.add_argument("--res", default="1920x1080", help="分辨率，如 1920x1080 或 1280x720")
    ap.add_argument("--samples", type=int, default=0, help="采样数（0 取模式默认值）")
    ap.add_argument("--real-dir", default=None, help="阴天模式可选实拍帧目录，自动输出双联对比图")
    ap.add_argument("--compare-dir", default=None, help="可选双联对比图目录（默认 <out>/compare_pairs）")
    ap.add_argument("--compose-payload", default=None, help="内部参数：纯 Pillow 拼图任务 JSON")
    return ap.parse_args(list(argv))


def main(argv: Optional[Sequence[str]] = None) -> int:
    if argv is None:
        raw = sys.argv
        argv = raw[raw.index("--") + 1 :] if "--" in raw else raw[1:]
    args = _parse_args(argv)

    if args.compose_payload:
        return _compose_compare_pairs_pil(Path(args.compose_payload))

    if not args.out:
        raise SystemExit("必须提供 --out <dir>")

    import bpy

    C = _load_sibling("config")
    out_dir = Path(args.out).expanduser().resolve()
    if _is_inside_package(out_dir):
        raise ValueError(f"拒绝将渲染产物写入源码目录: {out_dir}")
    out_dir.mkdir(parents=True, exist_ok=True)

    res_x, res_y = _parse_res(args.res)
    scene = bpy.context.scene
    _sanitize_rgba_alpha_materials()
    gpu_info = _configure_cycles_gpu(scene, res_x, res_y)
    cam_map = _ensure_cameras(C)
    inst_stats = _deduplicate_object_material_instancing(scene)

    t_all = time.time()
    rendered: Dict[str, Any] = {}
    requested = None if args.views.strip().lower() == "all" else {v.strip() for v in args.views.split(",") if v.strip()}

    if args.mode == "daylight":
        w_day, sky_actual = _build_daylight_world()
        scene.world = w_day
        if hasattr(scene, "compositing_node_group"):
            scene.compositing_node_group = None
        scene.view_layers[0].use_pass_mist = False
        scene.render.use_compositing = False
        scene.view_settings.view_transform = DAYLIGHT_CONFIG["view_transform"]
        scene.view_settings.look = DAYLIGHT_CONFIG["look"]
        scene.view_settings.gamma = float(DAYLIGHT_CONFIG["gamma"])
        samples = int(args.samples or DAYLIGHT_CONFIG["samples"])
        scene.cycles.samples = samples

        view_names = [v for v in C.CAMERAS.keys() if requested is None or v in requested]
        if not view_names:
            raise ValueError(f"未匹配到晴天机位: {args.views}")
        for vname in view_names:
            ev = float(C.DAYLIGHT_EXPOSURE_OVERRIDES.get(vname, DAYLIGHT_CONFIG["exposure"]))
            scene.view_settings.exposure = ev
            scene.camera = cam_map[vname]
            out_png = out_dir / f"{vname}.png"
            scene.render.filepath = str(out_png)
            t0 = time.time()
            print(f"[render:daylight] {vname} ({res_x}x{res_y}, {samples} spp, ev={ev:+.2f})", flush=True)
            bpy.ops.render.render(write_still=True)
            dt = round(time.time() - t0, 2)
            rendered[vname] = {"path": str(out_png), "samples": samples, "exposure": ev, "seconds": dt}
        world_meta = {"sky_type_actual": sky_actual}
    else:
        w_ov, ov_source = _build_overcast_world()
        scene.world = w_ov
        _enable_overcast_mist_compositor(scene, w_ov)
        scene.view_settings.view_transform = OVERCAST_CONFIG["view_transform"]
        scene.view_settings.look = OVERCAST_CONFIG["look"]
        scene.view_settings.exposure = float(OVERCAST_CONFIG["exposure"])
        scene.view_settings.gamma = float(OVERCAST_CONFIG["gamma"])
        samples = int(args.samples or OVERCAST_CONFIG["samples"])
        scene.cycles.samples = samples

        ov_list = [it for it in OVERCAST_SPECS if requested is None or it[0] in requested]
        if not ov_list:
            raise ValueError(f"未匹配到阴天机位: {args.views}")

        pairs_payload: List[Dict[str, str]] = []
        real_dir = Path(args.real_dir).expanduser().resolve() if args.real_dir else None
        for out_key, src_key, _aligned, label in ov_list:
            scene.camera = cam_map[out_key]
            out_png = out_dir / f"{out_key}.png"
            scene.render.filepath = str(out_png)
            t0 = time.time()
            print(f"[render:overcast] {out_key} ({res_x}x{res_y}, {samples} spp, ev={OVERCAST_CONFIG['exposure']:+.2f})", flush=True)
            bpy.ops.render.render(write_still=True)
            dt = round(time.time() - t0, 2)
            rendered[out_key] = {"path": str(out_png), "samples": samples, "exposure": OVERCAST_CONFIG["exposure"], "seconds": dt}
            if real_dir is not None:
                real_jpg = real_dir / f"{src_key}.jpg"
                if real_jpg.is_file():
                    pairs_payload.append({
                        "key": out_key,
                        "real": str(real_jpg),
                        "render": str(out_png),
                        "left_label": f"Real | {src_key}.jpg - {label}",
                        "right_label": f"Cycles Overcast | {out_key}",
                    })
        if real_dir is not None and pairs_payload:
            compare_dir = (
                Path(args.compare_dir).expanduser().resolve()
                if args.compare_dir
                else (out_dir / "compare_pairs")
            )
            if _is_inside_package(compare_dir):
                raise ValueError(f"拒绝将对比图写入源码目录: {compare_dir}")
            _invoke_compare_pairs(out_dir, compare_dir, real_dir, pairs_payload)
        world_meta = {"overcast_source": ov_source, "mist_max_factor": OVERCAST_CONFIG["mist_max_factor"]}

    report = {
        "mode": args.mode,
        "blender_version": bpy.app.version_string,
        "resolution": [res_x, res_y],
        "gpu": gpu_info,
        "instancing_dedup": inst_stats,
        "world": world_meta,
        "total_seconds": round(time.time() - t_all, 2),
        "renders": rendered,
    }
    report_path = out_dir / "render_report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[render] 完成 ({report['total_seconds']}s) -> {report_path}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
