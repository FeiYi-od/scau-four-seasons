# SPDX-License-Identifier: GPL-3.0-only
"""Plant meshes reused from the Qilin South track study. Units are metres.
Source vegetation prototypes are from models/wushan_gates.
Only the observed canopies are used here.
"""

import importlib.util
import sys
from math import cos, sin
from pathlib import Path
from random import Random

import bpy
import numpy as np
from common import mat
from mathutils import Euler, Vector


def _load(name):
    p = Path(__file__).resolve().parents[4] / "models" / "wushan_gates" / (name + ".py")
    spec = importlib.util.spec_from_file_location("_stand_" + name, p)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


_geom = _load("geometry")
Geometry = _geom.Geometry
_original = sys.modules.get("geometry")
sys.modules["geometry"] = _geom
try:
    trees = _load("trees")
finally:
    if _original is None:
        del sys.modules["geometry"]
    else:
        sys.modules["geometry"] = _original


def leaf_material():
    m = mat("小叶榕与常绿乔木", "#557536", 0.49)
    nt = m.node_tree
    p = nt.nodes.get("Principled BSDF")
    p.inputs["Specular IOR Level"].default_value = 0.33
    color = nt.nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Chlorophyll"
    color.location = (-480, 215)
    nt.links.new(color.outputs[0], p.inputs["Base Color"])
    trans = nt.nodes.new("ShaderNodeBsdfTranslucent")
    trans.location = (26, -285)
    nt.links.new(color.outputs[0], trans.inputs[0])
    mix = nt.nodes.new("ShaderNodeMixShader")
    mix.location = (302, 115)
    mix.inputs[0].default_value = 0.398
    nt.links.new(p.outputs[0], mix.inputs[1])
    nt.links.new(trans.outputs[0], mix.inputs[2])
    out = nt.nodes.get("Material Output")
    out.location = (536, 100)
    nt.links.new(mix.outputs[0], out.inputs[0])
    return m


def mesh(name, v, f, material, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(v, [], f)
    data.materials.append(material)
    data.update()
    if smooth:
        data.polygons.foreach_set("use_smooth", np.ones(len(f), dtype=np.bool_))
    return data


def sapling(index, leaf, bark, hedge=False):
    """Reuse the campus sweep skeleton; batch a pruned spray mesh per LOD."""
    rng = Random(8113 + index)
    raw = Geometry()
    if hedge:
        trees.shrub(raw, 0, 0, 0, 2.0, 1.7, 350 + index)
    else:
        trees.tree(raw, 0, 0, 0, 10.0, 3.5, 300 + index)

    def bake(v, f, m, name):
        return mesh(name, v, f, m, True)

    v, f = [], []
    for verts, faces in raw.buffers.values():
        k = len(v)
        v.extend(verts)
        f.extend(tuple(k + i for i in p) for p in faces)
    wood = bake(v, f, bark, "复用行道树 · 根与枝")
    v = []
    f = []
    col = []
    rgba = [
        (0.031, 0.091, 0.036, 1),
        (0.06, 0.159, 0.046, 1),
        (0.10, 0.202, 0.052, 1),
        (0.19, 0.257, 0.076, 1),
    ]
    family = (0.85, 1.22, 0.76, 1.08, 0.97, 0.92, 0.71)[index % 7]

    def add(q, c):
        v.append(q)
        col.append((c[0] * family, c[1] * family, c[2] * family, 1))

    # On the distant crown retain individual keeled leaves on non-coplanar sprays.
    for kind, id_, p, sc, rot in raw.crowns:
        shape = Euler(rot).to_matrix()
        center = Vector(p)
        for j in range(11):
            az = 2.4 * j + rng.uniform(-0.23, 0.23)
            r = rng.uniform(0.54, 1.03) if j < 8 else rng.uniform(0.18, 0.48)
            rise = rng.uniform(0.05, 0.59) if j < 8 else rng.uniform(0.63, 0.89)
            axis = Vector((cos(az) * r * sc[0], sin(az) * r * sc[1], rise * sc[2]))
            shade = rng.choice((0, 0, 0, 1, 1, 2))
            for i in range(12 if hedge else 10):
                u = (i + 0.8) / 11.0
                a = az + rng.uniform(0.5, 1.46) * (1 if i % 2 else -1)
                q = center + shape @ (axis * u)
                size = rng.uniform(0.19, 0.43) * sc[0]
                d = shape @ Vector((cos(a), sin(a), rng.uniform(-0.71, 0.68))) * size
                side = (
                    shape
                    @ Vector((-sin(a), cos(a), rng.uniform(-0.32, 0.32)))
                    * size
                    * 0.46
                )
                k = len(v)
                color = rgba[min(3, shade + int(i > 6))]
                add(q, color)
                add(q + d * 0.56 - side, color)
                add(q + d + Vector((0, 0, -0.16 * size)), color)
                add(q + d * 0.56 + side, color)
                add(q + d * 0.56 + Vector((0, 0, size * 0.145)), color)
                f.extend(
                    (
                        (k, k + 1, k + 4),
                        (k + 4, k + 1, k + 2),
                        (k + 4, k + 2, k + 3),
                        (k, k + 4, k + 3),
                    )
                )
    fol = bake(v, f, leaf, "复用行道树 · 折叶")
    layer = fol.color_attributes.new(
        name="Chlorophyll", type="BYTE_COLOR", domain="POINT"
    )
    layer.data.foreach_set("color", np.array(col, dtype=np.float32).ravel())
    fol.color_attributes.active_color = layer
    return wood, fol
