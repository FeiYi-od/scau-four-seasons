# SPDX-License-Identifier: GPL-3.0-only
"""第三教学楼，华农五山。R41 独立建模。使用 build(scene) 加至当前世界。
米制局部坐标从 OSM 205503549 西南点起。西北角对齐后按正射屋面相对轮廓校准。
外部依据见 refs/lawn/study9.jpg 和 study10.jpg。teach_plan.png 确认内院和走廊，
study8.jpg 作连廊细部参考。未能量测的层高、窗深、楼梯进深与后墙分格均属推测。
"""
from math import sin,cos,pi,atan2,hypot,sqrt
from mathutils import Vector,Matrix
import random, bpy
from pathlib import Path
TITLE='R41 · 第三教学楼'
BASE=(-739.26,68.13,12.96)
YAW=-.01345
H=3.93
def world(x,y,z):
    return (BASE[0]+cos(YAW)*x-sin(YAW)*y,BASE[1]+sin(YAW)*x+cos(YAW)*y,BASE[2]+z)
PAL={
 '赤砖':('af6245',.69,0),'柱瓦':('e8e6de',.52,0),'浅灰勒脚':('9b9386',.61,0),'瓷片':('d1ccc1',.46,0),
 '铁框':('778387',.34,.46),'银色':('b9bdbc',.29,.58),'落水管':('b2aaa1',.55,.13),
 '百叶':('6d7371',.56,.17),'穴影':('25282a',.68,0),'冷气':('c5c1b6',.42,.12),'散热':('414544',.6,.36),
 '暗玻':('1d3035',.14,.18),'蓝玻':('55777e',.16,.18),'灰玻':('597171',.18,.19),'云玻':('82908b',.19,.14),
 '门漆':('8b553a',.52,.14),'玻璃井':('23454b',.16,.26),'廊杆':('775644',.4,.31),'幕帘':('c6d1c8',.64,0),
 '白灰':('d9d6ca',.67,0),'屋面':('ede6d8',.75,0),'潮檐':('9d988b',.75,0),'露梁':('cdc7ba',.74,0),'回廊':('e7e5d8',.37,0),'灰缝':('8e877c',.62,0),'铝边':('e4decf',.31,.32),'钢座':('a8a29a',.45,.54),'导水':('736e63',.66,0),'坛石':('bba17d',.79,0),'连砖':('9b6c59',.6,0),
 '扇芯':('5d6569',.51,.31),'筒灯':('efeedc',.36,.14),'墨':('29231e',.65,0),'壁影':('46403c',.77,0),
 '防滑':('756f65',.61,.02),'板缝':('777970',.59,.13),'暖玻':('6b7169',.15,.2)}
def rgba(code):
    v=[int(code[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(q/12.92 if q<=.04045 else ((q+.055)/1.055)**2.4 for q in v)+(1,)
def material(key):
    name='教三41 · '+key
    m=bpy.data.materials.get(name)
    if m:return m
    hx,rgh,metal=PAL[key];col=rgba(hx);m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=col
    nt=m.node_tree
    def node(t,a,b):
        x=nt.nodes.new(t);x.location=(a,b);return x
    def link(a,b):nt.links.new(a,b)
    bs=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    bs.inputs['Base Color'].default_value=col
    bs.inputs['Roughness'].default_value=rgh
    bs.inputs['Metallic'].default_value=metal
    if '玻' in key:
        bs.inputs['Coat Weight'].default_value=.32;bs.inputs['Coat Roughness'].default_value=.09
        bs.inputs['Transmission Weight'].default_value=.31
        bs.inputs['IOR'].default_value=1.49
    if key in ('潮檐','屋面','露梁','回廊'):
        # The exposed crown and the flat roof carry different moisture histories.
        # Three metric noise bands give pooled stains, drying edges and aggregate.
        coord=node('ShaderNodeTexCoord',-1350,180).outputs['Object']
        def sample(scale,y,detail):
            n=node('ShaderNodeTexNoise',-1090,y)
            for nm,v in [('Scale',scale),('Detail',detail),('Roughness',.64),('Distortion',.21)]:
                n.inputs[nm].default_value=v
            link(coord,n.inputs['Vector'])
            return n.outputs['Fac']
        large=sample(.284,500,4.1);edge=sample(2.32,110,4.6);fine=sample(29.53,-283,3.1)
        def blend(a,b,ratio,y):
            w=node('ShaderNodeMixRGB',-785,y);w.inputs[0].default_value=ratio
            link(a,w.inputs[1]);link(b,w.inputs[2]);return w.outputs[0]
        erosion=blend(large,edge,.40,420)
        patina=node('ShaderNodeValToRGB',-535,455)
        transitions={'屋面':[(.22,'4c4940'),(.364,'837e6a'),(.399,'b4a996'),(.465,'dad5c7'),(.589,'f8f4e9'),(.79,'c7c5b5')],
                     '潮檐':[(.29,'373833'),(.426,'565449'),(.49,'6c6c5e'),(.543,'9d9986'),(.621,'c9c6b6'),(.79,'aeaa9b')],
                     '露梁':[(.236,'4c4e44'),(.402,'817e71'),(.452,'b7af9d'),(.604,'dedacf'),(.749,'ccc5b8')],
                     '回廊':[(.24,'bfbfb0'),(.441,'e0ded0'),(.706,'fcf9ee')]}[key]
        for i,(pos,color) in enumerate(transitions):
            el=patina.color_ramp.elements[i] if i<2 else patina.color_ramp.elements.new(pos)
            el.position=pos;el.color=rgba(color)
        link(erosion,patina.inputs[0])
        curve=node('ShaderNodeMapRange',-448,-286)
        curve.inputs['To Min'].default_value=rgh-.19;curve.inputs['To Max'].default_value=min(rgh+.165,1.)
        link(edge,curve.inputs['Value']);link(curve.outputs[0],bs.inputs['Roughness'])
        height=blend(edge,fine,.731,-128)
        bump=node('ShaderNodeBump',-184,-240)
        bump.inputs['Strength'].default_value=.37 if key!='回廊' else .1
        bump.inputs['Distance'].default_value=.008
        link(height,bump.inputs['Height']);link(bump.outputs[0],bs.inputs['Normal'])
        if key=='回廊':
            paver=node('ShaderNodeTexBrick',-227,499);paver.offset=0.
            for name,val in [('Scale',1.),('Brick Width',.61),('Row Height',.61),('Mortar Size',.0026),('Mortar Smooth',.41)]:
                paver.inputs[name].default_value=val
            link(coord,paver.inputs[0]);link(patina.outputs[0],paver.inputs['Color1'])
            paver.inputs['Color2'].default_value=rgba('e9e6d9')
            paver.inputs['Mortar'].default_value=rgba('bdbbb3')
            link(paver.outputs[0],bs.inputs['Base Color'])
        else:link(patina.outputs[0],bs.inputs['Base Color'])
        return m
    if key not in ('赤砖','柱瓦','瓷片','白灰','屋面' ,'浅灰勒脚','坛石','连砖','落水管','冷气'):return m
    tex=node('ShaderNodeTexCoord',-1250,120)
    noise=node('ShaderNodeTexNoise',-830,-310);noise.inputs['Scale'].default_value=1.48;noise.inputs['Detail'].default_value=5
    link(tex.outputs['Object'],noise.inputs['Vector'])
    tint=node('ShaderNodeValToRGB',-480,-310)
    for index,w in enumerate((.62,1.18)):tint.color_ramp.elements[index].color=(w,w,w,1.)
    link(noise.outputs['Fac'],tint.inputs['Fac'])
    shade=node('ShaderNodeMixRGB',-160,200);shade.blend_type='MULTIPLY';shade.inputs[0].default_value=.77
    shade.inputs[1].default_value=col;link(tint.outputs[0],shade.inputs[2])
    bump=node('ShaderNodeBump',-170,-170);bump.inputs['Strength'].default_value=.24;bump.inputs['Distance'].default_value=.009
    link(shade.outputs[0],bs.inputs['Base Color']);link(bump.outputs[0],bs.inputs['Normal'])
    link(noise.outputs[0],bump.inputs['Height'])
    if key not in ('赤砖','柱瓦','瓷片','连砖'):return m
    # Triplanar by dominant wall normal. Coordinates in local metres, no stretched vertical mortar.
    brick=node('ShaderNodeTexBrick',-475,330)
    brick.offset=.5 if key in ('赤砖','连砖') else 0.;brick.offset_frequency=2
    w,h,gap={'赤砖':(.23,.078,.003),'连砖':(.22,.108,.003),'柱瓦':(.047,.047,.0014),'瓷片':(.305,.305,.002)}[key]
    for nm,v in [('Brick Width',w),('Row Height',h),('Mortar Size',gap),('Mortar Smooth',.32),('Scale',1.)]:brick.inputs[nm].default_value=v
    for nm,w in [('Color1',.8),('Color2',1.15),('Mortar',.57 if key!='赤砖' else 1.24)]:
        rgb=tuple(v*w for v in col[:3])+(1,)
        brick.inputs[nm].default_value=rgba('bb9381') if key=='赤砖' and nm=='Mortar' else rgb
    if key=='连砖':link(tex.outputs['Object'],brick.inputs['Vector'])
    else:
        # On x and y walls use x+y as the horizontal axis, z is the row.
        split=node('ShaderNodeSeparateXYZ',-1030,360);link(tex.outputs['Object'],split.inputs[0])
        add=node('ShaderNodeMath',-875,410);add.operation='ADD'
        mix=node('ShaderNodeCombineXYZ',-668,384)
        link(split.outputs[0],add.inputs[0]);link(split.outputs[1],add.inputs[1]);link(add.outputs[0],mix.inputs[0])
        link(split.outputs[2],mix.inputs[1])
        geom=node('ShaderNodeNewGeometry',-1390,891)
        normal=node('ShaderNodeSeparateXYZ',-1180,891)
        link(geom.outputs['Normal'],normal.inputs[0])
        tilt=node('ShaderNodeMath',-923,855);tilt.operation='ABSOLUTE'
        link(normal.outputs[2],tilt.inputs[0])
        axis=node('ShaderNodeMixRGB',-690,837)
        link(tilt.outputs[0],axis.inputs[0]);link(mix.outputs[0],axis.inputs[1]);link(tex.outputs['Object'],axis.inputs[2])
        link(axis.outputs[0],brick.inputs['Vector'])
    link(brick.outputs[0],shade.inputs[1]);link(brick.outputs['Fac'],bump.inputs['Height']);bump.inputs['Distance'].default_value=.004
    return m
class Parts:
    def __init__(self,col):
        self.col=col;self.v=[];self.f=[];self.m=[];self.slots={}
    def solid(self,name,pts,faces):
        k=len(self.v);self.v.extend(pts);self.f.extend(tuple(k+i for i in face) for face in faces)
        self.m.extend([self.slots.setdefault(name,len(self.slots))]*len(faces))
    def box(self,key,x,y,z,a,b,c,ang=0):
        ax,ay=cos(ang)*a*.5,sin(ang)*a*.5;bx,by=-sin(ang)*b*.5,cos(ang)*b*.5
        p=[(x+u*ax+v*bx,y+u*ay+v*by,z+k*c*.5)for k in (-1,1)for u,v in ((-1,-1),(1,-1),(1,1),(-1,1))]
        self.solid(key,p,((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)))
    def rod(self,key,p,q,r,N=8):
        p,q=Vector(p),Vector(q);d=(q-p).normalized();u=d.orthogonal().normalized()*r;w=d.cross(u)
        v=[tuple(o+u*cos(a*2*pi/N)+w*sin(a*2*pi/N)) for o in (p,q)for a in range(N)]
        f=[(a,(a+1)%N,(a+1)%N+N,a+N) for a in range(N)]
        self.solid(key,v,f+[tuple(reversed(range(N))),tuple(range(N,N+N))])
    def strip(self,key,x,y,z,inner,outer,a,b,h,n):
        for j in range(n):
            t0=a+(b-a)*j/n;t1=a+(b-a)*(j+1)/n
            vs=[(x+r*cos(t),y+r*sin(t),z+v*h*.5)for v in (-1,1)for r,t in ((inner,t0),(outer,t0),(outer,t1),(inner,t1))]
            self.solid(key,vs,((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)))
    def end(self,name,b=0):
        if not self.f:return
        mesh=bpy.data.meshes.new('教三41 · '+name);mesh.from_pydata(self.v,[],self.f)
        for key in self.slots:mesh.materials.append(material(key))
        mesh.polygons.foreach_set('material_index',self.m)
        mesh.update()
        ob=bpy.data.objects.new('教三41 · '+name,mesh);self.col.objects.link(ob)
        ob.location=BASE;ob.rotation_euler[2]=YAW;ob['来源']='华农教三实拍 + 考场平面 + OSM 205503549；尺寸推估'
        if b:
            mo=ob.modifiers.new('倒角','BEVEL');mo.width=b;mo.segments=2;mo.limit_method='ANGLE';mo.angle_limit=.64
        self.__init__(self.col)
        return ob
class Face:
    def __init__(self,k,x,y,a=0):
        self.k=k;self.x=x;self.y=y;self.a=a
    def p(self,u,v,z):
        return (self.x+u*cos(self.a)-v*sin(self.a),self.y+u*sin(self.a)+v*cos(self.a),z)
    def box(self,k,u,v,z,w,d,h):
        self.k.box(k,*self.p(u,v,z),w,d,h,self.a)
    def ac(self,u,z,du=0):
        self.box('冷气',u,.283+du,z,.93,.439,1.43)
        self.box('散热',u,.073+du,z,.87,.023,1.32)
        for h in (-.337,.337):
            self.k.rod('散热',self.p(u,du+.48,z+h),self.p(u,du+.523,z+h),.294,16)
            self.k.rod('扇芯',self.p(u,du+.523,z+h),self.p(u,du+.542,z+h),.079,10)
            for i in range(-3,4):self.box('铁框',u+i*.072,du+.531,z+h,.009,.01,2*sqrt(.29**2-(i*.072)**2))
        for s in (-1,1):
            x=u+s*.34
            self.box('钢座',x,du+.282,z-.742,.049,.644,.050)
            self.box('钢座',x,du+.022,z-.898,.058,.061,.452)
            self.k.rod('钢座',self.p(x,du+.04,z-1.087),self.p(x,du+.475,z-.751),.021,5)
    def rail(self,l,r,z,alloy='银色',step=.15):
        a=(r+l)*.5;span=r-l
        self.box(alloy,a,0,z+1.055,span,.071,.069);self.box(alloy,a,0,z+.16,span,.045,.051)
        self.box('柱瓦',a,0,z+.053,span,.182,.115)
        if alloy=='廊杆':
            self.box('钢座',a,0,z+.921,span,.037,.039)
            self.box('铝边',a,0,z+1.097,span,.052,.018)
        n=max(1,round(span/step))
        for j in range(n+1):
            t=.059 if j%8==0 or j==n else (.031 if alloy=='廊杆' else .021)
            if j%8==0 or j==n:
                self.box('钢座',l+span*j/n,0,z+.127,.099,.125,.039)
            self.box(alloy,l+span*j/n,0,z+.59,t,t,.92)
    def windows(self,u,z,w,h,divs,rng,barred=False,d=0):
        self.box('穴影',u,d-.27,z,w+.04,.08,h+.04)
        glass=rng.choice(('灰玻','蓝玻','暗玻','蓝玻','暖玻','暗玻'))
        self.box(glass,u,d-.108,z,w,.026,h)
        if rng.random()<.68:
            side=rng.choice([-1,1]);ww=w*rng.uniform(.26,1.)
            foldcount=max(2,round(ww/.164))
            for j in range(foldcount):
                key='幕帘' if j%2==0 else '银色'
                x=u+side*(w/2-(j+.5)*ww/foldcount)
                self.box(key,x,d-.086,z,ww/foldcount+.004,.009,h-.073)
        for j in range(divs+1):
            self.box('铁框',u+w*(j/divs-.5),d-.059,z,.044,.096,h+.03)
        for yy in (-h*.5,h*.5,h*.26):self.box('铁框',u,d-.048,z+yy,w+.064,.091,.056)
        self.box('柱瓦',u,d+.016,z-h*.5-.083,w+.17,.36,.116)
        if barred:
            for j in range(3):self.box('银色',u,d+.15,z-h*.5+.27+j*.19,w+.047,.027,.031)
            for j in range(divs+1):self.box('银色',u+w*(j/divs-.5),d+.147,z-h*.5+.43,.025,.028,.81)
        elif rng.random()<.34:
            idx=rng.randrange(divs);width=w/divs-.071;x=u-w*.5+(idx+.5)*w/divs
            ang=rng.choice([-1,1])*rng.uniform(.31,.8)
            loc=self.p(x+.5*width*(cos(ang)-1)*(1 if ang>0 else -1),d+.5*width*abs(sin(ang))-.04,z-h*.126)
            self.k.box('暗玻',*loc,width,.04,h*.683,self.a+ang)
            for bias in (-1,1):self.k.box('铁框',loc[0],loc[1],loc[2]+bias*h*.342,width+.036,.078,.052,self.a+ang)

# Coordinates within a facade run to the local right. Its exterior is +y.
def rooms(f,length,num,rng,style='red',levels=6):
    dx=length/num;font=f.box;slim=style=='fin'
    for j in range(num):
        u=(j+.5)*dx
        for m in range(levels):
            floor=m*H
            glassh=2.18 if slim else 2.22
            ledge=.94 if slim else .89
            w=dx*(.814 if slim else .745)
            door=style=='in' and j%3==2
            if door:
                w=1.63;ledge=.015;glassh=2.65
            if slim and j in [1,4,6]:w=min(w,1.78)
            for s in (-1,1):
                thick=(dx-w)*.5
                font('赤砖' if style!='in' else '白灰',u+s*(w*.5+thick*.5),-.147,floor+H*.5,thick+.004,.29,H-.003)
            if ledge>.02:font('赤砖',u,-.145,floor+ledge*.5,w,.294,ledge)
            h=H-glassh-ledge
            font('赤砖' if style!='in' else '白灰',u,-.146,floor+H-h*.5,w,.29,h)
            f.windows(u,floor+ledge+glassh/2,w,glassh,max(2,round(w/.79)),rng,style=='edge')
            if style=='in':
                font('白灰',u,-.018,floor+H-.29,w,.055,.55)
                if door:
                    font('门漆',u,-.078,floor+1.14,w,.091,2.21)
                    font('银色',u-.16,.012,floor+1.08,.047,.105,.31)
            if slim and j in [1,4,6]:
                f.ac(u,floor+1.86,.055)
                if m==0:font('落水管',u+.56,.174,levels*H*.5,.079,.089,levels*H)
            if style=='edge':font('柱瓦',u,.054,floor+ledge+glassh+.083,w+.12,.32,.13)
            if slim:
                font('柱瓦',u,.044,floor+ledge+glassh+.048,dx-.28,.295,.104)
                font('柱瓦',u,.047,floor+ledge-.083,dx-.24,.30,.117)
        if slim:
            font('柱瓦',dx*j,.136,levels*H*.5,.315,.33,levels*H+.25)
    if slim:
        font('柱瓦',length,.136,levels*H*.5,.315,.33,levels*H+.25)
        font('柱瓦',length*.5,.092,levels*H+.05,length+.32,.5,.58)
    if style not in ('in','edge'):font('浅灰勒脚',length*.5,.011,.16,length,.066,.32)
    font('屋面',length*.5,-.087,levels*H+.261,length,.24,.524)
    font('柱瓦',length*.5,-.085,levels*H+.54,length+.06,.333,.085)
def span(k,l,r,s,n,top=6):
    for j in range(top+1):
        p='回廊' if j<top else '屋面'
        k.box(p,(l+r)/2,(s+n)/2,j*H-.13,r-l,n-s,.253)
    k.box('浅灰勒脚',(l+r)*.5,(s+n)*.5,-1.46,r-l,n-s,2.47)
def halls(k,rng):
    b=k.box
    # Principal wings and the west end classrooms.
    for l,r,s,n in [(0,16,29,41.1),(0,16,0,12.1),(16,44.6,31.1,40.5),(67.8,98.25,31.1,40.5),
                    (16,45.9,.45,10.05),(68.3,84.6,.45,10.05),(6.55,11.77,12.1,29)]:
        span(k,l,r,s,n)
    for s,n in [(29,41.1),(0,12.1)]:
        rooms(Face(k,0,s,pi/2),n-s,4,rng,'edge')
        rooms(Face(k,0,n),16,4,rng,'edge')
        rooms(Face(k,16,s,pi),16,4,rng,'edge')
        rooms(Face(k,16,n,-pi/2),n-s,4,rng,'edge')
        for x in (0.35,15.72):
            b('落水管',x,n+.125,11.71,.12,.118,H*6)
            b('落水管',x,s-.121,11.71,.12,.118,H*6)
    rooms(Face(k,6.55,12.1,pi/2),16.9,5,rng,'edge')
    rooms(Face(k,11.77,29,-pi/2),16.9,5,rng,'in')
    k.end('西侧 · 端楼立面')
    for l,r in [(20.3,44.6),(71.1,95.4)]:
        rooms(Face(k,l,40.5),r-l,8,rng,'fin')
        rooms(Face(k,r,31.1,pi),r-l,8,rng,'in')
        for j in range(9):
            b('白灰',l+j*(r-l)/8,38.05,H*6+.09,.176,4.74,.16)
        for j in range(8):
            x=l+(j+.5)*(r-l)/8
            if j in (1,4,6):
                b('冷气',x,38.86,H*6+.32,1.33,1.27,.63)
                b('百叶',x,38.86,H*6+.649,1.13,1.07,.077)
                for h in range(-3,4):b('铁框',x+.137*h,38.86,H*6+.70,.039,1.052,.035)
        b('白灰',(l+r)/2,35.65,H*6+1.315,r-l,.31,.416)
        b('白灰',(l+r)/2,40.3,H*6+1.315,r-l,.31,.416)
        Face(k,l,40.55).rail(.1,r-l-.1,H*6,'铁框',.19)
        for j in range(5):
            x=l+(r-l)*j/4
            b('白灰',x,40.3,H*6+.692,.274,.267,1.376)
            b('白灰',x,35.65,H*6+.692,.274,.267,1.376)
            b('白灰',x,37.982,H*6+1.315,.297,4.795,.416)
        for j in (l,r):b('白灰',j,35.8,H*3,.244,9.77,H*6+.61)
    for l,r in [(16,20.3),(95.4,98.25)]:
        for n in range(6):
            z=n*H
            b('赤砖',(l+r)*.5,32.17,z+H*.5,r-l,.18,H)
            b('赤砖',(l+r)*.5,40.38,z+H-.284,r-l,.26,.533)
            Face(k,l,40.4).rail(.095,r-l-.095,z,'廊杆')
            b('白灰',l+.159,40.22,z+H*.5,.325,.58,H)
            for j in range(12):
                b('浅灰勒脚',l+.99,39.48-j*.421,z+.08+j*H/24,1.94,.43,.182)
            b('白灰',l+.99,34.12,z+H/2-.11,1.96,1.41,.22)
        b('潮檐',(l+r)*.5,37.55,6*H+.26,r-l-.1,5.15,.54)
        for x in (l+.09,r-.09):
            b('露梁',x,37.55,6*H+.577,.1,5.12,.144)
        for y in (35.046,40.044):
            b('露梁',(l+r)/2,y,6*H+.577,r-l-.13,.09,.144)
        for j in range(7):
            b('白灰',l+(r-l)*j/6,39.99,6*H+.404,.078,.09,.816)
        Face(k,l,40.1).rail(.1,r-l-.1,H*6,'铁框',.208)
    rooms(Face(k,98.25,40.5,-pi/2),9.4,3,rng,'edge')
    k.end('北面 · 白色竖梃、通风廊与空调')
    for l,r,num in [(16,45.9,9),(68.3,84.6,5)]:
        rooms(Face(k,r,.45,pi),r-l,num,rng,'red')
        rooms(Face(k,l,10.05),r-l,num,rng,'in')
        rooms(Face(k,r,10.05,-pi/2),9.6,3,rng,'edge')
        for j in range(num+1):
            b('柱瓦',l+(r-l)*j/num,.375,H*3,.23,.23,H*6)
        for j in range(6):
            b('柱瓦',(r+l)*.5,.434,(j+1)*H-.106,r-l,.32,.21)
    for x in [44.6,48.1,64.3,67.8]:
        b('白灰',x,5.15,3*H,.32,9.44,6*H)
        b('柱瓦',x,.435,3*H,.45,.315,6*H+.64)
    # South rooms below the atrium.
    span(k,45.9,68.3,.5,10.05)
    rooms(Face(k,68.3,.5,pi),22.4,7,rng,'red')
    rooms(Face(k,45.9,9.6),22.4,7,rng,'in')
    k.end('南面 · 教室窗列和内走廊')
def atrium(k,rng):
    b=k.box
    # Pocket stair towers flanking the entrance.
    for l in [44.6,64.3]:
        r=l+3.5
        span(k,l,r,29.7,40.8)
        for x in (l+.153,r-.153):
            b('白灰',x,35.19,3*H,.31,11.2,6*H+.77)
            b('柱瓦',x,40.82,3*H,.48,.35,6*H+.56)
        b('玻璃井',l+1.75,40.715,3*H,3.132,.123,6*H)
        b('壁影',l+1.75,40.286,3*H,3.132,.151,6*H)
        for x in (-.56,.56):b('铁框',l+1.75+x,40.837,3*H,.053,.108,6*H)
        for j in range(25):b('银色',l+1.75,40.858,H*j/4,3.392,.095,.049)
        for n in range(6):
            z=n*H
            for kk in range(2):
                b('玻璃井',l-.009,36.83+kk*.85,z+1.77,.11,.448,1.04)
                b('玻璃井',r+.009,36.83+kk*.85,z+1.77,.11,.448,1.04)
            b('白灰',(l+r)*.5,30.03,z+H-.28,3.5,.31,.561)
        b('潮檐',(l+r)*.5,35.25,H*6+.32,3.5,11.1,.674)
        for x in (l+.077,r-.077):b('露梁',x,35.25,6*H+.716,.13,11.1,.125)
        for y in (29.78,40.716):b('露梁',(l+r)*.5,y,6*H+.716,3.5,.132,.125)
        b('白灰',(l+r)*.5,40.81,H*6+.03,3.7,.39,.58)
    # Doorless public approach, with the white walls set back behind each floor's concrete slab.
    # Sunlight through open sides and narrower edge balconies as seen on study10.
    # Lateral returns meet the vertical glass strips at the stair towers.
    span(k,48.1,64.3,30.08,34.28)
    b('回廊',56.2,35.415,-.129,16.2,2.27,.252)
    b('浅灰勒脚',56.2,35.415,-.839,16.2,2.27,1.172)
    for j in range(1,7):
        z=j*H
        for side in (-1,1):
            x=56.2+side*7.015
            b('回廊' if j<6 else '屋面',x,35.411,z-.131,2.17,2.262,.252)
            b('柱瓦',x,36.5,z-.298,2.162,.311,.592)
            b('柱瓦',56.2+side*6.029,35.465,z-.292,.237,2.416,.571)
            # Alternating materials wrap each jamb to pick out its depth.
            b('赤砖',56.2+side*6.168,34.01,z-1.97,.496,.54,3.922)
            b('柱瓦',56.2+side*6.168,34.01,z-.386,.539,.614,.299)
            if j<6:
                Face(k,x-1.05,36.495).rail(0,2.1,z,'铝边',.143)
                Face(k,56.2+side*6.034,34.204,pi/2).rail(0,2.263,z,'铝边',.144)
            b('白灰',56.2+side*6.28,30.92,z-2.09,.482,.417,3.703)
            b('赤砖',56.2+side*6.28,30.92,z-3.131,.505,.441,1.556)
        # exposed cross beams, underslab utility rails and lightweight lighting trays
        for yy in [30.35,32.77]:
            b('白灰',56.2,yy,z-.441,16.24,.27,.389)
        for x in (50.52,54.22,58.18,61.88):
            b('白灰',x,32.156,z-.387,.234,4.128,.283)
        for yy in (31.64,32.03):
            b('银色',56.2,yy,z-.783,15.8,.079,.081)
        for jx in range(8):
            x=49.09+jx*2.002
            b('铁框',x,31.821,z-.817,.044,.643,.047)
            k.rod('银色',(x,31.601,z-.778),(x,31.601,z-.257),.013)
        for x in (48.47,63.93):
            b('赤砖',x,33.95,z-2.092,.718,.67,3.707)
            b('柱瓦',x,34.156,z-1.89,.759,.35,.123)
    for j in range(1,7):
        z=j*H
        b('柱瓦',56.2,34.236,z-.297,11.95,.28,.58)
        b('白灰',56.2,34.378,z-.50,11.98,.12,.124)
        if j<6:Face(k,50.21,34.217).rail(0,11.98,z,'铝边',.143)
        for x in [49.3,53.9,58.5,63.1]:
            k.rod('筒灯',(x,33.592,z-.355),(x,33.592,z-.258),.179,16)
    b('露梁',56.2,34.194,6*H+.159,11.982,.17,.33)
    Face(k,50.21,34.186).rail(0,11.98,6*H,'钢座',.208)
    for side in (-1,1):
        Face(k,56.2+side*6.034,34.204,pi/2).rail(0,2.263,6*H,'钢座',.214)
        Face(k,55.15+side*7.015,36.498).rail(0,2.1,6*H,'钢座',.21)
    # Twin open east and west courts, linked by open peripheral galleries.
    for l,r in [(11.77,44.6),(67.8,87.0)]:
        for s,n in ((10.05,13.12),(28.31,31.1)):
            span(k,l,r,s,n)
            for z1 in range(6):
                z=z1*H
                face=n-.11 if s<20 else s+.11
                b('柱瓦',(l+r)*.5,face,z+H-.216,r-l,.204,.39)
                Face(k,l,face).rail(.12,r-l-.12,z,'廊杆',.192)
                steps=int((r-l)/5)
                for i in range(steps+1):
                    x=l+(r-l)*i/steps
                    b('白灰',x,face,z+H*.5,.397,.409,H)
                    b('赤砖',x,face,z+.79,.43,.44,1.58)
        b('连砖',(l+r)*.5,20.5,-.716,r-l,15.56,.103)
        b('浅灰勒脚',(l+r)*.5,20.5,-.927,r-l,15.56,.308)
    for l,r in [(11.77,14.24),(41.62,44.6),(67.8,70.32),(84.1,87.)]:
        span(k,l,r,13.12,28.31)
        for j in range(1,6):Face(k,r if l<14 or 65<l<72 else l,13.12,pi/2).rail(.1,15.1,j*H,'廊杆',.16)
    k.end('双天井 · 入口叠廊与玻璃梯井')
    # Square centre opening and roof oculus, matched to the orthophoto.
    for l,r,s,n in [(44.6,67.8,10.05,14.82),(44.6,67.8,26.25,30.08),(44.6,49.7,14.82,26.25),(62.7,67.8,14.82,26.25)]:
        span(k,l,r,s,n)
    b('瓷片',56.2,20.55,-.221,13.05,11.55,.45)
    for j in range(6):
        z=j*H
        for x in (45.12,49.42,62.99,67.28):
            for y in (14.5,26.54):
                b('白灰',x,y,z+H*.5,.64,.64,H)
                b('赤砖',x,y,z+.837,.666,.666,1.674)
        for side in [14.63,26.44]:
            Face(k,49.7,side).rail(.16,12.84,z,'廊杆',.143)
            b('柱瓦',56.2,side,z-.184,13.15,.222,.438)
        for side in [49.6,62.83]:
            Face(k,side,14.82,pi/2).rail(.24,11.18,z,'廊杆',.143)
    cx,cy=56.2,20.55
    top=7*H
    for dx in [-10.96,0,10.96]:
        for dy in [-10.23,0,10.23]:
            if not dx and not dy:continue
            b('露梁',cx+dx,cy+dy,6.5*H,.532,.538,H)
            b('潮檐',cx+dx,cy+dy,6*H+.142,.738,.733,.286)
            b('白灰',cx+dx,cy+dy,top-.392,.63,.647,.224)
    # Diagonal pairs from the four corners to the ring tangencies and inner square.
    def beam(x1,y1,x2,y2,w,h,z,finish):
        a=atan2(y2-y1,x2-x1);d=hypot(y2-y1,x2-x1)
        b(finish,cx+(x1+x2)/2,cy+(y1+y2)/2,z,d,w,h,a)
    for side in (-1,1):
        for a,c in ((10.23,10.96),(7.11,7.11)):
            beam(-c,side*a,c,side*a,.346,.566,top,'露梁')
            beam(side*c,-a,side*c,a,.346,.566,top,'露梁')
            beam(-c,side*a,c,side*a,.292,.025,top+.291,'潮檐')
            beam(side*c,-a,side*c,a,.292,.025,top+.291,'潮檐')
        for alt in (-1,1):
            beam(side*10.96,alt*10.23,side*5,alt*5,.302,.475,top-.039,'露梁')
            beam(side*7.11,alt*3.57,side*2.94,alt*7.11,.231,.389,top-.087,'露梁')
            beam(side*10.96,alt*10.23,side*7.1,alt*1.83,.226,.392,top-.087,'露梁')
            beam(side*10.96,alt*10.23,side*1.68,alt*7.11,.226,.392,top-.087,'露梁')
            beam(side*10.96,alt*7.11,side*7.11,alt*7.11,.268,.518,top-.014,'露梁')
            beam(side*7.11,alt*10.23,side*7.11,alt*7.11,.268,.518,top-.014,'露梁')
    k.strip('柱瓦',cx,cy,top-.155,6.801,7.137,0,2*pi,.859,92)
    k.strip('潮檐',cx,cy,top+.29,6.84,7.097,0,2*pi,.051,92)
    k.end('方庭 · 圆天井与天台梁架',.019)

def rotunda(k,rng):
    b=k.box;cx,cy=109.85,24.81
    def wall(a,r):
        return Face(k,cx+r*cos(a),cy+r*sin(a),a-pi/2)
    def p(a,r,z):
        return (cx+r*cos(a),cy+r*sin(a),z)
    span(k,87.,98.25,19.95,31.1,5)
    span(k,98.25,105,19.95,30.0,5)
    for l,r,s,n in [(84.6,89.,7.55,19.95),(94,97.3,11.67,19.95)]:
        span(k,l,r,s,n,5)
        for j in range(1,6):
            Face(k,l,s,pi/2).rail(0,n-s,H*j,'银色')
            b('白灰',l,(n+s)/2,H*j-.192,.257,n-s,.36)
    for j in range(5):
        for step in range(11):
            for offset in (0,1):
                z=j*H+(.5*H*offset)+(step+.5)*H/22
                x=90.63+(-1 if offset else 1)*(step-5)*.30
                b('白灰',x,15.14+offset*1.95,z,.317,1.95,.205)
        b('赤砖',93.2,14.71,j*H+1.96,.22,5.23,H)
        b('瓷片',93.17,16.13,j*H+H*.5-.081,1.86,4.37,.21)
    rooms(Face(k,105.,19.95,pi),18.,5,rng,'edge',5)
    rooms(Face(k,98.25,30.),6.75,2,rng,'in',5)
    outer=11.78;wallr=8.67
    k.strip('浅灰勒脚',cx,cy,-.627,.02,wallr+.04,0,2*pi,2.9,96)
    k.strip('赤砖',cx,cy,(H*5+.72)/2,wallr-.31,wallr,0,2*pi,H*5-.72,120)
    for j in range(1,6):
        z=H*j
        k.strip('瓷片',cx,cy,z-.159,.05,outer,0,2*pi,.307,96)
        k.strip('柱瓦',cx,cy,z-.202,outer-.25,outer+.033,0,2*pi,.56 if j<5 else 1.202,96)
        k.strip('浅灰勒脚',cx,cy,z-.498,outer-.286,outer-.075,0,2*pi,.08,96)
        k.strip('白灰',cx,cy,z-.601,outer-.356,outer-.073,0,2*pi,.139,96)
        for kk in range(15):
            a=2*pi*kk/15;rr=(outer+wallr)/2
            b('白灰',cx+rr*cos(a),cy+rr*sin(a),z-.437,outer-wallr-.133,.235,.36,a)
            a+=pi/15
            k.rod('筒灯',p(a,rr,z-.384),p(a,rr,z-.312),.157,16)
        for h in ([.13,1.055] if j<5 else [.88]):
            k.strip('银色',cx,cy,z+h,outer-.141,outer-.097,0,2*pi,.048,112)
        for t in range(444):
            a=2*pi*t/444;rad=outer-.12
            if (j==5 and t%3) or (abs(a-pi)<.51 and j<5):continue
            b('银色',cx+rad*cos(a),cy+rad*sin(a),z+(.596 if j<5 else .816),.029 if t%8==0 else .017,.027,.98 if j<5 else .39,a)
        if j<5:
            for t in [-1.96,-1.17,-.46,.33,1.43,2.18]:
                f=wall(t,wallr)
                f.ac(0,z+2.73)
                f.box('落水管',.562,.169,z+H*.5,.08,.085,H)
                f.box('冷气',.271,.559,z+2.67,.065,.082,.127)
            for t in (-1.58,-.061,1.82,2.93):
                f=wall(t,wallr)
                f.box('白灰',0,.008,z+1.335,1.692,.116,2.67)
                for sg in (-1,1):
                    f.box('幕帘',sg*.396,.084,z+1.241,.771,.068,2.434)
                    f.box('铁框',sg*.396,.125,z+1.857,.286,.048,.421)
                    f.box('银色',sg*.088,.168,z+1.08,.042,.057,.283)
            for t in (-2.3,-.73,.982,2.555):
                f=wall(t,wallr+.189);f.windows(0,z+1.862,1.176,1.989,2,rng,True)
    for a in [-1.67,1.53,2.576]:
        f=wall(a,outer-.278);f.box('赤砖',0,0,2.5*H-.38,1.57,.431,5*H+2.68)
    for a in [.625,-.72,1.944]:
        f=wall(a,wallr);f.box('落水管',0,.07,H*.5,.122,.121,H)
    k.end('东圆厅 · 圆弧外廊、挑梁、栏杆、双扇机')
    # Low arc of exposed aggregate paving, bed along the toe of the rotunda.
    k.strip('浅灰勒脚',cx,cy,-2.82,7.68,13.23,-1.624,1.66,3.83,112)
    k.strip('连砖',cx,cy,-.895,8.43,13.35,-1.624,1.66,.129,128)
    k.strip('板缝',cx,cy,-.814,9.28,12.98,-.292,.686,.154,44)
    k.strip('防滑',cx,cy,-.811,12.95,13.12,-.3,.689,.279,44)
    for j in range(4):
        k.strip('浅灰勒脚',cx,cy,-1.76-j*.141,13.16+j*.328,13.51+j*.328,-.81,.723,1.766,78)
    k.strip('浅灰勒脚',cx,cy,-3.226,13.09,14.54,-.83,.74,3.84,98)
    k.strip('板缝',cx,cy,-2.948,12.5,13.38,-1.624,1.66,4.04,104)
    k.end('东圆厅 · 基脚与花池',.006)
    rb=random.Random(343001)
    PAL.update({'剑叶':('2d5938',.61,0),'叶背':('638548',.58,0),'油绿':('1c472c',.65,0),'新尖':('88a45c',.67,0)})
    for i in range(265):
        theta=rb.uniform(-.27,.67);rad=rb.uniform(9.48,12.7)
        origin=Vector(p(theta,rad,-.756))
        for j in range(15):
            a=j*2.4+rb.random()
            l=rb.uniform(.217,.686)
            d=Vector((cos(a),sin(a),0));u=Vector((0,0,1));v=Vector((-sin(a),cos(a),0))*l*.049
            tip=origin+d*l*.641+u*l*rb.uniform(.12,1.37)
            mid=origin.lerp(tip,.54)+u*l*rb.uniform(.135,.345)
            k.solid(rb.choice(('剑叶','油绿','剑叶','叶背','新尖')),[tuple(t) for t in [origin,mid-v,mid+u*.022,mid+v,tip]],[(0,1,2),(0,2,3),(2,1,4),(3,2,4)])
    # Grasses around the edge of the planted bed, anchored to the original relief.
    import numpy as np
    dem=np.load(Path(__file__).resolve().parents[1]/'build'/'relief.npy',mmap_mode='r')
    for j in range(1300):
        ang=rb.uniform(-.93,.86)
        if -.45<ang<-.26:continue
        rad=rb.uniform(14.54,15.54) if -.83<ang<.74 else rb.uniform(13.4,14.43)
        a,b,_=p(ang,rad,0);x,y,_=world(a,b,0)
        u=(x+1779)/2;v=(1269-y)/2;i=int(u);l=int(v);u-=i;v=1-(v-l)
        z=float((1-max(u,v))*dem[l+1,i]+min(u,v)*dem[l,i+1]+max(u-v,0)*dem[l+1,i+1]+max(v-u,0)*dem[l,i])-BASE[2]
        for m in range(7):
            t=ang+2.4*m;dx=cos(t);dy=sin(t);h=rb.uniform(.081,.292);w=h*.052
            k.solid(rb.choice(('剑叶','油绿','叶背','新尖')),[(a,b,z-.04),(a+.28*h*dx-dy*w,b+.28*h*dy+dx*w,z+.66*h),(a+dx*h,b+dy*h,z+h*.71),(a+.28*h*dx+dy*w,b+.28*h*dy-dx*w,z+.66*h)],[(0,1,2),(2,3,0)])
    k.end('东圆厅 · 题石旁叶丛')
def forecourt(k):
    b=k.box
    # North landing, stair breaks, concrete margins follow the building benchmark.
    b('瓷片',56.2,38.82,-.155,16.12,4.67,.301)
    b('浅灰勒脚',56.2,38.82,-.652,16.12,4.67,.713)
    for j in range(6):
        y=41.15+.34*j+.17;z=-(j+1)*.143
        b('瓷片',56.2,y,z-.0715,16.11,.34,.143)
        b('浅灰勒脚',56.2,y,z-.682,16.11,.339,1.213)
        b('防滑',56.2,y+.115,z+.003,16.07,.054,.008)
    for x in [48.31,64.09]:
        b('浅灰勒脚',x,42.13,-.44,.293,2.18,1.37)
        k.rod('银色',(x,40.86,.933),(x,43.43,.008),.032)
        for j in range(4):
            t=j/3;k.rod('银色',(x,40.86+2.57*t,-.26),(x,40.86+2.57*t,.933-.925*t),.025)
    for x in [51.3,61.10]:
        b('防滑',x,38.28,.009,.15,3.37,.024)
    for j in range(8):
        y=43.2+j*1.273
        b('连砖',56.23,y,(-.966+j*.009),33.8,1.273,.25)
    for x in (47.56,64.91,40.42,72.14):
        b('瓷片',x,47.50,-.864,.176,8.64,.145)
    k.end('入楼台阶与北侧广场',.011)
def emblem(k):
    # 題石见华农 study9，字样确为第三教学楼。字形按可用本地字体近似。
    rng=random.Random(147);cx,cy=121.22,30.02
    vs=[];fs=[];n=27
    profile=((-1.41,.64),(-.85,.686),(-.55,.595),(-.36,.612),(-.21,.539),(.18,.498),(.36,.565),(.55,.531),(.68,.434),(.72,.316))
    for i,(z,w) in enumerate(profile):
        for j in range(n):
            a=j*2*pi/n;r=w*rng.uniform(.921,1.082)
            v=r*sin(a)
            offset=.216 if abs(v)<.18 and cos(a)>0 else min(.196,r*cos(a)*.747)
            vs.append((cx+offset,cy+v,z+rng.uniform(-.052,.052)))
            if i>0:
                k0=j+(i-1)*n;t0=(j+1)%n+(i-1)*n
                fs.extend(((k0,t0,t0+n),(k0,t0+n,k0+n)))
    fs.extend((tuple(reversed(range(n))),tuple(range(len(vs)-n,len(vs)))))
    k.solid('坛石',vs,fs)
    fp=Path('/System/Library/Fonts/STHeiti Medium.ttc')
    if fp.exists():
        font=bpy.data.fonts.load(str(fp),check_existing=True)
        for j,ch in enumerate('第三教学楼'):
            dat=bpy.data.curves.new('题石','FONT')
            dat.body=ch;dat.font=font;dat.resolution_u=4;dat.extrude=.012;dat.align_x='CENTER';dat.align_y='CENTER'
            ob=bpy.data.objects.new('题石',dat);k.col.objects.link(ob)
            bpy.context.view_layer.update()
            me=bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            if me.vertices:
                vs=[(cx+.22+v.co.z*.21,cy+v.co.x*.21,.412-j*.241+v.co.y*.21)for v in me.vertices]
                fs=[tuple(f.vertices) for f in me.polygons]
                k.solid('墨',vs,fs)
            bpy.data.objects.remove(ob,do_unlink=True);bpy.data.curves.remove(dat);bpy.data.meshes.remove(me)
    k.end('东圆厅 · 题石')
def build(sc):
    col=bpy.data.collections.get(TITLE)
    if col:
        if not sc.collection.children.get(TITLE):sc.collection.children.link(col)
        return col
    col=bpy.data.collections.new(TITLE);sc.collection.children.link(col)
    col['声明']='以北立面航图与东圆廊实景交叉检验。南、西背面细部及层高为估计；不作为实测图。'
    col['来源']='https://www.thepaper.cn/newsDetail_forward_9841528'
    col['建档']='OSM 205503549 | 教三教学楼考场平面 | ESRI World Imagery'
    k=Parts(col);rng=random.Random(205503549)
    halls(k,rng);atrium(k,rng);rotunda(k,rng);forecourt(k);emblem(k);planting(k);bikes(k,sc);roof_detail(k)
    print('TEACH41 built',len(col.objects),sum(len(o.data.polygons) for o in col.objects),flush=True)
    return col
def planting(k):
    rng=random.Random(9841528)
    PAL.update({'扇青':('45683c',.56,0),'扇叶':('607e46',.49,0),'青筋':('74883c',.54,0),'棕皮':('604c35',.73,0),'褐节':('79684d',.79,0)})
    for x,y,h in [(121.39,26.68,4.52),(121.81,28.57,5.76),(46.32,42.64,3.42),(66.02,42.62,3.94)]:
        tilt=rng.uniform(-.27,.27)
        trunk=Vector((x+tilt,y,h))
        for j in range(42):
            def pt(q):return (x+tilt*q*q,y,-1.87+q*(h+1.87))
            r=.138+.094*abs(j/21-1)**3
            k.rod('棕皮',pt(j/42),pt((j+1)/42),r,11)
            k.rod('褐节',pt((j+.74)/42),pt((j+1)/42),r+.012,11)
        for i in range(28):
            a=i*2.399+rng.uniform(-.133,.133)
            tiltangle=(1.22-i/27*1.61)+rng.uniform(-.154,.154)
            u=Vector((cos(a)*cos(tiltangle),sin(a)*cos(tiltangle),sin(tiltangle)))
            q=Vector((-sin(a),cos(a),0))
            axis=trunk-Vector((0,0,.03*i))
            root=axis+u*rng.uniform(.54,.855)
            k.rod('青筋',axis,root,.024,6)
            rr=rng.uniform(.814,1.286)
            # folded radial laminae, blade tips curve under their own weight
            for j in range(25):
                c=(j-12)*.068;points=[];faces=[]
                length=rr*(1.-.221*c*c)*rng.uniform(.881,1.06)
                for st in range(5):
                    t=st/4
                    for n in (-1,0,1):
                        az=c+n*(.0345 if st<3 else .031 if st<4 else .008)
                        droop=.31*t**3+(.018 if n!=0 else -.01)*t
                        points.append(tuple(root+(u*cos(az)+q*sin(az))*t*length-Vector((0,0,droop))))
                    if st:
                        h0=3*st
                        for l in range(2):
                            v=h0+l;faces.append((v-3,v,v+1,v-2))
                k.solid(rng.choice(['扇青','扇叶','扇青']),points,faces)
    k.end('棕榈 · 北楼梯口及圆厅')
def bikes(k,sc):
    donors=[o for o in sc.objects if o.name.startswith(('停驻 · 车列','廊下 · 课间停放')) and o.type=='MESH' and not o.hide_render]
    if not donors:return
    rng=random.Random(987431)
    for side in (-1,1):
        for idx in range(12):
            if idx in (2,9) and rng.random()<.56:continue
            src=rng.choice(donors)
            ob=bpy.data.objects.new('教三41 · 课间停驻',src.data);k.col.objects.link(ob)
            ob.rotation_euler=(rng.uniform(.074,.135),0,pi/2+rng.uniform(-.19,.19)+(pi if rng.random()<.28 else 0))
            ob.scale=src.scale
            mat=ob.rotation_euler.to_matrix()
            zmin=min((mat@(v.co*ob.scale)).z for v in ob.data.vertices)
            x=56.2+side*(6.07+.887*idx)
            y=45.54+rng.uniform(-.186,.191)
            ob.location=world(x,y,-.826-zmin)
            ob['来源']='原校区停驻资产，车列间距为场景估计'

def roof_detail(k):
    b=k.box;deck=6*H
    # Concrete bay joints and dark waterproofing upstands. All positions are estimates.
    def terraces(l,r,s,n,z,nx,ny):
        for j in range(1,nx):
            x=l+(r-l)*j/nx
            b('灰缝',x,(s+n)*.5,z+.005,.045,n-s,.013)
        for j in range(1,ny):
            y=s+(n-s)*j/ny
            b('灰缝',(l+r)*.5,y,z+.005,r-l,.046,.013)
        for y in (s+.178,n-.178):
            b('潮檐',(l+r)*.5,y,z+.019,r-l-.064,.213,.04)
        for x in (l+.178,r-.178):
            b('潮檐',x,(s+n)*.5,z+.018,.213,n-s-.061,.038)
        for x,y in [(r-.453,n-.412),(l+.459,s+.422)]:
            b('导水',x,y,z+.02,.219,.217,.04)
            for i in range(-2,3):b('钢座',x+i*.038,y,z+.044,.016,.203,.019)
    for l,r,s,n,nx,ny in [(0,16,29,41.1,4,3),(0,16,0,12.1,4,3),
                           (6.55,11.77,12.1,29,2,4),(16.04,44.6,28.31,40.5,6,3),
                           (67.8,98.25,28.31,40.5,6,3),(16.04,44.6,.45,13.12,6,3),
                           (67.8,84.6,.45,13.12,4,3),(44.6,67.8,.5,14.82,5,3),
                           (44.6,67.8,26.25,30.08,5,1),(48.1,64.3,30.08,34.28,4,1),
                           (44.6,49.7,14.82,26.25,1,3),(62.7,67.8,14.82,26.25,1,3)]:
        terraces(l,r,s,n,deck,nx,ny)
    # Filters, low pipe racks and weathered pads between the existing roof frames.
    for l,r in ((20.3,44.6),(71.1,95.4)):
        for y in (35.62,40.29):
            b('潮檐',(l+r)*.5,y,deck+1.528,r-l,.288,.031)
        for j in range(5):
            x=l+j*(r-l)/4
            b('潮檐',x,37.982,deck+1.531,.269,4.789,.041)
            b('潮檐',x,35.67,deck+.175,.42,.437,.359)
        for n in (0,1):
            y=36.62+n*.266
            k.rod('落水管',(l+.145,y,deck+.35),(r-.149,y,deck+.35),.068,9)
            for j in range(8):
                x=l+.42+j*(r-l-.84)/7
                b('钢座',x,y,deck+.156,.081,.291,.283)
        for j in (1,4,6):
            x=l+(j+.5)*(r-l)/8
            b('潮檐',x,38.86,deck+.048,1.592,1.611,.144)
            k.rod('铁框',(x,38.25,deck+.37),(x,36.61,deck+.37),.052)
            for s in (-1,1):
                b('钢座',x+s*.584,38.86,deck+.126,.091,1.423,.108)
    # Railings around the three open courts, termination posts and drainage channels.
    def guard(x,y,length,angle):
        f=Face(k,x,y,angle)
        f.rail(.072,length-.072,deck,'钢座',.203)
        f.box('露梁',length*.5,0,deck-.131,length,.269,.385)
        f.box('导水',length*.5,-.243,deck+.026,length,.162,.047)
    for l,r in ((14.24,41.62),(70.32,84.1),(49.7,62.7)):
        s,n=(14.82,26.25) if l==49.7 else (13.12,28.31)
        guard(l,s-.092,r-l,0);guard(r,n+.092,r-l,pi)
        guard(l-.092,n,n-s,-pi/2);guard(r+.092,s,n-s,pi/2)
    # Expansion joints in the outer west roof and the facing side of the corridor.
    for x in (6.59,11.72):
        b('潮檐',x,20.56,deck+.135,.216,16.88,.269)
        b('露梁',x,20.56,deck+.284,.274,16.88,.057)
    for x in (7.89,):
        for y in (6.141,35.057):
            b('潮檐',x,y,deck+.033,.225,11.67,.065)
    for y in (6.02,35.02):
        b('导水',8.01,y,deck+.034,15.47,.271,.054)
        b('露梁',8.01,y,deck+.085,15.47,.136,.071)
    # The photographed southern truss is visible beyond the crown.
    for y in (3.04,8.65):
        b('露梁',36.195,y,deck+2.65,20.09,.341,.448)
        b('潮檐',36.195,y,deck+2.891,20.07,.301,.047)
        for x in (26.34,32.91,39.48,46.05):
            b('白灰',x,y,deck+1.26,.38,.394,2.644)
            b('潮檐',x,y,deck+.173,.56,.541,.334)
    for j in range(7):b('露梁',26.34+3.285*j,5.85,deck+2.654,.298,5.617,.422)
    # Fine dark edge beneath round hall balcony castings.
    for j in range(1,6):
        k.strip('导水',109.85,24.81,H*j-.514,11.612,11.73,0,2*pi,.057,112)
    k.end('天台 · 分缝、挡水、明沟、管线、设备台座与连廊扶手',.009)
