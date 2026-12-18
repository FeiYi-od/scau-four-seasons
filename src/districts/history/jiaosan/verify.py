# SPDX-License-Identifier: GPL-3.0-only
"""Read-only post-build checks, run in Blender with the project loaded."""
import bpy,math,json,os
from mathutils import Vector
from collections import Counter
s=bpy.context.scene
dg=bpy.context.evaluated_depsgraph_get()
dg.update()
H=3.93
checks=Counter()
bad=[]
# Coordinates for the east subassembly are local to its base at Y=6.71.
def world(p):
    return (p[0],p[1]+6.71,p[2]) if p[0]>=94 and 11<p[1]<39 and len(p)==3 else p
def ray(name,p,q,want=None):
    p,q=world(p),world(q)
    p,q=Vector(p),Vector(q)
    hit,loc,normal,index,obj,m=s.ray_cast(dg,p,(q-p).normalized(),distance=(q-p).length)
    checks[name]+=1
    if (hit if want==None else not hit or want not in obj.name):
        bad.append([name,[round(v,3) for v in p],obj.name if hit else None,[round(v,3) for v in loc]])
for lv in range(5):
    z=lv*H
    if lv!=1:ray('drum passage',(98.5,27.5,z+1.5),(110.8,27.5,z+1.5))
    ray('drum floor',(111,27.5,z+1.1),(111,27.5,z-.3),'东圆厅')
    if lv:
        for k in range(24):
            if (lv==1 and k in (13,14)) or (lv!=1 and k==12) or k in (0,1,2,3,4,6,8,16,20):continue
            t=k*math.pi/12
            def pt(r):return 111+r*math.cos(t),27.5+r*math.sin(t),z+1.42
            ray('drum reveal',pt(7.96),pt(8.54))
            ray('drum glazing',pt(8.54),pt(8.83),'门窗')
    for x,y,sg,w in [(43.45,38.45,1,3.12),(66.05,38.45,1,3.12),(17.6,38.49,1,3.36),(17.6,5.21,-1,3.36)]:
        for k in range(2):
            for j in range(11):
                dx=(w/4+.025)*(2*k-1)*sg*(-1 if x==43.45 else 1)
                yy=y+sg*(j+.5 if k==0 else 10.5-j)*.32
                zz=z+(k*11+j+1)*H/22+(.14*(10-j)/11 if x==66.05 and not z and k==0 else 0)
                ray('tread clearance',(x+dx,yy,zz+.05),(x+dx,yy,zz+2))
                ray('tread support',(x+dx,yy,zz+.05),(x+dx,yy,zz-.048),'楼梯')
for lv in range(6):
    z=lv*H
    def route(name,points,h=z+1.52):
        for a,b in zip(points,points[1:]):ray(name,(*a,h),(*b,h))
    if 0<lv<5:route('south around 207',[(6,12.5),(10,12.5),(10,13.63),(41.5,13.63),(41.5,15.85),(47.5,15.85),(47.5,13.63),(73.71,13.63)])
    elif lv:route('south gallery',[(6,12.5),(10,12.5),(10,13.63),(73.71,13.63)])
    else:
        ray('P01 low passage',(6,13.63,-.59),(36.68,13.63,-.59))
        ray('south gallery upper end',(37.23,13.63,1.52),(73.71,13.63,1.52))
    if not lv:
        route('lower route',[(7,31.45),(36.65,31.45)],1.52-2.4)
        route('upper west',[(37.45,31.45),(46,31.45)])
        route('east portico',[(62.96,31.45),(62.96,29.52),(69.86,29.52),(73.32,29.52),(73.32,31.45),(85,31.45)])
    else:route('north gallery west',[(7,32.5),(10,32.5),(10,31.45),(46,31.45)])
    if lv:ray('north gallery east',(64,31.45,z+1.52),(85,31.45,z+1.52))
    ray('upper bridge',(46,31.45,z+1.52),(64 if lv else 62.96,31.45,z+1.52))
for lv in range(5):
    z=lv*H
    for k in (0,1):
        for j in range(11):
            x=97.20+.32*(j+.5 if k==0 else 10.5-j)
            y=35.05-(3.88/4+.025)*(2*k-1)
            zz=z+(k*11+j+1)*H/22
            ray('NE clearance',(x,y,zz+.05),(x,y,zz+2))
            ray('NE support',(x,y,zz+.05),(x,y,zz-.048),'楼梯')
            x=73.92+(j+.5 if k==0 else 10.5-j)*3.46/11
            y=13.08-(3.84/4+.025)*(2*k-1)
            zz=z+(k*11+j+1)*H/22
            ray('outside clearance',(x,y,zz+.05),(x,y,zz+2))
            ray('outside support',(x,y,zz+.05),(x,y,zz-.048),'楼梯')
for lv in range(6):
    z=lv*H+1.4
    for a in ([0,19.4,29.4,67.85,81.5] if lv<5 else [0,7.9,19.4,29.4,67.85,81.5]):
        if not lv and a==0:ray('P14 lower glazing',(a+1.35,32.56,z+.52),(a+1.35,33.46,z+.52),'门窗')
        elif not lv and a<37:ray('north curtain wall',(a+1.35,33.015,z),(a+1.35,35.62,z),'西庭玻璃幕墙')
        else:ray('north doors',(a+1.35,32,z),(a+1.35,34.53 if a<15.8 else 33.87,z))
    for a in ([15.8,30.6,39.15,55,67.75,78.86] if lv<5 else [7.9,15.8,30.6,39.15,51.6,59.7,67.75,78.86]):
        if a==39.15:
            ray('P25 relocated door',(40.95,13,z),(40.95,10.86,z))
            continue
        if not lv and a in (55,67.75):continue
        if a==67.75 and 0<lv<5:
            ray('P21 paired door',(60.2,13,z),(60.2,11.13,z))
            continue
        if a==78.86:
            for x in [69.1,77.51]:ray('211 doors',(x,10.46,z),(x,8.36,z))
        else:ray('south doors or open undercroft',(a-1.35,13,z),(a-1.35,10.58 if lv and a<=15.8 else 11.13,z))
for y,z,axis,start,span in [(42.82,2.24,0,54.75,19),(3,1.3,0,55,25)]:
    hits=[]
    for sg in (-1,1):
        pos=(start,y,z) if axis==0 else (55,start,z)
        direction=(sg,0,0) if axis==0 else (0,sg,0)
        found,pt,_,_,ob,_=s.ray_cast(dg,pos,direction,distance=32)
        hits.append((round(pt[axis],4),ob.name if found else 'missing'))
    print('AXIS',span,hits)
    assert abs(hits[1][0]-hits[0][0]-span)<.005 # bevel on both edges
    if span==19:
        for x0 in (45.25,64.25):
            assert any(abs((ob.matrix_world@v.co).x-x0)<.0001 and (ob.matrix_world@v.co).y>43.6 for ob in s.objects if ob.type=='MESH' and '北入口_1F_立面' in ob.name for v in ob.data.vertices)
for y in (6,37):
    found=any(abs((ob.matrix_world@v.co).y-y)<.0001 and 42<(ob.matrix_world@v.co).x<65 for ob in s.objects if ob.type=='MESH' and ('南翼_1F_结构' in ob.name or '北入口_1F_结构' in ob.name) for v in ob.data.vertices)
    print('central slab edge',y,found)
    assert found
if s.camera:
    print('ACTIVE',s.camera.name)
    for a,b in [('C_P07','C_P08'),('C_P04','C_P05')]:
        c,d=s.objects[a],s.objects[b]
        assert (c.location-d.location).length<.00001
        assert c.rotation_euler.to_quaternion().rotation_difference(d.rotation_euler.to_quaternion()).angle>.3
        print('Same location, distinct aim',a,b,tuple(round(t,3) for t in c.location))
    expected={f'C_P{i:02}' for i in range(1,30)}|{'C_P22-down','C_P04-ground','C_desks','C_study','C_front','C_plan','C_site','C_west','C_west-plan'}
    assert {o.name for o in s.objects if o.type=='CAMERA'}==expected
for lv in range(5):
    z=lv*H
    for t in ([.415,.617] if lv else [.22]):
        def pp(r):return 111+r*math.cos(t),27.5+r*math.sin(t),z+1.38
        ray('cabinet recess',pp(8.38),pp(8.61))
        ray('cabinet leaf',pp(8.61),pp(8.88),'设备门')
    ray('arrival slab',(96.84,34.055,z+H+.21),(96.84,34.055,z+H-.16),'外梯北')
    ray('arrival route',(98.15,34.055,z+H+1.4),(96.84,34.055,z+H+1.4))
    ray('landing cross',(96.84,34.055,z+H+1.24),(96.38,36.045,z+H+1.24))
    ray('north lobby corridor',(96.38,36.045,z+H+1.18),(96.38,29.99,z+H+1.18))
for lv in range(6):
    z=lv*H
    if not lv:
        ray('P22 approach from study',(41.5,15.1,1.10),(41.5,25.42,1.10))
        ray('P22 approach from gate',(48.61,27.98,1.10),(45.23,27.98,1.10))
    for x in ((41.5,68.08) if lv else (68.08,)):
        ray('study aisle',(x,15.1,z+1.1),(x,29.3,z+1.1))
    ray('east link',(72.8,12.07,z+1.1),(73.84,12.07,z+1.1))
    if lv:
        ray('east return',(74.21,12.07,z+1.39),(73.31,12.07,z+1.39))
        ray('west bay floor',(15,19.82,z+.3),(15,19.82,z-.28),'树庭')
for lv in range(5):
    z=lv*H+H/2
    for x in (73.35,73.72):
        ray('east start platform',(x,14.07,lv*H+.21),(x,14.07,lv*H-.22),'结构')
        ray('east access',(x,12.07,lv*H+1.32),(x,14.07,lv*H+1.32))
    for x in (77.76,78.13,78.56):
        for dh in (.12,1.57):
            ray('east stair turning',(x,12.09,z+dh),(x,14.10,z+dh))
for y in (36.35,40.35):
    for height in (.26,.65,1.45):
        ray('308 aisle',(80.98,y,2*H+height),(70.21,y,2*H+height))
for x in range(-10,121,5):
    for y in (59.92,62.4,65.7,68.19,-2.8):
        ray('road clearance',(x,y,-.38),(x,y,1.89))
        ray('road surface',(x,y,-.38),(x,y,-.49),'门前道路' if y>0 else '后侧小道')
for x in [47,50,53,56,59]:
    ray('pool walkway',(x,26.95,.1),(x,26.95,-.15),'跌水池')
    ray('pool air',(x,26.95,.05),(x,26.95,8.45))
for lv in range(5):
    z=lv*H
    ray('north stair turn',(101.47,34.055,z+H/2+1.42),(101.47,36.045,z+H/2+1.42))
    walkpath=[(99.01,30.37),(96.28,30.37),(96.28,24.79),(94.27,24.79)]
    for a,b in zip(walkpath,walkpath[1:]):ray('landing to lobby',(*a,z+1.41),(*b,z+1.41))
for y in (36.60,40.58):
    ray('206 aisle',(41.23,y,H+.62),(31.61,y,H+.62))
ray('212 brick return',(103.09,22.81,H+1.47),(103.89,21.99,H+1.47),'东圆厅')
ray('212 main entry',(99,24.3,H+1.53),(104.76,24.57,H+1.53))
for d in (0,1,2):
    x=99.85+.32*d
    top=H+.012+.136*(1+d)
    ray('212 short step',(x,28.46,top+.060),(x,28.46,top-.06),'东厅')
    ray('212 short clearance',(x,28.46,top+.060),(x,28.46,top+2.))
ray('platform to steps',(95.68,27.17,H+1.5),(99.18,28.46,H+1.5))
ray('platform to entry',(95.68,27.17,H+1.5),(102.79,24.44,H+1.5))
for i in range(15):
    d=(i%5+.5)*.28
    x,y=[(46-d,27.95),(39.1,28.65-d),(37.7,27.25+d)][i//5]
    top=.014-.16*(i+1)
    for offset in [-.38,0,.38]:
        xx=x+(offset if i>=5 else 0)
        yy=y+(offset if i<5 else 0)
        ray('15 step support',(xx,yy,top+.055),(xx,yy,top-.055),'下沉树庭')
        ray('15 step headroom',(xx,yy,top+.055),(xx,yy,top+2.05))
def walk(name,pts):
    for a,b in zip(pts,pts[1:]):
        n=1+int(math.dist(a,b)/.125)
        for k in range(n):
            x,y,h=[u+(v-u)*k/n for u,v in zip(a,b)]
            ray(name+' headroom',(x,y,h+.08),(x,y,h+2.07))
            ray(name+' support',(x,y,h+.08),(x,y,h-.235),'')
        for dh in (.35,1.43):ray(name+' path',(*a[:2],a[2]+dh),(*b[:2],b[2]+dh))
walk('P23 turn',[(42.49,30.99,0),(46.14,30.82,0),(46.14,29.325,0),(46,29.325,0),(44.60,29.325,-.8),(39.8,29.325,-.8),(39.1,29.325,-.8),(39.1,28.65,-.8),(39.1,27.25,-1.6),(39.1,26.57,-1.6),(37.7,26.57,-1.6),(37.7,27.25,-1.6),(37.7,28.65,-2.4),(37.7,29.32,-2.4),(34.02,29.32,-2.4)])
walk('P03 corridor',[(68.1,13.72,H),(73.2,13.72,H),(73.2,14.07,H),(73.76,14.07,H)])
for lv in range(6):
    walk('211 clear passage',[(73.07,13.66,lv*H),(73.07,10.36,lv*H),(77.51,10.36,lv*H)])
for x in (100.02,100.21,100.63,101.16,101.83,102.01):
    ray('parallel brick wall',(x,31.35,H+1.57),(x,31.92,H+1.57),'梯侧平行砖墙')
for x in [99.96,100.09,100.25]:
    ray('former transverse wall removed',(x-.25,30.64,H+1.56),(x+.23,30.64,H+1.56))
def first_surface(p,dir,distance):
    p=world(p)
    hit,loc,n,_,ob,_=s.ray_cast(dg,p,dir,distance=distance)
    assert hit,(p,dir)
    return loc,n,ob.name
wall_a=first_surface((100.03,31.1,H+1.5),(0,1,0),1)
wall_b=first_surface((101.98,31.1,H+1.5),(0,1,0),1)
p0=first_surface((97.35,36.045,H+.34),(0,0,-1),.25)[0]
p1=first_surface((100.56,36.045,H+2.12),(0,0,-1),.25)[0]
assert abs(wall_a[1].dot(Vector((p1.x-p0.x,p1.y-p0.y,0))))<.001 and abs(wall_b[0].y-wall_a[0].y)<.001
print('P07 brick face y',round(wall_a[0].y,3),round(wall_b[0].y,3),'parallel to step run')
for lv in range(5):
    z=lv*H
    # Structural outer edge of gallery and solid tread nosings, excluding applied tile trim.
    def outside_y(x,h):
        return first_surface((x,15.42,h),(0,-1,0),.90)[0].y
    edge=outside_y(73.25,z-.31)
    lip=outside_y(78.05,z+H/2-.32)
    # On the ground slab the plaster fascia is absent. The storey above and the return have the same 17 cm trim.
    assert abs(edge-(15.17 if lv else 15))<.002 and abs(lip-15.17)<.002,(edge,lip)
    for j in range(11):
        x=73.92+(j+.5)*3.46/11
        ray('no stair projection',(x,15.24,z+.08),(x,15.24,z+3.7))
    print('P03 gallery / landing trim Y',round(edge,3),round(lip,3))
walk('P07 to UP',[(95.68,27.17,H),(96.18,33,H),(96.18,36.045,H),(97.12,36.045,H)])
walk('P07 to DOWN',[(95.68,27.17,H),(96.18,34.055,H),(97.12,34.055,H)])
for j in range(11):
    x=97.2+.32*(j+.5)
    h=H+(j+1)*H/22
    ray('exposed stair',(x,36.07,h+1.39),(x,37.83,h+1.39))
    ray('open outside',(x,37.47,H+.04),(x,37.47,H-.22))
for x in [97.27,97.88,98.61,99.38,100.09,100.43]:
    ray('long handrail',(x,32.97,H+1.11),(x,33.1,H+1.11),'长栏杆')
ray('cooler by end',(98.83,32.42,H+.94),(100.28,32.42,H+.94),'饮水机')
for x,h in [(40,0),(25,-2.112)]:
    ray('actual levels',(x,31.48,h+.05),(x,31.48,h-.05),'')
    ray('levels clear',(x,31.48,h+.05),(x,31.48,h+2.1))
ray('drop guard',(36.65,31.45,1.1),(37.45,31.45,1.1),'栏杆')
for lv in range(6):
    z=lv*H+1.45
    ray('WC north closed',(85.925,31,z),(85.925,29.4,z),'东厕')
    ray('WC south closed',(83,23.2,z),(83,21.9 if lv else 19.6,z),'东厕')
    ray('WC central divider',(85.26,25.94,z),(87,25.94,z),'东厕')
    ray('WC end wall',(88.4,27.73,z),(89.57,27.73,z),'东厕')
    walk('WC side entry',[(83.14,31.24,lv*H),(83.14,25.94,lv*H),(85.03,25.94,lv*H)])
    for y in (23.99,27.73):walk('WC branch',[(85.03,25.94,lv*H),(85.03,y,lv*H),(88.41,y,lv*H)])
    if lv:ray('P25 old door infill',(37.8,12.26,z),(37.8,11.51,z),'南翼')
    if 0<lv<5:
        # Probe the back plaster above the metal rail and below the high window.
        ray('P27 recess',(35.53,32.03,z+.145),(35.53,32.625,z+.145))
        ray('P27 back wall',(35.53,32.625,z+.145),(35.53,32.70,z+.145),'北翼')
        floor=lv*H
        for xx in (34.38,34.68,35.04,35.52,36.05,36.45,36.67):
            ray('P27 no brick beyond corridor face',(xx,32.081,floor+.11),(xx,32.299,floor+.11))
            for row in range(5):
                hh=floor+.045+.062*row
                ray('P27 solid courses',(xx,32.302,hh),(xx,32.39,hh),'伞位砖座')
            ray('P27 brick top',(xx,32.53,floor+.335),(xx,32.53,floor+.314),'伞位砖座')
            ray('P27 no table',(xx,32.50,floor+.35),(xx,32.50,floor+1.16))
            ray('P27 wall rail',(xx,32.579,floor+1.455),(xx,32.626,floor+1.455),'挂伞架')
        for j in range(13):
            xx=35.525+(j-6)*.174
            ray('P27 hook tips',(xx,32.495,floor+1.388),(xx,32.550,floor+1.388),'挂伞钩')
        for yy,xa,xb in ((30.32,13.06,45.95),(32.195,19.44,41.61)):
            for k in range(251):
                xx=xa+(xb-xa)*k/250
                ray('P27 unbroken black insert',(xx,yy,floor+.029),(xx,yy,floor+.0151),'地面嵌条')
        for k in range(83):
            yy=28.18+(30.31-28.18)*k/82
            ray('P26 cross inlay',(37.71,yy,floor+.026),(37.71,yy,floor+.0151),'地面嵌条')
    if lv in (0,5):continue
    ray('207 open',(43.73,16,z),(43.73,11,z))
for j in range(-2,3):
    x=29.4+2.95
    y=38.59+.582*j
    ray('5 backs',(x+.45,y,H+.84),(x+.88,y,H+.84),'连排课桌椅')
points=[(100.88,28.46),(101.39,28.46),(101.7,30.16),(102.26,31.03),(102.66,31.54),(102.71,31.98),(102.72,32.43)]
for j in range(118):
    a=.55+j*.036
    r=9.62 if a<.96 else 10.35
    points.append((111-r*math.cos(a),27.5+r*math.sin(a)))
for a,b in zip(points,points[1:]):
    for i in range(1+int(math.dist(a,b)/.25)):
        x,y=[p+(q-p)*i/(1+int(math.dist(a,b)/.25)) for p,q in zip(a,b)]
        ray('arc air',(x,y,H+.48),(x,y,H+2.46))
        ray('arc floor',(x,y,H+.48),(x,y,H+.36),'')
    ray('arc route',(*a,H+1.5),(*b,H+1.5))
walk('P11 to stairs',[(66.05,30.62,0),(66.05,32.02,0),(66.05,32.05,.14),(66.05,33.23,.14),(66.05,35,.14),(65.245,36.23,.14),(65.245,38.42,.14)])
walk('P23 to stairs',[(38.04,31.48,0),(38.04,35.51,0),(44.25,35.51,0),(44.25,38.43,0)])
# V12, check the apertures and clearances independently of every camera.
ray('P03 near leaf open',(66.83,12.37,H+1.25),(66.83,11.52,H+1.25))
for lv in range(6):
    z=lv*H
    ray('P03 removed deck',(83.78,13.65,z+.83),(83.78,13.65,z-.16))
    ray('P04 WC recess',(81.72,24.92,z+1.56),(83.81,24.92,z+1.56))
    walk('P04 WC access',[(83.12,30.58,z),(83.12,25.94,z),(85.09,25.94,z)])
ray('P08 open beyond rail',(101.32,21.81,H+1.02),(101.32,19.65,H+1.02))
ray('P13 vending',(1.96,12.54,-1.43),(2.67,12.54,-1.43),'售卖机')
ray('P13 column',(2.93,12.445,.28),(3.54,12.445,.28),'')
for y in (33.08,33.76,34.51,36.06):
    ray('P14 stone plinth',(-.25,y,-2.74),(.25,y,-2.74),'西门入口')
ray('P14 open under gallery',(.35,27.42,-1.25),(4.04,27.42,-1.25))
ray('P15 clear south bay',(.32,14.6,-.46),(5.01,14.6,-.46))
walk('P11 between posters and stairs',[(67.86,29.28,0),(61.34,29.28,0)])
walk('P10 lab',[(69.1,14,0),(69.1,8.29,0)])
walk('P10 exit',[(65.77,14,0),(65.77,6.04,0)])
for j in range(8):
    x,y,h=120.54,15.31-.37*j,.149*j
    ray('P09 stair',(x,y,h+.024),(x,y,h-.022),'东广场')
for lv in range(1,6):
    for y in (11.71,12.55,31.93,32.51,33.45):
        for dz in (1.35+.75,2.20+.75):
            ray('P14 P15 no wall above planter',(-1.1,y,lv*H+dz),(2.87,y,lv*H+dz))
    z0=lv*H
    ray('P14 open to classroom',(1.35,32.23,z0+1.28),(1.35,34.9,z0+1.28))
    ray('P14 threshold',(1.35,33.7945,z0+.84),(1.35,33.7945,z0+.725),'结构')
    ray('P14 door jamb',(1.11,33.8945,z0+1.61),(.782,33.8945,z0+1.61),'')
    ray('P14 no projection',(-.35,27.93,z0+.46),(-.35,27.93,z0-.56))
    ray('P14 shortened edge',(.16,27.35,z0+.46),(.16,27.35,z0-.56))
    for y in (35.2545,39.7545):
        ray('P14 left AC pair',(-.62,y,z0+.25),(-.62,y,z0-.25),'')
    ray('P14 gap to AC',(-.39,34.05,z0+.128),(-.39,34.05,z0-.25))
    for yy in (14.45,30.55):
        ray('P14 P15 void',(1.65,yy,lv*H+.12),(1.65,yy,lv*H-.31))
        ray('P14 P15 rail',(8.21,yy,lv*H+1.119),(8.8,yy,lv*H+1.119),'栏杆')
    if lv<5:
        for j in range(5):
            h=lv*H+.014+.143*(j+1)
            for x in (48,59):
                y=6.3+(4.5-j)*.788
                ray('P21 stepped',(x,y,h+.03),(x,y,h-.03),'阶梯教室')
        for j in range(6):
            h=lv*H+.014+.125*(j+1)
            ray('west tier',(.19+(5.5-j)*12.98/6,8,h+.03),(.19+(5.5-j)*12.98/6,8,h-.03),'阶梯教室')
for x in (21.3,26.6,33.5):
    ray('P01 open',(x,14.5,1.35),(x,2.1,1.35))
# Check actual top surfaces by casting from above the former high slab.
for x in (14.43,16.53,18.23,20.11,22.65,24.12,26.73,29.77,32.81,35.12,36.21):
    for y,expected in [(13.57,-2.112),(14.82,-2.112),(15.19,-2.112),(15.46,-2.256),(15.78,-2.40),(16.28,-2.40),(29.22,-2.40),(29.47,-2.256),(29.88,-2.112),(30.022,-2.112)]:
        surface=first_surface((x,y,1.4),(0,0,-1),4.1)[0].z
        assert abs(surface-expected)<.009,(x,y,surface,expected)
    for h in (-2.04,-1.21,-.54,.27,1.03,1.94):
        ray('P01 clear edge',(x,14.25,h),(x,16.49,h))
for x in (13.49,21.17,26.73,32.81,34.11):
    walk('P01 arcade',[(x,9.08,-2.4),(x,11.65,-2.4),(x,11.69,-2.256),(x,11.98,-2.256),(x,12.02,-2.112),(x,15.31,-2.112),(x,15.35,-2.256),(x,15.64,-2.256),(x,15.68,-2.4),(x,17.2,-2.4)])
for j in range(13):
    y=11.22-(j+.5)*.27
    h=-2.112+(j+1)*2.126/13
    ray('low stair support',(17.6,y,h+.032),(17.6,y,h-.032),'西庭梯口')
    ray('low stair air',(17.6,y,h+.031),(17.6,y,h+2.1))
for x in (25.28,31.28):
    for h in (-2.06,-1.56,-.37,.98,3.17):ray('P01 pier',(x,14.22,h),(x,14.80,h),'')
print('P01 court, lower tread, arcade',-2.40,-2.256,-2.112,'110 elevation checks OK')
for x in (47,49.57,54,59.57):
    floor=first_surface((x,23.1,.2),(0,0,-1),2.2)[0].z
    print('BASIN',x,round(floor,3))
    assert abs(floor-{47:-1.80,49.57:-1.31,54:-.82,59.57:-.395}[x])<.005

ray('P23 stair door',(38.04,31.26,1.52),(38.04,34.56,1.52))
for x,y,sg in [(46,24.87,-1),(37,25.68,1)]:
    ray('guard setback',(x-.07*sg,y,H+1.165),(x+.22*sg,y,H+1.165))
    ray('guard return',(x+.22*sg,y,H+1.165),(x+.55*sg,y,H+1.165),'栏杆')
for x in (21.01,23.71,28.57,32.35):
    ray('tree court lower aisle clear',(x,30.86,-1.03),(x,30.86,-2.04))
for x in (1.8,5.5,9.3):
    for h in (-.79,1.84):ray('P14 inside windows',(x,32.49,h),(x,33.23,h),'门窗')
for h in (-1.2,1.93):
    ray('P14 square column',(2.43,29.025,h),(3.77,29.025,h),'结构')
    ray('P14 open bay',(-.5,30.2,h),(5.75,30.2,h))
for x in (46.4,63.1):
    shift=1 if x<50 else 2
    ray('cabinet front',(x+.24,45.36-shift,.42),(x+.24,44.61-shift,.42),'充电柜')
    for xx in (x,x+1.9 if x<50 else x-1.9,43.45 if x<50 else 66.05):
        front=first_surface((xx,45-(shift if abs(xx-x)<2 else 0),.052),(0,-1,0),1.5)[0].y
        back=first_surface((x+.24,44.23-shift,.85),(0,1,0),.36)[0].y
        print('PLANTER / CABINET rear',xx,round(front,4),round(back,4))
        expected=.34 if abs(xx-48.3)<.01 else -shift if abs(xx-x)>2 else 0
        assert .04 < back-front-expected < .10
for x in (46.37,49.97,52.67,56.83,60.43,63.13):
    ray('P18 entrance clear of posters',(x,35.88,1.06),(x,37.8,1.06))
for lv in range(0,6):
    yy=[]
    for xx in ((10.55,30.25,43.45,66.05,76.3,90.65) if lv else (.155,30.25,41.85,67.65,76.3,90.65)):
        yy.append(first_surface((xx,44.02,lv*H+.39 if lv else (1.3 if xx in (.155,41.85,67.65) else .39)),(0,-1,0),6)[0].y)
    print('NORTH',lv,[round(y,3) for y in yy])
    assert abs(yy[2]-yy[3])<.01 and all(abs(yy[i]-43.70)<.01 for i in (0,1,4,5))
for h in (.31,1.3,2.69):
    ray('P23 open edge',(36.84,30.34,h),(20.1,30.34,h))
# Verify the two physical door frames on each classroom have identical front and back planes.
planes=[]
west_checks=[]
west_links=[]
for lv in range(1,6):
    z=lv*H
    end=14.45 if lv<5 else 6.55
    for x in (1.35,end):
        raised=.75 if x==1.35 else 0
        near=first_surface((x,33.49,z+raised+2.216),(0,1,0),.65)
        far=first_surface((x,34.25,z+raised+2.216),(0,-1,0),.65)
        assert '门窗' in near[2] and '门窗' in far[2],(near,far)
        assert abs(near[0].y-33.7845)<.005 and abs(far[0].y-34.0045)<.005
        planes.append([lv+1,x,round((near[0].y+far[0].y)/2,4)])
        ray('P14 door head',(x,33.50,z+raised+2.21),(x,34.02,z+raised+2.21),'门窗')
    assert planes[-1][-1]==planes[-2][-1]==33.8945
    for y in (29.76,30.13,30.58,31.26):
        ray('P14 former platform void',(1.35,y,z+.23),(1.35,y,z-.45))
        ray('P14 no old return wall',(-.21,y,z+1.38),(3.93,y,z+1.38))
    for y in (31.89,32.58,33.17,33.69):
        ray('P14 new deck',(1.35,y,z+.791),(1.35,y,z+.64),'结构')
    ray('P14 both doors accessible',(1.35,32.84,z+1.39),(end,32.84,z+1.39))
    ray('P14 railing follows deck',(1.68,31.33,z+1.833),(1.68,31.83,z+1.833),'栏杆')
    ray('P14 new brick planter',(-.4,32.1,z+1.22),(.31,32.1,z+1.22),'立面')
    # Measure both clear spans from the mesh in both directions, not from constants.
    gaps=[]
    for yy in (14.5,30.5):
        bounds=[first_surface((3.047,yy,z+.6),(0,sg,0),4)[0].y for sg in (-1,1)]
        gaps.append([round(v,4) for v in bounds])
    print('WEST CLEAR SPANS',gaps)
    assert all(abs(a-b)<.002 for pair,expected in zip(gaps,[(13.5,15.5),(29.5,31.5)]) for a,b in zip(pair,expected)),gaps
    for xx,span,yy in [(5.8,14,14.5),(15.35,10,16.5)]:
        faces=[first_surface((xx,y,z+1.4),(0,d,0),2.3)[0].y for y,d in ((yy,1),(45-yy,-1))]
        if xx==15.35: faces_water=faces
        assert abs(faces[1]-faces[0]-span)<.002 and abs(sum(faces)-45)<.002,(xx,faces)

    assert abs(gaps[0][0]+gaps[1][1]-45)<.001 and abs(gaps[0][1]+gaps[1][0]-45)<.001
    for side,yy in [('P14',32.89),('P15',12.11)]:
        heights=[]
        for j,x in enumerate([4.88,4.48,4.20,3.92,3.64,3.18]):
            zz=first_surface((x,yy,z+1.2),(0,0,-1),1.3)[0].z
            heights.append(round(zz-z-.014,4))
            assert abs(zz-z-.014-.15*j)<.001,(side,lv,j,heights)
            ray(side+' outside headroom',(x,yy,zz+.012),(x,yy,zz+2.10))
        ydoor=33.7945 if side=='P14' else 11.2055
        for x in (1.06,1.35,1.66):
            for dh in (.04,.18,.4,1.11,2.05):
                ray(side+' clear doorway',(x,ydoor-.38,z+.764+dh),(x,ydoor+.38,z+.764+dh))
        for dy in (-1.52,-.26,.26,1.52):
            # Follow the exterior route across the actual doorway into the high aisle.
            y=(33.7945 if side=='P14' else 11.2055)+dy
            if (side=='P14' and dy>1.46) or (side=='P15' and dy< -1.46):continue
            thresh=first_surface((1.35,y,z+1.1),(0,0,-1),1.2)[0].z
            assert abs(thresh-z-.764)<.01,(lv,side,y,thresh)
            ray(side+' high aisle',(1.35,y,thresh+.023),(1.35,y,thresh+2.07))
        # Measure the faces of both curbs and the toe of the classroom wall, independent of the generator.
        ymid=30.58 if side=='P14' else 14.42
        edges=[first_surface((10.7,29.75 if side=="P14" else 15.25,z+.078),(sg,0,0),3)[0].x for sg in (-1,1)]
        traverse=round(edges[1]-edges[0],4)
        widths15=[]
        for x,h in [(2.72,.75),(5.6,0),(7.7,0)]:
            pts=[first_surface((x,yy,z+h+.076),(0,sg,0),2)[0].y for sg in (-1,1)]
            widths15.append(round(pts[1]-pts[0],4))
        print('WEST WALK',lv,side,edges,traverse,widths15)
        assert abs(traverse-4.10)<.002 and all(abs(d*2-traverse)<.002 for d in widths15)
        # Verify all riser faces, from the bottom of the flight to the upper landing.
        risers=[]
        for i in range(5):
            x=4.62-.28*i
            hit=first_surface((x+.16,yy,z+.15*i+.072),(-1,0,0),.29)[0]
            assert abs(hit.x-x)<.002,(side,i,hit)
            risers.append(round(hit.x,3))
        for y0 in (ymid-.91,ymid,ymid+.89):
            for x0 in (8.8,9.55,10.55,11.55,12.67):
                ray('west link floor',(x0,y0,z+.036),(x0,y0,z-.032),'结构')
                ray('west link clear',(x0,y0,z+.06),(x0,y0,z+2.2))
        for x0 in (.64,1.35,2.22,3.34,4.81,5.86,7.12,8.11):
            for y0 in (ymid-.72,ymid-.31,ymid+.31,ymid+.72):
                ray('west red outline open to sky',(x0,y0,z-1.8),(x0,y0,26.4))
        west_checks.append(dict(floor=lv+1,side=side,clear_spans=gaps,rise=heights,risers=risers,door_walk=widths15,cross_walk=traverse))
    # Check all of the crossway, including the centre between the amenities.
    for h in (.075,.42,1.07,1.71,2.13):
        for k in range(42):
            xx=8.694+4.092*k/41
            ray('west full width lengthwise',(xx,12.64,z+h),(xx,32.36,z+h))
        for k in range(81):
            yy=12.64+19.72*k/80
            ray('west full width side to side',(8.694,yy,z+h),(12.786,yy,z+h))
    for x0 in (8.73,9.62,10.74,11.92,12.74):
        for k in range(41):
            yy=12.64+19.72*k/40
            # The 5 mm floor border can be the topmost surface. Verify its
            # elevation first and independently intersect the supporting slab.
            floor_hit=first_surface((x0,yy,z+.065),(0,0,-1),.094)
            assert .0138 <= floor_hit[0].z-z <= .0192,(x0,yy,floor_hit)
            ray('west continuous deck',(x0,yy,z+.012),(x0,yy,z-.036),'结构')
    for sg in (-1,1):
        yc=22.5+sg*5.56
        for delta in (-.59,0,.59):
            walk('west double entry',[(9.25,yc+delta,z),(7.64,yc+delta,z)])
        walk('west return to stalls',[(7.64,yc,z),(7.64,22.5+sg*1.2,z),(5.63,22.5+sg*1.2,z),(5.63,22.5+sg*3.39,z)])
        ray('west privacy screen',(7.6,yc,z+1.35),(6.45,yc,z+1.35),'西侧卫生间')
        ray('west actual stalls',(5.45,22.5+sg*1.944,z+1.4),(4.5,22.5+sg*1.944,z+1.4),'西侧卫生间')
    ray('west separate rooms',(6.3,21.8,z+1.35),(6.3,23.2,z+1.35),'西侧卫生间')
    walk('inner water approach',[(10.74,22.5,z),(13.33,22.5,z)])
    water=first_surface((12.79,22.5,z+.695),(1,0,0),2)
    assert '饮水机' in water[2] and water[0].x>13.5,water
    west_links.append(dict(floor=lv+1,clear_x=[8.69,12.79],tested_y=[12.64,32.36],entry_y=[16.94,28.06],water_tray=round(water[0].x,3)))
    for y0 in (15.975,18.285,26.715,29.025):
        xx=first_surface((-1,y0,z+1.4),(1,0,0),4.5)[0].x
        assert abs(xx-2.88)<.002,xx
    for x0 in (.48,1.22,2.41):
        for yy in (18.7,20.4,22.4,24.33,26.08):
            ray('west core no old slab',(x0,yy,z-.93),(x0,yy,26.4))
    ray('west shaft starts at inset',(3.22,22.46,z+.14),(3.22,22.46,z-.14),'结构')
for yy in (33.28,33.91,35.41,37.54):
    for h in (-2.07,-1.17,-.66,.09,1.63,2.15,3.53):
        ray('P14 solid brick return',(-.14,yy,h),(.33,yy,h),'')
for y in (34.0275,37.8545):
    for h in (-2.816,-2.6,-1.8,-1.15,-.31,.51,2.36,5.34):
        ray('P14 pipe to west grade',(-.5,y,h),(-.157,y,h),'')
print('P14 ACTUAL FRAME CENTRES',planes)
ray('P23 door against rail' ,(36.89,32.67,1.37),(37.22,32.67,1.37),'门窗')
for j in range(1,5):
    ray('P29 gallery deck',(121.58,27.5,j*H+.66),(121.58,27.5,j*H-.3),'东圆厅')
    ray('P29 outside narrower deck',(122.45,27.5,j*H+.53),(122.45,27.5,j*H-.47))
for lv in range(5):
    # Check the exposed landing fascia and the neighbouring brick pier directly in world space.
    def north_face(x,h):
        hit,loc,_,_,obj,_=s.ray_cast(dg,(x,44.7,h),(0,-1,0),distance=2)
        assert hit,(x,h)
        return round(loc.y,3)
    face=north_face(101.53,lv*H+H/2-.29)
    wall=north_face(92.19,lv*H+.315)
    print('P29 landing fascia / facade',face,wall)
    assert abs(face-.17-wall)<.015
for x in (31.63,35.74,39.79):
    ray('206 exterior window',(x,41.89,H+1.65),(x,46.18,H+1.65),'门窗')
# Photograph-aligned negative-space checks at former full-height piers.
for lv in range(1,6):
    for height in (1.37,2.43):
        h=lv*H+height
        for y in (13.80,30.13,31.47):
            ray('P14 P15 turn above handrail',(3.02,y,h),(3.83,y,h))
        for x,y in ((13.28,30.274),(13.28,14.726),(19.28,14.726),(25.28,14.726),(31.28,14.726),(36.74,14.726)):
            ray('P01 P26 P27 clear above parapet',(x,y-.32,h),(x,y+.32,h))
for h in (-1.64,.98,2.85):
    for x in (13.43,17.18):
        ray('P01 clear below brick block',(x,19.05,h),(x,25.94,h))
        for y in (17.87,27.13):
            ray('P01 block corner retained',(x-.4,y,h),(x+.4,y,h),'')
for y in (1.1,):
    ray('south joint only one pier',(30.64,y,1.5),(31.4,y,1.5))
    ray('south joint retained',(29.88,y,1.5),(30.59,y,1.5),'')
# From the street, across the former blind corridor, and out by the vending column.
walk('P13 side entrance to arcade',[(-.29,9.32,-2.878),(.35,9.32,-2.878),(5.95,9.32,-2.4),(6.45,9.32,-2.4),(6.45,15.49,-2.4)])
walk('P15 open cycle area',[(.65,11.42,-2.4),(10.6,11.42,-2.4),(13,11.42,-2.4),(13.41,11.42,-2.4),(13.41,11.65,-2.4),(13.41,11.69,-2.256),(13.41,11.98,-2.256),(13.41,12.02,-2.112),(13.41,14.05,-2.112)])
for x in (1.12,2.01,5.33,6.82,8.44,9.47,10.63,11.11):
    for h in (-1.72,-.66,.65,1.54,2.59):
        ray('P13 P15 no dividing wall',(x,10.36,h),(x,12.48,h))
for x in (1.22,3.51,5.38,6.64,8.49,10.42,11.71,13.75,15.06,20.21,22.22,24.31,28.52,33.34):
    ray('clear undercroft over parking',(x,8.14,-.73),(x,8.14,2.98))
for x in (16.57,17.31,18.02):
    walk('P01 landing',[(x,14.92,-2.112),(x,11.235,-2.112)])
    for h in (-1.87,-.44,.11):ray('P01 no column in opening',(x,13.31,h),(x,11.24,h))
for x in (16.12,18.68):ray('P01 plaster surround',(x,13.2,-.71),(x,12.36,-.71),'西庭梯口')
for x in (13.28,19.28,36.74):
    for h in (-1.52,.95,2.56):
        ray('P01 unobstructed arcade corner',(x,14.39,h),(x,15.02,h))
for y in (15.28,20.87):
    ray('P06 one layer at masonry screen',(71.64,y,1.6),(72.086,y,1.6))
for x in (7.9,15.48,19.72,25,30.28,30.92,34.875,38.83):
    ray('P01 P15 no second row',(x,11.39,1.55),(x,12.06,1.55))
for x in (2.13,4.42,6.13,7.9,10.28,14.37,20.7,23.18,25,30.28,34.875):
    for h in (.32,1.54):
        ray('parking open at rear',(x,11.27,h),(x,1.8,h))
for h in (-.75,-.2,1.51):
    for a,b in ((.63,15.57),(19.55,36.7)):
        ray('parking clear between bays',(a,6.37,h),(b,6.37,h))
# V12. Record the actual mesh intersections, independent of the builder constants.
def elevation(x,y,eye=-1.98):
    return first_surface((x,y,eye),(0,0,-1),1.35)[0].z
datum=elevation(23,17.2)
assert abs(datum+2.400)<.0001
bay_samples=[]
for x in (1.1,6.7,10.93,12.6,13.6,15.4,19.57,21.5,25,31,35):
    for y in (4.56,8.23,11.58):
        z=elevation(x,y)
        assert abs(z-datum)<.0001,(x,y,z,datum)
        bay_samples.append((x,y,round(z,4)))
section=[]
for y,expected in ((9.15,-2.4),(11.64,-2.4),(11.87,-2.256),(12.25,-2.112),(15.21,-2.112),(15.46,-2.256),(16.7,-2.4)):
    h=elevation(24.56,y)
    assert abs(h-expected)<.001,(y,h)
    section.append([y,round(h,4)])
print('MEASURED PARKING',len(bay_samples),round(datum,4),section)
for lv in range(6):
    for dx in (79.32,80.23,81.84,83.74):
        ray('P05 no projecting gallery',(dx,8,lv*H+1.47),(dx,11.74,lv*H+1.47))
        ray('P05 no slab above gap',(dx,10.34,lv*H+.4),(dx,10.34,lv*H+H+.08))
for h in (.052,.51,1.62,3.18):
    for y in (31.17,31.46,31.77):
        ray('P11 behind stair door',(63.49,y,h),(64.232,y,h))
for h in (.23,.53,1.49):
    ray('P11 inside portal',(64.58,34.02,h),(67.53,34.02,h))
widths=[]
for lv in range(1,5):
    for x in (21.64,24.81,27.10,31.67,33.57):
        h=lv*H+.103
        outer=first_surface((x,31,h),(0,-1,0),1.22)[0].y
        inner=first_surface((x,31,h),(0,1,0),1.6)[0].y
        widths.append(round(inner-outer,4))
        assert abs(inner-outer-2.0555)<.03,(x,inner,outer)
    walk('P27 corridor',[(38.01,31.28,lv*H),(19.68,31.28,lv*H)])
print('P27 FINISHED WIDTH',min(widths),max(widths))
for y in (26.14,26.69,27.95,29.68):
    for i in range(5):
        x=46-.28*i-.052
        h=elevation(x,y,.24)
        assert abs(h-(.014-.16*(i+1)))<.001,(x,y,h)
        ray('P22 no level bridge',(x,y,-.01),(x,y,1.64))
ray('P22 closed side',(45.52,25.63,.186),(46.32,25.63,.186),'栏杆')
# V13. Physical geometry and clear paths at the corrected plan locations.
for xx,h in ((47.3,-1.8),(49.53,-1.31),(52.85,-.82),(59.86,-.395)):
    for y0 in (18.36,20.41,22.69,24.27):
        pt=first_surface((xx,y0,.45),(0,0,-1),2.6)[0]
        assert abs(pt.z-h)<.002, (xx,y0,pt.z,h)
        ray('P02 pool floor',(xx,y0,h+.016),(xx,y0,h-.016),'跌水分池')
for ya in (21.2,23.67,24.35,25.86):
    for h in (.23,1.5,3.01):
        ray('P05 open under screen',(81.06,ya,h),(83.32,ya,h))
for y0 in (30.155,30.72,31.23,31.9,32.34):
    for h in (-1.6,.58,1.83):
        ray('P23 daylight',(36.74,y0,h),(-1.25,y0,h))
for x0 in (22.24,26.48,28.32,32.41,35.7):
    for h in (-.95,.60,2.07):
        ray('P23 curtain wall',(x0,32.98,h),(x0,33.32,h),'西庭玻璃幕墙')
for xx in (3.65,7.8,11.95):
    for h in (-1.73,.51,2.61):
        ray('P15 column line',(xx,11.98,h),(xx,12.49,h),'西端块')
for x0,y0,w in ((3.181,29.025,.82),(3.65,12.445,.75),(7.8,12.445,.75),(11.95,12.445,.75)):
    for dx,dy in ((0,1),(1,0)):
        faces=[first_surface((x0+d*dx,y0+d*dy,.63),(-dx*d,-dy*d,0),1.01)[0] for d in (-1,1)]
        assert abs((faces[1]-faces[0]).length-w)<.012,(x0,y0,faces)
        for d in (-1,1):
            ray('P14 P15 square corners',(x0+(w/2-.045)*d,y0+w/2-.045,.55),(x0+(w/2-.045)*d,y0+w/2+.05,.55),'西端块')
for lv in range(1,5):
    for h in (.53,1.69,2.94):
        ray('P25 corner return',(41.57,13.44,lv*H+h),(42.01,13.44,lv*H+h),'教室入口')
    for k in range(83):
        y0=26.59+(30.31-26.59)*k/82
        ray('P25 trim continuous',(37.71,y0,lv*H+.026),(37.71,y0,lv*H+.0151),'地面嵌条')
cabinet={}
for n,x0,xx,dy in ((18,63.1,60.87,2.),(19,46.4,48.63,1.)):
    face=first_surface((x0+.16,45.3,.61),(0,-1,0),4)[0].y
    sign=first_surface((xx,45.3,-.325),(0,-1,0),4)[0].y
    assert abs(face-(44.937-dy))<.025,(n,face)
    assert abs(sign-(44.278-dy-(.34 if n==19 else 0)))<.01,(n,sign)
    cabinet[n]={'shift_in':dy,'door_y':round(face,3),'sign_y':round(sign,3)}
print('V13 cabinet faces',cabinet)
metrics={'west_crossings':west_links,'west_landing_checks':west_checks,'west_door_planes':planes,'cabinets':cabinet,'basin_west_to_east':[-1.8,-1.31,-.82,-.395],'parking':bay_samples,'court':round(datum,4),'section_x':24.56,'profile':section,'corridor':widths}
metrics['west_widths_m'] = {
    'opening': round(gaps[1][1]-gaps[0][0], 4),
    'toilet_facade': round(gaps[1][0]-gaps[0][1], 4),
    'side_gaps': [round(b-a,4) for a,b in gaps],
    'water_bay': round(faces_water[1]-faces_water[0],4),
}
print('TESTS' ,sum(checks.values())+3)
ray('entrance',(54.75,40,1.52),(54.75,30.46,1.52))
ray('305 entrance',(40.95,13.7,9.38),(40.95,11.18,9.38))
ray('oculus',(54.75,22.5,0),(54.75,22.5,34))
print(json.dumps(dict(checks=checks,failed=len(bad),issues=Counter((b[2] or b[0]) for b in bad),details=bad[:40],cameras=len([o for o in s.objects if o.type=='CAMERA']),meshes=len([o for o in s.objects if o.type=='MESH']),file=os.path.basename(bpy.data.filepath)),ensure_ascii=False,indent=2))

assert not bad, "see failed ray checks above"
metrics['ray_checks'] = sum(checks.values())
metrics['mesh_triangles'] = sum(len(obj.data.loop_triangles) for obj in s.objects if obj.type=='MESH')
print('WEST WIDTHS',metrics['west_widths_m'],'TRIANGLES',metrics['mesh_triangles'])
with open(os.path.join(os.path.dirname(bpy.data.filepath),'model-levels.json'),'w',encoding='utf8') as out:
    json.dump(metrics, out, indent=2)
