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
directory = None


def configure(folder):
    global directory
    directory = folder
    if directory is not None:
        for key in QUADS:
            path = directory / (key + ".png")
            with path.open("rb") as f:
                header = f.read(24)
            if (
                header[:8] != b"\x89PNG\r\n\x1a\n"
                or struct.unpack(">II", header[16:24]) != bounds(key)[2:]
            ):
                raise ValueError("Unexpected poster size: " + str(path))


def bounds(key):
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


def place(
    key, center, width, height, *, angle=0, tilt=0, glow=0.08, section=(0, 0, 1, 1)
):
    """The face normal points towards local -Y. section cuts out a UV subregion."""
    if directory is None:
        return False
    import bpy
    from common import mat, mesh
    from mathutils import Euler, Vector

    image = bpy.data.images.load(str(directory / (key + ".png")), check_existing=True)
    if not image.packed_file:
        image.pack()
        image.filepath_raw = "//prints/" + key + ".png"
        # Packed payloads keep an independent extraction path in Blender.
        for packed in image.packed_files:
            packed.filepath = image.filepath_raw
    m = mat("实拍印刷 · " + key, "ffffff", 0.64, glow=glow)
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
    rotation = Euler((tilt, 0, angle)).to_matrix()
    u0, v0, u1, v1 = section
    nx, ny = (44, 32) if key == "hours" else (24, 18)
    us = [u0 + (u1 - u0) * i / nx for i in range(nx + 1)]
    vs = [v0 + (v1 - v0) * j / ny for j in range(ny + 1)]
    if key == "stairmenu":
        us = sorted(set(us + [0.952] + [0.815 + i / 240 for i in range(45)]))
        vs = sorted(set(vs + [i / 165 for i in range(43)]))
        nx = len(us) - 1
    coords = []
    faces = []
    texcoords = []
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
    ob = mesh("实拍 · " + key, coords, faces, m)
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
