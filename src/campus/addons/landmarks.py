# SPDX-License-Identifier: MIT
"""Export 19 editable landmark collections with campus coordinates intact.

Use Blender 5.2.2 LTS. Supply a local campus reconstructed from the terrain
scripts. The source is only read. No preview assets or external JSON required.

blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  -P src/campus/addons/landmarks.py -- --campus build/Wushan-R74.4.blend --out build/addons
"""
import argparse
import bpy, math, json, sys
from pathlib import Path
from mathutils import Vector

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--out', type=Path, required=True, help='Directory for the blend and object manifest')
parser.add_argument('--campus', type=Path, required=True, help='Reconstructed campus .blend, tested on R74.4')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
proj = args.out.expanduser().resolve()
source = args.campus.expanduser().resolve(strict=True)
out = proj / 'Wushan-Landmarks.blend'
manifest = proj / 'Wushan-Landmarks.json'
for path in (out, manifest):
    if path.exists():
        raise FileExistsError(f'Refusing to overwrite {path.name}. Select another --out directory.')
proj.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)

# Source collections are kept distinct, so each asset can be appended independently.
areas=[
 ('华农牌坊',['03　牌坊 · 茶山广场','茶山 · 额板与雀替复校'],lambda o:o.name.startswith('牌坊门｜'),(.28,-1,.32)),
 ('行政楼',['02　行政楼 · 稻香草海','行政楼 · 南向窗洞与幕墙'],lambda o:o.name.startswith('行政楼'),(.32,-1,.34)),
 ('图书馆总馆',['馆 · R57.1 南入口与其余立面','教学 · 中心区'],lambda o:'图书馆 · ' in o.name and '课间' not in o.name and '信息楼' not in o.name,(-.38,-1,.47)),
 ('红满堂',['红满堂'],None,(.32,-1,.48)),
 ('石坊钟亭',['石坊钟亭'],None,(.41,-1,.32)),
 ('老天文台',['十号楼 · 原天文台'],None,(.5,-1,.38)),
 ('华南农业博物馆',['十六号楼 · 华南农业博物馆'],None,(-.42,-1,.46)),
 ('五号楼 · 校史馆',['五号楼 · 校史馆','五山 · 近景修订'],lambda o:o.name.startswith('校史馆西廊') or '五号楼 · 校史馆' in [c.name for c in o.users_collection],(-1,-.36,.4)),
 ('二号楼 · 农林化学馆',['二号楼 · 农林化学馆'],None,(1,-.46,.4)),
 ('三号楼 · 农学馆',['三号楼 · 农学馆'],None,(-1,-.46,.47)),
 ('四号楼 · 理学院旧址',['四号楼 · 理学院旧址'],None,(.42,-1,.43)),
 ('狮头喷水池',['狮头喷水池'],None,(.25,-1,.54)),
 ('西南门与五山站 A 口',['西南门与棕榈道','五山站 A 口'],None,(.79,-1,.52)),
 ('综合体育馆与树伞广场',['01 西 · 游泳馆','02 中 · 竞赛馆','03 东 · 训练馆','04 步行系统','05 树伞广场','竞赛馆 · 28 西北入口','三馆 · C1 竞赛馆西北门 28','三馆 · 28 幕墙收边及踏步','三馆 · 28 波纹铝屋面与广场灯','三馆 · 28 连廊收边','三馆近景','泳馆 · 28 透光门厅与上悬扇'],None,(-.47,-1,.69)),
 ('宁荫湖拱桥',['05　宁荫湖 · 单孔拱桥'],None,(-.65,-1,.49)),
 ('教四钟楼与阶梯教室',['教四钟楼与阶梯教室','R60 · 泰山钟楼','教四庭院 ∙ 窗内与灯槽','四 · 阶梯地坪','四 · 石阶和环道','四 · 幕墙门窗','四 · 天花与吊装','四 · 后场与通道安全','四 · 黑板和三道银幕','四 · 配电、公告与空调','东圆台 · 青灰麻石 · 环壁与压顶','东圆台 · 弧廊两梯 · 收头与立柱','东圆台 · 双梯 · 水垢与侧石','东圆台 · 墙脚排水与石边','东圆台 · 环廊花池 · 贴边、剪枝和排水','教四南 · 东中西楼梯','教四南 · 后墙、转角与检修面','教四南 · 普通课室与次走廊']+[f'教四南 · 分段 {j}' for j in range(1,8)],None,(-.38,1,.45)),
 ('三角市综合楼',['B56 · 三角市综合楼','三角市 · 构造与檐底','三角市 · 上层视深及西翼'],None,(.48,-1,.48)),
 ('静思亭',['静思 · 01 台基与美人靠','静思 · 02 梁柱与弧檐','静思 · 03 琉璃筒瓦与滴水','静思 · 04 岁月'],None,(.51,-1,.42)),
 ('紫荆桥',['桥隧与快速路'],lambda o:o.name.startswith('紫荆桥 · '),(-.46,-1,.51)),
]
D=bpy.data
scene=next((s for s in D.scenes if s.name.startswith('00 · R74')), None)
if scene is None:
    raise ValueError('Expected an R74 campus scene. Pass the full campus to --campus, not the terrain study.')
print('Survey:',scene.name,flush=True)
bpy.context.window.scene=scene;scene.frame_set(1);bpy.context.view_layer.update()
report=dict(source=source.name,survey=scene.name,version=bpy.app.version_string,scenes=len(D.scenes),objects=len(D.objects),markers=len(scene.timeline_markers),unpacked_images=[im.name for im in D.images if im.source=='FILE' and not im.packed_file],libraries=len(D.libraries),external_media=[i.name for t in [D.fonts,D.sounds,D.movieclips,D.volumes,D.cache_files] for i in t if getattr(i,"filepath","") not in ("","<builtin>") and not getattr(i,"packed_file",None)],assets=[])
import collections,os
print('Source',report,flush=True)
print('File suffixes not present on disk',collections.Counter(Path(p).suffix[:12] for p in bpy.utils.blend_paths(absolute=True,packed=False,local=True) if p and not Path(p).exists()).most_common(8),flush=True)
paths=[p for p in bpy.utils.blend_paths(absolute=True,packed=False,local=True) if p and not Path(p).exists()]
weak=collections.Counter(os.path.normpath(bpy.path.abspath(ref.filepath)) for v in D.bl_rna.properties if v.type=='COLLECTION' for item in getattr(D,v.identifier) if (ref:=getattr(item,'library_weak_reference',None)))
print('Historical library references',sum(weak.values()),flush=True)
stale=collections.Counter(os.path.normpath(p) for p in paths)-weak
report['stale_weak_references']=len(paths)-sum(stale.values())
report['unresolved_other_paths']=sum(stale.values())
print('Historical paths',report['stale_weak_references'],'other paths',report['unresolved_other_paths'],flush=True)
assert report['libraries']==0 and not report['unpacked_images']
scenes=[]
for i,(name,collections,filt,direction) in enumerate(areas,1):
 key=f'{i:02d} · {name}'
 rec={'scene':key,'objects':[],'source_collections':collections,'omitted_hidden':[]}
 assets=set()
 for n in collections:
  if n not in D.collections:raise KeyError(n)
  for ob in D.collections[n].objects:
   if ob.type!='MESH' or ob in assets or (filt and not filt(ob)):continue
   if ob.hide_render:rec['omitted_hidden'].append(ob.name);continue
   assets.add(ob)
   rec['objects'].append(ob.name)
 assert assets,key
 report['assets'].append(rec)
names=sorted({name for rec in report['assets'] for name in rec['objects']})
matrices={n:D.objects[n].matrix_world.copy() for n in names}
print('Loading',len(names),'meshes',flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
D=bpy.data
with D.libraries.load(str(source),link=False,assets_only=False) as (a,b):
 assert set(names).issubset(set(a.objects))
 b.objects=list(names)
imported={o.name:o for o in b.objects}
assert set(names)==set(imported)
for rec,(_,_,_,direction) in zip(report['assets'],areas):
 key=rec['scene']
 name=key[5:]
 s=D.scenes.new(key) if scenes else bpy.context.scene;s.name=key;s.unit_settings.system='METRIC';scenes.append(s)
 s.render.engine='CYCLES';s.cycles.samples=24;s.cycles.use_denoising=True;s.cycles.device='CPU'
 s.render.resolution_x=1440;s.render.resolution_y=1000;s.render.resolution_percentage=100
 s.render.filepath='//'+key+'.png'
 s.render.image_settings.file_format='PNG'
 s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
 s.world=w=D.worlds.new(key+' · 天光');w.use_nodes=True
 bg=w.node_tree.nodes.get('Background');bg.inputs[0].default_value=(.63,.76,.82,1);bg.inputs[1].default_value=.78
 objgroup=D.collections.new(key);s.collection.children.link(objgroup)
 assets=[imported[n] for n in rec['objects']]
 for ob in assets:objgroup.objects.link(ob)
 extras=set()
 for ob in assets:
  while ob.parent:
   ob=ob.parent
   if ob.type=='EMPTY' and ob not in extras:
    extras.add(ob)
    objgroup.objects.link(ob)
 rec['controls']=sorted(o.name for o in extras)
 bpy.context.window.scene=s
 bpy.context.view_layer.update()
 errors=[o.name for o in assets if max(abs(v) for row in (o.matrix_world-matrices[o.name]) for v in row)>.005]
 print('Transforms',len(errors),errors[:3],flush=True)
 rec['transform_changes']=errors
 pts=[ob.matrix_world@Vector(pt) for ob in assets for pt in ob.bound_box]
 low=Vector(tuple(min(v[j] for v in pts) for j in range(3)));high=Vector(tuple(max(v[j] for v in pts) for j in range(3)))
 origin=(low+high)*.5
 objgroup.instance_offset=(origin.x,origin.y,low.z)
 objgroup.asset_mark();objgroup.asset_data.description='华农五山 · '+name+'，保留校园坐标'
 rec.update(low=tuple(low),high=tuple(high),mesh_objects=len(assets),vertices=sum(len(ob.data.vertices) for ob in assets))
 sketch=D.collections.new(key+' · 预览灯光和相机');s.collection.children.link(sketch)
 def new_object(data):
  o=D.objects.new(data.name,data);sketch.objects.link(o);return o
 sun=D.lights.new(key+' · 太阳','SUN');sun.energy=2.8;sun.angle=math.radians(4.5);sun.color=(1,.92,.83)
 so=new_object(sun);so.rotation_euler=Vector((.49,.64,-.92)).to_track_quat('-Z','Y').to_euler()
 camera=D.cameras.new(key+' · 轴测机位');camera.type='ORTHO';camera.clip_start=.04;camera.clip_end=2000
 cam=new_object(camera);s.camera=cam
 sight=Vector(direction).normalized()
 cam.rotation_euler=(-sight).to_track_quat('-Z','Y').to_euler()
 cam.location=origin+sight*max(15,(high-low).length*1.7)
 rot=cam.rotation_euler.to_matrix().transposed()
 p=[rot@(v-origin) for v in pts]
 dims=[max(v[j] for v in p)-min(v[j] for v in p) for j in range(2)]
 shift=Vector([(max(v[j] for v in p)+min(v[j] for v in p))*.5 for j in range(2)]+[0])
 cam.location+=rot.transposed()@shift
 camera.ortho_scale=max(dims[0],dims[1]*1.44)*1.15
 print(key,len(assets),[round(f,1) for f in high-low],flush=True)
bpy.context.window.scene=scenes[0]
for screen in bpy.data.screens:
 for area in screen.areas:
  if area.type=='VIEW_3D':
   space=area.spaces.active
   space.region_3d.view_perspective='CAMERA'
   space.overlay.show_overlays=False
   space.shading.color_type='MATERIAL'
   space.camera=scenes[0].camera
   space.clip_end=6000
bpy.context.view_layer.update()
bpy.data.orphans_purge(do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True,relative_remap=False)
bpy.ops.wm.open_mainfile(filepath=str(out),load_ui=True,use_scripts=False)
print('Reopened',len(bpy.data.objects),'objects',len(bpy.data.images),'images',len(bpy.data.libraries),'external libraries',flush=True)
assert not bpy.data.libraries and len(bpy.data.scenes)==len(report['assets'])
assert not [im for im in bpy.data.images if im.source=='FILE' and not im.packed_file]
for rec in report['assets']:
 s=bpy.data.scenes[rec['scene']]
 assert s.camera and set(o.name for o in s.objects if o.type=='MESH')==set(rec['objects'])
 assert bpy.data.collections[rec['scene']].asset_data
manifest.write_text(json.dumps(report,ensure_ascii=False,indent=2) + '\n', encoding='utf-8')
print('saved',out,out.stat().st_size,flush=True)
