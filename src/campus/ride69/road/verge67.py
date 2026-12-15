# SPDX-License-Identifier: GPL-3.0-only
"""Yangtze Rd. at teaching block 2. R67 close-up options, geometric, all camera independent.
In hump67.py add 'import verge67', replace surface(w) body with 'return verge67.surface(w)',
and after p.z=(rear+front)*.5+... insert 'pitch=verge67.contact(w,p,yaw,v,pitch)'.
w.road, w.ground, w.level remain the actual sector meshes and axis samples.
The shape and heights are editable estimates. Never claim field dimensions from this model.
"""

from math import sin, cos, pi, radians as rad, hypot
from random import Random
import bpy as b, bmesh
from mathutils import Vector as V, Matrix as M, Euler, Quaternion
from world66 import hit
from street66 import Build, finish, scatter, leafmaterials
from surface66 import Graph
import profile67 as k
from camera66 import Track

Z = V((0.0, 0.0, 1.0))


def clamp(t):
    return min(1.0, max(0.0, t))


def ease(a, b, t):
    f = clamp((t - a) / (b - a))
    return f * f * (3.0 - 2.0 * f)


def cut_dashes(w, tr, cen, X, Y):
    # Remove only generated dashes on the examined piece of this one roadway, never a shared data block.
    count = 0
    for o in list(w.s.objects):
        if o.type != "MESH" or o.hide_render or not o.name.startswith("中心虚线"):
            continue
        bm = bmesh.new()
        bm.from_mesh(o.data)
        drop = []
        for f in bm.faces:
            c = o.matrix_world @ f.calc_center_median()
            u = (c - cen).dot(X)
            if not -13.4 < u < 28.0:
                continue
            p, angle = tr.at(k.CHAIN + u)
            if hypot(c.x - p.x, c.y - p.y) > 1.30:
                continue
            z = hit(w.road, c.x, c.y)
            if z is None or abs(z - c.z) > 0.044:
                continue
            drop.append(f)
        if drop:
            bmesh.ops.delete(bm, geom=drop, context="FACES")
            if o.data.users > 1:
                o.data = o.data.copy()
            count += len(drop)
            bm.to_mesh(o.data)
            o.data.update()
        bm.free()
    return count


def lime(label, amber, scar=None):
    """Broad random repairs with smaller aggregate; no independent white glitter."""
    g = Graph("教二 · " + label)
    base = g.noise(2.19, 3, 0.34)
    pores = g.noise(29.0, 2, 0.11)
    grit = g.noise(113.0, 2, 0.10)
    under = g.col(
        "MIX", (0.102, 0.096, 0.085, 1), (0.214, 0.203, 0.178, 1), g.rem(base, 0.24, 0.77)
    )
    under = g.col("MULTIPLY", under, g.rem(pores, 0.18, 0.82, 0.79, 1.21))
    if amber:
        c = g.col(
            "MIX", (0.454, 0.281, 0.062, 1), (0.818, 0.573, 0.177, 1), g.rem(base, 0.21, 0.81)
        )
        flake = g.op(
            "ADD", g.op("MULTIPLY", pores, 0.41), g.op("ADD", base, g.op("MULTIPLY", grit, 0.21))
        )
        strength = g.rem(flake, 0.475 + 0.075 * amber, 0.710 + 0.075 * amber, 0.056, 0.962)
        if scar is not None:
            distance = g.node("VectorMath", -1530)
            distance.operation = "DISTANCE"
            g.L(g.xyz, distance.inputs[0])
            distance.inputs[1].default_value = scar
            border = g.op("ADD", distance.outputs[1], g.rem(pores, 0.29, 0.73, -0.034, 0.019))
            strength = g.op("MULTIPLY", strength, g.rem(border, 0.081, 0.186, 0.139, 1.0))
        under = g.col("MIX", under, c, strength)
    g.bsdf("Base Color", under)
    g.bsdf("Roughness", g.rem(base, 0.21, 0.76, 0.42 if amber else 0.54, 0.77 if amber else 0.86))
    g.bsdf("Normal", g.normal(grit, 0.00043, 0.103, g.normal(pores, 0.00063, 0.138)))
    if amber:
        g.m.diffuse_color = (0.61, 0.395, 0.109, 1.0)
    else:
        g.m.diffuse_color = (0.174, 0.168, 0.153, 1.0)
    return g.m


def grass():
    g = Graph("坡脚 · 枯绿相间的草地")
    a = g.noise(0.53, 5, 0.27)
    y = g.noise(5.07, 4, 0.46)
    z = g.noise(42.0, 2, 0.11)
    col = g.col("MIX", (0.032, 0.048, 0.015, 1), (0.182, 0.179, 0.065, 1), g.rem(a, 0.27, 0.69))
    col = g.col("MIX", col, (0.158, 0.082, 0.033, 1), g.rem(y, 0.51, 0.77, 0.015, 0.51))
    g.bsdf("Base Color", g.col("MULTIPLY", col, g.rem(z, 0.15, 0.84, 0.69, 1.34)))
    g.bsdf("Roughness", 0.933)
    g.bsdf("Normal", g.normal(z, 0.006, 0.29, g.normal(y, 0.037, 0.41)))
    g.m.diffuse_color = (0.112, 0.126, 0.038, 1)
    return g.m


def settle(w, o):
    """Full tyre-circle support is below in contact()."""
    b.context.view_layer.update()
    return o


def surface(w):
    assert w.key == "lane"
    if hasattr(w, "ramp"):
        return w.ramp
    tr = Track(w)
    cen, _ = tr.at(k.CHAIN)
    _, hd = tr.at(k.CHAIN - 3)
    X = V((cos(hd), sin(hd), 0))
    Y = V((X.y, -X.x, 0))

    def along(u, v):
        return cen + X * u + Y * v

    def h(u, v):
        p = along(u, v)
        return hit(w.road, p.x, p.y)

    def pt(u, v, dz):
        p = along(u, v)
        z = hit(w.road, p.x, p.y)
        assert z != None, (u, v)
        p.z = z + dz
        return p

    edge_cache = {}

    def edge(u, sign=1):
        if (u, sign) in edge_cache:
            return edge_cache[(u, sign)]
        ref = tr.at(k.CHAIN + u)[0]
        v = (ref - cen).dot(Y)
        assert h(u, v) is not None, (u, v)
        a = 0.0
        c = 5.40
        for _ in range(17):
            md = 0.5 * (a + c)
            if h(u, v + md * sign) is None:
                c = md
            else:
                a = md
        nv = v + (a - 0.005) * sign
        edge_cache[(u, sign)] = nv
        return nv

    dash = cut_dashes(w, tr, cen, X, Y)
    rng = Random(671211)
    # Physical stepped texture boundaries. The longitudinal seam is the local origin of the painted intervals.
    a = Build(w)
    m = [
        lime("灰集料", 0),
        lime("旧黄标", 1),
        lime("磨耗", 2),
        finish("中缝 · 砂砾", (0.065, 0.062, 0.048), 0.87, 0, 0.24),
        lime("黄漆残迹", 3),
    ]
    us = -0.42 * k.HALF
    vs = (tr.at(k.CHAIN + us)[0] - cen).dot(Y)
    scar = pt(us, vs + 0.80 * (edge(us) - vs), k.road(us))
    m.append(lime("右端 · 圆形磨耗", 2, scar))
    n = 192
    profile = []
    for i in range(n + 1):
        u = k.HALF * (i * 2 / n - 1)
        fall = ease(-0.09, -k.HALF, u)
        lo = edge(u, -1) + 0.022
        hi = edge(u) - 0.025
        # Observed centre joint and four paint intervals, not parking-lot modular strips.
        a0 = (tr.at(k.CHAIN + u)[0] - cen).dot(Y)
        mid = a0 + 0.007 * sin(11.05 * u) + 0.0052 * sin(27 * u + 1.14)
        left = mid - lo
        right = hi - mid
        mask = [
            lo,
            mid - left * 0.704,
            mid - left * 0.49,
            mid - left * 0.231,
            mid - left * 0.022,
            mid - 0.0084,
            mid + 0.0084,
            mid + right * 0.242,
            mid + right * 0.499,
            mid + right * 0.748,
            mid + right * (0.926 + 0.020 * fall),
            mid + right * (0.944 + 0.052 * fall),
            hi,
        ]
        # Irregular road wear, fixed across time and equal on both sides of a joint.
        for j in (1, 2, 3, 4, 7, 8, 9, 10, 11):
            mask[j] -= (
                {
                    1: 0.13,
                    2: 0.17,
                    3: 0.17,
                    4: 0.175,
                    7: 0.165,
                    8: 0.17,
                    9: 0.155,
                    10: 0.143,
                    11: 0.139,
                }[j]
                * (i / n)
                * right
            )
            mask[j] += (
                0.008 * sin(24 * u + 2.1 * j)
                + 0.0043 * sin(57 * u + 0.81 * j)
                + rng.uniform(-0.0032, 0.0032)
            )
        mask[11] = min(hi - 0.014, mask[11])
        mask[10] = min(mask[11] - 0.016, mask[10])
        assert min(b - a for a, b in zip(mask, mask[1:])) > 0.006, (i, mask)
        profile.append((u, mask))
    # More than one longitudinal strip per paint field, so the pavement crossfall stays intact.
    for j, slot in enumerate([0, 2, 0, 2, 0, 3, 0, 1, 0, 5, 4, 0]):
        fine = 1 if j in (5, 10) else 6
        vs = []
        faces = []
        for i, (u, mask) in enumerate(profile):
            for q in range(fine + 1):
                v = mask[j] + (mask[j + 1] - mask[j]) * (q / fine)
                vs.append(pt(u, v, k.road(u) + 0.00045))
            if i:
                start = (i - 1) * (fine + 1)
                for r in range(start, start + fine):
                    faces.append((r, r + 1, r + fine + 2, r + fine + 1))
        a.add(vs, faces, m[slot], True)
    # Faded butt joint at the two edges, matching the underlying crossfall.
    for sign in (-1, 1):
        u = sign * k.HALF
        vs = []
        fs = []
        for j in range(91):
            v = (edge(u, -1) + 0.041) * (1 - j / 90) + (edge(u) - 0.041) * (j / 90)
            for dx in (0.002, 0.011):
                vs.append(pt(u + sign * dx, v, 0.00068))
            if j:
                x = j * 2
                fs.append((x - 2, x, x + 1, x - 1) if sign > 0 else (x - 2, x - 1, x + 1, x))
        a.add(vs, fs, m[3], False)
    # Joint is a strip on the roadway, not a row of protruding rods.
    for sign in (-1, 1):
        vs = []
        fs = []
        for j in range(144 if sign == 1 else 96):
            u = sign * (k.HALF + 0.012 + 0.130 * j)
            base = (tr.at(k.CHAIN + u)[0] - cen).dot(Y)
            v = (
                base
                + 0.008 * sin(2.02 * u)
                + 0.0048 * sin(11.1 * u + 1.7)
                + 0.0019 * sin(57.42 * u)
            )
            r = 0.0057 + 0.00154 * sin(5 * u + 0.2)
            for v2 in (v - r, v + r):
                vs.append(pt(u, v2, 0.00082))
            if j:
                i = j * 2
                fs.append((i - 2, i - 1, i + 1, i) if sign > 0 else (i - 2, i, i + 1, i - 1))
        a.add(vs, fs, m[3], False)
    ob = w.ramp = a.done("教二西侧 · 连续隆起 · 四段残留黄漆")
    ob["来源"] = (
        "BV18EcFzPEE3 12:10.500–12:11.500 / OSM 6508613048 候选。高、纵深、坡脚构造为估算。"
    )
    ob["yellow_sections"] = 4
    ob["黄漆总纵深_米"] = 2 * k.PAINT_HALF
    ob["实际建模隆起纵深_米"] = 2 * k.RISE_HALF
    ob["单侧过渡长度_米"] = k.RISE_HALF - k.CROWN_HALF
    ob["说明"] = (
        "黄漆 1.8 米，宽顶 1.068 米，两侧各用 0.346 米起落，坡顶高 0.06 米。为设计估计，未实测。"
    )
    R = kerb(w, tr, edge, pt, Y, rng)
    lo, hi = profile[n // 2][1][0], profile[n // 2][1][-1]
    w.report["speedbump"] = {
        **k.check(),
        "chainage": k.CHAIN,
        "center": list(pt(0, 0, 0)),
        "render_span": [lo, hi],
        "field_measurement": False,
        "yellow": 4,
        "verge": R,
        "old_dash_faces_removed": dash,
    }
    return settle(w, ob)


def kerb(w, tr, edge, pt, Y, rng):
    tile = Build(w)
    wall = Build(w)
    soil = Build(w)
    fallen = Build(w)
    blocks = [
        finish(
            "浅灰块材 " + str(i + 1),
            (0.311 + 0.015 * i, 0.294 + 0.013 * i, 0.268 + 0.013 * i),
            0.828,
            0,
            0.25,
        )
        for i in range(5)
    ]
    grout = finish("砖隙 · 暗砂", (0.103, 0.093, 0.071), 0.93, 0, 0.26)
    stone = finish("老路缘 · 灰石", (0.241, 0.227, 0.211), 0.88, 0, 0.245)

    def toes():
        g = Graph("坡脚 · 灰粉刷与旧水痕")
        t = g.noise(1.84, 4, 0.24)
        n = g.noise(27.0, 2, 0.15)
        v = g.v("MULTIPLY", g.xyz, (2.55, 1.97, 0.34))
        run = g.noise(2.91, 4, 0.18, v)
        col = g.col("MIX", (0.233, 0.228, 0.206, 1), (0.504, 0.491, 0.467, 1), g.rem(t, 0.22, 0.77))
        col = g.col("MIX", col, (0.082, 0.085, 0.053, 1), g.rem(run, 0.56, 0.78, 0.0, 0.53))
        g.bsdf("Base Color", col)
        g.bsdf("Roughness", 0.874)
        g.bsdf("Normal", g.normal(n, 0.0018, 0.22))
        g.m.diffuse_color = (0.38, 0.36, 0.33, 1.0)
        return g.m

    concrete = toes()
    # All parts follow the same sampled edge. The kerb travels past the bend.
    N = 103
    d = 0.305

    def station(j):
        u = -12.2 + d * j
        v = edge(u)
        anchor = pt(u, v, 0.0)
        return u, v, anchor

    pts = [station(j) for j in range(N + 1)]

    def pos(j, t, a, h):
        p = pts[j][2].lerp(pts[j + 1][2], t)
        p += Y * a
        p.z += h
        return p

    def box(buf, j, t0, t1, x0, x1, z0, z1, mat):
        # Local frame is left handed, so top is +right x +forward.
        corners = [
            pos(j, t, a, h) for h in (z0, z1) for t, a in ((t0, x0), (t0, x1), (t1, x1), (t1, x0))
        ]
        buf.add(
            corners,
            ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)),
            mat,
        )

    for i in range(N):
        box(tile, i, 0, 1, -0.018, 0.711, -0.098, 0.071, grout)
        box(tile, i, 0.003, 0.997, -0.016, 0.103, 0.040, 0.098 + (0.00091 * sin(i * 0.22)), stone)
        for j in range(3):
            t = 0.105 + j * 0.200
            zz = 0.096 + j * 0.0016 + rng.uniform(-0.003, 0.0024)
            box(tile, i, 0.009, 0.991, t, t + 0.195, 0.059, zz, rng.choice(blocks))
        # The wall is set well into the ground and runs out into the flatter portion of the verge.
        u, v, a = pts[i]
        hm = 0.130 + 0.207 * ease(-12, -9, u) * (1 - ease(12.9, 17.25, u))
        box(wall, i, 0.0, 1, 0.699, 0.857, -0.145, hm, concrete)
    tile.done("扬子江路 · 转角随形路缘和窄铺砖", 0.002)
    wall.done("教二 · 湿痕坡脚与转角低墙", 0.0024)
    # End taper keeps the footpath clear where the verified view ends.
    sm = grass()
    vs = []
    fs = []
    q = 29
    for i, (u, v, a) in enumerate(pts):
        front = ease(-12.1, -9.5, u) * (1 - ease(12.65, 17.02, u))
        for j in range(q + 1):
            r = j / q
            rd = 5.43 * r
            p = a + Y * (0.791 + rd)
            gz = hit(w.ground, p.x, p.y, a.z - 0.225)
            h0 = 0.077 + 0.196 * front
            tuft = (
                0.047 * sin(u * 0.81 + rd * 0.41)
                + 0.022 * cos(1.26 * rd - 0.511 * u)
                + 0.014 * sin(4.2 * rd - 1.98 * u)
            )
            first = a.z + h0 + front * (0.386 * rd + tuft * ease(0.0, 0.8, rd))
            fade = (
                (1.0 - ease(2.46, 5.39, rd)) * (1 - ease(16.15, 19.07, u)) * ease(-12.14, -11.3, u)
            )
            p.z = gz - 0.035 + fade * (first - gz + 0.035)
            vs.append(p)
            if i and j:
                h = len(vs) - 1
                fs.append((h - q - 2, h - q - 1, h, h - 1))
    soil.add(vs, fs, sm, True)
    bank = soil.done("扬子江路 · 矮墙后的起伏坡地")
    b.context.view_layer.update()
    # Seed grass on the new ground and bed folded leaves close to the kerb. No generated image elements.
    if hasattr(w, "eco"):
        for _ in range(126):
            i = rng.randint(4, 91)
            r = rng.uniform(0.14, 3.61)
            p = pos(i, rng.random(), 0.86 + r, 0.0)
            z = hit(bank, p.x, p.y)
            base = hit(w.ground, p.x, p.y)
            if z is not None and base is not None and z > base + 0.086:
                w.eco.at(
                    "l" if rng.random() < 0.114 else "g",
                    p.x,
                    p.y,
                    z - 0.011,
                    rng.uniform(0.134, 0.38),
                )
    ms = leafmaterials()
    for j in range(84):
        i = rng.randint(3, N - 2)
        x = rng.uniform(0.132, 0.67) if j % 3 else -rng.uniform(0.08, 0.40)
        a = pos(i, rng.random(), x, 0.0)
        if x > 0:
            z = hit(next(o for o in w.extra.objects if "转角随形路缘" in o.name), a.x, a.y)
        else:
            z = hit(w.road, a.x, a.y)
        if z is None or (x < 0 and abs(pts[i][0]) < k.HALF + 0.45):
            continue
        scatter(fallen, ms, rng, (a.x, a.y, z + 0.0017), rng.uniform(0.59, 1.14))
    fallen.done("教二 · 路缘卷叶")
    return {
        "courses": 3,
        "segments": N,
        "extent_m": [pts[0][0], pts[-1][0]],
        "edge_limits": [round(min(v for _, v, _ in pts), 3), round(max(v for _, v, _ in pts), 3)],
        "surveyed": False,
    }


def contact(w, p, yaw, v, pitch):
    """Solve for hub height and chassis pitch on the actual mesh. No image or camera corrections.
    A two-wheel meridian model. Small steering, crossfall and displacement from the head axis matter.
    """
    l = float(w.desc["wheelbase"])
    r = float(w.desc["radius"])
    head = V(w.desc["head"])
    axis = V(w.desc["steer_axis"])
    turn = Quaternion(axis, rad(v["steer_deg"]))

    # Solve in the tangent plane of the front or rear tyre. The front steers about the true head axis.
    def residual(T, sign):
        def gap(ang):
            q = V((sign * 0.5 * l + r * sin(ang), 0, r * (1 - cos(ang))))
            if sign > 0:
                q = head + turn @ (q - head)
            a = T @ q
            base = hit(w.road, a.x, a.y)
            return a.z - max(base, hit(w.ramp, a.x, a.y, base))

        a, c = -0.50, 0.50
        for _ in range(14):
            m1 = (a * 2 + c) / 3
            m2 = (a + 2 * c) / 3
            if gap(m1) < gap(m2):
                c = m2
            else:
                a = m1
        return gap((a + c) * 0.5)

    for _ in range(2):
        T = (
            M.Translation(p)
            @ Euler((rad(-0.32 * v["steer_deg"]), -pitch, yaw)).to_matrix().to_4x4()
        )
        ef = residual(T, 1)
        er = residual(T, -1)
        p.z -= (ef + er) * 0.5
        pitch -= (ef - er) / (l * cos(pitch))
    return pitch
