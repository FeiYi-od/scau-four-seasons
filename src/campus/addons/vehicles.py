# SPDX-License-Identifier: MIT
"""Append the two repository originals into an editable, self-contained scene.

blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  -P src/campus/addons/vehicles.py -- --out build/addons
"""
import argparse
from pathlib import Path
import bpy, math, sys
from mathutils import Vector

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--out', type=Path, required=True, help='Output directory')
parser.add_argument('--models', type=Path, help='Repository models/ directory (autodetected by default)')
parser.add_argument('--preview', action='store_true', help='Also render a small PNG preview')
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
sources = {'blue':'xiaolan/blue.blend', 'yellow':'xiaohuang/yellow.blend'}
models = args.models or next((p/'models' for p in Path(__file__).resolve().parents
    if all((p/'models'/name).is_file() for name in sources.values())), None)
if models is None:
    raise FileNotFoundError("Use --models to point to this repository's models/ directory.")
models = models.expanduser().resolve()
for name in sources.values():
    if not (models/name).is_file():
        raise FileNotFoundError(f'Missing input in --models: {name}')
directory = args.out.expanduser().resolve()
directory.mkdir(parents=True, exist_ok=True)
out = directory/'Wushan-Vehicles.blend'
preview = directory/'Wushan-Vehicles.png'
if out.exists() or (args.preview and preview.exists()):
    raise FileExistsError('Output already exists. Select another --out directory.')

bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.name='车库 · 小蓝和小黄'
s.unit_settings.system='METRIC'
s.render.engine='CYCLES';s.cycles.samples=16;s.cycles.use_denoising=True
s.render.resolution_x=1400;s.render.resolution_y=885;s.render.resolution_percentage=100
s.world=bpy.data.worlds.new('摄影棚');s.world.use_nodes=True
bg=s.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value=(.72,.79,.9,1);bg.inputs[1].default_value=.53
def aim(ob,pt):ob.rotation_euler=(Vector(pt)-ob.location).to_track_quat('-Z','Y').to_euler()
for model,name,x,y,angle in [('yellow','小黄',-.77,.09,-126),('blue','小蓝',.68,-.09,-52)]:
 with bpy.data.libraries.load(str(models/sources[model]),link=False,assets_only=False) as (a,b):
  print('found',a.collections)
  b.collections=[next(k for k in a.collections if name in k)]
 g=b.collections[0];s.collection.children.link(g)
 pieces=list(g.all_objects)
 control=bpy.data.objects.new(name+' · 整车移动',None);control.empty_display_type='PLAIN_AXES';control.empty_display_size=.23
 g.objects.link(control)
 for o in pieces:
  if o.parent is None:
   o.parent=control
 control.location=(x,y,0);control.rotation_euler[2]=math.radians(angle)
 control['车头方向']='模型局部 +X，+Z 向上'
 control['用法']='移动或旋转本空物体，可一起移动整车。'
 g.asset_mark();g.asset_data.description=name+' · 可编辑原车，选择整车移动控制器移动。'
shop=bpy.data.collections.new('预览 · 灯光与相机');s.collection.children.link(shop)
def add(data,loc):
 o=bpy.data.objects.new(data.name,data);shop.objects.link(o);o.location=loc;aim(o,(0,0,.465));return o
m=bpy.data.meshes.new('摄影台');m.from_pydata([(-150,-150,-.001),(150,-150,-.001),(150,150,-.001),(-150,150,-.001)],[],[(0,1,2,3)])
floor=bpy.data.objects.new('哑光台面',m);shop.objects.link(floor)
mat=bpy.data.materials.new('青灰 · 哑光');mat.use_nodes=True;bs=mat.node_tree.nodes.get('Principled BSDF')
bs.inputs['Base Color'].default_value=(.45,.53,.49,1);bs.inputs['Roughness'].default_value=.95
floor.data.materials.append(mat)
for tag,loc,power,size,col in [('左后轮廓',(-2.1,-1.5,4.3),310,2.9,(1,.93,.80)),('柔光顶',(.7,2,2.9),215,2.4,(1,1,1)),('右前补光',(3.4,-1.2,1.9),110,2.1,(.86,.94,1))]:
 lamp=bpy.data.lights.new(tag,'AREA');lamp.energy=power;lamp.shape='DISK';lamp.size=size;lamp.color=col;add(lamp,loc)
camera=bpy.data.cameras.new('双车机位');camera.lens=69;camera.clip_start=.01;s.camera=add(camera,(0,-5.8,2.07))
s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
s.render.image_settings.file_format='PNG';s.render.filepath='//Wushan-Vehicles.png'
for screen in bpy.data.screens:
 for area in screen.areas:
  if area.type=='VIEW_3D':
   area.spaces.active.region_3d.view_perspective='CAMERA';area.spaces.active.overlay.show_overlays=False
   area.spaces.active.shading.color_type='MATERIAL'
bpy.context.view_layer.update()
bpy.data.orphans_purge(do_recursive=True)
print('library stubs',[(i.name,i.users) for i in bpy.data.libraries])
bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
bpy.ops.wm.open_mainfile(filepath=str(out),load_ui=False,use_scripts=False);s=bpy.context.scene
assert s.camera and len([o for o in s.objects if o.type=='EMPTY'])>=2
assert len(bpy.data.libraries)==0
for name in ('小蓝','小黄'):
    control = s.objects[name+' · 整车移动']
    assert control.type=='EMPTY' and len(control.children)>0
assert not [im for im in bpy.data.images if im.source=='FILE' and not im.packed_file]
print('Verified two editable vehicles:', len(s.objects), 'objects', out.name)
if args.preview:
    s.render.resolution_percentage=74
    s.cycles.samples=12
    s.render.filepath=str(preview)
    bpy.ops.render.render(write_still=True)
