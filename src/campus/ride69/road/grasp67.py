# SPDX-License-Identifier: GPL-3.0-only
"""Temporary pickup and buckle poses, using the R64 hands on the two R67 close-ups."""

from pathlib import Path
import numpy as np
import bpy as b
from mathutils import Matrix as M, Vector as V
from profile67 import ease
from world66 import install


def _co(key):
    points = np.empty((len(key.data), 3), "f")
    key.data.foreach_get("co", points.ravel())
    return points


def prepare(w, shot):
    """Install relative hand shapes only in this shot's working copy."""
    b.context.view_layer.update()
    asset = Path(__file__).with_suffix(".npz")
    with np.load(asset, allow_pickle=False) as data:
        for side, part in w.parts.items():
            root = part["root"]
            root.parent = w.hat if shot == "lift" else w.rt
            root.matrix_parent_inverse = M.Identity(4)
            root.rotation_mode = "QUATERNION"
            prefix = shot + side
            rot = M(data[prefix + "rot"].tolist()).to_quaternion()
            at = V(data[prefix + "wrist"])
            part["grasp67"] = (rot, at)
            part["release67"] = []
            for role in ("skin", "nails"):
                obj = part[role]
                basis = _co(obj.data.shape_keys.key_blocks[0])
                pose = obj.shape_key_add(
                    name="取盔 · 托住" if shot == "lift" else "颏扣 · 对捏", from_mix=True
                )
                old = _co(pose)
                target = data[prefix + role] * 0.00001 + np.array(root["wrist"])
                n = len(target)
                if n > len(old) or (role == "nails" and n != len(old)):
                    raise ValueError("R64 手部顶点数不匹配")
                shift = target - old[:n]
                if role == "skin":
                    k = data[prefix + "keep"]
                    shift[k == 0] = 0
                    # Ease the armature influence through the wrist, ending before the palm.
                    co = np.empty((len(basis), 3), "f")
                    obj.data.attributes["腕掌坐标"].data.foreach_get("vector", co.ravel())
                    blend = np.clip((0.034 - co[:n, 1]) / 0.084, 0, 1)
                    blend = np.rint(blend * 100).astype(int)
                    for u in np.unique(blend):
                        ids = np.flatnonzero(blend == u).tolist()
                        obj.vertex_groups["握把基准"].add(ids, 1.0 - u * 0.01, "REPLACE")
                        obj.vertex_groups["腕至肘"].add(ids, u * 0.01, "REPLACE")
                    # R64's covered forearm is 22 rings plus one end cap. Allow
                    # another 2 mm beneath the sewn sleeve around a flexed elbow.
                    if len(basis) - n == 881:
                        rings = basis[n:-1].reshape(22, 40, 3)
                        axis = rings.mean(axis=1, keepdims=True)
                        radial = rings - axis
                        taper = np.interp(np.arange(22), [0, 4, 16, 21], [0.0, 0.002, 0.002, 0.0])
                        rings -= (
                            taper[:, None, None]
                            * radial
                            / np.maximum(1.0e-6, np.linalg.norm(radial, axis=2, keepdims=True))
                        )
                basis[:n] += shift
                pose.data.foreach_set("co", basis.ravel())
                pose.value = 1.0
                opened = obj.shape_key_add(name="放松指节", from_mix=False)
                gap = _co(obj.data.shape_keys.key_blocks[0])
                gap[:n] += data[prefix + role + "d"] * 0.00001
                opened.data.foreach_set("co", gap.ravel())
                part["release67"].append(opened)
                obj.data.update()


def relax(part, amount, frame):
    for key in part["release67"]:
        key.value = amount
        if frame:
            key.keyframe_insert("value", frame=frame)


def place(part, at, frame, key):
    root = part["root"]
    rot = part["grasp67"][0]
    if root.rotation_quaternion.dot(rot) < 0:
        rot = -rot
    root.rotation_quaternion = rot
    root.location = at - rot @ V(root["wrist"])
    key(root, frame)


def lift(part, sg, h, f, frame, key):
    _, offset = part["grasp67"]
    release = ease(30, 35, f)
    approach = 1.0 - ease(1, 5, f)
    relax(part, approach + release, frame)
    delta = V(
        (
            -0.025 * release,
            sg * (0.038 * approach + 0.102 * release),
            0.064 * approach + 0.032 * release,
        )
    )
    place(part, offset + h.rotation_quaternion.inverted() @ delta, frame, key)


def clasp(w, buck, hat, eye, t, f, frame, key, link):
    goal = eye + V((-0.013, 0, -0.151))
    close = ease(2, 14, f)
    release = ease(15, 21, f)
    for o, strap, sg in buck:
        c = goal + V(
            (
                0.018 * (1.0 - ease(6, 14, f)),
                sg * (0.01315 + 0.046 * (1.0 - close)),
                -0.011 * (1.0 - t),
            )
        )
        o.location = c
        key(o, frame)
        route = [
            hat @ V((-0.028, 0.10165 * sg, -0.0471)),
            eye + V((-0.086, 0.107 * sg, -0.059)),
            eye + V((-0.070, 0.075 * sg, -0.096)),
            eye + V((-0.050, 0.056 * sg + 0.020 * sg * (1.0 - close), -0.125)),
            c + V((-0.009, 0.010 * sg, 0)),
        ]
        for obj, a, d in zip(strap, route, route[1:]):
            link(obj, a, d, frame)
        side = "L" if sg == 1 else "R"
        part = w.parts[side]
        root = part["root"]
        relax(part, ease(15, 19, f), frame)
        place(
            part,
            c
            + part["grasp67"][1]
            + V((0.085 * release, 0.052 * sg * release, -0.048 * release * release)),
            frame,
            key,
        )
        inv = root.matrix_basis.inverted_safe()
        shoulder = w.body.matrix_local @ M.Translation(-install.REAR) @ V(root["shoulder"])
        wrist = V(root["wrist"])
        axis = V(root["elbow"]) - wrist
        pole = (wrist + axis).lerp(inv @ V((0.055, sg * 0.40, 1.217)), 0.42)
        install.solve_reach(w.parts, side, inv @ shoulder, pole, frame=frame)
    return goal


def buckle(g, sg, mat, red):
    """A real receiving channel for the original 14 × 5 mm tongue."""
    if sg == -1:
        g.box((0, 0, 0), (0.023, 0.026, 0.012), mat)
        g.box((0, 0.017, 0), (0.014, 0.013, 0.005), mat)
    else:
        for sign in (-1, 1):
            g.box((0, 0, sign * 0.0046), (0.023, 0.026, 0.0028), mat)
            g.box((sign * 0.00965, 0, 0), (0.0037, 0.026, 0.0064), mat)
        g.box((0, 0.0065, 0), (0.0156, 0.013, 0.0064), mat)
        g.box((0.010, 0, 0), (0.004, 0.014, 0.007), red)


def reach(w, side, sg, hand, gaze, f, frame):
    root = w.parts[side]["root"]
    inv = hand.inverted_safe()
    wrist, elbow, anchor = [V(root[k]) for k in ("wrist", "elbow", "shoulder")]
    target = gaze + V(
        (-0.045 - 0.144 * ease(14, 24, f), sg * 0.194, -0.282 + 0.087 * ease(17, 26, f))
    )
    delta = inv @ target - wrist
    limit = (elbow - wrist).length + (anchor - elbow).length - 0.071
    if delta.length > limit:
        delta.length = limit
    pole = elbow.lerp(inv @ (gaze + V((-0.04, sg * 0.43, -0.49))), 0.27)
    install.solve_reach(w.parts, side, wrist + delta, pole, frame=frame)
