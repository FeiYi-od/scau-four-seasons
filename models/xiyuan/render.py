# SPDX-License-Identifier: MIT
"""Generate a layered, packed architectural model, in metres: python render.py overall stage save"""
import json
import bpy, numpy as np, os, sys, math, tempfile
from pathlib import Path
from mathutils import Vector
from math import radians, sin,cos
root=Path(__file__).resolve().parent
src=root/'cache'
sys.path.insert(0,str(root))
v11='--v11' in sys.argv
detail=v11 or '--detail' in sys.argv
if detail:src=src/('v11' if v11 else 'detail')
dest=root/'output'
parts=json.loads((src/'parts.json').read_text('utf8'))
if os.getenv('PREVIEW'):dest=src/'preview'
dest.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.unit_settings.scale_length=1.0
collections={}
def layer(key):
    if key not in collections:
        c=bpy.data.collections.new(key)
        scene.collection.children.link(c)
        collections[key]=c
    return collections[key]
scene.render.engine='CYCLES'
scene.cycles.device='GPU'
pref=bpy.context.preferences.addons['cycles'].preferences
pref.compute_device_type=os.getenv('BACKEND','CUDA')
pref.refresh_devices()
for d in pref.devices:d.use=d.type==pref.compute_device_type
if not any(d.use for d in pref.devices):scene.cycles.device='CPU'
if os.getenv("CPU"):
    scene.cycles.device='CPU';scene.render.threads_mode='FIXED';scene.render.threads=9
    if os.getenv("PREVIEW"):dest=src/'preview'
scene.cycles.max_bounces=7
scene.cycles.diffuse_bounces=3
scene.cycles.glossy_bounces=3
scene.cycles.transparent_max_bounces=16
scene.cycles.use_denoising=True
if scene.cycles.device=='GPU' and pref.compute_device_type=='OPTIX':
    scene.cycles.denoiser='OPTIX'

scene.cycles.sample_clamp_indirect=8
scene.cycles.samples=int(os.getenv('SAMPLES','28'))
scene.cycles.use_adaptive_sampling=True
scene.cycles.adaptive_threshold=.035
scene.cycles.use_light_tree=True
scene.render.resolution_x=int(os.getenv('W','1600'))
scene.render.resolution_y=scene.render.resolution_x*9//16
scene.render.resolution_percentage=100
scene.render.use_persistent_data=True
scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=.36
scene.world=bpy.data.worlds.new('Sky')
scene.world.use_nodes=True
bg=scene.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value=(.22,.31,.47,1)
bg.inputs[1].default_value=.26
def mat(name,rough=.48,metal=0,texture=None,light=0,transparent=False,tiles=None,glass=False):
    m=bpy.data.materials.new(name);m.use_nodes=True
    tree=m.node_tree;new=tree.nodes.new;link=tree.links.new
    bs=tree.nodes.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=rough
    bs.inputs['Metallic'].default_value=metal
    if texture:
        tex=new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(src/texture),check_existing=True)
        color=tex.outputs['Color']
        link(tex.outputs['Alpha'],bs.inputs['Alpha'])
    else:
        a=new('ShaderNodeVertexColor');a.layer_name='Albedo'
        color=a.outputs[0]
    coord=new('ShaderNodeTexCoord').outputs['Object']
    if tiles:
        brick=new('ShaderNodeTexBrick');brick.offset=0
        brick.inputs['Scale'].default_value=1
        brick.inputs['Mortar Size'].default_value=tiles[2]
        brick.inputs['Mortar Smooth'].default_value=.68
        brick.inputs['Brick Width'].default_value=tiles[0]
        brick.inputs['Row Height'].default_value=tiles[1]
        brick.inputs['Color1'].default_value=(.98,.96,.94,1)
        brick.inputs['Color2'].default_value=(.86,.858,.85,1)
        brick.inputs['Mortar'].default_value=(.22,.197,.18,1)
        if name in ('Glazed brick','White dado'):
            geo=new('ShaderNodeNewGeometry')
            absn=new('ShaderNodeVectorMath');absn.operation='ABSOLUTE'
            link(geo.outputs['Normal'],absn.inputs[0])
            xyz=new('ShaderNodeSeparateXYZ');link(coord,xyz.inputs[0])
            n=new('ShaderNodeSeparateXYZ');link(absn.outputs[0],n.inputs[0])
            s=new('ShaderNodeMapRange');link(n.outputs[0],s.inputs[0])
            link(xyz.outputs[0],s.inputs['To Min']);link(xyz.outputs[1],s.inputs['To Max'])
            wall=new('ShaderNodeCombineXYZ');link(s.outputs[0],wall.inputs[0]);link(xyz.outputs[2],wall.inputs[1])
            coord=wall.outputs[0]
        link(coord,brick.inputs[0])
        mx=new('ShaderNodeMixRGB');mx.blend_type='MULTIPLY';mx.inputs[0].default_value=1
        link(color,mx.inputs[1]);link(brick.outputs[0],mx.inputs[2]);color=mx.outputs[0]
        bump=new('ShaderNodeBump');bump.inputs['Strength'].default_value=.21;bump.inputs['Distance'].default_value=.003
        link(brick.outputs[0],bump.inputs['Height']);link(bump.outputs[0],bs.inputs['Normal'])
    elif not texture and not glass and not light:
        noise=new('ShaderNodeTexNoise');link(coord,noise.inputs[0])
        noise.inputs['Scale'].default_value=159 if metal else 96
        noise.inputs['Detail'].default_value=2.1
        bump=new('ShaderNodeBump');bump.inputs['Distance'].default_value=.00045 if metal else .0015
        bump.inputs['Strength'].default_value=.165
        link(noise.outputs[0],bump.inputs['Height'])
        link(bump.outputs[0],bs.inputs['Normal'])
        if os.getenv('BEVEL') and name in ['Stainless','Chairs','Joinery','Stoneware']:
            bv=new('ShaderNodeBevel');bv.samples=2;bv.inputs['Radius'].default_value=.0034
            link(bump.outputs[0],bv.inputs['Normal']);link(bv.outputs[0],bs.inputs['Normal'])
    if glass:
        bs.inputs['Base Color'].default_value=(.18,.25,.27,1)
        bs.inputs['IOR'].default_value=1.49
        bs.inputs['Metallic'].default_value=.68
        # These are single thin panes, so air-to-glass Fresnel applies from
        # either side. Invert the apparent IOR on the back to compensate for
        # Cycles treating it as an exit from a solid block of glass.
        fr=new('ShaderNodeFresnel')
        ratio=new('ShaderNodeMath');ratio.operation='MULTIPLY_ADD'
        link(new('ShaderNodeNewGeometry').outputs['Backfacing'],ratio.inputs[0])
        ratio.inputs[1].default_value=1/1.51-1.51;ratio.inputs[2].default_value=1.51
        link(ratio.outputs[0],fr.inputs[0])
        mix=new('ShaderNodeMixShader');link(fr.outputs[0],mix.inputs[0])
        tr=new('ShaderNodeBsdfTransparent')
        tr.inputs[0].default_value=(.037,.53,.405,1) if glass=='jade' else (.565,.68,.71,1) if glass=='window' else (.954,.989,.981,1)
        link(tr.outputs[0],mix.inputs[1]);link(bs.outputs[0],mix.inputs[2])
        link(mix.outputs[0],tree.nodes.get('Material Output').inputs[0])
    else:
        link(color,bs.inputs['Base Color'])
        if light:
            link(color,bs.inputs['Emission Color']);bs.inputs['Emission Strength'].default_value=light
    return m
mats=[mat('Plaster'),mat('Stainless',.253,.83),mat('Chairs',.257,.045),mat('Joinery',.408,.03),
    mat('Stoneware',.184,.016,tiles=(.6,.6,.00245)),mat('Tubelights',light=9.8),
    mat('Clear glass',.069,glass=True),mat('Board',.375,texture='signs.png',light=.18),
    mat('Vinyl',.363,texture='signs.png',light=.32),mat('Front type',.368,texture='facade.png',light=.29),
    mat('Glazed brick',.345,.03,tiles=(.085,.115,.0017)),mat('Canopy',.378,.044),mat('Pale tile',.278,.01,tiles=(.6,.6,.0019)),
    mat('Timber',.32,.01,tiles=(2.46,.125,.0028)),mat('Dark glazing',.147,.54),mat('China',.186,.02),mat('Paving',.54,.03,tiles=(.39,.39,.0035)),
    mat('Facade glazing',.094,glass='window'),mat('Shade net',.83),mat('Roof',.92,tiles=(4.32,4.32,.008))]
mats.append(mat('Lake stair glass',.065,glass='jade'))
mats.extend([mat('Small paving blocks',.61,tiles=(.128,.128,.0034)),mat('Asphalt',.86),mat('Earth',.94),mat('Leaves and bark',.84)])
mats.extend([mat('Illuminated menus',.284,texture='facade.png',light=2.46),mat('White dado',.24,tiles=(.247,.308,.0027))])
if detail:
    import finishes,detail_render
    firstFine=len(mats)
    mats.extend(detail_render.surface_materials(src))
    panel=len(mats)
    mats.extend([mat('Menu colour',.41,light=.39),mat('Return sign',.29,light=1.34),
                 mat('Stair sign',.28,texture='facade.png',light=1.45)])
def mesh(file):
    v=np.fromfile(src/(file+'.bin'),np.float32).reshape(-1,3,10)
    k=np.rint(v[:,0,6]).astype('int32')
    p=v[:,:,:3];n=len(v)
    if detail:recipe,uvs=finishes.assign(file,v,parts,src)
    col=v[:,:,3:6].copy()
    if file=='floor':col/=255.
    if file=='floor':
        col[(k==2)&(np.ptp(col[:,0,:],axis=1)<.064)]*=.863
        col[(k==0)&(np.max(np.abs(p[:,:,2]-.063),axis=1)<.008)]*=.96
    matidx=np.zeros(n,dtype='int32')
    matidx[np.isin(k,[1,101])]=3
    matidx[np.isin(k,[2,145])]=1
    matidx[(k==2)&(np.ptp(col[:,0,:],axis=1)>.066)]=2
    matidx[(k==2)&(p[:,0,2]>.713)&(p[:,0,2]<.832)]=2
    matidx[(k==0)&(np.max(np.abs(p[:,:,2]-.063),axis=1)<.008)]=4
    matidx[np.isin(k,[12,139])]=5
    matidx[k==3]=2
    matidx[k==15]=6
    if v11:matidx[k==115]=6
    for code,name in [(146,'Lake stair glass'),(149,'Facade glazing'),(148,'Shade net'),(147,'Roof')]:
        matidx[k==code]=next(i for i,m in enumerate(mats) if m.name==name)
    for i in range(6):matidx[k==150+i]=21+i
    matidx[k==90]=7;matidx[k==91]=8;matidx[k==141]=9
    matidx[k==140]=10;matidx[k==142]=11;matidx[k==143]=12;matidx[k==144]=13
    matidx[np.isin(k,[6,106])]=14
    matidx[(k==100)&(p[:,0,2]>5.46)&(p[:,0,2]<6.08)&(col[:,0,0]>.76)]=15
    if detail:
        matidx[recipe>=0]=firstFine+recipe[recipe>=0]
        matidx[k==167]=panel
        matidx[k==168]=panel+1
        matidx[(k==141)&(col[:,0,1]<.142)&(col[:,0,0]<.5)]=panel+2
    labels=parts.get(file,[[0,'店招字画' if file=='signs' else '折叠遮阳篷']])
    # Split by construction group, then by floor. Objects share the same survey datum.
    centers=p[:,:,2].mean(axis=1)
    classes=np.digitize(centers,[-.14,4.89,9.83])
    if file=='floor':classes[centers>-.14]=1
    classes[(k==146)|(np.ptp(p[:,:,2],axis=1)>5.3)]=4
    for idx,(start,name) in enumerate(labels):
        stop=labels[idx+1][0] if idx+1<len(labels) else n
        if name.startswith(('场地','乔木')):
            make_part('07  乔木' if name.startswith('乔木') else '06  室外地形',name,p[start:stop],matidx[start:stop],col[start:stop],file,uvs[start:stop] if detail else None)
            continue
        for level,key in enumerate(['01  湖侧层','02  临路层','03  露台层','04  屋面','05  通高构件']):
            chosen=np.flatnonzero(classes[start:stop]==level)+start
            if not len(chosen):continue
            make_part(key,str(level+1)+'  '+name,p[chosen],matidx[chosen],col[chosen],file,uvs[chosen] if detail else None)
def make_part(key,name,p,matidx,col,file,tuv):
    n=len(p)
    data=bpy.data.meshes.new(name)
    # Share exact coincident vertices within a part, keeping per-corner colour and UV seams.
    points,indices=np.unique(p.reshape(-1,3),axis=0,return_inverse=True)
    data.vertices.add(len(points));data.vertices.foreach_set('co',np.ascontiguousarray(points).ravel())
    data.loops.add(n*3);data.loops.foreach_set('vertex_index',indices.astype('int32').ravel())
    data.polygons.add(n);data.polygons.foreach_set('loop_start',np.arange(0,n*3,3,dtype='int32'))
    for m in mats:data.materials.append(m)
    data.polygons.foreach_set('material_index',matidx)
    colors=np.ones((3*n,4),dtype='float32');colors[:,:3]=np.clip(col.reshape(-1,3),0,1)**2.18
    attr=data.color_attributes.new(name='Albedo',type='FLOAT_COLOR',domain='CORNER')
    attr.data.foreach_set('color',colors.ravel())
    if detail or file in ('building','signs'):
        uv=data.uv_layers.new(name='UVMap');coords=col[:,:,:2].copy();coords[:,:,1]=1-coords[:,:,1]
        if detail:
            use=(matidx>=firstFine)&(matidx<panel)
            coords[use]=tuv[use]
        uv.data.foreach_set('uv',np.ascontiguousarray(coords).ravel())
    data.update(calc_edges=True)
    ob=bpy.data.objects.new(name,data);layer(key).objects.link(ob)
    ob['图层']=key
for file in ['building','floor','fabric','signs']:mesh(file)
DX,DY=20.1018,-4.3559
def shift(p):return (p[0]+DX,p[1]+DY,p[2]+.063)
def step(u,v,z,*params):
    return (62.082815+.700815*(u-9.82)+.713343*(v-1.5),30.532335+.713343*(u-9.82)-.700815*(v-1.5),z,*((params[0]-45.51,*params[1:]) if params else ()))
def back(p):return (p[0],p[1]+2.72,*p[2:])
def lamp(name,pt,power,size,color=(1.,.966,.91),target=None,span=None):
    if name in ('Shop','Cooler aisle','Cash register','BBQ','Coolers','Stock room end','Facing shop'):
        def rotate(q):
            a,b=q[0]-38.53,q[1]-29.49
            return (38.53+.97437*a+.22495*b,32.21-.22495*a+.97437*b,q[2])
        pt=rotate(pt)
        if target:target=rotate(target)
    if name not in ('Tower','Court','Dining','Landing and wash counter','Dais','Lakeside'):
        pt=shift(pt)
        if target:target=shift(target)

    data=bpy.data.lights.new(name,'AREA')
    data.energy=power;data.size=size;data.color=color
    if span:data.shape='RECTANGLE';data.size_y=span
    o=bpy.data.objects.new(name,data);layer('灯光').objects.link(o);o.location=pt
    if target:o.rotation_euler=(Vector(target)-Vector(pt)).to_track_quat('-Z','Y').to_euler()
for x in [-32,-27,-22,-17,-12,-7,-2,3,8,13,18,23,28,33,38]:
    for y in (5.7,10.4,15.1,19.8,24.5,29.2,33.9,38.6):
        if y<10.5 and (x<6 or x>29) or y<19 and x<-8 or y>30 and (x<8 or x>24) or y>35 and x<13:continue
        lamp('Hall',(x,y,3.19 if y>=28 else 3.51),146 if y<27 else 115,2.1,(.93,.97,1.) if y<27 else (1.,.899,.737),span=1.06)
for i in range(8):
    lamp('Shop',(23.17+1.79*i,35.11-.404*i,3.223),49,.62,(.934,.96,1.))
for x in (23.88,25.69):
    for y in (34.36,35.4):lamp('Cooler aisle',(x,y,3.19),53,.59,(.885,.954,1.))
for x,y in [(13,37),(13.4,42),(16.5,45),(20.7,42.5),(19,38),(23,37)]:
    lamp('Counter return',(x,y,3.28),141,1.91,(1.,.94,.87))
for x in range(-35,12,4):
    lamp('Food spot',(x,30.52,2.376),38,1.23,(1.,.674,.413),span=.18)
for x in [-9,-5,-1,2]:
    for y in [13.4,16.3,19.14]:lamp('Court',(x,y,-.966),134,1.12)
for x in range(5,58,5):
    for y in [9.5,14,18,23,27]:
        if y<13 and (x>46 or x<8):continue
        lamp('Court',(x,y,-1.04),124,1.54)
for x in [20.5,25.7,28.43]:
    lamp('Entrance',(x,2.512,-1.15),182,1.578,(.92,.945,1.))
for x in [31,33]:
    for y in [1.76,3.66]:lamp('Court',(x,y,-1.51),98,.61,(.78,.94,1.))
for x in range(-5,36,3):
    lamp('Court',(x,26.93,-2.94),41,1.52,(.77,.94,1.),target=(x,28.49,-3.43),span=.31)
for x,y in [(40,22.88),(42.3,20.5)]:
    lamp('Court',(x,y,-1.8),138,1.15,(.777,.92,1.))
for x in [-12,-6,0,6,12,18,24,30,36,42]:
    for y in range(25,64,6):lamp('Dining',(x,y,9.14),257,1.8)
for x in [-13,-8,-4,0]:
    for y in [9,14,18]:
        for z in [-1.1,3.65,8.73]:lamp('Tower',(x,y,z),114,1.09)
for x in [-11.3,-14.8]:
    for y in [5.34,7.73]:lamp('Landing and wash counter',(x,y,-1.35),105,.69,(.96,.97,1.))
for x in [-11.3,-14.8,-17.6]:
    for y in [4.8,9.38,12.24,15.4]:
        for z in [-1.34,3.53,8.6]:lamp('Landing and wash counter',(x,y,z),77,.67,(.96,.97,1))
for x,y,z in [(38,24,3.2),(38,19,3.32),(39,29,3.33),(31,35,7.12),(30.2,41,7.15),(33,38,6.95),(37,38,6.88)]:
    lamp('Landing',(x,y,z),109,1.38)
for x in [38,43,48]:
    for y in [19,26,33,40]:lamp('Front',(x,y,4),154,2.1)
lamp('Doorway',(39.65,19.66,3.31),124,1.23,(1,.91,.84))
lamp('Sink',(40.07,19.43,2.64),56,1.41,(.78,.9,1.),(39.61,18.22,.69))
lamp('Cash register',(24.17,30.66,2.88),44,1.65,(1.,.897,.758),(23.24,33.66,1.39))
lamp('BBQ',(34.04,28.588,2.97),44,1.38,(1.,.769,.569),(34.26,29.12,.96))
lamp('Coolers',(25.35,34.81,2.656),28,2,(.803,.924,1.),(25.23,36.37,1.236))
lamp('Stock room end',(32.56,32.1,3.1),26,1.38,(.98,.946,.886))
lamp('Facing shop',(27,29,3.28),38,2.76,(.96,.93,.875),(29,32,1.5))
for p in [(11.87,-.13,3.31),(11.89,-4.53,3.35),(12,-8.92,4.53),(13.45,-3.89,6.68),(11.87,-9.51,7.75)]:lamp('Lakeside',step(*p),81,1.25)
for y in [13.8,17.8,20.8]:lamp('Dais',(-14.8,y,9.65),118,.84,(1,.85,.66),(-16.93,y,6.8))
for x in [-3,2,7,12,17]:
    for y in [14.6,18.3]:lamp('Lakeside',(x,y,3.51),153,1.35)
for x,y,z in [(33.6,37.2,6.91),(30.63,38.29,4.14),(35,37.87,6.92)]:lamp('Landing',(x,y,z),87,1.25)
# Separate display surface below the plinth. It is not part of the architecture.
base_mesh=bpy.data.meshes.new('背景')
base_mesh.from_pydata([(-500,-500,-5.28),(500,-500,-5.28),(500,500,-5.28),(-500,500,-5.28)],[],[(0,1,2,3)])
base_ob=bpy.data.objects.new('展台',base_mesh)
base_mat=bpy.data.materials.new('Warm grey')
base_mat.diffuse_color=(.65,.63,.59,1);base_mesh.materials.append(base_mat)
layer('展示底板').objects.link(base_ob)
camera=bpy.data.cameras.new('Eye');cam=bpy.data.objects.new('Eye',camera);scene.collection.objects.link(cam);scene.camera=cam
camera.clip_start=.035;camera.clip_end=400
camera.sensor_fit='HORIZONTAL';camera.sensor_width=36
sun=bpy.data.lights.new('Sun','SUN');sun.angle=.105
d=bpy.data.objects.new('Sun',sun);scene.collection.objects.link(d);d.rotation_euler=(.58,-.42,-.49)
poses={
 'shop':(26.24,23.61,1.5,19.4,-1.22,18.8),
 'cash':(25.54,32.043,1.545,-26,9,20.7),
 'square':(25.245,35.38,3.19,-105,41,19),
 'shelves':(27.1852,34.6375,2.97,141.08,32,16),
 'stock':(29.0523,33.7729,1.91,123,21,15.7),
 'stacks':(30.9989,32.3887,1.61,107.5,21,17),
 'benches':(16.25,34.55,2.22,76,20,21),
 'pair':(17.15,33.43,2.89,56.1,31,19),
 'gallery':(15.9,30.31,1.39,2,0,24.5),
 'turn':(18.31,30.28,1.49,25,0,22),
 'both':(19.36,27.122,1.46,7,0,20.2),
 'cool':(24.878,32.34,1.51,6,2,22),
 'depth':(26.44,28.01,1.525,-15.8,-1,22.7),
 'deep':(25.67,31.06,1.45,-14,3,22),
 'wide':(18.78,29.19,1.54,21,0,21.5),
 'counter':(23.13,35.74,1.51,179,12,21.4),
 'glass':(25.913,35.48,1.545,-67,3,21),
 'four':(29.8163,41.1028,6.579,13.384,12,19.5),
 'trough':(40.2365,19.94269,1.55,198.38,11,19.5),
 'seats':(5.36,25.61,1.36,112,4,23),
 'tables':(11.96,24.99,1.35,119,4,23),
 'bays':(2.51,29.18,1.59,-85,-2,23),
 'entrance':(43.98,24.82,1.59,-85,-2,21),
 'wash':(-10.74,7.32,1.49,-58,2,16,1),
 'balcony':(-10.15,8.93,1.49,54,-5,17),
 'portico':(40.598,20.337,1.41,-160,11,20.3),
 'wash1':(-10.75,12.37,-3.37,-90,-4,15.2),
 'open':(1.2,10.1,6.54,-77,5,20,1),
 'flight':(-10.99,7.88,6.6,-129,28,18,1),
 'column':(-10.69,24.64,1.21,62,-7,24),
 'queue':(-13.1,29.39,1.64,82,-3,24),
 'approach':(6.26,27.76,1.61,72,-2,25),
 'one':(-5,10.12,-3.189,1,2,22),
 'deck':(-8.57,9.54,6.59,58,11,23,1),
 'timber':(23.5,9.63,6.59,-68,12,23,1),
 'three':(25.5,40,6.58,-90,4,24),
 'reverse':(23.41,35.73,3.09,161,36,20.3),
 'view':(23.664,35.89,1.62,143,8,18),

 'aisle':(11.78,26.04,1.294,119,3,24.3),
 'facade':(54.31,22.69,1.57,-79.62,-7.5,24.6,1),
}
for key in list(poses):
    if key not in 'wash balcony wash1 open flight one deck timber three'.split():
        poses[key]=(*shift(poses[key][:3]),*poses[key][3:])
poses.update({
 'central':(37.4,19.99,1.58,-44,1.2,24),
 'four':step(10.08,-10.23,6.57,95,12,18),
 'flight':(-12.14,6.59,6.64,179,36,18,1),
 'landing':(-12.14,4.64,6.04,180,24,17.5,1),
 'halfturn':step(13.42,-3.44,4.93,-26,-2,17),
 'stage':(-3.2,17.7,6.62,-91,-3.6,24,1),
 'straight':(69,19.4597597,1.62,-90,-5,23,1),
 'street':(72,10,1.62,-63,-9,23,1),
 'court':(-4.22,-10.2,-3.05,-4,-12,20,1),
 'lobby':step(11.87,7.5,1.57,1,-4.8,20,1),
 'return':step(13.46,-9.42,3.25,184,-6,17),
 'exit':step(11.47,-8.52,6.57,-48,6,17),
 'lake':(-2.6,-22.9,-2.96,0,-10,22,1),
 'overall':(91,-116,90,-35,28,43,1),
 'north':(-102,148,78,133,26,41,1),
 'match':(*shift((-1.495,18.967,1.312)),115.97,.417,21.91),
 'hall':(*shift((.12,16.42,1.37)),108,3.3,19.1),
 'aisle':(*shift((1.77,29.34,1.55)),179,1.6,21),
 'line':(*shift((-12.73,24.09,1.37)),72.5,1.4,24),
 'entry':(*shift((28.17,23.82,1.52)),90,-1,22,1),
 'rows':(*shift((6.05,20.97,1.38)),42,1.4,22),
 'windows':(*shift((22.36,7.09,1.49)),255,7.4,19,1),
 'dining':(-6.73,14.19,-3.16,81,3,21),
 'third':(14.41,31.74,6.54,-9,2,21,1),
 'roof':(-126,-8,66,73,21.4,64,1),
 'arcade':(93,92,42,-122,23,29,1),
 'steps':step(11.34,-5,1.61,12,-12,16),
 'kiosk':(41.2,23.19,1.58,45,-1,19,1),
 'podium':(-2.09,-10.64,10.2,5,12,22,1),
 'round':(*shift((-25.78,17.83,2.321)),-56,18,18,1),
 'west':(*shift((-25.6,26.44,1.56)),-9,0,20),
 'wash1':(-10.72,5.56,-3.15,-68,3,18,1),
 'head':(52,-6,34,7.65,28.6,61,1),
 'vent':(59.74,23.23,1.74,-61,-7,30,1),
 'bend':(-6.5,-43.5,21,13.5,20,43,1),
})
poses['grill']=(51.67,20.82,1.58,45,-1,20.5)
for key in 'shop kiosk pair stock shelves'.split():
    if key in poses:poses[key]=back(poses[key])
def site(x,v,z,a,b,f):
    axes=json.loads((src/'plan.json').read_text('utf8'))['facade']['site']
    o=np.array(axes['origin'])
    up=axes['along']-o
    pos=o+x*(axes['across']-o)+v*up
    return (float(pos[0]),float(pos[1]),z,a+math.degrees(math.atan2(up[0],up[1])),b,f,1)
poses.update({
 'angle':(-2.24,9.1,1.56,67,-4.2,18,1),
 'service':(*shift((28.01,21.91,1.54)),144,4,20,1),
 'comparison':(*shift((24.53,28.06,1.565)),3,-1,17.6,1),
 'teaDoor':(-7.97,2.26,-3.18,-6,-31,13.37,1),
 'outside':(19.48,-28.14,-3.23,7,-8,21,1),
 'bow':(33,-40,12,-9,15,28,1),
 'pair':(*shift((23.19,35.55,1.59)),-36,-2,18),
 'locker':(*shift((16.97,37.93,1.49)),-12,-3,22),
 'shop':(*shift((23.12,28.39,1.59)),35,-1.5,18),
 'kiosk':(*shift((24.75,33.9,1.58)),22,0,18,1),
 'grill':(*shift((31.02,26.49,1.49)),29,-1,19,1),
 'shelves':(*shift((28.77,39.18,2.87)),153,35,17),
 'stock':(*shift((31.035,37.32,2.44)),128,32,17),
 'outsideSteps':site(1.14,-19.28,-3.42,4,-10,16.6),
 'terrain':site(27,-36,28,-31,34,29),
 'footpath':site(16.47,-7.59,-1.24,-28.5,-5.8,16.4),
 'roadway':site(16.19,-9.15,-1.6,-12,-7,18.8),
 'streetPhoto':(99.3,18.66,1.5,-87.57,-2.14,45.4,1),
 'sinkPhoto':(68.53,21.32,1.51,-122.6,-5.2,48,1),
 'shopWall':(27.92,2.88,-3.204,66.65,9.6,17.7,1),
 'porch':(58.12,14.681,1.59,-117.4,5.8,20.2,1),
 'wash':(-9.427,8.475,1.58,-90,2.2,15.85,1),
 'wash1':(-8.473,6.817,-3.145,-70.6,2,19,1),
 'recess':(-6.49,2.15,-3.31,-14,-17,14.6,1),
 'junction':(1.18,2.31,-3.198,8.6,-5,17.6,1),
 'leftHall':(8.414,13.14,-3.235,-72.5,-1,21.7,1),
 'rightShop':(21.17,3.419,-3.304,78.4,-6,20.45,1),
 'rightDoor':(25.44,.648,-3.21,61,-3,16.1,1),
 'posters':(66.81,19.618,3.79,-90.63,20,15.9,1),
 'stairHead':(64.25,9.723,1.62,-45.1,1.2,23.8,1),
 'rightHall':(27.032,10.376,-3.26,18,.77,19,1),
 'rightWindow':(20.96,13.94,-3.207,94,-1,19.8,1),
 'tea':(22.1,15.2,-3.436,-79,4,22,1),
 'stalls':(7.65,18.215,-3.318,37,-4,21,1)
})
if not detail:(src/'poses.json').write_text(json.dumps(poses))
def pose(key,render=True):
    x,y,z,a,b,f,*day=poses[key]
    layer('07  乔木').hide_render=key=='terrain'
    isday=bool(day)
    sun.energy=3.25 if isday else .012
    bg.inputs[0].default_value=(.744,.86,1.,1) if isday else (.069,.105,.171,1)
    woodland=key in ('footpath','roadway','outsideSteps')
    bg.inputs[1].default_value=1.21 if woodland else .65 if isday else .34
    if woodland:sun.energy=2.18
    scene.view_settings.exposure={'streetPhoto':-.67,'sinkPhoto':-.84,'shopWall':-1.08,'leftHall':-1,'rightShop':-.94,'rightDoor':-.94,'posters':-.66,'stairHead':-.61,'rightHall':-1.04,'recess':-.78,'junction':-.74,'rightWindow':-1.15,'porch':-.82,'terrain':-.45,'outsideSteps':-.62,'roadway':.06,'footpath':.14,'service':-.88,'tea':-1.09,'angle':-.53,'teaDoor':-.49,'outside':-.49,'stalls':-1.32,'match':-1.52,'hall':-1.54,'aisle':-1.42,'line':-1.41,'windows':-1.43,'rows':-1.56,'dining':-1.45,'entry':-.82,'overall':-.30,'north':-.30,'lobby':-.71,'lake':-.51,'straight':-.59,'street':-.58,'wash':-.89,'wash1':-1.22,'grill':-.8,'portico':-.79,'one':-1.55,'timber':.28,'three':-1.24}.get(key,-.22 if isday else -1.04)
    if key in ('overall','north'):
        aim=Vector((25,27,.9))-Vector((x,y,z))
        a=math.degrees(math.atan2(aim.x,aim.y))
        b=-math.degrees(math.asin(aim.z/aim.length))
        f=36 if key=="overall" else 34
    cam.location=(x,y,z);camera.lens=f
    a,b=radians(a),radians(b)
    cam.rotation_euler=Vector((sin(a)*cos(b),cos(a)*cos(b),-sin(b))).to_track_quat('-Z','Y').to_euler()
    scene.render.resolution_y=scene.render.resolution_x*(3 if key in ('match','streetPhoto','sinkPhoto','rightShop','teaDoor','rightWindow','stalls','tea','rightHall') else 9)//(4 if key in ('match','streetPhoto','sinkPhoto','rightShop','teaDoor','rightWindow','stalls','tea','rightHall') else 16)
    if not render:return
    scene.render.filepath=str(dest/(key+'.png'))
    print('render',key,flush=True);bpy.ops.render.render(write_still=True)
if detail:detail_render.run(globals())
for key in ([] if detail else sys.argv[1:]):
    if key=='save':
        scene.render.filepath='//西园渲染.png'
        bpy.context.preferences.filepaths.save_version=0
        cameras=bpy.data.collections.new('西园机位')
        scene.collection.children.link(cameras)
        for key in 'terrain streetPhoto sinkPhoto shopWall recess junction leftHall rightShop rightDoor posters stairHead rightHall rightWindow footpath roadway porch angle comparison locker outside bow service teaDoor tea stalls outsideSteps landing return arcade match roof aisle line entry rows windows dining third overall lake court flight balcony wash street lobby steps halfturn exit four stage deck central hall shop kiosk pair shelves stock round west wash1 bend head grill vent straight'.split():
            pose(key,False)
            other=cam.copy()
            other.data=camera.copy();other.name='XY • '+key
            cameras.objects.link(other)
        pose('overall',False)
        for area in bpy.context.screen.areas if bpy.context.screen else []:
            if area.type=='VIEW_3D':
                v=area.spaces.active
                v.region_3d.view_perspective='CAMERA'
                v.shading.color_type='VERTEX'
                v.overlay.show_overlays=False
        # Reference edges can be enabled separately and snapped to in Edit mode.
        S=json.loads((src/'plan.json').read_text('utf8'))['survey']
        for a,b in [('A','B'),('A','C'),('E','D')]:
            m=bpy.data.meshes.new(a+b)
            m.from_pydata([(*S[a],11.3),(*S[b],11.3)],[(0,1)],[])
            obj=bpy.data.objects.new('控制线 '+a+b+' · '+str(round(math.dist(S[a],S[b])))+' m',m)
            obj.show_in_front=True;obj.hide_render=True
            layer('00  地图量距').objects.link(obj)
        layer('00  地图量距').hide_viewport=True
        scene['单位']='m'
        scene['基准']='临街层 ±0.00，湖侧主地坪 -4.70，露台 +5.00。'
        scene['依据']='三条边按用户地图量距。转角、柱距、楼层高度均按照片推定。后场仅建推定结构。'
        scene.render.resolution_x=1920
        scene.render.resolution_y=1080
        scene.cycles.samples=64
        scene.cycles.device='CPU'
        scene.render.use_persistent_data=False
        bpy.ops.file.pack_all()
        for img in bpy.data.images:
            if img.packed_file:img.filepath_raw='//'+img.name
        bpy.ops.wm.save_as_mainfile(filepath=str(dest/'Xiyuan.blend'),compress=True)
    else:pose(key)
