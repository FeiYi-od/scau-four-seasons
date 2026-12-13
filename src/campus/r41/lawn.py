# SPDX-License-Identifier: GPL-3.0-only
"""Zhuming Lawn, South China Agricultural University. R41 asset for Wushan_28c.
Only evidence-supported objects. No billboards. Plan coordinates in campus metre space.
See r41/refs/lawn/校核.md. Ground samples are interpolated from the actual R28c terrain.
"""
import bpy, math, random, json, struct
from pathlib import Path
from mathutils import Vector as V
from math import sin, cos, tau, floor, radians
C=(-818.60,58.30)
TITLE='R41 · 竹铭草海'
TERMS='立春 雨水 惊蛰 春分 清明 谷雨 立夏 小满 芒种 夏至 小暑 大暑 立秋 处暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至 小寒 大寒'.split()
RESOURCES = Path(__file__).resolve().parent / "resources"
DEM=struct.unpack('<12000h',(RESOURCES / 'height.i16').read_bytes())
def h(x,y):
    X=min(78.999,max(0.,x+852));Y=min(148.999,max(0.,y+10))
    i,j=floor(X),floor(Y);u=X-i;v=Y-j;k=i*150+j
    return ((DEM[k]*(1-u)+DEM[k+150]*u)*(1-v)+(DEM[k+1]*(1-u)+DEM[k+151]*u)*v)*.001
def lin(c):return tuple((int(c[k:k+2],16)/255.)**2.2 for k in (0,2,4))+(1.,)
def material(n,a,b=None,scale=1.,grain=32,d=.003,rough=.81,transmit=0.,bark=False):
    mat=bpy.data.materials.new('竹铭｜'+n);mat.diffuse_color=lin(a);mat.use_nodes=True
    if hasattr(mat,'surface_render_method'):mat.surface_render_method='DITHERED'
    tree=mat.node_tree;t=tree.nodes;link=tree.links.new
    def node(typ,x,y):
        ob=t.new(typ);ob.location=x,y;return ob
    p=t.get('Principled BSDF');p.location=280,50
    p.inputs['Base Color'].default_value=lin(a);p.inputs['Roughness'].default_value=rough
    p.inputs['Specular IOR Level'].default_value=.28 if not transmit else .24
    out=t.get('Material Output');out.location=900,80
    if b:
        co=node('ShaderNodeTexCoord',-1120,190).outputs['Object']
        if bark:
            m=node('ShaderNodeVectorMath',-902,240);m.operation='MULTIPLY';m.inputs[1].default_value=(1.58,1.58,.36);link(co,m.inputs[0]);co=m.outputs[0]
        def tex(n,y):
            f=node('ShaderNodeTexNoise',-622,y);f.noise_dimensions='3D';f.inputs['Scale'].default_value=n;f.inputs['Detail'].default_value=4.1;f.inputs['Roughness'].default_value=.64;f.inputs['Distortion'].default_value=.22
            link(co,f.inputs['Vector']);return f.outputs['Fac']
        f=tex(scale,220);r=node('ShaderNodeValToRGB',-282,230);link(f,r.inputs[0])
        for i,col in enumerate((a,b)):
            e=r.color_ramp.elements[i];e.position=.25+.50*i;e.color=lin(col)
        link(r.outputs[0],p.inputs['Base Color'])
        if d:
            f=tex(grain,-172);bump=node('ShaderNodeBump',-270,-223);bump.inputs['Distance'].default_value=d;bump.inputs['Strength'].default_value=.44
            link(f,bump.inputs['Height']);link(bump.outputs['Normal'],p.inputs['Normal'])
    if transmit:
        tr=node('ShaderNodeBsdfTranslucent',283,-325)
        if b:link(r.outputs[0],tr.inputs[0])
        else:tr.inputs[0].default_value=lin(a)
        mix=node('ShaderNodeMixShader',670,80);mix.inputs[0].default_value=transmit
        link(p.outputs[0],mix.inputs[1]);link(tr.outputs[0],mix.inputs[2]);link(mix.outputs[0],out.inputs[0])
    return mat
class Geometry:
    def __init__(self):
        self.v=[];self.f=[];self.mi=[]
    def poly(self,q,k=0):
        self.f.append(tuple(q));self.mi.append(k)
    def mesh(self,coll,name,mats,origin=None,smooth=False,bevel=0):
        if not self.v:return
        o=origin or (C[0],C[1],10)
        arr=[(p[0]-o[0],p[1]-o[1],p[2]-o[2]) for p in self.v]
        m=bpy.data.meshes.new(name);m.from_pydata(arr,[],self.f)
        for a in mats:m.materials.append(a)
        m.polygons.foreach_set('material_index',self.mi)
        if smooth:m.polygons.foreach_set('use_smooth',[True]*len(self.f))
        m.update()
        ob=bpy.data.objects.new(name,m);ob.location=o;coll.objects.link(ob)
        if bevel:
            b=ob.modifiers.new('边角打磨','BEVEL');b.width=bevel;b.segments=2;b.limit_method='ANGLE';b.angle_limit=.56
        return ob
    def band(self,previous,new,n,k):
        for i in range(n):self.poly([previous+i,previous+(i+1)%n,new+(i+1)%n,new+i],k)
    def wood(self,points,rad,n,mat,rng):
        n0=len(self.v);last=None;axis=V((1,0,0));offset=rng.random()*tau
        for i,(pt,r) in enumerate(zip(points,rad)):
            tangent=(points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
            if abs(axis.dot(tangent))>.96:axis=V((0,1,0))
            axis=(axis-tangent*axis.dot(tangent)).normalized();ortho=tangent.cross(axis);new=len(self.v)
            for j in range(n):
                a=j*tau/n
                w=r*(1+.065*sin(3*a+offset)+.04*sin(5*a+offset+i*.55)+rng.uniform(-.043,.043))
                self.v.append(pt+w*(axis*cos(a)+ortho*sin(a)))
            if last is not None:self.band(last,new,n,mat)
            last=new
        self.poly(reversed(range(n0,n0+n)),mat);self.poly(range(last,last+n),mat)
def courtyard(col,rng):
    # Nearly circular pink-tan surface on ortho imagery. Paver sizes and rise are inferred.
    mx,my=C
    paving=[material('烧面铺装 '+str(j+1),a,b,2.3,116,.0019) for j,(a,b) in enumerate([('9e7966','ceb69d'),('a38170','c9b298'),('9a7167','ceb09d'),('927260','d3af9a'),('875c48','b98974')])]
    curb=material('细砂边石','b29478','dec9af',4,93,.0022)
    baseMat=material('风化勾缝','665143','957667',8,50,.0023)
    earth=material('树池表土','38271d','705535',4.6,80,.008)
    def z(x,y,r):
        return h(x,y)+.036+max(0.,1-r/11.20)*.26
    def point(r,a,d=0):
        x=mx+r*cos(a);y=my+r*sin(a);return (x,y,z(x,y,r)+d)
    disk=Geometry();segments=176
    for i in range(25):
        r=.001+i*10.98/24;off=len(disk.v)
        for j in range(segments):
            disk.v.append(point(r,j*tau/segments,-.023))
        if i:
            for j in range(segments):
                b=off-segments;u=(j+1)%segments
                disk.poly([b+j,off+j,off+u,b+u],0 if i<4 else 1)
    disk.mesh(col,'环场 · 种植池及缝底',[earth,baseMat])
    # Build a continuous, gently rising spiral of individually separated units.
    g=Geometry()
    a0=-2.28;rin=1.64;rout=10.98;turns=4.0
    def spiral(turn,band):
        return min(rout,max(rin,rin+(rout-rin)*(turn+band)/turns))
    # spiral spans four turns; seven strips of slightly varied warm masonry per turn
    for turn in range(-1,4):
        for band in range(7):
            rref=spiral(turn+.5,(band+.5)/7)
            count=max(12,round(tau*rref/.57))
            for j in range(count):
                t0=turn+j/count;t1=turn+(j+1)/count
                a=t0+.0028/(rref*tau);b=t1-.0028/(rref*tau)
                lo,hi=band/7,(band+1)/7
                if min(spiral(a,hi)-spiral(a,lo),spiral(b,hi)-spiral(b,lo))<.020:continue
                top=[point(spiral(u,k)+d,a0+u*tau)for u,k,d in [(a,lo,.003),(a,hi,-.003),(b,hi,-.003),(b,lo,.003)]]
                v=len(g.v);g.v+=top+[(x,y,w-.075)for x,y,w in top]
                im=4 if band==0 else rng.choices(range(4),[43,31,14,12])[0]
                g.poly([v,v+1,v+2,v+3],im);g.poly([v+7,v+6,v+5,v+4],im)
                g.band(v+4,v,4,im)
    g.mesh(col,'螺旋上行 · 环形步道',[*paving],bevel=.0025)
    g=Geometry()
    for r in (1.53,11.07):
        n=int(r*tau/.59)
        for j in range(n):
            a=j*tau/n+.003/r;b=(j+1)*tau/n-.003/r
            top=[point(R,A,.021 if r>3 else .08) for R,A in [(r-.093,a),(r+.093,a),(r+.093,b),(r-.093,b)]]
            v=len(g.v);g.v+=top+[(x,y,w-.21)for x,y,w in top]
            g.poly([v,v+1,v+2,v+3]);g.poly([v+7,v+6,v+5,v+4]);g.band(v+4,v,4,0)
    g.mesh(col,'环场 · 外缘与树圈',[curb],bevel=.0053)
def stones(col,rng):
    rock=[material('黄蜡石 '+str(i+1),a,b,6.4,48,.012,.66)for i,(a,b)in enumerate([('96663b','e8bc79'),('94673d','ddad70'),('aa7954','efd098'),('ad7241','e1b370'),('a87b52','f6d5a8')])]
    vermilion=material('节气题刻 · 赭红','792817','a04427',19,95,.0003)
    letters=json.loads((RESOURCES / 'glyphs.json').read_bytes());mx,my=C
    for i,word in enumerate(TERMS):
        a=tau*(.25-i/24)+rng.uniform(-.012,.012)
        t=V((-sin(a),cos(a),0));inward=V((-cos(a),-sin(a),0));up=V((0,0,1))
        # face is a tilted, dressed patch within the irregular glacial profile
        angle=radians(rng.uniform(20,31));u=t;v=up*cos(angle)+inward*sin(angle);w=up*sin(angle)-inward*cos(angle)
        rad=rng.uniform(11.39,11.61);x=mx+rad*cos(a);y=my+rad*sin(a)
        base=h(x,y)
        mid=V((x,y,base+rng.uniform(.218,.34)))
        half=rng.uniform(.53,.71);ht=rng.uniform(.32,.405);dep=rng.uniform(.38,.58)
        n=19;g=Geometry();off=rng.uniform(0,tau)
        for k,(spread,depth) in enumerate([(.06,-.91),(.68,-.74),(.97,-.34),(1.,-.045),(.89,.232),(.69,.385)]):
            start=len(g.v)
            for j in range(n):
                b=tau*j/n+.04*sin(3*j+.4*k+off)
                shape=spread*(1+.073*sin(b*3+off)+.055*sin(b*5+.6*k)+rng.uniform(-.043,.043))
                dd=depth+rng.uniform(-.06,.06) if k<5 else depth
                xx=half*shape*cos(b);yy=ht*shape*sin(b)
                # Slightly flattened crown but irregular edge and a broader buried foot.
                if yy<0:yy*=1.37
                g.v.append(mid+u*xx+v*yy+w*(dep*dd))
            if k:g.band(start-n,start,n,0)
        g.poly(reversed(range(n)));g.poly(range(len(g.v)-n,len(g.v)))
        ob=g.mesh(col,'黄蜡石 · %02d %s'%(i+1,word),[rng.choice(rock)],mid,smooth=True)
        ob['性质']='环阵及题字内容有校方记载，字形、石形、角度及逐石方位推定'
        sub=ob.modifiers.new('圆蚀 · 保形','BEVEL');sub.width=.025;sub.segments=3;sub.angle_limit=.38
        lettersObj=Geometry()
        for j,ch in enumerate(word):
            verts,faces=letters[ch];start=len(lettersObj.v)
            for dx,dy in verts:
                lettersObj.v.append(mid+u*((j-.5)*.225+.226*dx)+v*(.226*dy-.019)+w*(.385*dep+.0024))
            for q in faces:lettersObj.poly([start+m for m in q])
        label=lettersObj.mesh(col,'节气题字 · '+word,[vermilion],mid)
        label.parent=ob;label.location=(0,0,0)
def camphor(col,rng):
    # Central pollarded camphor. Main stem and retained scaffold follow the silhouette of the school's photo.
    bark=material('樟皮 · 灰青裂纹','251f19','85745a',5.9,32,.014,.9,bark=True)
    tip=material('二年枝','4b3b2c','918064',6.7,46,.0031,bark=True)
    cut=material('截口','796044','b49569',9.,27,.0031)
    leafm=[material('樟叶 '+str(i+1),a,b,14,25,0,.52,.26) for i,(a,b)in enumerate([('264012','65822f'),('263f18','769744'),('314b1e','74952d'),('506221','97af44'),('344e16','72963d'),('5d701a','b4c753'),('4d6325','86a845')])]
    z0=h(*C)+.24;origin=V((*C,z0));tree=Geometry();twigs=Geometry();leaves=Geometry()
    def trunk(a,r,n=12):
        tree.wood([origin+V(p)for p in a],r,n,0,rng)
    up=V((0,0,1))
    trunk([(.07,.02,-.31),(.06,.0,.02),(.012,.0,.31),(-.09,.02,1.16),(-.075,.15,2.08),(-.22,.22,3.02),(-.115,.21,3.88),(-.19,.27,4.21),(-.12,.31,4.69),(-.15,.30,5.01)],
          [.61,.55,.436,.35,.328,.318,.326,.345,.224,.119],25)
    for j in range(9):
        a=tau*j/9+rng.uniform(-.18,.18);u=V((cos(a),sin(a),0));v=up.cross(u)
        tt=(.61,.17,.025,-.061,-.124)
        seq=[origin+u*s+v*rng.uniform(-.07,.07)+up*d for s,d in zip((.14,.43,.6,.86,1.2),tt)]
        tree.wood(seq,[.205,.177,.143,.093,.051],10,0,rng)
    primary=[
      [(-.19,.2,3.68),(-.54,.24,4.3),(-1.05,.22,4.81),(-1.59,.26,5.09),(-2.17,.25,5.30)],
      [(-.19,.2,3.8),(.125,.28,4.31),(.16,.22,4.83),(.59,.26,5.20),(.70,.24,5.67)],
      [(-.14,.18,3.33),(.12,-.2,3.95),(.53,-.54,4.19),(.96,-.94,4.87),(1.1,-1.05,5.36)],
      [(-.23,.23,3.11),(-.10,.51,3.58),(-.13,.79,3.95),(-.18,1.13,4.15),(-.66,1.45,4.46)],
      [(-.25,.23,3.15),(-.70,.14,3.77),(-1.06,-.02,4.20),(-1.41,-.3,4.45),(-1.78,-.51,4.46)]]
    for p in primary:
        trunk(p,[.217,.181,.148,.119,.083],14)
        v=(V(p[-1])-V(p[-2])).normalized()
        tree.wood([origin+V(p[-1]),origin+V(p[-1])+v*.008],[.076,.067],14,2,rng)
    def randv():
        return V((rng.uniform(-1,1),rng.uniform(-1,1),rng.uniform(-1,1)))
    def blade(b,vec,l,sh):
        sign=rng.choice((-1,1));v0=vec.normalized()
        axis=v0.cross(up)
        if axis.length<.05:axis=V((1,0,0))
        axis=(axis.normalized()+up*rng.uniform(-.52,.52)).normalized()
        half=l*rng.uniform(.157,.238)
        h=b+v0*l*.37+up*l*.025;tip=b+v0*l-up*rng.uniform(.07,.28)*l
        mid=h.lerp(tip,.49)+up*l*.05
        k=len(leaves.v);leaves.v.extend([b,h,h-axis*half-up*l*.049,h+axis*half-up*l*.045,mid,mid-axis*half*.73-up*l*.035,mid+axis*half*.73-up*l*.039,tip])
        for f in ((0,1,2),(0,3,1),(2,1,4,5),(1,3,6,4),(5,4,7),(4,6,7)):
            leaves.poly([k+j for j in f],sh)
    def branch(pt,vec,length,width,n,age):
        a=vec.normalized();j=3 if n==0 else 5
        points=[pt]
        for q in range(j):
            a=(a+randv()*(.28 if n==0 else .18)+up*rng.uniform(-.066,.125)).normalized()
            points.append(points[-1]+a*(length/j))
        twigs.wood(points,[width*(1-.77*i/j) for i in range(j+1)],5 if n<2 else 8,min(1,int(n<2)),rng)
        if n==0:
            phi=rng.uniform(0,tau);sh0=rng.choice((0,1,1,2,4,4,6,3,5))
            for nleaf in range(rng.randint(16,23)):
                t=rng.uniform(.21,.996)*j;k=floor(t)
                b=points[k].lerp(points[k+1],t-k)
                phi+=2.41+rng.uniform(-.36,.36)
                axis=V((cos(phi),sin(phi),rng.uniform(-.48,.65)))
                v=axis+vec*.37
                blade(b,v,rng.uniform(.089,.157),sh0 if rng.random()<.77 else rng.randint(0,6))
            return
        phase=rng.random()*tau
        for b in range(5 if n>1 else 7):
            phase+=2.40+rng.uniform(-.41,.41)
            vec2=V((cos(phase),sin(phase),rng.uniform(-.3,.7)))
            if n==1:vec2.z-=.45
            a3=(vec2*.75+a*(.72 if n>1 else .38)+up*(.52 if n>1 else .05)).normalized()
            start=points[rng.choice([2,3,4,5,5])]
            branch(start,a3,length*rng.uniform(.47,.78),width*.48,n-1,age+1)
    shoots=[]
    for i,p in enumerate(primary):
        for j in range(3):
            v=V(p[-1-j%2]); rise=rng.uniform(.86,1.58)
            shoots.append((v,V((.28*v.x+rng.uniform(-.62,.62),.25*v.y+rng.uniform(-.5,.52),rise)),rng.uniform(1.02,1.70),.042))
    for j in range(6):
        r=rng.uniform(0,tau)
        shoots.append((V((-.13,.31,rng.uniform(4.58,4.95))),V((.38*cos(r),.42*sin(r),1.2)),rng.uniform(1.4,2.03),.049))
    for j,(pt,v,length,w) in enumerate(shoots):
        branch(origin+pt,v,length*1.15,w,3 if j%4 else 2,0)
    main=tree.mesh(col,'樟树 · 板根及保留主杈',[bark,tip,cut],origin,smooth=True)
    secondary=twigs.mesh(col,'樟树 · 萌蘖新梢',[bark,tip],origin,smooth=True)
    crown=leaves.mesh(col,'樟树 · 侧脉折叶',leafm,origin,smooth=False)
    for o in (main,secondary,crown):o.scale=(1.32,1.25,1.47)
    main['尺度依据']='根据校方草地实拍相对于外侧石环投影宽度估算，非树高实测'
def meadow(col,rng):
    # Short turf broken up with bent single blades, concentrated along the visible path.
    grass=[material('草海 · '+str(i),a,transmit=.14,rough=.8) for i,a in enumerate(['78813b','7c8a3f','8a9a46','638025','99a547','6b821b','9c9845','a28e45','b59457'])]
    leaves=[material('樟叶凋落 '+str(i),a) for i,a in enumerate(['795035','a46c37','b78a54','946f39'])]
    tufts=Geometry();litter=Geometry()
    # The footprint of the ground paths is kept clear. Terrain sampler uses unmodified R28c DSM.
    for j in range(28100):
        choice=rng.random()
        if choice<.41:
            a=rng.random()*tau;r=rng.uniform(11.2,14.55)
            x=C[0]+cos(a)*r;y=C[1]+sin(a)*r
        elif choice<.68:
            x=rng.uniform(-827,-797);y=rng.uniform(69,120)
        else:
            x=rng.uniform(-827,-784);y=rng.uniform(35,95)
        if (x-C[0])**2+(y-C[1])**2<11.18**2:continue
        z=h(x,y);d=sin(x*.31)*sin(y*.62)+.7*sin(x*2.1+y*.36)
        t0=rng.uniform(0,tau);hi=rng.uniform(.024,.082);sh=6 if d>1 else 0
        for k in range(rng.randint(3,6)):
            t=t0+k*2.1;off=rng.uniform(.005,.068)
            px=x+cos(t)*off;py=y+sin(t)*off
            w=rng.uniform(.0019,.0052);l=hi*rng.uniform(.62,1.19)
            b=(px,py,z-.001);u=(cos(t)*w,sin(t)*w,0)
            v=(-sin(t)*l*.61+l*.17,cos(t)*l*.63,l)
            n=len(tufts.v)
            tufts.v.extend([(px-u[0],py-u[1],b[2]),(px+u[0],py+u[1],b[2]),(px+u[0]+v[0]*.35,py+u[1]+v[1]*.35,z+l*.58),(px+v[0],py+v[1],z+l),(px-u[0]*.7+v[0]*.33,py-u[1]*.7+v[1]*.33,z+l*.56)])
            i=rng.randint(sh,min(sh+5,8))
            tufts.poly([n,n+1,n+2,n+4],i);tufts.poly([n+4,n+2,n+3],i)
    for j in range(510):
        a=rng.random()*tau;r=rng.choices([rng.uniform(1.68,11),rng.uniform(11.55,18.7)],[23,77])[0]
        x=C[0]+cos(a)*r;y=C[1]+sin(a)*r
        z=h(x,y)+(.038+max(0.,1-r/11.2)*.26 if r<11.05 else .008)
        b=V((x,y,z));a=rng.uniform(0,tau);u=V((cos(a),sin(a),.046))*rng.uniform(.06,.135);w=V((-sin(a),cos(a),0))*.18*u.length
        n=len(litter.v);p=b+u*.44
        litter.v.extend([b,p+w,p-w,p+V((0,0,.005)),b+u]);mi=rng.randint(0,3)
        litter.poly([n,n+1,n+3,n+2],mi);litter.poly([n+2,n+3,n+1,n+4],mi)
    tufts.mesh(col,'草海 · 短叶与枯叶层',grass);litter.mesh(col,'草海 · 散叶',leaves)
def lawn_colour(col,rng):
    # Thin groundcover skin over real DSM. Millimetre-scale furrows, colour and clippings.
    mat=material('草层 · 新梢与老茎','45602a','a6ad53',.31,39,.014,.92)
    nd=mat.node_tree;nodes=nd.nodes;link=nd.links.new
    p=nodes.get('Principled BSDF')
    ramp=next(o for o in nodes if o.type=='VALTORGB')
    coord=next(o for o in nodes if o.type=='TEX_COORD').outputs['Object']
    for t,colr in ((.32,'516326'),(.442,'657d31'),(.56,'84913a'),(.67,'9d9c4a'),(.73,'b3a866')):
        e=ramp.color_ramp.elements.new(t);e.color=lin(colr)
    n=nodes.new('ShaderNodeTexNoise');n.location=(-534,-497);n.inputs['Scale'].default_value=14.7;n.inputs['Detail'].default_value=3;n.inputs['Roughness'].default_value=.69
    link(coord,n.inputs['Vector'])
    r=nodes.new('ShaderNodeValToRGB');r.location=(-280,-506)
    r.color_ramp.elements[0].position=.31;r.color_ramp.elements[0].color=lin('385221')
    r.color_ramp.elements[1].position=.67;r.color_ramp.elements[1].color=lin('c2bb64')
    link(n.outputs[0],r.inputs[0])
    mix=nodes.new('ShaderNodeMixRGB');mix.location=(40,236);mix.inputs[0].default_value=.34
    link(ramp.outputs[0],mix.inputs[1]);link(r.outputs[0],mix.inputs[2]);link(mix.outputs[0],p.inputs['Base Color'])
    # Broad humid and worn patches, fine grass detail independent of the clumps.
    f=nodes.new('ShaderNodeTexNoise');f.location=(-495,-892);f.inputs['Scale'].default_value=.146;f.inputs['Detail'].default_value=7.1;f.inputs['Roughness'].default_value=.718;f.inputs['Distortion'].default_value=.36
    link(coord,f.inputs[0])
    sw=nodes.new('ShaderNodeValToRGB');sw.location=(-199,-900);ramp2=sw.color_ramp
    ramp2.elements[0].position=.302;ramp2.elements[0].color=lin('333f13')
    ramp2.elements[1].position=.692;ramp2.elements[1].color=lin('937050')
    for t,hexcode in [(.436,'4c621f'),(.508,'859136'),(.573,'aaa44f'),(.61,'9c8b56')]:
        e=ramp2.elements.new(t);e.color=lin(hexcode)
    link(f.outputs[0],sw.inputs[0]);mt=nodes.new('ShaderNodeMixRGB');mt.location=(211,320);mt.inputs[0].default_value=.59
    link(mix.outputs[0],mt.inputs[1]); link(sw.outputs[0],mt.inputs[2]);link(mt.outputs[0],p.inputs['Base Color'])
    g=Geometry();indices={}
    def path(x,y):
        return (y<61 and abs(x-(-835.08+(.406 if y>54 else .197 if y>31 else .39)*(61-y)))<2.3) or (y>61 and abs(x+835.08+.49*(y-61))<2.1) or (y>32 and y<78 and abs(x+828+.716*(y-33))<2.0)
    def idx(x,y):
        if (x,y) not in indices:
            d=min(x+851, -775-x, y+8,129-y)
            z=min(.022,.012*d-.012)+.003*sin(x*.9+y)+.004*cos(y*1.88-x)+rng.uniform(-.0025,.0025)
            if path(x,y):z=-.04
            indices[x,y]=len(g.v);g.v.append((x,y,h(x,y)+z))
        return indices[x,y]
    for i in range(-1702,-1550):
        for j in range(-16,258):
            x=i*.5;y=j*.5
            if (x+.25-C[0])**2+(y+.25-C[1])**2<10.59**2:continue
            g.poly([idx(x,y),idx(x+.5,y),idx(x+.5,y+.5),idx(x,y+.5)])
    g.mesh(col,'草层 · 绒面与枯绿交界',[mat],smooth=True)
    # Seeded clusters are spread in a continuous distribution over the clearing.
    # Mesh instancing allows a dense layer without storing one data-block per blade.
    shades=[material('修剪草 · '+str(i),a,transmit=.15,rough=.83) for i,a in enumerate(('627e29','7d9230','a3a148','a7b548','95b348','60712e','a99850','4b7325'))]
    lobes=[]
    for k in range(6):
        g=Geometry()
        for j in range(1450):
            x,y=rng.uniform(-2.08,2.08),rng.uniform(-2.08,2.08)
            shade=rng.choice([0,1,1,2,3,4,5,6,7]);size=rng.uniform(.019,.066)
            for l in range(rng.randint(3,5)):
                a=rng.random()*tau;cx=x+cos(a)*.016;cy=y+sin(a)*.016
                w=rng.uniform(.0018,.0038);r=size*rng.uniform(.42,.96)
                tx=-sin(a)*w;ty=cos(a)*w
                n=len(g.v);g.v.extend([(cx-tx,cy-ty,-.011),(cx+tx,cy+ty,-.011),(cx+cos(a)*r,cy+sin(a)*r,size*rng.uniform(.6,1.26))])
                g.poly((n,n+1,n+2),shade if l else rng.randrange(8))
        m=bpy.data.meshes.new('草丛 · 刈后 %02d'%k);m.from_pydata(g.v,[],g.f)
        for s in shades:m.materials.append(s)
        m.polygons.foreach_set('material_index',g.mi);m.update();lobes.append(m)
    # Terrain tangent planes for small linked patches. Clear the stones and existing footways.
    for i in range(-12,13):
        for j in range(-11,24):
            x=-819+3.45*i+rng.uniform(-.43,.43);y=58+3.45*j+rng.uniform(-.47,.47)
            if x> -777 or x< -849 or y>129 or (x-C[0])**2+(y-C[1])**2<14**2 or path(x,y):continue
            if not (abs(x+818)<17 and 75<y<130 or abs(x+816)<17 and 27<y<49 or abs(x+819)<26 and 37<y<92):continue
            z=h(x,y)
            dx=(h(x+1,y)-h(x-1,y))*.5;dy=(h(x,y+1)-h(x,y-1))*.5
            if abs(dx)+abs(dy)>.065: continue
            ob=bpy.data.objects.new('草丛 · 新梢',rng.choice(lobes));col.objects.link(ob);ob.location=x,y,z+.019
            ob.rotation_mode='QUATERNION';ob.rotation_quaternion=V((-dx,-dy,1)).to_track_quat('Z','Y')
            ob.scale=(rng.uniform(.88,1.11),rng.uniform(.86,1.09),rng.uniform(.68,1.13))

def edges(col,rng):
    # Hand-positioned on the south belt and western woodland, using the ortho reference.
    # No new trees in the east-facing open area between the lawn and teaching block.
    positions=[(-849,101,.94),(-845,91,1.04),(-840,81,.93),(-847,72,.99),(-844,63,.82),(-835,53,.81),(-850,54,1.08),(-846,46,1.02),(-843,37,.82),(-839,28,.96),(-845,23,1.2),(-848,13,1.27),(-839,16,1.17),(-832,14,1.12),(-825,8,1.08),(-820,3,1.04),(-812,.7,1.24),(-806,-2,1.05),(-799,-4,.94),(-788,-6,1.1),(-780,1,1.16),(-778,13,1.13),(-776,20,.92),(-842,117,1.09),(-832,128,1.07),(-809,132,1.1),(-793,131,1.05)]
    positions+=[(-846,30,.69),(-842,11,.71),(-834,9,.86),(-826,3,.83),(-828,13,.65),(-819,6,.73),(-816,-4,1.36),(-810,4,.53),(-804,-6,1.33),(-802,1,.58),(-797,-1,.77),(-790,-1,.7),(-782,-6,.84),(-784,7,.77),(-780,17,.58),(-844,42,.66),(-849,65,.65)]
    bark=material('林缘 · 青褐树皮','322e22','746647',7.3,42,.009,.86,bark=True)
    tips=material('林缘 · 新枝','5e5831','82704d',7.,30,.003)
    materials=[bark,tips]+[material('林缘 · 常绿 '+str(i),a,b,8,34,0,.51,.21)for i,(a,b) in enumerate((('213e19','537126'),('335021','809836'),('1c3c20','4d7636'),('40592a','72963c'),('2c482b','7a994c'),('4d692b','91ab40'),('334620','577827'),('536622','aeb63e')))]
    templates=[];up=V((0,0,1))
    def bunch(g,u,r,shade,side):
        # Clusters of tilted, folded leaflets with free perimeter and holes.
        for m in range(39):
            a=rng.random()*tau;d=rng.random()**.56
            p=u+V((cos(a)*d,sin(a)*d,rng.uniform(-.63,.62)*(1-.4*d)))*r
            t=rng.random()*tau;f=V((cos(t),sin(t),rng.uniform(-.92,.58)))
            length=rng.uniform(.105,.24)*side;w=V((-sin(t),cos(t),rng.uniform(-.64,.64)))*length*rng.uniform(.19,.42)
            n=len(g.v);b=p+f*length*.44+up*length*.17
            g.v.extend([p,p.lerp(b,.51)+w*.71,b+w*.89,p.lerp(p+f*length,.755)+w*.56,p+f*length,p.lerp(p+f*length,.73)-w*.67,b-w*.89,p.lerp(b,.47)-w*.67])
            g.poly([n+t for t in range(8)],shade if m%4 else rng.randint(2,9))
    for k in range(4):
        g=Geometry();u=rng.uniform;z=u(2.9,4.8);p=V((u(-.53,.56),u(-.61,.63),z))
        g.wood([V((0,0,-.5)),V((0,0,.23)),p*.56+V((.09,-.14,0)),p],[.62,.43,.31,.29],14,0,rng)
        for i in range(10):
            a=i*2.399+u(-.21,.22);r=u(2.65,4.41) if i<7 else u(.45,1.96)
            q=V((r*cos(a),r*sin(a),u(4.25,8.97) if i<7 else u(7.44,11.15)))
            b=p*u(.86,1.02);link=b.lerp(q,.52)+V((u(-.34,.33),u(-.42,.45),u(.12,1.08)))
            g.wood([b,b.lerp(link,.46)+up*.32,link,q],[.176,.15,.093,.057],8,0,rng)
            for j in range(6):
                a1=j*2.38+a+u(-.43,.41);dir=V((cos(a1),sin(a1),u(.32,1.1)))
                end=q+dir*u(.67,1.84);s=q.lerp(link,u(.0,.44))
                g.wood([s,s.lerp(end,.44)+up*.32,end],[.051,.035,.013],5,1,rng)
                shade=rng.choice(([2,3,4,6,8] if i<5 else [3,5,6,7,9]))
                for l in range(8):
                    a2=l*2.41+a1;w=V((cos(a2),sin(a2),u(-.53,1.1)))*u(.44,1.06)
                    v=end+w
                    g.wood([end,v],[.015,.008],3,1,rng)
                    for f in (v,end.lerp(v,.65)):
                        bunch(g,f,u(.34,.69),shade,u(.76,1.15))
        me=bpy.data.meshes.new('林缘 · 成熟阔叶 %02d'%k);me.from_pydata([tuple(a) for a in g.v],[],g.f)
        for m in materials:me.materials.append(m)
        me.polygons.foreach_set('material_index',g.mi);me.update();templates.append(me)
    for i,(x,y,s) in enumerate(positions):
        ob=bpy.data.objects.new('林缘 · 成熟阔叶 %02d'%(i+1),rng.choice(templates));col.objects.link(ob)
        ob.location=(x,y,h(x,y)-.035);ob.rotation_euler.z=rng.random()*tau
        ob.scale=(s*rng.uniform(.89,1.39),s*rng.uniform(.86,1.43),s*rng.uniform(.72,1.39))
        ob['配植']='对应影像中的南侧斜列与西侧林缘，树种和单木位置为估计'

def build(sc):
    existing=bpy.data.collections.get(TITLE)
    if existing and existing.get('lawnR41_ready'):
        if not sc.collection.children.get(existing.name):sc.collection.children.link(existing)
        return existing
    col=bpy.data.collections.new(TITLE)
    col['证据']='华农竹铭草海 2025 校方图文、Esri World Imagery 19 级、OSM 613986252'
    col['配准']='中心约 (-818.6,58.3)，半径约 11.6 m。相对地形样本为 Wushan_28c'
    col['推定']='樟树枝干及叶序、石的形状及字色方位、环路铺装和坡高、草与落叶为近似'
    col['中心 X'],col['中心 Y']=C
    for i,fn in enumerate((courtyard,stones,camphor,meadow,lawn_colour,edges)):fn(col,random.Random(41017+i*123))
    sc.collection.children.link(col)
    col['lawnR41_ready']=True
    return col
