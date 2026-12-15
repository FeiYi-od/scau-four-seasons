# SPDX-License-Identifier: GPL-3.0-only
"""R66 / bicycle close-ups. Works in the R60 bike and R64 rest frames.
Only the added instrument switches as a group. No operators, scene handlers,
light/camera changes, world-space textures, or dependency on the hand solver.
"""

from math import sin, cos, tau, pi, sqrt
from pathlib import Path
import random
import re
import bpy
from mathutils import Vector, Matrix
import numpy as np


def _smooth(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3.0 - 2.0 * x)


def _bell(a, w):
    return np.exp(-0.5 * (a / w) ** 2)


def _get(items, key, cols=3):
    buf = np.empty(len(items) * cols, dtype="f")
    items.foreach_get(key, buf)
    return buf.astype(float).reshape(-1, cols)


def _put(items, key, arr):
    items.foreach_set(key, np.asarray(arr, dtype="f").ravel())


# Right grip basis in the original, unsteered wrist space. In millimetres.
_HUB = np.array([227.148, -248.4, 881.096])
_X = np.array([-59.0, -300.0, -18.0])
_X /= np.linalg.norm(_X)
_Y = np.array([1.0, 0.0, 0.0]) - _X * _X[0]
_Y /= np.linalg.norm(_Y)
_BAR = np.column_stack((_X, _Y, np.cross(_X, _Y)))
_HINGES = np.array(
    [[-29.4034, 23.5960, 39.1390], [-30.3822, 51.6235, 35.7661], [-31.2502, 74.2723, 24.8161]]
)


def _turn(v, center, angle):
    d = v - center
    y, z = d[:, 1], d[:, 2]
    c, s = np.cos(angle), np.sin(angle)
    out = v.copy()
    out[:, 1] = center[1] + c * y - s * z
    out[:, 2] = center[2] + s * y + c * z
    return out


def _wrap(xyz, rest=None, flex=(56.0, 103.0, 132.0), tuck=1.0):
    """Flex MCP, PIP and DIP about the metacarpal plane. The visible side
    of the nail stays rigid on the distal phalanx. Use a C1 soft contact
    against the tops of the tapered, rotating rubber ribs.
    """
    p = (xyz - _HUB) @ _BAR
    if rest is None:
        b = np.ones(len(xyz))
        weights = (b, b, b)
    else:
        x, y, z = rest.T
        along = y - 0.4 * z
        b = _smooth((along - 99.0) / 37.0) * _smooth((-x - 8.0) / 14.0) * _smooth((y - 92.0) / 20.0)
        b *= _smooth((p[:, 1] - 4.0) / 14.0) * _smooth((x + 56.0) / 10.0)
        weights = (b, b * _smooth((along - 134.0) / 22.0), b * _smooth((along - 162.0) / 20.0))
    angles = np.diff(np.r_[0.0, np.radians(np.array([6.862, 25.8023, 54.9861]) - np.asarray(flex))])
    for i in (2, 1, 0):
        p = _turn(p, _HINGES[i], angles[i] * weights[i])
    p[:, 0] += 2.65 * weights[1] * tuck
    if rest is not None:
        r = np.linalg.norm(p[:, 1:], axis=1)
        rib = np.interp(p[:, 0], [-55.0, -46.0, -44.0, 38.0], [23.0, 22.45, 22.438, 21.126])
        lift = 0.36 * np.logaddexp(0.0, (rib + 0.22 - r) / 0.36)
        p[:, 1:] *= (1.0 + lift * _smooth(b * 3.0) / np.maximum(r, 0.01))[:, None]
    return p, b


def _cover_key(obj, name, xyz, owner, expression, roll=False):
    key = obj.shape_key_add(name=name, from_mix=False)
    _put(key.data, "co", xyz * 0.001)
    d = key.driver_add("value").driver
    d.type = "SCRIPTED"
    for varname, prop in [("u", "cover_brake")] + ([("v", "throttle")] if roll else []):
        q = d.variables.new()
        q.name = varname
        q.type = "SINGLE_PROP"
        q.targets[0].id = owner
        q.targets[0].data_path = '["' + prop + '"]'
    d.expression = expression


def _hand_keys(obj, owner, offset=None, rest=None):
    """Shape deltas relative to the original grip remain available.
    The normal right index curls around the throttle. Set cover_brake to
    one *before* pulling the brake to return to R64's lever-contact solve.
    """
    me = obj.data
    blocks = me.shape_keys.key_blocks
    home = _get(blocks[0].data, "co") * 1000.0
    skin = rest is not None
    if skin:
        for key in list(blocks):
            posed = _get(key.data, "co") * 1000.0 + offset
            _put(key.data, "co", posed * 0.001)
        _put(me.vertices, "co", (home + offset) * 0.001)
    if obj["pilot64"].startswith("R."):
        # The nail mesh is five equally sized islands in anatomical order.
        count = len(home) if skin else len(home) // 5
        basis = home + offset if skin else home.copy()
        original_roll = _get(blocks[-1].data, "co") * 1000.0 - basis
        # Lift the fingertip in an arc OVER the lever. Direct interpolation
        # between grasp and brake would pass the distal pad through it.
        path = [
            ((56.0, 103.0, 132.0), 1.0),
            ((36.0, 96.0, 130.0), 0.87),
            ((9.0, 78.0, 121.0), 0.70),
            ((-11.0, 55.0, 96.0), 0.54),
            ((-17.0, 29.0, 69.0), 0.4),
            ((0.0, 22.0, 58.0), 0.14),
        ]
        for i, (angles, tuck) in enumerate(path):
            p, influence = _wrap(home[:count], rest, angles, tuck)
            a = basis.copy()
            a[:count] += p @ _BAR.T + _HUB - home[:count]
            _cover_key(obj, f"右食指 · 搭闸 {i}/6", a, owner, f"max(0.,1.-abs(u*6.-{i}))")
            if i == 0:
                turn = _turn(p, np.zeros(3), np.radians(3.65))
                adjust = basis.copy()
                adjust[:count] += influence[:, None] * ((turn - p) @ _BAR.T - original_roll[:count])
                _cover_key(
                    obj,
                    "右食指 · 转把补偿",
                    adjust,
                    owner,
                    "max(0.,1.-u*2.)*min(1.,max(0.,v))",
                    True,
                )
    me.update()


def _skin(obj, owner):
    me = obj.data
    rest = _get(me.attributes["腕掌坐标"].data, "vector") * 1000.0
    x, y, z = rest.T
    side = 1 if obj["pilot64"].startswith("L.") else -1
    # In the flat rest hand the back slopes into the knuckles. Keep
    # all modelling above the palm and clear of the watch/arm transition.
    dorsal = _smooth((z + 4.0) / 9.0) * _smooth((y - 4.0) / 22.0) * _smooth((128.0 - y) / 18.0)
    ridge = np.zeros_like(x)
    joint = np.zeros_like(x)
    hollow = np.zeros_like(x)
    vein = np.zeros_like(x)
    for j, (cx, cy) in enumerate(((-28.46, 113.2), (0.0, 112.24), (21.24, 105.93), (41.45, 95.53))):
        tendon = cx * (0.42 + 0.58 * _smooth((y - 3.0) / cy)) + 1.4 * np.sin(
            y * 0.045 + j + 0.37 * side
        )
        ridge += _bell(x - tendon, 3.4) * _bell(y - cy * 0.66, 28.0) * (0.86 - 0.08 * j)
        joint += _bell(x - cx, 7.35) * _bell(y - cy + 4.0, 8.1)
        if j < 3:
            hollow += _bell(x - tendon - 10.4, 4.7) * _bell(y - cy + 12.0, 12.3)
    for j, (a, b, phase) in enumerate(((-19.0, 12.0, 1.4), (8.0, -17.0, 2.3), (18.0, 8.0, 1.6))):
        u = (
            a
            + b * _smooth((y - 5.0) / 90.0)
            + 2.2 * np.sin(y * 0.09 + phase + 0.8 * side)
            + 0.83 * np.sin(0.17 * y + j)
        )
        vein += _bell(x - u, 2.35) * _bell(y - 41.0 - j * 7.0, 23.0)
    gain = dorsal * (1.15 * ridge + 1.62 * joint - 0.64 * hollow + 0.38 * vein)
    # Derive displacements from the imported back-of-hand normals.
    n = _get(me.vertices, "normal")
    n[:, 2] = np.maximum(n[:, 2], 0.5)
    n /= np.maximum(1.0e-8, np.linalg.norm(n, axis=1))[:, None]
    _hand_keys(obj, owner, n * gain[:, None], rest)
    c = me.color_attributes["原生肤色"]
    rgb = _get(c.data, "color", 4)
    crease = _get(me.attributes["指节"].data, "value", 1)[:, 0]
    atlas = _get(me.attributes["指背曲面"].data, "vector")
    dist = np.minimum(abs(atlas[:, 1]), abs(atlas[:, 2]))
    patch = (
        0.54 * np.sin(x * 0.114 + y * 0.053)
        + 0.38 * np.sin(0.17 * y - 0.127 * x)
        + 0.24 * np.sin(0.307 * y + 0.159 * x + side)
        + 0.14 * np.sin(0.581 * x + 0.641 * y)
    )
    # Tan, flushing over the bony landmarks, desaturated vessels, pale
    # contour at the wristwatch. These fields deform with the skin.
    rgb[:, :3] *= [0.845, 0.74, 0.666]
    rgb[:, :3] += (patch * dorsal)[:, None] * [0.033, 0.018, 0.011]
    rgb[:, :3] += (joint * dorsal)[:, None] * [0.025, -0.040, -0.022]
    rgb[:, :3] += (vein * dorsal)[:, None] * [-0.055, -0.009, 0.006]
    rgb[:, :3] -= (hollow * dorsal)[:, None] * [0.037, 0.031, 0.022]
    rgb[:, :3] += (crease * _bell(dist, 6.7))[:, None] * [0.014, -0.032, -0.012]
    rgb[:, :3] += _bell(y + 21.0, 10.0)[:, None] * [0.041, 0.036, 0.028]
    _put(c.data, "color", np.clip(rgb, 0.01, 1.0))
    me.update()


def _sleeve(obj):
    """Broader diagonal gathers, with zero displacement on stitched edges.
    Both layers use identical coordinates in the knitted cloth."""
    me = obj.data
    q = _get(me.attributes["纤维方向"].data, "vector")
    x, y, h = q.T
    t = np.arctan2(y, x)
    side = 1 if obj["pilot64"].startswith("L.") else -1
    lo = h.min()
    seam = -0.42 + 0.066 * side + 0.077 * np.sin(0.022 * h) - 0.35 * (h - lo) / (h.max() - lo)
    fade = _smooth((1.0 - np.cos(t - seam)) / 0.069) * _smooth((h - lo - 15.0) / 7.0)
    rolls = np.zeros_like(h)
    for i, (d, tilt, width, amp) in enumerate(
        (
            (24.0, 5.0, 1.8, 0.68),
            (35.0, -7.0, 2.35, 1.25),
            (50.0, -10.0, 3.1, 1.47),
            (67.0, -10.0, 3.9, 1.34),
            (94.0, 11.0, 5.0, 0.94),
            (122.0, 9.0, 6.7, 0.63),
        )
    ):
        w = t + i * 0.69 + side * 0.88
        l = h - lo - d - tilt * np.cos(w) - 1.65 * np.sin(t * 3.0 - i)
        rolls += amp * (0.54 + 0.46 * np.sin(w + 0.61)) ** 2 * _bell(l, width)
    pos = _get(me.vertices, "co")
    # Each layer has a 76-sample ring around the arm.
    center = pos.reshape((-1, 76, 3)).mean(axis=1).repeat(76, axis=0)
    radial = pos - center
    radial /= np.maximum(0.0001, np.linalg.norm(radial, axis=1))[:, None]
    _put(me.vertices, "co", pos + radial * (fade * rolls * 0.001)[:, None])
    me.update()


def _node(nt, name, x, y):
    n = nt.nodes.new("ShaderNode" + name)
    n.location = (x, y)
    return n


def _shader(m):
    return next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def _input(nt, socket, value):
    if hasattr(value, "node"):
        nt.links.new(value, socket)
    else:
        for l in list(socket.links):
            nt.links.remove(l)
        socket.default_value = value


def _source(s):
    return s.links[0].from_socket if s.is_linked else tuple(s.default_value)


def _noise(nt, co, scale, detail, y):
    n = _node(nt, "TexNoise", -1540, y)
    _input(nt, n.inputs["Vector"], co)
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = detail
    n.inputs["Roughness"].default_value = 0.638
    return n.outputs["Fac"]


def _mix(nt, mode, a, b, fac, y=460):
    n = _node(nt, "MixRGB", -530, y)
    n.blend_type = mode
    for i, val in enumerate((fac, a, b)):
        _input(nt, n.inputs[i], val)
    return n.outputs[0]


def _range(nt, a, lo, hi, t0=0.23, t1=0.74, y=0):
    n = _node(nt, "MapRange", -1080, y)
    n.clamp = True
    for s, value in zip(list(n.inputs)[:5], (a, t0, t1, lo, hi)):
        _input(nt, s, value)
    return n.outputs[0]


def _coat(nt, bs, weight, rough):
    _input(nt, bs["Coat Weight"], weight)
    _input(nt, bs["Coat Roughness"], rough)


def _grain(nt, bs, tex, deep, strength, layer=False):
    n = _node(nt, "Bump", -490, -470)
    n.inputs["Distance"].default_value = deep
    n.inputs["Strength"].default_value = strength
    _input(nt, n.inputs["Height"], tex)
    if layer and bs["Normal"].is_linked:
        _input(nt, n.inputs["Normal"], _source(bs["Normal"]))
    _input(nt, bs["Normal"], n.outputs["Normal"])


def _mat(name, col, rough, metal=0.0, coat=0.0, emit=0.0):
    m = bpy.data.materials.new("R66 · " + name)
    m.use_nodes = True
    m.diffuse_color = (*col, 1)
    bs = _shader(m).inputs
    bs["Base Color"].default_value = (*col, 1.0)
    bs["Metallic"].default_value = metal
    bs["Roughness"].default_value = rough
    if coat:
        _coat(m.node_tree, bs, coat, 0.14)
    if emit:
        bs["Emission Color"].default_value = (*col, 1.0)
        bs["Emission Strength"].default_value = emit
    return m


def _finish(m, spec, base=None):
    nt = m.node_tree
    bs = _shader(m).inputs
    # Coordinates on the mesh survive steering, the helmet lift, and
    # large campus translations. In particular no world-space wear swims.
    co = _node(nt, "TexCoord", -1910, 130).outputs["Object"]
    low, high, amount, grain, deep, strength, coat, metal = spec
    broad = _noise(nt, co, 34.0, 3.9, 410)
    salt = _noise(nt, co, grain, 2.25, -240)
    dust = _range(nt, broad, 0.0, amount, 0.29, 0.75, 410)
    grime = _mix(
        nt,
        "MIX",
        base if base is not None else _source(bs["Base Color"]),
        (0.21, 0.176, 0.135, 1.0),
        dust,
    )
    _input(nt, bs["Base Color"], grime)
    _input(nt, bs["Roughness"], _range(nt, broad, low, high))
    _input(nt, bs["Metallic"], metal)
    _grain(nt, bs, salt, deep, strength)
    _coat(nt, bs, coat, 0.215)
    return m


def _rider_material(m, kind):
    nt = m.node_tree
    bs = _shader(m).inputs
    if kind == "skin":
        # Skin detail remains in the original rest parametrisation.
        co = _node(nt, "Attribute", -2170, -870)
        co.attribute_name = "腕掌坐标"
        freckles = _noise(nt, co.outputs["Vector"], 450.0, 2.1, -850)
        cloud = _noise(nt, co.outputs["Vector"], 74.0, 3.6, -1160)
        pigment = _range(nt, freckles, 0.0, 0.54, 0.707, 0.813, -805)
        spot = _mix(nt, "MIX", _source(bs["Base Color"]), (0.193, 0.072, 0.034, 1.0), pigment, -810)
        _input(nt, bs["Base Color"], spot)
        _input(nt, bs["Roughness"], _range(nt, cloud, 0.35, 0.568, y=-1140))
        bs["Subsurface Weight"].default_value = 0.218
        bs["Subsurface Scale"].default_value = 0.00134
        bs["Subsurface Radius"].default_value = (1.0, 0.42, 0.22)
        bs["Specular IOR Level"].default_value = 0.318
        for n in nt.nodes:
            if n.type == "BUMP":
                n.inputs["Strength"].default_value = 0.355
    elif kind == "fabric":
        co = _node(nt, "Attribute", -1960, -680)
        co.attribute_name = "纤维方向"
        macro = _noise(nt, co.outputs["Vector"], 0.076, 3.0, -680)
        amount = _range(nt, macro, 0.09, 0.28, y=-705)
        _input(
            nt,
            bs["Base Color"],
            _mix(nt, "MULTIPLY", _source(bs["Base Color"]), (0.32, 0.44, 0.48, 1.0), amount, -680),
        )
        bs["Sheen Weight"].default_value = 0.242
        bs["Sheen Roughness"].default_value = 0.726
        bs["Specular IOR Level"].default_value = 0.26
    elif kind == "nail":
        _input(
            nt,
            bs["Base Color"],
            _mix(nt, "MULTIPLY", _source(bs["Base Color"]), (0.91, 0.81, 0.78, 1.0), 1.0),
        )
        _coat(nt, bs, 0.085, 0.272)
        bs["Roughness"].default_value = 0.414


def _vehicle(bike):
    # R60 stores the entire palette on each mesh, including unused slots.
    # Derive local copies of just the colours actually rendered by this bike.
    cases = {
        "shell": (
            (0.204, 0.435, 0.067, 1400.0, 0.000067, 0.17, 0.297, 0.054),
            (0.004, 0.361, 0.693, 1.0),
        ),
        "blue": (
            (0.241, 0.463, 0.084, 1150.0, 0.000091, 0.23, 0.216, 0.106),
            (0.003, 0.209, 0.619, 1.0),
        ),
        "rim": (
            (0.289, 0.497, 0.064, 1230.0, 0.000086, 0.21, 0.095, 0.061),
            (0.004, 0.431, 0.717, 1.0),
        ),
        "rubber": (
            (0.35, 0.706, 0.113, 830.0, 0.00017, 0.4, 0.023, 0.0),
            (0.012, 0.014, 0.018, 1.0),
        ),
        "rubberLip": (
            (0.333, 0.591, 0.083, 700.0, 0.000145, 0.27, 0.035, 0.0),
            (0.019, 0.023, 0.029, 1.0),
        ),
        "basket": (
            (0.386, 0.728, 0.13, 870.0, 0.000211, 0.35, 0.042, 0.033),
            (0.024, 0.032, 0.039, 1.0),
        ),
        "edge": (
            (0.285, 0.537, 0.102, 880.0, 0.000109, 0.25, 0.090, 0.082),
            (0.017, 0.022, 0.028, 1.0),
        ),
        "cast": (
            (0.251, 0.482, 0.128, 1080.0, 0.000147, 0.29, 0.059, 0.48),
            (0.035, 0.040, 0.047, 1.0),
        ),
        "alloy": (
            (0.246, 0.508, 0.14, 1190.0, 0.000082, 0.32, 0.041, 0.77),
            (0.301, 0.319, 0.327, 1.0),
        ),
        "lens": (
            (0.15, 0.304, 0.048, 1800.0, 0.000036, 0.085, 0.285, 0.126),
            (0.005, 0.016, 0.021, 1.0),
        ),
        "cable": (
            (0.413, 0.633, 0.079, 1020.0, 0.000123, 0.253, 0.027, 0.0),
            (0.013, 0.015, 0.019, 1.0),
        ),
    }
    cache = {}
    for o in tuple(bike.all_objects):
        if "教四" in o.name:
            o.hide_render = True
        if o.type != "MESH" or not o.name.startswith("小蓝 /"):
            continue
        key = o.name.split(" / ")[1]
        active = set(p.material_index for p in o.data.polygons)
        for i in active:
            slot = o.material_slots[i]
            m = slot.material
            if m is None:
                continue
            role = re.sub(r"\.\d+$", "", m.name).split(" · ")[-1]
            kind = {"蓝": "blue", "青": "rim", "铝": "alloy", "屏": "lens"}.get(role)
            if key in ("bar", "br", "bl", "throttle"):
                kind = {
                    "胎": "rubber",
                    "壳": "rubberLip",
                    "亮黑": "edge",
                    "毂": "cast",
                    "边": "cable",
                }.get(role, kind)
            if key == "basket":
                kind = {"壳": "basket", "亮黑": "edge", "边": "cable", "毂": "cast"}.get(role, kind)
            if key == "helmet":
                kind = {"壳": "edge", "青": "shell"}.get(role, kind)
            if kind is None:
                continue
            if kind not in cache:
                fresh = m.copy()
                fresh.name = "R66 · 小蓝 · " + kind
                cache[kind] = _finish(fresh, *cases[kind])
            slot.link = "OBJECT"
            slot.material = cache[kind]


class _Parts:
    """Small batch mesh builder. All dimensions here are in millimetres."""

    def __init__(self):
        self.v, self.f, self.m, self.mi, self.sm = [], [], [], [], []

    def grid(self, rows, mat, smooth=True, cap=True, loop=False):
        n, m = len(rows), len(rows[0])
        k = len(self.v)
        for row in rows:
            self.v.extend(tuple(0.001 * x for x in p) for p in row)
        if mat not in self.m:
            self.m.append(mat)
        index = self.m.index(mat)
        for i in range(n if loop else n - 1):
            a, b = k + i * m, k + ((i + 1) % n) * m
            for j in range(m):
                l = (j + 1) % m
                self.f.append((a + j, a + l, b + l, b + j))
                self.mi.append(index)
                self.sm.append(smooth)
        if cap and not loop:
            self.f += [tuple(range(k + m - 1, k - 1, -1)), tuple(range(k + (n - 1) * m, k + n * m))]
            self.mi.extend([index] * 2)
            self.sm.extend([False] * 2)

    def rect(self, x, y, w, h, radius, levels, mat, n=8):
        rows = []
        for z, inset in levels:
            row = []
            r = max(0.01, radius - inset)
            for j, (a, b) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
                for i in range(n + 1):
                    t = (j + i / n) * pi * 0.5
                    row.append(
                        (
                            x + a * (w * 0.5 - radius) + r * cos(t),
                            y + b * (h * 0.5 - radius) + r * sin(t),
                            z,
                        )
                    )
            rows.append(row)
        self.grid(rows, mat)

    def tube(self, path, radius, mat, n=8, loop=False):
        p = [Vector(v) for v in path]
        rows = []
        u = None
        for i, c in enumerate(p):
            prev = p[i - 1] if i or loop else c
            nxt = p[(i + 1) % len(p)] if i + 1 < len(p) or loop else c
            axis = (nxt - prev).normalized()
            u = (
                axis.orthogonal().normalized()
                if u is None
                else (u - axis * axis.dot(u)).normalized()
            )
            v = axis.cross(u)
            r = radius[i] if isinstance(radius, (list, tuple)) else radius
            rows.append([c + r * (cos(tau * j / n) * u + sin(tau * j / n) * v) for j in range(n)])
        self.grid(rows, mat, loop=loop)

    def emit(self, name, collection, parent, location=(0.0, 0.0, 0.0), axes=None):
        me = bpy.data.meshes.new("R66 · " + name)
        me.from_pydata(self.v, [], self.f)
        for mat in self.m:
            me.materials.append(mat)
        me.polygons.foreach_set("material_index", np.array(self.mi, dtype="i"))
        me.polygons.foreach_set("use_smooth", np.array(self.sm, dtype=bool))
        me.update()
        o = bpy.data.objects.new(me.name, me)
        collection.objects.link(o)
        o.parent = parent
        o.location = Vector(location) * 0.001
        if axes is not None:
            o.rotation_mode = "QUATERNION"
            o.rotation_quaternion = Matrix(axes).transposed().to_quaternion()
        return o


def _panel(bike, bar, assets):
    # The low side of the housing sits at x=204, y<=177 and z>=934 mm.
    # The factory scan head ends at y=62. Its whole glass face stays clear.
    shell = _finish(
        _mat("车表 · 石墨注塑", (0.018, 0.023, 0.029), 0.38),
        (0.294, 0.52, 0.051, 1450.0, 0.000081, 0.23, 0.078, 0.056),
    )
    seal = _mat("车表 · 压合胶条", (0.005, 0.007, 0.010), 0.66)
    ring = _mat("车表 · 氧化铝边", (0.098, 0.120, 0.134), 0.32, 0.71)
    glass = _finish(
        _mat("车表 · 偏光片", (0.0036, 0.0094, 0.013), 0.18),
        (0.153, 0.258, 0.013, 1980.0, 0.000012, 0.054, 0.118, 0.08),
    )
    _shader(glass).inputs["Specular IOR Level"].default_value = 0.248
    digits = _mat("车表 · 液晶数字", (0.714, 0.891, 0.83), 0.272, emit=1.32)
    led = _mat("车表 · 电量显示", (0.161, 0.791, 0.557), 0.31, emit=0.884)
    silk = _mat("车表 · 丝印灰", (0.369, 0.502, 0.529), 0.385, emit=0.42)
    idle = _mat("车表 · 余段", (0.03, 0.074, 0.071), 0.325)
    origin = Vector((-45.0, 128.0, 69.0))
    u = Vector((0.0, -1.0, 0.0))
    v = Vector((0.5736, 0.0, 0.81915)).normalized()
    normal = u.cross(v)
    case = _Parts()
    # Tapered housing, rubber seam, exposed metal chamfer, raised lens.
    case.rect(
        0,
        0,
        97.0,
        60.0,
        9.5,
        [(-10.0, 3.85), (-9.55, 2.55), (-8.0, 1.46), (-3.65, 0.25), (-3.1, 0.1), (-2.8, 0.16)],
        shell,
    )
    case.rect(0, 0, 97.0, 60.0, 9.5, [(-2.85, 0.49), (-1.72, 0.48)], seal)
    case.rect(
        0,
        0,
        97.0,
        60.0,
        9.5,
        [(-1.82, 0.24), (-1.54, 0.0), (1.89, 0.16), (2.69, 0.54), (3.35, 1.3), (3.64, 2.08)],
        shell,
    )
    case.rect(0, 0, 91.8, 54.8, 7.47, [(3.48, 0.24), (3.69, 0.0), (3.89, 0.31)], ring)
    case.rect(0, 0, 89.9, 52.95, 6.89, [(3.77, 0.0), (4.07, 0.0), (4.26, 0.19)], seal)
    case.rect(
        0, 0, 87.17, 50.29, 5.86, [(4.16, 0.0), (4.43, 0.11), (4.63, 0.39), (4.74, 0.88)], glass
    )
    # Small fasteners sit on the flange, below the pilot's line of sight.
    for x in (-44.5, 44.5):
        for y in (-24.62, 24.62):
            case.tube([(x, y, 3.6), (x, y, 4.01)], 1.45, seal, 18)
            case.tube([(x, y, 3.91), (x, y, 4.23)], 1.06, ring, 18)
            case.tube([(x, y, 4.19), (x, y, 4.37)], 0.54, seal, 6)
    pod = case.emit("车表 · 外壳、压圈和偏光镜面", bike, bar, origin, (u, v, normal))
    parts = [pod]
    # Two short brackets actually reach the back of the original blue plate.
    mount = _Parts()
    for sign in (-1, 1):
        y = 130.0 + sign * 26.0
        for z in (-10.0, 11.0):
            a = origin + u * (128.0 - y) + v * z - normal * 8.55
            b = Vector((-19.0, y, a.z))
            mount.tube([b, a], 3.34, shell, 12)
            mount.tube([(-20.1, y, a.z), (-18.0, y, a.z)], 5.01, seal, 16)
    mount.tube(
        [
            (-38.0, 126.0, 56.0),
            (-37.0, 120.0, 49.0),
            (-34.0, 116.0, 40.0),
            (-29.0, 115.0, 27.0),
            (-23.0, 119.0, 12.0),
            (-22.0, 123.0, 2.0),
        ],
        1.8,
        seal,
    )
    parts.append(mount.emit("车表 · 支座与线尾", bike, bar))
    status = _Parts()
    # Physical segmented battery icon, no placeholder letter bars.
    status.rect(21.9, -13.4, 24.0, 8.95, 1.47, [(4.86, 0.0), (4.94, 0.0)], silk)
    status.rect(21.9, -13.4, 22.35, 7.32, 0.81, [(5.04, 0.0), (5.12, 0.0)], glass)
    status.rect(34.8, -13.4, 1.57, 3.96, 0.45, [(4.87, 0.0), (4.98, 0.0)], silk)
    for i in range(5):
        status.rect(
            13.52 + i * 4.18,
            -13.4,
            3.24,
            5.35,
            0.35,
            [(5.24, 0.0), (5.32, 0.0)],
            led if i < 3 else idle,
            3,
        )
    for i in range(4):
        h = 1.86 + i * 1.51
        status.rect(
            -33.1 + i * 2.68,
            -16.75 + h * 0.5,
            1.65,
            h,
            0.37,
            [(4.86, 0.0), (4.98, 0.0)],
            silk if i != 3 else idle,
            3,
        )
    status.rect(0.0, -5.99, 69.8, 0.434, 0.17, [(4.86, 0.0), (4.98, 0.0)], idle, 3)
    parts.append(status.emit("车表 · 三格电量与信号", bike, pod))
    font = None
    for file in (
        assets / "DejaVuSansMono.ttf",
        assets / "resources/DejaVuSansMono.ttf",
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"),
    ):
        if file.is_file():
            font = bpy.data.fonts.load(str(file), check_existing=True)
            break

    def label(name, text, x, y, width, height, mat):
        data = bpy.data.curves.new("R66 · " + name, "FONT")
        if font is not None:
            data.font = font
        data.body = text
        data.align_x = "CENTER"
        data.align_y = "CENTER"
        data.size = 0.024
        data.resolution_u = 7
        data.offset = 0.000155
        data.materials.append(mat)
        o = bpy.data.objects.new(data.name, data)
        bike.objects.link(o)
        o.parent = pod
        o.location = (x * 0.001, y * 0.001, 0.00511)
        bpy.context.view_layer.update()
        # Use local bounds rather than screen-dependent world dimensions.
        box = np.array([tuple(v) for v in o.bound_box])
        extent = np.ptp(box, axis=0)
        if min(extent[:2]) > 1.0e-6:
            sx, sy = width * 0.001 / extent[0], height * 0.001 / extent[1]
            o.scale = (sx, sy, 1.0)
            center = (box.max(axis=0) + box.min(axis=0)) * 0.5
            o.location.x -= center[0] * sx
            o.location.y -= center[1] * sy
        parts.append(o)
        return o

    clock = label("车载时钟", "07:48", 0.0, 7.25, 63.9, 18.7, digits)
    label("节能模式", "ECO", -11.12, -13.27, 15.2, 6.11, led)
    return clock, parts


def _helmet(bike, hat, rubber, polished, worn):
    # Reproject the outer lip and dark interior of each louvre onto
    # the real polygonal crown. The hat's storage rotation is untouched.
    old = next((o for o in hat.children if o.type == "MESH" and "蓝盔" in o.name), None)
    cap = _Parts()
    edge = _mat("帽壳 · 通风口压边", (0.002, 0.211, 0.452), 0.317, 0.063, 0.149)
    dark = _mat("帽壳 · 深槽", (0.006, 0.023, 0.041), 0.568)
    abrasion = _mat("帽壳 · 蹭痕", (0.209, 0.499, 0.697), 0.589)
    inner = old.matrix_local.inverted_safe() if old else None

    def shell(t, a, h):
        p = Vector(
            (
                129.0 * sin(t) * cos(a),
                112.0 * sin(t) * sin(a),
                132.0 * cos(t) - 12.0 * sin(t) * cos(a),
            )
        )
        n = p.normalized()
        if old:
            start = inner @ (p * 0.00115)
            direction = inner.to_3x3() @ (-n)
            hit, pt, normal, _ = old.ray_cast(start, direction, distance=0.04)
            if hit:
                p = (old.matrix_local @ pt) * 1000.0
        return p + n * h

    for sign in (-1, 1):
        for t, a, length, width in ((0.581, 1.054, 39.0, 9.9), (0.471, 2.196, 28.5, 7.7)):

            def sample(u, v, d):
                th = t + u / 129.0
                return shell(th, sign * a + v / (119.0 * sin(th)) + 0.15 * (th - t), d)

            def outline(k, depth):
                return [
                    sample(
                        0.5 * k * length * cos(tau * i / 44),
                        0.5 * k * width * sin(tau * i / 44),
                        depth,
                    )
                    for i in range(44)
                ]

            cap.grid(
                [
                    outline(1.12, -0.29),
                    outline(1.11, 0.56),
                    outline(0.988, 1.12),
                    outline(0.853, 0.96),
                    outline(0.819, 0.21),
                ],
                edge,
                cap=False,
            )
            cap.grid(
                [
                    outline(0.85, 0.41),
                    outline(0.614, 0.51),
                    outline(0.33, 0.57),
                    outline(0.04, 0.62),
                ],
                dark,
                cap=True,
            )
            for h in (-0.27, -0.13, 0.01, 0.15, 0.29):
                w = width * 0.416 * sqrt(1.0 - (h * 2.0) ** 2)
                cap.tube(
                    [sample(h * length, u * w, 0.77) for u in (-1.0, 0.0, 1.0)], 0.38, rubber, 6
                )
        # Dark, narrow band at the crown rim. The original chinstrap
        # mechanism and the inner helmet pads remain separate.
        cap.tube(
            [
                shell(1.648 + 0.016 * cos(4.0 * a), a, 0.09)
                for a in np.linspace(0.06 * sign, (pi - 0.04) * sign, 94)
            ],
            0.67,
            edge,
            6,
        )
    rng = random.Random(661)
    for t, a, length, slope in (
        (0.486, -0.426, 0.14, 0.42),
        (0.636, -1.55, 0.198, 1.3),
        (0.86, -2.58, 0.23, -0.72),
        (0.814, 2.51, 0.118, 0.39),
        (0.31, -1.1, 0.087, -0.48),
        (0.992, 0.215, 0.212, 0.18),
    ):
        for k in range(4):
            dt, da = rng.uniform(-0.016, 0.016), rng.uniform(-0.05, 0.05)
            l = length * rng.uniform(0.25, 1.1)
            path = [
                shell(t + dt + l * u, a + da + slope * l * u + 0.002 * sin(9 * u), 0.12)
                for u in np.linspace(-0.5, 0.5, 7)
            ]
            rad = rng.uniform(0.16, 0.45)
            cap.tube(
                path,
                [rad * v for v in (0.11, 0.72, 0.86, 1.0, 0.83, 0.44, 0.13)],
                abrasion if k != 2 else edge,
                5,
            )
    cap.emit("蓝盔 · 导流口、帽边及擦痕", bike, hat)


def _hardware(bike, idx):
    rubber = _mat("车头 · 胶圈", (0.012, 0.016, 0.020), 0.59)
    polished = _mat("车头 · 抛亮边缘", (0.134, 0.146, 0.155), 0.336, 0.398)
    worn = _mat("车头 · 褪色塑料", (0.091, 0.092, 0.092), 0.53)
    steel = _mat("车头 · 磨亮金属", (0.31, 0.328, 0.34), 0.302, 0.826)
    printink = _mat("车头 · 贴纸油墨", (0.042, 0.086, 0.092), 0.483)
    _helmet(bike, idx["helmet"], rubber, polished, worn)
    # The centre head has a rubber perimeter seal and an assembly line
    # between its mould halves. No new geometry crosses the QR or its label.
    gauge = _Parts()
    for w, h, r, z, radius, material in (
        (105.3, 98.9, 34.0, 2.48, 0.71, rubber),
        (124.0, 117.16, 42.0, -26.7, 0.69, rubber),
    ):
        path = []
        for j, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for i in range(16):
                a = (j + i / 15.0) * 0.5 * pi
                path.append((sx * (0.5 * w - r) + r * cos(a), sy * (0.5 * h - r) + r * sin(a), z))
        gauge.tube(path, radius, material, 7, loop=True)
    for sign in (-1, 1):
        # Edge scuffs concentrated at the corners, away from printed marks.
        for i, d in enumerate((0.12, 0.31, 0.37, 0.82, 1.16)):
            gauge.tube(
                [
                    (sign * (17.5 + 34.35 * cos(d + t)), -17.5 - 34.35 * sin(d + t), 2.65)
                    for t in (0.0, 0.04, 0.08, 0.103)
                ],
                [0.06, 0.29, 0.245, 0.067],
                worn,
                6,
            )
    u, v = Vector((0.0, -1.0, 0.0)), Vector((0.987, 0.0, 0.161)).normalized()
    gauge.emit("扫码头 · 密封条与上下壳分缝", bike, idx["bar"], axes=(u, v, u.cross(v)))
    rng = random.Random(1941)
    switches = _Parts()
    for side in (-1, 1):
        # Identity of the original yellow control sticker, plus cable strain
        # relief at its entry. Local to the fixed switch, never the throttle.
        y = side * 150.0
        for i in (0.0, 4.8):
            switches.tube(
                [(25.0 + i, y - 5.0, 10.19), (28.1 + i, y, 10.19), (25.0 + i, y + 5.0, 10.19)],
                0.715,
                printink,
                8,
            )
        for i in range(4):
            a = 3.0 + i * 2.15
            switches.tube(
                [
                    (14.615 + a, side * (154.5 - 0.54 * a), -12.27 - 0.48 * a),
                    (16.065 + a, side * (153.9 - 0.54 * a), -12.79 - 0.48 * a),
                ],
                4.6 - i * 0.15,
                rubber,
                12,
            )
        # Scattered rubbed edges on the switch's upper face.
        for i in range(7):
            x = rng.uniform(-24.0, 20.0)
            yy = y + side * rng.uniform(-21.0, -19.0)
            switches.tube(
                [(x, yy, 9.03), (x + 1.3, yy + 0.21, 9.03), (x + 2.13, yy + 0.24, 9.03)],
                [0.043, 0.22, 0.072],
                polished,
                5,
            )
        # Capped alloy lever end, worn through the original black enamel.
        brake = _Parts()
        for j in range(7):
            a = rng.uniform(0.57, 2.8)
            path = []
            for u0 in (0.0, 0.05, 0.16, 0.26, 0.33):
                f = a + u0
                path.append((22.48 + 8.55 * cos(f), side * (116.48 - 2.85 * cos(f)), 8.99 * sin(f)))
            brake.tube(path, [0.07, 0.3, 0.52, 0.34, 0.08], steel if j % 3 == 0 else polished, 6)
        brake.emit("制动杆 · 端头露底", bike, idx["bl" if side > 0 else "br"])
    switches.emit("开关座 · 贴纸、接线护套和漆面", bike, idx["bar"])
    basket = _Parts()
    # A well-used basket catches wear on the lip, with much less in recesses.
    for i in range(38):
        side = rng.choice((-1.0, 1.0))
        a = rng.uniform(-138.0, 130.0)
        d = rng.uniform(1.9, 15.3)
        k = rng.uniform(0.23, 0.68)
        longitudinal = i % 2 == 0
        path = []
        for t in (0.0, 0.19, 0.38, 0.67, 0.79, 1.0):
            f = a + d * t
            h = 136.5 + 6.21 + 0.11 * sin(t * 8.0)
            e = rng.uniform(-0.29, 0.29)
            path.append((f, (159.45 + e) * side, h) if longitudinal else ((158.5 + e) * side, f, h))
        basket.tube(path, [k * v for v in (0.14, 0.81, 1.0, 0.85, 0.51, 0.12)], worn, 5)
    basket.emit("前筐 · 上缘擦白", bike, idx["basket"])


def enhance(scene, bike, arms, idx, assets):
    """Return (editable time object, complete instrument object list)."""
    root = idx["root"]
    root["cover_brake"] = 0.0
    root.id_properties_ui("cover_brake").update(
        min=0.0, max=1.0, default=0.0, description="右食指从转把抬起搭闸。先抬指，再制动。"
    )
    bpy.context.view_layer.update()
    _vehicle(bike)
    _hardware(bike, idx)
    used = set()
    for obj in tuple(arms.all_objects):
        role = obj.get("pilot64", "").split(".")[-1]
        if role == "skin":
            _skin(obj, root)
        elif role == "nails":
            _hand_keys(obj, root)
        elif role == "sleeve":
            _sleeve(obj)
        else:
            continue
        for m in obj.data.materials:
            if m is None or m in used:
                continue
            used.add(m)
            if role == "skin":
                _rider_material(m, "skin")
            elif role == "nails":
                _rider_material(m, "nail")
            elif role == "sleeve" and any(n.type == "ATTRIBUTE" for n in m.node_tree.nodes):
                _rider_material(m, "fabric")
    clock, pieces = _panel(bike, idx["bar"], Path(assets))
    bpy.context.view_layer.update()
    return clock, pieces
