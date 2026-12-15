# SPDX-License-Identifier: GPL-3.0-only
"""Huashan pool, R66.  Call enhance(scene, assets) on an open R64 pool.

All modelling is in metres in the original object's local frame.  No operators,
disk I/O, additional lights or camera-facing geometry. The numerical caustic
field is generated once per scene, at both of the R64 modelled depths.
"""

import math
from math import sin, cos, tau, pi
from random import Random

import bpy
import numpy as np
from mathutils import Matrix, Vector

D = bpy.data
Z = 0.164
WATER = 0.038
TAG = "H66 · 华山泳场"
SMALL = "H64 小池 · "
LARGE = "H64 大池 · "
WAVE = "水面 · 实体折射"


def _rgba(rgb):
    if isinstance(rgb, str):

        def linear(v):
            a = int(v, 16) / 255
            return ((a + 0.055) / 1.055) ** 2.4 if a > 0.04045 else a / 12.92

        return tuple(linear(rgb[i : i + 2]) for i in (0, 2, 4)) + (1.0,)
    return tuple(rgb[:3]) + (1.0,)


class _Surface:
    """Small node builder. The input of every scalar operation may be a socket."""

    def __init__(self, name, color, rough=0.5, metal=0.0, source=None):
        mat = source.copy() if source else D.materials.new("H66 / " + name)
        mat.name = "H66 / " + name
        mat.use_nodes = True
        self.mat, self.nt = mat, mat.node_tree
        self.bs = next(n for n in self.nt.nodes if n.type == "BSDF_PRINCIPLED")
        self.out = next(n for n in self.nt.nodes if n.type == "OUTPUT_MATERIAL")
        self.bs.location = (1430, 150)
        self.out.location = (2070, 150)
        self.row = {}
        if not source:
            mat.diffuse_color = _rgba(color)
            mat.roughness = rough
            mat.metallic = metal
            self.set("Base Color", _rgba(color))
            self.set("Roughness", rough)
            self.set("Metallic", metal)
        self.co = self.node("TexCoord", -7).outputs["Object"]

    def node(self, kind, col=0):
        node = self.nt.nodes.new("ShaderNode" + kind)
        row = self.row.get(col, 0)
        node.location = (col * 235, 610 - row * 340)
        self.row[col] = row + 1
        return node

    def wire(self, socket, value):
        if hasattr(value, "node"):
            self.nt.links.new(value, socket)
        else:
            for link in list(socket.links):
                self.nt.links.remove(link)
            if socket.type == "RGBA" and isinstance(value, (tuple, list)) and len(value) == 3:
                value = (*value, 1.0)
            socket.default_value = value

    def set(self, key, value):
        self.wire(self.bs.inputs[key], value)

    def op(self, name, a, b=0.0, col=0):
        n = self.node("Math", col)
        n.operation = name
        self.wire(n.inputs[0], a)
        self.wire(n.inputs[1], b)
        return n.outputs[0]

    def vec(self, name, a, b, col=-5):
        n = self.node("VectorMath", col)
        n.operation = name
        self.wire(n.inputs[0], a)
        self.wire(n.inputs[1], b)
        return n.outputs[0]

    def split(self, coord, col=-4):
        n = self.node("SeparateXYZ", col)
        self.wire(n.inputs[0], coord)
        return tuple(n.outputs)

    def noise(self, scale, detail=2.5, coord=None, col=-3, warp=0.0):
        n = self.node("TexNoise", col)
        self.wire(n.inputs["Vector"], self.co if coord is None else coord)
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = 0.6
        n.inputs["Distortion"].default_value = warp
        return n.outputs["Fac"]

    def remap(self, x, lo, hi, a=0.0, b=1.0, col=1):
        n = self.node("MapRange", col)
        n.clamp = True
        for i, v in enumerate((x, lo, hi, a, b)):
            self.wire(n.inputs[i], v)
        return n.outputs[0]

    def mix(self, a, b, factor, mode="MIX", col=3):
        n = self.node("MixRGB", col)
        n.blend_type = mode
        for i, v in enumerate((factor, a, b)):
            self.wire(n.inputs[i], _rgba(v) if isinstance(v, str) else v)
        return n.outputs[0]

    def bump(self, signal, amplitude, strength=0.4, normal=None, col=4):
        n = self.node("Bump", col)
        self.wire(n.inputs["Height"], signal)
        n.inputs["Distance"].default_value = amplitude
        n.inputs["Strength"].default_value = strength
        if normal is not None:
            self.wire(n.inputs["Normal"], normal)
        return n.outputs["Normal"]

    def image(self, im):
        # Slight distortion in metre space prevents the same caustic knot from
        # repeating down every lane. The same coordinates drive the water bump.
        x, y, _ = self.split(self.co, -7)
        plane = self.node("CombineXYZ", -6)
        self.wire(plane.inputs[0], x)
        self.wire(plane.inputs[1], y)
        wobble = self.noise(0.32, 1.8, plane.outputs[0], col=-6)
        d = self.op("MULTIPLY", wobble, 0.38, -5)
        coord = self.vec("ADD", plane.outputs[0], d, -4)
        drift = self.node("VectorMath", -4)
        drift.operation = "ADD"
        self.wire(drift.inputs[0], coord)
        offset = drift.inputs[1]
        # Advection in metres, shared by the refractive normal and caustics.
        # Pre/post-roll avoid easing at the ends of the 72-frame shot.
        for f in range(-23, 146, 6):
            t = (f - 1) / 24
            offset.default_value = (
                -0.429 * t + 0.045 * sin(3.4 * t),
                0.151 * t + 0.042 * sin(2.95 * t),
                0,
            )
            offset.keyframe_insert(data_path="default_value", frame=f)
        offset.default_value = (0, 0, 0)
        coord = drift.outputs[0]
        uv = self.vec("MULTIPLY", coord, (1 / 8.0, 1 / 8.0, 1.0), -3)
        tex = self.node("TexImage", -2)
        tex.image = im
        tex.extension = "REPEAT"
        self.wire(tex.inputs["Vector"], uv)
        return self.split(tex.outputs["Color"], -1)


def _field(size=768):
    """Periodic capillary wave heights and two irradiance fields.

    Trace a collimated beam through the same small waves used for normals.
    Cloud-in-cell splatting, followed by a narrow diffusion pass, avoids
    unfiltered bright one-pixel lines at grazing angles.  No image inputs.
    """
    rng = np.random.default_rng(661217)
    dx = 8.0 / size
    f = np.fft.fftfreq(size, d=dx)
    u, v = np.meshgrid(f, f)
    k = np.hypot(0.93 * u + 0.34 * v, 1.5 * (0.34 * u - 0.93 * v))
    kernel = np.exp(-(((k - 4.25) / 2.14) ** 2)) + 0.24 * np.exp(-(((k - 7.9) / 2.75) ** 2))
    spectrum = np.fft.fft2(rng.normal(size=(size, size))) * kernel
    h = np.fft.ifft2(spectrum).real
    h *= 0.00142 / h.std()
    gy, gx = [(np.roll(h, -1, axis=i) - np.roll(h, 1, axis=i)) / (2 * dx) for i in (0, 1)]
    # Approximate morning incidence after refraction into water. The whole
    # pattern may translate under a different sun, its orientation stays fixed.
    gy, gx = 0.371 * gy - 0.041 * gx, 0.436 * gx - 0.041 * gy
    yy, xx = np.indices(h.shape)
    data = np.ones((size, size, 4), dtype=np.float32)
    for ch, depth in enumerate((1.128, 1.773)):
        x, y = xx + gx * (depth / dx), yy + gy * (depth / dx)
        i, j = np.floor(x).astype(int), np.floor(y).astype(int)
        a, b = x - i, y - j
        field = np.zeros_like(h)
        for di, wx in ((0, 1 - a), (1, a)):
            for dj, wy in ((0, 1 - b), (1, b)):
                ix = ((j + dj) % size) * size + (i + di) % size
                field += np.bincount(ix.ravel(), (wx * wy).ravel(), minlength=h.size).reshape(
                    h.shape
                )
        for axis in (0, 1, 0, 1):
            field = 0.25 * (
                np.roll(field, 1, axis=axis) + 2 * field + np.roll(field, -1, axis=axis)
            )
        data[:, :, ch] = np.clip((field - 0.25) / 3.3, 0.0, 1.0)
    data[:, :, 2] = np.clip(0.5 + h / 0.01, 0.0, 1.0)
    return data


def _irradiance():
    data = _field()
    im = D.images.new(
        "H66 · 双池折射光场", data.shape[1], data.shape[0], alpha=False, float_buffer=False
    )
    im.colorspace_settings.name = "Non-Color"
    im.pixels.foreach_set(data.ravel())
    im.update()
    im.pack()
    return im


def _water(im, small):
    m = _Surface("东池 · 浅水" if small else "西池 · 深水", "9becf8", 0.045)
    m.set("Base Color", (0.54, 0.905, 0.977, 1) if small else (0.41, 0.85, 0.957, 1))
    m.set("Transmission Weight", 0.982)
    m.set("IOR", 1.333)
    m.set("Specular IOR Level", 0.475)
    fine = m.image(im)[2]
    # The packed height range is 10 mm; <1 mm secondary ripples break the
    # highlights on the calm side of the pool. Swells are actual mesh normals.
    normal = m.bump(fine, 0.010, 0.81, col=2)
    p = m.vec("MULTIPLY", m.co, (0.78, 1.88, 0.5))
    grain = m.noise(12.27, 1.61, p)
    m.set("Normal", m.bump(grain, 0.0028, 0.29, normal))
    wind = m.noise(0.52, 2.2, p, warp=0.13)
    m.set("Roughness", m.remap(wind, 0.24, 0.75, 0.019, 0.060))
    # Let direct shadows reach the liner without a caustic ray-tracing pass.
    path = m.node("LightPath", 5)
    tr = m.node("BsdfTransparent", 6)
    tr.inputs[0].default_value = (0.64, 0.907, 0.968, 1) if small else (0.54, 0.86, 0.948, 1)
    mx = m.node("MixShader", 7)
    for i, val in enumerate((path.outputs["Is Shadow Ray"], m.bs.outputs[0], tr.outputs[0])):
        m.wire(mx.inputs[i], val)
    m.wire(m.out.inputs["Surface"], mx.outputs[0])
    return m.mat


def _tiles(name, a, b, grout, width, height, joint, axis="xy"):
    m = _Surface(name, a)
    co = m.co
    if axis != "xy":
        # Explicit YZ projection keeps the 10 cm dimension horizontal.
        x, y, z = m.split(co, -6)
        n = m.node("CombineXYZ", -5)
        m.wire(n.inputs[0], x if axis == "xz" else y)
        m.wire(n.inputs[1], z)
        co = n.outputs[0]
    t = m.node("TexBrick", 0)
    t.offset = 0.0
    t.offset_frequency = 2
    t.squash = 1.0
    t.squash_frequency = 2
    for key, value in (
        ("Vector", co),
        ("Color1", _rgba(a)),
        ("Color2", _rgba(b)),
        ("Mortar", _rgba(grout)),
        ("Scale", 1.0),
        ("Mortar Size", joint),
        ("Mortar Smooth", 0.29),
        ("Brick Width", width),
        ("Row Height", height),
    ):
        m.wire(t.inputs[key], value)
    n = m.bump(t.outputs["Fac"], 0.004, 0.32, col=2)
    n.node.invert = True
    return m, t.outputs[0], n


def _liner(im, small, axis):
    floor = axis == "xy"
    colors = ("43b7c4", "60c9cc") if small else ("35a7ba", "4eb6c6")
    m, base, normal = _tiles(
        ("东池 " if small else "西池 ") + axis,
        *(colors if floor else ("398fc0", "479ed6")),
        "285a64" if floor else "192f39",
        0.201 if floor else 0.105,
        0.201,
        0.00195 if floor else 0.0031,
        axis,
    )
    if floor:
        light = m.image(im)[0 if small else 1]
        tone = m.mix(base, (0.43, 0.87, 0.94, 1), m.remap(light, 0.085, 1.0, 0.0, 0.68), "ADD")
        x, y, _ = m.split(m.co)
        w, l = (7.0275, 12.111) if small else (13.768, 25.027)
        near = m.op(
            "MINIMUM",
            m.op("SUBTRACT", w, m.op("ABSOLUTE", x, col=-3), -2),
            m.op("SUBTRACT", l, m.op("ABSOLUTE", y, col=-3), -2),
        )
        tone = m.mix(tone, (0.44, 0.69, 0.75, 1), m.remap(near, 0, 0.69, 0.97, 0.0), "MULTIPLY", 4)
    else:
        z = m.split(m.co)[2]
        stain = m.op("ADD", z, m.remap(m.noise(6), 0.18, 0.72, -0.012, 0.012))
        band = m.op("ABSOLUTE", m.op("SUBTRACT", stain, 0.053))
        tone = m.mix(base, (0.41, 0.54, 0.53, 1), m.remap(band, 0.005, 0.038, 0.74, 0), "MULTIPLY")
    m.set("Base Color", tone)
    m.set("Roughness", m.remap(m.noise(36, 2.0), 0.24, 0.79, 0.19, 0.41))
    m.set("Normal", normal)
    m.set("Emission Color", tone)
    m.set("Emission Strength", (0.118 if small else 0.088) if floor else 0.037)
    return m.mat


def _packets(x, y, small):
    theta = 2.76 if small else 0.402
    a = 4.1 * x + 2.42 * y + theta + 0.59 * np.sin(1.12 * y)
    b = 5.65 * y - 0.83 * x + 0.93 * np.sin(0.85 * x + theta)
    c = 10.52 * x + 4.31 * y + 1.34 * np.cos(0.92 * y + 0.8 * x)
    d = 13.55 * y - 5.52 * x + 0.85 * np.cos(2.09 * x)
    amp = 0.82 + 0.23 * np.sin(0.79 * x + 0.58 * y + theta) + 0.13 * np.cos(1.44 * x - 0.51 * y)
    return (
        (
            amp * (0.0038 * np.sin(a) + 0.0027 * np.cos(b)),
            amp * (-0.0038 * np.cos(a) - 0.0027 * np.sin(b)),
            7.04,
        ),
        (
            amp * (0.00184 * np.cos(c) + 0.00129 * np.sin(d)),
            amp * (0.00184 * np.sin(c) + 0.00129 * np.cos(d)),
            11.32,
        ),
    )


def _animate(o, points, packets, ndiscs=0):
    # Two quadrature pairs implement travelling gravity waves, with angular
    # speed ~sqrt(g*k). Shape keys work without Python drivers or handlers.
    o.shape_key_add(name="Basis", from_mix=False)
    for i, (p, q, omega) in enumerate(packets):
        for j, dz in enumerate((-p, q)):
            key = o.shape_key_add(name="H66 · 水波 %d%s" % (i + 1, "AB"[j]), from_mix=False)
            key.slider_min = -1.0
            key.slider_max = 2.0
            moved = points.copy()
            if ndiscs:
                # Only move the original rigid rims and hubs, not the anchors.
                rows = moved.reshape(len(dz), -1, 3)[:, : 36 * ndiscs].reshape(
                    len(dz), ndiscs, 36, 3
                )
                rows[..., 2] += dz
            else:
                moved[..., 2] += dz
            key.data.foreach_set("co", moved.ravel())
            for f in range(-5, 134, 2):
                phase = omega * (f - 1) / 24
                key.value = sin(phase) if j else 1 - cos(phase)
                key.keyframe_insert(data_path="value", frame=f)
            key.value = 0.0


def _skin(o, material, small):
    x, y = np.abs(np.array([tuple(corner) for corner in o.bound_box], dtype=float)[:, :2]).max(
        axis=0
    )
    nx, ny = int(2 * x / 0.086), int(2 * y / 0.086)
    xx, yy = np.meshgrid(np.linspace(-x, x, nx + 1), np.linspace(-y, y, ny + 1))
    packets = _packets(xx, yy, small)
    zz = WATER + packets[0][0] + packets[1][0]
    points = np.stack((xx, yy, zz), axis=-1).astype(np.float32)
    ids = np.arange(xx.size, dtype=np.int32).reshape(xx.shape)[:-1, :-1].reshape(-1, 1)
    faces = ids + np.array([0, 1, nx + 2, nx + 1], dtype=np.int32)
    mesh = D.meshes.new("H66 / " + o.name)
    mesh.vertices.add(xx.size)
    mesh.vertices.foreach_set("co", points.ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set("vertex_index", faces.ravel())
    mesh.polygons.add(ids.size)
    mesh.polygons.foreach_set("loop_start", np.arange(0, faces.size, 4, dtype=np.int32))
    mesh.polygons.foreach_set("use_smooth", np.ones(ids.size, dtype=bool))
    mesh.materials.append(material)
    mesh.update(calc_edges=True)
    o.data = mesh
    _animate(o, points, packets)
    return float(x), float(y)


def _replace(obj, table):
    # Replace slots on exactly these local meshes, never remap a source
    # material globally. The kerb, lamp poles and warning signs share paints.
    for i, mat in enumerate(obj.data.materials):
        if mat and mat.name in table:
            obj.data.materials[i] = table[mat.name]


def _discs(o, small, half_length, materials):
    """R64's hub/rim vertex groups. Preserve all end steel and tether points."""
    me = o.data
    count = int((2 * half_length - 0.26) / 0.126)
    lanes = 6 if small else 11
    xyz = np.empty((len(me.vertices), 3), dtype=np.float32)
    me.vertices.foreach_get("co", xyz.ravel())
    if len(xyz) != lanes * (36 * count + 232):
        return 0
    discs = xyz.reshape(lanes, -1, 3)[:, : 36 * count].reshape(lanes, count, 36, 3)
    center = discs[:, :, :20].mean(axis=2, keepdims=True)
    x, y, z = (center[..., i] for i in range(3))
    rnd = np.random.default_rng(728 if small else 863)
    r = rnd.uniform(0.96, 1.012, size=x.shape)
    discs[..., 0] = x + (discs[..., 0] - x) * r
    discs[..., 2] = z + (discs[..., 2] - z) * r
    # Moulded short rims, exposed hubs, and the same swell as the surface.
    discs[:, :, :20, 1] = y + 0.789 * (discs[:, :, :20, 1] - y)
    discs[:, :, 20:, 1] = y + np.where(discs[:, :, 20:, 1] < y - 0.052, -0.062, -0.035)
    packets = _packets(x, y, small)
    discs[..., 2] += (
        WATER + 0.009 + packets[0][0] + packets[1][0] - z + rnd.uniform(-0.0019, 0.0019, x.shape)
    )
    discs[..., 0] += 0.008 * np.sin(y * 1.22 + x * 1.66) * (1 - (y / half_length) ** 2)
    me.vertices.foreach_set("co", xyz.ravel())
    me.update()
    _animate(o, xyz, packets, count)
    _replace(o, materials)
    return lanes * count


def _distance(m, co, point):
    n = m.node("VectorMath", -4)
    n.operation = "DISTANCE"
    m.wire(n.inputs[0], co)
    m.wire(n.inputs[1], point)
    return n.outputs["Value"]


def _wear(m, low, high, grain, streak=False):
    co = m.vec("MULTIPLY", m.co, (3.2, 3.2, 0.31)) if streak else m.co
    cloud = m.noise(1.1, 3.6, co, warp=0.19)
    fine = m.noise(grain, 2.7)
    mottling = m.op("ADD", cloud, m.remap(fine, 0.17, 0.76, -0.114, 0.105, -2))
    return m.mix(low, high, m.remap(mottling, 0.23, 0.77), col=2), fine


def _deck(bounds=None):
    end = bounds is None
    m, base, joints = _tiles(
        "起跳端 · 旧防滑砖" if end else "池坪 · 干湿拼砖",
        "d59852" if end else "c6ab83",
        "e5bc82" if end else "d5ba94",
        "65533b" if end else "75644d",
        0.159 if end else 0.213,
        0.159 if end else 0.213,
        0.003 if end else 0.00245,
    )
    # Signed distances to the real, slightly differently rotated basin frames.
    if end:
        x, y, _ = m.split(m.co)
        edge = m.op("SUBTRACT", m.op("ABSOLUTE", y, col=-2), 25.027)
    else:
        distances = []
        for pool, w, l in bounds:
            coord = m.node("TexCoord", -7)
            coord.object = pool
            p = coord.outputs["Object"]
            x, y, _ = m.split(p, -6)
            dx = m.op("SUBTRACT", m.op("ABSOLUTE", x, col=-5), w, -4)
            dy = m.op("SUBTRACT", m.op("ABSOLUTE", y, col=-5), l, -4)
            distances.append(m.op("MAXIMUM", dx, dy, -3))
            for side, t in ((1, 0.6), (-1, -0.69)):
                d = _distance(m, p, (side * (w + 0.85), t * l, Z))
                distances.append(m.op("SUBTRACT", d, 0.44, -3))
        edge = distances[0]
        for d in distances[1:]:
            edge = m.op("MINIMUM", edge, d, -2)
    grain = m.noise(115.0, 2.0)
    tide = m.noise(1.68, 4.2, warp=0.37)
    pores = m.noise(15.9, 2.52)
    albedo = m.noise(0.35, 3.0, warp=0.22)
    moisture = m.op("ADD", tide, m.remap(pores, 0.23, 0.74, -0.063, 0.063, -2))
    margin = m.remap(edge, 0.19, 1.74, 0.227, -0.098, -1)
    puddles = m.remap(m.op("ADD", moisture, margin), 0.604, 0.702)
    residue = m.remap(moisture, 0.30, 0.72, 0.36, 0.0)
    base = m.mix(base, (0.54, 0.54, 0.5, 1), residue, "MULTIPLY", 2)
    base = m.mix(base, (0.62, 0.7, 0.71, 1), m.remap(albedo, 0.28, 0.66, 0.68, 0.05), "MULTIPLY", 3)
    m.set("Base Color", m.mix(base, (0.61, 0.59, 0.54, 1.0), puddles, "MULTIPLY", 4))
    dry = m.remap(grain, 0.21, 0.72, 0.44, 0.75)
    m.set("Roughness", m.mix(dry, (0.18, 0.18, 0.18, 1.0), puddles, col=4))
    m.set("Coat Weight", m.op("MULTIPLY", puddles, 0.86, 3))
    m.set("Coat Roughness", m.remap(pores, 0.23, 0.76, 0.068, 0.205))
    m.set("Coat IOR", 1.333)
    m.set("Normal", m.bump(grain, 0.00175, 0.28, joints))
    return m.mat


def _paint(name, low, high, rough, metal=0.0, mode="paint"):
    m = _Surface(name, high, rough, metal)
    c, grain = _wear(
        m, low, high, 94.0 if mode == "stone" else 172.0, mode in ("wall", "pillar", "terrace")
    )
    if mode in ("stone", "wall", "pillar", "terrace"):
        z = m.split(m.co, -5)[2]
        if mode == "terrace":
            # The riser faces retain splash at every tread, even at the top.
            z = m.op("FRACT", m.op("MULTIPLY", m.op("SUBTRACT", z, Z, -4), 1 / 0.356, -3), col=-2)
        co = m.vec("MULTIPLY", m.co, (2.6, 2.6, 0.48))
        archive = m.noise(3.54, 3.2, co, warp=0.25)
        stains = m.remap(archive, 0.49, 0.684)
        foot = m.remap(
            z, 0.0 if mode == "terrace" else 0.21, 0.42 if mode == "terrace" else 0.83, 0.96, 0.04
        )
        wet = m.op("MULTIPLY", foot, m.remap(archive, 0.28, 0.69, 0.32, 0.98), 2)
        c = m.mix(c, (0.42, 0.441, 0.36, 1.0), wet, "MULTIPLY", 3)
        c = m.mix(c, (0.55, 0.56, 0.49, 1.0), stains, "MULTIPLY", 4)
    if mode == "pillar":
        oxid = m.remap(grain, 0.61, 0.72, 0.0, 0.38)
        c = m.mix(c, "755b41", oxid, col=5)
    if mode in ("ceramic", "float"):
        rand = m.node("NewGeometry", -4).outputs["Random Per Island"]
        fade = m.remap(rand, 0.14, 0.97, 0.0, 0.185 if mode == "float" else 0.095)
        c = m.mix(c, (1.64, 1.34, 1.48, 1.0), fade, "MULTIPLY")
    m.set("Base Color", c)
    m.set(
        "Normal",
        m.bump(
            grain,
            0.0052 if mode == "stone" else 0.0015 if mode in ("wall", "terrace") else 0.00029,
            0.43,
        ),
    )
    m.set("Roughness", m.remap(grain, 0.2, 0.78, max(0.055, rough - 0.10), min(0.98, rough + 0.11)))
    return m.mat


def _roof():
    m = _Surface("廊棚 · 双层阳光板", "66d8ae", 0.32)
    x, y, z = m.split(m.co)
    # End ribs are 1.789 m apart. Slightly faded replacement panels sit
    # alongside older ones. Fine flutes follow the curvature down to the eaves.
    index = m.op("FLOOR", m.op("MULTIPLY", m.op("ADD", y, 29.48, -3), 30 / 53.66, -2), col=-1)
    tone = m.op("SINE", m.op("MULTIPLY", index, 4.26))
    film = m.noise(0.94, 3.5, m.vec("MULTIPLY", m.co, (0.55, 3.78, 1.0)), warp=0.16)
    rib = m.op("SINE", m.op("MULTIPLY", y, tau / 0.017, -3), col=-2)
    edge = m.remap(z, 2.565, 2.87, 0.73, 0.0)
    shade = m.op("ADD", m.remap(tone, -1, 1, -0.092, 0.09), film, 2)
    c = m.mix("329a85", "9cdbac", m.remap(shade, 0.25, 0.77, col=2), col=3)
    c = m.mix(c, (0.46, 0.57, 0.48, 1), m.op("MULTIPLY", edge, film, 2), "MULTIPLY", 4)
    m.set("Base Color", c)
    m.set("Normal", m.bump(rib, 0.00049, 0.21))
    m.set("Transmission Weight", 0.18)
    m.set("Coat Weight", 0.43)
    m.set("Coat Roughness", m.remap(film, 0.2, 0.79, 0.125, 0.3))
    tr = m.node("BsdfTranslucent", 6)
    m.wire(tr.inputs[0], c)
    mix = m.node("MixShader", 7)
    for i, v in enumerate((0.47, m.bs.outputs[0], tr.outputs[0])):
        m.wire(mix.inputs[i], v)
    m.wire(m.out.inputs["Surface"], mix.outputs[0])
    return m.mat


def _palette():
    a = {}
    for key, low, high, rough, metal, mode in (
        ("frame", "154746", "327e7f", 0.47, 0.2, "pillar"),
        ("steel", "849395", "cdd4d2", 0.158, 0.93, "paint"),
        ("foot", "c1bdae", "fff8e4", 0.33, 0.0, "ceramic"),
        ("drain", "958f76", "e7dcc1", 0.49, 0.0, "ceramic"),
        ("pad", "156daa", "3cafe6", 0.63, 0.0, "paint"),
        ("stair", "767567", "e4e2d5", 0.82, 0.0, "terrace"),
        ("stair2", "79786b", "c0bfb5", 0.79, 0.0, "terrace"),
        ("terra", "652d1c", "b25b42", 0.75, 0.0, "terrace"),
        ("red", "ac0c21", "ff303a", 0.30, 0.0, "float"),
        ("navy", "0f244d", "234f98", 0.32, 0.0, "float"),
        ("darkgreen", "062f32", "0f5551", 0.34, 0.0, "float"),
        ("gold", "cd8308", "ffd441", 0.33, 0.0, "float"),
    ):
        a[key] = _paint(key, low, high, rough, metal, mode)
    for key, col, r, metal in (
        ("aluminium", "a6aba2", 0.34, 0.57),
        ("seal", "353734", 0.66, 0.17),
        ("white", "dfddd0", 0.51, 0.03),
        ("ochre", "c48236", 0.58, 0.0),
        ("hose", "96a54c", 0.46, 0.0),
        ("rim", "617474", 0.27, 0.74),
        ("lid", "384650", 0.28, 0.11),
        ("steelblue", "466779", 0.43, 0.13),
        ("coral", "c15e3e", 0.76, 0.0),
        ("navycloth", "212f45", 0.87, 0.0),
        ("towel", "d5cbb2", 0.85, 0.0),
        ("bluecloth", "5a8791", 0.82, 0.0),
        ("bag", "40434a", 0.76, 0.0),
        ("olive", "747962", 0.83, 0.0),
        ("film", "45514f", 0.25, 0.32),
        ("shade", "1f2d33", 0.24, 0.29),
        ("blind", "888679", 0.32, 0.22),
        ("sky", "4c6c7b", 0.18, 0.43),
    ):
        a[key] = _Surface(key, col, r, metal).mat
    return a


def _walls(scene, a):
    wall = scene.objects["H64 · 灰黑毛石挡墙"]
    for i, mat in enumerate(wall.data.materials):
        if not mat:
            continue
        if "毛石 × " in mat.name:
            # The 2024 south end has dark mortar with individual chips of pale
            # aggregate. Compress the old light/dark variation between stones.
            avg = sum(mat.diffuse_color[:3]) / 3
            grey = 0.056 + 0.43 * avg
            c = (grey * 1.04, grey, grey * 0.898)
            wall.data.materials[i] = _paint(
                "湿毛石 %d" % i,
                tuple(v * 0.31 for v in c),
                tuple(v * 1.59 for v in c),
                0.75,
                mode="stone",
            )
        elif mat.name.endswith("H64_joint"):
            wall.data.materials[i] = _paint("深砂浆", "282a22", "47463b", 0.91, mode="stone")
    columns = scene.objects["H64 · 橙红柱墙与浅色横带"]
    for i, src in enumerate(columns.data.materials):
        if not src or not src.name.startswith("H64 / tile_"):
            continue
        m = _Surface("南墙面砖 " + str(i), "ba614e", source=src)
        base = m.bs.inputs["Base Color"].links[0].from_socket
        v = m.vec("MULTIPLY", m.co, (2.8, 2.8, 0.41))
        weather = m.remap(m.noise(1.96, 3.2, v), 0.32, 0.68, 0.72, 0.03)
        m.set("Base Color", m.mix(base, (0.76, 0.55, 0.50, 1.0), weather, "MULTIPLY"))
        columns.data.materials[i] = m.mat
    _replace(
        scene.objects["H64 · 白色水泥看台与红砖踏步"],
        {"R60 / H64_" + k: a[k] for k in ("stair", "stair2", "terra")},
    )
    _replace(
        scene.objects["H64 · 两座救生椅、救生圈与短凳"],
        {"R60 / H64_" + k: a[k] for k in ("frame", "steel", "foot", "pad")},
    )
    _replace(scene.objects["H64 · 弧形廊棚 · 肋架和檐水槽"], {"R60 / H64_frame": a["frame"]})
    scene.objects["H64 · 弧形廊棚 · 透明防雨板"].data.materials[0] = _roof()


class _Batch:
    """One mesh per functional group. Accumulate vertices in its local frame."""

    def __init__(self, collection, palette, matrix):
        self.collection, self.palette, self.matrix = collection, palette, matrix
        self.p, self.f, self.s, self.indices, self.mats = [], [], [], [], {}

    def add(self, points, faces, key, soft=False):
        start = len(self.p)
        self.p.extend(points)
        self.f.extend(tuple(i + start for i in f) for f in faces)
        self.s.extend([soft] * len(faces) if isinstance(soft, bool) else soft)
        self.indices.extend([self.mats.setdefault(key, len(self.mats))] * len(faces))

    def box(self, x, y, z, w, d, h, key, angle=0.0):
        u, v = cos(angle) * 0.5, sin(angle) * 0.5
        corners = [
            (x + i * w * u - j * d * v, y + i * w * v + j * d * u, z + k * h * 0.5)
            for k in (-1, 1)
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))
        ]
        self.add(
            corners,
            [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
            key,
        )

    def rows(self, rows, key, wrap=True, caps=True, soft=True):
        n, last = len(rows[0]), len(rows) - 1
        faces = []
        for i in range(last):
            a = n * i
            for j in range(n if wrap else n - 1):
                k = (j + 1) % n
                faces.append((a + j, a + k, a + n + k, a + n + j))
        smooth = [soft] * len(faces)
        if caps:
            faces.extend((tuple(reversed(range(n))), tuple(range(last * n, (last + 1) * n))))
            smooth.extend((False, False))
        self.add([p for row in rows for p in row], faces, key, smooth)

    def pipe(self, p, q, r, key, n=9, r2=None):
        a, b = Vector(p), Vector(q)
        t = (b - a).normalized()
        u = t.cross(Vector((0, 0, 1) if abs(t.z) < 0.95 else (1, 0, 0))).normalized()
        v = t.cross(u)
        ring = [u * cos(tau * j / n) + v * sin(tau * j / n) for j in range(n)]
        self.rows(
            [[tuple(c + r0 * d) for d in ring] for c, r0 in ((a, r), (b, r if r2 is None else r2))],
            key,
        )

    def path(self, path, r, key, n=7):
        rows = []
        pts = list(map(Vector, path))
        u = None
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(0, i - 1)]).normalized()
            if u is None:
                u = t.cross(Vector((0, 0, 1) if abs(t.z) < 0.96 else (1, 0, 0)))
            u = (u - t * u.dot(t)).normalized()
            v = t.cross(u)
            rows.append(
                [tuple(p + (u * cos(tau * j / n) + v * sin(tau * j / n)) * r) for j in range(n)]
            )
        self.rows(rows, key)

    def profile(self, x, y, z, pairs, key, n=16):
        self.rows(
            [
                [(x + r * cos(tau * j / n), y + r * sin(tau * j / n), z + h) for j in range(n)]
                for h, r in pairs
            ],
            key,
        )

    def pad(self, x, y, z, w, d, h, key, angle=0.0, radius=0.06):
        # A rounded rectangle, with a rolled top and bottom edge.
        rr = min(radius, w * 0.45, d * 0.45)
        rows = []
        for height, scale in ((0.0, 0.89), (0.17 * h, 1.0), (0.83 * h, 1.0), (h, 0.89)):
            ring = []
            for i, (a, b) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
                for j in range(5):
                    t = 0.5 * pi * (i + j / 4)
                    u = a * (w / 2 - rr) + rr * scale * cos(t)
                    v = b * (d / 2 - rr) + rr * scale * sin(t)
                    ring.append(
                        (
                            x + u * cos(angle) - v * sin(angle),
                            y + v * cos(angle) + u * sin(angle),
                            z + height,
                        )
                    )
            rows.append(ring)
        self.rows(rows, key)

    def commit(self, name, bevel=0.0):
        if not self.p:
            return None
        me = D.meshes.new("H66 · " + name)
        me.from_pydata(self.p, [], self.f)
        for k in self.mats:
            me.materials.append(self.palette[k])
        me.polygons.foreach_set("material_index", np.asarray(self.indices, dtype=np.int32))
        me.polygons.foreach_set("use_smooth", np.asarray(self.s, dtype=bool))
        me.update()
        ob = D.objects.new(me.name, me)
        self.collection.objects.link(ob)
        ob.matrix_world = self.matrix
        if bevel:
            mod = ob.modifiers.new("轻微滚边", "BEVEL")
            mod.width = bevel
            mod.segments = 2
            mod.limit_method = "ANGLE"
            mod.angle_limit = 0.82
            mod.use_clamp_overlap = True
            mod.harden_normals = True
        return ob


def _edges(g, x0, y0, small):
    # The original ladder feet are 70 mm radius: add rolled collars, hex
    # bolts and worn seals. Keep the full lengths and bends of the two rails.
    for side, t in ((1, 0.6), (-1, -0.69)):
        x = side * (x0 + 0.758)
        for dy in (-0.273, 0.273):
            y = t * y0 + dy
            g.profile(x, y, Z, [(0.0, 0.084), (0.004, 0.085), (0.008, 0.079)], "seal", 32)
            g.profile(
                x,
                y,
                Z,
                [(0.007, 0.080), (0.014, 0.077), (0.031, 0.073), (0.0365, 0.063), (0.043, 0.033)],
                "steel",
                32,
            )
            g.profile(x, y, Z, [(0.042, 0.030), (0.046, 0.028)], "rim", 24)
            for j in range(3):
                px, py = x + 0.053 * cos(j * tau / 3 + 0.35), y + 0.053 * sin(j * tau / 3 + 0.35)
                g.profile(px, py, Z, [(0.035, 0.0064), (0.042, 0.0064)], "rim", 6)
        # Toe strips on underwater steps.
        for j in range(3 if small else 5):
            for dx in (-0.024, -0.009, 0.006, 0.021):
                g.box(
                    side * (x0 - 0.228) + dx,
                    t * y0,
                    -0.127 - j * 0.268,
                    0.0047,
                    0.472,
                    0.0027,
                    "rim",
                )
    # Small break strips and end fixings interrupt long drainage slots.
    for side in (-1, 1):
        n = int((2 * y0 + 0.41) / 0.051)
        for j in range(1, n // 20 + 1):
            y = (2 * y0 + 0.41) * (20 * j / n - 0.5)
            x = side * (x0 + 0.381)
            g.box(x, y, Z + 0.0081, 0.179, 0.0098, 0.003, "rim")
            for q in (-1, 1):
                g.pipe(
                    (x + q * 0.065, y, Z + 0.009), (x + q * 0.065, y, Z + 0.011), 0.004, "steel", 8
                )
    # Hook sockets in the wall beyond the tether rings.
    lines = 5 if small else 10
    pitch = (x0 * 2 - 1.15) / lines
    for i in range(lines + 1):
        x = (i - lines * 0.5) * pitch
        for q in (-1, 1):
            y = q * y0
            g.pipe((x, y, 0.061), (x, y - q * 0.017, 0.061), 0.077, "rim", 24)
            g.pipe((x, y - q * 0.017, 0.061), (x, y - q * 0.029, 0.061), 0.055, "seal", 24, 0.051)
    if not small:
        for q in (-1, 1):
            for i in range(lines):
                x = (i - 4.5) * pitch
                y = q * (y0 + 0.375)
                # Blue rubber top fastening caps follow the original 5.27° slope.
                for dx in (-0.273, 0.273):
                    for dy in (-0.262, 0.262):
                        z = Z + 0.528 + 0.092 * q * dy
                        g.pipe(
                            (x + dx, y + dy, z - 0.002), (x + dx, y + dy, z + 0.002), 0.007, "rim"
                        )
                for sx in (-1, 1):
                    for sy in (-1, 1):
                        px, py = x + sx * 0.083, y + sy * 0.132
                        g.profile(px, py, Z, [(0.047, 0.017), (0.05, 0.017)], "rim", 10)
                        g.profile(px, py, Z, [(0.05, 0.011), (0.063, 0.011)], "steel", 6)
    g.commit("东池 · 扶梯法兰与格栅压条" if small else "西池 · 起跳台固定件与岸沿")


def _shelter(g):
    x0, y0, step = 8.568, -29.48, 53.66 / 15
    for i in range(31):
        y = y0 + i * step / 2

        # Convex aluminium cappings on the ribs, above the green roof.
        def at(t):
            return (x0 + 2.58 * sin(t), y, 2.567 + 2.58 * cos(t) - 2.55 * 0.738)

        g.path([at(0.74 * (j / 14 - 1)) for j in range(29)], 0.012, "aluminium")
        for phi in (-0.677, -0.401, 0, 0.401, 0.677):
            x, _, z = at(phi)
            g.pipe((x, y, z), (x + 0.025 * sin(phi), y, z + 0.025 * cos(phi)), 0.013, "rim", 6)
        if i % 2:
            continue
        for side in (-1, 1):
            x = x0 + side * 1.565
            g.box(x, y, Z + 0.054, 0.186, 0.178, 0.025, "rim")
            for dx in (-0.096, 0.096):
                for dy in (-0.09, 0.09):
                    g.profile(x + dx, y + dy, Z, [(0.049, 0.014), (0.064, 0.014)], "rim", 6)
            g.box(x + side * 0.071, y, 2.448, 0.012, 0.139, 0.205, "frame")
            for dz in (-0.065, 0.065):
                g.pipe(
                    (x + side * 0.072, y, 2.448 + dz),
                    (x + side * 0.088, y, 2.448 + dz),
                    0.014,
                    "rim",
                    6,
                )
        if i // 2 in (2, 5, 8, 11, 14):
            x = x0 - 1.491
            for z in (0.379, 1.48, 2.384):
                g.profile(x, y, z, [(-0.024, 0.061), (0.024, 0.061)], "aluminium", 12)
            g.path(
                [
                    (x, y, 0.37),
                    (x, y, 0.304),
                    (x + 0.026, y, 0.264),
                    (x + 0.06, y, 0.244),
                    (x + 0.17, y, 0.244),
                ],
                0.053,
                "frame",
                12,
            )
            g.pipe((x + 0.17, y, 0.244), (x + 0.173, y, 0.244), 0.047, "seal", 12)
    # The existing four boards are retained, including the original glyphs.
    for j in range(4):
        x = -2.562 - j * 3.75
        y = -30.516 - 0.00425 * (x + 30.692) + 0.202 + 0.087
        for sx in (-0.445, 0.445):
            for sz in (-0.471, 0.471):
                g.pipe(
                    (x + sx, y - 0.01, 2.807 + sz),
                    (x + sx, y + 0.005, 2.807 + sz),
                    0.012,
                    "aluminium",
                    8,
                )
    g.commit("廊棚 · 压条、落水弯管与节点")


def _towel(g, x, y, z, key, trim, length=0.61):
    # Drape one end of the cloth across the bench edge, with a continuous hem.
    rows = []
    for i in range(31):
        t = i / 30
        u = t * length
        a = min(max((u - 0.326) / 0.044, 0.0), pi / 2)
        dx = min(0.326, u) + 0.044 * sin(a)
        dz = -0.044 * (1 - cos(a)) - max(0.0, u - 0.326 - 0.044 * pi / 2)
        row = []
        for j in range(23):
            v = j / 22
            fold = (
                0.0065 * sin(20 * v + 1.26 * t)
                + 0.0048 * cos(39 * v - 1.6 * t)
                + 0.008 * sin(8 * v + 1.07 * t)
            )
            row.append(
                (
                    x + dx + fold * sin(a),
                    y + (v - 0.5) * (0.36 + 0.012 * sin(t * 8)) + 0.052 * t,
                    z + dz + fold * cos(a) + (0.012 * sin(11 * v) + 0.006 * cos(31 * v)) * t**6,
                )
            )
        rows.append(row)
    for i in range(len(rows) - 1):
        g.rows([rows[i + 1], rows[i]], trim if i in (25, 27, 28) else key, False, False)


def _bottle(g, x, y, z, key):
    g.profile(
        x,
        y,
        z,
        [
            (0.0, 0.029),
            (0.004, 0.034),
            (0.018, 0.035),
            (0.047, 0.035),
            (0.052, 0.033),
            (0.059, 0.035),
            (0.185, 0.034),
            (0.19, 0.033),
            (0.204, 0.028),
            (0.207, 0.025),
        ],
        key,
        20,
    )
    g.profile(x, y, z, [(0.206, 0.027), (0.21, 0.029), (0.237, 0.029), (0.242, 0.027)], "lid", 18)
    g.profile(x, y, z, [(0.208, 0.029), (0.212, 0.029)], "aluminium", 18)
    g.profile(x, y, z, [(0.24, 0.012), (0.25, 0.011)], "seal", 14)


def _kit(g):
    x, y0, step = 8.568 - 0.72, -29.48, 53.66 / 15
    for bay, fabric, trim in (
        (1, "towel", "coral"),
        (4, "bluecloth", "white"),
        (10, "coral", "navycloth"),
    ):
        y = y0 + (bay + 0.5) * step
        _towel(g, x - 0.133, y - 0.44, 0.661, fabric, trim, 0.67 if bay == 4 else 0.584)
        _bottle(g, x + 0.075, y + 0.13, 0.644, "steelblue" if bay == 1 else "white")
        if bay == 4:
            # A second towel and one sports bag occupy only one bench.
            _bottle(g, x - 0.077, y + 0.043, 0.644, "ochre")
            g.pad(x, y + 0.55, 0.644, 0.325, 0.50, 0.22, "navycloth", 0.112, 0.09)
            g.pad(x, y + 0.55, 0.861, 0.30, 0.47, 0.046, "bag", 0.112, 0.08)
            for i in (-1, 1):
                g.path(
                    [
                        (
                            x + i * 0.116,
                            y + 0.55 + 0.15 * cos(t * pi / 15),
                            0.868 + 0.192 * sin(t * pi / 15),
                        )
                        for t in range(16)
                    ],
                    0.013,
                    "seal",
                )
            g.pad(x + 0.148, y + 0.524, 0.674, 0.054, 0.291, 0.14, "steelblue", 0.112, 0.024)
        else:
            for j in range(2 if bay == 1 else 3):
                g.pad(
                    x,
                    y + 0.628,
                    0.644 + 0.036 * j,
                    0.271,
                    0.418,
                    0.036,
                    ("pad", "ochre", "white")[j],
                    0.115 * sin(j + 1),
                    0.067,
                )
    # A few stacked training boards at the south end, behind the starting blocks.
    for j in range(3):
        g.pad(
            -16.28 + 0.009 * j,
            -29.65,
            Z + 0.037 * j,
            0.43,
            0.28,
            0.037,
            ("pad", "white", "frame")[j],
            -0.24 + 0.131 * j,
            0.081,
        )
    # At the support building a hose lies in loose coils, clear of the passage.
    line = []
    for j in range(201):
        t = j / 200
        r = 0.317 + t * 0.153
        line.append((23.22 + r * cos(8 * pi * t), 4.71 + 0.73 * r * sin(8 * pi * t), Z + 0.014))
    line.extend(
        [
            (23.7, 4.86, Z + 0.014),
            (23.83, 4.99, Z + 0.014),
            (24.07, 4.96, Z + 0.014),
            (24.39, 4.79, Z + 0.014),
            (24.61, 4.79, Z + 0.014),
        ]
    )
    g.path(line, 0.0134, "hose")
    g.pipe((24.60, 4.79, Z + 0.018), (24.704, 4.79, Z + 0.018), 0.017, "rim")
    g.commit("廊下 · 早课浮板、毛巾与水壶")


def _pane(g, center, z, width, height, outward, material, drawn, r):
    # Keep the original jambs, centre sash, top lights and open windows.
    for side in (-1, 1):
        w = width / 2 - 0.053
        x = center + side * (width / 4 + 0.006)
        g.box(x, outward * 0.071, z, w, 0.003, height - 0.065, material)
        if drawn:
            extent = r.uniform(0.17, 0.83)
            u = x + side * w * 0.5 * (1 - extent)
            # Beneath the transom and just behind the frame. Long, subtle
            # highlights between the curtain folds suggest an occupied room.
            lower = z - height * 0.472
            upper = z + height * (0.21 if outward > 0 else 0.47)
            rows = []
            for t in (0.0, 1.0):
                rows.append(
                    [
                        (
                            u + (j / 14 - 0.5) * w * extent,
                            outward * (0.076 + 0.0026 * sin(j * 2.16 + t * 0.64)),
                            lower + t * (upper - lower),
                        )
                        for j in range(15)
                    ]
                )
            g.rows(rows, drawn, False, False, False)


def _laundry(g, x, y, z, width, length, key, phase, shirt):
    # Shoulder, sleeve and hem profiles occupy different distances from the
    # rail. No cloth plane cuts through the balcony parapet.
    if shirt:
        g.path(
            [(x - 0.229, y, z - 0.108), (x, y, z - 0.015), (x + 0.229, y, z - 0.108)],
            0.007,
            "aluminium",
        )
        g.path(
            [
                (x, y, z - 0.037),
                (x, y, z + 0.012),
                (x, y - 0.017, z + 0.023),
                (x, y - 0.03, z + 0.007),
            ],
            0.006,
            "aluminium",
        )
    rows = []
    cut = (
        (
            (0.0, 0.24),
            (0.074, 0.45),
            (0.109, 0.67),
            (0.326, 0.72),
            (0.355, 0.474),
            (0.57, 0.461),
            (0.82, 0.49),
            (1.0, 0.51),
        )
        if shirt
        else ((0.0, 0.5), (0.21, 0.5), (0.63, 0.5), (1.0, 0.5))
    )
    for t, k in cut:
        row = []
        for j in range(17):
            s = j / 16 - 0.5
            d = 0.031 * sin(s * 17 + t + phase) + 0.018 * cos(s * 37 + 2.4 * t)
            row.append(
                (
                    x + 2 * s * k * width + 0.045 * sin(phase) * t,
                    y + d + 0.056 * t * t,
                    z - (0.034 if shirt else 0) - t * length + 0.025 * sin(14 * s + phase) * t,
                )
            )
        rows.append(row)
    g.rows(rows, key, False, False)
    if not shirt:
        for side in (-1, 1):
            g.box(x + side * width * 0.387, y, z, 0.024, 0.067, 0.078, "ochre")


def _balconies(scene, collection, a, origin):
    # Wall endpoints are those of 693341417 from R64 layout.json. Projection
    # follows the floor and opening formulae in newcampus/design.py.
    ob = scene.objects.get("住宅 ｜ 693341417")
    if ob is None:
        return 0
    length = math.hypot(51.446, 0.632)
    angle = math.atan2(0.632, 51.446)
    start = (-26.043, -39.587, ob.matrix_world.translation.z - origin.translation.z)
    frame = origin @ Matrix.Translation(start) @ Matrix.Rotation(angle, 4, "Z")
    g = _Batch(collection, a, frame)
    levels = int(ob.get("地上层数", 7))
    n = round((length - 0.9) / 3.42)
    step = (length - 0.65) / n
    r = Random(341417)
    cloth = ("towel", "navycloth", "white", "bluecloth", "olive", "coral", "steelblue")
    count = 0
    for j in range(n):
        x = 0.325 + (j + 0.5) * step
        for k in range(1, levels):
            z = 0.31 + 3.15 * (k + 0.536)
            glass = r.choice(("film", "shade", "sky", "shade", "film"))
            curtain = r.choice(("blind", "steelblue", "film")) if r.random() < 0.47 else None
            _pane(g, x, z, step * 0.67, 3.15 * 0.55, 1, glass, curtain, r)
            # Drying rail and two ends fastened below the slab. Leave many
            # balconies empty; the base already has a few items near the rail.
            if r.random() < 0.32:
                ry = 0.682
                top = z + r.uniform(0.82, 0.994)
                g.pipe((x - 1.28, ry, top), (x + 1.28, ry, top), 0.016, "aluminium")
                for dx in (-1.28, 1.28):
                    g.pipe((x + dx, ry, top), (x + dx, 0.12, top + 0.085), 0.014, "rim")
                left = r.uniform(-0.78, 0.18)
                for u in range(r.choice((1, 2, 2, 3))):
                    x0 = x + left + 0.54 * u
                    if x0 > x + 1.02:
                        break
                    _laundry(
                        g,
                        x0,
                        ry,
                        top,
                        r.uniform(0.38, 0.51),
                        r.uniform(0.57, 0.96),
                        r.choice(cloth),
                        r.uniform(0.05, tau),
                        r.random() < 0.65,
                    )
                    count += 1
            if r.random() < 0.24:
                # A towel folded over the railing has a longer inward tail.
                u = x + r.uniform(-0.77, 0.77)
                key = r.choice(cloth)
                w = r.uniform(0.4, 0.82)
                _laundry(
                    g, u, 1.082, z + 0.071, w, r.uniform(0.44, 0.72), key, r.uniform(0, tau), False
                )
                g.box(u, 1.028, z + 0.076, w, 0.146, 0.018, key)
                count += 1
    for j in (2, 8, 12):
        x = 0.325 + j * step
        g.pipe((x, 1.15, 0.22), (x, 1.15, 3.15 * levels + 0.16), 0.051, "white", 12)
        for k in range(1, levels):
            z = 0.31 + 3.15 * (k + 0.536)
            g.profile(x, 1.15, z - 0.874, [(-0.051, 0.061), (0.051, 0.061)], "aluminium", 12)
            g.box(x, 1.04, z - 0.874, 0.042, 0.198, 0.054, "rim")
    g.commit("南侧住宅 · 晾衣杆、衣物与窗帘")
    return count


def _annex(scene, collection, a, origin):
    ob = scene.objects.get("配套用房 ｜ 921932536")
    if ob is None:
        return 0
    length = math.hypot(13.353, 0.177)
    angle = math.atan2(0.177, 13.353)
    start = (11.005, 5.743, ob.matrix_world.translation.z - origin.translation.z)
    frame = origin @ Matrix.Translation(start) @ Matrix.Rotation(angle, 4, "Z")
    g = _Batch(collection, a, frame)
    step = (length - 0.65) / 3
    r = Random(932536)
    for j in range(3):
        x = 0.325 + (j + 0.5) * step
        w = step * 0.67
        for k in range(2):
            z = 0.31 + 3.52 * (k + 0.536)
            _pane(
                g,
                x,
                z,
                w,
                3.52 * 0.55,
                -1,
                ("shade", "film", "sky", "shade", "sky", "film")[j * 2 + k],
                "blind" if (k + j) % 2 else None,
                r,
            )
            g.box(x, -0.139, z - 0.998, w + 0.21, 0.346, 0.082, "aluminium")
            g.box(x, -0.079, z + 0.553, w, 0.041, 0.058, "aluminium")
            if k == 0:
                # Grilles on lower transoms echo the nearby support building.
                for i in range(4):
                    g.box(x, -0.124, z + 0.642 + i * 0.081, w - 0.015, 0.057, 0.025, "rim")
            if j == 1 and k == 1:
                for i in range(9):
                    g.box(
                        x + 0.25 * w, -0.135, z + 0.65 + i * 0.034, w * 0.45, 0.121, 0.016, "white"
                    )
    for dx in (length - 0.29,):
        g.pipe((dx, -0.223, 0.494), (dx, -0.223, 7.47), 0.061, "aluminium", 12)
        for z in (0.624, 3.27, 4.51, 6.96):
            g.profile(dx, -0.223, z, [(-0.045, 0.07), (0.045, 0.07)], "rim", 12)
            g.box(dx, -0.122, z, 0.079, 0.185, 0.066, "rim")
        g.path(
            [
                (dx, -0.223, 0.55),
                (dx, -0.24, 0.512),
                (dx, -0.35, 0.501),
                (dx, -0.434, 0.451),
                (dx, -0.451, 0.234),
            ],
            0.058,
            "aluminium",
            10,
        )
    # Slotted vents and external junction box, away from the hose coil.
    for x in (4.601, 8.835):
        g.box(x, -0.052, 0.783, 0.779, 0.126, 0.331, "shade")
        for t in range(7):
            g.box(x, -0.121, 0.646 + 0.046 * t, 0.784, 0.045, 0.018, "aluminium")
    g.box(0.69, -0.144, 1.424, 0.312, 0.292, 0.58, "white")
    g.box(0.69, -0.299, 1.424, 0.273, 0.024, 0.53, "aluminium")
    g.pipe((0.69, -0.118, 1.69), (0.69, -0.118, 3.94), 0.019, "rim")
    g.commit("配套房 · 百叶、窗台与落水管", 0.003)
    return 6


def enhance(scene, assets):
    """Enrich one R64 pool in place, retaining source objects, tags and views.

    assets is accepted for the R66 pipeline.  No files are read or written.
    The return value contains only scalars, lists and dictionaries.
    """
    existing = scene.objects.get("H66 · 廊棚 · 压条、落水弯管与节点")
    if existing is not None:
        return {"pool66": "already applied"}
    objects = scene.objects
    deck = objects["H64 · 三孔拼砖池坪"]
    origin = deck.matrix_world.copy()
    parent = D.collections.get("H64 · 华山双池") or scene.collection
    collection = D.collections.new(TAG)
    parent.children.link(collection)
    a = _palette()
    im = _irradiance()
    replace = {
        "R60 / H64_" + k: a[k]
        for k in ("darkgreen", "gold", "red", "navy", "steel", "foot", "drain", "pad")
    }
    bounds = []
    report = {"pool66": "R66", "basins": []}
    for tag, small in ((SMALL, True), (LARGE, False)):
        skin = objects[tag + WAVE]
        x, y = _skin(skin, _water(im, small), small)
        bounds.append((skin, x, y))
        liner = objects[tag + "水下砖衬与侧壁"]
        _replace(
            liner,
            {
                "H64 / " + key: _liner(im, small, axis)
                for key, axis in (("floor_xy", "xy"), ("edge_yz", "yz"), ("edge_xz", "xz"))
            },
        )
        for suffix in ("白釉收口砖与溢水格栅", "扶梯弯管与踏板"):
            _replace(objects[tag + suffix], replace)
        discs = _discs(objects[tag + "分道浮盘及池端钢扣"], small, y, replace)
        if not small:
            _replace(
                objects[tag + "十台 · 青蓝防滑面与抓杆"], {**replace, "H64 / start_xy": _deck()}
            )
        _edges(_Batch(collection, a, skin.matrix_world.copy()), x, y, small)
        report["basins"].append(
            {
                "width": round(2 * x, 4),
                "length": round(2 * y, 4),
                "water_faces": len(skin.data.polygons),
                "discs": discs,
            }
        )
    deck.data.materials[0] = _deck(bounds)
    _walls(scene, a)
    _kit(_Batch(collection, a, origin))
    report["laundry"] = _balconies(scene, collection, a, origin)
    report["annex_windows"] = _annex(scene, collection, a, origin)
    _shelter(_Batch(collection, a, origin))
    report["detail_meshes"] = len(collection.objects)
    report["detail_vertices"] = sum(len(o.data.vertices) for o in collection.objects)
    return report
