# SPDX-License-Identifier: GPL-3.0-only
"""Offline evaluation of the supplied animation, independent of the generation solver."""

import sys, json, time, ctypes as C

sys.dont_write_bytecode = True
from pathlib import Path
from math import degrees, atan2, asin, cos, sin
import numpy as np
import bpy as b
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
lib = C.CDLL(str(HERE / "contact68.dylib"))
Ptr = C.c_void_p


def bind(name, ret, *args):
    fn = getattr(lib, name)
    fn.argtypes = list(args)
    fn.restype = ret


bind("mesh68", Ptr, Ptr, Ptr, C.c_int)
bind("drop68", None, Ptr)
bind("vertical68", None, Ptr, Ptr, Ptr, C.c_int, Ptr)
bind("distance68", C.c_double, Ptr, Ptr, Ptr, C.c_int, C.c_double)
bind("z68", C.c_double, Ptr, C.c_double, C.c_double)


def arr(v, t=float):
    return np.asarray(v, dtype=t, order="C")


def vertices(ob, space=None):
    v = np.empty((len(ob.data.vertices), 3), dtype="f")
    ob.data.vertices.foreach_get("co", v.ravel())
    t = arr(ob.matrix_world)
    if space is not None:
        t = space @ t
    return arr(v @ t[:3, :3].T + t[:3, 3])


def faces(ob):
    f = np.empty((len(ob.data.loop_triangles), 3), dtype=np.int32)
    ob.data.loop_triangles.foreach_get("vertices", f.ravel())
    return f


class Surface:
    def __init__(self, v, f):
        assert (
            v.dtype == np.float64
            and f.dtype == np.int32
            and len(f)
            and v.flags.c_contiguous
            and f.flags.c_contiguous
        )
        self.p = lib.mesh68(v.ctypes.data, f.ctypes.data, len(f))

    def query(self, v, f):
        assert v.flags.c_contiguous and f.flags.c_contiguous
        r = np.empty(6)
        lib.vertical68(self.p, v.ctypes.data, f.ctypes.data, len(f), r.ctypes.data)
        return r

    def near(self, v, f, bound):
        return lib.distance68(self.p, v.ctypes.data, f.ctypes.data, len(f), bound)

    def z(self, p):
        return lib.z68(self.p, p[0], p[1])

    def close(self):
        lib.drop68(self.p)


def scene(src):
    source = Path(src).resolve()
    if source.is_dir():
        source = source / (source.name + ".blend")
    assert source.is_file() and source.suffix == ".blend"
    b.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
    s = b.context.scene
    s.frame_set(1)
    assert s.frame_start == 1 and s.frame_end >= 82 and s.render.fps == 24
    return s, source


def obj(prefix):
    matches = [o for o in b.context.scene.objects if o.name.startswith(prefix)]
    if len(matches) != 1:
        raise ValueError((prefix, [o.name for o in matches]))
    return matches[0]


def world(o, p=(0, 0, 0)):
    t = arr(o.matrix_world)
    return t[:3, :3] @ arr(p) + t[:3, 3]


def write(name, value):
    def native(x):
        if isinstance(x, np.ndarray):
            return x.tolist()
        if isinstance(x, np.generic):
            return x.item()
        raise TypeError(x)

    (HERE / name).write_text(json.dumps(value, ensure_ascii=False, indent=1, default=native))


def keyed(o):
    act = o.animation_data.action
    fc = next(
        fc
        for layer in act.layers
        for strip in layer.strips
        for bag in strip.channelbags
        for fc in bag.fcurves
        if fc.data_path == "location" and fc.array_index == 2
    )
    return {round(q.co.x, 6) for q in fc.keyframe_points}


def mm(x):
    return round(float(x) * 1000.0, 5)


def pos(x):
    return [round(float(a), 8) for a in x]


def ranges(xs):
    return [float(min(xs)), float(max(xs))]


class Wheels:
    def __init__(self, rt):
        dg = b.context.evaluated_depsgraph_get()
        self.rt = rt
        self.source = [obj("校园车行道"), obj("教二西侧 · 连续隆起")]
        self.terrain = []
        for o in self.source:
            assert not o.animation_data and not o.modifiers
            ob = o.evaluated_get(dg)
            self.terrain.append(Surface(vertices(ob), faces(ob)))
        self.samples = []
        for char, code in [("前", "fw"), ("后", "rw")]:
            tire = obj("小蓝 / " + code + " / " + char + "轮轮胎")
            assert "轮心" in tire.parent.name
            ob = tire.evaluated_get(dg)
            self.samples.append((tire, faces(ob)))

    def evaluate(self, dg):
        road, ramp = self.terrain
        results = []
        for tire, f in self.samples:
            ob = tire.evaluated_get(dg)
            v = vertices(ob)
            a = road.query(v, f)
            c = ramp.query(v, f)
            q = a if a[0] <= c[0] else c
            assert q[0] < 100.0, q
            point = q[1:4]
            z0 = road.z(point)
            z1 = ramp.z(point)
            assert z0 > -100
            assert abs(point[2] - max(z0, z1) - q[0]) < 0.00001, (q, z0, z1)
            # If the footprints cross with negative clearance, the skin intersects
            # the roadway. Otherwise measure the closest 3D triangle features too.
            dist = 0.0
            if q[0] > 0:
                dist = min(q[0], road.near(v, f, q[0] + 1e-9))
                dist = min(dist, ramp.near(v, f, dist + 1e-9))
            hub = world(tire.parent)
            results.append(
                dict(
                    gap_mm=mm(q[0]),
                    closest_mm=mm(dist),
                    road_mm=mm(a[0]),
                    ramp_mm=mm(c[0]) if c[0] < 1.0e5 else None,
                    support="road" if a[0] <= c[0] else "ramp",
                    feature=["", "tyre_vertex", "road_vertex", "edge"][int(q[4])],
                    raised_mm=mm(max(z0, z1) - z0),
                    contact=pos(point),
                    hub=pos(hub),
                    hub_clearance_mm=mm(hub[2] - road.z(hub) - 0.19),
                    spin_rad=round(tire.parent.rotation_euler.y, 7),
                )
            )
        return results


def describe(rows):
    def subset(tag, items):
        low = min(items, key=lambda r: r[tag]["gap_mm"])
        high = max(items, key=lambda r: r[tag]["gap_mm"])
        return dict(
            gap_mm=[low[tag]["gap_mm"], high[tag]["gap_mm"]],
            at_frames=[low["frame"], high["frame"]],
            closest_mm=ranges([r[tag]["closest_mm"] for r in items]),
            count=len(items),
            below_minus_0p25mm=sum(r[tag]["gap_mm"] < -0.25 for r in items),
            above_0p25mm=sum(r[tag]["gap_mm"] > 0.25 for r in items),
        )

    out = {}
    for tag in ("front", "rear"):
        y = np.array([r[tag]["raised_mm"] for r in rows])
        t = np.array([r["frame"] for r in rows])
        timings = {}
        for threshold in (1.0, 5.0, 10.0, 30.0, 50.0, 55.0):
            x = np.flatnonzero(y > threshold)
            if not len(x):
                continue
            i, j = x[0], x[-1]
            rising = np.interp(threshold, y[i - 1 : i + 1], t[i - 1 : i + 1])
            falling = np.interp(threshold, y[j : j + 2][::-1], t[j : j + 2][::-1])
            timings[str(int(threshold))] = [round(rising, 4), round(falling, 4)]
        top = np.argmax(y)
        out[tag] = dict(
            all=subset(tag, rows),
            whole=subset(tag, [r for r in rows if int(r["frame"]) == r["frame"]]),
            between_keys=subset(tag, [r for r in rows if not r["keyed"]]),
            over_rise=subset(tag, [r for r in rows if r[tag]["raised_mm"] > 1.0]),
            threshold_frames=timings,
            top_frame=t[top],
            top_mm=y[top],
            top_contact=rows[top][tag]["contact"],
            max_support_step_mm=max(abs(np.diff(y))),
            phase_time_5_to_55_s=round((timings["55"][0] - timings["5"][0]) / 24.0, 5)
            if "55" in timings
            else None,
        )
    out["lag_s"] = {
        k: round((out["rear"]["threshold_frames"][k][0] - v[0]) / 24.0, 5)
        for k, v in out["front"]["threshold_frames"].items()
        if k in out["rear"]["threshold_frames"]
    }
    out["peak_lag_s"] = round((out["rear"]["top_frame"] - out["front"]["top_frame"]) / 24.0, 5)
    return out


def run(path, steps=8, postfix=""):
    t0 = time.monotonic()
    s, source = scene(path)
    rt = obj("R60 · 小蓝")
    w = Wheels(rt)
    fk = keyed(rt)
    rows = []
    tag = source.stem + postfix
    for i in range(81 * steps + 1):
        frame = 1.0 + i / steps
        s.frame_set(int(frame), subframe=frame % 1.0)
        dg = b.context.evaluated_depsgraph_get()
        a, z = w.evaluate(dg)
        pitch = degrees(asin(arr(rt.matrix_world)[2, 0]))
        rows.append(
            dict(
                frame=frame,
                keyed=frame in fk,
                pitch_deg=round(pitch, 6),
                front=a,
                rear=z,
                distance_m=round(rt["distance_m"], 8),
                front_extra_m=round(rt["front_extra_m"], 8),
            )
        )
        if i % (10 * steps) == 0:
            print(
                "wheel",
                tag,
                frame,
                a["gap_mm"],
                z["gap_mm"],
                round(time.monotonic() - t0, 1),
                flush=True,
            )
    out = dict(
        file=str(source),
        version=b.app.version_string,
        steps=steps,
        samples=len(rows),
        keys=len(fk),
        fraction_keys=ranges([f for f in fk if int(f) != f]) if len(fk) > 82 else None,
        pitch_deg=ranges([r["pitch_deg"] for r in rows]),
        wheel_mesh=[[o.name, len(o.data.vertices), len(f)] for o, f in w.samples],
        **describe(rows),
    )
    write(tag + ".json", out)
    write(tag + "_wheels.json", rows)
    for k in ("front", "rear"):
        print(k, out[k], flush=True)
    print("done", out["lag_s"], out["peak_lag_s"], round(time.monotonic() - t0, 2), flush=True)
    return out


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :]
    run(args[0], int(args[1]) if len(args) > 1 else 8, args[2] if len(args) > 2 else "")
