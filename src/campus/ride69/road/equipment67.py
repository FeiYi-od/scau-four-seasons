# SPDX-License-Identifier: GPL-3.0-only
"""Road-edge context near the bend. Masks only two generic procedural lamp posts
on the lane copy. The neutral steel cabinet and the two actual upright silhouettes
are estimated from the profile seen at 12:11.3, not brand/usage identifications.
"""

import bpy as b, bmesh
from math import sin, cos, atan2, pi
from mathutils import Vector as V
from street66 import Build, finish
from world66 import hit
from camera66 import Track
import profile67 as k

Z = V((0, 0, 1))


def prune(w, c, x, y):
    removed = 0
    for o in [o for o in w.s.objects if o.type == "MESH" and o.name.startswith("行道路灯")]:
        if not o.data.is_editable or o.library:
            continue
        bm = bmesh.new()
        bm.from_mesh(o.data)
        try:
            gone = set()
            for v in bm.verts:
                p = o.matrix_world @ v.co - c
                u = p @ x
                r = p @ y
                if (7.95 < u < 8.51 and 1.76 < r < 3.12) or (
                    9.26 < u < 10.60 and -7.32 < r < -6.53
                ):
                    gone.add(v)
            # Only remove when two complete known procedural components are found.
            if not len(gone):
                continue
            if len(gone) != 48 or any(
                e.other_vert(v) not in gone for v in gone for e in v.link_edges
            ):
                print("EQUIP67 skip unrecognised standard posts", len(gone))
                continue
            new = o.data.copy()
            removed += len(gone)
            bmesh.ops.delete(bm, geom=list(gone), context="VERTS")
            bm.to_mesh(new)
            new.update()
            o.data = new
        finally:
            bm.free()
    return removed


def apply(w):
    if w.key != "lane" or "equipment67" in w.report:
        return
    tr = Track(w)
    c, _ = tr.at(k.CHAIN)
    _, hd = tr.at(k.CHAIN - 3)
    x = V((cos(hd), sin(hd), 0.0))
    y = V((x.y, -x.x, 0.0))
    c.z = hit(w.road, c.x, c.y)
    hidden = prune(w, c, x, y)

    def obj(n):
        return next(o for o in w.extra.objects if o.name.startswith(n))

    paving = obj("扬子江路 · 转角随形路缘")
    bank = obj("扬子江路 · 矮墙后的起伏坡地")

    def base(u):
        p = c + x * u
        a = (tr.at(k.CHAIN + u)[0] - c) @ y
        h = a + 5.5
        for _ in range(17):
            z = (a + h) * 0.5
            t = p + z * y
            if hit(w.road, t.x, t.y) != None:
                a = z
            else:
                h = z
        return p + y * a

    def down(o, q):
        p = q.copy()
        p.z = hit(o, q.x, q.y)
        assert abs(p.z - c.z) < 2.0, list(p)
        return p

    def site(p):
        return [round((p - c) @ a, 4) for a in (x, y, Z)]

    a = 14.92
    x1 = (base(a + 0.15) - base(a - 0.15)).normalized()
    y1 = x1.cross(Z)
    O = down(paving, base(a) + y * 0.391)
    ang = atan2(x1.y, x1.x)
    iron = finish("灰面箱 · 退光拉丝", (0.329, 0.322, 0.301), 0.475, 0.67, 0.087)
    pale = finish("雾银顶沿", (0.472, 0.461, 0.428), 0.39, 0.64, 0.081)
    dark = finish("下沿和胶脚", (0.059, 0.057, 0.051), 0.662, 0.32, 0.186)
    slots = finish("器具内侧", (0.023, 0.022, 0.021), 0.72, 0.18, 0.163)
    zinc = finish("旧灰杆 · 镀锌", (0.315, 0.335, 0.297), 0.482, 0.49, 0.103)
    white = finish("白漆杆 · 下段刷白", (0.563, 0.557, 0.522), 0.472, 0.108, 0.117)
    g = Build(w)

    # Short end faces the person approaching. Neutral fittings, no guessed text or stickers.
    def bx(i, j, k, l, r, h, mat):
        g.box(O + x1 * i + y1 * j + Z * k, (l, r, h), mat, ang)

    for i in (-0.244, 0.244):
        for j in (-0.15, 0.15):
            q = down(paving, O + x1 * i + y1 * j)
            g.rod(q - Z * 0.009, O + x1 * i + y1 * j + Z * 0.139, 0.036, dark, 12, 0.027)
    bx(0, 0, 0.096, 0.583, 0.39, 0.055, dark)
    bx(0, 0, 0.436, 0.584, 0.396, 0.626, iron)
    for i in (-1, 1):
        bx(i * 0.295, 0.0, 0.481, 0.012, 0.388, 0.699, iron)
        for j in (-1, 1):
            bx(i * 0.287, j * 0.184, 0.793, 0.041, 0.034, 0.148, pale)
        bx(0.147 * i, -0.199, 0.435, 0.284, 0.009, 0.592, iron)
        bx(0.147 * i, -0.052, 0.785, 0.211, 0.014, 0.079, slots)
    bx(0, -0.202, 0.434, 0.0085, 0.004, 0.58, dark)
    bx(0, 0.026, 0.791, 0.552, 0.034, 0.133, dark)
    bx(0.0, 0.0, 0.845, 0.626, 0.428, 0.027, dark)
    bx(0, 0, 0.869, 0.628, 0.429, 0.028, pale)
    bx(0, 0.111, 0.891, 0.393, 0.174, 0.015, iron)
    ob = g.done("扬子江路 · 银灰箱和落地胶脚", 0.0031)
    g = Build(w)

    def support(t, offset, h, r, m):
        p = down(bank, base(t) + offset * y)
        g.rod(p - Z * 0.118, p + Z * 0.081, r * 1.86, dark, 18)
        g.rod(p + 0.061 * Z, p + Z * h, r, m, 18, r * 0.681)
        g.rod(p - Z * 0.033, p + Z * 0.933, r * 1.034, white, 18, r * 0.957)
        for z0 in (0.076, 0.414, h - 0.059):
            g.rod(p + z0 * Z, p + (z0 + 0.015) * Z, r * (0.82 if z0 > 1 else 1.104), zinc, 18)
        return p

    # Projected pole spacing follows the surveyed edge instead of keeping its image-plane angle.
    p = support(15.608, 1.696, 5.19, 0.0465, white)
    p2 = support(16.812, 1.287, 6.32, 0.058, zinc)
    fp = p + 3.659 * Z
    arm = fp - 1.546 * y1
    g.rod(fp + 0.059 * y1, arm, 0.0415, white, 12, 0.029)
    g.rod(fp + Z * 0.024, fp - Z * 0.188, 0.067, white, 16)
    for r in (0.33, 0.742, 1.14):
        g.rod(fp - (r + 0.027) * y1, fp - r * y1, 0.0475, white, 14)
        g.rod(fp - (r + 0.011) * y1, fp - (r + 0.011) * y1 + Z * 0.156, 0.012, white)
    g.box(arm + 0.002 * Z, (0.091, 0.151, 0.102), zinc, ang)
    box = p + 0.159 * y1 + 2.769 * Z
    g.box(box, (0.218, 0.212, 0.425), white, ang)
    g.box(box - 0.112 * x1, (0.011, 0.198, 0.407), pale, ang)
    for i in (-1, 1):
        a = box + i * Z * 0.153
        g.rod(a, a - y1 * 0.194, 0.018, zinc)
        g.rod(a - y1 * 0.159, a - y1 * 0.159 + Z * 0.038, 0.0565, zinc, 16)
    g.done("扬子江路 · 坡脚双杆与灰白箱体", 0.0022)
    w.report["equipment67"] = dict(
        bin=site(O),
        white=site(p),
        zinc=site(p2),
        legacy_vertices_removed=hidden,
        source="BV18EcFzPEE3 at 12:11.3. Estimated fittings at bend relative to model curb.",
        surveyed=False,
    )
    b.context.view_layer.update()
