# SPDX-License-Identifier: GPL-3.0-only
# Called after build or on the saved .blend. Render on the selected GPU only.
import bpy, sys, math
from mathutils import Vector
from pathlib import Path
if 'D' not in globals():D=Path(__file__).resolve().parent
OUT=D.parent
sc=bpy.context.scene
sc.render.engine='CYCLES'
pr=bpy.context.preferences.addons['cycles'].preferences
pr.compute_device_type='OPTIX';pr.refresh_devices()
for device in pr.devices:device.use=device.type=='OPTIX'
if any(i.use for i in pr.devices): sc.cycles.device='GPU'
print('Render hardware:',[x.name for x in pr.devices if x.use])
ultra='ultra' in sys.argv
hero=ultra or 'hq' in sys.argv
sc.cycles.samples=128 if hero else 6
sc.cycles.use_adaptive_sampling=True;sc.cycles.adaptive_threshold=.009 if hero else .09
sc.cycles.max_bounces=7;sc.cycles.use_denoising=True
if ultra:
    # Native 16K. Stream tiles and avoid full-size denoiser feature passes.
    sc.cycles.use_auto_tile=True
    sc.cycles.tile_size=1024
    sc.cycles.use_denoising=False
    sc.cycles.samples=192
    sc.cycles.adaptive_min_samples=24
    sc.cycles.adaptive_threshold=.009
    sc.render.image_settings.compression=30
# Metric bumps are applied only in the studio, leaving GLB materials portable.
for title, scale, height, strength in [
    ('Indigo • seat',1090,.00032,.45),('Marine • textured ABS',1580,.00013,.32),
    ('Soft grip',1370,.00018,.38),('Powder coat',1660,.00007,.25),
    ('Lagoon blue • enamel',940,.00004,.15),('Deep blue • sill',940,.00004,.15)]:
    m=bpy.data.materials.get(title)
    if not m:continue
    nodes=m.node_tree.nodes
    link=m.node_tree.links.new
    noise=nodes.new('ShaderNodeTexNoise')
    link(nodes.new('ShaderNodeTexCoord').outputs['Object'],noise.inputs['Vector'])
    noise.inputs['Scale'].default_value=scale
    noise.inputs['Detail'].default_value=2.0
    bump=nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value=strength
    bump.inputs['Distance'].default_value=height
    link(noise.outputs['Fac'], bump.inputs['Height'])
    link(bump.outputs['Normal'],nodes['Principled BSDF'].inputs['Normal'])
sc.view_settings.view_transform='AgX'
sc.view_settings.exposure=-.6
sc.view_settings.look='AgX - Medium High Contrast'
sc.world=bpy.data.worlds.new('Pearl');sc.world.use_nodes=True
sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.69,.81,1.,1)
sc.world.node_tree.nodes['Background'].inputs[1].default_value=.54
if 'Chinstrap' in bpy.data.objects:
    for obj in bpy.data.objects['Chinstrap'].children_recursive:obj.hide_render=True
bpy.ops.mesh.primitive_plane_add(size=1000)
base=bpy.context.object;ground=bpy.data.materials.new('Mineral');ground.use_nodes=True
ground.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.58,.66,.7,1)
ground.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.68
base.data.materials.append(ground)
def aim(o,v):
    o.rotation_euler=(Vector(v)-o.location).to_track_quat('-Z','Y').to_euler()
for xyz,w,h,energy,col in [
 ((2.8,.6,3.4),2.45,2.1,191,(1,.965,.92)),
 ((-2,1.2,2.3),2.4,1.3,125,(.77,.91,1)),
 ((-.9,-1.75,2.1),2.8,.38,145,(.86,.95,1)),
 ((.1,.45,4.3),2.2,1.6,135,(1,1,1)),
 ((1.3,-2,.85),1.1,.16,33,(1,.89,.78))]:
    bpy.ops.object.light_add(type='AREA',location=xyz)
    ob=bpy.context.object;ob.data.energy=energy;ob.data.shape='RECTANGLE'
    ob.data.color=col;ob.data.size=w;ob.data.size_y=h;aim(ob,(0,0,.52))
bpy.ops.object.camera_add()
cam=bpy.context.object;sc.camera=cam;cam.data.clip_start=.005
sc.render.image_settings.file_format='PNG' if hero else 'JPEG'
sc.render.image_settings.color_mode='RGB'
sc.render.image_settings.quality=94
sc.render.resolution_percentage=100
for name,xyz,target,lens in [
 ('蓝鲸号-整车',(2.47,1.62,1.39),(0,.03,.538),53),
 ('蓝鲸号-侧面',(2.76,-.31,1.08),(0,0,.542),51),
 ('蓝鲸号-车把',(.352,-.524,1.708),(0,.305,.947),42),
 ('蓝鲸号-车牌',(.008,.63,1.04),(0,.465,.796),45),
 ('蓝鲸号-扫码区',(.003,-.135,1.438),(0,.186,1.06),67),
 ('蓝鲸号-前篮',(.007,1.105,1.816),(0,.456,.846),52),
 ('蓝鲸号-后轮',(.518,-1.345,.963),(.016,-.433,.41),46),
 ('蓝鲸号-实拍角度',(.916,-.05,1.397),(0,-.251,.516),50),
 ('蓝鲸号-后侧',(-1.78,-1.81,1.33),(0,0,.528),46)]:
    if 'redo' in sys.argv and name in ['蓝鲸号-前篮','蓝鲸号-后轮']:continue
    if ultra:
        if name!='蓝鲸号-整车':continue
        name,xyz,target,lens='蓝鲸号-16K',(2.65,1.40,1.31),(0,.023,.542),47
    cam.location=xyz;aim(cam,target);cam.data.lens=lens
    sc.render.resolution_x=3840 if hero else 1056;sc.render.resolution_y=2560 if hero else 704
    if ultra:
        sc.render.resolution_x,sc.render.resolution_y=15360,8640
    sc.render.filepath=str((OUT if hero else D)/(name+('.png' if hero else '.jpg')))
    bpy.ops.render.render(write_still=True)
