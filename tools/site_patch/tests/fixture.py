# SPDX-License-Identifier: GPL-3.0-only
"""In-process fixtures. Never run against an author's or distributor's master file."""
import sys
from pathlib import Path

import bpy

mode, dest = sys.argv[sys.argv.index("--") + 1:]
assert not Path(dest).exists()


def make_base():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "小试场"
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = .01
    wing = bpy.data.collections.new("楼")
    scene.collection.children.link(wing)

    def mesh(name, x, z, width, group, data=None):
        if data is None:
            data = bpy.data.meshes.new(name)
            data.from_pydata([(0, 0, 0), (width, 0, 0), (width, width, 0), (0, width, 0)],
                             [], [(0, 1, 2, 3)])
        o = bpy.data.objects.new(name, data)
        o.location = (x, 0, z)
        group.objects.link(o)
        return o

    root = bpy.data.objects.new("门厅基准", None)
    scene.collection.objects.link(root)
    root.location = (12300, 0, -500)
    root.rotation_euler.z = .23
    porch = mesh("门厅", 0, 85, 330, wing)
    porch.parent = root
    porch["wushan_id"] = "test.floor"
    mesh("邻楼", 13000, -415, 330, scene.collection, porch.data)
    mesh("道路", 11800, -505, 1800, scene.collection)
    mesh("远楼", 35000, 0, 1600, scene.collection)


if mode == "fixture":
    make_base()
else:
    assert bpy.data.filepath.endswith("site.blend")
    obj = next(o for o in bpy.data.objects if o.get("wushan_patch_role") == "edit"
               and o.name in {"门厅", "HZ55｜亭中石案 · 圆桌"})
    if mode == "edit":
        top = max(v.co.z for v in obj.data.vertices)
        unit = bpy.context.scene.unit_settings.scale_length
        for v in obj.data.vertices:
            if v.co.z >= top - .008/unit:
                v.co.z += .015/unit
        obj.data.update()
        obj.location.x += .055/unit
    elif mode == "scale":
        obj.scale *= 100
    elif mode == "axis":
        obj.rotation_euler.x += 1.57079632679
    elif mode == "units":
        bpy.context.scene.unit_settings.scale_length *= 100
    elif mode == "copy":
        bpy.context.scene.collection.objects.link(obj.copy())
    elif mode == "lost":
        bpy.data.objects.remove(obj, do_unlink=True)
    elif mode == "reference":
        next(o for o in bpy.data.objects if o.get("wushan_patch_role") == "reference").location.x += .5
    else:
        raise ValueError(mode)
bpy.ops.wm.save_as_mainfile(filepath=dest, compress=True, relative_remap=True)
