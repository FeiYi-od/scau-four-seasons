# SPDX-License-Identifier: GPL-3.0-only
"""泰山北大门西侧高围网、执勤灰棚与跨通道玻璃刷卡闸机雨棚 3D 精建模块。

依据 `layout.json` 实测高程剖面与实拍关键帧 1:1 建模，包含 8 项资产：
  1. NG_B05_NORTH  西侧北段风化路缘石与混合铺装地台（s=2..18.6 旧水泥/深灰老砖衔接，s=18.6..30 暗锈 6×6 老红方砖）
  2. NG_D01        西侧高黑铁丝围网（s=2..60, n=-4.95，北段 s=2..20 抬高至 3.78 m / 南段 3.15 m，全段及南尾网底贴地埋入 -0.04 m + 随坡下横杆/挡边）
  3. NG_D02_A/B    《通告》青蓝立牌 + 白圆杆五块校园绿白导视箭牌
  4. NG_D03        黄三角警告牌“学生宿舍区 减速慢行”（杆顶 3.83 m，耸立于灰棚顶上方）
  5. NG_D04        执勤灰色四角折叠雨棚（距围网 >= 0.05 m）+ 硬挺折角 PE 蓝苫布 + 零穿模拉高放大白编织布挡板（前后净空 >= 2.6 cm）/旧砖锥 + 棚内陈设
  6. NG_D05        跨通道玻璃钢架刷卡闸机雨棚（东柱 n=-1.98 消除 SGN_07 遮挡，SGN_05 微抬不顶裁，玻璃微尘粗糙度变化，后段红棕延伸棚）
  7. NG_D06        人行通道不锈钢刷卡翼闸阵列（4机箱/3条 0.490 m 通道+亚克力翼臂+无遮挡 SGN_07/双绿圆标“入口”）
  8. NG_D07        西侧非机动车刷卡柱（映射中文 tex_west_swipe_notice）+ 香槟棕机箱（n=-2.28/-2.18）+ 800元绿牌小升降杆（末端收短至 n_max=0.00 m）

公开接口：
  build_west_canopy(layout_path=None, tex_dir=None, collection_name=None, parent_collection=None) -> dict
  build(parent_col, ctx) -> dict
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import sys
from typing import Any, Sequence

import bmesh
import bpy
from mathutils import Matrix, Vector

_HERE = Path(__file__).resolve().parent
try:
    from . import config as C
    from . import textures as T
except ImportError:
    if str(_HERE) not in sys.path:
        sys.path.insert(0, str(_HERE))
    import config as C  # type: ignore[import-not-found,no-redef]
    import textures as T  # type: ignore[import-not-found,no-redef]

# ---------------------------------------------------------------------------
# 默认实拍吸色与材质回退表
# ---------------------------------------------------------------------------
DEFAULT_SWATCHES: dict[str, str] = {
    "red_brick_sidewalk": "#7C716C",
    "weathered_granite_curb": "#9A9892",
    "black_chainlink": "#1E2020",
    "rust_brown_pole": "#58342A",
    "tonggao_cyan_bg": "#578B9E",
    "yellow_warn_bg": "#D4D82F",
    "green_canopy_sign_bg": "#1A8C50",
    "green_800_strip_bg": "#217A4A",
    "tan_bike_barrier_cabinet": "#7A6760",
    "security_tent_roof_gray": "#5D5E4C",
    "security_tent_blue_tarp": "#063F71",
    "white_tarp_board": "#DCDAD3",
    "old_wood_desk": "#5E2B1E",
    "old_wood_chair": "#6B4326",
    "white_painted_steel": "#D8DAD6",
    "canopy_frosted_glass": "#B8DCD8",
    "brushed_stainless": "#B2B7BA",
    "helmet_sign_bg": "#D8E5DD",
    "police_sticker_bg": "#EAECEF",
    "wayfind_green_bg": "#1B8F56",
    "rear_canopy_brown": "#4D2B2D",
    "rear_canopy_frame": "#3A2B2C",
    "tent_leg_silver_blue": "#8EA5B8",
    "soil_dark": "#3E342A",
}

EXPECTED_TEXTURE_KEYS: list[str] = [
    "tex_weathered_granite_curb",
    "tex_weathered_concrete_plaza",
    "tex_red_interlock_brick",
    "tex_black_chainlink_alpha",
    "tex_rust_brown_pole",
    "tex_sgn03_tonggao_wuleiche",
    "tex_sgn19_campus_green_wayfind",
    "tex_sgn04_dorm_slow_warn",
    "tex_tent_gray_oxford",
    "tex_blue_tarpaulin",
    "tex_white_tarp_board",
    "tex_old_wood",
    "tex_white_painted_steel",
    "tex_canopy_frosted_glass",
    "tex_sgn05_helmet_notice",
    "tex_sgn06_green_dir_strip",
    "tex_sgn13_police_sticker",
    "tex_brushed_stainless",
    "tex_sgn07_ped_entry",
    "tex_sgn07_entry_circle",
    "tex_sgn09_swipe_post_west",
    "tex_west_swipe_notice",
    "tex_tan_barrier_parkingsystem",
    "tex_sgn08_boom_800yuan",
]


# ---------------------------------------------------------------------------
# 颜色与数学辅助
# ---------------------------------------------------------------------------
def _srgb_channel_to_linear(c: float) -> float:
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_rgba(hex_str: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    s = hex_str.strip().lstrip("#")
    if len(s) != 6:
        return (0.5, 0.5, 0.5, alpha)
    r = _srgb_channel_to_linear(int(s[0:2], 16) / 255.0)
    g = _srgb_channel_to_linear(int(s[2:4], 16) / 255.0)
    b = _srgb_channel_to_linear(int(s[4:6], 16) / 255.0)
    return (r, g, b, alpha)


# ---------------------------------------------------------------------------
# 锁死的道路坐标系与高程契约
# ---------------------------------------------------------------------------
def sample_plaza_z(p: dict[str, Any]) -> float:
    """锁死的单断面大坪基准高程公式（与 2A/2C/3/4 严格一致）。"""
    vals = [float(p["center_z"])] + [
        float(v["z"])
        for k, v in p.get("lateral", {}).items()
        if -3.5 <= float(k) <= 12.5
    ]
    return max(vals) + 0.05


class RoadFrame:
    """基于 layout['profile_samples'] 的精确 (s, n, z) -> 世界坐标映射。"""

    def __init__(self, layout: dict[str, Any]) -> None:
        raw = layout.get("profile_samples", [])
        if not raw:
            raise ValueError("layout['profile_samples'] 为空，无法建立高程与道路坐标系")
        self.samples: list[dict[str, Any]] = sorted(raw, key=lambda p: float(p["s"]))
        self.s_vals: list[float] = [float(p["s"]) for p in self.samples]
        self.plaza_zs: list[float] = [sample_plaza_z(p) for p in self.samples]
        self.west_ground_zs: list[float] = []
        for idx, p in enumerate(self.samples):
            curb_z = self.plaza_zs[idx] + 0.14
            lat = p.get("lateral", {})
            m5 = lat.get("-5") or lat.get("-5.0")
            if isinstance(m5, dict) and "z" in m5:
                hit_obj = str(m5.get("hit_obj", ""))
                z_m5 = float(m5["z"])
                # s=60 弯道处 -5 采样命中车行道而非五山地貌，按实测坡差保持贴近五山地貌
                if "地貌" in hit_obj or z_m5 < curb_z - 0.18:
                    self.west_ground_zs.append(z_m5)
                else:
                    self.west_ground_zs.append(curb_z - 0.34)
            else:
                self.west_ground_zs.append(curb_z - 0.34)

    def _bracket(self, s: float) -> tuple[int, int, float]:
        if s <= self.s_vals[0]:
            return 0, 0, 0.0
        if s >= self.s_vals[-1]:
            last = len(self.s_vals) - 1
            return last, last, 0.0
        lo, hi = 0, len(self.s_vals) - 1
        while hi - lo > 1:
            mid = (lo + hi) // 2
            if self.s_vals[mid] <= s:
                lo = mid
            else:
                hi = mid
        span = self.s_vals[hi] - self.s_vals[lo]
        u = (s - self.s_vals[lo]) / span if span > 1e-9 else 0.0
        return lo, hi, u

    def plaza_z(self, s: float) -> float:
        lo, hi, u = self._bracket(s)
        if lo == hi:
            return self.plaza_zs[lo]
        return self.plaza_zs[lo] + u * (self.plaza_zs[hi] - self.plaza_zs[lo])

    def west_curb_z(self, s: float) -> float:
        """西侧抬高人行地台顶面（覆盖 n ∈ [-5.0, -2.0]）。"""
        return self.plaza_z(s) + 0.14

    def west_ground_z(self, s: float) -> float:
        """西侧围网轴线 n ≈ -4.95 处实际五山地貌高程插值。"""
        lo, hi, u = self._bracket(s)
        if lo == hi:
            return self.west_ground_zs[lo]
        return self.west_ground_zs[lo] + u * (self.west_ground_zs[hi] - self.west_ground_zs[lo])

    def frame_at(self, s: float) -> tuple[float, float, float, float, float, float]:
        """返回 (cx, cy, tx, ty, nx, ny)，其中 t 向南(+s)，n 向东(+n)，右手正交。"""
        lo, hi, u = self._bracket(s)
        a, b = self.samples[lo], self.samples[hi]
        if lo == hi:
            ds = s - float(a["s"])
            tx, ty = float(a["tx"]), float(a["ty"])
            tl = math.hypot(tx, ty) or 1.0
            tx, ty = tx / tl, ty / tl
            nx, ny = -ty, tx
            return float(a["x"]) + ds * tx, float(a["y"]) + ds * ty, tx, ty, nx, ny
        cx = float(a["x"]) + u * (float(b["x"]) - float(a["x"]))
        cy = float(a["y"]) + u * (float(b["y"]) - float(a["y"]))
        tx = float(a["tx"]) + u * (float(b["tx"]) - float(a["tx"]))
        ty = float(a["ty"]) + u * (float(b["ty"]) - float(a["ty"]))
        tl = math.hypot(tx, ty) or 1.0
        tx, ty = tx / tl, ty / tl
        nx, ny = -ty, tx
        return cx, cy, tx, ty, nx, ny

    def sn_xy(self, s: float, n: float) -> tuple[float, float]:
        cx, cy, _tx, _ty, nx, ny = self.frame_at(s)
        return cx + n * nx, cy + n * ny

    def curb_xyz(self, s: float, n: float, dz: float = 0.0) -> Vector:
        x, y = self.sn_xy(s, n)
        return Vector((x, y, self.west_curb_z(s) + dz))

    def plaza_xyz(self, s: float, n: float, dz: float = 0.0) -> Vector:
        x, y = self.sn_xy(s, n)
        return Vector((x, y, self.plaza_z(s) + dz))

    def local_matrix(
        self, s: float, n: float, z: float, yaw_offset_deg: float = 0.0
    ) -> Matrix:
        """
        构造右手局部变换矩阵：
          局部 +X = +n（向东）
          局部 +Y = -t（向北，正对 n2s 镜头来向）
          局部 +Z = +Up（竖直向上）
        yaw_offset_deg 为绕 +Z 逆时针偏转角（度）。
        """
        cx, cy, tx, ty, nx, ny = self.frame_at(s)
        px, py = cx + n * nx, cy + n * ny
        # 基向量
        x_axis = Vector((nx, ny, 0.0))
        y_axis = Vector((-tx, -ty, 0.0))
        z_axis = Vector((0.0, 0.0, 1.0))
        rot_base = Matrix((
            (x_axis.x, y_axis.x, z_axis.x, 0.0),
            (x_axis.y, y_axis.y, z_axis.y, 0.0),
            (x_axis.z, y_axis.z, z_axis.z, 0.0),
            (0.0, 0.0, 0.0, 1.0),
        ))
        if abs(yaw_offset_deg) > 1e-6:
            rot_yaw = Matrix.Rotation(math.radians(yaw_offset_deg), 4, "Z")
            rot_base = rot_base @ rot_yaw
        trans = Matrix.Translation(Vector((px, py, z)))
        return trans @ rot_base


# ---------------------------------------------------------------------------
# 贴图解析与 Blender 5.2 PBR 材质库
# ---------------------------------------------------------------------------
class MaterialLibrary:
    """兼容 manifest / 目录文件 / 程序化兜底的 PBR 材质管理器。"""

    def __init__(self, layout: dict[str, Any], textures_dir: Path | None) -> None:
        self.swatches: dict[str, str] = dict(DEFAULT_SWATCHES)
        self.swatches.update(layout.get("color_swatches_real_photo_hex", {}))
        self.textures_dir: Path | None = Path(textures_dir) if textures_dir else None
        self.manifest: dict[str, Any] = self._load_manifest()
        self.materials: dict[str, bpy.types.Material] = {}
        self.image_cache: dict[str, bpy.types.Image] = {}
        self.texture_usage: dict[str, str] = {}

    def _load_manifest(self) -> dict[str, Any]:
        if not self.textures_dir:
            return {}
        mpath = self.textures_dir / "texture_manifest.json"
        if not mpath.is_file():
            return {}
        try:
            raw = json.loads(mpath.read_text(encoding="utf-8"))
        except Exception:
            return {}
        if isinstance(raw, dict):
            if "textures" in raw and isinstance(raw["textures"], dict):
                return raw["textures"]
            if "entries" in raw and isinstance(raw["entries"], list):
                out: dict[str, Any] = {}
                for item in raw["entries"]:
                    if isinstance(item, dict):
                        k = item.get("key") or item.get("tex_key") or item.get("id")
                        if k:
                            out[str(k)] = item
                return out
            return raw
        return {}

    def _resolve_path(self, p_str: str | None) -> Path | None:
        if not p_str:
            return None
        p = Path(p_str)
        if p.is_file():
            return p
        if self.textures_dir:
            c1 = self.textures_dir / p_str
            if c1.is_file():
                return c1
            c2 = self.textures_dir.parent / p_str
            if c2.is_file():
                return c2
        return None

    def resolve_textures(self, tex_key: str) -> dict[str, Path | None]:
        """查找某个 tex_key 对应的 color / rough / bump / normal / alpha 贴图路径。"""
        res: dict[str, Path | None] = {
            "color": None,
            "rough": None,
            "bump": None,
            "normal": None,
            "alpha": None,
        }
        entry = self.manifest.get(tex_key)
        if isinstance(entry, str):
            res["color"] = self._resolve_path(entry)
        elif isinstance(entry, dict):
            for ck in ("color", "albedo", "base_color", "diffuse", "file", "path"):
                if not res["color"] and entry.get(ck):
                    res["color"] = self._resolve_path(str(entry[ck]))
            for rk in ("rough", "roughness"):
                if not res["rough"] and entry.get(rk):
                    res["rough"] = self._resolve_path(str(entry[rk]))
            for bk in ("bump", "height"):
                if not res["bump"] and entry.get(bk):
                    res["bump"] = self._resolve_path(str(entry[bk]))
            for nk in ("normal", "normal_map"):
                if not res["normal"] and entry.get(nk):
                    res["normal"] = self._resolve_path(str(entry[nk]))
            for ak in ("alpha", "opacity", "mask"):
                if not res["alpha"] and entry.get(ak):
                    res["alpha"] = self._resolve_path(str(entry[ak]))

        if self.textures_dir and self.textures_dir.is_dir():
            if not res["color"]:
                for suffix in (".png", "_color.png", "_albedo.png", "_basecolor.png", ".jpg", ".jpeg"):
                    cand = self.textures_dir / f"{tex_key}{suffix}"
                    if cand.is_file():
                        res["color"] = cand
                        break
            if not res["rough"]:
                for suffix in ("_rough.png", "_roughness.png"):
                    cand = self.textures_dir / f"{tex_key}{suffix}"
                    if cand.is_file():
                        res["rough"] = cand
                        break
            if not res["bump"]:
                for suffix in ("_bump.png", "_height.png"):
                    cand = self.textures_dir / f"{tex_key}{suffix}"
                    if cand.is_file():
                        res["bump"] = cand
                        break
            if not res["normal"]:
                cand = self.textures_dir / f"{tex_key}_normal.png"
                if cand.is_file():
                    res["normal"] = cand
            if not res["alpha"]:
                for suffix in ("_alpha.png", "_opacity.png"):
                    cand = self.textures_dir / f"{tex_key}{suffix}"
                    if cand.is_file():
                        res["alpha"] = cand
                        break
        return res

    def load_image(self, path: Path, non_color: bool = False) -> bpy.types.Image:
        cache_key = f"{path.resolve()}::{int(non_color)}"
        if cache_key in self.image_cache:
            return self.image_cache[cache_key]
        img = bpy.data.images.load(str(path), check_existing=True)
        try:
            img.colorspace_settings.name = "Non-Color" if non_color else "sRGB"
        except Exception:
            pass
        self.image_cache[cache_key] = img
        return img

    def get_image_aspect(self, tex_key: str) -> float | None:
        paths = self.resolve_textures(tex_key)
        if not paths["color"]:
            return None
        img = self.load_image(paths["color"], non_color=False)
        w, h = img.size[0], img.size[1]
        if w > 0 and h > 0:
            return float(w) / float(h)
        return None

    def _new_mat(self, name: str) -> tuple[bpy.types.Material, bpy.types.NodeTree, bpy.types.Node]:
        mat = bpy.data.materials.new(name=name)
        if mat.node_tree is None:
            mat.use_nodes = True
        nt = mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        out.location = (520, 0)
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.location = (180, 0)
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
        return mat, nt, bsdf

    def _add_procedural_micro(
        self,
        nt: bpy.types.NodeTree,
        bsdf: bpy.types.Node,
        base_rgba: tuple[float, float, float, float],
        roughness: float,
        noise_scale: float = 18.0,
        color_var: float = 0.08,
        bump_strength: float = 0.10,
    ) -> None:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        tc.location = (-720, -120)
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.location = (-480, -120)
        noise.inputs["Scale"].default_value = noise_scale
        noise.inputs["Detail"].default_value = 6.0
        noise.inputs["Roughness"].default_value = 0.65
        nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])

        dark = (
            max(0.0, base_rgba[0] * (1.0 - color_var)),
            max(0.0, base_rgba[1] * (1.0 - color_var)),
            max(0.0, base_rgba[2] * (1.0 - color_var)),
            1.0,
        )
        light = (
            min(1.0, base_rgba[0] * (1.0 + color_var)),
            min(1.0, base_rgba[1] * (1.0 + color_var)),
            min(1.0, base_rgba[2] * (1.0 + color_var)),
            1.0,
        )
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.location = (-160, 120)
        mix.inputs["A"].default_value = dark
        mix.inputs["B"].default_value = light
        nt.links.new(noise.outputs["Fac"], mix.inputs["Factor"])
        nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])

        rmap = nt.nodes.new("ShaderNodeMapRange")
        rmap.location = (-160, -100)
        rmap.inputs["To Min"].default_value = max(0.04, roughness - 0.12)
        rmap.inputs["To Max"].default_value = min(0.98, roughness + 0.12)
        nt.links.new(noise.outputs["Fac"], rmap.inputs["Value"])
        nt.links.new(rmap.outputs["Result"], bsdf.inputs["Roughness"])

        if bump_strength > 0.0:
            bump = nt.nodes.new("ShaderNodeBump")
            bump.location = (-120, -320)
            bump.inputs["Strength"].default_value = bump_strength
            bump.inputs["Distance"].default_value = 0.008
            nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    def get_pbr(
        self,
        mat_name: str,
        tex_key: str | None,
        fallback_hex: str,
        *,
        roughness: float = 0.55,
        metallic: float = 0.0,
        specular: float = 0.45,
        bump_strength: float = 0.20,
        noise_scale: float = 18.0,
        color_var: float = 0.08,
        uv_scale: tuple[float, float] = (1.0, 1.0),
        coat_weight: float = 0.0,
        coat_roughness: float | None = None,
        roughness_range: tuple[float, float] | None = None,
        color_mult: tuple[float, float, float] | None = None,
        grime_strength: float = 0.0,
    ) -> bpy.types.Material:
        if mat_name in self.materials:
            return self.materials[mat_name]

        mat, nt, bsdf = self._new_mat(mat_name)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = specular
        if coat_weight > 0.0 and "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat_weight
            if coat_roughness is not None and "Coat Roughness" in bsdf.inputs:
                bsdf.inputs["Coat Roughness"].default_value = coat_roughness

        rgba = hex_to_rgba(fallback_hex)
        paths = self.resolve_textures(tex_key) if tex_key else {}
        has_color = bool(paths.get("color"))

        if tex_key:
            self.texture_usage[tex_key] = "loaded" if has_color else "fallback"

        if has_color:
            tc = nt.nodes.new("ShaderNodeTexCoord")
            tc.location = (-780, 0)
            mapping = nt.nodes.new("ShaderNodeMapping")
            mapping.location = (-580, 0)
            mapping.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
            nt.links.new(tc.outputs["UV"], mapping.inputs["Vector"])

            tex_c = nt.nodes.new("ShaderNodeTexImage")
            tex_c.location = (-320, 220)
            tex_c.image = self.load_image(paths["color"], non_color=False)
            nt.links.new(mapping.outputs["Vector"], tex_c.inputs["Vector"])

            color_out = tex_c.outputs["Color"]
            if color_mult is not None:
                mul_c = nt.nodes.new("ShaderNodeMix")
                mul_c.data_type = "RGBA"
                mul_c.blend_type = "MULTIPLY"
                mul_c.location = (-80, 240)
                mul_c.inputs[0].default_value = 1.0
                mul_c.inputs[7].default_value = (
                    color_mult[0],
                    color_mult[1],
                    color_mult[2],
                    1.0,
                )
                nt.links.new(color_out, mul_c.inputs[6])
                color_out = mul_c.outputs[2]

            grime_noise = None
            if grime_strength > 0.0:
                grime_noise = nt.nodes.new("ShaderNodeTexNoise")
                grime_noise.location = (-480, 420)
                grime_noise.inputs["Scale"].default_value = max(2.2, noise_scale * 0.22)
                grime_noise.inputs["Detail"].default_value = 6.0
                grime_noise.inputs["Roughness"].default_value = 0.68
                nt.links.new(tc.outputs["Object"], grime_noise.inputs["Vector"])

                g_map = nt.nodes.new("ShaderNodeMapRange")
                g_map.location = (-280, 420)
                g_map.inputs["From Min"].default_value = 0.28
                g_map.inputs["From Max"].default_value = 0.78
                g_map.inputs["To Min"].default_value = 0.0
                g_map.inputs["To Max"].default_value = min(0.85, grime_strength)
                nt.links.new(grime_noise.outputs["Fac"], g_map.inputs["Value"])

                mix_g = nt.nodes.new("ShaderNodeMix")
                mix_g.data_type = "RGBA"
                mix_g.blend_type = "MULTIPLY"
                mix_g.location = (30, 240)
                mix_g.inputs[7].default_value = (0.48, 0.47, 0.43, 1.0)
                nt.links.new(g_map.outputs["Result"], mix_g.inputs[0])
                nt.links.new(color_out, mix_g.inputs[6])
                color_out = mix_g.outputs[2]

            nt.links.new(color_out, bsdf.inputs["Base Color"])

            if paths.get("rough"):
                tex_r = nt.nodes.new("ShaderNodeTexImage")
                tex_r.location = (-320, -40)
                tex_r.image = self.load_image(paths["rough"], non_color=True)
                nt.links.new(mapping.outputs["Vector"], tex_r.inputs["Vector"])
                r_src = tex_r.outputs["Color"]
                if roughness_range is not None:
                    r_rng = nt.nodes.new("ShaderNodeMapRange")
                    r_rng.location = (-130, -40)
                    r_rng.inputs["From Min"].default_value = 0.0
                    r_rng.inputs["From Max"].default_value = 1.0
                    r_rng.inputs["To Min"].default_value = roughness_range[0]
                    r_rng.inputs["To Max"].default_value = roughness_range[1]
                    nt.links.new(r_src, r_rng.inputs["Value"])
                    r_src = r_rng.outputs["Result"]
                if grime_noise is not None:
                    r_add = nt.nodes.new("ShaderNodeMath")
                    r_add.operation = "MULTIPLY_ADD"
                    r_add.use_clamp = True
                    r_add.location = (-10, -40)
                    r_add.inputs[1].default_value = 0.14 * grime_strength / 0.25
                    nt.links.new(grime_noise.outputs["Fac"], r_add.inputs[0])
                    nt.links.new(r_src, r_add.inputs[2])
                    nt.links.new(r_add.outputs["Value"], bsdf.inputs["Roughness"])
                else:
                    nt.links.new(r_src, bsdf.inputs["Roughness"])
            elif grime_noise is not None:
                rmap = nt.nodes.new("ShaderNodeMapRange")
                rmap.location = (-60, -40)
                rmap.inputs["To Min"].default_value = max(0.08, roughness - 0.10)
                rmap.inputs["To Max"].default_value = min(0.96, roughness + 0.12)
                nt.links.new(grime_noise.outputs["Fac"], rmap.inputs["Value"])
                nt.links.new(rmap.outputs["Result"], bsdf.inputs["Roughness"])

            if paths.get("normal"):
                tex_n = nt.nodes.new("ShaderNodeTexImage")
                tex_n.location = (-320, -320)
                tex_n.image = self.load_image(paths["normal"], non_color=True)
                nt.links.new(mapping.outputs["Vector"], tex_n.inputs["Vector"])
                nmap = nt.nodes.new("ShaderNodeNormalMap")
                nmap.location = (-40, -320)
                nmap.inputs["Strength"].default_value = max(0.3, bump_strength * 2.5)
                nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
                nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
            elif paths.get("bump"):
                tex_b = nt.nodes.new("ShaderNodeTexImage")
                tex_b.location = (-320, -320)
                tex_b.image = self.load_image(paths["bump"], non_color=True)
                nt.links.new(mapping.outputs["Vector"], tex_b.inputs["Vector"])
                bump = nt.nodes.new("ShaderNodeBump")
                bump.location = (-40, -320)
                bump.inputs["Strength"].default_value = bump_strength
                bump.inputs["Distance"].default_value = 0.012
                nt.links.new(tex_b.outputs["Color"], bump.inputs["Height"])
                nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        else:
            self._add_procedural_micro(
                nt,
                bsdf,
                rgba,
                roughness=roughness,
                noise_scale=noise_scale,
                color_var=color_var,
                bump_strength=bump_strength,
            )

        self.materials[mat_name] = mat
        return mat

    def get_sign(
        self,
        mat_name: str,
        tex_key: str,
        fallback_hex: str,
        *,
        roughness: float = 0.34,
        metallic: float = 0.08,
    ) -> bpy.types.Material:
        if mat_name in self.materials:
            return self.materials[mat_name]

        mat, nt, bsdf = self._new_mat(mat_name)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = 0.18
            bsdf.inputs["Coat Roughness"].default_value = 0.22

        paths = self.resolve_textures(tex_key)
        has_color = bool(paths.get("color"))
        self.texture_usage[tex_key] = "loaded" if has_color else "fallback"

        if has_color:
            tc = nt.nodes.new("ShaderNodeTexCoord")
            tc.location = (-620, 0)
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.location = (-340, 140)
            tex.extension = "EXTEND"
            tex.image = self.load_image(paths["color"], non_color=False)
            nt.links.new(tc.outputs["UV"], tex.inputs["Vector"])
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

            if paths.get("rough"):
                tex_r = nt.nodes.new("ShaderNodeTexImage")
                tex_r.location = (-340, -120)
                tex_r.extension = "EXTEND"
                tex_r.image = self.load_image(paths["rough"], non_color=True)
                nt.links.new(tc.outputs["UV"], tex_r.inputs["Vector"])
                nt.links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])

            if paths.get("bump"):
                tex_b = nt.nodes.new("ShaderNodeTexImage")
                tex_b.location = (-340, -360)
                tex_b.extension = "EXTEND"
                tex_b.image = self.load_image(paths["bump"], non_color=True)
                nt.links.new(tc.outputs["UV"], tex_b.inputs["Vector"])
                bump = nt.nodes.new("ShaderNodeBump")
                bump.location = (-60, -360)
                bump.inputs["Strength"].default_value = 0.14
                bump.inputs["Distance"].default_value = 0.008
                nt.links.new(tex_b.outputs["Color"], bump.inputs["Height"])
                nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

            alpha_p = paths.get("alpha")
            if alpha_p:
                if hasattr(mat, "surface_render_method"):
                    mat.surface_render_method = "DITHERED"
                if alpha_p.resolve() == paths["color"].resolve():
                    nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
                else:
                    tex_a = nt.nodes.new("ShaderNodeTexImage")
                    tex_a.location = (-340, -580)
                    tex_a.extension = "EXTEND"
                    tex_a.image = self.load_image(alpha_p, non_color=True)
                    nt.links.new(tc.outputs["UV"], tex_a.inputs["Vector"])
                    nt.links.new(tex_a.outputs["Color"], bsdf.inputs["Alpha"])
        else:
            bsdf.inputs["Base Color"].default_value = hex_to_rgba(fallback_hex)

        self.materials[mat_name] = mat
        return mat

    def get_chainlink(self, mat_name: str = "M_NG_D01_Chainlink") -> bpy.types.Material:
        """高透 Alpha 细菱形黑铁丝网材质：支持 RGBA/独立 Alpha 贴图与程序化 45° 细菱形镂空兜底。"""
        if mat_name in self.materials:
            return self.materials[mat_name]

        mat, nt, bsdf = self._new_mat(mat_name)
        bsdf.inputs["Base Color"].default_value = hex_to_rgba("#1A1C1C")
        bsdf.inputs["Metallic"].default_value = 0.72
        bsdf.inputs["Roughness"].default_value = 0.46

        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "DITHERED"

        tex_key = "tex_black_chainlink_alpha"
        paths = self.resolve_textures(tex_key)
        has_img = bool(paths.get("color") or paths.get("alpha"))
        self.texture_usage[tex_key] = "loaded" if has_img else "fallback"

        tc = nt.nodes.new("ShaderNodeTexCoord")
        tc.location = (-900, 0)

        if has_img:
            mapping = nt.nodes.new("ShaderNodeMapping")
            mapping.location = (-680, 0)
            nt.links.new(tc.outputs["UV"], mapping.inputs["Vector"])

            color_p = paths.get("color")
            alpha_p = paths.get("alpha")
            tex_c = None

            if color_p:
                img_c = self.load_image(color_p, non_color=False)
                tex_c = nt.nodes.new("ShaderNodeTexImage")
                tex_c.location = (-360, 220)
                tex_c.image = img_c
                nt.links.new(mapping.outputs["Vector"], tex_c.inputs["Vector"])
                nt.links.new(tex_c.outputs["Color"], bsdf.inputs["Base Color"])

            # 关键：当 alpha 与 color 为同一张 RGBA 贴图时，必须接 tex_c.outputs["Alpha"]，
            # 绝不能接其黑色 RGB 颜色通道！
            if alpha_p and color_p and alpha_p.resolve() == color_p.resolve() and tex_c is not None:
                nt.links.new(tex_c.outputs["Alpha"], bsdf.inputs["Alpha"])
            elif alpha_p:
                img_a = self.load_image(alpha_p, non_color=True)
                tex_a = nt.nodes.new("ShaderNodeTexImage")
                tex_a.location = (-360, -80)
                tex_a.image = img_a
                nt.links.new(mapping.outputs["Vector"], tex_a.inputs["Vector"])
                if img_a.channels == 4 and img_a.depth == 32:
                    nt.links.new(tex_a.outputs["Alpha"], bsdf.inputs["Alpha"])
                else:
                    nt.links.new(tex_a.outputs["Color"], bsdf.inputs["Alpha"])
            elif tex_c is not None:
                nt.links.new(tex_c.outputs["Alpha"], bsdf.inputs["Alpha"])

            if paths.get("rough"):
                tex_r = nt.nodes.new("ShaderNodeTexImage")
                tex_r.location = (-360, -340)
                tex_r.image = self.load_image(paths["rough"], non_color=True)
                nt.links.new(mapping.outputs["Vector"], tex_r.inputs["Vector"])
                nt.links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])

            if paths.get("bump"):
                tex_b = nt.nodes.new("ShaderNodeTexImage")
                tex_b.location = (-360, -580)
                tex_b.image = self.load_image(paths["bump"], non_color=True)
                nt.links.new(mapping.outputs["Vector"], tex_b.inputs["Vector"])
                bump = nt.nodes.new("ShaderNodeBump")
                bump.location = (-80, -520)
                bump.inputs["Strength"].default_value = 0.16
                bump.inputs["Distance"].default_value = 0.006
                nt.links.new(tex_b.outputs["Color"], bump.inputs["Height"])
                nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        else:
            # 程序化 45° 细菱形铁丝网（~88% 透空率，清晰透见泰山24栋白砖墙）
            rot = nt.nodes.new("ShaderNodeVectorRotate")
            rot.rotation_type = "Z_AXIS"
            rot.location = (-680, 0)
            rot.inputs["Angle"].default_value = math.radians(45.0)
            nt.links.new(tc.outputs["UV"], rot.inputs["Vector"])

            sep = nt.nodes.new("ShaderNodeSeparateXYZ")
            sep.location = (-480, 0)
            nt.links.new(rot.outputs["Vector"], sep.inputs["Vector"])

            # 1 UV 单位 = 0.75 m，每米约 14 个菱形孔（~7 cm 孔距）
            freq = 10.5

            def _wire_axis(inp_sock: bpy.types.NodeSocket, y_off: float) -> bpy.types.NodeSocket:
                mul = nt.nodes.new("ShaderNodeMath")
                mul.operation = "MULTIPLY"
                mul.location = (-280, y_off)
                mul.inputs[1].default_value = freq
                nt.links.new(inp_sock, mul.inputs[0])

                frac = nt.nodes.new("ShaderNodeMath")
                frac.operation = "FRACT"
                frac.location = (-120, y_off)
                nt.links.new(mul.outputs["Value"], frac.inputs[0])

                sub = nt.nodes.new("ShaderNodeMath")
                sub.operation = "SUBTRACT"
                sub.location = (40, y_off)
                sub.inputs[1].default_value = 0.5
                nt.links.new(frac.outputs["Value"], sub.inputs[0])

                absv = nt.nodes.new("ShaderNodeMath")
                absv.operation = "ABSOLUTE"
                absv.location = (180, y_off)
                nt.links.new(sub.outputs["Value"], absv.inputs[0])

                # 细铁丝线宽约占周期 6.5%（两侧各 0.032）
                gt = nt.nodes.new("ShaderNodeMath")
                gt.operation = "GREATER_THAN"
                gt.location = (320, y_off)
                gt.inputs[1].default_value = 0.455
                nt.links.new(absv.outputs["Value"], gt.inputs[0])
                return gt.outputs["Value"]

            w_x = _wire_axis(sep.outputs["X"], 140)
            w_y = _wire_axis(sep.outputs["Y"], -140)

            comb = nt.nodes.new("ShaderNodeMath")
            comb.operation = "MAXIMUM"
            comb.location = (460, 0)
            nt.links.new(w_x, comb.inputs[0])
            nt.links.new(w_y, comb.inputs[1])

            bsdf.location = (680, 0)
            nt.nodes["Material Output"].location = (980, 0)
            nt.links.new(comb.outputs["Value"], bsdf.inputs["Alpha"])

        self.materials[mat_name] = mat
        return mat

    def get_canopy_glass(self, mat_name: str = "M_NG_D05_LaminatedGlass") -> bpy.types.Material:
        """浅青半透明夹胶玻璃顶板：真实透明折射+轻微室外灰尘粗糙度变化与极轻落叶/水痕污迹层次。"""
        if mat_name in self.materials:
            return self.materials[mat_name]

        mat = bpy.data.materials.new(name=mat_name)
        if mat.node_tree is None:
            mat.use_nodes = True
        nt = mat.node_tree
        nt.nodes.clear()

        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"

        out = nt.nodes.new("ShaderNodeOutputMaterial")
        out.location = (740, 0)

        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.location = (180, 120)
        bsdf.inputs["Base Color"].default_value = hex_to_rgba("#BBDCD7")
        bsdf.inputs["Roughness"].default_value = 0.16
        bsdf.inputs["IOR"].default_value = 1.52
        bsdf.inputs["Alpha"].default_value = 0.46
        if "Transmission Weight" in bsdf.inputs:
            bsdf.inputs["Transmission Weight"].default_value = 0.78
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.65

        tex_key = "tex_canopy_frosted_glass"
        paths = self.resolve_textures(tex_key)
        has_img = bool(paths.get("color"))
        self.texture_usage[tex_key] = "loaded" if has_img else "fallback"

        tc = nt.nodes.new("ShaderNodeTexCoord")
        tc.location = (-920, 140)

        # 轻微室外灰尘/雨渍粗糙度与落叶污迹遮罩（基于对象空间，避免块间重复平铺）
        dust_noise = nt.nodes.new("ShaderNodeTexNoise")
        dust_noise.location = (-660, -40)
        dust_noise.inputs["Scale"].default_value = 1.8
        dust_noise.inputs["Detail"].default_value = 6.0
        dust_noise.inputs["Roughness"].default_value = 0.68
        nt.links.new(tc.outputs["Object"], dust_noise.inputs["Vector"])

        # 极轻落叶/水痕斑点层（沿排水方向略微拉伸的微斑点，仅占表面 ~8% 轻污层次）
        map_streak = nt.nodes.new("ShaderNodeMapping")
        map_streak.location = (-720, -280)
        map_streak.inputs["Scale"].default_value = (2.6, 5.2, 2.0)
        nt.links.new(tc.outputs["Object"], map_streak.inputs["Vector"])

        leaf_noise = nt.nodes.new("ShaderNodeTexNoise")
        leaf_noise.location = (-500, -280)
        leaf_noise.inputs["Scale"].default_value = 3.6
        leaf_noise.inputs["Detail"].default_value = 7.0
        leaf_noise.inputs["Roughness"].default_value = 0.72
        nt.links.new(map_streak.outputs["Vector"], leaf_noise.inputs["Vector"])

        stain_mask = nt.nodes.new("ShaderNodeMapRange")
        stain_mask.location = (-280, -260)
        stain_mask.inputs["From Min"].default_value = 0.50
        stain_mask.inputs["From Max"].default_value = 0.78
        stain_mask.inputs["To Min"].default_value = 0.0
        stain_mask.inputs["To Max"].default_value = 0.34
        nt.links.new(leaf_noise.outputs["Fac"], stain_mask.inputs["Value"])

        if has_img:
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.location = (-580, 260)
            tex.image = self.load_image(paths["color"], non_color=False)
            nt.links.new(tc.outputs["UV"], tex.inputs["Vector"])
            mix_c = nt.nodes.new("ShaderNodeMix")
            mix_c.data_type = "RGBA"
            mix_c.location = (-300, 260)
            mix_c.inputs[0].default_value = 0.45
            mix_c.inputs[6].default_value = hex_to_rgba("#B8DCD8")
            nt.links.new(tex.outputs["Color"], mix_c.inputs[7])
            glass_col_out = mix_c.outputs[2]
        else:
            mix_c = nt.nodes.new("ShaderNodeMix")
            mix_c.data_type = "RGBA"
            mix_c.location = (-300, 260)
            mix_c.inputs[6].default_value = hex_to_rgba("#AECFC9")
            mix_c.inputs[7].default_value = hex_to_rgba("#C4E2DD")
            nt.links.new(dust_noise.outputs["Fac"], mix_c.inputs[0])
            glass_col_out = mix_c.outputs[2]

        # 叠加极轻室外灰尘水痕/零星枯叶褐灰印迹（不再一尘不染）
        mix_stain = nt.nodes.new("ShaderNodeMix")
        mix_stain.data_type = "RGBA"
        mix_stain.location = (-40, 220)
        mix_stain.inputs[7].default_value = hex_to_rgba("#6A6454")
        nt.links.new(stain_mask.outputs["Result"], mix_stain.inputs[0])
        nt.links.new(glass_col_out, mix_stain.inputs[6])
        nt.links.new(mix_stain.outputs[2], bsdf.inputs["Base Color"])

        # 粗糙度在 0.14..0.48 间自然微脏起伏，灰尘水痕处略显雾面漫反射
        rmap = nt.nodes.new("ShaderNodeMapRange")
        rmap.location = (-280, -20)
        rmap.inputs["From Min"].default_value = 0.24
        rmap.inputs["From Max"].default_value = 0.76
        rmap.inputs["To Min"].default_value = 0.14
        rmap.inputs["To Max"].default_value = 0.36
        nt.links.new(dust_noise.outputs["Fac"], rmap.inputs["Value"])

        r_add = nt.nodes.new("ShaderNodeMath")
        r_add.operation = "MULTIPLY_ADD"
        r_add.use_clamp = True
        r_add.location = (-40, -40)
        r_add.inputs[1].default_value = 0.36
        nt.links.new(stain_mask.outputs["Result"], r_add.inputs[0])
        nt.links.new(rmap.outputs["Result"], r_add.inputs[2])
        nt.links.new(r_add.outputs["Value"], bsdf.inputs["Roughness"])

        # 极轻颗粒灰尘微凹凸
        dust_bump = nt.nodes.new("ShaderNodeBump")
        dust_bump.location = (-40, -420)
        dust_bump.inputs["Strength"].default_value = 0.032
        dust_bump.inputs["Distance"].default_value = 0.004
        nt.links.new(leaf_noise.outputs["Fac"], dust_bump.inputs["Height"])
        nt.links.new(dust_bump.outputs["Normal"], bsdf.inputs["Normal"])

        # 污迹处微升不透明度（0.46 -> 0.62），保持整体通透青玻璃质感
        a_add = nt.nodes.new("ShaderNodeMath")
        a_add.operation = "MULTIPLY_ADD"
        a_add.use_clamp = True
        a_add.location = (-40, -240)
        a_add.inputs[1].default_value = 0.48
        a_add.inputs[2].default_value = 0.46
        nt.links.new(stain_mask.outputs["Result"], a_add.inputs[0])
        nt.links.new(a_add.outputs["Value"], bsdf.inputs["Alpha"])

        transp = nt.nodes.new("ShaderNodeBsdfTransparent")
        transp.location = (180, -200)
        transp.inputs["Color"].default_value = hex_to_rgba("#D2E9E4")

        lp = nt.nodes.new("ShaderNodeLightPath")
        lp.location = (180, 380)

        mix_s = nt.nodes.new("ShaderNodeMixShader")
        mix_s.location = (480, 40)
        nt.links.new(lp.outputs["Is Shadow Ray"], mix_s.inputs["Fac"])
        nt.links.new(bsdf.outputs["BSDF"], mix_s.inputs[1])
        nt.links.new(transp.outputs["BSDF"], mix_s.inputs[2])
        nt.links.new(mix_s.outputs["Shader"], out.inputs["Surface"])

        self.materials[mat_name] = mat
        return mat

    def get_acrylic_wing(self, mat_name: str = "M_NG_D06_AcrylicWing") -> bpy.types.Material:
        if mat_name in self.materials:
            return self.materials[mat_name]
        mat = bpy.data.materials.new(name=mat_name)
        if mat.node_tree is None:
            mat.use_nodes = True
        nt = mat.node_tree
        nt.nodes.clear()
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"

        out = nt.nodes.new("ShaderNodeOutputMaterial")
        out.location = (560, 0)
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.location = (40, 100)
        bsdf.inputs["Base Color"].default_value = hex_to_rgba("#DCEAF0")
        bsdf.inputs["Roughness"].default_value = 0.06
        bsdf.inputs["IOR"].default_value = 1.49
        bsdf.inputs["Alpha"].default_value = 0.34
        if "Transmission Weight" in bsdf.inputs:
            bsdf.inputs["Transmission Weight"].default_value = 0.90

        transp = nt.nodes.new("ShaderNodeBsdfTransparent")
        transp.location = (40, -180)
        transp.inputs["Color"].default_value = hex_to_rgba("#EEF6FA")

        lp = nt.nodes.new("ShaderNodeLightPath")
        lp.location = (40, 320)

        mix_s = nt.nodes.new("ShaderNodeMixShader")
        mix_s.location = (340, 20)
        nt.links.new(lp.outputs["Is Shadow Ray"], mix_s.inputs["Fac"])
        nt.links.new(bsdf.outputs["BSDF"], mix_s.inputs[1])
        nt.links.new(transp.outputs["BSDF"], mix_s.inputs[2])
        nt.links.new(mix_s.outputs["Shader"], out.inputs["Surface"])

        self.materials[mat_name] = mat
        return mat

    def get_emissive(
        self, mat_name: str, hex_color: str, strength: float = 5.0
    ) -> bpy.types.Material:
        if mat_name in self.materials:
            return self.materials[mat_name]
        mat, _nt, bsdf = self._new_mat(mat_name)
        rgba = hex_to_rgba(hex_color)
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = 0.15
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = rgba
            bsdf.inputs["Emission Strength"].default_value = strength
        self.materials[mat_name] = mat
        return mat


# ---------------------------------------------------------------------------
# 通用 BMesh 几何工具（带规范 UV 与零退化保障）
# ---------------------------------------------------------------------------
def _ensure_uv_layer(bm: bmesh.types.BMesh):
    return bm.loops.layers.uv.verify()


def finalize_bmesh_object(
    name: str,
    bm: bmesh.types.BMesh,
    materials: list[bpy.types.Material],
    parent_col: bpy.types.Collection,
    *,
    matrix_world: Matrix | None = None,
    smooth_flags: list[bool] | None = None,
) -> bpy.types.Object:
    """从 BMesh 生成 Mesh Object 并链接至 parent_col，自动清除退化零面积面。"""
    # 清理极小退化面
    bad_faces = [f for f in bm.faces if f.calc_area() < 1e-8]
    if bad_faces:
        bmesh.ops.delete(bm, geom=bad_faces, context="FACES")

    _ensure_uv_layer(bm)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    for m in materials:
        mesh.materials.append(m)

    if smooth_flags is not None and len(smooth_flags) == len(mesh.polygons):
        for poly, flag in zip(mesh.polygons, smooth_flags):
            poly.use_smooth = flag

    obj = bpy.data.objects.new(name, mesh)
    if matrix_world is not None:
        obj.matrix_world = matrix_world
    parent_col.objects.link(obj)
    return obj


def bm_add_box(
    bm: bmesh.types.BMesh,
    center: Vector,
    size: Vector,
    mat_idx: int = 0,
    *,
    rot: Matrix | None = None,
    uv_scale: float = 1.0,
    bevel_width: float = 0.0,
    smooth: bool = False,
) -> list[bmesh.types.BMFace]:
    """在局部空间添加带物理尺度盒状 UV 的长方体（可选微小倒角）。"""
    sx, sy, sz = float(size.x), float(size.y), float(size.z)
    if sx <= 1e-6 or sy <= 1e-6 or sz <= 1e-6:
        return []
    prev_faces = set(bm.faces)
    mat_scale = Matrix.Diagonal((sx, sy, sz, 1.0))
    mat_rot = rot.to_4x4() if rot is not None else Matrix.Identity(4)
    mat_xf = Matrix.Translation(center) @ mat_rot @ mat_scale
    bmesh.ops.create_cube(bm, size=1.0, matrix=mat_xf)
    faces = [f for f in bm.faces if f not in prev_faces]

    if bevel_width > 0.0:
        edges = list({e for f in faces for e in f.edges})
        bmesh.ops.bevel(
            bm,
            geom=edges,
            offset=min(bevel_width, min(sx, sy, sz) * 0.25),
            segments=1,
            affect="EDGES",
            clamp_overlap=True,
        )
        faces = [f for f in bm.faces if f not in prev_faces and f.is_valid]

    uv_layer = _ensure_uv_layer(bm)
    inv_xf = mat_rot.inverted()
    for f in faces:
        f.material_index = mat_idx
        f.smooth = smooth
        n = (inv_xf.to_3x3() @ f.normal).normalized()
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            p = inv_xf @ (loop.vert.co - center)
            if az >= ax and az >= ay:
                u, v = (p.x + sx * 0.5) * uv_scale, (p.y + sy * 0.5) * uv_scale
            elif ax >= ay:
                u, v = (p.y + sy * 0.5) * uv_scale, (p.z + sz * 0.5) * uv_scale
            else:
                u, v = (p.x + sx * 0.5) * uv_scale, (p.z + sz * 0.5) * uv_scale
            loop[uv_layer].uv = (u, v)
    return faces


def bm_add_cylinder(
    bm: bmesh.types.BMesh,
    p0: Vector,
    p1: Vector,
    r0: float,
    r1: float | None = None,
    *,
    segs: int = 16,
    mat_idx: int = 0,
    cap_ends: bool = True,
    smooth: bool = True,
    uv_scale: float = 1.0,
) -> list[bmesh.types.BMFace]:
    """沿任意两点 p0 -> p1 生成圆管/圆台并赋予柱面 UV。"""
    axis = p1 - p0
    length = axis.length
    if length < 1e-6:
        return []
    r_top = r0 if r1 is None else r1
    z_dir = axis / length
    up_ref = Vector((1.0, 0.0, 0.0)) if abs(z_dir.z) > 0.95 else Vector((0.0, 0.0, 1.0))
    x_dir = up_ref.cross(z_dir).normalized()
    y_dir = z_dir.cross(x_dir).normalized()

    mid = (p0 + p1) * 0.5
    xf = Matrix((
        (x_dir.x, y_dir.x, z_dir.x, mid.x),
        (x_dir.y, y_dir.y, z_dir.y, mid.y),
        (x_dir.z, y_dir.z, z_dir.z, mid.z),
        (0.0, 0.0, 0.0, 1.0),
    ))
    ret = bmesh.ops.create_cone(
        bm,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=segs,
        radius1=r0,
        radius2=r_top,
        depth=length,
        matrix=xf,
    )
    vset = set(ret["verts"])
    faces = [f for f in bm.faces if all(v in vset for v in f.verts)]
    uv_layer = _ensure_uv_layer(bm)
    inv_xf = xf.inverted()
    r_avg = max(1e-4, 0.5 * (r0 + r_top))
    circ = 2.0 * math.pi * r_avg

    for f in faces:
        f.material_index = mat_idx
        f.smooth = smooth
        n_loc = inv_xf.to_3x3() @ f.normal
        is_cap = abs(n_loc.z) > 0.85
        for loop in f.loops:
            pl = inv_xf @ loop.vert.co
            if is_cap:
                loop[uv_layer].uv = (
                    (pl.x / (2.0 * r_avg) + 0.5),
                    (pl.y / (2.0 * r_avg) + 0.5),
                )
            else:
                ang = (math.atan2(pl.y, pl.x) + math.pi) / (2.0 * math.pi)
                loop[uv_layer].uv = (ang * circ * uv_scale, (pl.z + length * 0.5) * uv_scale)
    return faces


def bm_add_sign_panel(
    bm: bmesh.types.BMesh,
    center: Vector,
    width: float,
    height: float,
    thickness: float,
    mat_front: int,
    mat_back: int,
    mat_edge: int,
    *,
    yaw_deg: float = 0.0,
    tilt_x_deg: float = 0.0,
    corner_radius: float = 0.0,
    corner_segs: int = 5,
    uv_rect: tuple[float, float, float, float] = (0.0, 0.0, 1.0, 1.0),
) -> list[bmesh.types.BMFace]:
    """
    在局部系构建正面朝北（+Y）的标牌板件（严格保证不镜像！）：
      - 站在北侧朝南看时，+X(东)在左(u=u0)，-X(西)在右(u=u1)，+Z在上(v=v1)。
      - 支持真实圆角轮廓（corner_radius > 0），正反面 + 侧边独立材质槽。
    """
    hw = width * 0.5
    hh = height * 0.5
    ht = thickness * 0.5
    cr = min(corner_radius, hw * 0.45, hh * 0.45)

    # 逆时针（站在 +Y 朝 -Y 看）的 2D 轮廓点 (lx, lz)
    # 注意：+X 在左，-X 在右，因此逆时针顺序：
    # 左下(+hw,-hh) -> 右下(-hw,-hh) -> 右上(-hw,+hh) -> 左上(+hw,+hh)
    pts_2d: list[tuple[float, float]] = []
    if cr > 1e-4:
        corners = [
            # (cx, cz, start_ang, end_ang) in (u_x = -lx, u_z = lz) plane
            # 更直观：用标准2D (px, pz)，其中 px = -lx（右为正），最后映射 lx = -px
            (-hw + cr, -hh + cr, math.pi, 1.5 * math.pi),      # 左下
            (hw - cr, -hh + cr, 1.5 * math.pi, 2.0 * math.pi),  # 右下
            (hw - cr, hh - cr, 0.0, 0.5 * math.pi),             # 右上
            (-hw + cr, hh - cr, 0.5 * math.pi, math.pi),        # 左上
        ]
        for pcx, pcz, a0, a1 in corners:
            for k in range(corner_segs + 1):
                ang = a0 + (a1 - a0) * (k / corner_segs)
                px = pcx + cr * math.cos(ang)
                pz = pcz + cr * math.sin(ang)
                pts_2d.append((-px, pz))
    else:
        pts_2d = [(hw, -hh), (-hw, -hh), (-hw, hh), (hw, hh)]

    rot = Matrix.Rotation(math.radians(yaw_deg), 4, "Z") @ Matrix.Rotation(
        math.radians(tilt_x_deg), 4, "X"
    )
    xf = Matrix.Translation(center) @ rot

    front_vs = [bm.verts.new(xf @ Vector((lx, ht, lz))) for (lx, lz) in pts_2d]
    back_vs = [bm.verts.new(xf @ Vector((lx, -ht, lz))) for (lx, lz) in pts_2d]

    faces: list[bmesh.types.BMFace] = []
    f_front = bm.faces.new(front_vs)
    f_front.material_index = mat_front
    f_front.smooth = False
    faces.append(f_front)

    f_back = bm.faces.new(list(reversed(back_vs)))
    f_back.material_index = mat_back
    f_back.smooth = False
    faces.append(f_back)

    n_pts = len(pts_2d)
    for i in range(n_pts):
        j = (i + 1) % n_pts
        f_side = bm.faces.new([front_vs[j], front_vs[i], back_vs[i], back_vs[j]])
        f_side.material_index = mat_edge
        f_side.smooth = False
        faces.append(f_side)

    u0, v0, u1, v1 = uv_rect
    uv_layer = _ensure_uv_layer(bm)
    for loop, (lx, lz) in zip(f_front.loops, pts_2d):
        # lx=+hw -> u=u0（左），lx=-hw -> u=u1（右）
        tu = (hw - lx) / width
        tv = (lz + hh) / height
        loop[uv_layer].uv = (u0 + tu * (u1 - u0), v0 + tv * (v1 - v0))
    for loop, (lx, lz) in zip(f_back.loops, reversed(pts_2d)):
        tu = (lx + hw) / width
        tv = (lz + hh) / height
        loop[uv_layer].uv = (tu, tv)
    for f_side in faces[2:]:
        for k, loop in enumerate(f_side.loops):
            loop[uv_layer].uv = ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))[k]
    return faces


def bm_add_disk_sign(
    bm: bmesh.types.BMesh,
    center: Vector,
    radius: float,
    thickness: float,
    mat_front: int,
    mat_back: int,
    mat_edge: int,
    *,
    segs: int = 24,
    yaw_deg: float = 0.0,
) -> list[bmesh.types.BMFace]:
    """圆形标牌（如 tex_sgn07_entry_circle 绿色圆形“入口”标），正面朝北(+Y)不镜像。"""
    ht = thickness * 0.5
    rot = Matrix.Rotation(math.radians(yaw_deg), 4, "Z")
    xf = Matrix.Translation(center) @ rot

    # 站在 +Y 朝 -Y 看：px = -lx（右），pz = lz（上），逆时针绕圆
    pts_2d: list[tuple[float, float]] = []
    for i in range(segs):
        ang = 2.0 * math.pi * i / segs
        px = radius * math.cos(ang)
        pz = radius * math.sin(ang)
        pts_2d.append((-px, pz))

    front_vs = [bm.verts.new(xf @ Vector((lx, ht, lz))) for (lx, lz) in pts_2d]
    back_vs = [bm.verts.new(xf @ Vector((lx, -ht, lz))) for (lx, lz) in pts_2d]

    f_front = bm.faces.new(front_vs)
    f_front.material_index = mat_front
    f_front.smooth = False
    f_back = bm.faces.new(list(reversed(back_vs)))
    f_back.material_index = mat_back
    f_back.smooth = False

    faces = [f_front, f_back]
    for i in range(segs):
        j = (i + 1) % segs
        fs = bm.faces.new([front_vs[j], front_vs[i], back_vs[i], back_vs[j]])
        fs.material_index = mat_edge
        fs.smooth = True
        faces.append(fs)

    uv_layer = _ensure_uv_layer(bm)
    for loop, (lx, lz) in zip(f_front.loops, pts_2d):
        u = 0.5 - lx / (2.0 * radius)
        v = 0.5 + lz / (2.0 * radius)
        loop[uv_layer].uv = (u, v)
    for loop, (lx, lz) in zip(f_back.loops, reversed(pts_2d)):
        u = 0.5 + lx / (2.0 * radius)
        v = 0.5 + lz / (2.0 * radius)
        loop[uv_layer].uv = (u, v)
    for fs in faces[2:]:
        for k, loop in enumerate(fs.loops):
            loop[uv_layer].uv = ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))[k]
    return faces


# ---------------------------------------------------------------------------
# 1. NG_B05_NORTH：西侧北段水泥路缘石与老方砖地台（s=2..30, n=-5.0..-2.0）
# ---------------------------------------------------------------------------
def build_b05_north(
    parent_col: bpy.types.Collection, frame: RoadFrame, matlib: MaterialLibrary
) -> list[bpy.types.Object]:
    objs: list[bpy.types.Object] = []

    mat_curb = matlib.get_pbr(
        "M_NG_B05_GraniteCurb",
        "tex_weathered_granite_curb",
        "#6D6B65",
        roughness=0.88,
        bump_strength=0.34,
        noise_scale=14.0,
        color_var=0.12,
        color_mult=(0.64, 0.63, 0.60),
        grime_strength=0.28,
    )
    mat_brick = matlib.get_pbr(
        "M_NG_B05_RedBrick",
        "tex_red_interlock_brick",
        matlib.swatches["red_brick_sidewalk"],
        roughness=0.84,
        bump_strength=0.30,
        noise_scale=22.0,
        color_var=0.10,
    )
    mat_skirt = matlib.get_pbr(
        "M_NG_B05_ConcreteSkirt",
        None,
        "#5D5B56",
        roughness=0.90,
        bump_strength=0.24,
        noise_scale=10.0,
    )
    # 执勤棚以北（s=2..18.6 m）右前景入口区改旧水泥/深灰老砖铺装衔接，贴合 pair_n2s_t006 实拍
    mat_north_old_pave = matlib.get_pbr(
        "M_NG_B05_NorthOldConcrete",
        "tex_weathered_concrete_plaza",
        "#76736C",
        roughness=0.90,
        bump_strength=0.30,
        noise_scale=12.0,
        color_var=0.10,
        color_mult=(0.76, 0.75, 0.72),
        grime_strength=0.28,
    )

    # ---- (1A) 逐块 1.0 m 倒角风化花岗岩/旧水泥路缘石（n = -2.14 .. -1.98，留出东侧黄线间隙）----
    bm_curb = bmesh.new()
    uv_c = _ensure_uv_layer(bm_curb)
    n_inner = -2.14
    n_outer = -1.98
    chamfer = 0.026
    s_start, s_end = 2.0, 30.0
    n_blocks = int(round(s_end - s_start))  # 28 块，每块 1.0 m
    gap = 0.008

    # 路缘石横截面（逆时针，面向 +s 时）：内底 -> 外底 -> 外肩 -> 外顶倒角 -> 内顶
    def _curb_ring(s_val: float, jitter_z: float = 0.0) -> list[bmesh.types.BMVert]:
        z_top = frame.west_curb_z(s_val) + jitter_z
        z_bot = frame.plaza_z(s_val) - 0.16
        pts = [
            (n_inner, z_bot),
            (n_outer, z_bot),
            (n_outer, z_top - chamfer),
            (n_outer - chamfer, z_top),
            (n_inner, z_top),
        ]
        vs = []
        for nv, zv in pts:
            x, y = frame.sn_xy(s_val, nv)
            vs.append(bm_curb.verts.new(Vector((x, y, zv))))
        return vs

    for i in range(n_blocks):
        s0 = s_start + i + gap * 0.5
        is_last = i == n_blocks - 1
        # 终块严格延伸并截止于 s=30.000 m 且零沉降微差，消除 29.996..30.000 断口并与 2C 坡口零台阶对接
        s1 = s_end if is_last else (s_start + i + 1.0 - gap * 0.5)
        jz = 0.0 if is_last else (0.0025 * math.sin(i * 1.7 + 0.4))
        r0 = _curb_ring(s0, jz)
        r1 = _curb_ring(s1, jz)
        k_len = len(r0)
        # 侧面（沿 s 方向连接）
        for k in range(k_len):
            kn = (k + 1) % k_len
            f = bm_curb.faces.new([r0[k], r0[kn], r1[kn], r1[k]])
            f.material_index = 0
            f.smooth = False
            v_lo = k / k_len
            v_hi = (k + 1) / k_len
            f.loops[0][uv_c].uv = (s0, v_lo)
            f.loops[1][uv_c].uv = (s0, v_hi)
            f.loops[2][uv_c].uv = (s1, v_hi)
            f.loops[3][uv_c].uv = (s1, v_lo)
        # 端帽（呈现清晰 1m 砖缝倒角）
        f_n = bm_curb.faces.new(list(reversed(r0)))
        f_s = bm_curb.faces.new(r1)
        for fe in (f_n, f_s):
            fe.material_index = 0
            fe.smooth = False
            for idx_l, loop in enumerate(fe.loops):
                loop[uv_c].uv = (0.1 * idx_l, 0.2)

    bmesh.ops.recalc_face_normals(bm_curb, faces=bm_curb.faces)
    objs.append(finalize_bmesh_object("NG_B05_NORTH_Curb", bm_curb, [mat_curb], parent_col))

    # ---- (1B) 西侧人行地台（s=2..18.6 旧水泥/深灰老铺装衔接；s=18.6..30 暗锈 6×6 老红方砖）----
    # s = 30.000 m 端面保持严丝齐平不变，红砖段 UV 尺度保持 1.60 m（自动呈现 R3-1 暗锈 6×6 老红方砖）。
    s_split_north = 18.6
    s_list = [2.0, 4.0, 6.0, 8.0, 10.0, 12.0, 14.0, 16.0, s_split_north, 20.0, 22.0, 24.0, 26.0, 28.0, 28.5, 30.0]
    n_list = [-5.00, -4.10, -3.12, -2.14]

    def _west_edge_n(sv: float) -> float:
        """s=28.5..30.0 西外缘由 n=-5.00 平滑线性过渡至 n=-4.80 对齐 2C 外缘。"""
        if sv <= 28.5:
            return -5.00
        if sv >= 30.0:
            return -4.80
        return -5.00 + 0.20 * ((sv - 28.5) / 1.5)

    bm_plat = bmesh.new()
    uv_p = _ensure_uv_layer(bm_plat)
    # 顶面格点与对应实际横向坐标 nv_grid（仅最西列 j=0 在 s=28.5..30.0 收窄至 -4.80）
    nv_grid: list[list[float]] = []
    top_grid: list[list[bmesh.types.BMVert]] = []
    for sv in s_list:
        n_row: list[float] = []
        v_row: list[bmesh.types.BMVert] = []
        for j, nv in enumerate(n_list):
            nv_eff = _west_edge_n(sv) if j == 0 else nv
            n_row.append(nv_eff)
            v_row.append(bm_plat.verts.new(frame.curb_xyz(sv, nv_eff, 0.0)))
        nv_grid.append(n_row)
        top_grid.append(v_row)

    # 棚北 s=2..18.6 铺旧水泥/深灰老铺装（mat_idx=2, UV 2.60 m），棚下及向南 s=18.6..30 保持暗锈 6×6 老红方砖（mat_idx=0, UV 1.60 m）
    brick_uv_scale = 1.0 / 1.60
    north_pave_uv_scale = 1.0 / 2.60
    for i in range(len(s_list) - 1):
        is_north_entry = s_list[i + 1] <= s_split_north + 1e-6
        m_idx = 2 if is_north_entry else 0
        uv_s = north_pave_uv_scale if is_north_entry else brick_uv_scale
        for j in range(len(n_list) - 1):
            v00 = top_grid[i][j]
            v10 = top_grid[i + 1][j]
            v11 = top_grid[i + 1][j + 1]
            v01 = top_grid[i][j + 1]
            f = bm_plat.faces.new([v00, v10, v11, v01])
            f.material_index = m_idx
            f.smooth = False
            f.loops[0][uv_p].uv = (s_list[i] * uv_s, nv_grid[i][j] * uv_s)
            f.loops[1][uv_p].uv = (s_list[i + 1] * uv_s, nv_grid[i + 1][j] * uv_s)
            f.loops[2][uv_p].uv = (s_list[i + 1] * uv_s, nv_grid[i + 1][j + 1] * uv_s)
            f.loops[3][uv_p].uv = (s_list[i] * uv_s, nv_grid[i][j + 1] * uv_s)

    # 外缘 -0.80 m 挡土裙边（西边跟随 -5.00->-4.80 过渡、北端 s=2.0、南端 s=30.000 严实接地）
    skirt_depth = -0.80
    # 西缘（面向西 -n）
    west_bot = [
        bm_plat.verts.new(frame.curb_xyz(s_list[i], nv_grid[i][0], skirt_depth))
        for i in range(len(s_list))
    ]
    for i in range(len(s_list) - 1):
        f = bm_plat.faces.new([top_grid[i][0], west_bot[i], west_bot[i + 1], top_grid[i + 1][0]])
        f.material_index = 1
        f.loops[0][uv_p].uv = (s_list[i], 0.0)
        f.loops[1][uv_p].uv = (s_list[i], skirt_depth)
        f.loops[2][uv_p].uv = (s_list[i + 1], skirt_depth)
        f.loops[3][uv_p].uv = (s_list[i + 1], 0.0)

    # 北端 s = s_list[0] = 2.0（面向北 -t）
    north_bot = [
        bm_plat.verts.new(frame.curb_xyz(s_list[0], nv_grid[0][j], skirt_depth))
        for j in range(len(n_list))
    ]
    for j in range(len(n_list) - 1):
        f = bm_plat.faces.new([top_grid[0][j + 1], north_bot[j + 1], north_bot[j], top_grid[0][j]])
        f.material_index = 1
        for k, lp in enumerate(f.loops):
            lp[uv_p].uv = ((0, 0), (0, -0.8), (1, -0.8), (1, 0))[k]

    # 南端 s = s_list[-1] = 30.000（面向南 +t，n=-4.80..-2.14 对齐 2C 坡口）
    south_bot = [
        bm_plat.verts.new(frame.curb_xyz(s_list[-1], nv_grid[-1][j], skirt_depth))
        for j in range(len(n_list))
    ]
    for j in range(len(n_list) - 1):
        f = bm_plat.faces.new([top_grid[-1][j], south_bot[j], south_bot[j + 1], top_grid[-1][j + 1]])
        f.material_index = 1
        for k, lp in enumerate(f.loops):
            lp[uv_p].uv = ((0, 0), (0, -0.8), (1, -0.8), (1, 0))[k]

    objs.append(
        finalize_bmesh_object(
            "NG_B05_NORTH_BrickPlatform",
            bm_plat,
            [mat_brick, mat_skirt, mat_north_old_pave],
            parent_col,
        )
    )
    return objs


# ---------------------------------------------------------------------------
# 2. NG_D01：西侧高黑铁丝围网（s=2..60, n=-4.95，北段 3.60 m / 南段 3.15 m + 南尾接地踢脚）
# ---------------------------------------------------------------------------
def build_d01_chainlink_fence(
    parent_col: bpy.types.Collection, frame: RoadFrame, matlib: MaterialLibrary
) -> list[bpy.types.Object]:
    mat_steel = matlib.get_pbr(
        "M_NG_D01_BlackFenceSteel",
        None,
        "#1E2020",
        roughness=0.50,
        metallic=0.76,
        bump_strength=0.08,
        noise_scale=28.0,
    )
    mat_kick = matlib.get_pbr(
        "M_NG_D01_BaseKickPlinth",
        "tex_weathered_granite_curb",
        "#54534E",
        roughness=0.90,
        bump_strength=0.34,
        noise_scale=16.0,
        color_mult=(0.52, 0.51, 0.48),
        grime_strength=0.32,
    )
    mat_mesh = matlib.get_chainlink("M_NG_D01_Chainlink")

    n_fence = -4.95
    h_fence_north = 3.78  # R3：北段 s=2..20 m 再抬 +0.18 m（3.60 -> 3.78 m）贴合 ov_n2s_t006 网顶斜线
    h_fence_south = 3.15  # 南段 s=20..60 m 保持 3.15 m（已对齐 ov_n2s_t014 <2%）

    # 每 3.0 m 一根立柱（s = 2, 5, 8, ..., 20, 23, ..., 59, 60）
    post_s = [float(s) for s in range(2, 60, 3)]
    if post_s[-1] < 60.0:
        post_s.append(60.0)

    def _post_h(sv: float) -> float:
        # s=20.0 过渡立柱取北段高度 3.78 m，稳接北段与南段两道上横梁
        return h_fence_north if sv <= 20.0 + 1e-6 else h_fence_south

    def _support_z(sv: float) -> float:
        """围网轴线 n=-4.95 处实际支承高程：s<=26 坐于红砖地台，s>=29 贴合五山地貌，26..29 平滑过渡。"""
        cz = frame.west_curb_z(sv)
        gz = min(cz, frame.west_ground_z(sv))
        if sv <= 26.0:
            return cz
        if sv >= 29.0:
            return gz
        t = (sv - 26.0) / 3.0
        return cz + t * (gz - cz)

    def _add_oriented_box(
        bm_tgt: bmesh.types.BMesh,
        p0: Vector,
        p1: Vector,
        w_n: float,
        h_z: float,
        mat_idx: int,
        trim_ends: float = 0.0,
        uv_scale: float = 1.0,
    ) -> None:
        d_vec = p1 - p0
        seg_len = d_vec.length
        if seg_len <= trim_ends + 1e-4:
            return
        y_dir = d_vec / seg_len
        z_dir = Vector((0.0, 0.0, 1.0))
        x_dir = y_dir.cross(z_dir).normalized()
        z_dir = x_dir.cross(y_dir).normalized()
        mid = (p0 + p1) * 0.5
        xf_r = Matrix((
            (x_dir.x, y_dir.x, z_dir.x, mid.x),
            (x_dir.y, y_dir.y, z_dir.y, mid.y),
            (x_dir.z, y_dir.z, z_dir.z, mid.z),
            (0.0, 0.0, 0.0, 1.0),
        ))
        fs_r = bm_add_box(
            bm_tgt,
            Vector((0.0, 0.0, 0.0)),
            Vector((w_n, seg_len - trim_ends, h_z)),
            mat_idx=mat_idx,
            uv_scale=uv_scale,
        )
        for v in {v for f in fs_r for v in f.verts}:
            v.co = xf_r @ v.co

    # ---- (2A) 方钢立柱（深度下埋）+ 雨帽 + 上/中/随坡下横梁 + 随坡低矮挡边 ----
    bm_frame = bmesh.new()
    for sv in post_s:
        z_curb = frame.west_curb_z(sv)
        z_sup = _support_z(sv)
        xf = frame.local_matrix(sv, n_fence, z_curb)
        ph = _post_h(sv)
        sup_rel = z_sup - z_curb
        embed_z = min(-0.55, sup_rel - 0.55)
        total_h = ph - embed_z
        zc = 0.5 * (embed_z + ph)
        # 60×60 mm 方钢主立柱
        fs_p = bm_add_box(bm_frame, Vector((0.0, 0.0, zc)), Vector((0.06, 0.06, total_h)), mat_idx=0)
        # 顶部雨帽（74×74×22 mm 微倒角）
        fs_cap = bm_add_box(
            bm_frame,
            Vector((0.0, 0.0, ph + 0.011)),
            Vector((0.074, 0.074, 0.022)),
            mat_idx=0,
            bevel_width=0.005,
        )
        # 底座护圈（北段坐于地台面，南段坐于随坡低挡边顶面 sup_rel + 0.06 m）
        fl_z = 0.012 if sv < 29.0 else (sup_rel + 0.068)
        fs_fl = bm_add_box(
            bm_frame, Vector((0.0, 0.0, fl_z)), Vector((0.11, 0.11, 0.024)), mat_idx=0
        )
        for v in {v for f in (fs_p + fs_cap + fs_fl) for v in f.verts}:
            v.co = xf @ v.co

    # 上/中/随坡下 3 道 40×40 mm 方管横梁（顺坡贴地连接相邻立柱）+ 南段随坡低矮挡边
    rail_hw = 0.020
    for i in range(len(post_s) - 1):
        s0, s1 = post_s[i], post_s[i + 1]
        is_north_bay = s1 <= 20.0 + 1e-6
        bay_h = h_fence_north if is_north_bay else h_fence_south
        mid_z = 1.88 if is_north_bay else 1.60
        # 上、中两道横梁按 curb_z 控制顶高一致
        for rz in (mid_z, bay_h - 0.04):
            _add_oriented_box(
                bm_frame,
                frame.curb_xyz(s0, n_fence, rz),
                frame.curb_xyz(s1, n_fence, rz),
                rail_hw * 2.0,
                rail_hw * 2.0,
                mat_idx=0,
                trim_ends=0.055,
            )
        # 随坡贴地下横杆（位于实际支承面 +0.03 m，彻底跟坡收口底缘）
        x0, y0 = frame.sn_xy(s0, n_fence)
        x1, y1 = frame.sn_xy(s1, n_fence)
        z_bot_r0 = _support_z(s0) + 0.03
        z_bot_r1 = _support_z(s1) + 0.03
        _add_oriented_box(
            bm_frame,
            Vector((x0, y0, z_bot_r0)),
            Vector((x1, y1, z_bot_r1)),
            rail_hw * 2.0,
            rail_hw * 2.0,
            mat_idx=0,
            trim_ends=0.055,
        )

        # 南段（s>=29 m，覆盖 s=46.97..59.0 南尾）配随坡连续接地混凝土挡边（地貌 -0.34 m 至 +0.06 m）
        if s1 > 29.0:
            ks0 = max(29.0, s0)
            ks1 = s1
            kx0, ky0 = frame.sn_xy(ks0, n_fence)
            kx1, ky1 = frame.sn_xy(ks1, n_fence)
            kick_h = 0.40
            kick_z0 = _support_z(ks0) + 0.06 - kick_h * 0.5
            kick_z1 = _support_z(ks1) + 0.06 - kick_h * 0.5
            _add_oriented_box(
                bm_frame,
                Vector((kx0, ky0, kick_z0)),
                Vector((kx1, ky1, kick_z1)),
                0.095,
                kick_h,
                mat_idx=1,
                trim_ends=-0.01,
                uv_scale=0.65,
            )

    obj_frame = finalize_bmesh_object(
        "NG_D01_FencePostsAndRails", bm_frame, [mat_steel, mat_kick], parent_col
    )

    # ---- (2B) 柱间高透细菱形黑铁丝网片（全段网底沿实际地貌/铺装埋入 -0.04 m，清零南尾 +0.455 m 悬空！）----
    bm_mesh = bmesh.new()
    uv_m = _ensure_uv_layer(bm_mesh)
    tile_m = 0.56  # 贴图含 8×8 细菱形网孔，1 UV = 0.56 m（单孔 ~7 cm）

    for i in range(len(post_s) - 1):
        s0 = post_s[i] + 0.03
        s1 = post_s[i + 1] - 0.03
        bay_w = max(0.05, s1 - s0)
        is_north_bay = post_s[i + 1] <= 20.0 + 1e-6
        bay_h = h_fence_north if is_north_bay else h_fence_south
        mid_z = 1.88 if is_north_bay else 1.60
        x0, y0 = frame.sn_xy(s0, n_fence)
        x1, y1 = frame.sn_xy(s1, n_fence)
        cz0, cz1 = frame.west_curb_z(s0), frame.west_curb_z(s1)
        # 下片网底沿实际五山地貌/铺装高程下探埋入 -0.04 m（确保南尾 s=46..59 相对地形悬空 <= 0.00 m）
        z_lo0 = _support_z(s0) - 0.04
        z_lo1 = _support_z(s1) - 0.04
        z_mid_dn0, z_mid_dn1 = cz0 + mid_z - 0.02, cz1 + mid_z - 0.02
        z_mid_up0, z_mid_up1 = cz0 + mid_z + 0.02, cz1 + mid_z + 0.02
        z_hi0, z_hi1 = cz0 + bay_h - 0.06, cz1 + bay_h - 0.06

        for za0, za1, zb0, zb1 in (
            (z_lo0, z_lo1, z_mid_dn0, z_mid_dn1),
            (z_mid_up0, z_mid_up1, z_hi0, z_hi1),
        ):
            p00 = Vector((x0, y0, za0))
            p10 = Vector((x1, y1, za1))
            p11 = Vector((x1, y1, zb1))
            p01 = Vector((x0, y0, zb0))
            vs = [
                bm_mesh.verts.new(p00),
                bm_mesh.verts.new(p01),
                bm_mesh.verts.new(p11),
                bm_mesh.verts.new(p10),
            ]
            f = bm_mesh.faces.new(vs)
            f.material_index = 0
            f.smooth = False
            f.loops[0][uv_m].uv = (0.0, (za0 - cz0) / tile_m)
            f.loops[1][uv_m].uv = (0.0, (zb0 - cz0) / tile_m)
            f.loops[2][uv_m].uv = (bay_w / tile_m, (zb1 - cz1) / tile_m)
            f.loops[3][uv_m].uv = (bay_w / tile_m, (za1 - cz1) / tile_m)

    obj_mesh = finalize_bmesh_object("NG_D01_ChainlinkMesh", bm_mesh, [mat_mesh], parent_col)
    return [obj_frame, obj_mesh]


# ---------------------------------------------------------------------------
# 3. NG_D02_A / NG_D02_B：《通告》青蓝立牌 + 校园绿白导视杆
# ---------------------------------------------------------------------------
def build_d02_signs(
    parent_col: bpy.types.Collection, frame: RoadFrame, matlib: MaterialLibrary
) -> list[bpy.types.Object]:
    objs: list[bpy.types.Object] = []

    mat_rust = matlib.get_pbr(
        "M_NG_RustBrownPole",
        "tex_rust_brown_pole",
        matlib.swatches["rust_brown_pole"],
        roughness=0.66,
        metallic=0.58,
        bump_strength=0.16,
        noise_scale=24.0,
    )
    mat_galv = matlib.get_pbr(
        "M_NG_GalvanizedBack",
        None,
        "#9BA0A4",
        roughness=0.40,
        metallic=0.78,
        bump_strength=0.06,
    )
    mat_sgn03 = matlib.get_sign(
        "M_NG_SGN03_Tonggao",
        "tex_sgn03_tonggao_wuleiche",
        matlib.swatches["tonggao_cyan_bg"],
    )
    mat_white_steel = matlib.get_pbr(
        "M_NG_WhitePaintedSteel",
        "tex_white_painted_steel",
        matlib.swatches["white_painted_steel"],
        roughness=0.44,
        metallic=0.22,
        bump_strength=0.08,
    )
    mat_sgn19 = matlib.get_sign(
        "M_NG_SGN19_Wayfind",
        "tex_sgn19_campus_green_wayfind",
        matlib.swatches["wayfind_green_bg"],
    )

    # ---- (3A) NG_D02_A：《通告》青蓝立牌（s=4.35, n=-2.05）----
    s_a, n_a = 4.35, -2.05
    bm_a = bmesh.new()
    # 棕锈圆铁管立柱（高 2.90 m，下埋 -0.25 m，位于牌背 -Y 0.045 m）
    bm_add_cylinder(
        bm_a,
        Vector((0.0, -0.045, -0.25)),
        Vector((0.0, -0.045, 2.90)),
        0.032,
        segs=18,
        mat_idx=0,
    )
    # 柱顶堵头 + 柱脚法兰
    bm_add_cylinder(
        bm_a, Vector((0.0, -0.045, 2.90)), Vector((0.0, -0.045, 2.918)), 0.036, segs=18, mat_idx=0
    )
    bm_add_cylinder(
        bm_a, Vector((0.0, -0.045, 0.0)), Vector((0.0, -0.045, 0.025)), 0.058, segs=18, mat_idx=0
    )
    # 背面双横槽铝条 + 抱箍
    for clamp_z in (2.10, 2.66):
        bm_add_box(bm_a, Vector((0.0, -0.016, clamp_z)), Vector((0.70, 0.022, 0.034)), mat_idx=1)
        bm_add_cylinder(
            bm_a,
            Vector((0.0, -0.045, clamp_z - 0.018)),
            Vector((0.0, -0.045, clamp_z + 0.018)),
            0.039,
            segs=16,
            mat_idx=1,
        )
    # 《通告》牌面（0.78×0.96 m，中心 dz=2.38 m，正面朝北 +Y）
    bm_add_sign_panel(
        bm_a,
        Vector((0.0, 0.006, 2.38)),
        width=0.78,
        height=0.96,
        thickness=0.018,
        mat_front=2,
        mat_back=1,
        mat_edge=1,
        corner_radius=0.012,
    )
    xf_a = frame.local_matrix(s_a, n_a, frame.west_curb_z(s_a))
    objs.append(
        finalize_bmesh_object(
            "NG_D02_A_TonggaoSign",
            bm_a,
            [mat_rust, mat_galv, mat_sgn03],
            parent_col,
            matrix_world=xf_a,
        )
    )

    # ---- (3B) NG_D02_B：白圆杆 + 顶右指1块 + 下左指4块绿白导视箭牌（s=5.40, n=-2.65）----
    s_b, n_b = 5.40, -2.65
    bm_b = bmesh.new()
    # 主白圆杆（高 3.60 m，φ110 mm，下埋 -0.30 m）
    bm_add_cylinder(
        bm_b, Vector((0.0, 0.0, -0.30)), Vector((0.0, 0.0, 3.60)), 0.055, segs=22, mat_idx=0
    )
    # 实拍 n2s_t005 右下角可见的加粗白色底座套筒（h=0.28 m）
    bm_add_cylinder(
        bm_b, Vector((0.0, 0.0, -0.02)), Vector((0.0, 0.0, 0.28)), 0.072, segs=22, mat_idx=0
    )
    # 杆顶圆帽
    bm_add_cylinder(
        bm_b, Vector((0.0, 0.0, 3.60)), Vector((0.0, 0.0, 3.635)), 0.064, 0.045, segs=22, mat_idx=0
    )

    # 检查 tex_sgn19 是否为方形 5 格图集还是单条宽图
    asp19 = matlib.get_image_aspect("tex_sgn19_campus_green_wayfind")
    is_atlas_5 = asp19 is None or asp19 < 1.8

    # 顶右指牌（朝西 -X 延伸，dz=3.26 m；微内缩 UV 避开图集深灰间隙线）
    uv_top = (0.015, 0.808, 0.985, 0.992) if is_atlas_5 else (0.0, 0.0, 1.0, 1.0)
    bm_add_cylinder(
        bm_b, Vector((0.0, 0.0, 3.22)), Vector((0.0, 0.0, 3.30)), 0.064, segs=18, mat_idx=0
    )
    bm_add_sign_panel(
        bm_b,
        Vector((-0.44, 0.0, 3.26)),
        width=0.80,
        height=0.20,
        thickness=0.024,
        mat_front=2,
        mat_back=1,
        mat_edge=0,
        corner_radius=0.010,
        uv_rect=uv_top,
    )

    # 下 4 块左指牌（朝东 +X 延伸，位于 dz = 2.96, 2.69, 2.42, 2.15 m）
    left_zs = (2.96, 2.69, 2.42, 2.15)
    for idx, bz in enumerate(left_zs):
        bm_add_cylinder(
            bm_b, Vector((0.0, 0.0, bz - 0.038)), Vector((0.0, 0.0, bz + 0.038)), 0.064, segs=18, mat_idx=0
        )
        if is_atlas_5:
            v_hi = 0.80 - idx * 0.20
            v_lo = v_hi - 0.20
            uv_r = (0.015, v_lo + 0.008, 0.985, v_hi - 0.008)
        else:
            uv_r = (0.0, 0.0, 1.0, 1.0)
        bm_add_sign_panel(
            bm_b,
            Vector((0.46, 0.0, bz)),
            width=0.85,
            height=0.22,
            thickness=0.024,
            mat_front=2,
            mat_back=1,
            mat_edge=0,
            corner_radius=0.010,
            uv_rect=uv_r,
        )

    xf_b = frame.local_matrix(s_b, n_b, frame.west_curb_z(s_b))
    objs.append(
        finalize_bmesh_object(
            "NG_D02_B_WayfindingPole",
            bm_b,
            [mat_white_steel, mat_galv, mat_sgn19],
            parent_col,
            matrix_world=xf_b,
        )
    )
    return objs


# ---------------------------------------------------------------------------
# 4. NG_D03：黄三角警告牌“学生宿舍区 减速慢行”
# ---------------------------------------------------------------------------
def build_d03_warning_sign(
    parent_col: bpy.types.Collection, frame: RoadFrame, matlib: MaterialLibrary
) -> list[bpy.types.Object]:
    mat_rust = matlib.get_pbr(
        "M_NG_RustBrownPole",
        "tex_rust_brown_pole",
        matlib.swatches["rust_brown_pole"],
        roughness=0.66,
        metallic=0.58,
        bump_strength=0.16,
    )
    mat_galv = matlib.get_pbr(
        "M_NG_GalvanizedBack",
        None,
        "#9BA0A4",
        roughness=0.40,
        metallic=0.78,
        bump_strength=0.06,
    )
    mat_sgn04 = matlib.get_sign(
        "M_NG_SGN04_DormWarn",
        "tex_sgn04_dorm_slow_warn",
        matlib.swatches["yellow_warn_bg"],
    )

    # 位于执勤棚东北角前侧 (18.48, -2.52)，距 NG_D04 棚檐净距 >= 10 cm
    # Round 3：整体再抬高 +0.65 m（杆顶 3.83 m，牌心 dz=3.55 m），在 ov_n2s_t006 与 daylight_02 清晰耸立于灰棚尖顶上方
    s_w, n_w = 18.48, -2.52
    bm = bmesh.new()
    # φ65 mm 棕圆铁管立柱（拉高至顶高 3.83 m，下埋 -0.25 m）
    bm_add_cylinder(
        bm, Vector((0.0, -0.044, -0.25)), Vector((0.0, -0.044, 3.83)), 0.0325, segs=18, mat_idx=0
    )
    bm_add_cylinder(
        bm, Vector((0.0, -0.044, 3.83)), Vector((0.0, -0.044, 3.848)), 0.036, segs=18, mat_idx=0
    )
    bm_add_cylinder(
        bm, Vector((0.0, -0.044, 0.0)), Vector((0.0, -0.044, 0.022)), 0.056, segs=18, mat_idx=0
    )
    # 背面双横槽抱箍
    for cz in (3.27, 3.77):
        bm_add_box(bm, Vector((0.0, -0.015, cz)), Vector((0.54, 0.022, 0.032)), mat_idx=1)
        bm_add_cylinder(
            bm,
            Vector((0.0, -0.044, cz - 0.016)),
            Vector((0.0, -0.044, cz + 0.016)),
            0.039,
            segs=16,
            mat_idx=1,
        )
    # 0.614×0.992 m（严守 768×1240 纵横比）复合金属警告牌，中心 dz=3.55 m（底 3.054 m / 顶 4.046 m）
    bm_add_sign_panel(
        bm,
        Vector((0.0, 0.006, 3.55)),
        width=0.614,
        height=0.992,
        thickness=0.016,
        mat_front=2,
        mat_back=1,
        mat_edge=1,
        yaw_deg=-2.0,
        corner_radius=0.018,
    )
    xf = frame.local_matrix(s_w, n_w, frame.west_curb_z(s_w))
    obj = finalize_bmesh_object(
        "NG_D03_DormWarningSign",
        bm,
        [mat_rust, mat_galv, mat_sgn04],
        parent_col,
        matrix_world=xf,
    )
    return [obj]


# ---------------------------------------------------------------------------
# 5. NG_D04：英雄主角——树下执勤灰色四角折叠雨棚及完整生活内设（无人物）
# ---------------------------------------------------------------------------
def build_d04_security_tent(
    parent_col: bpy.types.Collection, frame: RoadFrame, matlib: MaterialLibrary
) -> list[bpy.types.Object]:
    objs: list[bpy.types.Object] = []

    # 执勤棚实拍精准占地：北沿 s=18.69（距 NG_D03 >= 10 cm），南沿 s=21.43（距 NG_D05 >= 12 cm）
    # Round 3：中心微东收至 n=-3.42 / 宽 2.82 m（西缘 n=-4.83），确保 NG_D04 ↔ NG_D01 净距 >= 0.05 m
    s_center, n_center = 20.06, -3.42
    tent_len_s = 2.74   # 沿 Y（南北）
    tent_wid_n = 2.82   # 沿 X（东西）
    leg_half_x = 1.32   # 立脚 n = -4.74, -2.10
    leg_half_y = 1.32   # 立脚 s = 18.74, 21.38
    eave_h = 2.50
    peak_h = 3.40
    z_base = frame.west_curb_z(s_center)
    xf_tent = frame.local_matrix(s_center, n_center, z_base)

    # 材质准备
    mat_leg = matlib.get_pbr(
        "M_NG_D04_TentSteelLeg",
        None,
        matlib.swatches["tent_leg_silver_blue"],
        roughness=0.40,
        metallic=0.62,
        bump_strength=0.06,
    )
    mat_joint = matlib.get_pbr(
        "M_NG_D04_TentBlackJoint", None, "#222426", roughness=0.55, metallic=0.10
    )
    mat_oxford = matlib.get_pbr(
        "M_NG_D04_GrayOxfordCanopy",
        "tex_tent_gray_oxford",
        matlib.swatches["security_tent_roof_gray"],
        roughness=0.88,
        bump_strength=0.22,
        noise_scale=35.0,
        color_var=0.10,
        uv_scale=(1.6, 1.6),
    )
    mat_blue_tarp = matlib.get_pbr(
        "M_NG_D04_BlueTarpaulin",
        "tex_blue_tarpaulin",
        matlib.swatches["security_tent_blue_tarp"],
        roughness=0.40,
        roughness_range=(0.36, 0.46),
        specular=0.60,
        bump_strength=0.24,
        noise_scale=28.0,
        color_var=0.09,
        uv_scale=(2.2, 2.2),
        coat_weight=0.18,
        coat_roughness=0.22,
    )
    mat_white_board = matlib.get_pbr(
        "M_NG_D04_WhiteTarpBoard",
        "tex_white_tarp_board",
        matlib.swatches["white_tarp_board"],
        roughness=0.64,
        bump_strength=0.22,
        noise_scale=26.0,
        color_var=0.07,
    )
    mat_board_frame = matlib.get_pbr(
        "M_NG_D04_BoardBackWood",
        "tex_old_wood",
        "#5D4735",
        roughness=0.86,
        bump_strength=0.24,
        color_mult=(0.68, 0.64, 0.58),
        grime_strength=0.25,
    )
    mat_cinder_brick = matlib.get_pbr(
        "M_NG_D04_PressCinderBlock",
        "tex_weathered_granite_curb",
        "#4E504E",
        roughness=0.93,
        bump_strength=0.40,
        noise_scale=34.0,
        color_mult=(0.48, 0.47, 0.45),
        grime_strength=0.36,
    )
    mat_old_red_brick = matlib.get_pbr(
        "M_NG_D04_PressOldRedBrick",
        "tex_red_interlock_brick",
        "#6B3E31",
        roughness=0.91,
        bump_strength=0.38,
        noise_scale=30.0,
        color_mult=(0.62, 0.48, 0.42),
        grime_strength=0.32,
    )
    mat_cone_black = matlib.get_pbr(
        "M_NG_D04_OldBlackCone", None, "#232527", roughness=0.72, bump_strength=0.18, noise_scale=30.0
    )
    mat_cone_band = matlib.get_pbr(
        "M_NG_D04_ConeReflectBand", None, "#C8C9C1", roughness=0.42, metallic=0.18, bump_strength=0.10
    )
    mat_desk_wood = matlib.get_pbr(
        "M_NG_D04_RedWoodDesk",
        "tex_old_wood",
        matlib.swatches["old_wood_desk"],
        roughness=0.46,
        bump_strength=0.16,
        noise_scale=22.0,
        coat_weight=0.18,
    )
    mat_chair_wood = matlib.get_pbr(
        "M_NG_D04_BrownWoodChair",
        "tex_old_wood",
        matlib.swatches["old_wood_chair"],
        roughness=0.56,
        bump_strength=0.18,
        noise_scale=20.0,
    )
    mat_white_plastic = matlib.get_pbr(
        "M_NG_D04_OfficeChairWhite", None, "#E0E1DC", roughness=0.36, specular=0.52
    )
    mat_mesh_fabric = matlib.get_pbr(
        "M_NG_D04_ChairMeshGray", None, "#B9BAB5", roughness=0.82, bump_strength=0.24, noise_scale=65.0
    )
    mat_chrome = matlib.get_pbr(
        "M_NG_D04_ChromeMetal", None, "#C8CCD0", roughness=0.16, metallic=0.94
    )
    mat_fan_black = matlib.get_pbr(
        "M_NG_D04_FanBlackMetal", None, "#1A1C1E", roughness=0.40, metallic=0.72
    )
    mat_book_cover = matlib.get_pbr(
        "M_NG_D04_LogbookCover", None, "#243E63", roughness=0.68
    )
    mat_paper = matlib.get_pbr(
        "M_NG_D04_LogbookPaper", None, "#E6E4DC", roughness=0.86
    )

    # ---- (5A) 四角折叠雨棚灰蓝方钢立脚 + 剪刀式斜撑桁架 + 顶部撑杆 ----
    bm_fr = bmesh.new()
    corners_xy = [
        (-leg_half_x, -leg_half_y),
        (leg_half_x, -leg_half_y),
        (leg_half_x, leg_half_y),
        (-leg_half_x, leg_half_y),
    ]
    slider_h = eave_h - 0.27
    for lx, ly in corners_xy:
        # 脚垫板（实拍 n2s_t008 清晰可见方钢底垫）
        bm_add_box(bm_fr, Vector((lx, ly, 0.005)), Vector((0.095, 0.095, 0.010)), mat_idx=1)
        # 下段内套伸缩方管（28×28 mm，0.01..1.25 m）
        bm_add_box(bm_fr, Vector((lx, ly, 0.63)), Vector((0.028, 0.028, 1.24)), mat_idx=0)
        # 伸缩锁扣黑套环
        bm_add_box(bm_fr, Vector((lx, ly, 1.25)), Vector((0.046, 0.046, 0.055)), mat_idx=1)
        # 上段主方管（35×35 mm，1.25..eave_h）
        up_h = eave_h - 1.25
        bm_add_box(bm_fr, Vector((lx, ly, 1.25 + up_h * 0.5)), Vector((0.035, 0.035, up_h)), mat_idx=0)
        # 顶部塑料滑块与角接头
        bm_add_box(bm_fr, Vector((lx, ly, slider_h)), Vector((0.050, 0.050, 0.055)), mat_idx=1)
        bm_add_box(bm_fr, Vector((lx, ly, eave_h - 0.015)), Vector((0.050, 0.050, 0.055)), mat_idx=1)
        # 4 根斜向角桁架屋脊撑杆 -> 中央顶点
        bm_add_cylinder(
            bm_fr,
            Vector((lx, ly, eave_h - 0.02)),
            Vector((0.0, 0.0, peak_h - 0.03)),
            0.014,
            segs=8,
            mat_idx=0,
            smooth=False,
        )
        # 斜支撑连杆（滑块 -> 斜脊中点）
        mid_r = Vector((lx * 0.45, ly * 0.45, eave_h + (peak_h - eave_h) * 0.52))
        bm_add_cylinder(
            bm_fr, Vector((lx, ly, slider_h)), mid_r, 0.011, segs=8, mat_idx=0, smooth=False
        )

    # 中央顶升竖杆与十字撑轮毂
    bm_add_cylinder(
        bm_fr, Vector((0.0, 0.0, eave_h + 0.13)), Vector((0.0, 0.0, peak_h)), 0.018, segs=12, mat_idx=0
    )
    bm_add_box(bm_fr, Vector((0.0, 0.0, eave_h + 0.15)), Vector((0.075, 0.075, 0.060)), mat_idx=1)

    # 四周剪刀式 X 型折叠桁架（每边 3 组 X 交叉斜杆，dz = slider_h .. eave_h - 0.02）
    truss_z0, truss_z1 = slider_h, eave_h - 0.02
    for i in range(4):
        p_a = Vector((corners_xy[i][0], corners_xy[i][1], 0.0))
        p_b = Vector((corners_xy[(i + 1) % 4][0], corners_xy[(i + 1) % 4][1], 0.0))
        for k in range(3):
            t0, t1 = k / 3.0, (k + 1) / 3.0
            q0 = p_a.lerp(p_b, t0)
            q1 = p_a.lerp(p_b, t1)
            bm_add_cylinder(
                bm_fr,
                Vector((q0.x, q0.y, truss_z0)),
                Vector((q1.x, q1.y, truss_z1)),
                0.0095,
                segs=6,
                mat_idx=0,
                smooth=False,
            )
            bm_add_cylinder(
                bm_fr,
                Vector((q0.x, q0.y, truss_z1)),
                Vector((q1.x, q1.y, truss_z0)),
                0.0095,
                segs=6,
                mat_idx=0,
                smooth=False,
            )

    objs.append(
        finalize_bmesh_object(
            "NG_D04_TentFrame", bm_fr, [mat_leg, mat_joint], parent_col, matrix_world=xf_tent
        )
    )

    # ---- (5B) 炭灰牛津布微下垂弧面尖顶篷顶 + 0.26 m 波浪围边 ----
    bm_can = bmesh.new()
    uv_can = _ensure_uv_layer(bm_can)
    hw_x = tent_wid_n * 0.5
    hw_y = tent_len_s * 0.5

    # 用 14×14 规则网格建微下垂四角锥弧面篷顶（中心尖顶，四脊略凸，面心自然悬链下垂）
    nu, nv = 14, 14
    roof_grid: list[list[bmesh.types.BMVert]] = []
    for iy in range(nv + 1):
        row = []
        v_norm = iy / nv  # 0..1
        ly = -hw_y + v_norm * tent_len_s
        for ix in range(nu + 1):
            u_norm = ix / nu
            lx = -hw_x + u_norm * tent_wid_n
            ax = abs(lx) / hw_x
            ay = abs(ly) / hw_y
            d_cheb = max(ax, ay)  # 0 at center, 1 at eave
            # 面内自然织物下垂（对角脊线处 ax≈ay 下垂小，四面中央处下垂约 -0.075 m）
            ridge_prox = 1.0 - abs(ax - ay)  # 1 on diagonals, 0 on axes
            sag = -0.075 * math.sin(math.pi * d_cheb) * (1.0 - 0.72 * ridge_prox)
            # 细微布面自然起伏
            ripple = 0.008 * math.sin(lx * 4.5 + ly * 3.8) * (1.0 - d_cheb)
            z_roof = eave_h + (peak_h - eave_h) * ((1.0 - d_cheb) ** 1.12) + sag + ripple
            row.append(bm_can.verts.new(Vector((lx, ly, z_roof))))
        roof_grid.append(row)

    for iy in range(nv):
        for ix in range(nu):
            f = bm_can.faces.new([
                roof_grid[iy][ix],
                roof_grid[iy][ix + 1],
                roof_grid[iy + 1][ix + 1],
                roof_grid[iy + 1][ix],
            ])
            f.material_index = 0
            f.smooth = True
            f.loops[0][uv_can].uv = (ix / nu * 2.5, iy / nv * 2.5)
            f.loops[1][uv_can].uv = ((ix + 1) / nu * 2.5, iy / nv * 2.5)
            f.loops[2][uv_can].uv = ((ix + 1) / nu * 2.5, (iy + 1) / nv * 2.5)
            f.loops[3][uv_can].uv = (ix / nu * 2.5, (iy + 1) / nv * 2.5)

    # 四周 0.26 m 下垂微皱围边（dz = 1.89 .. 2.15 m，底部微带波浪起伏）
    val_h = 0.26
    perimeter_edges = [
        # (start_xy, end_xy, out_normal_xy, segs)
        ((-hw_x, hw_y), (hw_x, hw_y), (0.0, 1.0), 16),     # 北沿
        ((hw_x, hw_y), (hw_x, -hw_y), (1.0, 0.0), 16),     # 东沿
        ((hw_x, -hw_y), (-hw_x, -hw_y), (0.0, -1.0), 16),  # 南沿
        ((-hw_x, -hw_y), (-hw_x, hw_y), (-1.0, 0.0), 16),  # 西沿
    ]
    for (x0, y0), (x1, y1), (onx, ony), segs in perimeter_edges:
        top_row = []
        mid_row = []
        bot_row = []
        for k in range(segs + 1):
            t = k / segs
            px = x0 + t * (x1 - x0)
            py = y0 + t * (y1 - y0)
            flutter = 0.014 * math.sin(t * math.pi * 5.0 + px * 1.3)
            scallop = 0.012 * math.sin(t * math.pi * 8.0)
            top_row.append(bm_can.verts.new(Vector((px, py, eave_h))))
            mid_row.append(
                bm_can.verts.new(
                    Vector((px + onx * (0.008 + flutter * 0.5), py + ony * (0.008 + flutter * 0.5), eave_h - val_h * 0.5))
                )
            )
            bot_row.append(
                bm_can.verts.new(
                    Vector((px + onx * (0.012 + flutter), py + ony * (0.012 + flutter), eave_h - val_h + scallop))
                )
            )
        for k in range(segs):
            for r_up, r_dn, v_hi, v_lo in (
                (top_row, mid_row, 1.0, 0.5),
                (mid_row, bot_row, 0.5, 0.0),
            ):
                # 绕序使法向朝外 (onx, ony)
                f = bm_can.faces.new([r_up[k + 1], r_up[k], r_dn[k], r_dn[k + 1]])
                f.material_index = 0
                f.smooth = True
                f.loops[0][uv_can].uv = ((k + 1) / segs * 2.5, v_hi * 0.35)
                f.loops[1][uv_can].uv = (k / segs * 2.5, v_hi * 0.35)
                f.loops[2][uv_can].uv = (k / segs * 2.5, v_lo * 0.35)
                f.loops[3][uv_can].uv = ((k + 1) / segs * 2.5, v_lo * 0.35)

    objs.append(
        finalize_bmesh_object(
            "NG_D04_TentCanopy", bm_can, [mat_oxford], parent_col, matrix_world=xf_tent
        )
    )

    # ---- (5C) 西侧/西北角/西南局部硬挺折角深蓝 PE 编织塑料防风苫布（#063F71）----
    bm_tarp = bmesh.new()
    uv_tp = _ensure_uv_layer(bm_tarp)

    def _add_stiff_pe_tarp(
        path_pts: list[tuple[float, float]],
        z_bot: float,
        z_top: float,
        mat_idx: int,
        crease_amp: float = 0.017,
        z_segs: int = 8,
    ) -> None:
        """硬挺平直带锐利折线的 PE 编织塑料布：折面平直硬折角（flat-shaded），彻底告别软垂丝绒窗帘感。"""
        dense: list[tuple[float, float, float, float, float]] = []  # (x, y, nx, ny, u_dist)
        u_acc = 0.0
        for idx in range(len(path_pts) - 1):
            ax, ay = path_pts[idx]
            bx, by = path_pts[idx + 1]
            L = math.hypot(bx - ax, by - ay)
            # 较宽折板步距（~0.24 m），形成硬挺折叠塑料板面而非软圆波浪
            n_sub = max(3, int(round(L / 0.24)))
            tx, ty = (bx - ax) / L, (by - ay) / L
            nx, ny = ty, -tx
            for k in range(n_sub + (1 if idx == len(path_pts) - 2 else 0)):
                t = k / n_sub
                px, py = ax + t * (bx - ax), ay + t * (by - ay)
                dense.append((px, py, nx, ny, u_acc + t * L))
            u_acc += L

        def _tri_wave(x: float) -> float:
            # 锯齿三角折线 [-1, +1]，无圆润正弦拐角
            f = x - math.floor(x)
            return (4.0 * f - 1.0) if f < 0.5 else (3.0 - 4.0 * f)

        grid: list[list[bmesh.types.BMVert]] = []
        for iz in range(z_segs + 1):
            vz = iz / z_segs
            zv = z_bot + vz * (z_top - z_bot)
            # 上下绷紧，中段带几道清晰折痕
            env = 0.22 + 0.78 * (1.0 - abs(2.0 * vz - 1.0) ** 1.6)
            row = []
            for idx_u, (px, py, nx, ny, ud) in enumerate(dense):
                # 主直折线 + 对角张力硬折痕（拐角顶点处保持锐利折角，不向西鼓包碰围网）
                is_corner = idx_u == 0 or idx_u == len(dense) - 1
                diag_crease = _tri_wave(ud * 1.15 - vz * 0.85)
                vert_fold = _tri_wave(ud * 2.05 + 0.15)
                disp = 0.0 if is_corner else (crease_amp * (0.62 * vert_fold + 0.38 * diag_crease) * env)
                # 严格限制不向西外鼓过头（保证 D04 <-> D01 >= 0.05 m）
                row.append(bm_tarp.verts.new(Vector((px + nx * disp, py + ny * disp, zv))))
            grid.append(row)

        for iz in range(z_segs):
            v0, v1 = iz / z_segs * 2.0, (iz + 1) / z_segs * 2.0
            for ix in range(len(dense) - 1):
                u0, u1 = dense[ix][4] * 0.8, dense[ix + 1][4] * 0.8
                f = bm_tarp.faces.new([
                    grid[iz][ix],
                    grid[iz][ix + 1],
                    grid[iz + 1][ix + 1],
                    grid[iz + 1][ix],
                ])
                f.material_index = mat_idx
                f.smooth = False  # 锐利平直折面，在 Cycles 下呈现真实硬挺 PE 塑料折角反光
                f.loops[0][uv_tp].uv = (u0, v0)
                f.loops[1][uv_tp].uv = (u1, v0)
                f.loops[2][uv_tp].uv = (u1, v1)
                f.loops[3][uv_tp].uv = (u0, v1)

    # 主深蓝 PE 编织防风苫布：仅包北西角 -> 整条西侧壁 -> 西南短折角，彻底敞开东侧与东南侧！
    blue_path = [
        (-0.72, leg_half_y - 0.02),                 # 北侧偏西（北东大半敞开）
        (-leg_half_x + 0.025, leg_half_y - 0.02),   # 西北角
        (-leg_half_x + 0.025, -leg_half_y + 0.02),  # 西南角
        (-0.62, -leg_half_y + 0.02),                # 西南局部短折边
    ]
    _add_stiff_pe_tarp(
        blue_path, z_bot=0.02, z_top=eave_h - 0.04, mat_idx=0, crease_amp=0.017
    )

    objs.append(
        finalize_bmesh_object(
            "NG_D04_BlueTarpaulin",
            bm_tarp,
            [mat_blue_tarp],
            parent_col,
            matrix_world=xf_tent,
        )
    )

    # ---- (5D) 北侧靠围网高大白编织布挡板（1.82×1.54 m，前后净空 >= 2.6 cm 零穿模）+ 旧砖/反光锥 ----
    # 位于执勤棚西北角正北侧（s = 16.51 .. 18.33, n = -4.56），贴近执勤棚北沿与砖边且与棚/围网零碰撞
    s_wb, n_wb = 17.42, -4.56
    xf_wb = frame.local_matrix(s_wb, n_wb, frame.west_curb_z(s_wb))
    bm_wb = bmesh.new()
    uv_wb = _ensure_uv_layer(bm_wb)

    # Round 3：拉高加宽至接近实拍高大靠墙白篷布比例（高 1.54 m，宽 1.82 m），微斜靠 -10° 于铁丝网
    wb_w, wb_h = 1.82, 1.54
    lean_rad = math.radians(-10.0)
    rot_wb = Matrix.Rotation(lean_rad, 4, "Y")  # 绕 Y 轴倾斜使顶部倒向 -X（西侧围网）
    wb_ctr = Vector((0.02, 0.0, wb_h * 0.5 * math.cos(abs(lean_rad))))

    # 背面旧木撑框严格向 -X 后退：中心 x = -0.030、厚 0.020 -> 前表面严格 <= -0.020 m（绝不穿出白布！）
    bm_add_box(
        bm_wb,
        wb_ctr + (rot_wb @ Vector((-0.030, 0.0, 0.0))),
        Vector((0.020, wb_w - 0.02, wb_h - 0.02)),
        mat_idx=1,
        rot=rot_wb,
    )

    # 正面（朝东 +X）自然波浪折面（12×12 细分），全部顶点严格满足板系 x >= +0.006 m（前后净空 >= 2.6 cm！）
    # 整幅 0..1 UV 映射 R3-1 干净 72/28 tex_white_tarp_board（上 72% 褶皱白编织布，下 28% 旧横木板）
    nx_w, nz_w = 12, 12
    cloth_g: list[list[bmesh.types.BMVert]] = []
    for iz in range(nz_w + 1):
        row = []
        vz = iz / nz_w
        lz = -wb_h * 0.5 + vz * wb_h
        cloth_weight = max(0.0, min(1.0, (vz - 0.26) / 0.14))
        for iy in range(nx_w + 1):
            uy = iy / nx_w
            ly = -wb_w * 0.5 + uy * wb_w
            edge_env = math.sin(math.pi * uy) * (0.25 + 0.75 * math.sin(math.pi * vz))
            # 非负多频自然布面垂折 + 对角轻折痕（严格 >= 0，波谷也严格 >= +0.006 m）
            wr_cloth = (
                0.0075 * (1.0 + math.sin(uy * math.pi * 3.5 + vz * 2.8))
                + 0.0045 * (1.0 + math.cos(uy * math.pi * 6.5 - vz * 3.8))
                + 0.0030 * (1.0 + math.sin((uy * 1.4 - vz * 0.9) * math.pi * 4.0))
            ) * edge_env * cloth_weight
            wr_wood = 0.0025 * (0.5 + 0.5 * math.sin(uy * math.pi * 2.0)) * (1.0 - cloth_weight)
            x_board = 0.006 + wr_cloth + wr_wood
            p_loc = wb_ctr + (rot_wb @ Vector((x_board, ly, lz)))
            row.append(bm_wb.verts.new(p_loc))
        cloth_g.append(row)
    for iz in range(nz_w):
        for iy in range(nx_w):
            # 法向朝东 (+X)：(+Y) × (+Z) = +X
            f = bm_wb.faces.new([
                cloth_g[iz][iy],
                cloth_g[iz][iy + 1],
                cloth_g[iz + 1][iy + 1],
                cloth_g[iz + 1][iy],
            ])
            f.material_index = 0
            f.smooth = True
            f.loops[0][uv_wb].uv = (iy / nx_w, iz / nz_w)
            f.loops[1][uv_wb].uv = ((iy + 1) / nx_w, iz / nz_w)
            f.loops[2][uv_wb].uv = ((iy + 1) / nx_w, (iz + 1) / nz_w)
            f.loops[3][uv_wb].uv = (iy / nx_w, (iz + 1) / nz_w)

    # 底部紧压粗糙脏旧深灰水泥砖 + 错落旧红砖（贴地 z=0，随加宽挡板外扩防碰白布下缘）
    # 1) 粗糙脏旧混凝土砌块（压在挡板偏北下缘）
    bm_add_box(
        bm_wb,
        Vector((0.26, 0.30, 0.071)),
        Vector((0.15, 0.23, 0.142)),
        mat_idx=2,
        rot=Matrix.Rotation(math.radians(9.0), 4, "Z"),
        uv_scale=1.6,
        bevel_width=0.011,
    )
    # 2) 两块错位斜叠的老旧暗红黏土砖（压在挡板偏南下缘）
    bm_add_box(
        bm_wb,
        Vector((0.27, -0.44, 0.031)),
        Vector((0.115, 0.235, 0.062)),
        mat_idx=3,
        rot=Matrix.Rotation(math.radians(-14.0), 4, "Z"),
        uv_scale=1.5,
        bevel_width=0.007,
    )
    bm_add_box(
        bm_wb,
        Vector((0.26, -0.39, 0.092)),
        Vector((0.112, 0.228, 0.060)),
        mat_idx=3,
        rot=Matrix.Rotation(math.radians(6.0), 4, "Z"),
        uv_scale=1.5,
        bevel_width=0.007,
    )
    # 3) 挡板北角额外半块旧灰砖
    bm_add_box(
        bm_wb,
        Vector((0.24, 0.66, 0.038)),
        Vector((0.12, 0.16, 0.076)),
        mat_idx=2,
        rot=Matrix.Rotation(math.radians(-22.0), 4, "Z"),
        uv_scale=1.8,
        bevel_width=0.008,
    )

    # 挡板北侧紧邻 1 只旧反光交通锥（北移至 y=1.12，与半宽 0.91 m 挡板留足净空）
    cone_c = Vector((0.08, 1.12, 0.0))
    bm_add_box(
        bm_wb,
        cone_c + Vector((0.0, 0.0, 0.019)),
        Vector((0.30, 0.30, 0.038)),
        mat_idx=4,
        rot=Matrix.Rotation(math.radians(11.0), 4, "Z"),
        bevel_width=0.008,
    )
    bm_add_cylinder(
        bm_wb, cone_c + Vector((0.0, 0.0, 0.038)), cone_c + Vector((0.0, 0.0, 0.27)), 0.108, 0.074, segs=18, mat_idx=4
    )
    bm_add_cylinder(
        bm_wb, cone_c + Vector((0.0, 0.0, 0.27)), cone_c + Vector((0.0, 0.0, 0.37)), 0.075, 0.059, segs=18, mat_idx=5
    )
    bm_add_cylinder(
        bm_wb, cone_c + Vector((0.0, 0.0, 0.37)), cone_c + Vector((0.0, 0.0, 0.44)), 0.059, 0.048, segs=18, mat_idx=4
    )
    bm_add_cylinder(
        bm_wb, cone_c + Vector((0.0, 0.0, 0.44)), cone_c + Vector((0.0, 0.0, 0.53)), 0.049, 0.035, segs=18, mat_idx=5
    )
    bm_add_cylinder(
        bm_wb, cone_c + Vector((0.0, 0.0, 0.53)), cone_c + Vector((0.0, 0.0, 0.66)), 0.035, 0.018, segs=18, mat_idx=4
    )

    objs.append(
        finalize_bmesh_object(
            "NG_D04_WhiteLeanBoard",
            bm_wb,
            [
                mat_white_board,
                mat_board_frame,
                mat_cinder_brick,
                mat_old_red_brick,
                mat_cone_black,
                mat_cone_band,
            ],
            parent_col,
            matrix_world=xf_wb,
        )
    )

    # ---- (5E) 棚内真实执勤陈设 1：老红木执勤办公桌（带抽屉、下横撑、登记本、保温杯）----
    # 位于棚东前侧（s=19.85, n=-2.62），n2s_t006/t007/t008 清晰可见
    xf_desk = frame.local_matrix(19.85, -2.62, frame.west_curb_z(19.85), yaw_offset_deg=4.0)
    bm_desk = bmesh.new()
    dw, dl, dh = 0.56, 0.96, 0.76
    # 桌面（厚 0.032 m 微倒角）
    bm_add_box(bm_desk, Vector((0.0, 0.0, dh - 0.016)), Vector((dw, dl, 0.032)), mat_idx=0, bevel_width=0.004)
    # 桌围裙与 2 个抽屉面板 + 金属拉手
    bm_add_box(bm_desk, Vector((0.0, 0.0, dh - 0.10)), Vector((dw - 0.05, dl - 0.06, 0.135)), mat_idx=0)
    for dy_dr in (-0.21, 0.21):
        bm_add_box(bm_desk, Vector((-dw * 0.5 + 0.015, dy_dr, dh - 0.10)), Vector((0.018, 0.38, 0.115)), mat_idx=0, bevel_width=0.003)
        bm_add_box(bm_desk, Vector((-dw * 0.5 + 0.002, dy_dr, dh - 0.10)), Vector((0.016, 0.075, 0.014)), mat_idx=1)
    # 4 条 44×44 mm 方木桌腿 + 下部 H 型连接横撑（实拍 n2s_t007/t008 清晰可见）
    lx_d, ly_d = dw * 0.5 - 0.045, dl * 0.5 - 0.050
    for sx in (-lx_d, lx_d):
        for sy in (-ly_d, ly_d):
            bm_add_box(bm_desk, Vector((sx, sy, (dh - 0.032) * 0.5)), Vector((0.044, 0.044, dh - 0.032)), mat_idx=0)
    # 两侧短横撑 + 中间长拉撑
    for sy in (-ly_d, ly_d):
        bm_add_box(bm_desk, Vector((0.0, sy, 0.19)), Vector((lx_d * 2.0, 0.028, 0.034)), mat_idx=0)
    bm_add_box(bm_desk, Vector((lx_d - 0.06, 0.0, 0.19)), Vector((0.028, ly_d * 2.0, 0.034)), mat_idx=0)
    # 桌上的执勤登记本（摊开白页+深蓝封面）+ 保温杯
    bm_add_box(
        bm_desk,
        Vector((-0.04, 0.16, dh + 0.005)),
        Vector((0.23, 0.32, 0.010)),
        mat_idx=2,
        rot=Matrix.Rotation(math.radians(-14.0), 4, "Z"),
    )
    bm_add_box(
        bm_desk,
        Vector((-0.04, 0.16, dh + 0.012)),
        Vector((0.21, 0.30, 0.007)),
        mat_idx=3,
        rot=Matrix.Rotation(math.radians(-14.0), 4, "Z"),
    )
    # 不锈钢保温杯（杯身+黑杯盖）
    cup_xy = Vector((0.10, -0.26, dh))
    bm_add_cylinder(bm_desk, cup_xy, cup_xy + Vector((0.0, 0.0, 0.165)), 0.036, 0.038, segs=18, mat_idx=1)
    bm_add_cylinder(
        bm_desk, cup_xy + Vector((0.0, 0.0, 0.165)), cup_xy + Vector((0.0, 0.0, 0.205)), 0.038, 0.034, segs=18, mat_idx=4
    )

    objs.append(
        finalize_bmesh_object(
            "NG_D04_DutyDesk",
            bm_desk,
            [mat_desk_wood, mat_chrome, mat_book_cover, mat_paper, mat_fan_black],
            parent_col,
            matrix_world=xf_desk,
        )
    )

    # ---- (5F) 棚内真实执勤陈设 2：白色五爪带滚轮网布办公转椅（n2s_t006/t007 明星道具！）----
    # 位于棚中偏西（s=19.62, n=-3.65），面向东北东朝向办公桌，白色曲线靠背与五爪滚轮清晰入镜
    xf_wchair = frame.local_matrix(19.62, -3.65, frame.west_curb_z(19.62), yaw_offset_deg=-68.0)
    bm_wc = bmesh.new()
    # 五星白色尼龙脚架 + 5 只黑色双轮滚轮（落地 z=0）
    hub_z = 0.115
    bm_add_cylinder(bm_wc, Vector((0.0, 0.0, hub_z - 0.035)), Vector((0.0, 0.0, hub_z + 0.045)), 0.042, 0.038, segs=16, mat_idx=0)
    for k in range(5):
        ang = math.radians(k * 72.0 + 18.0)
        dx, dy = math.cos(ang), math.sin(ang)
        p_in = Vector((dx * 0.035, dy * 0.035, hub_z + 0.01))
        p_out = Vector((dx * 0.295, dy * 0.295, 0.068))
        bm_add_cylinder(bm_wc, p_in, p_out, 0.022, 0.016, segs=10, mat_idx=0)
        # 滚轮支架 + 黑色双滚轮（底面精准触地 z=0.0）
        bm_add_cylinder(
            bm_wc, Vector((dx * 0.295, dy * 0.295, 0.068)), Vector((dx * 0.295, dy * 0.295, 0.030)), 0.011, segs=10, mat_idx=2
        )
        wheel_axis = Vector((-dy, dx, 0.0))
        wc_ctr = Vector((dx * 0.295, dy * 0.295, 0.026))
        bm_add_cylinder(
            bm_wc, wc_ctr - wheel_axis * 0.022, wc_ctr + wheel_axis * 0.022, 0.026, segs=14, mat_idx=3
        )
    # 气压升降杆 + 座下托盘机构
    bm_add_cylinder(bm_wc, Vector((0.0, 0.0, hub_z + 0.03)), Vector((0.0, 0.0, 0.415)), 0.026, 0.024, segs=16, mat_idx=2)
    bm_add_box(bm_wc, Vector((0.0, 0.0, 0.425)), Vector((0.18, 0.20, 0.045)), mat_idx=3)
    # 白色托底壳 + 浅灰人体工学坐垫（z = 0.44 .. 0.505 m，坐面朝 +Y）
    bm_add_box(bm_wc, Vector((0.0, 0.01, 0.452)), Vector((0.46, 0.44, 0.022)), mat_idx=0, bevel_width=0.008)
    bm_add_box(
        bm_wc, Vector((0.0, 0.015, 0.484)), Vector((0.46, 0.44, 0.056)), mat_idx=1, bevel_width=0.018, smooth=True
    )
    # 靠背白色外框 + 弧形腰托 + 浅灰网布靠背（位于 -Y 侧，z = 0.50 .. 0.99 m，微后仰 10°）
    # 后连杆（底盘 -> 靠背底部）
    bm_add_cylinder(bm_wc, Vector((0.0, -0.08, 0.43)), Vector((0.0, -0.23, 0.48)), 0.022, segs=10, mat_idx=0)
    bm_add_cylinder(bm_wc, Vector((0.0, -0.23, 0.48)), Vector((0.0, -0.27, 0.72)), 0.020, segs=10, mat_idx=0)
    # Y 型背部白色骨架与四边白色弧框
    bm_add_cylinder(bm_wc, Vector((0.0, -0.26, 0.65)), Vector((-0.19, -0.25, 0.88)), 0.016, segs=10, mat_idx=0)
    bm_add_cylinder(bm_wc, Vector((0.0, -0.26, 0.65)), Vector((0.19, -0.25, 0.88)), 0.016, segs=10, mat_idx=0)
    # 靠背外框（左右立框 + 上下弧横框）
    for side in (-1.0, 1.0):
        bm_add_cylinder(
            bm_wc, Vector((side * 0.215, -0.21, 0.52)), Vector((side * 0.225, -0.245, 0.76)), 0.016, segs=10, mat_idx=0
        )
        bm_add_cylinder(
            bm_wc, Vector((side * 0.225, -0.245, 0.76)), Vector((side * 0.205, -0.275, 0.98)), 0.016, segs=10, mat_idx=0
        )
    bm_add_cylinder(bm_wc, Vector((-0.205, -0.275, 0.98)), Vector((0.205, -0.275, 0.98)), 0.018, segs=10, mat_idx=0)
    bm_add_cylinder(bm_wc, Vector((-0.215, -0.210, 0.52)), Vector((0.215, -0.210, 0.52)), 0.016, segs=10, mat_idx=0)
    # 靠背弧面网布（3 段曲面片）
    back_z_pts = [
        (0.53, -0.205, 0.205),
        (0.68, -0.232, 0.215),
        (0.83, -0.255, 0.212),
        (0.97, -0.272, 0.198),
    ]
    uv_wc = _ensure_uv_layer(bm_wc)
    for k in range(len(back_z_pts) - 1):
        z0, y0, hw0 = back_z_pts[k]
        z1, y1, hw1 = back_z_pts[k + 1]
        # 中间略向前凸起形成弧度
        cols0 = [(-hw0, y0 + 0.015), (-hw0 * 0.4, y0), (hw0 * 0.4, y0), (hw0, y0 + 0.015)]
        cols1 = [(-hw1, y1 + 0.015), (-hw1 * 0.4, y1), (hw1 * 0.4, y1), (hw1, y1 + 0.015)]
        for c in range(3):
            v00 = bm_wc.verts.new(Vector((cols0[c][0], cols0[c][1], z0)))
            v10 = bm_wc.verts.new(Vector((cols0[c + 1][0], cols0[c + 1][1], z0)))
            v11 = bm_wc.verts.new(Vector((cols1[c + 1][0], cols1[c + 1][1], z1)))
            v01 = bm_wc.verts.new(Vector((cols1[c][0], cols1[c][1], z1)))
            f = bm_wc.faces.new([v00, v10, v11, v01])
            f.material_index = 1
            f.smooth = True
            for idx_l, lp in enumerate(f.loops):
                lp[uv_wc].uv = ((0, 0), (1, 0), (1, 1), (0, 1))[idx_l]
    # 两侧白色流线闭环扶手（座侧 -> 前弯 -> 上扶手面 -> 靠背侧）
    for side in (-1.0, 1.0):
        ax = side * 0.255
        bm_add_cylinder(bm_wc, Vector((side * 0.22, 0.05, 0.46)), Vector((ax, 0.08, 0.65)), 0.015, segs=10, mat_idx=0)
        bm_add_cylinder(bm_wc, Vector((ax, 0.14, 0.66)), Vector((ax, -0.22, 0.66)), 0.017, segs=10, mat_idx=0)
        bm_add_cylinder(bm_wc, Vector((ax, -0.22, 0.66)), Vector((side * 0.22, -0.23, 0.66)), 0.015, segs=10, mat_idx=0)

    objs.append(
        finalize_bmesh_object(
            "NG_D04_WhiteOfficeChair",
            bm_wc,
            [mat_white_plastic, mat_mesh_fabric, mat_chrome, mat_fan_black],
            parent_col,
            matrix_world=xf_wchair,
        )
    )

    # ---- (5G) 棚内真实执勤陈设 3：旧棕色木靠背椅（实拍 n2s_t006/t007 白转椅旁清晰可见）----
    xf_wch = frame.local_matrix(19.12, -4.10, frame.west_curb_z(19.12), yaw_offset_deg=-82.0)
    bm_ch = bmesh.new()
    cw, cd, seat_h, back_h = 0.42, 0.40, 0.44, 0.90
    # 前两腿（z = 0..0.44）
    for sx in (-0.18, 0.18):
        bm_add_box(bm_ch, Vector((sx, 0.17, seat_h * 0.5)), Vector((0.036, 0.036, seat_h)), mat_idx=0)
        # 后两通长靠背立柱（z = 0..0.90，上部微后倾）
        bm_add_box(bm_ch, Vector((sx, -0.17, seat_h * 0.5)), Vector((0.036, 0.038, seat_h)), mat_idx=0)
        bm_add_cylinder(
            bm_ch,
            Vector((sx, -0.17, seat_h)),
            Vector((sx, -0.21, back_h)),
            0.020,
            0.018,
            segs=8,
            mat_idx=0,
            smooth=False,
        )
    # 4 根下横撑
    bm_add_box(bm_ch, Vector((0.0, 0.17, 0.15)), Vector((0.36, 0.024, 0.030)), mat_idx=0)
    bm_add_box(bm_ch, Vector((0.0, -0.17, 0.15)), Vector((0.36, 0.024, 0.030)), mat_idx=0)
    for sx in (-0.18, 0.18):
        bm_add_box(bm_ch, Vector((sx, 0.0, 0.17)), Vector((0.024, 0.34, 0.030)), mat_idx=0)
    # 木座板
    bm_add_box(bm_ch, Vector((0.0, 0.0, seat_h + 0.014)), Vector((cw, cd, 0.028)), mat_idx=0, bevel_width=0.004)
    # 3 条横向靠背木条
    for bz, by in ((0.58, -0.182), (0.72, -0.194), (0.86, -0.206)):
        bm_add_box(bm_ch, Vector((0.0, by, bz)), Vector((0.38, 0.018, 0.068)), mat_idx=0, bevel_width=0.003)

    objs.append(
        finalize_bmesh_object(
            "NG_D04_BrownWoodChair", bm_ch, [mat_chair_wood], parent_col, matrix_world=xf_wch
        )
    )

    # ---- (5H) 棚内真实执勤陈设 4：黑色大圆网罩工业落地电风扇（n2s_t006/t007/t008 清晰可见！）----
    xf_fan = frame.local_matrix(20.42, -3.28, frame.west_curb_z(20.42), yaw_offset_deg=-26.0)
    bm_fan = bmesh.new()
    # 加重铸铁圆底盘（φ0.44 m）
    bm_add_cylinder(bm_fan, Vector((0.0, 0.0, 0.0)), Vector((0.0, 0.0, 0.032)), 0.22, 0.20, segs=24, mat_idx=0)
    bm_add_cylinder(bm_fan, Vector((0.0, 0.0, 0.032)), Vector((0.0, 0.0, 0.060)), 0.075, 0.048, segs=18, mat_idx=0)
    # 伸缩立杆（底盘 -> 机头颈部 z=1.18 m）
    bm_add_cylinder(bm_fan, Vector((0.0, 0.0, 0.055)), Vector((0.0, 0.0, 0.72)), 0.020, segs=14, mat_idx=0)
    bm_add_cylinder(bm_fan, Vector((0.0, 0.0, 0.70)), Vector((0.0, 0.0, 0.76)), 0.028, segs=14, mat_idx=0)
    bm_add_cylinder(bm_fan, Vector((0.0, 0.0, 0.75)), Vector((0.0, 0.0, 1.20)), 0.015, segs=14, mat_idx=1)
    # 机头倾仰关节 + 后置电机圆壳
    head_c = Vector((0.0, 0.02, 1.38))
    bm_add_box(bm_fan, Vector((0.0, -0.02, 1.24)), Vector((0.06, 0.08, 0.09)), mat_idx=0)
    bm_add_cylinder(
        bm_fan, head_c + Vector((0.0, -0.18, 0.0)), head_c + Vector((0.0, -0.01, 0.0)), 0.072, 0.078, segs=18, mat_idx=0
    )
    # 摇头拉钮
    bm_add_cylinder(
        bm_fan, head_c + Vector((0.0, -0.12, 0.075)), head_c + Vector((0.0, -0.12, 0.115)), 0.010, segs=10, mat_idx=0
    )
    # 3 片宽幅黑色工业铝扇叶（倾角 22°，半径 0.245 m）
    hub_f = head_c + Vector((0.0, 0.05, 0.0))
    bm_add_cylinder(bm_fan, head_c + Vector((0.0, 0.0, 0.0)), hub_f + Vector((0.0, 0.03, 0.0)), 0.032, 0.026, segs=14, mat_idx=0)
    for b_idx in range(3):
        b_ang = math.radians(b_idx * 120.0 + 25.0)
        rot_blade = Matrix.Rotation(b_ang, 4, "Y") @ Matrix.Rotation(math.radians(22.0), 4, "Z")
        b_ctr = hub_f + (Matrix.Rotation(b_ang, 4, "Y") @ Vector((0.0, 0.0, 0.135)))
        bm_add_box(bm_fan, b_ctr, Vector((0.092, 0.006, 0.215)), mat_idx=0, rot=rot_blade, bevel_width=0.002)

    # 直径 0.56 m 黑色金属铁丝网罩（前后外圈 + 3 道同心圈 + 16 根径向辐丝 + 中心圆牌）
    cage_r = 0.285
    cage_y_back = head_c.y - 0.015
    cage_y_mid = head_c.y + 0.055
    cage_y_front = head_c.y + 0.115
    ring_segs = 28
    # 外圈 + 同心环
    ring_specs = [
        (cage_r, cage_y_mid, 0.0065),
        (cage_r * 0.94, cage_y_front - 0.015, 0.0045),
        (cage_r * 0.72, cage_y_front, 0.0038),
        (cage_r * 0.48, cage_y_front + 0.005, 0.0038),
        (cage_r * 0.72, cage_y_back, 0.0038),
    ]
    for rr, ry, wr in ring_specs:
        for k in range(ring_segs):
            a0 = 2.0 * math.pi * k / ring_segs
            a1 = 2.0 * math.pi * (k + 1) / ring_segs
            p0 = Vector((head_c.x + rr * math.cos(a0), ry, head_c.z + rr * math.sin(a0)))
            p1 = Vector((head_c.x + rr * math.cos(a1), ry, head_c.z + rr * math.sin(a1)))
            bm_add_cylinder(bm_fan, p0, p1, wr, segs=6, mat_idx=0, cap_ends=False, smooth=False)
    # 16 根径向网丝（前罩+后罩）
    for k in range(16):
        ang = 2.0 * math.pi * k / 16.0
        cx, cz = math.cos(ang), math.sin(ang)
        p_rim = Vector((head_c.x + cage_r * cx, cage_y_mid, head_c.z + cage_r * cz))
        p_f_in = Vector((head_c.x + 0.055 * cx, cage_y_front + 0.006, head_c.z + 0.055 * cz))
        p_b_in = Vector((head_c.x + 0.075 * cx, cage_y_back, head_c.z + 0.075 * cz))
        bm_add_cylinder(bm_fan, p_f_in, p_rim, 0.0032, segs=6, mat_idx=0, cap_ends=False, smooth=False)
        bm_add_cylinder(bm_fan, p_b_in, p_rim, 0.0032, segs=6, mat_idx=0, cap_ends=False, smooth=False)
    # 前罩中心黑底圆徽章
    bm_add_cylinder(
        bm_fan,
        Vector((head_c.x, cage_y_front, head_c.z)),
        Vector((head_c.x, cage_y_front + 0.014, head_c.z)),
        0.058,
        segs=18,
        mat_idx=0,
    )

    objs.append(
        finalize_bmesh_object(
            "NG_D04_FloorFan", bm_fan, [mat_fan_black, mat_chrome], parent_col, matrix_world=xf_fan
        )
    )
    return objs


# ---------------------------------------------------------------------------
# 6. NG_D05：英雄主角——跨通道玻璃钢架刷卡闸机雨棚（前段玻璃+SGN05/06，后段红棕棚+SGN13）
# ---------------------------------------------------------------------------
def build_d05_glass_canopy(
    parent_col: bpy.types.Collection, frame: RoadFrame, matlib: MaterialLibrary
) -> list[bpy.types.Object]:
    objs: list[bpy.types.Object] = []

    mat_white = matlib.get_pbr(
        "M_NG_D05_WeatheredWhiteSteel",
        "tex_white_painted_steel",
        "#C9CBC5",
        roughness=0.48,
        metallic=0.22,
        bump_strength=0.12,
        noise_scale=16.0,
        color_mult=(0.90, 0.89, 0.86),
        grime_strength=0.20,
    )
    mat_mullion = matlib.get_pbr(
        "M_NG_D05_GlassMullion", None, "#565B5E", roughness=0.45, metallic=0.55
    )
    mat_stainless = matlib.get_pbr(
        "M_NG_BrushedStainless",
        "tex_brushed_stainless",
        matlib.swatches["brushed_stainless"],
        roughness=0.28,
        metallic=0.88,
        bump_strength=0.06,
    )
    mat_glass = matlib.get_canopy_glass("M_NG_D05_LaminatedGlass")
    mat_galv = matlib.get_pbr(
        "M_NG_GalvanizedBack", None, "#9BA0A4", roughness=0.40, metallic=0.78
    )
    mat_sgn05 = matlib.get_sign(
        "M_NG_SGN05_HelmetNotice",
        "tex_sgn05_helmet_notice",
        matlib.swatches["helmet_sign_bg"],
    )
    mat_sgn06 = matlib.get_sign(
        "M_NG_SGN06_GreenDirStrip",
        "tex_sgn06_green_dir_strip",
        matlib.swatches["green_canopy_sign_bg"],
    )
    mat_sgn13 = matlib.get_sign(
        "M_NG_SGN13_PoliceSticker",
        "tex_sgn13_police_sticker",
        matlib.swatches["police_sticker_bg"],
    )
    mat_rear_frame = matlib.get_pbr(
        "M_NG_D05_RearBrownFrame",
        None,
        matlib.swatches["rear_canopy_frame"],
        roughness=0.52,
        metallic=0.62,
        bump_strength=0.10,
    )
    mat_rear_roof = matlib.get_pbr(
        "M_NG_D05_RearBurgundyRoof",
        None,
        matlib.swatches["rear_canopy_brown"],
        roughness=0.54,
        metallic=0.42,
        bump_strength=0.14,
        color_var=0.09,
    )
    mat_jbox = matlib.get_pbr("M_NG_D05_JunctionBox", None, "#D5D0C3", roughness=0.48)

    # ---- 前段玻璃钢架结构坐标（Round 3 依 ov_n2s_t009 精准回调）----
    # 东柱向西（n2s_t009 视角向右）回调 -0.13 m 至 n=-1.98（坐落路缘石顶沿，匹配实拍不悬空），
    # 局部单坡排水：西沿 n=-4.82 dz=2.49 m -> 东悬挑外缘 n=-0.45 dz=2.75 m
    s_f0, s_f1 = 21.60, 25.80
    s_fmid = 0.5 * (s_f0 + s_f1)  # 23.70
    n_west_col = -4.75
    n_east_col = -1.98
    n_cant_east = -0.45
    n_cant_west = -4.82

    z_ref = frame.west_curb_z(s_fmid)
    xf_front = frame.local_matrix(s_fmid, 0.0, z_ref)
    # 在局部系中：X = n（绝对偏移，因为原点在 n=0），Y = s_fmid - s（北为 +Y，南为 -Y！）
    def _f_pt(s_val: float, n_val: float, dz_from_ref: float) -> Vector:
        return Vector((n_val, s_fmid - s_val, dz_from_ref))

    def _roof_beam_z(n_val: float) -> float:
        # 从西沿 -4.82 (z=2.49) 缓升至东挑檐 -0.45 (z=2.75)（较 R1 降 0.15 m）
        t = (n_val - n_cant_west) / (n_cant_east - n_cant_west)
        return 2.49 + t * 0.26

    # ---- (6A) 前段微做旧白色 100×100 方钢立柱 + 横向主挑梁 + 纵向檩条 + 不锈钢玻璃爪件 ----
    bm_st = bmesh.new()
    col_s_list = (21.80, 25.70)  # 后柱微退至 25.70，确保与回调后 NG_D07 (s=25.34) 净距 >= 10 cm
    for cs in col_s_list:
        for cn in (n_east_col, n_west_col):
            # 东柱 n=-1.98 与西柱 n=-4.75 均稳落路缘石/地台面（west_curb_z），立柱深埋 -0.32 m 零悬空
            g_world_z = frame.west_curb_z(cs)
            local_ground_z = g_world_z - z_ref
            top_z = _roof_beam_z(cn) - 0.075
            h_col = top_z - (local_ground_z - 0.32)
            zc = 0.5 * (top_z + (local_ground_z - 0.32))
            # 100×100 mm 白色方钢立柱
            bm_add_box(bm_st, _f_pt(cs, cn, zc), Vector((0.10, 0.10, h_col)), mat_idx=0)
            # 柱脚法兰钢板（东柱紧凑 160×160 mm 贴合路缘顶面，西柱 200×200 mm）
            fl_w = 0.16 if cn == n_east_col else 0.20
            bolt_off = 0.056 if cn == n_east_col else 0.072
            bm_add_box(
                bm_st, _f_pt(cs, cn, local_ground_z + 0.008), Vector((fl_w, fl_w, 0.016)), mat_idx=0
            )
            # 4 颗地脚螺栓帽
            for bx in (-bolt_off, bolt_off):
                for by in (-bolt_off, bolt_off):
                    bm_add_cylinder(
                        bm_st,
                        _f_pt(cs, cn + bx, local_ground_z + 0.016) + Vector((0.0, by, 0.0)),
                        _f_pt(cs, cn + bx, local_ground_z + 0.032) + Vector((0.0, by, 0.0)),
                        0.009,
                        segs=6,
                        mat_idx=1,
                    )

    # 后东柱上部小接线盒（实拍 n2s_t009 中后白柱 SGN13 上方清晰可见）
    bm_add_box(bm_st, _f_pt(25.60, n_east_col, 2.20), Vector((0.17, 0.10, 0.21)), mat_idx=2, bevel_width=0.006)

    # 3 根横向主挑梁（工字/方钢截面 0.09×0.14 m，s = 21.80, 23.75, 25.70，悬挑至 n=-0.45）
    slope_ang = math.atan2(0.26, n_cant_east - n_cant_west)  # 绕 Y 轴负角使 +X 抬升
    rot_slope = Matrix.Rotation(-slope_ang, 4, "Y")
    span_n = math.hypot(n_cant_east - n_cant_west, 0.26)
    mid_n = 0.5 * (n_cant_west + n_cant_east)
    mid_bz = _roof_beam_z(mid_n)

    for bs in (21.80, 23.75, 25.70):
        # 工字梁腹板 + 上下翼缘（精致立体感，n2s_t009 仰视细节拉满！）
        bm_add_box(bm_st, _f_pt(bs, mid_n, mid_bz), Vector((span_n, 0.022, 0.132)), mat_idx=0, rot=rot_slope)
        bm_add_box(
            bm_st,
            _f_pt(bs, mid_n, mid_bz) + (rot_slope @ Vector((0.0, 0.0, 0.068))),
            Vector((span_n, 0.092, 0.014)),
            mat_idx=0,
            rot=rot_slope,
        )
        bm_add_box(
            bm_st,
            _f_pt(bs, mid_n, mid_bz) + (rot_slope @ Vector((0.0, 0.0, -0.068))),
            Vector((span_n, 0.092, 0.014)),
            mat_idx=0,
            rot=rot_slope,
        )
        # 东柱悬挑斜撑角钢（增强结构真实感）
        if bs in col_s_list:
            p_k0 = _f_pt(bs, n_east_col + 0.05, _roof_beam_z(n_east_col) - 0.36)
            p_k1 = _f_pt(bs, n_east_col + 0.42, _roof_beam_z(n_east_col + 0.42) - 0.07)
            bm_add_cylinder(bm_st, p_k0, p_k1, 0.022, segs=8, mat_idx=0, smooth=False)

    # 东外沿 & 西外沿收边槽钢（s = 21.60 .. 25.80）
    len_s = s_f1 - s_f0
    for edge_n in (n_cant_east, n_cant_west):
        bm_add_box(
            bm_st,
            _f_pt(s_fmid, edge_n, _roof_beam_z(edge_n)),
            Vector((0.055, len_s, 0.145)),
            mat_idx=0,
        )
    # 南北外沿封边主梁（s = 21.60, 25.80）
    for end_s in (s_f0 + 0.025, s_f1 - 0.025):
        bm_add_box(
            bm_st, _f_pt(end_s, mid_n, mid_bz), Vector((span_n, 0.055, 0.140)), mat_idx=0, rot=rot_slope
        )

    # 6 道纵向细钢檩条（50×72 mm，东侧对正 n_east_col = -1.98）
    purlin_ns = (-4.60, -3.80, -3.00, -1.98, -1.22, -0.52)
    for pn in purlin_ns:
        pz = _roof_beam_z(pn) + 0.078
        bm_add_box(
            bm_st, _f_pt(s_fmid, pn, pz), Vector((0.048, len_s - 0.04, 0.064)), mat_idx=0, rot=rot_slope
        )
        # 实拍 n2s_t009 玻璃下可见的不锈钢点式驳接爪件/托架
        for ps_cl in (22.05, 23.25, 24.15, 25.35):
            p_cl0 = _f_pt(ps_cl, pn, pz + 0.028)
            p_cl1 = _f_pt(ps_cl, pn, pz + 0.068)
            bm_add_cylinder(bm_st, p_cl0, p_cl1, 0.014, segs=8, mat_idx=1)
            bm_add_box(bm_st, p_cl1, Vector((0.085, 0.085, 0.010)), mat_idx=1, rot=rot_slope)

    objs.append(
        finalize_bmesh_object(
            "NG_D05_FrontSteelFrame",
            bm_st,
            [mat_white, mat_stainless, mat_jbox],
            parent_col,
            matrix_world=xf_front,
        )
    )

    # ---- (6B) 浅青半透明夹胶玻璃顶板（12 块独立分格玻璃 + 深灰压条胶缝）----
    bm_gl = bmesh.new()
    s_splits = [21.58, 22.64, 23.70, 24.76, 25.82]  # 4 跨沿 s
    n_splits = [n_cant_west - 0.04, -3.40, -1.98, n_cant_east + 0.04]  # 3 列沿 n
    glass_off = 0.148  # 高于主梁中心（坐落于檩条爪件之上）

    for i in range(len(s_splits) - 1):
        sa, sb = s_splits[i], s_splits[i + 1]
        sc = 0.5 * (sa + sb)
        plen_s = (sb - sa) - 0.022
        for j in range(len(n_splits) - 1):
            na, nb = n_splits[j], n_splits[j + 1]
            nc = 0.5 * (na + nb)
            plen_n = math.hypot(nb - na, (nb - na) * math.tan(slope_ang)) - 0.022
            gz = _roof_beam_z(nc) + glass_off
            bm_add_box(
                bm_gl,
                _f_pt(sc, nc, gz),
                Vector((plen_n, plen_s, 0.014)),
                mat_idx=0,
                rot=rot_slope,
                uv_scale=0.65,
            )

    # 玻璃分块压条（纵向+横向深灰胶缝压条）
    for sn_line in s_splits[1:-1]:
        bm_add_box(
            bm_gl,
            _f_pt(sn_line, mid_n, mid_bz + glass_off + 0.004),
            Vector((span_n + 0.08, 0.032, 0.020)),
            mat_idx=1,
            rot=rot_slope,
        )
    for nn_line in n_splits[1:-1]:
        bm_add_box(
            bm_gl,
            _f_pt(s_fmid, nn_line, _roof_beam_z(nn_line) + glass_off + 0.004),
            Vector((0.032, len_s + 0.04, 0.020)),
            mat_idx=1,
            rot=rot_slope,
        )

    objs.append(
        finalize_bmesh_object(
            "NG_D05_GlassRoofPanels",
            bm_gl,
            [mat_glass, mat_mullion],
            parent_col,
            matrix_world=xf_front,
        )
    )

    # ---- (6C) 前白立柱挂牌 SGN_05 & SGN_06 + 后白立柱贴纸 SGN_13 ----
    bm_sg = bmesh.new()
    # SGN_05：前白柱上部圆角竖牌（0.44×0.64 m，Round 3 微抬 +0.07 m -> 中心 dz=2.33 m，2.01..2.65 m），
    # 实测在 n2s_t009 中 y_min ≈ +1.4% 绝不顶裁，且与 SGN_06 零重叠
    z_fcol_g = frame.west_curb_z(21.80) - z_ref
    bm_add_sign_panel(
        bm_sg,
        _f_pt(21.705, n_east_col, z_fcol_g + 2.33),
        width=0.44,
        height=0.64,
        thickness=0.014,
        mat_front=0,
        mat_back=3,
        mat_edge=3,
        corner_radius=0.042,
    )
    # 牌背双镀锌安装支座（稳固锚接至前东柱前缘 s=21.75）
    for br_z in (z_fcol_g + 2.17, z_fcol_g + 2.49):
        bm_add_box(bm_sg, _f_pt(21.732, n_east_col, br_z), Vector((0.085, 0.040, 0.028)), mat_idx=3)
    # SGN_06：前白柱中下细长绿底竖条牌（0.16×1.30 m，dz = 0.62..1.92 m，与 SGN_05 零重叠）
    bm_add_sign_panel(
        bm_sg,
        _f_pt(21.742, n_east_col, z_fcol_g + 1.27),
        width=0.16,
        height=1.30,
        thickness=0.008,
        mat_front=1,
        mat_back=3,
        mat_edge=3,
        corner_radius=0.006,
    )
    # SGN_13：后白柱北面五山派出所报警贴纸（0.135×0.175 m，随 25.70 后柱对齐，dz=1.84 m）
    z_bcol_g = frame.west_curb_z(25.70) - z_ref
    bm_add_sign_panel(
        bm_sg,
        _f_pt(25.645, n_east_col, z_bcol_g + 1.84),
        width=0.135,
        height=0.175,
        thickness=0.005,
        mat_front=2,
        mat_back=3,
        mat_edge=3,
    )

    objs.append(
        finalize_bmesh_object(
            "NG_D05_CanopySigns",
            bm_sg,
            [mat_sgn05, mat_sgn06, mat_sgn13, mat_galv],
            parent_col,
            matrix_world=xf_front,
        )
    )

    # ---- (6D) 后段延伸棚（s=25.8..29.8, n=-4.80..-2.05）：暗红棕钢梁 + 波浪彩钢顶 + 波浪围边 ----
    s_r0, s_r1 = 25.80, 29.80
    s_rmid = 0.5 * (s_r0 + s_r1)  # 27.80
    n_rmid = -3.42
    r_len_s = s_r1 - s_r0  # 4.00 m
    r_wid_n = 2.75         # n = -4.80 .. -2.05
    eave_rz = 2.30
    ridge_rz = 2.74
    z_rref = frame.west_curb_z(s_rmid)
    xf_rear = frame.local_matrix(s_rmid, n_rmid, z_rref)

    bm_re = bmesh.new()
    # 暗红棕方钢立柱（60×60 mm，2 对立柱于 s=27.55 和 s=29.55，配实拍 n2s_t012 可见方钢底垫！）
    for r_s in (27.55, 29.55):
        ly = s_rmid - r_s
        gz_loc = frame.west_curb_z(r_s) - z_rref
        for lx in (-1.30, 1.24):
            h_p = eave_rz - (gz_loc - 0.25)
            zc = 0.5 * (eave_rz + gz_loc - 0.25)
            bm_add_box(bm_re, Vector((lx, ly, zc)), Vector((0.062, 0.062, h_p)), mat_idx=0)
            bm_add_box(bm_re, Vector((lx, ly, gz_loc + 0.010)), Vector((0.15, 0.15, 0.020)), mat_idx=0)
    # 纵梁与人字形斜屋架
    for lx in (-1.30, 1.24):
        bm_add_box(bm_re, Vector((lx, 0.0, eave_rz)), Vector((0.065, r_len_s, 0.085)), mat_idx=0)
    bm_add_box(bm_re, Vector((0.0, 0.0, ridge_rz - 0.04)), Vector((0.065, r_len_s, 0.080)), mat_idx=0)
    for r_s in (25.88, 27.55, 29.55):
        ly = s_rmid - r_s
        bm_add_cylinder(
            bm_re, Vector((-1.32, ly, eave_rz)), Vector((0.0, ly, ridge_rz - 0.03)), 0.028, segs=8, mat_idx=0, smooth=False
        )
        bm_add_cylinder(
            bm_re, Vector((1.26, ly, eave_rz)), Vector((0.0, ly, ridge_rz - 0.03)), 0.028, segs=8, mat_idx=0, smooth=False
        )
        bm_add_cylinder(
            bm_re, Vector((-1.30, ly, eave_rz)), Vector((1.24, ly, eave_rz)), 0.022, segs=8, mat_idx=0, smooth=False
        )

    # 3D 真实波浪彩钢双坡延伸顶棚（正弦波纹沿 s 方向起伏）
    uv_re = _ensure_uv_layer(bm_re)
    ny_corr = 44  # ~22 个清晰彩钢波峰
    for side in (-1.0, 1.0):
        x_in = 0.0
        x_out = side * (r_wid_n * 0.5 + 0.08)
        nx_s = 6
        grid_r: list[list[bmesh.types.BMVert]] = []
        for iy in range(ny_corr + 1):
            vy = iy / ny_corr
            ly = -r_len_s * 0.5 + vy * r_len_s
            corr_z = 0.018 * math.sin(vy * math.pi * 28.0)
            row = []
            for ix in range(nx_s + 1):
                ux = ix / nx_s
                lx = x_in + ux * (x_out - x_in)
                lz = ridge_rz + ux * (eave_rz - ridge_rz) + corr_z + 0.025
                row.append(bm_re.verts.new(Vector((lx, ly, lz))))
            grid_r.append(row)
        for iy in range(ny_corr):
            for ix in range(nx_s):
                if side > 0:
                    verts_f = [grid_r[iy][ix], grid_r[iy][ix + 1], grid_r[iy + 1][ix + 1], grid_r[iy + 1][ix]]
                else:
                    verts_f = [grid_r[iy][ix + 1], grid_r[iy][ix], grid_r[iy + 1][ix], grid_r[iy + 1][ix + 1]]
                f = bm_re.faces.new(verts_f)
                f.material_index = 1
                f.smooth = True
                for idx_l, lp in enumerate(f.loops):
                    lp[uv_re].uv = ((ix / nx_s, iy / ny_corr * 4.0), ((ix + 1) / nx_s, iy / ny_corr * 4.0), ((ix + 1) / nx_s, (iy + 1) / ny_corr * 4.0), (ix / nx_s, (iy + 1) / ny_corr * 4.0))[idx_l]

    # 东沿招牌波浪裙边（实拍 n2s_t010/t011/t012 清晰可见深酒红弧形波浪檐）
    x_val = r_wid_n * 0.5 + 0.06
    n_sc = 36
    v_top_row = []
    v_bot_row = []
    for k in range(n_sc + 1):
        t = k / n_sc
        ly = -r_len_s * 0.5 + t * r_len_s
        # 半圆弧扇贝波浪底缘
        scallop_d = 0.16 + 0.075 * abs(math.sin(t * math.pi * 16.0))
        v_top_row.append(bm_re.verts.new(Vector((x_val, ly, eave_rz + 0.01))))
        v_bot_row.append(bm_re.verts.new(Vector((x_val + 0.012, ly, eave_rz - scallop_d))))
    for k in range(n_sc):
        f = bm_re.faces.new([v_top_row[k], v_top_row[k + 1], v_bot_row[k + 1], v_bot_row[k]])
        f.material_index = 1
        f.smooth = False
        f.loops[0][uv_re].uv = (k / n_sc * 4.0, 1.0)
        f.loops[1][uv_re].uv = ((k + 1) / n_sc * 4.0, 1.0)
        f.loops[2][uv_re].uv = ((k + 1) / n_sc * 4.0, 0.0)
        f.loops[3][uv_re].uv = (k / n_sc * 4.0, 0.0)

    objs.append(
        finalize_bmesh_object(
            "NG_D05_RearExtensionCanopy",
            bm_re,
            [mat_rear_frame, mat_rear_roof],
            parent_col,
            matrix_world=xf_rear,
        )
    )
    return objs


# ---------------------------------------------------------------------------
# 7. NG_D06：人行通道不锈钢刷卡翼闸阵列（s=23.85, n=-4.55..-2.25，4机箱/3通道）
# ---------------------------------------------------------------------------
def build_d06_turnstiles(
    parent_col: bpy.types.Collection, frame: RoadFrame, matlib: MaterialLibrary
) -> list[bpy.types.Object]:
    mat_ss = matlib.get_pbr(
        "M_NG_BrushedStainless",
        "tex_brushed_stainless",
        matlib.swatches["brushed_stainless"],
        roughness=0.28,
        metallic=0.88,
        bump_strength=0.06,
    )
    mat_dark_glass = matlib.get_pbr(
        "M_NG_D06_TopReaderGlass", None, "#111417", roughness=0.10, metallic=0.12, coat_weight=0.6
    )
    mat_slot = matlib.get_pbr("M_NG_D06_DarkSlot", None, "#191B1D", roughness=0.65, metallic=0.3)
    mat_sgn07 = matlib.get_sign(
        "M_NG_SGN07_PedEntry",
        "tex_sgn07_ped_entry",
        matlib.swatches["green_canopy_sign_bg"],
    )
    mat_sgn07_circ = matlib.get_sign(
        "M_NG_SGN07_EntryCircle",
        "tex_sgn07_entry_circle",
        matlib.swatches["green_canopy_sign_bg"],
    )
    mat_led_g = matlib.get_emissive("M_NG_D06_GreenArrowLED", "#1CE862", strength=3.5)
    mat_wing = matlib.get_acrylic_wing("M_NG_D06_AcrylicWing")
    mat_wing_stripe = matlib.get_pbr("M_NG_D06_WingRedStripe", None, "#CC2830", roughness=0.35)

    # 位于玻璃雨棚正下方，s 中心 23.85（机身 s=23.15..24.55，距 NG_D07 >= 35 cm）
    # Round 3：4 台 0.19 m 纤细不锈钢机箱以 0.68 m 中心距均布 -> 3 条人行通道净宽仍精确保持 0.490 m，
    # 且 idx=0 北端面 SGN_07“人行入口”完全避开 NG_D05 前白柱遮挡，清晰露出于白柱右侧，双绿圆标保持入画！
    s_ts = 23.85
    cab_ns = (-2.56, -3.24, -3.92, -4.60)
    cab_l, cab_w, cab_h = 1.40, 0.19, 1.02
    z_g = frame.west_curb_z(s_ts)
    xf_ts = frame.local_matrix(s_ts, 0.0, z_g)

    bm_cab = bmesh.new()
    bm_wing = bmesh.new()

    for idx, cn in enumerate(cab_ns):
        r_end = cab_w * 0.5  # 0.095 m 圆弧端头
        straight_l = cab_l - 2.0 * r_end  # 1.21 m 直段
        # 底座踢脚收口（h=0.045 m）
        bm_add_box(bm_cab, Vector((cn, 0.0, 0.0225)), Vector((cab_w + 0.02, straight_l, 0.045)), mat_idx=2)
        # 主拉丝不锈钢细长机身（直段 + 南北半圆柱圆角端头）
        bm_add_box(bm_cab, Vector((cn, 0.0, cab_h * 0.5)), Vector((cab_w, straight_l, cab_h)), mat_idx=0)
        for end_y in (straight_l * 0.5, -straight_l * 0.5):
            bm_add_cylinder(
                bm_cab,
                Vector((cn, end_y, 0.0)),
                Vector((cn, end_y, cab_h)),
                r_end,
                segs=16,
                mat_idx=0,
            )
        # 顶部略凸不锈钢顶盖倒角板
        bm_add_box(
            bm_cab, Vector((cn, 0.0, cab_h + 0.008)), Vector((cab_w - 0.01, straight_l + 0.04, 0.016)), mat_idx=0, bevel_width=0.004
        )
        # 顶部前后黑色高光刷卡感应读头区 + 绿色通行指示条
        for py_pad in (0.42, -0.42):
            bm_add_box(
                bm_cab, Vector((cn, py_pad, cab_h + 0.017)), Vector((0.145, 0.22, 0.010)), mat_idx=1, bevel_width=0.003
            )
        bm_add_box(bm_cab, Vector((cn, 0.56, cab_h + 0.018)), Vector((0.068, 0.040, 0.006)), mat_idx=5)

        # 侧面翼闸伸缩黑槽口（通道朝向侧）
        if idx < len(cab_ns) - 1:
            bm_add_box(bm_cab, Vector((cn - r_end - 0.001, 0.0, 0.56)), Vector((0.008, 0.042, 0.62)), mat_idx=2)
        if idx > 0:
            bm_add_box(bm_cab, Vector((cn + r_end + 0.001, 0.0, 0.56)), Vector((0.008, 0.042, 0.62)), mat_idx=2)

        # 北端面挂牌（最东台与最西台贴竖绿 SGN_07“人行入口”，idx=1/2 北端面贴绿底圆标“入口”）
        north_face_y = straight_l * 0.5 + r_end + 0.006
        if idx in (0, 3):
            bm_add_sign_panel(
                bm_cab,
                Vector((cn, north_face_y, 0.62)),
                width=0.162,
                height=0.54,
                thickness=0.006,
                mat_front=3,
                mat_back=0,
                mat_edge=0,
                corner_radius=0.008,
            )
            if idx == 0:
                bm_add_disk_sign(
                    bm_cab,
                    Vector((cn - r_end - 0.004, 0.42, 0.70)),
                    radius=0.072,
                    thickness=0.005,
                    mat_front=4,
                    mat_back=0,
                    mat_edge=0,
                    yaw_deg=90.0,
                )
        else:
            bm_add_disk_sign(
                bm_cab,
                Vector((cn, north_face_y, 0.74)),
                radius=0.082,
                thickness=0.006,
                mat_front=4,
                mat_back=0,
                mat_edge=0,
            )

    # 透明亚克力扇形摆臂（3 条 0.49 m 通道，每条 2 片相对伸出的扇形翼板，微留 3cm 中心缝）
    uv_w = _ensure_uv_layer(bm_wing)
    r_end = cab_w * 0.5
    for ch in range(len(cab_ns) - 1):
        n_e = cab_ns[ch] - r_end      # 东机箱西壁
        n_w = cab_ns[ch + 1] + r_end  # 西机箱东壁
        aisle_w = n_e - n_w           # 0.490 m
        wing_span = aisle_w * 0.465   # 单片伸出 ~0.228 m
        for side_dir, x_root in ((-1.0, n_e), (1.0, n_w)):
            x_tip = x_root + side_dir * wing_span
            # 扇形梯形透明亚克力翼（厚 12 mm，高 0.56 m，外端略圆斜切）
            pts_xz = [
                (x_root, 0.28),
                (x_tip, 0.36),
                (x_tip, 0.78),
                (x_root, 0.84),
            ]
            t_h = 0.006
            f_vs = [bm_wing.verts.new(Vector((px, t_h, pz))) for (px, pz) in pts_xz]
            b_vs = [bm_wing.verts.new(Vector((px, -t_h, pz))) for (px, pz) in pts_xz]
            if side_dir > 0:
                f1 = bm_wing.faces.new(f_vs)
                f2 = bm_wing.faces.new(list(reversed(b_vs)))
            else:
                f1 = bm_wing.faces.new(list(reversed(f_vs)))
                f2 = bm_wing.faces.new(b_vs)
            f1.material_index = 0
            f2.material_index = 0
            for k in range(4):
                kn = (k + 1) % 4
                fs = bm_wing.faces.new([f_vs[k], f_vs[kn], b_vs[kn], b_vs[k]])
                fs.material_index = 0
            # 前缘醒目红警示贴条
            bm_add_box(
                bm_wing,
                Vector((x_tip - side_dir * 0.015, 0.0, 0.57)),
                Vector((0.022, 0.014, 0.34)),
                mat_idx=1,
            )
    bmesh.ops.recalc_face_normals(bm_wing, faces=bm_wing.faces)
    for f in bm_wing.faces:
        for k, lp in enumerate(f.loops):
            lp[uv_w].uv = ((0, 0), (1, 0), (1, 1), (0, 1))[k % 4]

    obj_cab = finalize_bmesh_object(
        "NG_D06_TurnstileCabinets",
        bm_cab,
        [mat_ss, mat_dark_glass, mat_slot, mat_sgn07, mat_sgn07_circ, mat_led_g],
        parent_col,
        matrix_world=xf_ts,
    )
    obj_wing = finalize_bmesh_object(
        "NG_D06_AcrylicWings",
        bm_wing,
        [mat_wing, mat_wing_stripe],
        parent_col,
        matrix_world=xf_ts,
    )
    return [obj_cab, obj_wing]


# ---------------------------------------------------------------------------
# 8. NG_D07：西侧非机动车刷卡柱 + 香槟棕机箱 + 800元绿牌小升降杆（Round 2 退移至 s≈25.34 m）
# ---------------------------------------------------------------------------
def build_d07_bike_barrier(
    parent_col: bpy.types.Collection, frame: RoadFrame, matlib: MaterialLibrary
) -> list[bpy.types.Object]:
    objs: list[bpy.types.Object] = []

    mat_black_post = matlib.get_pbr(
        "M_NG_D07_BlackSwipePost", None, "#1D1F22", roughness=0.42, metallic=0.58, bump_strength=0.06
    )
    mat_dark_cap = matlib.get_pbr(
        "M_NG_D07_CabinetCapBlack", None, "#191B1E", roughness=0.38, metallic=0.35
    )
    mat_tan_body = matlib.get_pbr(
        "M_NG_D07_ChampagneCabinetBody",
        None,
        matlib.swatches["tan_bike_barrier_cabinet"],
        roughness=0.38,
        metallic=0.48,
        bump_strength=0.06,
        coat_weight=0.12,
    )
    mat_tan_front = matlib.get_sign(
        "M_NG_D07_ParkingsystemFront",
        "tex_tan_barrier_parkingsystem",
        matlib.swatches["tan_bike_barrier_cabinet"],
        roughness=0.36,
        metallic=0.35,
    )
    mat_sgn09 = matlib.get_sign(
        "M_NG_SGN09_SwipePostWest",
        "tex_sgn09_swipe_post_west",
        matlib.swatches["green_canopy_sign_bg"],
    )
    mat_west_notice = matlib.get_sign(
        "M_NG_D07_WestSwipeNotice",
        "tex_west_swipe_notice",
        "#DCDAD3",
        roughness=0.48,
        metallic=0.04,
    )
    mat_sgn08 = matlib.get_sign(
        "M_NG_SGN08_Boom800Yuan",
        "tex_sgn08_boom_800yuan",
        matlib.swatches["green_800_strip_bg"],
    )
    mat_silver = matlib.get_pbr(
        "M_NG_D07_SilverAluminum", None, "#C8CDD0", roughness=0.26, metallic=0.90
    )
    mat_rfid_white = matlib.get_pbr(
        "M_NG_D07_WhiteRFIDBox", None, "#E0E0DA", roughness=0.36, specular=0.50
    )
    mat_green_light = matlib.get_emissive("M_NG_D07_GreenStatusLight", "#18F255", strength=6.0)
    mat_boom_white = matlib.get_pbr(
        "M_NG_D07_BoomWhiteAlu", None, "#E5E7E9", roughness=0.30, metallic=0.25, coat_weight=0.22
    )
    mat_boom_red = matlib.get_pbr(
        "M_NG_D07_BoomRedFoam", None, "#C42228", roughness=0.52, metallic=0.06
    )
    mat_yellow_clamp = matlib.get_pbr("M_NG_D07_YellowHubClamp", None, "#DCA81A", roughness=0.40)

    # ---- (8A) 黑色瘦长方管读卡立柱（Round 3 依 ov_n2s_t009 向右回调 -0.16 m 至 n=-2.28）----
    s_post, n_post = 25.00, -2.28
    z_post_g = frame.west_curb_z(s_post)
    xf_post = frame.local_matrix(s_post, n_post, z_post_g)
    bm_post = bmesh.new()

    # 钢底座法兰（下埋稳接地台）
    bm_add_box(bm_post, Vector((0.0, 0.0, -0.02)), Vector((0.20, 0.20, 0.06)), mat_idx=0)
    # 主黑方管柱身（0.125×0.125 m，高 1.44 m）
    bm_add_box(bm_post, Vector((0.0, 0.0, 0.72)), Vector((0.125, 0.125, 1.44)), mat_idx=0, bevel_width=0.005)
    # 顶部黑盖沿
    bm_add_box(bm_post, Vector((0.0, 0.0, 1.455)), Vector((0.145, 0.145, 0.032)), mat_idx=0)
    # 正北面贴附 tex_sgn09_swipe_post_west（“↑↑请刷卡↑↑ / 入闸请刷卡”，0.115×0.78 m，dz=0.52..1.30 m）
    bm_add_sign_panel(
        bm_post,
        Vector((0.0, 0.066, 0.91)),
        width=0.115,
        height=0.78,
        thickness=0.004,
        mat_front=1,
        mat_back=0,
        mat_edge=0,
    )
    # 立柱上方延伸短银杆 + 旧化告示方牌（严格 1:1 映射 R3-1 真实中文 1024×1280 tex_west_swipe_notice，0.224×0.280 严守 0.80 纵横比无拉伸/倒置！）
    bm_add_cylinder(
        bm_post, Vector((0.0, 0.0, 1.47)), Vector((0.0, 0.0, 1.63)), 0.022, segs=14, mat_idx=2
    )
    bm_add_box(bm_post, Vector((0.0, 0.0, 1.79)), Vector((0.252, 0.026, 0.312)), mat_idx=0, bevel_width=0.004)
    bm_add_sign_panel(
        bm_post,
        Vector((0.0, 0.016, 1.79)),
        width=0.224,
        height=0.280,
        thickness=0.004,
        mat_front=3,
        mat_back=0,
        mat_edge=0,
        corner_radius=0.004,
    )

    objs.append(
        finalize_bmesh_object(
            "NG_D07_WestSwipePost",
            bm_post,
            [mat_black_post, mat_sgn09, mat_silver, mat_west_notice],
            parent_col,
            matrix_world=xf_post,
        )
    )

    # ---- (8B) 香槟棕 parkingsystem 机箱（Round 3 同步向西回调 -0.16 m 至 n=-2.18，稳坐地台）+ 发光绿灯/白RFID盒 ----
    s_cab, n_cab = 25.34, -2.18  # 东面位于 n=-2.05，杆从此出至 n_max=0.00 m（收短 0.16 m，距 C07 >= 0.34 m！）
    z_cab_g = frame.west_curb_z(s_cab)
    xf_cab = frame.local_matrix(s_cab, n_cab, z_cab_g)
    bm_cab = bmesh.new()

    cab_n_w, cab_s_l, cab_h = 0.26, 0.32, 1.02
    # 深灰实心基座下延至大坪以下 -0.18 m，确保路缘边缘零悬空
    bm_add_box(bm_cab, Vector((0.0, 0.0, -0.09)), Vector((cab_n_w + 0.02, cab_s_l + 0.02, 0.18)), mat_idx=1)
    # 主香槟棕机箱壳体（倒角矩形金属机箱，高 0.965 m）
    bm_add_box(
        bm_cab, Vector((0.0, 0.0, 0.482)), Vector((cab_n_w, cab_s_l, 0.965)), mat_idx=0, bevel_width=0.012
    )
    # 顶部深炭黑翻盖顶帽（0.28×0.34×0.055 m，总高 1.02 m）
    bm_add_box(
        bm_cab, Vector((0.0, 0.0, 0.992)), Vector((cab_n_w + 0.02, cab_s_l + 0.02, 0.055)), mat_idx=1, bevel_width=0.008
    )
    # 正北面完整 UV 映射 tex_tan_barrier_parkingsystem（含红 LED、蓝车标、parkingsystem 与散热孔）
    bm_add_sign_panel(
        bm_cab,
        Vector((0.0, cab_s_l * 0.5 + 0.003, 0.485)),
        width=cab_n_w - 0.026,
        height=0.92,
        thickness=0.004,
        mat_front=2,
        mat_back=0,
        mat_edge=0,
    )
    # 东侧面（+X）道闸转轴法兰与黄色防撞卡扣（齐平实拍红 LED 高度：dz_curb = 0.86 m = plaza_z + 1.00 m）
    hub_z_loc = 0.86
    bm_add_cylinder(
        bm_cab,
        Vector((cab_n_w * 0.5 - 0.01, 0.0, hub_z_loc)),
        Vector((cab_n_w * 0.5 + 0.045, 0.0, hub_z_loc)),
        0.052,
        segs=18,
        mat_idx=6,
    )
    bm_add_cylinder(
        bm_cab,
        Vector((cab_n_w * 0.5 + 0.045, 0.0, hub_z_loc)),
        Vector((cab_n_w * 0.5 + 0.085, 0.0, hub_z_loc)),
        0.036,
        segs=16,
        mat_idx=3,
    )

    # 机箱顶部高立银色读卡杆 + 发光绿色圆柱警示灯 + 顶部白色方形 RFID 读头盒（总高 2.15 m！）
    mast_xy = Vector((-0.02, -0.02, 1.02))
    # 黑色锥形底座套
    bm_add_cylinder(bm_cab, mast_xy, mast_xy + Vector((0.0, 0.0, 0.085)), 0.044, 0.032, segs=16, mat_idx=1)
    # 银色圆立杆（1.10 .. 1.92 m）
    bm_add_cylinder(
        bm_cab, Vector((-0.02, -0.02, 1.09)), Vector((-0.02, -0.02, 1.60)), 0.028, segs=18, mat_idx=3
    )
    # 发光绿色圆柱状态指示灯（dz = 1.62 .. 1.78 m，上下白色灯座圈）
    bm_add_cylinder(
        bm_cab, Vector((-0.02, -0.02, 1.59)), Vector((-0.02, -0.02, 1.63)), 0.040, segs=18, mat_idx=4
    )
    bm_add_cylinder(
        bm_cab, Vector((-0.02, -0.02, 1.63)), Vector((-0.02, -0.02, 1.77)), 0.039, segs=20, mat_idx=5
    )
    bm_add_cylinder(
        bm_cab, Vector((-0.02, -0.02, 1.77)), Vector((-0.02, -0.02, 1.81)), 0.040, segs=18, mat_idx=4
    )
    # 顶部白色方形 RFID/UHF 读头盒（0.24×0.24×0.085 m，微俯 8° 对准北侧来车，顶高 2.15 m）
    bm_add_cylinder(
        bm_cab, Vector((-0.02, -0.02, 1.81)), Vector((-0.02, -0.02, 1.96)), 0.022, segs=14, mat_idx=3
    )
    bm_add_box(
        bm_cab,
        Vector((-0.02, 0.02, 2.02)),
        Vector((0.24, 0.085, 0.24)),
        mat_idx=4,
        rot=Matrix.Rotation(math.radians(-8.0), 4, "X"),
        bevel_width=0.012,
    )

    objs.append(
        finalize_bmesh_object(
            "NG_D07_BarrierCabinetAndMast",
            bm_cab,
            [
                mat_tan_body,
                mat_dark_cap,
                mat_tan_front,
                mat_silver,
                mat_rfid_white,
                mat_green_light,
                mat_yellow_clamp,
            ],
            parent_col,
            matrix_world=xf_cab,
        )
    )

    # ---- (8C) 横跨西侧非机动车道的红白圆铝小升降杆 + 正北面 800元深绿白字贴纸 ----
    # 杆心高 = plaza_z(25.34) + 1.00 m，Round 3 末端收短 0.16 m：向东跨越 n = -2.02 .. 0.00（距 2C 护栏 >= 0.34 m！）
    boom_z = frame.plaza_z(s_cab) + 1.00
    xf_boom = frame.local_matrix(s_cab, 0.0, boom_z)
    bm_boom = bmesh.new()
    r_stub = 0.024
    r_boom = 0.040

    # 内段银色铝管连接轴（n = -2.02 .. -1.78，稳接回调后机箱东轴法兰）
    bm_add_cylinder(
        bm_boom, Vector((-2.02, 0.0, 0.0)), Vector((-1.78, 0.0, 0.0)), r_stub, segs=18, mat_idx=0
    )
    # 靠机箱侧红色防撞海绵套（n = -1.78 .. -1.50）
    bm_add_cylinder(
        bm_boom, Vector((-1.78, 0.0, 0.0)), Vector((-1.50, 0.0, 0.0)), r_boom + 0.002, segs=22, mat_idx=2
    )
    # 中段白色主圆铝管身（n = -1.50 .. -0.07）
    bm_add_cylinder(
        bm_boom, Vector((-1.50, 0.0, 0.0)), Vector((-0.07, 0.0, 0.0)), r_boom, segs=24, mat_idx=1
    )
    # 自由东端红色海绵端帽（n = -0.07 .. 0.00，较 R2 +0.16 收短 0.16 m）
    bm_add_cylinder(
        bm_boom, Vector((-0.07, 0.0, 0.0)), Vector((0.00, 0.0, 0.0)), r_boom + 0.002, r_boom - 0.003, segs=22, mat_idx=2
    )

    # 杆身中段正北面精确贴附弧形深绿白字贴纸 SGN_08（“一车一杆，损坏赔偿800元”）
    # n = -1.36 .. -0.31（长 1.05 m），半径 r = 0.0414 m（高出管壁 1.4 mm 零穿插）
    uv_bm = _ensure_uv_layer(bm_boom)
    x_left_e = -0.31   # u = 0.0（左）
    x_right_w = -1.36  # u = 1.0（右）
    r_sticker = r_boom + 0.0014
    arc_half = math.radians(56.0)  # 弧高 = 2 * 0.0414 * 0.977 ≈ 0.081 m，完美匹配 0.08 m 规格！
    n_u, n_v = 12, 8

    st_grid: list[list[bmesh.types.BMVert]] = []
    for iv in range(n_v + 1):
        tv = iv / n_v
        ang = -arc_half + tv * (2.0 * arc_half)  # -56°(下) .. +56°(上)
        py = r_sticker * math.cos(ang)  # >0 朝北(+Y)
        pz = r_sticker * math.sin(ang)
        row = []
        for iu in range(n_u + 1):
            tu = iu / n_u
            px = x_left_e + tu * (x_right_w - x_left_e)
            row.append(bm_boom.verts.new(Vector((px, py, pz))))
        st_grid.append(row)

    for iv in range(n_v):
        v0, v1 = iv / n_v, (iv + 1) / n_v
        for iu in range(n_u):
            u0, u1 = iu / n_u, (iu + 1) / n_u
            # [v00, v10, v11, v01]：(v10-v00)沿 -X，(v01-v00)沿 +Z -> (-X)×(+Z) = (+Y 朝北！)
            f = bm_boom.faces.new([
                st_grid[iv][iu],
                st_grid[iv][iu + 1],
                st_grid[iv + 1][iu + 1],
                st_grid[iv + 1][iu],
            ])
            f.material_index = 3
            f.smooth = True
            f.loops[0][uv_bm].uv = (u0, v0)
            f.loops[1][uv_bm].uv = (u1, v0)
            f.loops[2][uv_bm].uv = (u1, v1)
            f.loops[3][uv_bm].uv = (u0, v1)

    objs.append(
        finalize_bmesh_object(
            "NG_D07_BoomArm800",
            bm_boom,
            [mat_silver, mat_boom_white, mat_boom_red, mat_sgn08],
            parent_col,
            matrix_world=xf_boom,
        )
    )
    return objs


# ---------------------------------------------------------------------------
# 统一装配入口：build(parent_col, ctx) -> dict
# ---------------------------------------------------------------------------
def build(parent_col: bpy.types.Collection, ctx: dict[str, Any] | None = None) -> dict[str, Any]:
    """
    构建西侧 8 项精细资产并全部链接至 parent_col。
    参数:
      parent_col : 目标 Blender Collection
      ctx        : 含 'layout' (dict) 与 'textures_dir' (Path/str) 的上下文字典
    返回:
      包含对象清单、顶点/面数、各资产分组与贴图依赖状态的统计 dict
    """
    ctx = ctx or {}

    layout = ctx.get("layout")
    if layout is None:
        layout = C.load_layout()

    tex_dir_val = ctx.get("textures_dir")
    if tex_dir_val is None:
        tex_dir = Path(C.default_texture_cache_dir()).resolve()
        T.ensure_textures(tex_dir, C.LAYOUT_PATH)
    else:
        tex_dir = Path(tex_dir_val).resolve()

    frame = RoadFrame(layout)
    matlib = MaterialLibrary(layout, tex_dir)

    groups: dict[str, list[bpy.types.Object]] = {
        "NG_B05_NORTH": build_b05_north(parent_col, frame, matlib),
        "NG_D01": build_d01_chainlink_fence(parent_col, frame, matlib),
        "NG_D02": build_d02_signs(parent_col, frame, matlib),
        "NG_D03": build_d03_warning_sign(parent_col, frame, matlib),
        "NG_D04": build_d04_security_tent(parent_col, frame, matlib),
        "NG_D05": build_d05_glass_canopy(parent_col, frame, matlib),
        "NG_D06": build_d06_turnstiles(parent_col, frame, matlib),
        "NG_D07": build_d07_bike_barrier(parent_col, frame, matlib),
    }

    all_objs = [o for lst in groups.values() for o in lst]
    total_verts = sum(len(o.data.vertices) for o in all_objs if o.type == "MESH")
    total_edges = sum(len(o.data.edges) for o in all_objs if o.type == "MESH")
    total_faces = sum(len(o.data.polygons) for o in all_objs if o.type == "MESH")

    return {
        "module": "west_canopy",
        "collection": parent_col.name,
        "object_count": len(all_objs),
        "total_verts": total_verts,
        "total_edges": total_edges,
        "total_faces": total_faces,
        "objects_by_group": {k: [o.name for o in v] for k, v in groups.items()},
        "objects": [o.name for o in all_objs],
        "materials_count": len(matlib.materials),
        "textures": dict(sorted(matlib.texture_usage.items())),
    }


# ---------------------------------------------------------------------------
# __main__ 轻量几何冒烟测试（绝不跑 Cycles 渲染）
# ---------------------------------------------------------------------------
def build_west_canopy(
    layout_path: str | Path | None = None,
    tex_dir: str | Path | None = None,
    collection_name: str | None = None,
    parent_collection: bpy.types.Collection | None = None,
) -> dict[str, Any]:
    """公开入口：确保贴图就绪，创建子集合并构建西侧围网、执勤灰棚与雨棚翼闸几何。"""
    resolved_layout = (
        Path(layout_path).resolve() if layout_path is not None else Path(C.LAYOUT_PATH).resolve()
    )
    if resolved_layout == Path(C.LAYOUT_PATH).resolve():
        layout = C.load_layout()
    else:
        layout = json.loads(resolved_layout.read_text(encoding="utf-8"))

    resolved_tex_dir = (
        Path(tex_dir).resolve()
        if tex_dir is not None
        else Path(C.default_texture_cache_dir()).resolve()
    )
    T.ensure_textures(resolved_tex_dir, resolved_layout)

    col_name = collection_name or C.WEST_CANOPY_COLLECTION_NAME
    root_parent = (
        parent_collection if parent_collection is not None else bpy.context.scene.collection
    )
    col = bpy.data.collections.new(col_name)
    root_parent.children.link(col)

    stats = build(col, {"layout": layout, "textures_dir": resolved_tex_dir})
    stats["layout_path"] = str(resolved_layout)
    stats["tex_dir"] = str(resolved_tex_dir)
    return stats


def _smoke_test(argv: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Standalone smoke test for west_canopy.py.")
    parser.add_argument("--layout", type=Path, default=None)
    parser.add_argument("--tex-dir", type=Path, default=None)
    args = parser.parse_args(argv)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    resolved_layout = (
        Path(args.layout).resolve() if args.layout is not None else Path(C.LAYOUT_PATH).resolve()
    )
    layout = (
        C.load_layout()
        if resolved_layout == Path(C.LAYOUT_PATH).resolve()
        else json.loads(resolved_layout.read_text(encoding="utf-8"))
    )
    stats = build_west_canopy(
        layout_path=args.layout,
        tex_dir=args.tex_dir,
        collection_name=C.WEST_CANOPY_COLLECTION_NAME,
    )
    col = bpy.data.collections[stats["collection"]]

    # 1. 检查所有预期对象/执勤内设均已创建并链接到 parent_col（北段 3 旧树池已铺实，无空洞 TreePits 对象）
    col_names = {o.name for o in col.objects}
    required_objects = [
        "NG_B05_NORTH_Curb",
        "NG_B05_NORTH_BrickPlatform",
        "NG_D01_FencePostsAndRails",
        "NG_D01_ChainlinkMesh",
        "NG_D02_A_TonggaoSign",
        "NG_D02_B_WayfindingPole",
        "NG_D03_DormWarningSign",
        "NG_D04_TentFrame",
        "NG_D04_TentCanopy",
        "NG_D04_BlueTarpaulin",
        "NG_D04_WhiteLeanBoard",
        "NG_D04_DutyDesk",
        "NG_D04_WhiteOfficeChair",
        "NG_D04_BrownWoodChair",
        "NG_D04_FloorFan",
        "NG_D05_FrontSteelFrame",
        "NG_D05_GlassRoofPanels",
        "NG_D05_CanopySigns",
        "NG_D05_RearExtensionCanopy",
        "NG_D06_TurnstileCabinets",
        "NG_D06_AcrylicWings",
        "NG_D07_WestSwipePost",
        "NG_D07_BarrierCabinetAndMast",
        "NG_D07_BoomArm800",
    ]
    missing = [n for n in required_objects if n not in col_names]
    assert not missing, f"缺失必要对象: {missing}"

    # 1B. 校验全部贴图（含新增 tex_west_swipe_notice）均为 loaded、0 fallback
    fallbacks = [k for k, v in stats["textures"].items() if v != "loaded"]
    missing_keys = [k for k in EXPECTED_TEXTURE_KEYS if k not in stats["textures"]]
    assert not fallbacks, f"存在贴图回退 fallback: {fallbacks}"
    assert not missing_keys, f"未使用的预期贴图键: {missing_keys}"

    # 2. 逐网格检查零 NaN、零退化面、均有 UV 通道
    degen_total = 0
    nan_total = 0
    no_uv = []
    for obj in col.objects:
        if obj.type != "MESH":
            continue
        me = obj.data
        assert len(me.vertices) > 0 and len(me.polygons) > 0, f"空网格: {obj.name}"
        if not me.uv_layers:
            no_uv.append(obj.name)
        for v in me.vertices:
            if not (math.isfinite(v.co.x) and math.isfinite(v.co.y) and math.isfinite(v.co.z)):
                nan_total += 1
        for p in me.polygons:
            if p.area < 1e-7:
                degen_total += 1

    assert nan_total == 0, f"存在 {nan_total} 个 NaN/Inf 顶点"
    assert degen_total == 0, f"存在 {degen_total} 个退化面"
    assert not no_uv, f"以下网格缺少 UV 层: {no_uv}"

    # 3. 抽检全部关键朝北标牌法向确切朝北 (+Y / -t)，零背面翻转（含 B-09 tex_west_swipe_notice）
    frame = RoadFrame(layout)
    _, _, tx, ty, _nx, _ny = frame.frame_at(22.0)
    north_dir = Vector((-tx, -ty, 0.0)).normalized()
    sign_mat_checks = [
        ("NG_D02_A_TonggaoSign", "M_NG_SGN03_Tonggao"),
        ("NG_D02_B_WayfindingPole", "M_NG_SGN19_Wayfind"),
        ("NG_D03_DormWarningSign", "M_NG_SGN04_DormWarn"),
        ("NG_D05_CanopySigns", "M_NG_SGN05_HelmetNotice"),
        ("NG_D05_CanopySigns", "M_NG_SGN06_GreenDirStrip"),
        ("NG_D05_CanopySigns", "M_NG_SGN13_PoliceSticker"),
        ("NG_D06_TurnstileCabinets", "M_NG_SGN07_PedEntry"),
        ("NG_D07_WestSwipePost", "M_NG_SGN09_SwipePostWest"),
        ("NG_D07_WestSwipePost", "M_NG_D07_WestSwipeNotice"),
        ("NG_D07_BarrierCabinetAndMast", "M_NG_D07_ParkingsystemFront"),
        ("NG_D07_BoomArm800", "M_NG_SGN08_Boom800Yuan"),
    ]
    for obj_name, mat_name in sign_mat_checks:
        obj = bpy.data.objects[obj_name]
        me = obj.data
        rot3 = obj.matrix_world.to_3x3()
        m_idx = next((i for i, m in enumerate(me.materials) if m and m.name == mat_name), None)
        assert m_idx is not None, f"{obj_name} 缺少材质 {mat_name}"
        matched = [p for p in me.polygons if p.material_index == m_idx]
        assert matched, f"{obj_name} 未找到使用材质 {mat_name} 的面"
        avg_n = Vector((0.0, 0.0, 0.0))
        for p in matched:
            avg_n += (rot3 @ p.normal).normalized() * p.area
        avg_n.normalize()
        dot_n = avg_n.dot(north_dir)
        assert dot_n > 0.80, f"{obj_name}/{mat_name} 标牌法向未朝北: dot={dot_n:.3f}"

    # 4. 校验高透铁丝网 Alpha 通道链接正确（绝不把黑色 RGB 当 Alpha）
    mat_cl = bpy.data.materials["M_NG_D01_Chainlink"]
    bsdf_cl = next(n for n in mat_cl.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    alpha_links = bsdf_cl.inputs["Alpha"].links
    assert len(alpha_links) == 1, "铁丝网 Alpha 未连接"
    if stats["textures"].get("tex_black_chainlink_alpha") == "loaded":
        assert alpha_links[0].from_socket.name == "Alpha", (
            f"RGBA 铁丝网贴图误接了 {alpha_links[0].from_socket.name} 而非 Alpha"
        )

    # 5. 校验锁死高程、杆头 n_max <= +0.18 m 与 s=30.000 m 端面齐平
    boom_obj = bpy.data.objects["NG_D07_BoomArm800"]
    expected_boom_z = frame.plaza_z(25.34) + 1.00
    assert abs(boom_obj.matrix_world.translation.z - expected_boom_z) < 1e-4, (
        f"升降杆高程偏差: {boom_obj.matrix_world.translation.z} vs {expected_boom_z}"
    )
    boom_n_max = max(v.co.x for v in boom_obj.data.vertices)
    assert boom_n_max <= 0.18 + 1e-4, f"NG_D07 杆头东端超界: n_max={boom_n_max:.4f} > 0.18"

    x30, y30, tx30, ty30, _nx30, _ny30 = frame.frame_at(30.0)
    for bname in ("NG_B05_NORTH_Curb", "NG_B05_NORTH_BrickPlatform"):
        bo = bpy.data.objects[bname]
        s_max = max(
            30.0 + ((bo.matrix_world @ v.co).x - x30) * tx30 + ((bo.matrix_world @ v.co).y - y30) * ty30
            for v in bo.data.vertices
        )
        assert abs(s_max - 30.0) < 0.002, f"{bname} s=30.000 端面不齐平: s_max={s_max:.5f}"

    # 6. D03/D04/D05/D06/D07 内部 BVH 0 碰撞与最小净距复核
    from mathutils.bvhtree import BVHTree

    def _bvh(oname: str) -> BVHTree:
        ob = bpy.data.objects[oname]
        mw = ob.matrix_world
        me = ob.data
        verts = [mw @ v.co for v in me.vertices]
        polys = [tuple(p.vertices) for p in me.polygons]
        return BVHTree.FromPolygons(verts, polys, all_triangles=False)

    def _min_dist(a: str, b: str) -> float:
        oa, ob = bpy.data.objects[a], bpy.data.objects[b]
        bvh_b = _bvh(b)
        mw_a = oa.matrix_world
        best = float("inf")
        for v in oa.data.vertices:
            _loc, _norm, _idx, d = bvh_b.find_nearest(mw_a @ v.co)
            if d is not None and d < best:
                best = d
        return best

    bvh_pairs = [
        ("NG_D03_DormWarningSign", "NG_D04_TentCanopy"),
        ("NG_D03_DormWarningSign", "NG_D04_TentFrame"),
        ("NG_D04_TentCanopy", "NG_D05_FrontSteelFrame"),
        ("NG_D04_TentCanopy", "NG_D05_GlassRoofPanels"),
        ("NG_D04_WhiteLeanBoard", "NG_D04_TentFrame"),
        ("NG_D04_WhiteLeanBoard", "NG_D01_FencePostsAndRails"),
        ("NG_D04_TentCanopy", "NG_D01_FencePostsAndRails"),
        ("NG_D04_TentFrame", "NG_D01_FencePostsAndRails"),
        ("NG_D04_BlueTarpaulin", "NG_D01_FencePostsAndRails"),
        ("NG_D04_TentCanopy", "NG_D01_ChainlinkMesh"),
        ("NG_D05_FrontSteelFrame", "NG_D06_TurnstileCabinets"),
        ("NG_D05_FrontSteelFrame", "NG_D07_BarrierCabinetAndMast"),
        ("NG_D05_FrontSteelFrame", "NG_D07_WestSwipePost"),
        ("NG_D06_TurnstileCabinets", "NG_D07_WestSwipePost"),
        ("NG_D06_TurnstileCabinets", "NG_D07_BarrierCabinetAndMast"),
        ("NG_D07_WestSwipePost", "NG_D07_BarrierCabinetAndMast"),
        ("NG_D07_WestSwipePost", "NG_D07_BoomArm800"),
    ]
    clearances: dict[str, float] = {}
    for a, b in bvh_pairs:
        ov = _bvh(a).overlap(_bvh(b))
        assert not ov, f"内部 BVH 碰撞: {a} vs {b} ({len(ov)} 对)"
        clearances[f"{a} <-> {b}"] = round(min(_min_dist(a, b), _min_dist(b, a)), 4)

    assert clearances["NG_D03_DormWarningSign <-> NG_D04_TentCanopy"] >= 0.10, (
        f"D03 与执勤棚檐净距不足 10cm: {clearances['NG_D03_DormWarningSign <-> NG_D04_TentCanopy']}"
    )
    assert clearances["NG_D04_TentCanopy <-> NG_D01_FencePostsAndRails"] >= 0.05, (
        f"D04 与 D01 围网净距不足 5cm: {clearances['NG_D04_TentCanopy <-> NG_D01_FencePostsAndRails']}"
    )
    assert clearances["NG_D05_FrontSteelFrame <-> NG_D07_BarrierCabinetAndMast"] >= 0.07, (
        f"D07 与 D05 净距不足 7cm: {clearances['NG_D05_FrontSteelFrame <-> NG_D07_BarrierCabinetAndMast']}"
    )
    assert clearances["NG_D07_WestSwipePost <-> NG_D07_BarrierCabinetAndMast"] >= 0.045, (
        f"D07 刷卡柱与机箱间隙不足 4.5cm: {clearances['NG_D07_WestSwipePost <-> NG_D07_BarrierCabinetAndMast']}"
    )

    # 7. Round 3 三项专项确定性实测断言
    # 7A) NG_D04_WhiteLeanBoard：背面木框 max_x vs 正面波浪白布 min_x（板局部系，净空 >= 2.0 cm）及高宽
    wb_obj = bpy.data.objects["NG_D04_WhiteLeanBoard"]
    wb_me = wb_obj.data
    lean_inv = Matrix.Rotation(math.radians(10.0), 4, "Y")
    wb_ctr_ref = Vector((0.02, 0.0, 1.54 * 0.5 * math.cos(math.radians(10.0))))
    front_pts = []
    back_pts = []
    for poly in wb_me.polygons:
        if poly.material_index == 0:
            for vi in poly.vertices:
                front_pts.append(lean_inv @ (wb_me.vertices[vi].co - wb_ctr_ref))
        elif poly.material_index == 1:
            for vi in poly.vertices:
                back_pts.append(lean_inv @ (wb_me.vertices[vi].co - wb_ctr_ref))
    wb_back_max_x = max(p.x for p in back_pts)
    wb_front_min_x = min(p.x for p in front_pts)
    wb_gap_x = wb_front_min_x - wb_back_max_x
    wb_meas_w = max(p.y for p in front_pts) - min(p.y for p in front_pts)
    wb_meas_h = max(p.z for p in front_pts) - min(p.z for p in front_pts)
    assert wb_gap_x >= 0.020, f"WhiteLeanBoard 前后净空不足 2cm: gap={wb_gap_x:.4f}"

    # 7B) NG_D03 牌底/牌顶世界 Z 与相对 NG_D04 棚顶高度差
    d03_obj = bpy.data.objects["NG_D03_DormWarningSign"]
    d03_me = d03_obj.data
    sgn04_idx = next(i for i, m in enumerate(d03_me.materials) if m and m.name == "M_NG_SGN04_DormWarn")
    d03_sign_zs = [
        (d03_obj.matrix_world @ d03_me.vertices[vi].co).z
        for p in d03_me.polygons
        if p.material_index == sgn04_idx
        for vi in p.vertices
    ]
    d03_bot_z, d03_top_z = min(d03_sign_zs), max(d03_sign_zs)
    d04_can = bpy.data.objects["NG_D04_TentCanopy"]
    d04_peak_z = max((d04_can.matrix_world @ v.co).z for v in d04_can.data.vertices)

    # 7C) NG_D01_ChainlinkMesh 在 s=46..59 底边相对五山地貌最大悬空（<= 0.05 m）
    cl_obj = bpy.data.objects["NG_D01_ChainlinkMesh"]
    cl_me = cl_obj.data
    x46, y46, tx46, ty46, _nx46, _ny46 = frame.frame_at(46.0)
    tail_gaps: list[float] = []
    for p in cl_me.polygons:
        wvs = [cl_obj.matrix_world @ cl_me.vertices[vi].co for vi in p.vertices]
        bot_vs = sorted(wvs, key=lambda v: v.z)[:2]
        for bv in bot_vs:
            sv = 46.0 + (bv.x - x46) * tx46 + (bv.y - y46) * ty46
            if 46.0 <= sv <= 59.5 and bv.z < frame.west_curb_z(sv) + 0.5:
                tail_gaps.append(bv.z - frame.west_ground_z(sv))
    cl_tail_max_gap = max(tail_gaps) if tail_gaps else 999.0
    assert cl_tail_max_gap <= 0.05, f"NG_D01 南尾网底悬空超标: {cl_tail_max_gap:.4f} m"

    # 7D) 校验西柱 tex_west_swipe_notice UV 无拉伸/无倒置
    swp_obj = bpy.data.objects["NG_D07_WestSwipePost"]
    swp_me = swp_obj.data
    notice_idx = next(i for i, m in enumerate(swp_me.materials) if m and m.name == "M_NG_D07_WestSwipeNotice")
    uv_l = swp_me.uv_layers.active.data
    notice_polys = [p for p in swp_me.polygons if p.material_index == notice_idx]
    n_uvs = [uv_l[li].uv for p in notice_polys for li in p.loop_indices]
    n_cos = [swp_me.vertices[vi].co for p in notice_polys for vi in p.vertices]
    n_w = max(c.x for c in n_cos) - min(c.x for c in n_cos)
    n_h = max(c.z for c in n_cos) - min(c.z for c in n_cos)
    assert abs((n_w / n_h) - (1024.0 / 1280.0)) < 0.01, f"WestSwipeNotice 纵横比拉伸: {n_w/n_h:.4f}"
    # 确认顶部点 v > 0.9 且底部点 v < 0.1（无倒置）
    for p in notice_polys:
        for li in p.loop_indices:
            co = swp_me.vertices[swp_me.loops[li].vertex_index].co
            uv = uv_l[li].uv
            if co.z > 1.90:
                assert uv.y > 0.85, f"WestSwipeNotice UV 倒置: z={co.z}, v={uv.y}"
            if co.z < 1.68:
                assert uv.y < 0.15, f"WestSwipeNotice UV 倒置: z={co.z}, v={uv.y}"

    print("=== BUILD_WEST_CANOPY SMOKE TEST PASSED ===")
    stats["boom_n_max_m"] = round(boom_n_max, 4)
    stats["internal_clearances_m"] = clearances
    stats["r3_checks"] = {
        "white_lean_board": {
            "back_wood_max_x_m": round(wb_back_max_x, 4),
            "front_cloth_min_x_m": round(wb_front_min_x, 4),
            "clearance_x_m": round(wb_gap_x, 4),
            "width_m": round(wb_meas_w, 4),
            "height_m": round(wb_meas_h, 4),
        },
        "d03_warning_sign": {
            "sign_bot_world_z_m": round(d03_bot_z, 4),
            "sign_top_world_z_m": round(d03_top_z, 4),
            "d04_tent_peak_world_z_m": round(d04_peak_z, 4),
            "sign_top_minus_tent_peak_m": round(d03_top_z - d04_peak_z, 4),
            "sign_bot_minus_tent_peak_m": round(d03_bot_z - d04_peak_z, 4),
        },
        "d01_chainlink_tail_s46_59": {
            "max_gap_vs_ground_m": round(cl_tail_max_gap, 4),
            "min_gap_vs_ground_m": round(min(tail_gaps), 4),
        },
        "west_swipe_notice": {
            "panel_wh_m": [round(n_w, 4), round(n_h, 4)],
            "aspect": round(n_w / n_h, 4),
            "uv_range": [round(min(u.x for u in n_uvs), 3), round(max(u.x for u in n_uvs), 3), round(min(u.y for u in n_uvs), 3), round(max(u.y for u in n_uvs), 3)],
        },
    }
    print(json.dumps(stats, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    _argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    _smoke_test(_argv)
