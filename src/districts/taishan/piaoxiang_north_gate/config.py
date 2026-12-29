# SPDX-License-Identifier: GPL-3.0-only
"""泰山北大门的装配范围、道路剖面和展示机位。五山世界坐标以米计。"""
from __future__ import annotations

from bisect import bisect_right
from functools import cache
import json
from math import hypot
import os
from pathlib import Path
import tempfile

PACKAGE_DIR = Path(__file__).resolve().parent
LAYOUT_PATH = PACKAGE_DIR / "layout.json"
OWNER_TAG = "taishan.piaoxiang_north_gate"
COLLECTION_NAME = "TS_NG · 泰山北大门管控口"
EAST_GATE_COLLECTION_NAME = "NG_2A_EastGate"
WEST_CANOPY_COLLECTION_NAME = "NG_2B_WestCanopy"
SOUTH_LANE_COLLECTION_NAME = "NG_2C_SouthLane"
FOLIAGE_COLLECTION_NAME = "NG_3_Foliage"
CAMERA_COLLECTION_NAME = "NG_Cameras"

CORRIDOR_S_RANGE = (-18.5, 85.0)
BLUE_WALL_MIN_S = 53.0
LAMP_OBJ_NAME = "行道路灯"
LAMP_MASK_S_RANGE = (-8.0, 68.0)
LAMP_MASK_N_RANGE = (-5.0, 12.5)


def is_gate_root(col) -> bool:
    """旧工程只有根集合留有署名，不能按展示名认领同名集合。"""
    return (col.library is None and col.get("owner_tag") == OWNER_TAG
            and not col.get("ng_child") and col.name != CAMERA_COLLECTION_NAME)


@cache
def load_layout() -> dict:
    """各模块共用同一份布局，调用方请勿原地修改。"""
    return json.loads(LAYOUT_PATH.read_text(encoding="utf-8"))


CANDIDATE_PLACEHOLDER_OBJS: tuple[str, ...] = tuple(
    obj["name"] for obj in load_layout()["context_hide_objects"]
)
PROTECTED_OBJS: tuple[str, ...] = tuple(
    obj["name"] for obj in load_layout()["must_keep_objects"]
)


def find_r74_blend(explicit: str | Path | None = None) -> Path | None:
    bundled = PACKAGE_DIR.parents[3] / "Wushan-kit" / "Wushan" / "Wushan-R74.4.blend"
    for candidate in (explicit, os.getenv("WUSHAN_R74_BLEND"), bundled):
        if not candidate:
            continue
        try:
            path = Path(candidate).expanduser()
            if path.is_file():
                return path.resolve()
        except (OSError, RuntimeError, ValueError):
            continue
    return None


def default_texture_cache_dir(out_dir: str | Path | None = None) -> Path:
    base = Path(out_dir) if out_dir is not None else Path(tempfile.gettempdir()) / OWNER_TAG
    return base / "_textures_cache"


def load_texture(path: Path, colorspace: str):
    """同一路径也可被底本以另一色彩空间使用，避免改写已借用的图像。"""
    import bpy

    image = bpy.data.images.load(str(path.resolve()), check_existing=True)
    if image.colorspace_settings.name != colorspace:
        if image.users or image.library:
            image = bpy.data.images.load(str(path.resolve()), check_existing=False)
        image.colorspace_settings.name = colorspace
    return image


def _plaza_z(row: dict) -> float:
    # 与南延段共用铺面基准，取车道范围内最高采样点上方 5 cm。
    heights = [v["z"] for n, v in row["lateral"].items() if -3.5 <= float(n) <= 12.5]
    return max(row["center_z"], *heights) + 0.05


_PROFILE = sorted(load_layout()["profile_samples"], key=lambda row: row["s"])
_STATIONS = tuple(row["s"] for row in _PROFILE)
_FRAMES = tuple(
    (r["x"], r["y"], r["tx"], r["ty"], r["nx"], r["ny"], _plaza_z(r)) for r in _PROFILE
)


def road_frame(s: float) -> tuple[float, ...]:
    """返回中线 x、y，切向 tx、ty，单位法向 nx、ny 与铺面高程 z。"""
    i = max(0, min(bisect_right(_STATIONS, s) - 1, len(_STATIONS) - 2))
    t = (s - _STATIONS[i]) / (_STATIONS[i + 1] - _STATIONS[i])
    x, y, tx, ty, nx, ny, z = (a + (b - a) * t for a, b in zip(_FRAMES[i], _FRAMES[i + 1]))
    if s > _STATIONS[-1]:
        # 68 m 后沿末切向延伸，纵坡仍按末两点外推。
        x, y, tx, ty, nx, ny, _ = _FRAMES[-1]
        ds = s - _STATIONS[-1]
        x, y = x + ds * tx, y + ds * ty
    length = hypot(nx, ny)
    return x, y, tx, ty, nx / length, ny / length, z


def road_z(s: float) -> float:
    return road_frame(s)[-1]


def sn_to_xy(s: float, n: float) -> tuple[float, float]:
    x, y, _, _, nx, ny, _ = road_frame(s)
    return x + n * nx, y + n * ny


def xy_to_sn(x: float, y: float) -> tuple[float, float]:
    """反查走廊内桩号和横向偏距。急弯处多解时取离中线最近的一支。"""
    def along(s):
        cx, cy, _, _, nx, ny, _ = road_frame(s)
        return (x - cx) * ny - (y - cy) * nx

    start, end = CORRIDOR_S_RANGE
    stations = (start, *_STATIONS, end)
    candidates = [start, end]
    for lo, hi in zip(stations, stations[1:]):
        left, right = along(lo), along(hi)
        if left * right > 0:
            continue
        for _ in range(32):
            mid = (lo + hi) / 2
            if left * along(mid) > 0:
                lo = mid
            else:
                hi = mid
        candidates.append((lo + hi) / 2)
    s = min(candidates, key=lambda v: hypot(x - road_frame(v)[0], y - road_frame(v)[1]))
    cx, cy, _, _, nx, ny, _ = road_frame(s)
    return s, (x - cx) * nx + (y - cy) * ny


DAYLIGHT_CAMERA_OVERRIDES = {
    "daylight_02_checkpoint_closeup": {
        "location_sn_dz": [8.0, -0.4, 2.05],
        "target_sn_dz": [21.5, -1.2, 1.45],
        "focal_mm": 28.0,
        "sensor_width_mm": 36.0,
    },
}
DAYLIGHT_EXPOSURE_OVERRIDES = {
    "daylight_01_north_entry_overview": 0.35,
    "daylight_02_checkpoint_closeup": 0.30,
    "daylight_03_south_corner_looking_north": 0.68,
}


def _camera_point(s: float, n: float, dz: float) -> tuple[float, float, float]:
    return *sn_to_xy(s, n), road_z(s) + dz


def _camera(spec: dict) -> tuple:
    override = DAYLIGHT_CAMERA_OVERRIDES.get(spec["name"])
    if override is None:
        return tuple(spec["location"]), tuple(spec["look_at"]), spec["focal_mm"]
    return (
        _camera_point(*override["location_sn_dz"]),
        _camera_point(*override["target_sn_dz"]),
        override["focal_mm"],
    )


CAMERAS = {spec["name"]: _camera(spec) for spec in load_layout()["cameras_daylight_3"]}
