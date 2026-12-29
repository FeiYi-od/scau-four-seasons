# SPDX-License-Identifier: GPL-3.0-only
"""泰山北大门纯 Python 配置与源码卫生测试（零 Blender 与第三方依赖）。"""

from __future__ import annotations

import ast
import json
import math
from pathlib import Path
import re
import sys
import unittest

PKG_DIR = Path(__file__).resolve().parent
if str(PKG_DIR) not in sys.path:
    sys.path.insert(0, str(PKG_DIR))

import config as C  # noqa: E402

SPDX_LINE = "# SPDX-License-Identifier: GPL-3.0-only"
FORBIDDEN_SUFFIXES = {
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".blend",
    ".blend1",
    ".ttf",
    ".otf",
    ".ttc",
    ".woff",
    ".woff2",
    ".hdr",
    ".exr",
}


def _private_path_patterns() -> tuple[tuple[str, re.Pattern[str]], ...]:
    # 动态拼接字面量，避免本测试文件自身命中私有路径扫描规则。
    drive_f = "F:"
    drive_e = "E:"
    drive_c_win = "C:" + "[\\\\/]Windows"
    drive_c_py = "C:" + "[\\\\/]Python"
    cloud_tok = "One" + "Drive"
    rev_slash = "re" + "view" + "[\\\\/]"
    return (
        ("F-drive", re.compile(drive_f + r"[\\/]", re.IGNORECASE)),
        ("E-drive", re.compile(drive_e + r"[\\/]", re.IGNORECASE)),
        ("C-Windows", re.compile(drive_c_win, re.IGNORECASE)),
        ("C-Python", re.compile(drive_c_py, re.IGNORECASE)),
        ("cloud-sync", re.compile(cloud_tok, re.IGNORECASE)),
        ("local-scratch", re.compile(rev_slash, re.IGNORECASE)),
    )


class NorthGateConfigTest(unittest.TestCase):
    def test_layout_loads_and_has_expected_sections(self) -> None:
        layout = C.load_layout()
        for key in (
            "coordinate_system",
            "profile_samples",
            "objects",
            "signs",
            "cameras_real_5",
            "cameras_daylight_3",
            "context_hide_objects",
            "must_keep_objects",
        ):
            self.assertIn(key, layout)
        self.assertGreaterEqual(len(layout["profile_samples"]), 10)
        self.assertEqual(len(layout["cameras_real_5"]), 5)

    def test_constants_and_context_lists(self) -> None:
        self.assertEqual(C.BLUE_WALL_MIN_S, 53.0)
        self.assertEqual(len(C.CANDIDATE_PLACEHOLDER_OBJS), 14)
        self.assertEqual(len(set(C.CANDIDATE_PLACEHOLDER_OBJS)), 14)
        self.assertTrue(all(C.CANDIDATE_PLACEHOLDER_OBJS))
        self.assertEqual(len(C.PROTECTED_OBJS), 10)
        self.assertEqual(len(set(C.PROTECTED_OBJS)), 10)
        self.assertTrue(all(C.PROTECTED_OBJS))

    def test_daylight_cameras_and_exposures(self) -> None:
        expected = (
            "daylight_01_north_entry_overview",
            "daylight_02_checkpoint_closeup",
            "daylight_03_south_corner_looking_north",
        )
        self.assertEqual(len(C.CAMERAS), 3)
        for name in expected:
            self.assertIn(name, C.CAMERAS)
            loc, tgt, focal = C.CAMERAS[name]
            self.assertEqual(len(loc), 3)
            self.assertEqual(len(tgt), 3)
            self.assertGreater(focal, 0.0)
            self.assertIn(name, C.DAYLIGHT_EXPOSURE_OVERRIDES)
        self.assertAlmostEqual(C.DAYLIGHT_EXPOSURE_OVERRIDES["daylight_01_north_entry_overview"], 0.35)
        self.assertAlmostEqual(C.DAYLIGHT_EXPOSURE_OVERRIDES["daylight_02_checkpoint_closeup"], 0.30)
        self.assertAlmostEqual(C.DAYLIGHT_EXPOSURE_OVERRIDES["daylight_03_south_corner_looking_north"], 0.68)

    def test_road_frame_and_roundtrip_accuracy(self) -> None:
        for s in (-18.5, -18.25, -10.0, 0.0, 4.0, 16.0, 25.0, 40.0, 53.0, 62.0, 68.0, 85.0):
            x, y, tx, ty, nx, ny, z = C.road_frame(s)
            self.assertTrue(all(math.isfinite(v) for v in (x, y, tx, ty, nx, ny, z)))
            self.assertAlmostEqual(math.hypot(nx, ny), 1.0, places=6)
            self.assertAlmostEqual(C.road_z(s), z, places=6)
            for n in (-4.0, 0.0, 3.5, 9.4, 11.5):
                px, py = C.sn_to_xy(s, n)
                s_rt, n_rt = C.xy_to_sn(px, py)
                rx, ry = C.sn_to_xy(s_rt, n_rt)
                self.assertLess(math.hypot(rx - px, ry - py), 0.005)
                if s <= 53.0 or s >= 68.0 or n >= 0.0:
                    self.assertAlmostEqual(s_rt, s, delta=0.05)
                    self.assertAlmostEqual(n_rt, n, delta=0.05)

    def test_source_hygiene_and_no_private_paths(self) -> None:
        patterns = _private_path_patterns()
        py_files = sorted(PKG_DIR.glob("*.py"))
        json_files = sorted(PKG_DIR.glob("*.json"))
        self.assertGreaterEqual(len(py_files), 10)
        self.assertTrue(json_files)

        for path in py_files:
            raw = path.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"检测到 CRLF: {path.name}")
            self.assertNotIn(b"\r", raw, f"检测到 CR: {path.name}")
            text = raw.decode("utf-8")
            first_line = text.splitlines()[0] if text else ""
            self.assertEqual(first_line, SPDX_LINE, f"SPDX 首行不符: {path.name}")
            ast.parse(text, filename=path.name)
            for label, regex in patterns:
                self.assertIsNone(regex.search(text), f"{path.name} 命中私有路径规则 {label}")

        for path in json_files:
            raw = path.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"检测到 CRLF: {path.name}")
            self.assertNotIn(b"\r", raw, f"检测到 CR: {path.name}")
            text = raw.decode("utf-8")
            json.loads(text)
            for label, regex in patterns:
                self.assertIsNone(regex.search(text), f"{path.name} 命中私有路径规则 {label}")

        for extra in PKG_DIR.glob("*.md"):
            raw = extra.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"检测到 CRLF: {extra.name}")
            self.assertNotIn(b"\r", raw, f"检测到 CR: {extra.name}")
            text = raw.decode("utf-8")
            for label, regex in patterns:
                self.assertIsNone(regex.search(text), f"{extra.name} 命中私有路径规则 {label}")
        for extra in PKG_DIR.glob("*.txt"):
            raw = extra.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"检测到 CRLF: {extra.name}")
            self.assertNotIn(b"\r", raw, f"检测到 CR: {extra.name}")

    def test_ofl_license_and_no_binary_artifacts(self) -> None:
        ofl = PKG_DIR / "OFL-Noto.txt"
        self.assertTrue(ofl.is_file(), "缺少 OFL-Noto.txt")
        self.assertIn("SIL OPEN FONT LICENSE", ofl.read_text(encoding="utf-8"))

        bad_files = []
        for path in PKG_DIR.rglob("*"):
            if "__pycache__" in path.parts or not path.is_file():
                continue
            if path.suffix.lower() in FORBIDDEN_SUFFIXES:
                bad_files.append(path.relative_to(PKG_DIR).as_posix())
        self.assertEqual(bad_files, [], f"包目录内存在禁止二进制产物: {bad_files}")


if __name__ == "__main__":
    unittest.main(verbosity=2)
