# SPDX-License-Identifier: GPL-3.0-only
# -*- coding: utf-8 -*-
"""渲染脚本: blender -b jiaosan3-v16.blend -P render.py -- [shot ...] [--samples N] [--res WxH] [--save]"""
import bpy, sys, os, math
from math import radians, sin, cos, pi
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
output = os.path.dirname(bpy.data.filepath)
jpeg = False
samples, res, shots, save = 24, (900, 1200), [], False
i = 0
while i < len(argv):
    a = argv[i]
    if a == '--save':
        save = True; i += 1
    elif a == '--out':
        output = os.path.abspath(argv[i+1])
        i += 2
    elif a == '--jpeg':
        jpeg = True
        i += 1
    elif a == '--samples':
        samples = int(argv[i + 1]); i += 2
    elif a == '--res':
        res = tuple(int(x) for x in argv[i + 1].split('x')); i += 2
    else:
        shots.append(a); i += 1
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = samples
scene.cycles.use_denoising = True
scene.cycles.denoiser="OPENIMAGEDENOISE"
scene.cycles.denoising_use_gpu=True
scene.cycles.max_bounces = 6
scene.cycles.transmission_bounces = 6
scene.cycles.glossy_bounces = 4
scene.cycles.transparent_max_bounces = 8
scene.cycles.sample_clamp_indirect = 8.0
scene.render.resolution_x, scene.render.resolution_y = res
scene.render.resolution_percentage = 100
os.makedirs(output, exist_ok=True)
day = os.path.join(output, 'jiaosan3-v16-day.blend')
if save and os.path.exists(day):
    raise FileExistsError(day)
scene.render.image_settings.file_format = 'JPEG' if jpeg else 'PNG'
scene.render.image_settings.quality = 91
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = (d.type == 'OPTIX')
    scene.cycles.device = 'GPU' if any(d.use for d in prefs.devices) else 'CPU'
    print('Cycles',scene.cycles.device,[(d.type,d.name) for d in prefs.devices if d.use],flush=True)
except Exception as e:
    print('GPU setup failed:', e)
try:
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
except Exception as e:
    print('view:', e)

H = 3.93
Z = [i * H for i in range(7)]


def add_area(name, loc, size, energy, color=(1, 0.95, 0.88), size_y=None):
    if loc[0]>93:loc=(loc[0],loc[1]+6.71,loc[2])
    ld = bpy.data.lights.new(name, 'AREA')
    ld.energy = energy
    ld.color = color
    ld.size = size
    if size_y:
        ld.shape = 'RECTANGLE'
        ld.size_y = size_y
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    scene.collection.objects.link(ob)
    return ob


def aim(ob, target):
    d = Vector(target) - Vector(ob.location)
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def setup_lights():
    world = scene.world or bpy.data.worlds.new('Day')
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = next((n for n in nt.nodes if n.type == 'BACKGROUND'), None)
    if bg is None:
        bg = nt.nodes.new('ShaderNodeBackground')
        out = next((n for n in nt.nodes if n.type == 'OUTPUT_WORLD'), None) or nt.nodes.new('ShaderNodeOutputWorld')
        nt.links.new(bg.outputs[0], out.inputs['Surface'])
    bg.inputs['Strength'].default_value = 1.6
    # 渐变天空：地平线暖白 → 天顶偏蓝，地平线以下灰
    for nd in [n for n in nt.nodes if n.type in ('TEX_COORD', 'SEPARATE_XYZ', 'VALTORGB')]:
        nt.nodes.remove(nd)
    tc = nt.nodes.new('ShaderNodeTexCoord'); tc.location = (-900, -200)
    sep = nt.nodes.new('ShaderNodeSeparateXYZ'); sep.location = (-700, -200)
    ramp = nt.nodes.new('ShaderNodeValToRGB'); ramp.location = (-500, -200)
    nt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])
    nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
    el = ramp.color_ramp.elements
    el[0].position, el[0].color = 0.0, (0.60, 0.62, 0.64, 1)
    el[1].position, el[1].color = 0.65, (0.30, 0.47, 0.80, 1)
    mid = el.new(0.03); mid.color = (0.88, 0.90, 0.94, 1)
    nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    lights = []
    sd = bpy.data.lights.new('Sun', 'SUN')
    sd.energy = 1.28
    sd.angle = radians(29)
    sd.color = (1.0, 0.96, 0.9)
    so = bpy.data.objects.new('Sun', sd)
    so.rotation_euler = (radians(-49), 0, radians(-33))
    scene.collection.objects.link(so)
    lights.append(so)

    for j in range(6):
        for x,y in [(25,13.4),(25,31.5),(55,31),(55,13.5),(44,21),(65,21),(75,13.5),(75,31)]:
            L=add_area("天光反射",(x,y,j*H+3.3),3,88,(.95,.97,1))
        for x in (43.45,66.05,17.6):
            y=38 if x!=40.95 else 7
            L=add_area("梯厅",(x,y,j*H+3.4),1.6,88,(1,.97,.92))
    for j in range(1,6):
        for x,y,size,power in [(10.5,22.5,3,128),(13.21,22.5,1.80,57),(7.59,16.94,1.05,37),(7.59,28.06,1.05,37)]:
            add_area('西横廊',(x,y,j*H+3.08),size,power,(1,.97,.91))
    for j,x,y in [(2,34.8,6),(1,24,39),(2,74.65,38),(1,35.5,38.33),(1,105,24.3),(3,37,39),(4,74,6),(1,8,6)]:
        for dx in (-2.5,2.5):
            add_area('课室',(x+dx,y,j*H+2.75),3,145,(.95,.97,1))
        pass
    add_area("212 入口内侧",(104.69,23.62,H+3.32),2.5,302,(.92,.98,1))
    for j in range(6):
        for x,y in [(38,13.45),(15,13.45),(35,31.5),(74,31.5)]:
            add_area('廊灯',(x,y,j*H+3.29),3.6,67,(1,.97,.92))
    for x,y in [(55,22),(77,22),(25,22)]:
        add_area('天井',(x,y,22),9,1050,(1,.97,.91))
    for j in range(5):
        for x,y in [(76.8,13.8),(94,28),(98,27),(88,24)]:add_area('东厅反光',(x,y,j*H+3.04),3,109,(1,.96,.89))
    for x,y,h,p in [(44.0,9.81,3.01,495),(70.1,7.82,3.06,330),(98.94,32.51,2.78,59),(96.26,36.73,3.06,108),(101.45,29.54,3.07,132),(39.61,34.05,2.71,211),(70,33.83,2.98,188),(68,16.2,3.03,125)]:
        add_area('门厅反光',(x,y,H+h),1.66,p,(.91,.97,1))
    for x,y,h,p in [(65.56,29.46,3.06,67),(40.41,31.09,3.07,57),(35.1,28.62,2.8,180),(7,16,2.68,215)]:
        add_area('平台反光',(x,y,h),2.1,p,(.94,.98,1))
    add_area('西庭楼梯间',(17.6,9.82,3.44),1.22,128,(1,.96,.89))
    add_area('售货机内侧',(4.98,9.88,3.39),2.62,120,(.93,.96,1))
    add_area('架空停车区',(12.13,8.7,3.38),2.38,93,(.92,.95,1))
    add_area('梯间漫射',(43.45,42.41,5.49),2.23,98,(.95,.97,1))
    add_area('实验室门前',(63.11,7.24,3.31),2.68,380,(.97,1,.94))
    for xxx in (31.2,35.43,39.51):
        add_area('教室窗边',(xxx,42.89,H+3.26),2.86,102,(.91,.966,1))
    return lights

setup_lights()
scene.render.use_persistent_data=True
scene.cycles.diffuse_bounces=4
def shot(loc,target,lens=24,exp=0):
    return dict(loc=loc,target=target,lens=lens,exp=exp)
exec(open(os.path.join(HERE,'cameras.py'),encoding='utf-8-sig').read())
SHOTS={'P%02d'%i:shot(*v) for i,v in enumerate(VIEWS,1)}
SHOTS['site']=dict(loc=(61,32.4,180),target=(61,32.4,0),ortho=144)
SHOTS['desks']=shot((80.97,36.05,9.22),(77.86,38.61,8.59),32,.27)
SHOTS['P22-down']=shot((46.47,26.66,1.62),(44.36,27.42,-.18),16.1,.76)
SHOTS['P04-ground']=shot((82.56,28.32,1.58),(84.38,25.94,1.41),15.5,.71)
SHOTS['study']=shot((42.14,24.58,9.35),(44.74,20.17,8.57),28,.46)
SHOTS['plan']=dict(loc=(61,23,160),target=(61,23,0),ortho=138)
SHOTS['west']=dict(loc=(-3.65,22.5,10.4),target=(4,22.5,10.4),ortho=41, exp=.5)
SHOTS['west-plan']=dict(loc=(9,22.5,54),target=(9,22.5,0),ortho=30, exp=.3)
SHOTS['front']=shot((54.75,67,1.3),(54.75,37,10.6),20)
if not shots or shots==['all']:shots=list(SHOTS)
for s,cfg in SHOTS.items():
    cd=bpy.data.cameras.new(s)
    cam=bpy.data.objects.new('C_'+s,cd)
    scene.collection.objects.link(cam)
    cam.location=cfg['loc']
    cd.clip_end=700
    if 'ortho' in cfg:
        cd.type='ORTHO'
        cd.ortho_scale=cfg['ortho']
    else:cd.lens=cfg['lens']
    cam['exposure']=cfg.get('exp',0)
    aim(cam,cfg['target'])
    if s in ROLL:cam.rotation_euler.rotate_axis('Z',radians(ROLL[s]))
    if s=='P14':scene.camera=cam
scene.view_settings.exposure=SHOTS['P14']['exp']
if save:
    bpy.ops.wm.save_as_mainfile(filepath=day,compress=True)
sun=bpy.data.objects['Sun']
ramp=next(n for n in scene.world.node_tree.nodes if n.type=='VALTORGB')
defaults=[tuple(e.color) for e in ramp.color_ramp.elements]
folder=os.path.join(output,'preview' if res[0]<650 else 'renders')
os.makedirs(folder,exist_ok=True)
for s in shots:
    wide=s in ['west','P29','front','plan','site','desks','study']
    scene.render.resolution_x,scene.render.resolution_y=(res[1],res[0]) if wide else res
    sun.data.energy=7.0 if s=='P29' else 1.28
    sun.data.angle=radians(3 if s=='P29' else 29)
    sun.rotation_euler=(radians(-67),0,radians(-118)) if s=='P29' else (radians(-49),0,radians(-33))
    for j,e in enumerate(ramp.color_ramp.elements):
        e.color=[(.31,.52,.86,1),(.38,.64,.92,1),(.024,.21,.51,1)][j] if s=='P29' else defaults[j]
    scene.camera=bpy.data.objects['C_'+s]
    scene.view_settings.exposure=SHOTS[s].get('exp',0)
    scene.render.filepath=os.path.join(folder,s+('.jpg' if jpeg else '.png'))
    bpy.ops.render.render(write_still=True)
