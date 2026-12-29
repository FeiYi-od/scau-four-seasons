# SPDX-License-Identifier: GPL-3.0-only
"""启林南运动场西直道、环跑道与 D 区 · Blender 5.2 / metres.

Coordinates are shared with the rostrum. The centre is (49.08, 0, 0).
The two straight sections and 36.5-m radius are design dimensions. The
position of ancillary marks, sprint run-outs and the throwing sector
corners is inferred from the video rather than a survey. No photographs
are projected or embedded. The parent project supplies the football pitch.
"""

from math import sin, cos, pi, asin, hypot
from pathlib import Path
from importlib.util import spec_from_file_location, module_from_spec
import bpy


def _helpers():
    spec = spec_from_file_location("_stand_paving", Path(__file__).resolve().with_name("paving_worn.py"))
    m = module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


P = _helpers()
CX = 49.08
H = 42.195
R = 36.50
L = 1.22
RO = R + 8 * L
EDGE = RO + 0.62
RED = R - 0.54
WEST = CX - EDGE
SOUTH, NORTH = -55.2, 61.0
PAINT = 0.00058
SLOT_X = 2.60
SEAM = 2.70


def xy(end, r, a):
    """West tangent to east tangent of either D."""
    return (CX - r * cos(a), end * (H + r * sin(a)))


class Geo(P.Geo):
    def flat(self, points, z=0.0, idx=0):
        a, b, c = points[:3]
        if (b[0] - a[0]) * (c[1] - a[1]) < (b[1] - a[1]) * (c[0] - a[0]):
            points = points[::-1]
        self.top(points, z, idx)

    def rim(self, a, b, depth=-0.08, idx=0):
        self.face(self.ring([a, b], depth, (0, 0)) + self.ring([b, a], 0, (0, 0)), idx)

    def slot(self, outline, idx=2):
        self.flat(outline, -0.022, idx)
        for a, b in zip(outline, outline[1:] + outline[:1]):
            self.rim(b, a, -0.022, idx)

    def line(self, a, b, width, idx=0, z=PAINT):
        dx = b[0] - a[0]
        dy = b[1] - a[1]
        k = width / (2 * hypot(dx, dy))
        u, v = -dy * k, dx * k
        self.flat(
            [(a[0] - u, a[1] - v), (b[0] - u, b[1] - v), (b[0] + u, b[1] + v), (a[0] + u, a[1] + v)], z, idx
        )

    def disc(self, x, y, r, z, idx=0):
        self.flat([(x + r * cos(k * pi / 96), y + r * sin(k * pi / 96)) for k in range(192)], z, idx)


def rubber(name, colours, white=False):
    # Preserve the neighbouring silicone granule shading and pore structure.
    mat = P.epdm(white)
    mat.name = name
    ramp = next(n for n in mat.node_tree.nodes if n.type == "VALTORGB")
    assert len(ramp.color_ramp.elements) == len(colours)
    for el, col in zip(ramp.color_ramp.elements, colours):
        el.color = P.lin(col)
    return mat


def drainage(g, xa, xb, ys, yn):
    n = round((yn - ys) / 0.37)
    for j in range(n):
        y = ys + (yn - ys) / n * (j + 0.5)
        a = ys + (yn - ys) * j / n
        b = ys + (yn - ys) * (j + 1) / n
        g.rect(xa, xb, a, y - 0.052, 0)
        g.slot(P.rectangle(xa, xb, y - 0.052, y + 0.052))
        g.rect(xa, xb, y + 0.052, b, 0)


def lanes(base, centre, marks):
    # Shared arcs are sampled on the drain endpoints. Both adjoining
    # surfaces use the same angles. Every drain is an actual 22-mm pocket.
    gutter = R - 0.269
    ga, gb = gutter - 0.0085, gutter + 0.0085
    for k in [-1, 1]:
        x1, x2 = sorted((CX + k * RED, CX + k * ga))
        base.rect(x1, x2, -H, H, 0.0)
        x1, x2 = sorted((CX + k * ga, CX + k * gb))
        drainage(base, x1, x2, -H, H)
        x1, x2 = sorted((CX + k * gb, CX + k * RO))
        base.rect(x1, x2, -H, H, 0.0)
        for i in range(9):
            x = CX + k * (R + i * L)
            marks.rect(x - 0.025, x + 0.025, -H, H, PAINT)
    centre.rect(CX - RED, CX + RED, -H, H, 0.0)
    # In the footage the drain follows the sprint extension while the
    # outer racing line turns inwards at the western tangent.
    base.rect(WEST, SLOT_X - 0.0085, SOUTH, NORTH, 0.0)
    base.rect(SLOT_X + 0.0085, SEAM, SOUTH, NORTH, 0.0)
    drainage(base, SLOT_X - 0.0085, SLOT_X + 0.0085, SOUTH, NORTH)
    base.rect(SEAM, CX - RO, -H, H, 0.0)
    base.rim((WEST, NORTH), (WEST, SOUTH))
    east = 2 * CX - SLOT_X
    base.rect(CX + RO, east - 0.0085, -H, H, 0.0)
    base.rect(east + 0.0085, CX + EDGE, -H, H, 0.0)
    drainage(base, east - 0.0085, east + 0.0085, -H, H)
    # Small transverse slots just behind the start line.
    for i in range(28):
        px = CX - RO + 0.15 + i * 0.347
        base.rect(px - 0.049, px + 0.049, 59.23, 59.248, 0.00029, 2)
    base.rim((CX + EDGE, -H), (CX + EDGE, H))
    for end in (-1, 1):
        extent = (NORTH if end > 0 else -SOUTH) - H
        limit = asin(extent / RO)
        # Perforations stop one half-pitch from the diameter.
        nd = round(pi * gutter / 0.37)
        pitch = pi / nd
        ts = [0.0, limit, pi]
        for j in range(nd):
            ts.extend((j * pitch + 0.5 * pitch - 0.052 / gutter, j * pitch + 0.5 * pitch + 0.052 / gutter))
        ts = sorted(set(ts))

        def out(t, extension):
            h = RO * sin(t)
            if extension:
                return (SEAM, end * (H + h))
            u = limit + (t - limit)
            # Start the extra outer border exactly on the end cut line.
            t0 = asin(extent / EDGE)
            a = t0 + (u - limit) * (pi - t0) / (pi - limit)
            return xy(end, EDGE, a)

        e0 = out(limit, False)
        e1 = (WEST, e0[1])
        base.rim(e0, e1) if end == 1 else base.rim(e1, e0)
        for a, b in zip(ts, ts[1:]):
            pa = lambda r: xy(end, r, a)
            pb = lambda r: xy(end, r, b)

            def band(r0, r1):
                return [pa(r0), pa(r1), pb(r1), pb(r0)]

            centre.flat([(CX, end * H), pa(RED), pb(RED)])
            base.flat(band(RED, ga))
            angle = (a + b) / 2
            if abs(angle % pitch - 0.5 * pitch) < 0.052 / gutter:
                verts = band(ga, gb)
                base.slot(verts if end < 0 else verts[::-1])
            else:
                base.flat(band(ga, gb))
            base.flat(band(gb, RO))
            ext = b <= limit
            oa, ob = out(a, ext), out(b, ext)
            base.flat([pa(RO), oa, ob, pb(RO)])
            if not ext:
                if end > 0:
                    base.rim(ob, oa)
                else:
                    base.rim(oa, ob)
            for i in range(9):
                r = R + i * L
                marks.flat(band(r - 0.025, r + 0.025), PAINT)


def finish_marks(g):
    # Finish on the west straight. The painted numerals are laid out for
    # the west stands. The shorter line on its approach is visible at 87 s.
    finish = -H
    start = finish + 100.0
    for y in (finish, start):
        g.rect(CX - RO, CX - R, y - 0.025, y + 0.025, PAINT + 0.00025)
    for i in range(9):
        x = CX - R - i * L
        if i in (0, 8):
            g.rect(x - 0.023, x + 0.023, H, start, PAINT + 0.00014)
        else:
            for k in range(10):
                a = H + k * 1.39
                g.rect(x - 0.023, x + 0.023, a, a + 0.69, PAINT + 0.00014)
        for y in (-26.65, 3.35, 24.50):
            g.rect(x - 0.112, x + 0.112, y - 0.012, y + 0.012, PAINT + 0.0003, 1 if y < 0 else 0)
    for i in range(8):
        r0 = R + i * L
        centre = CX - r0 - 0.5 * L
        g.rect(centre - 0.425, centre + 0.425, finish + 1.249, finish + 1.279, PAINT + 0.00022)
        # Measurement line 30 cm in lane one and 20 cm for the others.
        measured = r0 + (0.20 if i else 0.30)
        delta = measured - (R + 0.30)

        def mark(end, advance, c=0):
            t = advance / measured
            if end > 0:
                t = pi - t
            p = lambda s: xy(end, r0 + s, t)
            if c:
                g.line(p(0.079), p(L - 0.14), 0.031, 1, PAINT + 0.00038)
                # Outward arrows mark the exchange line on the bend.
                left, right = p(L - 0.18), p(L - 0.058)
                g.flat(
                    [
                        right,
                        (left[0] + sin(t) * 0.086, left[1] + end * cos(t) * 0.086),
                        (left[0] - sin(t) * 0.086, left[1] - end * cos(t) * 0.086),
                    ],
                    PAINT + 0.00039,
                    1,
                )
            else:
                g.line(p(0.025), p(L - 0.025), 0.05, 0, PAINT + 0.00026)

        if i:
            mark(-1, 2 * pi * delta)
        mark(1, pi * delta)
        if i:
            mark(-1, pi * delta + 0.005 * delta * delta)
        for end in (-1, 1):
            for d in (11.15, 39.30, 67.44, 95.5):
                mark(end, d + (1 if end > 0 else 2) * pi * delta * (1 - d / 117), 1)
            for sign in (-1, 1):
                y = end * H - sign * 7.5
                x = centre if end < 0 else 2 * CX - centre
                if abs(y) < H:
                    g.rect(x - 0.582, x - 0.465, y - 0.02, y + 0.02, PAINT + 0.00048, 1)
                    g.rect(x + 0.465, x + 0.582, y - 0.02, y + 0.02, PAINT + 0.00048, 1)
    # Curved shared start: points having equal tangent distance to the
    # reference inner path (the involute of a circle).
    for end in (-1, 1):
        former = None
        for j in range(97):
            u = ((RO / R) ** 2 - 1.0) ** 0.5 * j / 96
            r = R * (1 + u * u) ** 0.5
            phi = u - asin(u * R / r)
            if end > 0:
                phi = pi - phi
            centre = xy(end, r, phi)
            pair = [(centre[0] + d * sin(u), centre[1] - d * cos(u)) for d in (-0.020, 0.020)]
            if former:
                g.flat([former[0], former[1], pair[1], pair[0]], PAINT + 0.0006, 0)
            former = pair
    # Dashes visible approaching the eastern end of the south curve.
    for i in range(5):
        x = CX + RO - 1.2 * i
        for j in range(14):
            y = -H - 6.5 + 0.72 * j
            g.rect(x - 0.025, x + 0.025, y, y + 0.235, PAINT + 0.00087, 1)
        g.rect(x - 0.25, x + 0.025, -H - 6.5, -H - 6.45, PAINT + 0.0009, 1)


def numbers(parent, mat):
    # Use Blender's built-in vector outlines. Convert once to standard
    # geometry so the saved file needs no custom fonts or external assets.
    for i in range(8):
        text = bpy.data.curves.new("道次字模", "FONT")
        text.body = str(i + 1)
        text.align_x = "CENTER"
        text.align_y = "CENTER"
        text.size = 1.0
        text.resolution_u = 14
        text.offset = 0.012
        text.fill_mode = "FRONT"
        o = bpy.data.objects.new("道次", text)
        parent.objects.link(o)
        bpy.context.view_layer.update()
        mesh = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.curves.remove(text)
        assert len(mesh.polygons) > 0
        mesh.name = "西直道白漆 · 第 %d 道" % (i + 1)
        x0, x1 = min(v.co.x for v in mesh.vertices), max(v.co.x for v in mesh.vertices)
        y0, y1 = min(v.co.y for v in mesh.vertices), max(v.co.y for v in mesh.vertices)
        for v in mesh.vertices:
            px = (v.co.x - (x0 + x1) * 0.5) * (0.263 if i == 0 else 0.492) / (x1 - x0)
            py = (v.co.y - (y0 + y1) * 0.5) * 0.711 / (y1 - y0)
            v.co = (py, -px, 0.0)
        mesh.materials.append(mat)
        mesh.update()
        glyph = bpy.data.objects.new(mesh.name, mesh)
        glyph.location = (CX - R - (i + 0.5) * L, -H + 0.682, PAINT + 0.00024)
        parent.objects.link(glyph)
        north = bpy.data.objects.new("百米起点 · 第 %d 道" % (i + 1), mesh)
        north.location = (glyph.location.x, 100.0 - H - 0.691, PAINT + 0.00024)
        north.rotation_euler.z = -pi / 2
        north.scale.x = 1.32
        parent.objects.link(north)


def throws():
    # Two opposite grass sectors on the southern D at 111–116 s; the
    # intervening clear surface remains red. The north D cover is separate.
    g = Geo()
    for sign in (-1, 1):
        x = CX + 20.55 * sign
        g.flat([(x, -57.5), (CX + sign * 2.85, -55.15), (CX + sign * 3.17, -66.25)], 0.003, 0)
        g.disc(x, -57.5, 1.112, 0.004, 1)
        g.disc(x, -57.5, 1.071, 0.005, 2)
    patch = P.Surface("南半圆 · 斑驳草扇")
    blade = patch.noise(270.0, detail=1.65)
    tint = patch.ramp(
        patch.noise(0.78, 0.72, 6.0),
        [(0.22, "695837"), (0.42, "777437"), (0.58, "657033"), (0.81, "35452b")],
    )
    turf = patch.finish(patch.combine(tint, blade, "MULTIPLY", 0.54), blade, 0.82, 0.008)
    edge = P.stone("投掷区 · 深灰压边", "37393b", "4a4c4e")
    disk = rubber("投掷区 · 深蓝盘面", ["192033", "202841", "27334d", "32405e", "435371", "5e7395"])
    return g.mesh("南 D 区 · 草扇及圆盘", [turf, edge, disk])


def cover():
    # At 00:10.5 the blue equipment cover stands clear of the ground.
    # Its folded gable, vertical seams and small wheels are visible from the gate.
    g = Geo()

    def box(x1, x2, y1, y2, z1, z2, k):
        pts = P.rectangle(x1, x2, y1, y2)
        lo = g.ring(pts, z1, (0, 0))
        hi = g.ring(pts, z2, (0, 0))
        g.face(hi, k)
        g.face(lo[::-1], k)
        for j in range(4):
            g.face((lo[j - 1], lo[j], hi[j], hi[j - 1]), k)

    def quad(a, b, c, d, k):
        first = len(g.v)
        g.v.extend((a, b, c, d))
        g.face(list(range(first, first + 4)), k)

    box(-1.85, 1.85, -2.95, 2.95, 0.008, 0.73, 4)
    box(-1.98, 1.98, -3.01, 3.01, 0.147, 0.217, 3)
    for sign in (-1, 1):
        x = sign * 1.96
        y = sign * 3.00
        box(x - 0.016, x + 0.016, -3.01, 3.01, 0.20, 1.235, 0)
        box(-1.96, 1.96, y - 0.016, y + 0.016, 0.20, 1.235, 0)
        for i in range(21):
            a = -1.96 + i * 0.196
            box(a - 0.012, a + 0.012, y - 0.029, y + 0.029, 0.2, 1.235 + 0.31 * (1 - abs(a) / 1.96), 1)
        verts = [(-1.96, y, 1.23), (0, y, 1.55), (1.96, y, 1.23)]
        start = len(g.v)
        g.v.extend(verts)
        g.face([start, start + 1, start + 2][::sign], 0)
        for i in range(31):
            b = -3 + i * 0.2
            box(x - 0.032, x + 0.032, b - 0.011, b + 0.011, 0.20, 1.24, 1)
        x = 2.08 * sign
        # Both leaves overlap a narrow ridge cap. The fascia has depth on all sides.
        for z in [0, -0.034]:
            quad((0, -3.12, 1.56 + z), (x, -3.12, 1.223 + z), (x, 3.12, 1.223 + z), (0, 3.12, 1.56 + z), 2)
        quad((x, -3.12, 1.223), (x, 3.12, 1.223), (x, 3.12, 1.189), (x, -3.12, 1.189), 1)
        for e in [-3.12, 3.12]:
            quad((0, e, 1.56), (x, e, 1.223), (x, e, 1.189), (0, e, 1.526), 1)
        for i in range(31):
            b = i * 0.2 - 3.0
            quad(
                (0, b - 0.007, 1.573),
                (x, b - 0.007, 1.236),
                (x, b + 0.007, 1.236),
                (0, b + 0.007, 1.573),
                1,
            )
        for e in [-2.88, 2.88]:
            u = sign * 1.92
            box(u - 0.025, u + 0.025, e - 0.031, e + 0.031, 0.056, 0.152, 3)
            rings = []
            for side in [-1, 1]:
                rings.append(list(range(len(g.v), len(g.v) + 18)))
                g.v.extend(
                    (u + side * 0.03, e + 0.065 * cos(pi * j / 9), 0.065 + 0.065 * sin(pi * j / 9))
                    for j in range(18)
                )
            a, b = rings
            g.face(a[::-1], 3)
            g.face(b, 3)
            for j in range(18):
                g.face((a[j - 1], a[j], b[j], b[j - 1]), 3)
    box(-0.042, 0.042, -3.133, 3.133, 1.556, 1.58, 2)
    mats = []
    for name, c, metal in [
        ("防护罩蓝灰板", "4c78aa", 0.27),
        ("蓝色折边", "365f95", 0.31),
        ("浅蓝顶板", "93b5cd", 0.28),
        ("底框脚轮", "2e3440", 0.25),
        ("落地海绵垫", "223b61", 0.0),
    ]:
        m = P.Surface(name)
        m.shader.inputs["Metallic"].default_value = metal
        m.shader.inputs["Roughness"].default_value = 0.53 if metal else 0.84
        color = m.ramp(m.noise(3.8), [(0.16, c), (0.85, c)])
        mats.append(m.finish(color, m.noise(73.0), 0.12, 0.00023))
    return g.mesh("北 D 区 · 蓝色活动防护罩与落地垫", mats)


def build():
    # Use the existing authored west apron, including the individual
    # concrete reliefs and grouted bed. Replace just its two study surfaces,
    # which only continued to the edge of the three original camera views.
    collection = P.build()
    collection.name = "启林南 · 400 米环道与西侧铺装"
    original = next(o for o in collection.objects if o.name.startswith("蓝色跑道 · 八道"))
    blue, white, well = list(original.data.materials)
    turf = next(o for o in collection.objects if o.name.startswith("跑道内沿 · 足球场草坪"))
    for ob in (original, turf):
        old = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
        if not old.users:
            bpy.data.meshes.remove(old)
    red = rubber("D 区 · 朱红胶粒", ["601d19", "812321", "9e2d28", "b9372c", "d74936", "e2744c"])
    gold = rubber("跑道 · 麦黄色辅助标线", ["a07b30", "c79938", "e9c054", "f1d68f"], True)

    def add(name, mesh):
        ob = bpy.data.objects.new(name, mesh)
        collection.objects.link(ob)
        return ob

    base = Geo()
    centre = Geo()
    marks = Geo()
    stagger = Geo()
    lanes(base, centre, marks)
    finish_marks(stagger)
    allrubber = add("400 米跑道 · 八道与排水", base.mesh("蓝色场地", [blue, white, well]))
    allrubber["直道_m"] = 2 * H
    allrubber["内沿半径_m"] = R
    allrubber["首道测量线_m"] = 4 * H + 2 * pi * (R + 0.3)
    allrubber["场心_xy_m"] = [CX, 0.0]
    allrubber["尺寸说明"] = "道宽 1.22 m，部分辅助标线与设备参照手持录像估计，非实测。"
    add("南北 D 区 · 红色 EPDM", centre.mesh("整片底胶", [red]))
    add("闭合分道线 · 9 环", marks.mesh("连续白色道漆", [white]))
    add("径赛 · 错位起跑、终点与交接标记", stagger.mesh("径赛标记", [white, gold]))
    add("南半圆 · 投掷区", throws())
    pad = add("北半圆 · 蓝色活动防护罩与落地垫", cover())
    pad.location = (36.15, 62.55, 0.0)
    numbers(collection, white)
    return collection


if __name__ == "__main__":
    track = build()
    print("Track objects", len(track.objects), "Measured lane", 4 * H + 2 * pi * (R + 0.30))
