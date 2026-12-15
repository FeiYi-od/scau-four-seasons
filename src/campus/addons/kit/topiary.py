# SPDX-License-Identifier: GPL-3.0-only
"""米制小灌木与绿篱。plant 生成一株，hedgerow 在局部坐标列上复用网格。

随机性由 key 或 seed 控制。只生成静态小型植被，不含风场与四季物候驱动。
"""

import random
from math import sin, cos, tau
from .forms import V, M, Z, G, D, linkcopy, matrix
from .finish60 import mat, spec


def paint():
    spec.update(
        {
            "winterberry": ("4b6323", 0.584, 0.009, "grain", 0.227),
            "bitter": ("607a32", 0.491, 0.008, "grain", 0.257),
            "osmanthus": ("2a461a", 0.546, 0, "grain", 0.19),
            "tender": ("87a442", 0.588, 0, "grain", 0.171),
            "shrub": ("335622", 0.55, 0, "grain", 0.227),
            "leafstem": ("605535", 0.811, 0, "wood", 0.282),
            "barklet": ("554732", 0.88, 0, "wood", 0.411),
            "youngleaf": ("789244", 0.62, 0, "grain", 0.18),
            "floret": ("c7b69a", 0.72, 0, "mineral", 0.146),
            "mulch": ("584839", 0.91, 0, "cement", 0.479),
        }
    )
    for k in ("winterberry", "bitter", "osmanthus", "tender", "shrub", "youngleaf"):
        m = mat(k)
        if m.get("wushan_leaf"):
            continue
        m["wushan_leaf"] = True
        nt = m.node_tree
        bs = next(k for k in nt.nodes if k.type == "BSDF_PRINCIPLED")
        lead = nt.links
        bs.inputs["Specular IOR Level"].default_value = 0.223
        bs.inputs["Coat Weight"].default_value = 0.171
        bs.inputs["Coat Roughness"].default_value = 0.393
        tr = nt.nodes.new("ShaderNodeBsdfTranslucent")
        tr.location = (580, -105)
        lead.new(bs.inputs[0].links[0].from_socket, tr.inputs[0])
        mix = nt.nodes.new("ShaderNodeMixShader")
        mix.inputs[0].default_value = 0.193
        mix.location = (797, 93)
        lead.new(bs.outputs[0], mix.inputs[1])
        lead.new(tr.outputs[0], mix.inputs[2])
        out = next(k for k in nt.nodes if k.type == "OUTPUT_MATERIAL")
        lead.new(mix.outputs[0], out.inputs[0])
        out.location = (1050, 93)


def leaf(g, p, t, el, w, l, drift, co, twist):
    u = V((cos(t) * cos(el), sin(t) * cos(el), sin(el)))
    v = V((-sin(t), cos(t), 0))
    v = v * cos(twist) + u.cross(v) * sin(twist)
    # main axis and a small rib, not connected flat planes
    c1 = p + l * (u * 0.39 + Z * 0.068)
    c2 = p + l * (u * 0.73 + Z * (0.079 - drift * 0.39))
    tip = p + l * (u - Z * drift)
    pts = [
        p,
        c1 + v * (w * 0.94) + Z * 0.0021,
        c1,
        c1 - v * w + Z * 0.0017,
        c2 + v * w * 0.65 + Z * 0.0035,
        c2,
        c2 - v * w * 0.68 + Z * 0.0027,
        tip,
    ]
    g.add(pts, [(0, 2, 1), (0, 3, 2), (1, 2, 5, 4), (2, 3, 6, 5), (4, 5, 7), (5, 6, 7)], co, True)


def plant(c, key, height=0.554, count=17):
    paint()
    g = G(c, "种植 · 黄杨原株")
    r = random.Random(4221 + int(key) * 97)
    for i in range(count):
        t = tau * i / count + r.uniform(-0.23, 0.23)
        k = (i % 7) / 7
        p = V((r.uniform(-0.057, 0.057), r.uniform(-0.077, 0.077), 0.0))
        u = V((cos(t), sin(t), 0))
        a = p + u * (0.06 + k * 0.061) + Z * (height * r.uniform(0.254, 0.442))
        q = a + u * (0.029 + 0.059 * k) + Z * (height * (0.513 - k * 0.125))
        g.tube(p, a, 0.0069, "barklet", 5, 0.0037)
        g.tube(a, q, 0.0039, "leafstem", 5, 0.0016)
        for j in range(7):
            pt = a.lerp(q, (j + 0.9) / 8.2)
            t2 = t + 2.4011 * j
            aim = (
                pt
                + V((cos(t2), sin(t2), 0.137 + r.random() * 0.467)) * r.uniform(0.047, 0.129)
                + Z * 0.032
            )
            g.tube(pt, aim, 0.00185, "leafstem", 4, 0.00112)
            for m in range(6):
                start = pt.lerp(aim, (m + 0.11) * 0.187)
                color = r.choice(
                    ["winterberry", "osmanthus", "shrub", "shrub"]
                    if j < 4
                    else ["winterberry", "shrub", "youngleaf", "bitter", "bitter"]
                    + (["tender"] if j > 5 else [])
                )
                leaf(
                    g,
                    start,
                    t2 + (-1) ** m * r.uniform(0.657, 1.441),
                    r.uniform(0.062, 0.995),
                    r.uniform(0.012, 0.024),
                    r.uniform(0.041, 0.097),
                    r.uniform(0.086, 0.363),
                    color,
                    r.uniform(-0.783, 0.784),
                )
        for j in range(7):
            leaf(
                g,
                q,
                t + 2.398 * j,
                r.uniform(0.1, 1.213),
                r.uniform(0.012, 0.019),
                r.uniform(0.061, 0.104),
                r.uniform(0.15, 0.35),
                r.choice(["tender", "bitter", "youngleaf"]),
                r.uniform(-0.984, 0.78),
            )
    return g.commit()


def hedgerow(c, T, pts, name, h=0.481, types=6, seed=818):
    if types < 1:
        raise ValueError("types must be positive")
    result = []
    r = random.Random(seed)
    samples = [plant(c, j + seed, h * r.uniform(0.912, 1.119), r.randint(13, 17)) for j in range(types)]
    for i, p in enumerate(pts):
        m = (
            T
            @ matrix(p, r.random() * tau)
            @ M.Diagonal((r.uniform(0.951, 1.25), r.uniform(0.925, 1.25), r.uniform(0.773, 1.21), 1))
        )
        result.append(linkcopy(r.choice(samples), c, m, name + " %03d" % (i + 1)))
    for o in samples:
        mesh = o.data
        D.objects.remove(o, do_unlink=True)
        if not mesh.users:
            D.meshes.remove(mesh)
    return result
