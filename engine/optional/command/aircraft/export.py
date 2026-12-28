# SPDX-License-Identifier: GPL-3.0-only
"""Run with Blender 5.2.2 in background mode. See MODELS.md."""
import argparse
from math import pi, radians as rad, sin
from pathlib import Path
import sys
import bpy

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE / 'modeling')]
import forge, finish, studio, fairing
import cabin, zcabin
import huey, z20, falcon
import zdrive, uhframe, jetframe
from validate import verify

MODELS = {
    'Z-20': (z20, zdrive, zcabin.build),
    'UH-1H': (huey, uhframe, cabin.huey),
    'F-16C': (falcon, jetframe, cabin.falcon),
}
PALETTE = forge.colors.copy()


def animate(id, scene):
    helicopter = id != 'F-16C'
    local = id == 'Z-20'
    obs = bpy.data.objects

    def key(name,index,value,k,move=False):
        o=obs[name];key='location' if move else 'rotation_euler'
        getattr(o,key)[index]=value;o.keyframe_insert(data_path=key,frame=k,index=index)
    def at(k):
        t=(k-1)/24
        def smooth(a,b):
            x=min(1,max(0,(t-a)/(b-a)))
            return x*x*(3-2*x)
        def wave(a,b,c,d):return smooth(a,b)-smooth(c,d)
        open=wave(.5,2,5.5,7.6);service=wave(2.35,3.75,4.45,5.4)
        if helicopter:
            p=min(1,max(0,(t-7.7)/4.3));turn=p*p*(3-2*p)*2*pi
            key('MainRotor',2,3*turn,k);key('TailRotor',1,12*turn,k)
            for r,s in [('L',1),('R',-1)]:
                key('CargoDoor_'+r,0,(-2.06 if local else -1.81)*open,k,True)
                key('CargoDoor_'+r,1,s*(.084 if local else .047)*min(1,open*5),k,True)
                key('EngineDoor_'+r,0,s*rad(92 if local else 110)*service,k)
                key('UH_Stick_'+r,1,.1*sin(t*pi/2),k)
                key('UH_Collective_'+r,1,-.20*wave(7.8,9.5,10,12),k)
        else:
            key('F_Canopy',1,-rad(38)*open,k)
            key('F_EngineCover',2,service*1.6,k,True)
            key('F_Fan',0,2*pi*t,k)
            key('F_Rudder',2,rad(20)*sin(t*pi/2),k)
            key('F16_Stick',0,.1*sin(t*pi/2),k)
            key('F16_Throttle',1,.27*wave(6,8,10,12),k)
            g=wave(7.65,9,10.5,12)
            d=1-max(0,min(1,(g-.74)/.26))
            key('F_Door_N',0,-rad(88)*d,k)
            key('F_Gear_N',1,rad(84)*min(1,g/.74),k)
            for r,s in [('L',1),('R',-1)]:
                key('F_WingCover_'+r,2,service*1.6,k,True)
                key('F_Flap_'+r,1,s*rad(15)*sin(t*pi/2),k)
                key('F_Stab_'+r,1,rad(14)*sin(t*pi/3),k)
                key('F_Door_'+r,0,s*rad(86)*d,k)
                key('F_Gear_'+r,1,-rad(100)*max(0,min(1,((g/.74)-.22)/.78)),k)
                key('F_Tuck_'+r,0,-s*rad(38)*max(0,min(1,(g/.74)/.32)),k)
            key(id,2,1.62*wave(6.2,7.55,11.6,12),k,True)

    scene.frame_start = 1
    scene.frame_end = 289
    scene.render.fps = 24
    for k in range(1, 290, 2):
        at(k)
    scene.frame_set(1)


def prepare_project(scene):
    """Keep the packed sources, output folder and file browser portable."""
    scene.render.filepath = '//renders/'
    # Blender can retain the tail of a previous string in fixed-size fields.
    # Fill the former path with neutral bytes before setting a shorter one.
    for screen in bpy.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                if space.type == 'FILE_BROWSER' and space.params:
                    space.params.directory = b'.'*max(96, len(space.params.directory))
                    space.params.directory = b'//'
    for image in bpy.data.images:
        assert image.packed_file is not None, image.name
        if not image.filepath:
            continue
        relative = '//textures/' + image.name
        image.filepath_raw = '.'*len(image.filepath_raw.encode('utf-8'))
        image.filepath_raw = relative
        for packed in image.packed_files:
            packed.filepath = '.'*len(packed.filepath.encode('utf-8'))
            packed.filepath = relative


def build(id, options):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    forge.colors.clear()
    forge.colors.update(PALETTE)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    root = forge.node(id)
    root['aircraft'] = id
    root['axes'] = '+X forward +Y port +Z up, m'
    shell, frames, interior = MODELS[id]
    if id == 'Z-20':
        huey.palette()
    shell.build(root)
    frames.build(root)
    interior(root)
    bpy.context.view_layer.update()
    finish.apply(scene)
    if id == 'F-16C':
        # The metal fairing carries its own vertex colours.
        fairing.build(root)
    animate(id, scene)
    folder = HERE / 'build'
    folder.mkdir(exist_ok=True)
    glb = folder / (id + '.glb')
    bpy.ops.export_scene.gltf(
        filepath=str(glb), export_format='GLB', export_extras=True,
        export_vertex_color='ACTIVE', export_yup=True, export_materials='EXPORT',
        export_animations=True, export_animation_mode='SCENE', export_force_sampling=True,
        export_anim_scene_split_object=False, export_lights=False, export_cameras=False)
    verify(glb)
    if options.blend or options.preview:
        studio.mount(scene, 'rear' if id == 'F-16C' else 'hero')
        if id == 'Z-20':
            from mathutils import Vector
            scene.camera.data.lens = 51
            scene.camera.location.z = 9.98
            scene.camera.rotation_euler = (Vector((-1.10, 0, 2.3))-scene.camera.location).to_track_quat('-Z', 'Y').to_euler()
        if id != 'F-16C':
            # Keep the editable animation intact. Set the parked pose for the still only below.
            bpy.context.view_layer.update()
        if options.blend:
            prepare_project(scene)
            bpy.ops.wm.save_as_mainfile(filepath=str(folder / (id+'.blend')), relative_remap=False, compress=True)
        if options.preview:
            if id != 'F-16C':
                rotor = bpy.data.objects['MainRotor']
                rotor.animation_data_clear()
                rotor.rotation_euler.z = .69 if id == 'Z-20' else .19
            studio.configure(scene, 3840, 112)
            studio.render(scene, folder / (id+'_4K.png'))


def main():
    if not bpy.app.background:
        raise RuntimeError('Use blender --factory-startup -b so export cannot reset an open scene.')
    parser = argparse.ArgumentParser()
    parser.add_argument('--model', choices=list(MODELS))
    parser.add_argument('--blend', action='store_true')
    parser.add_argument('--preview', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    for id in ([args.model] if args.model else MODELS):
        build(id, args)


if __name__ == '__main__':
    main()



