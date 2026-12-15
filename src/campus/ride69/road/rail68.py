# SPDX-License-Identifier: GPL-3.0-only
"""Reference camera. Keyed on the grade; no parent motion in pitch or roll.
Use on a copy of the R68 scene. The whole contact patch stays in view."""

import bpy as b, sys, json, math
from pathlib import Path
from mathutils import Matrix as M, Vector as V

D = Path(__file__).resolve().parent
sys.path.insert(0, str(D))
sys.dont_write_bytecode = True
import profile67 as k


def rail(row, body, dy=-1.598, z=0.231, look=0.405, x=0.010, theta=0.0):
    # source origin in Wushan local coords. Grade retained, wheel lift explicitly removed.
    q = V(row["location"])
    q.z -= body
    c = M.Translation(q) @ M.Rotation(theta, 4, "Z")
    eye = c @ V((x, dy, z))
    at = c @ V((x, 0.0, look))
    return M.Translation(eye) @ (at - eye).to_track_quat("-Z", "Y").to_matrix().to_4x4(), (
        eye - at
    ).length


def linear(obj):
    for layer in obj.animation_data.action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for fc in bag.fcurves:
                    for kp in fc.keyframe_points:
                        kp.interpolation = "LINEAR"


def attach(s, doc, **kw):
    fs = doc["poses"]
    assert len(fs) == 82 and fs[0]["frame"] == 1 and 22.0 < fs[37]["front_mm"] < 35.0
    name = "E · 双轮同框 · 沿路面平移"
    D = b.data
    assert name not in D.objects
    data = D.cameras.new(name + " 28 mm")
    cam = D.objects.new(name, data)
    col = D.collections.new("R69 · 双轮与胸前视角")
    s.collection.children.link(col)
    col.objects.link(cam)
    data.lens = 28.0
    data.sensor_width = 36.0
    data.sensor_fit = "HORIZONTAL"
    data.clip_start = 0.022
    data.clip_end = 1800.0
    data.dof.use_dof = True
    data.dof.aperture_fstop = 8.0
    data.dof.aperture_blades = 9
    data.display_size = 0.156
    data.passepartout_alpha = 0.95
    cam.rotation_mode = "QUATERNION"
    cam["取景"] = "过带全长，双轮同框。34–70 帧，24 帧每秒。"
    cam["镜头运动"] = "贴近路旁，跟随路床的纵坡。排除前后轮传给车身的起伏。"
    seq = k.bake(162)
    for row, st in zip(fs, seq):
        T, focus = rail(row, st["body"], **kw)
        f = row["frame"]
        cam.location = T.translation
        q = T.to_quaternion()
        if cam.rotation_quaternion.dot(q) < 0:
            q.negate()
        cam.rotation_quaternion = q
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_quaternion", frame=f)
    data.dof.focus_distance = focus
    linear(cam)
    return cam


def prepare():
    s = b.context.scene
    doc = json.loads((D / "shot.json").read_text())
    # stable survey bearing near the centre of the crossing.
    c = attach(s, doc, theta=sum(t["angles"][2] for t in doc["poses"][33:70]) / 37)
    return s, c


if __name__ == "__main__":
    s, c = prepare()
    s.camera = c
    s.frame_set(38)
    p = D / "pair.blend"
    assert not p.exists()
    b.data.libraries.write(str(p), set(c.users_collection), fake_user=True, compress=True)
    print("camera library", p.name, p.stat().st_size, flush=True)
