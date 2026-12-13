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

def roof(m,x,y,z,w,d,h,ridge,overhang=.45,gate=False):
    """Make a ceramic tile assembly: parallel cap rolls terminate on the four hips.
    Gate bays get separately lapped barrel tiles. Gable ridge has two gable returns.
    """
    a=w*.5;b=d*.5;u=ridge*.5
    def pos(side,s,t):
        if side%2==0:xx,yy=s,-b*(1-t)
        else:xx,yy=a-t*(a-u),s
        if side>=2:xx,yy=-xx,-yy
        flare=(abs(xx)/a*abs(yy)/b)**6
        return (x+xx,y+yy,z+h*(.62*t+.38*t*t)+overhang*flare)
    def extent(side,t):
        return a-t*(a-u) if side%2==0 else b*(1-t)
    inc=.235 if gate else .265
    for side in ([0,2] if gate else range(4)):
        N=max(8,round(extent(side,0)*2/inc))
        m.g('屋面板与檐口')
        rows=[]
        for j in range(11):
            t=j/10*.99999
            rows.append([pos(side,extent(side,t)*(k*2/N-1),t) for k in range(N+1)])
        m.skin(rows,'绿釉板瓦',True)
        def down(a,s):return (a[0],a[1],a[2]-s)
        fascia=.14 if gate else .29
        m.skin([[down(p,fascia) for p in rows[0]],rows[0]],'乳白石漆')
        m.skin([[down(p,fascia) for p in r] for r in rows],'走廊米白漆',False,False,False,True)
        m.g('筒瓦与瓦当')
        for k in range(N):
            s=extent(side,0)*((k+.5)*2/N-1)
            stop=1 if gate else min(1,(a-abs(s))/(a-u)) if side%2==0 else 1-abs(s)/b
            if stop<.008:continue
            r=.079 if gate else .076
            mat=m.rand.choices(['绿釉筒瓦','老化瓦','绿釉板瓦'],weights=[7,2,1])[0]
            if gate:
                # Linked overlapping cylinders, with flared lips and shadows at laps.
                count=round(b/.2)
                points=[]
                for j in range(count):
                    for dt,sz in ((0,1),(.11,1),(.18,.91),(.999,.87)):
                        xx,yy,zz=pos(side,s,(j+dt)/count)
                        points.append([(xx+cos(k*pi/7)*r*sz,yy,zz+sin(k*pi/7)*r*sz) for k in range(8)])
                m.skin(points,mat,True,rev=side==0)
            else:
                # The upper course overlaps the lower one. The overlap flares at the mouth.
                count=max(1,round(stop*hypot(b if side%2==0 else a-u,h)/.348))
                rr=Random(int(81901*x+7113*y)+side*11713+k*83)
                for j in range(count):
                    strip=[]
                    gauge=rr.uniform(.97,1.025)
                    for dt,sz in ((-.007,1.06),(.052,1.076),(.113,.958),(1.,.881)):
                        xx,yy,zz=pos(side,s,stop*(j+dt)/count)
                        rad=sz*r*gauge
                        strip.append([(xx+(cos(q*pi/5)*rad if side%2==0 else 0),yy+(cos(q*pi/5)*rad if side%2 else 0),zz+sin(q*pi/5)*rad) for q in range(6)])
                    enamel=mat if rr.random()<.78 else rr.choice(['老化瓦','绿釉板瓦','绿釉筒瓦'])
                    m.skin(strip,enamel,True,rev=side<2)
            xx,yy,zz=pos(side,s,0);vx=(0,1,0,-1)[side];vy=(-1,0,1,0)[side]
            m.rod((xx,yy,zz),(xx+vx*.082,yy+vy*.082,zz-.015),r*1.07,mat,10)
            if gate:
                m.rod((xx+vx*.082,yy+vy*.082,zz-.015),(xx+vx*.093,yy+vy*.093,zz-.016),r*.72,'压脊瓦',12)
            if (gate or k%2==0):
                m.g('椽头与连檐',.007)
                m.box(xx-vx*.14,yy-vy*.14,zz-fascia-.056,.115+.36*abs(vx),.115+.36*abs(vy),.127,'乳白石漆')
                spacing=extent(side,0)*2/N*(1 if gate else 2)
                m.box(xx-vx*.19,yy-vy*.19,zz-fascia-.092,spacing*abs(vy)+.105*abs(vx),spacing*abs(vx)+.105*abs(vy),.108,'走廊米白漆')
                m.g('筒瓦与瓦当')
        if not gate:
            m.g('垂脊与吻饰')
            ps=[pos(side,extent(side,i/15),i/15) for i in range(16)]
            m.stroke([(xx,yy,zz+.082) for xx,yy,zz in ps],.135,'压脊瓦',10)
            xx,yy,zz=ps[0]
            m.rod((xx,yy,zz),(xx,yy,zz+.34),.144,'压脊瓦',9,.065)
            m.rod((xx,yy,zz+.32),(xx,yy,zz+.48),.082,'压脊瓦',9,.008)
    m.g('垂脊与吻饰')
    m.box(x,y,z+h+.076,ridge,.272,.23,'压脊瓦')
    m.rod((x-u-.05,y,z+h+.2),(x+u+.05,y,z+h+.2),.088,'绿釉筒瓦',12)
    for sx in [-1,1]:
        if not gate:
            m.rod((x+sx*u,y,z+h+.12),(x+sx*(u+.12),y,z+h+.54),.143,'压脊瓦',11,.066)
        else:
            row=[pos(0,a*sx,i/9) for i in range(10)]+[pos(2,-a*sx,i/9) for i in range(8,-1,-1)]
            m.skin([[(xx,yy,z-.32) for xx,yy,zz in row],row],'乳白石漆')
            m.stroke(row,.106,'压脊瓦')

# Six individual lettering outlines, approximated using Ma Shan Zheng (OFL 1.1).
# Source artwork in the workspace's scau-campus/refs/heritage/panels2.txt.
def inscription(m):
    cv=bpy.data.curves.new('牌坊门｜华南农业大学 金漆题字','CURVE')
    cv.dimensions='2D';cv.fill_mode='BOTH';cv.resolution_u=1;cv.extrude=.028
    cv.bevel_depth=.003;cv.bevel_resolution=1
    import json,pathlib
    paths=json.loads((pathlib.Path(__file__).resolve().parent/'research/architecture/gate-script.json').read_text())
    cv.extrude=.012;cv.bevel_depth=.0013
    for ring in paths:
        spline=cv.splines.new('POLY');spline.points.add(len(ring)-1)
        for p,(x,y) in zip(spline.points,ring):p.co=(x*.874,y*.874,0,1)
        spline.use_cyclic_u=True
    cv.materials.append(material('金漆'))
    ob=bpy.data.objects.new(cv.name,cv);bpy.context.collection.objects.link(ob)
    # Bake into mesh at absolute local coordinates for uniform transform by the layout rig.
    ob.rotation_euler.x=pi/2;ob.location=(0,-2.205,9.47)
    bpy.context.view_layer.update()
    me=bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    me.transform(ob.matrix_world);bpy.data.objects.remove(ob,do_unlink=True)
    bpy.data.curves.remove(cv)
    label=bpy.data.objects.new('牌坊门｜华南农业大学 金漆题字',me)
    bpy.context.collection.objects.link(label);m.obs.append(label)

def lotus(m,x,y,h,w):
    m.g('柱冠莲瓣与望顶')
    q=w/1.12
    def c(z,r,mat='浮雕石'):m.box(x,y,h+z*q,q*r,q*r,.066*q,mat)
    for z,r in [(-2.35,1.23),(-2.27,1.31),(-1.54,1.31),(-1.49,1.25),(-1.41,1.16)]:
        c(z,r)
    m.box(x,y,h-1.905*q,1.245*q,1.245*q,.711*q,'剁斧花岗石')
    for angle in (0,pi*.5,pi,pi*1.5):
        a,b=cos(angle),sin(angle)
        for j in range(6):
            s=(j-2.5)*.203
            pts=[]
            for f,r,z in ((-.086,.618,-1.58),(-.082,.654,-1.88),(0,.665,-2.19),(.082,.654,-1.88),(.086,.618,-1.58)):
                pts.append((x+(a*(s+f)-b*r)*q,y+(b*(s+f)+a*r)*q,h+z*q))
            m.stroke(pts,.028*q,'浮雕石',6)
    # Rounded base, eight alternating petals closing around the apex.
    profile=[(-1.45,.495),(-1.38,.518),(-1.34,.505),(-1.27,.414),
             (-1.23,.449),(-1.16,.488),(-1,.536),(-.84,.535),
             (-.73,.504),(-.57,.442),(-.31,.286),(-.15,.234),(-.058,.158),(-.014,.059),(0,.005)]
    rows=[]
    for dz,r in profile:
        points=[]
        for i in range(64):
            a=i*pi/32
            dn=.13*(sin(4*a)**8)*min(1,max(0,(dz+1.37)*9))
            points.append((x+cos(a)*(1-dn)*r*q,y+sin(a)*(1-dn)*r*q,h+dz*q))
        rows.append(points)
    m.skin(rows,'浮雕石',True,True,True)
    m.rod((x,y,h-.04),(x,y,h+.23),.009,'不锈钢',6)
    m.g('石柱与柱础',.005)

def drum(m,x,y,dx,dy):
    """Carved drum block with scalloped outline, scroll motif, plinth and crest."""
    # Local x tangential, local y outward
    def point(a,b,c):return (x+dy*a+dx*b,y-dx*a+dy*b,c)
    m.g('抱鼓石阶座',.012)
    for z,w,d,t in [(.067,.76,1.36,.134),(.19,.702,1.32,.111),(.42,.645,1.292,.361),(.62,.685,1.31,.087),(.722,.611,1.22,.125)]:
        a,b,c=point(0,1.12,z);m.box(a,b,c,w if dy else d,d if dy else w,t,'带锈石' if z<.38 else '剁斧花岗石')
    m.g('抱鼓石云纹与圆鼓')
    outline=[(.52,.76),(1.49,.76),(1.65,1.02),(1.79,1.40),(1.74,1.68),(1.63,1.9),(1.54,2.11),(1.32,2.18),(1.15,2.29),(1.08,2.48),(.95,2.62),(.9,2.76),(.55,2.76)]
    m.skin([[point(a,b,c) for b,c in outline] for a in (-.192,.192)],'剁斧花岗石',False,True,True)
    for a in [-1,1]:
        m.stroke([point(.205*a,b,c) for b,c in outline[1:]],.035,'浮雕石')
        m.rod(point(.189*a,1.35,1.144),point(.236*a,1.35,1.144),.435,'浮雕石',24)
        for r in (.41,.344):
            m.stroke([point(a*.241,1.35+r*cos(i*pi/14),1.144+r*sin(i*pi/14)) for i in range(29)],.02,'剁斧花岗石')
        for b,c,r,t in [(1.35,1.144,.274,.26),(1.255,1.852,.28,1.46),(.872,2.238,.158,1.8)]:
            m.stroke([point(a*(.252 if c<1.6 else .218),b+r*(1-i/36)*cos(t+i*.266),c+r*(1-i/36)*sin(t+i*.266)) for i in range(35)],.024,'浮雕石')
    m.rod(point(0,1.695,1.215),point(0,1.885,1.215),.188,'剁斧花岗石',14,.12)
    m.rod(point(-.225,.823,2.708),point(.225,.823,2.708),.178,'浮雕石',16)

def build_gate():
    m=Build('牌坊门')
    A='剁斧花岗石';B='浮雕石';C='带锈石'
    b=m.box
    axes=[-13.87,-9.77,-4.25,4.25,9.77,13.87]
    height=[11.54,12.86,15,15,12.86,11.54]
    for i,(x,h) in enumerate(zip(axes,height)):
        w=1.123 if abs(x)<6 else 1.047 if abs(x)<11 else .993
        m.g('石柱与柱础',.005)
        b(x,0,h-5.68,.796,4.295,.614,A)
        b(x,0,h-3.647,.75,4.295,.422,A)
        b(x,0,.328,w+.235,5.624,.656,A)
        for sy in (-1,1):
            m.g('石柱与柱础',.005)
            y=sy*2.15
            for z,sz,t,col in [(.094,.4,.188,C),(.319,.355,.267,A),(.776,.217,.656,A),(1.102,.262,.071,C),(1.181,.329,.103,B),(1.267,.21,.071,A)]:
                b(x,y,z,w+sz,w+sz,t,col)
            # Horizontal stone courses preserve the dry-hung panel seams.
            z=1.276
            b(x,y,(h-1.9+z)*.5,w-.031,w-.031,h-1.9-z,'石材分缝')
            while z<h-2:
                top=min(z+1.5,h-1.985)
                b(x,y,(z+top)*.5,w,w,top-z-.004,m.rand.choice([A,A,A,A,A,B]));z=top
            lotus(m,x,y,h,w)
            if abs(x)>12:drum(m,x,y,1 if x>0 else -1,0)
            drum(m,x,y,0,sy)
            m.g('云板与梁端')
            # Small floral protrusion at the top of the shaft.
            m.rod((x,y+sy*(w*.5-.02),h-3.101),(x,y+sy*(w*.5+.174),h-3.148),.159,B,13,.11)
            m.relief(x,y+sy*(w*.5+.18),h-3.148,0,B,.125)
            sx=1 if x>0 else -1
            curve=[(.5,-3.38),(.5,-2.61),(.82,-2.556),(1.08,-2.426),
                    (1.31,-2.386),(1.595,-2.178),(1.686,-2.188),(1.728,-2.376),(1.595,-2.689),(1.423,-2.903),(1.16,-3.078),(.824,-3.308),(.815,-3.727),(.51,-3.73)]
            m.panel([(x+sx*u,h+v) for u,v in curve],y,.278,A)
            for u,v,r in ((.754,-2.851,.163),(1.108,-2.739,.13),(1.403,-2.536,.083)):
                m.relief(x+sx*u,y+sy*.154,h+v,0,B,r)
    for i,(l,r) in enumerate(zip(axes,axes[1:])):
        x=(l+r)*.5;w=r-l
        k=abs(i-2)
        z=(11.22,9.705,8.37)[k]
        m.g('梁与额枋',.008)
        b(x,0,z-.217,w,4.66,.362,'乳白石漆')
        for sy in [-1,1]:
            m.g('梁与额枋',.008)
            y=2.15*sy
            for dz,d,h,mat in [(-.485,.913,.516,A),(-.102,1.0,.235,B),(.057,1.094,.079,'瓦底阴影')]:
                b(x,y,z+dz,w-.13,d,h,mat)
            if k==0:
                bottom=z-3.12
                b(0,y,9.469,w-.65,.846,1.205,A)
                b(0,y,8.544,w-.89,.966,.625,A)
                for s in (-1,1):b(3.354*s,y,9.468,.591,.956,1.16,A)
                b(0,y,10.324,w-.9,.961,.532,A)
                for dz in [8.896,10.026]:b(0,y+sy*.456,dz,6.17,.09,.076,C)
            else:
                bottom=z-2.155
                b(x,y,z-1.876,w-.33,.898,.57,A)
                b(x,y,z-1.358,w-.33,.724,.415,A)
                for j in (-1,0,1):
                    b(x+j*w*.246,y,z-.993,.422 if j else .718,.652,.528,A)
            m.g('雀替与卷云纹')
            for sx in (-1,1):
                def Cx(u):return x+sx*(w*.5-.501-u*(1 if k==0 else .64))
                def Cz(v):return bottom+v*(1 if k==0 else .72)
                shape=[(-.06,.062),(2.165,.062),(1.899,-.372),(1.815,-.328),(1.733,-.354),
                       (1.643,-.459),(1.527,-.431),(1.414,-.49),(1.31,-.612),(1.204,-.628),(1.064,-.678),
                       (.926,-.831),(.752,-.839),(.623,-.928),(.546,-1.059),(-.06,-1.059)]
                m.panel([(Cx(u),Cz(v)) for u,v in shape],y,.66,A)
                m.stroke([(Cx(u),y+sy*.344,Cz(v)) for u,v in shape[1:]],.026,B)
                for u,v,rad in [(.338,-.731,.179),(.638,-.362,.293),(1.107,-.204,.151),(1.54,-.153,.121)]:
                    m.relief(Cx(u),y+sy*.353,Cz(v),0,B,rad*(.677 if k else 1))
            m.g('方椽')
            n=round((w-1.12)/.526)
            for j in range(n):
                xx=x+(j-(n-1)/2)*.526
                b(xx,sy*2.267,z-.065,.18,.907,.214,'乳白石漆' if j%2==0 else '石材分缝')
        roof(m,x,0,(11.06,9.64,8.27)[k],w-.772,6.198,(2.015,1.60,1.49)[k],w-.772,.055,True)
    inscription(m)
    return m.finish()


red='朱陶面砖';darkred='黛红面砖';white='走廊米白漆'
frame='铝窗框';iron='黑色龙骨';shadow='内衬阴影'
stone='花岗岩铺地';slate='基座花岗石';alum='外墙铝板'

def pane(m,x,y,z,w,h,side=0,curtain=False,ac=False,div=3):
    """Multilight bay. Side 0 = south, 1 = east, 2 = north, 3 = west."""
    a=side*pi*.5;c,s=cos(a),sin(a)
    def box(u,v,j,b,d,t,col):
        m.box(x+u*c+v*s,y+u*s-v*c,z+j,b,d,t,col,a)
    def point(u,v,j):return x+c*u+s*v,y+u*s-c*v,z+j
    m.g('窗洞与百叶')
    box(0,.023,0,w+.076,.057,h+.076,'窗内阴面')
    # Folded curtains, slatted shades and narrow, partly open casements.
    if m.rand.random()<(.286 if curtain else .685):
        bc=m.rand.choice(['白百叶','密叶百叶','冷灰窗帘','灰青窗帘'])
        if m.rand.random()<.51:
            n=m.rand.randint(2,15)
            for j in range(n):
                box(0,.066,h*.5-h*(j+.5)/16,w-.082,.013,h*.0596,bc)
        else:
            portion=m.rand.uniform(.19,.997)
            for sign in (-1,1):
                width=w*.5*portion*m.rand.uniform(.71,1)
                rows=[]
                for j in range(2):
                    rows.append([point(sign*(w*.485-width*k/16),.066+.011*cos(k*3.14),h*(j-.5)*.966) for k in range(17)])
                m.skin(rows,bc,True)
    m.g('镀膜玻璃')
    m.skin([[point(sg*w*.5,.106,hh) for sg in [-1,1]] for hh in [-h*.5,h*.5]],'厅窗钴灰' if curtain else '办公净窗')
    m.g('窗框与分格')
    col=iron if curtain else frame
    for j in range(div+1):
        box(w*(j/div-.5),.129,0,.054 if j not in [0,div] else .08,.107,h+.07,col)
    for j in (-.5,.212,.5):
        box(0,.127,h*j,w,.107,.066,col)
    if not curtain:
        box(0,.156,-h*.5-.067,w+.189,.319,.088,'女儿墙收边')
        if m.rand.random()<.129:
            # A half-open top-hung sash, offset lower frame.
            u=w*(.5-.5/div);top=.205*h;bottom=-.47*h
            for end in [-1,1]:
                m.rod(point(u+end*w/(div*2),.16,top),point(u+end*w/(div*2),.44,bottom),.032,frame,6)
            box(u,.437,bottom,w/div,.054,.067,frame)
            m.skin([[point(u+sg*w/(div*2),v,q) for sg in (-1,1)] for v,q in [(.438,bottom),(.159,top)]],'办公净窗')
    if ac:
        m.g('冷凝器与托架')
        u=m.rand.choice([-.41,.41]);v=.39;k=-(h*.5+.515)
        box(u,v,k,.894,.402,.633,'空调机箱')
        box(u,v+.2,k,.856,.036,.58,'空调机箱')
        for j in [-1,1]:box(u+.266*j,v-.077,k-.337,.068,.628,.061,'沟沿铁件')
        m.rod(point(u-.106,v+.207,k),point(u-.106,v+.223,k),.252,iron,17)
        for j in range(-4,5):
            box(u-.106,v+.239,k+j*.051,2*sqrt(.25**2-(j*.051)**2),.019,.013,'空调机箱')
        for j in (-.1,0,.1):box(u-.106+j,v+.24,k,.012,.019,.451,'空调机箱')
        m.stroke([point(u+.4,v,k),point(u+.556,v,k-.1),point(u+.588,v-.111,k-.293),point(u+.572,.08,k-.4)],.03,'乳白石漆',5)

def parapet(m,x,y,z,w,d,h=.46):
    m.g('压顶与防水')
    m.box(x,y,z,w+.245,d+.245,.254,white)
    m.box(x,y,z+.134,w-.213,d-.213,.094,slate)
    for s in (-1,1):
        for a,b,u,v in ((x+s*(w/2-.09),y,.23,d),(x,y+s*(d/2-.09),w,.23)):
            m.box(a,b,z+h/2,u,v,h,red)
            m.box(a,b,z+h,u+.092,v+.092,.083,'女儿墙收边')

def tube(m,x,y,z):
    m.g('落水管与箍件')
    m.rod((x,y,.17),(x,y,z-.22),.076,'女儿墙收边',10)
    m.rod((x,y,.25),(x,y-.21,.055),.081,'女儿墙收边',10)
    m.rod((x,y,z-.37),(x,y+.201,z+.01),.08,'女儿墙收边',10)
    for i in range(int(z/1.54)):
        m.rod((x,y,.681+i*1.54),(x,y,.713+i*1.54),.089,'沟沿铁件',9)
        m.box(x,y+.069,.701+i*1.54,.09,.168,.038,'沟沿铁件')

def admin_finishes():
    # Thin, two-sided low-E sheet. Fresnel plus a weak normal-incidence coating.
    # One sheet, not a second dark glass solid or a camera-specific opacity override.
    for name,tint,coat,rgh in (
        ('厅门净玻','F5FCFE',.028,.037),('厅窗浅蓝','D4ECF0',.11,.063),
        ('厅窗钴灰','B7D1D6',.137,.072),('厅窗暖灰','D3D4CB',.116,.067),
        ('办公净窗','D6E8EC',.086,.046)):
        key='五山 | '+name
        if bpy.data.materials.get(key):continue
        mat=bpy.data.materials.new(key);mat.use_nodes=True;mat.diffuse_color=rgb('557985')
        t=mat.node_tree;n=t.nodes;l=t.links.new
        n.clear()
        def mk(k,x,y):
            obj=n.new('ShaderNode'+k);obj.location=(x,y);return obj
        out=mk('OutputMaterial',230,0);mix=mk('MixShader',0,0)
        glass=mk('BsdfTransparent',-255,48);glass.inputs[0].default_value=rgb(tint)
        spec=mk('BsdfAnisotropic',-255,-129)
        spec.inputs['Color'].default_value=rgb('E6F3FD');spec.inputs['Roughness'].default_value=rgh
        fres=mk('Fresnel',-602,440);fres.inputs['IOR'].default_value=1.512
        fac=mk('Math',-269,380);fac.operation='MULTIPLY_ADD';fac.inputs[1].default_value=1-coat;fac.inputs[2].default_value=coat
        l(fres.outputs[0],fac.inputs[0]);l(fac.outputs[0],mix.inputs[0])
        l(glass.outputs[0],mix.inputs[1]);l(spec.outputs[0],mix.inputs[2]);l(mix.outputs[0],out.inputs[0])
        tex=mk('TexCoord',-1310,-132);noise=mk('TexNoise',-1073,-132);bump=mk('Bump',-808,-132)
        noise.inputs['Scale'].default_value=.62;noise.inputs['Detail'].default_value=1.8
        l(tex.outputs['Object'],noise.inputs[0]);l(noise.outputs[0],bump.inputs['Height'])
        bump.inputs['Strength'].default_value=.28;bump.inputs['Distance'].default_value=.016
        l(bump.outputs[0],spec.inputs['Normal']);l(bump.outputs[0],fres.inputs['Normal'])
    palette.update({'茶色背漆板':('857977',.37,.38,''),'浅灰釉背板':('A1A9AC',.32,.39,''),
                    '冷灰窗帘':('A6B3B3',.84,0,''),'灰青窗帘':('809595',.82,0,''),
                    '门厅砂岩':('C3BEAE',.68,0,'plaster'),'雨檐白铝':('E8E2CF',.43,.16,''),
                    '窗内阴面':('263538',.85,0,''),'琉璃压脊':('537657',.32,.04,'tile')})

def gallery(m):
    # Main entrance, cross-lobby and north daylight aperture. Interior circulation
    # is an inferred volume used to test light, not a surveyed office plan.
    b=m.box;m.g('门厅石地面与北向开口')
    b(0,7.162,1.194,13.834,27.968,2.381,slate)
    b(0,7.162,2.375,13.834,27.968,.05,'门厅砂岩')
    b(0,7.162,7.647,13.829,27.968,.243,white)
    for sx in (-1,1):
        b(6.823*sx,7.162,4.989,.213,27.968,5.18,'门厅砂岩')
        for j in range(5):
            b(5.532*sx,-4+j*5.665,4.95,.761,.721,5.157,'门厅砂岩')
            b(5.532*sx,-4+j*5.665,2.712,.806,.798,.639,slate)
        for y in (-2.813,6.817,16.615):
            b(sx*2.587,y,7.482,3.612,.314,.068,'雨檐白铝')
        b(sx*4.271,1.802,2.908,2.735,.77,1.002,'门厅砂岩')
        b(sx*4.271,1.802,3.413,2.792,.876,.112,slate)
    for j in range(13):
        b((j-6)*1.088,21.171,4.958,.065,.095,5.171,frame)
    b(0,21.171,5.335,13.764,.123,.095,frame)
    m.skin([[(-6.87,21.16,z),(6.87,21.16,z)] for z in [2.4,7.527]],'厅门净玻')
    for i in range(16):
        b(0,21.371+i*.377,(16-i)*.075,9.276,.377,(16-i)*.15,stone)

def atrium(m,x,y,z,w,h,nx,nz,secondary=False):
    rng=Random(22029+round(x*23))
    b=m.box
    m.g('南立面通高中庭')
    bottom=z-h*.5;top=z+h*.5
    door=not secondary
    grand=secondary and x==0
    if grand:
        # The high level glass hall has denser steelwork and a central lozenge.
        y=-2.573
        for s in [-1,1]:
            m.rod((s*.734,y-.213,z),(0,y-.213,z+.734),.065,iron,8)
            m.rod((s*.734,y-.213,z),(0,y-.213,z-.734),.065,iron,8)
            for xx in (7.184,8.301):
                b(s*xx,y+.161,z,.657,.141,h,'浅灰釉背板')
        for k in range(4):
            b(0,y+.312,bottom+(k+.52)*h/4,w,.208,.116,'雨檐白铝')
    step=w/nx
    rows=[bottom+j*h/nz for j in range(nz+1)]
    if door: rows=[2.402,5.281,6.193,7.474,8.628]+[t for t in rows if t>9.21]
    if door:
        for i in range(7):
            zz=8.697+i*3.602
            b(0,-3.218,zz,13.795,6.667,.226,white)
            for s in [-1,1]:
                b(s*5.104,-3.468,zz+1.781,.244,6.239,3.576,'门厅砂岩')
                b(s*2.471,-1.314,zz+1.78,.477,.456,3.532,'门厅砂岩')
            for j in range(5):b((j-2)*2.676,-3.217,zz+2.991,2.503,.117,.113,'雨檐白铝')
        for s in [-1,1]:b(s*6.793,-3.188,20.473,.225,6.647,25.851,white)
        b(0,.008,20.544,13.729,.088,26.018,'门厅砂岩')
    for i in range(nx):
        xx=x+(i+.5-nx/2)*step
        for j,(lo,hi) in enumerate(zip(rows,rows[1:])):
            zz=(lo+hi)/2;ht=hi-lo
            clear=door and j<=2
            col='厅门净玻' if clear else rng.choices(['厅窗浅蓝','厅窗钴灰','厅窗暖灰'],[6,3,1])[0]
            m.g('通透幕墙分片')
            m.skin([[(xx+sg*step*.5,y-.117,a) for sg in [-1,1]] for a in [lo,hi]],col)
            if door and not j:
                for s in [-1,1]:
                    b(xx+s*(step*.5-.03),y-.233,zz,.042,.080,ht,frame)
                if 1<i<nx-2:
                    u=xx+(-1 if i%2 else 1)*(step*.5-.143)
                    b(u,y-.294,3.609,.031,.047,.858,'不锈钢')
                    for v in (-1,1):b(u,y-.223,3.609+v*.394,.043,.162,.043,'不锈钢')
                b(xx,y-.212,2.483,step,.081,.147,frame)
            if clear:continue
            m.g('幕墙内侧遮阳与背漆')
            if door and i in [1,3,nx-2,nx-4] and j>6:
                b(xx,y+.059,zz,step-.041,.063,ht-.026,'浅灰釉背板')
            elif (grand and abs(xx)>7.1) or (door and j>4 and rng.random()<.336) or (not door and rng.random()<.189):
                ht2=ht*rng.choice([.519,.829,.988])
                b(xx,y+.037,hi-ht2/2,step-.042,.041,ht2,rng.choice(['冷灰窗帘','灰青窗帘','白百叶']))
                b(xx,y+.007,hi-ht2,step-.063,.056,.039,frame)
    m.g('幕墙明框与楼板带')
    bottom=rows[0]
    for i in range(nx+1):
        b(x+w*(i/nx-.5),y-.179,(bottom+top)*.5,.098 if i%3==0 else .071,.126,top-bottom,iron)
    for k,level in enumerate(rows):
        b(x,y-.174,level,w,.142,.116 if k%3==0 else .072,iron)
    if grand:
        for j in range(4):b(0,y-.163,34.368+j*1.291,w,.131,.132,iron)
    if door:
        for j in range(5):
            zz=18.002+j*3.604
            for k in range(6):
                b(x+(k-2.5)*w/6,y-.226,zz,w/6-.023,.169,.871,'茶色背漆板')
            b(x,y-.322,zz-.421,w,.067,.045,'女儿墙收边')

def top_details(m):
    """Open upper gallery, safety railings, rooftop condensers and hung fascia."""
    b=m.box
    m.g('檐下收边与挑檐')
    for front in [-1,1]:
        for j in range(5):
            y=6.912+front*(10.47+j*.569)
            b(0,y,40.432+.026*j,47.37-j*.739,.562,.127,'雨檐白铝')
        b(0,6.912+front*13.297,40.596,44.723,.156,.187,'雨檐白铝')
        for j in range(62):
            xx=(j-30.5)*.844
            lift=1.647*(abs(xx)/29.579*.948)**6
            b(xx,6.912+front*12.448,40.394+lift,.105,1.642,.186,'乳白石漆')
    for s in (-1,1):
        m.g('退台栏杆')
        for x,y,z,width in [(s*20.177,-3.834,37.088,13.688),(s*21.276,-7.637,34.196,16.152),
                            (s*31.83,-12.482,26.924,13.869)]:
            for i in range(2):b(x,y,z+.041+i*.385,width,.052,.048,iron)
            for i in range(15):
                b(x+(i/14-.5)*width,y,z+.133,.044,.061,.713,iron)
        for k in range(4):
            x=s*(14.992+3.409*k)
            b(x,-3.623,33.627,2.82,.717,.164,'雨檐白铝')
            if k==3: continue
            y=-3.409;z=33.968
            b(x,y,z,.927,.395,.592,'空调机箱')
            m.rod((x-.158,y-.187,z),(x-.158,y-.213,z),.241,iron,18)
            for j in range(9):b(x-.158,y-.221,z+(j-4)*.045,.393,.016,.012,'空调机箱')

def stone_panel(m,x,y,z,side=0):
    """Shallow stone register with an agricultural motif. Detailed iconography unverified."""
    a=side*pi*.5;c,s=cos(a),sin(a)
    def box(u,v,j,b,d,t,col):m.box(x+u*c+v*s,y+u*s-v*c,z+j,b,d,t,col,a)
    def pt(u,v,j):return x+u*c+v*s,y+u*s-v*c,z+j
    m.g('端楼石屏与扣件')
    box(0,.103,0,8,.25,6.426,iron)
    for j in range(8):
        for k in range(6):box((j-3.5)*.99,.246,(k-2.5)*1.062,.969,.06,1.039,'玻璃')
    for j in range(-3,4):
        for k in (-1,1):
            box(j,.378,k*2.48,.102,.435,.102,'不锈钢')
            box(0,.486,k*2.571,6.863,.22,.133,'带锈石')
    box(0,.49,0,6.853,.202,5.175,'浮雕石')
    for j in (-1,1):
        box(j*3.351,.635,0,.138,.122,5.09,'剁斧花岗石')
        box(0,.641,j*2.495,6.766,.107,.128,'剁斧花岗石')
    if not side:
        from relief13 import relief
        relief(m,pt,x,side)
        for i in range(30):m.rand.random()
        return
    for i in range(15):
        xs=-3+i*6/14;hh=m.rand.uniform(1.15,4.43);bend=m.rand.uniform(-.39,.39)
        p=[pt(xs+bend*(k/8)**1.8,.617,-2.365+hh*k/8) for k in range(9)]
        m.stroke(p,.034,'剁斧花岗石',6)
        for j in range(7):
            v=j/7
            u=xs+bend+.128*v
            zz=hh-.667*v-2.39
            m.rod(pt(u,.632,zz),pt(u+(-1)**j*.146,.675,zz+.201),.07,'浮雕石',7,.021)
    for j in range(8):
        p=[pt(-3.19+6.38*x/24,.694,-1.971+j*.246+.28*sin(x*.309+j*.201)) for x in range(25)]
        m.stroke(p,.037,'浮雕石',6)

def end_house(m,sx):
    b=m.box;x=55.45*sx
    m.g('双端楼与基座',.015)
    b(x,-10.6,1,15.59,18.116,2.11,slate)
    b(x,-10.6,6.705,15.407,18,9.39,red)
    for dx in [-1,1]:
        for j in range(4):
            pane(m,x+dx*6.019,-19.6,3.563+j*1.748,1.154,1.719,0,False,False,2)
        tube(m,x+dx*7.35,-19.719,11.47)
    stone_panel(m,x,-19.631,6.704)
    stone_panel(m,x+sx*7.737,-11.74,6.704,1 if sx>0 else 3)
    for yy in [-17.556,-5.566]:
        for j in range(4):pane(m,x+sx*7.713,yy,3.53+j*1.748,1.162,1.738,1 if sx>0 else 3,False,False,2)
    for j in range(4):
        pane(m,x+(j-1.5)*3.36,-1.59,6.241,2.161,5.714,2)
    parapet(m,x,-10.6,11.563,15.41,18,.54)
    m.g('双端楼与基座',.015)
    b(x,-10.305,12.91,12.234,15.5,2.624,shadow)
    for j in range(4):
        pane(m,x+(j-1.5)*2.966,-18.069,12.9,2.786,2.221,0,True,j%2==0)
        pane(m,x+sx*6.146,-16+j*3.768,12.9,3.492,2.171,1 if sx>0 else 3,True)
    m.g('端楼顶廊')
    for xx in (-3.012,0,3.043):
        b(x+xx,-18.514,12.348,.892,.37,.598,'空调机箱')
        m.rod((x+xx-.104,-18.692,12.348),(x+xx-.104,-18.714,12.348),.214,iron,17)
        for q in range(7):b(x+xx-.104,-18.732,12.348+.049*(q-3),.341,.019,.011,frame)
    for dx in [-1,1]:
        for dy in [-1,1]:
            for a in [4.62,6.354]:b(x+a*dx,-10.3+dy*7.92,12.854,.408,.461,2.937,white)
            b(x+6.765*dx,-10.3+dy*5.82,12.854,.453,.419,2.937,white)
    for line in range(3):
        b(x,-18.967,12.103+line*.28,14.564,.049,.057,iron)
    for j in range(14):b(x+(j-6.5)*1.084,-18.967,12.379,.055,.067,.911,iron)
    b(x,-10.3,14.482,15.932,18.336,1.05,white)
    roof(m,x,-10.3,15.256,18.313,20.611,4.226,.712,.738)

def portico(m):
    m.g('门廊柱与过梁',.018);b=m.box
    b(0,-14.13,1.174,24.301,14.771,2.396,slate)
    b(0,-14.018,2.375,24.281,14.986,.05,stone)
    for x in (-10.392,-3.74,3.74,10.392):
        b(x,-20.15,5.884,1.412,1.396,6.983,red)
        b(x,-20.15,2.793,1.512,1.502,.776,stone)
        b(x,-20.943,6.055,.097,.131,5.691,darkred)
        b(x,-20.925,3.182,1.47,.142,.086,white)
    b(0,-14.141,9.773,22.431,13.541,1.145,darkred)
    b(0,-14.141,9.267,22.674,13.764,.216,white)
    b(0,-14.141,10.468,22.754,13.84,.262,white)
    b(0,-14.141,12.266,22.405,13.485,3.406,red)
    b(0,-14.141,13.891,22.823,13.905,.278,white)
    for dx,n in ((-7.395,3),(0,6),(7.395,3)):
        for j in range(n):pane(m,dx+(j-(n-1)/2)*.884,-20.895,11.407,.424,1.442,0,True,False,1)
    for sy in (-12.721,-15.078,-17.481):
        for dx in [-8,-4,0,4,8]:b(dx,sy,9.141,.421,.394,.061,'乳白石漆')
    m.g('门廊吊顶')
    b(0,-14.099,14.318,22.975,14.161,.515,'乳白石漆')
    for k in range(55):b((k-27)*.393,-14.107,9.114,.379,13.413,.037,'乳白石漆')
    for j in range(20):b((j-9.5)*1.099,-21.228,14.163,.204,.631,.36,white)
    roof(m,0,-14.099,14.696,26.923,17.377,4.079,12.794,.94)
    m.g('双跑石阶与侧挡',.005)
    # Step foot at y=-31.0, landing y=-21.5 and z=2.4.
    for k in range(16):
        z=.15*(k+1)
        y=-31+.225+k*.45+(2.3 if k>=8 else 0)
        b(0,y,z*.5-.064,23.744,.448,z+.072,slate)
        for j in range(16):
            b((j-7.5)*1.483,y-.017,z-.032,1.479,.472,.064,stone)
        for sx in (-1,1):
            b(sx*11.99,y,z*.5+.091,.309,.453,z+.247,slate)
    b(0,-26.25,.57,23.744,2.305,1.26,stone)
    for sx in (-1,1):b(sx*11.99,-26.25,.712,.309,2.3,1.415,slate)
    m.g('石阶接缝')
    for j in range(15):b((j-7)*1.483,-26.25,1.201,.006,2.294,.003,'石材分缝')
    for k in range(9):b(0,-21.476+k*1.535,2.401,24.276,.008,.003,'石材分缝')


def wing(m,s):
    b=m.box
    for tower in [False,True]:
        if tower:
            l,r,front,back,n,top,levels=24.29,39.361,-12.436,3.413,4,26.367,5
        else:l,r,front,back,n,top,levels=6.917,30.359,-7.633,2.326,7,33.628,7
        x=s*(l+r)/2;w=r-l;d=back-front;step=(r-l)/n
        m.g('前楼墙体',.013)
        b(x,(front+back)/2+.158,(top+9.26)*.5,w,d-.316,top-9.26,red)
        b(x,(back-9.73)*.5 if tower else (front+back)/2+.158,4.63,w,back+9.73 if tower else d-.316,9.26,red)
        # Recess top-row windows into the brick reveals instead of hanging glass over a solid wall.
        delta=.93 if tower else 1.22
        b(x,front+.093,top-.446-delta*.5,w,.465,.916+delta,red)
        b(x,front+.093,top-3.017-delta,w,.465,.638,red)
        centres=[l+(j+.5)*step+(.31 if j==0 else -.31 if j==n-1 else 0) for j in range(n)]
        for beg,end in zip([l]+[u+1.039 for u in centres],[u-1.039 for u in centres]+[r]):
            b(s*(beg+end)*.5,front+.093,top-1.807-delta,end-beg,.465,1.816,red)
        for j in range(n+1):
            xx=s*(l+j*step)
            if j==0:xx+=s*.484
            if j==n:xx-=s*.484
            b(xx,front+.09,(top+9.26)*.5-1.545,.98,.508,top-12.308,red)
        parapet(m,x,(front+back)/2,top,w,d,.466)
        for j in range(n):
            xx=s*(l+(j+.5)*step)
            if j==0:xx+=s*.31
            if j==n-1:xx-=s*.31
            pane(m,xx,front+.146,top-1.81-delta,2.048,1.712)
            for lev in range(levels):
                z=top-5.426-lev*3.58-delta
                if z<9.5:continue
                m.g('窗间金属板')
                for k in range(3):
                    b(xx+(k-1)*.696,front+.254,z-1.78,.688,.168,1.767,alum)
                b(xx,front+.148,z-2.436,2.16,.124,.076,'女儿墙收边')
                pane(m,xx,front+.112,z,2.061,1.72,ac=(m.rand.random()<(.55 if z<16 else .174 if z<24 else .014) and z>10))
        tube(m,s*(r-.242),front-.26,top)
        if tower:
            m.g('副塔凉廊')
            b(x,-6.753,27.736,12.363,9.642,2.18,shadow)
            atrium(m,x,-11.619,27.807,11.653,2.308,9,2,True)
            for dx in (-6.265,-4.688,4.688,6.265):
                b(x+dx,-12.005,27.941,.284,.416,2.909,white)
                b(x+dx,-2.12,27.941,.284,.416,2.909,white)
            for yy in (-11,-8,-5,-2):b(x+s*6.64,yy,27.865,.38,.422,2.81,white)
            for j in range(3):pane(m,x+s*6.182,-10.251+j*3.218,27.782,2.856,2.061,1 if s==1 else 3,True)
            b(x,-6.73,29.087,15.6,11.418,.308,white)
            roof(m,s*32.57,-6.73,29.562,18.69,12.185,1.232,13.898,.476)
            for j in range(5):pane(m,x+(j-2)*2.923,3.424,21.013,1.828,2.1,2)
            m.g('侧山墙校徽')
            for dx in (-1,1):m.rod((s*39.36,-7.89,24.093),(s*(39.443 if dx<0 else 39.46),-7.89,24.093),.672 if dx<0 else .509,slate if dx<0 else white,28)
    m.g('侧廊与廊柱',.01)
    b(30.055*s,-6.831,4.586,39.275,5.986,9.268,darkred)
    b(30.055*s,-11.088,1.151,39.318,3.438,2.398,slate)
    b(30.055*s,-11.118,5.448,39.31,3.449,.268,white)
    b(30.055*s,-11.118,9.358,39.31,3.449,.257,white)
    for k in range(10):
        xx=(12.742+3.746*k)*s
        b(xx,-12.216,3.759,.581,.829,3.856,red)
        b(xx,-12.216,7.34,.406,.584,3.582,white)
        b(xx,-12.216,5.937,.645,.901,.757,darkred)
        b(xx,-12.216,6.35,.753,.925,.106,white)
        for j in [0,1]:
            pane(m,xx-s*1.894,-9.845,3.649+j*3.81,1.77,2.345,0,False,j and not k%2,2)
        m.g('侧廊与廊柱',.01)
        for j in range(2):
            b(xx-s*1.894,-12.235,2.981+j*3.212,3.74,.072,.073,iron)
            for k2 in range(6):b(xx-s*(k2+.5)*.624,-12.235,2.643+j*3.15,.036,.044,.68,iron)
    roof(m,s*29.856,-10.825,9.862,40.978,4.706,1.131,39.574,.021)
    end_house(m,s)

def build_admin():
    admin_finishes()
    m=Build('行政楼')
    b=m.box
    # Outer envelope of the main block. Multilight north wall and side stair towers.
    m.g('主体墙体',.014)
    # Leave the axial lobby open between its south doors and north windows.
    b(0,10.648,20.543,66.053,21.104,25.832,darkred)
    for sx in (-1,1):b(19.952*sx,10.648,3.819,26.149,21.104,7.651,darkred)
    gallery(m)
    parapet(m,0,10.648,33.497,66.053,21.104,.541)
    for j in range(9):
        for k in range(17):
            if abs(k-8)<2 and j<2:continue
            pane(m,(k-8)*3.826,21.206,2.368+j*3.575,2.341,1.83,2,False,m.rand.random()<.12)
    for s in (-1,1):
        for j in range(9):
            for k in range(4):
                pane(m,s*33.036,6.044+3.85*k,2.321+j*3.584,2.167,1.818,1 if s==1 else 3)
        tube(m,32.632*s,21.399,33.566)
    m.g('主体墙体',.014)
    atrium(m,0,-6.807,17.036,14.115,32.344,14,27)
    m.g('上层退台',.012)
    b(0,9.936,35.107,55.721,15.786,3.126,red)
    for sx in (-1,1):
        b(20.689*sx,-.211,35.111,14.321,4.511,3.145,red)
        b(6.712*sx,.086,35.111,.571,4.545,3.455,white)
    b(0,1.96,35.11,26.719,.135,3.302,white)
    b(0,7.681,36.834,56.226,21.019,.321,slate)
    b(0,7.737,38.433,49.318,17.151,3.183,'门厅砂岩')
    b(0,7.235,40.041,53.531,20.462,.498,white)
    b(0,7.217,40.386,55.275,22.987,.207,white)
    atrium(m,0,-2.657,36.705,27.106,6.844,22,9,True)
    for s in (-1,1):
        for dx in [9.172,11.118,13.36]:
            m.g('上层廊柱')
            m.rod((s*dx,-3.156,33.451),(s*dx,-3.156,40.14),.252,white,12)
        for j in range(4):
            xx=s*(14.986+j*3.429)
            m.g('上层退台',.012)
            b(xx-1.627*s,-3.113,35.143,.859,1.401,3.144,red)
            b(xx-1.627*s,-3.113,34.162,.947,1.643,.144,white)
            pane(m,xx,-2.492,35.17,2.524,1.936,0,True,False)
            if j<3:
                b(xx-1.627*s,-1.684,38.546,.821,1.856,3.249,red)
                pane(m,xx,-.886,38.607,2.604,2.205,0,True)
        m.g('上层退台',.012)
        b(20.604*s,-3.318,36.898,14.489,1.243,.574,red)
        for k in range(5):
            b(s*24.906,1.302+k*3.363,38.467,.823,.644,3.56,red)
            pane(m,s*24.682,1.502+k*3.343,38.632,2.744,2.16,1 if s==1 else 3,True)
        wing(m,s)
    for k in range(14):
        pane(m,(k-6.5)*3.712,17.865,35.044,2.631,2.163,2,True)
        pane(m,(k-6.5)*3.403,16.325,38.414,2.682,2.095,2,True)
    roof(m,0,6.912,40.922,59.157,26.869,7.288,29.62,1.647)
    top_details(m)
    portico(m)
    return m.finish()
