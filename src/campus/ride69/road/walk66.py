# SPDX-License-Identifier: GPL-3.0-only
"""Background students for R66, in metres, Z up.

passing(w, '廊下的两人 · 林', (x, y, z), heading, 1.04, theme=0, phase=.16)
Origin is the path on frame 1. A zero heading faces +X, pi/2 faces +Y.
Speed is horizontal metres/second. Optional grade is rise per horizontal
metre. Use phase in full stride cycles and the scene's actual frame rate.
Zero speed selects waiting (0), listening (1) or speaking (2). Themes 3–5
change clothing, and 3–4 glance to their right and left while walking.
The student in theme 3 carries a canvas daypack.
All motion is written as ordinary armature action curves at construction.
There are no handlers, scripted drivers, frame changes or external scripts.
"""

from pathlib import Path
from math import pi, tau, atan, cos, sin
import numpy as np


SIDES = (("l", -1), ("r", 1))
ROLES = ("林", "陈", "云")
PARTS = ("动作", "clothes", "shoes", "visible", "hair", "brows", "eyes", "lashes")
X, Y, Z = np.eye(3)


def _unit(a):
    return a / np.maximum(1.0e-12, np.linalg.norm(a, axis=-1, keepdims=True))


def _rot(axis, angle):
    theta = np.asarray(angle)
    m = np.broadcast_to(np.eye(3), theta.shape + (3, 3)).copy()
    j, k = (axis + 1) % 3, (axis + 2) % 3
    m[..., j, j] = m[..., k, k] = np.cos(theta)
    m[..., k, j] = np.sin(theta)
    m[..., j, k] = -m[..., k, j]
    return m


def _cross_matrix(x):
    m = np.zeros(x.shape[:-1] + (3, 3))
    m[..., 1, 2], m[..., 2, 0], m[..., 0, 1] = np.moveaxis(-x, -1, 0)
    return m - m.swapaxes(-2, -1)


def _align(a, b):
    a, b = _unit(a), _unit(b)
    skew = _cross_matrix(np.cross(a, b))
    return np.eye(3) + skew + (skew @ skew) / np.maximum(1.0e-9, 1.0 + b @ a)[..., None, None]


def _mv(m, p):
    return (m @ np.asarray(p)[..., None])[..., 0]


def _columns(*v):
    return np.stack(v, axis=-1)


def _ease(x):
    u = np.clip(x, 0.0, 1.0)
    return u * u * u * (10.0 + u * (-15.0 + 6.0 * u))


def _ramp(t, a, b):
    return _ease((t - a) / (b - a))


def _pulse(t, at, width):
    return np.exp(-(((t - at) / width) ** 2))


def _quats(r):
    """Matrix batches to Blender WXYZ, stable through large hand rotations."""
    diag = np.diagonal(r, axis1=-2, axis2=-1)
    trace = np.sum(diag, axis=-1)
    lead = np.where(trace > 0.0, -1, diag.argmax(axis=-1))
    q = np.zeros((len(r), 4))
    j = lead == -1
    w = np.sqrt(1.0 + trace[j]) * 0.5
    q[j, 0] = w
    for axis in range(3):
        i, k = (axis + 1) % 3, (axis + 2) % 3
        q[j, axis + 1] = (r[j, k, i] - r[j, i, k]) / (4.0 * w)
        x = lead == axis
        u = np.sqrt(1.0 + r[x, axis, axis] - r[x, i, i] - r[x, k, k]) * 0.5
        q[x, axis + 1] = u
        q[x, i + 1] = (r[x, i, axis] + r[x, axis, i]) / (4.0 * u)
        q[x, k + 1] = (r[x, k, axis] + r[x, axis, k]) / (4.0 * u)
        q[x, 0] = (r[x, k, i] - r[x, i, k]) / (4.0 * u)
    same = np.sum(q[1:] * q[:-1], axis=1) >= 0.0
    q[1:] *= np.cumprod(np.where(same, 1.0, -1.0))[:, None]
    return _unit(q)


class _Sole:
    """Rolling contact of the measured outsole about the ankle."""

    def __init__(self, v):
        self.v = v = v[v[:, 2] < -0.010]
        self.grid = np.linspace(-0.52, 0.22, 741)
        t = self.grid[:, None]
        h = (np.sin(t) * v[:, 1] + np.cos(t) * v[:, 2]).min(1)
        # For pitch about X, d(y)/dt = -z. The integral of the lowest
        # point's height therefore cancels exactly its forward slip.
        k = np.r_[0.0, np.cumsum((h[1:] + h[:-1]) * 0.0005)]
        self.travel = k - k[520]

    def sample(self, pitch):
        u = pitch[:, None]
        h = (np.sin(u) * self.v[:, 1] + np.cos(u) * self.v[:, 2]).min(1)
        return np.interp(pitch, self.grid, self.travel), -h


class _Motion:
    """R60's measured skeleton, bent in rest axes and solved in local +Y."""

    def __init__(self, heads, axes, parents, shoes):
        self.h, self.axes, self.parents = heads, axes, parents
        self.scale = heads["pelvis"][2] / 0.922
        self.sol = {k: _Sole(shoes[shoes[:, 0] * s > 0.0] - heads["foot_" + k]) for k, s in SIDES}
        self.L = {}
        for k, _ in SIDES:
            for b, nxt in [
                ("thigh", "calf"),
                ("calf", "foot"),
                ("upperarm", "lowerarm"),
                ("lowerarm", "hand"),
            ]:
                self.L[b + "_" + k] = np.linalg.norm(heads[nxt + "_" + k] - heads[b + "_" + k])

    def foot(self, k, sign):
        # The double support, swing easing and two-stage toe roll come
        # from the campus rehearsal / gait60. Each stance is world-fixed.
        p = (self.cycle + (0.5 if sign > 0 else 0.0)) % 1.0
        if self.moving:
            swing = np.maximum(0.0, (p - 0.608) / 0.392)
            arc = np.sin(pi * swing)
            pitch = (
                0.121 * (1.0 - _ramp(p, 0.005, 0.101))
                - 0.397 * _ramp(p, 0.415, 0.69)
                + 0.518 * _ramp(p, 0.68, 0.941)
            ) * self.gain
            lift = (0.066 + 0.022 * np.cos(pi * swing)) * arc**1.75 * self.scale * self.gain
            along = (0.269 + _ease(swing) - p) * self.stride
            across = sign * (0.083 + 0.0155 * arc**2) * self.scale
            yaw = -sign * (0.052 + 0.032 * arc)
        else:
            across = np.full_like(p, sign * (0.113 + 0.005 * self.role) * self.scale)
            along = np.full_like(p, sign * (0.055 if self.role == 1 else -0.061) * self.scale)
            lift, pitch = np.zeros_like(p), np.zeros_like(p)
            yaw = np.full_like(p, -sign * (0.143 + 0.024 * self.role) + 0.028)
        slide, height = self.sol[k].sample(pitch)
        # Solve the horizontal station independently of grade. Turning
        # the forefoot about the slope normal preserves the lateral lock.
        road = _rot(0, atan(self.grade))
        foot = road @ _rot(2, yaw)
        roll = _columns(np.zeros_like(p), slide, height + lift + 0.00025)
        target = _columns(across, along, self.grade * along) + _mv(foot, roll)
        return target, foot @ _rot(0, pitch), lift, p

    def lower(self):
        h = self.h
        t = tau * self.cycle
        ph = t + 0.159
        if self.moving:
            g = self.gain
            x = -0.0256 * np.sin(ph) * self.scale * g
            y = 0.004 + 0.004 * np.sin(2 * t) * g
            z = h["pelvis"][2] - (0.022 + g * (0.027 + 0.022 * np.cos(2 * t - 0.39))) * self.scale
            hip = _rot(0, -0.061) @ _rot(1, 0.047 * g * np.sin(ph)) @ _rot(2, 0.069 * g * np.cos(t))
        else:
            x = self.scale * (
                0.023 * np.sin(self.idle * 1.49) + (0.013 if self.role == 1 else -0.012)
            )
            y = 0.008 + 0.003 * np.cos(self.idle * 1.81)
            z = h["pelvis"][2] - 0.019 - 0.003 * np.sin(self.idle * 1.49) ** 2
            hip = _rot(0, -0.032) @ _rot(1, x * 0.73) @ _rot(2, 0.029 * np.sin(self.idle * 1.04))
        self.rot["pelvis"] = hip
        hips = {}
        for k, sg in SIDES:
            self.feet[k] = self.foot(k, sg)
            target = self.feet[k][0]
            hips[k] = _mv(hip, h["thigh_" + k] - h["pelvis"])
            v = _columns(x, y, np.zeros_like(x)) + hips[k] - target
            span = self.L["thigh_" + k] + self.L["calf_" + k] - 0.0037
            limit = np.sqrt(np.maximum(0.0001, span**2 - v[:, 0] ** 2 - v[:, 1] ** 2)) - v[:, 2]
            z = 0.5 * (z + limit - np.hypot(z - limit, 0.013 if self.moving else 0.006))
        self.pelvis = _columns(x, y, z)
        for k, sg in SIDES:
            thigh, calf, foot = "thigh_" + k, "calf_" + k, "foot_" + k
            a = self.pelvis + hips[k]
            b, r, _, _ = self.feet[k]
            u = _unit(b - a)
            dist = np.linalg.norm(b - a, axis=1)
            l, j = self.L[thigh], self.L[calf]
            if dist.max() > l + j - 0.0001:
                raise ValueError("步幅或坡度超出原骨骼的可达范围")
            pole = np.array([sg * (0.092 if self.moving else 0.14), 1.0, 0.0])
            v = _unit(pole - u * (u @ pole)[:, None])
            d = (l * l - j * j + dist * dist) / (2.0 * dist)
            knee = a + u * d[:, None] + v * np.sqrt(np.maximum(0.0, l * l - d * d))[:, None]
            self.rot[thigh] = _align(h[calf] - h[thigh], knee - a)
            self.rot[calf] = _align(h[foot] - h[calf], b - knee)
            self.rot[foot] = r

    def torso(self):
        # Staggered glance, listening nod and a small spoken emphasis.
        # No movement of the support feet during pauses.
        a = self.idle
        t = tau * self.cycle
        g = self.gain
        if self.moving:
            glance = _pulse(a % 6.1, 2.1, 0.61)
            turn = -0.42 if self.theme % 6 == 3 else 0.38 if self.theme % 6 == 4 else 0.074
            yaw = 0.026 * np.sin(1.81 * a) + turn * glance
            nod = -0.029 + 0.016 * np.cos(2 * t + 0.271) + 0.037 * np.sin(0.86 * a + 0.6)
            forward = 0.041 + 0.005 * np.cos(2 * t) + 0.33 * atan(self.grade)
            twist = -0.123 * g * np.cos(t - 0.091) + 0.17 * yaw
            roll = -0.064 * g * np.sin(t + 0.159)
        else:
            wait = a % 6.4
            talk = a % 4.73
            if self.role == 0:
                yaw = -0.25 + 0.55 * _pulse(wait, 2.27, 0.86) + 0.062 * np.sin(2.1 * a)
                nod = 0.057 + 0.163 * _pulse(wait, 4.39, 0.65)
            elif self.role == 1:
                yaw = 0.098 + 0.047 * np.sin(1.85 * a)
                nod = 0.022 + 0.118 * _pulse(talk, 1.61, 0.171) + 0.079 * _pulse(talk, 2.034, 0.19)
            else:
                yaw = -0.103 + 0.11 * np.sin(1.76 * a)
                nod = -0.014 + 0.061 * np.cos(2.18 * a - 0.1)
            forward = 0.027 + 0.007 * np.sin(2.2 * a)
            twist = 0.044 * np.cos(1.26 * a) + 0.19 * yaw
            roll = -0.017 * np.sin(1.56 * a)
        prev = self.rot["pelvis"]
        for name, frac in (("spine_01", 0.244), ("spine_02", 0.371), ("spine_03", 0.385)):
            prev = _rot(1, roll * frac) @ _rot(2, twist * frac) @ _rot(0, -forward * frac) @ prev
            self.rot[name] = prev
        for name, frac in (("neck_01", 0.42), ("head", 0.58)):
            prev = _rot(2, yaw * frac) @ _rot(0, -nod * frac) @ prev
            self.rot[name] = prev

    def arm(self, k, sg):
        a = self.idle
        t = tau * self.cycle - 0.114
        h = self.h
        hi, lo, hand = "upperarm_" + k, "lowerarm_" + k, "hand_" + k
        narrow = float(np.clip((0.19 - abs(h[hi][0])) / 0.035, 0.0, 1.0))
        if self.moving:
            # Let the hands clear the trouser side seam on the forward
            # pass of the knee. Use opposite phases for the two elbows.
            p = self.feet[k][3]
            give = 0.040 * _pulse(p, 0.781, 0.078) + 0.014 * _pulse(p, 0.224, 0.084)
            swing = sg * (0.235 + 0.009 * self.role) * self.gain * np.cos(t)
            up = _unit(
                _columns(
                    sg * (0.228 + 0.057 * narrow + give + 0.01 * np.sin(t)),
                    swing - 0.127,
                    -np.ones_like(t),
                )
            )
            low = _unit(
                _columns(
                    sg * (0.061 + 0.054 * narrow + give + 0.004 * np.sin(t)),
                    1.17 * swing + 0.352,
                    -np.ones_like(t),
                )
            )
            direction = _columns(
                0.014 * sg * np.ones_like(t), 0.43 * low[:, 1] + 0.047, -0.951 * np.ones_like(t)
            )
            palm = np.broadcast_to((-sg, 0.127, -0.175), direction.shape)
        else:
            slack = 0.039 if self.role == 1 and sg < 0 else 0.0
            lift = 0.011 * np.cos(a * 1.98 + sg * 0.3)
            up = _unit(
                _columns(
                    sg * (0.233 + 0.061 * narrow + lift + slack), -0.096 + lift, -np.ones_like(t)
                )
            )
            low = _unit(
                _columns(
                    sg * (0.057 + 0.065 * narrow + lift + slack), 0.29 + lift, -np.ones_like(t)
                )
            )
            palm = np.broadcast_to((-sg, 0.138, -0.194), up.shape)
            direction = _columns(sg * (0.025 + lift), 0.17 + lift, -np.ones_like(t))
            if self.role == 2 and sg == 1:
                q = a % 4.73
                beat = 0.83 * _pulse(q, 1.33, 0.56) + 0.61 * _pulse(q, 2.23, 0.407)
                up = _unit(_columns(0.165 + 0.128 * beat, -0.107 + 0.327 * beat, -np.ones_like(t)))
                low = _unit(
                    _columns(-0.081 - 0.25 * beat, 0.452 + 0.47 * beat, -0.829 + 1.24 * beat)
                )
                direction = _unit(low + _columns(-0.08 * beat, 0.16 * beat, -0.112 * beat))
                palm = _unit(_columns(-1.0 + 0.47 * beat, 0.128 + lift, -0.171 + 0.99 * beat))
            elif self.role == 0 and sg == -1:
                # Half-bent elbow, thumb at the lip of the trouser pocket.
                up = _unit(_columns(-0.307 + lift, -0.186 + lift, -np.ones_like(t)))
                low = _unit(_columns(-0.092 + lift, 0.578 + lift, -0.89 + lift))
                direction = _unit(_columns(-0.028 + lift, -0.123 + lift, -np.ones_like(t)))
        self.rot[hi] = _align(h[lo] - h[hi], up)
        self.rot[lo] = _align(h[hand] - h[lo], low)
        f = _unit(h["middle_01_" + k] - h[hand])
        u = sg * (h["pinky_01_" + k] - h["index_01_" + k])
        u = _unit(u - f * (u @ f))
        src = _columns(u, f, np.cross(u, f))
        d = _unit(direction)
        side = _unit(np.cross(d, -palm))
        self.rot[hand] = _columns(side, d, np.cross(side, d)) @ src.T

    def solve(self, fps, frames, speed, phase, theme, grade):
        self.theme, self.role = theme, theme % 3
        self.grade = grade
        self.moving = speed > 0.0
        self.times = np.arange(frames) / fps
        self.travel = speed * self.times
        self.idle = self.times + phase * 2.31
        self.stride = (
            min(0.547 * speed + 0.574 * self.scale, 1.36 * self.scale, speed / 0.71)
            if speed
            else 0.0
        )
        self.gain = min(1.13, self.stride / (1.081 * self.scale))
        self.cycle = phase + self.travel / self.stride if speed else phase + self.times * 0.16
        self.rot, self.feet = {}, {}
        self.lower()
        self.torso()
        for k, sg in SIDES:
            self.arm(k, sg)
        # Bone-local basis, preserving the donor's roll and bone lengths.
        self.rotations = {}
        for name, r in self.rot.items():
            parent = self.parents[name]
            while parent and parent not in self.rot:
                parent = self.parents[parent]
            rel = self.rot[parent].swapaxes(-2, -1) @ r if parent else r
            base = self.axes[name]
            self.rotations[name] = _quats(base.T @ rel @ base)
        self.offset = (self.pelvis - self.h["pelvis"]) @ self.axes["pelvis"]
        self.root = _columns(0.0 * self.travel, self.travel, grade * self.travel)
        return self


def _vertices(data):
    v = np.empty(3 * len(data.vertices), dtype="f")
    data.vertices.foreach_get("co", v)
    return v.reshape(-1, 3).astype(float)


def _top(data):
    # Uniform over each island, including sleeve ends. Keep all trousers
    # and the original denim texture out of the upper garment recolouring.
    edges = np.empty(2 * len(data.edges), dtype="i")
    data.edges.foreach_get("vertices", edges)
    u, v = edges[::2], edges[1::2]
    labels = np.arange(len(data.vertices))
    for _ in range(40):
        prev = labels.copy()
        np.minimum.at(labels, u, prev[v])
        np.minimum.at(labels, v, prev[u])
        labels = labels[labels]
        if np.array_equal(prev, labels):
            break
    xyz = _vertices(data)
    maximum = np.zeros(len(labels))
    np.maximum.at(maximum, labels, xyz[:, 2])
    upper = maximum[labels] > 1.16
    attr = data.attributes.new("校道上装", "FLOAT", "POINT")
    attr.data.foreach_set("value", upper.astype("f"))
    data.update()


_TINT = (
    (0.75, 0.961, 0.842),
    (0.469, 0.623, 0.809),
    (0.913, 0.625, 0.405),
    (0.814, 0.498, 0.433),
    (0.357, 0.412, 0.52),
    (0.552, 0.722, 0.639),
)


def _shirt(cache, garment, theme):
    choice = theme % len(_TINT)
    if choice not in cache:
        base = garment.data.materials[0]
        mat = base.copy()
        mat.name = "R66 · 晨课棉衫 · " + str(choice)
        tree = mat.node_tree
        bs = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
        socket = bs.inputs["Base Color"]
        original = socket.links[0].from_socket if socket.is_linked else None
        mask = tree.nodes.new("ShaderNodeAttribute")
        mask.attribute_name = "校道上装"
        mask.location = (bs.location.x - 531, bs.location.y + 383)
        mix = tree.nodes.new("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.location = (bs.location.x - 222, bs.location.y + 299)
        mix.inputs[2].default_value = (*_TINT[choice], 1.0)
        if original is None:
            mix.inputs[1].default_value = tuple(socket.default_value)
        else:
            tree.links.new(original, mix.inputs[1])
        tree.links.new(mask.outputs["Fac"], mix.inputs[0])
        tree.links.new(mix.outputs[0], socket)
        cache[choice] = mat
    slot = garment.material_slots[0]
    slot.link = "OBJECT"
    slot.material = cache[choice]


def _stock(w):
    import bpy

    # The fallback uses the exact original student before the bicycle
    # modifications. The parked bike, seat deformer and helmet stay behind.
    if hasattr(w, "_walk66"):
        return w._walk66
    path = Path(w.assets) / "cast66.blend"
    labels = ROLES
    if not path.is_file():
        path = Path(w.assets) / "actor66.blend"
        labels = ("云 · 小蓝",)
    with bpy.data.libraries.load(str(path), link=False) as (source, out):
        available = set(source.objects)
        names = [(label, p, label + " · " + p) for label in labels for p in PARTS]
        missing = [n for _, _, n in names if n not in available]
        if missing:
            raise KeyError((path.name, missing))
        out.objects = [n for _, _, n in names]
    stock = {label: {} for label in labels}
    for (label, part, _), o in zip(names, out.objects):
        stock[label][part] = o
        o.animation_data_clear()
        if o.type != "MESH":
            continue
        if o.data.shape_keys is not None:
            o.data.shape_keys.animation_data_clear()
        for m in list(o.modifiers):
            if m.type != "ARMATURE":
                o.modifiers.remove(m)
        if part == "clothes":
            _top(o.data)
        elif part == "shoes":
            shoe = _vertices(o.data)
            o.vertex_groups.clear()
            for side, sg in SIDES:
                group = o.vertex_groups.new(name="foot_" + side)
                group.add(np.flatnonzero(shoe[:, 0] * sg > 0.0).tolist(), 1.0, "REPLACE")
    w._walk66 = dict(stock=stock, models={}, fabric={}, actions={}, file=path.name)
    return w._walk66


def _copy_actor(col, name, source):
    from mathutils import Matrix

    actor = {k: v.copy() for k, v in source.items()}
    rig = actor["动作"]
    for role, obj in actor.items():
        obj.name = "校道 · " + name + " · " + role
        obj.parent_type = "OBJECT"
        obj.parent = rig if role != "动作" else None
        obj.matrix_parent_inverse = Matrix.Identity(4)
        obj.matrix_basis = Matrix.Identity(4)
        obj.hide_render = role == "动作"
        obj.hide_viewport = False
        col.objects.link(obj)
        if role != "动作":
            for m in obj.modifiers:
                if m.type == "ARMATURE":
                    m.object = rig
    for bone in rig.pose.bones:
        bone.rotation_mode = "QUATERNION"
        bone.matrix_basis = Matrix.Identity(4)
    return actor


def _fingers(rig, speaking):
    from mathutils import Matrix

    # Natural curl held in hand space. Fingers do not need their own
    # time channels when their relative pose is stationary.
    bones = rig.data.bones
    for k, sg in SIDES:
        across = (
            bones["index_01_" + k].head_local - bones["pinky_01_" + k].head_local
        ).normalized() * (-sg)
        gain = 0.46 if speaking and sg > 0 else 0.72
        for digit, angles, spread in (
            ("index", (-0.216, -0.281, -0.078), -0.084),
            ("middle", (-0.235, -0.302, -0.162), 0.024),
            ("ring", (-0.292, -0.352, -0.182), 0.105),
            ("pinky", (-0.316, -0.397, -0.155), 0.191),
            ("thumb", (0.109, 0.140, 0.026), -0.196),
        ):
            for i, angle in enumerate(angles, 1):
                key = f"{digit}_0{i}_{k}"
                axes = bones[key].matrix_local.to_3x3()
                delta = Matrix.Rotation(angle * gain, 3, across)
                if i == 1:
                    delta = Matrix.Rotation(sg * spread, 3, "Z") @ delta
                rig.pose.bones[key].rotation_quaternion = (
                    axes.transposed() @ delta @ axes
                ).to_quaternion()


def _write(rig, motion, title):
    # Create each required Blender 5 slot/channel once, then write its
    # samples in bulk. The scene and depsgraph are never scrubbed to bake.
    keys = {}

    def bind(owner, prop, values):
        setattr(owner, prop, values[0].tolist())
        owner.keyframe_insert(data_path=prop, frame=1.0, group="步态 · " + owner.name)
        path = prop if owner == rig else owner.path_from_id(prop)
        keys[path] = values

    bind(rig, "location", motion.root)
    bind(rig.pose.bones["pelvis"], "location", motion.offset)
    for bone, a in motion.rotations.items():
        bind(rig.pose.bones[bone], "rotation_quaternion", a)
    action = rig.animation_data.action
    action.name = "校道 · " + title
    written = 0
    for layer in action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for fc in bag.fcurves:
                    values = keys[fc.data_path][:, fc.array_index]
                    points = fc.keyframe_points
                    if len(values) > 1:
                        points.add(len(values) - 1)
                    coords = np.empty((len(values), 2), dtype="f")
                    coords[:, 0] = np.arange(1, len(values) + 1)
                    coords[:, 1] = values
                    points.foreach_set("co", coords.ravel())
                    for point in points:
                        point.interpolation = "LINEAR"
                    fc.update()
                    written += 1
    expected = sum(v.shape[1] for v in keys.values())
    if written != expected:
        raise RuntimeError(("行人骨骼曲线不完整", written, expected))
    return action, rig.animation_data.action_slot


def _bag_mesh(mesh, mats, vertices, tree, shoulder, hip):
    """Small canvas daypack and a pair of straps in the garment rest space."""
    body, piping, web, cord = mats
    z0 = hip + 0.031
    z1 = shoulder - 0.074
    H = z1 - z0
    central = vertices[np.abs(vertices[:, 0]) < 0.126]

    def back(z):
        q = central[np.abs(central[:, 2] - z) < 0.037, 1]
        return float(q.min()) if len(q) else -0.077

    y0, y1 = back(z0 + 0.026) - 0.013, back(z1 - 0.012) - 0.014

    def point(u, a, inflate=0.0, pocket=False):
        def soft(v):
            return np.sign(v) * abs(v) ** 0.53

        bend = sin(pi * u)
        x, y = soft(cos(a)), soft(sin(a))
        if pocket:
            edge = min(1.0, 0.58 + 6.0 * min(u, 1.0 - u))
            return (
                0.099 * edge * x,
                (y0 + y1) * 0.5 - 0.128 + 0.026 * edge * y,
                z0 + H * (0.127 + 0.389 * u) + 0.0015 * sin(3 * a),
            )
        flank = min(1.0, 0.808 + 2.8 * u, 0.392 + 3.1 * (1.0 - u))
        wrinkle = bend * (0.0018 * sin(6.0 * a + 13.0 * u) + 0.0014 * cos(11.0 * a + 31.0 * u))
        return (
            x * (0.119 * flank + wrinkle + inflate),
            y0
            + (y1 - y0) * u
            - 0.063
            + y * (0.063 * flank + wrinkle + inflate)
            + 0.024 * max(0.0, y) * bend * bend,
            z0 + u * H + 0.0016 * bend * sin(5.0 * a + u * 8.0),
        )

    a = np.arange(40) * tau / 40.0
    for pocket, mat in ((False, body), (True, web)):
        us = np.linspace(0.0, 1.0, 17 if pocket else 31)
        mesh.grid(np.asarray([[point(u, j, pocket=pocket) for j in a] for u in us]) * 1000.0, mat)
    for u, r, mat in ((0.073, 1.85, web), (0.134, 1.2, piping)):
        mesh.tube(1000.0 * np.asarray([point(u, j, 0.00084) for j in a]), r, mat, 7, True)
    seam = [point(u, 0.0, 0.001) for u in np.linspace(0.36, 0.976, 27)]
    seam += [point(0.976 + 0.024 * sin(j), j, 0.001) for j in np.linspace(0.04, pi - 0.04, 20)]
    seam += [point(u, pi, 0.001) for u in np.linspace(0.976, 0.36, 27)]
    mesh.tube(1000.0 * np.asarray(seam), 2.96, web, 9)
    zipline = np.array(
        [
            point(0.783 + 0.017 * sin(3.0 * j), j, pocket=True)
            for j in np.linspace(pi + 0.487, tau - 0.487, 31)
        ]
    )
    mesh.tube(zipline * 1000.0, 2.66, piping, 7)
    px, py, pz = zipline[7]
    mesh.tube(
        1000.0
        * np.asarray(
            [
                (px, py, pz),
                (px - 0.002, py - 0.007, pz - 0.009),
                (px + 0.008, py - 0.013, pz - 0.045),
            ]
        ),
        2.43,
        cord,
        7,
    )
    handle = [
        (cos(t) * 0.035, y1 - 0.039, z1 - 0.014 + 0.029 * sin(t)) for t in np.linspace(0.0, pi, 18)
    ]
    mesh.tube(1000.0 * np.asarray(handle), 4.23, web, 9)

    def cross(tree, pos, n, width, axis, limit):
        h = []
        for s in (-0.9, 0.0, 0.9):
            start = pos + axis * (s * width) + n * limit
            hit = tree.ray_cast(tuple(start), tuple(-n), limit)
            if hit[0] is not None:
                h.append(limit - hit[-1])
        return max(h, default=0.095)

    def strap(path, guides, halfwidth, thick, mat):
        p = np.asarray(path)
        for _ in range(3):
            p[1:-1] = 0.58 * p[1:-1] + 0.21 * (p[2:] + p[:-2])
        d = _unit(np.gradient(p, axis=0))
        x = _unit(np.cross(guides, d))
        n = np.cross(d, x)
        rows = np.asarray(
            [
                p + x * (halfwidth * u) + n * (thick * v)
                for u, v in (
                    (-0.88, -1.0),
                    (0.88, -1.0),
                    (1.0, -0.34),
                    (1.0, 0.45),
                    (0.84, 0.93),
                    (0.0, 1.06),
                    (-0.84, 0.93),
                    (-1.0, 0.45),
                    (-1.0, -0.34),
                )
            ]
        )
        mesh.grid(1000.0 * rows.transpose(1, 0, 2), mat)
        for i in (4, 6):
            mesh.tube(1000.0 * rows[i], 1.1, piping, 6)

    for side in (-1.0, 1.0):
        # Twin pads contact the shaped lumbar panel and preserve the
        # channel between them during the turn of the shoulders.
        pads = []
        for u in np.linspace(0.071, 0.87, 25):
            z = z0 + u * H
            x = side * 0.044
            r = 0.032 * (0.62 + 0.38 * max(0.0, sin(pi * (u - 0.071) / 0.799)) ** 0.38)
            front = 0.04 - cross(tree, np.array([x, 0.04, z]), -Y, r, X, 0.36) - 0.0022
            rear = point(u, pi * 0.5)[1] - 0.018
            mid = 0.5 * (front + rear)
            depth = max(0.007, 0.5 * (front - rear))
            pads.append(
                [(x + r * cos(q), mid + depth * sin(q), z) for q in np.arange(18) * tau / 18]
            )
        mesh.grid(1000.0 * np.asarray(pads), web)
        start = np.array([side * 0.059, y1 - 0.017, z1 - 0.041])
        path, guides = [], []
        for u in np.linspace(0.0, 1.0, 61):
            t = 3.13 - 3.868 * u
            n = np.asarray([0.0, cos(t), sin(t)])
            p = np.asarray(
                [side * (0.063 + 0.033 * sin(pi * u) + 0.029 * u * u), 0.043, shoulder - 0.126]
            )
            r = cross(tree, p, n, 0.018, X, 0.281)
            path.append(p + n * (r + 0.008))
            guides.append(n)
        for i in range(6):
            f = i / 6.0
            path[i] = (1.0 - f) * start + f * path[6]
        strap(path, guides, 0.018, 0.0056, web)
        end = np.array([side * 0.081, y0 - 0.018, z0 + 0.056])
        lower, normals = [], []
        for u in np.linspace(0.0, 1.0, 42):
            t = 0.812 + 1.825 * u
            n = np.asarray([side * sin(t), cos(t), 0.0])
            p = np.asarray([0.0, 0.046, path[-1][2] * (1.0 - u) + end[2] * u])
            r = cross(tree, p, n, 0.011, Z, 0.249)
            lower.append(p + n * (r + 0.005))
            normals.append(n)
        lower[0], lower[-1] = path[-1], end
        strap(lower, normals, 0.011, 0.002, web)


def _pack(actor, col, stock):
    from mathutils.bvhtree import BVHTree
    from rider66 import _Parts, _mat

    rig = actor["动作"]
    if "daypack" in stock:
        o = stock["daypack"].copy()
        o.parent = rig
        o.modifiers[0].object = rig
        col.objects.link(o)
        return
    clothes = actor["clothes"].data
    v = _vertices(clothes)
    tree = BVHTree.FromPolygons(v.tolist(), [tuple(p.vertices) for p in clothes.polygons])
    mats = [
        _mat("晨课帆布 · " + label, rgb, 0.71)
        for label, rgb in (
            ("主体", (0.271, 0.229, 0.158)),
            ("镶边", (0.083, 0.067, 0.046)),
            ("前兜", (0.124, 0.127, 0.096)),
            ("拉绳", (0.452, 0.144, 0.068)),
        )
    ]
    bones = rig.data.bones
    shoulder, hip = bones["upperarm_l"].head_local.z, bones["pelvis"].head_local.z
    mesh = _Parts()
    _bag_mesh(mesh, mats, v, tree, shoulder, hip)
    o = mesh.emit("同学 · 帆布书包与背带", col, rig)
    # Let the back panel span the three spine joints. Quantized weights
    # avoid assigning one group per vertex or baking a second animation.
    z = _vertices(o.data)[:, 2]
    levels = np.round(40.0 * np.clip((z - hip) / (shoulder - hip), 0.0, 1.0)).astype(int)
    names = ("pelvis", "spine_01", "spine_02", "spine_03")
    groups = [o.vertex_groups.new(name=k) for k in names]
    for i in np.unique(levels):
        indices = np.flatnonzero(levels == i).tolist()
        weights = [
            np.interp(i / 40.0, (0.0, 0.14, 0.34, 0.54, 0.78, 1.0), row)
            for row in (
                (0.56, 0.45, 0.14, 0.0, 0.0, 0.0),
                (0.34, 0.43, 0.31, 0.09, 0.0, 0.0),
                (0.10, 0.12, 0.51, 0.46, 0.05, 0.0),
                (0.0, 0.0, 0.04, 0.45, 0.95, 1.0),
            )
        ]
        for group, f in zip(groups, weights):
            if f > 0.0:
                group.add(indices, float(f), "REPLACE")
    m = o.modifiers.new("脊柱承重", "ARMATURE")
    m.object = rig
    m.use_deform_preserve_volume = True
    stock["daypack"] = o


def passing(w, name, origin, heading, speed, theme=0, phase=0.0, frames=96, *, grade=0.0):
    """Return an empty in w.extra. On frame 1 its origin is the centre
    of the path; the child armature carries the travel and every step.
    Positive grade climbs along heading. The actor never follows the bike.
    """
    import bpy

    name = str(name)
    theme, frames = int(theme), int(frames)
    speed, grade, phase = float(speed), float(grade), float(phase)
    fps = float(w.s.render.fps) / float(w.s.render.fps_base)
    if (
        frames < 1
        or speed < 0.0
        or not np.isfinite((*origin, heading, speed, grade, phase, fps)).all()
    ):
        raise ValueError(("行人位置、速度、帧数或坡度无效", name))
    stock = _stock(w)
    labels = list(stock["stock"])
    label = labels[theme % len(labels)]
    col = bpy.data.collections.new("校道 · " + name)
    w.extra.children.link(col)
    root = bpy.data.objects.new("早课 · " + name, None)
    col.objects.link(root)
    root.empty_display_size = 0.086
    root.location = origin
    root.rotation_euler.z = float(heading) - pi * 0.5
    actor = _copy_actor(col, name, stock["stock"][label])
    rig = actor["动作"]
    rig.parent = root
    _shirt(stock["fabric"], actor["clothes"], theme)
    _fingers(rig, not speed and theme % 3 == 2)
    if theme % 6 == 3:
        _pack(actor, col, stock)
    tag = (label, fps, frames, speed, theme % 6, phase, grade)
    if tag not in stock["actions"]:
        if label not in stock["models"]:
            bones = rig.data.bones
            h = {b.name: np.array(b.head_local) for b in bones}
            axes = {b.name: np.asarray(b.matrix_local.to_3x3(), dtype=float).copy() for b in bones}
            parent = {b.name: b.parent.name if b.parent else None for b in bones}
            stock["models"][label] = _Motion(h, axes, parent, _vertices(actor["shoes"].data))
        motion = stock["models"][label].solve(fps, frames, speed, phase, theme, grade)
        action, slot = _write(rig, motion, name)
        stock["actions"][tag] = (action, slot, float(motion.stride))
    else:
        action, slot, _ = stock["actions"][tag]
        ad = rig.animation_data_create()
        ad.action = action
        ad.action_slot = slot
    stride = stock["actions"][tag][2]
    root["速度_mps"], root["步态周期_m"] = speed, stride
    root["同学"] = label
    root["行为"] = "步行" if speed else ("等人", "倾听", "回应")[theme % 3]
    w.report.setdefault("walk66", []).append(
        dict(
            name=name,
            donor=label,
            asset=stock["file"],
            mode=root["行为"],
            theme=theme,
            origin=list(map(float, origin)),
            heading=float(heading),
            speed=speed,
            phase=phase,
            grade=grade,
            frames=frames,
            stride=round(stride, 4),
            distance=round(speed * (frames - 1) / fps, 4),
        )
    )
    return root
