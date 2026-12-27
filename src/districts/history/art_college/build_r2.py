# SPDX-License-Identifier: GPL-3.0-only
"""Standalone Blender 5.2+ procedural builder for LS-027 Art College Round 2 (Shell v2 + Detachable Interior v2).

Starts from a completely empty Blender factory scene (--factory-startup --disable-autoexec) and produces:
  1. art_college_ls027_shell_v2.blend / .glb      — Upgraded exterior shell with calibrated brick, metric UVs,
                                                    fixed AC units/windows/entry, and hollow interior cavities.
  2. art_college_ls027_interior_v2.blend / .glb   — Standalone detachable interior module (5 verified public zones)
                                                    anchored at identical local origin (0,0,0).
  3. art_college_ls027_combined_v2.blend / .glb   — Combined Shell v2 + Detachable Interior v2 in separate top-level
                                                    collections for seamless toggling/preview.
  4. blender_audit_r2.json                        — Complete per-artifact geometry, bounds, file size & SHA-256 audit.

Usage (one Blender process at a time):
  blender \
      --factory-startup --disable-autoexec -b --python-exit-code 1 \
      -P src/districts/history/art_college/build_r2.py -- .wushan-run/build
"""
from __future__ import annotations
import hashlib
import json
import math
import os
from pathlib import Path
import sys

import bpy

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

import geometry as G
import interior_geometry as IG
import interior_params as IP
import params as P


def _sha256_file(path: Path) -> str | None:
    if not path.is_file():
        return None
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _find_font(candidates: list[str], env_key: str) -> str | None:
    env_p = os.environ.get(env_key)
    if env_p and Path(env_p).is_file():
        return env_p
    for p in candidates:
        if Path(p).is_file():
            return p
    return None


def _make_materials(specs: dict[str, dict]) -> dict[str, bpy.types.Material]:
    """Create procedural PBR materials using true metric UVMap coordinates for brick/tile/wood."""
    mats: dict[str, bpy.types.Material] = {}
    for key, spec in specs.items():
        mat_name = f"Art24_{key}"
        if mat_name in bpy.data.materials:
            mats[key] = bpy.data.materials[mat_name]
            continue
        mat = bpy.data.materials.new(name=mat_name)
        mat.use_nodes = True
        nt = mat.node_tree
        nt.nodes.clear()

        out = nt.nodes.new("ShaderNodeOutputMaterial")
        out.location = (640, 0)
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.location = (280, 0)
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

        col = spec["base_color"]
        bsdf.inputs["Base Color"].default_value = col
        bsdf.inputs["Roughness"].default_value = spec["roughness"]
        bsdf.inputs["Metallic"].default_value = spec["metallic"]

        kind = spec["kind"]
        tex_coord = nt.nodes.new("ShaderNodeTexCoord")
        tex_coord.location = (-860, 0)

        if kind in ("brick", "brick_vert"):
            # True metric UVMap (1 UV unit = 1m along exact arc length / wall length and height)!
            # Guarantees crisp, distortion-free horizontal (or vertical-stack parapet) ceramic facade tiles everywhere!
            brick = nt.nodes.new("ShaderNodeTexBrick")
            brick.location = (-260, 140)
            brick.offset = 0.5 if kind == "brick" else 0.0
            brick.inputs["Scale"].default_value = 1.0
            brick.inputs["Mortar Size"].default_value = 0.004
            brick.inputs["Mortar Smooth"].default_value = 0.25
            if kind == "brick":
                # Authentic Chinese rectangular terracotta facade tile: ~240mm x 68mm
                brick.inputs["Brick Width"].default_value = 0.24
                brick.inputs["Row Height"].default_value = 0.068
            else:
                # Vertical-stacked rectangular tile on 2F/3F parapet (observed R07 zafu_01!)
                brick.inputs["Brick Width"].default_value = 0.065
                brick.inputs["Row Height"].default_value = 0.24
            brick.inputs["Color1"].default_value = col
            brick.inputs["Color2"].default_value = (col[0] * 0.84, col[1] * 0.84, col[2] * 0.82, 1.0)
            brick.inputs["Mortar"].default_value = (0.09, 0.075, 0.068, 1.0)
            nt.links.new(tex_coord.outputs["UV"], brick.inputs["Vector"])

            # Low-frequency macro weathering across large walls (Object space)
            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.location = (-260, -180)
            noise.inputs["Scale"].default_value = 0.14
            noise.inputs["Detail"].default_value = 4.0
            nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])

            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.location = (20, 120)
            mix.inputs["Factor"].default_value = 0.14
            nt.links.new(brick.outputs["Color"], mix.inputs[6])
            nt.links.new(noise.outputs["Color"], mix.inputs[7])
            nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])

            bump = nt.nodes.new("ShaderNodeBump")
            bump.location = (40, -140)
            bump.inputs["Strength"].default_value = 0.18
            bump.inputs["Distance"].default_value = 0.008
            nt.links.new(brick.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        elif kind == "tile_grid":
            # 0.90m x 0.90m large-format museum porcelain/terrazzo floor tile grid (R08/R09)
            brick = nt.nodes.new("ShaderNodeTexBrick")
            brick.location = (-260, 120)
            brick.offset = 0.0
            brick.inputs["Scale"].default_value = 1.0
            brick.inputs["Mortar Size"].default_value = 0.008
            brick.inputs["Mortar Smooth"].default_value = 0.30
            brick.inputs["Brick Width"].default_value = 0.90
            brick.inputs["Row Height"].default_value = 0.90
            brick.inputs["Color1"].default_value = col
            brick.inputs["Color2"].default_value = (col[0] * 0.96, col[1] * 0.96, col[2] * 0.97, 1.0)
            brick.inputs["Mortar"].default_value = (0.28, 0.29, 0.30, 1.0)
            nt.links.new(tex_coord.outputs["UV"], brick.inputs["Vector"])
            nt.links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])

        elif kind == "stone":
            # Split-face horizontal coursed cultural stone (R07/R10)
            brick = nt.nodes.new("ShaderNodeTexBrick")
            brick.location = (-260, 120)
            brick.offset = 0.5
            brick.inputs["Scale"].default_value = 1.0
            brick.inputs["Mortar Size"].default_value = 0.012
            brick.inputs["Mortar Smooth"].default_value = 0.25
            brick.inputs["Brick Width"].default_value = 0.36
            brick.inputs["Row Height"].default_value = 0.14
            brick.inputs["Color1"].default_value = col
            brick.inputs["Color2"].default_value = (col[0] * 0.85, col[1] * 0.83, col[2] * 0.80, 1.0)
            brick.inputs["Mortar"].default_value = (0.20, 0.18, 0.16, 1.0)
            nt.links.new(tex_coord.outputs["UV"], brick.inputs["Vector"])
            nt.links.new(brick.outputs["Color"], bsdf.inputs["Base Color"])

            bump = nt.nodes.new("ShaderNodeBump")
            bump.location = (40, -140)
            bump.inputs["Strength"].default_value = 0.22
            bump.inputs["Distance"].default_value = 0.014
            nt.links.new(brick.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        elif kind == "wood":
            # Metric-UV subtle wood grain variation
            mapping = nt.nodes.new("ShaderNodeMapping")
            mapping.location = (-560, 0)
            mapping.inputs["Scale"].default_value = (1.5, 9.0, 1.5)
            nt.links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])
            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.location = (-320, 0)
            noise.inputs["Scale"].default_value = 2.8
            noise.inputs["Detail"].default_value = 6.0
            nt.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])

            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.location = (-20, 100)
            mix.inputs["Factor"].default_value = 0.22
            mix.inputs[6].default_value = col
            mix.inputs[7].default_value = (col[0] * 0.68, col[1] * 0.65, col[2] * 0.62, 1.0)
            nt.links.new(noise.outputs["Fac"], mix.inputs["Factor"])
            nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])

            bump = nt.nodes.new("ShaderNodeBump")
            bump.location = (20, -140)
            bump.inputs["Strength"].default_value = 0.07
            bump.inputs["Distance"].default_value = 0.006
            nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        elif kind in ("granite", "concrete", "plaster", "panel"):
            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.location = (-360, 0)
            noise.inputs["Scale"].default_value = 3.0 if kind in ("granite", "concrete") else 5.0
            noise.inputs["Detail"].default_value = 5.0
            nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
            bump = nt.nodes.new("ShaderNodeBump")
            bump.location = (-40, -120)
            bump.inputs["Strength"].default_value = 0.10 if kind in ("granite", "concrete") else 0.04
            bump.inputs["Distance"].default_value = 0.010
            nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        elif kind == "glass":
            if "IOR" in bsdf.inputs:
                bsdf.inputs["IOR"].default_value = 1.52
            if "Coat Weight" in bsdf.inputs:
                bsdf.inputs["Coat Weight"].default_value = 0.72
            if "Coat Roughness" in bsdf.inputs:
                bsdf.inputs["Coat Roughness"].default_value = 0.03

        elif kind == "glass_clear":
            # Ultra-clear museum & architectural glass (crisp specular reflection without milky frost)
            if "Alpha" in bsdf.inputs:
                bsdf.inputs["Alpha"].default_value = 0.11
            if "IOR" in bsdf.inputs:
                bsdf.inputs["IOR"].default_value = 1.52
            if "Roughness" in bsdf.inputs:
                bsdf.inputs["Roughness"].default_value = 0.015
            if "Coat Weight" in bsdf.inputs:
                bsdf.inputs["Coat Weight"].default_value = 1.0
            if "Coat Roughness" in bsdf.inputs:
                bsdf.inputs["Coat Roughness"].default_value = 0.01
            mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "OPAQUE"

        elif kind == "frosted":
            # Bright translucent frosted glass for 3 SE stairwell vertical windows (R01!)
            if "Alpha" in bsdf.inputs:
                bsdf.inputs["Alpha"].default_value = 0.78
            if "Coat Weight" in bsdf.inputs:
                bsdf.inputs["Coat Weight"].default_value = 0.35

        elif kind in ("emissive_light", "emissive_screen"):
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = spec.get("emission_color", col)
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = spec.get("emission_strength", 4.0)

        mats[key] = mat
    return mats


def _ensure_collection(name: str, parent: bpy.types.Collection) -> bpy.types.Collection:
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    c = bpy.data.collections.new(name)
    parent.children.link(c)
    return c


def _instantiate_assembler(
    asm: G.SceneAssembler,
    root_col: bpy.types.Collection,
    anchor: bpy.types.Object,
    mats: dict[str, bpy.types.Material],
) -> list[bpy.types.Object]:
    created: list[bpy.types.Object] = []
    for (col_name, part_name, mat_key), pm in asm.parts.items():
        sub_col = _ensure_collection(col_name, root_col)
        obj_name = f"{part_name}__{mat_key}"
        mesh = bpy.data.meshes.new(obj_name + "_mesh")
        mesh.from_pydata(pm.verts, [], pm.faces)
        mesh.update(calc_edges=True)

        # Assign exact metric UVMap
        if pm.face_uvs and len(pm.face_uvs) == len(mesh.polygons):
            uv_layer = mesh.uv_layers.new(name="UVMap")
            for poly, fuv in zip(mesh.polygons, pm.face_uvs):
                for li, uv in zip(poly.loop_indices, fuv):
                    uv_layer.data[li].uv = uv

        is_curved = any(
            k in part_name
            for k in ("cols", "rotunda", "ne_tower_body", "ne_tower_base", "emblem", "handles", "museum1f_curved", "museum1f_soffit", "museum1f_skirting", "museum1f_scroll", "museum1f_cove", "pendants", "downlights", "ac_grilles")
        )
        if is_curved:
            for poly in mesh.polygons:
                if abs(poly.normal.z) < 0.72:
                    poly.use_smooth = True
        mesh.materials.append(mats[mat_key])
        obj = bpy.data.objects.new(obj_name, mesh)
        if is_curved:
            mod = obj.modifiers.new(name="EdgeSplit", type="EDGE_SPLIT")
            mod.use_edge_angle = True
            mod.split_angle = math.radians(32.0)
        obj.parent = anchor
        sub_col.objects.link(obj)
        created.append(obj)
    return created


def _add_3d_text(
    col: bpy.types.Collection,
    name: str,
    text: str,
    loc: tuple[float, float, float],
    rot_euler: tuple[float, float, float],
    size: float,
    extrude: float,
    mat: bpy.types.Material,
    font_path: str | None,
    space_line: float = 1.12,
) -> bpy.types.Object:
    curve = bpy.data.curves.new(name=name + "_curve", type="FONT")
    curve.body = text
    curve.size = size
    curve.extrude = extrude
    curve.resolution_u = 4
    curve.bevel_depth = 0.006
    curve.bevel_resolution = 0
    curve.space_line = space_line
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    if font_path:
        try:
            curve.font = bpy.data.fonts.load(font_path, check_existing=True)
        except Exception as e:
            print(f"[warn] Font load failed ({font_path}): {e}")
    obj = bpy.data.objects.new(name, curve)
    obj.location = loc
    obj.rotation_euler = rot_euler
    obj.data.materials.append(mat)
    col.objects.link(obj)
    return obj


def _add_shell_signage_fonts(root_col: bpy.types.Collection, anchor: bpy.types.Object, mats: dict[str, bpy.types.Material]) -> dict:
    sign_col = _ensure_collection("08_Signage_Details", root_col)
    serif_font = _find_font(
        [
            "/System/Library/Fonts/STHeiti Medium.ttc",
            "/System/Library/Fonts/Hiragino Sans GB.ttc",
            "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc",
        ],
        "ART_COLLEGE_SERIF_FONT",
    )
    sans_font = _find_font(
        [
            "/System/Library/Fonts/STHeiti Medium.ttc",
            "/System/Library/Fonts/Hiragino Sans GB.ttc",
            "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
        ],
        "ART_COLLEGE_SANS_FONT",
    )
    x_e = P.NE_TOWER["x_east"] + 0.04
    rot_east = (math.pi * 0.5, 0.0, math.pi * 0.5)
    t1 = _add_3d_text(sign_col, "art24.sign_chenruiqiu", "陳\n瑞\n球", (x_e, 27.75, 19.40), rot_east, 1.20, 0.055, mats["sign_gold"], serif_font, space_line=1.18)
    t2 = _add_3d_text(sign_col, "art24.sign_linmanzhen", "林\n滿\n珍", (x_e, 26.25, 19.40), rot_east, 1.20, 0.055, mats["sign_gold"], serif_font, space_line=1.18)
    t3 = _add_3d_text(sign_col, "art24.sign_kanglidalou", "伉\n儷\n大\n樓", (x_e, 27.00, 13.95), rot_east, 1.26, 0.055, mats["sign_gold"], serif_font, space_line=1.18)
    for t in (t1, t2, t3):
        t.parent = anchor

    for ch, deg in zip("艺术学院", (-94.0, -88.2, -82.4, -76.6)):
        gx, gy = P.rotunda_point(P.ROTUNDA["radius"] + 0.05, deg)
        yaw = math.radians(deg + 90.0)
        to = _add_3d_text(sign_col, f"art24.sign_rotunda_{ch}", ch, (gx, gy, 21.68), (math.pi * 0.5, 0.0, yaw), 1.12, 0.045, mats["sign_white"], sans_font)
        to.parent = anchor

    bpy.ops.object.select_all(action="DESELECT")
    font_objs = [o for o in sign_col.objects if o.type == "FONT"]
    if font_objs:
        for o in font_objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = font_objs[0]
        bpy.ops.object.convert(target="MESH")
    return {"serif": serif_font, "sans": sans_font}


def _audit_and_export(out_dir: Path, stem: str, export_glb: bool = True) -> dict:
    scene = bpy.context.scene
    total_verts = 0
    total_tris = 0
    non_finite = 0
    degenerate = 0
    lo = [1e9, 1e9, 1e9]
    hi = [-1e9, -1e9, -1e9]
    mesh_count = 0

    for obj in scene.objects:
        if obj.type != "MESH":
            continue
        mesh_count += 1
        me = obj.data
        me.calc_loop_triangles()
        mw = obj.matrix_world
        total_verts += len(me.vertices)
        total_tris += len(me.loop_triangles)
        for v in me.vertices:
            co = mw @ v.co
            if not (math.isfinite(co.x) and math.isfinite(co.y) and math.isfinite(co.z)):
                non_finite += 1
            else:
                for i in range(3):
                    lo[i] = min(lo[i], co[i])
                    hi[i] = max(hi[i], co[i])
        for lt in me.loop_triangles:
            if lt.area < 1e-10:
                degenerate += 1

    out_dir.mkdir(parents=True, exist_ok=True)
    blend_path = out_dir / f"{stem}.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

    glb_path = out_dir / f"{stem}.glb"
    glb_bytes = 0
    if export_glb:
        bpy.ops.export_scene.gltf(
            filepath=str(glb_path),
            export_format="GLB",
            export_yup=True,
            export_apply=True,
            export_materials="EXPORT",
            export_extras=True,
        )
        glb_bytes = glb_path.stat().st_size if glb_path.exists() else 0

    res = {
        "stem": stem,
        "mesh_objects": mesh_count,
        "vertices": total_verts,
        "triangles": total_tris,
        "non_finite_vertices": non_finite,
        "degenerate_triangles": degenerate,
        "bounds_local_min": [round(x, 4) for x in lo],
        "bounds_local_max": [round(x, 4) for x in hi],
        "size_m": [round(hi[i] - lo[i], 4) for i in range(3)],
        "blend_path": str(blend_path),
        "blend_bytes": blend_path.stat().st_size,
        "blend_sha256": _sha256_file(blend_path),
        "glb_path": str(glb_path) if export_glb else None,
        "glb_bytes": glb_bytes,
        "glb_sha256": _sha256_file(glb_path) if export_glb else None,
        "pass": (non_finite == 0 and degenerate == 0 and total_tris > 0),
    }
    if not res["pass"]:
        raise RuntimeError(f"Audit failed for {stem}: non_finite={non_finite}, degenerate={degenerate}")
    return res


def _new_empty_scene() -> bpy.types.Scene:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    return scene


def _make_anchor(name: str, meta: dict, col: bpy.types.Collection) -> bpy.types.Object:
    anchor = bpy.data.objects.new(name, None)
    anchor.empty_display_type = "ARROWS"
    anchor.empty_display_size = 2.5
    for k, v in meta.items():
        anchor[f"wushan_{k}"] = json.dumps(v, ensure_ascii=False) if isinstance(v, (list, tuple, dict)) else str(v)
    col.objects.link(anchor)
    return anchor


def build_all_r2(out_dir: Path, export_glb: bool = True) -> dict:
    all_specs = {}
    all_specs.update(P.MATERIALS)
    all_specs.update(IP.INTERIOR_MATERIALS)

    # 1. Standalone Upgraded Shell v2
    scene = _new_empty_scene()
    mats = _make_materials(all_specs)
    shell_col = _ensure_collection("ArtCollege_LS027_Shell_v2", scene.collection)
    shell_anchor = _make_anchor("LS027_ArtCollege_Shell_Anchor", P.META, shell_col)
    shell_asm = G.build_scene(include_fallback_glyphs=False)
    _instantiate_assembler(shell_asm, shell_col, shell_anchor, mats)
    fonts = _add_shell_signage_fonts(shell_col, shell_anchor, mats)
    shell_audit = _audit_and_export(out_dir, "art_college_ls027_shell_v2", export_glb=export_glb)

    # 2. Standalone Detachable Interior v2 (exact same local origin (0,0,0)!)
    scene = _new_empty_scene()
    mats = _make_materials(all_specs)
    int_col = _ensure_collection("ArtCollege_LS027_Interior_v2", scene.collection)
    int_anchor = _make_anchor("LS027_ArtCollege_Interior_Anchor", IP.INTERIOR_META, int_col)
    int_asm = IG.build_interior_scene()
    _instantiate_assembler(int_asm, int_col, int_anchor, mats)
    interior_audit = _audit_and_export(out_dir, "art_college_ls027_interior_v2", export_glb=export_glb)

    # 3. Combined Shell v2 + Detachable Interior v2 (cleanly separated top-level collections!)
    scene = _new_empty_scene()
    mats = _make_materials(all_specs)
    shell_col = _ensure_collection("ArtCollege_LS027_Shell_v2", scene.collection)
    shell_anchor = _make_anchor("LS027_ArtCollege_Shell_Anchor", P.META, shell_col)
    _instantiate_assembler(shell_asm, shell_col, shell_anchor, mats)
    _add_shell_signage_fonts(shell_col, shell_anchor, mats)

    int_col = _ensure_collection("ArtCollege_LS027_Interior_v2", scene.collection)
    int_anchor = _make_anchor("LS027_ArtCollege_Interior_Anchor", IP.INTERIOR_META, int_col)
    _instantiate_assembler(int_asm, int_col, int_anchor, mats)
    combined_audit = _audit_and_export(out_dir, "art_college_ls027_combined_v2", export_glb=export_glb)

    report = {
        "schema": 2,
        "builder": "blender_bpy_r2",
        "blender_version": bpy.app.version_string,
        "fonts": fonts,
        "shell_meta": P.META,
        "interior_meta": IP.INTERIOR_META,
        "artifacts": {
            "shell_v2": shell_audit,
            "interior_v2": interior_audit,
            "combined_v2": combined_audit,
        },
        "pass": bool(shell_audit["pass"] and interior_audit["pass"] and combined_audit["pass"]),
    }
    audit_path = out_dir / "blender_audit_r2.json"
    audit_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return report


def main() -> None:
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    out = Path(args[0]).expanduser().resolve() if args else (Path.cwd() / ".wushan-run/build")
    build_all_r2(out, export_glb=("--no-glb" not in args))


if __name__ == "__main__":
    main()
