# SPDX-License-Identifier: GPL-3.0-only
"""Two physical golden-hour takes for Wushan_28c in Blender 5.2.

Use setup(renderer, i, args, mode) to rotate the camera rail *before* the
existing culling pass. Nested golden(sc,cam,mode) is the lighting-only API.
Keep the solar azimuth constant through a take. +X east, +Y north, Z up.
Solar positions are artistic choices, not measured lighting for an exact day.
"""
from contextlib import contextmanager
from math import radians
import bpy
from mathutils import Matrix, Vector

# North-clockwise degrees, elevation, atmospheric aerosol density, scene gain.
SOURCES = {"dawn": (84.65,6.8,2.27,.123), "dusk": (248.5,6.15,1.55,.315)}
# Rail rotation about the original focus area, pivot range m, lift m.
RAILS = {(13, "dawn"): (101,4.15,.075)}

@contextmanager
def _rail(sc, cam, orbit):
    turn, dist, lift = orbit
    if not (turn or lift):
        yield
        return
    if cam.parent is not None:
        raise ValueError("Expected an unparented R28c camera")
    current = sc.frame_current
    pivot = bpy.data.objects.new('五山 · 轨道方位调整', None)
    try:
        sc.frame_set((int(cam['素材首帧'])+int(cam['素材末帧']))//2)
        p = cam.matrix_world @ Vector((0,0,-dist))
        sc.collection.objects.link(pivot)
        pivot.matrix_world = (Matrix.Translation(p+Vector((0,0,lift)))
                              @ Matrix.Rotation(-radians(turn),4,'Z')
                              @ Matrix.Translation(-p))
        cam.parent = pivot
        sc.frame_set(current)
        yield
    finally:
        cam.parent = None
        bpy.data.objects.remove(pivot,do_unlink=True)

@contextmanager
def golden(sc,cam,mode,*,preset=None):
    if mode not in SOURCES:
        raise ValueError(mode)
    az,el,aerosol,gain = preset or SOURCES[mode]
    original = sc.world
    look = sc.view_settings.look
    exposure = sc.view_settings.exposure
    hidden = []
    world = bpy.data.worlds.new('五山 · '+('晨光' if mode=='dawn' else '夕光'))
    try:
        sc.world = world
        world.use_nodes = True
        tree = world.node_tree
        texture = tree.nodes.new('ShaderNodeTexSky')
        texture.name = '华南低角度太阳'
        texture.location = (-410,20)
        texture.sky_type = 'MULTIPLE_SCATTERING'
        texture.sun_disc = True
        texture.sun_size = radians(.535)
        texture.sun_intensity = 1.
        texture.sun_elevation = radians(el)
        texture.sun_rotation = radians(az)
        texture.altitude = 40.
        texture.air_density = 1.26 if mode=="dawn" else 1.13
        texture.aerosol_density = aerosol
        texture.ozone_density = 1.
        back = next(o for o in tree.nodes if o.type=='BACKGROUND')
        back.inputs['Strength'].default_value = gain
        tree.links.new(texture.outputs[0],back.inputs['Color'])
        world.cycles.sampling_method = 'MANUAL'
        world.cycles.sample_map_resolution = 2048
        sc.view_settings.exposure = 0.
        sc.view_settings.look = "AgX - Medium Low Contrast" if mode=='dawn' or gain < .1 else 'AgX - Medium High Contrast'
        for ob in sc.objects:
            if ob.type=='LIGHT' and ob.data.type=='SUN' and not ob.hide_render:
                hidden.append(ob)
                ob.hide_render = True
        yield dict(shot=int(cam.name[1:3]),mode=mode,azimuth=az,elevation=el,
                   aerosol=aerosol,gain=gain,look=sc.view_settings.look)
    finally:
        sc.world = original
        sc.view_settings.look = look
        sc.view_settings.exposure = exposure
        for ob in hidden:
            ob.hide_render = False
        bpy.data.worlds.remove(world)

@contextmanager
def setup(renderer,i,args,mode,*,preset=None,orbit=None):
    """renderer = imported gpu/clarity_render.py with renderer.bpy=bpy."""
    sc,cam = renderer.camera(i)
    if bpy.context.window:
        bpy.context.window.scene = sc
    if orbit is None:
        orbit = RAILS.get((i,mode),(0,0,0))
    with _rail(sc,cam,orbit), renderer.setup(i,args) as (scene,camera):
        if (scene,camera)!=(sc,cam):
            raise ValueError('Shot mismatch')
        with golden(sc,cam,mode,preset=preset) as info:
            info['orbit'] = tuple(orbit)
            sc.cycles.max_bounces = 5
            sc.cycles.diffuse_bounces = 2
            sc.cycles.volume_bounces = 1
            sc.cycles.glossy_bounces = 3
            sc.cycles.transparent_max_bounces = 9
            yield sc,cam,info

def validate(sc,cam,info):
    """Check once after every frame_set, before writing a new frame."""
    tree = sc.world.node_tree
    sky = tree.nodes.get('华南低角度太阳')
    background = next(o for o in tree.nodes if o.type=='BACKGROUND')
    orbit = info.get('orbit',(0,0,0))
    if not (sc.camera == cam and cam.name.startswith(f"J{info['shot']:02d} · ")
            and cam['素材首帧'] <= sc.frame_current <= cam['素材末帧']
            and bool(cam.parent) == bool(orbit[0] or orbit[2])
            and sc.view_settings.look == info['look'] and sc.view_settings.exposure == 0.
            and sky and sky.sun_disc and sky.sky_type == 'MULTIPLE_SCATTERING'
            and background.inputs['Color'].links[0].from_node == sky
            and abs(sky.sun_elevation-radians(info['elevation'])) < .00001
            and abs(sky.sun_rotation-radians(info['azimuth'])) < .00001
            and abs(sky.aerosol_density-info['aerosol']) < .00001
            and abs(background.inputs['Strength'].default_value-info['gain']) < .00001):
        raise ValueError(f"Unexpected golden-hour settings for {cam.name} frame {sc.frame_current}")
    return True
