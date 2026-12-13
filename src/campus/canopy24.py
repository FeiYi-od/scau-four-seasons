# SPDX-License-Identifier: GPL-3.0-only
"""Use the packed pinnate tree meshes for the distant flame-tree rows.
All 2,404 emitter positions and seasonal memberships are preserved. Summer
racemes are a second instanced mesh carried by the same points and transforms.
The botanical stand-in shares the scan without duplicating its 1.5M faces."""
import bpy
import numpy as np
from mathutils import Vector as V
from math import tau,cos,sin
import random
D=bpy.data

def points(m):
    a=np.empty((len(m.vertices),3),'f');m.vertices.foreach_get('co',a.ravel())
    return a

def blooms(source,mat):
    # Clustered inflorescences attached to actual twigs. Work in the scan's
    # unscaled local coordinates, so the emitter and all rotations coincide.
    mesh=source.data
    mid=np.empty(len(mesh.polygons),'i')
    mesh.polygons.foreach_get('material_index',mid)
    corners=np.empty(len(mesh.polygons),'i')
    mesh.polygons.foreach_get('loop_start',corners)
    idx=np.empty(len(mesh.loops),'i');mesh.loops.foreach_get('vertex_index',idx)
    xyz=points(mesh)
    p=xyz[idx[corners[mid==1]]]
    p=p[(p[:,2]>9.0)&(np.linalg.norm(p[:,:2],axis=1)>2.5)]
    rnd=random.Random(741)
    u=rnd.uniform
    v=[];f=[];ids=[]
    def add(pt):v.append(tuple(pt));return len(v)-1
    def face(index,*corners):f.append(corners);ids.append(index)
    def segment(a,b,w):
        d=(b-a).normalized()
        x=d.orthogonal().normalized()*w;y=d.cross(x)
        rows=[[add(pt+(x*cos(j*tau/3)+y*sin(j*tau/3))*s) for j in range(3)] for pt,s in ((a,1),(b,.57))]
        for j in range(3):face(0,rows[0][j-1],rows[0][j],rows[1][j],rows[1][j-1])
    for q in rnd.sample(range(len(p)),440):
        start=V(p[q]);axis=V((u(-.44,.44),u(-.44,.44),u(.54,1))).normalized()
        tip=start+axis*u(.174,.406)
        segment(start,tip,.013)
        for j in range(rnd.randint(5,9)):
            a=j*2.4+u(-.28,.28)
            d=V((cos(a),sin(a),u(.1,1.34))).normalized()
            end=tip+d*u(.077,.231)
            segment(tip,end,.005)
            x=d.orthogonal().normalized();y=d.cross(x)
            c=add(end);r=u(.062,.101);tone=rnd.choice([1,2,2,2,3,4,4])
            for k in range(5):
                a=k*tau/5+u(-.19,.19)
                t=(x*cos(a)+y*sin(a))*r
                w=d.cross(t)*.39
                m=end+t*.69+d*r*.36
                a0=add(m-w);b0=add(m+w);c0=add(end+t+d*r*u(.31,.69))
                face(tone,c,a0,b0);face(3 if k==0 else tone,a0,c0,b0)
    m=D.meshes.new('凤凰木 · 夏季枝端花序')
    m.from_pydata(v,[],f)
    for k in mat:m.materials.append(k)
    m.polygons.foreach_set('material_index',np.asarray(ids,'i'))
    m.polygons.foreach_set('use_smooth',np.ones(len(f),bool));m.update()
    ref=D.objects.new(m.name,m)
    D.collections['种植原型'].objects.link(ref)
    ref.hide_viewport=True;ref.hide_render=True
    return ref

def apply():
    src=D.objects['母株 全域 · 乔木 3']
    assert src.data==D.meshes['PH_jacaranda_tree_LOD1']
    xyz=points(src.data)
    flower=None
    count=0
    for i in range(4):
        for stage in ('绿','花'):
            ob=D.objects['全域 · flame%d %s'%(i,stage)]
            if ob.get('凤凰木细化')==24:continue
            mod=next(m for m in ob.modifiers if m.type=='NODES')
            g=mod.node_group.copy();mod.node_group=g
            sw=next((n for n in g.nodes if n.name=='五山 · 仅视口代理'),None)
            obj=sw.inputs['False'].links[0].from_node if sw else next(n for n in g.nodes if n.type=='OBJECT_INFO')
            if sw:
                # Match the proxy's dimensions to the new full-resolution tree.
                proxy=D.objects['全域 · 乔木 3'].modifiers['林分'].node_group.nodes['五山 · 预览母株']
                sw.inputs['True'].links[0].from_node.inputs['Object'].default_value=proxy.inputs['Object'].default_value
            ins=next(n for n in g.nodes if n.type=='INSTANCE_ON_POINTS')
            out=next(n for n in g.nodes if n.type=='GROUP_OUTPUT')
            old=obj.inputs['Object'].default_value
            if stage=='花' and flower is None:
                flower=blooms(src,[old.data.materials[k] for k in (0,5,6,7,8)])
            p=points(old.data)
            # Fit inside the former principal extents, with headroom for flowers.
            scale=np.minimum(p.min(0)[:2]/xyz.min(0)[:2],p.max(0)[:2]/xyz.max(0)[:2])
            scale=(*(.864*scale),.935*p[:,2].max()/xyz[:,2].max())
            obj.inputs['Object'].default_value=src
            mul=g.nodes.new('ShaderNodeVectorMath');mul.operation='MULTIPLY'
            mul.location=(27,-203);mul.inputs[1].default_value=scale
            link=g.links.new
            link(ins.inputs['Scale'].links[0].from_socket,mul.inputs[0])
            link(mul.outputs[0],ins.inputs['Scale'])
            ins.location=(293,160);out.location=(877,160)
            if stage=='花':
                pet=g.nodes.new('GeometryNodeObjectInfo');pet.inputs['Object'].default_value=flower
                pet.location=(-8,-444)
                add=g.nodes.new('GeometryNodeInstanceOnPoints');add.location=(290,-313)
                if sw:
                    show=g.nodes.new('GeometryNodeSwitch');show.input_type='GEOMETRY'
                    show.location=(93,-671)
                    link(sw.inputs['Switch'].links[0].from_socket,show.inputs['Switch'])
                    link(pet.outputs['Geometry'],show.inputs['False'])
                    link(show.outputs[0],add.inputs['Instance'])
                else:link(pet.outputs['Geometry'],add.inputs['Instance'])
                for k in ('Points','Scale','Rotation'):link(ins.inputs[k].links[0].from_socket,add.inputs[k])
                join=g.nodes.new('GeometryNodeJoinGeometry');join.location=(626,160)
                for node in (ins,add):link(node.outputs[0],join.inputs[0])
                link(join.outputs[0],out.inputs[0])
            ob['凤凰木细化']=24
            print('CANOPY24',ob.name,len(ob.data.vertices),scale,flush=True)
            count+=1
    return count
