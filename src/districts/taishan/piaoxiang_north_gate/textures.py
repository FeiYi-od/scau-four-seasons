# SPDX-License-Identifier: GPL-3.0-only
"""Taishan North Gate — Cross-Platform Open-Source 2K PBR & Signage Texture Generator.

Deterministically generates:
1. All 20 verbatim real-photo campus signs (SGN_01..SGN_20 + SGN_07 circle + SGN_20 east
   variant) plus the west swipe-post printed A4 notice (`tex_west_swipe_notice`) using
   cross-platform open-source fonts (Blender bundled Noto Sans CJK Regular & Inter preferred).
2. All 2K/1K seamless & UV-mapped weathered PBR texture sets (`*_color.png`, `*_rough.png`,
   `*_bump.png`, and tangent-space `*_normal.png` where applicable).
3. RGBA transparent decals/meshes (bicycle icon, road arrow, black chainlink, cast-iron
   grate), black/yellow speed bump, and rubber curb ramp pad.
4. `texture_manifest.json` (65 sorted `tex_*` keys covering 188 verified PNG files).
5. Optional QA contact sheets (`signs_contact_sheet.jpg`, `pbr_contact_sheet_r3.jpg`) when
   `contact_sheets=True` or `--contact-sheets` is passed.

Public API:
    resolve_fonts(font_cjk=None, font_latin=None, *, cache_dir=None) -> dict
    ensure_textures(
        out_dir,
        layout_path=None,
        *,
        force=False,
        contact_sheets=False,
        font_cjk=None,
        font_latin=None,
    ) -> dict

CLI usage:
    python3 -I textures.py --out <dir> [--layout <json>] [--force] [--contact-sheets]
"""

from __future__ import annotations

import argparse
import hashlib
import importlib
import importlib.util
import json
import math
import os
import shutil
import site
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

np: Any = None
Image: Any = None
ImageDraw: Any = None
ImageFilter: Any = None
ImageFont: Any = None


def _ensure_imaging() -> None:
    """Lazily import numpy & Pillow, supporting `python -I` when packages live in user site-packages."""
    global np, Image, ImageDraw, ImageFilter, ImageFont
    if np is not None and Image is not None:
        return
    try:
        import numpy as _np
        from PIL import Image as _Image
        from PIL import ImageDraw as _ImageDraw
        from PIL import ImageFilter as _ImageFilter
        from PIL import ImageFont as _ImageFont
    except ModuleNotFoundError:
        user_site = site.getusersitepackages()
        if user_site and user_site not in sys.path and Path(user_site).is_dir():
            sys.path.append(user_site)
        import numpy as _np
        from PIL import Image as _Image
        from PIL import ImageDraw as _ImageDraw
        from PIL import ImageFilter as _ImageFilter
        from PIL import ImageFont as _ImageFont

    np = _np
    Image = _Image
    ImageDraw = _ImageDraw
    ImageFilter = _ImageFilter
    ImageFont = _ImageFont

# ---------------------------------------------------------------------------
# Package-Compatible Config Import (works as package, standalone, or python -I)
# ---------------------------------------------------------------------------
_HERE = Path(__file__).resolve().parent
C: Any = None
try:
    if __package__:
        from . import config as C  # type: ignore[no-redef]
    else:
        try:
            import config as C  # type: ignore[import-not-found,no-redef]
        except ImportError:
            if (_HERE / "config.py").is_file():
                _spec = importlib.util.spec_from_file_location("_png_local_config", _HERE / "config.py")
                if _spec is not None and _spec.loader is not None:
                    _mod = importlib.util.module_from_spec(_spec)
                    _spec.loader.exec_module(_mod)
                    C = _mod
except Exception:
    C = None

DEFAULT_LAYOUT_PATH = (
    Path(C.LAYOUT_PATH) if (C is not None and hasattr(C, "LAYOUT_PATH")) else (_HERE / "layout.json")
)

# Canonical 65 manifest keys (188 PNGs total) for cache completeness validation.
EXPECTED_TEXTURE_KEYS: Tuple[str, ...] = (
    "tex_arrow_decal",
    "tex_beige_tile_pillar",
    "tex_bike_icon_decal",
    "tex_black_chainlink_alpha",
    "tex_blue_tarpaulin",
    "tex_booth_glass",
    "tex_booth_top_louver",
    "tex_brushed_stainless",
    "tex_canopy_frosted_glass",
    "tex_cast_iron_grate",
    "tex_dark_corrugated_roof",
    "tex_dark_green_corrugated",
    "tex_dark_iron_fence",
    "tex_galvanized_gray_back",
    "tex_galvanized_steel",
    "tex_green_bamboo_hoarding",
    "tex_old_wood",
    "tex_orange_barrier_box",
    "tex_raw_cement_wall",
    "tex_red_interlock_brick",
    "tex_red_water_barrier",
    "tex_red_water_barrier_hnbw",
    "tex_red_white_bollard",
    "tex_red_white_boom",
    "tex_red_white_rail",
    "tex_rubber_ramp_pad",
    "tex_rust_brown_pole",
    "tex_se_faded_blue_steel",
    "tex_se_royal_blue_steel",
    "tex_sgn01_ebike_mod_notice",
    "tex_sgn02_no_pass_aframe",
    "tex_sgn03_tonggao_wuleiche",
    "tex_sgn04_dorm_slow_warn",
    "tex_sgn05_helmet_notice",
    "tex_sgn06_green_dir_strip",
    "tex_sgn07_entry_circle",
    "tex_sgn07_ped_entry",
    "tex_sgn08_boom_800yuan",
    "tex_sgn09_swipe_post_west",
    "tex_sgn10_reader_black",
    "tex_sgn11_white_barrier_hnbw",
    "tex_sgn13_police_sticker",
    "tex_sgn14_taishan2_road",
    "tex_sgn15_no_parking",
    "tex_sgn16_exit_bike_lane",
    "tex_sgn17_no_car",
    "tex_sgn18_exit_button",
    "tex_sgn19_campus_green_wayfind",
    "tex_sgn20_hoarding_blue_yellow",
    "tex_sgn20_hoarding_yellow",
    "tex_small_gray_grid_tile",
    "tex_speed_bump_black_yellow",
    "tex_tan_barrier_parkingsystem",
    "tex_tent_gray_oxford",
    "tex_weathered_concrete_plaza",
    "tex_weathered_concrete_plinth",
    "tex_weathered_granite_curb",
    "tex_west_swipe_notice",
    "tex_white_elec_box",
    "tex_white_painted_steel",
    "tex_white_tarp_board",
    "tex_white_water_barrier",
    "tex_yellow_exit_barrier",
    "tex_yellow_road_paint",
    "tex_zebra_curb_base",
)

# ---------------------------------------------------------------------------
# Cross-Platform Open-Source Font Discovery & Loading
# ---------------------------------------------------------------------------
_CJK_VERIFICATION_SAMPLE = "华南农业大学保卫处电动自行车禁停"
_LATIN_VERIFICATION_SAMPLE = "HUANONG TAISHAN 2 LU 85286072 parkingsystem"

_BLENDER_CJK_NAMES = (
    "Noto Sans CJK Regular.woff2",
    "NotoSansCJK-Regular.ttc",
    "NotoSansCJKsc-Regular.otf",
    "droidsans.ttf",
)

_BLENDER_LATIN_NAMES = (
    "Inter.woff2",
    "DejaVuSansMono.woff2",
    "DejaVuSans.ttf",
)

_OPENSOURCE_CJK_BOLD_NAMES = (
    "NotoSansCJK-Bold.ttc",
    "NotoSansCJKsc-Bold.otf",
    "NotoSansSC-Bold.otf",
    "NotoSansSC-Bold.ttf",
    "SourceHanSansSC-Bold.otf",
    "SourceHanSansCN-Bold.otf",
    "SourceHanSans-Bold.ttc",
)

_OPENSOURCE_CJK_REG_NAMES = (
    "Noto Sans CJK Regular.woff2",
    "NotoSansCJK-Regular.ttc",
    "NotoSansCJKsc-Regular.otf",
    "NotoSansSC-Regular.otf",
    "NotoSansSC-Regular.ttf",
    "SourceHanSansSC-Regular.otf",
    "SourceHanSansCN-Regular.otf",
    "SourceHanSans-Regular.ttc",
    "wqy-zenhei.ttc",
    "wqy-microhei.ttc",
    "DroidSansFallbackFull.ttf",
)

_OPENSOURCE_LATIN_NAMES = (
    "Inter.woff2",
    "Inter-Bold.ttf",
    "Inter-Bold.otf",
    "Inter-Variable.ttf",
    "NotoSans-Bold.ttf",
    "LiberationSans-Bold.ttf",
    "DejaVuSans-Bold.ttf",
    "DejaVuSansMono.woff2",
    "DejaVuSansMono-Bold.ttf",
)

_SYSTEM_CJK_BOLD_NAMES = (
    "PingFang.ttc",
    "STHeiti Medium.ttc",
    "Hiragino Sans GB.ttc",
    "msyhbd.ttc",
    "simhei.ttf",
)

_SYSTEM_CJK_REG_NAMES = (
    "PingFang.ttc",
    "STHeiti Light.ttc",
    "Hiragino Sans GB.ttc",
    "msyh.ttc",
    "simhei.ttf",
)

_SYSTEM_LATIN_BOLD_NAMES = (
    "HelveticaNeue.ttc",
    "Arial Bold.ttf",
    "arialbd.ttf",
)

_SYSTEM_LATIN_ITALIC_NAMES = (
    "Arial Bold Italic.ttf",
    "arialbi.ttf",
)


def _dedupe_paths(paths: Sequence[Path]) -> List[Path]:
    seen: set[str] = set()
    out: List[Path] = []
    for p in paths:
        try:
            key = str(p.resolve())
        except OSError:
            key = str(p)
        if key not in seen:
            seen.add(key)
            out.append(p)
    return out


def _discover_blender_font_dirs() -> List[Path]:
    """Locate Blender datafiles/fonts directories without any hardcoded drive paths."""
    dirs: List[Path] = []

    def _add_if_dir(candidate: Path) -> None:
        if candidate.is_dir():
            dirs.append(candidate)

    def _probe_root(root: Path) -> None:
        _add_if_dir(root / "datafiles" / "fonts")
        if root.is_dir():
            # Prefer newer Blender major.minor directories first (e.g. 5.2 before 4.x)
            for sub in sorted(root.glob("*/datafiles/fonts"), reverse=True):
                _add_if_dir(sub)
            for sub in sorted(root.glob("Resources/*/datafiles/fonts"), reverse=True):
                _add_if_dir(sub)
            for sub in sorted(root.glob("share/blender/*/datafiles/fonts"), reverse=True):
                _add_if_dir(sub)

    # 1. Inside Blender Python runtime (`bpy.utils.resource_path`)
    try:
        import bpy  # type: ignore[import-not-found]

        for scope in ("LOCAL", "SYSTEM"):
            res = bpy.utils.resource_path(scope)
            if res:
                _add_if_dir(Path(res) / "datafiles" / "fonts")
    except Exception:
        pass

    # 2. Environment hints if set by caller / launcher
    for env_key in ("BLENDER_SYSTEM_DATAFILES", "BLENDER_USER_DATAFILES"):
        val = os.environ.get(env_key)
        if val:
            _add_if_dir(Path(val) / "fonts")
            _add_if_dir(Path(val))
    for env_key in ("BLENDER_EXECUTABLE", "WUSHAN_BLENDER"):
        val = os.environ.get(env_key)
        if val:
            exe = Path(val).resolve()
            _probe_root(exe.parent)
            if exe.parent.parent != exe.parent:
                _probe_root(exe.parent.parent)

    # 3. Ancestors of current Python executable (covers Blender bundled Python)
    py_exe = Path(sys.executable).resolve()
    cur = py_exe.parent
    for _ in range(5):
        _probe_root(cur)
        if cur.parent == cur:
            break
        cur = cur.parent

    # 4. `blender` executable discovered on PATH via `shutil.which`
    blender_bin = shutil.which("blender")
    if blender_bin:
        b_path = Path(blender_bin).resolve()
        _probe_root(b_path.parent)
        if b_path.parent.parent != b_path.parent:
            _probe_root(b_path.parent.parent)

    return _dedupe_paths(dirs)


def _discover_os_font_dirs() -> List[Path]:
    """Cross-platform OS & user font directories (Linux, macOS, dynamic Windows env)."""
    candidates: List[Path] = []

    # Linux / BSD standard open-source font paths
    for p_str in (
        "/usr/share/fonts/opentype/noto",
        "/usr/share/fonts/truetype/noto",
        "/usr/share/fonts/noto-cjk",
        "/usr/share/fonts/google-noto-cjk",
        "/usr/share/fonts/opentype/source-han-sans",
        "/usr/share/fonts/adobe-source-han-sans",
        "/usr/share/fonts/truetype/wqy",
        "/usr/share/fonts/wenquanyi",
        "/usr/share/fonts/truetype/inter",
        "/usr/share/fonts/truetype/dejavu",
        "/usr/share/fonts/truetype/liberation",
        "/usr/share/fonts",
        "/usr/local/share/fonts",
    ):
        p = Path(p_str)
        if p.is_dir():
            candidates.append(p)

    # macOS standard font paths
    for p_str in (
        "/Library/Fonts",
        "/System/Library/Fonts",
        "/System/Library/Fonts/Supplemental",
    ):
        p = Path(p_str)
        if p.is_dir():
            candidates.append(p)

    # User-local font directories
    try:
        home = Path.home()
        for rel in (".local/share/fonts", ".fonts", "Library/Fonts"):
            p = home / rel
            if p.is_dir():
                candidates.append(p)
    except Exception:
        pass

    # Windows system & user font directories discovered purely from environment variables
    windir = os.environ.get("WINDIR") or os.environ.get("SystemRoot")
    if windir:
        wf = Path(windir) / "Fonts"
        if wf.is_dir():
            candidates.append(wf)
    local_app = os.environ.get("LOCALAPPDATA")
    if local_app:
        uf = Path(local_app) / "Microsoft" / "Windows" / "Fonts"
        if uf.is_dir():
            candidates.append(uf)

    return _dedupe_paths(candidates)


def _render_probe_glyph(font: ImageFont.FreeTypeFont, ch: str) -> np.ndarray:
    im = Image.new("L", (48, 48), 0)
    ImageDraw.Draw(im).text((4, 4), ch, font=font, fill=255)
    return np.asarray(im, dtype=np.uint8)


def _font_covers_sample(font: ImageFont.FreeTypeFont, sample: str) -> bool:
    """Verify every non-space character in `sample` renders a distinct non-tofu glyph."""
    try:
        tofu = _render_probe_glyph(font, "\uE999")
        for ch in set(sample):
            if ch.isspace():
                continue
            arr = _render_probe_glyph(font, ch)
            if int(arr.sum()) == 0 or np.array_equal(arr, tofu):
                return False
        return True
    except Exception:
        return False


def _font_is_bold(font: ImageFont.FreeTypeFont) -> bool:
    try:
        family, style = font.getname()
        combined = f"{family} {style}".lower()
        return any(tok in combined for tok in ("bold", "heavy", "black", "demi", "semibold", "simhei"))
    except Exception:
        return False


def _font_is_italic(font: ImageFont.FreeTypeFont) -> bool:
    try:
        family, style = font.getname()
        combined = f"{family} {style}".lower()
        return any(tok in combined for tok in ("italic", "oblique"))
    except Exception:
        return False


def _font_bold_variation_name(font: ImageFont.FreeTypeFont) -> Optional[str]:
    """Return a Bold named variation if `font` is a variable font supporting Bold."""
    try:
        raw_names = font.get_variation_names()
    except Exception:
        return None
    names = [n.decode("utf-8", errors="ignore") if isinstance(n, bytes) else str(n) for n in raw_names]
    for preferred in ("Bold", "SemiBold", "ExtraBold"):
        if preferred in names:
            return preferred
    return None


def _convert_woff2_via_fonttools(src: Path, cache_dir: Optional[Path]) -> Optional[Path]:
    """Fallback converter: unpack `.woff2` to `.ttf`/`.otf` via fontTools when FreeType lacks brotli."""
    try:
        from fontTools.ttLib import TTFont  # type: ignore[import-not-found]
    except Exception:
        return None

    target_dir = cache_dir if cache_dir is not None else (Path(tempfile.gettempdir()) / "piaoxiang_north_gate_font_cache")
    if target_dir.resolve() == _HERE.resolve():
        target_dir = Path(tempfile.gettempdir()) / "piaoxiang_north_gate_font_cache"
    target_dir.mkdir(parents=True, exist_ok=True)

    digest = hashlib.sha256(str(src.resolve()).encode("utf-8")).hexdigest()[:10]
    try:
        tt = TTFont(str(src))
        ext = ".otf" if "CFF " in tt or "CFF2" in tt else ".ttf"
        out_path = target_dir / f"{src.stem}_{digest}{ext}"
        if not out_path.is_file() or out_path.stat().st_size == 0:
            tt.flavor = None
            tt.save(str(out_path))
        tt.close()
        return out_path
    except Exception:
        return None


def _try_load_candidate(
    candidate: Path,
    sample: str,
    cache_dir: Optional[Path],
) -> Optional[Tuple[str, str, ImageFont.FreeTypeFont]]:
    """Try loading a font directly in Pillow, falling back to fontTools WOFF2 unpack if needed."""
    if not candidate.is_file():
        return None

    suffix = candidate.suffix.lower()
    # 1. Direct Pillow FreeType load (supports .woff2 natively on Pillow 10+/FreeType with brotli)
    try:
        font = ImageFont.truetype(str(candidate), 32)
        if _font_covers_sample(font, sample):
            loader = "pil_woff2_direct" if suffix == ".woff2" else "pil_direct"
            return (str(candidate.resolve()), loader, font)
    except Exception:
        pass

    # 2. If .woff2 failed directly, try fontTools conversion into cache_dir
    if suffix == ".woff2":
        converted = _convert_woff2_via_fonttools(candidate, cache_dir)
        if converted is not None:
            try:
                font = ImageFont.truetype(str(converted), 32)
                if _font_covers_sample(font, sample):
                    return (str(converted.resolve()), "fonttools_woff2_ttf", font)
            except Exception:
                pass

    return None


def _find_candidates(dirs: Sequence[Path], names: Sequence[str]) -> List[Path]:
    found: List[Path] = []
    for d in dirs:
        for name in names:
            p = d / name
            if p.is_file():
                found.append(p)
    return _dedupe_paths(found)


def resolve_fonts(
    font_cjk: Optional[str] = None,
    font_latin: Optional[str] = None,
    *,
    cache_dir: Optional[Path] = None,
) -> Dict[str, Any]:
    """Resolve cross-platform CJK & Latin fonts with open-source Blender fonts prioritized.

    Resolution priority:
      1. Explicit `font_cjk` / `font_latin` arguments (if provided).
      2. Blender bundled open-source fonts (`Noto Sans CJK Regular.woff2`, `Inter.woff2`,
         `DejaVuSansMono.woff2`) discovered via `bpy.utils.resource_path`, `sys.executable`
         ancestors, or `shutil.which("blender")`.
      3. Open-source Noto / Source Han / WenQuanYi / Inter / DejaVu / Liberation fonts in
         standard Linux, macOS, and dynamic Windows (`WINDIR`) font directories.
      4. OS built-in CJK / Latin sans-serif fallback in those dynamic directories.
    """
    _ensure_imaging()
    blender_dirs = _discover_blender_font_dirs()
    os_dirs = _discover_os_font_dirs()

    # ---- Resolve CJK Regular & Bold ----
    cjk_reg_path = ""
    cjk_reg_source = ""
    cjk_reg_loader = ""
    cjk_reg_font: Optional[ImageFont.FreeTypeFont] = None

    cjk_bold_path = ""
    cjk_bold_source = ""
    cjk_bold_loader = ""
    cjk_bold_font: Optional[ImageFont.FreeTypeFont] = None

    if font_cjk:
        explicit = Path(font_cjk)
        if not explicit.is_file():
            raise FileNotFoundError(f"Explicit --font-cjk file not found: {explicit}")
        loaded = _try_load_candidate(explicit, _CJK_VERIFICATION_SAMPLE, cache_dir)
        if loaded is None:
            raise RuntimeError(f"Explicit --font-cjk failed to load or lacks CJK glyphs: {explicit}")
        cjk_reg_path, loader, cjk_reg_font = loaded
        cjk_reg_source = str(explicit.resolve())
        cjk_reg_loader = f"explicit:{loader}"
        cjk_bold_path, cjk_bold_source, cjk_bold_loader, cjk_bold_font = (
            cjk_reg_path,
            cjk_reg_source,
            cjk_reg_loader,
            cjk_reg_font,
        )
    else:
        # Priority 1: Blender bundled open-source Noto Sans CJK Regular.woff2
        for cand in _find_candidates(blender_dirs, _BLENDER_CJK_NAMES):
            loaded = _try_load_candidate(cand, _CJK_VERIFICATION_SAMPLE, cache_dir)
            if loaded is not None:
                cjk_reg_path, cjk_reg_loader, cjk_reg_font = loaded
                cjk_reg_source = str(cand.resolve())
                cjk_bold_path, cjk_bold_source, cjk_bold_loader, cjk_bold_font = (
                    cjk_reg_path,
                    cjk_reg_source,
                    cjk_reg_loader,
                    cjk_reg_font,
                )
                break

        # Priority 2: Open-source Noto / Source Han / WQY in OS font directories
        if cjk_reg_font is None:
            for cand in _find_candidates(os_dirs, _OPENSOURCE_CJK_BOLD_NAMES):
                loaded = _try_load_candidate(cand, _CJK_VERIFICATION_SAMPLE, cache_dir)
                if loaded is not None:
                    cjk_bold_path, cjk_bold_loader, cjk_bold_font = loaded
                    cjk_bold_source = str(cand.resolve())
                    break
            for cand in _find_candidates(os_dirs, _OPENSOURCE_CJK_REG_NAMES):
                loaded = _try_load_candidate(cand, _CJK_VERIFICATION_SAMPLE, cache_dir)
                if loaded is not None:
                    cjk_reg_path, cjk_reg_loader, cjk_reg_font = loaded
                    cjk_reg_source = str(cand.resolve())
                    break
            if cjk_reg_font is None and cjk_bold_font is not None:
                cjk_reg_path, cjk_reg_source, cjk_reg_loader, cjk_reg_font = (
                    cjk_bold_path,
                    cjk_bold_source,
                    cjk_bold_loader,
                    cjk_bold_font,
                )
            elif cjk_bold_font is None and cjk_reg_font is not None:
                cjk_bold_path, cjk_bold_source, cjk_bold_loader, cjk_bold_font = (
                    cjk_reg_path,
                    cjk_reg_source,
                    cjk_reg_loader,
                    cjk_reg_font,
                )

        # Priority 3: OS system CJK sans-serif fallback (discovered dynamically)
        if cjk_reg_font is None:
            for cand in _find_candidates(os_dirs, _SYSTEM_CJK_BOLD_NAMES):
                loaded = _try_load_candidate(cand, _CJK_VERIFICATION_SAMPLE, cache_dir)
                if loaded is not None:
                    cjk_bold_path, cjk_bold_loader, cjk_bold_font = loaded
                    cjk_bold_source = str(cand.resolve())
                    break
            for cand in _find_candidates(os_dirs, _SYSTEM_CJK_REG_NAMES):
                loaded = _try_load_candidate(cand, _CJK_VERIFICATION_SAMPLE, cache_dir)
                if loaded is not None:
                    cjk_reg_path, cjk_reg_loader, cjk_reg_font = loaded
                    cjk_reg_source = str(cand.resolve())
                    break
            if cjk_reg_font is None and cjk_bold_font is not None:
                cjk_reg_path, cjk_reg_source, cjk_reg_loader, cjk_reg_font = (
                    cjk_bold_path,
                    cjk_bold_source,
                    cjk_bold_loader,
                    cjk_bold_font,
                )
            elif cjk_bold_font is None and cjk_reg_font is not None:
                cjk_bold_path, cjk_bold_source, cjk_bold_loader, cjk_bold_font = (
                    cjk_reg_path,
                    cjk_reg_source,
                    cjk_reg_loader,
                    cjk_reg_font,
                )

    if cjk_reg_font is None or cjk_bold_font is None:
        raise RuntimeError(
            "Unable to locate any CJK TrueType/OpenType/WOFF2 font. "
            "Install Blender (with bundled Noto Sans CJK), Noto Sans CJK, or pass --font-cjk <path>."
        )

    cjk_bold_variation = _font_bold_variation_name(cjk_bold_font)
    cjk_synthetic_bold = (not _font_is_bold(cjk_bold_font)) and (cjk_bold_variation is None)
    cjk_name = " ".join(cjk_bold_font.getname())

    # ---- Resolve Latin Bold & Bold-Italic ----
    latin_bold_path = ""
    latin_bold_source = ""
    latin_bold_loader = ""
    latin_bold_font: Optional[ImageFont.FreeTypeFont] = None
    latin_italic_path = ""
    latin_italic_font: Optional[ImageFont.FreeTypeFont] = None

    if font_latin:
        explicit_lat = Path(font_latin)
        if not explicit_lat.is_file():
            raise FileNotFoundError(f"Explicit --font-latin file not found: {explicit_lat}")
        loaded = _try_load_candidate(explicit_lat, _LATIN_VERIFICATION_SAMPLE, cache_dir)
        if loaded is None:
            raise RuntimeError(f"Explicit --font-latin failed to load: {explicit_lat}")
        latin_bold_path, loader, latin_bold_font = loaded
        latin_bold_source = str(explicit_lat.resolve())
        latin_bold_loader = f"explicit:{loader}"
    else:
        # Priority 1: Blender bundled open-source Inter.woff2 / DejaVuSansMono.woff2
        for cand in _find_candidates(blender_dirs, _BLENDER_LATIN_NAMES):
            loaded = _try_load_candidate(cand, _LATIN_VERIFICATION_SAMPLE, cache_dir)
            if loaded is not None:
                latin_bold_path, latin_bold_loader, latin_bold_font = loaded
                latin_bold_source = str(cand.resolve())
                break

        # Priority 2: Open-source Inter / Noto Sans / Liberation / DejaVu in OS font dirs
        if latin_bold_font is None:
            for cand in _find_candidates(os_dirs, _OPENSOURCE_LATIN_NAMES):
                loaded = _try_load_candidate(cand, _LATIN_VERIFICATION_SAMPLE, cache_dir)
                if loaded is not None:
                    latin_bold_path, latin_bold_loader, latin_bold_font = loaded
                    latin_bold_source = str(cand.resolve())
                    break

        # Priority 3: OS system Latin bold / bold-italic fallback
        if latin_bold_font is None:
            for cand in _find_candidates(os_dirs, _SYSTEM_LATIN_BOLD_NAMES):
                loaded = _try_load_candidate(cand, _LATIN_VERIFICATION_SAMPLE, cache_dir)
                if loaded is not None:
                    latin_bold_path, latin_bold_loader, latin_bold_font = loaded
                    latin_bold_source = str(cand.resolve())
                    break
            for cand in _find_candidates(os_dirs, _SYSTEM_LATIN_ITALIC_NAMES):
                loaded = _try_load_candidate(cand, _LATIN_VERIFICATION_SAMPLE, cache_dir)
                if loaded is not None:
                    latin_italic_path, _, latin_italic_font = loaded
                    break

    # Final fallback: reuse resolved CJK font for Latin glyphs
    if latin_bold_font is None:
        latin_bold_path = cjk_bold_path
        latin_bold_source = cjk_bold_source
        latin_bold_loader = cjk_bold_loader
        latin_bold_font = cjk_bold_font

    if latin_italic_font is None:
        latin_italic_path = latin_bold_path
        latin_italic_font = latin_bold_font

    latin_bold_variation = _font_bold_variation_name(latin_bold_font)
    latin_synthetic_bold = (not _font_is_bold(latin_bold_font)) and (latin_bold_variation is None)
    latin_synthetic_italic = not _font_is_italic(latin_italic_font)
    latin_name = " ".join(latin_bold_font.getname())

    return {
        "cjk_regular": cjk_reg_path,
        "cjk_bold": cjk_bold_path,
        "cjk_bold_variation": cjk_bold_variation,
        "cjk_synthetic_bold": cjk_synthetic_bold,
        "cjk_name": cjk_name,
        "cjk_source": cjk_reg_source,
        "cjk_loader": cjk_bold_loader,
        "latin_bold": latin_bold_path,
        "latin_bold_italic": latin_italic_path,
        "latin_bold_variation": latin_bold_variation,
        "latin_synthetic_bold": latin_synthetic_bold,
        "latin_synthetic_italic": latin_synthetic_italic,
        "latin_name": latin_name,
        "latin_source": latin_bold_source,
        "latin_loader": latin_bold_loader,
    }


# ---------------------------------------------------------------------------
# Color, Array & Seamless Procedural Noise Utilities
# ---------------------------------------------------------------------------
def hex_to_rgb(h: str) -> Tuple[int, int, int]:
    h = h.strip().lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def clamp_u8(arr: np.ndarray) -> np.ndarray:
    return np.clip(np.rint(arr), 0, 255).astype(np.uint8)


def stretch_field(arr: np.ndarray, p_lo: float = 2.0, p_hi: float = 98.0) -> np.ndarray:
    """Percentile-stretch a periodic [0, 1] noise field to full dynamic range while preserving tileability."""
    lo, hi = np.percentile(arr, [p_lo, p_hi])
    if hi - lo < 1e-6:
        return np.full_like(arr, 0.5, dtype=np.float32)
    return np.clip((arr - lo) / (hi - lo), 0.0, 1.0).astype(np.float32)


def tileable_noise(
    h: int,
    w: int,
    sigma_lo: float,
    sigma_hi: float,
    seed: int = 0,
    aniso_x: float = 1.0,
    aniso_y: float = 1.0,
) -> np.ndarray:
    """Fast 100% seamlessly tileable band-limited 2D Gaussian noise in [0, 1]."""
    rng = np.random.default_rng(seed)
    white = rng.standard_normal((h, w)).astype(np.float32)
    spec = np.fft.rfft2(white)
    fy = np.fft.fftfreq(h).reshape(-1, 1) * h * aniso_y
    fx = np.fft.rfftfreq(w).reshape(1, -1) * w * aniso_x
    r = np.sqrt(fx * fx + fy * fy)
    lo_cut = 1.0 - np.exp(-((r / max(sigma_lo, 0.5)) ** 2))
    hi_cut = np.exp(-((r / max(sigma_hi, 1.0)) ** 2))
    filt = lo_cut * hi_cut / (r + 1.0)
    filt[0, 0] = 0.0
    out = np.fft.irfft2(spec * filt, s=(h, w)).astype(np.float32)
    mn, mx = float(out.min()), float(out.max())
    if mx - mn < 1e-8:
        return np.full((h, w), 0.5, dtype=np.float32)
    return (out - mn) / (mx - mn)


def tileable_fbm(
    h: int,
    w: int,
    octaves: Sequence[Tuple[float, float, float]] = (
        (1.0, 6.0, 0.45),
        (5.0, 22.0, 0.30),
        (18.0, 75.0, 0.17),
        (60.0, 240.0, 0.08),
    ),
    seed: int = 42,
    aniso_x: float = 1.0,
    aniso_y: float = 1.0,
) -> np.ndarray:
    acc = np.zeros((h, w), dtype=np.float32)
    total_w = 0.0
    for idx, (lo, hi, wt) in enumerate(octaves):
        acc += wt * tileable_noise(h, w, lo, hi, seed + idx * 101, aniso_x, aniso_y)
        total_w += wt
    out = acc / max(total_w, 1e-6)
    mn, mx = float(out.min()), float(out.max())
    return (out - mn) / max(mx - mn, 1e-6)


def make_corrugation(
    w: int, cycles: int = 16, flat_ratio: float = 0.36
) -> np.ndarray:
    """Trapezoidal corrugated sheet metal 1D profile in [0, 1] of length w."""
    t = (np.arange(w, dtype=np.float32) / w * cycles) % 1.0
    slope = (1.0 - 2.0 * flat_ratio) / 2.0
    prof = np.zeros_like(t)
    m1 = t < slope
    prof[m1] = t[m1] / max(slope, 1e-4)
    m2 = (t >= slope) & (t < slope + flat_ratio)
    prof[m2] = 1.0
    m3 = (t >= slope + flat_ratio) & (t < 2 * slope + flat_ratio)
    prof[m3] = 1.0 - (t[m3] - slope - flat_ratio) / max(slope, 1e-4)
    return prof


def height_to_normal_map(
    height: np.ndarray,
    strength: float = 3.5,
    tileable: bool = True,
) -> Image.Image:
    """Convert a [0, 1] float32 height/bump field into an OpenGL tangent-space normal map (+Y up)."""
    h_arr = np.asarray(height, dtype=np.float32)
    if tileable:
        tl = np.roll(np.roll(h_arr, 1, axis=0), 1, axis=1)
        tc = np.roll(h_arr, 1, axis=0)
        tr = np.roll(np.roll(h_arr, 1, axis=0), -1, axis=1)
        ml = np.roll(h_arr, 1, axis=1)
        mr = np.roll(h_arr, -1, axis=1)
        bl = np.roll(np.roll(h_arr, -1, axis=0), 1, axis=1)
        bc = np.roll(h_arr, -1, axis=0)
        br = np.roll(np.roll(h_arr, -1, axis=0), -1, axis=1)
        gx = ((tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl)) * 0.125
        gy = ((bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr)) * 0.125
    else:
        padded = np.pad(h_arr, 1, mode="edge")
        gx = (
            (padded[:-2, 2:] + 2.0 * padded[1:-1, 2:] + padded[2:, 2:])
            - (padded[:-2, :-2] + 2.0 * padded[1:-1, :-2] + padded[2:, :-2])
        ) * 0.125
        gy = (
            (padded[2:, :-2] + 2.0 * padded[2:, 1:-1] + padded[2:, 2:])
            - (padded[:-2, :-2] + 2.0 * padded[:-2, 1:-1] + padded[:-2, 2:])
        ) * 0.125

    nx = -gx * strength
    ny = gy * strength
    nz = np.ones_like(h_arr, dtype=np.float32)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-12)
    nx *= inv_len
    ny *= inv_len
    nz *= inv_len
    rgb = np.stack([(nx * 0.5 + 0.5) * 255.0, (ny * 0.5 + 0.5) * 255.0, (nz * 0.5 + 0.5) * 255.0], axis=-1)
    return Image.fromarray(clamp_u8(rgb), mode="RGB")


def apply_sign_weathering(
    img: Image.Image,
    seed: int = 100,
    grime: float = 0.11,
    edge_wear: float = 0.09,
    sun_fade: float = 0.05,
    streaks: float = 0.08,
    rivets: bool = True,
    rough_base: float = 0.34,
) -> Tuple[Image.Image, Image.Image]:
    """Add realistic outdoor campus sun-bleaching, rain streaks, dust, and edge wear.

    Returns (weathered_rgb_or_rgba_image, roughness_L_image).
    """
    has_alpha = img.mode == "RGBA"
    arr = np.asarray(img, dtype=np.float32)
    h, w = arr.shape[:2]
    rgb = arr[..., :3].copy()
    alpha = arr[..., 3].copy() if has_alpha else None

    n_low = tileable_noise(h, w, 1.0, 9.0, seed + 1)
    n_mid = tileable_noise(h, w, 8.0, 40.0, seed + 2)
    n_fine = tileable_noise(h, w, 40.0, 220.0, seed + 3)
    n_streak = tileable_noise(h, w, 4.0, 45.0, seed + 4, aniso_x=0.25, aniso_y=4.5)

    yy = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    xx = np.linspace(0.0, 1.0, w, dtype=np.float32)[None, :]
    edge_d = np.minimum(np.minimum(xx, 1.0 - xx), np.minimum(yy, 1.0 - yy))
    edge_mask = np.clip(1.0 - edge_d / 0.055, 0.0, 1.0) ** 1.6

    drip_mask = (np.clip(1.0 - yy / 0.25, 0.0, 1.0) * 0.7 + np.clip((yy - 0.78) / 0.22, 0.0, 1.0) * 0.9)

    fade_amt = sun_fade * (0.4 + 0.6 * n_low)
    lum = rgb.mean(axis=2, keepdims=True)
    rgb = rgb * (1.0 - fade_amt[..., None]) + (lum * 0.85 + 220.0 * 0.15) * fade_amt[..., None]

    dust_color = np.array([115.0, 110.0, 100.0], dtype=np.float32)
    grime_field = grime * (0.35 * n_low + 0.40 * n_mid + 0.25 * n_fine)
    streak_field = streaks * n_streak * (0.25 + 0.75 * drip_mask)
    dirty = np.clip(grime_field + streak_field + edge_wear * edge_mask * (0.4 + 0.6 * n_mid), 0.0, 0.42)
    rgb = rgb * (1.0 - dirty[..., None]) + dust_color[None, None, :] * dirty[..., None]

    rgb += (n_fine[..., None] - 0.5) * 7.0

    rim = np.clip(1.0 - edge_d / 0.015, 0.0, 1.0)
    scuff = ((n_mid > 0.68) & (rim > 0.35)).astype(np.float32) * edge_wear * 2.2
    scuff_col = np.array([172.0, 168.0, 160.0], dtype=np.float32)
    rgb = rgb * (1.0 - scuff[..., None]) + scuff_col[None, None, :] * scuff[..., None]

    out_arr = clamp_u8(rgb)
    if has_alpha and alpha is not None:
        rgba = np.dstack([out_arr, clamp_u8(alpha)])
        out_img = Image.fromarray(rgba, mode="RGBA")
    else:
        out_img = Image.fromarray(out_arr, mode="RGB")

    if rivets and min(w, h) >= 320 and not has_alpha:
        d = ImageDraw.Draw(out_img)
        inset = max(16, int(min(w, h) * 0.032))
        r = max(4, int(min(w, h) * 0.0085))
        for cx, cy in [
            (inset, inset),
            (w - inset, inset),
            (inset, h - inset),
            (w - inset, h - inset),
        ]:
            d.ellipse((cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1), fill=(58, 60, 62))
            d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(168, 172, 176))
            d.ellipse((cx - r // 2, cy - r // 2, cx + 1, cy + 1), fill=(215, 218, 222))

    rough = np.clip(rough_base + 0.32 * dirty + 0.08 * n_mid + 0.04 * n_fine, 0.12, 0.96)
    rough_img = Image.fromarray(clamp_u8(rough * 255.0), mode="L")
    return out_img, rough_img


# ---------------------------------------------------------------------------
# Vector Drawing Helpers for Crisp Arrows & Typography
# ---------------------------------------------------------------------------
def draw_arrow_left(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    length: float,
    thickness: float,
    head_len: float,
    head_w: float,
    fill: Tuple[int, ...],
) -> None:
    x0 = cx - length / 2.0
    x1 = cx + length / 2.0
    xm = x0 + head_len
    ht = thickness / 2.0
    hw = head_w / 2.0
    pts = [
        (x0, cy),
        (xm, cy - hw),
        (xm, cy - ht),
        (x1, cy - ht),
        (x1, cy + ht),
        (xm, cy + ht),
        (xm, cy + hw),
    ]
    draw.polygon(pts, fill=fill)


def draw_arrow_right(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    length: float,
    thickness: float,
    head_len: float,
    head_w: float,
    fill: Tuple[int, ...],
) -> None:
    x0 = cx - length / 2.0
    x1 = cx + length / 2.0
    xm = x1 - head_len
    ht = thickness / 2.0
    hw = head_w / 2.0
    pts = [
        (x1, cy),
        (xm, cy - hw),
        (xm, cy - ht),
        (x0, cy - ht),
        (x0, cy + ht),
        (xm, cy + ht),
        (xm, cy + hw),
    ]
    draw.polygon(pts, fill=fill)


def draw_arrow_up(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    length: float,
    thickness: float,
    head_len: float,
    head_w: float,
    fill: Tuple[int, ...],
) -> None:
    y0 = cy - length / 2.0
    y1 = cy + length / 2.0
    ym = y0 + head_len
    ht = thickness / 2.0
    hw = head_w / 2.0
    pts = [
        (cx, y0),
        (cx + hw, ym),
        (cx + ht, ym),
        (cx + ht, y1),
        (cx - ht, y1),
        (cx - ht, ym),
        (cx - hw, ym),
    ]
    draw.polygon(pts, fill=fill)


def draw_arrow_down(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    length: float,
    thickness: float,
    head_len: float,
    head_w: float,
    fill: Tuple[int, ...],
) -> None:
    y0 = cy - length / 2.0
    y1 = cy + length / 2.0
    ym = y1 - head_len
    ht = thickness / 2.0
    hw = head_w / 2.0
    pts = [
        (cx, y1),
        (cx + hw, ym),
        (cx + ht, ym),
        (cx + ht, y0),
        (cx - ht, y0),
        (cx - ht, ym),
        (cx - hw, ym),
    ]
    draw.polygon(pts, fill=fill)


def draw_centered_text(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    text: str,
    font: ImageFont.FreeTypeFont,
    fill: Tuple[int, ...],
    stroke_width: int = 0,
    stroke_fill: Optional[Tuple[int, ...]] = None,
) -> None:
    eff_stroke_fill = fill if (stroke_width > 0 and stroke_fill is None) else stroke_fill
    bbox = draw.textbbox((0, 0), text, font=font, stroke_width=stroke_width)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    x = cx - tw / 2.0 - bbox[0]
    y = cy - th / 2.0 - bbox[1]
    draw.text(
        (x, y),
        text,
        font=font,
        fill=fill,
        stroke_width=stroke_width,
        stroke_fill=eff_stroke_fill,
    )


def draw_spaced_centered_text(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    text: str,
    font: ImageFont.FreeTypeFont,
    fill: Tuple[int, ...],
    extra_spacing: float = 0.0,
    stroke_width: int = 0,
) -> None:
    widths = []
    heights = []
    for ch in text:
        bb = draw.textbbox((0, 0), ch, font=font, stroke_width=stroke_width)
        widths.append(bb[2] - bb[0])
        heights.append((bb[1], bb[3]))
    total_w = sum(widths) + extra_spacing * max(len(text) - 1, 0)
    x_cur = cx - total_w / 2.0
    for ch, cw, (y0, y1) in zip(text, widths, heights):
        bb = draw.textbbox((0, 0), ch, font=font, stroke_width=stroke_width)
        th = y1 - y0
        draw.text(
            (x_cur - bb[0], cy - th / 2.0 - y0),
            ch,
            font=font,
            fill=fill,
            stroke_width=stroke_width,
            stroke_fill=fill if stroke_width > 0 else None,
        )
        x_cur += cw + extra_spacing


def draw_vertical_column(
    draw: ImageDraw.ImageDraw,
    cx: float,
    y_top: float,
    y_bot: float,
    chars: str,
    font: ImageFont.FreeTypeFont,
    fill: Tuple[int, ...],
    stroke_width: int = 0,
) -> None:
    n = len(chars)
    if n == 0:
        return
    step = (y_bot - y_top) / n
    for i, ch in enumerate(chars):
        cy = y_top + (i + 0.5) * step
        draw_centered_text(draw, cx, cy, ch, font, fill, stroke_width=stroke_width, stroke_fill=fill)


def draw_italic_centered_text(
    img: Image.Image,
    cx: float,
    cy: float,
    text: str,
    font: ImageFont.FreeTypeFont,
    fill: Tuple[int, ...],
    stroke_width: int = 0,
    shear: float = 0.20,
) -> None:
    """Render centered bold-italic Latin text onto `img` via clean affine shear when italic face is unavailable."""
    tmp_draw = ImageDraw.Draw(img)
    bb = tmp_draw.textbbox((0, 0), text, font=font, stroke_width=stroke_width)
    tw = max(1, int(math.ceil(bb[2] - bb[0])))
    th = max(1, int(math.ceil(bb[3] - bb[1])))
    pad_x = max(16, int(math.ceil(th * abs(shear))) + 10)
    pad_y = 12
    cw = tw + 2 * pad_x
    ch = th + 2 * pad_y

    layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    rgba_fill = (*fill[:3], 255)
    ld.text(
        (pad_x - bb[0], pad_y - bb[1]),
        text,
        font=font,
        fill=rgba_fill,
        stroke_width=stroke_width,
        stroke_fill=rgba_fill if stroke_width > 0 else None,
    )
    # Right-leaning italic slant centered vertically at ch / 2
    x_shift = -shear * (ch / 2.0)
    slanted = layer.transform(
        (cw, ch),
        Image.Transform.AFFINE,
        (1.0, shear, x_shift, 0.0, 1.0, 0.0),
        resample=Image.Resampling.BICUBIC,
    )
    sbox = slanted.getbbox()
    if sbox is None:
        return
    cropped = slanted.crop(sbox)
    px = int(round(cx - cropped.width / 2.0))
    py = int(round(cy - cropped.height / 2.0))
    img.paste(cropped, (px, py), cropped)


# ---------------------------------------------------------------------------
# Stateful Generator Engine (Zero Global State Leaks)
# ---------------------------------------------------------------------------
class _TextureGenerator:
    """Encapsulates output directory, resolved fonts, and manifest state for one run."""

    def __init__(self, out_dir: Path, fonts: Dict[str, Any]) -> None:
        self.out_dir = out_dir
        self.fonts = fonts
        self.manifest: Dict[str, Dict[str, Any]] = {}
        self._font_cache: Dict[Tuple[str, int, Optional[str]], ImageFont.FreeTypeFont] = {}

    def font(self, role: str, size: int) -> Tuple[ImageFont.FreeTypeFont, int]:
        """Return `(FreeTypeFont, recommended_bold_stroke)` for a semantic typography role.

        Roles:
          - `cjk_heavy`: Bold block traffic/directional sign lettering (SimHei-weight equivalent)
          - `cjk_bold`: Bold notice/UI lettering (YaHei Bold equivalent)
          - `cjk_regular`: Regular printed body copy
          - `latin_bold`: Bold Latin & numeric display text
          - `latin_bold_italic`: Bold-italic Latin text
        """
        sz = int(size)
        if role == "cjk_regular":
            path = self.fonts["cjk_regular"]
            variation = None
            stroke = 0
        elif role == "cjk_bold":
            path = self.fonts["cjk_bold"]
            variation = self.fonts.get("cjk_bold_variation")
            stroke = max(1, sz // 38) if self.fonts["cjk_synthetic_bold"] else 0
        elif role == "cjk_heavy":
            path = self.fonts["cjk_bold"]
            variation = self.fonts.get("cjk_bold_variation")
            stroke = max(1, sz // 32) if self.fonts["cjk_synthetic_bold"] else max(1, sz // 75)
        elif role == "latin_bold":
            path = self.fonts["latin_bold"]
            variation = self.fonts.get("latin_bold_variation")
            stroke = max(1, sz // 36) if self.fonts["latin_synthetic_bold"] else 0
        elif role == "latin_bold_italic":
            path = self.fonts["latin_bold_italic"]
            variation = self.fonts.get("latin_bold_variation")
            stroke = max(1, sz // 36) if self.fonts["latin_synthetic_bold"] else 0
        else:
            raise ValueError(f"Unknown font role: {role}")

        key = (path, sz, variation)
        if key not in self._font_cache:
            f = ImageFont.truetype(path, sz)
            if variation is not None:
                try:
                    f.set_variation_by_name(variation)
                except Exception:
                    pass
            self._font_cache[key] = f
        return self._font_cache[key], stroke

    def save_sign(
        self,
        key: str,
        img: Image.Image,
        rough: Optional[Image.Image] = None,
        bump: Optional[Image.Image] = None,
        normal: Optional[Image.Image] = None,
        filename: Optional[str] = None,
        note: Optional[str] = None,
    ) -> Path:
        fname = filename or f"{key}.png"
        out_path = self.out_dir / fname
        img.save(out_path, "PNG", optimize=True)
        entry: Dict[str, Any] = {
            "category": "sign",
            "color": str(out_path.resolve()),
            "width": img.width,
            "height": img.height,
            "has_alpha": img.mode == "RGBA",
        }
        if rough is not None:
            r_path = self.out_dir / f"{key}_rough.png"
            rough.save(r_path, "PNG", optimize=True)
            entry["roughness"] = str(r_path.resolve())
        if bump is not None:
            b_path = self.out_dir / f"{key}_bump.png"
            bump.save(b_path, "PNG", optimize=True)
            entry["bump"] = str(b_path.resolve())
        if normal is not None:
            n_path = self.out_dir / f"{key}_normal.png"
            normal.save(n_path, "PNG", optimize=True)
            entry["normal"] = str(n_path.resolve())
        if img.mode == "RGBA":
            entry["alpha"] = str(out_path.resolve())
        if note:
            entry["note"] = note
        self.manifest[key] = entry
        return out_path

    def save_pbr(
        self,
        key: str,
        color_img: Image.Image,
        rough_img: Image.Image,
        bump_img: Image.Image,
        category: str = "pbr",
        single_color_name: Optional[str] = None,
        normal_img: Optional[Image.Image] = None,
        note: Optional[str] = None,
    ) -> None:
        c_path = self.out_dir / (single_color_name if single_color_name else f"{key}_color.png")
        r_path = self.out_dir / f"{key}_rough.png"
        b_path = self.out_dir / f"{key}_bump.png"
        color_img.save(c_path, "PNG", optimize=True)
        rough_img.save(r_path, "PNG", optimize=True)
        bump_img.save(b_path, "PNG", optimize=True)
        entry: Dict[str, Any] = {
            "category": category,
            "color": str(c_path.resolve()),
            "roughness": str(r_path.resolve()),
            "bump": str(b_path.resolve()),
            "width": color_img.width,
            "height": color_img.height,
            "has_alpha": color_img.mode == "RGBA",
        }
        if normal_img is not None:
            n_path = self.out_dir / f"{key}_normal.png"
            normal_img.save(n_path, "PNG", optimize=True)
            entry["normal"] = str(n_path.resolve())
        if color_img.mode == "RGBA":
            entry["alpha"] = str(c_path.resolve())
        if note:
            entry["note"] = note
        self.manifest[key] = entry

    # =======================================================================
    # PART 1: ALL 20 REAL-PHOTO SIGNS (SGN_01 .. SGN_20 + SGN_07 circle)
    # =======================================================================

    def gen_sgn01(self) -> Image.Image:
        """SGN_01: 1024x1372 E-bike modification notice (9 body lines + 2 sig lines)."""
        w, h = 1024, 1372
        img = Image.new("RGB", (w, h), hex_to_rgb("#1278C4"))
        d = ImageDraw.Draw(img)
        lines = [
            "\u3000\u3000根据《广州市电动",
            "自行车管理规定》及我",
            "校《关于开展校园违规",
            "改装电动自行车清查行",
            "动的通知》，改装、拼",
            "装电动自行车不得在校",
            "园内行驶、停放，谢绝",
            "入校。违规车辆将被统",
            "一迁移和集中停放。",
        ]
        font_body, sw_body = self.font("cjk_bold", 82)
        font_sig, sw_sig = self.font("cjk_bold", 66)
        max_w = max(
            d.textbbox((0, 0), ln, font=font_body, stroke_width=sw_body)[2]
            - d.textbbox((0, 0), ln, font=font_body, stroke_width=sw_body)[0]
            for ln in lines
        )
        x_left = max(64, int(round((w - max_w) / 2.0)))
        y = 78
        line_h = 112
        txt_white = (242, 245, 248)
        for ln in lines:
            d.text(
                (x_left, y),
                ln,
                font=font_body,
                fill=txt_white,
                stroke_width=sw_body,
                stroke_fill=txt_white if sw_body > 0 else None,
            )
            y += line_h
        sig1 = "保卫处示"
        sig2 = "2026年12月7日"
        x_right = w - x_left
        bb1 = d.textbbox((0, 0), sig1, font=font_sig, stroke_width=sw_sig)
        d.text(
            (x_right - (bb1[2] - bb1[0]) - 56, y + 36),
            sig1,
            font=font_sig,
            fill=txt_white,
            stroke_width=sw_sig,
            stroke_fill=txt_white if sw_sig > 0 else None,
        )
        bb2 = d.textbbox((0, 0), sig2, font=font_sig, stroke_width=sw_sig)
        d.text(
            (x_right - (bb2[2] - bb2[0]), y + 124),
            sig2,
            font=font_sig,
            fill=txt_white,
            stroke_width=sw_sig,
            stroke_fill=txt_white if sw_sig > 0 else None,
        )

        w_img, rough = apply_sign_weathering(
            img, seed=101, grime=0.08, edge_wear=0.10, sun_fade=0.012, streaks=0.07, rough_base=0.44
        )
        self.save_sign("tex_sgn01_ebike_mod_notice", w_img, rough)
        return w_img

    def gen_sgn02(self) -> Image.Image:
        """SGN_02: 1024x1548 A-frame no-pass sign (top 18% weathered white + bottom 82% deep blue)."""
        w, h = 1024, 1548
        split_y = int(h * 0.18)
        img = Image.new("RGB", (w, h), hex_to_rgb("#0A5BA6"))
        d = ImageDraw.Draw(img)

        d.rectangle((0, 0, w, split_y), fill=hex_to_rgb("#CCC8BC"))
        arr = np.asarray(img, dtype=np.float32)
        n1 = stretch_field(tileable_noise(w, w, 1.8, 12.0, seed=202)[:split_y, :], 3.0, 97.0)
        n2 = stretch_field(tileable_noise(w, w, 10.0, 56.0, seed=203)[:split_y, :], 3.0, 97.0)
        n3 = stretch_field(tileable_noise(w, w, 38.0, 180.0, seed=204)[:split_y, :], 3.0, 97.0)
        n_drip = stretch_field(
            tileable_noise(w, w, 6.0, 44.0, seed=205, aniso_x=0.22, aniso_y=3.6)[:split_y, :], 4.0, 96.0
        )
        n_peel_src = stretch_field(tileable_noise(w, w, 4.5, 28.0, seed=206)[:split_y, :], 3.0, 97.0)
        yy_top = np.linspace(0.0, 1.0, split_y, dtype=np.float32)[:, None]

        mottle = n1 * 0.54 + n2 * 0.30 + n3 * 0.16
        arr[:split_y] += (n1[..., None] - 0.5) * 34.0 + (n3[..., None] - 0.5) * 14.0
        grime_col = np.array([128.0, 124.0, 116.0], dtype=np.float32)
        dirty_top = np.clip((mottle - 0.44) * 0.90, 0.0, 0.44)
        arr[:split_y] = arr[:split_y] * (1.0 - dirty_top[..., None]) + grime_col * dirty_top[..., None]

        peel_field = n_peel_src * 0.64 + n2 * 0.26 + n3 * 0.10
        peel_mask = np.clip((peel_field - 0.64) * 8.5, 0.0, 1.0)
        peel_deep = np.clip((peel_field - 0.76) * 9.5, 0.0, 1.0)
        peel_edge = np.exp(-(((peel_field - 0.65) / 0.020) ** 2))
        primer_col = np.array([154.0, 158.0, 160.0], dtype=np.float32)
        zinc_col = np.array([118.0, 123.0, 127.0], dtype=np.float32)
        arr[:split_y] = arr[:split_y] * (1.0 - peel_mask[..., None] * 0.70) + primer_col * (peel_mask[..., None] * 0.70)
        arr[:split_y] = arr[:split_y] * (1.0 - peel_deep[..., None] * 0.72) + zinc_col * (peel_deep[..., None] * 0.72)
        arr[:split_y] -= peel_edge[..., None] * 24.0

        drip_mask = np.clip((n_drip - 0.48) * 2.0, 0.0, 0.64) * (0.25 + 0.75 * (1.0 - yy_top * 0.75))
        drip_col = np.array([106.0, 100.0, 91.0], dtype=np.float32)
        arr[:split_y] = arr[:split_y] * (1.0 - drip_mask[..., None] * 0.52) + drip_col * (drip_mask[..., None] * 0.52)

        top_rim = np.clip(1.0 - yy_top / 0.16, 0.0, 1.0) * (0.35 + 0.65 * n2)
        rim_col = np.array([102.0, 91.0, 78.0], dtype=np.float32)
        arr[:split_y] = arr[:split_y] * (1.0 - top_rim[..., None] * 0.62) + rim_col * (top_rim[..., None] * 0.62)

        seam_dist = np.arange(h, dtype=np.float32) - split_y
        seam_band = np.exp(-((seam_dist / 5.5) ** 2))[:, None]
        arr -= seam_band[:, :, None] * 38.0
        img = Image.fromarray(clamp_u8(arr), mode="RGB")
        d = ImageDraw.Draw(img)

        lines = ["无校园牌证", "及配送外卖", "电动自行车", "禁止入校"]
        font, sw = self.font("cjk_heavy", 178)
        top_pad = split_y + 95
        bot_pad = h - 95
        step = (bot_pad - top_pad) / 4.0
        txt_white = (245, 248, 251)
        for i, ln in enumerate(lines):
            cy = top_pad + (i + 0.5) * step
            extra = 38.0 if len(ln) == 4 else 6.0
            draw_spaced_centered_text(d, w / 2.0, cy, ln, font, txt_white, extra_spacing=extra, stroke_width=sw)

        w_img, rough = apply_sign_weathering(
            img, seed=102, grime=0.075, edge_wear=0.11, sun_fade=0.006, streaks=0.075, rough_base=0.58
        )
        r_arr = np.asarray(rough, dtype=np.float32) / 255.0
        top_r = np.clip(0.76 + 0.14 * dirty_top + 0.10 * drip_mask - 0.24 * peel_mask - 0.10 * peel_deep, 0.42, 0.94)
        r_arr[:split_y] = top_r
        rough = Image.fromarray(clamp_u8(r_arr * 255.0), mode="L")
        self.save_sign("tex_sgn02_no_pass_aframe", w_img, rough)
        return w_img

    def gen_sgn03(self) -> Image.Image:
        """SGN_03: 1024x1260 Faded cyan-blue Tonggao five-vehicle ban notice."""
        w, h = 1024, 1260
        bg = hex_to_rgb("#578B9E")
        border_col = hex_to_rgb("#D8ECEF")
        txt_col = hex_to_rgb("#EAF4F7")
        img = Image.new("RGB", (w, h), bg)
        d = ImageDraw.Draw(img)

        d.rounded_rectangle((36, 36, w - 36, h - 36), radius=18, outline=border_col, width=7)

        font_title, sw_title = self.font("cjk_bold", 96)
        draw_spaced_centered_text(d, w / 2.0, 148, "通  告", font_title, txt_col, extra_spacing=24.0, stroke_width=sw_title)

        font_body, sw_body = self.font("cjk_bold", 78)
        body_lines = [
            "\u3000\u3000华南农业大学属于",
            "广州市“五类车”禁行",
            "区域，校园禁止“五类",
            "车”入校行驶和停放，",
            "违者移送公安机关依法",
            "处理。",
        ]
        max_w = max(
            d.textbbox((0, 0), ln, font=font_body, stroke_width=sw_body)[2]
            - d.textbbox((0, 0), ln, font=font_body, stroke_width=sw_body)[0]
            for ln in body_lines
        )
        x0 = max(76, int(round((w - max_w) / 2.0)))
        y = 260
        for ln in body_lines:
            d.text(
                (x0, y),
                ln,
                font=font_body,
                fill=txt_col,
                stroke_width=sw_body,
                stroke_fill=txt_col if sw_body > 0 else None,
            )
            y += 120

        font_sig, sw_sig = self.font("cjk_bold", 66)
        sig = "华南农业大学"
        bb = d.textbbox((0, 0), sig, font=font_sig, stroke_width=sw_sig)
        d.text(
            (w - x0 - (bb[2] - bb[0]), h - 188),
            sig,
            font=font_sig,
            fill=txt_col,
            stroke_width=sw_sig,
            stroke_fill=txt_col if sw_sig > 0 else None,
        )

        w_img, rough = apply_sign_weathering(img, seed=103, grime=0.14, edge_wear=0.12, sun_fade=0.10, streaks=0.12)
        self.save_sign("tex_sgn03_tonggao_wuleiche", w_img, rough)
        return w_img

    def gen_sgn04(self) -> Image.Image:
        """SGN_04: 768x1240 Yellow triangle warning + Dormitory zone slow down."""
        w, h = 768, 1240
        split_y = int(h * 0.56)
        img = Image.new("RGB", (w, h), hex_to_rgb("#ECECE6"))
        d = ImageDraw.Draw(img)

        d.rectangle((0, split_y, w, h), fill=hex_to_rgb("#D4D82F"))

        blk = hex_to_rgb("#181A19")
        d.rectangle((14, 14, w - 14, h - 14), outline=blk, width=14)
        d.line((14, split_y, w - 14, split_y), fill=blk, width=12)

        cx = w / 2.0
        top_pt = (cx, 108)
        bl_pt = (118, split_y - 92)
        br_pt = (w - 118, split_y - 92)
        d.polygon([top_pt, br_pt, bl_pt], fill=blk)
        rad_out = 28
        for px, py in [top_pt, bl_pt, br_pt]:
            d.ellipse((px - rad_out, py - rad_out, px + rad_out, py + rad_out), fill=blk)
        d.line([top_pt, bl_pt, br_pt, top_pt], fill=blk, width=rad_out * 2, joint="curve")

        tri_yellow = hex_to_rgb("#E2DF2C")
        shrink = 0.81
        centroid_y = (top_pt[1] + bl_pt[1] + br_pt[1]) / 3.0
        in_pts = [
            (cx + (px - cx) * shrink, centroid_y + (py - centroid_y) * shrink)
            for px, py in [top_pt, br_pt, bl_pt]
        ]
        d.polygon(in_pts, fill=tri_yellow)

        ex_top = 248
        ex_bot = 450
        d.polygon(
            [(cx - 32, ex_top), (cx + 32, ex_top), (cx + 20, ex_bot), (cx - 20, ex_bot)],
            fill=blk,
        )
        d.ellipse((cx - 32, ex_top - 18, cx + 32, ex_top + 22), fill=blk)
        d.ellipse((cx - 20, ex_bot - 14, cx + 20, ex_bot + 16), fill=blk)
        dot_cy = 516
        d.ellipse((cx - 28, dot_cy - 28, cx + 28, dot_cy + 28), fill=blk)

        font_l1, sw1 = self.font("cjk_heavy", 114)
        font_l2, sw2 = self.font("cjk_heavy", 128)
        draw_spaced_centered_text(d, cx, split_y + 165, "学生宿舍区", font_l1, blk, extra_spacing=6.0, stroke_width=sw1)
        draw_spaced_centered_text(d, cx, split_y + 365, "减速慢行", font_l2, blk, extra_spacing=24.0, stroke_width=sw2)

        w_img, rough = apply_sign_weathering(img, seed=104, grime=0.12, edge_wear=0.14, sun_fade=0.05, streaks=0.10)
        self.save_sign("tex_sgn04_dorm_slow_warn", w_img, rough)
        return w_img

    def gen_sgn05(self) -> Image.Image:
        """SGN_05: 768x1136 Helmet notice with wavy teal border & vertical RTL 2 columns."""
        w, h = 768, 1136
        bg = np.array(hex_to_rgb("#D8E5DD"), dtype=np.float32)
        wave_col = np.array(hex_to_rgb("#6AB7AE"), dtype=np.float32)
        wave_dark = np.array(hex_to_rgb("#4B968D"), dtype=np.float32)
        txt_col = hex_to_rgb("#1B4B6B")

        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        pad_x, pad_y = 76.0, 82.0
        dx = np.maximum(np.abs(xx - w / 2.0) - (w / 2.0 - pad_x), 0.0)
        dy = np.maximum(np.abs(yy - h / 2.0) - (h / 2.0 - pad_y), 0.0)
        dist_out = np.sqrt(dx * dx + dy * dy)
        ang = np.arctan2(yy - h / 2.0, xx - w / 2.0)
        wave = 16.0 * np.sin(ang * 14.0) + 7.0 * np.cos(ang * 22.0 + 0.8)
        edge = dist_out + wave

        canvas = np.broadcast_to(bg, (h, w, 3)).copy()
        m_border = np.clip((edge - 6.0) / 8.0, 0.0, 1.0)
        canvas = canvas * (1.0 - m_border[..., None]) + wave_col[None, None, :] * m_border[..., None]
        m_outer = np.clip((edge - 46.0) / 14.0, 0.0, 1.0)
        canvas = canvas * (1.0 - m_outer[..., None]) + wave_dark[None, None, :] * m_outer[..., None]
        m_line = np.exp(-((edge - 14.0) / 3.5) ** 2) * 0.45
        canvas = canvas * (1.0 - m_line[..., None]) + 245.0 * m_line[..., None]

        img = Image.fromarray(clamp_u8(canvas), mode="RGB")
        d = ImageDraw.Draw(img)

        font_col, sw_col = self.font("cjk_heavy", 128)
        draw_vertical_column(d, w * 0.67, 110, 955, "骑车未戴头盔", font_col, txt_col, stroke_width=sw_col)
        draw_vertical_column(d, w * 0.33, 110, 955, "不得进入校园", font_col, txt_col, stroke_width=sw_col)

        font_foot, sw_foot = self.font("cjk_bold", 40)
        draw_centered_text(d, w * 0.56, h - 102, "华南农业大学保卫处", font_foot, txt_col, stroke_width=sw_foot)

        w_img, rough = apply_sign_weathering(
            img, seed=105, grime=0.11, edge_wear=0.11, sun_fade=0.05, streaks=0.09, rivets=False
        )
        self.save_sign("tex_sgn05_helmet_notice", w_img, rough)
        return w_img

    def gen_sgn06(self) -> Image.Image:
        """SGN_06: 384x2048 Green directional strip (upper: 非机动车道入口 <- | lower: 人行方向 ->)."""
        w, h = 384, 2048
        bg = hex_to_rgb("#1A8C50")
        white = (255, 255, 255)
        img = Image.new("RGB", (w, h), bg)
        d = ImageDraw.Draw(img)

        d.rectangle((14, 14, w - 14, h - 14), outline=white, width=8)
        split_y = 1135
        d.line((14, split_y, w - 14, split_y), fill=white, width=10)

        font_up, sw_up = self.font("cjk_heavy", 120)
        draw_vertical_column(d, w / 2.0, 52, 944, "非机动车道入口", font_up, white, stroke_width=sw_up)
        draw_arrow_left(d, w / 2.0, 1038, length=240, thickness=54, head_len=92, head_w=126, fill=white)

        font_dn, sw_dn = self.font("cjk_heavy", 162)
        draw_vertical_column(d, w / 2.0, split_y + 48, 1830, "人行方向", font_dn, white, stroke_width=sw_dn)
        draw_arrow_right(d, w / 2.0, 1930, length=240, thickness=54, head_len=92, head_w=126, fill=white)

        w_img, rough = apply_sign_weathering(
            img, seed=106, grime=0.10, edge_wear=0.10, sun_fade=0.04, streaks=0.08, rivets=False
        )
        self.save_sign("tex_sgn06_green_dir_strip", w_img, rough)
        return w_img

    def gen_sgn07(self) -> Tuple[Image.Image, Image.Image]:
        """SGN_07: 320x1024 vertical 人行入口 + 512x512 green circle 入口."""
        w, h = 320, 1024
        bg = hex_to_rgb("#1A8C50")
        white = (255, 255, 255)
        img = Image.new("RGB", (w, h), bg)
        d = ImageDraw.Draw(img)
        d.rectangle((14, 14, w - 14, h - 14), outline=white, width=8)
        font, sw = self.font("cjk_heavy", 180)
        draw_vertical_column(d, w / 2.0, 52, h - 52, "人行入口", font, white, stroke_width=sw)
        w_img, rough = apply_sign_weathering(
            img, seed=107, grime=0.09, edge_wear=0.09, sun_fade=0.04, streaks=0.07, rivets=False
        )
        self.save_sign("tex_sgn07_ped_entry", w_img, rough)

        cw = 512
        cimg = Image.new("RGBA", (cw, cw), (0, 0, 0, 0))
        cd = ImageDraw.Draw(cimg)
        cd.ellipse((16, 16, cw - 16, cw - 16), fill=(*bg, 255))
        cd.ellipse((36, 36, cw - 36, cw - 36), outline=(255, 255, 255, 255), width=16)
        cfont, csw = self.font("cjk_heavy", 152)
        draw_spaced_centered_text(
            cd, cw / 2.0, cw / 2.0, "入口", cfont, (255, 255, 255, 255), extra_spacing=12.0, stroke_width=csw
        )
        wc_img, c_rough = apply_sign_weathering(
            cimg, seed=108, grime=0.08, edge_wear=0.04, sun_fade=0.04, streaks=0.05, rivets=False
        )
        self.save_sign("tex_sgn07_entry_circle", wc_img, c_rough)
        return w_img, wc_img

    def gen_sgn08(self) -> Image.Image:
        """SGN_08: 2048x256 Boom strip 一车一杆，损坏赔偿800元."""
        w, h = 2048, 256
        bg = hex_to_rgb("#217A4A")
        img = Image.new("RGB", (w, h), bg)
        d = ImageDraw.Draw(img)
        d.rectangle((8, 8, w - 8, h - 8), outline=(210, 232, 220), width=4)
        font, sw = self.font("cjk_heavy", 148)
        draw_centered_text(
            d, w / 2.0, h / 2.0, "一车一杆，损坏赔偿800元", font, (255, 255, 255), stroke_width=sw, stroke_fill=(255, 255, 255)
        )
        w_img, rough = apply_sign_weathering(
            img, seed=109, grime=0.11, edge_wear=0.10, sun_fade=0.05, streaks=0.06, rivets=False
        )
        self.save_sign("tex_sgn08_boom_800yuan", w_img, rough)
        return w_img

    def gen_sgn09(self) -> Image.Image:
        """SGN_09: 256x1536 West swipe post stickers (↑↑请刷卡↑↑ x2 + ↑ 入闸请刷卡)."""
        w, h = 256, 1536
        post_dark = (34, 38, 37)
        green = hex_to_rgb("#1B8A50")
        white = (255, 255, 255)
        img = Image.new("RGB", (w, h), post_dark)
        d = ImageDraw.Draw(img)

        font_sm, sw_sm = self.font("cjk_heavy", 42)
        for y0 in (24, 178):
            y1 = y0 + 120
            d.rounded_rectangle((12, y0, w - 12, y1), radius=8, fill=green, outline=white, width=4)
            cy = (y0 + y1) / 2.0
            for ax in (30, 50, w - 50, w - 30):
                draw_arrow_up(d, ax, cy, length=56, thickness=7, head_len=20, head_w=18, fill=white)
            draw_centered_text(d, w / 2.0, cy, "请刷卡", font_sm, white, stroke_width=sw_sm, stroke_fill=white)

        my0, my1 = 344, h - 22
        d.rounded_rectangle((14, my0, w - 14, my1), radius=10, fill=green, outline=white, width=6)
        draw_arrow_up(d, w / 2.0, my0 + 110, length=154, thickness=40, head_len=64, head_w=98, fill=white)
        d.line((28, my0 + 216, w - 28, my0 + 216), fill=white, width=5)

        font_big, sw_big = self.font("cjk_heavy", 146)
        draw_vertical_column(d, w / 2.0, my0 + 240, my1 - 36, "入闸请刷卡", font_big, white, stroke_width=sw_big)

        w_img, rough = apply_sign_weathering(
            img, seed=110, grime=0.11, edge_wear=0.10, sun_fade=0.05, streaks=0.08, rivets=False
        )
        self.save_sign("tex_sgn09_swipe_post_west", w_img, rough)
        return w_img

    def gen_sgn10(self) -> Image.Image:
        """SGN_10: 512x256 East black reader post green sticker 请刷卡."""
        w, h = 512, 256
        bg = hex_to_rgb("#216A47")
        fg = hex_to_rgb("#EAEAEA")
        img = Image.new("RGB", (w, h), bg)
        d = ImageDraw.Draw(img)
        d.rectangle((10, 10, w - 10, h - 10), outline=(185, 210, 196), width=5)
        font, sw = self.font("cjk_heavy", 126)
        draw_spaced_centered_text(d, w / 2.0, h / 2.0, "请刷卡", font, fg, extra_spacing=18.0, stroke_width=sw)
        w_img, rough = apply_sign_weathering(
            img, seed=111, grime=0.13, edge_wear=0.12, sun_fade=0.06, streaks=0.08, rivets=False
        )
        self.save_sign("tex_sgn10_reader_black", w_img, rough)
        return w_img

    def gen_sgn11(self) -> Image.Image:
        """SGN_11: 1024x256 Weathered warm dirty off-white blow-molded HDPE water barrier with red text 华农 保卫."""
        w, h = 1024, 256
        bg = hex_to_rgb("#C7C1B4")
        red = hex_to_rgb("#A32828")
        img = Image.new("RGB", (w, h), bg)
        d = ImageDraw.Draw(img)
        font, sw = self.font("cjk_heavy", 146)
        draw_spaced_centered_text(d, w / 2.0, h / 2.0, "华农 保卫", font, red, extra_spacing=24.0, stroke_width=sw)

        arr = np.asarray(img, dtype=np.float32)
        n_low = stretch_field(tileable_noise(w, w, 2.0, 12.0, seed=1121)[:h, :], 3.0, 97.0)
        n_med = stretch_field(tileable_noise(w, w, 10.0, 52.0, seed=1122)[:h, :], 3.0, 97.0)
        n_scuff = stretch_field(
            tileable_noise(w, w, 14.0, 95.0, seed=1123, aniso_x=4.8, aniso_y=0.22)[:h, :], 3.0, 97.0
        )
        n_fine = stretch_field(tileable_noise(w, w, 45.0, 210.0, seed=1124)[:h, :], 3.0, 97.0)
        n_drip = stretch_field(
            tileable_noise(w, w, 6.0, 42.0, seed=1125, aniso_x=0.22, aniso_y=3.6)[:h, :], 3.0, 97.0
        )

        yy = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
        xx = np.linspace(0.0, 1.0, w, dtype=np.float32)[None, :]
        edge_x = np.minimum(xx, 1.0 - xx)
        edge_y = np.minimum(yy, 1.0 - yy)
        corner_mask = np.clip(1.0 - np.sqrt((edge_x / 0.14) ** 2 + (edge_y / 0.34) ** 2), 0.0, 1.0)
        seam_rim = np.clip(1.0 - np.minimum(edge_x / 0.045, edge_y / 0.11), 0.0, 1.0)

        dust_pat = np.clip(0.28 + 0.48 * n_low + 0.24 * n_med, 0.0, 1.0)
        dust_col = np.array([150.0, 144.0, 134.0], dtype=np.float32)
        arr = arr * (1.0 - dust_pat[..., None] * 0.24) + dust_col * (dust_pat[..., None] * 0.24)
        arr += (n_fine[..., None] - 0.5) * 10.0

        scuff_patch = np.clip((n_low - 0.36) * 2.2, 0.0, 1.0)
        pale_scrape = np.clip((n_scuff - 0.80) * 4.2, 0.0, 0.34) * scuff_patch
        dark_rub = np.clip((0.16 - n_scuff) * 4.5, 0.0, 0.42) * scuff_patch
        arr = arr * (1.0 - pale_scrape[..., None]) + np.array([206.0, 200.0, 190.0]) * pale_scrape[..., None]
        arr = arr * (1.0 - dark_rub[..., None] * 0.56) + np.array([62.0, 58.0, 54.0]) * (dark_rub[..., None] * 0.56)

        edge_grime = np.clip(
            seam_rim * (0.45 + 0.55 * n_med) * 0.52 + corner_mask * (0.5 + 0.5 * n_med) * 0.48, 0.0, 0.65
        )
        arr = arr * (1.0 - edge_grime[..., None]) + np.array([56.0, 53.0, 48.0]) * edge_grime[..., None]

        top_drip = np.clip(1.0 - yy / 0.26, 0.0, 1.0) * np.clip((n_drip - 0.46) * 1.9, 0.0, 0.52)
        arr = arr * (1.0 - top_drip[..., None] * 0.42) + np.array([94.0, 88.0, 78.0]) * (top_drip[..., None] * 0.42)

        bot_mud = np.clip((yy - 0.58) / 0.42, 0.0, 1.0) ** 1.35 * (0.28 + 0.72 * (n_med * 0.6 + n_fine * 0.4))
        mud_col = np.array([52.0, 47.0, 41.0], dtype=np.float32)
        arr = arr * (1.0 - bot_mud[..., None] * 0.66) + mud_col * (bot_mud[..., None] * 0.66)

        w_img = Image.fromarray(clamp_u8(arr), mode="RGB")
        rough = np.clip(
            0.37 + 0.09 * n_low + 0.05 * n_fine + 0.16 * dark_rub + 0.22 * edge_grime + 0.36 * bot_mud,
            0.34,
            0.92,
        )
        rough_img = Image.fromarray(clamp_u8(rough * 255.0), mode="L")
        self.save_sign("tex_sgn11_white_barrier_hnbw", w_img, rough_img)
        return w_img

    def gen_white_water_barrier_plain(self) -> None:
        """1024x1024 Weathered dirty off-white blow-molded HDPE water barrier body."""
        w, h = 1024, 1024
        base_rgb = np.array(hex_to_rgb("#C8C2B6"), dtype=np.float32)

        n_peel = stretch_field(tileable_noise(h, w, 36.0, 220.0, seed=1141), 3.0, 97.0)
        n_low = stretch_field(tileable_noise(h, w, 1.5, 9.0, seed=1142), 3.0, 97.0)
        n_mud = stretch_field(tileable_noise(h, w, 8.0, 52.0, seed=1143), 3.0, 97.0)
        n_scuff = stretch_field(tileable_noise(h, w, 12.0, 88.0, seed=1144, aniso_x=4.8, aniso_y=0.22), 3.0, 97.0)
        n_drip = stretch_field(tileable_noise(h, w, 4.0, 36.0, seed=1145, aniso_x=0.26, aniso_y=4.0), 3.0, 97.0)
        n_spray = stretch_field(tileable_noise(h, w, 28.0, 150.0, seed=1146), 3.0, 97.0)

        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        yn = yy / h
        xn = xx / w

        rgb = np.broadcast_to(base_rgb, (h, w, 3)).copy()
        rgb += (n_low[..., None] - 0.5) * 22.0 + (n_peel[..., None] - 0.5) * 9.0
        bump = np.full((h, w), 0.54, dtype=np.float32) + (n_peel - 0.5) * 0.08

        shoulder = np.exp(-((yy - 185.0) / 22.0) ** 2)
        lower_lip = np.exp(-((yy - 760.0) / 20.0) ** 2)
        bump -= shoulder * 0.16 + lower_lip * 0.14
        seam_dirt = np.clip((shoulder * 0.45 + lower_lip * 0.40) * (0.4 + 0.6 * n_mud), 0.0, 0.55)
        rgb = rgb * (1.0 - seam_dirt[..., None]) + np.array([82.0, 78.0, 71.0]) * seam_dirt[..., None]

        top_drip = np.clip(1.0 - yn / 0.42, 0.0, 1.0) * np.clip((n_drip - 0.48) * 1.9, 0.0, 0.48)
        rgb = rgb * (1.0 - top_drip[..., None] * 0.36) + np.array([112.0, 106.0, 96.0]) * (top_drip[..., None] * 0.36)

        edge_d = np.minimum(np.minimum(xn, 1.0 - xn), np.minimum(yn, 1.0 - yn))
        edge_rub = np.clip(1.0 - edge_d / 0.08, 0.0, 1.0) ** 1.4 * (0.35 + 0.65 * n_mud)
        scuff_zone = np.clip((n_low - 0.38) * 2.2, 0.0, 1.0) * np.clip((yn - 0.18) / 0.18, 0.0, 1.0)
        dark_scuff = np.clip((0.18 - n_scuff) * 4.5, 0.0, 0.48) * scuff_zone
        rub_total = np.clip(edge_rub * 0.46 + dark_scuff * 0.58, 0.0, 0.66)
        rgb = rgb * (1.0 - rub_total[..., None]) + np.array([56.0, 53.0, 49.0]) * rub_total[..., None]
        bump -= dark_scuff * 0.08

        mud_field = n_mud * 0.55 + n_spray * 0.30 + n_peel * 0.15
        bot_mask = np.clip((yn - 0.64) / 0.36, 0.0, 1.0) ** 1.40
        fine_spray = np.clip((yn - 0.50) / 0.50, 0.0, 1.0) ** 1.6 * np.clip(
            (n_spray * 0.65 + n_mud * 0.35 - 0.58) * 2.2, 0.0, 0.52
        )
        mud_amt = np.clip(bot_mask * (0.30 + 0.70 * mud_field) + fine_spray * 0.42, 0.0, 0.76)
        mud_col = np.array([58.0, 53.0, 46.0], dtype=np.float32) * (0.75 + 0.25 * n_low[..., None])
        rgb = rgb * (1.0 - mud_amt[..., None]) + mud_col * mud_amt[..., None]

        body_rough = np.clip(0.37 + 0.09 * n_low + 0.06 * n_peel + 0.14 * seam_dirt + 0.16 * rub_total, 0.36, 0.62)
        rough = np.clip(body_rough * (1.0 - mud_amt) + (0.78 + 0.14 * mud_field) * mud_amt, 0.36, 0.92)
        bump_clamped = np.clip(bump, 0.0, 1.0)
        normal_img = height_to_normal_map(bump_clamped, strength=3.6, tileable=True)

        self.save_pbr(
            "tex_white_water_barrier",
            Image.fromarray(clamp_u8(rgb), "RGB"),
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump_clamped * 255.0), "L"),
            normal_img=normal_img,
        )

    def _make_red_water_barrier_base(
        self, seed: int, with_text: bool
    ) -> Tuple[Image.Image, Image.Image, Image.Image, Image.Image]:
        """1024x1024 Blow-molded sun-weathered crimson-rose HDPE water barrier."""
        w, h = 1024, 1024
        base_rgb = np.array(hex_to_rgb("#B21B42"), dtype=np.float32)

        n_peel = stretch_field(tileable_noise(h, w, 36.0, 220.0, seed + 1), 3.0, 97.0)
        n_low = stretch_field(tileable_noise(h, w, 1.5, 9.5, seed + 2), 3.0, 97.0)
        n_mud = stretch_field(tileable_noise(h, w, 8.0, 56.0, seed + 3), 3.0, 97.0)
        n_scuff = stretch_field(tileable_noise(h, w, 14.0, 105.0, seed + 4, aniso_x=5.2, aniso_y=0.20), 3.0, 97.0)
        n_splat = stretch_field(tileable_noise(h, w, 28.0, 150.0, seed + 5), 3.0, 97.0)

        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        yn = yy / h

        sun_grad = np.clip(1.0 - yn / 0.42, 0.0, 1.0)
        rgb = np.broadcast_to(base_rgb, (h, w, 3)).copy()
        rgb += sun_grad[..., None] * np.array([16.0, 12.0, 12.0], dtype=np.float32)
        rgb += (n_low[..., None] - 0.5) * 20.0 + (n_peel[..., None] - 0.5) * 9.0
        bump = np.full((h, w), 0.52, dtype=np.float32) + (n_peel - 0.5) * 0.065

        shoulder = np.exp(-((yy - 165.0) / 26.0) ** 2)
        bump -= shoulder * 0.17
        rgb -= shoulder[..., None] * 24.0

        recess_all = np.zeros((h, w), dtype=np.float32)
        rim_gloss = np.zeros((h, w), dtype=np.float32)
        for cx in (220.0, 512.0, 804.0):
            dist = ((xx - cx) / 96.0) ** 2 + ((yy - 410.0) / 110.0) ** 2
            m = np.clip(1.0 - dist, 0.0, 1.0)
            recess = np.clip(m * 4.5, 0.0, 1.0)
            recess_all = np.maximum(recess_all, recess)
            bump -= recess * 0.27
            rgb -= recess[..., None] * 32.0
            rim_hl = np.exp(-((dist - 1.0) / 0.14) ** 2)
            rim_gloss = np.maximum(rim_gloss, rim_hl)
            bump += rim_hl * 0.10
            rgb += rim_hl[..., None] * 16.0

        chev_mask = np.zeros((h, w), dtype=np.float32)
        for cx in (170.0, 398.0, 626.0, 854.0):
            dy = np.abs(yy - 735.0)
            chev_x = cx + 42.0 - 0.65 * dy
            in_y = (dy < 86.0).astype(np.float32)
            bar = np.exp(-((xx - chev_x) / 14.0) ** 2) * in_y
            chev_mask = np.maximum(chev_mask, bar)
            bump += bar * 0.24
            rgb += bar[..., None] * 20.0

        dust_recess = (recess_all * 0.28 + shoulder * 0.26) * (0.4 + 0.6 * n_mud)
        dust_col = np.array([82.0, 72.0, 66.0], dtype=np.float32)
        rgb = rgb * (1.0 - dust_recess[..., None]) + dust_col * dust_recess[..., None]

        mid_band = np.clip((yn - 0.22) / 0.18, 0.0, 1.0) * np.clip((0.94 - yn) / 0.14, 0.0, 1.0)
        scuff_patch = np.clip((n_low - 0.34) * 2.1, 0.0, 1.0)
        pale_scrapes = np.clip((n_scuff - 0.80) * 4.5, 0.0, 0.42) * mid_band * scuff_patch
        dark_scrapes = np.clip((0.16 - n_scuff) * 4.8, 0.0, 0.46) * mid_band * scuff_patch
        rgb = rgb * (1.0 - pale_scrapes[..., None]) + np.array([202.0, 134.0, 146.0]) * pale_scrapes[..., None]
        rgb = rgb * (1.0 - dark_scrapes[..., None] * 0.65) + np.array([44.0, 24.0, 28.0]) * (dark_scrapes[..., None] * 0.65)
        bump -= (pale_scrapes + dark_scrapes) * 0.08

        mud_field = n_mud * 0.56 + n_splat * 0.30 + n_peel * 0.14
        bot_mask = np.clip((yy - 680.0) / 344.0, 0.0, 1.0) ** 1.38
        fine_spray = np.clip((yy - 540.0) / 484.0, 0.0, 1.0) ** 1.6 * np.clip(
            (n_splat * 0.62 + n_mud * 0.38 - 0.56) * 2.4, 0.0, 0.58
        )
        mud_amt = np.clip(bot_mask * (0.36 + 0.64 * mud_field) + fine_spray * 0.46, 0.0, 0.80)
        black_mud = np.array([38.0, 35.0, 31.0], dtype=np.float32)
        brown_mud = np.array([76.0, 64.0, 52.0], dtype=np.float32)
        mud_col = black_mud * (0.58 + 0.42 * n_low[..., None]) + brown_mud * (0.42 - 0.42 * n_low[..., None])
        rgb = rgb * (1.0 - mud_amt[..., None]) + mud_col * mud_amt[..., None]

        img = Image.fromarray(clamp_u8(rgb), mode="RGB")

        if with_text:
            d = ImageDraw.Draw(img)
            txt_col = hex_to_rgb("#ECEAE6")
            draw_arrow_right(d, w * 0.50, 96, length=310, thickness=44, head_len=84, head_w=108, fill=txt_col)
            font_v, sw_v = self.font("cjk_heavy", 128)
            draw_vertical_column(d, w * 0.50, 225, 860, "华农保卫", font_v, txt_col, stroke_width=sw_v)
            img, _ = apply_sign_weathering(
                img, seed=seed + 50, grime=0.05, edge_wear=0.04, sun_fade=0.010, streaks=0.04, rivets=False, rough_base=0.38
            )

        gloss_zones = np.clip(sun_grad * 0.55 + rim_gloss * 0.75 + chev_mask * 0.65, 0.0, 1.0)
        body_rough = np.clip(
            0.44
            - 0.08 * gloss_zones
            + 0.06 * n_low
            + 0.04 * n_peel
            + 0.08 * dust_recess
            + 0.10 * (pale_scrapes + dark_scrapes),
            0.34,
            0.54,
        )
        rough = np.clip(body_rough * (1.0 - mud_amt) + (0.78 + 0.14 * n_mud) * mud_amt, 0.34, 0.92)
        rough_img = Image.fromarray(clamp_u8(rough * 255.0), mode="L")
        bump_clamped = np.clip(bump, 0.0, 1.0)
        bump_img = Image.fromarray(clamp_u8(bump_clamped * 255.0), mode="L")
        normal_img = height_to_normal_map(bump_clamped, strength=5.0, tileable=False)
        return img, rough_img, bump_img, normal_img

    def gen_sgn12(self) -> Image.Image:
        """SGN_12: tex_red_water_barrier_hnbw (1024x1024 with 华农/保卫 & shoulder arrow)."""
        img, rough, bump, normal = self._make_red_water_barrier_base(seed=1120, with_text=True)
        self.save_sign("tex_red_water_barrier_hnbw", img, rough, bump, normal=normal)
        return img

    def gen_sgn13(self) -> Image.Image:
        """SGN_13: 512x640 Wushan Police Station sticker."""
        w, h = 512, 640
        navy = hex_to_rgb("#1B2F5E")
        bg = hex_to_rgb("#EAECEF")
        cyan = hex_to_rgb("#158EC2")
        dark = hex_to_rgb("#141820")
        img = Image.new("RGB", (w, h), bg)
        d = ImageDraw.Draw(img)

        hdr_h = 148
        d.rectangle((0, 0, w, hdr_h), fill=navy)
        bx, by = 66, hdr_h // 2
        d.polygon(
            [(bx, by - 36), (bx + 28, by - 22), (bx + 24, by + 16), (bx, by + 38), (bx - 24, by + 16), (bx - 28, by - 22)],
            fill=(228, 198, 92),
            outline=(255, 255, 255),
        )
        d.ellipse((bx - 12, by - 12, bx + 12, by + 12), fill=(26, 72, 148))
        font_hdr, sw_hdr = self.font("cjk_bold", 66)
        draw_centered_text(d, w * 0.57, hdr_h / 2.0, "五山派出所", font_hdr, (255, 255, 255), stroke_width=sw_hdr)

        pill_box = (118, 186, w - 118, 258)
        d.rounded_rectangle(pill_box, radius=14, fill=navy)
        font_lbl, sw_lbl = self.font("cjk_bold", 46)
        draw_spaced_centered_text(d, w / 2.0, 222, "报警电话", font_lbl, (255, 255, 255), extra_spacing=10.0, stroke_width=sw_lbl)

        font_num, sw_num = self.font("latin_bold", 84)
        draw_centered_text(d, w / 2.0, 344, "85286072", font_num, dark, stroke_width=sw_num)
        draw_centered_text(d, w / 2.0, 460, "83120847", font_num, dark, stroke_width=sw_num)

        d.rectangle((0, h - 94, w, h), fill=cyan)
        d.line((0, h - 94, w, h - 94), fill=(255, 255, 255), width=4)

        w_img, rough = apply_sign_weathering(
            img, seed=113, grime=0.10, edge_wear=0.11, sun_fade=0.04, streaks=0.08, rivets=False
        )
        self.save_sign("tex_sgn13_police_sticker", w_img, rough)
        return w_img

    def gen_sgn14(self) -> Image.Image:
        """SGN_14: 1024x384 Street sign 华农泰山二路 / HUANONG TAISHAN 2 LU."""
        w, h = 1024, 384
        split_y = 262
        navy = hex_to_rgb("#2B4A73")
        white_band = hex_to_rgb("#E2E4E6")
        white = (255, 255, 255)
        dark = (34, 46, 62)

        img = Image.new("RGB", (w, h), navy)
        d = ImageDraw.Draw(img)
        d.rectangle((0, split_y, w, h), fill=white_band)
        d.rectangle((6, 6, w - 6, h - 6), outline=(210, 218, 226), width=4)

        font_zh, sw_zh = self.font("cjk_bold", 118)
        font_py, sw_py = self.font("latin_bold", 42)
        draw_spaced_centered_text(d, w / 2.0, 106, "华农泰山二路", font_zh, white, extra_spacing=12.0, stroke_width=sw_zh)
        draw_centered_text(d, w / 2.0, 214, "HUANONG TAISHAN 2 LU", font_py, (238, 242, 246), stroke_width=sw_py)

        cy = (split_y + h) / 2.0
        d.line((w // 2, split_y + 18, w // 2, h - 18), fill=(160, 166, 174), width=4)
        draw_arrow_left(d, 130, cy, length=130, thickness=18, head_len=40, head_w=46, fill=dark)
        draw_arrow_right(d, w - 130, cy, length=130, thickness=18, head_len=40, head_w=46, fill=dark)
        font_dir, sw_dir = self.font("cjk_bold", 50)
        font_en, sw_en = self.font("latin_bold", 38)
        draw_centered_text(d, 265, cy, "西", font_dir, dark, stroke_width=sw_dir)
        draw_centered_text(d, 340, cy + 2, "W", font_en, (88, 96, 108), stroke_width=sw_en)
        draw_centered_text(d, w - 265, cy, "东", font_dir, dark, stroke_width=sw_dir)
        draw_centered_text(d, w - 340, cy + 2, "E", font_en, (88, 96, 108), stroke_width=sw_en)

        w_img, rough = apply_sign_weathering(
            img, seed=114, grime=0.13, edge_wear=0.10, sun_fade=0.07, streaks=0.10, rivets=False
        )
        self.save_sign("tex_sgn14_taishan2_road", w_img, rough)
        return w_img

    def gen_sgn15(self) -> Image.Image:
        """SGN_15: 1024x768 Blue no-parking sign (red prohibition circle + 停 + 此处禁止停车)."""
        w, h = 1024, 768
        bg = hex_to_rgb("#0E94CE")
        c_bg = hex_to_rgb("#F2F4F5")
        red = hex_to_rgb("#C92A38")
        blk = (22, 24, 28)
        white = (255, 255, 255)

        img = Image.new("RGB", (w, h), bg)
        d = ImageDraw.Draw(img)

        cx, cy = w // 2, 300
        r_out = 216
        ring_w = 46
        d.ellipse((cx - r_out, cy - r_out, cx + r_out, cy + r_out), fill=c_bg)
        d.ellipse((cx - r_out, cy - r_out, cx + r_out, cy + r_out), outline=red, width=ring_w)

        font_ting, sw_ting = self.font("cjk_heavy", 224)
        draw_centered_text(d, cx, cy - 4, "停", font_ting, blk, stroke_width=max(3, sw_ting), stroke_fill=blk)

        off = int((r_out - ring_w * 0.45) * 0.7071)
        d.line((cx - off, cy - off, cx + off, cy + off), fill=red, width=38)

        font_sub, sw_sub = self.font("cjk_heavy", 124)
        draw_spaced_centered_text(d, w / 2.0, 628, "此处禁止停车", font_sub, white, extra_spacing=18.0, stroke_width=sw_sub)

        w_img, rough = apply_sign_weathering(img, seed=115, grime=0.10, edge_wear=0.10, sun_fade=0.05, streaks=0.08)
        self.save_sign("tex_sgn15_no_parking", w_img, rough)
        return w_img

    def gen_sgn16(self) -> Image.Image:
        """SGN_16: 768x1184 Exit bike lane (left vertical 非机动车道 | right huge 出/口 + ←)."""
        w, h = 768, 1184
        bg = hex_to_rgb("#0F93D1")
        white = (255, 255, 255)
        img = Image.new("RGB", (w, h), bg)
        d = ImageDraw.Draw(img)

        font_left, sw_left = self.font("cjk_heavy", 146)
        draw_vertical_column(d, 156, 86, h - 86, "非机动车道", font_left, white, stroke_width=sw_left)

        font_big, sw_big = self.font("cjk_heavy", 336)
        draw_centered_text(d, 514, 275, "出", font_big, white, stroke_width=max(4, sw_big), stroke_fill=white)
        draw_centered_text(d, 514, 655, "口", font_big, white, stroke_width=max(4, sw_big), stroke_fill=white)

        draw_arrow_left(d, 506, 985, length=350, thickness=74, head_len=136, head_w=172, fill=white)

        w_img, rough = apply_sign_weathering(img, seed=116, grime=0.10, edge_wear=0.11, sun_fade=0.05, streaks=0.08)
        self.save_sign("tex_sgn16_exit_bike_lane", w_img, rough)
        return w_img

    def gen_sgn17(self) -> Image.Image:
        """SGN_17: 768x650 Pure icon: blue bg + red prohibition circle/slash over black front-view car."""
        w, h = 768, 650
        bg = hex_to_rgb("#138CC2")
        red = hex_to_rgb("#C42E42")
        blk = hex_to_rgb("#14181E")
        white = (244, 246, 248)

        img = Image.new("RGB", (w, h), bg)
        d = ImageDraw.Draw(img)

        cx, cy = w // 2, h // 2
        r_out = 250
        ring_w = 50
        d.ellipse((cx - r_out, cy - r_out, cx + r_out, cy + r_out), fill=white)

        d.polygon(
            [(cx - 98, cy - 82), (cx + 98, cy - 82), (cx + 128, cy - 12), (cx - 128, cy - 12)],
            fill=blk,
        )
        d.polygon(
            [(cx - 82, cy - 66), (cx + 82, cy - 66), (cx + 104, cy - 18), (cx - 104, cy - 18)],
            fill=white,
        )
        d.rounded_rectangle((cx - 146, cy - 16, cx + 146, cy + 78), radius=24, fill=blk)
        d.rounded_rectangle((cx - 156, cy - 34, cx - 122, cy - 12), radius=6, fill=blk)
        d.rounded_rectangle((cx + 122, cy - 34, cx + 156, cy - 12), radius=6, fill=blk)
        d.ellipse((cx - 124, cy + 6, cx - 80, cy + 48), fill=white)
        d.ellipse((cx + 80, cy + 6, cx + 124, cy + 48), fill=white)
        d.rounded_rectangle((cx - 56, cy + 16, cx + 56, cy + 40), radius=8, fill=white)
        d.rounded_rectangle((cx - 128, cy + 66, cx - 72, cy + 124), radius=14, fill=blk)
        d.rounded_rectangle((cx + 72, cy + 66, cx + 128, cy + 124), radius=14, fill=blk)

        d.ellipse((cx - r_out, cy - r_out, cx + r_out, cy + r_out), outline=red, width=ring_w)
        off = int((r_out - ring_w * 0.45) * 0.7071)
        d.line((cx - off, cy - off, cx + off, cy + off), fill=red, width=42)

        w_img, rough = apply_sign_weathering(img, seed=117, grime=0.11, edge_wear=0.11, sun_fade=0.05, streaks=0.08)
        self.save_sign("tex_sgn17_no_car", w_img, rough)
        return w_img

    def gen_sgn18(self) -> Image.Image:
        """SGN_18: 256x1280 Deep green vertical strip 出车请按钮."""
        w, h = 256, 1280
        bg = hex_to_rgb("#1E6641")
        white = (255, 255, 255)
        img = Image.new("RGB", (w, h), bg)
        d = ImageDraw.Draw(img)
        d.rectangle((10, 10, w - 10, h - 10), outline=(228, 240, 232), width=6)
        font, sw = self.font("cjk_heavy", 174)
        draw_vertical_column(d, w / 2.0, 56, h - 56, "出车请按钮", font, white, stroke_width=sw)
        w_img, rough = apply_sign_weathering(
            img, seed=118, grime=0.11, edge_wear=0.10, sun_fade=0.05, streaks=0.08, rivets=False
        )
        self.save_sign("tex_sgn18_exit_button", w_img, rough)
        return w_img

    def gen_sgn19(self) -> Image.Image:
        """SGN_19: 1024x1024 Multi-panel campus green-and-white wayfinding atlas."""
        w, h = 1024, 1024
        green = hex_to_rgb("#1B8F56")
        box_w = hex_to_rgb("#F0F2F0")
        white = (255, 255, 255)
        bg_gap = (42, 46, 44)

        img = Image.new("RGB", (w, h), bg_gap)
        d = ImageDraw.Draw(img)

        strips = [
            ("宿舍区", "right"),
            ("泰山区", "left"),
            ("学生宿舍", "left"),
            ("教工区", "left"),
            ("华农校园", "left"),
        ]
        n = len(strips)
        pad = 16
        strip_h = (h - pad * (n + 1)) // n
        cap_w = 210
        font, sw = self.font("cjk_bold", 92)

        for i, (label, direction) in enumerate(strips):
            y0 = pad + i * (strip_h + pad)
            y1 = y0 + strip_h
            cy = (y0 + y1) / 2.0
            d.rounded_rectangle((14, y0, w - 14, y1), radius=10, fill=green, outline=(228, 236, 230), width=4)
            if direction == "right":
                d.rectangle((w - 14 - cap_w, y0 + 4, w - 18, y1 - 4), fill=box_w)
                draw_arrow_right(d, w - 14 - cap_w / 2.0, cy, length=128, thickness=28, head_len=52, head_w=68, fill=green)
                draw_spaced_centered_text(
                    d, (14 + w - 14 - cap_w) / 2.0, cy, label, font, white, extra_spacing=20.0, stroke_width=sw
                )
            else:
                d.rectangle((18, y0 + 4, 14 + cap_w, y1 - 4), fill=box_w)
                draw_arrow_left(d, 14 + cap_w / 2.0, cy, length=128, thickness=28, head_len=52, head_w=68, fill=green)
                draw_spaced_centered_text(
                    d, (14 + cap_w + w - 14) / 2.0, cy, label, font, white, extra_spacing=18.0, stroke_width=sw
                )

        w_img, rough = apply_sign_weathering(
            img, seed=119, grime=0.11, edge_wear=0.09, sun_fade=0.06, streaks=0.08, rivets=False
        )
        self.save_sign("tex_sgn19_campus_green_wayfind", w_img, rough)
        return w_img

    def gen_sgn20(self) -> Image.Image:
        """SGN_20: 512x680 Yellow hoarding safety notice + east blue-yellow variant."""
        w, h = 512, 680
        yel = hex_to_rgb("#F2DC45")
        red = hex_to_rgb("#C8382A")
        grn = hex_to_rgb("#1A8C50")
        white = (255, 255, 255)

        img = Image.new("RGB", (w, h), yel)
        d = ImageDraw.Draw(img)
        d.rectangle((14, 14, w - 14, h - 14), outline=red, width=10)

        d.rectangle((24, 24, w - 24, 128), fill=red)
        font_h, sw_h = self.font("cjk_heavy", 66)
        draw_spaced_centered_text(d, w / 2.0, 76, "安全提示", font_h, yel, extra_spacing=16.0, stroke_width=sw_h)

        font_b, sw_b = self.font("cjk_heavy", 66)
        draw_spaced_centered_text(d, w / 2.0, 232, "严禁私自进入", font_b, red, extra_spacing=2.0, stroke_width=sw_b)
        draw_spaced_centered_text(d, w / 2.0, 354, "注意施工安全", font_b, red, extra_spacing=2.0, stroke_width=sw_b)

        d.rectangle((24, 464, w - 24, 540), fill=grn)
        font_s, sw_s = self.font("cjk_bold", 38)
        draw_centered_text(d, w / 2.0, 502, "文明施工 · 请勿靠近", font_s, white, stroke_width=sw_s)

        d.rectangle((48, 560, w - 48, h - 28), fill=(242, 232, 138), outline=(145, 132, 62), width=3)
        draw_arrow_up(d, 128, 606, length=62, thickness=12, head_len=22, head_w=28, fill=red)
        draw_arrow_down(d, w - 128, 606, length=62, thickness=12, head_len=22, head_w=28, fill=red)
        font_foot, sw_foot = self.font("cjk_heavy", 36)
        draw_centered_text(d, w / 2.0, 606, "围挡警示", font_foot, (48, 42, 30), stroke_width=sw_foot)

        w_img, rough = apply_sign_weathering(
            img, seed=120, grime=0.14, edge_wear=0.12, sun_fade=0.06, streaks=0.10, rivets=False
        )
        self.save_sign("tex_sgn20_hoarding_yellow", w_img, rough)

        img2 = Image.new("RGB", (w, h), (236, 238, 240))
        d2 = ImageDraw.Draw(img2)
        d2.rectangle((0, 0, w, 150), fill=(24, 86, 156))
        d2.rectangle((14, 14, w - 14, h - 14), outline=(24, 86, 156), width=8)
        font_t2, sw_t2 = self.font("cjk_heavy", 70)
        draw_spaced_centered_text(d2, w / 2.0, 78, "施工管理", font_t2, white, extra_spacing=14.0, stroke_width=sw_t2)
        d2.rectangle((36, 188, w - 36, 480), fill=yel, outline=(190, 140, 20), width=4)
        font_m2, sw_m2 = self.font("cjk_heavy", 84)
        draw_spaced_centered_text(d2, w / 2.0, 286, "注意安全", font_m2, red, extra_spacing=12.0, stroke_width=sw_m2)
        draw_spaced_centered_text(d2, w / 2.0, 404, "禁止停放", font_m2, (24, 34, 52), extra_spacing=12.0, stroke_width=sw_m2)
        d2.rectangle((36, 514, w - 36, h - 36), fill=(24, 86, 156))
        font_b2, sw_b2 = self.font("cjk_bold", 46)
        draw_centered_text(d2, w / 2.0, 580, "校园管理公告", font_b2, white, stroke_width=sw_b2)
        w_img2, rough2 = apply_sign_weathering(
            img2, seed=121, grime=0.14, edge_wear=0.12, sun_fade=0.06, streaks=0.10, rivets=False
        )
        self.save_sign("tex_sgn20_hoarding_blue_yellow", w_img2, rough2)
        return w_img

    def gen_west_swipe_notice(self) -> Image.Image:
        """1024x1280 Authentic printed & weathered A4 campus paper notice above the west swipe reader post."""
        w, h = 1024, 1280
        paper = Image.new("RGB", (w, h), (168, 164, 154))
        d = ImageDraw.Draw(paper)

        m = 30
        d.rectangle((m + 6, m + 8, w - m + 4, h - m + 6), fill=(116, 112, 104))
        d.rectangle((m, m, w - m, h - m), fill=(234, 229, 217), outline=(186, 180, 168), width=3)

        title_red = (162, 34, 28)
        ink_dark = (34, 36, 40)
        font_title, sw_title = self.font("cjk_bold", 108)
        font_salut, sw_salut = self.font("cjk_bold", 46)
        font_body, sw_body = self.font("cjk_regular", 46)
        font_sig, sw_sig = self.font("cjk_bold", 50)

        draw_spaced_centered_text(d, w / 2.0, 178, "温馨提示", font_title, title_red, extra_spacing=28.0, stroke_width=sw_title)
        d.rectangle((92, 268, w - 92, 276), fill=title_red)
        d.rectangle((92, 282, w - 92, 285), fill=(192, 92, 84))

        x_left = 96
        y_cur = 338
        d.text(
            (x_left, y_cur),
            "各位师生员工：",
            font=font_salut,
            fill=ink_dark,
            stroke_width=sw_salut,
            stroke_fill=ink_dark if sw_salut > 0 else None,
        )
        y_cur += 84

        body_lines = [
            "\u3000\u3000为维护北门非机动车道通行秩序，",
            "保障校园交通安全，骑行电动自行车进",
            "出校门须规范佩戴安全头盔，入闸时请",
            "减速慢行、主动刷卡，严格执行“一车一",
            "杆”规定，严禁尾随冲杆或逆向行驶。",
        ]
        for ln in body_lines:
            d.text((x_left, y_cur), ln, font=font_body, fill=ink_dark, stroke_width=sw_body)
            y_cur += 84

        y_cur += 16
        d.text((x_left, y_cur), "\u3000\u3000感谢您的理解与配合！", font=font_body, fill=ink_dark, stroke_width=sw_body)

        sig_text = "保卫处"
        sig_bb = d.textbbox((0, 0), sig_text, font=font_sig, stroke_width=sw_sig)
        sig_w = sig_bb[2] - sig_bb[0]
        sig_x = w - 134 - sig_w
        sig_y = 1044
        d.text(
            (sig_x, sig_y),
            sig_text,
            font=font_sig,
            fill=ink_dark,
            stroke_width=sw_sig,
            stroke_fill=ink_dark if sw_sig > 0 else None,
        )

        stamp_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        sd = ImageDraw.Draw(stamp_layer)
        scx, scy, sr = sig_x + sig_w // 2, sig_y + 26, 84
        sd.ellipse((scx - sr, scy - sr, scx + sr, scy + sr), outline=(184, 38, 34, 118), width=6)
        sd.ellipse((scx - sr + 10, scy - sr + 10, scx + sr - 10, scy + sr - 10), outline=(184, 38, 34, 72), width=2)
        star_pts = []
        for k in range(10):
            ang = -math.pi / 2.0 + k * math.pi / 5.0
            rad = 26.0 if (k % 2 == 0) else 11.0
            star_pts.append((scx + math.cos(ang) * rad, scy + math.sin(ang) * rad))
        sd.polygon(star_pts, fill=(184, 38, 34, 108))
        st_arr = np.asarray(stamp_layer, dtype=np.float32)
        st_noise = stretch_field(tileable_noise(h, w, 35.0, 180.0, seed=133), 5.0, 95.0)
        st_arr[..., 3] *= 0.48 + 0.52 * st_noise
        paper = Image.alpha_composite(paper.convert("RGBA"), Image.fromarray(clamp_u8(st_arr), "RGBA")).convert("RGB")

        paper = paper.filter(ImageFilter.GaussianBlur(radius=0.45))
        arr = np.asarray(paper, dtype=np.float32)

        n_low = stretch_field(tileable_noise(h, w, 1.5, 9.0, seed=129), 3.0, 97.0)
        n_mid = stretch_field(tileable_noise(h, w, 8.0, 44.0, seed=130), 3.0, 97.0)
        n_grain = stretch_field(tileable_noise(h, w, 65.0, 280.0, seed=132), 3.0, 97.0)
        n_drip = stretch_field(tileable_noise(h, w, 4.0, 32.0, seed=131, aniso_x=0.28, aniso_y=3.6), 3.0, 97.0)

        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        yn = yy / h
        xn = xx / w

        arr += (n_grain[..., None] - 0.5) * 9.0 + (n_mid[..., None] - 0.5) * 8.0

        edge_d = np.minimum(np.minimum(xn, 1.0 - xn), np.minimum(yn, 1.0 - yn))
        yellow_mask = np.clip(1.0 - edge_d / 0.22, 0.0, 1.0) * (0.45 + 0.55 * n_low)
        yellow_tint = np.array([196.0, 180.0, 142.0], dtype=np.float32)
        arr = arr * (1.0 - yellow_mask[..., None] * 0.42) + yellow_tint * (yellow_mask[..., None] * 0.42)

        wobble_f = (n_low - 0.5) * 0.008
        d_fold1 = (yn - (0.505 + wobble_f)) / 0.011
        fold_hl1 = np.exp(-((d_fold1 + 0.6) ** 2)) * 13.0
        fold_sh1 = np.exp(-((d_fold1 - 0.6) ** 2)) * 18.0
        d_fold2 = (yn - (0.245 - wobble_f * 0.7)) / 0.014
        fold_sh2 = np.exp(-(d_fold2 ** 2)) * 9.0
        arr += fold_hl1[..., None] - fold_sh1[..., None] - fold_sh2[..., None]

        corner_curl = (
            np.clip(
                1.0
                - np.minimum(
                    np.minimum(np.hypot(xn, yn), np.hypot(1.0 - xn, yn)),
                    np.minimum(np.hypot(xn, 1.0 - yn), np.hypot(1.0 - xn, 1.0 - yn)),
                )
                / 0.16,
                0.0,
                1.0,
            )
            ** 1.6
        )
        arr = arr * (1.0 - corner_curl[..., None] * 0.26) + np.array([112.0, 106.0, 96.0]) * (corner_curl[..., None] * 0.26)

        drip = np.clip((n_drip - 0.52) * 2.0, 0.0, 0.42) * np.clip(1.0 - yn / 0.42, 0.0, 1.0)
        arr = arr * (1.0 - drip[..., None] * 0.34) + np.array([128.0, 120.0, 106.0]) * (drip[..., None] * 0.34)

        tape_mask = np.zeros((h, w), dtype=np.float32)
        tape_edge = np.zeros((h, w), dtype=np.float32)
        corners = [
            (96.0, 92.0, -0.76),
            (w - 96.0, 92.0, 0.76),
            (96.0, h - 92.0, 0.76),
            (w - 96.0, h - 92.0, -0.76),
        ]
        for cx, cy, ang in corners:
            dx = xx - cx
            dy = yy - cy
            u = dx * math.cos(ang) - dy * math.sin(ang)
            v = dx * math.sin(ang) + dy * math.cos(ang)
            m_t = ((np.abs(u) < 92.0) & (np.abs(v) < 28.0)).astype(np.float32)
            e_t = ((np.abs(u) < 92.0) & (np.abs(np.abs(v) - 27.0) < 2.2)).astype(np.float32)
            tape_mask = np.maximum(tape_mask, m_t)
            tape_edge = np.maximum(tape_edge, e_t)

        tape_tint = np.array([210.0, 198.0, 162.0], dtype=np.float32)
        tape_alpha = tape_mask * (0.20 + 0.10 * n_mid)
        arr = arr * (1.0 - tape_alpha[..., None]) + tape_tint * tape_alpha[..., None]
        arr -= tape_edge[..., None] * 14.0

        out_img = Image.fromarray(clamp_u8(arr), mode="RGB")
        rough = np.clip(0.74 + 0.10 * n_mid + 0.08 * yellow_mask + 0.06 * corner_curl, 0.66, 0.90)
        rough = rough * (1.0 - tape_mask * 0.70) + (0.24 + 0.05 * n_mid) * (tape_mask * 0.70)
        rough_img = Image.fromarray(clamp_u8(rough * 255.0), mode="L")
        self.save_sign(
            "tex_west_swipe_notice",
            out_img,
            rough_img,
            note="真实排印华农北门刷卡闸口旧纸打印告示（含折痕/晒黄/透明胶带做旧）",
        )
        return out_img

    # =======================================================================
    # PART 2: HIGH-PRECISION WEATHERED PBR TEXTURE SETS
    # =======================================================================

    def gen_weathered_concrete_plaza(self) -> None:
        """2048x2048 Authentic humid Guangzhou weathered old concrete plaza."""
        h, w = 2048, 2048
        base = np.array([132.0, 127.0, 118.0], dtype=np.float32)

        n_vlow = stretch_field(tileable_noise(h, w, 1.0, 4.2, seed=300), 2.5, 97.5)
        n_macro = stretch_field(tileable_noise(h, w, 1.8, 9.5, seed=301), 2.5, 97.5)
        n_patch = stretch_field(tileable_noise(h, w, 5.5, 26.0, seed=302), 2.5, 97.5)
        n_med = stretch_field(tileable_noise(h, w, 18.0, 82.0, seed=303), 2.5, 97.5)
        n_gravel = stretch_field(tileable_noise(h, w, 72.0, 260.0, seed=304), 2.0, 98.0)
        n_sand = stretch_field(tileable_noise(h, w, 175.0, 620.0, seed=309), 2.0, 98.0)
        n_micro = stretch_field(tileable_noise(h, w, 340.0, 920.0, seed=319), 2.0, 98.0)
        n_track = stretch_field(tileable_noise(h, w, 2.0, 18.0, seed=305, aniso_x=0.22, aniso_y=2.2), 3.0, 97.0)
        n_oil = stretch_field(tileable_noise(h, w, 4.0, 22.0, seed=306), 3.0, 97.0)

        rgb = np.broadcast_to(base, (h, w, 3)).copy()

        slab_col_shifts = np.array(
            [
                [[+5.5, +4.8, +3.2], [-5.2, -4.4, -3.6]],
                [[-3.6, -2.8, -2.0], [+4.0, +3.2, +1.8]],
            ],
            dtype=np.float32,
        )
        sy = (np.arange(h) * 2) // h
        sx = (np.arange(w) * 2) // w
        rgb += slab_col_shifts[sy[:, None], sx[None, :]]

        rgb += (n_vlow[..., None] - 0.5) * 22.0
        rgb += (n_macro[..., None] - 0.5) * 20.0
        rgb += (n_patch[..., None] - 0.5) * 14.0
        rgb += (n_med[..., None] - 0.5) * 12.0

        dust_mask = np.clip((n_vlow * 0.52 + n_patch * 0.48 - 0.48) * 1.9, 0.0, 0.62)
        dust_col = np.array([148.0, 139.0, 122.0], dtype=np.float32)
        rgb = rgb * (1.0 - dust_mask[..., None] * 0.44) + dust_col * (dust_mask[..., None] * 0.44)

        damp_mask = np.clip((n_macro * 0.58 + n_patch * 0.42 - 0.50) * 2.1, 0.0, 0.78)
        damp_col = np.array([86.0, 83.0, 76.0], dtype=np.float32)
        rgb = rgb * (1.0 - damp_mask[..., None] * 0.42) + damp_col * (damp_mask[..., None] * 0.42)

        xx = np.linspace(0.0, 1.0, w, dtype=np.float32)[None, :]
        wobble = (n_vlow - 0.5) * 0.055 + (n_macro - 0.5) * 0.022
        tires = (
            0.95 * np.exp(-((xx + wobble - 0.24) / 0.095) ** 2)
            + 0.72 * np.exp(-((xx + wobble - 0.40) / 0.075) ** 2)
            + 0.98 * np.exp(-((xx + wobble - 0.72) / 0.105) ** 2)
            + 0.60 * np.exp(-((xx + wobble - 0.86) / 0.065) ** 2)
        )
        tires = np.clip(tires * (0.50 + 0.50 * n_track), 0.0, 1.0)
        tire_col = np.array([80.0, 77.0, 71.0], dtype=np.float32)
        rgb = rgb * (1.0 - tires[..., None] * 0.40) + tire_col * (tires[..., None] * 0.40)

        oil_spot = np.clip((n_oil * 0.65 + n_med * 0.35 - 0.70) * 3.8, 0.0, 1.0) * (0.30 + 0.70 * tires)
        oil_col = np.array([62.0, 59.0, 54.0], dtype=np.float32)
        rgb = rgb * (1.0 - oil_spot[..., None] * 0.48) + oil_col * (oil_spot[..., None] * 0.48)

        rgb += (n_gravel[..., None] - 0.5) * 18.0 + (n_sand[..., None] - 0.5) * 15.0 + (n_micro[..., None] - 0.5) * 10.0
        pale_quartz = np.clip((n_sand - 0.82) * 5.2, 0.0, 1.0) * (0.4 + 0.6 * n_gravel)
        dark_basalt = np.clip((0.18 - n_gravel) * 5.0, 0.0, 1.0) * (0.4 + 0.6 * n_med)
        rgb += pale_quartz[..., None] * 22.0
        rgb -= dark_basalt[..., None] * 20.0

        bump = (
            0.54
            + (n_macro - 0.5) * 0.07
            + (n_med - 0.5) * 0.14
            + (n_gravel - 0.5) * 0.24
            + (n_sand - 0.5) * 0.20
            + (n_micro - 0.5) * 0.14
            + pale_quartz * 0.10
            - dark_basalt * 0.08
        )
        pits = np.clip((0.13 - n_micro) * 7.2, 0.0, 1.0) * (n_med > 0.42).astype(np.float32)
        rgb -= pits[..., None] * 19.0
        bump -= pits * 0.20

        jx_low = (stretch_field(tileable_noise(h, 64, 1.5, 12.0, seed=307), 3.0, 97.0)[:, 0] - 0.5) * 14.0
        jx_hi = (stretch_field(tileable_noise(h, 64, 18.0, 80.0, seed=311), 3.0, 97.0)[:, 0] - 0.5) * 4.5
        jy_low = (stretch_field(tileable_noise(64, w, 1.5, 12.0, seed=308), 3.0, 97.0)[0, :] - 0.5) * 14.0
        jy_hi = (stretch_field(tileable_noise(64, w, 18.0, 80.0, seed=312), 3.0, 97.0)[0, :] - 0.5) * 4.5
        jitter_x = jx_low + jx_hi
        jitter_y = jy_low + jy_hi
        fade_x = 0.42 + 0.58 * stretch_field(tileable_noise(h, 64, 2.0, 14.0, seed=310), 4.0, 96.0)[:, 0]
        fade_y = 0.42 + 0.58 * stretch_field(tileable_noise(64, w, 2.0, 14.0, seed=315), 4.0, 96.0)[0, :]

        yy_i = np.arange(h, dtype=np.float32)[:, None]
        xx_i = np.arange(w, dtype=np.float32)[None, :]

        groove_core = np.zeros((h, w), dtype=np.float32)
        flank_dust = np.zeros((h, w), dtype=np.float32)
        chip_lip = np.zeros((h, w), dtype=np.float32)

        for jx in (0.0, w / 2.0):
            raw_d = np.abs(xx_i - (jx + jitter_x[:, None]))
            d = np.minimum(raw_d, w - raw_d)
            groove_core = np.maximum(groove_core, np.exp(-((d / 4.8) ** 2)) * fade_x[:, None])
            flank_dust = np.maximum(flank_dust, np.exp(-((d / 36.0) ** 2)) * (0.35 + 0.65 * n_med))
            chip_lip = np.maximum(
                chip_lip,
                np.exp(-(((d - 7.5) / 4.2) ** 2)) * np.clip((n_gravel - 0.44) * 2.2, 0.0, 1.0),
            )

        for jy in (0.0, h / 2.0):
            raw_d = np.abs(yy_i - (jy + jitter_y[None, :]))
            d = np.minimum(raw_d, h - raw_d)
            groove_core = np.maximum(groove_core, np.exp(-((d / 4.8) ** 2)) * fade_y[None, :])
            flank_dust = np.maximum(flank_dust, np.exp(-((d / 36.0) ** 2)) * (0.35 + 0.65 * n_med))
            chip_lip = np.maximum(
                chip_lip,
                np.exp(-(((d - 7.5) / 4.2) ** 2)) * np.clip((n_gravel - 0.44) * 2.2, 0.0, 1.0),
            )

        flank_col = np.array([94.0, 89.0, 80.0], dtype=np.float32)
        rgb = rgb * (1.0 - flank_dust[..., None] * 0.34) + flank_col * (flank_dust[..., None] * 0.34)
        rgb += chip_lip[..., None] * 18.0
        joint_col = np.array([62.0, 58.0, 52.0], dtype=np.float32)
        groove_amt = np.clip(groove_core * (0.44 + 0.22 * n_med), 0.0, 0.62)
        rgb = rgb * (1.0 - groove_amt[..., None]) + joint_col * groove_amt[..., None]
        bump -= groove_core * 0.36 + chip_lip * 0.14

        crack_img = Image.new("L", (w, h), 0)
        cd = ImageDraw.Draw(crack_img)
        crng = np.random.default_rng(318)
        crack_starts = [
            (w * 0.5 + 12, h * 0.26, 0.42, 290),
            (w * 0.5 - 10, h * 0.72, 2.75, 240),
            (w * 0.28, h * 0.5 + 10, 1.15, 260),
            (w * 0.78, h * 0.5 - 10, -1.95, 220),
        ]
        for sx0, sy0, ang0, steps in crack_starts:
            cx, cy, ang = sx0, sy0, ang0
            pts = [(cx, cy)]
            for st in range(steps):
                ang += float(crng.uniform(-0.26, 0.26))
                cx = (cx + math.cos(ang) * 1.45) % w
                cy = (cy + math.sin(ang) * 1.45) % h
                if len(pts) > 0 and abs(cx - pts[-1][0]) < 20 and abs(cy - pts[-1][1]) < 20:
                    pts.append((cx, cy))
                if st == steps // 3:
                    bx, by, bang = cx, cy, ang + float(crng.choice([-0.68, 0.68]))
                    bpts = [(bx, by)]
                    for _ in range(steps // 3):
                        bang += float(crng.uniform(-0.28, 0.28))
                        bx = (bx + math.cos(bang) * 1.35) % w
                        by = (by + math.sin(bang) * 1.35) % h
                        if abs(bx - bpts[-1][0]) < 20 and abs(by - bpts[-1][1]) < 20:
                            bpts.append((bx, by))
                    if len(bpts) > 2:
                        cd.line(bpts, fill=145, width=1)
            if len(pts) > 2:
                cd.line(pts, fill=190, width=2)
        crack_mask = (np.asarray(crack_img.filter(ImageFilter.GaussianBlur(radius=0.85)), dtype=np.float32) / 255.0) * (
            0.35 + 0.65 * n_med
        )
        rgb = rgb * (1.0 - crack_mask[..., None] * 0.34) + np.array([70.0, 66.0, 60.0]) * (crack_mask[..., None] * 0.34)
        bump -= crack_mask * 0.18

        rough = (
            0.79
            - 0.16 * tires
            - 0.10 * oil_spot
            - 0.06 * damp_mask
            + 0.12 * dust_mask
            + 0.10 * flank_dust
            + 0.08 * groove_amt
            + (n_patch - 0.5) * 0.12
            + (n_gravel - 0.5) * 0.10
            + (n_sand - 0.5) * 0.06
        )
        rough = np.clip(rough, 0.58, 0.96)
        bump_clamped = np.clip(bump, 0.0, 1.0)
        normal_img = height_to_normal_map(bump_clamped, strength=3.8, tileable=True)

        self.save_pbr(
            "tex_weathered_concrete_plaza",
            Image.fromarray(clamp_u8(rgb), "RGB"),
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump_clamped * 255.0), "L"),
            normal_img=normal_img,
        )

    def gen_red_interlock_brick(self) -> None:
        """2048x2048 Old dark iron-rust & weathered gray-brown 6x6 campus square pavers."""
        h, w = 2048, 2048
        rows, cols = 6, 6
        rng = np.random.default_rng(311)

        n_macro = stretch_field(tileable_noise(h, w, 1.5, 8.5, seed=310), 2.5, 97.5)
        n_med = stretch_field(tileable_noise(h, w, 8.0, 44.0, seed=313), 2.5, 97.5)
        n_fine = stretch_field(tileable_noise(h, w, 52.0, 260.0, seed=312), 2.5, 97.5)
        n_micro = stretch_field(tileable_noise(h, w, 160.0, 640.0, seed=316), 2.5, 97.5)
        n_moss = stretch_field(tileable_noise(h, w, 4.5, 26.0, seed=314), 3.0, 97.0)
        n_warp_y = stretch_field(tileable_noise(h, w, 8.0, 42.0, seed=317), 3.0, 97.0)

        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        warp_x = (n_med - 0.5) * 9.0 + (n_fine - 0.5) * 4.5
        warp_y = (n_warp_y - 0.5) * 9.0 + (n_fine - 0.5) * 4.5

        row_f = ((yy + warp_y) % h) / (h / rows)
        row_i = np.floor(row_f).astype(np.int32) % rows
        row_frac = row_f - np.floor(row_f)

        col_f = ((xx + warp_x) % w) / (w / cols)
        col_i = np.floor(col_f).astype(np.int32) % cols
        col_frac = col_f - np.floor(col_f)

        archetypes = np.array(
            [
                hex_to_rgb("#5D3D36"),
                hex_to_rgb("#4B3530"),
                hex_to_rgb("#6B483D"),
                hex_to_rgb("#63544B"),
                hex_to_rgb("#524843"),
                hex_to_rgb("#735648"),
            ],
            dtype=np.float32,
        )

        brick_rgb = np.zeros((rows, cols, 3), dtype=np.float32)
        brick_height = np.zeros((rows, cols), dtype=np.float32)
        brick_rough_bias = np.zeros((rows, cols), dtype=np.float32)
        for r in range(rows):
            for c in range(cols):
                a_idx = int(rng.integers(0, len(archetypes)))
                b_idx = int(rng.integers(0, len(archetypes)))
                blend = float(rng.uniform(0.0, 1.0))
                c_val = archetypes[a_idx] * (1.0 - blend) + archetypes[b_idx] * blend
                lum_jit = float(rng.uniform(-16.0, 16.0))
                warm_cool = float(rng.uniform(-7.0, 7.0))
                c_val += np.array([lum_jit + warm_cool, lum_jit + warm_cool * 0.25, lum_jit - warm_cool * 0.65])
                brick_rgb[r, c] = np.clip(c_val, 36.0, 138.0)
                brick_height[r, c] = float(rng.uniform(-0.065, 0.065))
                brick_rough_bias[r, c] = float(rng.uniform(-0.06, 0.06))

        rgb = brick_rgb[row_i, col_i].copy()
        paver_h = brick_height[row_i, col_i]
        paver_r = brick_rough_bias[row_i, col_i]

        sand_wear = np.clip((n_med * 0.52 + n_fine * 0.48 - 0.54) * 2.4, 0.0, 0.58)
        sand_col = np.array([116.0, 104.0, 92.0], dtype=np.float32)
        rgb = rgb * (1.0 - sand_wear[..., None] * 0.48) + sand_col * (sand_wear[..., None] * 0.48)

        dark_blotch = np.clip((n_macro * 0.62 + n_med * 0.38 - 0.50) * 2.2, 0.0, 0.62)
        rgb = rgb * (1.0 - dark_blotch[..., None] * 0.44) + np.array([42.0, 36.0, 33.0]) * (dark_blotch[..., None] * 0.44)
        rgb += (n_fine[..., None] - 0.5) * 22.0 + (n_micro[..., None] - 0.5) * 16.0

        gw = 0.052
        dy_edge = np.minimum(row_frac, 1.0 - row_frac)
        dx_edge = np.minimum(col_frac, 1.0 - col_frac)
        d_edge = np.minimum(dy_edge, dx_edge)
        d_corner = np.hypot(dx_edge, dy_edge)

        grout = np.clip((gw - d_edge) / 0.018, 0.0, 1.0)
        bevel = np.clip((d_edge - gw) / 0.052, 0.0, 1.0)

        edge_band = np.exp(-(((d_edge - gw - 0.022) / 0.019) ** 2))
        corner_zone = np.clip((0.18 - d_corner) / 0.12, 0.0, 1.0)
        chip = np.clip(
            edge_band * np.clip((n_fine - 0.54) * 2.8, 0.0, 1.0)
            + corner_zone * np.clip((n_med * 0.6 + n_fine * 0.4 - 0.58) * 3.0, 0.0, 1.0),
            0.0,
            1.0,
        )
        chip_col = np.array([124.0, 114.0, 102.0], dtype=np.float32)
        rgb = rgb * (1.0 - chip[..., None] * 0.55) + chip_col * (chip[..., None] * 0.55)

        grout_col = np.array([32.0, 30.0, 27.0], dtype=np.float32) + (n_fine[..., None] - 0.5) * 18.0
        moss_col = np.array([48.0, 62.0, 34.0], dtype=np.float32) + (n_fine[..., None] - 0.5) * 14.0
        moss_cluster = np.clip((n_moss * 0.72 + n_macro * 0.28 - 0.52) * 2.8, 0.0, 0.85)
        moss_zone = np.clip(grout + edge_band * 0.55 + corner_zone * 0.50, 0.0, 1.0)
        moss_mix = moss_cluster * moss_zone
        joint_rgb = grout_col * (1.0 - moss_mix[..., None] * 0.85) + moss_col * (moss_mix[..., None] * 0.85)

        dirt_lip = np.clip((gw + 0.055 - d_edge) / 0.055, 0.0, 1.0) * (1.0 - grout) * (0.35 + 0.65 * n_med)
        rgb = rgb * (1.0 - dirt_lip[..., None] * 0.48) + grout_col * (dirt_lip[..., None] * 0.48)
        rgb = rgb * (1.0 - (moss_mix * (1.0 - grout))[..., None] * 0.55) + moss_col * (
            (moss_mix * (1.0 - grout))[..., None] * 0.55
        )
        rgb = rgb * (1.0 - grout[..., None]) + joint_rgb * grout[..., None]

        bump = (
            0.10
            + (0.68 + paver_h) * (bevel ** 0.72)
            + (n_fine - 0.5) * 0.16
            + (n_micro - 0.5) * 0.12
            - chip * 0.22
            - grout * 0.16
        )
        bump_clamped = np.clip(bump, 0.0, 1.0)
        normal_img = height_to_normal_map(bump_clamped, strength=6.8, tileable=True)

        rough = np.clip(
            0.74 + paver_r + 0.22 * grout + 0.10 * sand_wear + 0.08 * moss_mix + (n_med - 0.5) * 0.12,
            0.62,
            0.98,
        )

        self.save_pbr(
            "tex_red_interlock_brick",
            Image.fromarray(clamp_u8(rgb), "RGB"),
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump_clamped * 255.0), "L"),
            normal_img=normal_img,
        )

    def gen_weathered_granite_curb(self) -> None:
        """1024x512 Weathered dark Guangzhou granite/concrete curbstone."""
        h, w = 512, 1024
        base = np.array([116.0, 113.0, 106.0], dtype=np.float32)
        n_low = stretch_field(tileable_noise(h, w, 1.8, 10.0, seed=320), 3.0, 97.0)
        n_med = stretch_field(tileable_noise(h, w, 7.0, 38.0, seed=322), 3.0, 97.0)
        n_speck = stretch_field(tileable_noise(h, w, 55.0, 260.0, seed=321), 2.0, 98.0)
        n_micro = stretch_field(tileable_noise(h, w, 130.0, 440.0, seed=324), 2.0, 98.0)
        n_moss = stretch_field(tileable_noise(h, w, 4.5, 26.0, seed=323), 3.0, 97.0)
        n_drip = stretch_field(tileable_noise(h, w, 4.0, 32.0, seed=325, aniso_x=0.28, aniso_y=3.5), 3.0, 97.0)

        rgb = np.broadcast_to(base, (h, w, 3)).copy()
        rgb += (n_low[..., None] - 0.5) * 24.0 + (n_med[..., None] - 0.5) * 22.0
        rgb += (n_speck[..., None] - 0.5) * 30.0 + (n_micro[..., None] - 0.5) * 18.0

        mica = np.clip((0.18 - n_speck) * 5.0, 0.0, 1.0)
        quartz = np.clip((n_micro - 0.82) * 5.0, 0.0, 1.0)
        rgb -= mica[..., None] * 32.0
        rgb += quartz[..., None] * 22.0

        xx = np.arange(w, dtype=np.float32)[None, :]
        yy = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
        d_seam = np.minimum(np.minimum(xx, w - xx), np.abs(xx - w / 2.0))
        seam = np.exp(-((d_seam / 7.0) ** 2))
        seam_lip = np.exp(-(((d_seam - 10.0) / 5.5) ** 2)) * np.clip((n_speck - 0.45) * 2.4, 0.0, 1.0)
        rgb = rgb * (1.0 - seam[..., None] * 0.72) + np.array([34.0, 32.0, 29.0]) * (seam[..., None] * 0.72)
        rgb += seam_lip[..., None] * 14.0

        top_rub = np.exp(-((yy - 0.14) / 0.09) ** 2) * np.clip((n_low - 0.42) * 1.8, 0.0, 0.55)
        rgb = rgb * (1.0 - top_rub[..., None] * 0.42) + np.array([58.0, 56.0, 52.0]) * (top_rub[..., None] * 0.42)
        drip_stain = np.clip((n_drip - 0.48) * 1.9, 0.0, 0.55) * (0.35 + 0.65 * yy)
        rgb = rgb * (1.0 - drip_stain[..., None] * 0.44) + np.array([54.0, 53.0, 48.0]) * (drip_stain[..., None] * 0.44)

        bot_zone = np.clip((yy - 0.50) / 0.50, 0.0, 1.0) ** 1.25
        bot_soot = bot_zone * (0.45 + 0.55 * n_med)
        bot_moss = bot_zone * np.clip((n_moss - 0.36) * 2.2, 0.0, 1.0)
        soot_col = np.array([44.0, 43.0, 39.0], dtype=np.float32)
        moss_col = np.array([48.0, 60.0, 34.0], dtype=np.float32)
        rgb = rgb * (1.0 - bot_soot[..., None] * 0.62) + soot_col * (bot_soot[..., None] * 0.62)
        rgb = rgb * (1.0 - bot_moss[..., None] * 0.58) + moss_col * (bot_moss[..., None] * 0.58)

        bump = np.clip(
            0.55
            + (n_med - 0.5) * 0.18
            + (n_speck - 0.5) * 0.28
            + (n_micro - 0.5) * 0.16
            - seam * 0.50
            - seam_lip * 0.14,
            0.0,
            1.0,
        )
        normal_img = height_to_normal_map(bump, strength=5.2, tileable=True)
        rough = np.clip(
            0.78 + 0.12 * bot_soot + 0.10 * bot_moss + 0.10 * seam + (n_speck - 0.5) * 0.10,
            0.66,
            0.98,
        )

        self.save_pbr(
            "tex_weathered_granite_curb",
            Image.fromarray(clamp_u8(rgb), "RGB"),
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump * 255.0), "L"),
            normal_img=normal_img,
        )

    def gen_green_bamboo_hoarding(self) -> None:
        """2048x2048 Ultra-dense fine vertical emerald grass / bamboo-shoot printed corrugated steel hoarding."""
        h, w = 2048, 2048
        rng = np.random.default_rng(3310)

        bg = np.array([10.0, 52.0, 32.0], dtype=np.float32)
        n_low = stretch_field(tileable_noise(h, w, 1.5, 10.0, seed=332), 3.0, 97.0)
        n_med = stretch_field(tileable_noise(h, w, 10.0, 48.0, seed=334), 3.0, 97.0)
        rgb = np.broadcast_to(bg, (h, w, 3)).copy()
        rgb += (n_low[..., None] - 0.5) * 18.0 + (n_med[..., None] - 0.5) * 14.0
        img = Image.fromarray(clamp_u8(rgb), "RGB")
        d = ImageDraw.Draw(img)

        blade_layers = [
            (3600, (12, 68, 42), (72, 158), (4.5, 8.2), 0.56),
            (4200, (18, 92, 56), (62, 142), (3.8, 7.0), 0.52),
            (4400, (28, 118, 72), (54, 128), (3.2, 6.2), 0.48),
            (3600, (44, 150, 94), (46, 112), (2.8, 5.2), 0.46),
            (2400, (74, 184, 120), (38, 94), (2.3, 4.4), 0.42),
            (1200, (112, 214, 154), (30, 74), (1.9, 3.6), 0.38),
        ]
        margin = 170.0
        for count, col, len_rng, wid_rng, spread in blade_layers:
            xs = rng.uniform(0.0, w, size=count)
            ys = rng.uniform(0.0, h, size=count)
            angs = -math.pi * 0.5 + rng.uniform(-spread, spread, size=count)
            bends = rng.uniform(-0.28, 0.28, size=count)
            lens = rng.uniform(len_rng[0], len_rng[1], size=count)
            wids = rng.uniform(wid_rng[0], wid_rng[1], size=count)
            jit_r = rng.integers(-8, 9, size=count)
            jit_g = rng.integers(-11, 12, size=count)
            jit_b = rng.integers(-9, 10, size=count)

            for i in range(count):
                x0 = float(xs[i])
                y0 = float(ys[i])
                a1 = float(angs[i])
                a2 = a1 + float(bends[i])
                ln = float(lens[i])
                hw = float(wids[i]) * 0.5

                c1, s1 = math.cos(a1), math.sin(a1)
                c2, s2 = math.cos(a2), math.sin(a2)
                mx = x0 + c1 * (ln * 0.48)
                my = y0 + s1 * (ln * 0.48)
                tx = mx + c2 * (ln * 0.54)
                ty = my + s2 * (ln * 0.54)
                nx0, ny0 = -s1 * (hw * 0.85), c1 * (hw * 0.85)
                nx1, ny1 = -s1 * (hw * 0.62), c1 * (hw * 0.62)

                poly = (
                    (x0 + nx0, y0 + ny0),
                    (mx + nx1, my + ny1),
                    (tx, ty),
                    (mx - nx1, my - ny1),
                    (x0 - nx0, y0 - ny0),
                )
                c_fill = (
                    int(max(4, min(230, col[0] + int(jit_r[i])))),
                    int(max(20, min(245, col[1] + int(jit_g[i])))),
                    int(max(12, min(235, col[2] + int(jit_b[i])))),
                )

                oxs = (0,)
                if x0 < margin:
                    oxs = (0, w)
                elif x0 > w - margin:
                    oxs = (0, -w)
                oys = (0,)
                if y0 < margin:
                    oys = (0, h)
                elif y0 > h - margin:
                    oys = (0, -h)

                for ox in oxs:
                    for oy in oys:
                        if ox == 0 and oy == 0:
                            d.polygon(poly, fill=c_fill)
                        else:
                            d.polygon([(px + ox, py + oy) for px, py in poly], fill=c_fill)

        arr = np.asarray(img, dtype=np.float32)
        grass_luma = (arr[..., 1] - arr[..., 1].min()) / max(float(arr[..., 1].max() - arr[..., 1].min()), 1.0)

        corr = make_corrugation(w, cycles=16, flat_ratio=0.34)[None, :]
        dcorr = np.gradient(corr[0])[None, :]
        bevel_mag = np.clip(np.abs(dcorr) * 14.0, 0.0, 1.0)

        xx = np.arange(w, dtype=np.float32)[None, :]
        yy = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
        panel_w = w / 4.0
        d_lap = np.minimum(xx % panel_w, panel_w - (xx % panel_w))
        lap_seam = np.exp(-((d_lap / 2.6) ** 2))

        arr *= 0.72 + 0.38 * corr[..., None] + dcorr[..., None] * 2.8
        arr += bevel_mag[..., None] * 18.0 + corr[..., None] * 8.0
        arr -= lap_seam[..., None] * 36.0

        n_dust = stretch_field(tileable_noise(h, w, 3.0, 22.0, seed=333), 3.0, 97.0)
        bot_dust = np.clip((yy - 0.78) / 0.22, 0.0, 1.0) ** 1.3 * (0.35 + 0.65 * n_dust) * 0.24
        arr = arr * (1.0 - bot_dust[..., None]) + np.array([98.0, 96.0, 84.0]) * bot_dust[..., None]
        arr += (n_dust[..., None] - 0.5) * 10.0

        rough = (
            0.42
            - 0.17 * corr
            - 0.05 * bevel_mag
            + 0.08 * n_dust
            + 0.20 * bot_dust
            + 0.16 * lap_seam
            + (0.5 - grass_luma) * 0.03
        )
        rough = np.clip(rough, 0.20, 0.66)

        bump = np.clip(
            0.10
            + 0.76 * np.broadcast_to(corr, (h, w))
            + (grass_luma - 0.5) * 0.07
            - lap_seam * 0.22
            + (n_dust - 0.5) * 0.03,
            0.0,
            1.0,
        )
        normal_img = height_to_normal_map(bump, strength=6.8, tileable=True)

        self.save_pbr(
            "tex_green_bamboo_hoarding",
            Image.fromarray(clamp_u8(arr), "RGB"),
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump * 255.0), "L"),
            normal_img=normal_img,
        )

    def _gen_corrugated_steel(
        self,
        key: str,
        hex_col: str,
        seed: int,
        cycles: int = 16,
        rust: float = 0.0,
        dirt_bottom: float = 0.18,
        spangle: float = 0.06,
        base_rough: float = 0.50,
        purlin_lines: bool = False,
        monsoon_weather: float = 0.0,
    ) -> None:
        """Reusable high-detail corrugated sheet metal generator with Guangzhou monsoon weathering."""
        h, w = 1024, 1024
        base = np.array(hex_to_rgb(hex_col), dtype=np.float32)
        corr = make_corrugation(w, cycles=cycles, flat_ratio=0.35)[None, :]
        dcorr = np.gradient(corr[0])[None, :]

        n_low = stretch_field(tileable_noise(h, w, 1.5, 9.5, seed + 1), 3.0, 97.0)
        n_streak = stretch_field(tileable_noise(h, w, 3.5, 36.0, seed + 2, aniso_x=0.22, aniso_y=4.2), 3.0, 97.0)
        n_drip_fine = stretch_field(tileable_noise(h, w, 12.0, 92.0, seed + 6, aniso_x=0.16, aniso_y=5.4), 3.0, 97.0)
        n_fine = stretch_field(tileable_noise(h, w, 45.0, 220.0, seed + 3), 3.0, 97.0)

        rgb = np.broadcast_to(base, (h, w, 3)).copy()
        rgb *= 0.82 + 0.30 * corr[..., None] + dcorr[..., None] * 2.0
        rgb += (n_low[..., None] - 0.5) * 24.0 + (n_fine[..., None] - 0.5) * (255.0 * spangle)
        rgb -= (n_streak[..., None] - 0.45) * 20.0

        yy = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
        purlin_bump = np.zeros((h, w), dtype=np.float32)
        if purlin_lines:
            for py in (0.14, 0.50, 0.86):
                band = np.exp(-((yy - py) / 0.012) ** 2)
                rgb -= band[..., None] * 12.0
                purlin_bump += band * 0.07

        mold_mask = np.zeros((h, w), dtype=np.float32)
        chalk_mask = np.zeros((h, w), dtype=np.float32)
        if monsoon_weather > 0.0:
            chalk_mask = np.clip((n_low - 0.44) * 1.9, 0.0, 1.0) * monsoon_weather * 0.46 * (0.45 + 0.55 * corr)
            chalk_col = base * 0.52 + np.array([154.0, 160.0, 164.0], dtype=np.float32) * 0.48
            rgb = rgb * (1.0 - chalk_mask[..., None]) + chalk_col * chalk_mask[..., None]

            trough_bias = 0.52 + 0.48 * (1.0 - corr)
            top_runoff = np.clip(1.0 - yy / 0.70, 0.0, 1.0) ** 0.78
            streak_pat = np.clip((n_streak * 0.58 + n_drip_fine * 0.42 - 0.34) * 2.0, 0.0, 1.0)
            top_mold = top_runoff * streak_pat * trough_bias * monsoon_weather * 0.82

            bot_mold_zone = np.clip((yy - 0.52) / 0.48, 0.0, 1.0) ** 1.22
            bot_mold = (
                bot_mold_zone
                * np.clip((n_streak * 0.52 + n_low * 0.48 - 0.24) * 1.85, 0.0, 1.0)
                * monsoon_weather
                * 0.84
            )
            mold_mask = np.clip(np.maximum(top_mold, bot_mold), 0.0, 0.86)
            mold_col = np.array([28.0, 32.0, 28.0], dtype=np.float32)
            rgb = rgb * (1.0 - mold_mask[..., None]) + mold_col * mold_mask[..., None]

            mud_splash = (
                np.clip((yy - 0.70) / 0.30, 0.0, 1.0) ** 1.25
                * np.clip((n_fine * 0.45 + n_streak * 0.55 - 0.20) * 1.9, 0.0, 1.0)
                * monsoon_weather
                * 0.68
            )
            mud_col = np.array([108.0, 88.0, 58.0], dtype=np.float32)
            rgb = rgb * (1.0 - mud_splash[..., None]) + mud_col * mud_splash[..., None]

        rust_mask = np.zeros((h, w), dtype=np.float32)
        if rust > 0.0:
            n_rust = stretch_field(tileable_noise(h, w, 4.5, 34.0, seed + 4, aniso_x=0.40, aniso_y=2.8), 3.0, 97.0)
            n_speck = stretch_field(tileable_noise(h, w, 26.0, 140.0, seed + 5), 3.0, 97.0)
            rust_broad = np.clip((n_rust - (0.68 - rust * 0.34)) * 2.8, 0.0, 1.0) * (0.30 + 0.70 * yy)
            rust_speck = np.clip((n_speck - (0.76 - rust * 0.22)) * 4.0, 0.0, 1.0) * (0.4 + 0.6 * (1.0 - corr))
            rust_mask = np.clip(np.maximum(rust_broad, rust_speck * 0.78), 0.0, 1.0)
            rust_col = np.array([116.0, 64.0, 38.0], dtype=np.float32)
            rgb = rgb * (1.0 - rust_mask[..., None] * 0.78) + rust_col * (rust_mask[..., None] * 0.78)

        bot = np.clip((yy - 0.68) / 0.32, 0.0, 1.0) ** 1.25 * (0.38 + 0.62 * n_streak) * dirt_bottom
        dirt_col = np.array([78.0, 72.0, 60.0], dtype=np.float32)
        rgb = rgb * (1.0 - bot[..., None]) + dirt_col * bot[..., None]

        bump = np.clip(
            0.14 + 0.70 * np.broadcast_to(corr, (h, w)) + purlin_bump + (n_fine - 0.5) * 0.08 - rust_mask * 0.07,
            0.0,
            1.0,
        )
        rough = np.clip(
            base_rough
            - 0.08 * corr
            + 0.14 * n_streak
            + 0.26 * rust_mask
            + 0.26 * mold_mask
            + 0.18 * chalk_mask
            + 0.24 * bot
            + 0.06 * n_fine,
            0.24,
            0.96,
        )
        normal_img = height_to_normal_map(bump, strength=5.0, tileable=True) if monsoon_weather > 0.0 else None

        self.save_pbr(
            key,
            Image.fromarray(clamp_u8(rgb), "RGB"),
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump * 255.0), "L"),
            normal_img=normal_img,
        )

    def gen_small_gray_grid_tile(self) -> None:
        """1024x1024 Booth plinth 10x10cm heavily weathered exterior gray ceramic grid tiles."""
        h, w = 1024, 1024
        n_tiles = 10
        rng = np.random.default_rng(341)
        n_low = stretch_field(tileable_noise(h, w, 2.0, 11.0, seed=340), 3.0, 97.0)
        n_med = stretch_field(tileable_noise(h, w, 6.0, 34.0, seed=342), 3.0, 97.0)
        n_fine = stretch_field(tileable_noise(h, w, 45.0, 210.0, seed=343), 2.5, 97.5)
        n_drip = stretch_field(tileable_noise(h, w, 4.5, 36.0, seed=344, aniso_x=0.30, aniso_y=3.6), 3.0, 97.0)
        n_moss = stretch_field(tileable_noise(h, w, 5.0, 28.0, seed=345), 3.0, 97.0)

        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        rf = yy / (h / n_tiles)
        cf = xx / (w / n_tiles)
        ri = np.floor(rf).astype(np.int32) % n_tiles
        ci = np.floor(cf).astype(np.int32) % n_tiles
        ry = rf - np.floor(rf)
        cx = cf - np.floor(cf)

        tile_cols = np.zeros((n_tiles, n_tiles, 3), dtype=np.float32)
        for r in range(n_tiles):
            for c in range(n_tiles):
                v = rng.uniform(98.0, 134.0)
                warm = rng.uniform(-6.0, 6.0)
                tile_cols[r, c] = np.array([v + warm, v + warm * 0.4, v - rng.uniform(4.0, 11.0)])

        rgb = tile_cols[ri, ci].copy()
        rgb += (n_low[..., None] - 0.5) * 24.0 + (n_med[..., None] - 0.5) * 20.0 + (n_fine[..., None] - 0.5) * 16.0

        gw = 0.076
        dy = np.minimum(ry, 1.0 - ry)
        dx = np.minimum(cx, 1.0 - cx)
        d_edge = np.minimum(dy, dx)
        grout = np.clip((gw - d_edge) / 0.022, 0.0, 1.0)
        bevel = np.clip((d_edge - gw) / 0.055, 0.0, 1.0)
        grime_lip = np.clip((gw + 0.085 - d_edge) / 0.085, 0.0, 1.0) * (1.0 - grout) * (0.45 + 0.55 * n_med)

        grout_col = np.array([30.0, 29.0, 26.0], dtype=np.float32) + (n_fine[..., None] - 0.5) * 14.0
        rgb = rgb * (1.0 - grime_lip[..., None] * 0.48) + grout_col * (grime_lip[..., None] * 0.48)
        rgb = rgb * (1.0 - grout[..., None]) + grout_col * grout[..., None]

        y_norm = yy / h
        bot_zone = np.clip((y_norm - 0.52) / 0.48, 0.0, 1.0) ** 1.25
        damp = bot_zone * (0.42 + 0.58 * n_drip)
        bot_moss = bot_zone * np.clip((n_moss - 0.42) * 2.4, 0.0, 1.0)
        rgb = rgb * (1.0 - damp[..., None] * 0.62) + np.array([44.0, 43.0, 37.0]) * (damp[..., None] * 0.62)
        rgb = rgb * (1.0 - bot_moss[..., None] * 0.55) + np.array([48.0, 60.0, 34.0]) * (bot_moss[..., None] * 0.55)

        top_drip = np.clip(1.0 - y_norm / 0.34, 0.0, 1.0) * np.clip((n_drip - 0.42) * 2.0, 0.0, 0.62)
        rgb = rgb * (1.0 - top_drip[..., None] * 0.52) + np.array([50.0, 49.0, 44.0]) * (top_drip[..., None] * 0.52)

        bump = np.clip(0.10 + 0.74 * bevel + (n_fine - 0.5) * 0.12 - grout * 0.16, 0.0, 1.0)
        normal_img = height_to_normal_map(bump, strength=5.8, tileable=True)
        rough = np.clip(
            0.58 + 0.36 * grout + 0.16 * grime_lip + 0.16 * damp + 0.10 * bot_moss + (n_med - 0.5) * 0.12,
            0.52,
            0.97,
        )

        self.save_pbr(
            "tex_small_gray_grid_tile",
            Image.fromarray(clamp_u8(rgb), "RGB"),
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump * 255.0), "L"),
            normal_img=normal_img,
        )

    def gen_booth_top_louver(self) -> None:
        """1024x512 Brushed stainless booth top hat with high-contrast vertical louver vents + front 'I' bar."""
        h, w = 512, 1024
        n_brush = tileable_noise(h, w, 25.0, 180.0, seed=351, aniso_x=0.12, aniso_y=6.0)
        n_low = tileable_noise(h, w, 2.0, 14.0, seed=352)

        base = np.array([186.0, 192.0, 196.0], dtype=np.float32)
        rgb = np.broadcast_to(base, (h, w, 3)).copy()
        rgb += (n_brush[..., None] - 0.5) * 20.0 + (n_low[..., None] - 0.5) * 14.0
        bump = np.full((h, w), 0.62, dtype=np.float32) + (n_brush - 0.5) * 0.06
        rough = np.full((h, w), 0.28, dtype=np.float32) + (n_brush - 0.5) * 0.08

        yy = np.arange(h, dtype=np.float32)[:, None]
        for rim_y in (46.0, h - 46.0):
            g = np.exp(-((yy - rim_y) / 7.0) ** 2)
            rgb -= g[..., None] * 56.0
            bump -= g * 0.30

        xx = np.arange(w, dtype=np.float32)[None, :]
        in_y = ((yy >= 76) & (yy <= h - 76)).astype(np.float32)
        in_x = (((xx >= 48) & (xx <= 392)) | ((xx >= 632) & (xx <= 976))).astype(np.float32)
        in_bank = in_x * in_y

        slat_phase = ((xx - 48.0) % 24.0) / 24.0
        slat_hole = (
            np.clip(np.minimum((slat_phase - 0.24) / 0.06, (0.76 - slat_phase) / 0.06), 0.0, 1.0) * in_bank
        )
        blade_hl = np.exp(-(((slat_phase - 0.16) / 0.09) ** 2)) * in_bank
        blade_shade = np.exp(-(((slat_phase - 0.84) / 0.10) ** 2)) * in_bank

        rgb += blade_hl[..., None] * 42.0
        rgb -= blade_shade[..., None] * 34.0
        rgb = rgb * (1.0 - slat_hole[..., None] * 0.90) + np.array([14.0, 16.0, 19.0]) * (slat_hole[..., None] * 0.90)

        bay_frame = ((np.abs(yy - 76) < 6) | (np.abs(yy - (h - 76)) < 6)).astype(np.float32) * in_x
        rgb -= bay_frame[..., None] * 55.0

        louver_h = 0.94 * (1.0 - slat_hole) + 0.04 * slat_hole
        bump = bump * (1.0 - in_bank) + louver_h * in_bank
        bump = np.clip(bump - bay_frame * 0.24, 0.0, 1.0)
        rough = np.clip(rough * (1.0 - slat_hole) + 0.90 * slat_hole, 0.18, 0.95)
        normal_img = height_to_normal_map(bump, strength=7.5, tileable=False)

        img = Image.fromarray(clamp_u8(rgb), "RGB")
        d = ImageDraw.Draw(img)
        cx = w // 2
        d.rectangle((cx - 88, 66, cx + 88, h - 66), fill=(198, 204, 210), outline=(92, 98, 104), width=6)
        blue_i = (52, 122, 178)
        d.rectangle((cx - 56, 92, cx + 56, 134), fill=blue_i)
        d.rectangle((cx - 28, 130, cx + 28, h - 130), fill=blue_i)
        d.rectangle((cx - 56, h - 134, cx + 56, h - 92), fill=blue_i)

        self.save_pbr(
            "tex_booth_top_louver",
            img,
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump * 255.0), "L"),
            normal_img=normal_img,
        )

    def gen_red_water_barrier_plain(self) -> None:
        """1024x1024 Plain molded rose-red water barrier."""
        img, rough, bump, normal = self._make_red_water_barrier_base(seed=360, with_text=False)
        self.save_pbr("tex_red_water_barrier", img, rough, bump, normal_img=normal)

    def gen_tan_barrier_parkingsystem(self) -> None:
        """512x1024 Champagne-tan barrier cabinet with red LED strip, blue car-pin badge, and diamond grille."""
        w, h = 512, 1024
        base = np.array(hex_to_rgb("#8C786C"), dtype=np.float32)
        n_low = tileable_noise(h, w, 2.0, 12.0, seed=371)
        n_fine = tileable_noise(h, w, 45.0, 220.0, seed=372)
        rgb = np.broadcast_to(base, (h, w, 3)).copy()
        rgb += (n_low[..., None] - 0.5) * 14.0 + (n_fine[..., None] - 0.5) * 8.0

        yy = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
        scuff = np.clip((yy - 0.80) / 0.20, 0.0, 1.0) * (0.4 + 0.6 * n_low)
        rgb = rgb * (1.0 - scuff[..., None] * 0.30) + np.array([78.0, 74.0, 68.0]) * (scuff[..., None] * 0.30)

        img = Image.fromarray(clamp_u8(rgb), "RGB")
        d = ImageDraw.Draw(img)
        bump_img = Image.new("L", (w, h), 140)
        bd = ImageDraw.Draw(bump_img)

        d.rectangle((0, 0, w, 48), fill=(36, 38, 42))
        d.rectangle((10, 56, w - 10, h - 12), outline=(92, 78, 68), width=4)

        d.rounded_rectangle((112, 146, w - 112, 198), radius=10, fill=(38, 14, 14), outline=(72, 60, 54), width=3)
        bd.rounded_rectangle((112, 146, w - 112, 198), radius=10, fill=80)
        for lx in range(132, w - 126, 22):
            for ly in (161, 183):
                d.ellipse((lx - 5, ly - 5, lx + 5, ly + 5), fill=(255, 42, 34))

        bx0, by0, bx1, by1 = 158, 266, w - 158, 462
        d.rounded_rectangle((bx0, by0, bx1, by1), radius=30, fill=(240, 244, 248))
        d.rounded_rectangle((bx0 + 8, by0 + 8, bx1 - 8, by1 - 8), radius=24, fill=(18, 108, 184))
        cx, cy = w // 2, (by0 + by1) // 2 - 8
        d.ellipse((cx - 56, cy - 58, cx + 56, cy + 54), fill=(246, 248, 250))
        d.polygon([(cx - 42, cy + 32), (cx + 42, cy + 32), (cx, cy + 84)], fill=(246, 248, 250))
        d.ellipse((cx - 44, cy - 46, cx + 44, cy + 42), fill=(18, 108, 184))
        d.polygon([(cx - 22, cy - 20), (cx + 22, cy - 20), (cx + 28, cy - 2), (cx - 28, cy - 2)], fill=(246, 248, 250))
        d.rounded_rectangle((cx - 32, cy - 4, cx + 32, cy + 18), radius=6, fill=(246, 248, 250))
        d.rectangle((cx - 26, cy + 16, cx - 12, cy + 28), fill=(246, 248, 250))
        d.rectangle((cx + 12, cy + 16, cx + 26, cy + 28), fill=(246, 248, 250))
        d.ellipse((cx - 24, cy + 2, cx - 14, cy + 12), fill=(18, 108, 184))
        d.ellipse((cx + 14, cy + 2, cx + 24, cy + 12), fill=(18, 108, 184))

        font_ps, sw_ps = self.font("latin_bold_italic", 50)
        if self.fonts["latin_synthetic_italic"]:
            draw_italic_centered_text(img, w / 2.0, 514, "parkingsystem", font_ps, (242, 242, 240), stroke_width=sw_ps)
        else:
            draw_centered_text(d, w / 2.0, 514, "parkingsystem", font_ps, (242, 242, 240), stroke_width=sw_ps)

        gx0, gy0, gx1, gy1 = 68, 690, w - 68, 945
        step = 24
        for r_i, gy in enumerate(range(gy0, gy1, step)):
            off_x = (step // 2) if (r_i % 2 == 1) else 0
            for gx in range(gx0 + off_x, gx1, step):
                pts = [(gx, gy - 7), (gx + 7, gy), (gx, gy + 7), (gx - 7, gy)]
                d.polygon(pts, fill=(36, 32, 30))
                bd.polygon(pts, fill=35)

        rough = np.clip(0.38 + 0.10 * n_low + 0.35 * scuff + 0.05 * n_fine, 0.25, 0.92)
        self.save_pbr(
            "tex_tan_barrier_parkingsystem",
            img,
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            bump_img,
        )

    def gen_raw_cement_wall(self) -> None:
        """1024x1024 Coarse sand-plastered weathered cement wall (#787067)."""
        h, w = 1024, 1024
        base = np.array(hex_to_rgb("#787067"), dtype=np.float32)
        n_low = stretch_field(tileable_noise(h, w, 1.5, 9.0, seed=381), 3.0, 97.0)
        n_med = stretch_field(tileable_noise(h, w, 8.0, 42.0, seed=382), 3.0, 97.0)
        n_sand = stretch_field(tileable_noise(h, w, 65.0, 320.0, seed=383), 2.5, 97.5)
        n_grit = stretch_field(tileable_noise(h, w, 150.0, 480.0, seed=385), 2.5, 97.5)
        n_drip = stretch_field(tileable_noise(h, w, 3.5, 32.0, seed=384, aniso_x=0.24, aniso_y=4.0), 3.0, 97.0)
        n_drip_f = stretch_field(tileable_noise(h, w, 14.0, 96.0, seed=389, aniso_x=0.18, aniso_y=5.2), 3.0, 97.0)

        rgb = np.broadcast_to(base, (h, w, 3)).copy()
        rgb += (
            (n_low[..., None] - 0.5) * 28.0
            + (n_med[..., None] - 0.5) * 22.0
            + (n_sand[..., None] - 0.5) * 26.0
            + (n_grit[..., None] - 0.5) * 18.0
        )

        xx = np.arange(w, dtype=np.float32)[None, :]
        seam = np.exp(-((np.minimum(xx, w - xx) / 4.0) ** 2))
        rgb -= seam[..., None] * 34.0

        yy = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]

        top_zone = np.clip(1.0 - yy / 0.66, 0.0, 1.0) ** 0.82
        top_streaks = top_zone * np.clip((n_drip * 0.56 + n_drip_f * 0.44 - 0.34) * 2.1, 0.0, 0.86)
        drip_col = np.array([34.0, 35.0, 30.0], dtype=np.float32)
        rgb = rgb * (1.0 - top_streaks[..., None] * 0.72) + drip_col * (top_streaks[..., None] * 0.72)

        mud_zone = np.clip((yy - 0.56) / 0.44, 0.0, 1.0) ** 1.25 * (0.38 + 0.62 * n_med)
        mud_col = np.array([112.0, 89.0, 56.0], dtype=np.float32)
        rgb = rgb * (1.0 - mud_zone[..., None] * 0.70) + mud_col * (mud_zone[..., None] * 0.70)

        bot_mold = np.clip((yy - 0.44) / 0.56, 0.0, 1.0) ** 1.15 * np.clip(
            (n_drip * 0.55 + n_med * 0.45 - 0.40) * 2.1, 0.0, 1.0
        )
        mold_col = np.array([38.0, 41.0, 34.0], dtype=np.float32)
        rgb = rgb * (1.0 - bot_mold[..., None] * 0.62) + mold_col * (bot_mold[..., None] * 0.62)

        bump = np.clip(
            0.52 + (n_med - 0.5) * 0.18 + (n_sand - 0.5) * 0.32 + (n_grit - 0.5) * 0.24 - seam * 0.32,
            0.0,
            1.0,
        )
        normal_img = height_to_normal_map(bump, strength=5.2, tileable=True)
        rough = np.clip(
            0.85 + 0.09 * mud_zone + 0.08 * np.maximum(top_streaks, bot_mold) + (n_sand - 0.5) * 0.08,
            0.72,
            0.99,
        )

        self.save_pbr(
            "tex_raw_cement_wall",
            Image.fromarray(clamp_u8(rgb), "RGB"),
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump * 255.0), "L"),
            normal_img=normal_img,
        )

    def gen_weathered_concrete_plinth(self) -> None:
        """1024x1024 Old cast concrete low wall plinth with monsoon runoff & mud splash."""
        h, w = 1024, 1024
        base = np.array([128.0, 126.0, 120.0], dtype=np.float32)
        n_low = tileable_noise(h, w, 2.0, 12.0, seed=391)
        n_drip = tileable_noise(h, w, 4.0, 36.0, seed=392, aniso_x=0.22, aniso_y=4.2)
        n_drip2 = tileable_noise(h, w, 14.0, 110.0, seed=394, aniso_x=0.18, aniso_y=5.4)
        n_fine = tileable_noise(h, w, 52.0, 260.0, seed=393)

        rgb = np.broadcast_to(base, (h, w, 3)).copy()
        rgb += (n_low[..., None] - 0.5) * 26.0 + (n_fine[..., None] - 0.5) * 20.0

        yy = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]

        streak_pat = np.clip((n_drip * 0.55 + n_drip2 * 0.45 - 0.30) * 2.1, 0.0, 1.0)
        top_runoff = streak_pat * (0.45 + 0.55 * (1.0 - yy * 0.45))
        mold_col = np.array([42.0, 46.0, 38.0], dtype=np.float32)
        rgb = rgb * (1.0 - top_runoff[..., None] * 0.72) + mold_col * (top_runoff[..., None] * 0.72)

        bot_mud = np.clip((yy - 0.66) / 0.34, 0.0, 1.0) ** 1.3 * (0.42 + 0.58 * n_low)
        mud_col = np.array([96.0, 82.0, 58.0], dtype=np.float32)
        rgb = rgb * (1.0 - bot_mud[..., None] * 0.54) + mud_col * (bot_mud[..., None] * 0.54)

        bump = np.clip(0.52 + (n_low - 0.5) * 0.18 + (n_fine - 0.5) * 0.26, 0.0, 1.0)
        normal_img = height_to_normal_map(bump, strength=3.6, tileable=True)
        rough = np.clip(0.84 + 0.11 * top_runoff + 0.09 * bot_mud + (n_fine - 0.5) * 0.08, 0.68, 0.99)

        self.save_pbr(
            "tex_weathered_concrete_plinth",
            Image.fromarray(clamp_u8(rgb), "RGB"),
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump * 255.0), "L"),
            normal_img=normal_img,
        )

    def gen_tent_gray_oxford(self) -> None:
        """1024x1024 Deep charcoal-olive heavy-duty 600D Oxford canopy fabric (#4A4D43)."""
        h, w = 1024, 1024
        base = np.array(hex_to_rgb("#4A4D43"), dtype=np.float32)
        n_low = tileable_noise(h, w, 1.5, 8.0, seed=3951)
        n_fold = tileable_noise(h, w, 2.5, 16.0, seed=3952, aniso_x=0.40, aniso_y=2.2)
        n_dust = tileable_noise(h, w, 6.0, 34.0, seed=3953)
        n_fine = tileable_noise(h, w, 55.0, 240.0, seed=3954)

        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        wx = np.sin(xx / w * 2.0 * math.pi * 128.0)
        wy = np.sin(yy / h * 2.0 * math.pi * 128.0)
        weave_coarse = 0.5 + 0.5 * (
            0.55 * wx * wy
            + 0.25 * np.sin(xx / w * 2.0 * math.pi * 256.0)
            + 0.20 * np.sin(yy / h * 2.0 * math.pi * 256.0)
        )

        fold_wave = np.sin((xx * 0.85 + yy * 0.52) / w * 2.0 * math.pi * 4.0 + n_low * 3.8)
        folds = 0.5 + 0.5 * (0.52 * fold_wave + 0.48 * (n_fold * 2.0 - 1.0))

        rgb = np.broadcast_to(base, (h, w, 3)).copy()
        rgb *= 0.86 + 0.26 * folds[..., None]
        rgb += (weave_coarse[..., None] - 0.5) * 18.0 + (n_fine[..., None] - 0.5) * 9.0

        dust_amt = np.clip((n_dust * 0.6 + n_low * 0.4 - 0.42) * 1.35, 0.0, 0.34)
        dust_col = np.array([124.0, 122.0, 112.0], dtype=np.float32)
        rgb = rgb * (1.0 - dust_amt[..., None]) + dust_col * dust_amt[..., None]

        bump = np.clip(0.22 + 0.38 * folds + 0.34 * weave_coarse + (n_fine - 0.5) * 0.06, 0.0, 1.0)
        normal_img = height_to_normal_map(bump, strength=3.8, tileable=True)
        rough = np.clip(0.80 + 0.09 * (1.0 - folds) + 0.10 * dust_amt + (n_fine - 0.5) * 0.06, 0.72, 0.96)

        self.save_pbr(
            "tex_tent_gray_oxford",
            Image.fromarray(clamp_u8(rgb), "RGB"),
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump * 255.0), "L"),
            normal_img=normal_img,
        )

    def gen_blue_tarpaulin(self) -> None:
        """1024x1024 Stiff woven PE plastic blue tarpaulin (#0B467C)."""
        h, w = 1024, 1024
        base = np.array(hex_to_rgb("#0B467C"), dtype=np.float32)
        n_low = tileable_noise(h, w, 1.5, 6.0, seed=3961)
        n_mid = tileable_noise(h, w, 8.0, 42.0, seed=3962)
        n_vpleat = tileable_noise(h, w, 1.5, 10.0, seed=3963, aniso_x=1.8, aniso_y=0.18)

        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        xn = xx / w
        yn = yy / h

        grid_n = 144.0
        gx = (xn * grid_n) % 1.0
        gy = (yn * grid_n) % 1.0
        ix = np.floor(xn * grid_n).astype(np.int32)
        iy = np.floor(yn * grid_n).astype(np.int32)
        over = (ix + iy) % 2 == 0
        rib_x = np.sin(gx * math.pi)
        rib_y = np.sin(gy * math.pi)
        pe_weave = np.where(over, 0.65 * rib_x + 0.35 * rib_y, 0.35 * rib_x + 0.65 * rib_y)
        tape_gap = np.maximum(
            np.exp(-((np.minimum(gx, 1.0 - gx) / 0.08) ** 2)),
            np.exp(-((np.minimum(gy, 1.0 - gy) / 0.08) ** 2)),
        )

        sway = (n_low - 0.5) * 0.055
        p_vert = ((xn + sway) * 4.0) % 1.0
        pleat_v = 1.0 - np.abs(2.0 * p_vert - 1.0)
        p_diag = (xn * 2.0 + yn * 1.0 + sway * 0.6) % 1.0
        fold_d = 1.0 - np.abs(2.0 * p_diag - 1.0)
        h_crease = np.exp(-((((yn - 0.50 + sway * 0.25) / 0.028)) ** 2))

        stiff_folds = np.clip(0.58 * pleat_v + 0.24 * fold_d + 0.18 * n_vpleat - 0.10 * h_crease, 0.0, 1.0)
        crease_edge = np.clip((pleat_v - 0.94) * 16.0, 0.0, 1.0) * 0.45 + h_crease * 0.35

        rgb = np.broadcast_to(base, (h, w, 3)).copy()
        rgb *= 0.76 + 0.38 * stiff_folds[..., None]
        rgb += (pe_weave[..., None] - 0.55) * 20.0 - tape_gap[..., None] * 10.0
        rgb = rgb * (1.0 - crease_edge[..., None] * 0.20) + np.array([72.0, 118.0, 162.0]) * (
            crease_edge[..., None] * 0.20
        )

        dirt = np.clip((yn - 0.78) / 0.22, 0.0, 1.0) * (0.4 + 0.6 * n_mid) * 0.22
        rgb = rgb * (1.0 - dirt[..., None]) + np.array([82.0, 86.0, 88.0]) * dirt[..., None]

        bump = np.clip(0.18 + 0.50 * stiff_folds + 0.24 * pe_weave - 0.08 * tape_gap, 0.0, 1.0)
        normal_img = height_to_normal_map(bump, strength=3.6, tileable=True)
        rough = np.clip(
            0.40 + 0.09 * (1.0 - stiff_folds) + 0.05 * tape_gap + 0.08 * dirt + (n_mid - 0.5) * 0.05,
            0.38,
            0.58,
        )

        self.save_pbr(
            "tex_blue_tarpaulin",
            Image.fromarray(clamp_u8(rgb), "RGB"),
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump * 255.0), "L"),
            normal_img=normal_img,
        )

    def gen_white_tarp_board(self) -> None:
        """1024x1024 Guard-tent north barrier board (top 72% white woven tarp, bottom 28% weathered wood)."""
        h, w = 1024, 1024
        split_y = int(round(h * 0.72))

        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        yn = yy / h
        xn = xx / w

        n_low = tileable_noise(h, w, 1.5, 8.0, seed=3971)
        n_med = tileable_noise(h, w, 8.0, 44.0, seed=3972)
        n_fine = tileable_noise(h, w, 45.0, 210.0, seed=3973)
        n_drape = tileable_noise(h, w, 2.0, 12.0, seed=3976, aniso_x=0.45, aniso_y=2.6)
        n_wood_h = tileable_noise(h, w, 5.0, 38.0, seed=3974, aniso_x=4.5, aniso_y=0.20)
        n_wood_f = tileable_noise(h, w, 24.0, 160.0, seed=3975, aniso_x=6.0, aniso_y=0.14)

        white_base = np.array([214.0, 211.0, 204.0], dtype=np.float32)
        gx = (xn * 136.0) % 1.0
        gy = (yn * 136.0) % 1.0
        pe_grid = 0.5 * np.sin(gx * math.pi) + 0.5 * np.sin(gy * math.pi)

        sway = (n_low - 0.5) * 0.08
        w1 = 0.5 + 0.5 * np.sin((xn * 2.2 + yn * 1.4 + sway) * math.pi * 2.0)
        c1 = np.exp(-((((xn * 0.85 - yn * 0.55 - 0.08 + sway * 0.5) / 0.042)) ** 2))
        c2 = np.exp(-((((xn * 0.70 - yn * 0.65 - 0.28 + sway * 0.4) / 0.036)) ** 2))
        c3 = np.exp(-((((xn * 0.55 + yn * 0.80 - 0.62 + sway * 0.5) / 0.048)) ** 2))
        c4 = np.exp(-((((xn * 0.90 + yn * 0.35 - 0.85 + sway * 0.4) / 0.038)) ** 2))
        creases = np.clip(c1 * 0.75 + c2 * 0.65 + c3 * 0.60 + c4 * 0.55, 0.0, 1.0)
        folds = np.clip(0.42 + 0.22 * w1 + 0.16 * n_drape + 0.20 * creases, 0.0, 1.0)

        tarp_rgb = np.broadcast_to(white_base, (h, w, 3)).copy()
        tarp_rgb *= 0.85 + 0.19 * folds[..., None]
        crease_sh = np.exp(-((((xn * 0.85 - yn * 0.55 - 0.04 + sway * 0.5) / 0.045)) ** 2)) * 0.58 + (
            np.exp(-((((xn * 0.70 - yn * 0.65 - 0.24 + sway * 0.4) / 0.040)) ** 2)) * 0.50
        )
        tarp_rgb -= crease_sh[..., None] * 16.0
        tarp_rgb += (pe_grid[..., None] - 0.6) * 11.0 + (n_fine[..., None] - 0.5) * 7.0

        dust_smudge = np.clip((n_drape * 0.55 + n_med * 0.45 - 0.46) * 1.10, 0.0, 0.30)
        dust_col = np.array([164.0, 162.0, 158.0], dtype=np.float32)
        tarp_rgb = tarp_rgb * (1.0 - dust_smudge[..., None] * 0.36) + dust_col * (dust_smudge[..., None] * 0.36)

        near_seam_top = np.clip(1.0 - np.abs(yy - split_y) / 85.0, 0.0, 1.0) * (yy < split_y).astype(np.float32)
        seam_dirt = near_seam_top * 0.20 * (0.5 + 0.5 * n_med)
        tarp_rgb = tarp_rgb * (1.0 - seam_dirt[..., None]) + np.array([138.0, 136.0, 132.0]) * seam_dirt[..., None]

        tarp_bump = np.clip(0.30 + 0.44 * folds - 0.10 * crease_sh + 0.16 * pe_grid + (n_fine - 0.5) * 0.04, 0.0, 1.0)
        tarp_rough = np.clip(0.50 + 0.14 * (1.0 - folds) + 0.16 * dust_smudge + 0.08 * near_seam_top, 0.44, 0.84)

        wood_base = np.array([94.0, 69.0, 49.0], dtype=np.float32)
        wood_rgb = np.broadcast_to(wood_base, (h, w, 3)).copy()
        wood_rgb += (n_wood_h[..., None] - 0.5) * 38.0 + (n_wood_f[..., None] - 0.5) * 24.0 + (n_low[..., None] - 0.5) * 18.0
        plank_y = split_y + (h - split_y) * 0.52
        plank_seam = np.exp(-(((yy - plank_y) / 3.2) ** 2))
        wood_rgb -= plank_seam[..., None] * 38.0

        ground_dust = np.clip((yy - (h - 90.0)) / 90.0, 0.0, 1.0) ** 1.3 * (0.45 + 0.55 * n_med)
        wood_rgb = wood_rgb * (1.0 - ground_dust[..., None] * 0.42) + np.array([124.0, 118.0, 108.0]) * (
            ground_dust[..., None] * 0.42
        )

        wood_bump = np.clip(
            0.58 + (n_wood_h - 0.5) * 0.20 + (n_wood_f - 0.5) * 0.22 - plank_seam * 0.34,
            0.0,
            1.0,
        )
        wood_rough = np.clip(0.84 + 0.08 * ground_dust + (n_wood_f - 0.5) * 0.10, 0.72, 0.97)

        seam_y = split_y + (n_low[split_y, :][None, :] - 0.5) * 6.0
        is_wood = np.clip((yy - seam_y) / 3.0, 0.0, 1.0)
        ao_lip = np.exp(-(((yy - (seam_y - 6.0)) / 7.5) ** 2)) * (1.0 - is_wood)
        wood_bevel = np.exp(-(((yy - (seam_y + 4.0)) / 4.0) ** 2)) * is_wood

        rgb = tarp_rgb * (1.0 - is_wood[..., None]) + wood_rgb * is_wood[..., None]
        rgb -= ao_lip[..., None] * 48.0
        rgb += wood_bevel[..., None] * 18.0

        bump = tarp_bump * (1.0 - is_wood) + wood_bump * is_wood - ao_lip * 0.18 + wood_bevel * 0.14
        bump_clamped = np.clip(bump, 0.0, 1.0)
        rough = tarp_rough * (1.0 - is_wood) + wood_rough * is_wood
        normal_img = height_to_normal_map(bump_clamped, strength=3.4, tileable=False)

        self.save_pbr(
            "tex_white_tarp_board",
            Image.fromarray(clamp_u8(rgb), "RGB"),
            Image.fromarray(clamp_u8(np.clip(rough, 0.38, 0.98) * 255.0), "L"),
            Image.fromarray(clamp_u8(bump_clamped * 255.0), "L"),
            normal_img=normal_img,
        )

    def gen_beige_tile_pillar(self) -> None:
        """1024x1024 Off-white narrow ceramic strip tiles for across-street fence pillars."""
        h, w = 1024, 1024
        rows, cols = 24, 6
        rng = np.random.default_rng(401)
        n_med = tileable_noise(h, w, 6.0, 32.0, seed=402)

        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        rf = yy / (h / rows)
        ri = np.floor(rf).astype(np.int32) % rows
        ry = rf - np.floor(rf)
        cf = (xx / (w / cols)) + (ri % 2) * 0.5
        ci = np.floor(cf).astype(np.int32) % cols
        cx = cf - np.floor(cf)

        tiles = np.zeros((rows, cols, 3), dtype=np.float32)
        for r in range(rows):
            for c in range(cols):
                v = rng.uniform(208.0, 224.0)
                tiles[r, c] = np.array([v, v - 3.0, v - 11.0])

        rgb = tiles[ri, ci].copy() + (n_med[..., None] - 0.5) * 14.0
        grout = np.maximum(
            np.clip((0.09 - np.minimum(ry, 1.0 - ry)) / 0.03, 0.0, 1.0),
            np.clip((0.03 - np.minimum(cx, 1.0 - cx)) / 0.012, 0.0, 1.0),
        )
        rgb = rgb * (1.0 - grout[..., None]) + np.array([132.0, 130.0, 124.0]) * grout[..., None]
        bump = np.clip(0.72 - grout * 0.45 + (n_med - 0.5) * 0.06, 0.0, 1.0)
        rough = np.clip(0.36 + 0.48 * grout + (n_med - 0.5) * 0.08, 0.25, 0.95)

        self.save_pbr(
            "tex_beige_tile_pillar",
            Image.fromarray(clamp_u8(rgb), "RGB"),
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump * 255.0), "L"),
        )

    # =======================================================================
    # PART 3: AUXILIARY PBR SETS REFERENCED BY LAYOUT SPEC
    # =======================================================================

    def gen_auxiliary_pbr_sets(self) -> None:
        """Generate remaining material texture sets so the 65-key manifest is 100% complete."""
        h, w = 1024, 1024
        n_b = tileable_noise(h, w, 30.0, 220.0, seed=411, aniso_x=0.10, aniso_y=6.5)
        n_l = tileable_noise(h, w, 2.0, 12.0, seed=412)
        rgb = np.broadcast_to(np.array([194.0, 198.0, 202.0], dtype=np.float32), (h, w, 3)).copy()
        rgb += (n_b[..., None] - 0.5) * 20.0 + (n_l[..., None] - 0.5) * 12.0
        self.save_pbr(
            "tex_brushed_stainless",
            Image.fromarray(clamp_u8(rgb), "RGB"),
            Image.fromarray(clamp_u8(np.clip(0.24 + (n_b - 0.5) * 0.12 + (n_l - 0.5) * 0.06, 0.12, 0.55) * 255.0), "L"),
            Image.fromarray(clamp_u8(np.clip(0.50 + (n_b - 0.5) * 0.16, 0.0, 1.0) * 255.0), "L"),
        )

        gh, gw = 512, 512
        gn_b = stretch_field(tileable_noise(gh, gw, 2.0, 14.0, 415), 3.0, 97.0)
        gf_b = stretch_field(tileable_noise(gh, gw, 18.0, 95.0, 416), 3.0, 97.0)
        gy_b = np.linspace(0.0, 1.0, gh, dtype=np.float32)[:, None]
        gtop_b = np.array(hex_to_rgb("#152735"), dtype=np.float32)
        gbot_b = np.array(hex_to_rgb("#0C1821"), dtype=np.float32)
        grgb_b = np.broadcast_to(gtop_b * (1.0 - gy_b[..., None]) + gbot_b * gy_b[..., None], (gh, gw, 3)).copy()
        grgb_b += (gn_b[..., None] - 0.5) * 5.0 + (gf_b[..., None] - 0.5) * 2.5
        rain_smudge = np.clip((gn_b * 0.65 + gf_b * 0.35 - 0.66) * 2.8, 0.0, 1.0)
        grough_b = np.clip(0.042 + 0.010 * gn_b + 0.024 * rain_smudge, 0.040, 0.078)
        gbump_b = np.clip(0.50 + (gn_b - 0.5) * 0.012, 0.0, 1.0)
        self.save_pbr(
            "tex_booth_glass",
            Image.fromarray(clamp_u8(grgb_b), "RGB"),
            Image.fromarray(clamp_u8(grough_b * 255.0), "L"),
            Image.fromarray(clamp_u8(gbump_b * 255.0), "L"),
        )

        gn_c = tileable_noise(gh, gw, 3.0, 22.0, 417)
        gf_c = tileable_noise(gh, gw, 20.0, 110.0, 418)
        gbase_c = np.array(hex_to_rgb("#B6CEC8"), dtype=np.float32)
        grgb_c = (
            np.broadcast_to(gbase_c, (gh, gw, 3)).copy()
            + (gn_c[..., None] - 0.5) * 18.0
            + (gf_c[..., None] - 0.5) * 10.0
        )
        grough_c = np.clip(0.20 + 0.14 * gn_c + 0.06 * gf_c, 0.10, 0.55)
        gbump_c = np.clip(0.50 + (gf_c - 0.5) * 0.08, 0.0, 1.0)
        self.save_pbr(
            "tex_canopy_frosted_glass",
            Image.fromarray(clamp_u8(grgb_c), "RGB"),
            Image.fromarray(clamp_u8(grough_c * 255.0), "L"),
            Image.fromarray(clamp_u8(gbump_c * 255.0), "L"),
        )

        self._gen_corrugated_steel(
            "tex_dark_corrugated_roof", "#454A4C", seed=420, cycles=18, rust=0.22, dirt_bottom=0.25, base_rough=0.60
        )

        for key, hx, r0, s0, grime_s in [
            ("tex_dark_iron_fence", "#343230", 0.58, 425, 16.0),
            ("tex_galvanized_steel", "#AEB3B6", 0.36, 426, 20.0),
            ("tex_white_painted_steel", "#E4E4E0", 0.44, 427, 18.0),
            ("tex_rust_brown_pole", "#5D3B32", 0.66, 428, 26.0),
            ("tex_white_elec_box", "#DEDED8", 0.42, 429, 16.0),
            ("tex_orange_barrier_box", "#B16B30", 0.38, 430, 14.0),
            ("tex_yellow_exit_barrier", "#D49B1A", 0.38, 431, 14.0),
        ]:
            sh, sw = 512, 512
            n1 = tileable_noise(sh, sw, 2.0, 14.0, s0)
            n2 = tileable_noise(sh, sw, 18.0, 90.0, s0 + 1)
            b = np.array(hex_to_rgb(hx), dtype=np.float32)
            arr = (
                np.broadcast_to(b, (sh, sw, 3)).copy()
                + (n1[..., None] - 0.5) * grime_s
                + (n2[..., None] - 0.5) * (grime_s * 0.55)
            )
            self.save_pbr(
                key,
                Image.fromarray(clamp_u8(arr), "RGB"),
                Image.fromarray(clamp_u8(np.clip(r0 + (n1 - 0.5) * 0.16 + (n2 - 0.5) * 0.08, 0.15, 0.95) * 255.0), "L"),
                Image.fromarray(clamp_u8(np.clip(0.50 + (n2 - 0.5) * 0.14, 0.0, 1.0) * 255.0), "L"),
            )

        wh, ww = 1024, 1024
        nw = tileable_noise(wh, ww, 3.0, 28.0, seed=435, aniso_x=0.18, aniso_y=3.5)
        nf = tileable_noise(wh, ww, 24.0, 140.0, seed=436, aniso_x=0.12, aniso_y=5.0)
        wbase = np.array([106.0, 68.0, 48.0], dtype=np.float32)
        wrgb = np.broadcast_to(wbase, (wh, ww, 3)).copy() + (nw[..., None] - 0.5) * 30.0 + (nf[..., None] - 0.5) * 16.0
        self.save_pbr(
            "tex_old_wood",
            Image.fromarray(clamp_u8(wrgb), "RGB"),
            Image.fromarray(clamp_u8(np.clip(0.58 + (nw - 0.5) * 0.16, 0.35, 0.88) * 255.0), "L"),
            Image.fromarray(clamp_u8(np.clip(0.50 + (nf - 0.5) * 0.22, 0.0, 1.0) * 255.0), "L"),
        )

        bh, bw = 256, 1024
        bx = np.arange(bw)[None, :]
        stripe = (bx // 128) % 2 == 0
        brgb = np.where(stripe[..., None], np.array([232.0, 232.0, 230.0]), np.array([196.0, 40.0, 46.0]))
        bn = tileable_noise(bh, bw, 4.0, 32.0, seed=440)
        brgb = brgb + (bn[..., None] - 0.5) * 14.0
        self.save_pbr(
            "tex_red_white_boom",
            Image.fromarray(clamp_u8(brgb), "RGB"),
            Image.fromarray(clamp_u8(np.clip(0.32 + 0.14 * bn, 0.20, 0.70) * 255.0), "L"),
            Image.fromarray(clamp_u8(np.clip(0.50 + (bn - 0.5) * 0.08, 0.0, 1.0) * 255.0), "L"),
        )

        rh, rw = 512, 1024
        ry = np.linspace(0.0, 1.0, rh, dtype=np.float32)[:, None]
        rn = tileable_noise(rh, rw, 5.0, 40.0, seed=441)
        is_red = (ry > 0.38) & (ry < 0.86)
        rrgb = np.where(is_red[..., None], np.array([186.0, 42.0, 56.0]), np.array([224.0, 224.0, 220.0]))
        rrgb = rrgb + (rn[..., None] - 0.5) * 18.0
        self.save_pbr(
            "tex_red_white_rail",
            Image.fromarray(clamp_u8(rrgb), "RGB"),
            Image.fromarray(clamp_u8(np.clip(0.42 + 0.16 * rn, 0.25, 0.82) * 255.0), "L"),
            Image.fromarray(clamp_u8(np.clip(0.50 + (rn - 0.5) * 0.12, 0.0, 1.0) * 255.0), "L"),
        )

        ph, pw = 1024, 512
        py = np.linspace(0.0, 1.0, ph, dtype=np.float32)[:, None]
        pn = tileable_noise(ph, pw, 6.0, 42.0, seed=442)
        band = ((py > 0.14) & (py < 0.23)) | ((py > 0.30) & (py < 0.39)) | ((py > 0.46) & (py < 0.55))
        prgb = np.where(band[..., None], np.array([238.0, 238.0, 236.0]), np.array([208.0, 62.0, 38.0]))
        prgb = prgb + (pn[..., None] - 0.5) * 14.0
        self.save_pbr(
            "tex_red_white_bollard",
            Image.fromarray(clamp_u8(prgb), "RGB"),
            Image.fromarray(clamp_u8(np.where(band, 0.22, 0.44 + 0.10 * pn) * 255.0), "L"),
            Image.fromarray(clamp_u8(np.clip(0.50 + (pn - 0.5) * 0.10, 0.0, 1.0) * 255.0), "L"),
        )

        zh, zw = 512, 1024
        zy, zx = np.mgrid[0:zh, 0:zw].astype(np.float32)
        zn = tileable_noise(zh, zw, 6.0, 45.0, seed=443)
        zf = tileable_noise(zh, zw, 40.0, 180.0, seed=444)
        z_stripe = ((zx + zy * 0.65) // 96) % 2 == 0
        zrgb = np.where(z_stripe[..., None], np.array([204.0, 174.0, 48.0]), np.array([42.0, 42.0, 40.0]))
        zrgb += (zn[..., None] - 0.5) * 26.0 + (zf[..., None] - 0.5) * 16.0
        self.save_pbr(
            "tex_zebra_curb_base",
            Image.fromarray(clamp_u8(zrgb), "RGB"),
            Image.fromarray(clamp_u8(np.clip(0.80 + (zn - 0.5) * 0.14, 0.60, 0.98) * 255.0), "L"),
            Image.fromarray(clamp_u8(np.clip(0.52 + (zf - 0.5) * 0.20, 0.0, 1.0) * 255.0), "L"),
        )

        yh, yw = 1024, 1024
        yn = tileable_noise(yh, yw, 4.0, 32.0, seed=445)
        yf = tileable_noise(yh, yw, 40.0, 200.0, seed=446)
        ybase = np.array(hex_to_rgb("#C2A454"), dtype=np.float32)
        yrgb = np.broadcast_to(ybase, (yh, yw, 3)).copy() + (yn[..., None] - 0.5) * 24.0 + (yf[..., None] - 0.5) * 18.0
        chip = np.clip((yn - 0.64) * 3.0, 0.0, 0.45)
        yrgb = yrgb * (1.0 - chip[..., None]) + np.array([156.0, 152.0, 144.0]) * chip[..., None]
        self.save_pbr(
            "tex_yellow_road_paint",
            Image.fromarray(clamp_u8(yrgb), "RGB"),
            Image.fromarray(clamp_u8(np.clip(0.76 + 0.12 * chip + (yf - 0.5) * 0.08, 0.58, 0.96) * 255.0), "L"),
            Image.fromarray(clamp_u8(np.clip(0.55 - chip * 0.18 + (yf - 0.5) * 0.16, 0.0, 1.0) * 255.0), "L"),
        )

    # =======================================================================
    # PART 4: RGBA TRANSPARENT DECALS / MESHES & SPEED BUMP
    # =======================================================================

    @staticmethod
    def _apply_road_paint_wear(mask_img: Image.Image, seed: int, paint_hex: str = "#B59F52") -> Image.Image:
        mask = np.asarray(mask_img, dtype=np.float32) / 255.0
        h, w = mask.shape
        n_low = tileable_noise(h, w, 3.0, 18.0, seed)
        n_med = tileable_noise(h, w, 16.0, 80.0, seed + 1)
        n_fine = tileable_noise(h, w, 55.0, 240.0, seed + 2)

        base = np.array(hex_to_rgb(paint_hex), dtype=np.float32)
        rgb = np.broadcast_to(base, (h, w, 3)).copy()
        rgb += (n_low[..., None] - 0.5) * 24.0 + (n_fine[..., None] - 0.5) * 22.0

        wear = np.clip((n_med * 0.6 + n_fine * 0.4 - 0.52) * 1.4, 0.0, 0.42)
        alpha = np.clip(mask * (0.94 - wear), 0.0, 1.0)
        rgba = np.dstack([clamp_u8(rgb), clamp_u8(alpha * 255.0)])
        return Image.fromarray(rgba, mode="RGBA")

    def gen_bike_icon_decal(self) -> None:
        """1024x1024 RGBA transparent weathered yellow bicycle road-marking icon (#B59F52)."""
        w, h = 1024, 1024
        mask = Image.new("L", (w, h), 0)
        d = ImageDraw.Draw(mask)

        lw = 34
        rw_c = (284, 650)
        fw_c = (740, 650)
        r = 166
        d.ellipse((rw_c[0] - r, rw_c[1] - r, rw_c[0] + r, rw_c[1] + r), outline=255, width=lw)
        d.ellipse((fw_c[0] - r, fw_c[1] - r, fw_c[0] + r, fw_c[1] + r), outline=255, width=lw)
        for cx, cy in (rw_c, fw_c):
            d.ellipse((cx - 24, cy - 24, cx + 24, cy + 24), fill=255)

        bb_pt = (490, 646)
        seat_top = (420, 412)
        head_top = (654, 418)
        head_mid = (674, 466)

        d.line([rw_c, bb_pt], fill=255, width=lw)
        d.line([rw_c, (434, 468)], fill=255, width=lw)
        d.line([bb_pt, seat_top], fill=255, width=lw)
        d.line([(434, 468), head_mid], fill=255, width=lw)
        d.line([bb_pt, head_mid], fill=255, width=lw)
        d.line([fw_c, head_top], fill=255, width=lw)
        d.line([(654, 418), (620, 344), (540, 344)], fill=255, width=lw, joint="curve")
        d.line([(354, 404), (470, 404)], fill=255, width=40)
        d.ellipse((bb_pt[0] - 34, bb_pt[1] - 34, bb_pt[0] + 34, bb_pt[1] + 34), fill=255)

        rgba = self._apply_road_paint_wear(mask, seed=501, paint_hex="#B59F52")
        out_path = self.out_dir / "tex_bike_icon_decal.png"
        rgba.save(out_path, "PNG", optimize=True)
        self.manifest["tex_bike_icon_decal"] = {
            "category": "decal",
            "color": str(out_path.resolve()),
            "alpha": str(out_path.resolve()),
            "width": w,
            "height": h,
            "has_alpha": True,
        }

    def gen_arrow_decal(self) -> None:
        """512x1024 RGBA transparent weathered yellow straight-ahead road arrow (#B59F52)."""
        w, h = 512, 1024
        mask = Image.new("L", (w, h), 0)
        d = ImageDraw.Draw(mask)

        cx = w / 2.0
        pts = [
            (cx, 56),
            (cx + 186, 396),
            (cx + 72, 396),
            (cx + 72, 968),
            (cx - 72, 968),
            (cx - 72, 396),
            (cx - 186, 396),
        ]
        d.polygon(pts, fill=255)

        rgba = self._apply_road_paint_wear(mask, seed=502, paint_hex="#B59F52")
        out_path = self.out_dir / "tex_arrow_decal.png"
        rgba.save(out_path, "PNG", optimize=True)
        self.manifest["tex_arrow_decal"] = {
            "category": "decal",
            "color": str(out_path.resolve()),
            "alpha": str(out_path.resolve()),
            "width": w,
            "height": h,
            "has_alpha": True,
        }

    def gen_black_chainlink_alpha(self) -> None:
        """512x512 RGBA seamless crisp fine black PVC-coated diamond chainlink mesh."""
        w, h = 512, 512
        cells = 8
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

        u = ((xx + yy) / (w / cells)) % 1.0
        v = ((xx - yy) / (w / cells)) % 1.0
        du = np.minimum(u, 1.0 - u)
        dv = np.minimum(v, 1.0 - v)

        wire_r = 0.068
        aa = 0.022
        w_u = np.clip((wire_r + aa - du) / aa, 0.0, 1.0)
        w_v = np.clip((wire_r + aa - dv) / aa, 0.0, 1.0)
        wire_alpha = np.maximum(w_u, w_v)

        cyl_u = np.sqrt(np.clip(1.0 - (du / max(wire_r, 1e-4)) ** 2, 0.0, 1.0))
        cyl_v = np.sqrt(np.clip(1.0 - (dv / max(wire_r, 1e-4)) ** 2, 0.0, 1.0))
        cyl = np.maximum(cyl_u, cyl_v)

        n_dust = tileable_noise(h, w, 8.0, 45.0, seed=503)
        val = 20.0 + 30.0 * cyl + n_dust * 12.0
        rgb = np.stack([val, val + 2.0, val + 1.0], axis=-1)
        rgba = np.dstack([clamp_u8(rgb), clamp_u8(wire_alpha * 255.0)])

        rough = np.clip(0.42 + 0.16 * n_dust, 0.25, 0.75)
        bump = np.clip(0.15 + 0.80 * cyl, 0.0, 1.0)

        self.save_pbr(
            "tex_black_chainlink_alpha",
            Image.fromarray(rgba, mode="RGBA"),
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump * 255.0), "L"),
            category="alpha_mesh",
            single_color_name="tex_black_chainlink_alpha.png",
        )

    def gen_cast_iron_grate(self) -> None:
        """512x512 RGBA dark-gray cast-iron slotted drainage grate."""
        w, h = 512, 512
        n_med = tileable_noise(h, w, 6.0, 36.0, seed=504)
        n_fine = tileable_noise(h, w, 35.0, 180.0, seed=505)

        mask = Image.new("L", (w, h), 255)
        md = ImageDraw.Draw(mask)
        cols = 4
        rows = 8
        pad_x, pad_y = 32, 28
        bar_x, bar_y = 22, 18
        slot_w = (w - 2 * pad_x - (cols - 1) * bar_x) / cols
        slot_h = (h - 2 * pad_y - (rows - 1) * bar_y) / rows
        for r in range(rows):
            for c in range(cols):
                x0 = pad_x + c * (slot_w + bar_x)
                y0 = pad_y + r * (slot_h + bar_y)
                md.rounded_rectangle((x0, y0, x0 + slot_w, y0 + slot_h), radius=6, fill=0)

        alpha = np.asarray(mask, dtype=np.float32) / 255.0
        blur_soft = np.asarray(mask.filter(ImageFilter.GaussianBlur(radius=4.5)), dtype=np.float32) / 255.0
        blur_tight = np.asarray(mask.filter(ImageFilter.GaussianBlur(radius=1.8)), dtype=np.float32) / 255.0

        rim_band = np.clip((blur_tight - blur_soft) * 2.8, 0.0, 1.0) * alpha
        top_wear = np.clip((blur_soft - 0.52) * 2.2, 0.0, 1.0) * alpha * (0.45 + 0.55 * n_med)

        iron = np.array([86.0, 84.0, 82.0], dtype=np.float32)
        worn_metal = np.array([144.0, 142.0, 138.0], dtype=np.float32)
        rust = np.array([108.0, 72.0, 48.0], dtype=np.float32)
        silt_dust = np.array([128.0, 120.0, 108.0], dtype=np.float32)

        rust_m = np.clip((n_med - 0.58) * 2.4, 0.0, 0.52)
        rgb = np.broadcast_to(iron, (h, w, 3)).copy()
        rgb = rgb * (1.0 - rust_m[..., None]) + rust * rust_m[..., None]
        rgb = rgb * (1.0 - top_wear[..., None] * 0.65) + worn_metal * (top_wear[..., None] * 0.65)
        rgb = rgb * (1.0 - rim_band[..., None] * 0.55) + silt_dust * (rim_band[..., None] * 0.55)
        rgb += (n_fine[..., None] - 0.5) * 18.0

        bump = np.clip(0.12 + 0.74 * blur_soft + (n_fine - 0.5) * 0.14, 0.0, 1.0)
        normal_img = height_to_normal_map(bump, strength=5.5, tileable=False)
        rough = np.clip(
            0.54 - 0.18 * top_wear + 0.30 * rim_band + 0.22 * rust_m + (n_fine - 0.5) * 0.08,
            0.30,
            0.94,
        )
        rgba = np.dstack([clamp_u8(rgb), clamp_u8(alpha * 255.0)])

        self.save_pbr(
            "tex_cast_iron_grate",
            Image.fromarray(rgba, mode="RGBA"),
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump * 255.0), "L"),
            category="alpha_mesh",
            single_color_name="tex_cast_iron_grate.png",
            normal_img=normal_img,
        )

    def gen_rubber_ramp_pad(self) -> None:
        """1024x512 Molded dark-black rubber curb ramp pad + prominent yellow square anti-slip blocks."""
        h, w = 512, 1024
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

        n_low = tileable_noise(h, w, 2.0, 14.0, seed=521)
        n_med = tileable_noise(h, w, 12.0, 56.0, seed=522)
        n_crumb = tileable_noise(h, w, 65.0, 320.0, seed=523)

        blk_rubber = np.array([40.0, 41.0, 43.0], dtype=np.float32)
        rgb = np.broadcast_to(blk_rubber, (h, w, 3)).copy()
        rgb += (n_low[..., None] - 0.5) * 14.0 + (n_crumb[..., None] - 0.5) * 16.0

        u_dia = ((xx + yy) / 26.0) % 1.0
        v_dia = ((xx - yy) / 26.0) % 1.0
        du = np.minimum(u_dia, 1.0 - u_dia)
        dv = np.minimum(v_dia, 1.0 - v_dia)
        dia_lug = np.clip((np.minimum(du, dv) - 0.08) / 0.14, 0.0, 1.0)
        edge_rib = np.clip(np.sin(yy / 14.0 * math.pi) * 0.5 + 0.5, 0.0, 1.0)
        edge_zone = ((yy < 56.0) | (yy > h - 56.0)).astype(np.float32)
        base_tread = dia_lug * (1.0 - edge_zone) + edge_rib * edge_zone

        bump = 0.28 + 0.26 * base_tread + (n_crumb - 0.5) * 0.08
        rgb *= 0.86 + 0.24 * base_tread[..., None]

        yel_base = np.array([216.0, 178.0, 44.0], dtype=np.float32)
        yel_mask = np.zeros((h, w), dtype=np.float32)
        yel_relief = np.zeros((h, w), dtype=np.float32)

        for cx in (272.0, 752.0):
            cy = 256.0
            half = 148.0
            dx = np.abs(xx - cx)
            dy = np.abs(yy - cy)
            d_inf = np.maximum(dx, dy)
            in_sq = np.clip((half - d_inf) / 4.5, 0.0, 1.0)
            yel_mask = np.maximum(yel_mask, in_sq)

            ring_phase = (d_inf / 26.0) % 1.0
            ring_rib = np.clip(np.sin(ring_phase * math.pi) * 1.25, 0.0, 1.0)
            d_man = (dx + dy) / 22.0
            center_dia = (d_inf < 46.0).astype(np.float32) * np.clip(np.sin((d_man % 1.0) * math.pi) * 1.3, 0.0, 1.0)
            diag_slit = np.exp(-((np.abs(dx - dy) / 4.5) ** 2)) * (d_inf > 28.0).astype(np.float32)
            block_h = np.clip(np.maximum(ring_rib * 0.85, center_dia) - diag_slit * 0.55, 0.0, 1.0) * in_sq
            yel_relief = np.maximum(yel_relief, block_h)

            frame_groove = np.exp(-(((d_inf - (half + 4.0)) / 5.5) ** 2))
            bump -= frame_groove * 0.24
            rgb -= frame_groove[..., None] * 14.0

        yel_col = np.broadcast_to(yel_base, (h, w, 3)).copy()
        yel_col += (n_med[..., None] - 0.5) * 18.0 + (n_crumb[..., None] - 0.5) * 14.0
        yel_col *= 0.78 + 0.28 * yel_relief[..., None]
        yel_dirt = np.clip((1.0 - yel_relief) * 0.45 + np.clip((n_med - 0.46) * 1.7, 0.0, 0.42), 0.0, 0.65)
        yel_col = yel_col * (1.0 - yel_dirt[..., None]) + np.array([58.0, 56.0, 48.0]) * yel_dirt[..., None]

        rgb = rgb * (1.0 - yel_mask[..., None]) + yel_col * yel_mask[..., None]
        bump = bump * (1.0 - yel_mask) + (0.34 + 0.56 * yel_relief + (n_crumb - 0.5) * 0.06) * yel_mask

        mid_seam = np.exp(-(((xx - w * 0.5) / 4.5) ** 2))
        rgb -= mid_seam[..., None] * 22.0
        bump -= mid_seam * 0.30

        for bx in (86.0, 460.0, 564.0, 938.0):
            for by in (78.0, h - 78.0):
                r = np.sqrt((xx - bx) ** 2 + (yy - by) ** 2)
                pocket = np.clip((20.0 - r) / 3.0, 0.0, 1.0)
                bolt_head = np.clip((9.0 - r) / 2.0, 0.0, 1.0)
                bump = bump * (1.0 - pocket) + (0.08 + 0.28 * bolt_head) * pocket
                rgb = rgb * (1.0 - pocket[..., None]) + np.array([28.0, 29.0, 30.0]) * pocket[..., None]
                rgb = rgb * (1.0 - bolt_head[..., None]) + np.array([92.0, 88.0, 82.0]) * bolt_head[..., None]

        crevice_dust = np.clip((1.0 - base_tread) * (1.0 - yel_mask) * (0.35 + 0.65 * n_med), 0.0, 0.52)
        rgb = rgb * (1.0 - crevice_dust[..., None]) + np.array([98.0, 94.0, 86.0]) * crevice_dust[..., None]

        bump_clamped = np.clip(bump, 0.0, 1.0)
        normal_img = height_to_normal_map(bump_clamped, strength=6.5, tileable=False)
        rough = np.clip(
            0.74 - 0.14 * yel_mask * yel_relief + 0.16 * crevice_dust + 0.08 * n_low + (n_crumb - 0.5) * 0.08,
            0.54,
            0.96,
        )

        self.save_pbr(
            "tex_rubber_ramp_pad",
            Image.fromarray(clamp_u8(rgb), "RGB"),
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump_clamped * 255.0), "L"),
            normal_img=normal_img,
            note="对照 n2s_t014 右下角实拍，黑胶防滑斜坡垫+醒目黄防滑方格凸块",
        )

    def gen_speed_bump_black_yellow(self) -> None:
        """1024x256 Alternating black & yellow anti-slip molded rubber speed bump."""
        h, w = 256, 1024
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        n_wear = tileable_noise(h, w, 5.0, 32.0, seed=506)
        n_fine = tileable_noise(h, w, 40.0, 200.0, seed=507)

        block_idx = (xx // 256).astype(np.int32)
        is_yellow = (block_idx % 2) == 1

        blk = np.array([34.0, 35.0, 36.0], dtype=np.float32)
        yel = np.array([208.0, 168.0, 36.0], dtype=np.float32)
        rgb = np.where(is_yellow[..., None], yel, blk)

        seam = np.exp(-((np.minimum(xx % 256, 256 - (xx % 256)) / 3.5) ** 2))
        rib_x = np.sin(xx / 18.0 * 2.0 * math.pi)
        rib_y = np.sin(yy / 22.0 * 2.0 * math.pi)
        tread = (rib_x * rib_y) * 0.5 + 0.5
        y_norm = yy / h
        crown = np.sin(y_norm * math.pi)

        rgb *= 0.86 + 0.18 * crown[..., None] + 0.08 * (tread[..., None] - 0.5)
        scuff = np.clip((n_wear - 0.45) * 1.8, 0.0, 0.50) * is_yellow.astype(np.float32)
        rgb = rgb * (1.0 - scuff[..., None]) + np.array([62.0, 60.0, 56.0]) * scuff[..., None]
        rgb -= seam[..., None] * 28.0
        rgb += (n_fine[..., None] - 0.5) * 10.0

        bump = np.clip(0.20 + 0.45 * crown + 0.28 * tread - seam * 0.35, 0.0, 1.0)
        rough = np.clip(0.72 + 0.14 * n_wear + (n_fine - 0.5) * 0.08, 0.52, 0.96)

        self.save_pbr(
            "tex_speed_bump_black_yellow",
            Image.fromarray(clamp_u8(rgb), "RGB"),
            Image.fromarray(clamp_u8(rough * 255.0), "L"),
            Image.fromarray(clamp_u8(bump * 255.0), "L"),
            category="pbr",
            single_color_name="tex_speed_bump_black_yellow.png",
        )

    # =======================================================================
    # PART 5: OPTIONAL QA CONTACT SHEETS
    # =======================================================================

    def build_signs_contact_sheet(self, sign_items: List[Tuple[str, Image.Image]]) -> Path:
        """Arrange all 20 primary signs into a crisp 4-row x 5-col labeled QA contact sheet."""
        cols, rows = 5, 4
        cell_w, cell_h = 520, 560
        hdr_h = 54
        pad = 16
        sheet_w = cols * cell_w + (cols + 1) * pad
        sheet_h = rows * cell_h + (rows + 1) * pad + 72

        sheet = Image.new("RGB", (sheet_w, sheet_h), (28, 30, 34))
        d = ImageDraw.Draw(sheet)

        title_font, sw_t = self.font("latin_bold", 32)
        lbl_font, sw_l = self.font("latin_bold", 21)
        draw_centered_text(
            d,
            sheet_w / 2.0,
            38,
            "Taishan North Gate - All 20 Verbatim Signs QA Contact Sheet (SGN_01 .. SGN_20)",
            title_font,
            (240, 242, 246),
            stroke_width=sw_t,
        )

        for idx, (label, simg) in enumerate(sign_items[:20]):
            r = idx // cols
            c = idx % cols
            x0 = pad + c * (cell_w + pad)
            y0 = 72 + pad + r * (cell_h + pad)
            d.rounded_rectangle(
                (x0, y0, x0 + cell_w, y0 + cell_h), radius=10, fill=(44, 48, 54), outline=(80, 86, 94), width=2
            )
            draw_centered_text(d, x0 + cell_w / 2.0, y0 + hdr_h / 2.0, label, lbl_font, (226, 232, 238), stroke_width=sw_l)

            avail_w = cell_w - 24
            avail_h = cell_h - hdr_h - 20
            src = simg.convert("RGB") if simg.mode != "RGB" else simg
            scale = min(avail_w / src.width, avail_h / src.height)
            nw = max(1, int(round(src.width * scale)))
            nh = max(1, int(round(src.height * scale)))
            thumb = src.resize((nw, nh), Image.Resampling.LANCZOS)
            px = x0 + (cell_w - nw) // 2
            py = y0 + hdr_h + (avail_h - nh) // 2
            sheet.paste(thumb, (px, py))

        out_path = self.out_dir / "signs_contact_sheet.jpg"
        sheet.save(out_path, "JPEG", quality=92, optimize=True)
        return out_path

    def build_pbr_contact_sheet_r3(self, manifest: Optional[Dict[str, Dict[str, Any]]] = None) -> Path:
        """Build R3 PBR QA contact sheet covering all 15 core R3 textures + 4 secondary detail assets."""
        m_src = manifest if manifest is not None else self.manifest
        core_keys = [
            ("1. concrete_plaza (2K R3)", "tex_weathered_concrete_plaza"),
            ("2. red_interlock_brick (2K 6x6)", "tex_red_interlock_brick"),
            ("3. green_bamboo_hoarding (2K)", "tex_green_bamboo_hoarding"),
            ("4. sgn02_no_pass (R3 deep blue)", "tex_sgn02_no_pass_aframe"),
            ("5. west_swipe_notice (R3 real)", "tex_west_swipe_notice"),
            ("6. red_water_barrier (HDPE R3)", "tex_red_water_barrier"),
            ("7. white_water_barrier (R3)", "tex_white_water_barrier"),
            ("8. sgn11_white_barrier_hnbw", "tex_sgn11_white_barrier_hnbw"),
            ("9. se_faded_blue_steel (R3)", "tex_se_faded_blue_steel"),
            ("10. se_royal_blue_steel (R3)", "tex_se_royal_blue_steel"),
            ("11. raw_cement_wall (R3)", "tex_raw_cement_wall"),
            ("12. booth_glass (dark mirror)", "tex_booth_glass"),
            ("13. small_gray_grid_tile (R3)", "tex_small_gray_grid_tile"),
            ("14. weathered_granite_curb (R3)", "tex_weathered_granite_curb"),
            ("15. white_tarp_board (72/28)", "tex_white_tarp_board"),
        ]
        secondary_keys = [
            "tex_weathered_concrete_plinth",
            "tex_booth_top_louver",
            "tex_rubber_ramp_pad",
            "tex_cast_iron_grate",
        ]

        cols, rows = 4, 4
        cell_w, cell_h = 520, 520
        hdr_h = 46
        pad = 16
        sheet_w = cols * cell_w + (cols + 1) * pad
        sheet_h = rows * cell_h + (rows + 1) * pad + 72

        sheet = Image.new("RGB", (sheet_w, sheet_h), (26, 28, 32))
        d = ImageDraw.Draw(sheet)
        title_font, sw_t = self.font("latin_bold", 30)
        lbl_font, sw_l = self.font("latin_bold", 20)
        draw_centered_text(
            d,
            sheet_w / 2.0,
            36,
            "Taishan North Gate - R3 Final PBR & Signage Contact Sheet (15 Core + 4 Secondary)",
            title_font,
            (240, 242, 246),
            stroke_width=sw_t,
        )

        def _load_rgb(tex_key: str) -> Image.Image:
            p = Path(m_src[tex_key]["color"])
            im = Image.open(p)
            if im.mode == "RGBA":
                bg = Image.new("RGB", im.size, (52, 54, 58))
                bg.paste(im, (0, 0), im)
                return bg
            return im.convert("RGB")

        for idx, (label, key) in enumerate(core_keys):
            r = idx // cols
            c = idx % cols
            x0 = pad + c * (cell_w + pad)
            y0 = 72 + pad + r * (cell_h + pad)
            d.rounded_rectangle(
                (x0, y0, x0 + cell_w, y0 + cell_h), radius=10, fill=(40, 44, 50), outline=(80, 86, 94), width=2
            )
            draw_centered_text(d, x0 + cell_w / 2.0, y0 + hdr_h / 2.0, label, lbl_font, (226, 232, 238), stroke_width=sw_l)
            src = _load_rgb(key)
            avail_w = cell_w - 24
            avail_h = cell_h - hdr_h - 20
            scale = min(avail_w / src.width, avail_h / src.height)
            nw = max(1, int(round(src.width * scale)))
            nh = max(1, int(round(src.height * scale)))
            thumb = src.resize((nw, nh), Image.Resampling.LANCZOS)
            sheet.paste(thumb, (x0 + (cell_w - nw) // 2, y0 + hdr_h + (avail_h - nh) // 2))

        r, c = 3, 3
        x0 = pad + c * (cell_w + pad)
        y0 = 72 + pad + r * (cell_h + pad)
        d.rounded_rectangle(
            (x0, y0, x0 + cell_w, y0 + cell_h), radius=10, fill=(40, 44, 50), outline=(80, 86, 94), width=2
        )
        draw_centered_text(
            d,
            x0 + cell_w / 2.0,
            y0 + hdr_h / 2.0,
            "16. plinth / louver / ramp / grate",
            lbl_font,
            (226, 232, 238),
            stroke_width=sw_l,
        )
        q_size = (cell_w - 32) // 2
        q_h = (cell_h - hdr_h - 28) // 2
        for qi, skey in enumerate(secondary_keys):
            qr, qc = qi // 2, qi % 2
            qx = x0 + 12 + qc * (q_size + 8)
            qy = y0 + hdr_h + 8 + qr * (q_h + 8)
            im = _load_rgb(skey)
            im_r = im.resize((q_size, q_h), Image.Resampling.LANCZOS)
            sheet.paste(im_r, (qx, qy))

        out_path = self.out_dir / "pbr_contact_sheet_r3.jpg"
        sheet.save(out_path, "JPEG", quality=92, optimize=True)
        return out_path

    def build_signs_contact_sheet_from_manifest(self, manifest: Dict[str, Dict[str, Any]]) -> Path:
        """Build `signs_contact_sheet.jpg` by loading already-generated sign PNGs from `manifest`."""
        s07 = Image.open(manifest["tex_sgn07_ped_entry"]["color"]).convert("RGB")
        s07_circ = Image.open(manifest["tex_sgn07_entry_circle"]["color"]).convert("RGBA")
        s07_preview = _compose_sgn07_preview(s07, s07_circ)
        spec = [
            ("SGN_01 ebike_mod_notice", "tex_sgn01_ebike_mod_notice"),
            ("SGN_02 no_pass_aframe", "tex_sgn02_no_pass_aframe"),
            ("SGN_03 tonggao_wuleiche", "tex_sgn03_tonggao_wuleiche"),
            ("SGN_04 dorm_slow_warn", "tex_sgn04_dorm_slow_warn"),
            ("SGN_05 helmet_notice", "tex_sgn05_helmet_notice"),
            ("SGN_06 green_dir_strip", "tex_sgn06_green_dir_strip"),
            ("SGN_07 ped_entry + circle", None),
            ("SGN_08 boom_800yuan", "tex_sgn08_boom_800yuan"),
            ("SGN_09 swipe_post_west", "tex_sgn09_swipe_post_west"),
            ("SGN_10 reader_black", "tex_sgn10_reader_black"),
            ("SGN_11 white_barrier_hnbw", "tex_sgn11_white_barrier_hnbw"),
            ("SGN_12 red_water_barrier_hnbw", "tex_red_water_barrier_hnbw"),
            ("SGN_13 police_sticker", "tex_sgn13_police_sticker"),
            ("SGN_14 taishan2_road", "tex_sgn14_taishan2_road"),
            ("SGN_15 no_parking", "tex_sgn15_no_parking"),
            ("SGN_16 exit_bike_lane", "tex_sgn16_exit_bike_lane"),
            ("SGN_17 no_car", "tex_sgn17_no_car"),
            ("SGN_18 exit_button", "tex_sgn18_exit_button"),
            ("SGN_19 campus_green_wayfind", "tex_sgn19_campus_green_wayfind"),
            ("SGN_20 hoarding_yellow", "tex_sgn20_hoarding_yellow"),
        ]
        items: List[Tuple[str, Image.Image]] = []
        for label, key in spec:
            if key is None:
                items.append((label, s07_preview))
            else:
                items.append((label, Image.open(manifest[key]["color"]).convert("RGB")))
        return self.build_signs_contact_sheet(items)

    def generate_all(self, *, contact_sheets: bool = False) -> Dict[str, Dict[str, Any]]:
        """Generate all 65 texture keys (188 PNGs), write manifest, and optionally build contact sheets."""
        self.out_dir.mkdir(parents=True, exist_ok=True)

        # 1. All 20 signs + SGN_07 circle + SGN_20 east variant + west swipe A4 notice
        s01 = self.gen_sgn01()
        s02 = self.gen_sgn02()
        s03 = self.gen_sgn03()
        s04 = self.gen_sgn04()
        s05 = self.gen_sgn05()
        s06 = self.gen_sgn06()
        s07, s07_circ = self.gen_sgn07()
        s08 = self.gen_sgn08()
        s09 = self.gen_sgn09()
        s10 = self.gen_sgn10()
        s11 = self.gen_sgn11()
        s12 = self.gen_sgn12()
        s13 = self.gen_sgn13()
        s14 = self.gen_sgn14()
        s15 = self.gen_sgn15()
        s16 = self.gen_sgn16()
        s17 = self.gen_sgn17()
        s18 = self.gen_sgn18()
        s19 = self.gen_sgn19()
        s20 = self.gen_sgn20()
        self.gen_west_swipe_notice()

        # 2. Core weathered PBR texture sets
        self.gen_weathered_concrete_plaza()
        self.gen_red_interlock_brick()
        self.gen_weathered_granite_curb()
        self.gen_green_bamboo_hoarding()
        self._gen_corrugated_steel(
            "tex_galvanized_gray_back",
            "#8E948C",
            seed=335,
            cycles=14,
            rust=0.04,
            dirt_bottom=0.14,
            spangle=0.05,
            base_rough=0.46,
            purlin_lines=True,
        )
        self.gen_small_gray_grid_tile()
        self.gen_booth_top_louver()
        self.gen_red_water_barrier_plain()
        self.gen_white_water_barrier_plain()
        self.gen_tan_barrier_parkingsystem()
        self.gen_raw_cement_wall()
        self._gen_corrugated_steel(
            "tex_dark_green_corrugated",
            "#2A453E",
            seed=386,
            cycles=16,
            rust=0.08,
            dirt_bottom=0.26,
            base_rough=0.52,
            monsoon_weather=0.45,
        )
        self._gen_corrugated_steel(
            "tex_se_faded_blue_steel",
            "#6B808E",
            seed=387,
            cycles=16,
            rust=0.48,
            dirt_bottom=0.44,
            base_rough=0.62,
            monsoon_weather=1.00,
        )
        self._gen_corrugated_steel(
            "tex_se_royal_blue_steel",
            "#1B4E98",
            seed=388,
            cycles=16,
            rust=0.18,
            dirt_bottom=0.38,
            base_rough=0.48,
            monsoon_weather=0.82,
        )
        self.gen_weathered_concrete_plinth()
        self.gen_tent_gray_oxford()
        self.gen_blue_tarpaulin()
        self.gen_white_tarp_board()
        self.gen_beige_tile_pillar()

        # 3. Auxiliary PBR sets
        self.gen_auxiliary_pbr_sets()

        # 4. RGBA decals, meshes, speed bump & rubber ramp pad
        self.gen_bike_icon_decal()
        self.gen_arrow_decal()
        self.gen_black_chainlink_alpha()
        self.gen_cast_iron_grate()
        self.gen_speed_bump_black_yellow()
        self.gen_rubber_ramp_pad()

        # 5. Write deterministic manifest JSON
        ordered_manifest = {k: self.manifest[k] for k in sorted(self.manifest.keys())}
        verify_manifest_files(ordered_manifest)
        manifest_path = self.out_dir / "texture_manifest.json"
        manifest_path.write_text(
            json.dumps(ordered_manifest, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )

        # 6. Optional QA contact sheets
        if contact_sheets:
            s07_preview = _compose_sgn07_preview(s07, s07_circ)
            contact_items = [
                ("SGN_01 ebike_mod_notice", s01),
                ("SGN_02 no_pass_aframe", s02),
                ("SGN_03 tonggao_wuleiche", s03),
                ("SGN_04 dorm_slow_warn", s04),
                ("SGN_05 helmet_notice", s05),
                ("SGN_06 green_dir_strip", s06),
                ("SGN_07 ped_entry + circle", s07_preview),
                ("SGN_08 boom_800yuan", s08),
                ("SGN_09 swipe_post_west", s09),
                ("SGN_10 reader_black", s10),
                ("SGN_11 white_barrier_hnbw", s11),
                ("SGN_12 red_water_barrier_hnbw", s12),
                ("SGN_13 police_sticker", s13),
                ("SGN_14 taishan2_road", s14),
                ("SGN_15 no_parking", s15),
                ("SGN_16 exit_bike_lane", s16),
                ("SGN_17 no_car", s17),
                ("SGN_18 exit_button", s18),
                ("SGN_19 campus_green_wayfind", s19),
                ("SGN_20 hoarding_yellow", s20),
            ]
            self.build_signs_contact_sheet(contact_items)
            self.build_pbr_contact_sheet_r3(ordered_manifest)

        return ordered_manifest


def _compose_sgn07_preview(s07: Image.Image, s07_circ: Image.Image) -> Image.Image:
    s07_preview = Image.new("RGB", (680, 1024), (44, 48, 54))
    s07_preview.paste(s07, (12, 0))
    circ_bg = Image.new("RGB", (320, 320), (44, 48, 54))
    circ_sm = s07_circ.resize((320, 320), Image.Resampling.LANCZOS)
    circ_bg.paste(circ_sm, (0, 0), circ_sm)
    s07_preview.paste(circ_bg, (348, 352))
    return s07_preview


# ---------------------------------------------------------------------------
# Manifest Verification & Public API
# ---------------------------------------------------------------------------
def verify_manifest_files(manifest: Dict[str, Any]) -> int:
    """Verify every expected key and every referenced PNG in `manifest` exists and is non-empty."""
    if not isinstance(manifest, dict):
        raise RuntimeError("Invalid texture manifest: expected JSON object.")
    missing_keys = [k for k in EXPECTED_TEXTURE_KEYS if k not in manifest]
    if missing_keys:
        raise RuntimeError(f"Incomplete texture manifest, missing keys: {missing_keys[:5]}")

    unique_files: set[str] = set()
    for key, meta in manifest.items():
        if not isinstance(meta, dict):
            raise RuntimeError(f"Malformed manifest entry for {key}")
        for field in ("color", "roughness", "bump", "normal", "alpha"):
            val = meta.get(field)
            if not val:
                continue
            p = Path(val)
            if not p.is_file() or p.stat().st_size == 0:
                raise RuntimeError(f"Missing or empty texture file for {key}.{field}: {p}")
            unique_files.add(str(p.resolve()))
    return len(unique_files)


def _try_load_cached_manifest(out_dir: Path) -> Optional[Dict[str, Any]]:
    manifest_path = out_dir / "texture_manifest.json"
    if not manifest_path.is_file():
        return None
    try:
        data = json.loads(manifest_path.read_text(encoding="utf-8"))
        verify_manifest_files(data)
        return data
    except Exception:
        return None


def _load_layout_optional(layout_path: Optional[Path], *, explicit: bool) -> Optional[Dict[str, Any]]:
    target = Path(layout_path) if layout_path is not None else DEFAULT_LAYOUT_PATH
    if not target.is_file():
        if explicit:
            raise FileNotFoundError(f"Layout file not found: {target}")
        return None
    return json.loads(target.read_text(encoding="utf-8"))


def _find_external_python() -> Optional[str]:
    """Locate an external Python interpreter distinct from `sys.executable` (for Blender-embedded fallback)."""
    cur = Path(sys.executable).resolve()
    names = ("python", "python3") if os.name == "nt" else ("python3", "python")
    seen: set[str] = set()
    candidates: List[Path] = []
    for name in names:
        found = shutil.which(name)
        if not found:
            continue
        cand = Path(found).resolve()
        key = str(cand).lower()
        if cand == cur or key in seen:
            continue
        seen.add(key)
        candidates.append(cand)

    # On Windows prefer real .exe over .cmd/.bat wrappers and skip unverified WindowsApps stubs first
    if os.name == "nt":
        candidates.sort(
            key=lambda p: (
                "windowsapps" in str(p).lower(),
                p.suffix.lower() != ".exe",
            )
        )

    probe_code = (
        "import site, sys\n"
        "try:\n"
        "    import numpy, PIL\n"
        "except ModuleNotFoundError:\n"
        "    us = site.getusersitepackages()\n"
        "    if us and us not in sys.path:\n"
        "        sys.path.append(us)\n"
        "    import numpy, PIL\n"
    )
    for cand in candidates:
        try:
            res = subprocess.run(
                [str(cand), "-I", "-c", probe_code],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=15,
            )
            if res.returncode == 0:
                return str(cand)
        except Exception:
            continue
    return None


def _run_via_external_python(
    out_path: Path,
    layout_path: Optional[Path],
    *,
    force: bool,
    contact_sheets: bool,
    font_cjk: Optional[str],
    font_latin: Optional[str],
) -> Dict[str, Any]:
    """Delegate texture rendering to external Python when current runtime (e.g. Blender) lacks Pillow."""
    py_exe = _find_external_python()
    if py_exe is None:
        raise RuntimeError(
            "Pillow/NumPy are not installed in this Python runtime and no external python3 was found on PATH. "
            "Install Pillow & numpy or pre-generate textures with: python3 -I textures.py --out <dir>"
        )

    cmd: List[str] = [py_exe, "-I", str(Path(__file__).resolve()), "--out", str(out_path)]
    if layout_path is not None:
        cmd.extend(["--layout", str(Path(layout_path).resolve())])
    if force:
        cmd.append("--force")
    if contact_sheets:
        cmd.append("--contact-sheets")
    if font_cjk:
        cmd.extend(["--font-cjk", font_cjk])
    if font_latin:
        cmd.extend(["--font-latin", font_latin])

    env = os.environ.copy()
    try:
        import bpy  # type: ignore[import-not-found]

        local_res = bpy.utils.resource_path("LOCAL")
        if local_res:
            datafiles = Path(local_res) / "datafiles"
            if datafiles.is_dir():
                env.setdefault("BLENDER_SYSTEM_DATAFILES", str(datafiles))
    except Exception:
        pass

    subprocess.run(cmd, check=True, env=env)
    manifest = _try_load_cached_manifest(out_path)
    if manifest is None:
        raise RuntimeError(f"External texture generation did not produce a valid manifest in {out_path}")
    return manifest


def ensure_textures(
    out_dir: Path,
    layout_path: Optional[Path] = None,
    *,
    force: bool = False,
    contact_sheets: bool = False,
    font_cjk: Optional[str] = None,
    font_latin: Optional[str] = None,
) -> Dict[str, Any]:
    """Ensure all 65 keys (188 PNGs) and `texture_manifest.json` exist in `out_dir`.

    If `out_dir / "texture_manifest.json"` is present with all 65 keys and every referenced PNG
    exists (non-empty) and `not force`, returns the cached manifest immediately without recomputing.
    Never writes generated binaries or caches into the source package directory.
    """
    out_path = Path(out_dir).resolve()
    if out_path == _HERE or _HERE in out_path.parents:
        raise ValueError(
            "Refusing to write generated textures inside the source package directory; "
            f"provide an external out_dir instead of {out_path}"
        )

    _load_layout_optional(layout_path, explicit=(layout_path is not None))

    if not force:
        cached = _try_load_cached_manifest(out_path)
        if cached is not None:
            if contact_sheets:
                signs_sheet = out_path / "signs_contact_sheet.jpg"
                pbr_sheet = out_path / "pbr_contact_sheet_r3.jpg"
                if not (signs_sheet.is_file() and pbr_sheet.is_file()):
                    try:
                        _ensure_imaging()
                    except ModuleNotFoundError:
                        return _run_via_external_python(
                            out_path,
                            layout_path,
                            force=False,
                            contact_sheets=True,
                            font_cjk=font_cjk,
                            font_latin=font_latin,
                        )
                    fonts = resolve_fonts(
                        font_cjk=font_cjk,
                        font_latin=font_latin,
                        cache_dir=out_path / "_font_cache",
                    )
                    gen = _TextureGenerator(out_path, fonts)
                    if not signs_sheet.is_file():
                        gen.build_signs_contact_sheet_from_manifest(cached)
                    if not pbr_sheet.is_file():
                        gen.build_pbr_contact_sheet_r3(cached)
            return cached

    try:
        _ensure_imaging()
    except ModuleNotFoundError:
        return _run_via_external_python(
            out_path,
            layout_path,
            force=force,
            contact_sheets=contact_sheets,
            font_cjk=font_cjk,
            font_latin=font_latin,
        )

    fonts = resolve_fonts(
        font_cjk=font_cjk,
        font_latin=font_latin,
        cache_dir=out_path / "_font_cache",
    )
    gen = _TextureGenerator(out_path, fonts)
    return gen.generate_all(contact_sheets=contact_sheets)


# ---------------------------------------------------------------------------
# CLI Entry
# ---------------------------------------------------------------------------
def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        description="Generate deterministic 2K weathered PBR & campus signage textures for Taishan North Gate."
    )
    parser.add_argument("--out", required=True, type=Path, help="External output directory for PNGs and manifest.")
    parser.add_argument(
        "--layout",
        type=Path,
        default=None,
        help="Optional layout JSON path (defaults to local layout.json if present).",
    )
    parser.add_argument("--force", action="store_true", help="Force regeneration even if cached manifest is valid.")
    parser.add_argument(
        "--contact-sheets",
        action="store_true",
        help="Also generate signs_contact_sheet.jpg and pbr_contact_sheet_r3.jpg.",
    )
    parser.add_argument("--font-cjk", default=None, help="Explicit CJK font path (.woff2/.ttf/.otf/.ttc).")
    parser.add_argument("--font-latin", default=None, help="Explicit Latin font path (.woff2/.ttf/.otf/.ttc).")
    args = parser.parse_args(argv)

    out_path = args.out.resolve()
    cached_before = (not args.force) and (_try_load_cached_manifest(out_path) is not None)
    try:
        fonts = resolve_fonts(
            font_cjk=args.font_cjk,
            font_latin=args.font_latin,
            cache_dir=out_path / "_font_cache",
        )
        print(
            f"[textures] CJK font  : {fonts['cjk_name']} | loader={fonts['cjk_loader']} "
            f"| synthetic_bold={fonts['cjk_synthetic_bold']} | path={fonts['cjk_source']}"
        )
        print(
            f"[textures] Latin font: {fonts['latin_name']} | loader={fonts['latin_loader']} "
            f"| variation={fonts['latin_bold_variation']} | synthetic_italic={fonts['latin_synthetic_italic']} "
            f"| path={fonts['latin_source']}"
        )
    except ModuleNotFoundError:
        pass

    manifest = ensure_textures(
        out_path,
        layout_path=args.layout,
        force=args.force,
        contact_sheets=args.contact_sheets,
        font_cjk=args.font_cjk,
        font_latin=args.font_latin,
    )
    png_count = verify_manifest_files(manifest)
    mode = "REUSED CACHE" if cached_before else "GENERATED"
    print(f"[textures] {mode}: {len(manifest)} manifest keys, {png_count} verified PNG files -> {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
