# SPDX-License-Identifier: GPL-3.0-only
"""Blender 5.2. Run with -- <directory> [new.blend]. No write to input assets."""
import bpy
from pathlib import Path
import json
import sys
import os
from mathutils import Vector

SRC=Path(__file__).resolve().parent
sys.path.insert(0,str(SRC))
sys.dont_write_bytecode=True
from scene import color
D=bpy.data
B=bpy.context
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [os.environ['R76_STAGE']]
stage=Path(args[0]).resolve()
dest=Path(args[1]).resolve() if len(args)>1 else None
if dest and (dest.exists() or not dest.parent.is_dir() or dest.suffix.lower()!='.blend'):
    raise ValueError(f'Choose a new .blend path {dest}')
def load(name):
    return json.loads((stage/'model'/name).read_text(encoding='utf8'))
sites=load('anchored.json')
views=load('views.json')
zones=load('areas.json') if (stage/'model/areas.json').exists() else {s['zone']:s['zone'] for s in sites.values()}
meta=load('meta.json') if (stage/'model/meta.json').exists() else {}
assert sites and not D.collections.get('R76 · 五山分区')
base=D.collections.get('五山 · 全域共用')
full=bool(base)
if not full:
    scene=B.scene
    for o in list(scene.objects):
        D.objects.remove(o,do_unlink=True)
    base=scene.collection
    scene.name='五山 · 分区构件'
    scene.unit_settings.system='METRIC'
else:
    assert D.scenes.get('00 · R74.4 五山地形巡看') and D.scenes.get('春 · 五山')
    scene=D.scenes['00 · R74.4 五山地形巡看']
def child(parent,name):
    c=D.collections.new(name)
    parent.children.link(c)
    return c
top=child(base,'R76 · 五山分区')
sets={k:child(top,'R76 / '+n) for k,n in zones.items() if any(s['zone']==k for s in sites.values())}

if 'yanshan-liuyi' in sites and full:
    old=D.objects['六一 · 西看台']
    if (old.type!='MESH' or len(old.data.vertices)!=912 or
        not any('六一 · 运动场地' in c.name for c in old.users_collection)):
        raise RuntimeError('Unexpected legacy stand. Recheck placement.')
    old['R76_替换']='六一东侧新看台。原物保留在原集合，可取消隐藏回看。'
    old.hide_viewport=True
    old.hide_render=True


if full:
    if any(s['zone']=='songshan' for s in sites.values()):
        old_c=D.collections.get('B56 · 三角市菜档')
        if old_c is not None:
            old_c['R76_更新']='保留历史组件，現况商铺替换旧菜档'
            old_c.hide_render=True
            old_c.hide_viewport=True
    # Seasonal pairs share an XY trunk. Move both forms to the same new root.
    import numpy as np
    for record in json.loads((SRC/'adjustments.json').read_text())['trees']:
        if record['site'] not in sites:continue
        moved=0
        visited=set()
        for obj in D.objects:
            if not obj.name.startswith(record['mesh']+' ') or obj.type!='MESH':continue
            m=obj.data
            if m in visited:continue
            visited.add(m)
            points=np.empty((len(m.vertices),3),'f')
            m.vertices.foreach_get('co',points.ravel())
            mat=np.array(obj.matrix_world)
            xyz=points@mat[:3,:3].T+mat[:3,3]
            ids=np.flatnonzero(np.linalg.norm(xyz[:,:2]-record['from'],axis=1)<.06)
            for j in ids:
                points[j]=obj.matrix_world.inverted()@Vector(record['to'])
                moved+=1
            if len(ids):
                m.vertices.foreach_set('co',points.ravel())
                m.update()
        print('TREE',record['mesh'],moved,flush=True)
        if moved!=2:raise RuntimeError('Unexpected tree instance count')

def linear(c):
    x=c/255
    return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
def mix3(a,scale):
    return tuple(min(1.,max(0.,v*scale)) for v in a)+(1.,)
cache={}
def surface(key,label):
    metal=(key in ('steel','brass') or any(s in label for s in ('栏杆','铝框','铁架','排水管','钢柱','金属','不锈钢')))
    glass=key=='glass' or any(s in label for s in ('玻璃','窗玻','玻片')) and not any(t in label for t in ('窗框','框条','骨架','梁','压条','挂件','胶缝','胶条'))
    stone=key in ('concrete','plaster','granite','stone','brick','tile','asphalt','earth') or any(k in label for k in ('水泥','混凝土','水刷石','花岗岩','灰缝','勒脚','台阶','石墙','石材','砖面','铺地'))
    family='玻' if glass else '金' if metal else '砌' if stone else '木' if key=='wood' else '饰'
    if (key,family) in cache:return cache[key,family]
    mat=D.materials.new(f'分区材质 / {family} / {key}')
    cache[key,family]=mat
    albedo=tuple(linear(c) for c in color(key))
    mat.use_nodes=True
    mat.diffuse_color=mix3(albedo,1)
    N=mat.node_tree.nodes
    link=mat.node_tree.links.new
    bs=next(n for n in N if n.type=='BSDF_PRINCIPLED')
    bs.inputs['Base Color'].default_value=mat.diffuse_color
    bs.inputs['Roughness'].default_value=dict(玻=.15,金=.37,砌=.76,木=.55,饰=.56)[family]
    if family=='玻':
        bs.inputs['Transmission Weight'].default_value=.32
        bs.inputs['IOR'].default_value=1.51
        bs.inputs['Coat Weight'].default_value=.33
        bs.inputs['Coat Roughness'].default_value=.087
    if family=='金':bs.inputs['Metallic'].default_value=.63
    def node(key,x,y):
        v=N.new('ShaderNode'+key)
        v.location=(x,y)
        return v
    # Use unscaled site-local metres. Soil and building height corrections never stretch grain.
    tex=node('TexCoord',-1130,190)
    coarse=node('TexNoise',-886,340)
    coarse.inputs['Scale'].default_value=.83 if stone else 2.9
    coarse.inputs['Detail'].default_value=5.6
    coarse.inputs['Roughness'].default_value=.63
    link(tex.outputs['Object'],coarse.inputs['Vector'])
    tint=node('ValToRGB',-400,370)
    strength=.33 if family=='砌' else .14 if family=='木' else .07
    for el,pos,mul in zip(tint.color_ramp.elements,(.23,.75),(1-strength,1+strength*.6)):
        el.position=pos
        el.color=mix3(albedo,mul)
    link(coarse.outputs['Fac'],tint.inputs['Fac'])
    link(tint.outputs['Color'],bs.inputs['Base Color'])
    if family!='玻':
        fine=node('TexNoise',-850,-5)
        fine.inputs['Scale'].default_value=131 if family=='砌' else 222
        fine.inputs['Detail'].default_value=2.75
        fine.inputs['Roughness'].default_value=.58
        link(tex.outputs['Object'],fine.inputs['Vector'])
        height=node('Bump',-375,-180)
        height.inputs['Strength'].default_value=.25 if family=='砌' else .09
        height.inputs['Distance'].default_value=.0016 if family=='砌' else .00027
        link(fine.outputs['Fac'],height.inputs['Height'])
        link(height.outputs['Normal'],bs.inputs['Normal'])
    return mat

count=0
by_site={}
for sid,s in sites.items():
    x,y=s['xy']
    root=child(sets[s['zone']],'现场 / '+s['name'])
    obj=D.objects.new('基点 / '+s['name'],None)
    obj.empty_display_type='PLAIN_AXES'
    obj.empty_display_size=.32
    obj.location=x,y,s['z']
    obj['站点']=sid
    obj['底图编号']=str(s.get('pad') or '地表采样')
    obj['地坪']=s['z']
    obj['片区']=zones[s['zone']]
    if sid in meta:
        obj['依据']=json.dumps(meta[sid].get('links',[]),ensure_ascii=False)
        obj['待核']=json.dumps(meta[sid].get('estimate',[])+meta[sid].get('todo',[]),ensure_ascii=False)
    root.objects.link(obj)
    by_site[sid]=[0,0]
    for part in s['parts']:
        label=part['name']
        key=part['material']
        mesh=D.meshes.new(sid+' / '+label)
        pts=[(a-x,b-y,c)for a,b,c in part['verts']]
        mesh.from_pydata(pts,[],part['faces'])
        if mesh.validate(verbose=True):raise ValueError((sid,label,'Invalid mesh'))
        mesh.update()
        mesh.materials.append(surface(key,label))
        m=D.objects.new(sid+' / '+label,mesh)
        root.objects.link(m)
        m.parent=obj
        m['R76']=sid
        m['工种']=label
        m['本色']=key
        count+=1
        by_site[sid][0]+=1
        by_site[sid][1]+=sum(len(f)-2 for f in part['faces'])
        if part.get('radius',0)>0:
            bevel=m.modifiers.new('倒角','BEVEL')
            bevel.width=part['radius']
            bevel.segments=2
            bevel.limit_method='ANGLE'
            bevel.harden_normals=True
            bevel.use_clamp_overlap=True

if full and dest:
    # Keep original camera sets and season animations. Add one independent survey scene.
    scout=scene.copy()
    scout.name='00 · R76 分区骑行巡看'
    scout.animation_data_clear()
    for marker in list(scout.timeline_markers):
        scout.timeline_markers.remove(marker)
    scout.frame_start=1
    scout.frame_end=len(views)
    camset=child(scout.collection,'R76 · 走查相机')
    for i,(k,(label,(x,y),zz,v,lens))in enumerate(views.items(),1):
        name=f'分区 {i:02d} · {label}'
        data=D.cameras.new(name)
        data.lens=lens
        data.sensor_width=36.
        data.clip_start=.048
        data.clip_end=32000.
        cam=D.objects.new(name,data)
        camset.objects.link(cam)
        cam.location=(x,y,zz[1])
        cam.rotation_euler=Vector(v).to_track_quat('-Z','Y').to_euler()
        cam['走查编号']=k
        mark=scout.timeline_markers.new(name,frame=i)
        mark.camera=cam
        if i==1:scout.camera=cam
    B.window.scene=scout
    scout.frame_set(1)
    if B.screen:
        for area in B.screen.areas:
            if area.type=='VIEW_3D':
                area.spaces.active.region_3d.view_perspective='CAMERA'
                area.spaces.active.overlay.show_overlays=False
                area.spaces.active.shading.type='SOLID'
                area.spaces.active.shading.color_type='MATERIAL'
if dest:
    note=D.texts.new('R76 · 分区走查说明')
    note.write('R76 五山分区。所有新增构件保留独立网格与局部米制基点。\n')
    if full:note.write('在 00 · R76 分区骑行巡看 切换帧号切换机位。原场景与旧机位仍保留。\n')
    note.write('楼层与细部仅据可见面调整，未核对的背立面、地坪及内景请查看台账。\n')
    for i,(key,row) in enumerate(views.items(),1):note.write(f'{i:02}  {row[0]}  {key}\n')
    B.view_layer.update()
    B.preferences.filepaths.save_version=0
    result=bpy.ops.wm.save_as_mainfile(filepath=str(dest),check_existing=True,compress=False,relative_remap=True)
    if 'FINISHED' not in result:raise RuntimeError(result)
    (stage/(dest.stem+'.json')).write_text(json.dumps(dict(zones=len(sets),sites=by_site,objects=count,materials=len(cache),camera=len(views) if full else 0),ensure_ascii=False,indent=2))
print('ASSEMBLED',len(sets),len(sites),count,len(cache),flush=True)
