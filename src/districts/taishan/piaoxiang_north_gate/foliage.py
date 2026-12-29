# SPDX-License-Identifier: GPL-3.0-only
"""泰山北大门林荫植被模块（双模式：R74.4 真树原型复用 / 独立空场景程序化降级）。

- 模式 1（`mode="r74_linked"`）：当场景已加载 R74.4 植被原型或探测到 `Wushan-R74.4.blend`
  时启用，完整复用 R3 封板版 118 株乔木、288 丛灌木、14 盆栽与 4,767 片枯叶。
  高面数树种原型每款仅 append 1 份 Mesh 数据块，复株共享 `obj.data` 并按对象材质槽
  区分浓翠叶色、西侧厚刷石灰、墙前风化残迹与东坡旧白环。
- 模式 2（`mode="procedural_fallback"`）：未安装 `Wushan-R74.4.blend` 或显式传
  `r74_blend=False` / `""`（且 `allow_fallback=True`）时自动启用，用纯 BMesh +
  确定性随机种子生成分叉树干与多层不规则叶簇，复用全部世界坐标、高程回退、刷白着色与
  零悬空下压参数，确保独立空场景 100% 可复建、零报错、零退化面。

公开入口：
    build_foliage(
        layout_path=None,
        tex_dir=None,
        r74_blend=None,
        collection_name=None,
        parent_collection=None,
        allow_fallback=True,
    ) -> dict
"""

from __future__ import annotations

import importlib.util
import json
import math
import os
import random
from pathlib import Path
from typing import Any, Callable, Dict, Iterable, List, Optional, Sequence, Tuple

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

# ---------------------------------------------------------------------------
# 双导入兼容：同时支持包内相对导入与隔离顶层导入（如 integration79 / taishan79）
# ---------------------------------------------------------------------------
_HERE = Path(__file__).resolve().parent
if __package__:
    from . import config as C  # type: ignore[no-redef]
else:
    try:
        import config as C  # type: ignore[import-not-found,no-redef]
    except ImportError:
        _cfg_path = _HERE / "config.py"
        _spec = importlib.util.spec_from_file_location("_png_local_config", _cfg_path)
        if _spec is None or _spec.loader is None:
            raise ImportError(f"无法加载同目录 config.py: {_cfg_path}")
        _mod = importlib.util.module_from_spec(_spec)
        _spec.loader.exec_module(_mod)
        C = _mod

__all__ = ["build_foliage"]

# ---------------------------------------------------------------------------
# 全局常量（全仓库相对，无本机盘符）
# ---------------------------------------------------------------------------
TERRAIN_OBJ_NAME = "五山地貌 · DSM 滤波与场坪修正"
ROOT_SINK_M = 0.30          # 全部乔木树根一律再下压 -0.30 m 确保零悬空
SHRUB_SINK_M = 0.12         # 灌木茎基下压量
FERN_SINK_M = 0.04          # 蕨类基部下压量
POT_SINK_M = 0.03           # 盆栽底座微嵌入斜坡防悬空
BANANA_SINK_M = 0.25        # 芭蕉丛根基下压量

# 浓石灰与雨淋斑，颜色均为 sRGB。
WHITEWASH_MAIN_HEX = "#E0EAE6"
WHITEWASH_SHADE_HEX = "#ACBDB9"
MUD_DARK_HEX = "#291F17"
MOSS_DARK_HEX = "#20311D"

# R74.4 复用原型网格目录（每款只 append 1 份 Mesh Data-block，近景 100% PolyHaven 照片树皮）
PROTO_MESH_SPECS: Dict[str, Dict[str, Any]] = {
    "jacaranda": {
        "mesh_name": "PH_jacaranda_tree_LOD1",
        "role": "background_tall_canopy_curtain",
        "trunk_slots": [0],
        "photo_bark": True,
    },
    "island_01": {
        "mesh_name": "PH_island_tree_01_LOD1",
        "role": "outer_lush_canopy_tree",
        "trunk_slots": [0],
        "photo_bark": True,
    },
    "island_02": {
        "mesh_name": "PH_island_tree_02_LOD1",
        "role": "mid_filler_evergreen_tree",
        "trunk_slots": [0],
        "photo_bark": True,
    },
    "tree_small_02": {
        "mesh_name": "PH_tree_small_02_LOD1",
        "role": "foreground_slender_photo_bark_street_tree",
        "trunk_slots": [2],
        "photo_bark": True,
    },
    "banana_leaf": {
        "mesh_name": "数信 · 地被样本",
        "role": "north_outside_banana_clump",
        "trunk_slots": [],
        "photo_bark": False,
    },
}

SHRUB_VARIANTS: List[Tuple[str, str]] = [
    (f"西坡 · 阔叶丛 {i:02d} · 叶", f"西坡 · 阔叶丛 {i:02d} · 杈")
    for i in range(7)
]

PH_FERN_SPECS: Dict[str, str] = {
    "fern_b": "PH_fern_02_b",
    "fern_c": "PH_fern_02_c",
    "fern_d": "PH_fern_02_d",
}

PH_SHRUB_SPECS: Dict[str, str] = {
    "ph_shrub_2a": "PH_shrub_02_a_LOD1",
    "ph_shrub_2b": "PH_shrub_02_b_LOD1",
    "ph_shrub_3a": "PH_shrub_03_a_LOD1",
    "ph_shrub_3b": "PH_shrub_03_b_LOD1",
}

POTTED_DRACAENA_MESH = "总馆 · 盆栽 · 龙血树"
REF_WHITEWASH_MAT_NAME = "树皮 · 朴木与涂白"

# 跨工位锁定禁碰区
NEW_E06_BOX_SN = (22.0, 41.0, 17.5, 23.5)          # 2C 新 NG_E06 [s=23..40, n=18.5..22.5] + 1m 缓冲
NORTH_SIDEWALK_CLEAR_SN = (0.0, 21.0, -5.0, -2.0)  # 2B 北段已铺实人行道（严禁有树）

PIT_CENTERS = ((34.5, -2.90), (41.0, -2.90), (47.5, -2.92), (54.0, -3.03), (63.56, -2.70))


# ---------------------------------------------------------------------------
# 坐标与锁死全局高程求解器
# ---------------------------------------------------------------------------
def _srgb_hex_to_linear(hex_str: str) -> Tuple[float, float, float, float]:
    s = hex_str.lstrip("#")
    r, g, b = (int(s[i : i + 2], 16) / 255.0 for i in (0, 2, 4))

    def _lin(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (_lin(r), _lin(g), _lin(b), 1.0)


class NorthGateCoordElevation:
    """
    封装泰山北大门 (s, n) <-> (x, y) 统一坐标与全局高程契约：
      - sn_to_xy(s, n): 基于 layout["profile_samples"] 分段线性插值并单位化切向/法向；
      - west_fillet_xy(s, n): 复刻 s∈(56, 65) 弯道内弧二次贝塞尔圆角映射；
      - terrain_z_xy: 存在「五山地貌」网格时射线求交，否则回退 layout.json 剖面双线性高程。
    """

    def __init__(
        self,
        layout: Dict[str, Any],
        terrain_z_cb: Optional[Callable[[float, float], Optional[float]]] = None,
    ) -> None:
        cs = layout["coordinate_system"]
        anchor = cs["road_straight_anchor"]
        self.s0 = float(anchor["s"])
        self.ax = float(anchor["x"])
        self.ay = float(anchor["y"])
        self.tx = float(cs["road_straight_tangent"][0])
        self.ty = float(cs["road_straight_tangent"][1])
        self.nx = float(cs["road_straight_normal"][0])
        self.ny = float(cs["road_straight_normal"][1])

        samples = sorted(layout["profile_samples"], key=lambda p: float(p["s"]))
        self.samples: List[Dict[str, Any]] = samples
        self.s_list: List[float] = []
        self.plaza_z_list: List[float] = []
        self.lateral_rows: List[Tuple[List[float], List[float]]] = []
        self._frames: List[Tuple[float, float, float, float, float, float]] = []

        for p in samples:
            s_val = float(p["s"])
            lat_pairs = sorted((float(k), float(v["z"])) for k, v in p["lateral"].items())
            plaza_candidates = [float(p["center_z"])] + [
                z for lk, z in lat_pairs if -3.5 <= lk <= 12.5
            ]
            self.s_list.append(s_val)
            self.plaza_z_list.append(max(plaza_candidates) + 0.05)
            self.lateral_rows.append(([k for k, _ in lat_pairs], [z for _, z in lat_pairs]))
            tx, ty = float(p["tx"]), float(p["ty"])
            tl = math.hypot(tx, ty) or 1.0
            tx, ty = tx / tl, ty / tl
            self._frames.append((float(p["x"]), float(p["y"]), tx, ty, -ty, tx))

        self.terrain_z_cb = terrain_z_cb
        self.east_bed: Optional[bpy.types.Object] = None
        self.pit_bed: Optional[bpy.types.Object] = None
        self._terrain_obj = bpy.data.objects.get(TERRAIN_OBJ_NAME)
        self._terrain_inv = self._terrain_obj.matrix_world.inverted() if self._terrain_obj else None

    def _bracket_s(self, s: float) -> Tuple[int, int, float]:
        if s <= self.s_list[0]:
            return 0, 0, 0.0
        if s >= self.s_list[-1]:
            last = len(self.s_list) - 1
            return last, last, 0.0
        lo, hi = 0, len(self.s_list) - 1
        while hi - lo > 1:
            mid = (lo + hi) // 2
            if self.s_list[mid] <= s:
                lo = mid
            else:
                hi = mid
        span = self.s_list[hi] - self.s_list[lo]
        t = (s - self.s_list[lo]) / span if span > 1e-9 else 0.0
        return lo, hi, t

    def frame_at(self, s: float) -> Tuple[float, float, float, float, float, float]:
        """返回 (cx, cy, tx, ty, nx, ny)，分段线性插值并严格单位化切向与法向。"""
        lo, hi, t = self._bracket_s(s)
        if lo == hi:
            x0, y0, tx, ty, nx, ny = self._frames[lo]
            ds = s - self.s_list[lo]
            return x0 + ds * tx, y0 + ds * ty, tx, ty, nx, ny
        x0, y0, tx0, ty0, _, _ = self._frames[lo]
        x1, y1, tx1, ty1, _, _ = self._frames[hi]
        cx = x0 + t * (x1 - x0)
        cy = y0 + t * (y1 - y0)
        tx = tx0 + t * (tx1 - tx0)
        ty = ty0 + t * (ty1 - ty0)
        tl = math.hypot(tx, ty) or 1.0
        tx, ty = tx / tl, ty / tl
        return cx, cy, tx, ty, -ty, tx

    def sn_to_xy(self, s: float, n: float) -> Tuple[float, float]:
        cx, cy, _tx, _ty, nx, ny = self.frame_at(s)
        return (cx + n * nx, cy + n * ny)

    def west_fillet_xy(self, s: float, n: float) -> Tuple[float, float]:
        """与南延段 Road.west 一致的 s∈(56, 65) 西侧圆角人行道映射。"""
        a, b = 56.0, 65.0
        if not (a < s < b):
            return self.sn_to_xy(s, n)
        u = self.frame_at(a)[2:4]
        v = self.frame_at(b)[2:4]

        def _mix2(p0: Tuple[float, float], p1: Tuple[float, float], t: float) -> Tuple[float, float]:
            return (p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t)

        def _fillet(offset: float, station: float) -> Tuple[float, float]:
            p = self.sn_to_xy(a, offset)
            r = self.sn_to_xy(b, offset)
            denom = u[0] * v[1] - u[1] * v[0]
            d = ((r[0] - p[0]) * v[1] - (r[1] - p[1]) * v[0]) / denom
            q = (p[0] + d * u[0], p[1] + d * u[1])
            t = (station - a) / (b - a)
            a0, a1 = _mix2(p, q, t), _mix2(q, r, t)
            x, y = _mix2(a0, a1, t)
            if offset:
                return (x, y)
            dx, dy = a1[0] - a0[0], a1[1] - a0[1]
            k = 2.0 / math.hypot(dx, dy)
            return (x + k * dy, y - k * dx)

        idx = int(s)
        seam = _mix2(_fillet(0.0, float(idx)), _fillet(0.0, float(idx + 1)), s - idx)
        return _mix2(_fillet(-4.8, s), seam, (n + 4.8) / 2.8)

    def xy_to_sn(self, x: float, y: float) -> Tuple[float, float]:
        """沿 profile_samples 折线寻找最近投影点，返回弯道一致的 (s, n)。"""
        best_d2 = float("inf")
        best_sn = (0.0, 0.0)
        n_pts = len(self.s_list)
        for i in range(n_pts - 1):
            x0, y0, _, _, _, _ = self._frames[i]
            x1, y1, _, _, _, _ = self._frames[i + 1]
            vx, vy = x1 - x0, y1 - y0
            seg_len2 = vx * vx + vy * vy
            if seg_len2 < 1e-12:
                continue
            u = ((x - x0) * vx + (y - y0) * vy) / seg_len2
            if i == 0 and u < 0.0:
                u_clamped = u
            elif i == n_pts - 2 and u > 1.0:
                u_clamped = u
            else:
                u_clamped = max(0.0, min(1.0, u))
            px = x0 + u_clamped * vx
            py = y0 + u_clamped * vy
            dx, dy = x - px, y - py
            d2 = dx * dx + dy * dy
            if d2 < best_d2:
                best_d2 = d2
                seg_len = math.sqrt(seg_len2)
                tx, ty = vx / seg_len, vy / seg_len
                nx, ny = -ty, tx
                s_est = self.s_list[i] + u_clamped * (self.s_list[i + 1] - self.s_list[i])
                n_est = dx * nx + dy * ny
                best_sn = (s_est, n_est)
        return best_sn

    def resolve_xy(
        self,
        coord_mode: str,
        s: Optional[float] = None,
        n: Optional[float] = None,
        world_xy: Optional[Tuple[float, float]] = None,
    ) -> Tuple[float, float]:
        if coord_mode == "world_xy":
            assert world_xy is not None, "coord_mode='world_xy' 必须提供显式 world_xy"
            return (float(world_xy[0]), float(world_xy[1]))
        assert s is not None and n is not None, f"coord_mode={coord_mode!r} 必须提供 (s, n)"
        if coord_mode == "west_fillet":
            return self.west_fillet_xy(float(s), float(n))
        return self.sn_to_xy(float(s), float(n))

    @staticmethod
    def _interp_1d(xs: Sequence[float], ys: Sequence[float], x: float) -> float:
        if x <= xs[0]:
            return ys[0]
        if x >= xs[-1]:
            return ys[-1]
        lo, hi = 0, len(xs) - 1
        while hi - lo > 1:
            mid = (lo + hi) // 2
            if xs[mid] <= x:
                lo = mid
            else:
                hi = mid
        t = (x - xs[lo]) / max(xs[hi] - xs[lo], 1e-9)
        return ys[lo] * (1.0 - t) + ys[hi] * t

    def plaza_z(self, s: float) -> float:
        return self._interp_1d(self.s_list, self.plaza_z_list, s)

    def west_curb_z(self, s: float) -> float:
        return self.plaza_z(s) + 0.14

    def lateral_bilinear_z(self, s: float, n: float) -> float:
        """基于 profile_samples['lateral'] 的双线性插值（外围按边坡缓推，避免骤跌）。"""
        s_clamped = max(self.s_list[0], min(self.s_list[-1], s))
        if s_clamped <= self.s_list[0]:
            i0, i1, ts = 0, 0, 0.0
        elif s_clamped >= self.s_list[-1]:
            last = len(self.s_list) - 1
            i0, i1, ts = last, last, 0.0
        else:
            lo, hi = 0, len(self.s_list) - 1
            while hi - lo > 1:
                mid = (lo + hi) // 2
                if self.s_list[mid] <= s_clamped:
                    lo = mid
                else:
                    hi = mid
            i0, i1 = lo, hi
            ts = (s_clamped - self.s_list[i0]) / max(self.s_list[i1] - self.s_list[i0], 1e-9)

        ks0, zs0 = self.lateral_rows[i0]
        ks1, zs1 = self.lateral_rows[i1]
        z0 = self._interp_1d(ks0, zs0, n)
        z1 = self._interp_1d(ks1, zs1, n)
        base_z = z0 * (1.0 - ts) + z1 * ts

        if s < self.s_list[0]:
            base_z -= min(28.0, self.s_list[0] - s) * 0.045
        if n > 15.0 and s < 50.0:
            slope_w = max(0.0, min(1.0, (50.0 - s) / 30.0))
            base_z -= min(22.0, n - 15.0) * 0.025 * slope_w
        return base_z

    def terrain_z_xy(
        self,
        x: float,
        y: float,
        s_hint: Optional[float] = None,
        n_hint: Optional[float] = None,
    ) -> float:
        if self.terrain_z_cb is not None:
            try:
                val = self.terrain_z_cb(x, y)
                if val is not None and math.isfinite(val):
                    return float(val)
            except Exception:
                pass
        if self._terrain_obj is not None and self._terrain_inv is not None:
            origin_local = self._terrain_inv @ Vector((x, y, 50.0))
            hit, loc, _norm, _idx = self._terrain_obj.ray_cast(origin_local, Vector((0.0, 0.0, -1.0)))
            if hit:
                return float((self._terrain_obj.matrix_world @ loc).z)
        if s_hint is None or n_hint is None:
            s_hint, n_hint = self.xy_to_sn(x, y)
        return self.lateral_bilinear_z(s_hint, n_hint)

    def terrain_z(self, s: float, n: float) -> float:
        x, y = self.sn_to_xy(s, n)
        return self.terrain_z_xy(x, y, s_hint=s, n_hint=n)

    def east_grade(self, s: float, n: float) -> float:
        # 东坡实测老车道路面高于 DSM 约 0.1–0.2 m。起坡点在水马承座外，
        # 随纵坡向东落下，再与原地形合拢。仅供局部植被铺面，不改底本。
        return self.plaza_z(s) - 0.038 - 0.022 * (n - 11.72) + 0.027 * math.sin(1.32 * s + n)

    def bed_z(self, bed: Optional[bpy.types.Object], x: float, y: float, fallback: float) -> float:
        # 土层是直接用世界点生成的单位矩阵网格。
        if bed is not None:
            hit, p, _, _ = bed.ray_cast(Vector((x, y, 20.0)), Vector((0.0, 0.0, -1.0)))
            if hit:
                return float(p.z)
        return fallback

    def east_z(self, s: float, n: float) -> float:
        return self.bed_z(self.east_bed, *self.sn_to_xy(s, n), self.terrain_z(s, n))

    def ground_z_for_foliage(
        self,
        s: float,
        n: float,
        mode: str = "auto",
        world_xy: Optional[Tuple[float, float]] = None,
    ) -> float:
        """为植被返回真实接地基准面高程。"""
        if mode == "west_curb":
            return self.west_curb_z(s)
        if mode == "plaza":
            return self.plaza_z(s)
        if mode == "terrain":
            if world_xy is not None:
                return self.terrain_z_xy(world_xy[0], world_xy[1], s_hint=s, n_hint=n)
            return self.terrain_z(s, n)
        if 2.0 <= s <= 65.0 and -5.0 <= n <= -2.0:
            return self.west_curb_z(s)
        if -16.0 <= s <= 56.0 and -2.0 < n <= 11.5:
            return self.plaza_z(s)
        tz = (
            self.terrain_z_xy(world_xy[0], world_xy[1], s_hint=s, n_hint=n)
            if world_xy is not None
            else self.terrain_z(s, n)
        )
        if 0.0 <= s <= 62.0 and -6.2 <= n < -5.0:
            w = (n - (-6.2)) / 1.2
            return tz * (1.0 - w) + self.west_curb_z(s) * w
        if 0.0 <= s <= 56.0 and 11.5 < n <= 13.0:
            w = (13.0 - n) / 1.5
            return tz * (1.0 - w) + self.plaza_z(s) * w
        return tz


# ---------------------------------------------------------------------------
# 集合管理与 R74.4 真树原型探测/轻量 Append
# ---------------------------------------------------------------------------
def _ensure_subcollection(parent_col: bpy.types.Collection, name: str) -> bpy.types.Collection:
    existing = parent_col.children.get(name)
    if existing is not None:
        return existing
    # 其他装配树也可有同名子集合，不能向其中追加或随后删除其内容。
    col = bpy.data.collections.new(name)
    parent_col.children.link(col)
    return col


def _required_r74_mesh_names() -> List[str]:
    names: List[str] = [spec["mesh_name"] for spec in PROTO_MESH_SPECS.values()]
    for leaf_m, stem_m in SHRUB_VARIANTS:
        names.append(leaf_m)
        names.append(stem_m)
    names.extend(PH_FERN_SPECS.values())
    names.extend(PH_SHRUB_SPECS.values())
    names.append(POTTED_DRACAENA_MESH)
    return names


def _has_all_r74_prototypes_in_memory() -> bool:
    return all(bpy.data.meshes.get(name) is not None for name in _required_r74_mesh_names())


def _resolve_r74_source(r74_blend: str | Path | bool | None) -> Tuple[Optional[Path], bool]:
    """解析 r74_blend 参数，返回 (blend_path_or_None, force_fallback)。"""
    if r74_blend is False:
        return None, True
    if isinstance(r74_blend, str) and not r74_blend.strip():
        return None, True
    if r74_blend is None:
        return C.find_r74_blend(), False
    try:
        candidate = Path(r74_blend).expanduser()
        if candidate.is_file():
            return candidate.resolve(), False
    except (OSError, RuntimeError, ValueError):
        pass
    return None, False


def _append_r74_prototypes(
    blend_path: Optional[Path],
) -> Tuple[
    Dict[str, bpy.types.Mesh],
    List[Tuple[bpy.types.Mesh, bpy.types.Mesh]],
    Dict[str, bpy.types.Mesh],
    Dict[str, bpy.types.Mesh],
    Optional[bpy.types.Mesh],
    Optional[bpy.types.Material],
]:
    """
    从 Wushan-R74.4.blend 仅按 Mesh 名称 append 1 份原型网格数据块（若已全部驻留内存则跳过磁盘加载）。
    """
    wanted_mesh_names = _required_r74_mesh_names()
    to_load_meshes = [m for m in wanted_mesh_names if bpy.data.meshes.get(m) is None]
    need_ref_mat = bpy.data.materials.get(REF_WHITEWASH_MAT_NAME) is None

    if to_load_meshes or (need_ref_mat and blend_path is not None):
        if blend_path is None or not blend_path.exists():
            raise FileNotFoundError(f"找不到整校树库底本: {blend_path}")
        with bpy.data.libraries.load(str(blend_path), link=False) as (data_from, data_to):
            avail_m = set(data_from.meshes)
            missing_m = [m for m in to_load_meshes if m not in avail_m]
            if missing_m:
                raise RuntimeError(f"Wushan-R74.4.blend 缺少预期植被网格原型: {missing_m}")
            data_to.meshes = to_load_meshes
            if need_ref_mat and REF_WHITEWASH_MAT_NAME in data_from.materials:
                data_to.materials = [REF_WHITEWASH_MAT_NAME]

    proto_meshes: Dict[str, bpy.types.Mesh] = {}
    for key, spec in PROTO_MESH_SPECS.items():
        mesh = bpy.data.meshes.get(spec["mesh_name"])
        if mesh is None:
            raise RuntimeError(f"原型网格加载失败: {spec['mesh_name']}")
        proto_meshes[key] = mesh

    shrub_pairs: List[Tuple[bpy.types.Mesh, bpy.types.Mesh]] = []
    for leaf_name, stem_name in SHRUB_VARIANTS:
        lm = bpy.data.meshes.get(leaf_name)
        sm = bpy.data.meshes.get(stem_name)
        if lm is not None and sm is not None:
            shrub_pairs.append((lm, sm))

    fern_meshes: Dict[str, bpy.types.Mesh] = {
        k: bpy.data.meshes[v] for k, v in PH_FERN_SPECS.items() if v in bpy.data.meshes
    }
    ph_shrub_meshes: Dict[str, bpy.types.Mesh] = {
        k: bpy.data.meshes[v] for k, v in PH_SHRUB_SPECS.items() if v in bpy.data.meshes
    }
    dracaena_mesh = bpy.data.meshes.get(POTTED_DRACAENA_MESH)
    ref_mat = bpy.data.materials.get(REF_WHITEWASH_MAT_NAME)
    return proto_meshes, shrub_pairs, fern_meshes, ph_shrub_meshes, dracaena_mesh, ref_mat


# ---------------------------------------------------------------------------
# 独立空场景程序化降级原型与 PBR 材质（分叉树干 + 多层不规则立体叶簇）
# ---------------------------------------------------------------------------
def _get_or_create_fb_bark_material(name: str, hex_a: str, hex_b: str) -> bpy.types.Material:
    existing = bpy.data.materials.get(name)
    if existing is not None:
        return existing

    mat = bpy.data.materials.new(name=name)
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_out.location = (620, 0)
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.location = (320, 0)
    n_bsdf.inputs["Roughness"].default_value = 0.90
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = 0.24
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_geom = nodes.new("ShaderNodeNewGeometry")
    n_geom.location = (-680, 0)
    n_scale = nodes.new("ShaderNodeVectorMath")
    n_scale.operation = "MULTIPLY"
    n_scale.inputs[1].default_value = (20.0, 20.0, 3.0)
    n_scale.location = (-460, 0)
    links.new(n_geom.outputs["Position"], n_scale.inputs[0])

    n_noise = nodes.new("ShaderNodeTexNoise")
    n_noise.inputs["Scale"].default_value = 1.0
    n_noise.inputs["Detail"].default_value = 7.0
    n_noise.inputs["Roughness"].default_value = 0.72
    n_noise.location = (-240, 0)
    links.new(n_scale.outputs["Vector"], n_noise.inputs["Vector"])

    n_mix = nodes.new("ShaderNodeMix")
    n_mix.data_type = "RGBA"
    n_mix.inputs["A"].default_value = _srgb_hex_to_linear(hex_a)
    n_mix.inputs["B"].default_value = _srgb_hex_to_linear(hex_b)
    n_mix.location = (40, 80)
    links.new(n_noise.outputs["Fac"], n_mix.inputs["Factor"])
    links.new(n_mix.outputs["Result"], n_bsdf.inputs["Base Color"])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.inputs["Strength"].default_value = 0.42
    n_bump.inputs["Distance"].default_value = 0.025
    n_bump.location = (40, -180)
    links.new(n_noise.outputs["Fac"], n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])

    return mat


def _get_or_create_fb_leaf_material(
    name: str,
    hex_dark: str,
    hex_light: str,
    roughness_range: Tuple[float, float] = (0.58, 0.80),
) -> bpy.types.Material:
    existing = bpy.data.materials.get(name)
    if existing is not None:
        return existing

    mat = bpy.data.materials.new(name=name)
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_out.location = (640, 0)
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.location = (340, 0)
    if "Subsurface Weight" in n_bsdf.inputs:
        n_bsdf.inputs["Subsurface Weight"].default_value = 0.0
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = 0.28
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_geom = nodes.new("ShaderNodeNewGeometry")
    n_geom.location = (-640, 0)
    n_noise = nodes.new("ShaderNodeTexNoise")
    n_noise.inputs["Scale"].default_value = 4.2
    n_noise.inputs["Detail"].default_value = 5.0
    n_noise.inputs["Roughness"].default_value = 0.64
    n_noise.location = (-380, 60)
    links.new(n_geom.outputs["Position"], n_noise.inputs["Vector"])

    n_mix = nodes.new("ShaderNodeMix")
    n_mix.data_type = "RGBA"
    n_mix.inputs["A"].default_value = _srgb_hex_to_linear(hex_dark)
    n_mix.inputs["B"].default_value = _srgb_hex_to_linear(hex_light)
    n_mix.location = (-60, 120)
    links.new(n_noise.outputs["Fac"], n_mix.inputs["Factor"])
    links.new(n_mix.outputs["Result"], n_bsdf.inputs["Base Color"])

    n_rmap = nodes.new("ShaderNodeMapRange")
    n_rmap.clamp = True
    n_rmap.inputs["From Min"].default_value = 0.22
    n_rmap.inputs["From Max"].default_value = 0.78
    n_rmap.inputs["To Min"].default_value = roughness_range[0]
    n_rmap.inputs["To Max"].default_value = roughness_range[1]
    n_rmap.location = (-60, -80)
    links.new(n_noise.outputs["Fac"], n_rmap.inputs["Value"])
    links.new(n_rmap.outputs["Result"], n_bsdf.inputs["Roughness"])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.inputs["Strength"].default_value = 0.18
    n_bump.inputs["Distance"].default_value = 0.012
    n_bump.location = (60, -280)
    links.new(n_noise.outputs["Fac"], n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])

    return mat


def _bm_add_tapered_tube(
    bm: bmesh.types.BMesh,
    points: Sequence[Vector],
    radii: Sequence[float],
    sides: int,
    mat_idx: int,
    cap_bottom: bool = False,
    cap_top: bool = True,
) -> None:
    """沿折线以平行传输标架生成渐变圆管，最小半径下限防退化零面积面。"""
    if len(points) < 2:
        return
    rings: List[List[bmesh.types.BMVert]] = []
    prev_u: Optional[Vector] = None
    for idx, (pt, raw_r) in enumerate(zip(points, radii)):
        r = max(0.005, float(raw_r))
        if idx == 0:
            tan = points[1] - points[0]
        elif idx == len(points) - 1:
            tan = points[-1] - points[-2]
        else:
            tan = points[idx + 1] - points[idx - 1]
        if tan.length < 1e-6:
            tan = Vector((0.0, 0.0, 1.0))
        else:
            tan = tan.normalized()

        if prev_u is None:
            ref = Vector((1.0, 0.0, 0.0)) if abs(tan.x) < 0.85 else Vector((0.0, 1.0, 0.0))
            u = tan.cross(ref).normalized()
        else:
            u = prev_u - tan * prev_u.dot(tan)
            if u.length < 1e-5:
                ref = Vector((1.0, 0.0, 0.0)) if abs(tan.x) < 0.85 else Vector((0.0, 1.0, 0.0))
                u = tan.cross(ref).normalized()
            else:
                u = u.normalized()
        v = tan.cross(u).normalized()
        prev_u = u

        ring: List[bmesh.types.BMVert] = []
        for k in range(sides):
            ang = math.tau * k / sides
            offset = u * (math.cos(ang) * r) + v * (math.sin(ang) * r)
            ring.append(bm.verts.new(pt + offset))
        rings.append(ring)

    for ri in range(len(rings) - 1):
        r0, r1 = rings[ri], rings[ri + 1]
        for k in range(sides):
            kn = (k + 1) % sides
            try:
                f = bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
                f.material_index = mat_idx
                f.smooth = True
            except ValueError:
                pass

    if cap_bottom and sides >= 3:
        try:
            fb = bm.faces.new(list(reversed(rings[0])))
            fb.material_index = mat_idx
        except ValueError:
            pass
    if cap_top and sides >= 3:
        try:
            ft = bm.faces.new(rings[-1])
            ft.material_index = mat_idx
        except ValueError:
            pass


def _bm_add_ruffled_leaf_cluster(
    bm: bmesh.types.BMesh,
    center: Vector,
    radii: Tuple[float, float, float],
    rng: random.Random,
    mat_idx: int,
    subdivisions: int = 1,
    sprig_count: int = 3,
) -> None:
    """生成带凹凸起伏的不规则立体叶簇，并附着斜交菱形叶梢片，避免单调球体剪影。"""
    rx, ry, rz = (max(0.03, float(v)) for v in radii)
    ret = bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
    verts = ret["verts"]
    p1 = rng.uniform(0.0, math.tau)
    p2 = rng.uniform(0.0, math.tau)
    rot_m = Euler(
        (rng.uniform(-0.35, 0.35), rng.uniform(-0.35, 0.35), rng.uniform(0.0, math.tau)),
        "XYZ",
    ).to_matrix()

    for v in verts:
        co = v.co
        lobe = (
            1.0
            + 0.24 * math.sin(3.0 * co.x + 2.3 * co.y + p1)
            + 0.20 * math.cos(2.7 * co.y - 3.4 * co.z + p2)
            + rng.uniform(-0.14, 0.14)
        )
        # 略微压平底部贴近树冠真实伞状分层
        z_squash = 0.72 if co.z < 0.0 else 1.0
        local = Vector((co.x * rx * lobe, co.y * ry * lobe, co.z * rz * lobe * z_squash))
        v.co = center + rot_m @ local

    seen_faces = set()
    for v in verts:
        for f in v.link_faces:
            if f not in seen_faces:
                seen_faces.add(f)
                f.material_index = mat_idx
                f.smooth = False

    # 外围补几片不对称斜展菱形叶梢，打破多面体边缘
    for _ in range(sprig_count):
        ang = rng.uniform(0.0, math.tau)
        elev = rng.uniform(-0.32, 0.62)
        dir_v = Vector((math.cos(ang) * math.cos(elev), math.sin(ang) * math.cos(elev), math.sin(elev)))
        base = center + Vector((dir_v.x * rx * 0.62, dir_v.y * ry * 0.62, dir_v.z * rz * 0.58))
        side_ref = Vector((-math.sin(ang), math.cos(ang), rng.uniform(-0.25, 0.25))).normalized()
        up_ref = dir_v.cross(side_ref)
        if up_ref.length < 1e-4:
            up_ref = Vector((0.0, 0.0, 1.0))
        else:
            up_ref = up_ref.normalized()
        ln = max(0.07, (rx + ry) * 0.28 * rng.uniform(0.82, 1.25))
        wd = ln * rng.uniform(0.32, 0.48)
        v0 = bm.verts.new(base)
        v1 = bm.verts.new(base + dir_v * (ln * 0.48) + side_ref * wd + up_ref * (wd * 0.18))
        v2 = bm.verts.new(base + dir_v * ln - up_ref * (ln * 0.14))
        v3 = bm.verts.new(base + dir_v * (ln * 0.48) - side_ref * wd + up_ref * (wd * 0.18))
        try:
            f = bm.faces.new((v0, v1, v2, v3))
            f.material_index = mat_idx
            f.smooth = False
        except ValueError:
            pass


def _bm_add_arched_blade(
    bm: bmesh.types.BMesh,
    origin: Vector,
    yaw: float,
    pitch: float,
    length: float,
    width: float,
    droop: float,
    mat_idx: int,
    segs: int = 5,
    v_fold: float = 0.18,
) -> None:
    """生成带中脉折痕与自然垂弧的叶片（芭蕉/蕨类/龙血树共用），尖端单点收口零退化面。"""
    fwd = Vector((math.cos(yaw), math.sin(yaw), 0.0))
    side = Vector((-math.sin(yaw), math.cos(yaw), 0.0))
    up = Vector((0.0, 0.0, 1.0))
    sin_p, cos_p = math.sin(pitch), math.cos(pitch)

    rows: List[Tuple[bmesh.types.BMVert, bmesh.types.BMVert, bmesh.types.BMVert]] = []
    for i in range(segs):
        t = i / segs
        reach = length * t * cos_p
        height = length * t * sin_p - droop * (t ** 2.15)
        w = max(0.004, width * (0.18 + 0.82 * math.sin(math.pi * (t ** 0.70)) ** 0.75))
        crease = w * v_fold
        spine = origin + fwd * reach + up * height
        vl = bm.verts.new(spine - side * w + up * crease)
        vm = bm.verts.new(spine)
        vr = bm.verts.new(spine + side * w + up * crease)
        rows.append((vl, vm, vr))

    tip = bm.verts.new(origin + fwd * (length * cos_p) + up * (length * sin_p - droop))
    for i in range(len(rows) - 1):
        l0, m0, r0 = rows[i]
        l1, m1, r1 = rows[i + 1]
        for quad in ((l0, m0, m1, l1), (m0, r0, r1, m1)):
            try:
                f = bm.faces.new(quad)
                f.material_index = mat_idx
                f.smooth = True
            except ValueError:
                pass
    ln, mn, rn = rows[-1]
    for tri in ((ln, mn, tip), (mn, rn, tip)):
        try:
            f = bm.faces.new(tri)
            f.material_index = mat_idx
            f.smooth = True
        except ValueError:
            pass


def _finalize_fb_mesh(name: str, bm: bmesh.types.BMesh, materials: Sequence[bpy.types.Material]) -> bpy.types.Mesh:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.get(name)
    if mesh is None:
        mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.clear()
    for mat in materials:
        mesh.materials.append(mat)
    mesh.update()
    return mesh


def _build_fb_tree_mesh(
    name: str,
    seed: int,
    trunk_pts: Sequence[Tuple[float, float, float]],
    trunk_radii: Sequence[float],
    branch_defs: Sequence[Tuple[int, Tuple[float, float, float], float, float]],
    crown_clusters: Sequence[Tuple[Tuple[float, float, float], Tuple[float, float, float]]],
    materials: Sequence[bpy.types.Material],
    trunk_slot: int,
    branch_slot: int,
    leaf_slot: int,
    sprig_count: int = 3,
    cluster_subdiv: int = 1,
) -> bpy.types.Mesh:
    existing = bpy.data.meshes.get(name)
    if existing is not None and len(existing.polygons) > 0:
        return existing
    rng = random.Random(seed)
    bm = bmesh.new()

    t_vecs = [Vector(p) for p in trunk_pts]
    _bm_add_tapered_tube(bm, t_vecs, trunk_radii, sides=8, mat_idx=trunk_slot, cap_bottom=True, cap_top=True)

    for attach_idx, end_xyz, r0, r1 in branch_defs:
        p0 = t_vecs[attach_idx]
        p2 = Vector(end_xyz)
        mid = p0.lerp(p2, 0.52) + Vector((rng.uniform(-0.18, 0.18), rng.uniform(-0.18, 0.18), 0.18 * (p2.z - p0.z)))
        _bm_add_tapered_tube(bm, (p0, mid, p2), (r0, (r0 + r1) * 0.55, r1), sides=5, mat_idx=branch_slot, cap_top=True)
        # 每根一级枝再分 2 根细二级枝增强林冠骨架层次
        for sub_i in range(2):
            ang = rng.uniform(0.0, math.tau)
            reach = max(0.28, (p2 - p0).length * rng.uniform(0.32, 0.48))
            lift = reach * rng.uniform(0.30, 0.72)
            p_start = mid.lerp(p2, 0.45 + 0.35 * sub_i)
            p_tip = p_start + Vector((math.cos(ang) * reach, math.sin(ang) * reach, lift))
            _bm_add_tapered_tube(bm, (p_start, p_tip), (max(0.012, r1 * 0.85), max(0.008, r1 * 0.42)), sides=4, mat_idx=branch_slot, cap_top=True)

    for c_xyz, c_rad in crown_clusters:
        _bm_add_ruffled_leaf_cluster(
            bm,
            Vector(c_xyz),
            c_rad,
            rng,
            mat_idx=leaf_slot,
            subdivisions=cluster_subdiv,
            sprig_count=sprig_count,
        )

    return _finalize_fb_mesh(name, bm, materials)


def _build_procedural_fallback_prototypes() -> Tuple[
    Dict[str, bpy.types.Mesh],
    List[Tuple[bpy.types.Mesh, bpy.types.Mesh]],
    Dict[str, bpy.types.Mesh],
    Dict[str, bpy.types.Mesh],
    bpy.types.Mesh,
    Optional[bpy.types.Material],
]:
    """构建轻量纯程序化 BMesh 植物原型（槽位与尺寸契合 R74.4 真树原型，零磁盘依赖）。"""
    mat_bark_dark = _get_or_create_fb_bark_material("NG_FB_Mat_Bark_Dark", "#3B3026", "#5E4F40")
    mat_bark_gray = _get_or_create_fb_bark_material("NG_FB_Mat_Bark_Gray", "#463E35", "#6B6155")
    mat_branch = _get_or_create_fb_bark_material("NG_FB_Mat_Branch", "#3E3225", "#564636")

    mat_leaf_jac = _get_or_create_fb_leaf_material("NG_FB_Mat_Leaf_Jacaranda", "#264222", "#476C30")
    mat_leaf_isl1 = _get_or_create_fb_leaf_material("NG_FB_Mat_Leaf_Island01", "#1B3820", "#33592E")
    mat_leaf_isl2 = _get_or_create_fb_leaf_material("NG_FB_Mat_Leaf_Island02", "#18331D", "#2E522A")
    mat_leaf_sm2 = _get_or_create_fb_leaf_material("NG_FB_Mat_Leaf_StreetSmall", "#1D3B22", "#375C31")
    mat_leaf_banana = _get_or_create_fb_leaf_material("NG_FB_Mat_Leaf_Banana", "#295424", "#4A7D33", (0.48, 0.68))
    mat_leaf_shrub_a = _get_or_create_fb_leaf_material("NG_FB_Mat_Leaf_ShrubA", "#1C381F", "#33582B")
    mat_leaf_shrub_b = _get_or_create_fb_leaf_material("NG_FB_Mat_Leaf_ShrubB", "#234022", "#3D6330")
    mat_leaf_fern = _get_or_create_fb_leaf_material("NG_FB_Mat_Leaf_Fern", "#244722", "#436E31")
    mat_pot_terra = _get_or_create_pot_material("NG_Mat_Pot_Terracotta", "#7A4834", "#985C42", roughness=0.82)
    mat_pot_soil = _get_or_create_pot_material("NG_Mat_Pot_WetSoil", "#282018", "#3B2F22", roughness=0.95)

    # 1. jacaranda（槽位: [0]=trunk, [1]=branches, [2]=leaves；高 ~19.3m，宽伞状）
    jac_rng = random.Random(31001)
    jac_trunk = [(0.0, 0.0, -0.15), (0.12, -0.05, 1.8), (-0.08, 0.10, 4.2), (0.18, 0.22, 6.8)]
    jac_radii = [0.76, 0.56, 0.44, 0.34]
    jac_branches = [
        (2, (-5.8, -4.1, 11.4), 0.28, 0.11),
        (2, (5.4, -3.5, 11.8), 0.26, 0.10),
        (3, (-7.2, 3.6, 13.5), 0.25, 0.10),
        (3, (6.5, 4.8, 13.8), 0.24, 0.09),
        (3, (-0.8, 6.4, 15.6), 0.23, 0.09),
        (3, (0.6, -5.6, 14.8), 0.23, 0.09),
        (3, (0.2, 0.6, 17.1), 0.22, 0.09),
    ]
    jac_clusters: List[Tuple[Tuple[float, float, float], Tuple[float, float, float]]] = []
    for _, end_xyz, _, _ in jac_branches:
        ex, ey, ez = end_xyz
        jac_clusters.append(((ex, ey, ez + 0.9), (3.4, 3.1, 1.9)))
        for _ in range(2):
            jac_clusters.append((
                (ex + jac_rng.uniform(-3.0, 3.0), ey + jac_rng.uniform(-2.7, 2.7), ez + jac_rng.uniform(-0.2, 2.1)),
                (jac_rng.uniform(2.1, 3.2), jac_rng.uniform(2.0, 2.9), jac_rng.uniform(1.3, 1.9)),
            ))
    jac_mesh = _build_fb_tree_mesh(
        "NG_FB_jacaranda", 31001, jac_trunk, jac_radii, jac_branches, jac_clusters,
        [mat_bark_gray, mat_branch, mat_leaf_jac], trunk_slot=0, branch_slot=1, leaf_slot=2,
        sprig_count=4, cluster_subdiv=1,
    )

    # 2. island_01（槽位: [0]=trunk, [1]=leaves, [2]=branches；高 ~5.0m，圆润茂密常绿）
    isl1_rng = random.Random(31002)
    isl1_trunk = [(0.0, 0.0, -0.02), (0.04, 0.03, 0.8), (-0.05, 0.07, 1.7), (0.02, 0.04, 2.4)]
    isl1_radii = [0.22, 0.16, 0.13, 0.10]
    isl1_branches = [
        (2, (-1.25, -1.05, 3.05), 0.10, 0.04),
        (2, (1.30, -0.82, 3.18), 0.09, 0.04),
        (3, (-1.10, 1.25, 3.55), 0.09, 0.04),
        (3, (1.18, 1.15, 3.65), 0.09, 0.04),
        (3, (0.05, 0.12, 4.25), 0.08, 0.035),
    ]
    isl1_clusters = [((0.0, 0.08, 3.85), (1.35, 1.28, 0.86))]
    for _, end_xyz, _, _ in isl1_branches:
        ex, ey, ez = end_xyz
        isl1_clusters.append(((ex, ey, ez + 0.28), (0.98, 0.94, 0.64)))
        isl1_clusters.append((
            (ex * 0.72 + isl1_rng.uniform(-0.35, 0.35), ey * 0.72 + isl1_rng.uniform(-0.35, 0.35), ez + 0.58),
            (0.76, 0.72, 0.54),
        ))
    isl1_mesh = _build_fb_tree_mesh(
        "NG_FB_island_01", 31002, isl1_trunk, isl1_radii, isl1_branches, isl1_clusters,
        [mat_bark_dark, mat_leaf_isl1, mat_branch], trunk_slot=0, branch_slot=2, leaf_slot=1,
        sprig_count=3, cluster_subdiv=1,
    )

    # 3. island_02（槽位: [0]=trunk, [1]=leaves, [2]=branches；保留向 -Y 展冠偏置，高 ~3.39m）
    isl2_rng = random.Random(31003)
    isl2_trunk = [(0.0, 0.0, -0.02), (0.03, -0.14, 0.65), (-0.04, -0.35, 1.25), (0.02, -0.52, 1.72)]
    isl2_radii = [0.20, 0.15, 0.12, 0.09]
    isl2_branches = [
        (2, (-1.28, -1.75, 2.10), 0.09, 0.038),
        (2, (1.22, -1.62, 2.16), 0.09, 0.038),
        (3, (-1.05, 0.28, 2.48), 0.08, 0.035),
        (3, (1.12, 0.22, 2.50), 0.08, 0.035),
        (3, (-0.06, -1.12, 2.75), 0.08, 0.035),
    ]
    isl2_clusters = [((0.0, -0.82, 2.66), (1.32, 1.38, 0.66))]
    for _, end_xyz, _, _ in isl2_branches:
        ex, ey, ez = end_xyz
        isl2_clusters.append(((ex, ey, ez + 0.18), (0.94, 0.96, 0.50)))
        isl2_clusters.append((
            (ex * 0.78 + isl2_rng.uniform(-0.28, 0.28), ey * 0.78 + isl2_rng.uniform(-0.28, 0.28), ez + 0.34),
            (0.72, 0.74, 0.44),
        ))
    isl2_mesh = _build_fb_tree_mesh(
        "NG_FB_island_02", 31003, isl2_trunk, isl2_radii, isl2_branches, isl2_clusters,
        [mat_bark_dark, mat_leaf_isl2, mat_branch], trunk_slot=0, branch_slot=2, leaf_slot=1,
        sprig_count=3, cluster_subdiv=1,
    )

    # 4. tree_small_02（槽位: [0]=branches, [1]=leaves, [2]=trunk；细直行道树，高 ~4.54m）
    sm2_rng = random.Random(31004)
    sm2_trunk = [(0.0, 0.0, -0.02), (0.01, -0.03, 0.95), (-0.02, -0.06, 1.85), (0.03, -0.10, 2.55)]
    sm2_radii = [0.105, 0.082, 0.070, 0.056]
    sm2_branches = [
        (2, (-0.78, -1.62, 3.05), 0.048, 0.020),
        (2, (0.86, -1.25, 3.22), 0.046, 0.019),
        (3, (-0.70, 0.56, 3.55), 0.044, 0.018),
        (3, (0.82, 0.62, 3.68), 0.044, 0.018),
        (3, (0.04, -0.42, 4.02), 0.042, 0.017),
    ]
    sm2_clusters = [((0.06, -0.42, 3.92), (0.88, 1.05, 0.56))]
    for _, end_xyz, _, _ in sm2_branches:
        ex, ey, ez = end_xyz
        sm2_clusters.append(((ex, ey, ez + 0.16), (0.64, 0.72, 0.44)))
        sm2_clusters.append((
            (ex * 0.75 + sm2_rng.uniform(-0.20, 0.20), ey * 0.75 + sm2_rng.uniform(-0.20, 0.20), ez + 0.28),
            (0.52, 0.56, 0.36),
        ))
    sm2_mesh = _build_fb_tree_mesh(
        "NG_FB_tree_small_02", 31004, sm2_trunk, sm2_radii, sm2_branches, sm2_clusters,
        [mat_branch, mat_leaf_sm2, mat_bark_dark], trunk_slot=2, branch_slot=0, leaf_slot=1,
        sprig_count=3, cluster_subdiv=1,
    )

    # 5. banana_leaf（匹配 [-0.43, 0.60] × [-0.45, 0.44] × [-0.03, 0.40] 芭蕉丛）
    bn_mesh = bpy.data.meshes.get("NG_FB_banana_leaf")
    if bn_mesh is None or len(bn_mesh.polygons) == 0:
        bn_rng = random.Random(31005)
        bm = bmesh.new()
        _bm_add_tapered_tube(
            bm, (Vector((0.0, 0.0, -0.03)), Vector((0.0, 0.0, 0.18))), (0.045, 0.032),
            sides=6, mat_idx=0, cap_bottom=True, cap_top=True,
        )
        for k in range(7):
            yaw = k * (math.tau / 7.0) + bn_rng.uniform(-0.18, 0.18)
            _bm_add_arched_blade(
                bm,
                Vector((0.0, 0.0, bn_rng.uniform(0.08, 0.16))),
                yaw=yaw,
                pitch=bn_rng.uniform(0.62, 0.98),
                length=bn_rng.uniform(0.42, 0.56),
                width=bn_rng.uniform(0.09, 0.125),
                droop=bn_rng.uniform(0.14, 0.22),
                mat_idx=k % 2,
                segs=5,
                v_fold=0.22,
            )
        bn_mesh = _finalize_fb_mesh("NG_FB_banana_leaf", bm, [mat_leaf_banana, mat_leaf_shrub_b])

    proto_meshes: Dict[str, bpy.types.Mesh] = {
        "jacaranda": jac_mesh,
        "island_01": isl1_mesh,
        "island_02": isl2_mesh,
        "tree_small_02": sm2_mesh,
        "banana_leaf": bn_mesh,
    }

    # 6. 7 款西坡阔叶灌丛成对（叶 + 杈）
    shrub_pairs: List[Tuple[bpy.types.Mesh, bpy.types.Mesh]] = []
    for vi in range(len(SHRUB_VARIANTS)):
        lm_name = f"NG_FB_Shrub_{vi:02d}_Leaf"
        sm_name = f"NG_FB_Shrub_{vi:02d}_Stem"
        lm = bpy.data.meshes.get(lm_name)
        sm = bpy.data.meshes.get(sm_name)
        if lm is None or sm is None or len(lm.polygons) == 0 or len(sm.polygons) == 0:
            srng = random.Random(32000 + vi * 37)
            bm_l = bmesh.new()
            bm_s = bmesh.new()
            n_stems = 6 + (vi % 3)
            for k in range(n_stems):
                ang = k * (math.tau / n_stems) + srng.uniform(-0.32, 0.32)
                rad = srng.uniform(0.24, 0.54)
                top = Vector((math.cos(ang) * rad, math.sin(ang) * rad, srng.uniform(0.46, 0.90)))
                base = Vector((srng.uniform(-0.08, 0.08), srng.uniform(-0.08, 0.08), -0.12))
                mid = base.lerp(top, 0.52) + Vector((srng.uniform(-0.06, 0.06), srng.uniform(-0.06, 0.06), 0.04))
                _bm_add_tapered_tube(bm_s, (base, mid, top), (0.024, 0.015, 0.008), sides=4, mat_idx=0, cap_top=True)
                _bm_add_ruffled_leaf_cluster(
                    bm_l,
                    top + Vector((0.0, 0.0, 0.06)),
                    (srng.uniform(0.24, 0.36), srng.uniform(0.22, 0.34), srng.uniform(0.18, 0.28)),
                    srng,
                    mat_idx=k % 2,
                    subdivisions=1,
                    sprig_count=2,
                )
            lm = _finalize_fb_mesh(lm_name, bm_l, [mat_leaf_shrub_a, mat_leaf_shrub_b])
            sm = _finalize_fb_mesh(sm_name, bm_s, [mat_branch])
        shrub_pairs.append((lm, sm))

    # 7. 3 款蕨类（匹配 0.40m / 0.32m / 0.20m 株高）
    fern_dims = {
        "fern_b": (12, 0.46, 0.065, 0.36, 33001),
        "fern_c": (10, 0.40, 0.056, 0.28, 33002),
        "fern_d": (9,  0.26, 0.042, 0.18, 33003),
    }
    fern_meshes: Dict[str, bpy.types.Mesh] = {}
    for key, (count, flen, fw, fh, fseed) in fern_dims.items():
        mname = f"NG_FB_{key}"
        fm = bpy.data.meshes.get(mname)
        if fm is None or len(fm.polygons) == 0:
            frng = random.Random(fseed)
            bm = bmesh.new()
            for k in range(count):
                yaw = k * (math.tau / count) + frng.uniform(-0.22, 0.22)
                pitch = frng.uniform(0.58, 1.02)
                _bm_add_arched_blade(
                    bm,
                    Vector((0.0, 0.0, 0.0)),
                    yaw=yaw,
                    pitch=pitch,
                    length=flen * frng.uniform(0.84, 1.12),
                    width=fw * frng.uniform(0.85, 1.15),
                    droop=fh * frng.uniform(0.42, 0.64),
                    mat_idx=0,
                    segs=5,
                    v_fold=0.16,
                )
            fm = _finalize_fb_mesh(mname, bm, [mat_leaf_fern])
        fern_meshes[key] = fm

    # 8. 4 款小灌木（匹配 1.37m / 0.88m / 0.40m / 0.35m）
    ph_shrub_dims = {
        "ph_shrub_2a": (0.56, 1.24, 6, 34001),
        "ph_shrub_2b": (0.48, 0.82, 5, 34002),
        "ph_shrub_3a": (0.12, 0.36, 4, 34003),
        "ph_shrub_3b": (0.10, 0.31, 4, 34004),
    }
    ph_shrub_meshes: Dict[str, bpy.types.Mesh] = {}
    for key, (spread, height, n_lobes, sseed) in ph_shrub_dims.items():
        mname = f"NG_FB_{key}"
        pm = bpy.data.meshes.get(mname)
        if pm is None or len(pm.polygons) == 0:
            prng = random.Random(sseed)
            bm = bmesh.new()
            for k in range(n_lobes):
                ang = k * (math.tau / n_lobes) + prng.uniform(-0.3, 0.3)
                rr = spread * prng.uniform(0.25, 0.62)
                top = Vector((math.cos(ang) * rr, math.sin(ang) * rr, height * prng.uniform(0.55, 0.86)))
                _bm_add_tapered_tube(
                    bm, (Vector((0.0, 0.0, -0.02)), top),
                    (max(0.008, spread * 0.05), max(0.006, spread * 0.025)),
                    sides=4, mat_idx=0, cap_top=True,
                )
                _bm_add_ruffled_leaf_cluster(
                    bm,
                    top,
                    (spread * prng.uniform(0.45, 0.68), spread * prng.uniform(0.45, 0.68), height * prng.uniform(0.24, 0.36)),
                    prng,
                    mat_idx=1,
                    subdivisions=1,
                    sprig_count=2,
                )
            pm = _finalize_fb_mesh(mname, bm, [mat_branch, mat_leaf_shrub_a])
        ph_shrub_meshes[key] = pm

    # 9. 龙血树盆栽（匹配总馆盆栽 Z=[0.00, 1.70]）
    dr_mesh = bpy.data.meshes.get("NG_FB_Dracaena")
    if dr_mesh is None or len(dr_mesh.polygons) == 0:
        drng = random.Random(35001)
        bm = bmesh.new()
        segs = 14
        ring_specs = [
            (0.0, 0.17), (0.36, 0.24), (0.38, 0.265), (0.43, 0.265), (0.43, 0.225), (0.38, 0.215),
        ]
        rings = []
        for rz, rr in ring_specs:
            rings.append([
                bm.verts.new((rr * math.cos(math.tau * k / segs), rr * math.sin(math.tau * k / segs), rz))
                for k in range(segs)
            ])
        for ri in range(len(rings) - 1):
            r0, r1 = rings[ri], rings[ri + 1]
            for k in range(segs):
                kn = (k + 1) % segs
                f = bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
                f.material_index = 0
                f.smooth = True
        fb = bm.faces.new(list(reversed(rings[0])))
        fb.material_index = 0
        fs = bm.faces.new(rings[-1])
        fs.material_index = 1

        for cx, cy, top_z in ((0.0, 0.0, 1.32), (-0.07, 0.06, 1.05), (0.08, -0.05, 0.90)):
            _bm_add_tapered_tube(
                bm,
                (Vector((cx * 0.4, cy * 0.4, 0.36)), Vector((cx * 0.8, cy * 0.8, top_z * 0.7)), Vector((cx, cy, top_z))),
                (0.026, 0.021, 0.017),
                sides=6, mat_idx=2, cap_top=True,
            )
            for k in range(10):
                yaw = k * (math.tau / 10.0) + drng.uniform(-0.18, 0.18)
                _bm_add_arched_blade(
                    bm,
                    Vector((cx, cy, top_z - 0.04)),
                    yaw=yaw,
                    pitch=drng.uniform(0.32, 0.95),
                    length=drng.uniform(0.32, 0.46),
                    width=drng.uniform(0.028, 0.040),
                    droop=drng.uniform(0.14, 0.28),
                    mat_idx=3,
                    segs=4,
                    v_fold=0.18,
                )
        dr_mesh = _finalize_fb_mesh("NG_FB_Dracaena", bm, [mat_pot_terra, mat_pot_soil, mat_bark_dark, mat_leaf_isl1])

    return proto_meshes, shrub_pairs, fern_meshes, ph_shrub_meshes, dr_mesh, None


# ---------------------------------------------------------------------------
# 材质健康审计（SSS 归零 + 零缺失贴图）+ 树皮粗糙裂纹强化 + 多重噪点旧刷白着色器
# ---------------------------------------------------------------------------
def _walk_node_trees(mat: bpy.types.Material) -> Iterable[bpy.types.NodeTree]:
    if not mat or not mat.node_tree:
        return
    visited = set()
    stack = [mat.node_tree]
    while stack:
        nt = stack.pop()
        if nt is None or id(nt) in visited:
            continue
        visited.add(id(nt))
        yield nt
        for node in nt.nodes:
            if node.type == "GROUP" and getattr(node, "node_tree", None) is not None:
                stack.append(node.node_tree)


def _audit_and_sanitize_foliage_materials(meshes: Iterable[bpy.types.Mesh], new_materials) -> Dict[str, Any]:
    """
    核查所有复用或程序化网格的材质：
      1. 仅对新建叶材质的直接节点关闭次表面散射，复用底本和嵌套组只读；
      2. 校验全部 Image Texture 均已打包或磁盘存在且尺寸有效（0 缺失紫图）。
    """
    checked_mats: Dict[str, bpy.types.Material] = {}
    for m in meshes:
        if m is None:
            continue
        for mat in m.materials:
            if mat is not None:
                checked_mats[mat.name] = mat

    sss_adjusted: List[str] = []
    missing_images: List[str] = []
    total_images = 0
    seen_img_names = set()

    leaf_keywords = ("leave", "leaf", "fern", "shrub", "阔叶", "常绿", "芭蕉", "叶")
    for mname, mat in checked_mats.items():
        is_leaf = any(kw in mname.lower() for kw in leaf_keywords)
        for nt in _walk_node_trees(mat):
            for node in nt.nodes:
                if (node.type == "BSDF_PRINCIPLED" and is_leaf
                        and mat in new_materials and nt == mat.node_tree):
                    sss_inp = node.inputs.get("Subsurface Weight")
                    if sss_inp is not None and (sss_inp.is_linked or sss_inp.default_value > 1e-4):
                        for lk in list(sss_inp.links):
                            nt.links.remove(lk)
                        sss_inp.default_value = 0.0
                        sss_adjusted.append(f"{mname}:{nt.name}")
                elif node.type == "TEX_IMAGE":
                    img = node.image
                    if img is None:
                        missing_images.append(f"{mname}:{node.name}(None)")
                    elif img.name not in seen_img_names:
                        seen_img_names.add(img.name)
                        total_images += 1
                        packed = img.packed_file is not None
                        abs_p = bpy.path.abspath(img.filepath) if img.filepath else ""
                        disk_ok = bool(abs_p) and os.path.exists(abs_p)
                        size_ok = img.size[0] > 0 and img.size[1] > 0
                        if not ((packed or disk_ok) and size_ok):
                            missing_images.append(
                                f"{mname}:{img.name}(packed={packed},disk={disk_ok},size={tuple(img.size)})"
                            )

    return {
        "materials_checked": len(checked_mats),
        "images_checked": total_images,
        "missing_images": missing_images,
        "sss_adjusted": sss_adjusted,
    }


def _canopy_overrides(meshes: Iterable[bpy.types.Mesh]) -> Dict[str, Dict[int, bpy.types.Material]]:
    """只在本地对象的叶材质槽调色。PH 的 Diffuse 位于外层组输入，保留 Alpha、法线和透光链。"""
    by_mesh: Dict[str, Dict[int, bpy.types.Material]] = {}
    palette: Dict[str, bpy.types.Material] = {}
    for mesh in meshes:
        slots: Dict[int, bpy.types.Material] = {}
        for i, base in enumerate(mesh.materials):
            if not base or not base.node_tree:
                continue
            key = base.name.split(".")[0]
            if key.endswith("_leaves"):
                # 细高树的黄绿偏色最重。蓝花楹保留叶梢黄绿，层间仍有色温差。
                hue, sat, value = {
                    "tree_small_02_leaves": (0.559, 1.14, 0.81),
                    "jacaranda_tree_leaves": (0.550, 1.10, 0.83),
                }.get(key, (0.538, 1.09, 0.83))
            elif key.startswith("西坡 · 常绿新老叶"):
                hue, sat, value = 0.534, 1.05, 0.77
            elif key in {"shrub_02", "shrub_03", "fern_02"}:
                hue, sat, value = 0.530, 1.04, 0.89
            else:
                continue
            if base.name not in palette:
                name = "NG_Leaf_" + base.name
                graded = bpy.data.materials.get(name)
                if graded is None:
                    graded = base.copy()
                    graded.name = name
                    nt = graded.node_tree
                    targets = []
                    for node in nt.nodes:
                        channel = {
                            "GROUP": "Diffuse",
                            "BSDF_PRINCIPLED": "Base Color",
                            "BSDF_TRANSLUCENT": "Color",
                        }.get(node.type)
                        if channel and channel in node.inputs and node.inputs[channel].is_linked:
                            targets.append(node.inputs[channel])
                    if not targets:
                        raise RuntimeError(f"叶材质缺少漫反射输入 {base.name}")
                    for inp in targets:
                        src = inp.links[0].from_socket
                        tint = nt.nodes.new("ShaderNodeHueSaturation")
                        tint.label = "林荫 · 叶色"
                        tint.location = (inp.node.location.x - 210, inp.node.location.y + 160)
                        tint.inputs["Hue"].default_value = hue
                        tint.inputs["Saturation"].default_value = sat
                        tint.inputs["Value"].default_value = value
                        nt.links.new(src, tint.inputs["Color"])
                        nt.links.new(tint.outputs["Color"], inp)
                palette[base.name] = graded
            slots[i] = palette[base.name]
        by_mesh[mesh.name] = slots
    return by_mesh


def _enhance_bark_bsdf_inplace(
    nt: bpy.types.NodeTree,
    bsdf: bpy.types.Node,
    tag_prefix: str = "NG_BARK",
) -> Tuple[bpy.types.NodeSocket, bpy.types.NodeSocket, bpy.types.NodeSocket]:
    """
    强化树干 Principled BSDF 的粗糙树皮质感（叠加高频竖向树皮裂纹凹凸，
    强制将粗糙度重映射至 [0.85, 0.98]），返回供刷白层复用的节点输出。
    """
    nodes = nt.nodes
    links = nt.links

    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.24

    n_geom = nodes.new("ShaderNodeNewGeometry")
    n_geom.name = f"{tag_prefix}_Geom"
    n_geom.location = (-1420, -420)

    n_furrow_vec = nodes.new("ShaderNodeVectorMath")
    n_furrow_vec.name = f"{tag_prefix}_FurrowScale"
    n_furrow_vec.operation = "MULTIPLY"
    n_furrow_vec.inputs[1].default_value = (26.0, 26.0, 2.8)
    n_furrow_vec.location = (-1200, -340)
    links.new(n_geom.outputs["Position"], n_furrow_vec.inputs[0])

    n_furrow = nodes.new("ShaderNodeTexNoise")
    n_furrow.name = f"{tag_prefix}_FurrowNoise"
    n_furrow.inputs["Scale"].default_value = 1.0
    n_furrow.inputs["Detail"].default_value = 10.0
    n_furrow.inputs["Roughness"].default_value = 0.75
    if "Distortion" in n_furrow.inputs:
        n_furrow.inputs["Distortion"].default_value = 0.35
    n_furrow.location = (-980, -340)
    links.new(n_furrow_vec.outputs["Vector"], n_furrow.inputs["Vector"])

    n_micro = nodes.new("ShaderNodeTexNoise")
    n_micro.name = f"{tag_prefix}_MicroNoise"
    n_micro.inputs["Scale"].default_value = 62.0
    n_micro.inputs["Detail"].default_value = 8.0
    n_micro.inputs["Roughness"].default_value = 0.74
    n_micro.location = (-980, -560)
    links.new(n_geom.outputs["Position"], n_micro.inputs["Vector"])

    n_h_mul = nodes.new("ShaderNodeMath")
    n_h_mul.operation = "MULTIPLY"
    n_h_mul.inputs[1].default_value = 0.72
    n_h_mul.location = (-740, -340)
    links.new(n_furrow.outputs["Fac"], n_h_mul.inputs[0])

    n_h_add = nodes.new("ShaderNodeMath")
    n_h_add.operation = "MULTIPLY_ADD"
    n_h_add.inputs[1].default_value = 0.28
    n_h_add.location = (-540, -440)
    links.new(n_micro.outputs["Fac"], n_h_add.inputs[0])
    links.new(n_h_mul.outputs["Value"], n_h_add.inputs[2])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.name = f"{tag_prefix}_VertBarkBump"
    n_bump.inputs["Strength"].default_value = 0.50
    n_bump.inputs["Distance"].default_value = 0.028
    n_bump.location = (-240, -440)
    links.new(n_h_add.outputs["Value"], n_bump.inputs["Height"])

    norm_inp = bsdf.inputs["Normal"]
    if norm_inp.is_linked:
        orig_n_sock = norm_inp.links[0].from_socket
        links.remove(norm_inp.links[0])
        links.new(orig_n_sock, n_bump.inputs["Normal"])
    links.new(n_bump.outputs["Normal"], norm_inp)

    n_r_remap = nodes.new("ShaderNodeMapRange")
    n_r_remap.name = f"{tag_prefix}_RoughClamp85"
    n_r_remap.clamp = True
    n_r_remap.inputs["From Min"].default_value = 0.0
    n_r_remap.inputs["From Max"].default_value = 1.0
    n_r_remap.inputs["To Min"].default_value = 0.85
    n_r_remap.inputs["To Max"].default_value = 0.98
    n_r_remap.location = (-240, -180)

    r_inp = bsdf.inputs["Roughness"]
    if r_inp.is_linked:
        orig_r_sock = r_inp.links[0].from_socket
        links.remove(r_inp.links[0])
        links.new(orig_r_sock, n_r_remap.inputs["Value"])
    else:
        n_r_remap.inputs["Value"].default_value = max(0.0, min(1.0, float(r_inp.default_value)))
    links.new(n_r_remap.outputs["Result"], r_inp)

    return n_furrow.outputs["Fac"], n_micro.outputs["Fac"], n_r_remap.outputs["Result"]


def _enhance_plain_bark_material(base_mat: bpy.types.Material) -> None:
    """对未刷白的树皮材质做一次幂等的竖向裂纹 Bump 与 Roughness>=0.85 强化。"""
    if base_mat is None or base_mat.node_tree is None:
        return
    if base_mat.get("_ng_bark_enhanced"):
        return
    nt = base_mat.node_tree
    bsdfs = [n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"]
    for idx, bsdf in enumerate(bsdfs):
        _enhance_bark_bsdf_inplace(nt, bsdf, tag_prefix=f"NG_BARK_{idx}")
    base_mat["_ng_bark_enhanced"] = True


def _make_whitewashed_bark_material(
    base_mat: bpy.types.Material,
    mode: str = "full",
) -> bpy.types.Material:
    """
    共享原树皮贴图及法线。以世界米制手刷竖痕和每棵独立的高度形成不规则硬边。
    full 为西侧厚刷，faint 为墙前风化残迹，ring 为东坡浅色旧环。
    """
    prefix = {"full": "NG_WW_", "faint": "NG_WW_LIGHT_", "ring": "NG_WW_RING_"}[mode]
    ww_name = f"{prefix}{base_mat.name}"
    existing = bpy.data.materials.get(ww_name)
    if existing is not None:
        return existing

    mat = base_mat.copy()
    mat.name = ww_name
    nt = mat.node_tree
    if nt is None:
        return mat

    bsdfs = [n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"]
    if not bsdfs:
        return mat

    nodes = nt.nodes
    links = nt.links

    # 1. 世界高度差：z_rel = (Position.Z - ObjectInfo.Location.Z) - ROOT_SINK_M
    n_geom = nodes.new("ShaderNodeNewGeometry")
    n_geom.location = (-1560, 740)
    n_oinfo = nodes.new("ShaderNodeObjectInfo")
    n_oinfo.location = (-1560, 500)

    n_sub = nodes.new("ShaderNodeVectorMath")
    n_sub.operation = "SUBTRACT"
    n_sub.location = (-1320, 680)
    links.new(n_geom.outputs["Position"], n_sub.inputs[0])
    links.new(n_oinfo.outputs["Location"], n_sub.inputs[1])

    n_sep = nodes.new("ShaderNodeSeparateXYZ")
    n_sep.location = (-1100, 680)
    links.new(n_sub.outputs["Vector"], n_sep.inputs["Vector"])

    n_h_ground = nodes.new("ShaderNodeMath")
    n_h_ground.operation = "SUBTRACT"
    n_h_ground.inputs[1].default_value = ROOT_SINK_M
    n_h_ground.location = (-880, 680)
    links.new(n_sep.outputs["Z"], n_h_ground.inputs[0])

    bed_lift = nodes.new("ShaderNodeAttribute")
    bed_lift.attribute_type = "OBJECT"
    bed_lift.attribute_name = "ng_bed_lift"
    bed_lift.location = (-870, 955)
    above_bed = nodes.new("ShaderNodeMath")
    above_bed.operation = "SUBTRACT"
    above_bed.location = (-665, 740)
    links.new(n_h_ground.outputs["Value"], above_bed.inputs[0])
    links.new(bed_lift.outputs["Fac"], above_bed.inputs[1])

    n_rand_top = nodes.new("ShaderNodeMapRange")
    n_rand_top.name = "NG_WW_Height_Jitter_8cm"
    mid = {"full": 1.22, "faint": 1.11, "ring": 1.10}[mode]
    n_rand_top.inputs["To Min"].default_value = mid - 0.08
    n_rand_top.inputs["To Max"].default_value = mid + 0.08
    n_rand_top.location = (-1100, 440)
    links.new(n_oinfo.outputs["Random"], n_rand_top.inputs["Value"])

    n_macro_noise = nodes.new("ShaderNodeTexNoise")
    n_macro_noise.inputs["Scale"].default_value = 2.5
    n_macro_noise.inputs["Detail"].default_value = 4.5
    n_macro_noise.inputs["Roughness"].default_value = 0.62
    n_macro_noise.location = (-1320, 260)
    links.new(n_geom.outputs["Position"], n_macro_noise.inputs["Vector"])

    n_macro_wobble = nodes.new("ShaderNodeMapRange")
    n_macro_wobble.inputs["From Min"].default_value = 0.22
    n_macro_wobble.inputs["From Max"].default_value = 0.78
    n_macro_wobble.inputs["To Min"].default_value = -0.050
    n_macro_wobble.inputs["To Max"].default_value = 0.050
    n_macro_wobble.location = (-1080, 260)
    links.new(n_macro_noise.outputs["Fac"], n_macro_wobble.inputs["Value"])

    # 横向约 1.5 cm 一束刷丝，沿干向拉长，避免各向同性噪点形成雾边
    n_fine_vec = nodes.new("ShaderNodeVectorMath")
    n_fine_vec.operation = "MULTIPLY"
    n_fine_vec.inputs[1].default_value = (68.0, 68.0, 2.4)
    n_fine_vec.location = (-1320, 40)
    links.new(n_geom.outputs["Position"], n_fine_vec.inputs[0])

    n_fine_noise = nodes.new("ShaderNodeTexNoise")
    n_fine_noise.inputs["Scale"].default_value = 1.0
    n_fine_noise.inputs["Detail"].default_value = 4.0
    n_fine_noise.inputs["Roughness"].default_value = 0.60
    n_fine_noise.location = (-1100, 40)
    links.new(n_fine_vec.outputs["Vector"], n_fine_noise.inputs["Vector"])

    n_fine_wobble = nodes.new("ShaderNodeMapRange")
    n_fine_wobble.inputs["From Min"].default_value = 0.25
    n_fine_wobble.inputs["From Max"].default_value = 0.75
    n_fine_wobble.inputs["To Min"].default_value = -0.064
    n_fine_wobble.inputs["To Max"].default_value = 0.064
    n_fine_wobble.location = (-880, 40)
    links.new(n_fine_noise.outputs["Fac"], n_fine_wobble.inputs["Value"])

    n_top1 = nodes.new("ShaderNodeMath")
    n_top1.operation = "ADD"
    n_top1.location = (-860, 360)
    links.new(n_rand_top.outputs["Result"], n_top1.inputs[0])
    links.new(n_macro_wobble.outputs["Result"], n_top1.inputs[1])

    n_top_limit = nodes.new("ShaderNodeMath")
    n_top_limit.operation = "ADD"
    n_top_limit.location = (-660, 320)
    links.new(n_top1.outputs["Value"], n_top_limit.inputs[0])
    links.new(n_fine_wobble.outputs["Result"], n_top_limit.inputs[1])

    n_margin = nodes.new("ShaderNodeMath")
    n_margin.operation = "SUBTRACT"
    n_margin.location = (-460, 500)
    links.new(n_top_limit.outputs["Value"], n_margin.inputs[0])
    links.new(above_bed.outputs["Value"], n_margin.inputs[1])

    n_height_mask = nodes.new("ShaderNodeMapRange")
    n_height_mask.clamp = True
    n_height_mask.inputs["From Min"].default_value = -0.004
    n_height_mask.inputs["From Max"].default_value = 0.004
    n_height_mask.inputs["To Min"].default_value = 0.0
    n_height_mask.inputs["To Max"].default_value = 1.0
    n_height_mask.location = (-260, 500)
    links.new(n_margin.outputs["Value"], n_height_mask.inputs["Value"])

    coverage = n_height_mask.outputs["Result"]
    if mode == "ring":
        ring = nodes.new("ShaderNodeMapRange")
        ring.name = "NG_WW_WornBand"
        ring.location = (-260, 740)
        ring.clamp = True
        ring.inputs["From Min"].default_value = 0.095
        ring.inputs["From Max"].default_value = 0.145
        ring.inputs["To Min"].default_value = 1.0
        ring.inputs["To Max"].default_value = 0.14
        links.new(n_margin.outputs["Value"], ring.inputs["Value"])
        worn = nodes.new("ShaderNodeMath")
        worn.operation = "MULTIPLY"
        worn.location = (-30, 580)
        links.new(coverage, worn.inputs[0])
        links.new(ring.outputs["Result"], worn.inputs[1])
        coverage = worn.outputs["Value"]

    n_patch_noise = nodes.new("ShaderNodeTexNoise")
    n_patch_noise.inputs["Scale"].default_value = 7.5
    n_patch_noise.inputs["Detail"].default_value = 6.0
    n_patch_noise.inputs["Roughness"].default_value = 0.68
    n_patch_noise.location = (-1100, -160)
    links.new(n_geom.outputs["Position"], n_patch_noise.inputs["Vector"])

    n_mud_noise = nodes.new("ShaderNodeTexNoise")
    n_mud_noise.inputs["Scale"].default_value = 5.2
    n_mud_noise.inputs["Detail"].default_value = 7.0
    n_mud_noise.inputs["Roughness"].default_value = 0.72
    n_mud_noise.location = (-1100, -760)
    links.new(n_geom.outputs["Position"], n_mud_noise.inputs["Vector"])

    n_mud_jit = nodes.new("ShaderNodeMapRange")
    n_mud_jit.inputs["From Min"].default_value = 0.25
    n_mud_jit.inputs["From Max"].default_value = 0.75
    n_mud_jit.inputs["To Min"].default_value = -0.07
    n_mud_jit.inputs["To Max"].default_value = 0.07
    n_mud_jit.location = (-860, -760)
    links.new(n_mud_noise.outputs["Fac"], n_mud_jit.inputs["Value"])

    n_mud_h = nodes.new("ShaderNodeMath")
    n_mud_h.operation = "ADD"
    n_mud_h.location = (-660, -720)
    links.new(above_bed.outputs["Value"], n_mud_h.inputs[0])
    links.new(n_mud_jit.outputs["Result"], n_mud_h.inputs[1])

    n_mud_mask = nodes.new("ShaderNodeMapRange")
    n_mud_mask.clamp = True
    n_mud_mask.inputs["From Min"].default_value = 0.070
    n_mud_mask.inputs["From Max"].default_value = 0.28
    n_mud_mask.inputs["To Min"].default_value = 0.97
    n_mud_mask.inputs["To Max"].default_value = 0.0
    n_mud_mask.location = (-440, -720)
    links.new(n_mud_h.outputs["Value"], n_mud_mask.inputs["Value"])

    moss = nodes.new("ShaderNodeMapRange")
    moss.clamp = True
    moss.location = (-500, -950)
    moss.inputs["From Min"].default_value = 0.33
    moss.inputs["From Max"].default_value = 0.58
    links.new(n_patch_noise.outputs["Fac"], moss.inputs["Value"])
    n_mud_col = nodes.new("ShaderNodeMix")
    n_mud_col.data_type = "RGBA"
    n_mud_col.inputs["A"].default_value = _srgb_hex_to_linear(MUD_DARK_HEX)
    n_mud_col.inputs["B"].default_value = _srgb_hex_to_linear(MOSS_DARK_HEX)
    n_mud_col.location = (-200, -760)
    links.new(moss.outputs["Result"], n_mud_col.inputs["Factor"])

    n_lime_col = nodes.new("ShaderNodeMix")
    n_lime_col.data_type = "RGBA"
    n_lime_col.inputs["A"].default_value = _srgb_hex_to_linear(WHITEWASH_SHADE_HEX)
    n_lime_col.inputs["B"].default_value = _srgb_hex_to_linear(WHITEWASH_MAIN_HEX)
    n_lime_col.location = (-200, 140)
    links.new(n_macro_noise.outputs["Fac"], n_lime_col.inputs["Factor"])

    for idx, bsdf in enumerate(bsdfs):
        if not mat.get("_ng_bark_enhanced"):
            furrow_sock, _micro_sock, rough_clamped_sock = _enhance_bark_bsdf_inplace(
                nt, bsdf, tag_prefix=f"NG_WW_BARK_{idx}"
            )
        else:
            f_node = nodes.get(f"NG_BARK_{idx}_FurrowNoise")
            r_node = nodes.get(f"NG_BARK_{idx}_RoughClamp85")
            furrow_sock = f_node.outputs["Fac"] if f_node is not None else n_fine_noise.outputs["Fac"]
            rough_clamped_sock = r_node.outputs["Result"] if r_node is not None else None

        n_crev_a = nodes.new("ShaderNodeMath")
        n_crev_a.operation = "MULTIPLY"
        n_crev_a.inputs[1].default_value = 0.55
        n_crev_a.location = (-660, -80 - idx * 80)
        links.new(n_fine_noise.outputs["Fac"], n_crev_a.inputs[0])

        n_crev = nodes.new("ShaderNodeMath")
        n_crev.operation = "MULTIPLY_ADD"
        n_crev.inputs[1].default_value = 0.45
        n_crev.location = (-460, -80 - idx * 80)
        links.new(furrow_sock, n_crev.inputs[0])
        links.new(n_crev_a.outputs["Value"], n_crev.inputs[2])

        n_flake = nodes.new("ShaderNodeMapRange")
        n_flake.clamp = True
        lo, hi, thin, thick = {
            "full": (0.32, 0.49, 0.24, 0.965),
            "faint": (0.35, 0.65, 0.06, 0.54),
            "ring": (0.34, 0.58, 0.10, 0.75),
        }[mode]
        n_flake.inputs["From Min"].default_value = lo
        n_flake.inputs["From Max"].default_value = hi
        n_flake.inputs["To Min"].default_value = thin
        n_flake.inputs["To Max"].default_value = thick
        n_flake.location = (-240, -80 - idx * 80)
        links.new(n_crev.outputs["Value"], n_flake.inputs["Value"])

        n_ww_mask = nodes.new("ShaderNodeMath")
        n_ww_mask.operation = "MULTIPLY"
        n_ww_mask.use_clamp = True
        n_ww_mask.location = (40, 320 - idx * 80)
        links.new(coverage, n_ww_mask.inputs[0])
        links.new(n_flake.outputs["Result"], n_ww_mask.inputs[1])

        n_bc_ww = nodes.new("ShaderNodeMix")
        n_bc_ww.data_type = "RGBA"
        n_bc_ww.location = (260, 260 - idx * 80)
        links.new(n_ww_mask.outputs["Value"], n_bc_ww.inputs["Factor"])
        links.new(n_lime_col.outputs["Result"], n_bc_ww.inputs["B"])

        bc_inp = bsdf.inputs["Base Color"]
        if bc_inp.is_linked:
            orig_bc_sock = bc_inp.links[0].from_socket
            links.remove(bc_inp.links[0])
            links.new(orig_bc_sock, n_bc_ww.inputs["A"])
        else:
            n_bc_ww.inputs["A"].default_value = tuple(bc_inp.default_value)

        n_bc_final = nodes.new("ShaderNodeMix")
        n_bc_final.data_type = "RGBA"
        n_bc_final.location = (480, 220 - idx * 80)
        links.new(n_mud_mask.outputs["Result"], n_bc_final.inputs["Factor"])
        links.new(n_bc_ww.outputs["Result"], n_bc_final.inputs["A"])
        links.new(n_mud_col.outputs["Result"], n_bc_final.inputs["B"])
        links.new(n_bc_final.outputs["Result"], bc_inp)

        n_chalk_r = nodes.new("ShaderNodeMapRange")
        n_chalk_r.clamp = True
        n_chalk_r.inputs["From Min"].default_value = 0.25
        n_chalk_r.inputs["From Max"].default_value = 0.75
        n_chalk_r.inputs["To Min"].default_value = 0.96
        n_chalk_r.inputs["To Max"].default_value = 0.88
        n_chalk_r.location = (40, 20 - idx * 80)
        links.new(n_crev.outputs["Value"], n_chalk_r.inputs["Value"])

        n_r_mix = nodes.new("ShaderNodeMix")
        n_r_mix.data_type = "FLOAT"
        n_r_mix.location = (300, 20 - idx * 80)
        links.new(n_ww_mask.outputs["Value"], n_r_mix.inputs["Factor"])
        links.new(n_chalk_r.outputs["Result"], n_r_mix.inputs["B"])

        r_inp = bsdf.inputs["Roughness"]
        if rough_clamped_sock is not None:
            for lk in list(r_inp.links):
                links.remove(lk)
            links.new(rough_clamped_sock, n_r_mix.inputs["A"])
        elif r_inp.is_linked:
            orig_r_sock = r_inp.links[0].from_socket
            links.remove(r_inp.links[0])
            links.new(orig_r_sock, n_r_mix.inputs["A"])
        else:
            n_r_mix.inputs["A"].default_value = max(0.85, float(r_inp.default_value))
        links.new(n_r_mix.outputs["Result"], r_inp)

    mat["_ng_bark_enhanced"] = True
    return mat


def _build_whitewash_mat_cache(
    proto_meshes: Dict[str, bpy.types.Mesh],
) -> Tuple[Dict[str, Dict[int, bpy.types.Material]], Dict[str, Dict[int, bpy.types.Material]]]:
    """强化原树干材质并预建 full / faint 两套对象槽刷白材质缓存。"""
    ww_full: Dict[str, Dict[int, bpy.types.Material]] = {}
    ww_faint: Dict[str, Dict[int, bpy.types.Material]] = {}
    for key, spec in PROTO_MESH_SPECS.items():
        mesh = proto_meshes[key]
        slot_full: Dict[int, bpy.types.Material] = {}
        slot_faint: Dict[int, bpy.types.Material] = {}
        for slot_idx in spec.get("trunk_slots", []):
            if slot_idx < len(mesh.materials) and mesh.materials[slot_idx] is not None:
                base_m = mesh.materials[slot_idx]
                _enhance_plain_bark_material(base_m)
                slot_full[slot_idx] = _make_whitewashed_bark_material(base_m, mode="full")
                slot_faint[slot_idx] = _make_whitewashed_bark_material(base_m, mode="faint")
        ww_full[key] = slot_full
        ww_faint[key] = slot_faint
    return ww_full, ww_faint


# ---------------------------------------------------------------------------
# 暗褐枯叶土带、东侧湿润暗绿草土坡、陶盆与零散 3D 卷曲干落叶
# ---------------------------------------------------------------------------
def _get_or_create_leaf_earth_material(
    name: str = "NG_Mat_FallenLeaf_Earth",
    grass_ratio: float = 0.52,
) -> bpy.types.Material:
    existing = bpy.data.materials.get(name)
    if existing is not None:
        return existing

    mat = bpy.data.materials.new(name=name)
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_out.location = (760, 0)
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.location = (480, 0)
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = 0.20
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_geom = nodes.new("ShaderNodeNewGeometry")
    n_geom.location = (-980, 0)

    n_soil_noise = nodes.new("ShaderNodeTexNoise")
    n_soil_noise.inputs["Scale"].default_value = 0.50
    n_soil_noise.inputs["Detail"].default_value = 8.0
    n_soil_noise.inputs["Roughness"].default_value = 0.72
    n_soil_noise.location = (-720, 260)
    links.new(n_geom.outputs["Position"], n_soil_noise.inputs["Vector"])

    n_soil_mix = nodes.new("ShaderNodeMix")
    n_soil_mix.data_type = "RGBA"
    n_soil_mix.inputs["A"].default_value = _srgb_hex_to_linear("#2F241A")
    n_soil_mix.inputs["B"].default_value = _srgb_hex_to_linear("#4B3C2A")
    n_soil_mix.location = (-460, 260)
    links.new(n_soil_noise.outputs["Fac"], n_soil_mix.inputs["Factor"])

    n_moss_noise = nodes.new("ShaderNodeTexNoise")
    n_moss_noise.inputs["Scale"].default_value = 0.65
    n_moss_noise.inputs["Detail"].default_value = 7.0
    n_moss_noise.inputs["Roughness"].default_value = 0.68
    n_moss_noise.location = (-720, 20)
    links.new(n_geom.outputs["Position"], n_moss_noise.inputs["Vector"])

    n_moss_mask = nodes.new("ShaderNodeMapRange")
    n_moss_mask.clamp = True
    n_moss_mask.inputs["From Min"].default_value = 0.42 if grass_ratio > 0.65 else 0.54
    n_moss_mask.inputs["From Max"].default_value = 0.66 if grass_ratio > 0.65 else 0.72
    n_moss_mask.inputs["To Min"].default_value = 0.0
    n_moss_mask.inputs["To Max"].default_value = grass_ratio
    n_moss_mask.location = (-460, 20)
    links.new(n_moss_noise.outputs["Fac"], n_moss_mask.inputs["Value"])

    n_soil_moss = nodes.new("ShaderNodeMix")
    n_soil_moss.data_type = "RGBA"
    n_soil_moss.inputs["B"].default_value = _srgb_hex_to_linear("#344421")
    n_soil_moss.location = (-180, 180)
    links.new(n_moss_mask.outputs["Result"], n_soil_moss.inputs["Factor"])
    links.new(n_soil_mix.outputs["Result"], n_soil_moss.inputs["A"])

    n_leaf_vor = nodes.new("ShaderNodeTexVoronoi")
    n_leaf_vor.inputs["Scale"].default_value = 18.0
    n_leaf_vor.location = (-720, -240)
    links.new(n_geom.outputs["Position"], n_leaf_vor.inputs["Vector"])

    n_leaf_noise = nodes.new("ShaderNodeTexNoise")
    n_leaf_noise.inputs["Scale"].default_value = 7.0
    n_leaf_noise.inputs["Detail"].default_value = 8.0
    n_leaf_noise.inputs["Roughness"].default_value = 0.76
    n_leaf_noise.location = (-720, -460)
    links.new(n_geom.outputs["Position"], n_leaf_noise.inputs["Vector"])

    n_leaf_mask = nodes.new("ShaderNodeMapRange")
    n_leaf_mask.clamp = True
    n_leaf_mask.inputs["From Min"].default_value = 0.36
    n_leaf_mask.inputs["From Max"].default_value = 0.58
    n_leaf_mask.inputs["To Min"].default_value = 0.0
    n_leaf_mask.inputs["To Max"].default_value = 0.82
    n_leaf_mask.location = (-460, -240)
    links.new(n_leaf_vor.outputs["Distance"], n_leaf_mask.inputs["Value"])

    n_leaf_col = nodes.new("ShaderNodeMix")
    n_leaf_col.data_type = "RGBA"
    n_leaf_col.inputs["A"].default_value = _srgb_hex_to_linear("#563D24")
    n_leaf_col.inputs["B"].default_value = _srgb_hex_to_linear("#8D6D3F")
    n_leaf_col.location = (-460, -460)
    links.new(n_leaf_noise.outputs["Fac"], n_leaf_col.inputs["Factor"])

    n_final_col = nodes.new("ShaderNodeMix")
    n_final_col.data_type = "RGBA"
    n_final_col.location = (140, 120)
    links.new(n_leaf_mask.outputs["Result"], n_final_col.inputs["Factor"])
    links.new(n_soil_moss.outputs["Result"], n_final_col.inputs["A"])
    links.new(n_leaf_col.outputs["Result"], n_final_col.inputs["B"])
    links.new(n_final_col.outputs["Result"], n_bsdf.inputs["Base Color"])

    n_rough = nodes.new("ShaderNodeMapRange")
    n_rough.clamp = True
    n_rough.inputs["From Min"].default_value = 0.25
    n_rough.inputs["From Max"].default_value = 0.75
    n_rough.inputs["To Min"].default_value = 0.86
    n_rough.inputs["To Max"].default_value = 0.97
    n_rough.location = (140, -100)
    links.new(n_leaf_noise.outputs["Fac"], n_rough.inputs["Value"])
    links.new(n_rough.outputs["Result"], n_bsdf.inputs["Roughness"])

    n_bump_h = nodes.new("ShaderNodeMath")
    n_bump_h.operation = "MULTIPLY_ADD"
    n_bump_h.inputs[1].default_value = 0.55
    n_bump_h.location = (-120, -320)
    links.new(n_leaf_noise.outputs["Fac"], n_bump_h.inputs[0])
    links.new(n_leaf_mask.outputs["Result"], n_bump_h.inputs[2])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.inputs["Strength"].default_value = 0.52
    n_bump.inputs["Distance"].default_value = 0.045
    n_bump.location = (180, -320)
    links.new(n_bump_h.outputs["Value"], n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])

    return mat


def _get_or_create_dry_leaf_material() -> bpy.types.Material:
    """丰富多色干枯落叶材质：湿暗褐 / 焦茶红褐 / 浅黄枯叶三色过渡 + 叶脉微凸。"""
    name = "NG_Mat_DryFallenLeaves"
    existing = bpy.data.materials.get(name)
    if existing is not None:
        return existing

    mat = bpy.data.materials.new(name=name)
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_out.location = (640, 0)
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.location = (360, 0)
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = 0.24
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_geom = nodes.new("ShaderNodeNewGeometry")
    n_geom.location = (-680, 0)

    n_noise1 = nodes.new("ShaderNodeTexNoise")
    n_noise1.inputs["Scale"].default_value = 8.5
    n_noise1.inputs["Detail"].default_value = 5.0
    n_noise1.location = (-440, 140)
    links.new(n_geom.outputs["Position"], n_noise1.inputs["Vector"])

    n_noise2 = nodes.new("ShaderNodeTexNoise")
    n_noise2.inputs["Scale"].default_value = 28.0
    n_noise2.inputs["Detail"].default_value = 6.0
    n_noise2.location = (-440, -140)
    links.new(n_geom.outputs["Position"], n_noise2.inputs["Vector"])

    n_mix1 = nodes.new("ShaderNodeMix")
    n_mix1.data_type = "RGBA"
    n_mix1.inputs["A"].default_value = _srgb_hex_to_linear("#2C211B")
    n_mix1.inputs["B"].default_value = _srgb_hex_to_linear("#77482E")
    n_mix1.location = (-180, 140)
    links.new(n_noise1.outputs["Fac"], n_mix1.inputs["Factor"])

    n_mix2 = nodes.new("ShaderNodeMix")
    n_mix2.data_type = "RGBA"
    n_mix2.inputs["B"].default_value = _srgb_hex_to_linear("#AE8A53")
    n_mix2.location = (80, 100)
    per_leaf = nodes.new("ShaderNodeMath")
    per_leaf.operation = "POWER"
    per_leaf.inputs[1].default_value = 3.1
    per_leaf.location = (-180, 345)
    links.new(n_geom.outputs["Random Per Island"], per_leaf.inputs[0])
    links.new(per_leaf.outputs["Value"], n_mix2.inputs["Factor"])
    links.new(n_mix1.outputs["Result"], n_mix2.inputs["A"])
    links.new(n_mix2.outputs["Result"], n_bsdf.inputs["Base Color"])

    n_rmap = nodes.new("ShaderNodeMapRange")
    n_rmap.clamp = True
    n_rmap.inputs["From Min"].default_value = 0.25
    n_rmap.inputs["From Max"].default_value = 0.75
    n_rmap.inputs["To Min"].default_value = 0.76
    n_rmap.inputs["To Max"].default_value = 0.92
    n_rmap.location = (80, -100)
    links.new(n_noise2.outputs["Fac"], n_rmap.inputs["Value"])
    links.new(n_rmap.outputs["Result"], n_bsdf.inputs["Roughness"])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.inputs["Strength"].default_value = 0.25
    n_bump.inputs["Distance"].default_value = 0.01
    n_bump.location = (100, -280)
    links.new(n_noise2.outputs["Fac"], n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])

    return mat


def _get_or_create_pot_material(name: str, hex_a: str, hex_b: str, roughness: float = 0.78) -> bpy.types.Material:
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
    n_bsdf.location = (240, 0)
    n_bsdf.inputs["Roughness"].default_value = roughness
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_geom = nodes.new("ShaderNodeNewGeometry")
    n_geom.location = (-460, 0)
    n_noise = nodes.new("ShaderNodeTexNoise")
    n_noise.inputs["Scale"].default_value = 9.0
    n_noise.inputs["Detail"].default_value = 6.0
    n_noise.location = (-240, 0)
    links.new(n_geom.outputs["Position"], n_noise.inputs["Vector"])

    n_mix = nodes.new("ShaderNodeMix")
    n_mix.data_type = "RGBA"
    n_mix.inputs["A"].default_value = _srgb_hex_to_linear(hex_a)
    n_mix.inputs["B"].default_value = _srgb_hex_to_linear(hex_b)
    n_mix.location = (-20, 40)
    links.new(n_noise.outputs["Fac"], n_mix.inputs["Factor"])
    links.new(n_mix.outputs["Result"], n_bsdf.inputs["Base Color"])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.inputs["Strength"].default_value = 0.18
    n_bump.inputs["Distance"].default_value = 0.008
    n_bump.location = (0, -180)
    links.new(n_noise.outputs["Fac"], n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])

    return mat


def _build_leaf_earth_strip(
    name: str,
    col: bpy.types.Collection,
    ce: NorthGateCoordElevation,
    s_range: Tuple[float, float],
    n_range: Tuple[float, float],
    ns_steps: int,
    nn_steps: int,
    mat: bpy.types.Material,
    seed: int = 42,
    wavy_n0_mode: str = "inward_pos",
    wavy_n1_mode: str = "free",
    lift_m: float = 0.055,
    grade: Optional[Callable[[float, float], float]] = None,
    exclude_fn: Optional[Callable[[float, float], bool]] = None,
) -> bpy.types.Object:
    """构建贴合地形起伏的不规则暗褐枯叶/湿草土带网格（边缘埋地防悬空纸片边）。"""
    rng = random.Random(seed)
    s0, s1 = s_range
    n0, n1 = n_range
    bm = bmesh.new()

    def _edge_offset(mode: str, w_in: float, w_out: float) -> float:
        if mode == "inward_pos":
            return abs(w_in) * 0.35
        if mode == "inward_neg":
            return -abs(w_in) * 0.35
        if mode == "free":
            return w_out
        return 0.0

    grid_verts: List[List[Optional[bmesh.types.BMVert]]] = []
    for i in range(ns_steps + 1):
        u = i / ns_steps
        s = s0 + (s1 - s0) * u
        row: List[Optional[bmesh.types.BMVert]] = []
        wave_inner = 0.20 * math.sin(s * 0.47 + seed) + 0.12 * math.cos(s * 1.13 + seed * 0.5)
        wave_outer = 0.50 * math.sin(s * 0.29 + seed * 1.7)
        for j in range(nn_steps + 1):
            v = j / nn_steps
            n = n0 + (n1 - n0) * v
            if 0 < i < ns_steps:
                if j == 0:
                    n += _edge_offset(wavy_n0_mode, wave_inner, wave_outer)
                elif j == nn_steps:
                    n += _edge_offset(wavy_n1_mode, wave_inner, wave_outer)
            x, y = ce.sn_to_xy(s, n)
            if exclude_fn is not None and exclude_fn(x, y):
                row.append(None)
                continue
            gz = ce.terrain_z(s, n)
            is_border = (i == 0 or i == ns_steps or j == 0 or j == nn_steps)
            if is_border:
                dz = -0.11
            else:
                dz = lift_m + 0.025 * math.sin(s * 0.65 + n * 0.55) + rng.uniform(-0.012, 0.016)
                if grade is not None:
                    weight = min(1.0, i / 4, (ns_steps - i) / 5, j / 2, (nn_steps - j) / 5)
                    dz += weight * max(0.0, grade(s, n) - gz - lift_m)
            row.append(bm.verts.new((x, y, gz + dz)))
        grid_verts.append(row)

    bm.verts.ensure_lookup_table()
    for i in range(ns_steps):
        for j in range(nn_steps):
            v00 = grid_verts[i][j]
            v10 = grid_verts[i + 1][j]
            v11 = grid_verts[i + 1][j + 1]
            v01 = grid_verts[i][j + 1]
            if v00 and v10 and v11 and v01:
                try:
                    f = bm.faces.new((v00, v10, v11, v01))
                    f.smooth = True
                except ValueError:
                    pass

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)

    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    return obj


def _build_leaf_earth_strip_xy(
    name: str,
    col: bpy.types.Collection,
    ce: NorthGateCoordElevation,
    x_range: Tuple[float, float],
    y_range: Tuple[float, float],
    nx_steps: int,
    ny_steps: int,
    mat: bpy.types.Material,
    seed: int = 303,
    exclude_fn: Optional[Callable[[float, float], bool]] = None,
) -> bpy.types.Object:
    """在显式世界 XY 坐标系内构建东南弯道外围暗褐枯叶土带。"""
    rng = random.Random(seed)
    x0, x1 = x_range
    y0, y1 = y_range
    bm = bmesh.new()
    grid_verts: List[List[Optional[bmesh.types.BMVert]]] = []
    for i in range(nx_steps + 1):
        u = i / nx_steps
        x = x0 + (x1 - x0) * u
        row: List[Optional[bmesh.types.BMVert]] = []
        for j in range(ny_steps + 1):
            v = j / ny_steps
            y = y0 + (y1 - y0) * v
            if exclude_fn is not None and exclude_fn(x, y):
                row.append(None)
                continue
            gz = ce.terrain_z_xy(x, y)
            is_border = (i == 0 or i == nx_steps or j == 0 or j == ny_steps)
            dz = -0.11 if is_border else (
                0.050 + 0.025 * math.sin(x * 0.65 + y * 0.55) + rng.uniform(-0.012, 0.015)
            )
            row.append(bm.verts.new((x, y, gz + dz)))
        grid_verts.append(row)

    bm.verts.ensure_lookup_table()
    for i in range(nx_steps):
        for j in range(ny_steps):
            v00 = grid_verts[i][j]
            v10 = grid_verts[i + 1][j]
            v11 = grid_verts[i + 1][j + 1]
            v01 = grid_verts[i][j + 1]
            if v00 and v10 and v11 and v01:
                try:
                    f = bm.faces.new((v00, v10, v11, v01))
                    f.smooth = True
                except ValueError:
                    pass

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    return obj


def _build_root_mounds(
    col: bpy.types.Collection,
    ce: NorthGateCoordElevation,
    mat: bpy.types.Material,
) -> bpy.types.Object:
    """树池内覆土沿埋根隆起。外圈收在 84 cm 土框内，向下压过原土面。"""
    rng = random.Random(74303)
    vertices: List[Tuple[float, float, float]] = []
    faces: List[Tuple[int, ...]] = []
    sides = 64
    for ps, pn in PIT_CENTERS:
        phase = rng.uniform(0, math.tau)
        fingers = rng.randint(5, 8)
        local = ce.west_fillet_xy
        scale = math.dist(local(ps + 0.5, pn), local(ps - 0.5, pn))
        center = len(vertices)
        vertices.append((*local(ps, pn), ce.west_curb_z(ps) + 0.105))
        for j in range(1, 10):
            t = j / 9
            start = len(vertices)
            for k in range(sides):
                a = math.tau * k / sides
                ridge = max(0.0, math.cos(fingers * a + phase + 0.86 * t + 0.55 * math.sin(3 * a))) ** 3
                r = t * (0.354 + 0.012 * math.sin(4 * a + phase) + 0.024 * ridge)
                s, n = ps + r * math.cos(a) / scale, pn + r * math.sin(a)
                h = -0.049 + 0.152 * (1 - t) ** 1.63 + 0.069 * ridge * math.sin(math.pi * t)
                vertices.append((*local(s, n), ce.west_curb_z(s) + h + rng.uniform(-0.005, 0.005)))
                v, w = start + k, start + (k + 1) % sides
                faces.append((center, v, w) if j == 1 else (v - sides, v, w, w - sides))
    mesh = bpy.data.meshes.new("NG_RootFlare_Loam")
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(mat)
    mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
    obj = bpy.data.objects.new(mesh.name, mesh)
    col.objects.link(obj)
    return obj


def _build_scattered_dry_leaves(
    name: str,
    col: bpy.types.Collection,
    ce: NorthGateCoordElevation,
    mat: bpy.types.Material,
    west_verge_obj: Optional[bpy.types.Object] = None,
    seed: int = 202602,
) -> bpy.types.Object:
    """聚风处成小堆，背风处露出砖缝。单张网格内保留每片叶独立的纵脊、卷曲边缘和落地点。"""
    rng = random.Random(seed)
    vertices: List[Tuple[float, float, float]] = []
    faces: List[Tuple[int, ...]] = []
    counts: Dict[str, int] = {}

    def drop(
        zone: str,
        s: float,
        n: float,
        z: float,
        length: float,
        bearing: float,
        bed: Optional[bpy.types.Object] = None,
    ) -> None:
        x, y = ce.west_fillet_xy(s, n) if zone in {"brick", "pit", "mesh"} else ce.sn_to_xy(s, n)
        gx, gy = 0.0, 0.0
        if bed is not None:
            hit, p, normal, _ = bed.ray_cast(Vector((x, y, 20.0)), Vector((0.0, 0.0, -1.0)))
            if hit:
                z = p.z
                if abs(normal.z) > 0.70:
                    gx, gy = -normal.x / normal.z, -normal.y / normal.z
        else:
            slope = (ce.plaza_z(s + 0.2) - ce.plaza_z(s - 0.2)) / 0.4
            tx, ty = ce.frame_at(s)[2:4]
            gx, gy = slope * tx, slope * ty
        ca, sa = math.cos(bearing), math.sin(bearing)
        width = length * rng.uniform(0.135, 0.245)
        curl = length * rng.uniform(0.042, 0.157)
        bow = rng.uniform(-0.34, 0.34)
        skew = rng.uniform(-0.62, 0.62)
        first = len(vertices)

        def point(t: float, v: float, h: float) -> None:
            a = length * t
            b = width * (v + bow * (t + 0.5) ** 2)
            dx, dy = a * ca - b * sa, b * ca + a * sa
            vertices.append((x + dx, y + dy, z + gx * dx + gy * dy + 0.001 + h))

        point(-0.5, 0.0, curl * 0.47)
        for t, w in ((-0.31, 0.69), (-0.09, 1.0), (0.20, 0.74), (0.36, 0.39)):
            lift = curl * (t + 0.09) ** 2 * 1.85
            rim = curl * rng.uniform(0.28, 0.74)
            point(t, -w, lift + rim * (1 - skew))
            point(t, 0.0, lift)
            point(t, w, lift + rim * (1 + skew))
        point(0.5, 0.0, curl)
        a = first
        faces.extend(((a, a + 1, a + 2), (a, a + 2, a + 3)))
        for k in (1, 4, 7):
            b = a + k
            faces.extend(((b, b + 3, b + 4, b + 1), (b + 1, b + 4, b + 5, b + 2)))
        faces.extend(((a + 10, a + 13, a + 11), (a + 11, a + 13, a + 12)))
        counts[zone] = counts.get(zone, 0) + 1

    # 边沟风积堆与散叶
    for _ in range(29):
        center = rng.uniform(5.0, 55.3)
        angle = rng.uniform(0, math.tau)
        for _ in range(rng.randint(2, 8)):
            s = rng.gauss(center, 0.44)
            if 29.8 < s < 34.1:
                continue
            n = -1.93 + rng.random() ** 1.55 * 0.86
            drop("curb", s, n, ce.plaza_z(s) + 0.003, rng.uniform(0.053, 0.131), rng.gauss(angle, 0.78))

    # 老方砖缝与网脚积叶
    for _ in range(89):
        center = rng.choice((rng.uniform(3.4, 17.8), rng.uniform(34.8, 58.0), rng.uniform(34.6, 45.0)))
        edge = rng.random() < 0.44
        n0 = -4.65 if edge else round(rng.uniform(-4.42, -2.29) * 6 / 1.6) * 1.6 / 6
        for _ in range(rng.randint(2, 9) if edge else rng.randint(1, 5)):
            s = rng.gauss(center, 0.34)
            n = max(-4.73, min(-2.21, rng.gauss(n0, 0.095 if edge else 0.155)))
            if s < 2.5 or 18.3 < s < 34.1 or any(
                abs(ps - s) < 0.54 and abs(pn - n) < 0.54 for ps, pn in PIT_CENTERS
            ):
                continue
            drop(
                "mesh" if edge else "brick", s, n, ce.west_curb_z(s) + 0.001,
                rng.uniform(0.045, 0.146), rng.gauss(-0.46, 1.13),
            )

    for ps, pn in PIT_CENTERS:
        for _ in range(44):
            ds, dn = rng.uniform(-0.36, 0.36), rng.uniform(-0.36, 0.36)
            if math.hypot(ds, dn) < 0.145:
                continue
            drop(
                "pit", ps + ds, pn + dn, ce.west_curb_z(ps + ds) - 0.039,
                rng.uniform(0.046, 0.109), rng.uniform(0, math.tau), ce.pit_bed,
            )

    # 东坡林下腐叶
    for _ in range(212):
        center = rng.uniform(10.8, 20.8) if rng.random() < 0.79 else rng.uniform(2, 21.4)
        offset = rng.uniform(12.19, 15.1 if center > 14 else 17.1)
        angle = rng.uniform(0, math.tau)
        for _ in range(rng.randint(9, 28)):
            s, n = rng.gauss(center, 0.49), rng.gauss(offset, 0.34)
            if 0.8 < s < 22.0 and 11.98 < n < 17.8:
                drop(
                    "humus", s, n, ce.east_grade(s, n), rng.uniform(0.071, 0.183),
                    rng.gauss(angle, 0.87), ce.east_bed,
                )

    # 西网外腐叶
    outer_bed = west_verge_obj if west_verge_obj is not None else bpy.data.objects.get("NG_EarthMulch_WestFenceVerge")
    for _ in range(205):
        s, n = rng.uniform(5.0, 55.0), rng.uniform(-6.92, -5.19)
        drop("outer", s, n, ce.terrain_z(s, n), rng.uniform(0.067, 0.165), rng.uniform(0, math.tau), outer_bed)

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    obj["leaves"] = sum(counts.values())
    obj["distribution"] = counts
    col.objects.link(obj)
    return obj


def _build_east_slope_nursery_pots(
    name: str,
    col: bpy.types.Collection,
    ce: NorthGateCoordElevation,
    pot_spots: Sequence[Tuple[float, float, float, float, int]],
    mat_terra: bpy.types.Material,
    mat_dark: bpy.types.Material,
    mat_soil: bpy.types.Material,
) -> bpy.types.Object:
    """在东侧树坡生成合批花盆（红陶盆 + 深褐/黑塑料育苗盆 + 盆内湿土）。"""
    bm = bmesh.new()
    segs = 14
    for s, n, rad, h, style in pot_spots:
        x, y = ce.sn_to_xy(s, n)
        gz = ce.east_z(s, n) - POT_SINK_M
        mat_idx = 0 if style == 0 else 1
        r_bot = rad * 0.72
        r_top = rad
        r_rim = rad * 1.09
        ring_specs = [
            (0.0, r_bot),
            (h * 0.84, r_top),
            (h * 0.87, r_rim),
            (h, r_rim),
            (h, r_top * 0.90),
            (h * 0.86, r_top * 0.86),
        ]
        rings = []
        for rz, rr in ring_specs:
            ring = []
            for k in range(segs):
                a = k * math.tau / segs
                ring.append(bm.verts.new((x + rr * math.cos(a), y + rr * math.sin(a), gz + rz)))
            rings.append(ring)
        for ri in range(len(rings) - 1):
            r0, r1 = rings[ri], rings[ri + 1]
            for k in range(segs):
                kn = (k + 1) % segs
                try:
                    f = bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
                    f.material_index = mat_idx
                    f.smooth = True
                except ValueError:
                    pass
        try:
            fb = bm.faces.new(list(reversed(rings[0])))
            fb.material_index = mat_idx
        except ValueError:
            pass
        try:
            fs = bm.faces.new(rings[-1])
            fs.material_index = 2
        except ValueError:
            pass

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat_terra)
    mesh.materials.append(mat_dark)
    mesh.materials.append(mat_soil)
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    return obj


# ---------------------------------------------------------------------------
# 乔木与林下种植清单（R3 封板坐标 100% 保留）
# ---------------------------------------------------------------------------
def _get_tree_placements() -> List[Dict[str, Any]]:
    trees: List[Dict[str, Any]] = []

    def add(
        tid: str,
        belt: str,
        proto: str,
        s: Optional[float],
        n: Optional[float],
        sxy: float,
        sz: float,
        yaw_deg: float,
        whitewash: Optional[str],
        ground_mode: str = "auto",
        tilt_deg: Tuple[float, float] = (0.0, 0.0),
        coord_mode: str = "road_sn",
        world_xy: Optional[Tuple[float, float]] = None,
    ) -> None:
        trees.append(
            {
                "id": tid,
                "belt": belt,
                "proto": proto,
                "coord_mode": coord_mode,
                "s": s,
                "n": n,
                "world_xy": world_xy,
                "sxy": sxy,
                "sz": sz,
                "yaw_deg": yaw_deg,
                "whitewash": whitewash,
                "ground_mode": ground_mode,
                "tilt_deg": tilt_deg,
            }
        )

    west_street = [
        ("W01",  "tree_small_02",  3.5,  -6.10, 1.44, 2.95,  28.0, "full",  "terrain",   "road_sn",     None),
        ("W02A", "tree_small_02", 10.5,  -5.68, 1.38, 2.95, 118.0, "full",  "auto",      "road_sn",     None),
        ("W02B", "tree_small_02", 13.7,  -5.65, 1.32, 2.92, 212.0, "full",  "auto",      "road_sn",     None),
        ("W03",  "tree_small_02", 16.5,  -5.65, 1.36, 2.95, 315.0, "full",  "auto",      "road_sn",     None),
        ("W04",  "tree_small_02", 22.4,  -5.60, 1.46, 3.05,  62.0, "full",  "auto",      "road_sn",     None),
        ("W05",  "tree_small_02", 26.0,  -5.83, 1.54, 3.05, 196.0, "full",  "terrain",   "road_sn",     None),
        ("W05C", "island_02",     27.75, -6.20, 1.23, 3.95, 155.0, "full",  "terrain",   "road_sn",     None),
        ("W05B", "tree_small_02", 30.2,  -5.65, 1.44, 2.98, 285.0, "full",  "auto",      "road_sn",     None),
        ("W06",  "tree_small_02", 34.5,  -2.90, 1.36, 3.22,  36.0, "full",  "west_curb", "road_sn",     None),
        ("W07",  "tree_small_02", 41.0,  -2.90, 1.34, 3.26, 152.0, "full",  "west_curb", "road_sn",     None),
        ("W08",  "tree_small_02", 47.5,  -2.92, 1.32, 3.22, 268.0, "full",  "west_curb", "road_sn",     None),
        ("W09",  "tree_small_02", 54.0,  -3.03, 1.35, 3.28, 112.0, "full",  "west_curb", "road_sn",     None),
        ("W10",  "tree_small_02", 63.56, -2.70, 1.34, 3.24, 294.0, "full",  "west_curb", "west_fillet", None),
        ("W11",  "tree_small_02", None,  None,  1.42, 3.05,  74.0, "full",  "terrain",   "world_xy",    (1382.63, -381.02)),
    ]
    for tid, pr, s, n, sxy, sz, yaw, ww, gm, cm, wxy in west_street:
        add(tid, "belt1_west_street", pr, s, n, sxy, sz, yaw, ww, gm, coord_mode=cm, world_xy=wxy)

    west_outer = [
        ("W12", "island_01",  2.8,  -9.60, 1.78, 2.48,  32.0, None,    "terrain", "road_sn", None),
        ("W13", "island_01",  7.4,  -8.20, 1.74, 2.52, 145.0, "faint", "terrain", "road_sn", None),
        ("W14", "island_02", 14.8,  -8.80, 2.20, 3.12, 255.0, "faint", "terrain", "road_sn", None),
        ("W15", "island_01", 24.8,  -8.90, 1.82, 2.55,  88.0, "faint", "terrain", "road_sn", None),
        ("W16", "island_01", 37.5,  -8.80, 1.84, 2.55, 202.0, "faint", "terrain", "road_sn", None),
        ("W17", "island_02", 49.5,  -8.80, 2.22, 3.10, 318.0, "faint", "terrain", "road_sn", None),
        ("W18", "jacaranda",  8.8, -11.25, 1.12, 1.32, 213.0, None,    "terrain", "road_sn", None),
    ]
    for tid, pr, s, n, sxy, sz, yaw, ww, gm, cm, wxy in west_outer:
        add(tid, "belt1_west_street", pr, s, n, sxy, sz, yaw, ww, gm, coord_mode=cm, world_xy=wxy)

    east_slope = [
        ("ES01", "tree_small_02",  2.2, 13.4, 1.38, 3.05,  24.0, "faint", "auto",    "road_sn", None),
        ("ES02", "island_02",      4.6, 16.4, 1.82, 2.95, 142.0, None,    "terrain", "road_sn", None),
        ("ES03", "tree_small_02",  6.4, 13.3, 1.44, 3.10, 258.0, "faint", "auto",    "road_sn", None),
        ("ES04", "tree_small_02", 10.0, 13.2, 1.40, 3.05,  76.0, "ring",  "auto",    "road_sn", None),
        ("ES05", "island_01",     11.2, 16.6, 1.62, 2.38, 198.0, None,    "terrain", "road_sn", None),
        ("ES06", "tree_small_02", 13.5, 13.4, 1.66, 3.15, 312.0, "ring",  "auto",    "road_sn", None),
        ("ES07", "tree_small_02", 15.2, 16.1, 1.46, 3.08, 126.0, "faint", "terrain", "road_sn", None),
        ("ES08", "tree_small_02", 16.8, 13.1, 1.84, 3.18, 224.0, "ring",  "auto",    "road_sn", None),
        ("ES09", "tree_small_02", 19.6, 15.4, 1.42, 3.05,  48.0, "faint", "terrain", "road_sn", None),
    ]
    for tid, pr, s, n, sxy, sz, yaw, ww, gm, cm, wxy in east_slope:
        add(tid, "belt2_east_se_curtain", pr, s, n, sxy, sz, yaw, ww, gm, coord_mode=cm, world_xy=wxy)

    east_sanitation = [
        ("E06", "tree_small_02", 38.2, 14.5, 1.44, 3.15, 305.0, "faint", "terrain", "road_sn", None),
        ("E07", "tree_small_02", 44.2, 14.8, 1.48, 3.22,  78.0, "faint", "terrain", "road_sn", None),
        ("E08", "tree_small_02", 50.2, 14.6, 1.46, 3.18, 196.0, "faint", "terrain", "road_sn", None),
    ]
    for tid, pr, s, n, sxy, sz, yaw, ww, gm, cm, wxy in east_sanitation:
        add(tid, "belt2_east_se_curtain", pr, s, n, sxy, sz, yaw, ww, gm, coord_mode=cm, world_xy=wxy)

    se_front_screen = [
        ("SEF01", "tree_small_02", 1.06, 3.38,  18.0, "faint", "terrain", (1404.76, -375.95)),
        ("SEF02", "tree_small_02", 1.12, 3.56, 165.0, "faint", "terrain", (1404.72, -377.15)),
        ("SEF03", "tree_small_02", 1.04, 3.38,  25.0, "faint", "terrain", (1404.58, -378.65)),
        ("SEF04", "tree_small_02", 1.14, 3.48, 178.0, "faint", "terrain", (1404.48, -380.30)),
        ("SEF05", "tree_small_02", 1.08, 3.36,  12.0, "faint", "terrain", (1404.64, -381.65)),
        ("SEF06", "tree_small_02", 1.16, 3.50, 155.0, "faint", "terrain", (1403.84, -384.20)),
        ("SEF07", "tree_small_02", 1.05, 3.38,  35.0, "faint", "terrain", (1402.96, -386.95)),
        ("SEF08", "tree_small_02", 1.12, 3.44, 190.0, "faint", "terrain", (1401.32, -388.80)),
        ("SEF09", "tree_small_02", 1.08, 3.38,  45.0, "faint", "terrain", (1397.54, -392.48)),
        ("SEF10", "tree_small_02", 1.10, 3.42, 210.0, "faint", "terrain", (1396.45, -392.75)),
        ("SEF11", "tree_small_02", 1.14, 3.46,  58.0, "faint", "terrain", (1393.32, -394.06)),
        ("SEF12", "tree_small_02", 1.06, 3.38, 232.0, "faint", "terrain", (1391.69, -394.31)),
        ("SEF13", "tree_small_02", 1.12, 3.44,  72.0, "faint", "terrain", (1390.18, -395.36)),
        ("SEF14", "tree_small_02", 1.08, 3.40, 245.0, "faint", "terrain", (1387.96, -396.02)),
        ("SEF15", "tree_small_02", 1.36, 3.93, 122.0, "faint", "terrain", (1402.26, -387.85)),
        ("SEF16", "tree_small_02", 1.31, 3.74, 330.0, "faint", "terrain", (1401.67, -389.48)),
        ("SEF17", "tree_small_02", 1.35, 3.86, 129.0, "faint", "terrain", (1398.84, -391.93)),
        ("SEF18", "tree_small_02", 1.23, 4.02, 320.0, "faint", "terrain", (1398.10, -391.28)),
    ]
    for tid, pr, sxy, sz, yaw, ww, gm, wxy in se_front_screen:
        add(tid, "belt2_east_se_curtain", pr, None, None, sxy * 1.16, sz, yaw, ww, gm, coord_mode="world_xy", world_xy=wxy)

    east_mid = [
        ("E15", "island_02",   2.2, 20.6, 2.25, 3.05,  48.0, None, "terrain", "road_sn",  None),
        ("E16", "island_02",   9.5, 20.8, 2.25, 3.08, 168.0, None, "terrain", "road_sn",  None),
        ("E17", "island_02",  48.2, 23.6, 2.35, 3.12, 240.0, None, "terrain", "road_sn",  None),
        ("E18", "island_02",  51.5, 18.8, 2.35, 3.12,  95.0, None, "terrain", "road_sn",  None),
        ("E19", "island_02",  None, None, 2.35, 3.08, 214.0, None, "terrain", "world_xy", (1415.80, -383.50)),
        ("E20", "island_02",  None, None, 2.40, 3.12, 336.0, None, "terrain", "world_xy", (1419.50, -398.50)),
    ]
    for tid, pr, s, n, sxy, sz, yaw, ww, gm, cm, wxy in east_mid:
        add(tid, "belt2_east_se_curtain", pr, s, n, sxy, sz, yaw, ww, gm, coord_mode=cm, world_xy=wxy)

    east_tall = [
        ("E21",  "jacaranda",   4.8, 26.2, 1.06, 1.28,  22.0, None, "terrain", "road_sn",  None),
        ("E22",  "jacaranda",  11.0, 19.4, 1.18, 1.38,  10.0, None, "terrain", "road_sn",  None),
        ("E22B", "jacaranda",  16.2, 26.8, 1.12, 1.30, 210.0, None, "terrain", "road_sn",  None),
        ("E23",  "jacaranda",  31.5, 30.8, 1.12, 1.28, 246.0, None, "terrain", "road_sn",  None),
        ("E24",  "jacaranda", 44.84, 20.70, 1.24, 1.42, 15.0, None, "terrain", "road_sn",  None),
        ("E24B", "jacaranda",  53.5, 19.2, 1.24, 1.44,  30.0, None, "terrain", "road_sn",  None),
        ("E25",  "jacaranda",  None, None, 1.14, 1.28, 178.0, None, "terrain", "world_xy", (1420.50, -379.50)),
        ("E26",  "jacaranda",  None, None, 1.16, 1.28, 294.0, None, "terrain", "world_xy", (1422.80, -396.00)),
        ("E27",  "jacaranda",  None, None, 1.18, 1.30,  95.0, None, "terrain", "world_xy", (1429.50, -372.50)),
        ("E28",  "jacaranda",  None, None, 1.14, 1.28,  38.0, None, "terrain", "world_xy", (1414.50, -423.50)),
        ("E29",  "jacaranda",  None, None, 1.16, 1.30, 152.0, None, "terrain", "world_xy", (1395.50, -427.50)),
        ("E30",  "jacaranda",  None, None, 1.12, 1.26, 268.0, None, "terrain", "world_xy", (1376.50, -429.50)),
    ]
    for tid, pr, s, n, sxy, sz, yaw, ww, gm, cm, wxy in east_tall:
        add(tid, "belt2_east_se_curtain", pr, s, n, sxy, sz, yaw, ww, gm, coord_mode=cm, world_xy=wxy)

    north_trees = [
        ("N01", "island_02",     -23.8, -22.0, 2.25, 3.15,  40.0, None, "terrain"),
        ("N02", "island_01",     -23.0, -13.5, 1.85, 2.30, 155.0, None, "terrain"),
        ("N03", "island_01",     -24.0,  -4.5, 1.90, 2.35, 272.0, None, "terrain"),
        ("N04", "island_02",     -23.5,   4.5, 2.20, 2.70,  88.0, None, "terrain"),
        ("N05", "island_01",     -24.0,  14.0, 1.95, 2.40, 204.0, None, "terrain"),
        ("N06", "island_01",     -23.5,  23.5, 1.85, 2.30, 318.0, None, "terrain"),
        ("N07", "island_02",     -25.0,  31.0, 2.30, 2.85, 125.0, None, "terrain"),
        ("N08", "tree_small_02", -22.2,  -9.0, 1.55, 2.95,  62.0, None, "terrain"),
        ("N09", "jacaranda",     -35.5, -20.0, 0.98, 1.06,  15.0, None, "terrain"),
        ("N10", "jacaranda",     -37.5,  -4.0, 1.04, 1.12, 138.0, None, "terrain"),
        ("N11", "jacaranda",     -38.5,  12.5, 1.06, 1.14, 252.0, None, "terrain"),
        ("N12", "jacaranda",     -36.5,  28.5, 1.00, 1.08, 340.0, None, "terrain"),
    ]
    for tid, pr, s, n, sxy, sz, yaw, ww, gm in north_trees:
        add(tid, "belt3_north_outside", pr, s, n, sxy, sz, yaw, ww, gm)

    screens = {
        "west": [
            (11.65, -8.45, "island_02", 4.30, 4.60, 93),
            (19.55, -8.65, "island_02", 4.48, 4.75, 81),
            (30.80, -8.60, "island_02", 4.38, 4.78, 88),
            (43.15, -8.85, "island_02", 4.15, 4.45, 104),
            (12.3, -14.60, "island_01", 1.82, 2.51, 233),
            (33.9, -11.30, "island_01", 1.20, 1.85,  48),
            (44.8, -13.10, "island_01", 1.68, 2.51, 357),
            (50.9, -14.85, "island_02", 2.30, 3.67, 182),
            (54.9, -9.92,  "island_01", 1.96, 2.68, 109),
            (57.3, -15.40, "island_01", 1.82, 2.43, 280),
        ],
        "east": [
            (25.8, 15.95, "island_02", 4.88, 5.15, 269),
            (34.1, 15.85, "island_02", 4.65, 5.08, 259),
            (18.5, 22.6,  "island_01", 1.81, 2.45,  19),
            (13.3, 25.0,  "island_02", 2.38, 3.05, 340),
            (23.7, 28.3,  "island_01", 1.86, 2.54, 209),
            (28.6, 26.9,  "island_02", 2.37, 3.10, 104),
            (35.0, 29.6,  "island_01", 2.11, 2.71, 278),
            (40.7, 27.8,  "island_01", 2.13, 2.95,  63),
            (45.1, 31.2,  "island_02", 2.66, 3.40, 158),
            (52.3, 26.8,  "island_01", 2.20, 3.08, 322),
            (56.4, 22.0,  "island_01", 1.97, 2.80,  81),
        ],
        "north": [
            (-29.4, -16.6, "island_01", 2.07, 3.04,  35),
            (-30.0,  -9.7, "island_02", 2.41, 3.77, 191),
            (-28.3,  -1.2, "island_01", 2.53, 3.38, 130),
            (-32.5,   4.1, "island_02", 2.84, 4.08,  62),
            (-28.5,   9.7, "island_01", 2.09, 2.66, 335),
            (-30.6,  16.4, "island_02", 2.71, 3.97, 250),
            (-29.3,  24.1, "island_01", 2.38, 3.21, 140),
        ],
    }
    for zone, rows in screens.items():
        for index, (s, n, proto, xy, z, yaw) in enumerate(rows, 1):
            add(f"BG{zone[0].upper()}{index:02d}", "belt5_background", proto, s, n, xy, z, yaw, None, "terrain")

    rear = [
        (1416.6, -389.7, "island_01", 2.16, 3.05, 243),
        (1415.4, -402.3, "island_02", 2.64, 4.08,  26),
        (1409.6, -407.6, "island_01", 2.28, 3.30, 207),
        (1406.3, -415.3, "island_02", 2.71, 3.77, 322),
        (1404.6, -423.8, "island_01", 2.06, 2.87,  37),
        (1399.3, -425.8, "island_02", 2.68, 3.75, 117),
        (1391.6, -425.8, "island_01", 2.17, 3.29, 273),
        (1385.1, -427.6, "island_02", 2.84, 3.87, 158),
        (1377.0, -422.1, "island_01", 2.10, 2.90, 226),
    ]
    for index, (x, y, proto, xy, z, yaw) in enumerate(rear, 1):
        add(f"BGS{index:02d}", "belt5_background", proto, None, None, xy, z, yaw, None, "terrain", coord_mode="world_xy", world_xy=(x, y))
    return trees


def _get_banana_clump_centers() -> List[Tuple[str, float, float, float]]:
    return [
        ("BN01", -20.6, -15.5, 1.00),
        ("BN02", -21.2, -10.5, 1.12),
        ("BN03", -20.5,  -5.8, 0.96),
        ("BN04", -21.5,  -1.2, 1.08),
        ("BN05", -20.8,   3.5, 1.15),
        ("BN06", -21.4,   8.2, 1.05),
        ("BN07", -20.6,  13.2, 1.18),
        ("BN08", -21.6,  18.0, 1.10),
        ("BN09", -20.8,  22.8, 1.04),
        ("BN10", -22.2,  27.2, 1.12),
    ]


def _get_shrub_placements() -> List[Dict[str, Any]]:
    rng = random.Random(74422)
    shrubs: List[Dict[str, Any]] = []

    def add_s(
        sid: str,
        zone: str,
        s: Optional[float],
        n: Optional[float],
        scale_xy: float,
        scale_z: float,
        ground_mode: str = "terrain",
        coord_mode: str = "road_sn",
        world_xy: Optional[Tuple[float, float]] = None,
    ) -> None:
        shrubs.append(
            {
                "id": sid,
                "zone": zone,
                "variant": rng.randrange(len(SHRUB_VARIANTS)),
                "coord_mode": coord_mode,
                "s": s,
                "n": n,
                "world_xy": world_xy,
                "sxy": scale_xy,
                "sz": scale_z,
                "yaw_deg": rng.uniform(0.0, 360.0),
                "ground_mode": ground_mode,
            }
        )

    east_slope_spots = [
        (2.4, 14.2, 0.95), (4.2, 13.4, 0.82), (5.5, 15.6, 1.15), (7.6, 13.8, 0.92),
        (8.8, 16.4, 1.25), (10.6, 14.5, 0.98), (11.8, 12.9, 0.53), (12.4, 17.4, 1.05),
        (10.2, 17.6, 0.95), (14.5, 12.4, 0.40), (15.8, 17.2, 1.15), (16.4, 16.3, 0.76),
        (17.6, 16.8, 1.10), (18.2, 15.8, 0.78), (19.4, 16.8, 1.15), (20.4, 15.4, 0.90),
        (6.8, 16.9, 1.18), (11.2, 15.6, 1.02),
    ]
    for idx, (s, n, sc) in enumerate(east_slope_spots, 1):
        add_s(f"SH_ES{idx:02d}", "east_slope_understory", s, n, sc, sc * rng.uniform(0.80, 1.15), "terrain")

    for idx, s in enumerate([26.0, 29.0, 32.0, 35.0, 38.0, 40.5, 43.2, 46.0, 48.8, 51.4, 53.6, 27.5], 1):
        n = rng.uniform(13.2, 16.2) if s < 36.0 else rng.uniform(13.2, 15.4)
        sc = rng.uniform(0.68, 1.05)
        add_s(f"SH_E{idx:02d}", "east_barrier_verge", s, n, sc, sc * rng.uniform(0.80, 1.12), "terrain")

    west_front_s = [
        3.0, 5.6, 8.2, 10.8, 13.2, 15.6, 18.0, 20.6, 23.2, 25.8, 28.4, 31.0,
        33.6, 36.2, 38.8, 41.4, 44.0, 46.6, 49.2, 51.8, 54.4, 57.0, 59.5, 61.8,
    ]
    for idx, s in enumerate(west_front_s, 1):
        n = rng.uniform(-7.02, -6.51)
        sc = rng.uniform(0.85, 1.32)
        add_s(f"SH_WF{idx:02d}", "west_fence_front_shrub", s, n, sc, sc * rng.uniform(0.85, 1.25), "terrain")

    west_back_s = [
        4.5, 7.8, 11.2, 14.5, 18.2, 21.8, 25.4, 29.0, 32.6, 36.2,
        39.8, 43.4, 47.0, 50.6, 54.2, 57.8, 60.8, 27.2,
    ]
    for idx, s in enumerate(west_back_s, 1):
        n = rng.uniform(-11.6, -7.85)
        sc = rng.uniform(1.08, 1.65)
        add_s(f"SH_WB{idx:02d}", "west_fence_back_shrub", s, n, sc, sc * rng.uniform(0.90, 1.35), "terrain")

    se_world_xy = [
        (1408.20, -378.50), (1408.60, -383.20), (1412.20, -388.40),
        (1414.20, -395.50), (1395.20, -424.00), (1384.50, -425.20),
        (1374.50, -412.00),
    ]
    for idx, wxy in enumerate(se_world_xy, 1):
        sc = rng.uniform(0.80, 1.22)
        add_s(
            f"SH_SE{idx:02d}", "se_blue_wall_foot", None, None,
            sc, sc * rng.uniform(0.82, 1.18), "terrain",
            coord_mode="world_xy", world_xy=wxy,
        )

    for idx, (s, n) in enumerate([(-19.8, -12.0), (-19.8, -2.5), (-19.8, 7.5), (-19.8, 17.5)], 1):
        sc = rng.uniform(0.78, 1.12)
        add_s(f"SH_N{idx:02d}", "north_wall_foot", s, n, sc, sc * rng.uniform(0.82, 1.15), "terrain")

    def screen(tag: str, start: float, end: float, fixed: float, step: float, spread: float, height: float, across: bool = False) -> None:
        i = 0
        u = start
        while u < end:
            i += 1
            lateral = fixed + rng.uniform(-0.40, 0.40)
            s, n = (lateral, u) if across else (u, lateral)
            add_s(
                f"BG_{tag}{i:02d}", "background_" + tag, s, n,
                spread * rng.uniform(0.88, 1.13), height * rng.uniform(0.84, 1.17),
            )
            u += step * rng.uniform(0.81, 1.16)

    screen("WF",  7.8, 59.9, -7.95, 1.56, 1.71, 2.03)
    screen("WM",  7.2, 59.7, -10.7, 1.89, 2.12, 3.20)
    screen("WS", 43.5, 58.6, -14.1, 2.05, 2.38, 3.78)
    screen("NF", -17., 27., -23.4, 1.95, 2.02, 3.91, across=True)
    screen("NB", -20., 32., -27.3, 2.26, 2.55, 5.48, across=True)
    screen("EN",  6.8, 21.0, 20.0, 1.68, 1.92, 3.30)
    screen("EF",  8.5, 58.5, 26.0, 2.07, 2.34, 4.81)
    screen("EB", 15.5, 59.0, 31.7, 2.34, 2.69, 5.61)
    screen("ES", 43.7, 58.5, 17.7, 1.72, 1.89, 3.92)

    for i, x in enumerate(range(1374, 1422, 2)):
        add_s(
            f"BG_SR{i:02d}", "background_SR", None, None, rng.uniform(2.35, 3.01),
            rng.uniform(5.2, 7.8), coord_mode="world_xy",
            world_xy=(x + rng.uniform(-0.34, 0.34), rng.uniform(-431.0, -427.0)),
        )
    return shrubs


def _get_ph_understory_and_pots() -> Tuple[
    List[Dict[str, Any]],
    List[Dict[str, Any]],
    List[Tuple[float, float, float, float, int]],
]:
    rng = random.Random(8502)
    ph_plants: List[Dict[str, Any]] = []
    dracaena_pots: List[Dict[str, Any]] = []
    nursery_pots: List[Tuple[float, float, float, float, int]] = []

    dracaena_spots = [
        (11.83, 14.55, 0.60), (12.13, 15.33, 0.67), (12.46, 16.07, 0.56),
        (13.07, 15.65, 0.64), (13.18, 16.42, 0.71), (14.20, 15.31, 0.57),
    ]
    for idx, (s, n, sc) in enumerate(dracaena_spots, 1):
        dracaena_pots.append({
            "id": f"POT_DR{idx:02d}",
            "s": s, "n": n,
            "sxy": sc, "sz": sc * rng.uniform(0.92, 1.08),
            "yaw_deg": rng.uniform(0.0, 360.0),
        })

    nursery_specs = [
        (12.37, 13.94, 0.22, 0.32, 0, "fern_b", 0.88),
        (12.91, 14.32, 0.25, 0.36, 0, "ph_shrub_2b", 0.55),
        (13.14, 14.97, 0.19, 0.27, 1, "fern_c", 0.88),
        (13.58, 15.51, 0.24, 0.34, 0, "fern_b", 1.02),
        (14.01, 14.54, 0.22, 0.32, 0, "ph_shrub_3a", 1.36),
        (14.46, 14.23, 0.19, 0.28, 1, "ph_shrub_3b", 1.14),
        (14.70, 14.86, 0.26, 0.37, 0, "fern_c", 1.02),
        (15.25, 14.43, 0.24, 0.33, 0, "fern_b", 0.95),
    ]
    for idx, (s, n, rad, ph, style, plant_key, psc) in enumerate(nursery_specs, 1):
        nursery_pots.append((s, n, rad, ph, style))
        ph_plants.append({
            "id": f"POT_PL{idx:02d}",
            "key": plant_key,
            "coord_mode": "road_sn",
            "s": s, "n": n,
            "z_offset": ph * 0.85 - POT_SINK_M,
            "sxy": psc, "sz": psc * rng.uniform(0.90, 1.15),
            "yaw_deg": rng.uniform(0.0, 360.0),
            "ground_mode": "terrain",
        })

    east_fern_spots = [
        (3.5, 12.9), (5.2, 13.8), (7.0, 12.8), (8.4, 14.4), (9.8, 12.7),
        (11.4, 13.6), (12.8, 12.7), (14.2, 17.1), (15.6, 12.5), (17.2, 15.6),
        (18.5, 15.1), (19.8, 14.8), (13.2, 17.5), (16.6, 15.5),
    ]
    for idx, (s, n) in enumerate(east_fern_spots, 1):
        pk = rng.choice(["fern_b", "fern_c", "ph_shrub_2b", "ph_shrub_3a"])
        sc = rng.uniform(1.15, 1.65) if pk.startswith("fern") else rng.uniform(0.75, 1.25)
        ph_plants.append({
            "id": f"PH_ES{idx:02d}",
            "key": pk,
            "coord_mode": "road_sn",
            "s": s, "n": n,
            "z_offset": -0.025,
            "sxy": sc, "sz": sc * rng.uniform(0.85, 1.18),
            "yaw_deg": rng.uniform(0.0, 360.0),
            "ground_mode": "terrain",
        })

    for idx, s in enumerate(
        [4.0, 7.2, 10.2, 13.0, 16.0, 19.4, 22.8, 26.4, 30.0, 33.4, 36.8, 40.2, 43.8, 47.4, 51.0, 54.6, 58.2, 61.2],
        1,
    ):
        pk = rng.choice(["ph_shrub_2a", "ph_shrub_2b", "fern_b", "fern_c"])
        n = rng.uniform(-6.88, -6.45)
        sc = rng.uniform(1.25, 1.80) if pk.startswith("fern") else rng.uniform(0.95, 1.45)
        ph_plants.append({
            "id": f"PH_WF{idx:02d}",
            "key": pk,
            "coord_mode": "road_sn",
            "s": s, "n": n,
            "z_offset": 0.03,
            "sxy": sc, "sz": sc * rng.uniform(0.88, 1.22),
            "yaw_deg": rng.uniform(0.0, 360.0),
            "ground_mode": "terrain",
        })

    pit_weeds = [
        (34.32, -3.14, "road_sn",     "ph_shrub_3b", 0.58),
        (34.68, -2.68, "road_sn",     "fern_d",      0.52),
        (40.78, -3.10, "road_sn",     "fern_d",      0.56),
        (47.25, -2.66, "road_sn",     "ph_shrub_3a", 0.50),
        (47.72, -3.12, "road_sn",     "fern_d",      0.48),
        (53.78, -3.22, "road_sn",     "ph_shrub_3b", 0.55),
        (63.38, -2.88, "west_fillet", "fern_d",      0.52),
    ]
    for idx, (s, n, cm, pk, sc) in enumerate(pit_weeds, 1):
        ph_plants.append({
            "id": f"PH_PIT{idx:02d}",
            "key": pk,
            "coord_mode": cm,
            "s": s, "n": n,
            "z_offset": -0.012,
            "sxy": sc, "sz": sc * rng.uniform(0.85, 1.10),
            "yaw_deg": rng.uniform(0.0, 360.0),
            "ground_mode": "west_curb",
        })

    for i, (ps, pn) in enumerate(PIT_CENTERS):
        for j in range(5 if i == 0 else 3):
            a = (j + rng.random() * 0.44) * math.tau / (5 if i == 0 else 3)
            radius = rng.uniform(0.18, 0.29)
            ph_plants.append({
                "id": f"PH_ROOT{i}_{j}",
                "key": rng.choice(["fern_d", "ph_shrub_3b"]),
                "coord_mode": "west_fillet",
                "s": ps + radius * math.cos(a),
                "n": pn + radius * math.sin(a),
                "ground_mode": "west_curb",
                "z_offset": -0.012,
                "sxy": rng.uniform(0.28, 0.49),
                "sz": rng.uniform(0.32, 0.58),
                "yaw_deg": rng.uniform(0, 360),
            })

    for i in range(79):
        s, n = rng.uniform(10.1, 21.0), rng.uniform(12.05, 16.8)
        if 11.55 < s < 15.9 and 13.5 < n < 16.8:
            continue
        key = rng.choice(["fern_b", "fern_c", "fern_d", "ph_shrub_3a", "ph_shrub_3b"])
        ph_plants.append({
            "id": f"PH_HUMUS{i:02d}",
            "key": key,
            "s": s,
            "n": n,
            "ground_mode": "terrain",
            "z_offset": -0.018,
            "sxy": rng.uniform(0.44, 0.92),
            "sz": rng.uniform(0.33, 0.65),
            "yaw_deg": rng.uniform(0, 360),
        })
    return ph_plants, dracaena_pots, nursery_pots


# ---------------------------------------------------------------------------
# 实例化与统一公开入口 build_foliage(...)
# ---------------------------------------------------------------------------
def _create_linked_instance(
    name: str,
    mesh: bpy.types.Mesh,
    col: bpy.types.Collection,
    location: Tuple[float, float, float],
    scale: Tuple[float, float, float],
    rot_euler: Tuple[float, float, float],
    mat_overrides: Optional[Dict[int, bpy.types.Material]] = None,
) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.scale = scale
    obj.rotation_euler = Euler(rot_euler, "XYZ")
    col.objects.link(obj)
    if mat_overrides:
        for slot_idx, mat in mat_overrides.items():
            if slot_idx < len(obj.material_slots):
                obj.material_slots[slot_idx].link = "OBJECT"
                obj.material_slots[slot_idx].material = mat
    return obj


def build_foliage(
    layout_path: str | Path | None = None,
    tex_dir: str | Path | None = None,
    r74_blend: str | Path | bool | None = None,
    collection_name: str | None = None,
    parent_collection: Optional[bpy.types.Collection] = None,
    allow_fallback: bool = True,
) -> Dict[str, Any]:
    """
    构建泰山北大门全部植被与生态过渡带（支持双模式自动切换）。

    参数：
        layout_path: 布局 JSON 路径，默认 `config.LAYOUT_PATH`。
        tex_dir: 预留贴图缓存目录参数（本模块 R74.4 贴图均已打包，降级模式为纯程序化 PBR）。
        r74_blend: R74.4 底本路径；为 `None` 时调用 `config.find_r74_blend()` 自动探测；
                   传 `False` 或空字符串 `""` 强制启用独立程序化降级模式。
        collection_name: 目标根集合名，默认 `config.FOLIAGE_COLLECTION_NAME`。
        parent_collection: 父集合，默认挂到当前场景根集合。
        allow_fallback: 找不到 R74.4 底本且内存无原型时是否启用程序化降级。
    """
    _ = tex_dir
    resolved_layout_path = Path(layout_path) if layout_path is not None else Path(C.LAYOUT_PATH)
    layout = json.loads(resolved_layout_path.read_text(encoding="utf-8"))

    target_parent = parent_collection if parent_collection is not None else bpy.context.scene.collection
    root_col_name = collection_name if collection_name else C.FOLIAGE_COLLECTION_NAME
    root_col = _ensure_subcollection(target_parent, root_col_name)
    existing_materials = set(bpy.data.materials)

    resolved_r74, force_fallback = _resolve_r74_source(r74_blend)
    in_memory_r74 = (not force_fallback) and _has_all_r74_prototypes_in_memory()
    use_r74 = (not force_fallback) and (in_memory_r74 or resolved_r74 is not None)

    if use_r74:
        mode = "r74_linked"
        (
            proto_meshes,
            shrub_pairs,
            fern_meshes,
            ph_shrub_meshes,
            dracaena_mesh,
            ref_ww_mat,
        ) = _append_r74_prototypes(resolved_r74)
        source_label: Optional[str] = str(resolved_r74) if resolved_r74 is not None else "in_memory"
    elif allow_fallback:
        mode = "procedural_fallback"
        (
            proto_meshes,
            shrub_pairs,
            fern_meshes,
            ph_shrub_meshes,
            dracaena_mesh,
            ref_ww_mat,
        ) = _build_procedural_fallback_prototypes()
        source_label = None
    else:
        raise FileNotFoundError(
            "未找到 Wushan-R74.4.blend 且当前场景缺少植被原型，且 allow_fallback=False。"
        )

    ce = NorthGateCoordElevation(layout)

    all_reused_meshes: List[bpy.types.Mesh] = list(proto_meshes.values())
    for lm, sm in shrub_pairs:
        all_reused_meshes.append(lm)
        all_reused_meshes.append(sm)
    all_reused_meshes.extend(fern_meshes.values())
    all_reused_meshes.extend(ph_shrub_meshes.values())
    if dracaena_mesh is not None:
        all_reused_meshes.append(dracaena_mesh)

    mat_audit = _audit_and_sanitize_foliage_materials(
        all_reused_meshes, set(bpy.data.materials) - existing_materials
    )
    ww_full_cache, ww_faint_cache = _build_whitewash_mat_cache(proto_meshes)
    canopy = _canopy_overrides(all_reused_meshes)
    ring_slots: Dict[int, bpy.types.Material] = {
        i: _make_whitewashed_bark_material(proto_meshes["tree_small_02"].materials[i], mode="ring")
        for i in PROTO_MESH_SPECS["tree_small_02"]["trunk_slots"]
        if i < len(proto_meshes["tree_small_02"].materials) and proto_meshes["tree_small_02"].materials[i] is not None
    }

    col_west = _ensure_subcollection(root_col, "NG_Foliage_Belt1_WestStreet")
    col_east = _ensure_subcollection(root_col, "NG_Foliage_Belt2_EastSEForest")
    col_north = _ensure_subcollection(root_col, "NG_Foliage_Belt3_NorthBananaForest")
    col_under = _ensure_subcollection(root_col, "NG_Foliage_Belt4_UnderstoryLeafEarth")
    belt_col_map = {
        "belt1_west_street": col_west,
        "belt2_east_se_curtain": col_east,
        "belt3_north_outside": col_north,
        "belt5_background": _ensure_subcollection(root_col, "NG_Foliage_Belt5_Background"),
    }

    created_trees: List[Dict[str, Any]] = []
    whitewashed_count = 0

    mat_earth_dark = _get_or_create_leaf_earth_material("NG_Mat_FallenLeaf_Earth", grass_ratio=0.45)
    mat_east = _get_or_create_leaf_earth_material("NG_Mat_EastSlope_GrassLeaf", grass_ratio=0.69)
    ce.east_bed = _build_leaf_earth_strip(
        "NG_EarthMulch_EastSlopeGrass", col_under, ce, (-0.25, 23.5), (11.72, 19.2),
        114, 36, mat_east, seed=108, wavy_n1_mode="fixed", lift_m=0.065, grade=ce.east_grade,
    )
    ce.pit_bed = _build_root_mounds(col_under, ce, mat_earth_dark)
    bpy.context.view_layer.update()

    for spec in _get_tree_placements():
        cm = spec.get("coord_mode", "road_sn")
        x, y = ce.resolve_xy(cm, spec.get("s"), spec.get("n"), spec.get("world_xy"))
        if spec.get("s") is not None and spec.get("n") is not None:
            s, n = float(spec["s"]), float(spec["n"])
        else:
            s, n = ce.xy_to_sn(x, y)
        gz = ce.ground_z_for_foliage(s, n, mode=spec["ground_mode"], world_xy=(x, y))
        wz = gz - ROOT_SINK_M

        proto_key = spec["proto"]
        mesh = proto_meshes[proto_key]
        ww_mode = spec["whitewash"]
        overrides = dict(canopy[mesh.name])
        if ww_mode:
            bark = {
                "full": ww_full_cache[proto_key],
                "faint": ww_faint_cache[proto_key],
                "ring": ring_slots,
            }[ww_mode]
            overrides.update(bark)
            whitewashed_count += 1

        obj_name = f"NG_Tree_{spec['id']}_{proto_key}"
        obj = _create_linked_instance(
            name=obj_name,
            mesh=mesh,
            col=belt_col_map[spec["belt"]],
            location=(x, y, wz),
            scale=(spec["sxy"], spec["sxy"], spec["sz"]),
            rot_euler=(
                math.radians(spec["tilt_deg"][0]),
                math.radians(spec["tilt_deg"][1]),
                math.radians(spec["yaw_deg"]),
            ),
            mat_overrides=overrides,
        )
        if spec["id"].startswith("ES"):
            obj["ng_bed_lift"] = ce.east_z(s, n) - gz
        created_trees.append(
            {
                "obj": obj,
                "name": obj_name,
                "belt": spec["belt"],
                "proto": proto_key,
                "photo_bark": bool(use_r74 and PROTO_MESH_SPECS[proto_key].get("photo_bark", False)),
                "coord_mode": cm,
                "s": s,
                "n": n,
                "world_xy": (x, y),
                "ground_z": gz,
                "root_z": wz,
                "whitewash": bool(ww_mode),
                "whitewash_mode": ww_mode,
            }
        )

    rng_bn = random.Random(9085)
    banana_mesh = proto_meshes["banana_leaf"]
    banana_instances: List[bpy.types.Object] = []
    for cid, cs_pos, cn_pos, bscale in _get_banana_clump_centers():
        for sub_i in range(3):
            ang = sub_i * (math.tau / 3.0) + rng_bn.uniform(-0.35, 0.35)
            rad = 0.0 if sub_i == 0 else rng_bn.uniform(0.55, 1.05)
            s = cs_pos + math.cos(ang) * rad
            n = cn_pos + math.sin(ang) * rad
            x, y = ce.sn_to_xy(s, n)
            gz = ce.terrain_z(s, n)
            wz = gz - BANANA_SINK_M
            sxy = bscale * rng_bn.uniform(2.85, 3.85)
            sz = bscale * rng_bn.uniform(5.80, 7.80)
            bobj = _create_linked_instance(
                name=f"NG_Banana_{cid}_{sub_i}",
                mesh=banana_mesh,
                col=col_north,
                location=(x, y, wz),
                scale=(sxy, sxy, sz),
                rot_euler=(rng_bn.uniform(-0.08, 0.08), rng_bn.uniform(-0.08, 0.08), rng_bn.uniform(0.0, math.tau)),
            )
            banana_instances.append(bobj)

    shrub_objs: List[bpy.types.Object] = []
    shrub_specs = _get_shrub_placements()
    for sh in shrub_specs:
        leaf_m, stem_m = shrub_pairs[sh["variant"]]
        cm = sh.get("coord_mode", "road_sn")
        x, y = ce.resolve_xy(cm, sh.get("s"), sh.get("n"), sh.get("world_xy"))
        if sh.get("s") is not None and sh.get("n") is not None:
            s, n = float(sh["s"]), float(sh["n"])
        else:
            s, n = ce.xy_to_sn(x, y)
        gz = ce.ground_z_for_foliage(s, n, mode=sh["ground_mode"], world_xy=(x, y))
        if sh["zone"] == "east_slope_understory":
            gz = ce.east_z(s, n)
        wz = gz - SHRUB_SINK_M
        loc = (x, y, wz)
        sc = (sh["sxy"], sh["sxy"], sh["sz"])
        rot = (0.0, 0.0, math.radians(sh["yaw_deg"]))
        o_leaf = _create_linked_instance(f"NG_Shrub_{sh['id']}_Leaf", leaf_m, col_under, loc, sc, rot, canopy[leaf_m.name])
        o_stem = _create_linked_instance(f"NG_Shrub_{sh['id']}_Stem", stem_m, col_under, loc, sc, rot)
        shrub_objs.extend([o_leaf, o_stem])

    ph_plant_map: Dict[str, bpy.types.Mesh] = {}
    ph_plant_map.update(fern_meshes)
    ph_plant_map.update(ph_shrub_meshes)
    ph_plant_specs, dracaena_spots, nursery_pot_spots = _get_ph_understory_and_pots()

    ph_understory_objs: List[bpy.types.Object] = []
    for sp in ph_plant_specs:
        pmesh = ph_plant_map.get(sp["key"])
        if pmesh is None:
            continue
        cm = sp.get("coord_mode", "road_sn")
        x, y = ce.resolve_xy(cm, sp.get("s"), sp.get("n"), sp.get("world_xy"))
        s, n = float(sp["s"]), float(sp["n"])
        gz = ce.ground_z_for_foliage(s, n, mode=sp["ground_mode"], world_xy=(x, y))
        if sp["ground_mode"] == "west_curb":
            gz = ce.bed_z(ce.pit_bed, x, y, gz - 0.039)
        elif 0 < s < 23.5 and 11.72 < n < 19.2:
            gz = ce.east_z(s, n)
        wz = gz + float(sp.get("z_offset", -FERN_SINK_M))
        o = _create_linked_instance(
            f"NG_Under_{sp['id']}_{sp['key']}",
            pmesh,
            col_under,
            (x, y, wz),
            (sp["sxy"], sp["sxy"], sp["sz"]),
            (0.0, 0.0, math.radians(sp["yaw_deg"])),
            mat_overrides=canopy[pmesh.name],
        )
        ph_understory_objs.append(o)

    potted_objs: List[bpy.types.Object] = []
    if dracaena_mesh is not None:
        for dp in dracaena_spots:
            x, y = ce.sn_to_xy(dp["s"], dp["n"])
            gz = ce.east_z(dp["s"], dp["n"]) - POT_SINK_M
            o = _create_linked_instance(
                f"NG_Pot_{dp['id']}",
                dracaena_mesh,
                col_under,
                (x, y, gz),
                (dp["sxy"], dp["sxy"], dp["sz"]),
                (0.0, 0.0, math.radians(dp["yaw_deg"])),
            )
            potted_objs.append(o)

    mat_pot_terra = _get_or_create_pot_material("NG_Mat_Pot_Terracotta", "#7A4834", "#985C42", roughness=0.82)
    mat_pot_dark = _get_or_create_pot_material("NG_Mat_Pot_DarkResin", "#2E2B28", "#433D38", roughness=0.68)
    mat_pot_soil = _get_or_create_pot_material("NG_Mat_Pot_WetSoil", "#282018", "#3B2F22", roughness=0.95)
    nursery_pots_obj = _build_east_slope_nursery_pots(
        "NG_EastSlope_NurseryPots", col_under, ce, nursery_pot_spots,
        mat_pot_terra, mat_pot_dark, mat_pot_soil,
    )
    potted_objs.append(nursery_pots_obj)

    mat_dry_leaf = _get_or_create_dry_leaf_material()

    def _on_south_bend_road(x: float, y: float) -> bool:
        if x > 1397.5 or y > -380.0:
            return False
        dx = x - 1391.83
        dy = y - (-382.85)
        along = dx * (-0.917) + dy * (-0.399)
        perp = abs(dx * 0.399 + dy * (-0.917))
        return (-4.0 <= along <= 42.0) and (perp <= 6.2)

    west_verge_obj = _build_leaf_earth_strip(
        "NG_EarthMulch_WestFenceVerge", col_under, ce,
        s_range=(-4.0, 64.0), n_range=(-14.1, -5.02), ns_steps=46, nn_steps=10,
        mat=mat_earth_dark, seed=202,
        wavy_n0_mode="free", wavy_n1_mode="inward_neg", lift_m=0.070,
    )
    earth_strips = [
        ce.east_bed,
        ce.pit_bed,
        _build_leaf_earth_strip(
            "NG_EarthMulch_EastVerge", col_under, ce,
            s_range=(22.0, 58.0), n_range=(11.72, 28.5), ns_steps=30, nn_steps=12,
            mat=mat_earth_dark, seed=101,
            wavy_n0_mode="inward_pos", wavy_n1_mode="free", lift_m=0.055,
        ),
        west_verge_obj,
        _build_leaf_earth_strip_xy(
            "NG_EarthMulch_SEWallVerge", col_under, ce,
            x_range=(1372.0, 1426.0), y_range=(-434.0, -378.0), nx_steps=24, ny_steps=22,
            mat=mat_earth_dark, seed=303,
            exclude_fn=_on_south_bend_road,
        ),
        _build_leaf_earth_strip(
            "NG_EarthMulch_NorthOutside", col_under, ce,
            s_range=(-40.0, -18.7), n_range=(-25.0, 32.0), ns_steps=14, nn_steps=26,
            mat=mat_earth_dark, seed=404,
            wavy_n0_mode="free", wavy_n1_mode="free", lift_m=0.055,
        ),
    ]
    bpy.context.view_layer.update()
    dry_leaves_obj = _build_scattered_dry_leaves(
        "NG_Scattered_DryLeaves", col_under, ce, mat_dry_leaf, west_verge_obj=west_verge_obj
    )

    belt_counts: Dict[str, int] = {}
    for t in created_trees:
        belt_counts[t["belt"]] = belt_counts.get(t["belt"], 0) + 1

    proto_manifest: Dict[str, Any] = {
        k: {
            "mesh_name": m.name,
            "users": m.users,
            "verts": len(m.vertices),
            "polys": len(m.polygons),
        }
        for k, m in proto_meshes.items()
    }
    proto_manifest["xipo_shrub_variants"] = {
        "pair_count": len(shrub_pairs),
        "meshes": [f"{lm.name} + {sm.name}" for lm, sm in shrub_pairs],
    }
    proto_manifest["ph_ferns_and_shrubs"] = {
        "count": len(ph_plant_map),
        "meshes": [m.name for m in ph_plant_map.values()],
    }
    if dracaena_mesh is not None:
        proto_manifest["potted_dracaena"] = {
            "mesh_name": dracaena_mesh.name,
            "users": dracaena_mesh.users,
        }

    ww_override_names = sorted(
        {m.name for slot_map in ww_full_cache.values() for m in slot_map.values()}
        | {m.name for slot_map in ww_faint_cache.values() for m in slot_map.values()}
        | {m.name for m in ring_slots.values()}
    )

    total_objects = (
        len(created_trees)
        + len(banana_instances)
        + len(shrub_objs)
        + len(ph_understory_objs)
        + len(potted_objs)
        + len(earth_strips)
        + 1
    )

    return {
        "module": "foliage",
        "mode": mode,
        "collection_name": root_col.name,
        "source_blend": source_label,
        "prototype_mesh_count": (
            len(proto_meshes)
            + len(shrub_pairs) * 2
            + len(ph_plant_map)
            + (1 if dracaena_mesh is not None else 0)
        ),
        "tree_prototype_count": len(proto_meshes),
        "shrub_variant_count": len(shrub_pairs),
        "reference_whitewash_material_loaded": ref_ww_mat is not None,
        "whitewash_override_materials": ww_override_names,
        "counts": {
            "trees_total": len(created_trees),
            "background_trees": belt_counts.get("belt5_background", 0),
            "background_shrubs": sum(sh["zone"].startswith("background_") for sh in shrub_specs),
            "blue_wall_trees": sum(t["name"].startswith("NG_Tree_SEF") for t in created_trees),
            "trees_by_belt": belt_counts,
            "whitewashed_trees": whitewashed_count,
            "photo_bark_trees": sum(1 for t in created_trees if t["photo_bark"]),
            "banana_clusters": len(_get_banana_clump_centers()),
            "banana_instances": len(banana_instances),
            "shrub_clumps": len(shrub_specs),
            "shrub_objects": len(shrub_objs),
            "ph_understory_objects": len(ph_understory_objs),
            "potted_objects": len(potted_objs),
            "plant_pots": len(dracaena_spots) + len(nursery_pot_spots),
            "earth_mulch_strips": len(earth_strips),
            "scattered_dry_leaves_objs": 1,
            "dry_leaves": dry_leaves_obj["leaves"],
            "leaves_by_zone": dict(dry_leaves_obj["distribution"]),
            "dry_leaves_polys": len(dry_leaves_obj.data.polygons),
            "total_objects": total_objects,
        },
        "material_audit": mat_audit,
        "prototypes": proto_manifest,
        "trees_meta": [
            {k: v for k, v in t.items() if k != "obj"} for t in created_trees
        ],
    }
