# SPDX-License-Identifier: GPL-3.0-only
"""East long jump. The coarse preview and Cycles detail share a single height field.

Coordinates and displacement amplitudes are in metres. All wear is generated
from a repeatable seed, not inferred individual footprints from the video.
"""

import math

import bpy
import numpy as np

X0, X1 = 96.80, 100.83
LINES = (97.595, 98.815, 100.035)
PAINT = 0.0225
Y0, Y1 = -36.46, -26.94
WIDTH, LENGTH = X1 - X0, Y1 - Y0
TAU = math.tau


def linear(hex_code):
    srgb = np.frombuffer(bytes.fromhex(hex_code), dtype=np.uint8) / 255.0
    return (*np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4), 1.0)


def sand_shader():
    mat = bpy.data.materials.new("跳远 · 黄砂")
    mat.use_nodes = True
    mat.diffuse_color = linear("ceaa79")
    tree = mat.node_tree
    node, link = tree.nodes.new, tree.links.new
    bsdf = tree.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.90
    bsdf.inputs["Specular IOR Level"].default_value = 0.24
    color = node("ShaderNodeAttribute")
    color.attribute_name = "sand_tone"
    color.location = (-1130, 470)
    tex = node("ShaderNodeTexCoord")
    tex.location = (-1470, -160)

    def noise(scale, dy, depth=3.0):
        a = node("ShaderNodeTexNoise")
        a.location = (-1150, dy)
        link(tex.outputs["Object"], a.inputs["Vector"])
        a.inputs["Scale"].default_value = scale
        a.inputs["Roughness"].default_value = 0.70
        a.inputs["Detail"].default_value = depth
        return a.outputs["Fac"]

    patch = noise(13, 120)
    clump = noise(245, -230)
    grit = noise(1030, -620, 2.0)

    def mix(data, tone, weight, x, y):
        a = node("ShaderNodeMixRGB")
        a.location = (x, y)
        a.inputs[0].default_value = weight
        link(data, a.inputs[1])
        link(tone, a.inputs[2])
        return a.outputs[0]

    v = mix(color.outputs["Fac"], patch, 0.26, -880, 380)
    v = mix(v, clump, 0.28, -670, 300)
    v = mix(v, grit, 0.42, -460, 260)
    palette = node("ShaderNodeValToRGB")
    palette.location = (-223, 320)
    stops = palette.color_ramp.elements
    stops[0].position = 0.344
    stops[0].color = linear("795b40")
    stops[1].position = 0.68
    stops[1].color = linear("fff0cd")
    for position, swatch in [(0.422, "a7825d"), (0.5, "d1af81"), (0.565, "eacf9f")]:
        stops.new(position).color = linear(swatch)
    link(v, palette.inputs[0])
    link(palette.outputs[0], bsdf.inputs["Base Color"])
    prior = None
    for j, (fac, strength, distance) in enumerate(
        [(patch, 0.43, 0.007), (clump, 0.68, 0.0022), (grit, 0.63, 0.00064)]
    ):
        b = node("ShaderNodeBump")
        b.location = (-750 + 240 * j, -120 - j * 94)
        b.inputs["Strength"].default_value = strength
        b.inputs["Distance"].default_value = distance
        link(fac, b.inputs["Height"])
        if prior is not None:
            link(prior, b.inputs["Normal"])
        prior = b.outputs[0]
    link(prior, bsdf.inputs["Normal"])
    bsdf.location = (113, 105)
    tree.nodes.get("Material Output").location = (460, 105)
    return mat


def surface(seed=5791):
    # Coarse mesh stride six. Include the exact rubber perimeter in both meshes.
    rng = np.random.default_rng(seed)
    u = np.linspace(0.0, WIDTH, 673)
    v = np.linspace(0.0, LENGTH, 1591)
    x, y = u[None, :], v[:, None]

    def layer(pitch):
        ax, ay = u / pitch, v / pitch
        a = rng.standard_normal((int(ay[-1]) + 2, int(ax[-1]) + 2))
        i, j = ax.astype(int), ay.astype(int)
        dx, dy = ax - i, (ay - j)[:, None]
        dx = dx * dx * (3 - 2 * dx)
        dy = dy * dy * (3 - 2 * dy)
        along = a[:, i] * (1 - dx) + a[:, i + 1] * dx
        return along[j] * (1 - dy) + along[j + 1] * dy

    broad = layer(0.65)
    ridges = layer(0.094)
    clumps = layer(0.029)
    grains = layer(0.011)
    edge = np.minimum(np.minimum(x, WIDTH - x), np.minimum(y, LENGTH - y))
    z = -0.005 + 0.009 * broad + 0.0048 * layer(0.251) + 0.0032 * ridges + 0.0032 * clumps + 0.0027 * grains
    # Rake chatter survives only in patches. Material pushed towards the
    # rubber builds shallow berms, not a planar surface at kerb height.
    z += (
        np.maximum(0.15, 0.53 + 0.36 * layer(0.38))
        * 0.0025
        * np.cos(141 * x + 1.25 * np.sin(3 * y) + 2 * broad)
    )
    z += (0.008 + 0.012 * layer(0.162)) * np.exp(-(((edge - 0.111) / 0.128) ** 2))
    pressure = np.zeros_like(z)

    def dent(cx, cy, rx, ry, angle, depth, rim):
        i = slice(*np.searchsorted(u, [cx - 0.68, cx + 0.68]))
        j = slice(*np.searchsorted(v, [cy - 0.68, cy + 0.68]))
        xx = x[:, i] - cx
        yy = y[j, :] - cy
        c, s = math.cos(angle), math.sin(angle)
        a = (xx * c - yy * s) / rx
        b = (xx * s + yy * c) / ry
        q = (a * a + b * b) * (
            1 + 0.24 * np.tanh(clumps[j, i]) + 0.085 * np.tanh(grains[j, i]) + 0.071 * np.tanh(ridges[j, i])
        )
        pressure[j, i] += np.exp(-q) * depth / 0.029
        z[j, i] += rim * np.exp(-(((q - 1.85) / 1.14) ** 2)) - depth * np.exp(-q * 1.34)

    # Loose piles and interrupted landing gouges in the centre of each lane.
    for cx in (0.53, 1.74, 2.95):
        for _ in range(7):
            dx = cx + rng.normal(0, 0.21)
            dy = LENGTH - rng.uniform(1.0, 5.4)
            dent(
                dx,
                dy,
                0.125,
                0.273,
                rng.uniform(-0.6, 0.6),
                rng.uniform(0.014, 0.039),
                rng.uniform(0.012, 0.032),
            )
    # Overlapping heel and forefoot impressions with a bridge at the instep.
    for _ in range(44):
        cx = rng.uniform(0.19, WIDTH - 0.19)
        cy = rng.uniform(0.18, LENGTH - 0.18)
        theta = rng.uniform(0, TAU)
        force = rng.uniform(0.38, 1.09)
        for offset, rx, ry, h in [
            (-0.087, 0.046, 0.052, 0.029),
            (-0.022, 0.039, 0.065, 0.016),
            (0.054, 0.061, 0.093, 0.034),
        ]:
            dent(
                cx + offset * math.sin(theta),
                cy + offset * math.cos(theta),
                rx,
                ry,
                theta,
                h * force,
                0.012 * force,
            )
    # The earth slab is at -.045. Smoothly limit the deepest depressions.
    z = np.where(z < -0.018, -0.018 + 0.023 * np.tanh((z + 0.018) / 0.023), z)
    z = np.where(edge < 0.035, np.minimum(0.009, z + (0.035 - edge) * 0.12), z)
    value = np.clip(
        0.468
        + 0.049 * broad
        + 0.047 * ridges
        + 0.081 * clumps
        + 0.062 * grains
        + 0.22 * z
        - 0.178 * pressure,
        0.19,
        0.79,
    )
    return u, v, z, value


def new_mesh(col, label, verts, indices, materials):
    vertices = np.ascontiguousarray(verts, dtype="f").reshape(-1, 3)
    faces = np.ascontiguousarray(indices, dtype="i")
    data = bpy.data.meshes.new(label)
    data.vertices.add(len(vertices))
    data.vertices.foreach_set("co", vertices.ravel())
    data.loops.add(faces.size)
    data.loops.foreach_set("vertex_index", faces.ravel())
    data.polygons.add(len(faces))
    data.polygons.foreach_set("loop_start", np.arange(0, faces.size, faces.shape[1], dtype="i"))
    for m in materials:
        data.materials.append(m)
    data.update()
    ob = bpy.data.objects.new(label, data)
    col.objects.link(ob)
    return ob


def skin(col, u, v, z, value, mat, stride):
    xx, yy = np.meshgrid(u[::stride] + X0, v[::stride] + Y0)
    points = np.stack((xx, yy, z[::stride, ::stride]), axis=-1)
    nx = xx.shape[1]
    ix = np.arange(xx.size, dtype="i").reshape(xx.shape)[:-1, :-1].reshape(-1, 1)
    quads = ix + np.array([0, 1, 1 + nx, nx], dtype="i")
    name = "精细砂 · 落地区" if stride == 1 else "跳远砂床"
    ob = new_mesh(col, name, points, quads, [mat])
    ob.data.polygons.foreach_set("use_smooth", np.ones(len(quads), dtype=bool))
    attr = ob.data.attributes.new("sand_tone", "FLOAT", "POINT")
    attr.data.foreach_set("value", np.ascontiguousarray(value[::stride, ::stride], dtype="f").ravel())
    ob.hide_render = ob.hide_viewport = stride > 1
    return ob


def particles(col, u, v, z):
    rng = np.random.default_rng(10103)
    # Model visible quartz, gritty clods and border scatter. Fine sand below
    # the pixel footprint is represented by the micro-normal layer.
    n = 295000
    px = rng.uniform(0, WIDTH, n)
    py = rng.uniform(0, LENGTH, n)
    i = np.clip((px * (len(u) - 1) / WIDTH).astype(int), 0, len(u) - 2)
    j = np.clip((py * (len(v) - 1) / LENGTH).astype(int), 0, len(v) - 2)
    ax = (px - u[i]) / (u[i + 1] - u[i])
    ay = (py - v[j]) / (v[j + 1] - v[j])
    pz = (1 - ay) * ((1 - ax) * z[j, i] + ax * z[j, i + 1]) + ay * (
        (1 - ax) * z[j + 1, i] + ax * z[j + 1, i + 1]
    )
    centres = [np.stack((px + X0, py + Y0, pz), axis=1)]
    # Pools of loose grains are concentrated beside the long jump take-off.
    for side in range(4):
        n = 77500 if side == 1 else 18200
        span = WIDTH if side < 2 else LENGTH
        pos = rng.uniform(0, span, n)
        spread = 0.048 + 0.042 * (np.cos(4 * pos + side) + 1) + 0.043 * np.sin(1.37 * pos) ** 4
        out = np.clip(rng.exponential(spread), 0, 0.84)
        keep = out < 0.53
        out, pos = out[keep], pos[keep]
        lip = 0.14 if side < 2 else 0.17
        # Account for the exact thickness of the edge and white lane paint.
        height = np.where(out < lip, 0.01015, 0.00035)
        if side < 2:
            px = X0 + pos
            py = (Y1 + out) if side == 1 else (Y0 - out)
            if side == 1:
                for a in LINES:
                    painted = np.abs(px - a) < PAINT
                    height[painted] = np.where(out[painted] < lip, 0.01075, 0.00115)
        else:
            px = X0 - out if side == 2 else X1 + out
            py = Y0 + pos
        centres.append(np.stack((px, py, height), axis=1))
    xyz = np.concatenate(centres)
    n = len(xyz)
    radius = np.clip(rng.lognormal(-6.66, 0.51, n), 0.00032, 0.0034)
    basis = np.array([[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0], [0.12, 0.09, 1], [0, 0, -0.88]])
    a = rng.uniform(0, TAU, n)[:, None]
    verts = basis[None, :, :] * rng.uniform(0.74, 1.27, (n, 6, 3))
    xs, ys = verts[:, :, 0].copy(), verts[:, :, 1].copy()
    verts[:, :, 0] = np.cos(a) * xs - np.sin(a) * ys
    verts[:, :, 1] = np.sin(a) * xs + np.cos(a) * ys
    verts[:, :, 2] *= rng.uniform(0.43, 0.92, (n, 1))
    verts = verts * radius[:, None, None] + xyz[:, None, :]
    facets = np.array([(i, (i + 1) % 4, 4) for i in range(4)] + [((i + 1) % 4, i, 5) for i in range(4)])
    indices = (facets[None, :, :] + np.arange(n)[:, None, None] * 6).reshape(-1, 3)
    mats = []
    for k, hex_code in enumerate(("b69060", "e7c28b", "fbdeac", "9b7657", "71543f", "d3b284")):
        m = bpy.data.materials.new("砂粒 · 矿物 " + str(k))
        m.use_nodes = True
        m.diffuse_color = linear(hex_code)
        p = m.node_tree.nodes.get("Principled BSDF")
        p.inputs["Base Color"].default_value = m.diffuse_color
        p.inputs["Roughness"].default_value = 0.44 if k == 2 else 0.81
        mats.append(m)
    ob = new_mesh(col, "精细砂 · 石英与边缘浮砂", verts, indices, mats)
    palette = rng.choice(len(mats), n, p=(0.15, 0.26, 0.15, 0.11, 0.025, 0.305)).astype("i")
    ob.data.polygons.foreach_set("material_index", np.repeat(palette, 8))
    ob["particle_count"] = n
    print("SAND", n, "grains", flush=True)


def drifts(col, mat):
    """Thin broken fans of loose sand spilled over the near rubber and the red surface."""
    rng = np.random.default_rng(3602)
    for label, (xx, yy, top) in enumerate(
        [
            (np.linspace(X0, X1, 980), np.linspace(Y1, Y1 + 0.139, 48), 0.010),
            (np.linspace(X0, X1, 980), np.linspace(Y1 + 0.141, Y1 + 0.45, 71), 0.000),
        ]
    ):
        x, y = np.meshgrid(xx, yy)
        dz = np.zeros_like(x)
        for _ in range(26):
            cx = rng.uniform(X0, X1)
            cy = Y1 + rng.uniform(-0.085, 0.19)
            rx = rng.uniform(0.029, 0.171)
            ry = rng.uniform(0.014, 0.099)
            dz += rng.uniform(0.003, 0.011) * np.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2)
        dz += 0.0017 * rng.standard_normal(x.shape) - 0.0045
        # The video exposes black shoulders on both sides of the painted runways.
        dz[(x < LINES[0] - PAINT) | (x > LINES[-1] + PAINT)] = -0.005
        dz = np.clip(dz, -0.005, 0.014)
        verts = np.stack((x, y, dz + top), axis=-1)
        idx = np.arange(x.size, dtype="i").reshape(x.shape)[:-1, :-1].ravel()[:, None]
        nx = len(xx)
        faces = idx + np.array([0, 1, 1 + nx, nx], dtype="i")
        faces = faces[dz.ravel()[faces].max(axis=1) > 0.0001]
        ob = new_mesh(col, "精细砂 · 溢砂 " + str(label), verts, faces, [mat])
        attr = ob.data.attributes.new("sand_tone", "FLOAT", "POINT")
        attr.data.foreach_set("value", rng.uniform(0.4, 0.61, x.size).astype("f"))
        ob.data.polygons.foreach_set("use_smooth", np.ones(len(faces), dtype=bool))


def build(col):
    mat = sand_shader()
    u, v, z, value = surface()
    skin(col, u, v, z, value, mat, 6)
    skin(col, u, v, z, value, mat, 1)
    drifts(col, mat)
    particles(col, u, v, z)
