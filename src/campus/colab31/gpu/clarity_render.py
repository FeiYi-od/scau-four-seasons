# SPDX-License-Identifier: GPL-3.0-only
"""Blender 5.2.2, Linux. Render the R28c J11-J42 camera negatives on NVIDIA only.

blender -b Wushan_28c.blend -t 6 --python-exit-code 1 -P gpu/clarity_render.py -- \
    --first 11 --last 42 --width 1920 --spp 4 --out /content/frames --limit 2
Repeat without --limit to finish. Keep progress.json alongside any partial take.
No paths, scripts or font files from the authoring machine are needed.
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
# journey24/scoreboard.py: first scene frame, duration in frames. J42 uses spring.
TIMING = dict(enumerate((
    (41,132), (21,96), (18,180), (45,96), (45,96), (28,168), (62,120), (36,132),
    (14,120), (27,108), (41,120), (31,156), (49,96), (6,132), (10,120), (30,108),
    (34,108), (32,132), (27,96), (7,156), (13,120), (27,144), (6,144), (30,120),
    (41,132), (42,72), (54,120), (8,120), (29,120), (31,192), (24,168), (28,180),
), 11))
AIRBORNE = {11,15,16,19,20,24,25,26,27,30,31,33,34,37,38,42}
WIDE = {11,13,16,30,34,40,41,42}


def log(*args):
    print(*args, flush=True)


def check(value, message):
    if not value:
        raise ValueError(str(message))


def arguments(argv):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--first", type=int, default=11)
    p.add_argument("--last", type=int, default=42)
    p.add_argument("--width", type=int, default=1920)
    p.add_argument("--spp", type=int, default=4)
    p.add_argument("--out", type=Path, default=Path("/content/frames"))
    p.add_argument("--limit", type=int, default=0, help="New frames across all shots, zero = unlimited")
    p.add_argument("--backend", choices=("AUTO", "OPTIX", "CUDA"), default="AUTO")
    a = p.parse_args(argv)
    if not 11 <= a.first <= a.last <= 42:
        p.error("Expected 11 <= first <= last <= 42")
    if not (64 <= a.width <= 8192 and a.width % 16 == 0 and 1 <= a.spp <= 4096 and a.limit >= 0):
        p.error("Width must be a multiple of 16, samples 1..4096, limit >= 0")
    a.out = a.out.resolve()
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


def select_gpu(backend):
    import _cycles
    pref = bpy.context.preferences.addons["cycles"].preferences
    for kind in (("OPTIX", "CUDA") if backend == "AUTO" else (backend,)):
        try:
            pref.compute_device_type = kind
            devices = [x for x in pref.get_device_list(kind) if x[1] == kind]
            if not devices:
                log("UNAVAILABLE", kind)
                continue
            ids = {x[2] for x in devices}
            for dev in pref.devices:
                dev.use = dev.type == kind and dev.id in ids
            if not pref.has_active_device() or not _cycles.set_device_override(kind):
                continue
            name = kind + " " + ", ".join(x[0] for x in devices)
            log("GPU", name)
            return name
        except (RuntimeError, ValueError, TypeError) as error:
            log("UNAVAILABLE", kind, error)
    raise RuntimeError("No usable NVIDIA Cycles device. CPU rendering is disabled.")


def camera(i):
    season = "夏" if i < 22 else "秋" if i < 33 else "冬" if i < 42 else "春"
    sc = bpy.data.scenes[season + " · 五山"]
    cam, = [o for o in sc.objects if o.type == "CAMERA" and o.name.startswith(f"J{i:02d} · ")]
    local, count = TIMING[i]
    first = 1369 + sum(n for j, (_, n) in TIMING.items() if j < i)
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
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces = 3, 1, 2
    c.transmission_bounces, c.transparent_max_bounces, c.volume_bounces = 3, 6, 0
    c.use_denoising, c.denoiser, c.denoising_use_gpu = True, "OPENIMAGEDENOISE", True
    c.adaptive_threshold, c.adaptive_min_samples = .04, min(6, args.spp)
    c.denoising_quality, c.denoising_prefilter = "HIGH", "ACCURATE"
    c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    c.pixel_filter_type, c.filter_width = "BLACKMAN_HARRIS", 1.15
    dof = cam.data.dof
    old_dof = dof.use_dof, dof.aperture_fstop
    if i in AIRBORNE:
        dof.use_dof = False
    elif dof.use_dof:
        dof.aperture_fstop = max(8.0, dof.aperture_fstop)
    log("OPTICS", i, r.motion_blur_shutter, dof.aperture_fstop if dof.use_dof else "off", c.filter_width)
    hidden, paused = [], []
    try:
        for ob in sc.objects:
            if ob.name.startswith("湖上风 · "):
                for mod in ob.modifiers:
                    if mod.type == "NODES":
                        mod.show_render = cam["启用水域"] in ob.name
            if ob.type == "MESH" and hasattr(ob.cycles, "use_deform_motion"):
                ob.cycles.use_deform_motion = False
        cull(sc, 160 if i in WIDE else 110, hidden)
        sc.frame_set((sc.frame_start + sc.frame_end)//2)
        # Keep the shot's mid-exposure sky and, for distant views, branch pose.
        blocks = [sky]
        if i in AIRBORNE:
            blocks.extend(k for k in bpy.data.shape_keys if k.key_blocks.get("梢端 · 阵风"))
        for block in blocks:
            ad = block.animation_data
            if ad and ad.action:
                paused.append((ad, ad.action, ad.action_slot))
                ad.action = None
        r.use_persistent_data = True
        log("TAKING", i, sc.name, cam.name, sc.frame_start, sc.frame_end, args.width, args.spp,
            "hidden", len(hidden), "held", len(paused))
        yield sc, cam
    finally:
        r.use_persistent_data = False
        dof.use_dof, dof.aperture_fstop = old_dof
        for ob in hidden:
            ob.hide_render = False
        for ad, action, slot in paused:
            ad.action = action
            if slot is not None:
                ad.action_slot = slot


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


def expose(scene, cam, frame, tmp, gpu, args):
    scene.frame_set(frame)
    check(scene.camera == cam and scene.frame_current == frame, "Camera/frame changed")
    check(abs(scene.world.node_tree.nodes["Mapping"].inputs[2].default_value.z - cam["天光角度"]) < .00015,
          "Camera lighting changed")
    r = scene.render
    r.filepath = str(tmp)
    for attempt in range(2):
        tmp.unlink(missing_ok=True)
        try:
            result = bpy.ops.render.render(write_still=True, scene=scene.name)
            if "FINISHED" not in result or not tmp.is_file():
                raise RuntimeError(f"Render failed: {result}")
            return gpu
        except RuntimeError as error:
            if args.backend != "AUTO" or not gpu.startswith("OPTIX ") or attempt:
                raise
            log("OPTIX_FAILED", error, "retrying on CUDA")
            r.use_persistent_data = False
            gpu = select_gpu("CUDA")
            r.use_persistent_data = True


def render(args):
    verify_source()
    gpu = select_gpu(args.backend)
    made = 0
    for i in range(args.first, args.last+1):
        local, count = TIMING[i]
        folder = args.out/f"{i:02d}"
        folder.mkdir(exist_ok=True)
        meta = dict(id=i, count=count, local=local, model=MODEL, sha256=SHA, width=args.width,
                    spp=args.spp, step=1, optics="clarity-v1")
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
                if shutil.disk_usage(folder).free < 512*1024**2:
                    raise OSError("Less than 512 MiB free, stopping before the next frame")
                t = time.monotonic()
                log("FRAME", i, k, count, local+k-1)
                gpu = expose(scene, cam, local+k-1, tmp, gpu, args)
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
