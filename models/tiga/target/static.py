# SPDX-License-Identifier: GPL-3.0-only
import bpy, sys, os, math, collections
from pathlib import Path
from math import sin,cos,tau
src=Path(__file__).resolve().parent
sys.path.insert(0,str(src))
from forge import node,mat
import hull,turret,gear
(src.parent/'assets').mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
root=node('M1')
body=node('Hull',root)
tur=node('Turret',root,(.20,0,1.425))
q=hull.Surface()
hull.glacis(q)
hull.hatches(q,body)
for s in [-1,1]:
    hull.shields(body,s)
    hull.headlights(q,s)
    hull.towing(q,s)
hull.rear(q)
# Bridge the incomplete deck of the archived prototype.
for i in [-1,1]:
    q.box(-2.97,i*.748,1.443,1.42,1.313,.047,'shade',.01)
    q.box(-2.97,i*.748,1.469,1.339,1.259,.016,'dark')
    for j in range(21):
        q.box(-3.593+.062*j,i*.748,1.487,.027,1.236,.039,'paint')
    for j in range(3):
        q.box(-2.971,i*(.301+j*.445),1.504,1.377,.022,.013,'light')
    q.box(-2.966,i*1.57,1.45,1.391,.27,.032,'paint',.012)
q.finish('HullSkin',body)
def markings():
    # Narrow painted identification chevrons on opposite side plates.
    for c,s in [('R',-1),('L',1)]:
        skirt=bpy.data.objects['Skirt_'+c]
        mesh=bpy.data.meshes.new('Chevron_'+c)
        points=[(-.266,-.148),(0,.151),(.266,-.148),(.196,-.148),(0,.072),(-.196,-.148)]
        faces=[(0,1,4,5),(1,2,3,4)]
        mesh.from_pydata([(.558+x,s*1.8258,1.126+z) for x,z in points],[],[f if s>0 else f[::-1] for f in faces])
        mesh.materials.append(mat('white'));node(mesh.name,skirt,mesh=mesh)


markings()
turret.armor(tur);turret.gun(tur);turret.flanks(tur);turret.bustle(tur)
B=turret.Parts()
for x,y,r,z,k in turret.stations:
    B.tz(x,y,.929,.058,r+.087,'shade',32)
    B.tz(x,y,(z+.922)/2,z-.913,r+.036,'paint',32)
    B.tz(x,y,z,.032,r+.046,'light',32)
    B.tz(x,y,z+.023,.018,r,'dark',32)
    B.tz(x,y,z+.047,.045,r-.009,'paint',32)
    B.handle(x+.111,y,z+.068,.133,.043,'Y',.013)
    for j in range(8):
        a=tau*j/8
        con=turret.rz(a)
        B.box(x+cos(a)*r,y+sin(a)*r,z-.022,.095,.121,.091,'shade',.008,con)
        B.box(x+cos(a)*(r+.049),y+sin(a)*(r+.049),z-.02,.011,.102,.046,'glass',0,con)
    B.box(x-.233,y,z+.055,.084,.121,.033,'bolt',.004)
B.box(.468,-.641,1.048,.432,.463,.257,'paint',.04)
B.box(.699,-.641,1.048,.038,.411,.202,'dark',.02)
B.box(.723,-.641,1.048,.018,.367,.147,'glass',.013)
B.box(.502,-.641,1.189,.522,.494,.028,'light',.018)
B.finish('Cupolas',tur)
g=gear.build(body)
bpy.context.view_layer.update()
objects=[o for o in scene.objects if o.type=='MESH']
for name,n in collections.Counter(o.data.name for o in objects).items():
    print(name,n,len(bpy.data.meshes[name].loop_triangles),flush=True)
print('Total',sum(len(o.data.loop_triangles) for o in objects))
# Preserve visible silhouette features while lightening the buried track mechanisms.
def target(name):
    for pattern,budget in [('T156',111),('Suspension',580),('Roadwheel',1510),('Drive',2490),('Roller',170),('HullSkin',15400),('G02',3400),('G01',2300),('Ballistic',3110),('T04',2620),('T06',3160),('T08',2630),('T05',4350)]:
        if name.startswith(pattern):return budget
    return 5000
graph=bpy.context.evaluated_depsgraph_get()
cache={}
for o in objects:
    m=o.data
    if m in cache:o.data=cache[m];continue
    o.modifiers.clear()
    n=len(m.loop_triangles)
    if n>target(m.name):
        mod=o.modifiers.new('LOD','DECIMATE')
        mod.ratio=target(m.name)/n
        mod.use_collapse_triangulate=True
        graph.update()
        dec=bpy.data.meshes.new_from_object(o.evaluated_get(graph))
        o.modifiers.clear()
        cache[m]=dec;o.data=dec
for o in objects:o.select_set(True)
bpy.context.view_layer.objects.active=bpy.data.objects['HullSkin']
bpy.ops.object.join()
merged=bpy.context.object
merged.name='M1 · static'
merged.data.validate(clean_customdata=True)
merged.data.update()
merged.data.set_sharp_from_angle(angle=.64)
print('Joined',len(merged.data.loop_triangles),len(merged.data.vertices))
bpy.ops.export_scene.gltf(filepath=str(src.parent/'assets'/'target-m1.glb'),export_format='GLB',use_selection=True,
 export_yup=True,export_materials='EXPORT',export_animations=False,
 export_lights=False,export_cameras=False)
print('GLB bytes',(src.parent/'assets'/'target-m1.glb').stat().st_size)
