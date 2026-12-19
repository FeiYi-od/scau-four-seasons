# SPDX-License-Identifier: GPL-3.0-only
"""Blender 5.2 — assemble in a fresh file or add to a COPY of trialFinal.blend."""
import argparse
import os
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from package import ADDONS, DEFAULT, SRC, ZONES, gather, module, read
from replace import replace, component_cuts
from terrain import relocate, shop_cut, live_tree
from surfaces import dress
import commute


D=bpy.data
ROOT='R78 · 四区沿街立面'
TOUR='00 · R78 四区现场巡看'


def child(parent,name):
    group=D.collections.new(name)
    parent.children.link(group)
    return group


def install(group,site,record,hook,full):
    # One parent in world metres. Glass, panels and hardware are independent meshes.
    sid=site['id']
    pack=child(group,'R78 / '+site['name'])
    root=D.objects.new('R78 / '+sid,None)
    pack.objects.link(root)
    root.empty_display_type='CIRCLE'
    root.empty_display_size=.65
    x,y=site['xy']
    root.location=(x,y,site['z'])
    root['site']=sid
    root['parcel']=site['pad']
    root['R78_现场记录']=json.dumps(record,ensure_ascii=False)
    for i,part in enumerate(site['parts']):
        label=part['name']
        if sid=='ts-shop-13' and label in ('树干与分杈','树冠'):
            continue
        name=f'{sid} {i:03} / {label}'
        mesh=D.meshes.new(name)
        mesh.from_pydata([(px-x,py-y,z)for px,py,z in part['verts']],[],part['faces'])
        mesh.update()
        if mesh.validate(verbose=False):
            raise RuntimeError('Invalid face: '+name)
        obj=D.objects.new(name,mesh)
        pack.objects.link(obj)
        obj.parent=root
        obj['part']=label
        obj['site']=sid
        obj['swatch']=part['material']
        dress(obj)
        if hook:
            hook(obj)
    if sid=='ts-shop-13':
        live_tree(pack,root)
        adapter=SRC/'taishan/shop_interior.py'
        deps=[SRC/'taishan/shop_super62',SRC.parents[2]/'scau_studio/newcampus/day60/super62']
        if os.environ.get('SCAU_SUPER62'):
            deps.insert(0,Path(os.environ['SCAU_SUPER62']).expanduser())
        source_dir=next((p for p in deps if (p/'shopgeom62.py').exists()),None)
        if not source_dir:
            raise RuntimeError('Set SCAU_SUPER62 to your S62.3 components folder (see README).')
        module(adapter).build(pack,source_dir=source_dir)
    if sid in ('qilin-south-33','qilin-south-34'):
        module(SRC/'qilin_south/furnish.py').build(pack,sid)
        from planting import south_courtyard
        south_courtyard(pack,root,site,module(SRC/'qilin_south/model.py'),full)
    if sid in ('center-zhuyuan','south-xiangyuan','south-sixth'):
        from planting import landscape
        model=module(SRC/site['zone']/'model.py')
        landscape(pack,root,site,model)
    if sid=='center-zhuyuan':
        frame=model.Local(None)
        for i,(y,energy,size) in enumerate([(1.65,267.,1.882),(4.89,96.,2.065),(-1.47,142.,2.1)]):
            data=D.lights.new('接待厅 · 顶部暖光 '+str(i),'AREA')
            data.color=(1.,.758,.548)
            data.energy=energy
            data.size=size
            l=D.objects.new(data.name,data)
            pack.objects.link(l)
            l.visible_glossy=False
            l.visible_transmission=False
            l.parent=root
            px,py,pz=frame.point(0,y,3.962)
            l.location=(px-site['xy'][0],py-site['xy'][1],pz)
        # Actual downlight apertures in both corridors, not a camera fill.
        spots=[part for part in site['parts'] if part['name'].endswith(' · 通廊筒灯')]
        for part in spots:
            for j in range(0,len(part['verts']),32):
                points=part['verts'][j:j+32]
                px,py,pz=sum((Vector(p) for p in points),Vector())/len(points)
                data=D.lights.new('竹园 · 内廊筒灯','AREA')
                data.shape='DISK'
                data.size=.155
                data.color=(1.,.799,.612)
                data.energy=9.
                light=D.objects.new(data.name,data)
                pack.objects.link(light)
                light.parent=root
                light.location=(px-x,py-y,pz-.028)
    print('Built',sid,site['z'],len(site['parts']),flush=True)
    return pack


def camera(group,key,view,serial):
    _,label,pos,target,lens,exposure=view
    cam=D.cameras.new(f'巡看 {serial:02} · {label}')
    cam.sensor_width=36.
    cam.lens=lens
    cam.clip_start=.06
    cam.clip_end=14000.
    cam.dof.use_dof=False
    obj=D.objects.new(cam.name,cam)
    group.objects.link(obj)
    obj.location=pos
    obj.rotation_euler=(Vector(target)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    obj['R78_view']=key
    obj['R78_exposure']=exposure
    return obj


def step_keys(block):
    for layer in block.animation_data.action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for curve in bag.fcurves:
                    for point in curve.keyframe_points:
                        point.interpolation='CONSTANT'


def drive_inspection(scene,views):
    world=scene.world
    if world.users>1:
        world=scene.world=world.copy()
    world.name='R78 · 巡看天光'
    tree=world.node_tree
    tree.animation_data_clear()
    calibrated='五山 · 原天光' in tree.nodes
    if calibrated:
        mapping=tree.nodes['Mapping'].inputs['Rotation']
        overcast=tree.nodes['五山 · 云层'].inputs[0]
    # Each frame is a separate still. Inspection views may face different directions.
    light={'center':(284.,.24),'taishan':(255.,.11),'shop':(255.,.11),
           'south':(212.,.28),'library':(109.,.21),'zhiyuan':(242.,.28),
           'qilin_south':(131.,.44)}
    for frame,(key,(region,label,pos,target,lens,ev)) in enumerate(views.items(),1):
        scene.view_settings.exposure=ev
        scene.keyframe_insert(data_path='view_settings.exposure',frame=frame)
        if calibrated:
            az,cloud=light[region]
            if key in ('q_hall','q_eye33','q_entry','q_plinth','q34near','q_close34','q33'):
                az,cloud=(193.,.67)
            if key in ('q_machine','q_pod','q_alcove','q_walk'):
                az,cloud=(186.,.37)
            mapping.default_value.z=math.radians(az-124.98047)
            mapping.keyframe_insert(data_path='default_value',index=2,frame=frame)
            overcast.default_value=cloud
            overcast.keyframe_insert(data_path='default_value',frame=frame)
    step_keys(scene)
    if calibrated:
        step_keys(tree)


def configure(scene,views):
    scene.name=TOUR
    # A copied scene can have zero real users in a background Blender
    # session even when the window points at it. Keep it after reopening.
    scene.use_fake_user=True
    if scene.name != TOUR:
        raise RuntimeError('Tour scene name collision: '+scene.name)
    scene.animation_data_clear()
    for marker in list(scene.timeline_markers):
        scene.timeline_markers.remove(marker)
    scene.frame_start=1
    scene.frame_end=len(views)
    group=child(scene.collection,'R78 · 定点机位')
    for i,(key,view) in enumerate(views.items(),1):
        cam=camera(group,key,view,i)
        marker=scene.timeline_markers.new(cam.name,frame=i)
        marker.camera=cam
        if i==1:
            scene.camera=cam
    scene.render.engine='CYCLES'
    scene.cycles.samples=64
    scene.cycles.use_denoising=True
    scene.render.use_motion_blur=False
    scene.render.use_sequencer=False
    scene.render.use_compositing=False
    scene.render.resolution_x=1920
    scene.render.resolution_y=1200
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG'
    scene.render.filepath='//preview/R78-'
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.view_settings.exposure=1.44
    scene.render.image_settings.color_mode='RGB'
    scene.render.image_settings.color_depth='8'
    scene.render.resolution_percentage=100
    scene.cycles.max_bounces=10
    scene.cycles.diffuse_bounces=4
    scene.cycles.glossy_bounces=4
    scene.cycles.transmission_bounces=7
    scene.cycles.transparent_max_bounces=16
    scene.cycles.sample_clamp_indirect=8.
    # Only the inspection scene gets animation; don't shift any of the original suns.
    drive_inspection(scene,views)
    scene.frame_set(1)
    bpy.context.window.scene=scene
    for screen in bpy.context.workspace.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.overlay.show_overlays=False
                space.clip_end=17000.
                space.region_3d.view_perspective='CAMERA'
                space.region_3d.view_camera_zoom=0.
    bpy.context.view_layer.update()


def studio(scene):
    for item in list(scene.objects):
        D.objects.remove(item,do_unlink=True)
    scene.unit_settings.system='METRIC'
    path=commute.stock_path()
    if path.is_file():
        with D.libraries.load(str(path),link=False) as (src,dst):
            dst.worlds=[k for k in src.worlds if k=='天光 | 春 · 稻香草海']
        if dst.worlds:
            scene.world=dst.worlds[0]
            return
    world=D.worlds.new('四区 · 立面检查晴空')
    world.use_nodes=True
    scene.world=world
    tree=world.node_tree
    sky=tree.nodes.new('ShaderNodeTexSky')
    sky.location=(-570,10)
    sky.sun_elevation=.728
    sky.sun_rotation=2.4
    tree.links.new(sky.outputs[0],tree.nodes.get('Background').inputs[0])
    tree.nodes.get('Background').inputs[1].default_value=.085


def populate(keys,baseline=False,strict=True):
    base=D.collections.get('五山 · 全域共用')
    full=bool(base)
    if D.collections.get(ROOT) or D.scenes.get(TOUR):
        raise ValueError('Already assembled')
    if full:
        original=D.scenes['00 · R74.4 五山地形巡看']
    else:
        if D.filepath:
            raise ValueError('A saved project other than R74.4 is not a supported base.')
        original=bpy.context.scene
        studio(original)
        base=original.collection
    sites,records,ids,names,patch,views=gather(keys,strict)
    report={'source':'R74.4' if full else 'modules','modules':keys,
            'sites':sites.report(),'views':views,'replacedIds':ids}
    if full and not baseline:
        report['changes']=replace(ids,names,patch)
        report['changes']['facades']=component_cuts(records)
        report['changes']['transplants']=relocate(keys)
        if 'shop' in keys:
            report['changes']['ts13']=shop_cut()
    if not baseline:
        top=child(base,ROOT)
        packs={}
        if not full:
            commute.load_standalone(sites.sites)
        groups={}
        extras={}
        for zone in dict.fromkeys(s['zone']for s in sites.sites.values()):
            groups[zone]=child(top,'外立面 / '+ZONES[zone])
            path=SRC/zone/'materials.py'
            if path.exists():
                extras[zone]=module(path).dress
        for key in keys:
            if key in ADDONS:
                plug=module(SRC/ADDONS[key]/(key+'.py'))
                if hasattr(plug,'dress'):
                    extras[key]=plug.dress
        for site in sites.sites.values():
            hook=extras.get(site['source_module'],extras.get(site['zone']))
            packs[site['id']]=install(groups[site['zone']],site,records[site['id']],hook,full)
        if full and 'ts-park-78'in packs:
            report['changes']['kerb']=module(SRC/'taishan/kerb.py').apply()
        if set(packs).intersection(commute.DESTINATIONS):
            log=commute.fit(packs,full)
            report.setdefault('changes',{})['commute']=log
            print('R57',log['before'],log['after'],[r['name']for r in log['moved']],flush=True)
        for key in keys:
            file=SRC/ADDONS.get(key,key)/((key if key in ADDONS else 'evidence')+'.md')
            if file.is_file():
                D.texts.new('R78 · '+key+' · 参考与估算').write(read(file))
    scout=original.copy() if full else original
    configure(scout,views)
    if not baseline:
        idx=D.texts.new('R78 · 巡看与版本')
        idx.write('沿时间线逐帧切换固定机位。每个区域可在“大纲视图 → '+ROOT+'”下关闭或编辑。\n')
        idx.write('春、夏、秋、冬共用同一版建筑。' if full else '此文件只含建筑构件与检查天空，不包含校园地面和四季。')
        idx.write('仅部分外立面经过实景比对，详见同名文本的估算和缺口。\n\n')
        for i,view in enumerate(views.values(),1):
            idx.write(f'{i:02d}  {view[1]}\n')
        D.texts.new('R78 · 装配记录.json').write(json.dumps(report,ensure_ascii=False,indent=2))
    if not baseline:
        for block in D.texts:
            if block.name.startswith('R78 · '):
                block.use_fake_user=True
    return scout,report


def save(path,report):
    textfile=path.with_suffix('.json')
    if path.suffix!='.blend' or path.exists() or textfile.exists() or not path.parent.is_dir():
        raise FileExistsError('Choose fresh paths: '+str(path))
    bpy.context.preferences.filepaths.save_version=0
    print('Save scenes',[(s.name,s.users)for s in D.scenes],flush=True)
    result=bpy.ops.wm.save_as_mainfile(filepath=str(path),relative_remap=True,compress=True)
    if 'FINISHED' not in result:
        raise RuntimeError('Save failed')
    textfile.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8')


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('destination',type=Path)
    ap.add_argument('--modules',nargs='+',choices=DEFAULT,default=DEFAULT)
    args=ap.parse_args(sys.argv[sys.argv.index('--')+1:])
    _,meta=populate(args.modules)
    save(args.destination.resolve(),meta)
