# SPDX-License-Identifier: GPL-3.0-only
"""SCAU 五山综合体育馆.  Blender 4.5+ / 5.x. Run build(parent_collection).
Standalone mesh generator in projected metres. See SOURCES.md for evidence.
"""
from math import pi, sin, cos, hypot, atan2, ceil
import bpy
from mathutils import Vector

# Local east, north, metres. These are design lines derived from new survey.
ANCHOR = (120.5, -545.0, 0.)
POOL=[(-38,-555.0),(46.75,-555.35),(46.85,-552.5),(17.7,-503.5),(-66.45,-502.2)]
MAIN=[(101.6,-579.7),(108.3,-579.7),(108.3,-586.95),(199.9,-586.95),
      (199.9,-580.25),(213.6,-580.25),(213.45,-503.05),(195.8,-503.05),
      (195.8,-509.15),(104.85,-510.45)]
EAST=[(222.4,-546.15),(293.1,-547),(307.25,-512.05),(301.4,-512.05),
      (301.4,-505.2),(234.6,-504.25),(234.6,-510.7),(222.4,-510.7)]
# sRGB, roughness, metal. Ordered by construction system.
FINISH={
 '石英砂白':('dedcd5',.68,.02),'浅色搪瓷':('e8e7e1',.33,.18),
 '烟灰粉末钢':('777c7d',.47,.47),'碳灰窗框':('364047',.43,.43),
 '灰玻 A':('31424a',.18,.5),'灰玻 B':('475961',.21,.49),'阴影玻璃':('1d292f',.24,.39),
 '浅香槟 01':('ddd3c1',.44,.37),'浅香槟 02':('afa18e',.49,.43),'浅香槟 03':('e9e2d3',.43,.41),
 '框架银':('b7babc',.38,.62), '封檐板':('9c9c99',.5,.36),'卷材屋面':('b7b5af',.69,.09),
 '立缝铝板':('c8cdd0',.47,.45),'机组深灰':('576265',.61,.37),'机组浅灰':('9a9fa0',.51,.35),
 '花岗岩':('c9c6bf',.65,.04),'地面分缝':('908e89',.79,.12),'浅色混凝土':('bab8af',.71,.02),
 '绿釉':('1f755c',.41,.35),'土陶':('955e44',.77,.04),'地被':('7b833f',.76,.0)
}

def material(key):
    name='SCAU · 馆 / '+key
    previous=bpy.data.materials.get(name)
    if previous:return previous
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    h,rough,metal=FINISH[key]
    rgb=tuple(((x/255+.055)/1.055)**2.4 for x in bytes.fromhex(h))
    mat.diffuse_color=(*rgb,1); mat.roughness=rough; mat.metallic=metal
    tree=mat.node_tree;bsdf=tree.nodes.get('Principled BSDF')
    for field,value in [('Base Color',(*rgb,1)),('Roughness',rough),('Metallic',metal)]:
        bsdf.inputs[field].default_value=value
    def node(what,x,y):
        nd=tree.nodes.new('ShaderNode'+what);nd.location=(x,y);return nd
    def link(a,b):tree.links.new(a,b)
    if key.startswith('浅香槟'):
        # A dimple field on the folded anodized screen. Fade with clearance to
        # stop the subpixel pattern aliasing in campus shots.
        uv=node('TexCoord',-1370,0)
        xyz=node('SeparateXYZ',-1170,0);link(uv.outputs['Object'],xyz.inputs[0])
        def mathnode(op,x,y,a,b=0):
            n=node('Math',x,y);n.operation=op
            for i,o in enumerate([a,b]):
                if isinstance(o,(int,float)):n.inputs[i].default_value=o
                else:link(o,n.inputs[i])
            return n.outputs[0]
        h=mathnode('ADD',-980,180,xyz.outputs[0],xyz.outputs[1])
        a=mathnode('MULTIPLY',-800,180,h,128.)
        b=mathnode('MULTIPLY',-800,-80,xyz.outputs[2],128.)
        u=mathnode('COSINE',-630,180,a);v=mathnode('COSINE',-630,-80,b)
        k=mathnode('ADD',-460,160,u,v)
        hole=mathnode('GREATER_THAN',-290,160,k,{'浅香槟 01':1.25,'浅香槟 02':.93,'浅香槟 03':1.63}[key])
        camera=node('CameraData',-960,-320)
        ramp=node('MapRange',-750,-320);link(camera.outputs['View Distance'],ramp.inputs[0])
        for i,s in enumerate((6.,38.,1.,.0)):ramp.inputs[i+1].default_value=s
        cut=mathnode('MULTIPLY',-110,100,hole,ramp.outputs[0])
        mix=node('MixRGB',80,100);link(cut,mix.inputs[0]);mix.inputs[1].default_value=(*rgb,1)
        mix.inputs[2].default_value=(.035,.032,.023,1)
        link(mix.outputs[0],bsdf.inputs['Base Color'])
        bsdf.location=(290,250);tree.nodes.get('Material Output').location=(620,250)
    if key in ('花岗岩','浅色混凝土','石英砂白','卷材屋面','立缝铝板'):
        uv=node('TexCoord',-910,-120)
        noise=node('TexNoise',-690,-100);link(uv.outputs['Object'],noise.inputs['Vector'])
        noise.inputs['Scale'].default_value=1.4 if key=='立缝铝板' else 4.7
        noise.inputs['Detail'].default_value=5.
        mix=node('MixRGB',-420,140);link(noise.outputs['Fac'],mix.inputs[0])
        spread=.08 if key=='立缝铝板' else .185
        for i,q in enumerate([1-spread,1+spread]):mix.inputs[i+1].default_value=(*(c*q for c in rgb),1)
        link(mix.outputs[0],bsdf.inputs['Base Color'])
        bump=node('Bump',-410,-140);bump.inputs['Strength'].default_value=.19
        bump.inputs['Distance'].default_value=.0015 if key=='立缝铝板' else .008
        link(noise.outputs['Fac'],bump.inputs['Height']);link(bump.outputs[0],bsdf.inputs['Normal'])
    return mat

def loop(points):return zip(points,points[1:]+points[:1])
def along(a,b,t):return tuple(u+(v-u)*t for u,v in zip(a,b))
def frame(a,b):
    x,y=a[:2];u,v=b[:2];l=hypot(u-x,v-y);tx,ty=(u-x)/l,(v-y)/l
    def P(t,s,z):return (x+t*tx+s*ty,y+t*ty-s*tx,z)
    return l,P

def inset(poly,r):
    q=[]
    for a,b,c in zip(poly[-1:]+poly[:-1],poly,poly[1:]+poly[:1]):
        u=(Vector(b)-Vector(a)).normalized();v=(Vector(c)-Vector(b)).normalized()
        n=(u+v)*r/(1+u.dot(v))
        q.append((b[0]-n.y,b[1]+n.x))
    return q

class Fabric:
    def __init__(self,col):self.col=col;self.count=0;self.parts=[]
    def part(self,name):
        if self.count:self.flush()
        self.count+=1;self.name=name
        self.v=[];self.f=[];self.colors=[];self.smooth=[]
    def face(self,points,key):
        n=len(self.v);self.v.extend(points)
        self.f.append(tuple(range(n,len(self.v))));self.colors.append(key)
    def prism(self,low,high,key,smooth=False):
        n=len(low);k=len(self.v);self.v.extend(low);self.v.extend(high)
        self.f.extend([tuple(range(k+n-1,k-1,-1)),tuple(range(k+n,k+2*n))])
        if smooth:self.smooth.extend(range(len(self.f),len(self.f)+n))
        for i in range(n):
            a=k+i;b=k+(i+1)%n
            self.f.append((a,b,b+n,a+n))
        self.colors.extend([key]*(n+2))
    def slab(self,p,z1,z2,key):
        if sum(x*v-y*u for (x,y),(u,v) in loop(p))<0:p=p[::-1]
        self.prism([(x,y,z1) for x,y in p],[(x,y,z2) for x,y in p],key)
    def box(self,x1,x2,y1,y2,z1,z2,key):
        self.slab([(x1,y1),(x2,y1),(x2,y2),(x1,y2)],z1,z2,key)
    def rod(self,p,q,r,key,n=8,width=0):
        a,b=Vector(p),Vector(q);t=(b-a).normalized()
        if t.length<.0001:return
        u=t.cross(Vector((0,0,1)) if abs(t.z)<.98 else Vector((0,1,0))).normalized()
        v=t.cross(u)
        if width:
            rim=[u*x*width*.5+v*y*r for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        else:
            rim=[r*(u*cos(2*pi*i/n)+v*sin(2*pi*i/n)) for i in range(n)]
        self.prism([tuple(a+x) for x in rim],[tuple(b+x) for x in rim],key,not width and n>=8)
    def bar(self,p,q,w,h,col):self.rod(p,q,h*.5,col,width=w)
    def column(self,x,y,z1,z2,r,key='浅色搪瓷',sides=12):
        self.rod((x,y,z1),(x,y,z2),r,key,sides)
    def flush(self):
        m=bpy.data.meshes.new(self.name);m.from_pydata(self.v,[],self.f)
        mats=list(dict.fromkeys(self.colors))
        for k in mats:m.materials.append(material(k))
        m.polygons.foreach_set('material_index',[mats.index(k) for k in self.colors])
        for i in self.smooth:m.polygons[i].use_smooth=True
        m.update()
        ob=bpy.data.objects.new(self.name,m);self.col.objects.link(ob)
        # Keep origins at structural centroids for rotation and independent editing.
        origin=sum((Vector(x) for x in ob.bound_box),Vector())*.125
        from mathutils import Matrix
        m.transform(Matrix.Translation(-origin));ob.location=origin
        self.parts.append(ob)
    def rail(self,a,b,step=1.48):
        l,P=frame(a,b);count=max(1,ceil(l/step))
        for z,h,w in [(1.1,.062,.085),(.15,.044,.048),(.62,.034,.038)]:
            self.bar((*a[:2],a[2]+z),(*b[:2],b[2]+z),w,h,'烟灰粉末钢')
        for i in range(count+1):
            x,y,z=along(a,b,i/count);self.bar((x,y,z-.03),(x,y,z+1.09),.047,.052,'烟灰粉末钢')
        for i in range(count*6):
            if i%6:
                x,y,z=along(a,b,i/(count*6));self.bar((x,y,z+.16),(x,y,z+1.08),.018,.018,'框架银')
    def stairs(self,a,b,w,n):
        l,P=frame(a,b);rise=(b[2]-a[2])/n;run=l/n
        for i in range(n):
            t=i*run;z=a[2]+rise*(i+1)
            self.slab([P(t,-w/2,0)[:2],P(t,w/2,0)[:2],P(t+run,w/2,0)[:2],P(t+run,-w/2,0)[:2]],z-.31-abs(rise),z,'花岗岩')
        for s in [-w/2+.1,w/2-.1]:
            self.rail(P(0,s,a[2]),P(l,s,b[2]))
            self.bar(P(0,s,a[2]-.14),P(l,s,b[2]-.14),.25,.66,'石英砂白')
        self.bar(P(0,0,a[2]-.35),P(l,0,b[2]-.35),w-.11,.43,'浅色混凝土')

def glass(m,a,b,z1,z2,spacing):
    l,P=frame(a,b);n=max(1,round(l/spacing))
    for i in range(n):
        u=l*i/n;v=l*(i+1)/n
        m.face([P(u,.02,z1),P(v,.02,z1),P(v,.02,z2),P(u,.02,z2)],'灰玻 B' if (i*23%17<5) else '灰玻 A')
        m.bar(P(u,.07,z1),P(u,.07,z2),.08,.13,'碳灰窗框')
    for z in (z1+.12,z1+min(2.84,(z2-z1)*.7),z2-.1):
        m.bar(P(0,.063,z),P(l,.063,z),.12,.098,'碳灰窗框')

def envelope(m,name,p,h,counts,base,cut=-1):
    m.part(name+' / 内墙、通透首层')
    inner=inset(p,1.60)
    m.slab(inner,-.32,h-2.3,'阴影玻璃')
    m.slab(inset(p,.22),base-.46,base-.20,'封檐板')
    m.slab(inset(p,.48),h-2.32,h-1.93,'卷材屋面')
    for (a,b),(c,d) in zip(loop(p),loop(inner)):
        glass(m,c,d,.02,base-.4,1.51)
        length,P=frame(a,b);n=max(1,round(length/7.8))
        for i in range(n):
            x,y,z=P((i+.5)*length/n,-.77,0)
            m.column(x,y,-.1,base-.23,.28)
            m.column(x,y,.02,.24,.304,'封檐板')
    m.part(name+' / 麦穗折面')
    for edge,((a,b),count) in enumerate(zip(loop(p),counts)):
        l,P=frame(a,b)
        if count==0:
            m.bar(P(0,-.3,(base+h)/2),P(l,-.3,(base+h)/2),.64,h-base+.42,'石英砂白')
            continue
        w=l/count
        for j in range(count):
            # Three anodised tones alternating along an ascending ear of grain.
            lower=base-.18
            if edge==cut and j in (16,17):lower=15.48
            u=j*w
            m.bar(P(u,-.03,base-.24),P(u,-.03,h),.12,.16,'封檐板')
            m.bar(P(u,-.07,h-1.1),P(u,-2.0,h-2.06),.09,.11,'烟灰粉末钢')
            high=min(1.18,.249*w)
            for s in range(2):
                U=u+s*w/2;V=U+w/2
                a1,a2=(0.,high) if s==0 else (high,0.)
                k=(j*7+edge*5)%13
                levels=[0,.08,.135,.19,.247,.302,.357,.413,.475,.548,.64,.732,.80,.867,.925,1.]
                levels=[t if t in (0.,1.) else t+(k%3-1)*.022 for t in levels]
                shades=[1]*15
                for q in (1,3,5,7):
                    if (k+q+2*s)%7 not in (1,3):shades[q]=2
                shades[12+k%2]=3
                if k in (3,6,8,12):shades[11]=3
                if k in (1,4,7,11):shades[13]=2
                if p is POOL and (edge==4 or (edge==0 and j<10)):
                    shades=[1]*15
                if p is EAST and edge==0 and j<7:lower=16.44
                def pt(side,t):
                    pos,off=(U,a1) if not side else (V,a2)
                    dy=0 if t in (0.,1.) else -off*.72
                    return P(pos,off,lower+(h-.13-lower)*t+dy)
                for q,(i,f) in enumerate(zip(levels,levels[1:])):
                    m.face([pt(0,i),pt(1,i),pt(1,f),pt(0,f)],'浅香槟 0'+str(shades[q]))
                    m.bar(pt(0,i),pt(1,i),.013,.027,'封檐板')
                m.bar(pt(0,0),pt(0,1),.053,.063,'框架银')
                m.bar(pt(0,1),pt(1,1),.093,.083,'框架银')
                m.bar(pt(0,0),pt(1,0),.115,.155,'封檐板')
        m.bar(P(0,-.03,h-.03),P(l,-.03,h-.03),.28,.12,'框架银')
        m.bar(P(0,-.09,h-.86),P(l,-.09,h-.86),.085,.09,'烟灰粉末钢')
        m.bar(P(0,-.1,h-1.8),P(l,-.1,h-1.8),.15,.15,'烟灰粉末钢')

def shed(m,x1,x2,y1,y2,z1,z2,pitch):
    a=(x1,y1,z1);b=(x2,y1,z1);c=(x2,y2,z2);d=(x1,y2,z2)
    m.prism([(x,y,z-.18) for x,y,z in [a,b,c,d]],[a,b,c,d],'立缝铝板')
    num=round((x2-x1)/pitch)
    for i in range(num+1):
        x=x1+i*(x2-x1)/num
        m.bar((x,y1,z1+.022),(x,y2,z2+.022),.035,.048,'框架银')
    for p,q in [(a,b),(b,c),(c,d),(d,a)]:m.bar(p,q,.16,.16,'封檐板')

def fan(m,x,y,z):
    m.box(x-.62,x+.62,y-.58,y+.58,z,z+.18,'机组深灰')
    m.box(x-.68,x+.68,y-.64,y+.64,z+.18,z+1.34,'机组浅灰')
    m.box(x-.7,x+.7,y-.67,y+.67,z+1.34,z+1.45,'框架银')
    m.column(x,y,z+1.45,z+1.52,.47,'机组深灰',18)
    m.column(x,y,z+1.515,z+1.54,.14,'烟灰粉末钢',12)
    for i in range(7):
        a=i*2*pi/7
        m.bar((x+.12*cos(a),y+.12*sin(a),z+1.53),(x+.43*cos(a+.26),y+.43*sin(a+.26),z+1.53),.071,.02,'烟灰粉末钢')
    for i in range(5):
        m.box(x-.59,x+.59,y-.655,y-.64,z+.35+i*.16,z+.445+i*.16,'机组深灰')

def pool(m):
    envelope(m,'西馆 · 游泳',POOL,15.50,[19,0,13,20,13],6.72)
    m.part('西馆 / 五跨单坡采光顶')
    # Set out the ascent seen in section 1. Compress grade here because the
    # adjoining campus overview uses ground at zero rather than excavated sides.
    for ob in m.parts:
        for v in ob.data.vertices:
            x,y,z=v.co+ob.location
            drop=5.45*min(1,max(0,(3.45-x)/41.3))
            if y<-549 and x<18:
                drop=max(drop,5.45*min(1,(18-x)/22.0))
            v.co.z-=drop*max(0,min(1,(z-5.23)/8.34))
        ob.data.update()
    # Clerestory to the west. Normal to the ridges, 5 x 8.26m.
    for i in range(5):
        x=-37.85+8.26*i;y1,y2=-543.15,-508.15;h1,h2=10.01+i*1.09,9.47+i*1.09
        m.prism([(x,y1,8.04+i*1.09),(x+8.23,y1,9.12+i*1.09),(x+8.23,y2,9.12+i*1.09),(x,y2,8.04+i*1.09)],
                [(x,y1,h1),(x+8.23,y1,h2),(x+8.23,y2,h2),(x,y2,h1)],'机组深灰')
        for j in range(2):
            y=y1 if not j else y2
            m.face([(x,y-.015+j*.03,8.04+i*1.09),(x+8.23,y-.015+j*.03,9.12+i*1.09),(x+8.23,y-.015+j*.03,h2),(x,y-.015+j*.03,h1)][::1-2*j],'封檐板')
        glass(m,(x,y2),(x,y1),8.27+i*1.09,h1-.04,1.46)
        m.face([(x,y1,h1+.01),(x+8.23,y1,h2+.01),(x+8.23,y2,h2+.01),(x,y2,h1+.01)],'立缝铝板')
        for j in range(52):
            y=y1+(y2-y1)*j/51
            m.bar((x,y,h1+.031),(x+8.23,y,h2+.031),.031,.04,'框架银')
        m.bar((x,y1,h1),(x,y2,h1),.19,.17,'框架银')
    for x in [-38.24,3.85]:
        dh=5.45 if x<0 else 0
        m.box(x-.14,x+.14,-545,-506,13.52-dh,13.91-dh,'石英砂白')
    m.part('西馆 / 三角机房、管线')
    for i in range(4):
        x=9+i*4.6
        for j in range(4-i):
            fan(m,x,-541+j*2.3,13.57)
            fan(m,x+1.73,-541+j*2.3,13.57)
        m.rod((x+2.69,-544,13.87),(x+2.69,-531-i*2.3,13.87),.13,'框架银')
    for y in [-544,-544.6,-545.2]:m.rod((6,y,13.86),(27,y,13.86),.14,'框架银')
    for i in range(7):
        x=14+i*3.95;y=-507-i*6.57
        m.bar((x-1.62,y-2.04,13.9),(x+1.17,y-6.67,13.9),.92,.49,'灰玻 B')

def competition(m):
    envelope(m,'主馆 · 竞赛',MAIN,23.9,[0,0,23,0,4,18,4,0,22,16],7.12,2)
    m.part('主馆 / 双坡立边咬合屋面')
    shed(m,106.35,195.3,-578.8,-547.9,22.14,23.39,.52)
    shed(m,106.35,195.3,-547.9,-511.82,23.39,22.14,.52)
    shed(m,109.0,195.3,-586.18,-578.84,22.07,22.32,.52)
    m.box(106.18,195.47,-548.12,-547.68,23.39,23.53,'立缝铝板')
    m.box(196.1,212.68,-579.4,-503.75,21.85,22.21,'卷材屋面')
    for x in (196.27,212.5):
        m.box(x-.13,x+.13,-579.7,-503.51,22.21,22.79,'浅色混凝土')
    for y in range(-577,-505,9):
        m.box(196.4,212.39,y-.025,y+.025,22.21,22.24,'封檐板')
    for y in (-576,-572,-568,-516,-512,-508):
        for x in (200.2,202.25,204.3,206.35):fan(m,x,y,22.21)
    m.part('主馆 / 入口、立柱与北面骑楼')
    for i in range(7):
        x=202.27+i*1.37
        m.box(x,x+.48,-580.31,-580.11,1.17,4.05,'灰玻 A')
    m.box(199.96,213.46,-580.05,-578.47,.04,6.78,'石英砂白')
    m.box(171.88,180.12,-585.71,-585.1,5.23,15.46,'阴影玻璃')
    glass(m,(171.88,-585.71),(180.12,-585.71),5.28,15.35,1.06)
    m.box(175.68,199.25,-590.68,-585.74,13.13,13.72,'石英砂白')
    for i in range(4):m.column(176.23+i*7.42,-589.97,5.2,13.26,.36)
    # The open reveal at the south-west stair encloses the round crest.
    m.box(101.61,108.17,-580.25,-578.4,5.25,23.76,'封檐板')
    m.box(101.57,102.23,-587,-579.36,5.12,23.75,'石英砂白')
    for i in range(4):
        x=101.71+i*1.65
        y1,y2=(-587.03,-587.76) if i%2==0 else (-587.76,-587.03)
        m.face([(x,y1,6.89),(x+1.65,y2,6.89),(x+1.65,y2,21.51),(x,y1,21.51)],'浅香槟 01')
        m.bar((x,y1,6.89),(x,y1,21.51),.09,.13,'封檐板')
    m.bar((101.71,-587.03,21.51),(108.31,-587.03,21.51),.52,.16,'框架银')
    m.bar((101.63,-586.86,23.72),(108.82,-586.86,23.72),.32,.31,'框架银')
    m.rod((101.52,-583.52,18.75),(101.36,-583.52,18.75),1.84,'石英砂白',36)
    m.rod((101.35,-583.52,18.75),(101.22,-583.52,18.75),1.66,'绿釉',36)
    m.rod((101.21,-583.52,18.75),(101.18,-583.52,18.75),1.34,'石英砂白',36)
    m.rod((101.17,-583.52,18.75),(101.11,-583.52,18.75),1.23,'绿釉',36)
    m.box(131.4,195.69,-510.87,-503.37,4.49,5.22,'石英砂白')
    m.box(131.4,195.69,-510.82,-503.37,16.41,17.34,'石英砂白')
    for z in [5.22,17.34]:m.rail((131.5,-503.47,z),(195.65,-503.47,z))
    for i in range(9):
        x=132.56+7.75*i
        m.column(x,-504.47,-.19,16.43,.35)
    m.stairs((116.75,-506.22,.1),(131.40,-506.22,5.22),5.88,32)
    m.stairs((196.4,-499.18,.1),(181.7,-499.18,5.22),5.73,32)
    m.box(173.2,181.7,-504.06,-496.24,4.62,5.22,'石英砂白')
    m.rail((173.3,-496.4,5.22),(181.7,-496.4,5.22))
    m.rail((173.3,-496.4,5.22),(173.3,-503.5,5.22))

def training(m):
    envelope(m,'东馆 · 训练',EAST,22.05,[16,9,0,0,16,0,3,8],7.02)
    m.part('东馆 / 屋盖与东端网架')
    shed(m,239.76,284.63,-546.01,-526.0,20.49,21.55,.53)
    shed(m,239.76,284.63,-526.0,-505.73,21.55,20.49,.53)
    for i in range(3):
        x=225.1+3.36*i
        for j in range(4):fan(m,x,-523+j*2.03,20.12)
    for i in range(5):
        y=-539+i*7.7
        m.bar((284.71,y,20.61),(294+i*3.03,y,20.61),.27,.36,'框架银')
    for x in (287.2,291.36):
        m.bar((x,-545,20.64),(x,-507,20.64),.14,.23,'框架银')
    m.part('东馆 / 辅房、连廊及台阶')
    m.box(211.78,224.62,-544.2,-523.26,4.51,5.16,'石英砂白')
    m.box(212.75,245.2,-569.14,-545.2,11.36,11.94,'卷材屋面')
    m.box(212.6,245.28,-569.3,-568.95,10.78,11.77,'石英砂白')
    m.box(244.76,245.25,-569.26,-545.09,10.78,11.77,'石英砂白')
    m.box(213.01,244.06,-564.77,-545.28,6.7,11.53,'阴影玻璃')
    glass(m,(213.01,-564.77),(244.06,-564.77),6.73,11.37,1.42)
    m.box(211.78,224.62,-544.2,-523.26,10.48,10.98,'卷材屋面')
    glass(m,(213.45,-544.2),(222.4,-544.2),5.13,10.51,1.6)
    glass(m,(222.4,-523.26),(213.45,-523.26),5.13,10.51,1.6)
    m.box(212.76,244.13,-569.73,-544.3,-.22,6.39,'浅色混凝土')
    m.box(212.71,244.57,-570.15,-544.24,6.39,6.64,'石英砂白')
    m.box(213.65,243.99,-569.6,-545.03,6.64,6.78,'卷材屋面')
    m.box(244.11,267.72,-550.18,-544.2,-.13,6.29,'石英砂白')
    m.box(244.12,267.78,-550.25,-545.2,6.29,6.64,'卷材屋面')
    for i in range(14):
        x=244.8+i*1.63
        m.box(x,x+.56,-550.23,-550.08,1.26,4.02,'灰玻 A')
    m.box(214.02,244.04,-578.9,-569.82,-.13,3.78,'石英砂白')
    m.box(214.05,244.31,-579.04,-569.69,3.78,4.02,'卷材屋面')
    for i in range(18):
        x=215.08+1.57*i;m.box(x,x+.52,-579.01,-578.83,.68,3.24,'灰玻 A')
    m.stairs((258.77,-557.78,.11),(244.1,-557.78,6.63),6.2,39)
    m.rail((244.33,-569.89,6.64),(244.33,-561.1,6.64))
    m.rail((244.33,-554.49,6.64),(244.33,-546.15,6.64))

def links(m):
    z=3.18
    m.part('环廊 / 西端回转坡道与大台阶')
    # Concave walkway wrapping a planted void at the western tip.
    loop1=[(-46,-558.76),(-38,-554.91),(-54.91,-524.06),(-57.96,-524.9),(-60.75,-524.2),(-65.66,-513.03),(-65.66,-510.06),(-64.93,-508.77),(-63.34,-508.12),(-66.5,-502.18),(-70.08,-504.34),(-72.71,-508.39),(-73.66,-513.19),(-62.84,-534.93),(-58.01,-544.65)]
    m.slab(loop1,2.39,z,'石英砂白')
    m.slab([(-46,-558.76),(46.78,-558.76),(46.78,-554.75),(-40.25,-554.75)],2.44,z,'花岗岩')
    for i in [2,3,4,5,6,7,9,10,11,12,13]:
        m.rail((*loop1[i],z),(*loop1[i+1],z))
    m.stairs((-72.77,-555.32,.1),(-54.15,-549.11,z),7.3,33)
    for x,y in [(-68.52,-509.16),(-65.48,-521.2),(-60.88,-530.02),(-56.85,-539),(-51.65,-548.11)]:
        m.column(x,y,-.1,2.46,.32)
    m.rail((-47.7,-555.2,z),(-45.95,-558.66,z))
    m.rail((-45.95,-558.66,z),(-1.86,-558.66,z))
    m.part('环廊 / 西侧楼梯与跨街连桥')
    m.stairs((-12.48,-563.11,.1),(-1.76,-563.11,z),7.6,33)
    m.box(-1.79,19.52,-568.39,-558.75,2.44,z,'花岗岩')
    m.box(19.51,45.65,-560.14,-558.75,2.44,z,'花岗岩')
    m.stairs((19.54,-564.21,z),(27.65,-564.21,z+1.02),7.26,6)
    m.box(27.65,36.81,-567.84,-560.58,z+.31,z+1.02,'花岗岩')
    for side in (-567.72,-560.7):m.rail((27.65,side,z+1.02),(36.81,side,z+1.02))
    m.stairs((36.81,-564.21,z+1.02),(44.85,-564.21,5.22),7.26,6)
    z=5.22
    m.box(44.83,96.48,-568.4,-560.13,4.48,z,'花岗岩')
    m.box(45.66,46.77,-560.13,-558.75,4.48,z,'花岗岩')
    m.rail((-1.76,-568.26,3.18),(19.6,-568.26,3.18))
    m.rail((44.85,-568.26,z),(96.58,-568.26,z))
    m.rail((46.74,-560.25,z),(96.3,-560.25,z))
    for x in range(-41,45,8):m.column(x,-556.69,-.05,2.48,.26)
    for x in (1.56,10.71,18,28,36,44):
        for y in (-566.64,-561.35):m.column(x,y,-.08,2.63+(2.0 if x>40 else 1 if x>25 else 0),.27)
    for y in [-567.23,-564.32,-561.32]:
        m.bar((44.83,y,4.28),(96.5,y,4.28),.43,.46,'浅色混凝土')
    for x in (53.3,85.7):
        for y in (-566.23,-562.33):
            for dx in (-2.98,2.98):m.bar((x,y,-.05),(x+dx,y,4.43),.83,1.04,'石英砂白')
    m.part('环廊 / 主馆南、西侧')
    m.slab([(96.45,-588.5),(109.48,-588.5),(109.48,-591.88),(213.7,-590.3),(213.7,-579.9),(199.43,-579.9),(199.43,-585.67),(106.86,-585.67),(106.86,-579.56),(102.02,-579.56),(104.79,-522.65),(98.17,-522.92),(96.18,-557.44)],4.45,z,'花岗岩')
    m.stairs((101.43,-513.02,.09),(101.43,-522.92,z),6.13,33)
    m.rail((98.32,-522.93,z),(96.27,-559.99,z))
    m.rail((96.56,-568.45,z),(96.56,-588.33,z))
    m.rail((96.56,-588.33,z),(109.53,-588.33,z))
    m.rail((109.53,-591.75,z),(213.5,-590.17,z))
    m.rail((213.5,-590.17,z),(213.5,-580.46,z))
    m.stairs((98.8,-590.22,.1),(109.53,-590.22,z),3.15,32)
    for i in range(8):m.column(99.42+(7-i)*.25,-526-8.09*i,-.09,4.49,.29)
    for i in range(13):m.column(110.25+8.38*i,-589.83+.112*i,-.09,4.49,.29)

PARASOLS=[
 (33.4,-508.1),(45.7,-508.1),(55,-513.5),(39.7,-518.67),(55,-524.06),
 (61,-534.36),(51.99,-539.74),(58,-550.02),(48.71,-555.44),(62.1,-560.6),
 (82.31,-560.52),(91.57,-555.35),(91.57,-544.88),(87.77,-529.19),(99.97,-529.19),
 (93.75,-518.66),(93.75,-508.13),(75.13,-542.15),(74.82,-524.06),(84.51,-513.4)]
def trees(m):
    m.part('树伞广场 / 花池、铺地')
    # Keep the surveyed vehicle corridor around x=68 clear.
    m.slab([(46.68,-558.77),(57.08,-558.77),(54.97,-506.81),(50.91,-501.98),(17.85,-502.06)],-.19,.096,'花岗岩')
    m.slab([(80.91,-578.55),(101.6,-578.55),(104.83,-510.48),(104.8,-501.91),(82.03,-501.91),(79.15,-511.13)],-.19,.096,'花岗岩')
    for i in range(17):
        y=-578.03+4.46*i
        m.bar((81,y,.1),(101.42,y,.1),.024,.01,'地面分缝')
    for x in [83.22,87.68,92.14,96.6]:m.bar((x,-578.1,.1),(x,-502.42,.1),.024,.01,'地面分缝')
    for x,y in [(86.8,-566.61),(82.9,-541.27),(48.4,-548.13),(41.8,-531.4),(94.51,-511.87)]:
        m.box(x-3.8,x+3.8,y-1.74,y+1.74,.07,.61,'土陶')
        m.box(x-3.57,x+3.57,y-1.57,y+1.57,.61,.74,'地被')
    for i,(x,y) in enumerate(PARASOLS):
        m.part('树伞 %02d / %s'%(i+1,'西' if i<10 else '东'))
        r=5.84;z=10.82 if i<10 else 11.11
        m.column(x,y,-.12,z,.253,'浅色搪瓷',16)
        for h,t in [(.34,.32),(z-1.61,.29),(z-1.35,.32),(z-.24,.47)]:
            m.column(x,y,h,h+.11,t,'浅色搪瓷',16)
        origin=(x,y,z)
        rim=[(x+r*cos(j*pi/3),y+r*sin(j*pi/3),z+.13) for j in range(6)]
        for j,(a,b) in enumerate(loop(rim)):
            m.bar(a,b,.119,.167,'浅色搪瓷')
            m.bar(origin,a,.126,.158,'浅色搪瓷')
            m.bar((x,y,z-1.32),along(origin,a,.71),.116,.129,'浅色搪瓷')
            if (i*2+j*7)%6 in (1,2,4):
                for k in range(1,15):
                    m.bar(along(origin,a,k/15),along(origin,b,k/15),.115,.091,'浅色搪瓷')
            else:
                verts=[origin,a,b]
                m.prism(verts,[(u,v,h+.09) for u,v,h in verts],'浅色搪瓷')
                for t in (.34,.68):
                    m.bar(along(origin,a,t),along(origin,b,t),.084,.14,'石英砂白')

def build(parent_collection):
    """Create independent named mesh parts and return the container collection."""
    allcol=bpy.data.collections.new('五山 · 华南农业大学综合体育馆')
    parent_collection.children.link(allcol)
    allcol['osm_site']=1492101786
    allcol['survey_origin']='113.353° E, 23.160° N · XY 102400, 110750 m/deg'
    allcol['source']='© OpenStreetMap contributors ODbL 1.0 | https://www.openstreetmap.org/copyright'
    for name,f in [('01 西 · 游泳馆',pool),('02 中 · 竞赛馆',competition),('03 东 · 训练馆',training),('04 步行系统',links),('05 树伞广场',trees)]:
        sub=bpy.data.collections.new(name);allcol.children.link(sub)
        data=Fabric(sub);f(data);data.flush()
    return allcol
