# SPDX-License-Identifier: GPL-3.0-only
"""Append and pose the R64 hands in Blender. Input vectors in metres.
The source vehicle is a modelling reference. No operator handler or frame callback is needed.
"""

from pathlib import Path
import math, bpy as b
from mathutils import Vector as V, Matrix as M, Quaternion

NAME = "R64 · 骑手双臂"
BAR = V((0.269, 0.0, 0.894))
REAR = V((-0.52, 0, 0.19))


def append(file, parent=None, side=None):
    name = NAME if side is None else ("R64 · 左臂" if side == "L" else "R64 · 右臂")
    with b.data.libraries.load(str(Path(file).resolve()), link=False) as (source, out):
        if name not in source.collections:
            raise KeyError(name)
        out.collections = [name]
    result = out.collections[0]
    (parent or b.context.scene.collection).children.link(result)
    return result


def index(col):
    parts = {}
    for ob in col.all_objects:
        key = ob.get("pilot64", "")
        if not key:
            continue
        side, role = key.split(".", 1)
        parts.setdefault(side, {})[role] = ob
    return parts


def link_driver(ob, key, owner):
    path = '["' + key + '"]'
    d = ob.driver_add(path).driver
    d.type = "SCRIPTED"
    while d.variables:
        d.variables.remove(d.variables[0])
    val = d.variables.new()
    val.name = "u"
    val.type = "SINGLE_PROP"
    val.targets[0].id = owner
    val.targets[0].data_path = path
    d.expression = "min(1,max(0,u))"


def attach(col, bar, brake_owner=None):
    parts = index(col)
    for side, p in parts.items():
        root = p["root"]
        root.parent = bar
        root.matrix_parent_inverse = M.Translation(-BAR)
        root.matrix_basis = M.Identity(4)
        for k in ("brake", "throttle"):
            if k not in root:
                continue
            root.driver_remove('["' + k + '"]')
            if brake_owner is not None and k in brake_owner:
                link_driver(root, k, brake_owner)
    b.context.view_layer.update()
    return parts


def anchors(parts):
    return {
        k: {t: V(p["root"][t]) for t in ("wrist", "elbow", "shoulder")} for k, p in parts.items()
    }


def set_elbow(parts, side, elbow, shoulder=None, frame=None):
    """Aim the forearm at a point expressed in the unsteered local frame.
    Bone lengths are invariant. The return value is the solved wrist, elbow and shoulder.
    """
    p = parts[side]
    root = p["root"]
    arm = p["armature"]
    w, e, a = [V(root[k]) for k in ("wrist", "elbow", "shoulder")]
    v = V(elbow) - w
    if v.length < 0.001:
        raise ValueError("腕和肘的目标重合")
    low = (e - w).rotation_difference(v)
    live = w + low @ (e - w)
    old = a - e
    target = (V(shoulder) if shoulder is not None else a) - live
    if target.length < 0.001:
        raise ValueError("肘和肩的目标重合")
    upper = old.rotation_difference(target)
    for name, q in [("腕至肘", low), ("肘至肩", low.inverted() @ upper)]:
        bone = arm.pose.bones[name]
        base = bone.bone.matrix_local.to_quaternion()
        rot = base.inverted() @ q @ base
        if bone.rotation_quaternion.dot(rot) < 0.0:
            rot.negate()
        bone.rotation_quaternion = rot
        if frame is not None:
            bone.keyframe_insert("rotation_quaternion", frame=frame, group=name)
    return w, live, live + upper @ old


def solve_reach(parts, side, shoulder, pole, frame=None):
    """Two-segment reach, no limb scaling. Return solved coordinates and shoulder residual."""
    root = parts[side]["root"]
    w, e, a = [V(root[k]) for k in ("wrist", "elbow", "shoulder")]
    l = (e - w).length
    u = (a - e).length
    aim = V(shoulder) - w
    d = aim.length
    if d < 0.005:
        raise ValueError("腕肩目标太近")
    axis = aim.normalized()
    d = max(abs(l - u) + 0.0001, min(l + u - 0.0001, d))
    c = (l * l - u * u + d * d) / (2 * d)
    center = w + c * axis
    transverse = V(pole) - center
    transverse -= axis * axis.dot(transverse)
    if transverse.length < 1.0e-5:
        transverse = axis.orthogonal()
    live = center + transverse.normalized() * math.sqrt(max(0.0, l * l - c * c))
    out = set_elbow(parts, side, live, w + d * axis, frame=frame)
    return out, (out[-1] - V(shoulder)).length


def follow(parts, body, frame=None):
    """Use an evaluated R60 body and the appended wrist transforms to keep shoulders on the rider."""
    b.context.view_layer.update()
    world = body.matrix_world @ M.Translation(-REAR)
    states = {}
    for k, p in parts.items():
        root = p["root"]
        r = root.matrix_world.inverted_safe() @ world
        states[k] = solve_reach(
            parts, k, r @ V(root["shoulder"]), r @ V(root["elbow"]), frame=frame
        )
    return states
