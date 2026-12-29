# SPDX-License-Identifier: GPL-3.0-only
"""Optional local print surfaces. Capture only the listed rectangles from 4K frames.

Coordinates are in the source video, clockwise from the upper left. The frame
is never scaled or used as the background. Perspective is handled by mesh UVs.
"""

import argparse
import struct
import subprocess
from pathlib import Path

# Seconds, then four pixel positions. Keep contacts and live codes outside the crops.
QUADS = {
    "fascia": (10, (678, 111), (2733, 112), (2726, 390), (685, 389)),
    "hotpot": (10, (103, 53), (491, 53), (532, 789), (150, 789)),
    # Fit the side frame to the tray rim and final printed line. Only the
    # block hidden behind the curtain in the frontal shot uses this map.
    "hotpot_side": (874, (408, 64), (618, 109), (721, 537), (520, 530)),
    "hours": (10, (2853, 52), (3253, 51), (3226, 665), (2832, 665)),
    "notice": (9, (3295, 1090), (3505, 1093), (3530, 1299), (3326, 1295)),
    "campus": (635, (2405, 926), (3018, 988), (2980, 1247), (2368, 1210)),
    "safety": (635, (3147, 1001), (3643, 1054), (3584, 1283), (3101, 1256)),
    "drinks": (25, (1118, 889), (3493, 752), (3521, 956), (1100, 1028)),
    "cups": (25, (1108, 1039), (3483, 969), (3494, 1183), (1091, 1183)),
    "chicken": (25, (2447, 1229), (3045, 1228), (3063, 1386), (2447, 1367)),
    "cola_left": (25, (1043, 640), (1484, 597), (1464, 833), (1018, 858)),
    "cola_right": (25, (2051, 524), (2699, 456), (2715, 757), (2046, 798)),
    "fresh": (25, (1359, 1215), (1755, 1216), (1730, 1344), (1346, 1338)),
    "combo": (25, (1493, 581), (2033, 522), (2029, 799), (1477, 832)),
    "plates": (25, (2712, 453), (3284, 387), (3320, 713), (2725, 757)),
    "buffet": (32, (2935, 596), (3510, 521), (3501, 649), (2926, 699)),
    "noodles": (33, (2229, 758), (2856, 654), (2851, 756), (2234, 811)),
    "rice": (156, (374, 336), (882, 331), (1007, 1404), (574, 1409)),
    # 02:40.27. Part of the upper right dish and blank margin are off frame.
    "stairmenu": ("160-08", (802, 640), (2662, -240), (3342, 1390), (412, 1660)),
    "lotus": (155, (323, 225), (680, 221), (744, 635), (354, 645)),
    "lower": (155, (1167, 218), (2355, 199), (2355, 606), (1196, 626)),
}
# The entrance release remains a valid input when the wing prints are absent.
ENTRANCE = set(QUADS)
QUADS.update(
    {
        "beef": (135, (181, 1308), (475, 1343), (451, 1458), (141, 1442)),
        "broth": (225, (612, 604), (1217, 332), (1182, 722), (574, 871)),
        "pepper": (225, (1232, 320), (1814, 94), (1810, 574), (1209, 715)),
        "trio": (225, (1866, 336), (2916, 5), (2942, 244), (1866, 524)),
        "lotus_l": (250, (630, 1126), (1170, 966), (1109, 1284), (591, 1346)),
        "lotus_r": (250, (1197, 965), (2841, 419), (2941, 1062), (1148, 1280)),
        "mala": (89, (2279, 379), (3734, -34), (3734, 333), (2274, 561)),
        "mix": (89, (3116, 501), (3363, 469), (3364, 790), (3085, 795)),
        "bun": (75, (1556, 403), (1916, 386), (1916, 479), (1555, 489)),
        "pancake": (75, (1922, 386), (2206, 372), (2201, 470), (1922, 478)),
        "wrap": (75, (2233, 369), (2694, 346), (2684, 456), (2230, 469)),
        "small": (225, (1293, 803), (2939, 477), (2985, 1033), (1259, 1133)),
        "soup": (225, (637, 933), (1284, 806), (1249, 1135), (597, 1172)),
        "wokpair": (425, (1683, 802), (1822, 733), (1824, 843), (1684, 878)),
        "customwok": (425, (1837, 729), (2094, 608), (2097, 768), (1837, 838)),
        "souprice": (425, (2123, 596), (2777, 282), (2777, 574), (2123, 759)),
    }
)
# Optional AI-redrawn sheets based on the same frames. Each row is sampled
# through UVs. The source frames remain an alternative to the clean lettering.
# The following set is atomic. These photos sit behind independent mesh
# labels. Old packs retain their original quadrilaterals and layout.
MENU_KEYS = {
    "hours",
    "stairmenu",
    "lower",
    "lotus",
    "rice",
    "noodles",
    "buffet",
    "drinks",
    "cups",
    "fresh",
    "chicken",
    "cola_left",
    "cola_right",
    "combo",
    "plates",
}
MENU_PAGES = {"dining6", "dining7", "dining8"}
SHEETS = {
    "dining6": (
        (1402, 1122),
        {
            f"dish{5 * r + c}": (x1, y1, x2, y2)
            for r, (y1, y2) in enumerate(
                ((36, 300), (310, 569), (581, 841), (846, 1112))
            )
            for c, (x1, x2) in enumerate(
                ((4, 284), (286, 557), (562, 831), (835, 1107), (1111, 1399))
            )
        },
    ),
    "dining7": (
        (1254, 1254),
        {
            "potRice": (12, 12, 313, 314),
            "soupNoodle": (321, 12, 624, 314),
            "redNoodle": (632, 12, 933, 314),
            "wonton": (940, 12, 1242, 314),
            "lily": (12, 326, 313, 625),
            "reed": (321, 326, 624, 625),
            "berry": (632, 326, 933, 625),
            "wing": (941, 326, 1242, 625),
            "tea": (12, 638, 510, 933),
            "heart": (530, 647, 800, 838),
            "orange": (802, 640, 1243, 935),
            "juices": (12, 945, 1242, 1242),
        },
    ),
    "dining8": (
        (1254, 1254),
        {
            name: (4 + 627 * (i % 2), y + 4, 623 + 627 * (i % 2), y + 308)
            for i, (name, y) in enumerate(
                zip(
                    (
                        "cola_left",
                        "combo",
                        "cola_right",
                        "plates",
                        "steamRice",
                        "clearSoup",
                        "chiliOil",
                        "dumplingSoup",
                    ),
                    (0, 0, 313, 313, 627, 627, 940, 940),
                )
            )
        },
    ),
    "table": ((1020, 1116), {}),
    "dining9": (
        (887, 1774),
        {"hotpot": (1, 1, 886, 1773), "hotpot_side": (1, 1, 886, 1773)},
    ),
    "dining5": (
        (1254, 1254),
        {
            "broth": (2, 248),
            "trio": (252, 499),
            "large": (503, 750),
            "lotus_l": (754, 1001),
            "lotus_r": (1005, 1252),
        },
    ),
    # Illustrative insets for the two exhibition walls. No personal photographs.
    "dining4": (
        (1536, 1024),
        {
            f"board{4 * j + i}": (
                384 * i + 4,
                256 * j + 4,
                384 * i + 380,
                256 * j + 252,
            )
            for j in range(4)
            for i in range(4)
        },
    ),
    "dining3": (
        (1254, 1254),
        {
            "wokpair": (2, 3, 1252, 175),
            "beef": (2, 182, 622, 367),
            "dumplings": (632, 182, 1252, 367),
            "pepper": (2, 375, 1252, 636),
            "mix": (3, 646, 621, 1250),
            "mala_front": (630, 749, 1252, 1140),
        },
    ),
    "dining1": (
        (1536, 1024),
        {
            "mala": (2, 251),
            "pancake": (258, 504),
            "wrap": (510, 762),
            "bun": (769, 1021),
        },
    ),
    "dining2": (
        (1402, 1122),
        {
            "small": (3, 288),
            "soup": (295, 564),
            "customwok": (572, 809),
            "souprice": (817, 1119),
        },
    ),
}
substitutes = {}
directory = None
screen_image = None
loaded = set()


def redraw_menu():
    return MENU_PAGES <= loaded


def configure(folder, screen=None):
    global directory, screen_image
    screen_image = screen
    directory = folder
    loaded.clear()
    substitutes.clear()
    if screen_image is not None:
        with screen_image.open("rb") as fp:
            h = fp.read(24)
        if h[:8] != b"\x89PNG\r\n\x1a\n" or not all(struct.unpack(">II", h[16:24])):
            raise ValueError("Use a PNG image for the atrium screen")
        loaded.add("atrium")
    if directory is not None:
        extended = any(
            (directory / (key + ".png")).exists()
            for key in (QUADS.keys() - ENTRANCE) | SHEETS.keys()
        )
        required = set(QUADS) if extended else set(ENTRANCE)
        pages = {k for k in MENU_PAGES if (folder / (k + ".png")).is_file()}
        if pages and pages != MENU_PAGES:
            raise ValueError(
                "The menu artwork requires dining6, dining7 and dining8 together"
            )
        if pages:
            required.difference_update(MENU_KEYS)
        for name, (_, rows) in SHEETS.items():
            if extended and (folder / (name + ".png")).is_file():
                required.difference_update(rows)
                required.add(name)
                substitutes.update({k: name for k in rows})
        for key in sorted(required):
            path = directory / (key + ".png")
            loaded.add(key)
            with path.open("rb") as f:
                header = f.read(24)
            if (
                header[:8] != b"\x89PNG\r\n\x1a\n"
                or struct.unpack(">II", header[16:24]) != bounds(key)[2:]
            ):
                raise ValueError("Unexpected poster size: " + str(path))


def bounds(key):
    if key in SHEETS:
        return 0, 0, *SHEETS[key][0]
    xs, ys = zip(*QUADS[key][1:])
    x = max(min(xs) - 2, 0)
    y = max(min(ys) - 2, 0)
    return x, y, min(3840, max(xs) + 3) - x, min(2160, max(ys) + 3) - y


def capture(frames, dest):
    dest.mkdir(parents=True, exist_ok=True)
    for key, (sec, *_) in QUADS.items():
        image = frames / (str(sec).zfill(3) + ".jpg")
        x, y, w, h = bounds(key)
        subprocess.run(
            [
                "ffmpeg",
                "-nostdin",
                "-v",
                "error",
                "-y",
                "-threads",
                "1",
                "-i",
                str(image),
                "-vf",
                f"crop={w}:{h}:{x}:{y}:exact=1",
                "-frames:v",
                "1",
                "-pix_fmt",
                "rgb24",
                str(dest / (key + ".png")),
            ],
            check=True,
        )
    configure(dest)


def projection(key):
    """Solve a projective map for the four corners of the printed piece."""
    import numpy as np

    matrix, pixels = [], []
    for (u, v), (x, y) in zip(((0, 0), (1, 0), (1, 1), (0, 1)), QUADS[key][1:]):
        matrix.extend(
            [[u, v, 1, 0, 0, 0, -x * u, -x * v], [0, 0, 0, u, v, 1, -y * u, -y * v]]
        )
        pixels.extend([x, y])
    a, b, c, d, e, f, g, h = np.linalg.solve(matrix, pixels)
    x0, y0, w, ht = bounds(key)

    def project(u, v):
        den = g * u + h * v + 1
        return (a * u + b * v + c) / den, (d * u + e * v + f) / den

    def uv(u, v, right_margin=False):
        x, y = project(u, v)
        # The thin rim of the bowl goes out of shot at top right. Continue
        # the same printed rim, without introducing lettering from another sign.
        if key == "mala" and y < 2:
            y = 4 - y
        if key == "cups" and y > 1100:
            # The refrigerator masks the lower-right corner of the lightbox.
            edge = np.interp(x, [3174, 3402, 3494], [1183, 1133, 1123])
            y = 1100 + (y - 1100) * (edge - 1100) / 83
        if key == "hours":
            # Re-use the narrow unprinted burgundy margin beside the silver rail.
            edge = np.interp(
                y, [497, 518, 577, 610, 665], [2839, 2895, 2895, 2877, 2865]
            )
            if x < 2898:
                x = edge + (2898 - edge) * max(0, (x - 2832) / 66)
        if right_margin and y < 2:
            x, y = 2625 + 175 * (u - 0.952), 4 + 30 * v
        elif key == "stairmenu" and y < 2:
            # Only the very top of the last dish is outside this frame.
            # Continue its rim from the visible half, then sample blank paper.
            if 0.893 < u and v > 0.066:
                x, y = project(max(0.821, 1.786 - u), v)
            if y < 2 or v <= 0.066:
                x, y = min(2320, x), 4 + 20 * v
        return (x - x0) / w, 1 - (y - y0) / ht

    return uv


def print_material(key, glow):
    """Share a single packed image and shader between copies of the print."""
    import bpy
    from common import mat

    source = screen_image if key == "atrium" else directory / (key + ".png")
    image = bpy.data.images.load(str(source), check_existing=key != "atrium")
    if not image.packed_file:
        image.pack()
        image.filepath_raw = "//prints/" + key + ".png"
        # Packed payloads keep an independent extraction path in Blender.
        for packed in image.packed_files:
            packed.filepath = image.filepath_raw
    label = "重绘图样 · " if key in SHEETS else "实拍印刷 · "
    if key == "atrium":
        label = "中庭大屏 · "
    m = mat(label + key, "ffffff", 0.245 if key == "table" else 0.64, glow=glow)
    m["poster_id"] = key
    t = m.node_tree
    shader = t.nodes.get("Principled BSDF")
    shader.inputs["Specular IOR Level"].default_value = 0.18
    if not shader.inputs["Base Color"].is_linked:
        tex = t.nodes.new("ShaderNodeTexImage")
        tex.image = image
        tex.extension = "EXTEND"
        tex.interpolation = "Linear"
        tex.location = (-370, 300)
        t.links.new(tex.outputs["Color"], shader.inputs["Base Color"])
        t.links.new(tex.outputs["Color"], shader.inputs["Emission Color"])
    return label, m, tuple(image.size)


def place(
    key, center, width, height, *, angle=0, tilt=0, glow=0.08, section=(0, 0, 1, 1)
):
    """The face normal points towards local -Y. section cuts out a UV subregion."""
    original = key
    if key in substitutes:
        key = substitutes[key]
        glow = {
            "dining4": 0.08,
            "dining6": 0.44,
            "dining7": 0.44,
            "dining8": 0.21,
            "dining9": 0.1,
        }.get(key, 0.48)
    if key not in loaded:
        return False
    from common import mesh
    from mathutils import Euler, Vector

    label, m, size = print_material(key, glow)
    if key == "atrium":
        scale = min(width / size[0], height / size[1])
        width, height = size[0] * scale, size[1] * scale
    rotation = Euler((tilt, 0, angle)).to_matrix()
    u0, v0, u1, v1 = section
    nx, ny = (44, 32) if key == "hours" else (24, 18)
    if key in SHEETS or key == "atrium":
        nx = ny = 1
    us = [u0 + (u1 - u0) * i / nx for i in range(nx + 1)]
    vs = [v0 + (v1 - v0) * j / ny for j in range(ny + 1)]
    if key == "stairmenu":
        us = sorted(set(us + [0.952] + [0.815 + i / 240 for i in range(45)]))
        vs = sorted(set(vs + [i / 165 for i in range(43)]))
        nx = len(us) - 1
    coords = []
    faces = []
    texcoords = []
    if key == "atrium":

        def uv(u, v):
            return u, 1 - v
    elif key in SHEETS:
        (w, h), rows = SHEETS[key]
        rect = rows[original]
        if len(rect) == 4:
            left, top, right, bottom = rect
        else:
            left, right = 2, w - 2
            top, bottom = rect

        def uv(u, v):
            return (left + (right - left) * u) / w, 1 - (top + (bottom - top) * v) / h
    else:
        uv = projection(key)
    for j, v in enumerate(vs):
        for i, u in enumerate(us):
            coords.append(
                Vector(center)
                + rotation @ Vector(((u - 0.5) * width, 0, (0.5 - v) * height))
            )
            texcoords.append(uv(u, v))
            if i and j:
                k = len(coords) - 1
                faces.append((k - nx - 2, k - 1, k, k - nx - 1))
    ob = mesh(label + original, coords, faces, m)
    layer = ob.data.uv_layers.new(name="UVMap")
    for poly, face in zip(ob.data.polygons, faces):
        # UV seam at the end of the plate. Interpolation across the dish
        # would otherwise leave a hairline in the unprinted right margin.
        edge = key == "stairmenu" and us[face[0] % (nx + 1)] >= 0.952
        for i, loop in zip(face, poly.loop_indices):
            if edge:
                layer.data[loop].uv = uv(us[i % (nx + 1)], vs[i // (nx + 1)], True)
            else:
                layer.data[loop].uv = texcoords[i]
    return True


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("frames", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    capture(args.frames, args.out)
