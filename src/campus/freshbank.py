# SPDX-License-Identifier: GPL-3.0-only
"""Refresh only the ordinary water planes created by landscape.py.
In Blender, call build(shared_collection) after terrain import. No offline files.
Shallow water and clumps follow the actual mesh shoreline, not measured bathymetry
or surveyed planting. Keep the two seasonal studies completely separate.
"""
import bpy
from math import sin, cos, pi, hypot, ceil
from mathutils import Vector, kdtree
from pathlib import Path
from random import Random
import json
from archkit import rgb,Build,palette

TAG='风纹与浅岸'
HERE=Path(__file__).resolve().parent
LAKES={'泰山水面','鄱阳湖 · 西','鄱阳湖湿地','昭阳湖','竹园宾馆北侧水面','西湖','树木园池塘','北侧养殖水塘'}

def surface():
    m=bpy.data.materials.new('五山 / lake · 岸浅风纹')
    m.diffuse_color=rgb('364A40');m.use_nodes=True
    t=m.node_tree;t.nodes.clear()
    def node(name,x,y,label=''):
        a=t.nodes.new('ShaderNode'+name);a.location=x,y;a.label=label
        return a
    def put(n,k,v):
        if hasattr(v,'node'):t.links.new(v,n.inputs[k])
        else:n.inputs[k].default_value=v
    def mix(a,b,f,x,y,op='MIX'):
        n=node('MixRGB',x,y);n.blend_type=op
        for i,v in enumerate((f,a,b)):put(n,i,v)
        return n.outputs[0]
    def scale(p,v,x,y):
        n=node('VectorMath',x,y);n.operation='MULTIPLY';put(n,0,p);put(n,1,v)
        return n.outputs[0]
    def noise(p,f,d,x,y,speed=0):
        n=node('TexNoise',x,y)
        if speed:
            n.noise_dimensions='4D';w=n.inputs['W']
            for frame in (1,2929):
                w.default_value=frame*speed;w.keyframe_insert('default_value',frame=frame)
        put(n,'Vector',p);put(n,'Scale',f);put(n,'Detail',d);put(n,'Roughness',.52)
        return n.outputs['Fac']
    def ramp(source,colors,x,y):
        n=node('ValToRGB',x,y);put(n,0,source);r=n.color_ramp
        for i,(at,c) in enumerate(colors):
            elt=r.elements[i] if i<2 else r.elements.new(at)
            elt.position=at;elt.color=rgb(c)
        return n.outputs[0]
    def bump(p,d,s,x,y,normal=None):
        n=node('Bump',x,y);put(n,'Height',p);put(n,'Distance',d);put(n,'Strength',s)
        if normal is not None:put(n,'Normal',normal)
        return n.outputs[0]
    p=node('NewGeometry',-1520,80).outputs['Position']
    attr=node('Attribute',-1440,540,'随岸线变化的相对水深');attr.attribute_name=TAG
    deep=attr.outputs['Fac']
    ambient=noise(p,.041,3.75,-1210,225)
    hue=ramp(ambient,[(.22,'132C30'),(.78,'53604A'),(.51,'29423F')],-960,410)
    edge=ramp(ambient,[(.19,'35483A'),(.71,'887E55')],-960,730)
    tint=mix(edge,hue,deep,-580,570)
    # Two wind scales plus a softer reflected swell. Both samples are metric.
    chop=noise(scale(p,(.63,2.4,1),-1270,-385),1.64,2.5,-1050,-440,.012)
    wave=noise(scale(p,(.42,1.46,1),-1270,-115),.46,2.4,-840,-90,.0042)
    large=noise(scale(p,(.41,.97,1),-1270,-680),.123,2.02,-1020,-726,.0021)
    nr=bump(large,.34,.76,-621,-732)
    nr=bump(wave,.104,.76,-410,-275,nr)
    nr=bump(chop,.019,.73,-172,-405,nr)
    pr=node('BsdfPrincipled',170,250,'水面反射与透射')
    put(pr,'Base Color',tint);put(pr,'Metallic',0.0);put(pr,'IOR',1.333)
    put(pr,'Specular IOR Level',.74);put(pr,'Transmission Weight',.36)
    put(pr,'Roughness',mix((.028,)*3+(1,),(.157,)*3+(1,),wave,-141,106))
    put(pr,'Normal',nr)
    out=node('OutputMaterial',541,244);put(out,'Surface',pr.outputs[0])
    return m

def refine(o,mat):
    # Re-use original triangle boundaries, including islands. Shared midpoint
    # cache makes every adjacent pair split at the same position.
    me=o.data;vs=[v.co.copy() for v in me.vertices]
    pairs=set();pending=[]
    for f in me.polygons:
        p=tuple(f.vertices);pending.append(p)
        for a,c in zip(p,p[1:]+p[:1]):
            if (c,a) in pairs:pairs.remove((c,a))
            else:pairs.add((a,c))
    edge=[];samples=[]
    for i,j in sorted(pairs):
        a,c=vs[i],vs[j];l=(c-a).length
        if l<1e-5:continue
        edge.append((a,c,l))
        count=ceil(l/.36)
        samples.extend(a.lerp(c,k/count) for k in range(count))
    tree=kdtree.KDTree(len(samples))
    for i,v in enumerate(samples):tree.insert(v,i)
    tree.balance()
    mid={};faces=[]
    while pending:
        a,b,c=pending.pop()
        ab=(vs[a]-vs[b]).length_squared;bc=(vs[b]-vs[c]).length_squared;ca=(vs[c]-vs[a]).length_squared
        if max(ab,bc,ca)<3.2**2:
            faces.append((a,b,c));continue
        if bc>ab and bc>=ca:a,b,c=b,c,a
        elif ca>ab:a,b,c=c,a,b
        k=(a,b) if a<b else (b,a)
        if k not in mid:mid[k]=len(vs);vs.append((vs[a]+vs[b])*.5)
        u=mid[k];pending.extend([(a,u,c),(u,b,c)])
    mesh=bpy.data.meshes.new(o.name+' · 浅滩');mesh.from_pydata(vs,[],faces);mesh.materials.append(mat)
    attr=mesh.attributes.new(TAG,'FLOAT','POINT')
    attr.data.foreach_set('value',[1-(1-min(1.,tree.find(v)[2]/10.5))**1.75 for v in vs])
    mesh.update();o.data=mesh;o[TAG]=True
    if me.users==0:bpy.data.meshes.remove(me)
    return edge

def road_lines():
    data=json.loads((HERE/'geo/base.json').read_text())
    result=[]
    for q in data['roads']:
        radius=q.get('width_m',3)*.5+1.3
        for a,c in zip(q['xy'],q['xy'][1:]):
            x,y=a;u,v=c[0]-x,c[1]-y
            result.append((x,y,u,v,max(.0001,u*u+v*v),radius))
    return result

def cover(col,name,edge,roads):
    rng=Random('五山 · '+name);r=rng.uniform
    b=Build(name);b.g('散石与水生草带')
    start=min(a.x for a,c,l in edge)-10;end=max(a.x for a,c,l in edge)+10
    low=min(a.y for a,c,l in edge)-10;high=max(a.y for a,c,l in edge)+10
    near=[(x,y,u,v,d,w) for x,y,u,v,d,w in roads if min(x,x+u)<end and max(x,x+u)>start and min(y,y+v)<high and max(y,y+v)>low]
    def inroad(x,y):
        for a,c,u,v,d,w in near:
            k=min(1,max(0,((x-a)*u+(y-c)*v)/d))
            if (x-a-k*u)**2+(y-c-k*v)**2<w*w:return True
        return False
    def stone(x,y,size):
        a=r(0,pi);n=rng.randrange(5,9);z=r(-.39,-.29)
        shape=[(cos(a+j*2*pi/n)*r(.78,1.28),sin(a+j*2*pi/n)*r(.66,1.08)) for j in range(n)]
        rings=[[(x+u*size*s,y+v*size*s,z+h*size+r(-.047,.047)) for u,v in shape]
               for s,h in [(.77,-1.93),(1.,.08),(.61,r(.38,.64))]]
        b.skin(rings,rng.choice(['岸石灰','岸石湿','岸石褐']),False,True,True)
    def rush(x,y,size):
        z=-.57
        for i in range(rng.randint(6,10)):
            a=r(0,pi*2);w=r(.021,.052)*size;h=r(.61,1.38)*size
            k=r(.22,.87)*size;u,v=cos(a),sin(a)
            rows=[]
            for t,width in [(0,.77),(.38,1),(.72,.64),(1,.025)]:
                d=.039+k*t*t
                rows.append([(x+d*u+v*w*q*width,y+d*v-u*w*q*width,z+h*(1.46*t-.57*t*t)-.18*d) for q in [-1,1]])
            b.skin(rows,rng.choice(['水草青','水草嫩','水草绿']),True)
    wet=name in ('鄱阳湖湿地','树木园池塘','西湖','鄱阳湖 · 西')
    for a,c,l in edge:
        tangent=(c-a)/l;across=Vector((-tangent.y,tangent.x,0))
        # Earcut triangles have +Z winding. The left of each outer edge is wet.
        count=int(l/(7.3 if wet else 12.7)+rng.random())
        for j in range(count):
            p=a.lerp(c,(j+r(.13,.87))/count)
            if inroad(p.x,p.y):continue
            stony=rng.random()<.60
            length=r(1.2,3.78)
            for _ in range(rng.randint(4,11) if stony else 2):
                v=p+tangent*r(-length,length)+across*r(.03,.58)
                if not inroad(v.x,v.y):stone(v.x,v.y,r(.258,.762))
            s=r(.632,1.289)
            for _ in range(rng.randint(10,21) if wet else rng.randint(6,12)):
                v=p+tangent*r(-length,length)+across*r(.36,1.714)
                if not inroad(v.x,v.y):rush(v.x,v.y,s*r(.51,1.189))
    objs=b.finish()
    for o in objs:
        if o.name not in col.objects:col.objects.link(o)
        for c in list(o.users_collection):
            if c!=col:c.objects.unlink(o)
        o['依据']='按湖岸几何及道路净距推定散植，非实测植物点位'
    return objs

def build(parent_collection):
    targets=[o for o in bpy.data.objects if o.name in LAKES and o.type=='MESH' and not o.get(TAG) and
             len(o.data.materials)==1 and o.data.materials[0] and o.data.materials[0].name=='五山 / lake']
    if not targets:return []
    for key,c in [('岸石灰','766F5E'),('岸石湿','524D42'),('岸石褐','877B62'),('水草青','546533'),('水草嫩','87954D'),('水草绿','354F2B')]:
        palette[key]=(c,.72,0,'stone' if key.startswith('岸石') else '')
    mat=surface();roads=road_lines();out=[]
    for o in targets:
        edges=refine(o,mat)
        out.extend(cover(parent_collection,o.name,edges,roads))
    print('FRESHBANK',len(targets),sum(len(o.data.polygons) for o in targets),sum(len(o.data.polygons) for o in out),flush=True)
    return out
