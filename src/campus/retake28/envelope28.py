# SPDX-License-Identifier: GPL-3.0-only
"""Selective replacement of the two folded screens, in local metric coordinates."""
import bpy
import math
import random
from mathutils import Vector
from collections import Counter
from array import array

NAMES=('主馆 · 竞赛 / 麦穗折面','西馆 · 游泳 / 麦穗折面')
# sRGB powder coat, nominal open area, roughness. The 023 / 024 exposures
# show bright opaque shoulders, a translucent field and several open bands.
STOCK=(('efeae2',.064,.295),('e4dacf',.17,.335),('d8cbbd',.258,.365),
       ('c7b7aa',.358,.39),('bbab9f',.438,.405))
PITCH=.032
Z=Vector((0,0,1))

def _metal(label,hexcode,rough,metal):
    mat=bpy.data.materials.new('28 · 三馆 / '+label)
    mat.use_nodes=True
    col=tuple(((c/255+.055)/1.055)**2.4 for c in bytes.fromhex(hexcode))+(1.,)
    mat.diffuse_color=col
    mat.metallic=metal
    mat.roughness=rough
    bs=mat.node_tree.nodes.get('Principled BSDF')
    for key,value in [('Base Color',col),('Roughness',rough),('Metallic',metal)]:
        bs.inputs[key].default_value=value
    return mat

def _sheet(i):
    tint,area,rough=STOCK[i]
    m=_metal('微孔铝板 %02d%%'%round(area*100),tint,rough,.415)
    nt=m.node_tree
    bs=nt.nodes.get('Principled BSDF')
    out=nt.nodes.get('Material Output')
    bs.location=(660,-70)
    bs.inputs['Coat Weight'].default_value=.135
    bs.inputs['Coat Roughness'].default_value=.275
    out.location=(1230,230)
    def put(sock,value):
        if isinstance(value,(int,float)):sock.default_value=value
        else:nt.links.new(value,sock)
    def node(typ,x,y):
        n=nt.nodes.new('ShaderNode'+typ)
        n.location=(x,y)
        return n
    def op(typ,x,y,*args):
        n=node('Math',x,y)
        n.operation=typ
        for j,value in enumerate(args):put(n.inputs[j],value)
        return n.outputs[0]
    def ramp(x,y,arg,a,b,lo,hi):
        n=node('MapRange',x,y)
        n.clamp=True
        for j,value in enumerate((arg,a,b,lo,hi)):put(n.inputs[j],value)
        return n.outputs[0]
    # UV is already measured along each inclined blade in units of the
    # horizontal pitch, with a vertical pitch of sqrt(3)/2. Offset odd rows.
    uv=node('UVMap',-2250,730)
    uv.uv_map='Perforation28'
    split=node('SeparateXYZ',-2030,720)
    put(split.inputs[0],uv.outputs[0])
    u,v=split.outputs[:2]
    row=op('FLOOR',-1840,700,v)
    off=op('MULTIPLY_ADD',-1650,700,row,.5,u)
    def square(arg,x,y):
        f=op('FRACT',x,y,arg)
        d=op('SUBTRACT',x+180,y,f,.5)
        return op('MULTIPLY',x+360,y,d,d)
    x2=square(off,-1460,710)
    y2=square(v,-1460,470)
    rr=op('MULTIPLY_ADD',-905,705,y2,.75,x2)
    radius2=area*math.sqrt(.75)/math.pi
    hole=ramp(-714,710,rr,.91*radius2,1.09*radius2,1.,0.)
    # Projected resolution drops at grazing incidence. Blend to the same mean
    # open fraction, including on the transparency branch, before aliasing.
    dist=node('CameraData',-1460,180).outputs['View Distance']
    geom=node('NewGeometry',-2030,-90)
    dot=node('VectorMath',-1800,-60)
    dot.operation='DOT_PRODUCT'
    put(dot.inputs[0],geom.outputs['Normal'])
    put(dot.inputs[1],geom.outputs['Incoming'])
    cos=op('ABSOLUTE',-1600,-90,dot.outputs['Value'])
    den=op('MAXIMUM',-1410,-90,cos,.12)
    depth=op('DIVIDE',-1190,165,dist,den)
    lod=ramp(-941,221,depth,5.,17.,1.,0.)
    delta=op('SUBTRACT',-471,702,hole,area)
    mean=op('MULTIPLY_ADD',-266,566,delta,lod,area)
    # The return at the edge of a punched hole obstructs shallow rays.
    edge=ramp(-707,101,cos,.065,.67,.35,1.)
    factor=op('MULTIPLY',29,511,edge,mean)
    # Large, quiet fluctuations in the powder coat instead of hammered noise.
    grain=node('TexNoise',-624,-350)
    put(grain.inputs['Vector'],geom.outputs['Position'])
    grain.inputs['Scale'].default_value=.86
    grain.inputs['Detail'].default_value=1.65
    bump=node('Bump',298,-410)
    put(bump.inputs['Height'],grain.outputs[0])
    bump.inputs['Strength'].default_value=.21
    bump.inputs['Distance'].default_value=.009
    put(bs.inputs['Normal'],bump.outputs[0])
    put(bs.inputs['Roughness'],ramp(-280,-225,grain.outputs[0],.25,.75,rough-.055,rough+.045))
    trans=node('BsdfTransparent',656,265)
    mix=node('MixShader',1000,238)
    for s,value in enumerate((factor,bs.outputs[0],trans.outputs[0])):put(mix.inputs[s],value)
    put(out.inputs[0],mix.outputs[0])
    m['pitch_mm']=PITCH*1000
    m['diameter_mm']=round(2000*PITCH*math.sqrt(radius2),2)
    return m

def _panels(obj):
    me=obj.data
    ids={i for i,m in enumerate(me.materials) if '浅香槟' in m.name}
    sheets=[f for f in me.polygons if f.material_index in ids]
    assert len(sheets)==(2610 if obj.name==NAMES[0] else 1950)
    bays=[]
    ignore=set()
    for k in range(0,len(sheets),30):
        first,second=sheets[k],sheets[k+15]
        # Original Fabric generator emits a face, six bar faces per course,
        # then three extruded trims. Preserve all other meshes and supports.
        for f in (first,second):
            assert all(me.polygons[f.index+j*7].material_index in ids for j in range(15))
            ignore.update(range(f.index,f.index+123))
        def pt(index,corner):return me.vertices[sheets[k+index].vertices[corner]].co.copy()
        bays.append((pt(0,0),pt(15,1),pt(14,3),pt(29,2),pt(0,1)))
    return me,bays,ignore

def _remesh(obj,parts,mats,seed):
    old,bays,ignore=parts
    rng=random.Random(seed)
    mesh=bpy.data.meshes.new(obj.name+' 28')
    verts=[];faces=[];indices=[];uv=array('f')
    for m in mats:mesh.materials.append(m)
    lookup={}
    def face(pts,idx,mapping=None):
        k=len(verts)
        verts.extend(pts)
        faces.append(tuple(range(k,k+len(pts))))
        indices.append(idx)
        if mapping is None:uv.extend([0.]*2*len(pts))
        else:uv.extend(mapping)
    for f in old.polygons:
        if f.index in ignore:continue
        if f.material_index not in lookup:
            lookup[f.material_index]=len(mesh.materials)
            mesh.materials.append(old.materials[f.material_index])
        face([old.vertices[j].co.copy() for j in f.vertices],lookup[f.material_index])
    # 5 edge return, 6 shadow gasket, 7 cap, 8 backing steel.
    def bar(a,b,w,h,idx):
        tangent=(b-a).normalized()
        side=tangent.cross(Z if abs(tangent.z)<.99 else Vector((1,0,0))).normalized()
        up=tangent.cross(side)
        ring=[side*(x*w*.5)+up*(y*h*.5) for x,y in ((-1,-1),(1,-1),(1,1),(-1,1))]
        low=[a+r for r in ring]
        high=[b+r for r in ring]
        face(low[::-1],idx);face(high,idx)
        for j in range(4):face((low[j-1],low[j],high[j],high[j-1]),idx)
    counts=Counter()
    minrise=99.
    def normal_rise(bay):
        a,b,c,d,oldtip=bay
        n=(b-a).cross(Z).normalized()
        return n,(oldtip-a).dot(n)
    normals=[normal_rise(q) for q in bays]
    min_fold=1.
    max_fold=0.
    for k,(a,b,c,d,oldtip) in enumerate(bays):
        out,rise=normals[k]
        axis=Z.cross(out)
        height=((c-a).z+(d-b).z)*.5
        def mitre(pt,neighbour,corner,offset):
            other=bays[neighbour][corner]
            if (pt-other).length>.005:return pt+out*offset
            back,projection=normals[neighbour]
            denom=axis.dot(back)
            if abs(denom)<.01:return pt+out*offset
            target=offset+(projection-rise if offset>0 else 0)
            delta=(target-back.dot(out)*offset)/denom
            if abs(delta)>1.75:return pt+out*offset
            return pt+out*offset+axis*delta
        # Unequal pleats seen between successive straight mullions in 023.
        frac=rng.uniform(.295,.705)
        min_fold=min(min_fold,frac)
        max_fold=max(max_fold,frac)
        tip=a.lerp(b,frac)+out*rise
        top=c.lerp(d,frac)+out*rise
        rows=max(4,round(height/.985))
        step=height/rows
        slope=min(step*.53,rise*.52)
        # A horizontal sill & continuous cap close the underside and head
        # between the straight line of the supports and the projecting tips.
        for left,right,z,thick,t in ((a,b,-.056,.125,0),(c,d,.055,.107,2)):
            p=mitre(left,k-1,t+1,rise+.115)
            q=mitre(right,(k+1)%len(bays),t,rise+.115)
            r=mitre(right,(k+1)%len(bays),t,-.195)
            s=mitre(left,k-1,t+1,-.195)
            low=[x+Z*(z-thick*.5) for x in (p,q,r,s)]
            high=[x+Z*thick for x in low]
            face(low[::-1],7);face(high,7)
            for j in range(4):
                face((low[j-1],low[j],high[j],high[j-1]),7)
            lip=out*.003+Z*(z-.031)
            bar(p+lip,q+lip,.022,.038,5)
        for low,high in ((a,c),(b,d)):
            # Each bay owns one half of the twin profiles flanking a dark joint.
            inside=axis*(1 if low is a else -1)
            if low is a:
                s=out*.072
                u=axis*.029
                face((low+s-u,low+s+u,high+s+u,high+s-u),6)
            offset=inside*.048+out*.054
            bar(low+offset,high+offset,.058,.058,5)
        # Steel chords behind the open portions, interrupted at the entrance.
        for t in ((.14,.47,.84) if rows>11 else (.22,.78)):
            x=a.lerp(c,t)-out*.42
            y=b.lerp(d,t)-out*.42
            bar(x,y,.106,.094,8)
            bar(x+Z*.42,y+Z*.42,.069,.054,8)
            for j in range(4):
                bar(x.lerp(y,j/4)+Z*(j%2*.42),x.lerp(y,(j+1)/4)+Z*((j+1)%2*.42),.048,.044,8)
        # Panel family varies by the fold, with quiet intervals around the
        # centre and higher open area at selected horizontal bands.
        phase=rng.randrange(2)
        strong=rng.random()<.51
        break_at=rng.choice((.39,.44,.5,.56))
        shoulder=rng.choice((.71,.77,.83))
        for half,(start,end,up0,up1) in enumerate(((a,tip,c,top),(tip,b,top,d))):
            along=end-start;along.z=0;along.normalize()
            normal=along.cross(Z)
            if not half:primary=rng.choices((1,2),(.66,.34))[0]
            base=3-primary if half and strong else primary
            def line(j):
                t=j/rows
                dy=slope if 0<j<rows else 0.
                p=start.lerp(up0,t)+Z*(dy*.5 if not half else -dy*.5)
                q=end.lerp(up1,t)+Z*(-dy*.5 if not half else dy*.5)
                return p+along*(.012 if half else .052),q-along*(.052 if half else .012)
            # Ridge folded nose, slender in elevation.
            if half==0:bar(tip,top,.035,.035,5)
            for j in range(rows):
                t=(j+.5)/rows
                idx=base
                if t>shoulder:idx=0 if (j+phase)%2 else 1
                elif t<break_at and (j+phase)%2:idx=rng.choice((3,4,4))
                elif t<break_at:idx=rng.choice((1,1,2))
                elif rng.random()<.11:idx=max(1,idx-1)
                counts[idx]+=1
                p,q=line(j);r,s=line(j+1)
                minrise=min(minrise,r.z-p.z,s.z-q.z)
                edge=Z*.025+normal*.002 if j else Z*.011
                corners=(p+edge,q+edge,s-Z*.011,r-Z*.011)
                mapping=[]
                for pt in corners:
                    mapping.extend(((pt-start).dot(along)/PITCH,(pt-start).z/(PITCH*math.sqrt(.75))))
                face(corners,idx,mapping)
                if j:
                    # Real recessed 22 mm joint with a highlight on each return.
                    x=p-normal*.014;y=q-normal*.014
                    face((x-Z*.012,y-Z*.012,y+Z*.012,x+Z*.012),6)
                    face((p-Z*.011,q-Z*.011,y-Z*.012,x-Z*.012),5)
                    face((x+Z*.012,y+Z*.012,q+Z*.011,p+Z*.011),5)
                    face((p+Z*.011,q+Z*.011,q+Z*.025+normal*.002,p+Z*.025+normal*.002),5)
    assert minrise>.1
    mesh.from_pydata(verts,[],faces)
    mesh.polygons.foreach_set('material_index',indices)
    layer=mesh.uv_layers.new(name='Perforation28',do_init=False)
    layer.uv.foreach_set('vector',uv)
    mesh.update()
    mesh['Envelope28']=True
    return mesh,dict(bays=len(bays),panels=sum(counts.values()),stock=dict(sorted(counts.items())),
        fold_range=[round(min_fold,3),round(max_fold,3)],
        min_edge_height=round(minrise-.022,3),faces=len(faces),previous_faces=len(old.polygons))

def apply():
    objects=[bpy.data.objects[name] for name in NAMES]
    if all(o.data.get('Envelope28') for o in objects):return {'already_applied':True}
    source=[_panels(o) for o in objects]
    mats=[_sheet(i) for i in range(len(STOCK))]
    mats.extend([_metal('折边银','d6cabe',.275,.58),_metal('竖向嵌缝','443c37',.57,.18),
                 _metal('上下收边','c1b9ae',.35,.51),_metal('内衬桁架','756f68',.5,.415)])
    result=[_remesh(o,s,mats,2823+i) for i,(o,s) in enumerate(zip(objects,source))]
    for o,(mesh,report) in zip(objects,result):o.data=mesh
    return {o.name:report for o,(_,report) in zip(objects,result)}
