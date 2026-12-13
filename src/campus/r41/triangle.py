# SPDX-License-Identifier: GPL-3.0-only
"""R41 · 三角市综合楼. Blender 5.2. World coordinates in metres, local east/north/up.
Evidence and limits in refs/triangle/README.md. Standalone. Does not touch a source building.
"""
from math import pi,sin,cos,hypot
from random import Random
from mathutils import Vector
import bpy

NAME='R41 · 三角市综合楼'
L=54.03
R=15.0
Z=12.22

# Local measured projection. Account for the south wall rotation and east/west wall skew.
def xyz(x,y,z):
    return (-342.25+x-.0105*y,-87.37+y+.026*x+max(0,x-18)*.002,Z+z)

# Primary palette is linear albedo. Weathering is periodic only at the scale of the tile field.
PALETTE={
 '步砖':((.26,.242,.21),.81,.0,.23,.19),
 '淡砖':((.289,.278,.247),.82,.0,.18,.16),
 '暗砖':((.213,.207,.176),.83,.0,.13,.21),
 '旧砖':((.217,.139,.094),.80,.0,.17,.19),
 '门窗':((.90,.972,.95),.069,.0,.10,.05),
 '路面':((.078,.075,.068),.87,.0,.31,.29),
 '路标':((.597,.571,.493),.67,.0,.19,.22),
 '黄':((.757,.429,.015),.38,.23,.09,.13),
 '灯':((.89,.784,.64),.33,.0,.1,.06),
 '木':((.253,.107,.046),.60,.0,.15,.23),
 '枯叶':((.26,.185,.044),.68,.0,.09,.19),
 '赭砖':((.348,.067,.038),.64,0,.14,.06),
 '陶红':((.288,.051,.034),.68,0,.14,.08),
 '瓷白':((.710,.688,.610),.54,0,.19,.06),
 '阴白':((.51,.51,.45),.57,0,.22,.06),
 '灰粉':((.37,.345,.288),.80,0,.24,.08),
 '砼':((.198,.186,.164),.87,0,.52,.29),
 '卷材':((.167,.165,.159),.81,0,.43,.16),
 '泛水':((.27,.25,.216),.68,.17,.28,.17),
 '铝框':((.203,.235,.235),.32,.61,.22,.06),
 '浅铝':((.496,.515,.494),.37,.42,.14,.05),
 '铁':((.076,.079,.081),.44,.55,.25,.11),
 '暗':((.014,.017,.014),.80,0,.21,.17),
 '深窗':((.011,.051,.045),.166,.32,.05,.02),
 '青窗':((.019,.097,.100),.156,.39,.05,.02),
 '亮窗':((.039,.132,.117),.172,.31,.06,.03),
 '灰窗':((.041,.064,.067),.185,.34,.06,.02),
 '青棚':((.030,.294,.324),.359,.07,.22,.10),
 '绿棚':((.016,.261,.178),.39,.065,.27,.10),
 '灰棚':((.23,.28,.29),.501,.18,.27,.175),
 '百叶':((.058,.071,.072),.441,.31,.12,.05),
 '排水':((.35,.34,.302),.55,.04,.32,.10),
}
def material(key):
    tag='R41 / 三角市 / '+key
    old=bpy.data.materials.get(tag)
    if old:return old
    m=bpy.data.materials.new(tag)
    m.use_nodes=True
    rgb,roughness,metal,scale,variance=PALETTE[key]
    m.diffuse_color=(*rgb,1)
    links=m.node_tree.links
    nodes=m.node_tree.nodes
    bs=nodes.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=roughness
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Base Color'].default_value=(*rgb,1)
    def node(kind,x,y):
        a=nodes.new('ShaderNode'+kind);a.location=(x,y);return a
    if key=='灯':
        bs.inputs['Emission Color'].default_value=(1,.83,.65,1)
        bs.inputs['Emission Strength'].default_value=4.5
        return m
    if key=='门窗':
        bs.inputs['Transmission Weight'].default_value=.982
        bs.inputs['IOR'].default_value=1.476
        return m
    if key.endswith('窗'):
        bs.inputs['Coat Weight'].default_value=.34
        bs.inputs['Coat Roughness'].default_value=.105
        bs.inputs['Transmission Weight'].default_value=.23
        return m
    co=node('TexCoord',-1120,80)
    mapped=node('TexNoise',-895,220)
    mapped.inputs['Scale'].default_value=1/scale
    mapped.inputs['Detail'].default_value=5.1
    mapped.inputs['Roughness'].default_value=.69
    links.new(co.outputs['Object'],mapped.inputs['Vector'])
    ramp=node('ValToRGB',-570,280)
    a,b=ramp.color_ramp.elements
    a.position=.215;b.position=.756
    a.color=(*(v*(1-variance*1.75) for v in rgb),1)
    b.color=(*(v*(1+variance*1.08) for v in rgb),1)
    if key in ('砼','卷材','泛水'):
        c=ramp.color_ramp.elements.new(.355);c.color=(rgb[0]*.59,rgb[1]*.64,rgb[2]*.52,1)
    links.new(mapped.outputs[0],ramp.inputs[0])
    if key in ('砼','卷材','泛水','赭砖','陶红','瓷白'):
        low=node('TexNoise',-900,505)
        low.inputs['Scale'].default_value=.435 if key in ('砼','卷材') else 1.1
        low.inputs['Detail'].default_value=3.7
        links.new(co.outputs['Object'],low.inputs['Vector'])
        mix=node('MixRGB',-300,290);mix.blend_type='MULTIPLY'
        mix.inputs[0].default_value=.87 if key in ('砼','卷材') else .33
        wash=node('ValToRGB',-594,572)
        wa,wb=wash.color_ramp.elements
        wa.position=.295;wb.position=.707
        wa.color=(.31,.36,.325,1);wb.color=(1.42,1.39,1.35,1)
        links.new(low.outputs[0],wash.inputs[0]);links.new(wash.outputs[0],mix.inputs[2])
        links.new(ramp.outputs[0],mix.inputs[1]);links.new(mix.outputs[0],bs.inputs['Base Color'])
    else:links.new(ramp.outputs[0],bs.inputs['Base Color'])
    n=node('TexNoise',-855,-145)
    n.inputs['Scale'].default_value=62 if key not in ('砼','灰粉') else 24
    n.inputs['Detail'].default_value=3.4
    links.new(co.outputs['Object'],n.inputs[0])
    bump=node('Bump',-300,-175)
    bump.inputs['Strength'].default_value=.26 if key in ('砼','灰粉') else .16
    bump.inputs['Distance'].default_value=.0028 if key in ('砼','灰粉','赭砖','陶红') else .0008
    links.new(n.outputs[0],bump.inputs['Height'])
    links.new(bump.outputs[0],bs.inputs['Normal'])
    return m

class Parts:
    def __init__(self,col,title):
        self.col,self.title=col,title
        self.v=[];self.f=[];self.keys={};self.mat=[]
    def add(self,pts,faces,key):
        base=len(self.v);self.v.extend(xyz(*p) for p in pts)
        self.f.extend(tuple(base+i for i in f) for f in faces)
        self.mat.extend([self.keys.setdefault(key,len(self.keys))]*len(faces))
    def slab(self,points,zlo,zhi,key):
        n=len(points)
        # Ensure counterclockwise top view.
        if sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(points,points[1:]+points[:1]))<0:
            points=list(reversed(points))
        self.add([(x,y,z) for z in (zlo,zhi)for x,y in points],
             [tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],key)
    def bar(self,a,b,depth,zlo,zhi,key,push=0.):
        vx,vy=b[0]-a[0],b[1]-a[1];ld=hypot(vx,vy)
        nx,ny=vy/ld,-vx/ld
        self.slab([(p[0]+nx*s,p[1]+ny*s) for p,s in [(a,push+depth/2),(b,push+depth/2),(b,push-depth/2),(a,push-depth/2)]],zlo,zhi,key)
    def box(self,x1,y1,x2,y2,zlo,zhi,key):
        self.slab([(x1,y1),(x2,y1),(x2,y2),(x1,y2)],zlo,zhi,key)
    def tube(self,a,b,r,key,n=9):
        v=Vector(b)-Vector(a);axis=v.normalized()
        u=axis.orthogonal().normalized()*r;w=axis.cross(u)
        self.add([tuple(Vector(t)+u*cos(i*2*pi/n)+w*sin(i*2*pi/n)) for t in [a,b] for i in range(n)],
                 [tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,n+i) for i in range(n)],key)
    def finish(self,bevel=0):
        title='三角市 / '+self.title
        mesh=bpy.data.meshes.new(title)
        # Store world geometry relative to the south-west datum.
        datum=Vector(xyz(0,0,0))
        mesh.from_pydata([Vector(p)-datum for p in self.v],[],self.f)
        for k in self.keys:mesh.materials.append(material(k))
        mesh.polygons.foreach_set('material_index',self.mat)
        mesh.update()
        o=bpy.data.objects.new(title,mesh);o.location=datum
        self.col.objects.link(o)
        if bevel:
            mod=o.modifiers.new('边部倒角','BEVEL');mod.width=bevel;mod.segments=2;mod.limit_method='ANGLE'
            mod.angle_limit=.53;mod.harden_normals=True
        return o

def arc(a,b,offset=0.,n=24):
    return [(R+(R+offset)*cos(a+(b-a)*i/n),R+(R+offset)*sin(a+(b-a)*i/n)) for i in range(n+1)]
def chain(offset=0.):
    return arc(pi,1.5*pi,offset)
def ring(A,amin,amax,dist,depth,z0,z1,k,n=26):
    # Faceted bands with sealed radial joints and a shared tangent.
    left=arc(amin,amax,dist+depth/2,n)
    right=arc(amin,amax,dist-depth/2,n)
    for i in range(n):A.slab([left[i],left[i+1],right[i+1],right[i]],z0,z1,k)

def build(sc):
    old=bpy.data.collections.get(NAME)
    if old:
        if not sc.collection.children.get(old.name):sc.collection.children.link(old)
        return old
    col=bpy.data.collections.new(NAME)
    sc.collection.children.link(col)
    col['学校资料']='三角市综合楼，2005，3440.12 ㎡。2023 建设项目建议书印刷页 47，第 119 项。'
    col['底图']='© OpenStreetMap contributors / ODbL / way 205503559'
    col['航拍参照']='https://imagepphcloud.thepaper.cn/pph/image/156/13/264.jpg'
    col['校核范围']='西南圆角、南面排窗、西面雨棚、退台与屋面。首层商铺与背街细部未确认。首层前后景、停车位及街具仅为功能示意。未添加臆造牌匾。'
    rng=Random(205503559)
    s=Parts(col,'体量和楼板')
    t=Parts(col,'西南弧窗与转角柱')
    a=Parts(col,'两翼排窗')
    b=Parts(col,'竖梃、压条和玻璃')
    h=Parts(col,'西侧青棚与南侧窄檐')
    g=Parts(col,'退台、屋面及构筑物')
    d=Parts(col,'泛水、排水管和外机')
    def plan(margin):
        return chain(margin)+[(L+margin,-margin),(L+margin,22.55+margin),(20.1+margin,22.55+margin),(20.1+margin,54.96+margin),(-margin,54.96+margin)]
    s.slab(plan(.15),-2.1,.15,'砼')
    s.slab(plan(.24),.15,.27,'泛水')
    s.slab(plan(-3.37),.26,3.49,'暗')
    s.slab(plan(-.59),3.91,7.19,'暗')
    s.slab(plan(.06),3.50,3.94,'阴白')
    s.slab(plan(.14),7.18,7.5,'瓷白')
    s.slab(plan(.095),7.5,7.545,'卷材')
    # Upper roof pavilion visible behind the white bow fascia. It occupies part of the roof only.
    pavilion=chain(-3.45)+[(48.95,3.45),(48.95,22.44),(3.45,22.44)]
    s.slab(chain(-3.94)+[(48.55,3.94),(48.55,22.08),(3.94,22.08)],7.545,10.31,'暗')
    g.slab(pavilion,10.30,10.65,'瓷白')
    g.slab(pavilion,10.65,10.70,'卷材')
    # Length positions increase in wall order. Outward is the right-hand normal.
    def wall(A,start,end,lo,hi,count,divs=4,ground=False,upper=False,secondary=False):
        p,q=Vector(start),Vector(end)
        u=(q-p).normalized();v=Vector((u.y,-u.x))
        length=(q-p).length;bay=length/count
        def line(O,x,y,width,low,high,col,out):
            O.bar(p+u*x,p+u*y,width,low,high,col,out)
        def post(O,x,width,depth,low,high,col,out):
            line(O,x-width/2,x+width/2,depth,low,high,col,out)
        walllow=.115 if ground else .53 if upper else .49
        up=hi-.23
        line(A,0,length,.47,lo,lo+walllow,'陶红' if ground else '赭砖' if not upper else '阴白',-.205)
        line(A,0,length,.45,up,hi,'阴白' if not ground else '灰粉',-.20)
        line(A,0,length,.22,lo+walllow-.082,lo+walllow+.02,'灰粉' if ground else '瓷白',-.02)
        for j in range(count+1):
            x=j*bay
            primary=(j%2==0 or j==count)
            width=.46 if primary else .31
            colkey='赭砖' if primary else '阴白'
            post(A,x,width,.535,lo,hi,colkey,-.147)
            if primary:
                post(A,x,.57,.12,lo+.06,hi-.02,'陶红' if j%4==0 else '赭砖',.135)
                post(A,x,.60,.19,hi-.135,hi+.028,'瓷白',.134)
            if j==count:continue
            x0=x+.14;x1=x+bay-.14
            z0=lo+walllow;z1=up
            if secondary:
                line(A,x0,x1,.125,z0,z1,'灰窗',-.21)
            else:
                for k in range(divs):
                    xx=x0+(x1-x0)*k/divs
                    line(b,xx,x0+(x1-x0)*(k+1)/divs,.036,z0,z1,rng.choice(('深窗','青窗','青窗','灰窗','亮窗')) if not ground else '门窗',-.17)
            for k in range(divs+1):
                xx=x0+(x1-x0)*k/divs
                post(b,xx,.049 if k%2 else .073,.117,z0,z1,'铝框' if k%2 else '浅铝',-.137)
            for zz in [z0+.035,z1-.037,z1-(.57 if not ground else .74)]:
                line(b,x0,x1,.127,zz-.028,zz+.028,'铝框',-.117)
            if not ground and not secondary:
                line(b,x0,x1,.07,z0+.69,z0+.737,'铝框',-.115)
    # Western block and south block. The shade structures screen much of the ground floor.
    for lo,hi,ground in [(.27,3.50,True),(3.94,7.18,False)]:
        wall(a,(0,54.96),(0,15),lo,hi,8,4,ground)
        wall(a,(15,0),(49.35,0),lo,hi,8,4,ground)
        wall(a,(L,0),(L,22.55),lo,hi,5,3,ground,secondary=True)
        wall(a,(L,22.55),(20.10,22.55),lo,hi,7,3,ground,secondary=True)
        wall(a,(20.10,22.55),(20.10,54.96),lo,hi,7,3,ground,secondary=True)
        wall(a,(20.10,54.96),(0,54.96),lo,hi,4,3,ground,secondary=True)
    wall(a,(15,3.45),(48.95,3.45),7.545,10.3,8,4,upper=True)
    wall(a,(3.45,22.44),(3.45,15),7.545,10.3,2,4,upper=True)
    wall(a,(48.95,3.45),(48.95,22.44),7.545,10.3,4,3,upper=True,secondary=True)
    wall(a,(48.95,22.44),(3.45,22.44),7.545,10.3,9,3,upper=True,secondary=True)
    # East terminal red bay with tall slots and a narrow white return.
    a.box(49.35,-.06,L,.68,.27,7.50,'陶红')
    for x in [50.16,51.45,52.74]:
        b.box(x,-.095,x+.29,.05,1.06,6.95,'深窗')
        b.box(x-.06,-.17,x+.36,-.055,1.01,1.12,'浅铝')
    for z in [3.45,6.96]:a.box(49.3,-.12,L+.03,.17,z,z+.17,'瓷白')
    # White cap over the three-slot terminal visible at the very right in the oblique.
    g.box(49.03,.35,53.96,6.42,7.54,8.27,'赭砖')
    g.box(49.03,.35,53.96,6.42,8.27,10.0,'阴白')
    g.box(48.93,.21,54.02,6.46,9.98,10.19,'瓷白')
    g.box(48.96,.28,54.,6.43,10.19,10.25,'卷材')
    for cen in (50.34,52.65):
        b.box(cen-.979,.287,cen+.979,.355,8.36,9.85,'百叶')
        for jj in range(13):
            ht=8.392+jj*.109
            b.box(cen-.966,.198,cen+.966,.287,ht,ht+.048,'浅铝')
        for dx in (-.97,0,.97):
            b.box(cen+dx-.031,.178,cen+dx+.031,.29,8.37,9.84,'瓷白')
    for nn in range(5):
        yy=15+nn*(54.96-15)/4
        g.box(-.16,yy-.23,.195,yy+.23,7.53,8.124,'赭砖')
        g.box(-.19,yy-.25,.219,yy+.25,8.124,8.173,'阴白')
    for lo,hi,dist,cnt in [(.27,3.50,0,24),(3.94,7.18,0,24),(7.545,10.3,-3.45,20)]:
        z=lo+(.004 if lo<1 else .53)
        if lo>1:
            ring(t,pi,pi*1.5,dist-.20,.44,lo,z,'赭砖' if not dist else '阴白')
            ring(t,pi,pi*1.5,dist+.02,.16,z-.075,z+.025,'瓷白')
        ring(t,pi,pi*1.5,dist-.22,.43,hi-.19,hi,'阴白')
        for j in range(cnt):
            p0=pi+.5*pi*j/cnt;p1=pi+.5*pi*(j+1)/cnt
            if lo<1 and j in (8,9,14,15):continue
            ring(t,p0,p1,dist-.15,.027,z,hi-.19,rng.choice(('青窗','深窗','亮窗')) if lo>1 else '门窗',1)
            if j%6==0 and dist==0:
                ring(t,p0-.015,p0+.015,dist-.081,.54,lo,hi,'瓷白',2)
            else:
                ring(t,p0-.0025,p0+.0025,dist-.10,.123,z,hi-.16,'浅铝',1)
        for zz in ([z+.035,z+.80,hi-.79,hi-.21] if lo>1 else [hi-.79,hi-.21]):
            ring(t,pi,pi*1.5,dist-.092,.13,zz-.032,zz+.032,'铝框',cnt)
    # The aerial advertises a fascia, not a sufficiently legible current inscription.
    ring(t,pi,pi*1.5,.21,.245,7.28,8.34,'瓷白',48)
    ring(t,pi,pi*1.5,.22,.292,8.34,8.40,'泛水',48)
    ring(t,pi,pi*1.5,.20,.345,7.14,7.28,'浅铝',48)
    ring(t,pi,pi*1.5,-3.46,.155,10.66,10.90,'泛水',36)
    ring(t,pi,pi*1.5,-3.46,.15,10.90,10.95,'浅铝',36)
    # Western blue and green sloped steel canopy modules; separate fixings and drainage.
    def awning(u0,u1,count,depth,k,west=False):
        def pt(u,v,z):return (-v,u,z) if west else (u,-v,z)
        for j in range(count):
            a=u0+(u1-u0)*j/count;e=u0+(u1-u0)*(j+1)/count
            color=k if j>=count//3 or not west else '绿棚'
            def H(v):return 3.446-.124*v
            def sheet(x,y,v,w,th,level,col):
                corners=[(x,v),(y,v),(y,w),(x,w)]
                if not west:corners.reverse()
                pts=[pt(U,V,H(V)+dz+level) for dz in [-th,0] for U,V in corners]
                h.add(pts,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],col)
            sheet(a,e,.05,depth,.066,.0,color)
            for t0 in [0,1/3,2/3]:
                x=a+(e-a)*t0;sheet(x,x+.029,.12,depth,.019,.019,'浅铝')
            h.tube(pt(a,.04,2.53),pt(a,depth-.17,H(depth)-.098),.048,'铁')
            h.tube(pt(a,.02,3.34),pt(a,depth,H(depth)-.10),.046,'铁')
            h.tube(pt(a,depth,H(depth)-.03),pt(e,depth,H(depth)-.03),.054,'浅铝')
    awning(19.1,54.63,15,3.52,'青棚',True)
    awning(17.7,49.2,15,2.20,'灰棚')
    # Roofwork. Flat roofs, perimeter flashing, subtle felt joints and roof furniture.
    for x0,y0,x1,y1,top in [(0,19,.0,54.96,7.55),(0,54.96,20.1,54.96,7.55),(20.1,54.96,20.1,22.55,7.55),(15,0,L,0,7.55),(L,0,L,22.55,7.55),(L,22.55,20.1,22.55,7.55),(3.45,15,3.45,22.44,10.70),(15,3.45,48.95,3.45,10.70),(48.95,3.45,48.95,22.44,10.70),(48.95,22.44,3.45,22.44,10.70)]:
        g.bar((x0,y0),(x1,y1),.17,top,top+.217,'泛水')
        g.bar((x0,y0),(x1,y1),.204,top+.217,top+.248,'浅铝')
    for i in range(1,23):
        y=22.85+1.372*i
        g.box(.23,y,19.9,y+.032,7.545,7.558,'泛水')
    for i in range(1,21):
        x=15+i*1.62;g.box(x,3.64,x+.042,22.18,10.7,10.715,'泛水')
    g.box(5.45,16.87,12.18,21.50,10.69,13.38,'赭砖')
    g.box(5.25,16.70,12.38,21.69,12.74,12.97,'瓷白')
    g.box(5.39,16.81,12.25,21.57,13.38,13.47,'泛水')
    for y0 in [16.9,21.37]:g.box(5.46,y0,12.18,y0+.113,13.47,13.70,'灰粉')
    for x0 in [5.46,12.065]:g.box(x0,16.9,x0+.11,21.49,13.47,13.70,'灰粉')
    g.box(5.395,17.95,5.45,20.21,11.03,12.49,'暗')
    for i in range(10):g.box(5.345,17.93,5.43,20.23,11.09+.138*i,11.125+.138*i,'铝框')
    for x in [14,14.56,15.12]:d.tube((x,16.52,10.7),(x,16.52,12.1),.079,'浅铝')
    for x,y,top in [(19.12,1.2,7.55),(29.22,1.22,7.55),(35.22,1.2,7.55),(36.21,1.2,7.55),(44.6,8.23,10.71),(46.51,8.23,10.71)]:
        d.box(x,y,x+.85,y+.409,top,top+.069,'铁')
        d.box(x,y,x+.85,y+.4,top+.069,top+.78,'阴白')
        d.box(x+.066,y-.01,x+.793,y,top+.123,top+.73,'百叶')
        for k in range(10):
            z=top+.14+k*.062;d.box(x+.056,y-.029,x+.80,y-.005,z,z+.014,'铝框')
    for x,y in [(-.22,48.7),(-.22,21.24),(L+.22,11.3),(20.3,39.1),(20.3,26.4)]:
        d.tube((x,y,.29),(x,y,7.55),.084,'排水')
        for z in [.75,2.34,3.31,5.75,6.95]:d.tube((x,y,z),(x,y,z+.041),.101,'铁')
    for x in [9.0,23.7,31.4,41.6]:
        d.tube((x,3.10 if x>14 else 4.94,7.56),(x,3.10 if x>14 else 4.94,10.65),.066,'排水')
    # Small arcaded entrance, deliberately unsigned. Store interior and fittings
    # are generic depth cues, not a survey of the present tenancy.
    def pol(i,r,z=0):
        ang=pi+i*pi/48
        return (15+r*cos(ang),15+r*sin(ang),z)
    def stripe(A,i,j,r,dep,z0,z1,key):
        A.bar(pol(i,r)[:2],pol(j,r)[:2],dep,z0,z1,key)
    for i in range(0,24,3):
        stripe(b,i,i+3,12.03,.33,.28,3.49,'阴白')
        stripe(b,i+.28,i+2.73,12.55,.4,.36,1.08,'陶红' if i in (0,6,18) else '铁')
        stripe(b,i+.26,i+2.75,12.55,.47,1.08,1.145,'灰粉')
        stripe(b,i+.39,i+2.52,12.76,.20,1.16,1.36,'木')
        for t0 in [1.55,1.99,2.45]:
            stripe(b,i+.3,i+2.62,12.27,.39,t0,t0+.041,'铝框')
            for n in range(6):
                k=i+.36+n*.366
                stripe(b,k,k+.32,12.23,.17,t0+.046,t0+rng.uniform(.18,.35),rng.choice(['木','赭砖','灰粉','绿棚','阴白']))
        stripe(b,i+.45,i+2.53,13.47,.10,3.35,3.42,'灯')
        stripe(b,i+.32,i+2.66,13.44,.20,3.42,3.49,'浅铝')
        for j in (i,i+1,i+2):
            stripe(b,j,j+1,13.35,2.88,3.475,3.51,'阴白')
    # Small items on each shelf, readable in oblique passes. No invented shop lettering.
    def shop_stock():
        rshop=Random(3471)
        for ii in range(0,24,3):
            for shelf in (1.57,2.01,2.47):
                for n in range(17):
                    pos=ii+.31+n*.137
                    if rshop.random()<.106:continue
                    hi=rshop.uniform(.131,.252)
                    code=rshop.choice(('黄','赭砖','路标','木','绿棚','青棚','旧砖'))
                    if n%4 in (0,1):
                        x,y,_=pol(pos,12.492)
                        b.tube((x,y,shelf),(x,y,shelf+hi),.05,code,7)
                        b.tube((x,y,shelf+hi),(x,y,shelf+hi+.042),.028,'铝框',7)
                    else:stripe(b,pos,pos+.109,12.498,.095,shelf,shelf+hi,code)
                    stripe(b,pos-.04,pos+.049,12.558,.012,shelf+.029,shelf+.098,'路标')
                stripe(b,ii+.264,ii+2.678,12.56,.064,shelf-.053,shelf-.007,'浅铝')
            if ii in (3,12,18):
                for j in range(3):
                    k=ii+.39+j*.722
                    stripe(b,k,k+.693,12.602,.55,1.128,1.278,'木')
                    for t in range(18):
                        xx,yy,_=pol(k+.06+t%6*.102,12.43+t//6*.145)
                        top=1.347+rshop.random()*.043
                        b.tube((xx,yy,1.258),(xx,yy,top),.058,('黄','陶红','枯叶')[j],7)
    shop_stock()
    for j in (8,9,14,15):
        # Recessed open bays with glass return, metal jambs and a raised threshold.
        for side in (j,j+1):
            if side in (8,10,14,16):
                b.bar(pol(side,14.93)[:2],pol(side,13.89)[:2],.046,.27,2.71,'铝框')
                b.bar(pol(side,14.93)[:2],pol(side,13.89)[:2],.083,.33,2.66,'门窗')
        stripe(b,j,j+1,14.6,1.03,.269,.283,'灰粉')
        stripe(b,j,j+1,14.86,.12,2.603,2.72,'浅铝')
        stripe(b,j,j+1,14.84,.029,2.72,3.31,'门窗')
        stripe(b,j,j+1,15.25,.9,.105,.245,'灰粉')
        stripe(b,j,j+1,15.66,.44,.04,.147,'砼')
    for j in [3.2,6.15,11.2,17.18,21.15]:
        for r in (14.38,14.64):
            b.tube(pol(j,r,.95),pol(j,r,1.62),.021,'浅铝')
            for z in (1.,1.57):b.tube(pol(j,r,z),pol(j,14.84,z),.021,'浅铝')
    # Local DEM, exact source-grid diagonal. The footway sits above the grass;
    # all paving, parking stripes and wheel heights reference the same surface.
    import numpy as np
    from pathlib import Path
    grid=np.load(Path(__file__).resolve().parents[1]/'build'/'relief.npy',mmap_mode='r')
    def H(x,y):
        X,Y,_=xyz(x,y,0)
        u=(X+1779)/2;v=(1269-Y)/2
        ii=int(u);jj=int(v);a0=u-ii;b0=1-(v-jj)
        return float((1-max(a0,b0))*grid[jj+1,ii]+min(a0,b0)*grid[jj,ii+1]+max(a0-b0,0)*grid[jj+1,ii+1]+max(b0-a0,0)*grid[jj,ii])-Z+.093
    def tile(q,key,lift=0,th=.102):
        z=[H(*pt)+lift for pt in q]
        v=[(*pt,z[i]+dh) for dh in [-th,0.] for i,pt in enumerate(q)]
        b.add(v,[(3,2,1,0),(4,5,6),(4,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],key)
    def station(k,r):
        if k<0:return (-r,15-k)
        if k>24:return (15+(k-24),-r)
        return pol(k,15+r)[:2]
    def strip(start,end,count):
        step=(end-start)/count
        for i in range(count):
            x0=start+i*step;x1=x0+step
            for m in range(10):
                y0=.195+m*.555;y1=y0+.555
                def patch(X,Y,U,V,K,D=0,th=.102):
                    tile([station(X,U),station(X,V),station(Y,V),station(Y,U)],K,D,th)
                patch(x0,x1,y0,y1,'泛水',-.016)
                patch(x0+.004,x1-.004,y0+.003,y1-.003,
                      '灰粉' if m==9 else '旧砖' if m in (1,7) else rng.choice(('步砖','步砖','淡砖','暗砖')), .035 if m==9 else 0,.047)
            patch(x0,x1,5.745,6.44,'路面',-.047,.17)
    strip(-40,0,54);strip(0,24,40);strip(24,63,53)
    for i in range(15):
        for j in range(35):
            x=-20.745+i;y=19+j
            tile([(x,y),(x+1,y),(x+1,y+1),(x,y+1)],'路面',-.039,.185)
    for row in range(13):
        y=20+row*2.62
        for x0 in (-20.58,-10.57):
            for j in range(5):
                x=x0+j*.935
                tile([(x,y),(x+.936,y),(x+.936,y+.086),(x,y+.086)],'路标',-.025,.025)
            if row<12:
                x=x0+.63 if x0<-15 else x0+4.06
                z=H(x,y+1.31)
                d.box(x,y+.43,x+.22,y+2.19,z-.145,z+.12,'铁')
                for yy in (.61,1.63):d.box(x-.007,y+yy,x+.225,y+yy+.35,z+.115,z+.124,'黄')
    for i in (1,4,7,13,16,19,22):
        x,y=station(i,4.76);z=H(x,y)
        for r,lo,hi,key in [(.122,-.03,.084,'铁'),(.079,.08,.70,'铝框'),(.084,.70,.746,'路标'),(.078,.746,.85,'铁'),(.078,.85,.88,'浅铝')]:
            d.tube((x,y,z+lo),(x,y,z+hi),r,key,14)
    def cycle(idx,dist,rot,col):
        xx,yy=station(idx,dist)
        z=H(xx,yy)
        def P(x,v,y):
            return (xx+x*cos(rot)-v*sin(rot),yy+x*sin(rot)+v*cos(rot),z+y)
        def link(A,B,r,k):d.tube(P(*A),P(*B),r,k,7)
        for x in (-.525,.525):
            H0=H(xx+x*cos(rot),yy+x*sin(rot))-z+.324
            for i in range(24):
                k=i*pi/12;l=(i+1)*pi/12
                def Q(t,r):return (x+r*cos(t),0,H0+r*sin(t))
                link(Q(k,.302),Q(l,.302),.022,'铁')
                link(Q(k,.281),Q(l,.281),.010,'浅铝')
                link((x,0,H0),Q(k,.28),.0026,'浅铝')
            if x<0:
                link((x,0,H0),(-.09,0,.68),.015,col)
                link((x,0,H0),(0,0,.305),.014,col)
            else:link((x,0,H0),(.361,0,.825),.022,col)
        for A,B,w,k in [((0,0,.305),(.43,0,.64),.03,col),((0,0,.305),(-.139,0,.84),.023,col),
          ((-.08,0,.64),(.39,0,.737),.019,col),((-.19,0,.845),(-.032,0,.845),.056,'铁'),
          ((.39,0,.716),(.356,0,.98),.019,'浅铝'),((.355,-.275,.98),(.355,.275,.98),.023,'铁'),
          ((.01,0,.314),(-.165,.162,-.018),.012,'铁')]:link(A,B,w,k)
    for nn,ii in enumerate([2.25,3.11,4.16,5.1,18.5,19.5,20.55,21.58]):
        cycle(ii,rng.uniform(3.32,3.96),pi+ii*pi/48+rng.uniform(-.42,.38),['黄','暗','陶红','青棚','铝框','铁','黄','绿棚'][nn])
    for _ in range(367):
        k=rng.uniform(-4.,36);r=rng.choice([rng.uniform(.6,4.98),rng.uniform(4.86,5.11)])
        x,y=station(k,r);q=rng.random()*pi*2;u,v=.073*cos(q),.073*sin(q)
        pts=[(x+u,y+v),(x-.31*v,y+.31*u),(x-u,y-v),(x+.26*v,y-.26*u)]
        b.add([(*p,H(*p)+.008) for p in pts]+[(x,y,H(x,y)+.018)],[(j,(j+1)%4,4) for j in range(4)],rng.choice(('木','枯叶','暗砖')))

    for part,bevel in [(s,.014),(t,.007),(a,.010),(b,0),(h,.006),(g,.009),(d,0)]:part.finish(bevel)
    return col
