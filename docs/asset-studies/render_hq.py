# SPDX-License-Identifier: GPL-3.0-only
"""Cycles stills, Blender 5.2. Run in background after opening a generated .blend.
Arguments after -- are the output folder and frame numbers. Set WUSHAN_DEVICE
to CPU, CUDA or OPTIX. Skip finished frames only in a matching output folder.
"""

from pathlib import Path
import bpy
import json
import os
import sys
import time

args = sys.argv[sys.argv.index("--") + 1 :]
sc = bpy.context.scene
assert bpy.app.background and bpy.data.filepath
out = Path(args[0]).resolve()
out.mkdir(parents=True, exist_ok=True)
stem = Path(bpy.data.filepath).stem
frames = [int(val) for val in args[1:]] or list(range(sc.frame_start, sc.frame_end + 1))
device = os.environ.get("WUSHAN_DEVICE", "OPTIX").upper()
if device not in {"OPTIX", "CUDA", "CPU"}:
    raise ValueError(device)
sc.render.engine = "CYCLES"
cy = sc.cycles
if device != "CPU":
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = device
    prefs.refresh_devices()
    for d in prefs.devices:
        d.use = d.type == device
    active = [d.name for d in prefs.devices if d.use]
    if not active:
        raise RuntimeError("No compatible device for " + device)
    cy.device = "GPU"
else:
    cy.device = "CPU"
    active = ["CPU"]
print("CYCLES", device, active, flush=True)
cy.samples = 4096
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.009
cy.adaptive_min_samples = 32
cy.max_bounces = 12
cy.diffuse_bounces = 5
cy.glossy_bounces = 6
cy.transmission_bounces = 12
cy.transparent_max_bounces = 16
cy.use_denoising = True
cy.denoiser = "OPENIMAGEDENOISE"
cy.denoising_use_gpu = device != "CPU"
cy.denoising_prefilter = "ACCURATE"
cy.denoising_input_passes = "RGB_ALBEDO_NORMAL"
if hasattr(cy, "denoising_quality"):
    cy.denoising_quality = "HIGH"
sc.render.use_persistent_data = True
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_depth = "16"
sc.render.image_settings.color_mode = "RGB"
sc.render.image_settings.compression = 20
for frame in frames:
    assert sc.frame_start <= frame <= sc.frame_end
    sc.frame_set(frame)
    markers = [m.camera for m in sc.timeline_markers if m.frame == frame and m.camera]
    if len(markers) == 1:
        sc.camera = markers[0]
    assert sc.camera is not None
    name = f"{stem}-{frame:02}"
    target = out / (name + ".png")
    record = out / (name + ".json")
    if target.exists() and record.exists():
        print("Existing", name, flush=True)
        continue
    if target.exists() or record.exists():
        raise FileExistsError(name)
    sc.render.resolution_x = 4096
    sc.render.resolution_y = 3072 if stem == "Hongze-North" and frame == 7 else 2560
    sc.render.filepath = str(target)
    print("START", name, sc.camera.name, flush=True)
    t = time.perf_counter()
    status = bpy.ops.render.render(write_still=True)
    elapsed = round(time.perf_counter() - t, 2)
    if "FINISHED" not in status or not target.is_file():
        raise RuntimeError("Render failed " + name)
    data = dict(
        file=target.name,
        camera=sc.camera.name,
        frame=frame,
        resolution=[sc.render.resolution_x, sc.render.resolution_y],
        bit_depth=16,
        device=device,
        gpu=active,
        blender=bpy.app.version_string,
        max_samples=cy.samples,
        noise_threshold=round(cy.adaptive_threshold, 5),
        min_samples=cy.adaptive_min_samples,
        bounces=cy.max_bounces,
        seconds=elapsed,
    )
    record.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf8")
    print("DONE", name, elapsed, flush=True)
