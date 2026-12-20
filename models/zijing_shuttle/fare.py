# SPDX-License-Identifier: GPL-3.0-only
"""Graphic fare placards. All QR payloads are offline demo text only.

One card faces each passenger. Use a two-digit local seat index, with the
driver excluded. Positions and styling are illustrative, not a fare system.
"""

from functools import lru_cache

from fare_codes import MATRICES
from seats import ROWS


@lru_cache(None)
def caption():
    """Convert one line of local CJK lettering to a reusable outline."""
    import bpy
    from legends import resolve_font

    data = bpy.data
    font = data.fonts.load(str(resolve_font("simhei.ttf")))
    shape = data.curves.new("Card.Caption", "FONT")
    shape.font = font
    shape.body = "扫码乘车"
    shape.resolution_u = 3
    shape.align_x = "CENTER"
    shape.align_y = "CENTER"
    shape.extrude = 0.005
    ob = data.objects.new("Fare.Caption", shape)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    mesh = data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    verts = [tuple(v.co) for v in mesh.vertices]
    faces = [tuple(p.vertices) for p in mesh.polygons]
    data.objects.remove(ob, do_unlink=True)
    data.meshes.remove(mesh)
    data.curves.remove(shape)
    data.fonts.remove(font)
    mid = [(min(col) + max(col)) / 2 for col in zip(*verts)]
    return [tuple((v[i] - mid[i]) * 0.012 for i in range(3)) for v in verts], faces


def build(g):
    teal = g.material("fare_teal", "#066c68", 0.41)
    white = g.material("fare_white", "#fffaf0", 0.48)
    ink = g.material("fare_ink", "#081a23", 0.65)
    gold = g.material("fare_gold", "#ffbb4b", 0.38)
    trim = g.material("fare_clip", "#494e50", 0.34, 0.52)
    # A cross rail above knee level at the reverse-facing bench.
    g.rod("Fare.Rail", trim, (-0.680, 2.635, 1.250), (0.680, 2.635, 1.250), 0.013, 16)
    n = 0
    for row in range(6):
        for x in (0.42, 0, -0.42):
            if row == 0 and x > 0:
                continue
            n += 1
            if row == 0 and x == 0:
                x = -0.053  # clear the instrument hood
            reverse = row == 5
            sign = -1 if reverse else 1
            y, z = (
                (2.614, 1.248)
                if reverse
                else ((-2.209, 0.999) if not row else (ROWS[row - 1] + 0.299, 1.085))
            )

            # Positive local u goes to the viewer's right.
            def xyz(u, v, d):
                return (x - u * sign, y + d * sign, z + v)

            def panel(label, key, u, v, d, w, h, t):
                g.box("Fare." + label, key, xyz(u, v, d), (w, t, h))

            def stamp(label, key, u, v, d, w, h):
                loc = [
                    xyz(u + du * w / 2, v + dv * h / 2, d)
                    for du, dv in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
                ]
                g.mesh("Fare." + label, key, loc, [(0, 1, 2, 3)])

            if row == 0:
                for s in (-1, 1):
                    g.rod(
                        "Fare.Post",
                        trim,
                        xyz(0.043 * s, -0.114, -0.012),
                        xyz(0.043 * s, 0.006, -0.006),
                        0.004,
                        10,
                    )
                    g.box("Fare.Foot", trim, xyz(0.043 * s, -0.079, -0.027), (0.016, 0.081, 0.009))
            elif reverse:
                panel("Clamp", trim, 0, 0, -0.010, 0.084, 0.022, 0.017)
            else:
                for s in (-1, 1):
                    panel("Clip", trim, s * 0.044, 0, -0.024, 0.009, 0.068, 0.041)
            panel("Case", trim, 0, 0, 0, 0.156, 0.101, 0.007)
            panel("Sticker", teal, 0, 0, 0.0038, 0.152, 0.097, 0.001)
            stamp("Paper", white, -0.0315, 0, 0.00445, 0.081, 0.081)
            stamp("Band", gold, 0.042, 0.034, 0.00449, 0.054, 0.003)
            label, faces = caption()
            g.mesh(
                "Fare.Caption",
                white,
                [xyz(u + 0.041, v - 0.028, d + 0.00468) for u, v, d in label],
                faces,
            )
            for u in (-0.072, 0.072):
                for v in (-0.044, 0.044):
                    g.rod("Fare.Screw", trim, xyz(u, v, 0.0042), xyz(u, v, 0.0052), 0.00145, 8)
            # Black modules sit on white with a four-module quiet zone.
            pitch = 0.00272
            for r, bits in enumerate(MATRICES[n - 1]):
                col = 0
                while col < 21:
                    if not bits & (1 << (20 - col)):
                        col += 1
                        continue
                    start = col
                    while col < 21 and bits & (1 << (20 - col)):
                        col += 1
                    stamp(
                        f"QR{n:02}",
                        ink,
                        -0.0315 + ((start + col) * 0.5 - 10.5) * pitch,
                        (10 - r) * pitch,
                        0.00460,
                        pitch * (col - start),
                        pitch,
                    )
            # White two-digit display. All plates use the matching seat index.
            for ix, digit in enumerate(f"{n:02}"):
                x0 = 0.041 + (ix - 0.5) * 0.024
                bars = (
                    "abcdef",
                    "bc",
                    "abdeg",
                    "abcdg",
                    "bcfg",
                    "acdfg",
                    "acdefg",
                    "abc",
                    "abcdefg",
                    "abcdfg",
                )
                for bar in bars[int(digit)]:
                    u, v = {
                        "a": (0, 1),
                        "b": (1, 0.5),
                        "c": (1, -0.5),
                        "d": (0, -1),
                        "e": (-1, -0.5),
                        "f": (-1, 0.5),
                        "g": (0, 0),
                    }[bar]
                    w, h = (0.0036, 0.0145) if u else (0.0158, 0.0036)
                    stamp("Index", white, x0 + u * 0.009, 0.0075 + v * 0.018, 0.00461, w, h)
    assert n == len(MATRICES) == 17
