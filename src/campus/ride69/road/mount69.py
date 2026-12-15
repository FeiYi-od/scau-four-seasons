# SPDX-License-Identifier: GPL-3.0-only
"""Upper chest optic on the same actor. Keep the view physically between the chin and the hands."""

import bpy as b
import os, math
from math import sin, cos, radians as rad, degrees, atan2
from mathutils import Vector as V, Matrix as M
import profile67 as k
import rail68
from world66 import pose

LENS = 17.45


def collar(w, f, st):
    a = w.actor66
    rt = w.rt.matrix_world
    # point on forward side of upper thorax, in the animated spine space
    eye = a.rig.matrix_world @ a.rig.pose.bones["spine_03"].matrix @ V((0.0008, 0.2431, -0.2171))
    t = (float(f) - 1.0) / 24.0
    lean = k.ease(0.473, 1.253, t) - k.ease(2.08, 3.32, t)
    base = float(w.rt.rotation_euler.z)
    # The recorded bearing is to the right of the tangent. Slight forward lean during braking.
    yaw = base - rad(2.14 + 0.31 * sin(1.64 * t))
    el = rad(2.67 - 6.06 * lean - 0.16 * sin(2.6 * t)) + 0.5 * st["pitchGoal"] + 0.12 * st["pitch"]
    axis = V((cos(yaw) * cos(el), sin(yaw) * cos(el), sin(el)))
    P = pose(eye, eye + axis, -0.20 * sin(1.85 * t - 0.48))
    return P, LENS, 0.825, 14.2


def apply_views(w, doc):
    s = w.s
    E = rail68.attach(s, doc, theta=sum(t["angles"][2] for t in doc["poses"][33:70]) / 37.0)
    data = b.data.cameras.new("胸前 · 17.45 mm")
    F = b.data.objects.new("F · 胸前 · 林下向前看", data)
    E.users_collection[0].objects.link(F)
    F.rotation_mode = "QUATERNION"
    data.lens = LENS
    data.sensor_width = 36.0
    data.sensor_fit = "HORIZONTAL"
    data.clip_start = 0.024
    data.clip_end = 1800.0
    data.dof.use_dof = True
    data.dof.aperture_fstop = 14.2
    data.dof.aperture_blades = 9
    data.dof.focus_distance = 0.825
    data.display_size = 0.142
    data.passepartout_alpha = 0.92
    F["位置"] = "跟随胸前，镜头中心在衣料前约 4 厘米。"
    seq = k.bake(162, 4)
    frames = []
    for j in range(4 * 81 + 1):
        f = j * 0.25 + 1
        if j % 4 and (f < 30.9 or f > 73.1):
            continue
        s.frame_set(int(f), subframe=f % 1)
        b.context.view_layer.update()
        T, _, _, _ = collar(w, f, seq[j])
        F.location = T.translation
        q = T.to_quaternion()
        if F.rotation_quaternion.dot(q) < 0:
            q.negate()
        F.rotation_quaternion = q
        F.keyframe_insert("location", frame=f)
        F.keyframe_insert("rotation_quaternion", frame=f)
        frames.append([f, *F.location, *F.rotation_quaternion])
    rail68.linear(F)
    for f, mark in [
        (11, "接近 · 对照距离"),
        (38, "前轮上坡"),
        (50, "后轮上坡"),
        (55, "前轮下坡"),
        (67, "后轮下坡"),
    ]:
        s.timeline_markers.new(mark, frame=f)
    doc["collar69"] = frames
    s.camera = F
    for o in b.context.selected_objects:
        o.select_set(False)
    b.context.view_layer.objects.active = F
    s.frame_set(11)
    for scr in b.data.screens:
        for area in scr.areas:
            if area.type != "VIEW_3D":
                continue
            sp = area.spaces.active
            sp.camera = F
            sp.region_3d.view_location = F.matrix_world @ V((0, 0, -4.5))
            sp.region_3d.view_perspective = "CAMERA"
            sp.region_3d.view_camera_zoom = 6.0
    if "四机位" in s:
        del s["四机位"]
    s["六个机位"] = "A 骑行眼位、B 路侧、C 车轮、D 教二外墙、E 双轮完整同框、F 跟随胸口。"
    note = next(n for n in b.data.texts if n.name.startswith("请先读"))
    p = note.as_string()
    note.clear()
    note.write(
        "教二西侧 · 扬子江路西行 · R69\n\n从 F 胸前镜头看向路口。A 保留眼位看手把和过带，B 看戴盔骑姿，C 看轮胎，D 看红墙，E 可让两轮同时入画。没有镜头强制切换，任选机位即可从头播放。34–70 帧是主要的两轮接续动作。车速、胎面和纵剖面为可检验的模型参数，不能当作现场测量。\\n\\n".replace(
            "\\n", "\n"
        )
        + p
    )
    return F
