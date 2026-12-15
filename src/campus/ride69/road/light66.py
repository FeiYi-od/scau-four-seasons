# SPDX-License-Identifier: GPL-3.0-only
"""Morning daylight for any SCAU camera in world metres, X east, Y north.
The environment angular coordinates are measured on the HDR original. Keep one
sun at matching direction. Restrict the tiny solar hot spot on diffuse rays so
that it does not duplicate solar illuminance or create unstable glints.
"""

from pathlib import Path
import bpy as b, math, os
from mathutils import Vector as V
from math import sin, cos, radians as rad, pi

D = b.data


def light(s, assets, climate="break", az=110, ev=0.28):
    # map, angle under horizon from image centre, spin, sun irradiance, sky, solar tint, penumbra
    preset = {
        "break": (
            "qwantani_late_afternoon_puresky",
            19.15,
            0.6001,
            4.55,
            0.78,
            (1.0, 0.765, 0.52),
            0.80,
        ),
        "haze": (
            "kloofendal_28d_misty_puresky",
            28.57,
            0.47,
            3.12,
            0.355,
            (1.0, 0.835, 0.655),
            1.55,
        ),
        "bright": (
            "qwantani_mid_morning_puresky",
            40.15,
            0.6001,
            4.1,
            0.89,
            (1.0, 0.875, 0.712),
            0.70,
        ),
    }
    hdr, alt, u, strength, sky, tint, width = preset[climate]
    g = rad(90.0 - az)
    h = rad(alt)
    sunward = V((cos(g) * cos(h), sin(g) * cos(h), sin(h)))
    for o in s.objects:
        if o.type == "LIGHT" and o.data.type == "SUN":
            o.hide_render = True
            o.hide_viewport = True
    w = D.worlds.new("五山 66 · 云隙与天光 · " + climate)
    w.use_nodes = True
    s.world = w
    T = w.node_tree
    N = T.nodes
    L = T.links.new
    bg = next(n for n in N if n.type == "BACKGROUND")

    def node(k, x, y):
        n = N.new("ShaderNode" + k)
        n.location = (x, y)
        return n

    tex = node("TexEnvironment", -860, 280)
    tex.image = D.images.load(str(assets / (hdr + ".hdr")), check_existing=True)
    base = node("TexCoord", -1340, 310)
    spin = node("VectorRotate", -1120, 300)
    spin.rotation_type = "Z_AXIS"
    spin.inputs["Angle"].default_value = (0.5 - u) * 2 * pi - g
    L(base.outputs["Generated"], spin.inputs[0])
    L(spin.outputs[0], tex.inputs[0])
    soft = node("VectorMath", -600, 290)
    soft.operation = "MINIMUM"
    soft.inputs[1].default_value = (6.8, 5.5, 4.9)
    L(tex.outputs[0], soft.inputs[0])
    inv = node("VectorMath", -597, 74)
    inv.operation = "MULTIPLY"
    inv.inputs[1].default_value = (0.91, 0.98, 1.055)
    L(soft.outputs[0], inv.inputs[0])
    L(inv.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = sky * float(os.getenv("SKY66", "1.7"))
    l = D.lights.new("五山 66 · 东南斜照", "SUN")
    l.energy = strength * float(os.getenv("SUN66", ".94"))
    l.angle = rad(width * float(os.getenv("SOFT66", "1.24")))
    l.color = tint
    a = D.objects.new(l.name, l)
    s.collection.objects.link(a)
    a.location = sunward * 450
    a.rotation_euler = (-sunward).to_track_quat("-Z", "Y").to_euler()
    s.view_settings.exposure = ev
    return sunward


def settings(s, gpu=True, preview=True):
    r = s.render
    r.engine = "CYCLES"
    r.use_compositing = False
    r.use_sequencer = False
    r.fps = 24
    r.fps_base = 1.0
    r.film_transparent = False
    r.resolution_percentage = 100
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGB"
    r.image_settings.color_depth = "8"
    r.image_settings.compression = 22
    r.use_persistent_data = True
    r.use_motion_blur = False
    r.threads_mode = "AUTO"
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = {
        "high": "AgX - Medium High Contrast",
        "base": "None",
        "low": "AgX - Medium Low Contrast",
    }.get(os.getenv("GRADE66", "base"), "None")
    s.view_settings.gamma = 1.0
    s.unit_settings.system = "METRIC"
    c = s.cycles
    c.max_bounces = 9
    c.diffuse_bounces = 3
    c.glossy_bounces = 4
    c.transmission_bounces = 7
    c.transparent_max_bounces = 12
    c.volume_bounces = 1
    c.use_animated_seed = False
    c.seed = 6617
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.030 if preview else 0.0095
    c.filter_width = 1.40 if preview else 1.58
    c.sample_clamp_indirect = 6.0
    c.blur_glossy = 1.0
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
    c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    c.denoising_quality = "HIGH"
    c.denoising_prefilter = "ACCURATE"
    c.denoising_use_gpu = gpu
    c.caustics_reflective = False
    c.caustics_refractive = False
    if gpu:
        p = b.context.preferences.addons["cycles"].preferences
        p.compute_device_type = "OPTIX"
        p.refresh_devices()
        for d in p.devices:
            d.use = d.type == "OPTIX"
        active = [d.name for d in p.devices if d.use]
        assert active, "An NVIDIA OptiX GPU is required for this batch"
        print("OPTIX", active, flush=True)
        c.device = "GPU"
    return s
