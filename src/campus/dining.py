# SPDX-License-Identifier: GPL-3.0-only
"""Wushan | Daoxiangyuan and Zhuyuan. See dining.md for observations vs interpretation."""
import bpy
import numpy as np
from pathlib import Path
from math import pi,cos,sin,atan2,hypot
from mathutils import Vector
import sys
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE/'landmarks'))
import landmarks as lm

WEST='72bc83a8-6cd6-49a7-ab75-4d7b633a5998'
EAST='03148d54-005f-426a-99f6-f6ea00ca288f'
REPLACE_IDS={986109451,WEST,EAST}
BASES={}
LABEL='餐宿外观更新'
PLAN=HERE/'build'/'relief.npy'
def elevation(x,y):
    if 'z' not in BASES:BASES['z']=np.load(PLAN,mmap_mode='r')
    z=BASES['z']
    i=(x+1780)/2-.5;j=(1270-y)/2-.5
    u,v=int(i),int(j);a,b=i-u,j-v
    return float((1-b)*((1-a)*z[v,u]+a*z[v,u+1])+b*((1-a)*z[v+1,u]+a*z[v+1,u+1]))
def section(c):return lm.Section('',None,c)
def emit(s,n,x,y,a=0,source='',z=None,levels=0):
    if z is None:z=elevation(x,y)
    m=bpy.data.meshes.new(n);m.from_pydata(s.verts,[],s.faces)
    for mat in s.used:m.materials.append(lm.shader(mat))
    m.polygons.foreach_set('material_index',s.slots);m.update()
    ob=bpy.data.objects.new(n,m);s.collection.objects.link(ob)
    ob.location=(x,y,z);ob.rotation_euler.z=a
    ob[LABEL]=True;ob['定位资料']=source;ob['基面']=z;ob['楼层依据']='外观照片和地图关系推定'
    if levels:ob['地上层数']=levels
    return ob
def inscription(sec,word,x,y,z,w,h,material):
    # Bake an available system font to geometry, no image or font file links.
    path=next((q for q in ('/System/Library/Fonts/STHeiti Medium.ttc','/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc','C:/Windows/Fonts/simhei.ttf') if Path(q).exists()),None)
    if not path:return
    data=bpy.data.curves.new('字符轮廓','FONT')
    data.font=bpy.data.fonts.load(path,check_existing=True);data.body=word;data.resolution_u=2;data.extrude=.013
    tmp=bpy.data.objects.new('字符转网格',data)
    sec.collection.objects.link(tmp)
    dg=bpy.context.evaluated_depsgraph_get()
    t=tmp.evaluated_get(dg)
    m=t.to_mesh()
    if len(m.vertices)>1:
        vx=[tuple(p.co) for p in m.vertices]
        xx,yy,_=zip(*vx);x0=min(xx);y0=min(yy);sx=w/max(.001,max(xx)-x0);sy=h/max(.001,max(yy)-y0)
        start=len(sec.verts)
        sec.verts.extend(tuple(sec.origin@Vector((x+(u-x0)*sx-w*.5,y-h0,z+(v-y0)*sy-h*.5))) for u,v,h0 in vx)
        for f in m.polygons:sec.add((start+i for i in f.vertices),material)
    t.to_mesh_clear();bpy.data.objects.remove(tmp,do_unlink=True);bpy.data.curves.remove(data)
def tiles(p,x,y,w,d,lo,hi,step=.38):
    for j in range(1,round(w/step)):
        p.slab(x-w/2+j*step,y-d*.5,.009,.018,lo,hi,'瓷缝')
    for j in range(1,round((hi-lo)/step)):
        p.slab(x,y-d*.5,w,.02,lo+j*step,lo+j*step+.011,'瓷缝')
def bay(p,x,y,w,lo,hi,col='蓝釉窗',n=2,frame='窗边白',t=.063):
    p.slab(x,y-.061,w,.129,lo,hi,col)
    for j in range(n+1):p.slab(x+(j/n-.5)*w,y-.14,t,.086,lo-.047,hi+.048,frame)
    for z in (lo,lo+.709*(hi-lo),hi):p.slab(x,y-.147,w+.038,.083,z-.033,z+.032,frame)
def rail(p,w,y,lo,n):
    for j in range(n+1):p.slab(w*(j/n-.5),y,.048,.066,lo,lo+1.15,'合金')
    for z in (.226,.474,.697,.911,1.16):p.slab(0,y,w,.065,lo+z,lo+z+.038,'合金')
def vent(p,x,y,z):
    p.slab(x,y,.557,.156,z-.281,z+.281,'灰钢')
    p.wire((x,y-.081,z),(x,y-.148,z),.224,'暗格',12)
    for j in range(4):
        a=j*pi*.5
        p.wire((x,y-.163,z),(x+.177*cos(a),y-.163,z+.177*sin(a)),.047,'合金')
    p.wire((x,y-.164,z),(x,y-.21,z),.068,'灰钢')
def equipment(p,x,y,h):
    p.slab(x,y,3.52,2.058,h,h+1.1,'水泥')
    p.slab(x,y,3.63,2.092,h+1.1,h+1.191,'窗边白')
    for u in (-.817,.817):
        p.body((x+u,y),[(h+1.168,.683),(h+1.275,.643)],'灰钢',16)
        for v in range(-4,5):p.slab(x+u,y+v*.129,.868,.017,h+1.273,h+1.314,'合金')
def restaurant(c):
    x0,y0=1224.20,663.12
    hall=section(c);sh=section(c);fit=section(c)
    # Front band sweeps back to the right. The left wing sits forward of the colonnade.
    def edge(t):return -19.212+6.09*t*t-1.58*t
    for i in range(16):
        u=i/16;v=(i+1)/16
        x=-21.31+48.95*u;xx=-21.31+48.95*v
        y=edge(u);yy=edge(v)
        def wedge(low,high,extend,color):
            hall.sweep([[(x,y-extend,z),(xx,yy-extend,z),(xx,21.971,z),(x,21.971,z)] for z in (low,high)],color)
        wedge(-.98,.418,.167,'麻石')
        wedge(.418,9.211,0.,'象牙面砖')
        wedge(9.211,9.378,.234,'屋面')
        a=atan2(yy-y,xx-x);w=hypot(xx-x,yy-y)
        p=sh.local((x+xx)*.5,(y+yy)*.5,a)
        p.slab(0,-.15,w+.032,.282,8.966,9.49,'象牙面砖')
        p.slab(0,-.161,w+.06,.31,9.494,9.571,'窗边白')
        p.slab(0,-1.128,w+.121,2.482,8.125,9.326,'象牙面砖')
        p.slab(0,-1.15,w+.113,2.612,9.327,9.429,'窗边白')
        tiles(p,0,-1.128,w,2.482,8.14,9.32,.331)
        for dx in (-1.032,0,1.032):
            bay(p,dx,0,.643,4.984,7.774,n=1)
            if i<8 or i>11:vent(p,dx,-.162,7.401)
            if i not in (4,5,6):bay(p,dx,0,.663,.538,3.974,n=1)
        if i in (4,5,6):
            bay(p,0,0,w-.053,.444,4.136,n=3,frame='灰钢')
            for dx in (-.396,.396):p.slab(dx,-.264,.038,.056,1.356,2.281,'合金')
        if i%4==0 or i>=14:
            p.slab(-1.294,-1.071,.569,2.111,4.627,9.209,'象牙面砖')
        back=sh.local((x+xx)*.5,21.97,pi)
        for z in (1.215,5.821):bay(back,0,0,2.123,z,z+1.875,n=3)
    sh.slab(3.22,21.911,48.879,.177,9.379,9.911,'象牙面砖')
    for dx in (-18,26.93):
        sh.slab(dx,13.581,.296,16.42,9.37,9.824,'象牙面砖')
    side=sh.local(27.64,3.634,pi*.5)
    for j in range(-5,6):
        for z in (1.16,5.56):bay(side,j*3.175,0,2.244,z,z+2.344,n=4)
    for u in (-15.826,-7.442,17.944):
        equipment(fit,u,17.007,9.386)
        for dz in (.0,.514):fit.slab(u,13.204+dz,.28,7.688,9.386,9.773,'灰钢')
    # Forward projecting bay with two storeys of glass.
    hall.slab(-23.374,-.085,7.03,37.24,-1.144,9.405,'象牙面砖')
    hall.slab(-23.374,-.085,7.182,37.38,9.405,9.604,'水泥')
    hall.slab(-23.374,-.085,6.948,37.211,9.604,9.626,'屋面')
    for sign in (-1,1):
        q=sh.local(-23.374,(-18.705 if sign<0 else 18.535),pi if sign>0 else 0)
        for z in (.989,5.273):bay(q,0,0,6.257,z,z+3.266,n=8)
    q=sh.local(-26.889,-.085,-pi/2)
    for j in range(-5,6):
        for z in (.972,5.421):bay(q,3.276*j,0,2.933,z,z+2.89,n=4)
    # Entry audience faces north on walking up from the dormitories.
    f=fit.local(-4.699,-22.834)
    f.slab(0,2.616,30.372,5.466,4.334,4.719,'象牙面砖')
    f.slab(0,-.063,30.479,.337,3.991,4.936,'象牙面砖')
    tiles(f,0,-.063,30.479,.337,4.0,4.932,.302)
    for x in (-14.294,-9.311,-.902,7.66,14.477):
        f.slab(x,.519,.543,.612,.347,4.407,'象牙面砖')
        tiles(f,x,.519,.543,.612,.359,4.313,.319)
    rail(f,30.114,.222,4.735,17)
    f.slab(0,2.316,30.106,5.587,-.832,.331,'水泥')
    f.slab(0,2.32,30.189,5.647,.324,.432,'石英')
    lm.steps(f.local(0,-.56),21.918,.43,1.349,3)
    # Glazed intake, ventilation equipment, dining benches and raised terrace.
    for x in (-11.551,-7.419,-3.216,3.082,5.119,10.945):
        f.slab(x,2.176,1.914,.71,1.021,1.102,'石英')
        for z in (.86,1.23):
            f.slab(x,2.176+z,1.813,.294,.766,.838,'麻石')
        for dx in (-.672,.672):
            f.slab(x+dx,2.176,.054,.381,.424,1.07,'灰钢')
    f.wire((-3.302,-.235,4.517),(-3.302,-.371,4.517),.699,'饭堂字',36)
    inscription(f,'稻香',-3.298,-.396,4.704,.987,.372,'窗边白')
    inscription(f,'园',-3.298,-.396,4.287,.38,.354,'窗边白')
    inscription(f,'饭 堂',-1.567,-.31,4.478,1.574,.558,'饭堂字')
    # Front apron stops before the adjacent EAB ancillary buildings.
    fit.slab(-4.566,-26.247,30.413,4.199,-.689,.067,'水泥')
    for j in range(16):fit.slab(-18.801+j*1.83,-26.25,.013,4.179,.064,.074,'麻石')
    return [emit(p,'启林北 ∙ 稻香园 ∙ '+n,x0,y0,source='OSM node 4540665445 · 外观按实照、轮廓推定',levels=2)
            for p,n in ((hall,'弧面饭堂'),(sh,'白砖蓝窗和风机'),(fit,'前廊题字和露台'))]
def hotel(c):
    result=[]
    def lodging(x,y,w,d,a,floors,key,tag):
        wall=section(c);facade=section(c);top=section(c)
        h=floors*3.257+.509
        wall.slab(0,0,w,d,-1.832,.534,'麻石')
        wall.slab(0,0,w,d,.534,h,'竹园红')
        wall.slab(0,0,w+.167,d+.168,h,h+.143,'赭沿')
        top.slab(0,0,w-.131,d-.133,h+.143,h+.206,'屋面')
        for s in (-1,1):
            top.slab(0,s*(d/2-.079),w,.143,h+.109,h+.663,'竹园红')
            top.slab(s*(w*.5-.084),0,.16,d,h+.109,h+.663,'竹园红')
            top.slab(0,s*(d/2-.079),w,.201,h+.655,h+.736,'赭沿')
            f=facade.local(0,s*d/2,pi if s>0 else 0)
            count=round(w/3.86);span=(w-.965)/count
            for j in range(count):
                x1=(j-(count-1)/2)*span
                for k in range(floors):
                    z=1.346+3.257*k
                    tint=('窗绿','宾馆窗','帘幕','窗蓝','宾馆窗')[(5*k+j+2*k)%5]
                    bay(f,x1-.25,.003,span*.578,z,z+1.735,tint,n=2,frame='窗边白')
                    f.slab(x1-.25,-.121,span*.621,.268,z-.113,z-.034,'石英')
                    if j%2==0 or (j+2*k)%3==0:
                        f.slab(x1+span*.335,-.151,.758,.314,z-.026,z+1.692,'灰钢')
                        for p in range(9):
                            f.slab(x1+span*.335,-.331,.801,.079,z+.026+.193*p,z+.125+.193*p,'帘幕')
                    if j%2 and s==1:
                        f.slab(x1,-.097,span*.85,.172,z-.723,z-.187,'帘幕')
                if j%4!=2:
                    f.slab(x1-span*.491,-.165,.179,.392,.477,h-.199,'赭沿')
            for j in range(1,floors):
                z=.534+3.257*j;f.slab(0,-.063,w,.178,z-.115,z+.064,'赭沿')
            # Plain end walls with stair lights, service pipes and relief seams.
            e=facade.local(s*w/2,0,s*pi/2)
            for k in range(floors):
                bay(e,-1.44,0,1.341,1.855+3.257*k,3.738+3.257*k,'宾馆窗',2)
                e.slab(0,-.033,d-.177,.069,.571+3.257*k,.637+3.257*k,'赭沿')
            e.wire((3.156,-.151,.217),(3.156,-.151,h+.47),.066,'合金')
        top.slab(-w*.336,.818,5.139,4.714,h+.192,h+2.337,'竹园红')
        top.slab(-w*.336,.818,5.417,4.992,h+2.337,h+2.517,'赭沿')
        equipment(top,w*.281,-.772,h+.206)
        for part,n in ((wall,'主体'),(facade,'客房与遮阳格栅'),(top,'屋顶机房')):
            result.append(emit(part,'竹园宾馆 ∙ '+tag+' ∙ '+n,x,y,a,source=key,levels=floors))
    # OSM records one 84.28 x 13.09 m wing, here divided into two connected room bars.
    ox,oy=-212.793,-276.457;rot=-.005195
    for d0 in (-1,1):
        lodging(ox+20.602*d0,oy+20.602*d0*rot,40.937,11.996,rot,3,'OSM way 986109451',('南排东翼' if d0>0 else '南排西翼'))
    lodging(-243.311,-234.924,36.998,10.364,-.0118,4,'EAB '+WEST,'湖畔西翼')
    s=section(c)
    s.slab(0,0,1.316,10.613,-.891,10.355,'赭沿')
    for k in range(3):bay(s,0,-5.321,.924,1.66+3.26*k,3.602+3.26*k)
    result.append(emit(s,'竹园宾馆 ∙ 南翼楼梯窗',ox,oy,rot,source='OSM way 986109451'))
    # East wing follows the irregular building detected from imagery.
    x,y=-181.467,-247.701;angle=-.0864
    sh=section(c);fr=section(c)
    sh.slab(0,0,31.958,19.759,-1.561,6.349,'竹园红')
    sh.slab(0,0,32.18,20.03,6.35,6.528,'赭沿')
    sh.slab(0,0,31.958,19.759,6.528,6.574,'屋面')
    for s in (-1,1):
        sh.slab(0,s*9.801,32.052,.234,6.571,6.974,'竹园红')
        sh.slab(s*15.903,0,.215,19.759,6.571,6.974,'竹园红')
        e=fr.local(0,9.889*s,0 if s<0 else pi);f=fr.local(s*15.98,0,s*pi/2)
        for k in range(2):
            for j in range(-4,5):bay(e,3.465*j,0,2.682,1.07+3.066*k,3.12+3.066*k,'窗绿',4,'灰钢')
            for j in range(-2,3):bay(f,3.622*j,0,2.427,1.07+3.066*k,3.12+3.066*k,'宾馆窗',4,'灰钢')
        equipment(fr,s*10.11,-4.279,6.578)
    an=sh.local(-4.736,14.577)
    an.slab(0,0,26.745,8.064,-2.944,4.788,'竹园红')
    an.slab(0,0,27.061,8.277,4.789,5.119,'赭沿')
    an.slab(0,0,26.742,8.074,5.119,5.193,'屋面')
    rp=fr.local(-4.736,18.61,pi)
    for j in range(-4,5):bay(rp,j*2.955,0,2.515,1.017,3.959,'窗绿',4,'钢窗')
    # Curved terrace sunshade, open gable ends.
    for j in range(10):
        x0=j*1.266-7.001
        for i in range(9):
            y0=(i-4.5)*.809
            def p(u,v):return u,v+1.231,7.867+.953*(1-(v/3.65)**2)
            fr.polygon([p(x0,y0),p(x0+1.266,y0),p(x0+1.266,y0+.809),p(x0,y0+.809)],'透光板')
            fr.wire(p(x0,y0),p(x0,y0+.809),.04,'灰钢')
        if j%3==0:
            for u in (-2.411,4.865):fr.wire((x0,u,6.588),(x0,u,7.923),.064,'灰钢')
    for part,name in ((sh,'湖畔东翼'),(fr,'露台与弧形雨棚')):
        result.append(emit(part,'竹园宾馆 ∙ '+name,x,y,angle,source='EAB '+EAST,levels=2))
    # Front reception is listed at 111.24 m². Keep the POI in the covered entry.
    hall=section(c);q=hall.local(yaw=pi)
    q.slab(0,0,13.304,8.351,-2.984,.939,'麻石')
    q.slab(0,0,13.304,8.351,.931,4.836,'竹园红')
    q.slab(0,0,13.576,8.649,4.836,5.129,'赭沿')
    q.slab(0,0,13.223,8.334,5.129,5.179,'屋面')
    q.slab(0,-5.3,11.615,2.595,4.115,4.595,'竹园红')
    q.slab(0,-5.312,11.728,2.633,4.594,4.707,'赭沿')
    for v in (-1,1):
        q.slab(v*5.259,-6.137,.409,.548,.953,4.129,'赭沿')
        bay(q,v*4.362,-4.18,2.419,1.517,3.688,'窗绿',3,'灰钢')
    bay(q,0,-4.18,4.91,.954,3.991,'暗格',6,'合金')
    q.slab(0,-5.351,11.739,2.786,-2.792,.948,'石英')
    for j in range(9):q.slab(0,-6.907-j*.319,9.741,.327,-2.53,.886-j*.148,'麻石')
    inscription(q,'竹园宾馆',0,-6.628,4.361,2.991,.379,'琉黄')
    result.append(emit(hall,'竹园宾馆 ∙ 前台大厅位置推定',-213.499,-253.678,source='OSM node 9115828835 · 111.24平方米',levels=1))
    return result

def build(parent_collection):
    if bpy.data.objects.get('启林北 ∙ 稻香园 ∙ 弧面饭堂'):
        return [o for o in bpy.data.objects if o.get(LABEL)]
    lm.LOOK.update({'竹园红':('a54739',.78,0),'赭沿':('863d36',.741,0),'宾馆窗':('66777c',.16,.32),
                    '帘幕':('c0b7a9',.754,0),'象牙面砖':('dedfd7',.616,.05),'蓝釉窗':('306577',.196,.36),
                    '饭堂字':('913736',.534,.16),'窗边白':('d7d9d6',.45,.14),'瓷缝':('999d99',.74,0)})
    return restaurant(parent_collection)+hotel(parent_collection)
