# SPDX-License-Identifier: GPL-3.0-only
"""Competition hall northwest glazed lobby. World axes in metres, door opens north.
Built independently of the stair, the sculpture and camera. No photographic textures.
"""
import bpy,bmesh
from math import sin,cos,radians,pi
from pathlib import Path
from mathutils import Vector as V
from arena import gym
from plaza28 import Part,finish
from foyer28 import coated
from entrance import raised_text

D=bpy.data
OWNER='主馆 · 竞赛 / 内墙、通透首层'
TAG='三馆 · C1 竞赛馆西北门 28'
CX,Y=110.400,-510.570
WEST=105.020
BASE=.757
SILL=.766

def clearance(ob):
    """Clip 15 curtain bays, shorten their transoms, set back four envelope columns."""
    if ob.data.users>1:ob.data=ob.data.copy()
    me=ob.data;M=ob.matrix_world;I=M.inverted();bm=bmesh.new();bm.from_mesh(me)
    # Inset gives the actual original R24 glazing axes. Work in each run's coordinates.
    orig=gym.inset(gym.MAIN,1.6)
    nw=V((*orig[-1],0));east=V((*orig[-2],0))-nw;south=V((*orig[0],0))-nw
    ne=round(east.length/1.51);ns=round(south.length/1.51)
    le=east.length*7/ne;ls=south.length*8/ns
    east.normalize();south.normalize()
    seen=set();drop=[];panes=0;trimmed=0;posts=[];jambs=0
    moves=[(108.65,-511.17,107.57,-513.115),(116.23,-511.06,115.84,-512.78),
           (105.44,-514.33,106.61,-515.19),(105.08,-522.03,106.10,-522.03)]
    for face in bm.faces:
        if face in seen:continue
        key=me.materials[face.material_index].name
        if not key.startswith('窗内24 / ') and not key.endswith(('碳灰窗框','浅色搪瓷','封檐板')):continue
        group=set();stack=[face]
        while stack:
            f=stack.pop()
            if f in group:continue
            group.add(f)
            for e in f.edges:stack.extend(n for n in e.link_faces if n not in group)
        seen.update(group)
        verts={v for f in group for v in f.verts}
        pts={v:M@v.co for v in verts}
        c=sum(pts.values(),V())/len(pts)
        if key.endswith(('浅色搪瓷','封檐板')):
            for x,y,a,b in moves:
                if (c.xy-V((x,y))).length<.028:
                    if key.endswith('浅色搪瓷'):posts.append([round(c.x,3),round(c.y,3),a,b])
                    for v,p in pts.items():v.co=I@(p+V((a-c.x,b-c.y,0)))
                    break
            continue
        for axis,lim in ((east,le),(south,ls)):
            out=V((-axis.y,axis.x,0)) if axis==east else V((axis.y,-axis.x,0))
            if abs((c-nw).dot(out))>.16:continue
            vals=[(p-nw).dot(axis) for p in pts.values()]
            if min(vals)<-.18 or min(vals)>=lim-.01:continue
            if max(vals)>lim+.18:
                if min(vals)>.18:continue
                for v,p in pts.items():
                    if (p-nw).dot(axis)<.18:v.co=I@(p+axis*lim)
                trimmed+=1
            elif (c-nw).dot(axis)<lim-.01:
                drop.extend(verts)
                if key.startswith('窗内24'):panes+=1
                else:jambs+=1
            break
    assert panes==15 and trimmed==6 and len(posts)==4,(panes,jambs,trimmed,posts)
    bmesh.ops.delete(bm,geom=list(set(drop)),context='VERTS')
    bm.to_mesh(me);bm.free();me.update()
    return dict(glazing_removed=panes,transoms_trimmed=trimmed,jambs_removed=jambs,column_moves=posts)

def luminant(m,color,strength):
    b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Emission Color'].default_value=(*color,1.)
    b.inputs['Emission Strength'].default_value=strength
    m.cycles.emission_sampling='NONE'
    return m

def letters(c,paint):
    paths=['/System/Library/Fonts/STHeiti Medium.ttc','/System/Library/Fonts/STHeiti Light.ttc',
           '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','C:/Windows/Fonts/msyhbd.ttc']
    path=next((p for p in paths if Path(p).is_file()),None)
    if not path:raise RuntimeError('C1 needs Heiti, Noto CJK or Microsoft YaHei Bold to bake the door lettering')
    # Keep only the extruded paths. Type never becomes a linked file on the saved scene.
    font=D.fonts.load(path,check_existing=False)
    m=Part('C1 · 竞赛馆西北门 · 立体字');m.col=c
    specs=[('C1',CX+.664,4.176,.295,.522),
           ('竞赛馆西北门',CX-.251,4.268,.191,1.195),
           ('COMPETITION HALL',CX-.251,4.102,.065,1.173),
           ('NORTHWEST GATE',CX-.251,4.016,.065,1.138)]
    try:
        for label,x,z,h,w in specs:
            before=len(m.f)
            raised_text(m,label,(x,Y+.149,z),pi,h,paint,font,.0115,w)
            assert len(m.f)>before,(label,before)
    finally:
        D.fonts.remove(font,do_unlink=True)
    o=m.build(c);o['原文']='C1 竞赛馆西北门';o['英文']='COMPETITION HALL / NORTHWEST GATE'
    return o

def apply():
    if TAG in D.collections:return {'exists':True}
    ob=D.objects[OWNER];report=clearance(ob)
    c=D.collections.new(TAG);ob.users_collection[0].children.link(c)
    def mat(key,col,r=.42,s=.13):return finish('C1 · '+key,col,r,s)
    bronze=mat('拉丝铝板','656861',.322,.55)
    trim=mat('灰黑明框','242d33',.38,.39);silver=mat('不锈钢','d7d4c9',.258,.76)
    edge=mat('压盖','40474d',.337,.56);dark=mat('胶边','191d23',.563,.03)
    chalk=mat('发光字','fff5dc',.28,.18)
    luminant(chalk,(1.,.867,.647),.63)
    light=luminant(mat('筒灯乳罩','fff2dc',.214,.02),(1.,.82,.626),6.4)
    wood=mat('木门','854635',.61,.02);panel=mat('亚麻暖灰','c0b5a6',.65,.03)
    rock=mat('门槛石','888d8a',.69,.035)
    wall=luminant(mat('门内墙','d4cdc0',.77,.02),(1.,.827,.609),.14)
    top=mat('条格吊顶','c0c2b9',.53,.27);fog=mat('磨砂防撞带','b7c8be',.49,.03)
    def pane(label,new):
        a=coated(D.materials['窗内24 / '+label],label)
        a.name='C1 · '+new
        return a
    clear=pane('清片','门扇安全玻璃');blue=pane('中空','镀膜玻璃');smoke=pane('隔热','窗间层')
    next(n for n in smoke.node_tree.nodes if n.type=='BSDF_TRANSPARENT').inputs[0].default_value=(.385,.539,.58,1.)
    frame=Part('C1 · 角厅门套与明框');glass=Part('C1 · 通透双面幕墙与上悬窗')
    hall=Part('C1 · 内廊接待和天花');hardware=Part('C1 · 门扇拉杆和合页')
    sign=Part('C1 · 导向牌与逐条金属底板')
    # The gallery is north of the main hall. Increasing u follows the observer's
    # right across the north facade, then turns left in plan along the west side.
    hinges=0
    def run(A,B,bays,opened,north=False):
        nonlocal hinges
        l,P=gym.frame(A,B)
        def box(u,v,a,b,z,Z,key,part=frame):
            def ring(h):return [P(u,b,h),P(v,b,h),P(v,a,h),P(u,a,h)]
            part.solid(ring(z),ring(Z),key)
        def pane_face(u,v,z,Z,key):
            glass.face([P(u,0,z),P(v,0,z),P(v,0,Z),P(u,0,Z)],key)
        def vent(u,v,z,Z,deg):
            nonlocal hinges
            hinges+=1
            a=radians(deg)
            def Q(x,h,d):return P(x,.016+(Z-h)*sin(a)+d*cos(a),Z-(Z-h)*cos(a)+d*sin(a))
            def bar(u,v,z,Z):
                def ring(h):return [Q(u,h,.025),Q(v,h,.025),Q(v,h,-.015),Q(u,h,-.015)]
                glass.solid(ring(z),ring(Z),trim)
            L=u+.039;R=v-.039
            bar(L,R,z+.021,z+.063);bar(L,R,Z-.054,Z-.013)
            for x in (L,R-.038):
                bar(x,x+.038,z+.063,Z-.054)
                glass.rod(P(x+.019,.011,z+.24),Q(x+.019,z+.09,-.012),.009,.009,silver)
            glass.face([Q(L+.036,z+.056,0),Q(R-.036,z+.056,0),
                        Q(R-.036,Z-.049,0),Q(L+.036,Z-.049,0)],clear)
        # continuous transoms and pressure caps
        for h,w in ((.800,.082),(3.069,.092),(3.764,.067),(4.613,.069),(6.042,.065),(6.591,.072)):
            box(0,l,-.101,.044,h-w/2,h+w/2,trim)
            box(0,l,.042,.051,h-.014,h+.014,edge)
        for u in bays:
            if north and 4.03<u<8.16:z0=3.11
            else:z0=.763
            box(u-.032,u+.032,-.108,.049,z0,6.636,trim)
            box(u-.016,u+.016,.048,.057,z0,6.63,edge)
        for j,(u,v) in enumerate(zip(bays,bays[1:])):
            isdoor=north and 4.00<(u+v)/2<8.20
            if not isdoor:
                pane_face(u,v,.795,3.064,clear if j in (1,2,5) else blue)
                box(u+.033,v-.033,.001,.004,1.404,1.448,trim)
            if j in opened:vent(u,v,3.075,3.759,opened[j])
            else:pane_face(u,v,3.064,3.771,blue)
            pane_face(u,v,3.77,4.611,smoke)
            pane_face(u,v,4.610,6.036,blue if j%4 else clear)
            if j in (1,2,7,8) and len(bays)>8:vent(u,v,6.045,6.586,10 if j==7 else 15)
            else:pane_face(u,v,6.035,6.604,smoke)
        if not north:
            box(0,l,-.055,.012,.085,.764,rock)
    # North east end X116.52. Door jambs start at u=4.02 and end at u=8.22.
    north=[0,1.005,2.01,3.015,4.02,5.07,6.12,7.17,8.22,9.31,10.405,11.50]
    run((116.52,Y),(WEST,Y),north,{1:10,9:13,10:11},True)
    run((WEST,Y),(WEST,-524.04),[13.47*j/13 for j in range(14)],{1:13,2:12,5:11,9:12})
    run((116.996,-511.86),(116.52,Y),[0,1.375],{})
    run((WEST,-524.04),(105.795,-524.04),[0,.775],{})
    # Six glazed leaves. A pair of solid handle mounting discs per leaf.
    frame.box(108.237,112.563,Y-.193,Y+.111,2.982,3.121,trim)
    for x in (108.30,112.50):
        frame.box(x-.059,x+.059,Y-.173,Y+.089,.764,3.075,trim)
    for j in range(6):
        a=108.33+.69*j;b=a+.69
        for x in (a+.017,b-.017):frame.box(x-.014,x+.014,Y-.054,Y+.031,SILL,2.989,trim)
        for z,Z in ((SILL,.826),(2.93,2.987)):frame.box(a+.03,b-.03,Y-.055,Y+.029,z,Z,trim)
        glass.face([(b-.028,Y-.012,.82),(a+.028,Y-.012,.82),(a+.028,Y-.012,2.96),(b-.028,Y-.012,2.96)],clear)
        x=b-.087 if j%2==0 else a+.087
        for y in (Y+.106,Y-.129):
            hardware.rod((x,y,1.34),(x,y,2.317),.016,.016,silver)
        for z in (1.422,2.232):
            hardware.rod((x,Y-.135,z),(x,Y+.113,z),.013,.013,silver)
            hardware.rod((x,Y-.043,z),(x,Y+.014,z),.028,.028,edge)
        frame.box(a+.046,b-.046,Y-.010,Y-.007,1.490,1.512,fog)
        hinge=a+.029 if j%2==0 else b-.029
        for z in (.93,2.68):hardware.rod((hinge,Y+.043,z),(hinge,Y+.043,z+.119),.014,.014,edge)
    hardware.box(108.30,112.50,Y-.225,Y+.112,.752,SILL,silver)
    for k in range(4):hardware.box(108.35,112.45,Y+.016+.024*k,Y+.024+.024*k,SILL,.767,edge)
    # Vertical brushed-metal channels behind the dimensional C1 sign.
    sign.box(109.33,111.47,Y+.056,Y+.101,3.771,4.611,trim)
    for j in range(42):
        a=109.352+.04995*j
        sign.box(a,a+.047,Y+.096,Y+.134,3.786,4.592,bronze if j%7 else edge)
    sign.box(109.316,111.484,Y+.094,Y+.142,3.757,3.795,silver)
    sign.box(109.316,111.484,Y+.094,Y+.142,4.589,4.621,silver)
    m=letters(c,chalk)
    # Rear lining, actual light diffuser faces and ceiling slots viewed through glass.
    hall.box(105.035,116.45,-514.42,-512.791,.055,.756,rock)
    hall.box(105.025,105.80,-524.04,-514.41,.041,.755,rock)
    hall.box(105.06,116.54,-514.366,-514.24,.73,3.264,wall)
    for i in range(9):
        x=105.252+i*1.202
        hall.box(x,x+.012,-514.240,-514.201,.776,3.20,bronze)
    for x in (109.386,113.937):
        hall.box(x-.53,x+.53,-514.240,-514.06,.752,3.17,bronze)
        hall.box(x-.461,x+.461,-514.059,-514.035,.767,3.054,wood)
        hall.box(x-.346,x-.313,-514.036,-513.954,1.50,2.05,silver)
    hall.box(105.03,116.46,-512.026,Y-.027,3.124,3.244,panel)
    for j in range(14):
        x=105.52+j*.804
        for z,Z,r,key in [(3.109,3.126,.065,edge),(3.102,3.111,.048,light)]:
            hall.rod((x,-511.272,z),(x,-511.272,Z),r,r,key)
    # Continue the lining up to the roof soffit. The original generic dark core
    # sat four metres behind this run, leaving the back and ceiling of the
    # upper corridor unfinished. All positions are fixture geometry in the hall.
    hall.box(105.06,116.54,-514.365,-514.232,3.262,6.667,panel)
    hall.box(106.527,116.56,-514.209,-514.185,3.298,3.466,bronze)
    hall.box(105.09,116.49,-514.25,-510.681,6.405,6.614,top)
    hall.box(105.09,116.49,-514.248,-511.618,3.175,3.282,panel)
    hall.box(105.130,116.50,-511.670,-511.610,3.266,3.397,edge)
    for j in range(9):
        x=105.32+j*1.269
        hall.box(x,x+.013,-514.235,-514.212,3.304,6.405,bronze)
        if j in (1,4,7):
            hall.box(x+.16,x+.815,-514.239,-514.160,3.56,6.094,wall)
            hall.box(x+.22,x+.755,-514.161,-514.119,4.22,5.886,bronze)
    for j in range(7):
        x=105.76+j*1.648
        hall.box(x-.416,x+.416,-512.271,-512.130,6.374,6.413,edge)
        hall.box(x-.395,x+.395,-512.255,-512.147,6.372,6.377,light)
    # Closer baffle spacing at the soffit outer edge.
    hall.box(104.45,116.60,-511.07,-509.58,6.650,6.847,top)
    hall.box(104.05,105.12,-524.156,-511.067,6.653,6.852,top)
    for j in range(183):
        x=104.50+.066*j
        hall.box(x,x+.023,-511.03,-509.627,6.604,6.657,top)
    for j in range(196):
        y=-524.061+.066*j
        hall.box(104.08,105.083,y,y+.024,6.608,6.657,top)
    for j in range(8):
        x=105.02+j*1.523
        hall.rod((x,-509.948,6.594),(x,-509.948,6.648),.064,.064,dark)
        hall.rod((x,-509.948,6.591),(x,-509.948,6.596),.039,.039,light)
    obs=[m]+[p.build(c,bev) for p,bev in ((hall,0),(hardware,.0014),(frame,.0013),(glass,0),(sign,.0018))]
    for o in obs:
        o.parent=ob;o.matrix_parent_inverse=ob.matrix_world.inverted()
        o['来源']='C1 西北门照片 024，门洞和层高按照片比例并结合既有站位推定'
    report.update(objects={o.name:len(o.data.polygons) for o in obs},north_corner=[WEST,Y,BASE],
                  threshold=[CX,Y,SILL],threshold_width=4.2,title=[CX,Y+.149,4.18],doors=6,awning_windows=hinges)
    return report
