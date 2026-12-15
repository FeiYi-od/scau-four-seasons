# SPDX-License-Identifier: GPL-3.0-only
"""Bake an editable shot using the original scene assets. Requires BAKE_ONLY66=1 and SAVE66=1.
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P film66.py --
        <output> <zone> <shot> <width> <samples> <weather> <azimuth> <EV> [length start end]
"""

import sys, time, os, json, hashlib, traceback
from pathlib import Path as P
import bpy as b, math, numpy as np
from mathutils import Vector as V

root = P(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(root))
from world66 import World
import camera66, action67
from math import degrees


def vector(v):
    return [round(float(a), 7) for a in v]


def linear(objects):
    seen = set()
    nkeys = 0
    for o in objects:
        if o is None or not o.animation_data or not o.animation_data.action:
            continue
        act = o.animation_data.action
        if act in seen:
            continue
        seen.add(act)
        for layer in act.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    for fc in bag.fcurves:
                        if len(fc.keyframe_points) < 7:
                            continue
                        for k in fc.keyframe_points:
                            k.interpolation = "LINEAR"
                            nkeys += 1
    return nkeys


def audit():
    missing = []
    for src in list(b.data.images) + list(b.data.fonts) + list(b.data.libraries):
        if (
            getattr(src, "type", "") in ("RENDER_RESULT", "COMPOSITING")
            or getattr(src, "source", "FILE") == "GENERATED"
        ):
            continue
        if (
            not src.users
            or not src.filepath
            or src.filepath.startswith("<builtin")
            or getattr(src, "packed_file", None)
        ):
            continue
        if not P(b.path.abspath(src.filepath)).is_file():
            missing.append((src.name, src.filepath))
    return missing


def log(*a):
    print(*a, flush=True)


def make():
    argv = sys.argv[sys.argv.index("--") + 1 :]
    target, key, shot, width, spp, weather, az, ev = argv[:8]
    n = int(argv[8]) if len(argv) > 8 else 72
    lo = int(argv[9]) if len(argv) > 9 else 1
    hi = int(argv[10]) if len(argv) > 10 else n
    assert 1 <= lo <= hi <= n <= 162
    out = (root / target).resolve()
    out.mkdir(parents=True, exist_ok=True)
    raw = out / "frames"
    raw.mkdir(exist_ok=True)
    report = out / "shot.json"
    width = int(width)
    spp = int(spp)
    os.environ["GATE66"] = "1"
    start = time.monotonic()
    if os.getenv("BAKE_ONLY66") != "1":
        raise RuntimeError("Geometry inspection only")
    w = World(key, spp < 23, weather, float(az), float(ev), gpu=False)
    s = w.s
    r = s.render
    if key in ("junction", "circle"):
        # The imported district and Cycles scene otherwise both retain a full per-frame BVH.
        r.use_persistent_data = False
        if hasattr(s.cycles, "use_spatial_splits"):
            s.cycles.use_spatial_splits = False
        if hasattr(s.cycles, "use_compact_bvh"):
            s.cycles.use_compact_bvh = True
        b.data.orphans_purge(do_recursive=True)
        import gc, ctypes

        gc.collect()
        try:
            ctypes.CDLL(None).malloc_trim(0)
        except AttributeError:
            pass
    s.frame_start = 1
    s.frame_end = n
    r.resolution_x = width
    r.resolution_y = round(width * 3.0 / 8) * 2
    s.cycles.samples = spp
    s.cycles.adaptive_min_samples = min(spp, 9 if spp < 23 else 19)
    if spp >= 23:
        s.cycles.adaptive_threshold = 0.014
    s.cycles.filter_width = float(os.environ.get("FILTER66", 1.43))
    s.cycles.use_animated_seed = os.getenv("RAND66", "0") == "1"
    s.cycles.seed = 652
    if os.getenv("SAMPLING66"):
        s.cycles.sampling_pattern = os.environ["SAMPLING66"]
    if os.getenv("FIXED66", "0") == "1":
        s.cycles.use_adaptive_sampling = False
    log(
        "INTEGRATOR",
        s.cycles.sampling_pattern,
        s.cycles.use_adaptive_sampling,
        s.cycles.use_animated_seed,
        s.cycles.filter_width,
        s.view_settings.look,
    )
    s.cycles.use_denoising = os.getenv("DENOISE66", "1") == "1"
    r.use_motion_blur = True
    r.motion_blur_shutter = float(os.environ.get("SHUTTER66", 0.36))
    r.image_settings.color_depth = "16"
    r.image_settings.compression = 19
    s.timeline_markers.clear()
    s.frame_set(1)
    a = camera66.prepare(w, shot) if os.getenv("R67_CONTROL") else action67.prepared(w, shot)
    cam = w.cam
    info = {
        "tag": target,
        "zone": key,
        "shot": shot,
        "frames": [lo, hi],
        "length": n,
        "fps": int(r.fps),
        "width": width,
        "spp": spp,
        "light": [weather, az, ev],
        "measurements": w.report,
        "poses": [],
    }

    def sample(f):
        data = {
            "frame": f,
            "eye": vector(cam.matrix_world.translation),
            "rotation": vector(cam.rotation_quaternion),
            "lens": round(cam.data.lens, 4),
            "focus": round(cam.data.dof.focus_distance, 4),
        }
        if w.bike and not w.bike.hide_render:
            data.update(
                location=vector(w.rt.location),
                angles=vector(w.rt.rotation_euler),
                distance=round(w.rt["distance_m"], 6),
                bar=round(w.rt["steer_deg"], 5),
            )
            data.update(
                stand=round(w.rt["stand"], 6),
                throttle=round(w.rt["throttle"], 4),
                brake=round(w.rt["brake"], 4),
            )
            if "speedbump" in w.report:
                data.update(w.report["speedbump"]["last_evaluation"])
        return data

    log("BAKE66", key, shot, n, round(time.monotonic() - start, 1))
    for f in range(1, n + 1):
        s.frame_set(f)
        a(f, True)
        assert w.cam == cam and s.camera == cam
        if w.bike:
            # The odometer does not reset on arrival. Validate wheel travel and body displacement.
            current = sample(f)
            if f == 1:
                assert current["stand"] > 0.98 or current["distance"] == 0.0
            else:
                previous = info["poses"][-1]
                if min(previous["stand"], current["stand"]) <= 0.98:
                    assert abs(previous["distance"] - current["distance"]) < 0.000002
                    assert (V(current["location"]) - V(previous["location"])).length < 0.0003
                    assert (
                        abs(current["bar"] - previous["bar"]) < 0.001 and current["throttle"] == 0.0
                    )
                    if shot == "park":
                        assert f >= 20
        info["poses"].append(sample(f))
        if f % 24 == 0:
            log("SOLVED", f, round(time.monotonic() - start, 2))
    info["keys"] = linear(
        list(s.objects)
        + [cam.data]
        + [o.data.shape_keys for o in s.objects if o.type == "MESH" and o.data.shape_keys]
    )
    samples = [1, n // 4 + 1, n // 2 + 1, n * 3 // 4 + 1, n]
    err = 0.0
    rot = 0.0
    for f in sorted(set(samples)):
        s.frame_set(f)
        after = sample(f)
        before = info["poses"][f - 1]
        err = max(err, (V(after["eye"]) - V(before["eye"])).length)
        rot = max(rot, 1.0 - abs(np.dot(after["rotation"], before["rotation"])))
        if "location" in after:
            err = max(err, (V(after["location"]) - V(before["location"])).length)
    info["playback_max_m"] = err
    info["playback_rotation_err"] = rot
    assert err < 0.002 and rot < 0.0001, (err, rot)
    s.frame_set(lo)
    s.timeline_markers.new("入镜", frame=lo)
    if shot.startswith("bump") or shot in ("brake", "contact"):
        s.timeline_markers.new("前轮 · 通过", frame=w.report["speedbump"]["front_peak"])
        s.timeline_markers.new("后轮 · 通过", frame=w.report["speedbump"]["rear_peak"])
    s.timeline_markers.new("切出", frame=hi)
    s.name = "R67 · 华农 · " + key + " · " + shot
    s["copyright_osm"] = (
        "© OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright"
    )
    s["notes"] = (
        "启林北至华山游泳场分镜。候选路线与创作情境，骑手、灯光、路面设施和车体比例含估算。"
    )
    info["external_missing"] = audit()
    if info["external_missing"]:
        log("MISSING", info["external_missing"][:5])
    log(
        "BAKED",
        n,
        round(time.monotonic() - start, 1),
        "playback_error",
        err,
        "n_missing",
        len(info["external_missing"]),
    )
    report.write_text(json.dumps(info, ensure_ascii=False))
    if os.getenv("SAVE66", "0") == "1":
        b.context.preferences.filepaths.save_version = 0
        r.filepath = "//shots/" + out.name + "/"
        b.data.orphans_purge(do_recursive=True)
        for lib in list(b.data.libraries):
            if not lib.users_id:
                b.data.libraries.remove(lib)
        b.ops.file.pack_all()
        b.context.view_layer.update()
        info["external_missing"] = audit()
        log("PACKED", len(b.data.libraries), info["external_missing"][:6])
        assert not info["external_missing"] and not len(b.data.libraries)
        p = out / (out.name + ".blend")
        b.ops.wm.save_as_mainfile(filepath=str(p), compress=True, relative_remap=True)
        log("STUDIO", p, p.stat().st_size)
        report.write_text(json.dumps(info, ensure_ascii=False))
    if os.getenv("BAKE_ONLY66", "0") == "1":
        return
    s.frame_start = lo
    s.frame_end = hi
    r.filepath = str(raw / "p_")
    r.use_file_extension = True
    r.image_settings.file_format = "PNG"
    r.use_overwrite = False
    r.use_placeholder = False
    if os.getenv("PROBES66"):
        for f in [int(q) for q in os.environ["PROBES66"].split(",")]:
            s.frame_set(f)
            r.filepath = str(raw / ("p_%04d.png" % f))
            b.ops.render.render(write_still=True)
    else:
        b.ops.render.render(animation=True)
    sec = time.monotonic() - start
    log("PASS", target, round(sec, 3))
    info["total_seconds"] = round(sec, 3)
    report.write_text(json.dumps(info, ensure_ascii=False))


make()
