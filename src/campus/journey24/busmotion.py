# SPDX-License-Identifier: GPL-3.0-only
"""Southbound shuttle animation for W85 / W70 on Wushan_P.

Call animate(scene, first, last) after any animation stripping, using inclusive
frame numbers. The shared shuttle is rigged once and can be retimed/reused in
another season. The function returns the bus. It does not touch the camera,
timeline length, render settings, files, scan library or earlier bus study.
"""
from math import cos, sin, tau
import bpy
import bmesh
from mathutils import Vector as V

BUS='粤汉路 · 南向校巴'
AXLES=(-2.30,2.356)
RADIUS=.528
TRACK=1.135
RUN=9.
D=bpy.data

def _wheel_parts(mesh):
    # Connected components distinguish the side marker lights from the tyre:
    # the lamps lie inside the nominal wheel bounds but belong to the body.
    verts=mesh.vertices
    parent=list(range(len(verts)))
    def root(i):
        while i!=parent[i]:
            parent[i]=parent[parent[i]]
            i=parent[i]
        return i
    for edge in mesh.edges:
        a,b=edge.vertices
        parent[root(a)]=root(b)
    parts={}
    for i in range(len(parent)):
        parts.setdefault(root(i),[]).append(i)
    materials={root(f.vertices[0]):f.material_index for f in mesh.polygons}
    # Verify exactly the expected tyre, outer sidewall, rims, hub, port and
    # bolt count before changing the scene. The stationary arch is paint 5.
    sizes=sorted([108,108,636,96,360,64,64]+[20,14]*10)
    clusters={(x,s):[] for x in AXLES for s in (-1,1)}
    for ident,ids in parts.items():
        if len(ids) not in sizes or materials.get(ident) not in (0,1,2,6,14):
            continue
        a,b,c=zip(*(verts[i].co[:] for i in ids))
        x0=(min(a)+max(a))/2
        x=min(AXLES,key=lambda v:abs(v-x0))
        if abs(x0-x)>.23 or min(abs(y) for y in b)<1.065 or max(abs(y) for y in b)>1.325:continue
        if min(c)<-.055 or max(c)>1.005:continue
        clusters[x,1 if b[0]>0 else -1].append(ids)
    for parts in clusters.values():
        if sorted(map(len,parts))!=sizes:
            raise ValueError('Shuttle mesh differs from Wushan_P. Original bus left intact.')
    return clusters

def _rig(bus):
    if bus.get('校巴巡航版本')==1:
        wheels=sorted((o for o in bus.children if o.get('车轴位置')),key=lambda ob:ob.name)
        if len(wheels)!=4:raise ValueError('Incomplete shuttle rig')
        return wheels
    if bus.parent or bus.animation_data or bus.data.shape_keys or any(abs(s-1)>.00001 for s in bus.scale):
        raise ValueError('Expected the stationary, unparented R24 shuttle')
    mesh=bus.data
    components=_wheel_parts(mesh)
    owners={}
    raw={}
    for key,parts in components.items():
        x,s=key
        indices=[];co=[];facets=[];lookup={}
        for ids in parts:
            outer=len(ids)==108 and min(mesh.vertices[j].co.z for j in ids)<0
            # Align the 0.453 m hub with the 0.474 m outer tread. Without this,
            # the entire hub would orbit 21 mm away from the wheel axis.
            pivot=V((x,s*TRACK,.474 if outer else .453))
            for i in ids:
                owners[i]=key;lookup[i]=len(indices);indices.append(i)
                co.append(tuple(mesh.vertices[i].co-pivot))
        raw[key]=(co,facets,lookup)
    for f in mesh.polygons:
        key=owners.get(f.vertices[0])
        if key is None:continue
        _,facets,lookup=raw[key]
        facets.append((tuple(lookup[i] for i in f.vertices),f.material_index,f.use_smooth))
    shell=mesh.copy();shell.name='南向校巴 · 车身与驾驶室'
    bm=bmesh.new();bm.from_mesh(shell);bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm,geom=[bm.verts[i] for i in owners],context='VERTS')
    bm.to_mesh(shell);bm.free();shell.update()
    if len(shell.polygons)+sum(len(row[1]) for row in raw.values())!=len(mesh.polygons):
        raise ValueError('Shuttle split failed the polygon conservation check')
    bus.data=shell
    bus['校巴原位']=tuple(bus.location)
    bus['校巴原姿']=tuple(bus.rotation_euler)
    bus['校巴巡航版本']=1
    wheels=[]
    for (axle,s),(co,facets,_) in raw.items():
        label='南向校巴 · '+('前' if axle>0 else '后')+('左' if s>0 else '右')+'轮'
        m=D.meshes.new(label)
        m.from_pydata(co,[],[f[0] for f in facets])
        slots=sorted(set(f[1] for f in facets))
        for slot in slots:m.materials.append(mesh.materials[slot])
        m.polygons.foreach_set('material_index',[slots.index(f[1]) for f in facets])
        m.polygons.foreach_set('use_smooth',[f[2] for f in facets])
        m.update()
        wheel=D.objects.new(label,m)
        for c in bus.users_collection:c.objects.link(wheel)
        wheel.parent=bus;wheel.rotation_mode='XYZ'
        wheel['车轴位置']=(axle,s*TRACK,.474)
        wheels.append(wheel)
    # Restrict animated brake intensity to this bus, even if other vehicles
    # refer to the old material.
    for j,mat in enumerate(shell.materials):
        if mat and mat.name.endswith('/ 尾灯'):
            lamp=mat.copy();lamp.name='南向校巴 · 刹车灯'
            shell.materials[j]=lamp
            bus['制动灯槽']=j
            break
    return wheels

def _motion(u):
    # Enter in motion, cruise, progressively apply and release deceleration.
    # The integrated cubic speed curve has continuous acceleration at both
    # ends of the braking phase. Hold the endpoint for a short edit handle.
    entry=.395
    moving=.934
    t=min(1.,max(0.,u/moving))
    b=max(0.,(t-entry)/(1.-entry))
    travel=(t-(1.-entry)*(b**3-.5*b**4))/(.5*(1.+entry))
    remaining=RUN*max(0.,1.-travel)
    brake=6*b*(1-b)
    return remaining,.0019*brake,b

def animate(scene,first,last):
    """Rig and key the southbound shuttle. Repeating the call retimes this shot."""
    first,last=int(first),int(last)
    if last<=first:raise ValueError('last must follow first')
    bus=D.objects[BUS]
    if bus.name not in scene.objects:raise ValueError('Shuttle absent from requested season')
    wheels=_rig(bus)
    stop=V(bus['校巴原位'])
    pose=bus['校巴原姿']
    yaw=pose[2]
    axis=V((cos(yaw),sin(yaw),0))
    for obj in (bus,*wheels):
        if obj.animation_data:obj.animation_data_clear()
    lamp=None
    if '制动灯槽' in bus:
        tree=bus.data.materials[bus['制动灯槽']].node_tree
        if tree.animation_data:tree.animation_data_clear()
        lamp=tree.nodes.get('Principled BSDF').inputs['Emission Strength']
    # The roadway was verified at all four tyre paths, local elevation 0.116 m.
    # Key only the rigid body pitch. Counter-rotate and counter-translate the
    # wheels so braking dive cannot push the front tyres into the pavement.
    road_height=.116
    for frame in range(first,last+1):
        gap,dive,brake=_motion((frame-first)/(last-first))
        bus.location=stop-gap*axis
        bus.rotation_euler=(pose[0],pose[1]+dive,yaw)
        bus.keyframe_insert('location',frame=frame)
        bus.keyframe_insert('rotation_euler',index=1,frame=frame)
        turn=-gap/RADIUS
        # The outer tread is a 54-sided circumference in the original mesh.
        # Its lowest point moves by 0.89 mm between a facet and a vertex.
        vertical=RADIUS*cos((turn+tau/108)%(tau/54)-tau/108)
        h=road_height+vertical-stop.z
        for wheel in wheels:
            x,y,_=wheel['车轴位置']
            wheel.location=(cos(dive)*x-sin(dive)*h,y,sin(dive)*x+cos(dive)*h)
            wheel.rotation_euler.y=turn-dive
            wheel.keyframe_insert('location',frame=frame)
            wheel.keyframe_insert('rotation_euler',index=1,frame=frame)
        if lamp:
            t=min(1.,brake*24.)
            lamp.default_value=.32+2.05*t*t*(3.-2.*t)
            lamp.keyframe_insert('default_value',frame=frame)
    for obj in (bus,*wheels):
        obj.animation_data.action.name=obj.name+' · 驶近与缓刹'
    if lamp:tree.animation_data.action.name='南向校巴 · 刹车灯亮度'
    scene.frame_set(scene.frame_current,subframe=scene.frame_subframe)
    return bus
