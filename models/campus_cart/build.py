# SPDX-License-Identifier: GPL-3.0-only
"""Construct a portable, textured Blender scene and a prop-only GLB."""

from pathlib import Path
import json
import sys
from math import radians

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import cart
import setting


def collection(scene, name):
    coll = bpy.data.collections.new(name)
    scene.collection.children.link(coll)
    return coll


def pivot(coll, name, loc=(0, 0, 0), parent=None):
    ob = bpy.data.objects.new(name, None)
    coll.objects.link(ob)
    ob.location = loc
    ob.empty_display_size = 0.045
    ob.parent = parent
    return ob


def material(k, flat=False):
    color, rough, metal = (cart.FINISH | setting.SURFACES)[k]
    mat = bpy.data.materials.new(k)
    if not mat.node_tree:
        mat.use_nodes = True
    p = mat.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = color + (1.0,)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    mat.diffuse_color = color + (1.0,)
    mat.metallic = metal
    mat.roughness = rough
    if not flat:
        setting.texture(mat, k, color)
    return mat


def populate(group, coll, materials, default, mounts=None, outdoor=None):
    for (part, k), (vs, fs) in group.groups.items():
        if k not in materials:
            materials[k] = material(k)
        tag = part + "." + k
        me = bpy.data.meshes.new(tag)
        parent = (mounts or {}).get(part, default)
        if parent != default and parent.name.startswith(("Hub.", "Basket.")):
            delta = parent.location
            vs = [Vector(p) - delta for p in vs]
        me.from_pydata(vs, [], fs)
        me.update()
        if me.validate():
            raise ValueError(tag)
        ob = bpy.data.objects.new(tag, me)
        coll.objects.link(ob)
        ob.parent = parent
        me.materials.append(materials[k])
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        me.set_sharp_from_angle(angle=radians(44))
        if part in ("Paving", "Kerb", "Treads") or part.endswith(".Plate"):
            bevel = ob.modifiers.new("Rounded edges", "BEVEL")
            bevel.width = {"Paving": 0.0024, "Kerb": 0.003, "Treads": 0.0008}.get(part, 0.00065)
            bevel.segments = 3
            bevel.harden_normals = True
        if outdoor is not None:
            for prop in ("hide_render", "hide_viewport"):
                setting.switch(ob, prop, not outdoor, outdoor)


def vehicle(scene, materials):
    body = collection(scene, "01 · 黑色购物车")
    root = pivot(body, "Campus-Cart")
    root["units"] = "metres"
    root["forward"] = "+X"
    root["dimensions"] = "Approximate, from one photograph"
    flap = pivot(body, "Basket.rear", (-0.183, 0, 0.771), root)
    flap["axis"] = "Y"
    g = cart.Parts()
    cart.frame(g)
    cart.basket(g)
    populate(g, body, materials, root, {"Flap.mesh": flap, "Flap.frame": flap})
    wheels = collection(scene, "02 · 万向轮")
    for k, (x, y, deg) in cart.PIVOTS.items():
        swivel = pivot(wheels, "Swivel." + k, (0.001 * x, 0.001 * y, 0), root)
        swivel.rotation_euler.z = radians(deg)
        swivel["axis"] = "Z"
        rolling = pivot(wheels, "Hub." + k, (-0.025, 0, 0.038), swivel)
        rolling["radius_m"] = 0.038
        rolling["axis"] = "Y"
        g = cart.Parts()
        cart.caster(g, k)
        populate(g, wheels, materials, swivel, {k + ".Tire": rolling})
    return root


def surroundings(scene, materials):
    yard = collection(scene, "03 · 地砖、道路与井盖")
    g = cart.Parts()
    setting.pavers(g)
    setting.hatch(g)
    populate(g, yard, materials, None, outdoor=True)
    studio = collection(scene, "04 · 棚拍")
    g = cart.Parts()
    g.slab(
        "Studio", "Studio", [(-45000, -45000), (45000, -45000), (45000, 45000), (-45000, 45000)], -55, 0
    )
    populate(g, studio, materials, None, outdoor=False)
    rig = collection(scene, "05 · 四个机位")
    setting.lighting(scene, rig)
    setting.cameras(scene, rig)


def configure(scene):
    scene.name = "华农 · 校园购物车"
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.length_unit = "METERS"
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 512
    scene.cycles.adaptive_threshold = 0.004
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.denoising_use_gpu = False
    scene.render.resolution_x = 3840
    scene.render.resolution_y = 2400
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.filepath = "//renders/Campus-Cart_"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0.15
    scene.frame_set(1)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                space = area.spaces.active
                space.overlay.show_overlays = False
                space.shading.color_type = "MATERIAL"
                space.shading.show_cavity = True
                space.region_3d.view_perspective = "CAMERA"
                space.region_3d.view_camera_zoom = 8


def stats(root):
    bpy.context.view_layer.update()
    meshes = [ob for ob in root.children_recursive if ob.type == "MESH"]
    vertices, triangles = 0, 0
    bottom, top = [10.0] * 3, [-10.0] * 3
    for ob in meshes:
        me = ob.data
        vertices += len(me.vertices)
        triangles += len(me.loop_triangles)
        if any(face.area < 1e-12 for face in me.polygons):
            raise ValueError("Degenerate face in " + ob.name)
        matrix = ob.matrix_world
        for v in me.vertices:
            p = matrix @ v.co
            for i in range(3):
                bottom[i] = min(bottom[i], round(p[i], 6))
                top[i] = max(top[i], round(p[i], 6))
    assert abs(bottom[2]) < 0.00001
    return dict(
        meshes=len(meshes),
        vertices=vertices,
        triangles=triangles,
        bounds_m=[bottom, top],
        estimate=True,
    )


def export(root, path):
    active = [root, *root.children_recursive]
    bare = {k: material(k, True) for k in cart.FINISH}
    for ob in active:
        ob.select_set(True)
        if ob.type == "MESH":
            me = ob.data
            me.materials[0] = bare[me.materials[0].name]
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_extras=True,
        export_animations=False,
    )


def main():
    assert bpy.app.background and not bpy.data.filepath and "--factory-startup" in sys.argv
    args = sys.argv[sys.argv.index("--") + 1 :]
    out = Path(args[0]).resolve()
    out.mkdir(exist_ok=True, parents=True)
    base = out / "Campus-Cart"
    for suffix in (".glb", ".blend", ".json"):
        if base.with_suffix(suffix).exists():
            raise FileExistsError(base.with_suffix(suffix))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    materials = {}
    root = vehicle(scene, materials)
    surroundings(scene, materials)
    configure(scene)
    data = stats(root)
    summary = json.dumps(data, indent=2)
    if (ROOT / "README.md").is_file():
        bpy.data.texts.new("说明.md").write((ROOT / "README.md").read_text(encoding="utf8"))
    bpy.data.texts.new("Campus-Cart.json").write(summary)
    base.with_suffix(".json").write_text(summary, encoding="utf8")
    bpy.ops.wm.save_as_mainfile(filepath=str(base.with_suffix(".blend")), compress=True)
    if "--glb" in args:
        export(root, base.with_suffix(".glb"))
    print("Cart built", data, flush=True)


if __name__ == "__main__":
    main()
