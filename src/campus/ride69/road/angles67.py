# SPDX-License-Identifier: GPL-3.0-only
"""Four synchronised continuous cameras in one animated Blender sector. No scripts needed after save."""

import bpy as b, math, numpy as np
from math import sin, cos, pi
from mathutils import Matrix as M, Vector as V
import body66, profile67 as k, world66


def attach(w, info):
    s = w.s
    first = w.cam
    first.name = "A · 小蓝骑行 · 眼位"
    first.data.name = "A · 眼位 · 36 mm 门幅"
    body66.first_person(w, False)
    cameras = b.data.collections.new("R67 · 四个连续机位")
    s.collection.children.link(cameras)
    for c in list(first.users_collection):
        c.objects.unlink(first)
    cameras.objects.link(first)

    def camera(name, mm, stop):
        d = b.data.cameras.new(name + " · 主镜")
        o = b.data.objects.new(name, d)
        cameras.objects.link(o)
        d.sensor_width = 36.0
        d.sensor_fit = "HORIZONTAL"
        d.lens = mm
        d.dof.use_dof = True
        d.dof.aperture_fstop = stop
        d.dof.aperture_blades = 9
        d.clip_start = 0.028
        d.clip_end = 1800.0
        o.rotation_mode = "QUATERNION"
        return o

    side = camera("B · 路侧 · 车身与骑手", 38.5, 7.1)
    tire = camera("C · 低位 · 前后轮接地", 46.0, 6.3)
    reverse = camera("D · 教二外墙 · 逆侧跟拍", 22.8, 8.0)
    for o in (first, side, tire, reverse):
        o.data.display_size = 0.174
        o.data.passepartout_alpha = 0.94

    def key(o, f, P, F, roll=0.0):
        T = world66.pose(P, F, roll)
        o.location = T.translation
        q = T.to_quaternion()
        if o.rotation_quaternion.dot(q) < 0:
            q.negate()
        o.rotation_quaternion = q
        o.data.dof.focus_distance = (P - F).length
        o.keyframe_insert("location", frame=f)
        o.keyframe_insert("rotation_quaternion", frame=f)
        o.data.keyframe_insert("dof.focus_distance", frame=f)

    def cap(o, g, inv):
        a = o.evaluated_get(g)
        if a.type != "MESH" or a.hide_render or not a.data.vertices:
            return 0.0
        R = np.array(inv @ a.matrix_world)
        p = np.empty(len(a.data.vertices) * 3, dtype=np.float32)
        a.data.vertices.foreach_get("co", p)
        v = p.reshape((-1, 3)) @ R[:3, :3].T + R[:3, 3]
        z = -v[:, 2]
        xx = 0.508 * first.data.sensor_width / first.data.lens
        ok = (z > 0) & (abs(v[:, 0]) < xx * z + 0.01) & (abs(v[:, 1]) < 0.755 * xx * z + 0.01)
        return float(z[ok].max()) if ok.any() else 0.0

    # The outside cameras move parallel to the travel plane; none is parented to the handlebar.
    seq = k.bake(162)
    depths = {}
    frames = []
    d0 = info["poses"][0]["angles"][2]
    for i, v in enumerate(info["poses"]):
        f = i + 1
        t = i / 24.0
        p = V(v["location"])
        p.z -= seq[i]["body"]
        C = M.Translation(p) @ M.Rotation(d0, 4, "Z")
        pos1 = C @ V((0.98 - 0.96 * k.ease(0.12, 3.35, t), 3.61, 1.21 + 0.082 * sin(0.74 * t)))
        fk = k.ease(1.49, 2.76, t)
        pos2 = C @ V((0.399 - 0.779 * fk, 1.83, 0.303 + 0.024 * cos(1.75 * t)))
        pos3 = C @ V((0.41 + 0.32 * sin(1.01 * t), -2.037, 1.081 + 0.078 * cos(0.77 * t)))
        key(reverse, f, pos3, C @ V((0.006, 0.01, 0.849)), 0.06 * sin(1.1 * t - 0.54))
        key(side, f, pos1, C @ V((0.043, 0.0, 0.895)), 0.08 * sin(0.85 * t))
        key(tire, f, pos2, C @ V((0.254 - 0.493 * fk, 0.0, 0.299)), 0.02 * sin(1.23 * t))
        s.frame_set(f)
        b.context.view_layer.update()
        dg = b.context.evaluated_depsgraph_get()
        iv = first.matrix_world.inverted_safe()
        for o in w.actor66.head_parts:
            val = cap(o, dg, iv)
            depths[o.name] = max(depths.get(o.name, 0), round(val, 5))
        frames.append({"frame": f, "side": list(pos1), "tire": list(pos2), "reverse": list(pos3)})
    for o in (side, tire, reverse):
        for data in (o, o.data):
            for layer in data.animation_data.action.layers:
                for st in layer.strips:
                    for bag in st.channelbags:
                        for fc in bag.fcurves:
                            for kp in fc.keyframe_points:
                                kp.interpolation = "LINEAR"
    info["cameras67"] = {"near_head_max": depths, "poses": frames}
    print("EYE67", depths, flush=True)
    first.data.clip_start = min(0.30, max(0.118, max(depths.values(), default=0.1) + 0.014))
    info["cameras67"]["clip_start"] = float(first.data.clip_start)
    s.camera = first
    s.frame_set(1)
    b.context.view_layer.update()
    # Viewport initial position is the actual active camera. Overlay-free. All meshes stay editable.
    for o in s.objects:
        o.select_set(False)
        if o.type in ("MESH", "CURVE", "FONT") and o.hide_render and not o.hide_viewport:
            o.hide_set(True)
    b.context.view_layer.objects.active = first
    for scr in b.data.screens:
        for area in scr.areas:
            if area.type != "VIEW_3D":
                continue
            sp = area.spaces.active
            sp.overlay.show_overlays = False
            sp.clip_end = 1900.0
            sp.clip_start = 0.025
            sp.shading.type = "SOLID"
            sp.shading.light = "STUDIO"
            sp.shading.color_type = "MATERIAL"
            sp.shading.show_cavity = False
            sp.camera = first
            sp.region_3d.view_distance = 4.5
            sp.region_3d.view_location = first.matrix_world @ V((0, 0, -4.5))
            sp.region_3d.view_perspective = "CAMERA"
            sp.region_3d.view_camera_zoom = 6.0
    for key, val in [
        ("候选点", "教二西侧 · 扬子江路西行 · OSM 6508613048"),
        ("四机位", "A 眼位、B 路侧、C 胎面、D 教二外墙。可在场景属性直接切换，时间轴共 82 帧。"),
        ("数据边界", "实拍未包含压带。旧漆的纵深约 1.8 m，隆起轮廓与高度 0.06 m、车速均为试算。"),
        ("校名", "华南农业大学"),
    ]:
        s[key] = val
    text = b.data.texts.new("请先读 · 教二西侧 82 帧")
    text.write(
        "华南农业大学 · 小蓝骑行 · 扬子江路西行\n\n这是分镜工作文件。按空格预览。集合“R67 · 四个连续机位”包含 A 眼位、B 路侧、C 车轮、D 教二外墙。更换场景相机即可换景，动画沿用同一车身和路面。眼位镜头的最近裁切面避免镜头落进骑手面部，外侧镜头保留完整头盔和头部。打开“显示叠加层”可见辅助对象。\n\n前轮约第 46 帧到达峰顶，后轮约第 58 帧。位置参考 BV18EcFzPEE3 12:11 与 OSM 6508613048。1.8 米是黄漆纵深的估计，不能据此推定隆起。当前坡面肩段、峰高、动作和速度是设计值。\n\n地理数据 © OpenStreetMap contributors · ODbL 1.0 · https://www.openstreetmap.org/copyright\n"
    )
