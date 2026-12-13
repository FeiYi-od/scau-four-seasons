# SPDX-License-Identifier: GPL-3.0-only
"""Editable Wushan landmark studies, Blender 5.x. Metric estimates from multiple views. No photographic textures.
Local metres, +X east, front faces -Y. Build functions return unparented objects.
Read research/architecture/建筑校勘.md for calibrated dimensions and assumptions.
"""
import bpy
from math import sin,cos,pi,atan2,sqrt,hypot
from mathutils import Vector
from random import Random
from array import array

def rgb(s):
    return tuple(((int(s[k:k+2],16)/255+.055)/1.055)**2.4 for k in (0,2,4))+(1.,)

# Albedo in sRGB, microfacet roughness, metalness and surface recipe.
palette={
 '朱陶面砖':('B85641',.72,0,'brick'),'黛红面砖':('A14737',.77,0,'brick'),
 '剁斧花岗石':('D4CAAF',.65,0,'stone'),'带锈石':('C6B390',.75,0,'stone'),'浮雕石':('DBCCB3',.58,0,'stone'),
 '基座花岗石':('969185',.7,0,'stone'),'花岗岩铺地':('ACAFAE',.64,0,'stone'),'石材分缝':('6C6555',.83,0,''),
 '走廊米白漆':('E9E5D8',.69,0,'plaster'),'乳白石漆':('D6CFBB',.67,0,'plaster'),
 '女儿墙收边':('B3B1A9',.5,.22,''),'空调机箱':('D8DAD7',.43,.18,''),
 '外墙铝板':('969794',.49,.23,'plaster'),'幕墙铝板':('665F59',.36,.4,''),
 '铝窗框':('838884',.34,.55,''),'香槟铝':('B4B09A',.31,.55,''),'黑色龙骨':('313538',.35,.38,''),
 '内衬阴影':('191C1C',.95,0,''),'密叶百叶':('B0A790',.82,0,''),'白百叶':('C5C6BF',.82,0,''),
 '玻璃':('446372',.094,.19,'glass'),'幕墙玻璃':('47616C',.06,.23,'glass'),
 '绿釉板瓦':('32614A',.32,.03,'tile'),'绿釉筒瓦':('427956',.24,.06,'tile'),
 '老化瓦':('407051',.4,.04,'tile'),'压脊瓦':('456F56',.29,.03,'tile'),
 '瓦底阴影':('293427',.86,0,''),'金漆':('E9BB5D',.38,.58,''),
 '不锈钢':('A8ADB1',.24,.76,''),'沟沿铁件':('575C58',.51,.56,''),
}

def material(key):
    name='五山 | '+key
    if bpy.data.materials.get(name):return bpy.data.materials[name]
    m=bpy.data.materials.new(name);m.use_nodes=True
    n=m.node_tree.nodes; l=m.node_tree.links
    p=next(t for t in n if t.type=='BSDF_PRINCIPLED')
    col,rough,metal,recipe=palette[key];c=rgb(col)
    m.diffuse_color=c; m.roughness=rough;m.metallic=metal
    p.inputs['Base Color'].default_value=c
    p.inputs['Roughness'].default_value=rough
    p.inputs['Metallic'].default_value=metal
    if not recipe:return m
    def node(kind,x,y,label=''):
        v=n.new('ShaderNode'+kind);v.location=(x,y);v.label=label;return v
    def mix(a,b,f,x,y,mode='MULTIPLY'):
        v=node('MixRGB',x,y);v.blend_type=mode
        for idx,k in [(0,f),(1,a),(2,b)]:
            if hasattr(k,'node'):l.new(k,v.inputs[idx])
            else:v.inputs[idx].default_value=k
        return v.outputs[0]
    def noise(pt,scale,x,y):
        t=node('TexNoise',x,y);t.inputs['Scale'].default_value=scale;t.inputs['Detail'].default_value=3.4
        l.new(pt,t.inputs[0]);return t.outputs[0]
    def vm(pt,op,val,x,y):
        a=node('VectorMath',x,y);a.operation=op;l.new(pt,a.inputs[0]);a.inputs[1].default_value=val;return a.outputs[0]
    def bump(data,dist,amt,x,y,normal=None):
        b=node('Bump',x,y);b.inputs['Distance'].default_value=dist;b.inputs['Strength'].default_value=amt
        l.new(data,b.inputs['Height'])
        if normal:l.new(normal,b.inputs['Normal'])
        return b.outputs[0]
    pt=node('TexCoord',-1790,0,'米制坐标').outputs['Object']
    normal=None
    if recipe=='glass':
        p.inputs['Transmission Weight'].default_value=.33
        p.inputs['IOR'].default_value=1.51
        p.inputs['Coat Weight'].default_value=.5
        p.inputs['Coat Roughness'].default_value=.056
        normal=bump(noise(pt,.64,-1000,0),.009,.26,-430,-60)
        l.new(normal,p.inputs['Normal']);return m
    if recipe=='brick':
        sep=node('SeparateXYZ',-1530,640)
        l.new(pt,sep.inputs[0]);ad=node('Math',-1390,680);ad.operation='ADD'
        for i in (0,1):l.new(sep.outputs[i],ad.inputs[i])
        comb=node('CombineXYZ',-1210,610)
        l.new(ad.outputs[0],comb.inputs[0]);l.new(sep.outputs[2],comb.inputs[1])
        br=node('TexBrick',-990,670,'错缝面砖')
        for k,v in [('Scale',1.),('Brick Width',.227),('Row Height',.067),('Mortar Size',.0035),('Mortar Smooth',.5),
                    ('Color1',c),('Color2',tuple(x*.735 for x in c[:3])+(1,)),('Mortar',rgb('985E4D'))]:br.inputs[k].default_value=v
        l.new(comb.outputs[0],br.inputs[0]);c=br.outputs[0]
        normal=bump(br.outputs[1],.003,.62,-740,365);normal.node.invert=True
    fine=noise(pt,154 if recipe=='stone' else 59,-1220,-600)
    streak=noise(vm(pt,'MULTIPLY',(3.1,3.1,.45),-1520,-110),1.85,-1230,-190)
    r=node('ValToRGB',-935,-155,'檐下水迹')
    r.color_ramp.elements[0].position=.26
    r.color_ramp.elements[0].color=rgb('9E8764' if recipe=='stone' else 'B4A999')
    r.color_ramp.elements[1].position=.56
    l.new(streak,r.inputs[0])
    c=mix(c,r.outputs[0],.51 if recipe=='stone' else .41,-626,30)
    if recipe=='stone':
        r=node('ValToRGB',-911,-513,'浅黄花岗岩晶粒')
        r.color_ramp.elements[0].color=rgb('625D52');r.color_ramp.elements[0].position=.31
        r.color_ramp.elements[1].position=.51;l.new(fine,r.inputs[0])
        c=mix(c,r.outputs[0],.65,-421,195)
    if recipe=='tile':
        p.inputs['Coat Weight'].default_value=.36
        p.inputs['Coat Roughness'].default_value=.22
    l.new(c,p.inputs['Base Color'])
    normal=bump(fine,.0017 if recipe!='tile' else .00045,.47,-400,-310,normal)
    l.new(normal,p.inputs['Normal'])
    l.new(mix((rough,)*3+(1,),fine,.2,-413,-658,'MIX'),p.inputs['Roughness'])
    return m

class Build:
    def __init__(self,name):
        self.name=name+'｜';self.obs=[];self.groups={};self.rand=Random(19091109)
        self.g('主体',.012)
    def g(self,s,bev=0):
        self.verts,self.faces,self.ids,self.smooth,self.mats=self.groups.setdefault((s,bev),([],[],array('i'),array('b'),{}))
    def face(self,v,mat,smooth=False):
        self.faces.append(v);self.ids.append(self.mats.setdefault(mat,len(self.mats)));self.smooth.append(int(smooth))
    def finish(self):
        for (s,bev),(verts,faces,ids,smooth,mats) in self.groups.items():
            if not verts:continue
            me=bpy.data.meshes.new(self.name+s);me.from_pydata(verts,[],faces)
            for key in mats:me.materials.append(material(key))
            me.polygons.foreach_set('material_index',ids);me.polygons.foreach_set('use_smooth',smooth)
            me.update();ob=bpy.data.objects.new(me.name,me);bpy.context.collection.objects.link(ob);self.obs.append(ob)
            if bev:
                b=ob.modifiers.new('边角磨圆','BEVEL');b.width=bev;b.segments=2;b.harden_normals=True
                b.limit_method='ANGLE';b.angle_limit=.69;b.use_clamp_overlap=False
        return self.obs
    def box(self,x,y,z,w,d,h,mat,angle=0):
        i=len(self.verts)
        u,v=w*.5,d*.5;t=h*.5
        if angle:
            c=cos(angle);s=sin(angle)
            pts=[(x+a*c-b*s,y+a*s+b*c) for a,b in ((-u,-v),(u,-v),(u,v),(-u,v))]
        else:pts=((x-u,y-v),(x+u,y-v),(x+u,y+v),(x-u,y+v))
        self.verts.extend((a,b,k) for k in (z-t,z+t) for a,b in pts)
        for f in ((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)):
            self.face(tuple(q+i for q in f),mat)
    def skin(self,rows,mat,smooth=False,loop=False,cap=False,rev=False):
        n=len(rows[0]);k=len(self.verts)
        for row in rows:self.verts.extend(row)
        for j in range(len(rows)-1):
            p=k+j*n
            for i in range(n if loop else n-1):
                a=p+i;b=p+(i+1)%n
                f=(a,b,b+n,a+n)
                self.face(f[::-1] if rev else f,mat,smooth)
        if cap:
            a=k+(len(rows)-1)*n
            self.face(tuple(range(k,k+n))[::-1],mat)
            self.face(tuple(range(a,a+n)),mat)
    def rod(self,p,q,r,mat,n=9,r2=None):
        a=Vector(p);b=Vector(q);v=(b-a).normalized()
        u=v.orthogonal().normalized();w=v.cross(u)
        co=[u*cos(i*2*pi/n)+w*sin(i*2*pi/n) for i in range(n)]
        self.skin([[tuple(c+d*o) for o in co] for c,d in [(a,r),(b,r if r2 is None else r2)]],mat,True,True,True)
    def stroke(self,pts,r,mat,n=7):
        if len(pts)<2:return
        pts=list(map(Vector,pts));rings=[]
        u=None
        for i,p in enumerate(pts):
            v=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
            if u is None:u=v.orthogonal().normalized()
            w=v.cross(u).normalized();u=w.cross(v)
            rings.append([tuple(p+(u*cos(2*pi*j/n)+w*sin(2*pi*j/n))*r) for j in range(n)])
        self.skin(rings,mat,True,True,True)
    def panel(self,polygon,y,d,mat):
        if sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(polygon,polygon[1:]+polygon[:1]))>0:polygon=polygon[::-1]
        self.skin([[(x,k,z) for x,z in polygon] for k in (y-d*.5,y+d*.5)],mat,False,True,True)
    def relief(self,x,y,z,axis,mat,r,turns=1.35,t=.0):
        pts=[]
        for i in range(30):
            a=t+turns*2*pi*i/29;rr=r*(1-.94*i/29)
            pts.append((x+(rr*cos(a) if axis==0 else 0),y+(rr*cos(a) if axis else 0),z+rr*sin(a)))
        self.stroke(pts,r*.098,mat)
