# SPDX-License-Identifier: GPL-3.0-only
"""Real campus coordinates in metres. A zone is a working collection, never a projected backdrop."""

import bpy as b
from pathlib import Path
from mathutils import Vector as V, Matrix as M
import numpy as np, math, random, json, os
from math import radians as rad, cos, sin, pi
import surface66, light66, grove66, water66, rider66, motion, install

D = b.data
DIR = Path(__file__).resolve().parent
A = DIR / "assets"


def js(name):
    return json.loads((DIR / name).read_text())


def append(path, name, parent):
    with D.libraries.load(str(path), link=False) as (source, dest):
        if name not in source.collections:
            raise RuntimeError((name, source.collections[:15]))
        dest.collections = [name]
    col = dest.collections[0]
    parent.children.link(col)
    return col


def hit(o, x, y, fallback=None):
    if not o:
        return fallback
    T = o.matrix_world
    R = T.inverted_safe()
    ok, p, n, i = o.ray_cast(R @ V((x, y, 90)), R.to_3x3() @ V((0, 0, -1)), distance=310.0)
    return (T @ p).z if ok else fallback


def create_empty(parent, name):
    o = D.objects.new(name, None)
    parent.objects.link(o)
    return o


def pose(eye, target, roll=0.0):
    return (
        M.Translation(V(eye))
        @ (V(target) - V(eye)).to_track_quat("-Z", "Y").to_matrix().to_4x4()
        @ M.Rotation(rad(roll), 4, "Z")
    )


class World:
    def __init__(self, key, preview=True, climate="break", az=110, ev=0.28, gpu=True):
        self.key = key
        self.assets = A
        self.report = {}
        self.pool = key == "deck"
        if self.pool:
            b.ops.wm.open_mainfile(
                filepath=str(DIR / "pool.blend"), load_ui=False, use_scripts=False
            )
            s = b.context.scene
            s.timeline_markers.clear()
            for o in list(s.objects):
                if o.name.startswith(
                    (
                        "H64 · 试景车辆",
                        "H64 · 校道常绿乔木",
                        "H64 · 榕荫 ",
                        "H64 · 乔木树穴",
                        "H64 · 坡脚灌木",
                        "H64 · 边坡上层",
                    )
                ):
                    o.hide_render = True
                    o.hide_viewport = True
        else:
            b.ops.wm.read_factory_settings(use_empty=True)
            s = b.context.scene
            self.district = append(
                DIR / "districts" / (key + ".blend"), "镜区 · " + key, s.collection
            )
            for o in list(s.objects):
                if o.name.startswith(
                    (
                        "天河 · 空气",
                        "广州 · 外围地貌",
                        "泰山钟楼",
                        "泰山时计",
                        "钟塔",
                        "R60 · 钟",
                        "教四南望",
                    )
                ):
                    o.hide_render = True
                    o.hide_viewport = True
            import trim66

            self.legacy_roots = trim66.trim(s, key)
        self.s = s
        s.frame_set(1)
        s.frame_start = 1
        s.frame_end = 72
        s.name = "R66 · " + key
        self.prefix = "H64 试景 · " if self.pool else ""
        self.ground = next(o for o in s.objects if o.name.startswith(self.prefix + "五山地貌"))
        self.road = next(o for o in s.objects if o.name.startswith(self.prefix + "校园车行道"))
        b.context.view_layer.update()
        self.sun = light66.light(s, A, climate, az, ev)
        self.ev = ev
        light66.settings(s, gpu, preview)
        self.getmat = surface66.map_surfaces(s, A)
        self.extra = D.collections.new("R66 · 岁月与日常")
        s.collection.children.link(self.extra)
        self.plant = grove66.make(s, A)
        if key in ("circle", "junction"):
            # Reuse local 3-D crown meshes at the source tree sites. No changes to the original blend.
            roots = []
            for i, (x, y, scale) in enumerate(self.legacy_roots):
                z = hit(self.ground, x, y)
                if z is None or hit(self.road, x, y) is not None:
                    continue
                if any((x - a) ** 2 + (y - bb) ** 2 < 2.7**2 for a, bb in roots):
                    continue
                self.plant(x, y, z - 0.055, scale, 678100 + i)
                roots.append((x, y))
            self.report["reinstanced_canopies"] = len(roots)
        if self.pool:
            self.report["water"] = water66.enhance(s, A)
            self.poolplants()
        else:
            self.level = js("levels.json")["steps"]
        if os.getenv("DETAIL66", "1") == "1" and (DIR / "street66.py").is_file():
            import street66

            street66.build(self)
            if (DIR / "habitat66.py").exists() and os.getenv("HAB66", "1") == "1":
                import habitat66

                habitat66.build(self)
            if (DIR / "campus66.py").exists() and os.getenv("BLOCK66", "1") == "1":
                import campus66

                campus66.build(self)
            if (DIR / "window66.py").exists() and os.getenv("WINDOW66", "1") == "1":
                import window66

                window66.build(self)
        b.context.view_layer.update()
        if not os.getenv("R67_CONTROL"):
            import set67

            set67.setdress(self)
        print("PREPARED", key, len(s.objects), self.report, flush=True)
        self.bike = None
        self.cam = None

    def poolplants(self):
        for i, y in enumerate((-25.91, -15.72, -2.75, 11.36)):
            self.plant(-1369.31, 165 + y, 0.270, (1.04, 0.96, 1.13, 1.06)[i], 6600 + i, box=True)
        rng = random.Random(1946)
        for i, (x, y) in enumerate(
            [
                (-27.8, 31.1),
                (-21.5, 33.6),
                (-16, 32.5),
                (-10.9, 30.3),
                (-5.9, 29.65),
                (2.1, 28.9),
                (7.1, 30.09),
                (15.7, 29),
                (21.4, 29),
                (26.9, 28.6),
            ]
        ):
            self.plant(x - 1400, 165 + y, 0.164, rng.uniform(0.86, 1.09), 6610 + i)
        for i, (x, y) in enumerate(
            [
                (30.4, -44),
                (29.95, -52),
                (30.92, -61),
                (-35, 32),
                (-37, 21),
                (-37, 11),
                (-36, 2),
                (-35, -7),
                (-34, -21),
                (-35, -29),
                (-26, -36),
                (-18, -34),
                (-10, -34),
                (-3, -36),
                (8, -34),
                (21, -35),
                (30, -35),
                (41, -27),
                (43, -13),
                (42, -3),
                (41, 12),
                (42, 22),
                (39, 35),
                (39, -36),
                (42, -47),
                (32, -72),
                (47, -24),
                (48, -14),
                (51, 10),
                (48, 22),
                (38, 47),
            ]
        ):
            x -= 1400
            y += 165
            z = hit(self.ground, x, y, -0.063)
            self.plant(x, y, z - 0.02, rng.uniform(0.95, 1.39), 6624 + i)

    def rider(self):
        if self.bike:
            return
        bike = append(DIR / "ride.blend", "R60 · 小蓝", self.s.collection)
        self.bike = bike
        self.desc = js("meta.json")["story"]["小蓝"]
        self.idx = {
            k: next(o for o in bike.all_objects if o.name == name)
            for k, name in self.desc["nodes"].items()
        }
        self.rt, self.bar, self.body, self.hat = [
            self.idx[k] for k in ["root", "bar", "body", "helmet"]
        ]
        for o in list(bike.all_objects):
            if "教四" in o.name:
                o.hide_render = True
        self.arms = install.append(DIR / "pilot.blend")
        self.parts = install.attach(self.arms, self.bar, self.rt)
        self.clock, self.panel = rider66.enhance(self.s, bike, self.arms, self.idx, A)
        if (DIR / "fit66.py").exists() and os.getenv("BIKE66", "1") == "1":
            import fit66

            fit66.install(self)
        self.hats = [o for o in self.hat.children_recursive if not o.hide_render]
        if os.getenv("ACTOR66", "1") == "1" and (A / "actor66.blend").exists():
            import body66

            body66.install(self)
            if not os.getenv("R67_CONTROL"):
                import set67

                set67.vehicle(self)
        b.context.view_layer.update()

    def enable(self, mode, clock):
        if mode != "scene":
            self.rider()
        if not self.bike:
            return
        self.bike.hide_render = mode == "scene"
        self.bike.hide_viewport = self.bike.hide_render
        self.arms.hide_render = mode != "ride"
        self.arms.hide_viewport = self.arms.hide_render
        self.clock.data.body = clock
        for o in self.panel:
            o.hide_render = self.bike.hide_render
        for o in self.hats:
            o.hide_render = mode != "prepare"
        b.context.view_layer.update()

    def move(
        self,
        p,
        yaw,
        d=None,
        *,
        stand=1,
        brake=0,
        throttle=0,
        cover=0,
        frame=None,
        pitch=0.0,
        lean=0.0,
    ):
        d = d or {}
        rt = self.rt
        rt.location = p
        rt.rotation_euler = (lean, -pitch, yaw)
        for k in ("distance_m", "front_extra_m", "steer_deg"):
            rt[k] = float(d.get(k, 0.0))
        for k, v in [
            ("brake", brake),
            ("throttle", throttle),
            ("stand", stand),
            ("cover_brake", cover),
        ]:
            rt[k] = float(v)
        rt.update_tag()
        b.context.view_layer.update()
        if frame:
            for k in [
                "location",
                "rotation_euler",
                '["steer_deg"]',
                '["distance_m"]',
                '["front_extra_m"]',
                '["brake"]',
                '["throttle"]',
                '["stand"]',
                '["cover_brake"]',
            ]:
                rt.keyframe_insert(data_path=k, frame=frame)
        if not self.arms.hide_render:
            st = install.follow(self.parts, self.body, frame=frame)
            err = max(v[1] for v in st.values())
            self.report["shoulder"] = max(self.report.get("shoulder", 0.0), err)
        assert abs(self.idx["fork"].rotation_axis_angle[0] - rad(rt["steer_deg"])) < 0.0003
        return rt.matrix_world.copy()

    def camera(self, name):
        d = D.cameras.new("镜片 · " + name)
        d.sensor_width = 36.0
        d.clip_start = 0.024
        d.clip_end = 1800.0
        cam = D.objects.new(name, d)
        self.extra.objects.link(cam)
        self.s.camera = self.cam = cam
        cam.rotation_mode = "QUATERNION"
        return cam

    def point(self, T, lens, focus, stop=8.0, ev=0.0, frame=None):
        cam = self.cam
        d = cam.data
        cam.location = T.translation
        rot = T.to_quaternion()
        if cam.rotation_quaternion.dot(rot) < 0.0:
            rot.negate()
        cam.rotation_quaternion = rot
        d.lens = lens
        d.dof.use_dof = True
        d.dof.focus_distance = focus
        d.dof.aperture_fstop = stop
        d.dof.aperture_blades = 9
        self.s.view_settings.exposure = self.ev + ev
        if frame:
            cam.keyframe_insert("location", frame=frame)
            cam.keyframe_insert("rotation_quaternion", frame=frame)
            d.keyframe_insert("dof.focus_distance", frame=frame)
        b.context.view_layer.update()
