# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path as P
import bpy as b, numpy as np, sys, json, hashlib
from mathutils import Vector as V

D = P(__file__).resolve().parent
s = b.context.scene
name = sys.argv[-1]
cams = {c.name[0]: c for c in s.objects if c.type == "CAMERA"}


def p(n):
    return next(o for o in s.objects if o.name.startswith(n))


def clip(c, coords):
    q = c.matrix_world.inverted_safe() @ V(coords)
    f = c.data.lens * 960 / c.data.sensor_width
    return [round(float(480 - f * q.x / q.z), 2), round(float(360 + f * q.y / q.z), 2)]


def cast(a, d, far):
    h = s.ray_cast(b.context.evaluated_depsgraph_get(), V(a), V(d).normalized(), distance=far)
    return (h[4].name, round((h[1] - a).length, 4)) if h[0] else ("", None)


def links():
    assert not b.data.libraries
    miss = [
        o.name
        for o in [*b.data.images, *b.data.fonts]
        if o.users
        and o.filepath
        and not o.filepath.startswith("<builtin")
        and getattr(o, "type", None) not in ("RENDER_RESULT", "COMPOSITING")
        and getattr(o, "source", "FILE") != "GENERATED"
        and not getattr(o, "packed_file", None)
    ]
    assert not miss, miss
    assert all(
        o.data.body == "华南农业大学"
        for o in s.objects
        if o.type == "FONT" and o.name.startswith("小蓝 · 校名")
    )


links()
dest = D / (name + "_views.json")
j = json.loads((P(b.data.filepath).parent / "shot.json").read_text())
if name.startswith("qa_"):
    a, z = j["frames"]
    r = []
    for i in range(1, j["length"] + 1):
        s.frame_set(i)
        pt = s.camera.matrix_world.translation
        r.append((pt - V(j["poses"][i - 1]["eye"])).length)
    assert max(r) < 0.001
    dest.write_text(
        json.dumps(
            dict(
                frames=len(r),
                rotation_error=j["playback_rotation_err"],
                max_view_error_m=max(r),
                files_missing=0,
            ),
            indent=1,
        )
    )
    print("CHECK", name, len(r), max(r))
else:
    assert len(cams) == 6 and s.camera == cams["F"]
    q = j["measurements"]["speedbump"]
    O = V(q["center"])
    X = V((-0.99981437, 0.01926729, 0))
    Y = V((X.y, -X.x, 0))
    road = p("校园车行道")
    ramp = p("教二西侧 · 连续隆起")

    def spot(u, v):
        pt = O + X * u + Y * v
        for obj in [ramp, road]:
            m = obj.matrix_world
            inv = m.inverted()
            hit, g, *_ = obj.ray_cast(
                inv @ (pt + V((0, 0, 5))), inv.to_3x3() @ V((0, 0, -1)), distance=7.0
            )
            if hit:
                return m @ g
        return pt

    near = spot(-0.90, 2.26)
    far = spot(0.90, 2.26)
    kerb = spot(-0.90, 3.545)
    clock = p("R66 · 车载时钟")
    body = p("小蓝 · 随倾 · 车身").parent
    wheels = {
        k: p(v) for k, v in [("front", "小蓝 / fw / 前轮轮胎"), ("rear", "小蓝 / rw / 后轮轮胎")]
    }
    rows = []
    for i in range(1, 83):
        s.frame_set(i)
        F = cams["F"]
        A = cams["A"]
        E = cams["E"]
        a = F.matrix_world.translation
        d = F.matrix_world.to_3x3() @ V((0, 0, -1))
        mark = clock.matrix_world @ (sum((V(v) for v in clock.bound_box), V()) / 8)
        floor = cast(E.matrix_world.translation, V((0, 0, -1)), 4.0)
        fields = {
            "frame": i,
            "A_clock": clip(A, mark),
            "F_clock": clip(F, mark),
            "F_vp": clip(F, a + X * 3000),
            "F_near": clip(F, near),
            "F_far": clip(F, far),
            "F_edge": clip(F, kerb),
            "distance": round(-(a - O).dot(X) - 0.9, 3),
            "offset": round((a - O).dot(Y), 4),
            "E_clearance": floor,
            "F_front": cast(a, d, 0.38),
            "shirt_back": cast(a, -d, 0.25),
        }
        for label, o in wheels.items():
            ob = o.evaluated_get(b.context.evaluated_depsgraph_get())
            n = len(ob.data.vertices)
            vv = np.empty(n * 3, "f")
            ob.data.vertices.foreach_get("co", vv)
            M = np.array(E.matrix_world.inverted() @ ob.matrix_world)
            l = vv.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
            uv = l[:, :2] / (-l[:, 2:3]) * np.array(
                [1.0, -1.0]
            ) * 960 * E.data.lens / 36.0 + np.array([480.0, 360.0])
            fields[label] = np.r_[uv.min(axis=0), uv.max(axis=0)].round(3).tolist()
            assert uv.min() > 0 and uv[:, 0].max() < 960 and uv[:, 1].max() < 720
        if i in (1, 11, 22, 38, 50, 68, 81):
            print(
                "VIEW",
                i,
                fields["F_vp"],
                fields["F_clock"],
                fields["A_clock"],
                fields["F_near"],
                fields["F_far"],
                fields["distance"],
                fields["offset"],
                floor,
            )
        rows.append(fields)
    data = dict(
        cameras=[o.name for o in cams.values()],
        packed=True,
        min_clearing_E_m=min(v["E_clearance"][1] for v in rows),
        front_F_hits={i["frame"]: i["F_front"] for i in rows if i["F_front"][0]},
        back_F_hits=sorted(set(i["shirt_back"][0] for i in rows)),
        frames=rows,
    )
    print(
        "CHECK",
        name,
        len(rows),
        data["min_clearing_E_m"],
        len(data["front_F_hits"]),
        data["back_F_hits"],
    )
    dest.write_text(json.dumps(data, ensure_ascii=False, indent=1))
