# SPDX-License-Identifier: GPL-3.0-only
"""Taishan North Gate concrete plaza, north portal & east guard booth group.

Builds 16 high-detail architectural assets (15 groups) in Wushan world coordinates:
  - NG_B01: Weathered wide concrete plaza overlay with retaining skirts & smooth NW/NE edges
  - NG_B02: 4-group real-photo road markings (yellow lines, bike icons, arrows; no shadow)
  - NG_B03: 3 slotted cast-iron drain grates + 1 flush circular cast-iron manhole cover
  - NG_B04: Dual-row black/yellow trapezoidal rubber speed bumps with bolt pockets
  - NG_A01_W / NG_A01_E: Dual-sided corrugated bamboo hoarding (green N / galvanized gray S) + SGN_20
  - NG_A02_W / NG_A02_E: Open stainless arched double gate leaves with rings, spikes & wheels
  - NG_A03: North outer street tile-pillar & wrought-iron spearhead fence with deep footing
  - NG_C01: Gray-tile masonry plinth with troweled cement coping
  - NG_C02: Hero racetrack-plan brushed stainless guard booth with louver cap, glass & interior
  - NG_C03: Galvanized CCTV pole, waterproof white electrical cabinet, bullet & dome cameras
  - NG_C04: Orange sloped-top barrier cabinet + dual-rail red/white 12-picket fence boom
  - NG_C05: 4 interlocking blow-molded magenta-red water barriers (3 through-holes + chevrons)
  - NG_C06_L: Leaning blue e-bike notice sign (SGN_01) with metal trim & 10-deg stand
  - NG_C06_R: White square-tube A-frame blue sign (SGN_02) with side struts & 2 ballast bricks

Public API:
    build_east_gate(layout_path=None, tex_dir=None, collection_name=None, parent_collection=None) -> dict
    build(parent_col, ctx) -> dict
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import sys
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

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

ASSET_IDS = [
    "NG_B01",
    "NG_B02",
    "NG_B03",
    "NG_B04",
    "NG_A01_W",
    "NG_A01_E",
    "NG_A02_W",
    "NG_A02_E",
    "NG_A03",
    "NG_C01",
    "NG_C02",
    "NG_C03",
    "NG_C04",
    "NG_C05",
    "NG_C06_L",
    "NG_C06_R",
]


# ---------------------------------------------------------------------------
# Color & math helpers
# ---------------------------------------------------------------------------

def srgb_to_linear_channel(c: float) -> float:
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgba(hex_str: str, alpha: float = 1.0) -> Tuple[float, float, float, float]:
    h = hex_str.strip().lstrip("#")
    if len(h) == 3:
        h = "".join(ch * 2 for ch in h)
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    return (
        srgb_to_linear_channel(r),
        srgb_to_linear_channel(g),
        srgb_to_linear_channel(b),
        alpha,
    )


# ---------------------------------------------------------------------------
# Locked global coordinate & elevation contract
# ---------------------------------------------------------------------------

def sample_plaza_z(p: Dict[str, Any]) -> float:
    """Locked station plaza top elevation formula shared by all build waves."""
    vals = [float(p["center_z"])]
    for k, v in p["lateral"].items():
        if -3.5 <= float(k) <= 12.5:
            vals.append(float(v["z"]))
    return max(vals) + 0.05


class RoadFrame:
    """Piecewise-linear road (s, n) -> world (x, y, z) frame matching layout.json."""

    def __init__(self, layout: Dict[str, Any]) -> None:
        self.layout = layout
        cs = layout["coordinate_system"]
        anchor = cs["road_straight_anchor"]
        self.anchor_s = float(anchor["s"])
        self.anchor_x = float(anchor["x"])
        self.anchor_y = float(anchor["y"])
        self.anchor_tx = float(cs["road_straight_tangent"][0])
        self.anchor_ty = float(cs["road_straight_tangent"][1])
        tl = math.hypot(self.anchor_tx, self.anchor_ty) or 1.0
        self.anchor_tx /= tl
        self.anchor_ty /= tl
        self.anchor_nx = -self.anchor_ty
        self.anchor_ny = self.anchor_tx

        self.samples: List[Dict[str, Any]] = sorted(
            layout["profile_samples"], key=lambda p: float(p["s"])
        )
        self.s_vals: List[float] = [float(p["s"]) for p in self.samples]
        self.z_vals: List[float] = [sample_plaza_z(p) for p in self.samples]
        self.s_min = self.s_vals[0]
        self.s_max = self.s_vals[-1]

    def plaza_z(self, s: float) -> float:
        """Linearly interpolate locked sample_plaza_z(p) along s."""
        if s <= self.s_min:
            return self.z_vals[0]
        if s >= self.s_max:
            return self.z_vals[-1]
        for i in range(len(self.s_vals) - 1):
            s0, s1 = self.s_vals[i], self.s_vals[i + 1]
            if s0 <= s <= s1:
                u = (s - s0) / (s1 - s0) if s1 != s0 else 0.0
                return self.z_vals[i] + u * (self.z_vals[i + 1] - self.z_vals[i])
        return self.z_vals[-1]

    def east_exit_z(self, s: float) -> float:
        """Raised east non-motorized exit lane top elevation (+0.12 m over plaza)."""
        return self.plaza_z(s) + 0.12

    def lateral_profile_z(self, s: float, n: float) -> Optional[float]:
        """Interpolate base ground/road elevation from layout profile_samples lateral entries.

        Used as a graceful fallback in standalone empty scenes when base campus
        road/curb/terrain meshes are not loaded.
        """
        def _interp_row(row: Dict[str, Any], n_val: float) -> Optional[float]:
            lat = row.get("lateral") or {}
            pts = sorted((float(k), float(v["z"])) for k, v in lat.items() if isinstance(v, dict) and "z" in v)
            if not pts:
                return float(row["center_z"]) if "center_z" in row else None
            if n_val <= pts[0][0]:
                return pts[0][1]
            if n_val >= pts[-1][0]:
                return pts[-1][1]
            for idx in range(len(pts) - 1):
                n0, z0 = pts[idx]
                n1, z1 = pts[idx + 1]
                if n0 <= n_val <= n1:
                    u = (n_val - n0) / (n1 - n0) if n1 != n0 else 0.0
                    return z0 + u * (z1 - z0)
            return pts[-1][1]

        if not self.samples:
            return None
        if s <= self.s_min:
            return _interp_row(self.samples[0], n)
        if s >= self.s_max:
            return _interp_row(self.samples[-1], n)
        for i in range(len(self.s_vals) - 1):
            s0, s1 = self.s_vals[i], self.s_vals[i + 1]
            if s0 <= s <= s1:
                z0 = _interp_row(self.samples[i], n)
                z1 = _interp_row(self.samples[i + 1], n)
                if z0 is None:
                    return z1
                if z1 is None:
                    return z0
                u = (s - s0) / (s1 - s0) if s1 != s0 else 0.0
                return z0 + u * (z1 - z0)
        return _interp_row(self.samples[-1], n)

    def centerline(self, s: float) -> Tuple[float, float, float, float, float, float]:
        """Return (x, y, tx, ty, nx, ny) at station s.

        For s < 0, extrapolates northward along the straight anchor segment.
        For 0 <= s <= s_max, interpolates profile_samples piecewise-linearly.
        """
        if s < 0.0:
            ds = s - self.anchor_s
            return (
                self.anchor_x + ds * self.anchor_tx,
                self.anchor_y + ds * self.anchor_ty,
                self.anchor_tx,
                self.anchor_ty,
                self.anchor_nx,
                self.anchor_ny,
            )
        if s >= self.s_max:
            p = self.samples[-1]
            ds = s - float(p["s"])
            tx, ty = float(p["tx"]), float(p["ty"])
            tl = math.hypot(tx, ty) or 1.0
            tx, ty = tx / tl, ty / tl
            nx, ny = -ty, tx
            return float(p["x"]) + ds * tx, float(p["y"]) + ds * ty, tx, ty, nx, ny

        for i in range(len(self.samples) - 1):
            p0, p1 = self.samples[i], self.samples[i + 1]
            s0, s1 = float(p0["s"]), float(p1["s"])
            if s0 <= s <= s1:
                u = (s - s0) / (s1 - s0) if s1 != s0 else 0.0
                x = float(p0["x"]) + u * (float(p1["x"]) - float(p0["x"]))
                y = float(p0["y"]) + u * (float(p1["y"]) - float(p0["y"]))
                tx = float(p0["tx"]) + u * (float(p1["tx"]) - float(p0["tx"]))
                ty = float(p0["ty"]) + u * (float(p1["ty"]) - float(p0["ty"]))
                tl = math.hypot(tx, ty) or 1.0
                tx, ty = tx / tl, ty / tl
                nx, ny = -ty, tx
                return x, y, tx, ty, nx, ny

        p = self.samples[-1]
        return float(p["x"]), float(p["y"]), float(p["tx"]), float(p["ty"]), float(p["nx"]), float(p["ny"])

    def sn_to_xy(self, s: float, n: float) -> Tuple[float, float, float, float, float, float]:
        """Return (x, y, tx, ty, nx, ny) at road coordinates (s, n)."""
        bx, by, tx, ty, nx, ny = self.centerline(s)
        return bx + n * nx, by + n * ny, tx, ty, nx, ny

    def sn_to_vec(self, s: float, n: float, z: Optional[float] = None, dz: float = 0.0) -> Vector:
        x, y, _, _, _, _ = self.sn_to_xy(s, n)
        zz = (self.plaza_z(s) if z is None else z) + dz
        return Vector((x, y, zz))

    def straight_xy(self, s: float, n: float) -> Tuple[float, float, float, float, float, float]:
        """Straight-anchor (x, y, tx, ty, nx, ny) for gate/hoarding items near s = -18.5..5."""
        ds = s - self.anchor_s
        x = self.anchor_x + ds * self.anchor_tx + n * self.anchor_nx
        y = self.anchor_y + ds * self.anchor_ty + n * self.anchor_ny
        return x, y, self.anchor_tx, self.anchor_ty, self.anchor_nx, self.anchor_ny

    def frame_matrix(
        self,
        s: float,
        n: float,
        z: Optional[float] = None,
        dz: float = 0.0,
        yaw_deg: float = 0.0,
        use_straight: bool = False,
    ) -> Matrix:
        """Build local->world transform at (s, n, z).

        At yaw_deg == 0:
            local +X = road +n (East)
            local +Y = road -t (North, outward toward arriving n2s viewer)
            local +Z = world +Z (Up)
        yaw_deg rotates CCW around +Z (right-handed).
        """
        if use_straight:
            x, y, tx, ty, nx, ny = self.straight_xy(s, n)
        else:
            x, y, tx, ty, nx, ny = self.sn_to_xy(s, n)
        zz = (self.plaza_z(s) if z is None else z) + dz
        ex = Vector((nx, ny, 0.0)).normalized()
        ey = Vector((-tx, -ty, 0.0)).normalized()
        ez = Vector((0.0, 0.0, 1.0))
        rad = math.radians(yaw_deg)
        c, si = math.cos(rad), math.sin(rad)
        rx = ex * c + ey * si
        ry = -ex * si + ey * c
        return Matrix((
            (rx.x, ry.x, ez.x, x),
            (rx.y, ry.y, ez.y, y),
            (rx.z, ry.z, ez.z, zz),
            (0.0, 0.0, 0.0, 1.0),
        ))


# ---------------------------------------------------------------------------
# Material & texture loader with graceful PBR fallbacks
# ---------------------------------------------------------------------------

class MaterialFactory:
    """Loads 2K textures from textures_dir / manifest when present; else real-photo PBR fallback."""

    def __init__(self, layout: Dict[str, Any], textures_dir: Path) -> None:
        self.swatches: Dict[str, str] = dict(layout.get("color_swatches_real_photo_hex", {}))
        self.textures_dir = Path(textures_dir)
        self.manifest: Dict[str, Any] = self._load_manifest()
        self.cache: Dict[str, bpy.types.Material] = {}
        self.used_tex_keys: set[str] = set()
        self.loaded_tex_keys: set[str] = set()
        self.fallback_tex_keys: set[str] = set()

    def _load_manifest(self) -> Dict[str, Any]:
        mf = self.textures_dir / "texture_manifest.json"
        if not mf.is_file():
            return {}
        try:
            with mf.open("r", encoding="utf-8") as f:
                raw = json.load(f)
        except Exception:
            return {}
        if isinstance(raw, dict):
            if "textures" in raw and isinstance(raw["textures"], dict):
                return raw["textures"]
            if "textures" in raw and isinstance(raw["textures"], list):
                return {item["key"]: item for item in raw["textures"] if isinstance(item, dict) and "key" in item}
            return raw
        if isinstance(raw, list):
            out: Dict[str, Any] = {}
            for item in raw:
                if isinstance(item, dict):
                    k = item.get("key") or item.get("tex_key") or item.get("id")
                    if k:
                        out[k] = item
            return out
        return {}

    def swatch(self, key: str, default_hex: str) -> Tuple[float, float, float, float]:
        return hex_to_linear_rgba(self.swatches.get(key, default_hex))

    def _resolve_path(self, p_val: Any) -> Optional[Path]:
        if not isinstance(p_val, str) or not p_val.strip():
            return None
        p = Path(p_val)
        if p.is_file():
            return p
        p2 = self.textures_dir / p_val
        if p2.is_file():
            return p2
        return None

    def find_texture_files(self, tex_key: str) -> Dict[str, Path]:
        """Resolve color/rough/bump/normal/alpha paths from manifest or standard filenames."""
        found: Dict[str, Path] = {}
        entry = self.manifest.get(tex_key)
        if isinstance(entry, str):
            p = self._resolve_path(entry)
            if p:
                found["color"] = p
        elif isinstance(entry, dict):
            for slot, keys in (
                ("color", ("color", "albedo", "diffuse", "path", "file", "filename")),
                ("rough", ("rough", "roughness")),
                ("bump", ("bump", "height", "disp")),
                ("normal", ("normal", "normal_map")),
                ("alpha", ("alpha", "opacity")),
            ):
                for k in keys:
                    if k in entry:
                        p = self._resolve_path(entry[k])
                        if p:
                            found[slot] = p
                            break

        if self.textures_dir.is_dir():
            candidates = {
                "color": [f"{tex_key}.png", f"{tex_key}_color.png", f"{tex_key}_albedo.png", f"{tex_key}.jpg"],
                "rough": [f"{tex_key}_rough.png", f"{tex_key}_roughness.png"],
                "bump": [f"{tex_key}_bump.png", f"{tex_key}_height.png"],
                "normal": [f"{tex_key}_normal.png"],
                "alpha": [f"{tex_key}_alpha.png"],
            }
            for slot, names in candidates.items():
                if slot in found:
                    continue
                for nm in names:
                    p = self.textures_dir / nm
                    if p.is_file():
                        found[slot] = p
                        break
        return found

    def _new_mat(self, name: str) -> Tuple[bpy.types.Material, bpy.types.NodeTree, bpy.types.Node]:
        mat = bpy.data.materials.new(name=name)
        if mat.node_tree is None:
            mat.use_nodes = True
        nt = mat.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        if bsdf is None:
            nt.nodes.clear()
            bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
            out = nt.nodes.new("ShaderNodeOutputMaterial")
            nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
        return mat, nt, bsdf

    def _load_image_node(
        self,
        nt: bpy.types.NodeTree,
        path: Path,
        colorspace: str = "sRGB",
        location: Tuple[float, float] = (-500.0, 200.0),
    ) -> bpy.types.Node:
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.location = location
        img = bpy.data.images.load(str(path), check_existing=True)
        try:
            img.colorspace_settings.name = colorspace
        except Exception:
            pass
        tex_node.image = img
        return tex_node

    def _attach_texture_maps(
        self,
        nt: bpy.types.NodeTree,
        bsdf: bpy.types.Node,
        files: Dict[str, Path],
        use_alpha: bool = False,
        bump_strength: float = 0.15,
        bump_distance: float = 0.008,
    ) -> bool:
        if "color" not in files:
            return False
        tex_c = self._load_image_node(nt, files["color"], "sRGB", (-560.0, 260.0))
        nt.links.new(tex_c.outputs["Color"], bsdf.inputs["Base Color"])
        if use_alpha:
            alpha_p = files.get("alpha")
            same_as_color = (
                alpha_p is not None
                and alpha_p.resolve() == files["color"].resolve()
            )
            if alpha_p is not None and not same_as_color:
                tex_a = self._load_image_node(nt, alpha_p, "Non-Color", (-560.0, -340.0))
                nt.links.new(tex_a.outputs["Color"], bsdf.inputs["Alpha"])
            else:
                # Same RGBA PNG: wire Image Texture Alpha directly & preserve sRGB on Color
                nt.links.new(tex_c.outputs["Alpha"], bsdf.inputs["Alpha"])
                try:
                    tex_c.image.colorspace_settings.name = "sRGB"
                except Exception:
                    pass
        if "rough" in files:
            tex_r = self._load_image_node(nt, files["rough"], "Non-Color", (-560.0, 20.0))
            nt.links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])
        if "normal" in files:
            tex_n = self._load_image_node(nt, files["normal"], "Non-Color", (-560.0, -220.0))
            nmap = nt.nodes.new("ShaderNodeNormalMap")
            nmap.location = (-260.0, -220.0)
            nmap.inputs["Strength"].default_value = min(1.0, bump_strength * 3.0)
            nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
            nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
        elif "bump" in files:
            tex_b = self._load_image_node(nt, files["bump"], "Non-Color", (-560.0, -220.0))
            bump = nt.nodes.new("ShaderNodeBump")
            bump.location = (-260.0, -220.0)
            bump.inputs["Strength"].default_value = bump_strength
            bump.inputs["Distance"].default_value = bump_distance
            nt.links.new(tex_b.outputs["Color"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        return True

    def _add_noise_weathering(
        self,
        nt: bpy.types.NodeTree,
        bsdf: bpy.types.Node,
        base_rgba: Tuple[float, float, float, float],
        dark_scale: float = 0.80,
        scale: float = 12.0,
        rough_base: float = 0.72,
        rough_var: float = 0.12,
        bump_str: float = 0.12,
    ) -> None:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        tc.location = (-900.0, 0.0)
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.location = (-680.0, 120.0)
        noise.inputs["Scale"].default_value = scale
        noise.inputs["Detail"].default_value = 7.0
        noise.inputs["Roughness"].default_value = 0.62
        nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])

        mix_c = nt.nodes.new("ShaderNodeMix")
        mix_c.data_type = "RGBA"
        mix_c.location = (-360.0, 220.0)
        mix_c.inputs["A"].default_value = (
            base_rgba[0] * dark_scale,
            base_rgba[1] * dark_scale,
            base_rgba[2] * dark_scale,
            1.0,
        )
        mix_c.inputs["B"].default_value = base_rgba
        nt.links.new(noise.outputs["Fac"], mix_c.inputs["Factor"])
        nt.links.new(mix_c.outputs["Result"], bsdf.inputs["Base Color"])

        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.location = (-360.0, 0.0)
        mr.inputs["To Min"].default_value = max(0.05, rough_base - rough_var)
        mr.inputs["To Max"].default_value = min(0.98, rough_base + rough_var)
        nt.links.new(noise.outputs["Fac"], mr.inputs["Value"])
        nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])

        if bump_str > 0.0:
            bump = nt.nodes.new("ShaderNodeBump")
            bump.location = (-320.0, -220.0)
            bump.inputs["Strength"].default_value = bump_str
            bump.inputs["Distance"].default_value = 0.008
            nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    def get_textured(
        self,
        mat_name: str,
        tex_key: str,
        fallback_rgba: Tuple[float, float, float, float],
        metallic: float = 0.0,
        roughness: float = 0.65,
        coat: float = 0.0,
        anisotropic: float = 0.0,
        use_alpha: bool = False,
        bump_strength: float = 0.14,
        fallback_style: str = "noise",
    ) -> bpy.types.Material:
        if mat_name in self.cache:
            return self.cache[mat_name]

        self.used_tex_keys.add(tex_key)
        mat, nt, bsdf = self._new_mat(mat_name)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if "Coat Weight" in bsdf.inputs and coat > 0.0:
            bsdf.inputs["Coat Weight"].default_value = coat
        if "Anisotropic" in bsdf.inputs and anisotropic > 0.0:
            bsdf.inputs["Anisotropic"].default_value = anisotropic

        files = self.find_texture_files(tex_key)
        if self._attach_texture_maps(nt, bsdf, files, use_alpha=use_alpha, bump_strength=bump_strength):
            self.loaded_tex_keys.add(tex_key)
        else:
            self.fallback_tex_keys.add(tex_key)
            self._build_procedural_fallback(
                nt, bsdf, fallback_rgba, roughness, bump_strength, fallback_style
            )

        self.cache[mat_name] = mat
        return mat

    def _build_procedural_fallback(
        self,
        nt: bpy.types.NodeTree,
        bsdf: bpy.types.Node,
        rgba: Tuple[float, float, float, float],
        roughness: float,
        bump_str: float,
        style: str,
    ) -> None:
        if style == "concrete_plaza":
            # 4.5m slab joint grid using UV [0..1] + weathered stain patches
            tc = nt.nodes.new("ShaderNodeTexCoord")
            tc.location = (-1050.0, 0.0)
            brick = nt.nodes.new("ShaderNodeTexBrick")
            brick.location = (-720.0, 260.0)
            brick.offset = 0.0
            brick.inputs["Scale"].default_value = 1.0
            brick.inputs["Brick Width"].default_value = 1.0
            brick.inputs["Row Height"].default_value = 1.0
            brick.inputs["Mortar Size"].default_value = 0.008
            brick.inputs["Mortar Smooth"].default_value = 0.25
            brick.inputs["Color1"].default_value = rgba
            brick.inputs["Color2"].default_value = (rgba[0] * 0.90, rgba[1] * 0.90, rgba[2] * 0.89, 1.0)
            brick.inputs["Mortar"].default_value = (0.08, 0.08, 0.075, 1.0)
            nt.links.new(tc.outputs["UV"], brick.inputs["Vector"])

            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.location = (-720.0, -40.0)
            noise.inputs["Scale"].default_value = 2.8
            noise.inputs["Detail"].default_value = 8.0
            noise.inputs["Roughness"].default_value = 0.65
            nt.links.new(tc.outputs["UV"], noise.inputs["Vector"])

            mix_c = nt.nodes.new("ShaderNodeMix")
            mix_c.data_type = "RGBA"
            mix_c.blend_type = "MULTIPLY"
            mix_c.location = (-360.0, 220.0)
            mix_c.inputs["Factor"].default_value = 0.28
            nt.links.new(brick.outputs["Color"], mix_c.inputs["A"])
            nt.links.new(noise.outputs["Color"], mix_c.inputs["B"])
            nt.links.new(mix_c.outputs["Result"], bsdf.inputs["Base Color"])

            mr = nt.nodes.new("ShaderNodeMapRange")
            mr.location = (-360.0, -20.0)
            mr.inputs["To Min"].default_value = 0.76
            mr.inputs["To Max"].default_value = 0.94
            nt.links.new(noise.outputs["Fac"], mr.inputs["Value"])
            nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])

            bump = nt.nodes.new("ShaderNodeBump")
            bump.location = (-280.0, -240.0)
            bump.inputs["Strength"].default_value = 0.16
            bump.inputs["Distance"].default_value = 0.012
            nt.links.new(brick.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        elif style in ("small_grid_tile", "beige_tile"):
            tc = nt.nodes.new("ShaderNodeTexCoord")
            tc.location = (-960.0, 0.0)
            brick = nt.nodes.new("ShaderNodeTexBrick")
            brick.location = (-640.0, 180.0)
            brick.offset = 0.0 if style == "small_grid_tile" else 0.5
            brick.inputs["Scale"].default_value = 6.0 if style == "small_grid_tile" else 4.0
            brick.inputs["Brick Width"].default_value = 1.0 if style == "small_grid_tile" else 1.8
            brick.inputs["Row Height"].default_value = 1.0 if style == "small_grid_tile" else 0.65
            brick.inputs["Mortar Size"].default_value = 0.045
            brick.inputs["Mortar Smooth"].default_value = 0.15
            brick.inputs["Color1"].default_value = rgba
            brick.inputs["Color2"].default_value = (rgba[0] * 0.87, rgba[1] * 0.87, rgba[2] * 0.86, 1.0)
            brick.inputs["Mortar"].default_value = (0.14, 0.135, 0.13, 1.0)
            nt.links.new(tc.outputs["UV"], brick.inputs["Vector"])
            nt.links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])

            bump = nt.nodes.new("ShaderNodeBump")
            bump.location = (-300.0, -180.0)
            bump.inputs["Strength"].default_value = 0.22
            bump.inputs["Distance"].default_value = 0.006
            nt.links.new(brick.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        elif style == "bamboo_hoarding":
            tc = nt.nodes.new("ShaderNodeTexCoord")
            tc.location = (-980.0, 0.0)
            wave = nt.nodes.new("ShaderNodeTexWave")
            wave.location = (-700.0, 180.0)
            wave.wave_type = "BANDS"
            wave.bands_direction = "DIAGONAL"
            wave.inputs["Scale"].default_value = 14.0
            wave.inputs["Distortion"].default_value = 6.5
            wave.inputs["Detail"].default_value = 5.0
            nt.links.new(tc.outputs["UV"], wave.inputs["Vector"])

            mix_c = nt.nodes.new("ShaderNodeMix")
            mix_c.data_type = "RGBA"
            mix_c.location = (-360.0, 180.0)
            mix_c.inputs["A"].default_value = (rgba[0] * 0.52, rgba[1] * 0.68, rgba[2] * 0.55, 1.0)
            mix_c.inputs["B"].default_value = (min(1.0, rgba[0] * 1.35), min(1.0, rgba[1] * 1.25), rgba[2] * 0.90, 1.0)
            nt.links.new(wave.outputs["Fac"], mix_c.inputs["Factor"])
            nt.links.new(mix_c.outputs["Result"], bsdf.inputs["Base Color"])

            bump = nt.nodes.new("ShaderNodeBump")
            bump.location = (-320.0, -180.0)
            bump.inputs["Strength"].default_value = 0.14
            bump.inputs["Distance"].default_value = 0.006
            nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        elif style == "sgn02_split":
            # Top 18% weathered white paint strip (#D8D6D1), bottom 82% sky blue (#159ADB)
            tc = nt.nodes.new("ShaderNodeTexCoord")
            tc.location = (-960.0, 0.0)
            sep = nt.nodes.new("ShaderNodeSeparateXYZ")
            sep.location = (-740.0, 140.0)
            nt.links.new(tc.outputs["UV"], sep.inputs["Vector"])
            gt = nt.nodes.new("ShaderNodeMath")
            gt.operation = "GREATER_THAN"
            gt.location = (-520.0, 140.0)
            gt.inputs[1].default_value = 0.82
            nt.links.new(sep.outputs["Y"], gt.inputs[0])
            mix_c = nt.nodes.new("ShaderNodeMix")
            mix_c.data_type = "RGBA"
            mix_c.location = (-300.0, 180.0)
            mix_c.inputs["A"].default_value = rgba
            mix_c.inputs["B"].default_value = hex_to_linear_rgba("#D8D6D1")
            nt.links.new(gt.outputs["Value"], mix_c.inputs["Factor"])
            nt.links.new(mix_c.outputs["Result"], bsdf.inputs["Base Color"])

        elif style == "arrow_decal":
            # Procedural upward-pointing yellow road arrow on alpha plane when PNG missing
            tc = nt.nodes.new("ShaderNodeTexCoord")
            tc.location = (-1100.0, 0.0)
            sep = nt.nodes.new("ShaderNodeSeparateXYZ")
            sep.location = (-880.0, 0.0)
            nt.links.new(tc.outputs["UV"], sep.inputs["Vector"])
            # |u - 0.5|
            sub_u = nt.nodes.new("ShaderNodeMath")
            sub_u.operation = "SUBTRACT"
            sub_u.location = (-680.0, 120.0)
            sub_u.inputs[1].default_value = 0.5
            nt.links.new(sep.outputs["X"], sub_u.inputs[0])
            abs_u = nt.nodes.new("ShaderNodeMath")
            abs_u.operation = "ABSOLUTE"
            abs_u.location = (-500.0, 120.0)
            nt.links.new(sub_u.outputs["Value"], abs_u.inputs[0])

            # Shaft: abs_u < 0.11 and v < 0.65 and v > 0.05
            sh_u = nt.nodes.new("ShaderNodeMath")
            sh_u.operation = "LESS_THAN"
            sh_u.inputs[1].default_value = 0.11
            nt.links.new(abs_u.outputs["Value"], sh_u.inputs[0])
            sh_v1 = nt.nodes.new("ShaderNodeMath")
            sh_v1.operation = "LESS_THAN"
            sh_v1.inputs[1].default_value = 0.65
            nt.links.new(sep.outputs["Y"], sh_v1.inputs[0])
            sh_v2 = nt.nodes.new("ShaderNodeMath")
            sh_v2.operation = "GREATER_THAN"
            sh_v2.inputs[1].default_value = 0.04
            nt.links.new(sep.outputs["Y"], sh_v2.inputs[0])
            sh_m1 = nt.nodes.new("ShaderNodeMath")
            sh_m1.operation = "MULTIPLY"
            nt.links.new(sh_u.outputs["Value"], sh_m1.inputs[0])
            nt.links.new(sh_v1.outputs["Value"], sh_m1.inputs[1])
            shaft = nt.nodes.new("ShaderNodeMath")
            shaft.operation = "MULTIPLY"
            nt.links.new(sh_m1.outputs["Value"], shaft.inputs[0])
            nt.links.new(sh_v2.outputs["Value"], shaft.inputs[1])

            # Head: v >= 0.60 and v <= 0.96 and abs_u < (0.96 - v) * 0.95
            hd_inv = nt.nodes.new("ShaderNodeMath")
            hd_inv.operation = "SUBTRACT"
            hd_inv.inputs[0].default_value = 0.96
            nt.links.new(sep.outputs["Y"], hd_inv.inputs[1])
            hd_w = nt.nodes.new("ShaderNodeMath")
            hd_w.operation = "MULTIPLY"
            hd_w.inputs[1].default_value = 0.95
            nt.links.new(hd_inv.outputs["Value"], hd_w.inputs[0])
            hd_u = nt.nodes.new("ShaderNodeMath")
            hd_u.operation = "LESS_THAN"
            nt.links.new(abs_u.outputs["Value"], hd_u.inputs[0])
            nt.links.new(hd_w.outputs["Value"], hd_u.inputs[1])
            hd_v = nt.nodes.new("ShaderNodeMath")
            hd_v.operation = "GREATER_THAN"
            hd_v.inputs[1].default_value = 0.60
            nt.links.new(sep.outputs["Y"], hd_v.inputs[0])
            head = nt.nodes.new("ShaderNodeMath")
            head.operation = "MULTIPLY"
            nt.links.new(hd_u.outputs["Value"], head.inputs[0])
            nt.links.new(hd_v.outputs["Value"], head.inputs[1])

            alpha_out = nt.nodes.new("ShaderNodeMath")
            alpha_out.operation = "MAXIMUM"
            nt.links.new(shaft.outputs["Value"], alpha_out.inputs[0])
            nt.links.new(head.outputs["Value"], alpha_out.inputs[1])

            bsdf.inputs["Base Color"].default_value = rgba
            nt.links.new(alpha_out.outputs["Value"], bsdf.inputs["Alpha"])

        elif style == "bike_decal":
            # Procedural twin-wheel + frame yellow bicycle silhouette on alpha plane
            tc = nt.nodes.new("ShaderNodeTexCoord")
            tc.location = (-1100.0, 0.0)
            sep = nt.nodes.new("ShaderNodeSeparateXYZ")
            sep.location = (-900.0, 0.0)
            nt.links.new(tc.outputs["UV"], sep.inputs["Vector"])

            def _ring(cx: float, cy: float, r_in: float, r_out: float) -> bpy.types.Node:
                dx = nt.nodes.new("ShaderNodeMath")
                dx.operation = "SUBTRACT"
                dx.inputs[1].default_value = cx
                nt.links.new(sep.outputs["X"], dx.inputs[0])
                dy = nt.nodes.new("ShaderNodeMath")
                dy.operation = "SUBTRACT"
                dy.inputs[1].default_value = cy
                nt.links.new(sep.outputs["Y"], dy.inputs[0])
                dx2 = nt.nodes.new("ShaderNodeMath")
                dx2.operation = "MULTIPLY"
                nt.links.new(dx.outputs["Value"], dx2.inputs[0])
                nt.links.new(dx.outputs["Value"], dx2.inputs[1])
                dy2 = nt.nodes.new("ShaderNodeMath")
                dy2.operation = "MULTIPLY"
                nt.links.new(dy.outputs["Value"], dy2.inputs[0])
                nt.links.new(dy.outputs["Value"], dy2.inputs[1])
                s = nt.nodes.new("ShaderNodeMath")
                s.operation = "ADD"
                nt.links.new(dx2.outputs["Value"], s.inputs[0])
                nt.links.new(dy2.outputs["Value"], s.inputs[1])
                d = nt.nodes.new("ShaderNodeMath")
                d.operation = "SQRT"
                nt.links.new(s.outputs["Value"], d.inputs[0])
                lt = nt.nodes.new("ShaderNodeMath")
                lt.operation = "LESS_THAN"
                lt.inputs[1].default_value = r_out
                nt.links.new(d.outputs["Value"], lt.inputs[0])
                gt = nt.nodes.new("ShaderNodeMath")
                gt.operation = "GREATER_THAN"
                gt.inputs[1].default_value = r_in
                nt.links.new(d.outputs["Value"], gt.inputs[0])
                ring = nt.nodes.new("ShaderNodeMath")
                ring.operation = "MULTIPLY"
                nt.links.new(lt.outputs["Value"], ring.inputs[0])
                nt.links.new(gt.outputs["Value"], ring.inputs[1])
                return ring

            w1 = _ring(0.27, 0.30, 0.12, 0.18)
            w2 = _ring(0.73, 0.30, 0.12, 0.18)
            # Top bar between wheels
            bx1 = nt.nodes.new("ShaderNodeMath")
            bx1.operation = "GREATER_THAN"
            bx1.inputs[1].default_value = 0.27
            nt.links.new(sep.outputs["X"], bx1.inputs[0])
            bx2 = nt.nodes.new("ShaderNodeMath")
            bx2.operation = "LESS_THAN"
            bx2.inputs[1].default_value = 0.73
            nt.links.new(sep.outputs["X"], bx2.inputs[0])
            by1 = nt.nodes.new("ShaderNodeMath")
            by1.operation = "GREATER_THAN"
            by1.inputs[1].default_value = 0.56
            nt.links.new(sep.outputs["Y"], by1.inputs[0])
            by2 = nt.nodes.new("ShaderNodeMath")
            by2.operation = "LESS_THAN"
            by2.inputs[1].default_value = 0.65
            nt.links.new(sep.outputs["Y"], by2.inputs[0])
            bx = nt.nodes.new("ShaderNodeMath")
            bx.operation = "MULTIPLY"
            nt.links.new(bx1.outputs["Value"], bx.inputs[0])
            nt.links.new(bx2.outputs["Value"], bx.inputs[1])
            by = nt.nodes.new("ShaderNodeMath")
            by.operation = "MULTIPLY"
            nt.links.new(by1.outputs["Value"], by.inputs[0])
            nt.links.new(by2.outputs["Value"], by.inputs[1])
            bar = nt.nodes.new("ShaderNodeMath")
            bar.operation = "MULTIPLY"
            nt.links.new(bx.outputs["Value"], bar.inputs[0])
            nt.links.new(by.outputs["Value"], bar.inputs[1])

            m1 = nt.nodes.new("ShaderNodeMath")
            m1.operation = "MAXIMUM"
            nt.links.new(w1.outputs["Value"], m1.inputs[0])
            nt.links.new(w2.outputs["Value"], m1.inputs[1])
            alpha_out = nt.nodes.new("ShaderNodeMath")
            alpha_out.operation = "MAXIMUM"
            nt.links.new(m1.outputs["Value"], alpha_out.inputs[0])
            nt.links.new(bar.outputs["Value"], alpha_out.inputs[1])

            bsdf.inputs["Base Color"].default_value = rgba
            nt.links.new(alpha_out.outputs["Value"], bsdf.inputs["Alpha"])

        elif style == "speed_bump":
            # Repeating black/yellow segments along U (0..1 = 1 black + 1 yellow)
            tc = nt.nodes.new("ShaderNodeTexCoord")
            sep = nt.nodes.new("ShaderNodeSeparateXYZ")
            nt.links.new(tc.outputs["UV"], sep.inputs["Vector"])
            mod = nt.nodes.new("ShaderNodeMath")
            mod.operation = "MODULO"
            mod.inputs[1].default_value = 1.0
            nt.links.new(sep.outputs["X"], mod.inputs[0])
            gt = nt.nodes.new("ShaderNodeMath")
            gt.operation = "GREATER_THAN"
            gt.inputs[1].default_value = 0.5
            nt.links.new(mod.outputs["Value"], gt.inputs[0])
            mix_c = nt.nodes.new("ShaderNodeMix")
            mix_c.data_type = "RGBA"
            mix_c.inputs["A"].default_value = hex_to_linear_rgba("#1E2022")
            mix_c.inputs["B"].default_value = rgba
            nt.links.new(gt.outputs["Value"], mix_c.inputs["Factor"])
            nt.links.new(mix_c.outputs["Result"], bsdf.inputs["Base Color"])

        elif style == "red_white_boom":
            tc = nt.nodes.new("ShaderNodeTexCoord")
            sep = nt.nodes.new("ShaderNodeSeparateXYZ")
            nt.links.new(tc.outputs["UV"], sep.inputs["Vector"])
            mod = nt.nodes.new("ShaderNodeMath")
            mod.operation = "MODULO"
            mod.inputs[1].default_value = 1.0
            nt.links.new(sep.outputs["X"], mod.inputs[0])
            gt = nt.nodes.new("ShaderNodeMath")
            gt.operation = "GREATER_THAN"
            gt.inputs[1].default_value = 0.45
            nt.links.new(mod.outputs["Value"], gt.inputs[0])
            mix_c = nt.nodes.new("ShaderNodeMix")
            mix_c.data_type = "RGBA"
            mix_c.inputs["A"].default_value = hex_to_linear_rgba("#C2252A")
            mix_c.inputs["B"].default_value = hex_to_linear_rgba("#EAECEF")
            nt.links.new(gt.outputs["Value"], mix_c.inputs["Factor"])
            nt.links.new(mix_c.outputs["Result"], bsdf.inputs["Base Color"])

        elif style == "louver":
            tc = nt.nodes.new("ShaderNodeTexCoord")
            wave = nt.nodes.new("ShaderNodeTexWave")
            wave.wave_type = "BANDS"
            wave.bands_direction = "X"
            wave.inputs["Scale"].default_value = 20.0
            nt.links.new(tc.outputs["UV"], wave.inputs["Vector"])
            mix_c = nt.nodes.new("ShaderNodeMix")
            mix_c.data_type = "RGBA"
            mix_c.inputs["A"].default_value = (0.14, 0.15, 0.16, 1.0)
            mix_c.inputs["B"].default_value = rgba
            nt.links.new(wave.outputs["Fac"], mix_c.inputs["Factor"])
            nt.links.new(mix_c.outputs["Result"], bsdf.inputs["Base Color"])

        elif style == "solid":
            bsdf.inputs["Base Color"].default_value = rgba
        else:
            self._add_noise_weathering(
                nt, bsdf, rgba, dark_scale=0.84, scale=14.0, rough_base=roughness, bump_str=bump_str
            )

    def get_simple(
        self,
        mat_name: str,
        hex_color: str,
        metallic: float = 0.0,
        roughness: float = 0.55,
        coat: float = 0.0,
        bump_str: float = 0.06,
    ) -> bpy.types.Material:
        if mat_name in self.cache:
            return self.cache[mat_name]
        mat, nt, bsdf = self._new_mat(mat_name)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if "Coat Weight" in bsdf.inputs and coat > 0.0:
            bsdf.inputs["Coat Weight"].default_value = coat
        rgba = hex_to_linear_rgba(hex_color)
        if bump_str > 0.0:
            self._add_noise_weathering(
                nt, bsdf, rgba, dark_scale=0.86, scale=16.0, rough_base=roughness, rough_var=0.08, bump_str=bump_str
            )
        else:
            bsdf.inputs["Base Color"].default_value = rgba
        self.cache[mat_name] = mat
        return mat

    def get_booth_glass(self) -> bpy.types.Material:
        mat_name = "M_NG_Booth_Glass"
        if mat_name in self.cache:
            return self.cache[mat_name]
        self.used_tex_keys.add("tex_booth_glass")
        mat, nt, bsdf = self._new_mat(mat_name)
        # Architectural dark tinted mirror-coated glass (no milky diffuse haze!)
        bsdf.inputs["Base Color"].default_value = (0.018, 0.036, 0.052, 1.0)
        bsdf.inputs["Metallic"].default_value = 0.18
        bsdf.inputs["Roughness"].default_value = 0.050
        bsdf.inputs["IOR"].default_value = 1.52
        if "Transmission Weight" in bsdf.inputs:
            bsdf.inputs["Transmission Weight"].default_value = 0.48
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.95
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = 0.65
            bsdf.inputs["Coat Roughness"].default_value = 0.028
        if "Coat IOR" in bsdf.inputs:
            bsdf.inputs["Coat IOR"].default_value = 1.65
        files = self.find_texture_files("tex_booth_glass")
        linked_any = False
        if "color" in files:
            tex_c = self._load_image_node(nt, files["color"], "sRGB", (-560.0, 240.0))
            # Preserve deep dark blue-slate mirror tint directly without bright gray washout
            nt.links.new(tex_c.outputs["Color"], bsdf.inputs["Base Color"])
            linked_any = True
        if "rough" in files:
            tex_r = self._load_image_node(nt, files["rough"], "Non-Color", (-560.0, 20.0))
            mr = nt.nodes.new("ShaderNodeMapRange")
            mr.location = (-280.0, 20.0)
            mr.clamp = True
            mr.inputs["From Min"].default_value = 0.04
            mr.inputs["From Max"].default_value = 0.10
            mr.inputs["To Min"].default_value = 0.040
            mr.inputs["To Max"].default_value = 0.065
            nt.links.new(tex_r.outputs["Color"], mr.inputs["Value"])
            nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])
            linked_any = True
        if "bump" in files:
            tex_b = self._load_image_node(nt, files["bump"], "Non-Color", (-560.0, -220.0))
            bump = nt.nodes.new("ShaderNodeBump")
            bump.location = (-280.0, -220.0)
            bump.inputs["Strength"].default_value = 0.008
            bump.inputs["Distance"].default_value = 0.002
            nt.links.new(tex_b.outputs["Color"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
            linked_any = True
        if linked_any:
            self.loaded_tex_keys.add("tex_booth_glass")
        else:
            self.fallback_tex_keys.add("tex_booth_glass")
        self.cache[mat_name] = mat
        return mat


# ---------------------------------------------------------------------------
# BMesh geometry & UV utilities
# ---------------------------------------------------------------------------

def ensure_uv_layer(bm: bmesh.types.BMesh) -> bmesh.types.BMLayerItem:
    uv = bm.loops.layers.uv.active
    if uv is None:
        uv = bm.loops.layers.uv.new("UVMap")
    return uv


def apply_box_metric_uv(
    faces: Iterable[bmesh.types.BMFace],
    uv_layer: bmesh.types.BMLayerItem,
    tile_m: float = 1.0,
    origin: Tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> None:
    """Clean tri-planar world-metric UV mapping in meters."""
    inv = 1.0 / max(tile_m, 1e-4)
    ox, oy, oz = origin
    for f in faces:
        if not f.is_valid:
            continue
        f.normal_update()
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            p = loop.vert.co
            if az >= ax and az >= ay:
                u, v = (p.x - ox) * inv, (p.y - oy) * inv
            elif ax >= ay:
                u, v = (p.y - oy) * inv, (p.z - oz) * inv
            else:
                u, v = (p.x - ox) * inv, (p.z - oz) * inv
            loop[uv_layer].uv = (u, v)


def add_box(
    bm: bmesh.types.BMesh,
    center: Vector,
    size: Tuple[float, float, float],
    mat_idx: int = 0,
    rot_mat: Optional[Matrix] = None,
    uv_tile_m: float = 1.0,
    bevel_width: float = 0.0,
) -> List[bmesh.types.BMFace]:
    """Create a box centered at `center` with dimensions (sx, sy, sz)."""
    sx, sy, sz = size
    xform = Matrix.Translation(center)
    if rot_mat is not None:
        xform = xform @ rot_mat.to_4x4()
    xform = xform @ Matrix.Diagonal((sx, sy, sz, 1.0))
    existing_faces = set(bm.faces)
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=xform)
    verts = ret["verts"]
    vset = set(verts)
    cube_faces = [f for f in bm.faces if all(v in vset for v in f.verts)]
    for f in cube_faces:
        f.material_index = mat_idx
        f.smooth = False
    if bevel_width > 0.0:
        edges = list({e for f in cube_faces for e in f.edges})
        bmesh.ops.bevel(
            bm,
            geom=edges,
            offset=bevel_width,
            segments=2,
            affect="EDGES",
            clamp_overlap=True,
        )
    faces = [f for f in bm.faces if f not in existing_faces and f.is_valid]
    for f in faces:
        f.material_index = mat_idx
        f.smooth = False
    uv = ensure_uv_layer(bm)
    apply_box_metric_uv(faces, uv, tile_m=uv_tile_m)
    return faces


def add_cylinder(
    bm: bmesh.types.BMesh,
    p0: Vector,
    p1: Vector,
    r0: float,
    r1: Optional[float] = None,
    segments: int = 16,
    mat_idx: int = 0,
    cap_ends: bool = True,
    smooth: bool = True,
    uv_tile_m: float = 1.0,
) -> List[bmesh.types.BMFace]:
    """Create a cylinder or frustum from p0 to p1."""
    if r1 is None:
        r1 = r0
    axis = p1 - p0
    length = axis.length
    if length < 1e-6:
        return []
    z_dir = axis / length
    ref = Vector((1.0, 0.0, 0.0)) if abs(z_dir.x) < 0.9 else Vector((0.0, 1.0, 0.0))
    x_dir = ref.cross(z_dir).normalized()
    y_dir = z_dir.cross(x_dir).normalized()
    mid = (p0 + p1) * 0.5
    mat = Matrix((
        (x_dir.x, y_dir.x, z_dir.x, mid.x),
        (x_dir.y, y_dir.y, z_dir.y, mid.y),
        (x_dir.z, y_dir.z, z_dir.z, mid.z),
        (0.0, 0.0, 0.0, 1.0),
    ))
    ret = bmesh.ops.create_cone(
        bm,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=segments,
        radius1=r0,
        radius2=r1,
        depth=length,
        matrix=mat,
    )
    vset = set(ret["verts"])
    faces = [f for f in bm.faces if all(v in vset for v in f.verts)]
    uv = ensure_uv_layer(bm)
    for f in faces:
        f.material_index = mat_idx
        f.smooth = smooth and (len(f.verts) == 4)
    apply_box_metric_uv(faces, uv, tile_m=uv_tile_m)
    return faces


def add_ring_torus(
    bm: bmesh.types.BMesh,
    center: Vector,
    axis_normal: Vector,
    major_r: float,
    minor_r: float,
    major_seg: int = 16,
    minor_seg: int = 8,
    mat_idx: int = 0,
) -> List[bmesh.types.BMFace]:
    """Create a real 3D torus ring lying in the plane perpendicular to axis_normal."""
    n = axis_normal.normalized()
    ref = Vector((0.0, 0.0, 1.0)) if abs(n.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    u_ax = ref.cross(n).normalized()
    v_ax = n.cross(u_ax).normalized()
    rings: List[List[bmesh.types.BMVert]] = []
    for i in range(major_seg):
        th = 2.0 * math.pi * i / major_seg
        rad_dir = u_ax * math.cos(th) + v_ax * math.sin(th)
        ring_c = center + rad_dir * major_r
        ring_verts = []
        for j in range(minor_seg):
            ph = 2.0 * math.pi * j / minor_seg
            pt = ring_c + rad_dir * (minor_r * math.cos(ph)) + n * (minor_r * math.sin(ph))
            ring_verts.append(bm.verts.new(pt))
        rings.append(ring_verts)

    faces: List[bmesh.types.BMFace] = []
    uv = ensure_uv_layer(bm)
    for i in range(major_seg):
        r_a = rings[i]
        r_b = rings[(i + 1) % major_seg]
        for j in range(minor_seg):
            jn = (j + 1) % minor_seg
            f = bm.faces.new((r_a[j], r_b[j], r_b[jn], r_a[jn]))
            f.material_index = mat_idx
            f.smooth = True
            for loop in f.loops:
                loop[uv].uv = (i / major_seg, j / minor_seg)
            faces.append(f)
    return faces


def add_sign_quad_uv(
    bm: bmesh.types.BMesh,
    center: Vector,
    normal_out: Vector,
    up_dir: Vector,
    width: float,
    height: float,
    mat_idx: int = 0,
) -> bmesh.types.BMFace:
    """Create a guaranteed non-mirrored viewer-facing sign quad with exact [0, 1] UVs.

    Viewer faces the sign looking along `-normal_out`:
      +u (left -> right) = normalize(up_dir x normal_out)
      +v (bottom -> top) = normalize(up_dir)
      face normal        = (+u) x (+v) == +normal_out
    """
    n_out = normal_out.normalized()
    u_up = (up_dir - n_out * up_dir.dot(n_out)).normalized()
    r_right = u_up.cross(n_out).normalized()
    hw, hh = width * 0.5, height * 0.5
    p_bl = center - r_right * hw - u_up * hh
    p_br = center + r_right * hw - u_up * hh
    p_tr = center + r_right * hw + u_up * hh
    p_tl = center - r_right * hw + u_up * hh
    v_bl = bm.verts.new(p_bl)
    v_br = bm.verts.new(p_br)
    v_tr = bm.verts.new(p_tr)
    v_tl = bm.verts.new(p_tl)
    f = bm.faces.new((v_bl, v_br, v_tr, v_tl))
    f.material_index = mat_idx
    f.smooth = False
    uv = ensure_uv_layer(bm)
    for loop, uv_co in zip(f.loops, ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))):
        loop[uv].uv = uv_co
    return f


def add_ground_decal_uv(
    bm: bmesh.types.BMesh,
    center: Vector,
    forward_dir: Vector,
    width: float,
    length: float,
    mat_idx: int = 0,
) -> bmesh.types.BMFace:
    """Create a flat ground decal facing +Z with +v along forward_dir and +u to rider's right."""
    v_dir = Vector((forward_dir.x, forward_dir.y, 0.0)).normalized()
    n_up = Vector((0.0, 0.0, 1.0))
    u_dir = v_dir.cross(n_up).normalized()
    hw, hl = width * 0.5, length * 0.5
    p_bl = center - u_dir * hw - v_dir * hl
    p_br = center + u_dir * hw - v_dir * hl
    p_tr = center + u_dir * hw + v_dir * hl
    p_tl = center - u_dir * hw + v_dir * hl
    v_bl = bm.verts.new(p_bl)
    v_br = bm.verts.new(p_br)
    v_tr = bm.verts.new(p_tr)
    v_tl = bm.verts.new(p_tl)
    f = bm.faces.new((v_bl, v_br, v_tr, v_tl))
    f.material_index = mat_idx
    f.smooth = False
    uv = ensure_uv_layer(bm)
    for loop, uv_co in zip(f.loops, ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))):
        loop[uv].uv = uv_co
    return f


def add_sloped_ground_decal_uv(
    bm: bmesh.types.BMesh,
    rf: RoadFrame,
    s_center: float,
    n_center: float,
    width: float,
    length: float,
    facing_south: bool,
    z_func,
    mat_idx: int = 0,
    seg_u: int = 8,
    seg_v: int = 12,
    yaw_deg: float = 0.0,
) -> List[bmesh.types.BMFace]:
    """Create a slope-conforming subdivided (>=8x8) ground decal facing +Z with [0,1] UVs.

    Each vertex computes exact world (x, y) from road (s, n) and z = z_func(s),
    preventing planar decals from dipping into sloped road surfaces.
    - facing_south=True, yaw_deg=0:  +v runs along +s (South), +u runs along -n (West, rider's right)
    - facing_south=False, yaw_deg=0: +v runs along -s (North), +u runs along +n (East, rider's right)
    - Positive yaw_deg rotates CCW around +Z (e.g. from South toward East/+n).
    In all cases (+u) x (+v) = +Z and UV orientation is strictly non-mirrored.
    """
    seg_u = max(8, int(seg_u))
    seg_v = max(8, int(seg_v))
    eff_rad = math.radians(yaw_deg + (0.0 if facing_south else 180.0))
    c, si = math.cos(eff_rad), math.sin(eff_rad)
    # v_sn = (+c, +si), u_sn = (+si, -c) => u_world x v_world == +Z for any yaw_deg
    vs, vn = c, si
    us, un = si, -c

    uv = ensure_uv_layer(bm)
    grid: List[List[bmesh.types.BMVert]] = []
    for j in range(seg_v + 1):
        v = j / seg_v
        dv = (v - 0.5) * length
        row: List[bmesh.types.BMVert] = []
        for i in range(seg_u + 1):
            u = i / seg_u
            du = (u - 0.5) * width
            s_val = s_center + dv * vs + du * us
            n_val = n_center + dv * vn + du * un
            x, y, _, _, _, _ = rf.sn_to_xy(s_val, n_val)
            z_val = z_func(s_val)
            row.append(bm.verts.new((x, y, z_val)))
        grid.append(row)

    faces: List[bmesh.types.BMFace] = []
    for j in range(seg_v):
        v0, v1 = j / seg_v, (j + 1) / seg_v
        for i in range(seg_u):
            u0, u1 = i / seg_u, (i + 1) / seg_u
            f = bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
            f.material_index = mat_idx
            f.smooth = False
            for loop, uv_co in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                loop[uv].uv = uv_co
            faces.append(f)
    return faces


def finalize_mesh(
    name: str,
    bm: bmesh.types.BMesh,
    parent_col: bpy.types.Collection,
    materials: Sequence[bpy.types.Material],
    visible_shadow: bool = True,
    recalc_normals: bool = True,
) -> bpy.types.Object:
    if recalc_normals and len(bm.faces) > 0:
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in materials:
        mesh.materials.append(m)
    obj = bpy.data.objects.new(name, mesh)
    obj.visible_shadow = visible_shadow
    parent_col.objects.link(obj)
    return obj


# ---------------------------------------------------------------------------
# 1. NG_B01: Weathered wide concrete plaza overlay with retaining skirts
# ---------------------------------------------------------------------------

def build_ng_b01(
    rf: RoadFrame, mf: MaterialFactory, parent_col: bpy.types.Collection
) -> List[bpy.types.Object]:
    """Build NG_B01 wide weathered concrete plaza (s = -18.5..68) + -1.8 m retaining skirts.

    - Outer E-W road apron: s = -18.5..-3.0 with smooth NW road-grade ramp (s <= -12, n <= -2)
      clearing outer R74.4 carriageway/curb cleanly (0 protrusions across s∈[-18,72], n∈[-16,25])
      and trimmed behind NG_A01_W (s > -10.5, n < -4.0) so it never pokes under the west hillside.
    - Campus plaza: s = -3.0..68.0, n = -2.0..+11.5 (smooth C1 corner fillet on s = 56..65 so
      inner edge n = -2.0 never folds back across the 67-deg NE corner).
    - World metric UVs (1 tile = 9.0 m; 2K texture contains 2x2 slabs -> 4.5 m real joint pitch)
      preserving full R3 warm mud-gray weathered concrete, tire wear & roughness/normal relief
      with subtle non-bleaching world-space macro tonal variation.
    - Vertical -1.8 m concrete retaining skirts along east, north, outer-west & south borders.
    """
    mat_plaza = mf.get_textured(
        "M_NG_Concrete_Plaza",
        "tex_weathered_concrete_plaza",
        mf.swatch("concrete_plaza_main", "#A7A39C"),
        metallic=0.0,
        roughness=0.82,
        bump_strength=0.28,
        fallback_style="concrete_plaza",
    )
    # Add restrained non-bleaching world-space macro tonal/roughness variation over R3 2K concrete
    if "tex_weathered_concrete_plaza" in mf.loaded_tex_keys and mat_plaza.node_tree:
        nt = mat_plaza.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        if bsdf is not None and bsdf.inputs["Base Color"].links:
            src_c = bsdf.inputs["Base Color"].links[0].from_socket
            tc_m = nt.nodes.new("ShaderNodeTexCoord")
            tc_m.location = (-960.0, 420.0)
            noise_m = nt.nodes.new("ShaderNodeTexNoise")
            noise_m.location = (-740.0, 420.0)
            noise_m.inputs["Scale"].default_value = 0.085
            noise_m.inputs["Detail"].default_value = 4.5
            noise_m.inputs["Roughness"].default_value = 0.58
            nt.links.new(tc_m.outputs["Object"], noise_m.inputs["Vector"])

            mr_c = nt.nodes.new("ShaderNodeMapRange")
            mr_c.location = (-500.0, 440.0)
            mr_c.clamp = True
            mr_c.inputs["From Min"].default_value = 0.25
            mr_c.inputs["From Max"].default_value = 0.78
            mr_c.inputs["To Min"].default_value = 0.86
            mr_c.inputs["To Max"].default_value = 1.01
            nt.links.new(noise_m.outputs["Fac"], mr_c.inputs["Value"])

            mix_mul = nt.nodes.new("ShaderNodeMix")
            mix_mul.data_type = "RGBA"
            mix_mul.blend_type = "MULTIPLY"
            mix_mul.location = (-240.0, 280.0)
            mix_mul.inputs["Factor"].default_value = 1.0
            nt.links.new(src_c, mix_mul.inputs["A"])
            nt.links.new(mr_c.outputs["Result"], mix_mul.inputs["B"])
            nt.links.new(mix_mul.outputs["Result"], bsdf.inputs["Base Color"])

            if bsdf.inputs["Roughness"].links:
                src_r = bsdf.inputs["Roughness"].links[0].from_socket
                mr_r = nt.nodes.new("ShaderNodeMapRange")
                mr_r.location = (-500.0, 140.0)
                mr_r.clamp = True
                mr_r.inputs["From Min"].default_value = 0.25
                mr_r.inputs["From Max"].default_value = 0.78
                mr_r.inputs["To Min"].default_value = -0.04
                mr_r.inputs["To Max"].default_value = 0.05
                nt.links.new(noise_m.outputs["Fac"], mr_r.inputs["Value"])

                add_r = nt.nodes.new("ShaderNodeMath")
                add_r.operation = "ADD"
                add_r.use_clamp = True
                add_r.location = (-240.0, 40.0)
                nt.links.new(src_r, add_r.inputs[0])
                nt.links.new(mr_r.outputs["Result"], add_r.inputs[1])
                nt.links.new(add_r.outputs["Value"], bsdf.inputs["Roughness"])

    mat_skirt = mf.get_simple("M_NG_Concrete_Skirt", "#7D7972", roughness=0.90, bump_str=0.18)

    bm = bmesh.new()
    uv = ensure_uv_layer(bm)
    ref_x, ref_y = rf.anchor_x, rf.anchor_y
    tile_m = 9.0

    def set_top_uv(face: bmesh.types.BMFace) -> None:
        for loop in face.loops:
            p = loop.vert.co
            loop[uv].uv = ((p.x - ref_x) / tile_m, (p.y - ref_y) / tile_m)

    def add_skirt_strip(edge_pts: Sequence[Vector], depth: float, reverse: bool = False) -> None:
        pts = list(reversed(edge_pts)) if reverse else list(edge_pts)
        top_v = [bm.verts.new(p) for p in pts]
        bot_v = [bm.verts.new(Vector((p.x, p.y, p.z - depth))) for p in pts]
        acc = 0.0
        for i in range(len(pts) - 1):
            seg = (pts[i + 1] - pts[i]).length
            if seg < 1e-5:
                continue
            f = bm.faces.new((top_v[i], top_v[i + 1], bot_v[i + 1], bot_v[i]))
            f.material_index = 1
            f.smooth = False
            u0, u1 = acc / tile_m, (acc + seg) / tile_m
            for loop, uv_co in zip(f.loops, ((u0, 1.0), (u1, 1.0), (u1, 0.0), (u0, 0.0))):
                loop[uv].uv = uv_co
            acc += seg

    # --- Part A: Outer E-W road apron (s = -18.5..-3.0, smooth NW outer-edge ramp) ---
    # Refined 0.25 m grid in NW transition zone (s∈[-18.5,-12.0], n∈[-19.5,-4.0]) smoothly
    # meets existing 校园车行道 / 路缘石及慢行带 (+0.008 m micro-margin) with 0 protrusions and
    # no hard >0.06 m outer step, while keeping s>=-12.0 & n>=+2.0 100% locked to plaza_z(s).
    # In standalone empty scenes (no base campus meshes), gracefully falls back to layout.json.
    outer_s: List[float] = (
        [round(-18.5 + 0.25 * k, 2) for k in range(27)]  # -18.5 .. -12.0 at 0.25 m
        + [-10.5, -9.0, -7.5, -6.0, -4.5, -3.0]
    )
    outer_n: List[float] = (
        [-22.0, -21.0, -20.0]
        + [round(-19.5 + 0.25 * k, 2) for k in range(63)]  # -19.5 .. -4.0 at 0.25 m
        + [-3.0, -2.0, 0.0, 2.5, 7.0, 11.5, 14.5, 18.5, 23.0, 28.0]
    )

    base_surface_names = ("校园车行道", "路缘石及慢行带", "五山地貌 · DSM 滤波与场坪修正")
    base_raycasters: List[Tuple[bpy.types.Object, Matrix, Matrix]] = []
    for obj_name in base_surface_names:
        ob = bpy.data.objects.get(obj_name)
        if (
            ob is not None
            and ob.type == "MESH"
            and not ob.hide_viewport
            and not ob.hide_render
            and len(ob.data.polygons) > 0
        ):
            mw = ob.matrix_world
            base_raycasters.append((ob, mw, mw.inverted()))

    def query_base_ground_z(s_q: float, n_q: float) -> Optional[float]:
        if base_raycasters:
            xq, yq, _, _, _, _ = rf.straight_xy(s_q, n_q)
            p_hi = Vector((xq, yq, 50.0))
            p_lo = Vector((xq, yq, -50.0))
            best: Optional[float] = None
            for ob, mw, inv in base_raycasters:
                o = inv @ p_hi
                e = inv @ p_lo
                dv = e - o
                dlen = dv.length
                if dlen < 1e-6:
                    continue
                hit, loc, _norm, _idx = ob.ray_cast(o, dv / dlen, distance=dlen)
                if hit:
                    wz = float((mw @ loc).z)
                    if best is None or wz > best:
                        best = wz
            return best
        return rf.lateral_profile_z(s_q, n_q)

    z_req: List[List[float]] = [[0.0] * len(outer_n) for _ in range(len(outer_s))]
    for i, s in enumerate(outer_s):
        base_z = rf.plaza_z(s)
        ds_lo = 0.0 if i == 0 else -0.5 * (s - outer_s[i - 1])
        ds_hi = 0.0 if i == len(outer_s) - 1 else 0.5 * (outer_s[i + 1] - s)
        for j, n in enumerate(outer_n):
            if s >= -12.0 or n >= 2.0:
                z_req[i][j] = base_z
                continue
            dn_lo = 0.0 if j == 0 else -0.5 * (n - outer_n[j - 1])
            dn_hi = 0.0 if j == len(outer_n) - 1 else 0.5 * (outer_n[j + 1] - n)
            z_target = base_z
            for ds in sorted({0.0, ds_lo, ds_hi}):
                for dn in sorted({0.0, dn_lo, dn_hi}):
                    hz = query_base_ground_z(s + ds, n + dn)
                    if hz is not None:
                        margin = 0.008 if (ds == 0.0 and dn == 0.0) else 0.004
                        if hz + margin > z_target:
                            z_target = hz + margin
            z_req[i][j] = z_target

    # Light upper-preserving smoothing inside s < -12.0, n < 2.0 (keeps outer s=-18.5 edge crisp)
    z_grid = [row[:] for row in z_req]
    for _ in range(2):
        nxt = [row[:] for row in z_grid]
        for i in range(1, len(outer_s) - 1):
            if outer_s[i] >= -12.0:
                continue
            for j in range(1, len(outer_n) - 1):
                if outer_n[j] >= 2.0:
                    continue
                avg = 0.25 * (
                    z_grid[i - 1][j] + z_grid[i + 1][j] + z_grid[i][j - 1] + z_grid[i][j + 1]
                )
                nxt[i][j] = max(z_req[i][j], 0.72 * z_grid[i][j] + 0.28 * avg)
        z_grid = nxt

    outer_grid: List[List[bmesh.types.BMVert]] = []
    for i, s in enumerate(outer_s):
        row = []
        for j, n in enumerate(outer_n):
            x, y, _, _, _, _ = rf.straight_xy(s, n)
            row.append(bm.verts.new((x, y, z_grid[i][j])))
        outer_grid.append(row)

    idx_s105 = outer_s.index(-10.5)
    idx_n4 = outer_n.index(-4.0)
    idx_w = outer_n.index(-2.0)
    idx_e = outer_n.index(14.5)

    for i in range(len(outer_s) - 1):
        for j in range(len(outer_n) - 1):
            # Trim SW hillside area behind NG_A01_W (s >= -10.5 and n <= -4.0) so it never cuts under hillside
            if i >= idx_s105 and j < idx_n4:
                continue
            # +s is south (-Y), +n is east (+X) -> (i,j)->(i+1,j)->(i+1,j+1)->(i,j+1) faces +Z
            f = bm.faces.new((
                outer_grid[i][j],
                outer_grid[i + 1][j],
                outer_grid[i + 1][j + 1],
                outer_grid[i][j + 1],
            ))
            f.material_index = 0
            f.smooth = False
            set_top_uv(f)

    # Retaining skirts around outer apron L-shaped perimeter
    add_skirt_strip([v.co for v in outer_grid[0]], 1.8, reverse=False)                      # North edge (s=-18.5)
    add_skirt_strip([row[0].co for row in outer_grid[: idx_s105 + 1]], 1.8, reverse=True)   # NW outer west edge (n=-22)
    add_skirt_strip([v.co for v in outer_grid[idx_s105][: idx_n4 + 1]], 1.4, reverse=True)  # Trimmed S edge behind A01_W
    add_skirt_strip([row[idx_n4].co for row in outer_grid[idx_s105:]], 1.4, reverse=True)   # Inner W edge (n=-4.0)
    add_skirt_strip([row[-1].co for row in outer_grid], 1.8, reverse=False)                 # East outer edge (n=+28)
    add_skirt_strip([v.co for v in outer_grid[-1][idx_n4 : idx_w + 1]], 1.2, reverse=True)  # S lip n=-4..-2
    add_skirt_strip([v.co for v in outer_grid[-1][idx_e:]], 1.8, reverse=True)              # S lip n=+14.5..+28
    # Clean up unused SW vertices from trimmed corner so mesh has 0 loose vertices
    for i in range(idx_s105 + 1, len(outer_s)):
        for j in range(0, idx_n4):
            bm.verts.remove(outer_grid[i][j])

    # --- Part B: Main Campus Plaza (s = -3.0..68.0, n = -2.0..+11.5 with smooth s=-3..+1 east taper) ---
    # Smooth quadratic Bezier corner fillet across s = 56.0..65.0 so inner edge n = -2.0 never folds.
    p_f0_x, p_f0_y, t0x, t0y, _, _ = rf.centerline(56.0)
    p_f1_x, p_f1_y, t1x, t1y, _, _ = rf.centerline(65.0)
    # Intersect lines P0 + u*t0 and P1 - v*t1
    det = t0x * t1y - t0y * t1x
    if abs(det) > 1e-6:
        dx, dy = p_f1_x - p_f0_x, p_f1_y - p_f0_y
        u_int = (dx * t1y - dy * t1x) / det
        cx = p_f0_x + u_int * t0x
        cy = p_f0_y + u_int * t0y
    else:
        cx, cy = 0.5 * (p_f0_x + p_f1_x), 0.5 * (p_f0_y + p_f1_y)

    def plaza_centerline(s: float) -> Tuple[float, float, float, float, float, float]:
        if s < 0.0:
            return rf.straight_xy(s, 0.0)
        if 56.0 < s < 65.0:
            tau = (s - 56.0) / 9.0
            om = 1.0 - tau
            x = om * om * p_f0_x + 2.0 * om * tau * cx + tau * tau * p_f1_x
            y = om * om * p_f0_y + 2.0 * om * tau * cy + tau * tau * p_f1_y
            tx = 2.0 * om * (cx - p_f0_x) + 2.0 * tau * (p_f1_x - cx)
            ty = 2.0 * om * (cy - p_f0_y) + 2.0 * tau * (p_f1_y - cy)
            tl = math.hypot(tx, ty) or 1.0
            tx, ty = tx / tl, ty / tl
            nx, ny = -ty, tx
            return x, y, tx, ty, nx, ny
        return rf.centerline(s)

    campus_s: List[float] = [-3.0, -2.2, -1.5, -0.75, 0.0, 1.0, 2.0]
    campus_s.extend([float(s) for s in range(4, 56, 2)])
    # Dense 1.0 m steps around the NE corner fillet (56..68)
    campus_s.extend([float(s) for s in range(56, 69, 1)])

    n_fracs = [0.0, 0.16, 0.35, 0.58, 0.80, 1.0]
    campus_grid: List[List[bmesh.types.BMVert]] = []
    for s in campus_s:
        bx, by, _, _, nx, ny = plaza_centerline(s)
        z = rf.plaza_z(s)
        # Smooth east-margin transition across s = -3.0..+1.0 (14.5 -> 11.5) eliminating cliff step,
        # keep n = -2.0..+11.5 through s = 54, then gently taper east margin to +9.5 by s = 68.
        n_min = -2.0
        if s < 1.0:
            u_ne = max(0.0, min(1.0, (s - (-3.0)) / 4.0))
            n_max = 11.5 + 3.0 * ((1.0 - u_ne) ** 2)
        elif s <= 54.0:
            n_max = 11.5
        else:
            u = min(1.0, (s - 54.0) / 14.0)
            n_max = 11.5 - 2.0 * u
        row = []
        for frac in n_fracs:
            n = n_min + frac * (n_max - n_min)
            row.append(bm.verts.new((bx + n * nx, by + n * ny, z)))
        campus_grid.append(row)

    for i in range(len(campus_s) - 1):
        for j in range(len(n_fracs) - 1):
            f = bm.faces.new((
                campus_grid[i][j],
                campus_grid[i + 1][j],
                campus_grid[i + 1][j + 1],
                campus_grid[i][j + 1],
            ))
            f.material_index = 0
            f.smooth = False
            set_top_uv(f)

    # Retaining skirts along campus east edge (-1.8 m), south cap (-1.2 m), and west curb lip (-0.45 m)
    add_skirt_strip([row[-1].co for row in campus_grid], 1.8, reverse=False)
    add_skirt_strip([row[0].co for row in campus_grid], 0.45, reverse=True)
    add_skirt_strip([v.co for v in campus_grid[-1]], 1.2, reverse=True)

    obj = finalize_mesh(
        "NG_B01_Concrete_Plaza",
        bm,
        parent_col,
        [mat_plaza, mat_skirt],
        visible_shadow=True,
        recalc_normals=False,
    )
    return [obj]


# ---------------------------------------------------------------------------
# 2. NG_B02: 4-group real-photo yellow markings, bike icons & arrows
# ---------------------------------------------------------------------------

def _add_road_strip(
    bm: bmesh.types.BMesh,
    rf: RoadFrame,
    pts_sn: Sequence[Tuple[float, float]],
    width: float,
    z_func,
    mat_idx: int = 0,
    uv_tile_m: float = 2.0,
) -> None:
    """Create a flat segmented road-paint ribbon following road elevation."""
    uv = ensure_uv_layer(bm)
    world_pts: List[Vector] = []
    for s, n in pts_sn:
        x, y, _, _, _, _ = rf.sn_to_xy(s, n)
        world_pts.append(Vector((x, y, z_func(s))))

    left_v: List[bmesh.types.BMVert] = []
    right_v: List[bmesh.types.BMVert] = []
    hw = width * 0.5
    for i, p in enumerate(world_pts):
        if i == 0:
            tang = world_pts[1] - world_pts[0]
        elif i == len(world_pts) - 1:
            tang = world_pts[-1] - world_pts[-2]
        else:
            tang = world_pts[i + 1] - world_pts[i - 1]
        tang.z = 0.0
        tang.normalize()
        side = Vector((-tang.y, tang.x, 0.0))
        left_v.append(bm.verts.new(p - side * hw))
        right_v.append(bm.verts.new(p + side * hw))

    acc = 0.0
    for i in range(len(world_pts) - 1):
        seg = (world_pts[i + 1] - world_pts[i]).length
        if seg < 1e-5:
            continue
        f = bm.faces.new((left_v[i], right_v[i], right_v[i + 1], left_v[i + 1]))
        f.material_index = mat_idx
        f.smooth = False
        u_span = min(1.0, width / max(uv_tile_m, 1e-4))
        v0, v1 = acc / uv_tile_m, (acc + seg) / uv_tile_m
        for loop, uv_co in zip(f.loops, ((0.0, v0), (u_span, v0), (u_span, v1), (0.0, v1))):
            loop[uv].uv = uv_co
        acc += seg


def build_ng_b02(
    rf: RoadFrame, mf: MaterialFactory, parent_col: bpy.types.Collection
) -> List[bpy.types.Object]:
    """Build NG_B02 4 real-photo road marking groups (visible_shadow = False on all)."""
    yellow_rgba = mf.swatch("yellow_road_marking", "#908770")
    # Slightly richer warm traffic-yellow for decals while matching weathered photo tone
    mat_yellow = mf.get_textured(
        "M_NG_Yellow_Road_Paint",
        "tex_yellow_road_paint",
        hex_to_linear_rgba("#C8A348"),
        metallic=0.0,
        roughness=0.80,
        bump_strength=0.06,
        fallback_style="noise",
    )
    mat_bike = mf.get_textured(
        "M_NG_Bike_Icon_Decal",
        "tex_bike_icon_decal",
        hex_to_linear_rgba("#CFA94A"),
        metallic=0.0,
        roughness=0.80,
        use_alpha=True,
        bump_strength=0.05,
        fallback_style="bike_decal",
    )
    mat_arrow = mf.get_textured(
        "M_NG_Arrow_Decal",
        "tex_arrow_decal",
        hex_to_linear_rgba("#CFA94A"),
        metallic=0.0,
        roughness=0.80,
        use_alpha=True,
        bump_strength=0.05,
        fallback_style="arrow_decal",
    )
    _ = yellow_rgba

    # Strictly +0.0068 m above NG_B01 top (within +0.005..+0.007 m clearance, zero Z-fighting)
    z_main = lambda s: rf.plaza_z(s) + 0.0068
    z_east = lambda s: rf.east_exit_z(s) + 0.0068

    # --- 1) All yellow painted lines in one clean non-shadow mesh ---
    bm_lines = bmesh.new()

    # Group 1a: West bike lane west yellow edge line shifted +15 mm inward (n=-1.835, clear of curb bevel)
    # 1.0 m longitudinal sampling + clean breaks across the 2 west cast-iron drain grates (s=13.5, 42.5)
    for s_a, s_b in ((4.0, 13.14), (13.86, 42.14), (42.86, 54.0)):
        pts_w: List[Tuple[float, float]] = [(s_a, -1.835)]
        s_cur = math.floor(s_a) + 1.0
        while s_cur < s_b - 1e-4:
            pts_w.append((s_cur, -1.835))
            s_cur += 1.0
        pts_w.append((s_b, -1.835))
        _add_road_strip(bm_lines, rf, pts_w, 0.14, z_main, mat_idx=0, uv_tile_m=1.5)

    # Group 1b-North: Real-photo slanted channelizing yellow line in n2s_t006 between the 2 bike icons
    _add_road_strip(
        bm_lines,
        rf,
        [(8.0 + k * 0.73, 2.40 - k * 0.065) for k in range(11)],
        0.14,
        z_main,
        mat_idx=0,
        uv_tile_m=1.5,
    )
    # Group 1b-South: West non-motorized lane east dividing yellow line, calibrated 1:1 to
    # n2s_t009 & n2s_t014 real photo and terminating cleanly at s = 36.8 m (within s≈36-38 m)
    east_div_pts: List[Tuple[float, float]] = [
        (23.6, 0.35),
        (25.0, 0.40),
        (26.5, 0.46),
        (28.0, 0.56),
        (29.5, 0.68),
        (31.0, 0.78),
        (32.5, 0.84),
        (34.0, 0.85),
        (35.4, 0.85),
        (36.8, 0.85),
    ]
    _add_road_strip(bm_lines, rf, east_div_pts, 0.15, z_main, mat_idx=0, uv_tile_m=1.5)

    # Group 2: Guard booth north curved double yellow guide line sweeping along north face of barrier island
    for offset in (-0.12, +0.12):
        pts = []
        for k in range(15):
            u = k / 14.0
            om = 1.0 - u
            s = om * om * 16.2 + 2.0 * om * u * 15.0 + u * u * 14.4
            n = om * om * (4.80 + offset) + 2.0 * om * u * (3.40 + offset) + u * u * (1.85 + offset)
            pts.append((s, n))
        _add_road_strip(bm_lines, rf, pts, 0.12, z_main, mat_idx=0, uv_tile_m=1.5)

    # Group 3: South main carriageway central double yellow solid lines (s=22..54, n=+3.20 / +3.52)
    for n_line in (3.20, 3.52):
        _add_road_strip(
            bm_lines, rf, [(float(s), n_line) for s in range(22, 55, 1)], 0.15, z_main, mat_idx=0, uv_tile_m=1.5
        )

    # Group 4: East raised exit lane yellow edge lines (n=+9.60 and n=+11.00, s=6..36)
    for n_line in (9.60, 11.00):
        _add_road_strip(
            bm_lines, rf, [(float(s), n_line) for s in range(6, 37, 1)], 0.12, z_east, mat_idx=0, uv_tile_m=1.5
        )

    obj_lines = finalize_mesh(
        "NG_B02_Road_Yellow_Lines",
        bm_lines,
        parent_col,
        [mat_yellow],
        visible_shadow=False,
        recalc_normals=False,
    )

    # --- 2) Individual slope-conforming bike icon & arrow decals (8x12 grid, z = support_z(s) + 0.007 m) ---
    objs: List[bpy.types.Object] = [obj_lines]
    z_decal_main = lambda s: rf.plaza_z(s) + 0.0070
    z_decal_east = lambda s: rf.east_exit_z(s) + 0.0070

    def make_decal(
        name: str,
        s: float,
        n: float,
        z_func,
        width: float,
        length: float,
        facing_south: bool,
        mat: bpy.types.Material,
        yaw_deg: float = 0.0,
    ) -> bpy.types.Object:
        bm_d = bmesh.new()
        add_sloped_ground_decal_uv(
            bm_d,
            rf,
            s,
            n,
            width,
            length,
            facing_south,
            z_func,
            mat_idx=0,
            seg_u=8,
            seg_v=12,
            yaw_deg=yaw_deg,
        )
        return finalize_mesh(name, bm_d, parent_col, [mat], visible_shadow=False, recalc_normals=False)

    # North checkpoint approach (calibrated 1:1 to ov_n2s_t006.jpg: 2 bike icons + left-angled guide arrow)
    objs.append(make_decal("NG_B02_Decal_Bike_West_N", 11.75, 1.25, z_decal_main, 1.15, 1.15, True, mat_bike))
    objs.append(make_decal("NG_B02_Decal_Bike_Mid_N", 11.30, 3.05, z_decal_main, 1.15, 1.15, True, mat_bike))
    objs.append(
        make_decal(
            "NG_B02_Decal_Arrow_Guide_N",
            14.10,
            2.55,
            z_decal_main,
            0.78,
            1.48,
            True,
            mat_arrow,
            yaw_deg=62.0,
        )
    )

    # South straight west non-motorized lane (camera-projected 1:1 to n2s_t014:
    # arrow tip x≈24%, y≈76.5%, shaft x≈15.5% @ y=88%; bike center x≈29.5%, y≈68%)
    objs.append(make_decal("NG_B02_Decal_Arrow_West_S", 33.60, +0.10, z_decal_main, 1.02, 2.30, True, mat_arrow))
    objs.append(make_decal("NG_B02_Decal_Bike_West_S", 36.45, 0.00, z_decal_main, 1.36, 1.36, True, mat_bike))

    # East raised exit lane: bike icon + north arrows (s2n_t080 & s2n_t100)
    objs.append(make_decal("NG_B02_Decal_Bike_East_S", 30.80, 10.30, z_decal_east, 0.92, 0.92, False, mat_bike))
    objs.append(make_decal("NG_B02_Decal_Arrow_East_S", 28.80, 10.30, z_decal_east, 0.64, 1.32, False, mat_arrow))
    objs.append(make_decal("NG_B02_Decal_Arrow_East_N", 8.00, 10.30, z_decal_east, 0.64, 1.32, False, mat_arrow))

    return objs


# ---------------------------------------------------------------------------
# 3. NG_B03: Cast-iron gutter drain grates & flush recessed circular manhole cover
# ---------------------------------------------------------------------------

def build_ng_b03(
    rf: RoadFrame, mf: MaterialFactory, parent_col: bpy.types.Collection
) -> List[bpy.types.Object]:
    """Build 3 gutter-hugging cast-iron drain grates & 1 flush recessed manhole cover.

    - Removes the nonexistent n2s_t002 foreground manhole (-1.0, 5.5).
    - Keeps west gutter grates hugging n = -1.95..-1.65 m (center n = -1.80, width = 0.30 m).
    - Manhole uses a flush/slightly-recessed concrete collar + dusty metallic cast-iron lid (<= 4 mm proud).
    """
    mat_grate_alpha = mf.get_textured(
        "M_NG_Cast_Iron_Grate_Alpha",
        "tex_cast_iron_grate",
        hex_to_linear_rgba("#525456"),
        metallic=0.64,
        roughness=0.56,
        use_alpha=True,
        bump_strength=0.16,
        fallback_style="noise",
    )
    mat_iron_dusty = mf.get_simple("M_NG_Cast_Iron_Dusty", "#6A6864", metallic=0.58, roughness=0.54, bump_str=0.16)
    mat_pit = mf.get_simple("M_NG_Drain_Sump_Dark", "#1C1D1F", metallic=0.0, roughness=0.94, bump_str=0.04)
    mat_collar = mf.get_simple("M_NG_Manhole_Concrete_Collar", "#949088", metallic=0.0, roughness=0.88, bump_str=0.18)

    # Read instances from layout JSON with fallback, then apply R2 real-photo audit corrections
    raw_instances = [
        [13.5, -1.45, "grate"],
        [42.5, -1.65, "grate"],
        [42.0, 5.2, "grate"],
        [38.0, 4.5, "manhole"],
    ]
    for obj_def in rf.layout.get("objects", []):
        if obj_def.get("id") == "NG_B03" and obj_def.get("instances_sn"):
            raw_instances = obj_def["instances_sn"]
            break

    instances: List[Tuple[float, float, str]] = []
    for s_raw, n_raw, kind in raw_instances:
        s_val, n_val = float(s_raw), float(n_raw)
        # Drop nonexistent n2s_t002 left-foreground manhole (-1.0, 5.5)
        if kind == "manhole" and s_val < 5.0:
            continue
        # Snap west curb drain grates tightly into gutter band n = -1.95..-1.65 m
        if kind == "grate" and n_val < -1.0:
            n_val = -1.80
        instances.append((s_val, n_val, str(kind)))

    objs: List[bpy.types.Object] = []
    for idx, (s, n, kind) in enumerate(instances, start=1):
        xform = rf.frame_matrix(s, n, dz=0.0, yaw_deg=0.0)
        bm = bmesh.new()

        if kind == "grate":
            # Narrow gutter cast-iron drain grate: 0.30 m wide (n = -1.95..-1.65 m) x 0.64 m long, <= 4 mm proud
            w, l = 0.30, 0.64
            frame_t = 0.026
            # Dark sump bottom barely proud (+0.001 m) so concrete never pokes through slots
            add_box(bm, Vector((0.0, 0.0, 0.0005)), (w - 0.025, l - 0.025, 0.002), mat_idx=2)
            # Flush dusty cast-iron collar frame (-0.012 m embedded, top at +0.004 m)
            add_box(bm, Vector((-(w - frame_t) * 0.5, 0.0, -0.004)), (frame_t, l, 0.016), mat_idx=1, uv_tile_m=0.5)
            add_box(bm, Vector((+(w - frame_t) * 0.5, 0.0, -0.004)), (frame_t, l, 0.016), mat_idx=1, uv_tile_m=0.5)
            add_box(bm, Vector((0.0, -(l - frame_t) * 0.5, -0.004)), (w - 2 * frame_t, frame_t, 0.016), mat_idx=1, uv_tile_m=0.5)
            add_box(bm, Vector((0.0, +(l - frame_t) * 0.5, -0.004)), (w - 2 * frame_t, frame_t, 0.016), mat_idx=1, uv_tile_m=0.5)
            # Thin 3D cast-iron rib bars beneath alpha grate plate
            inner_w = w - 2 * frame_t
            inner_l = l - 2 * frame_t
            add_box(bm, Vector((0.0, 0.0, 0.002)), (0.016, inner_l, 0.004), mat_idx=1, uv_tile_m=0.5)
            for b in range(7):
                yb = -inner_l * 0.5 + (b + 1) * (inner_l / 8.0)
                add_box(bm, Vector((0.0, yb, 0.002)), (inner_w, 0.012, 0.004), mat_idx=1, uv_tile_m=0.5)
            # Exact [0,1] UV cast-iron alpha grate top face (+0.004 m proud)
            add_ground_decal_uv(bm, Vector((0.0, 0.0, 0.004)), Vector((0.0, 1.0, 0.0)), inner_w, inner_l, mat_idx=0)
            z_center = rf.plaza_z(s)
            for v in bm.verts:
                v.co.z += rf.plaza_z(s - v.co.y) - z_center
            bmesh.ops.transform(bm, matrix=xform, verts=bm.verts)
            name = f"NG_B03_Drain_Grate_{idx:02d}"
        else:
            # Flush/slightly-recessed weathered concrete manhole collar + dusty metallic cast-iron lid (<= 4 mm proud)
            # 1. Beveled flush concrete collar ring (R = 0.445 m outer, top +0.0020 m blending smoothly into plaza)
            add_cylinder(
                bm, Vector((0.0, 0.0, -0.012)), Vector((0.0, 0.0, 0.0020)),
                0.450, 0.432, segments=32, mat_idx=3, uv_tile_m=0.9
            )
            # 2. Thin cast-iron outer ring seated flush in concrete collar (R = 0.360 m, top +0.0026 m)
            add_cylinder(
                bm, Vector((0.0, 0.0, -0.008)), Vector((0.0, 0.0, 0.0026)),
                0.362, 0.358, segments=32, mat_idx=1, uv_tile_m=0.7
            )
            # 3. Hairline recessed circular gap seam (barely 4 mm wide, top +0.0012 m, not a thick black cookie rim)
            add_cylinder(
                bm, Vector((0.0, 0.0, -0.004)), Vector((0.0, 0.0, 0.0028)),
                0.342, 0.342, segments=32, mat_idx=2, uv_tile_m=0.7
            )
            # 4. Dusty metallic cast-iron lid (R = 0.336 m, top +0.0034 m -> total <= 4 mm proud!)
            add_cylinder(
                bm, Vector((0.0, 0.0, -0.004)), Vector((0.0, 0.0, 0.0034)),
                0.336, 0.334, segments=32, mat_idx=1, uv_tile_m=0.7
            )
            # 5. Subtle low-relief cast-iron concentric tread & cross bars (+0.0006 m micro-relief, max Z = +0.0040 m)
            for r_rib in (0.14, 0.25):
                add_ring_torus(
                    bm, Vector((0.0, 0.0, 0.0032)), Vector((0.0, 0.0, 1.0)),
                    major_r=r_rib, minor_r=0.0008, major_seg=28, minor_seg=6, mat_idx=1
                )
            for ang in (0.0, 45.0, 90.0, 135.0):
                rm = Matrix.Rotation(math.radians(ang), 4, "Z")
                add_box(bm, Vector((0.0, 0.0, 0.0035)), (0.56, 0.014, 0.0010), mat_idx=1, rot_mat=rm, uv_tile_m=0.7)
            # Two subtle pry notches
            for sx in (-0.28, 0.28):
                add_box(bm, Vector((sx, 0.0, 0.0032)), (0.028, 0.012, 0.0014), mat_idx=2)
            # Conform manhole vertices smoothly to exact road longitudinal slope (no extra lift!)
            z_center = rf.plaza_z(s)
            for v in bm.verts:
                v.co.z += rf.plaza_z(s - v.co.y) - z_center
            bmesh.ops.transform(bm, matrix=xform, verts=bm.verts)
            name = f"NG_B03_Manhole_Cover_{idx:02d}"

        objs.append(
            finalize_mesh(
                name,
                bm,
                parent_col,
                [mat_grate_alpha, mat_iron_dusty, mat_pit, mat_collar],
                visible_shadow=True,
            )
        )
    return objs


# ---------------------------------------------------------------------------
# 4. NG_B04: Dual-row black/yellow trapezoidal rubber speed bumps
# ---------------------------------------------------------------------------

def build_ng_b04(
    rf: RoadFrame, mf: MaterialFactory, parent_col: bpy.types.Collection
) -> List[bpy.types.Object]:
    """Build NG_B04 dual-row trapezoidal rubber speed bumps (s=23.5 & 24.6, n=+4.5..+9.1)."""
    mat_bump_tex = mf.get_textured(
        "M_NG_Speed_Bump",
        "tex_speed_bump_black_yellow",
        hex_to_linear_rgba("#D6AE28"),
        metallic=0.0,
        roughness=0.72,
        bump_strength=0.14,
        fallback_style="speed_bump",
    )
    mat_black = mf.get_simple("M_NG_Speed_Bump_Black", "#1D1F21", roughness=0.80, bump_str=0.12)
    mat_yellow = mf.get_simple("M_NG_Speed_Bump_Yellow", "#C9A124", roughness=0.68, bump_str=0.10)
    mat_bolt = mf.get_simple("M_NG_Speed_Bump_Bolt", "#6C7074", metallic=0.82, roughness=0.42, bump_str=0.03)
    has_tex = "tex_speed_bump_black_yellow" in mf.loaded_tex_keys

    bm = bmesh.new()
    uv = ensure_uv_layer(bm)

    # Trapezoidal cross-section in local (y_across, z_up)
    # Base width 0.35 m, shoulder chamfer, top flat 0.14 m, height 0.048 m, tucked -0.008 m into slab
    profile_yz = [
        (-0.175, -0.008),
        (-0.175, 0.004),
        (-0.095, 0.044),
        (-0.068, 0.048),
        (0.068, 0.048),
        (0.095, 0.044),
        (0.175, 0.004),
        (0.175, -0.008),
    ]

    for row_idx, s_row in enumerate((23.5, 24.6)):
        xform = rf.frame_matrix(s_row, 4.5, dz=0.0, yaw_deg=0.0)
        bm_row = bmesh.new()
        uv_r = ensure_uv_layer(bm_row)

        n_segs = 10
        seg_len = 0.423  # East end-cap outer edge stops cleanly at n = 4.50 + 4.55 = +9.05 (clear of NG_B06 curb at n=9.21)
        gap = 0.006
        total_body = n_segs * seg_len
        uv_repeat = 4.0 * seg_len

        for k in range(n_segs):
            x0 = 0.10 + k * seg_len + gap * 0.5
            x1 = 0.10 + (k + 1) * seg_len - gap * 0.5
            if has_tex:
                m_idx = 0
            else:
                m_idx = 1 if (k + row_idx) % 2 == 0 else 2

            ring0 = [bm_row.verts.new((x0, py, pz)) for py, pz in profile_yz]
            ring1 = [bm_row.verts.new((x1, py, pz)) for py, pz in profile_yz]
            n_p = len(profile_yz)
            for j in range(n_p):
                jn = (j + 1) % n_p
                f = bm_row.faces.new((ring0[j], ring1[j], ring1[jn], ring0[jn]))
                f.material_index = m_idx
                f.smooth = False
                # tex_speed_bump_black_yellow has 4 stripes (B-Y-B-Y) per U=1
                u_off = 0.25 if row_idx % 2 == 1 else 0.0
                u0, u1 = (x0 - 0.10) / uv_repeat + u_off, (x1 - 0.10) / uv_repeat + u_off
                v0, v1 = j / n_p, (j + 1) / n_p
                for loop, uv_co in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                    loop[uv_r].uv = uv_co
            # End caps of segment
            for ring, rev in ((ring0, True), (ring1, False)):
                verts_cap = list(reversed(ring)) if rev else ring
                fc = bm_row.faces.new(verts_cap)
                fc.material_index = m_idx
                fc.smooth = False

            # Anti-slip transverse rubber tread ridges across top (match segment color)
            tread_mat = 1 if (k + row_idx) % 2 == 0 else 2
            for rx in (x0 + 0.08, x0 + 0.18, x0 + 0.28, x0 + 0.36):
                add_box(bm_row, Vector((rx, 0.0, 0.049)), (0.018, 0.12, 0.004), mat_idx=tread_mat, uv_tile_m=0.5)

            # 4 recessed bolt sockets with steel anchor bolt heads
            for bx in (x0 + 0.11, x1 - 0.11):
                for by in (-0.11, 0.11):
                    add_cylinder(
                        bm_row, Vector((bx, by, 0.030)), Vector((bx, by, 0.039)),
                        0.011, 0.011, segments=8, mat_idx=3, uv_tile_m=0.2
                    )

        # Rounded rubber end-caps at west (x=0.0..0.10) and east (x=0.10+total_body..+0.10)
        for end_x, sign in ((0.10, -1.0), (0.10 + total_body, 1.0)):
            add_cylinder(
                bm_row,
                Vector((end_x + sign * 0.045, 0.0, -0.006)),
                Vector((end_x + sign * 0.045, 0.0, 0.042)),
                0.175,
                0.070,
                segments=12,
                mat_idx=1,
                smooth=True,
                uv_tile_m=0.5,
            )

        bmesh.ops.transform(bm_row, matrix=xform, verts=bm_row.verts)
        # Merge bm_row into bm
        tmp_mesh = bpy.data.meshes.new("_tmp_bump")
        bm_row.to_mesh(tmp_mesh)
        bm_row.free()
        bm.from_mesh(tmp_mesh)
        bpy.data.meshes.remove(tmp_mesh)

    _ = uv
    obj = finalize_mesh(
        "NG_B04_Speed_Bumps",
        bm,
        parent_col,
        [mat_bump_tex, mat_black, mat_yellow, mat_bolt],
        visible_shadow=True,
    )
    return [obj]


# ---------------------------------------------------------------------------
# 5. NG_A01_W / NG_A01_E: Corrugated green bamboo hoarding (dual-sided!) + SGN_20
# ---------------------------------------------------------------------------

def _build_hoarding_wing(
    name: str,
    rf: RoadFrame,
    mf: MaterialFactory,
    parent_col: bpy.types.Collection,
    pts_sn: Sequence[Tuple[float, float]],
    height: float,
    gate_post_at_end: bool,
    sgn20_variant: str = "none",
    footing_depth: float = 1.75,
    brace_segments: Optional[Sequence[bool]] = None,
    segment_heights: Optional[Sequence[float]] = None,
    gate_post_extra_h: float = 0.28,
) -> List[bpy.types.Object]:
    """Build a single- or multi-segment corrugated hoarding wing with strict dual-sided
    N/outer (green bamboo on sky-reflective galvanized steel) vs S/inner (matte light-gray
    galvanized) faces, exposed bare corrugated top edge (no thick bright gray top bar),
    and a deep concrete/dark-galvanized grounding footing skirt (0 hover on Wushan terrain).
    """
    mat_green = mf.get_textured(
        "M_NG_Hoarding_Green_Bamboo",
        "tex_green_bamboo_hoarding",
        mf.swatch("green_bamboo_hoarding", "#3B8365"),
        metallic=0.18,
        roughness=0.34,
        coat=0.36,
        bump_strength=0.20,
        fallback_style="bamboo_hoarding",
    )
    # Tune galvanized rib specular sheen with R3 tex_green_bamboo_hoarding rough/normal maps
    if mat_green.node_tree:
        nt_g = mat_green.node_tree
        bsdf_g = nt_g.nodes.get("Principled BSDF")
        if bsdf_g is not None:
            if "Coat Roughness" in bsdf_g.inputs:
                bsdf_g.inputs["Coat Roughness"].default_value = 0.16
            if "Specular IOR Level" in bsdf_g.inputs:
                bsdf_g.inputs["Specular IOR Level"].default_value = 0.68
            if (
                "tex_green_bamboo_hoarding" in mf.loaded_tex_keys
                and bsdf_g.inputs["Roughness"].links
                and bsdf_g.inputs["Roughness"].links[0].from_node.type == "TEX_IMAGE"
            ):
                src_rg = bsdf_g.inputs["Roughness"].links[0].from_socket
                mr_g = nt_g.nodes.new("ShaderNodeMapRange")
                mr_g.location = (-280.0, 20.0)
                mr_g.clamp = True
                mr_g.inputs["From Min"].default_value = 0.20
                mr_g.inputs["From Max"].default_value = 0.68
                mr_g.inputs["To Min"].default_value = 0.20
                mr_g.inputs["To Max"].default_value = 0.50
                nt_g.links.new(src_rg, mr_g.inputs["Value"])
                nt_g.links.new(mr_g.outputs["Result"], bsdf_g.inputs["Roughness"])

    mat_gray_back = mf.get_textured(
        "M_NG_Hoarding_Gray_Back",
        "tex_galvanized_gray_back",
        mf.swatch("hoarding_back_gray", "#6D7269"),
        metallic=0.38,
        roughness=0.54,
        bump_strength=0.10,
        fallback_style="noise",
    )
    mat_galv = mf.get_textured(
        "M_NG_Galvanized_Steel",
        "tex_galvanized_steel",
        hex_to_linear_rgba("#9BA0A4"),
        metallic=0.72,
        roughness=0.40,
        bump_strength=0.06,
        fallback_style="noise",
    )
    mat_dark_post = mf.get_simple("M_NG_Gate_End_Post", "#3B4043", metallic=0.68, roughness=0.48, bump_str=0.08)
    mat_footing = mf.get_simple("M_NG_Hoarding_Footing_Skirt", "#666560", metallic=0.12, roughness=0.88, bump_str=0.20)

    n_segs = len(pts_sn) - 1
    assert n_segs >= 1
    if brace_segments is None:
        brace_segments = [True] * n_segs
    if segment_heights is None:
        seg_hs = [float(height)] * n_segs
    else:
        assert len(segment_heights) == n_segs
        seg_hs = [float(h) for h in segment_heights]

    # Real crisp 3D trapezoidal corrugation profile (deep 38 mm ribs catching overcast sky light!)
    pitch = 0.22
    amp = 0.038
    sheet_thick = 0.008
    z_sheet_bot = -0.06  # Tucked cleanly into top of footing plinth skirt

    bm = bmesh.new()
    uv = ensure_uv_layer(bm)
    seg_meta: List[Dict[str, Any]] = []

    for seg_i in range(n_segs):
        seg_h = seg_hs[seg_i]
        p_start_sn = pts_sn[seg_i]
        p_end_sn = pts_sn[seg_i + 1]
        x0, y0, _, _, _, _ = rf.straight_xy(*p_start_sn)
        x1, y1, _, _, _, _ = rf.straight_xy(*p_end_sn)
        z0 = rf.plaza_z(p_start_sn[0])
        z1 = rf.plaza_z(p_end_sn[0])
        v_span = Vector((x1 - x0, y1 - y0, 0.0))
        total_len = v_span.length
        u_dir = v_span / total_len
        # Outward/road-facing normal (left of start->end in XY plane)
        n_north = Vector((-u_dir.y, u_dir.x, 0.0)).normalized()
        n_south = -n_north

        wing_rot = Matrix((
            (u_dir.x, n_north.x, 0.0, 0.0),
            (u_dir.y, n_north.y, 0.0, 0.0),
            (0.0, 0.0, 1.0, 0.0),
            (0.0, 0.0, 0.0, 1.0),
        ))

        def pt_at(u_pos: float, n_off: float, z_rel: float,
                  _x0=x0, _y0=y0, _z0=z0, _z1=z1, _L=total_len, _ud=u_dir, _nn=n_north) -> Vector:
            frac = u_pos / _L
            z_g = _z0 + frac * (_z1 - _z0)
            return Vector((_x0, _y0, z_g + z_rel)) + _ud * u_pos + _nn * n_off

        seg_meta.append({
            "total_len": total_len,
            "height": seg_h,
            "u_dir": u_dir,
            "n_north": n_north,
            "n_south": n_south,
            "wing_rot": wing_rot,
            "pt_at": pt_at,
        })

        samples_u: List[Tuple[float, float]] = []
        n_waves = max(2, int(round(total_len / pitch)))
        actual_pitch = total_len / n_waves
        for w in range(n_waves):
            base = w * actual_pitch
            samples_u.append((base + 0.00 * actual_pitch, -amp * 0.5))
            samples_u.append((base + 0.26 * actual_pitch, -amp * 0.5))
            samples_u.append((base + 0.44 * actual_pitch, +amp * 0.5))
            samples_u.append((base + 0.72 * actual_pitch, +amp * 0.5))
            samples_u.append((base + 0.90 * actual_pitch, -amp * 0.5))
        samples_u.append((total_len, -amp * 0.5))

        # Build OUTER corrugated green skin (mat_idx = 0, facing n_north)
        n_bot_v = [bm.verts.new(pt_at(u_pos, off + sheet_thick * 0.5, z_sheet_bot)) for u_pos, off in samples_u]
        n_top_v = [bm.verts.new(pt_at(u_pos, off + sheet_thick * 0.5, seg_h)) for u_pos, off in samples_u]
        # Build INNER corrugated gray galvanized skin (mat_idx = 1, facing n_south)
        s_bot_v = [bm.verts.new(pt_at(u_pos, off - sheet_thick * 0.5, z_sheet_bot)) for u_pos, off in samples_u]
        s_top_v = [bm.verts.new(pt_at(u_pos, off - sheet_thick * 0.5, seg_h)) for u_pos, off in samples_u]

        # Sync UV tile width cleanly to 12 corrugation pitches (matches R3 2K fine bamboo grass texture)
        uv_tile_n = 12.0 * actual_pitch
        uv_tile_s = 14.0 * actual_pitch
        for i in range(len(samples_u) - 1):
            u0_m, u1_m = samples_u[i][0], samples_u[i + 1][0]
            if abs(u1_m - u0_m) < 1e-6:
                continue
            fn = bm.faces.new((n_bot_v[i], n_top_v[i], n_top_v[i + 1], n_bot_v[i + 1]))
            fn.material_index = 0
            fn.smooth = False
            for loop, uv_co in zip(
                fn.loops,
                ((u0_m / uv_tile_n, 0.0), (u0_m / uv_tile_n, 1.0), (u1_m / uv_tile_n, 1.0), (u1_m / uv_tile_n, 0.0)),
            ):
                loop[uv].uv = uv_co

            fs = bm.faces.new((s_bot_v[i], s_bot_v[i + 1], s_top_v[i + 1], s_top_v[i]))
            fs.material_index = 1
            fs.smooth = False
            for loop, uv_co in zip(
                fs.loops,
                ((u0_m / uv_tile_s, 0.0), (u1_m / uv_tile_s, 0.0), (u1_m / uv_tile_s, 1.0), (u0_m / uv_tile_s, 1.0)),
            ):
                loop[uv].uv = uv_co

            # Thin 8 mm bare corrugated top edge cap (replaces bulky bright-gray top capping rail!)
            ft_cap = bm.faces.new((n_top_v[i], s_top_v[i], s_top_v[i + 1], n_top_v[i + 1]))
            ft_cap.material_index = 0
            ft_cap.smooth = False
            for loop, uv_co in zip(
                ft_cap.loops,
                ((u0_m / uv_tile_n, 0.98), (u0_m / uv_tile_n, 1.0), (u1_m / uv_tile_n, 1.0), (u1_m / uv_tile_n, 0.98)),
            ):
                loop[uv].uv = uv_co

        # Continuous deep-buried concrete/dark-galvanized footing plinth skirt (-footing_depth .. +0.06 m)
        # Guarantees 0.000 m hover over sloping Wushan campus terrain!
        foot_h = footing_depth + 0.06
        foot_zc = 0.06 - foot_h * 0.5
        add_box(
            bm,
            pt_at(total_len * 0.5, 0.0, foot_zc),
            (total_len + 0.14, 0.22, foot_h),
            mat_idx=4,
            rot_mat=wing_rot,
            uv_tile_m=1.2,
        )

        # Slim bottom track rail blended at footing base (top bare corrugated sheet has NO exposed gray cap!)
        add_box(bm, pt_at(total_len * 0.5, 0.0, 0.052), (total_len + 0.04, 0.056, 0.036), mat_idx=4, rot_mat=wing_rot, uv_tile_m=1.2)

        # Rear (inner/south) galvanized horizontal girts/purlins tucked cleanly behind sheet
        girt_lo = min(0.68, seg_h * 0.34)
        girt_hi = min(1.56, seg_h - 0.30)
        for z_girt in (girt_lo, girt_hi):
            add_box(bm, pt_at(total_len * 0.5, -0.052, z_girt), (total_len - 0.10, 0.038, 0.040), mat_idx=2, rot_mat=wing_rot, uv_tile_m=1.2)

        # Rear (inner/south) vertical posts (deeply grounded, tucked below sheet top!) + optional diagonal braces
        n_posts = max(2, int(total_len / 2.4) + 1)
        do_braces = bool(brace_segments[seg_i])
        post_top = seg_h - 0.08
        post_h = post_top + footing_depth
        post_zc = post_top - post_h * 0.5
        for k in range(n_posts):
            u_p = 0.25 + k * ((total_len - 0.50) / max(1, n_posts - 1))
            add_box(bm, pt_at(u_p, -0.064, post_zc), (0.056, 0.056, post_h), mat_idx=2, rot_mat=wing_rot, uv_tile_m=1.0)
            if do_braces:
                p_top_brace = pt_at(u_p, -0.08, girt_hi)
                p_bot_brace = pt_at(u_p, -0.74, 0.02)
                add_cylinder(bm, p_top_brace, p_bot_brace, 0.022, 0.022, segments=8, mat_idx=2, smooth=False)
                # Deeply grounded concrete pier footing under brace anchor (zero hover on slopes!)
                pier_h = footing_depth + 0.04
                add_box(
                    bm,
                    pt_at(u_p, -0.74, 0.04 - pier_h * 0.5),
                    (0.18, 0.20, pier_h),
                    mat_idx=4,
                    rot_mat=wing_rot,
                    uv_tile_m=0.8,
                )

    # Vertical dark-steel corner post sealing any polyline bend joint
    for seg_i in range(n_segs - 1):
        sm = seg_meta[seg_i]
        corner_top = max(seg_hs[seg_i], seg_hs[seg_i + 1]) + 0.04
        c_h = corner_top + footing_depth
        add_box(
            bm,
            sm["pt_at"](sm["total_len"], 0.0, corner_top - c_h * 0.5),
            (0.14, 0.14, c_h),
            mat_idx=3,
            rot_mat=sm["wing_rot"],
            uv_tile_m=1.0,
            bevel_width=0.006,
        )

    # Heavy dark-gray square steel gate end-post at the portal opening
    if gate_post_at_end:
        sm_gate = seg_meta[-1]
        u_gate = sm_gate["total_len"] - 0.06
    else:
        sm_gate = seg_meta[0]
        u_gate = 0.06
    post_top_z = sm_gate["height"] + gate_post_extra_h
    end_post_h = post_top_z + footing_depth
    add_box(
        bm,
        sm_gate["pt_at"](u_gate, 0.0, post_top_z - end_post_h * 0.5),
        (0.17, 0.17, end_post_h),
        mat_idx=3,
        rot_mat=sm_gate["wing_rot"],
        uv_tile_m=1.0,
        bevel_width=0.008,
    )
    add_box(bm, sm_gate["pt_at"](u_gate, 0.0, post_top_z + 0.016), (0.21, 0.21, 0.036), mat_idx=3, rot_mat=sm_gate["wing_rot"])

    obj_wall = finalize_mesh(
        name,
        bm,
        parent_col,
        [mat_green, mat_gray_back, mat_galv, mat_dark_post, mat_footing],
        visible_shadow=True,
        recalc_normals=False,
    )
    out = [obj_wall]

    # SGN_20 hoarding notice placards:
    # - West wing: yellow notice on angled front segment facing ENE toward arriving n2s_t002 viewer
    # - East wing: blue-yellow variant on main east segment SOUTH galvanized gray face (visible in s2n_t085)
    if sgn20_variant == "west_yellow":
        mat_sgn20 = mf.get_textured(
            "M_NG_SGN20_Hoarding_Yellow",
            "tex_sgn20_hoarding_yellow",
            hex_to_linear_rgba("#F2DC45"),
            metallic=0.0,
            roughness=0.52,
            bump_strength=0.04,
            fallback_style="solid",
        )
        mat_trim = mf.get_simple("M_NG_Sign_Thin_Trim", "#B8BEC2", metallic=0.65, roughness=0.38, bump_str=0.03)

        sm_w = seg_meta[-1]
        bm_s = bmesh.new()
        u_sign = sm_w["total_len"] - 0.52
        p_sign = sm_w["pt_at"](u_sign, amp * 0.5 + 0.020, 1.66)
        add_box(bm_s, p_sign - sm_w["n_north"] * 0.006, (0.43, 0.010, 0.57), mat_idx=1, rot_mat=sm_w["wing_rot"])
        add_sign_quad_uv(bm_s, p_sign, sm_w["n_north"], Vector((0.0, 0.0, 1.0)), 0.42, 0.56, mat_idx=0)

        obj_sgn = finalize_mesh(
            "NG_A01_W_SGN20_Notice",
            bm_s,
            parent_col,
            [mat_sgn20, mat_trim],
            visible_shadow=True,
            recalc_normals=False,
        )
        out.append(obj_sgn)
    elif sgn20_variant == "east_blue_yellow":
        mat_sgn20_e = mf.get_textured(
            "M_NG_SGN20_Hoarding_BlueYellow",
            "tex_sgn20_hoarding_blue_yellow",
            hex_to_linear_rgba("#275996"),
            metallic=0.0,
            roughness=0.52,
            bump_strength=0.04,
            fallback_style="solid",
        )
        mat_trim = mf.get_simple("M_NG_Sign_Thin_Trim", "#B8BEC2", metallic=0.65, roughness=0.38, bump_str=0.03)

        sm_e = seg_meta[-1]
        bm_s = bmesh.new()
        # Mounted on south galvanized face of main east wing (n ≈ 14.5, visible in s2n_t085_aligned & daylight_03)
        u_sign = 3.10
        p_sign = sm_e["pt_at"](u_sign, -(amp * 0.5 + sheet_thick * 0.5 + 0.016), 1.12)
        add_box(bm_s, p_sign - sm_e["n_south"] * 0.006, (0.43, 0.010, 0.57), mat_idx=1, rot_mat=sm_e["wing_rot"])
        add_sign_quad_uv(bm_s, p_sign, sm_e["n_south"], Vector((0.0, 0.0, 1.0)), 0.42, 0.56, mat_idx=0)

        obj_sgn = finalize_mesh(
            "NG_A01_E_SGN20_BlueYellow",
            bm_s,
            parent_col,
            [mat_sgn20_e, mat_trim],
            visible_shadow=True,
            recalc_normals=False,
        )
        out.append(obj_sgn)

    return out


def build_ng_a01(
    rf: RoadFrame, mf: MaterialFactory, parent_col: bpy.types.Collection
) -> List[bpy.types.Object]:
    """Build NG_A01_W (calibrated to real n2s_t002 black post edge x≈51.0%, bare corrugated top edge)
    and NG_A01_E (portal cheek kept at 2.20 m for n2s_t002; main east outer run lowered to 1.82 m
    so s2n_t085_aligned banana foliage & distant hills peek over naturally; -1.75 m deep footing).
    """
    objs: List[bpy.types.Object] = []
    # West wing: outer street return (-11.2, -17.5)->(-10.5, -2.70) + angled portal flank ->(-2.80, -0.45), h=2.56 m
    objs.extend(
        _build_hoarding_wing(
            "NG_A01_W_Hoarding_West",
            rf,
            mf,
            parent_col,
            pts_sn=[(-11.2, -17.5), (-10.5, -2.70), (-2.80, -0.45)],
            height=2.56,
            gate_post_at_end=True,
            sgn20_variant="west_yellow",
            footing_depth=1.65,
            brace_segments=[True, True],
            segment_heights=[2.56, 2.56],
            gate_post_extra_h=0.52,
        )
    )
    # East wing: portal cheek (3.20, 8.60)->(-2.20, 11.40) stays h=2.20 m;
    # main east outer run (-2.20, 11.40)->(-3.80, 28.00) lowered to h=1.82 m for s2n_t085 skyline.
    objs.extend(
        _build_hoarding_wing(
            "NG_A01_E_Hoarding_East",
            rf,
            mf,
            parent_col,
            pts_sn=[(3.20, 8.60), (-2.20, 11.40), (-3.80, 28.00)],
            height=2.20,
            gate_post_at_end=False,
            sgn20_variant="east_blue_yellow",
            footing_depth=1.75,
            brace_segments=[False, True],
            segment_heights=[2.20, 1.82],
            gate_post_extra_h=0.28,
        )
    )
    return objs


# ---------------------------------------------------------------------------
# 6. NG_A02_W / NG_A02_E: Open brushed stainless arched double gates
# ---------------------------------------------------------------------------

def _build_stainless_gate_leaf(
    name: str,
    rf: RoadFrame,
    mf: MaterialFactory,
    parent_col: bpy.types.Collection,
    hinge_sn: Tuple[float, float],
    latch_sn: Tuple[float, float],
    b01_obj: Optional[bpy.types.Object] = None,
) -> bpy.types.Object:
    """Build one ~5.2-5.4 m brushed stainless steel arched double gate leaf with pronounced
    arch crown, decorative rings, spearhead spikes, bolted flush hinge base plate, and
    segmented bottom rail conforming smoothly to exact NG_B01 surface (+0.02..+0.06 m gap).
    """
    from mathutils.bvhtree import BVHTree

    mat_ss = mf.get_textured(
        "M_NG_Brushed_Stainless",
        "tex_brushed_stainless",
        hex_to_linear_rgba("#C2C7CB"),
        metallic=0.90,
        roughness=0.25,
        anisotropic=0.55,
        bump_strength=0.05,
        fallback_style="noise",
    )
    mat_dark = mf.get_simple("M_NG_Gate_Wheel_Dark", "#282B2E", metallic=0.55, roughness=0.52, bump_str=0.08)
    mat_wheel_red = mf.get_simple("M_NG_Gate_Wheel_Rim", "#8E282A", metallic=0.15, roughness=0.45, bump_str=0.05)

    xh, yh, _, _, _, _ = rf.straight_xy(*hinge_sn)
    xl, yl, _, _, _, _ = rf.straight_xy(*latch_sn)
    zh = rf.plaza_z(hinge_sn[0])

    vec = Vector((xl - xh, yl - yh, 0.0))
    leaf_len = vec.length
    ex = vec / leaf_len           # Hinge -> Latch direction (local +X)
    ey = Vector((-ex.y, ex.x, 0.0)).normalized()  # Gate face normal (local +Y)
    ez = Vector((0.0, 0.0, 1.0))

    xform = Matrix((
        (ex.x, ey.x, ez.x, xh),
        (ex.y, ey.y, ez.y, yh),
        (ex.z, ey.z, ez.z, zh),
        (0.0, 0.0, 0.0, 1.0),
    ))

    # Build BVH against exact NG_B01 mesh so gate slope tracks real plaza top within < 1 mm
    bvh_b01 = None
    if b01_obj is not None and b01_obj.type == "MESH" and len(b01_obj.data.polygons) > 0:
        mw_b = b01_obj.matrix_world
        bvh_b01 = BVHTree.FromPolygons(
            [mw_b @ v.co for v in b01_obj.data.vertices],
            [tuple(p.vertices) for p in b01_obj.data.polygons],
        )

    s_h, s_l = hinge_sn[0], latch_sn[0]

    def ground_z_at_x(local_x: float) -> float:
        wx = xh + local_x * ex.x
        wy = yh + local_x * ex.y
        if bvh_b01 is not None:
            loc, norm, _, _ = bvh_b01.ray_cast(Vector((wx, wy, zh + 5.0)), Vector((0.0, 0.0, -1.0)), 15.0)
            if loc is not None and norm is not None and norm.z > 0.5:
                return loc.z
        u_x = max(0.0, min(1.0, local_x / max(leaf_len, 1e-4)))
        return rf.plaza_z(s_h + u_x * (s_l - s_h))

    # Pronounced real-photo arch profile (s2n_t102 / n2s_t002): rises cleanly from 2.28 m to 2.64 m peak
    def top_z(x: float) -> float:
        u = max(0.0, min(1.0, x / leaf_len))
        return 2.28 + 0.36 * math.sin(u * math.pi * 0.5)

    bm = bmesh.new()

    # 1. Hinge side post (at x = -0.09) seated cleanly on bolted steel base flange (+0.022 m clearance, 0 bury)
    add_box(bm, Vector((-0.09, 0.0, 0.030)), (0.16, 0.16, 0.016), mat_idx=1, uv_tile_m=0.8)
    for bx in (-0.055, 0.055):
        for by in (-0.055, 0.055):
            add_cylinder(
                bm, Vector((-0.09 + bx, by, 0.038)), Vector((-0.09 + bx, by, 0.052)),
                0.008, 0.008, segments=6, mat_idx=0, smooth=False
            )
    add_box(bm, Vector((-0.09, 0.0, 1.258)), (0.12, 0.12, 2.44), mat_idx=1, uv_tile_m=0.8)
    for hz in (0.35, 1.18, 1.98):
        add_cylinder(
            bm, Vector((-0.025, 0.0, hz - 0.055)), Vector((-0.025, 0.0, hz + 0.055)),
            0.022, 0.022, segments=12, mat_idx=0, smooth=True
        )
        add_box(bm, Vector((-0.015, 0.0, hz)), (0.065, 0.032, 0.040), mat_idx=0)

    # 2. Outer vertical stiles (bottom flush with bottom rail at z_bot = +0.042 m)
    h_hinge = top_z(0.03)
    h_latch = top_z(leaf_len - 0.03)
    z_bot = 0.042
    add_box(bm, Vector((0.03, 0.0, (z_bot + h_hinge) * 0.5)), (0.064, 0.066, h_hinge - z_bot), mat_idx=0, uv_tile_m=0.8)
    add_box(bm, Vector((leaf_len - 0.03, 0.0, (z_bot + h_latch) * 0.5)), (0.064, 0.066, h_latch - z_bot), mat_idx=0, uv_tile_m=0.8)

    # 3. Segmented slope-conforming bottom double horizontal rails (underside strictly +0.042 m along full span!)
    rail_segs = 22
    seg_w = leaf_len / rail_segs
    for k in range(rail_segs):
        xc = (k + 0.5) * seg_w
        add_box(bm, Vector((xc, 0.0, 0.066)), (seg_w + 0.002, 0.058, 0.048), mat_idx=0, uv_tile_m=1.0)
        add_box(bm, Vector((xc, 0.0, 0.242)), (seg_w + 0.002, 0.052, 0.042), mat_idx=0, uv_tile_m=1.0)

    # 4. Mid brushed stainless waist band (0.38 m tall, z = 0.86..1.24 m) + border rails
    add_box(bm, Vector((leaf_len * 0.5, 0.0, 1.05)), (leaf_len - 0.06, 0.034, 0.36), mat_idx=0, uv_tile_m=1.2)
    add_box(bm, Vector((leaf_len * 0.5, 0.0, 0.86)), (leaf_len, 0.054, 0.042), mat_idx=0, uv_tile_m=1.0)
    add_box(bm, Vector((leaf_len * 0.5, 0.0, 1.24)), (leaf_len, 0.054, 0.042), mat_idx=0, uv_tile_m=1.0)

    # 5. Inset pedestrian wicket door frame near latch end (s2n_t102)
    wx0, wx1 = leaf_len - 1.32, leaf_len - 0.14
    wh_top = top_z((wx0 + wx1) * 0.5) - 0.22
    add_box(bm, Vector((wx0, 0.0, (0.25 + wh_top) * 0.5)), (0.048, 0.060, wh_top - 0.25), mat_idx=0, uv_tile_m=0.8)
    add_box(bm, Vector((wx1, 0.0, (0.25 + wh_top) * 0.5)), (0.048, 0.060, wh_top - 0.25), mat_idx=0, uv_tile_m=0.8)
    add_box(bm, Vector(((wx0 + wx1) * 0.5, 0.0, wh_top)), (wx1 - wx0 + 0.05, 0.060, 0.048), mat_idx=0, uv_tile_m=0.8)

    # 6. Top arched double horizontal rails (smooth 22-piece arch framing top ring frieze)
    arch_segs = 22
    ring_band_h = 0.185
    for k in range(arch_segs):
        xa = leaf_len * (k / arch_segs)
        xb = leaf_len * ((k + 1) / arch_segs)
        for z_off, thick in ((0.0, 0.055), (-ring_band_h, 0.046)):
            pa = Vector((xa, 0.0, top_z(xa) + z_off))
            pb = Vector((xb, 0.0, top_z(xb) + z_off))
            seg_v = pb - pa
            ang = math.atan2(seg_v.z, seg_v.x)
            rm = Matrix.Rotation(-ang, 4, "Y")
            add_box(bm, (pa + pb) * 0.5, (seg_v.length + 0.014, 0.058, thick), mat_idx=0, rot_mat=rm, uv_tile_m=1.0)

    # 7. Dense vertical square-tube pickets (26 pickets)
    n_pickets = 26
    for k in range(1, n_pickets):
        xp = 0.06 + (leaf_len - 0.12) * (k / n_pickets)
        z_hi = top_z(xp) - ring_band_h
        add_box(bm, Vector((xp, 0.0, (0.26 + 0.85) * 0.5)), (0.028, 0.030, 0.59), mat_idx=0, uv_tile_m=0.8)
        add_box(bm, Vector((xp, 0.0, (1.25 + z_hi) * 0.5)), (0.028, 0.030, z_hi - 1.25), mat_idx=0, uv_tile_m=0.8)

    # 8. Bold top decorative stainless ring frieze + tall faceted spearhead spikes (26 rings & spikes!)
    n_rings = 26
    for k in range(n_rings):
        xr = 0.10 + (leaf_len - 0.20) * ((k + 0.5) / n_rings)
        zc_top = top_z(xr) - ring_band_h * 0.5
        add_ring_torus(
            bm, Vector((xr, 0.0, zc_top)), Vector((0.0, 1.0, 0.0)),
            major_r=0.066, minor_r=0.013, major_seg=14, minor_seg=6, mat_idx=0
        )
        # Bottom smaller ring frieze (z = 0.156, seated cleanly between z=0.090 and z=0.221 rails)
        add_ring_torus(
            bm, Vector((xr, 0.0, 0.156)), Vector((0.0, 1.0, 0.0)),
            major_r=0.046, minor_r=0.009, major_seg=12, minor_seg=6, mat_idx=0
        )
        # Tall decorative spearhead finial rising cleanly above top arch rail (clearly visible in n2s_t002!)
        z_rail_top = top_z(xr) + 0.028
        add_cylinder(
            bm, Vector((xr, 0.0, z_rail_top)), Vector((xr, 0.0, z_rail_top + 0.075)),
            0.010, 0.010, segments=8, mat_idx=0, smooth=True
        )
        add_cylinder(
            bm, Vector((xr, 0.0, z_rail_top + 0.075)), Vector((xr, 0.0, z_rail_top + 0.185)),
            0.019, 0.002, segments=4, mat_idx=0, smooth=False
        )

    # 9. Compact side-mounted swivel caster wheel + U-fork bracket (lowest point +0.022 m, inside +0.02..+0.06 m)
    xw = leaf_len - 0.12
    add_box(bm, Vector((xw, 0.0, 0.072)), (0.090, 0.072, 0.022), mat_idx=1)
    add_cylinder(
        bm, Vector((xw, -0.022, 0.046)), Vector((xw, 0.022, 0.046)),
        0.024, 0.024, segments=16, mat_idx=2, smooth=True
    )
    add_cylinder(
        bm, Vector((xw, -0.026, 0.046)), Vector((xw, 0.026, 0.046)),
        0.010, 0.010, segments=10, mat_idx=1, smooth=True
    )
    # Latch drop-bolt rod near free edge (bottom at +0.042 m)
    add_cylinder(
        bm, Vector((leaf_len - 0.055, 0.042, 0.042)), Vector((leaf_len - 0.055, 0.042, 0.72)),
        0.009, 0.009, segments=8, mat_idx=0, smooth=True
    )

    # Conform every vertex vertically to exact NG_B01 mesh surface at its longitudinal x position,
    # keeping pickets strictly vertical while guaranteeing uniform +0.022..+0.045 m bottom clearance!
    for v in bm.verts:
        v.co.z += ground_z_at_x(v.co.x) - zh

    bmesh.ops.transform(bm, matrix=xform, verts=bm.verts)
    return finalize_mesh(name, bm, parent_col, [mat_ss, mat_dark, mat_wheel_red], visible_shadow=True)


def build_ng_a02(
    rf: RoadFrame,
    mf: MaterialFactory,
    parent_col: bpy.types.Collection,
    b01_obj: Optional[bpy.types.Object] = None,
) -> List[bpy.types.Object]:
    """Build NG_A02_W and NG_A02_E open stainless arched double gate leaves.

    - NG_A02_W sits cleanly north of SGN_03 (s=4.35, n=-2.05) and east of NG_B05_NORTH (-1.98),
      with 0 collision against NG_D02_A and NG_A01_W.
    - NG_A02_E folds open behind NG_A01_E's portal cheek so its arched crown peeks above
      NG_A01_E in n2s_t002 (x=0-6%) and presents broadside in s2n_t085_aligned, with 0 collision.
    """
    obj_w = _build_stainless_gate_leaf(
        "NG_A02_W_Gate_West", rf, mf, parent_col, hinge_sn=(-2.50, -0.78), latch_sn=(2.65, -1.65), b01_obj=b01_obj
    )
    obj_e = _build_stainless_gate_leaf(
        "NG_A02_E_Gate_East", rf, mf, parent_col, hinge_sn=(3.45, 8.75), latch_sn=(-1.20, 11.35), b01_obj=b01_obj
    )
    return [obj_w, obj_e]


# ---------------------------------------------------------------------------
# 7. NG_A03: North outer street tile-pillar & wrought-iron fence
# ---------------------------------------------------------------------------

def build_ng_a03(
    rf: RoadFrame, mf: MaterialFactory, parent_col: bpy.types.Collection
) -> List[bpy.types.Object]:
    """Build NG_A03 outer street north wall (s=-18.5, n=-22..+26) with -1.5 m deep footing."""
    mat_tile = mf.get_textured(
        "M_NG_Beige_Tile_Pillar",
        "tex_beige_tile_pillar",
        hex_to_linear_rgba("#D2CEC3"),
        metallic=0.0,
        roughness=0.62,
        bump_strength=0.18,
        fallback_style="beige_tile",
    )
    mat_iron = mf.get_textured(
        "M_NG_Dark_Iron_Fence",
        "tex_dark_iron_fence",
        hex_to_linear_rgba("#382820"),
        metallic=0.68,
        roughness=0.54,
        bump_strength=0.08,
        fallback_style="noise",
    )
    mat_cap = mf.get_simple("M_NG_Pillar_Cap_Cement", "#B6B2A8", roughness=0.82, bump_str=0.12)

    s_wall = -18.5
    n_start, n_end = -22.0, 26.0
    total_len = n_end - n_start  # 48.0 m = 15 bays x 3.2 m
    bay_len = 3.2
    n_bays = int(round(total_len / bay_len))
    z_ground = rf.plaza_z(s_wall)
    footing_depth = 1.50
    dwarf_h = 0.65
    pillar_h = 2.25

    xform = rf.frame_matrix(s_wall, n_start, z=z_ground, yaw_deg=0.0, use_straight=True)
    bm = bmesh.new()

    # 1. Continuous tiled dwarf wall base (height 0.65 m + buried footing -1.50 m)
    wall_total_h = dwarf_h + footing_depth
    add_box(
        bm,
        Vector((total_len * 0.5, 0.0, (dwarf_h - footing_depth) * 0.5)),
        (total_len + 0.42, 0.26, wall_total_h),
        mat_idx=0,
        uv_tile_m=0.65,
    )
    # Projecting concrete sill coping along top of dwarf wall
    add_box(bm, Vector((total_len * 0.5, 0.0, dwarf_h + 0.028)), (total_len + 0.46, 0.32, 0.056), mat_idx=2, uv_tile_m=1.2)

    # 2. Square white-tile pillars every 3.2 m (16 pillars) with stepped concrete caps
    for k in range(n_bays + 1):
        xp = k * bay_len
        p_total_h = pillar_h + footing_depth
        add_box(
            bm,
            Vector((xp, 0.0, (pillar_h - footing_depth) * 0.5)),
            (0.42, 0.42, p_total_h),
            mat_idx=0,
            uv_tile_m=0.60,
        )
        # 2-tier overhanging stepped concrete pillar cap
        add_box(bm, Vector((xp, 0.0, pillar_h + 0.035)), (0.50, 0.50, 0.070), mat_idx=2, uv_tile_m=0.8)
        add_box(bm, Vector((xp, 0.0, pillar_h + 0.095)), (0.42, 0.42, 0.050), mat_idx=2, uv_tile_m=0.8)

    # 3. Dark-brown wrought-iron picket bays between pillars (15 bays)
    for k in range(n_bays):
        x_mid = (k + 0.5) * bay_len
        bay_clear = bay_len - 0.42
        # Horizontal rails (bottom, upper-frieze bottom, top)
        for rz in (dwarf_h + 0.14, 1.92, 2.08):
            add_box(bm, Vector((x_mid, 0.0, rz)), (bay_clear + 0.04, 0.022, 0.030), mat_idx=1, uv_tile_m=1.0)
        # 16 vertical iron pickets + decorative spearhead finials per bay
        n_bars = 16
        for j in range(n_bars):
            xb = k * bay_len + 0.21 + (j + 0.5) * (bay_clear / n_bars)
            add_box(bm, Vector((xb, 0.0, (dwarf_h + 0.06 + 2.08) * 0.5)), (0.018, 0.018, 2.08 - (dwarf_h + 0.06)), mat_idx=1, uv_tile_m=1.0)
            # Spearhead finial tip
            add_cylinder(
                bm, Vector((xb, 0.0, 2.09)), Vector((xb, 0.0, 2.21)),
                0.017, 0.002, segments=4, mat_idx=1, smooth=False
            )

    bmesh.ops.transform(bm, matrix=xform, verts=bm.verts)
    obj = finalize_mesh("NG_A03_North_Tile_Iron_Fence", bm, parent_col, [mat_tile, mat_iron, mat_cap], visible_shadow=True)
    return [obj]


# ---------------------------------------------------------------------------
# 8. NG_C01: Gray-tile masonry plinth with cement coping
# ---------------------------------------------------------------------------

def build_ng_c01(
    rf: RoadFrame, mf: MaterialFactory, parent_col: bpy.types.Collection
) -> Tuple[List[bpy.types.Object], float]:
    """Build NG_C01 tile-clad plinth at (19.2, +4.05) and return (objects, z_plinth_top)."""
    mat_tile = mf.get_textured(
        "M_NG_Small_Gray_Grid_Tile",
        "tex_small_gray_grid_tile",
        hex_to_linear_rgba("#8E8B84"),
        metallic=0.0,
        roughness=0.66,
        bump_strength=0.18,
        fallback_style="small_grid_tile",
    )
    mat_cap = mf.get_simple("M_NG_Plinth_Cement_Cap", "#9B9890", roughness=0.84, bump_str=0.14)

    s_c, n_c = 19.18, 4.05
    z_base = rf.plaza_z(19.2)
    plinth_h = 0.36
    z_plinth_top = z_base + plinth_h

    # Footprint covers NG_C02 (18.32..20.68), NG_C03 (17.90,4.50), NG_C04 (17.80,4.70) cleanly
    # Local X = East (n width 2.24 m), Local Y = North (-s length 3.08 m)
    w_n, l_s = 2.24, 3.08
    bury = 0.12
    cap_h = 0.055
    body_h = plinth_h - cap_h + bury

    xform = rf.frame_matrix(s_c, n_c, z=z_base, yaw_deg=0.0)
    bm = bmesh.new()
    # Tiled masonry lower body (tex_small_gray_grid_tile has 10x10 tiles -> 1.0 m = 10 cm tiles!)
    add_box(
        bm,
        Vector((0.0, 0.0, (plinth_h - cap_h - bury) * 0.5)),
        (w_n, l_s, body_h),
        mat_idx=0,
        uv_tile_m=1.00,
    )
    # Recessed mortar reveal line directly under cement cap
    add_box(bm, Vector((0.0, 0.0, plinth_h - cap_h - 0.008)), (w_n - 0.02, l_s - 0.02, 0.016), mat_idx=1, uv_tile_m=1.0)
    # Plain troweled cement cap slab with subtle 1.5 cm lip overhang & chamfer
    add_box(
        bm,
        Vector((0.0, 0.0, plinth_h - cap_h * 0.5)),
        (w_n + 0.03, l_s + 0.03, cap_h),
        mat_idx=1,
        uv_tile_m=1.2,
        bevel_width=0.008,
    )

    bmesh.ops.transform(bm, matrix=xform, verts=bm.verts)
    obj = finalize_mesh("NG_C01_Booth_Tile_Plinth", bm, parent_col, [mat_tile, mat_cap], visible_shadow=True)
    return [obj], z_plinth_top


# ---------------------------------------------------------------------------
# 9. NG_C02: HERO Racetrack-plan brushed stainless steel guard booth + interior
# ---------------------------------------------------------------------------

def _racetrack_ring_pts(
    half_w: float,
    half_l: float,
    r_corner: float,
    n_arc: int = 8,
) -> List[Tuple[float, float]]:
    """Return CCW 2D points (x=East, y=North) of an elongated N-S rounded-corner racetrack plan.

    With half_w=0.875 (W=1.75 m), half_l=1.19 (L=2.38 m), r_corner=0.62 m:
    East & West straight walls are 1.14 m long (clearly non-cylindrical!) while North & South
    noses sweep smoothly around generous r=0.62 m rounded corners.
    """
    rc = max(0.05, min(r_corner, half_w - 0.02, half_l - 0.02))
    dx = half_w - rc
    dy = half_l - rc
    corners = [
        (+dx, +dy, 0.0, 0.5 * math.pi),
        (-dx, +dy, 0.5 * math.pi, math.pi),
        (-dx, -dy, math.pi, 1.5 * math.pi),
        (+dx, -dy, 1.5 * math.pi, 2.0 * math.pi),
    ]
    pts: List[Tuple[float, float]] = []
    for cx, cy, a0, a1 in corners:
        for k in range(n_arc + 1):
            ang = a0 + (a1 - a0) * (k / n_arc)
            pts.append((cx + rc * math.cos(ang), cy + rc * math.sin(ang)))
    return pts


def _racetrack_end_arc_pts(
    half_w: float,
    half_l: float,
    r_corner: float,
    sign_y: float,
    n_arc: int = 8,
) -> List[Tuple[float, float]]:
    """Return CCW 2D points along North (sign_y=+1) or South (sign_y=-1) rounded glazing nose."""
    rc = max(0.05, min(r_corner, half_w - 0.02, half_l - 0.02))
    dx = half_w - rc
    dy = half_l - rc
    pts: List[Tuple[float, float]] = []
    if sign_y > 0.0:
        for k in range(n_arc + 1):
            ang = 0.5 * math.pi * (k / n_arc)
            pts.append((dx + rc * math.cos(ang), dy + rc * math.sin(ang)))
        for k in range(n_arc + 1):
            ang = 0.5 * math.pi + 0.5 * math.pi * (k / n_arc)
            pts.append((-dx + rc * math.cos(ang), dy + rc * math.sin(ang)))
    else:
        for k in range(n_arc + 1):
            ang = math.pi + 0.5 * math.pi * (k / n_arc)
            pts.append((-dx + rc * math.cos(ang), -dy + rc * math.sin(ang)))
        for k in range(n_arc + 1):
            ang = 1.5 * math.pi + 0.5 * math.pi * (k / n_arc)
            pts.append((dx + rc * math.cos(ang), -dy + rc * math.sin(ang)))
    return pts


def _add_racetrack_band(
    bm: bmesh.types.BMesh,
    hw_bot: float,
    hl_bot: float,
    rc_bot: float,
    hw_top: float,
    hl_top: float,
    rc_top: float,
    z_bot: float,
    z_top: float,
    mat_idx: int,
    n_arc: int = 8,
    cap_top: bool = False,
    cap_bot: bool = False,
    uv_tile_m: float = 1.2,
    smooth: bool = True,
) -> None:
    """Create a solid or open vertical/tapered rounded-corner racetrack band."""
    uv = ensure_uv_layer(bm)
    p_bot = _racetrack_ring_pts(hw_bot, hl_bot, rc_bot, n_arc)
    p_top = _racetrack_ring_pts(hw_top, hl_top, rc_top, n_arc)
    vb = [bm.verts.new((x, y, z_bot)) for x, y in p_bot]
    vt = [bm.verts.new((x, y, z_top)) for x, y in p_top]
    m = len(vb)
    acc = 0.0
    for i in range(m):
        inext = (i + 1) % m
        seg = math.hypot(p_bot[inext][0] - p_bot[i][0], p_bot[inext][1] - p_bot[i][1])
        if seg < 1e-6:
            continue
        f = bm.faces.new((vb[i], vb[inext], vt[inext], vt[i]))
        f.material_index = mat_idx
        f.smooth = smooth
        u0, u1 = acc / uv_tile_m, (acc + seg) / uv_tile_m
        v0, v1 = z_bot / uv_tile_m, z_top / uv_tile_m
        for loop, uv_co in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
            loop[uv].uv = uv_co
        acc += seg
    if cap_top:
        ft = bm.faces.new(vt)
        ft.material_index = mat_idx
        ft.smooth = False
        apply_box_metric_uv([ft], uv, tile_m=uv_tile_m)
    if cap_bot:
        fb = bm.faces.new(list(reversed(vb)))
        fb.material_index = mat_idx
        fb.smooth = False
        apply_box_metric_uv([fb], uv, tile_m=uv_tile_m)


def _add_racetrack_shell_wall(
    bm: bmesh.types.BMesh,
    hw_out: float,
    hl_out: float,
    rc_out: float,
    wall_t: float,
    z_bot: float,
    z_top: float,
    mat_out: int,
    mat_in: int,
    n_arc: int = 8,
    uv_tile_m: float = 1.2,
) -> None:
    """Create a thick hollow racetrack wall (outer face, inner face, top & bottom rims)."""
    uv = ensure_uv_layer(bm)
    po = _racetrack_ring_pts(hw_out, hl_out, rc_out, n_arc)
    pi = _racetrack_ring_pts(hw_out - wall_t, hl_out - wall_t, rc_out - wall_t, n_arc)
    vob = [bm.verts.new((x, y, z_bot)) for x, y in po]
    vot = [bm.verts.new((x, y, z_top)) for x, y in po]
    vib = [bm.verts.new((x, y, z_bot)) for x, y in pi]
    vit = [bm.verts.new((x, y, z_top)) for x, y in pi]
    m = len(vob)
    acc = 0.0
    for i in range(m):
        inext = (i + 1) % m
        seg = math.hypot(po[inext][0] - po[i][0], po[inext][1] - po[i][1])
        if seg < 1e-6:
            continue
        fo = bm.faces.new((vob[i], vob[inext], vot[inext], vot[i]))
        fo.material_index = mat_out
        fo.smooth = True
        u0, u1 = acc / uv_tile_m, (acc + seg) / uv_tile_m
        for loop, uv_co in zip(fo.loops, ((u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0))):
            loop[uv].uv = uv_co
        fi = bm.faces.new((vib[inext], vib[i], vit[i], vit[inext]))
        fi.material_index = mat_in
        fi.smooth = True
        for loop, uv_co in zip(fi.loops, ((u1, 0.0), (u0, 0.0), (u0, 1.0), (u1, 1.0))):
            loop[uv].uv = uv_co
        ft = bm.faces.new((vot[i], vot[inext], vit[inext], vit[i]))
        ft.material_index = mat_out
        ft.smooth = False
        fb = bm.faces.new((vob[inext], vob[i], vib[i], vib[inext]))
        fb.material_index = mat_out
        fb.smooth = False
        acc += seg


def build_ng_c02(
    rf: RoadFrame, mf: MaterialFactory, parent_col: bpy.types.Collection, z_plinth_top: float
) -> List[bpy.types.Object]:
    """Build HERO NG_C02 elongated racetrack-plan stainless guard booth (W=1.75 m, L=2.38 m,
    H=3.32 m above plinth, +0.365 m taller to match n2s_t006 top), bold side vertical louvers,
    North-only blue 'I' emblem, dark reflective glass & visible interior.
    """
    mat_ss = mf.get_textured(
        "M_NG_Brushed_Stainless",
        "tex_brushed_stainless",
        hex_to_linear_rgba("#C2C7CB"),
        metallic=0.90,
        roughness=0.25,
        anisotropic=0.58,
        bump_strength=0.05,
        fallback_style="noise",
    )
    mat_glass = mf.get_booth_glass()
    mat_louver = mf.get_textured(
        "M_NG_Booth_Top_Louver",
        "tex_booth_top_louver",
        hex_to_linear_rgba("#9FA5AA"),
        metallic=0.78,
        roughness=0.38,
        bump_strength=0.18,
        fallback_style="louver",
    )
    mat_alum = mf.get_simple("M_NG_Booth_Window_Alum", "#AEB4B8", metallic=0.82, roughness=0.32, bump_str=0.04)
    mat_blue_i = mf.get_simple("M_NG_Booth_Blue_I_Emblem", "#3686BF", metallic=0.14, roughness=0.36, coat=0.25, bump_str=0.02)
    mat_int_wall = mf.get_simple("M_NG_Booth_Interior_Wall", "#787C80", roughness=0.78, bump_str=0.05)
    mat_dark_trim = mf.get_simple("M_NG_Booth_Rubber_Seal", "#1F2225", roughness=0.78, bump_str=0.05)

    # Centered cleanly on NG_C01 plinth (s ∈ [17.64, 20.72], n ∈ [2.93, 5.17])
    xform = rf.frame_matrix(19.46, 4.05, z=z_plinth_top, yaw_deg=0.0)

    # Elongated rounded-corner racetrack plan: W = 1.75 m (hw=0.875), L = 2.38 m (hl=1.19), r_c = 0.62 m
    # Straight East/West walls = 2 * (1.19 - 0.62) = 1.14 m (unmistakably racetrack, not a pure cylinder!)
    HW = 0.875
    HL = 1.190
    RC = 0.620
    HS_SIDE = HL - RC  # 0.570 m half-length of straight E/W walls (total 1.14 m)
    bm = bmesh.new()

    # 1. Base rubber gasket & stepped stainless kick plinth (dz = 0.00..0.10 m)
    _add_racetrack_band(bm, HW + 0.032, HL + 0.032, RC + 0.032, HW + 0.032, HL + 0.032, RC + 0.032, -0.005, 0.025, mat_idx=6, cap_top=True, cap_bot=True)
    _add_racetrack_band(bm, HW + 0.026, HL + 0.026, RC + 0.026, HW + 0.022, HL + 0.022, RC + 0.022, 0.025, 0.105, mat_idx=0, cap_top=True, cap_bot=False)

    # 2. Lower brushed stainless skirt wall (hollow shell, dz = 0.10..1.08 m)
    _add_racetrack_shell_wall(bm, HW, HL, RC, 0.065, 0.10, 1.08, mat_out=0, mat_in=5, n_arc=10)

    # Mid-waist decorative horizontal trim ring / window sill (dz = 1.06..1.14 m)
    _add_racetrack_band(bm, HW + 0.028, HL + 0.028, RC + 0.028, HW + 0.022, HL + 0.022, RC + 0.022, 1.06, 1.14, mat_idx=0, cap_top=True, cap_bot=True)

    # 3. Upper curved + straight glazing band (dz = 1.14..2.30 m, 1.16 m tall glass!)
    z_g0, z_g1 = 1.145, 2.285
    uv = ensure_uv_layer(bm)
    for sign_y in (+1.0, -1.0):
        po = _racetrack_end_arc_pts(HW - 0.014, HL - 0.014, RC - 0.014, sign_y, n_arc=10)
        pi = _racetrack_end_arc_pts(HW - 0.024, HL - 0.024, RC - 0.024, sign_y, n_arc=10)
        n_g = len(po) - 1
        for k in range(n_g):
            p0o = Vector((po[k][0], po[k][1], z_g0))
            p1o = Vector((po[k + 1][0], po[k + 1][1], z_g0))
            p1ot = Vector((p1o.x, p1o.y, z_g1))
            p0ot = Vector((p0o.x, p0o.y, z_g1))
            p0i = Vector((pi[k][0], pi[k][1], z_g0))
            p1i = Vector((pi[k + 1][0], pi[k + 1][1], z_g0))
            p1it = Vector((p1i.x, p1i.y, z_g1))
            p0it = Vector((p0i.x, p0i.y, z_g1))
            if (p1o - p0o).length < 1e-5:
                continue
            vo = [bm.verts.new(p) for p in (p0o, p1o, p1ot, p0ot)]
            vi = [bm.verts.new(p) for p in (p1i, p0i, p0it, p1it)]
            fo = bm.faces.new(vo)
            fo.material_index = 1
            fo.smooth = True
            fi = bm.faces.new(vi)
            fi.material_index = 1
            fi.smooth = True
            for f in (fo, fi):
                for loop, uv_co in zip(f.loops, ((k / n_g, 0.0), ((k + 1) / n_g, 0.0), ((k + 1) / n_g, 1.0), (k / n_g, 1.0))):
                    loop[uv].uv = uv_co

        # Intermediate curved-bay stainless mullions splitting each rounded nose into 3 bays
        dx_m = HW - RC
        dy_m = HL - RC
        rm_r = RC - 0.012
        for deg in (48.0, 132.0):
            ang = math.radians(deg if sign_y > 0.0 else 180.0 + deg)
            cx_m = dx_m if math.cos(ang) >= 0.0 else -dx_m
            cy_m = sign_y * dy_m
            mx = cx_m + rm_r * math.cos(ang)
            my = cy_m + rm_r * math.sin(ang)
            rm = Matrix.Rotation(ang, 4, "Z")
            add_box(bm, Vector((mx, my, (z_g0 + z_g1) * 0.5)), (0.048, 0.046, z_g1 - z_g0 + 0.05), mat_idx=0, rot_mat=rm)
            add_box(bm, Vector((mx, my, 0.58)), (0.016, 0.014, 0.96), mat_idx=6, rot_mat=rm)

    # 4 Main structural stainless corner columns at junctions (+/-HW, +/-HS_SIDE)
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            add_box(
                bm,
                Vector((sx * (HW - 0.012), sy * HS_SIDE, (z_g0 + z_g1) * 0.5)),
                (0.072, 0.072, z_g1 - z_g0 + 0.08),
                mat_idx=0,
                uv_tile_m=0.8,
            )

    # East & West long straight-side sliding aluminum windows (1.14 m wide bays!)
    for sx in (-1.0, 1.0):
        wx = sx * (HW - 0.020)
        add_box(bm, Vector((wx, 0.0, z_g0 + 0.018)), (0.056, HS_SIDE * 2.0, 0.036), mat_idx=3)
        add_box(bm, Vector((wx, 0.0, z_g1 - 0.018)), (0.056, HS_SIDE * 2.0, 0.036), mat_idx=3)
        for py_c, px_off in ((+HS_SIDE * 0.48, 0.008 * sx), (-HS_SIDE * 0.48, -0.008 * sx)):
            pw = HS_SIDE + 0.035
            ph = z_g1 - z_g0 - 0.055
            pz_c = (z_g0 + z_g1) * 0.5
            add_box(bm, Vector((wx + px_off, py_c, pz_c)), (0.008, pw - 0.04, ph - 0.04), mat_idx=1)
            add_box(bm, Vector((wx + px_off, py_c - pw * 0.5 + 0.016, pz_c)), (0.024, 0.032, ph), mat_idx=3)
            add_box(bm, Vector((wx + px_off, py_c + pw * 0.5 - 0.016, pz_c)), (0.024, 0.032, ph), mat_idx=3)
            add_box(bm, Vector((wx + px_off, py_c, pz_c + ph * 0.5 - 0.016)), (0.024, pw, 0.032), mat_idx=3)
            add_box(bm, Vector((wx + px_off, py_c, pz_c - ph * 0.5 + 0.016)), (0.024, pw, 0.032), mat_idx=3)

    # Upper window header lintel ring (dz = 2.28..2.36 m)
    _add_racetrack_band(bm, HW + 0.018, HL + 0.018, RC + 0.018, HW + 0.018, HL + 0.018, RC + 0.018, 2.28, 2.36, mat_idx=0, cap_top=True, cap_bot=True)

    # 4. Widened double-tier racetrack overhanging cornice / eave (dz = 2.36..2.60 m)
    _add_racetrack_band(bm, HW + 0.165, HL + 0.165, RC + 0.145, HW + 0.180, HL + 0.180, RC + 0.160, 2.36, 2.49, mat_idx=0, cap_top=True, cap_bot=True, n_arc=10)
    _add_racetrack_band(bm, HW + 0.215, HL + 0.215, RC + 0.195, HW + 0.225, HL + 0.225, RC + 0.205, 2.49, 2.60, mat_idx=0, cap_top=True, cap_bot=True, n_arc=10)
    _add_racetrack_band(bm, HW + 0.176, HL + 0.176, RC + 0.156, HW + 0.176, HL + 0.176, RC + 0.156, 2.476, 2.494, mat_idx=6, n_arc=10)

    # 5. Tall racetrack stainless decorative crown cap (dz = 2.60..3.32 m; +0.365 m taller aligning n2s_t006 top!)
    HW_cap = 0.815
    HL_cap = 1.135
    RC_cap = 0.575
    _add_racetrack_band(bm, HW_cap, HL_cap, RC_cap, HW_cap, HL_cap, RC_cap, 2.60, 3.26, mat_idx=0, cap_top=True, cap_bot=False, n_arc=10)
    # Top flared lip rim (dz = 3.25..3.32 m)
    _add_racetrack_band(bm, HW_cap + 0.040, HL_cap + 0.040, RC_cap + 0.036, HW_cap + 0.048, HL_cap + 0.048, RC_cap + 0.044, 3.25, 3.32, mat_idx=0, cap_top=True, cap_bot=True, n_arc=10)

    # Bold East & West vertical louver vent panels spanning straight crown sides (1.02 m wide x 0.52 m tall, 19 deep 3D blades!)
    louver_len = 1.02
    louver_h = 0.52
    louver_zc = 2.93
    for sx in (-1.0, 1.0):
        lx = sx * (HW_cap + 0.008)
        # Recessed louver backing mapped to louver slats region u=[0.05, 0.38] of tex_booth_top_louver
        panel_faces = add_box(bm, Vector((lx, 0.0, louver_zc)), (0.022, louver_len, louver_h), mat_idx=2, uv_tile_m=0.45)
        for pf in panel_faces:
            for loop in pf.loops:
                p = loop.vert.co
                u_l = 0.05 + ((p.y + louver_len * 0.5) / louver_len) * 0.33
                v_l = 0.14 + ((p.z - (louver_zc - louver_h * 0.5)) / louver_h) * 0.72
                loop[uv].uv = (u_l, v_l)
        # Deep outer stainless trim frame around louver bay
        add_box(bm, Vector((lx + sx * 0.016, 0.0, louver_zc + louver_h * 0.5 + 0.012)), (0.038, louver_len + 0.04, 0.028), mat_idx=0)
        add_box(bm, Vector((lx + sx * 0.016, 0.0, louver_zc - louver_h * 0.5 - 0.012)), (0.038, louver_len + 0.04, 0.028), mat_idx=0)
        add_box(bm, Vector((lx + sx * 0.016, -(louver_len * 0.5 + 0.012), louver_zc)), (0.038, 0.028, louver_h + 0.05), mat_idx=0)
        add_box(bm, Vector((lx + sx * 0.016, +(louver_len * 0.5 + 0.012), louver_zc)), (0.038, 0.028, louver_h + 0.05), mat_idx=0)
        # 19 deep angled 3D vertical stainless louver blades for strong sculptural relief in n2s_t006!
        n_slats = 19
        for k in range(n_slats):
            ly = -louver_len * 0.46 + k * (louver_len * 0.92 / (n_slats - 1))
            rm_slat = Matrix.Rotation(math.radians(32.0 * sx), 4, "Z")
            add_box(bm, Vector((lx + sx * 0.018, ly, louver_zc)), (0.036, 0.010, louver_h - 0.02), mat_idx=0, rot_mat=rm_slat, uv_tile_m=0.4)

    # Iconic pale-blue vertical "I" emblem ONLY on NORTH (+Y) front face (removed erroneous South "I"!)
    iy = HL_cap + 0.012
    # Crisp brushed-stainless recessed bezel border around the North "I" emblem
    add_box(bm, Vector((0.0, iy - 0.005, 2.93)), (0.31, 0.012, 0.54), mat_idx=0, uv_tile_m=0.5)
    add_box(bm, Vector((0.0, iy + 0.002, 3.195)), (0.33, 0.020, 0.022), mat_idx=0)
    add_box(bm, Vector((0.0, iy + 0.002, 2.665)), (0.33, 0.020, 0.022), mat_idx=0)
    add_box(bm, Vector((-0.155, iy + 0.002, 2.93)), (0.022, 0.020, 0.55), mat_idx=0)
    add_box(bm, Vector((+0.155, iy + 0.002, 2.93)), (0.022, 0.020, 0.55), mat_idx=0)
    # Vertical stem + top/bottom serifs of blue "I"
    add_box(bm, Vector((0.0, iy + 0.006, 2.93)), (0.095, 0.018, 0.46), mat_idx=4, uv_tile_m=0.5)
    add_box(bm, Vector((0.0, iy + 0.006, 3.14)), (0.23, 0.018, 0.050), mat_idx=4, uv_tile_m=0.5)
    add_box(bm, Vector((0.0, iy + 0.006, 2.72)), (0.23, 0.018, 0.050), mat_idx=4, uv_tile_m=0.5)

    # Exterior AC conduit pipe neatly tucked down the west-south side
    add_cylinder(
        bm, Vector((-(HW + 0.03), -HS_SIDE - 0.12, 0.05)), Vector((-(HW + 0.03), -HS_SIDE - 0.12, 2.15)),
        0.016, 0.016, segments=8, mat_idx=3, smooth=True
    )

    bmesh.ops.transform(bm, matrix=xform, verts=bm.verts)
    obj_shell = finalize_mesh(
        "NG_C02_Guard_Booth_Shell",
        bm,
        parent_col,
        [mat_ss, mat_glass, mat_louver, mat_alum, mat_blue_i, mat_int_wall, mat_dark_trim],
        visible_shadow=True,
    )

    # --- Rich Interior Detail Mesh (dimly visible through dark reflective Fresnel glass!) ---
    mat_floor = mf.get_simple("M_NG_Booth_Floor_Dark", "#25272A", roughness=0.78, bump_str=0.06)
    mat_wood = mf.get_simple("M_NG_Booth_Desk_Wood", "#6B492E", roughness=0.48, coat=0.15, bump_str=0.06)
    mat_chair = mf.get_simple("M_NG_Booth_Chair_Dark", "#202327", roughness=0.75, bump_str=0.06)
    mat_chrome = mf.get_simple("M_NG_Booth_Chrome", "#CFD4D8", metallic=0.92, roughness=0.20, bump_str=0.02)
    mat_screen = mf.get_simple("M_NG_Booth_Monitor", "#12161C", roughness=0.22, coat=0.50, bump_str=0.01)
    mat_ac = mf.get_simple("M_NG_Booth_AC_White", "#D6D8D6", roughness=0.38, coat=0.15, bump_str=0.03)
    mat_ceil = mf.get_simple("M_NG_Booth_Ceiling_White", "#B8BAB6", roughness=0.84, bump_str=0.04)

    bm_in = bmesh.new()

    # Dark anti-slip floor & interior ceiling slab
    _add_racetrack_band(bm_in, HW - 0.068, HL - 0.068, RC - 0.068, HW - 0.068, HL - 0.068, RC - 0.068, 0.01, 0.06, mat_idx=0, cap_top=True, cap_bot=True, n_arc=8)
    _add_racetrack_band(bm_in, HW - 0.068, HL - 0.068, RC - 0.068, HW - 0.068, HL - 0.068, RC - 0.068, 2.28, 2.34, mat_idx=6, cap_top=True, cap_bot=True, n_arc=8)

    # Duty desk counter hugging inside north nose (dz = 0.78 m)
    desk_r_out = HW - 0.08
    desk_r_in = HW - 0.54
    n_d = 12
    uv_in = ensure_uv_layer(bm_in)
    for k in range(n_d):
        a0 = math.radians(15.0 + 150.0 * (k / n_d))
        a1 = math.radians(15.0 + 150.0 * ((k + 1) / n_d))
        pts_bot = [
            Vector((desk_r_out * math.cos(a0), 0.30 + desk_r_out * math.sin(a0), 0.76)),
            Vector((desk_r_out * math.cos(a1), 0.30 + desk_r_out * math.sin(a1), 0.76)),
            Vector((desk_r_in * math.cos(a1), 0.30 + desk_r_in * math.sin(a1), 0.76)),
            Vector((desk_r_in * math.cos(a0), 0.30 + desk_r_in * math.sin(a0), 0.76)),
        ]
        pts_top = [Vector((p.x, p.y, 0.805)) for p in pts_bot]
        vb = [bm_in.verts.new(p) for p in pts_bot]
        vt = [bm_in.verts.new(p) for p in pts_top]
        ft = bm_in.faces.new(vt)
        fb = bm_in.faces.new(list(reversed(vb)))
        sides = [
            bm_in.faces.new((vb[j], vb[(j + 1) % 4], vt[(j + 1) % 4], vt[j])) for j in range(4)
        ]
        for f in [ft, fb] + sides:
            f.material_index = 1
            f.smooth = False
        apply_box_metric_uv([ft, fb] + sides, uv_in, tile_m=0.8)

    # Under-desk wood drawer pedestal on east side
    add_box(bm_in, Vector((0.46, 0.42, 0.41)), (0.36, 0.40, 0.70), mat_idx=1, uv_tile_m=0.8)

    # Desktop LCD monitor silhouette + stand + keyboard on curved desk
    add_box(bm_in, Vector((-0.05, 0.76, 0.82)), (0.20, 0.14, 0.018), mat_idx=4)
    add_box(bm_in, Vector((-0.05, 0.78, 0.94)), (0.045, 0.030, 0.22), mat_idx=4)
    rm_mon = Matrix.Rotation(math.radians(-12.0), 4, "Z")
    add_box(bm_in, Vector((-0.05, 0.74, 1.15)), (0.52, 0.032, 0.34), mat_idx=4, rot_mat=rm_mon)
    add_box(bm_in, Vector((-0.05, 0.56, 0.818)), (0.38, 0.13, 0.016), mat_idx=2, rot_mat=rm_mon)

    # Ergonomic office swivel chair
    cx, cy = 0.0, 0.05
    add_cylinder(bm_in, Vector((cx, cy, 0.12)), Vector((cx, cy, 0.46)), 0.028, 0.025, segments=10, mat_idx=3)
    for leg_i in range(5):
        la = 2.0 * math.pi * leg_i / 5.0
        p_end = Vector((cx + 0.27 * math.cos(la), cy + 0.27 * math.sin(la), 0.10))
        add_cylinder(bm_in, Vector((cx, cy, 0.13)), p_end, 0.016, 0.014, segments=8, mat_idx=2)
        add_cylinder(bm_in, p_end - Vector((0, 0, 0.04)), p_end, 0.022, 0.022, segments=8, mat_idx=2)
    add_box(bm_in, Vector((cx, cy, 0.49)), (0.46, 0.44, 0.075), mat_idx=2, bevel_width=0.015)
    rm_back = Matrix.Rotation(math.radians(-10.0), 4, "X")
    add_box(bm_in, Vector((cx, cy - 0.21, 0.80)), (0.44, 0.065, 0.52), mat_idx=2, rot_mat=rm_back, bevel_width=0.015)
    for sx in (-0.23, 0.23):
        add_box(bm_in, Vector((cx + sx, cy - 0.02, 0.64)), (0.045, 0.28, 0.032), mat_idx=2)
        add_box(bm_in, Vector((cx + sx, cy - 0.08, 0.56)), (0.030, 0.035, 0.14), mat_idx=2)

    # Wall-mounted split indoor AC unit high on south-west interior wall (dz = 2.02 m)
    rm_ac = Matrix.Rotation(math.radians(35.0), 4, "Z")
    add_box(bm_in, Vector((-0.44, -0.58, 2.02)), (0.74, 0.20, 0.26), mat_idx=5, rot_mat=rm_ac, bevel_width=0.015)
    add_box(bm_in, Vector((-0.38, -0.51, 1.92)), (0.62, 0.04, 0.045), mat_idx=4, rot_mat=rm_ac)

    bmesh.ops.transform(bm_in, matrix=xform, verts=bm_in.verts)
    obj_in = finalize_mesh(
        "NG_C02_Guard_Booth_Interior",
        bm_in,
        parent_col,
        [mat_floor, mat_wood, mat_chair, mat_chrome, mat_screen, mat_ac, mat_ceil],
        visible_shadow=True,
    )
    return [obj_shell, obj_in]


# ---------------------------------------------------------------------------
# 10. NG_C03: CCTV pole, white waterproof electrical cabinet, bullet & dome cams
# ---------------------------------------------------------------------------

def build_ng_c03(
    rf: RoadFrame, mf: MaterialFactory, parent_col: bpy.types.Collection, z_plinth_top: float
) -> List[bpy.types.Object]:
    """Build NG_C03 phi-90mm CCTV pole at NE corner outside brick plinth (clear of booth window!)
    with white electrical box raised to eave height (dz=2.28 m above plinth / 2.64 m above plaza).
    """
    mat_galv = mf.get_textured(
        "M_NG_Galvanized_Steel",
        "tex_galvanized_steel",
        hex_to_linear_rgba("#A2A8AC"),
        metallic=0.78,
        roughness=0.36,
        bump_strength=0.06,
        fallback_style="noise",
    )
    mat_box = mf.get_textured(
        "M_NG_White_Elec_Box",
        "tex_white_elec_box",
        hex_to_linear_rgba("#DFE3E4"),
        metallic=0.10,
        roughness=0.40,
        coat=0.15,
        bump_strength=0.04,
        fallback_style="noise",
    )
    mat_lens = mf.get_simple("M_NG_CCTV_Dark_Glass", "#121518", metallic=0.15, roughness=0.08, coat=0.70, bump_str=0.01)
    mat_warn = mf.get_simple("M_NG_Elec_Warn_Yellow", "#E2C326", roughness=0.42, bump_str=0.02)

    # Positioned cleanly outside NE corner of NG_C01 plinth (s=17.44, n=5.15), grounded directly on plaza:
    # 0.08 m clear N of NG_C01, >0.30 m clear of NG_C04 cabinet & boom, >0.85 m clear of NG_C02 booth!
    s_pole, n_pole = 17.44, 5.15
    z_ground = rf.plaza_z(s_pole)
    plinth_h_here = z_plinth_top - z_ground
    xform = rf.frame_matrix(s_pole, n_pole, z=z_ground, yaw_deg=0.0)
    bm = bmesh.new()

    # 1. Compact square steel base flange plate + 4 gussets + 4 hex anchor bolts (s ∈ [17.34, 17.54])
    add_box(bm, Vector((0.0, 0.0, 0.010)), (0.20, 0.20, 0.020), mat_idx=0)
    for sx in (-0.072, 0.072):
        for sy in (-0.072, 0.072):
            add_cylinder(bm, Vector((sx, sy, 0.018)), Vector((sx, sy, 0.040)), 0.010, 0.010, segments=6, mat_idx=0, smooth=False)
    for ang in (0.0, 90.0, 180.0, 270.0):
        rm = Matrix.Rotation(math.radians(ang), 4, "Z")
        add_box(bm, Vector((0.062 * math.cos(math.radians(ang)), 0.062 * math.sin(math.radians(ang)), 0.062)),
                (0.055, 0.010, 0.088), mat_idx=0, rot_mat=rm)

    # 2. Main phi-90mm (R=0.045 m) galvanized steel pole, H = 4.05 m above plaza + lightning spike
    pole_h = plinth_h_here + 3.70
    add_cylinder(bm, Vector((0.0, 0.0, 0.02)), Vector((0.0, 0.0, pole_h)), 0.045, 0.045, segments=20, mat_idx=0, smooth=True)
    add_cylinder(bm, Vector((0.0, 0.0, pole_h - 0.01)), Vector((0.0, 0.0, pole_h + 0.03)), 0.052, 0.048, segments=16, mat_idx=0, smooth=True)
    add_cylinder(bm, Vector((0.0, 0.0, pole_h + 0.02)), Vector((0.0, 0.0, pole_h + 0.36)), 0.006, 0.002, segments=8, mat_idx=0, smooth=True)

    # 3. White waterproof electrical box raised +0.34 m to eave height: dz = 2.62 m above plinth (~2.98 m above plaza)
    # Matches ov_n2s_t006 real photo eave elevation (y≈2-9%) while staying clear of NG_C02 & NG_C04!
    bz = plinth_h_here + 2.62
    add_box(bm, Vector((0.0, 0.165, bz)), (0.34, 0.24, 0.44), mat_idx=1, uv_tile_m=0.5, bevel_width=0.008)
    rm_hood = Matrix.Rotation(math.radians(8.0), 4, "X")
    add_box(bm, Vector((0.0, 0.172, bz + 0.232)), (0.365, 0.275, 0.022), mat_idx=1, rot_mat=rm_hood)
    add_box(bm, Vector((0.0, 0.286, bz)), (0.29, 0.010, 0.39), mat_idx=1, uv_tile_m=0.5)
    add_box(bm, Vector((0.115, 0.296, bz)), (0.022, 0.016, 0.065), mat_idx=0)
    add_box(bm, Vector((0.0, 0.293, bz + 0.06)), (0.065, 0.004, 0.065), mat_idx=3)
    for cz in (bz - 0.15, bz + 0.15):
        add_cylinder(bm, Vector((0.0, 0.0, cz - 0.014)), Vector((0.0, 0.0, cz + 0.014)), 0.052, 0.052, segments=16, mat_idx=0)
        add_box(bm, Vector((0.0, 0.050, cz)), (0.14, 0.04, 0.026), mat_idx=0)
    add_cylinder(bm, Vector((0.032, 0.052, 0.02)), Vector((0.032, 0.052, bz - 0.22)), 0.013, 0.013, segments=8, mat_idx=0)

    # 4. Top horizontal mounting cross-arm at dz = plinth + 3.42 m + diagonal brace
    arm_z = plinth_h_here + 3.42
    add_cylinder(bm, Vector((-0.34, 0.0, arm_z)), Vector((0.34, 0.0, arm_z)), 0.022, 0.022, segments=12, mat_idx=0, smooth=True)
    add_cylinder(bm, Vector((0.0, 0.0, arm_z - 0.26)), Vector((-0.24, 0.0, arm_z)), 0.014, 0.014, segments=8, mat_idx=0)
    add_cylinder(bm, Vector((0.0, 0.0, arm_z - 0.26)), Vector((0.24, 0.0, arm_z)), 0.014, 0.014, segments=8, mat_idx=0)

    # 5. Bullet CCTV Camera on west end of cross-arm pointing NW toward arriving traffic
    cam_pos = Vector((-0.30, 0.08, arm_z + 0.08))
    add_cylinder(bm, Vector((-0.30, 0.0, arm_z)), cam_pos - Vector((0.0, 0.04, 0.04)), 0.014, 0.012, segments=10, mat_idx=1)
    rm_cam = Matrix.Rotation(math.radians(-18.0), 4, "Z") @ Matrix.Rotation(math.radians(-16.0), 4, "X")
    add_box(bm, cam_pos, (0.095, 0.24, 0.088), mat_idx=1, rot_mat=rm_cam, bevel_width=0.010)
    add_box(bm, cam_pos + (rm_cam.to_3x3() @ Vector((0.0, 0.025, 0.048))), (0.108, 0.28, 0.012), mat_idx=1, rot_mat=rm_cam)
    lens_c = cam_pos + (rm_cam.to_3x3() @ Vector((0.0, 0.122, 0.0)))
    lens_f = cam_pos + (rm_cam.to_3x3() @ Vector((0.0, 0.132, 0.0)))
    add_cylinder(bm, lens_c, lens_f, 0.036, 0.036, segments=16, mat_idx=2, smooth=True)

    # 6. Dome / PTZ Camera hanging from east end of cross-arm
    dome_top = Vector((0.30, 0.08, arm_z))
    add_cylinder(bm, Vector((0.30, 0.0, arm_z)), dome_top, 0.016, 0.016, segments=10, mat_idx=1)
    add_cylinder(bm, dome_top, dome_top - Vector((0.0, 0.0, 0.12)), 0.020, 0.026, segments=12, mat_idx=1)
    add_cylinder(bm, dome_top - Vector((0.0, 0.0, 0.12)), dome_top - Vector((0.0, 0.0, 0.21)), 0.082, 0.095, segments=18, mat_idx=1)
    ret_sp = bmesh.ops.create_uvsphere(
        bm,
        u_segments=16,
        v_segments=10,
        radius=0.076,
        matrix=Matrix.Translation(dome_top - Vector((0.0, 0.0, 0.21))),
    )
    sp_vset = set(ret_sp["verts"])
    for f in bm.faces:
        if all(v in sp_vset for v in f.verts):
            f.material_index = 2
            f.smooth = True

    bmesh.ops.transform(bm, matrix=xform, verts=bm.verts)
    obj = finalize_mesh(
        "NG_C03_CCTV_Pole_ElecBox",
        bm,
        parent_col,
        [mat_galv, mat_box, mat_lens, mat_warn],
        visible_shadow=True,
    )
    return [obj]


# ---------------------------------------------------------------------------
# 11. NG_C04: Orange sloped-top barrier cabinet + bolder 12-picket fence boom
# ---------------------------------------------------------------------------

def build_ng_c04(
    rf: RoadFrame, mf: MaterialFactory, parent_col: bpy.types.Collection, z_plinth_top: float
) -> List[bpy.types.Object]:
    """Build NG_C04 orange barrier cabinet at (17.85, +4.72) + bolder/taller fence boom."""
    mat_orange = mf.get_textured(
        "M_NG_Orange_Barrier_Box",
        "tex_orange_barrier_box",
        mf.swatch("orange_vehicle_barrier", "#B16B30"),
        metallic=0.22,
        roughness=0.35,
        coat=0.30,
        bump_strength=0.05,
        fallback_style="noise",
    )
    mat_boom = mf.get_textured(
        "M_NG_Red_White_Boom",
        "tex_red_white_boom",
        hex_to_linear_rgba("#EAECEF"),
        metallic=0.25,
        roughness=0.30,
        coat=0.32,
        bump_strength=0.04,
        fallback_style="red_white_boom",
    )
    mat_white_al = mf.get_simple("M_NG_Barrier_White_Alum", "#ECEEEB", metallic=0.35, roughness=0.34, bump_str=0.03)
    mat_red_ref = mf.get_simple("M_NG_Barrier_Red_Refl", "#C4252C", metallic=0.10, roughness=0.28, coat=0.45, bump_str=0.02)
    mat_dark = mf.get_simple("M_NG_Barrier_Panel_Dark", "#202326", metallic=0.35, roughness=0.45, bump_str=0.04)

    has_boom_tex = "tex_red_white_boom" in mf.loaded_tex_keys
    s_cab, n_cab = 17.85, 4.72
    z_plaza_here = rf.plaza_z(s_cab)
    plinth_drop = z_plinth_top - z_plaza_here  # ~0.36 m height above motor lane pavement

    xform = rf.frame_matrix(s_cab, n_cab, z=z_plinth_top, yaw_deg=0.0)
    bm = bmesh.new()

    # 1. Dark steel base plinth + 4 anchor bolts
    add_box(bm, Vector((0.0, 0.0, 0.030)), (0.39, 0.33, 0.060), mat_idx=4, bevel_width=0.005)
    for sx in (-0.16, 0.16):
        for sy in (-0.13, 0.13):
            add_cylinder(bm, Vector((sx, sy, 0.055)), Vector((sx, sy, 0.075)), 0.009, 0.009, segments=6, mat_idx=2, smooth=False)

    # 2. Orange-yellow rounded-corner main cabinet (0.36 x 0.30 x 1.04 m) + sloped overhang hood
    add_box(bm, Vector((0.0, 0.0, 0.58)), (0.36, 0.30, 1.04), mat_idx=0, uv_tile_m=0.6, bevel_width=0.022)
    rm_slope = Matrix.Rotation(math.radians(-6.0), 4, "Y")
    add_box(bm, Vector((0.0, 0.0, 1.115)), (0.395, 0.335, 0.058), mat_idx=0, rot_mat=rm_slope, bevel_width=0.012)

    # Recessed dark front indicator / access panel on north face (+Y)
    add_box(bm, Vector((0.0, 0.151, 0.60)), (0.24, 0.014, 0.70), mat_idx=4, bevel_width=0.004)
    add_box(bm, Vector((0.0, 0.157, 0.86)), (0.18, 0.008, 0.032), mat_idx=3)
    add_cylinder(bm, Vector((0.09, 0.153, 0.60)), Vector((0.09, 0.165, 0.60)), 0.012, 0.012, segments=10, mat_idx=2)

    # Cast-aluminum drive spindle hub on east face (+X) at dz = 0.94 m
    z_hub = 0.94
    add_cylinder(bm, Vector((0.16, 0.0, z_hub)), Vector((0.23, 0.0, z_hub)), 0.074, 0.066, segments=16, mat_idx=4, smooth=True)
    add_box(bm, Vector((0.23, 0.0, z_hub)), (0.12, 0.10, 0.12), mat_idx=2, bevel_width=0.006)

    # 3. Bolder fence-style dual-rail boom extending east across n = +4.80..+9.00 (local x = 0.18..4.30 m)
    x_boom_start = 0.18
    x_boom_end = 4.30
    boom_len = x_boom_end - x_boom_start
    z_upper = z_hub                    # ~1.30 m above motor-lane pavement
    z_lower = z_hub - 0.78             # ~0.52 m above motor-lane pavement

    if has_boom_tex:
        uv_bm = ensure_uv_layer(bm)
        for z_bar, bar_y, bar_z in ((z_upper, 0.056, 0.098), (z_lower, 0.036, 0.045)):
            bfaces = add_box(
                bm,
                Vector(((x_boom_start + x_boom_end) * 0.5, 0.0, z_bar)),
                (boom_len, bar_y, bar_z),
                mat_idx=1,
                uv_tile_m=2.72,
            )
            for f in bfaces:
                for loop in f.loops:
                    p = loop.vert.co
                    loop[uv_bm].uv = ((p.x - x_boom_start) / 2.72, (p.z - (z_bar - bar_z * 0.5)) / bar_z)
    else:
        n_bands = 12
        band_w = boom_len / n_bands
        for k in range(n_bands):
            bx = x_boom_start + (k + 0.5) * band_w
            add_box(bm, Vector((bx, 0.0, z_upper)), (band_w - 0.002, 0.056, 0.098), mat_idx=3 if k % 2 == 0 else 2, uv_tile_m=0.68)
            add_box(bm, Vector((bx, 0.0, z_lower)), (band_w - 0.002, 0.036, 0.045), mat_idx=3 if (k % 3 == 0) else 2, uv_tile_m=0.68)

    # Lower cabinet linkage hinge bracket anchoring lower rail to cabinet side
    add_box(bm, Vector((0.18, 0.0, z_lower)), (0.09, 0.048, 0.062), mat_idx=4)

    # 4. 12 thicker & taller vertical white fence pickets hanging across the boom (strong n2s_t006 presence!)
    picket_h = 1.02
    picket_zc = z_upper - 0.39  # Spans z_upper+0.12 down to z_upper-0.90 (~0.40 m above motor lane)
    for k in range(12):
        px = 0.38 + k * 0.325
        add_box(bm, Vector((px, 0.034, picket_zc)), (0.048, 0.020, picket_h), mat_idx=2, uv_tile_m=0.6)
        # Bold red reflective tape band in middle of each vertical picket
        add_box(bm, Vector((px, 0.034, picket_zc)), (0.051, 0.024, 0.24), mat_idx=3)
        # Pivot bolts at upper & lower rail joints
        add_cylinder(bm, Vector((px, -0.034, z_upper)), Vector((px, 0.048, z_upper)), 0.008, 0.008, segments=8, mat_idx=4)
        add_cylinder(bm, Vector((px, -0.024, z_lower)), Vector((px, 0.048, z_lower)), 0.007, 0.007, segments=8, mat_idx=4)

    # 5. End support leg resting on motor-lane pavement at east tip (x = 4.24) + rubber foot pad
    z_road_local = -plinth_drop
    leg_h = z_upper - z_road_local - 0.03
    add_box(bm, Vector((4.24, 0.0, z_road_local + 0.03 + leg_h * 0.5)), (0.042, 0.042, leg_h), mat_idx=2)
    add_box(bm, Vector((4.24, 0.0, z_road_local + 0.018)), (0.100, 0.145, 0.036), mat_idx=4, bevel_width=0.006)
    add_box(bm, Vector((x_boom_end + 0.015, 0.0, z_upper)), (0.036, 0.062, 0.104), mat_idx=3)

    bmesh.ops.transform(bm, matrix=xform, verts=bm.verts)
    obj = finalize_mesh(
        "NG_C04_Orange_Vehicle_Barrier",
        bm,
        parent_col,
        [mat_orange, mat_boom, mat_white_al, mat_red_ref, mat_dark],
        visible_shadow=True,
    )
    return [obj]


# ---------------------------------------------------------------------------
# 12. NG_C05: 4 blow-molded magenta-red water barriers (3 through-holes + chevrons)
# ---------------------------------------------------------------------------

def _add_blow_molded_water_barrier(
    bm: bmesh.types.BMesh,
    center_x: float,
    length: float = 0.90,
    base_w: float = 0.45,
    top_w: float = 0.16,
    height: float = 0.85,
    mat_body: int = 0,
    mat_cap: int = 1,
) -> None:
    """Build one realistic blow-molded HDPE water barrier with 3 REAL through-holes,
    chevron ribs (>>>>), recessed water fill cap, and male/female interlocking ears.
    """
    # Cross-section width w(z) tapering from wide flared base to narrow rounded top
    def half_w(z: float) -> float:
        if z <= 0.12:
            return base_w * 0.5
        if z <= 0.16:
            u = (z - 0.12) / 0.04
            return (base_w * 0.5) * (1.0 - u) + (base_w * 0.44) * u
        u = min(1.0, (z - 0.16) / (height - 0.16))
        return (base_w * 0.44) * (1.0 - u) + (top_w * 0.5) * u

    x0 = center_x - length * 0.5
    x1 = center_x + length * 0.5

    def add_trapezoid_slab(xa: float, xb: float, za: float, zb: float) -> None:
        if xb - xa < 1e-4 or zb - za < 1e-4:
            return
        ya = half_w(za)
        yb = half_w(zb)
        v = [
            bm.verts.new((xa, -ya, za)),
            bm.verts.new((xb, -ya, za)),
            bm.verts.new((xb, +ya, za)),
            bm.verts.new((xa, +ya, za)),
            bm.verts.new((xa, -yb, zb)),
            bm.verts.new((xb, -yb, zb)),
            bm.verts.new((xb, +yb, zb)),
            bm.verts.new((xa, +yb, zb)),
        ]
        quads = [
            (0, 3, 2, 1),  # bottom
            (4, 5, 6, 7),  # top
            (0, 1, 5, 4),  # south (-Y)
            (2, 3, 7, 6),  # north (+Y)
            (3, 0, 4, 7),  # west (-X)
            (1, 2, 6, 5),  # east (+X)
        ]
        uv = ensure_uv_layer(bm)
        for q_i, q in enumerate(quads):
            f = bm.faces.new(tuple(v[i] for i in q))
            f.material_index = mat_body
            f.smooth = False
            # Align R3 1:1 blow-molded HDPE texture directly to barrier elevation (mud splash at z=0, holes & chevrons synced)
            if q_i in (2, 3):
                for loop in f.loops:
                    p = loop.vert.co
                    u_b = max(0.0, min(1.0, (p.x - x0) / max(length, 1e-4)))
                    v_b = max(0.0, min(1.0, p.z / max(height, 1e-4)))
                    loop[uv].uv = (u_b, v_b)
            else:
                apply_box_metric_uv([f], uv, tile_m=length)

    # Vertical decomposition around 3 REAL THROUGH-HOLES (z = 0.44..0.67 m, n2s_t007!)
    # 1. Flared heavy base skirt (z = -0.005..0.14)
    add_trapezoid_slab(x0, x1, -0.005, 0.14)
    # 2. Lower sloped chevron zone (z = 0.14..0.44)
    add_trapezoid_slab(x0, x1, 0.14, 0.44)
    # 3. Perforated upper zone (z = 0.44..0.67): 4 solid vertical piers creating 3 REAL through-holes!
    hole_w = 0.155
    pier_end = 0.095
    pier_mid = (length - 2.0 * pier_end - 3.0 * hole_w) * 0.5  # ~0.1225 m
    x_cursor = x0
    pier_spans = [
        (x0, x0 + pier_end),
        (x0 + pier_end + hole_w, x0 + pier_end + hole_w + pier_mid),
        (x0 + pier_end + 2 * hole_w + pier_mid, x0 + pier_end + 2 * hole_w + 2 * pier_mid),
        (x1 - pier_end, x1),
    ]
    _ = x_cursor
    for pa, pb in pier_spans:
        add_trapezoid_slab(pa, pb, 0.44, 0.67)
    # Chamfered inner corner gussets inside the 3 holes so they read as rounded blow-molded pill holes!
    hole_centers = [
        x0 + pier_end + 0.5 * hole_w,
        x0 + pier_end + 1.5 * hole_w + pier_mid,
        x0 + pier_end + 2.5 * hole_w + 2 * pier_mid,
    ]
    for hc in hole_centers:
        for sx in (-1.0, 1.0):
            for sz in (-1.0, 1.0):
                rm = Matrix.Rotation(math.radians(45.0 * sx * sz), 4, "Y")
                zc_g = 0.555 + sz * 0.095
                add_box(bm, Vector((hc + sx * (hole_w * 0.5 - 0.018), 0.0, zc_g)),
                        (0.036, half_w(zc_g) * 1.92, 0.036), mat_idx=mat_body, rot_mat=rm)

    # 4. Top continuous shoulder cap (z = 0.67..0.85)
    add_trapezoid_slab(x0, x1, 0.67, height)

    # 5. Embossed chevron ribs (>>>>) on lower sloped north & south faces (4 chevrons per side!)
    for sign_y in (+1.0, -1.0):
        slope_ang = math.atan2((base_w * 0.44 - top_w * 0.5), (height - 0.16)) * sign_y
        for c_i in range(4):
            xc = x0 + 0.15 + c_i * 0.20
            yc = sign_y * (half_w(0.28) + 0.008)
            # Upper arm & lower arm of ">" chevron
            for arm_s, z_off, ang_y in ((+1.0, +0.038, -32.0), (-1.0, -0.038, +32.0)):
                rm_c = Matrix.Rotation(slope_ang, 4, "X") @ Matrix.Rotation(math.radians(ang_y), 4, "Y")
                add_box(bm, Vector((xc, yc, 0.285 + z_off)), (0.105, 0.018, 0.024), mat_idx=mat_body, rot_mat=rm_c)

    # 6. Top recessed circular water-fill cap (注水圆盖) + bottom drain plug
    add_cylinder(
        bm, Vector((center_x, 0.0, height - 0.002)), Vector((center_x, 0.0, height + 0.024)),
        0.048, 0.044, segments=16, mat_idx=mat_cap, smooth=True
    )
    add_cylinder(
        bm, Vector((center_x + 0.28, base_w * 0.5, 0.08)), Vector((center_x + 0.28, base_w * 0.5 + 0.018, 0.08)),
        0.024, 0.022, segments=12, mat_idx=mat_cap, smooth=True
    )

    # 7. Interlocking male/female cylindrical hinge lugs at west & east ends (凹凸互锁耳)
    # West end: upper & lower female lug ears; East end: center male pin lug
    for z_lug in (0.24, 0.62):
        add_cylinder(
            bm, Vector((x0 - 0.028, 0.0, z_lug - 0.065)), Vector((x0 - 0.028, 0.0, z_lug + 0.065)),
            0.036, 0.036, segments=12, mat_idx=mat_body, smooth=True
        )
    add_cylinder(
        bm, Vector((x1 + 0.025, 0.0, 0.31)), Vector((x1 + 0.025, 0.0, 0.55)),
        0.030, 0.030, segments=12, mat_idx=mat_body, smooth=True
    )


def build_ng_c05(
    rf: RoadFrame, mf: MaterialFactory, parent_col: bpy.types.Collection
) -> List[bpy.types.Object]:
    """Build NG_C05 4 interlocking weathered HDPE red water barriers at (16.10, +2.02),
    pulling east edge inward ~0.18 m to align ov_n2s_t006 while keeping clear of NG_C07/C06.
    """
    mat_red = mf.get_textured(
        "M_NG_Red_Water_Barrier",
        "tex_red_water_barrier",
        mf.swatch("red_water_barrier", "#A72752"),
        metallic=0.0,
        roughness=0.38,
        coat=0.36,
        bump_strength=0.18,
        fallback_style="noise",
    )
    # Tune R3 HDPE weathered red barrier material (waxy satin plastic sheen + dirty matte base, no chalky pink)
    if mat_red.node_tree:
        nt_r = mat_red.node_tree
        bsdf_r = nt_r.nodes.get("Principled BSDF")
        if bsdf_r is not None:
            if "Coat Roughness" in bsdf_r.inputs:
                bsdf_r.inputs["Coat Roughness"].default_value = 0.20
            if "Specular IOR Level" in bsdf_r.inputs:
                bsdf_r.inputs["Specular IOR Level"].default_value = 0.58
            if "Subsurface Weight" in bsdf_r.inputs:
                bsdf_r.inputs["Subsurface Weight"].default_value = 0.06
            if "Subsurface Radius" in bsdf_r.inputs:
                bsdf_r.inputs["Subsurface Radius"].default_value = (0.35, 0.06, 0.10)
            if (
                "tex_red_water_barrier" in mf.loaded_tex_keys
                and bsdf_r.inputs["Roughness"].links
                and bsdf_r.inputs["Roughness"].links[0].from_node.type == "TEX_IMAGE"
            ):
                src_rr = bsdf_r.inputs["Roughness"].links[0].from_socket
                mr_r = nt_r.nodes.new("ShaderNodeMapRange")
                mr_r.location = (-280.0, 20.0)
                mr_r.clamp = True
                mr_r.inputs["From Min"].default_value = 0.35
                mr_r.inputs["From Max"].default_value = 0.85
                mr_r.inputs["To Min"].default_value = 0.24
                mr_r.inputs["To Max"].default_value = 0.68
                nt_r.links.new(src_rr, mr_r.inputs["Value"])
                nt_r.links.new(mr_r.outputs["Result"], bsdf_r.inputs["Roughness"])

    mat_cap = mf.get_simple("M_NG_Water_Barrier_Cap", "#30282C", roughness=0.55, bump_str=0.04)

    xform = rf.frame_matrix(16.10, 2.02, dz=0.0, yaw_deg=0.0)
    bm = bmesh.new()
    # 4 sections x 0.74 m = 2.96 m spanning n ∈ [0.51, 3.53]: pulls east edge inward ~0.18 m & clears NG_C07!
    sec_pitch = 0.74
    for k in range(4):
        cx = -1.5 * sec_pitch + k * sec_pitch
        _add_blow_molded_water_barrier(
            bm, cx, length=sec_pitch - 0.005, base_w=0.45, top_w=0.16, height=0.88, mat_body=0, mat_cap=1
        )

    bmesh.ops.transform(bm, matrix=xform, verts=bm.verts)
    obj = finalize_mesh("NG_C05_Red_Water_Barriers", bm, parent_col, [mat_red, mat_cap], visible_shadow=True)
    return [obj]


# ---------------------------------------------------------------------------
# 13 & 14. NG_C06_L & NG_C06_R: Two ground blue notice signs (SGN_01 & SGN_02)
# ---------------------------------------------------------------------------

def build_ng_c06_l(
    rf: RoadFrame, mf: MaterialFactory, parent_col: bpy.types.Collection
) -> List[bpy.types.Object]:
    """Build NG_C06_L left blue notice sign (SGN_01) raised +0.20 m at (15.45, +1.55) clear of C05."""
    mat_sgn01 = mf.get_textured(
        "M_NG_SGN01_Ebike_Notice",
        "tex_sgn01_ebike_mod_notice",
        mf.swatch("blue_sign_left_bg", "#1691E1"),
        metallic=0.0,
        roughness=0.58,
        coat=0.0,
        bump_strength=0.03,
        fallback_style="solid",
    )
    mat_trim = mf.get_simple("M_NG_Sign_Alum_Trim", "#C4C9CD", metallic=0.80, roughness=0.34, bump_str=0.03)
    mat_back = mf.get_simple("M_NG_Sign_Back_Gray", "#888C90", metallic=0.45, roughness=0.52, bump_str=0.05)
    mat_stand = mf.get_simple("M_NG_Sign_Easel_Dark", "#4E4239", metallic=0.25, roughness=0.68, bump_str=0.08)

    # Positioned 0.65 m north of C05 center (16.10); rear foot at s=15.65 leaves 0.22 m clear of C05!
    xform = rf.frame_matrix(15.45, 1.55, dz=0.0, yaw_deg=-4.0)
    bm = bmesh.new()

    w, h, thick = 0.88, 1.18, 0.022
    tilt_rad = math.radians(10.0)
    n_face = Vector((0.0, math.cos(tilt_rad), math.sin(tilt_rad))).normalized()
    u_face = Vector((0.0, -math.sin(tilt_rad), math.cos(tilt_rad))).normalized()
    # Raised +0.07 m (from 0.34 to 0.41 m) aligning ov_n2s_t006.jpg top height!
    z_bot_ledge = 0.41
    p_panel_center = Vector((0.0, 0.0, z_bot_ledge)) + u_face * (h * 0.5)
    rot_tilt = Matrix.Rotation(tilt_rad, 4, "X")

    add_box(bm, p_panel_center, (w, thick, h), mat_idx=2, rot_mat=rot_tilt)

    trim_w = 0.018
    trim_d = thick + 0.006
    add_box(bm, p_panel_center + u_face * (h * 0.5 + trim_w * 0.3), (w + trim_w * 2, trim_d, trim_w), mat_idx=1, rot_mat=rot_tilt)
    add_box(bm, p_panel_center - u_face * (h * 0.5 + trim_w * 0.3), (w + trim_w * 2, trim_d, trim_w), mat_idx=1, rot_mat=rot_tilt)
    add_box(bm, p_panel_center + Vector((-(w * 0.5 + trim_w * 0.3), 0.0, 0.0)), (trim_w, trim_d, h + trim_w), mat_idx=1, rot_mat=rot_tilt)
    add_box(bm, p_panel_center + Vector((+(w * 0.5 + trim_w * 0.3), 0.0, 0.0)), (trim_w, trim_d, h + trim_w), mat_idx=1, rot_mat=rot_tilt)

    add_sign_quad_uv(
        bm,
        p_panel_center + n_face * (thick * 0.5 + 0.002),
        n_face,
        u_face,
        w - 0.008,
        h - 0.008,
        mat_idx=0,
    )

    # Raised sturdy dark metal easel base under blue board (0 collision with C05)
    add_box(bm, Vector((0.0, 0.005, z_bot_ledge - 0.015)), (0.50, 0.042, 0.032), mat_idx=3)
    for sx in (-0.22, 0.22):
        add_box(bm, Vector((sx, 0.012, z_bot_ledge * 0.5)), (0.032, 0.034, z_bot_ledge), mat_idx=3)
        p_back_hi = p_panel_center + u_face * 0.14 - n_face * (thick * 0.5 + 0.01) + Vector((sx, 0.0, 0.0))
        p_back_lo = Vector((sx, -0.18, 0.012))
        add_cylinder(bm, p_back_hi, p_back_lo, 0.015, 0.015, segments=8, mat_idx=3, smooth=False)
        add_box(bm, Vector((sx, -0.070, 0.016)), (0.030, 0.24, 0.026), mat_idx=3)
    add_box(bm, Vector((0.0, -0.155, 0.41)), (0.46, 0.024, 0.024), mat_idx=3)

    bmesh.ops.transform(bm, matrix=xform, verts=bm.verts)
    obj = finalize_mesh(
        "NG_C06_L_Blue_Sign_SGN01",
        bm,
        parent_col,
        [mat_sgn01, mat_trim, mat_back, mat_stand],
        visible_shadow=True,
        recalc_normals=False,
    )
    return [obj]


def build_ng_c06_r(
    rf: RoadFrame, mf: MaterialFactory, parent_col: bpy.types.Collection
) -> List[bpy.types.Object]:
    """Build NG_C06_R white square-tube A-frame blue sign (SGN_02) raised +0.20 m at (15.35, +0.45)
    with 2 clearly visible weathered dirty ballast bricks on bottom crossbar (0 collision with C05).
    """
    mat_sgn02 = mf.get_textured(
        "M_NG_SGN02_NoPass_AFrame",
        "tex_sgn02_no_pass_aframe",
        mf.swatch("blue_sign_right_bg", "#159ADB"),
        metallic=0.0,
        roughness=0.58,
        coat=0.0,
        bump_strength=0.03,
        fallback_style="sgn02_split",
    )
    mat_tube = mf.get_simple("M_NG_AFrame_White_Tube", "#DFDFDA", metallic=0.20, roughness=0.50, bump_str=0.08)
    mat_back = mf.get_simple("M_NG_AFrame_Back_Metal", "#C2C5C7", metallic=0.50, roughness=0.50, bump_str=0.05)
    mat_rubber = mf.get_simple("M_NG_AFrame_Foot_Cap", "#1F2124", roughness=0.82, bump_str=0.04)
    mat_brick = mf.get_simple("M_NG_Ballast_Old_Brick", "#6D564B", roughness=0.92, bump_str=0.28)

    # Shifted south with C05; rear foot at s=15.55 leaves 0.32 m clear of C05 & 0.45 m north of C07!
    xform = rf.frame_matrix(15.35, 0.45, dz=0.0, yaw_deg=-12.0)
    bm = bmesh.new()

    w_sign, h_sign = 0.82, 1.24
    tube = 0.032
    # Raised +0.07 m (from 1.64 to 1.71 m) aligning ov_n2s_t006.jpg top height!
    z_top = 1.71
    y_front_bot = +0.25
    y_rear_bot = -0.18
    y_apex = +0.02

    v_front = Vector((0.0, y_apex - y_front_bot, z_top)).normalized()
    n_front = Vector((0.0, v_front.z, -v_front.y)).normalized()
    rot_front = Matrix.Rotation(math.atan2(-v_front.y, v_front.z), 4, "X")

    leg_half_x = w_sign * 0.5 + tube * 0.55

    for sx in (-leg_half_x, leg_half_x):
        pf0 = Vector((sx, y_front_bot, 0.015))
        pf1 = Vector((sx, y_apex, z_top))
        vf = pf1 - pf0
        add_box(bm, (pf0 + pf1) * 0.5, (tube, tube, vf.length), mat_idx=1, rot_mat=rot_front)
        add_box(bm, Vector((sx, y_front_bot + 0.002, 0.014)), (tube + 0.006, tube + 0.006, 0.028), mat_idx=3)

        pr0 = Vector((sx, y_rear_bot, 0.015))
        pr1 = Vector((sx, y_apex - 0.03, z_top - 0.02))
        vr = pr1 - pr0
        rot_rear = Matrix.Rotation(math.atan2(-vr.y, vr.z), 4, "X")
        add_box(bm, (pr0 + pr1) * 0.5, (tube, tube, vr.length), mat_idx=1, rot_mat=rot_rear)
        add_box(bm, Vector((sx, y_rear_bot - 0.002, 0.014)), (tube + 0.006, tube + 0.006, 0.028), mat_idx=3)

        p_s_f = pf0.lerp(pf1, 0.42)
        p_s_r = pr0.lerp(pr1, 0.38)
        add_cylinder(bm, p_s_f, p_s_r, 0.011, 0.011, segments=8, mat_idx=1, smooth=False)

        p_b_f = pf0.lerp(pf1, 0.065)
        p_b_r = pr0.lerp(pr1, 0.065)
        add_box(bm, (p_b_f + p_b_r) * 0.5, (0.026, (p_b_f - p_b_r).length, 0.026), mat_idx=1)

    # Top hinge crossbar + lower front & rear transverse crossbars
    add_box(bm, Vector((0.0, y_apex, z_top)), (leg_half_x * 2.0 + tube, tube, tube), mat_idx=1)
    add_box(bm, Vector((0.0, y_front_bot - 0.016, 0.110)), (leg_half_x * 2.0, 0.032, 0.028), mat_idx=1)
    add_box(bm, Vector((0.0, y_rear_bot + 0.018, 0.110)), (leg_half_x * 2.0, 0.032, 0.028), mat_idx=1)
    # Front-accessible ballast shelf bar (y = +0.16, z = 0.106 m) supporting 2 dirty weathered bricks!
    add_box(bm, Vector((0.0, 0.16, 0.106)), (leg_half_x * 2.0, 0.050, 0.024), mat_idx=1)

    # Two clearly visible weathered old ballast bricks resting across the front bottom crossbar (n2s_t006/t007!)
    rm_br1 = Matrix.Rotation(math.radians(8.0), 4, "Z")
    rm_br2 = Matrix.Rotation(math.radians(-12.0), 4, "Z")
    add_box(bm, Vector((-0.18, 0.18, 0.152)), (0.24, 0.120, 0.068), mat_idx=4, rot_mat=rm_br1, uv_tile_m=0.35, bevel_width=0.007)
    add_box(bm, Vector((+0.16, 0.17, 0.150)), (0.235, 0.118, 0.065), mat_idx=4, rot_mat=rm_br2, uv_tile_m=0.35, bevel_width=0.007)

    # Sign panel mounted inside raised front A-frame (bottom edge sits at ~0.44 m leaving crossbar & bricks visible!)
    p_bot_edge = Vector((0.0, y_front_bot, 0.015)) + v_front * 0.43
    p_panel_c = p_bot_edge + v_front * (h_sign * 0.5)
    panel_thick = 0.020
    add_box(bm, p_panel_c, (w_sign, panel_thick, h_sign), mat_idx=2, rot_mat=rot_front)
    add_box(bm, p_bot_edge - v_front * 0.012, (w_sign + 0.02, tube * 0.9, 0.026), mat_idx=1, rot_mat=rot_front)
    add_box(bm, p_bot_edge + v_front * (h_sign + 0.012), (w_sign + 0.02, tube * 0.9, 0.026), mat_idx=1, rot_mat=rot_front)

    add_sign_quad_uv(
        bm,
        p_panel_c + n_front * (panel_thick * 0.5 + 0.002),
        n_front,
        v_front,
        w_sign - 0.006,
        h_sign - 0.006,
        mat_idx=0,
    )

    bmesh.ops.transform(bm, matrix=xform, verts=bm.verts)
    obj = finalize_mesh(
        "NG_C06_R_Blue_Sign_SGN02",
        bm,
        parent_col,
        [mat_sgn02, mat_tube, mat_back, mat_rubber, mat_brick],
        visible_shadow=True,
        recalc_normals=False,
    )
    return [obj]


# ---------------------------------------------------------------------------
# Public assembly entrypoint
# ---------------------------------------------------------------------------

def build(parent_col: bpy.types.Collection, ctx: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Build all East Gate & North Portal assets and link them to `parent_col`."""
    ctx = ctx or {}
    layout = ctx.get("layout")
    if layout is None:
        layout = C.load_layout()

    tex_dir_val = ctx.get("textures_dir")
    if tex_dir_val is None:
        textures_dir = Path(C.default_texture_cache_dir()).resolve()
        T.ensure_textures(textures_dir, C.LAYOUT_PATH)
    else:
        textures_dir = Path(tex_dir_val).resolve()

    rf = RoadFrame(layout)
    mf = MaterialFactory(layout, textures_dir)

    created: List[bpy.types.Object] = []
    b01_objs = build_ng_b01(rf, mf, parent_col)
    created.extend(b01_objs)
    created.extend(build_ng_b02(rf, mf, parent_col))
    created.extend(build_ng_b03(rf, mf, parent_col))
    created.extend(build_ng_b04(rf, mf, parent_col))
    created.extend(build_ng_a01(rf, mf, parent_col))
    created.extend(build_ng_a02(rf, mf, parent_col, b01_obj=b01_objs[0] if b01_objs else None))
    created.extend(build_ng_a03(rf, mf, parent_col))

    c01_objs, z_plinth_top = build_ng_c01(rf, mf, parent_col)
    created.extend(c01_objs)
    created.extend(build_ng_c02(rf, mf, parent_col, z_plinth_top))
    created.extend(build_ng_c03(rf, mf, parent_col, z_plinth_top))
    created.extend(build_ng_c04(rf, mf, parent_col, z_plinth_top))
    created.extend(build_ng_c05(rf, mf, parent_col))
    created.extend(build_ng_c06_l(rf, mf, parent_col))
    created.extend(build_ng_c06_r(rf, mf, parent_col))

    total_verts = sum(len(o.data.vertices) for o in created if o.type == "MESH")
    total_faces = sum(len(o.data.polygons) for o in created if o.type == "MESH")

    return {
        "module": "east_gate",
        "collection": parent_col.name,
        "object_count": len(created),
        "vertex_count": total_verts,
        "face_count": total_faces,
        "objects": [o.name for o in created],
        "asset_ids": list(ASSET_IDS),
        "texture_keys_used": sorted(mf.used_tex_keys),
        "textures_loaded": sorted(mf.loaded_tex_keys),
        "textures_fallback": sorted(mf.fallback_tex_keys),
    }


# ---------------------------------------------------------------------------
# Lightweight standalone geometry & UV orientation smoke test (no Cycles!)
# ---------------------------------------------------------------------------

def _verify_sign_uvs(objs: Sequence[bpy.types.Object]) -> List[str]:
    """Verify every sign & decal face has non-mirrored positive UV area and upright orientation."""
    issues: List[str] = []
    target_mats = {
        "M_NG_SGN01_Ebike_Notice",
        "M_NG_SGN02_NoPass_AFrame",
        "M_NG_SGN20_Hoarding_Yellow",
        "M_NG_SGN20_Hoarding_BlueYellow",
        "M_NG_Bike_Icon_Decal",
        "M_NG_Arrow_Decal",
    }
    checked = 0
    for obj in objs:
        if obj.type != "MESH":
            continue
        me = obj.data
        uv_layer = me.uv_layers.active
        if uv_layer is None:
            continue
        for poly in me.polygons:
            if poly.material_index >= len(me.materials):
                continue
            mat = me.materials[poly.material_index]
            if mat is None or mat.name not in target_mats:
                continue
            checked += 1
            if len(poly.loop_indices) < 3:
                issues.append(f"{obj.name}: polygon < 3 verts")
                continue
            li0, li1, li2 = poly.loop_indices[0], poly.loop_indices[1], poly.loop_indices[2]
            uv0 = uv_layer.data[li0].uv
            uv1 = uv_layer.data[li1].uv
            uv2 = uv_layer.data[li2].uv
            du1 = uv1 - uv0
            du2 = uv2 - uv0
            signed_uv_area = du1.x * du2.y - du1.y * du2.x
            if signed_uv_area <= 1e-6:
                issues.append(f"{obj.name} ({mat.name}): mirrored/degenerate UV area={signed_uv_area:.6f}")

            # Check 3D +u / +v basis against face normal
            v0 = me.vertices[me.loops[li0].vertex_index].co
            v1 = me.vertices[me.loops[li1].vertex_index].co
            v2 = me.vertices[me.loops[li2].vertex_index].co
            e1 = (v1 - v0).normalized()
            e2 = (v2 - v0).normalized()
            n_geo = e1.cross(e2).normalized()

            if mat.name in (
                "M_NG_SGN01_Ebike_Notice",
                "M_NG_SGN02_NoPass_AFrame",
                "M_NG_SGN20_Hoarding_Yellow",
                "M_NG_SGN20_Hoarding_BlueYellow",
            ):
                if mat.name == "M_NG_SGN20_Hoarding_BlueYellow":
                    if n_geo.y > -0.70:
                        issues.append(f"{obj.name} ({mat.name}): not facing South, normal={tuple(round(c, 3) for c in n_geo)}")
                elif mat.name == "M_NG_SGN20_Hoarding_Yellow":
                    # Angled NW->SE west hoarding faces ENE (+X, +Y) toward arriving n2s_t002 viewer
                    if not (n_geo.x > 0.50 and n_geo.y > 0.15):
                        issues.append(f"{obj.name} ({mat.name}): not facing ENE, normal={tuple(round(c, 3) for c in n_geo)}")
                else:
                    if n_geo.y < 0.70:
                        issues.append(f"{obj.name} ({mat.name}): not facing North, normal={tuple(round(c, 3) for c in n_geo)}")
                # Check edge v0->v3 (or last loop) points up (+Z)
                li_last = poly.loop_indices[-1]
                v_tl = me.vertices[me.loops[li_last].vertex_index].co
                up_3d = (v_tl - v0).normalized()
                if up_3d.z < 0.70:
                    issues.append(f"{obj.name} ({mat.name}): +v not pointing Up, up={tuple(round(c, 3) for c in up_3d)}")
                expected_right = up_3d.cross(n_geo).normalized()
                if e1.dot(expected_right) < 0.90:
                    issues.append(f"{obj.name} ({mat.name}): +u flipped horizontally (dot={e1.dot(expected_right):.3f})")
            else:
                # Ground decal must face straight up (+Z > 0.95)
                if n_geo.z < 0.95:
                    issues.append(f"{obj.name} ({mat.name}): ground decal normal not +Z: {tuple(round(c, 3) for c in n_geo)}")
    if checked < 10:
        issues.append(f"Expected >= 10 sign/decal quads checked, only checked {checked}")
    return issues


def build_east_gate(
    layout_path: str | Path | None = None,
    tex_dir: str | Path | None = None,
    collection_name: str | None = None,
    parent_collection: bpy.types.Collection | None = None,
) -> Dict[str, Any]:
    """Public entrypoint: ensure textures, create collection, and build East Gate geometry."""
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

    col_name = collection_name or C.EAST_GATE_COLLECTION_NAME
    root_parent = (
        parent_collection if parent_collection is not None else bpy.context.scene.collection
    )
    col = bpy.data.collections.new(col_name)
    root_parent.children.link(col)

    stats = build(col, {"layout": layout, "textures_dir": resolved_tex_dir})
    stats["layout_path"] = str(resolved_layout)
    stats["tex_dir"] = str(resolved_tex_dir)
    return stats


def _run_smoke_test(argv: Optional[Sequence[str]] = None) -> None:
    parser = argparse.ArgumentParser(description="Standalone smoke test for east_gate.py.")
    parser.add_argument("--layout", type=Path, default=None)
    parser.add_argument("--tex-dir", type=Path, default=None)
    args = parser.parse_args(argv)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    stats = build_east_gate(
        layout_path=args.layout,
        tex_dir=args.tex_dir,
        collection_name=C.EAST_GATE_COLLECTION_NAME,
    )
    col = bpy.data.collections[stats["collection"]]
    objs = list(col.objects)

    errors: List[str] = []

    # 1. Check all 16 asset IDs represented
    for aid in ASSET_IDS:
        if not any(o.name.startswith(aid) for o in objs):
            errors.append(f"Missing asset ID: {aid}")

    # 2. Check NaN/Inf vertices & degenerate faces across every mesh
    degen_faces = 0
    nan_verts = 0
    for o in objs:
        if o.type != "MESH":
            continue
        me = o.data
        for v in me.vertices:
            if not (math.isfinite(v.co.x) and math.isfinite(v.co.y) and math.isfinite(v.co.z)):
                nan_verts += 1
        for p in me.polygons:
            if p.area < 1e-8:
                degen_faces += 1
                errors.append(f"Degenerate face in {o.name} poly {p.index}: area={p.area}")

    if nan_verts:
        errors.append(f"Found {nan_verts} non-finite vertices")

    # 3. Verify NG_B02 road markings have visible_shadow == False
    for o in objs:
        if o.name.startswith("NG_B02") and o.visible_shadow:
            errors.append(f"{o.name} must have visible_shadow=False")

    # 4. Verify NG_A01_W and NG_A01_E strictly have distinct N (green) & S (gray) faces
    for wing_name in ("NG_A01_W_Hoarding_West", "NG_A01_E_Hoarding_East"):
        w_obj = bpy.data.objects.get(wing_name)
        if w_obj is None:
            errors.append(f"Missing {wing_name}")
            continue
        n_green = sum(1 for p in w_obj.data.polygons if p.material_index == 0 and p.normal.y > 0.2)
        n_gray = sum(1 for p in w_obj.data.polygons if p.material_index == 1 and p.normal.y < -0.2)
        if n_green == 0 or n_gray == 0:
            errors.append(f"{wing_name} dual-sided check failed: n_green={n_green}, n_gray={n_gray}")

    # 5. Verify NG_B01 plaza has zero inverted top faces (all top material_index==0 face +Z)
    b01 = bpy.data.objects.get("NG_B01_Concrete_Plaza")
    if b01 is not None:
        bad_top = sum(1 for p in b01.data.polygons if p.material_index == 0 and p.normal.z < 0.85)
        if bad_top:
            errors.append(f"NG_B01 has {bad_top} inverted/tilted top plaza faces")

    # 6. Verify all sign & decal UVs are strictly non-mirrored & upright
    errors.extend(_verify_sign_uvs(objs))

    # 7. Verify 0 fallback textures and RGBA decal/grate Alpha -> Image.Alpha + sRGB
    if stats["textures_fallback"]:
        errors.append(f"Fallback textures found: {stats['textures_fallback']}")
    for mname in ("M_NG_Arrow_Decal", "M_NG_Bike_Icon_Decal", "M_NG_Cast_Iron_Grate_Alpha"):
        mat = bpy.data.materials.get(mname)
        if mat is None or not mat.node_tree:
            errors.append(f"Missing alpha material: {mname}")
            continue
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        al_links = bsdf.inputs["Alpha"].links if bsdf else []
        if not al_links or al_links[0].from_socket.name != "Alpha":
            errors.append(f"{mname}: Alpha not wired from ImageTexture.Alpha")
        bc_links = bsdf.inputs["Base Color"].links if bsdf else []
        if not bc_links or bc_links[0].from_node.image.colorspace_settings.name != "sRGB":
            errors.append(f"{mname}: Base Color image colorspace != sRGB")

    # 8. Verify >= 7 sloped road decals present and 0 nonexistent n2s_t002 manhole
    decal_objs = [o for o in objs if o.name.startswith("NG_B02_Decal_")]
    if len(decal_objs) < 7:
        errors.append(f"Expected >= 7 road decals, found {len(decal_objs)}")
    manhole_objs = [o for o in objs if o.name.startswith("NG_B03_Manhole_")]
    if len(manhole_objs) != 1:
        errors.append(f"Expected exactly 1 manhole cover (dropped n2s_t002 extra), found {len(manhole_objs)}")

    print("=== BUILD_EAST_GATE SMOKE TEST ===")
    print(json.dumps(stats, ensure_ascii=False, indent=2))
    print(f"Checked: nan_verts={nan_verts}, degen_faces={degen_faces}, errors={len(errors)}")
    if errors:
        for e in errors:
            print("ERROR:", e)
        raise SystemExit(1)
    print("SMOKE TEST PASSED: 100% OK")


if __name__ == "__main__":
    _argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    _run_smoke_test(_argv)
