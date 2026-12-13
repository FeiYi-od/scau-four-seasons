# SPDX-License-Identifier: GPL-3.0-only
"""R28c spring J04–J10, native 1920×1080, 24 fps, Cycles on Apple Metal.

blender -b --factory-startup -t 12 build/Wushan_28c.blend --python-exit-code 1 \
  -P colab31/sharp/metal.py -- --first 4 --last 4 --spp 12 --out /absolute/path --limit 2
To resume, run again with identical settings and omit --limit.
"""
import argparse
from contextlib import contextmanager
import fcntl
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import struct
import sys
import time
import zlib

MODEL = "build/Wushan_28c.blend"
SHA = "b4b6ed9ba11f9ad82fa305e219758c93d5171fe6fe273dfd7649eb1b32e87a52"

# Local start and count from journey24/scoreboard.py.
TIMING = {4:(32,168), 5:(83,120), 6:(52,144), 7:(70,84), 8:(28,120), 9:(80,120), 10:(37,180)}
# journey24/poses.json and retake28/work/log/checks_Wushan_28c.json:
# focal length (mm), exposure (EV), focus distance at first/last frame (m).
OPTICS = {
    4: (34.0, 1.51, 170.71379, 148.95306),
    5: (29.0, 1.53, 78.29022, 75.30784),
    6: (23.7, 0.87, 27.24682, 24.19053),
    7: (68.0, 1.16, 14.49845, 14.25755),
    8: (46.0, 1.05, 349.68042, 336.43085),
    9: (34.0, 1.52, 5.91475, 4.40721),
    10:(46.0, 1.10, 947.27423, 913.80078),
}
AIRBORNE = {4, 8, 10}


def log(*args):
    print(*args, flush=True)


def check(value, message):
    if not value:
        raise ValueError(str(message))


def arguments(argv):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--first", type=int, default=4)
    p.add_argument("--last", type=int, default=10)
    p.add_argument("--width", type=int, choices=(1920,), default=1920)
    p.add_argument("--spp", type=int, default=12)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--limit", type=int, default=0, help="Maximum new frames, 0 = all")
    a = p.parse_args(argv)
    if not 4 <= a.first <= a.last <= 10:
        p.error("Expected 4 <= first <= last <= 10")
    if not (1 <= a.spp <= 4096 and a.limit >= 0):
        p.error("Expected 1..4096 samples and limit >= 0")
    a.out = a.out.expanduser().resolve()
    return a


def verify_source():
    p = Path(bpy.data.filepath)
    check(p.stat().st_size == 2370677116, "Wrong size for R28c")
    with p.open("rb") as f:
        check(hashlib.file_digest(f, "sha256").hexdigest() == SHA, "Wrong R28c digest")
    check(not bpy.data.libraries, "Unexpected external libraries")
    for item in (*bpy.data.fonts, *(i for i in bpy.data.images if i.source in {"FILE","SEQUENCE","MOVIE"})):
        check(item.filepath in ("", "<builtin>") or item.packed_file, f"Missing packed asset: {item.name}")
    log("SOURCE", bpy.app.version_string, SHA)


def select_gpu():
    import _cycles
    pref = bpy.context.preferences.addons["cycles"].preferences
    pref.compute_device_type = "METAL"
    devices = [d for d in pref.get_device_list("METAL") if d[1] == "METAL"]
    ids = {d[2] for d in devices}
    for dev in pref.devices:
        dev.use = dev.type == "METAL" and dev.id in ids
    if not ids or not pref.has_active_device() or not _cycles.set_device_override("METAL"):
        raise RuntimeError("No active Cycles Metal device. CPU rendering disabled.")
    name = "METAL " + ", ".join(d[0] for d in devices)
    log("GPU", name)
    return name


def camera(i):
    season = "春"
    sc = bpy.data.scenes[season + " · 五山"]
    cam, = [o for o in sc.objects if o.type == "CAMERA" and o.name.startswith(f"J{i:02d} · ")]
    local, count = TIMING[i]
    first = 433 + sum(n for j, (_, n) in TIMING.items() if j < i)
    check((cam["拍摄季节"], cam["素材首帧"], cam["素材末帧"], cam["全片首帧"], cam["全片末帧"])
          == (season, local, local+count-1, first, first+count-1), f"Camera timing mismatch: J{i}")
    check(cam.animation_data and cam.animation_data.action, f"Unanimated camera: J{i}")
    return sc, cam


def cull(sc, margin, hidden):
    # retake26/sector26.py. One union of three frusta for the entire shot.
    from mathutils import Vector
    planes = []
    cam = sc.camera
    for frame in (sc.frame_start, (sc.frame_start+sc.frame_end)//2, sc.frame_end):
        sc.frame_set(frame)
        bpy.context.view_layer.update()
        matrix = cam.matrix_world
        rays = [matrix.to_3x3() @ v for v in cam.data.view_frame(scene=sc)]
        center = sum(rays, Vector())
        normals = [u.cross(v).normalized() for u, v in zip(rays, rays[1:]+rays[:1])]
        planes.append((matrix.translation.copy(), [n if n.dot(center) >= 0 else -n for n in normals]))
    for ob in list(sc.objects):
        if ob.hide_render:
            continue
        if ob.type == "EMPTY" and ob.instance_type == "COLLECTION":
            center, radius = ob.matrix_world.translation, 45
        elif ob.type == "MESH" and len(ob.data.polygons):
            if (ob.name.startswith(("母株","天河 · 空气","湖盆散射","湖上风","五山地貌"))
                    or any(m.type == "NODES" for m in ob.modifiers)):
                continue
            a, b = Vector(ob.bound_box[0]), Vector(ob.bound_box[6])
            if a == b:
                continue
            center = ob.matrix_world @ ((a+b)*.5)
            radius = (ob.matrix_world.to_3x3() @ (a-b)).length*.5
            if ob.animation_data or ob.parent and ob.parent.animation_data:
                radius += 230
        else:
            continue
        if not any(all((center-origin).dot(n) > -margin-radius for n in normals) for origin, normals in planes):
            hidden.append(ob)
            ob.hide_render = True


@contextmanager
def setup(i, args):
    # Match takes.set_take and dawn.engine, with reversible changes for shared data.
    sc, cam = camera(i)
    window = bpy.context.window
    if window and window.scene != sc:
        window.scene = sc
    sc.camera = cam
    sc.frame_start, sc.frame_end = cam["素材首帧"], cam["素材末帧"]
    sc.frame_set(sc.frame_start)
    sc.view_settings.exposure = cam["曝光 EV"]
    sky = sc.world.node_tree
    sky.nodes["Mapping"].inputs[2].default_value.z = cam["天光角度"]
    r, c = sc.render, sc.cycles
    r.engine = "CYCLES"
    r.resolution_x, r.resolution_y, r.resolution_percentage = args.width, args.width*9//16, 100
    r.fps, r.fps_base, sc.frame_step = 24, 1, 1
    r.use_border = r.film_transparent = r.use_stamp = False
    r.use_motion_blur, r.motion_blur_shutter = True, .25
    r.image_settings.file_format = "PNG"
    r.image_settings.color_depth, r.image_settings.color_mode, r.image_settings.compression = "8", "RGB", 5
    c.device, c.samples, c.use_animated_seed, c.seed = "GPU", args.spp, False, 7307
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces = 5, 2, 3
    c.transmission_bounces, c.transparent_max_bounces, c.volume_bounces = 3, 8, 1
    c.use_denoising, c.denoiser = True, "OPENIMAGEDENOISE"
    pref = bpy.context.preferences.addons["cycles"].preferences
    c.denoising_use_gpu = pref.has_oidn_gpu_devices()
    c.denoising_quality, c.denoising_prefilter = "HIGH", "ACCURATE"
    c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    c.pixel_filter_type, c.filter_width = "BLACKMAN_HARRIS", 1.15
    c.use_adaptive_sampling = True
    c.adaptive_threshold, c.adaptive_min_samples = .035, min(8, args.spp)
    # Keep keyed focus and camera tracking. Close up the aperture for the lettering
    # and the foreground library columns. Aerial views need no synthetic defocus.
    lens, ev, near_start, near_end = OPTICS[i]
    dof = cam.data.dof
    check(abs(cam.data.lens-lens) < .02 and abs(sc.view_settings.exposure-ev) < .001,
          f"Lens/exposure mismatch J{i:02d}: {cam.data.lens}, {sc.view_settings.exposure}")
    check(abs(dof.focus_distance-near_start) < .02, f"Start focus mismatch J{i:02d}")
    original = dof.use_dof, dof.aperture_fstop
    hidden = []
    try:
        if i in AIRBORNE:
            dof.use_dof = False
        elif dof.use_dof:
            dof.aperture_fstop = max(dof.aperture_fstop, 11.0 if i in (7, 9) else 8.0)
        for ob in sc.objects:
            if ob.name.startswith("湖上风 · "):
                for mod in ob.modifiers:
                    if mod.type == "NODES":
                        mod.show_render = cam["启用水域"] in ob.name
            # Keep wind/foliage animation on every frame. Avoid storing extra
            # geometry samples for sub-frame deformation at 1/96 s exposure.
            if ob.type == "MESH" and hasattr(ob.cycles, "use_deform_motion"):
                ob.cycles.use_deform_motion = False
        cull(sc, 160 if i in AIRBORNE else 110, hidden)
        check(abs(dof.focus_distance-near_end) < .02, f"End focus mismatch J{i:02d}")
        r.use_persistent_data = True
        log("TAKING", i, sc.name, cam.name, sc.frame_start, sc.frame_end, args.width, args.spp,
            "lens_mm", round(cam.data.lens, 2), "EV", round(sc.view_settings.exposure, 3),
            "focus_m", near_start, near_end, "fstop", dof.aperture_fstop if dof.use_dof else "off",
            "OIDN_GPU", c.denoising_use_gpu, "hidden", len(hidden))
        yield sc, cam
    finally:
        r.use_persistent_data = False
        dof.use_dof, dof.aperture_fstop = original
        for ob in hidden:
            ob.hide_render = False


def png_hash(path, width):
    """Verify PNG chunks and actual inflated RGB8 scanlines with Blender's stdlib."""
    data = path.read_bytes()
    height = width*9//16
    prefix = b"\x89PNG\r\n\x1a\n" + struct.pack(">I4sIIBBBBB", 13,b"IHDR",width,height,8,2,0,0,0)
    check(data.startswith(prefix) and data.endswith(bytes.fromhex("0000000049454e44ae426082")), path)
    pos, buf = 8, bytearray()
    while pos < len(data):
        n, tag = struct.unpack_from(">I4s", data, pos)
        end = pos+8+n
        check(end+4 <= len(data) and zlib.crc32(data[pos+4:end]) == int.from_bytes(data[end:end+4],"big"), path)
        if tag == b"IDAT":
            buf.extend(data[pos+8:end])
        if tag == b"IEND":
            check(end+4 == len(data), path)
        pos = end+4
    stride = width*3+1
    decoder = zlib.decompressobj()
    raw = decoder.decompress(buf, stride*height+1)
    check(decoder.eof and not decoder.unused_data and len(raw) == stride*height and max(raw[::stride]) <= 4, path)
    check(len(data) > width*height//70, f"Suspiciously small image: {path}")
    return hashlib.sha256(data).hexdigest()


def write_json(path, payload):
    temp = path.with_name("." + path.name + ".tmp")
    with temp.open("w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, allow_nan=False, indent=1)
        f.flush()
        os.fsync(f.fileno())
    os.replace(temp, path)


def load(folder, meta):
    done, progress = folder/"manifest.json", folder/"progress.json"
    state = done if done.exists() else progress
    names = {f"{k:04d}.png" for k in range(1, meta["count"]+1)}
    saved = {}
    if state.exists():
        doc = json.loads(state.read_text(encoding="utf-8"))
        check(all(doc[k] == v for k, v in meta.items()), f"Different shot/settings in {folder}. Use a different --out.")
        for row in doc["frames"]:
            name = row["file"]
            check(name in names and name not in saved and math.isfinite(row["seconds"]) and row["seconds"] >= 0, state)
            path = folder/name
            if not path.exists() and state == progress:
                continue  # interrupted between recording a validated PNG and publishing it
            check(png_hash(path, meta["width"]) == row["sha256"], f"Changed PNG: {path}")
            saved[name] = dict(row, gpu=row.get("gpu") or doc["gpu"])
    check({f.name for f in folder.glob("*.png")} == set(saved), f"Untracked PNGs in {folder}")
    if state == done:
        check(set(saved) == names, f"Incomplete published shot: {folder}")
    return saved, done.exists()


def expose(scene, cam, frame, tmp):
    scene.frame_set(frame)
    check(scene.camera == cam and scene.frame_current == frame, "Camera/frame changed")
    check(abs(scene.world.node_tree.nodes["Mapping"].inputs[2].default_value.z - cam["天光角度"]) < .00015,
          "Camera lighting changed")
    check(abs(scene.view_settings.exposure - cam["曝光 EV"]) < .001, "Exposure changed")
    scene.render.filepath = str(tmp)
    tmp.unlink(missing_ok=True)
    result = bpy.ops.render.render(write_still=True, scene=scene.name)
    if "FINISHED" not in result or not tmp.is_file():
        raise RuntimeError(f"Render failed: {result}")


def render(args):
    verify_source()
    gpu = select_gpu()
    made = 0
    for i in range(args.first, args.last+1):
        local, count = TIMING[i]
        folder = args.out/f"{i:02d}"
        folder.mkdir(exist_ok=True)
        meta = dict(id=i, count=count, local=local, model=MODEL, sha256=SHA, width=args.width,
                    spp=args.spp, step=1)
        rows, done = load(folder, meta)
        if done:
            log("SKIP", i, count)
            continue
        log("RESUME", i, len(rows), count)
        tmp = args.out/f".J{i:02d}.part.png"
        seen = {r["sha256"] for r in rows.values()}
        with setup(i, args) as (scene, cam):
            for k in range(1, count+1):
                name = f"{k:04d}.png"
                if name in rows:
                    continue
                if args.limit and made >= args.limit:
                    log("LIMIT", made)
                    return
                if shutil.disk_usage(folder).free < 8*1024**3:
                    raise OSError("Less than 8 GiB free, stopping before the next frame")
                t = time.monotonic()
                log("FRAME", i, k, count, local+k-1)
                expose(scene, cam, local+k-1, tmp)
                sha = png_hash(tmp, args.width)
                check(sha not in seen, f"Duplicate render J{i}/{name}")
                seen.add(sha)
                seconds = round(time.monotonic()-t, 3)
                rows[name] = dict(file=name, sha256=sha, seconds=seconds, gpu=gpu)
                write_json(folder/"progress.json", dict(**meta, gpu=gpu, frames=list(rows.values())))
                os.replace(tmp, folder/name)
                made += 1
                log("FINISHED", i, k, seconds)
        frames = [rows[k] for k in sorted(rows)]
        devices = " / ".join(dict.fromkeys(row.pop("gpu") for row in frames))
        check(len(frames) == len(seen) == count, f"Incomplete J{i}")
        write_json(folder/"manifest.json", dict(**meta, gpu=devices, frames=frames))
        log("WRAP", i, count)
        if args.limit and made >= args.limit:
            log("LIMIT", made)
            return
    log("DONE", args.first, args.last, "new_frames", made)


if __name__ == "__main__":
    import bpy
    args = arguments(sys.argv[sys.argv.index("--")+1:])
    args.out.mkdir(parents=True, exist_ok=True)
    with (args.out/".render.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        render(args)
