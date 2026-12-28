# SPDX-License-Identifier: GPL-3.0-only
"""Harbour blue – clean Blue Whale, metres; Z up, forward +Y."""
from pathlib import Path
import sys, math, bpy, bmesh
from math import sin,cos,pi,copysign,tau,sqrt
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
D=Path(__file__).resolve().parent
OUT=D.parent
sys.path.insert(0,str(D))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
def link(obj, parent=None):
    scene.collection.objects.link(obj)
    if parent:
        obj.parent=parent
        obj.matrix_parent_inverse=parent.matrix_world.inverted()
    return obj
def empty(name,loc,parent=None):
    ob=link(bpy.data.objects.new(name,None),parent)
    ob.empty_display_size=.023
    ob.location=loc
    bpy.context.view_layer.update()
    return ob
frame=empty('Frame',(0,0,0))
steer=empty('Steering',(0,.40865,.414),frame)
rear=empty('RearWheel',(0,-.52934,.19),frame)
front=empty('FrontWheel',(0,.51072,.19),steer)
steer['axis']=[0,-.32192,.94677]
def color(s):
    return tuple(((int(s[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))+(1.,)
def mat(name,s,r=.4,m=0,coat=0):
    a=bpy.data.materials.new(name);a.use_nodes=True
    p=a.node_tree.nodes.get('Principled BSDF')
    a.diffuse_color=p.inputs['Base Color'].default_value=color(s)
    p.inputs['Roughness'].default_value=r
    p.inputs['Metallic'].default_value=m
    p.inputs['Coat Weight'].default_value=coat
    p.inputs['Coat Roughness'].default_value=.17
    return a
aqua=mat('Lagoon blue • enamel','0094C9',.265,.1,.36)
tide=mat('Deep blue • sill','057FBD',.29,.11,.37)
ink=mat('Marine • textured ABS','142339',.39,.065,.06)
leather=mat('Indigo • seat','253853',.49,.04,.08)
piping=mat('Saddle welt','16283D',.46)
thread=mat('Seam','6988A3',.55)
grip=mat('Soft grip','111C29',.51)
black=mat('Black chrome','152333',.235,.64)
iron=mat('Powder coat','202E3C',.33,.35)
chrome=mat('Stainless','B8C9D5',.225,.835)
ring=mat('Bell blue','269FE5',.28,.1,.21)
lamp=mat('Headlight','E6F8FF',.15,.23,.48)
tail=mat('TailLight','BA1738',.18,.12,.51)
lens=mat('Lens surround','750D24',.19,.15,.48)
lcd=mat('Display glass','061425',.18,.18,.55)
def mesh(n,vs,fs,m,p=frame,smooth=True,closed=True):
    data=bpy.data.meshes.new(n)
    data.from_pydata(vs,[],fs);data.update()
    if closed:
        b=bmesh.new();b.from_mesh(data)
        bmesh.ops.recalc_face_normals(b,faces=list(b.faces));b.to_mesh(data);b.free()
    ob=link(bpy.data.objects.new(n,data),p)
    data.materials.append(m)
    for f in data.polygons: f.use_smooth=smooth
    return ob
def bev(ob,r,steps=4):
    if r:
        q=ob.modifiers.new('Soft edges','BEVEL');q.width=r;q.segments=steps;q.harden_normals=True
        q=ob.modifiers.new('Panels','WEIGHTED_NORMAL');q.keep_sharp=True
    return ob
def box(n,c,d,m,r=0,p=frame,ax=0):
    vs=[(x*d[0]*.5,y*d[1]*.5,z*d[2]*.5) for z in (-1,1) for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    ob=mesh(n,vs,[(0,1,2,3),(7,6,5,4)]+[(j,(j+1)%4,(j+1)%4+4,j+4) for j in range(4)],m,p,r>0)
    ob.location=c;ob.rotation_euler.x=ax
    # Smooth rounded mouldings, retaining flat panel normals on the large faces.
    return bev(ob,r,18 if r>=.018 else 12 if r>=.008 else 6)
def tube(n,pts,r,m,p=frame,flex=True,res=3):
    cu=bpy.data.curves.new(n,'CURVE');cu.dimensions='3D';cu.bevel_depth=r;cu.bevel_resolution=res;cu.use_fill_caps=True
    cu.resolution_u=6
    spl=cu.splines.new('BEZIER' if flex else 'POLY')
    if flex:
        spl.bezier_points.add(len(pts)-1)
        for a,b in zip(spl.bezier_points,pts):
            a.co=b;a.handle_left_type=a.handle_right_type='AUTO'
    else:
        spl.points.add(len(pts)-1)
        for a,b in zip(spl.points,pts):a.co=(*b,1.)
    cu.materials.append(m)
    return link(bpy.data.objects.new(n,cu),p)
def skin(n,rings,m,p=frame):
    k=len(rings[0]);v=sum(rings,[])
    f=[(j+i,j+(i+1)%k,j+(i+1)%k+k,j+i+k) for j in range(0,len(v)-k,k) for i in range(k)]
    f.extend([tuple(range(k)),tuple(range(len(v)-k,len(v)))])
    ob=mesh(n,v,f,m,p)
    for face in ob.data.polygons:
        if len(face.vertices)>5:face.use_smooth=False
    return ob
def rod(n,a,b,r,m,p=frame,k=32,edge=0):
    A,B=Vector(a),Vector(b)
    q=(B-A).to_track_quat('Z','Y')
    return bev(skin(n,[[c+q@Vector((r*cos(t*tau/k),r*sin(t*tau/k),0)) for t in range(k)] for c in (A,B)],m,p),edge,3)
def sp(x,e):return copysign(abs(x)**e,x)
def oval(t,e):return sp(cos(t),e),sp(sin(t),e)
def loft(n,rows,m,e=.48,p=frame,tilt=0,narrow=0,k=144):
    def point(t,z,y,w,h):
        a,b=oval(t,e)
        return (w*a*(1-b*narrow),y+h*b,z+h*b*tilt)
    return skin(n,[[point(i*tau/k,*row) for i in range(k)] for row in rows],m,p)
def stud(n,c,normal,m=chrome,p=frame,r=.005):
    v=Vector(normal).normalized();u=Vector(c)
    rod(n,u-v*.001,u+v*.0019,r,m,p,24,.0007)
    rod(n+'.Hex',u+v*.0018,u+v*.00203,r*.49,grip,p,6)
def printmat(img):
    m=bpy.data.materials.get('Ink.'+img)
    if m:return m
    m=mat('Ink.'+img,'FFFFFF',.48,.03,.035)
    m.node_tree.nodes.get('Principled BSDF').inputs['Specular IOR Level'].default_value=.12
    nd=m.node_tree.nodes;tx=nd.new('ShaderNodeTexImage');tx.image=bpy.data.images.load(str(D/(img+'.png')));tx.image.pack()
    nds=nd.get('Principled BSDF')
    for a,b in [('Color','Base Color'),('Alpha','Alpha')]:m.node_tree.links.new(tx.outputs[a],nds.inputs[b])
    return m
def project(img,target,origin,right,up,cols=28,rows=16,override=None,parent=None,bias=.00085):
    O,U,V=map(Vector,(origin,right,up));N=U.cross(V).normalized()
    bvh=BVHTree.FromPolygons([v.co for v in target.data.vertices],[tuple(f.vertices) for f in target.data.polygons]) if target else None
    vs=[];fs=[];uvs=[];outside=set()
    for j in range(rows+1):
        for i in range(cols+1):
            u=i/cols;v=j/rows;pt=O+U*(u-.5)+V*(v-.5)
            if bvh:
                co,no,*_=bvh.ray_cast(pt+N*.22,-N,.5)
                if co is None:outside.add(len(vs))
                else:pt=co+N*bias
            vs.append(pt);uvs.append((u,v))
            if i<cols and j<rows:
                a=j*(cols+1)+i;fs.append((a,a+1,a+2+cols,a+1+cols))
    if outside:
        fs=[f for f in fs if not outside.intersection(f)]
        assert len(fs)>=cols*rows*.88,(img,len(fs))
    obj=mesh(img,vs,fs,override or printmat(img),target.parent if target else parent or steer,True,False)
    uv=obj.data.uv_layers.new(name='Print')
    for loop in obj.data.loops:uv.data[loop.index].uv=uvs[loop.vertex_index]
    return obj

# Side battery case and the swept return into the floor.
pod=loft('Whale fairing',[
 (.147,-.105,.098,.067),(.151,-.102,.121,.087),(.160,-.105,.136,.106),
 (.176,-.109,.143,.139),(.197,-.127,.147,.168),(.226,-.147,.149,.192),(.253,-.159,.15,.206),
 (.266,-.166,.15,.208),(.277,-.184,.149,.205),(.309,-.225,.149,.198),
 (.345,-.260,.15,.191),(.383,-.293,.153,.191),(.414,-.295,.155,.197),
 (.462,-.292,.156,.2),(.568,-.287,.156,.2),(.603,-.286,.155,.197),
 (.621,-.286,.154,.195),(.634,-.286,.149,.191),(.641,-.286,.142,.185),(.646,-.286,.132,.18)],aqua,.371,tilt=-.045)
# Clearance arches cut into the inboard side of the moulding.
for v in pod.data.vertices:
    x,y,z=v.co
    if z<.418 and y<-.24:
        v.co.y=max(y,-.52934+sqrt(max(0,.226**2-(z-.19)**2)))
pod.data.update()
loft('Inner leg moulding',[(.246,-.035,.122,.077),(.264,-.045,.143,.09),(.276,-.048,.143,.086),(.30,-.07,.14,.075),(.338,-.087,.133,.062),(.395,-.102,.13,.058),(.489,-.117,.135,.066),(.596,-.128,.135,.075),(.635,-.158,.128,.092),(.643,-.17,.119,.096)],ink,.514)
for a in (-1,1):
    project('WhaleLogo',pod,(a*.145,-.247,.565),(0,a*.233,-a*.009),(0,.002,.056))
    project('WhaleBreach',pod,(a*.148,-.246,.409),(0,a*.275,-a*.087),(0,.056,.151),60,42)

loft('Seat pan',[(.632,-.287,.139,.187),(.643,-.287,.149,.191),(.658,-.29,.152,.194),(.677,-.29,.144,.189)],piping,.535,tilt=-.089,narrow=.075)
seat=loft('Saddle',[(.646,-.288,.143,.19),(.653,-.289,.152,.201),(.667,-.292,.161,.209),(.694,-.295,.164,.214),(.723,-.295,.162,.211),(.743,-.295,.156,.204),(.755,-.294,.148,.189),(.764,-.291,.132,.174),(.771,-.29,.110,.144),(.775,-.29,.082,.114),(.777,-.29,.057,.078),(.7774,-.29,.024,.035)],leather,.666,tilt=-.086,narrow=.128)
# Anchor both welt and stitches to the same tapered, tilted surface as the saddle.
def contour(z, lift):
    f=(z-.723)/.020
    w,h=.162-.006*f+lift,.211-.007*f+lift
    pts=[]
    for j in range(289):
        a,b=oval(j*tau/288,.666)
        pts.append(Vector((w*a*(1-b*.128),-.295+h*b,z-.086*h*b)))
    return pts
tube('Saddle piping',contour(.734,.00012),.00094,piping,frame,False,2)
tube('Seat skirt', [Vector((.1613*a*(1-b*.128),-.2922+.2094*b,.669-.018*b))
     for a,b in [oval(j*tau/144,.666) for j in range(145)]],.0019,piping,frame,False,2)
def topstitch(pts):
    # Arc length keeps the pitch uniform even at the tight square corners.
    arc=[0.]
    for u,v in zip(pts,pts[1:]):arc.append(arc[-1]+(v-u).length)
    count=round(arc[-1]/.0055)
    def at(d):
        from bisect import bisect_right
        j=bisect_right(arc,d)-1
        return pts[j].lerp(pts[j+1],(d-arc[j])/(arc[j+1]-arc[j]))
    for k in range(count):
        a,b=[at((k+t)*arc[-1]/count) for t in (.12,.88)]
        normal=(b-a).cross(Vector((0,0,1))).normalized()
        tube('Saddle stitch',[a-normal*.00032,(a+b)/2+normal*.00013,b-normal*.00032],
             .00026,thread,frame,False,1)
topstitch(contour(.738,.00014))
for a in (-1,1):
    tube('Grab return',[(a*.126,-.359,.628),(a*.166,-.366,.637),(a*.175,-.404,.644),(a*.165,-.461,.657),(a*.115,-.508,.673)],.012,black)
    rod('Grab post',(a*.123,-.491,.614),(a*.127,-.493,.685),.014,iron,edge=.003)
    stud('Rear rack mount',(a*.126,-.505,.658),(0,-1,0),r=.007)
tube('Pillion loop',[(-.131,-.486,.652),(-.134,-.516,.756),(-.105,-.545,.839),(-.055,-.552,.861),(0,-.552,.865),(.055,-.552,.861),(.105,-.545,.839),(.134,-.516,.756),(.131,-.486,.652)],.0126,black)
box('Tail surround',(0,-.492,.573),(.238,.04,.068),ink,.019)
box('Tail jewel',(0,-.514,.578),(.19,.023,.045),lens,.011)
for dz in (-.008,.008):
    box('Tail strip',(0,-.527,.578+dz),(.162,.008,.009),tail,.0039)
    # Narrow vertical prisms in the twin diffuser strips.
    for j in range(-25,26):
        x=j*.003
        rod('Tail optic',(x,-.53095,.575+dz),(x,-.53095,.581+dz),.00042,tail,k=6)
for a in (-1,1):stud('Tail anchor',(a*.105,-.512,.574),(0,-1,0),r=.004)
# Sections follow the changing deck normal, in millimetres in the real assembly.
profile=[(-.072,.248,0,.145,.079),(.025,.254,0,.15,.084),(.103,.254,0,.158,.082),(.179,.254,0,.156,.081),(.218,.257,.138,.152,.081),(.247,.267,.49,.15,.081),(.267,.289,.973,.149,.083),(.277,.323,1.415,.147,.086),(.279,.371,1.589,.146,.093),(.275,.426,1.674,.145,.104),(.267,.49,1.709,.146,.116),(.255,.564,1.817,.151,.13),(.232,.629,2.016,.164,.142),(.193,.686,2.226,.171,.167),(.145,.747,2.3,.17,.182),(.129,.775,2.18,.162,.217),(.124,.793,2.0,.159,.251),(.123,.807,1.89,.155,.265),(.127,.821,1.784,.151,.27),(.135,.837,1.67,.144,.258),(.152,.852,1.59,.128,.226),(.181,.858,1.57,.105,.169)]
def deck(n,mat,z0,z1,wide):
    rings=[]
    for y,z,t,w,d in profile:
        # Blend to a mostly vertical head tube with a rounded front cap.
        v=[]
        for i in range(144):
            a,b=oval(i*tau/144,.30)
            offset=(z0+(z1-z0)*(1+b)*.5)*d
            outer=y+offset*sin(t);height=z-offset*cos(t)
            if height < .48:
                outer=min(outer,.297+max(0,height-.323)*.434)
            if z>=.49:
                far=.381-max(0,z-.565)*.061
                if z>.82:far-=.042*((z-.82)/.038)**2
                outer=y+offset/d*(far-y)
                height=z-offset*cos(t)*max(0,1-(z-.49)*4.12)
            v.append((a*(w+wide),outer,height))
        rings.append(v)
    return skin(n,rings,mat)
deck('Lower hull',aqua,.069,1,0)
deck('Floor gasket',tide,.051,.145,.0007)
floor=deck('Treadboard',ink,-.034,.08,-.002)
# The rear white tread is a single shorter strip.
for y,h in ((.072,.151),(.167,.228)):
    project('DeckMark',floor,(0,y,.259),(0,-.048,0),(h,0,0),10,32)
for a in (-1,1):
    for y in (.037,.205):stud('Deck bolt',(a*.127,y,.257),(0,0,1),black,r=.0058)
project('Tag',floor,(0,.26,.477),(.043,0,0),(0,-.012,.079))


# Basket-mounted projector and under-side bracket, cool-white perimeter and main lens.
box('Lamp bridge',(0,.479,.555),(.111,.206,.034),iron,.014)
box('Headlamp cowl',(0,.638,.545),(.188,.156,.096),ink,.039)
box('Headlamp bezel',(0,.701,.546),(.17,.054,.082),black,.026)
box('Headlamp rim',(0,.721,.546),(.153,.026,.063),chrome,.012)
box('Headlamp gasket',(0,.733,.546),(.143,.017,.055),iron,.008)
box('Projector',(0,.741,.546),(.131,.01,.044),lamp,.0049)
for x in [-.042,0,.042]:
    rod('Reflector cup',(x,.745,.546),(x,.749,.546),.01855,chrome,k=64,edge=.0012)
    rod('Projector seal',(x,.748,.546),(x,.7495,.546),.01695,ink,k=64,edge=.0004)
    skin('Convex optic',[[(x+r*cos(t*tau/64),y,.546+r*sin(t*tau/64)) for t in range(64)]
         for r,y in [(.016,.749),(.0159,.750),(.014,.751),(.010,.752),(.006,.7527),(.002,.753)]],lamp)
    for r,y in [(.014,.751),(.010,.752),(.006,.7527)]:
        tube('Fresnel step',[(x+r*cos(t*tau/64),y,.546+r*sin(t*tau/64)) for t in range(65)],
             .00024,lamp,frame,False,1)
    for i in (-1,1):rod('Sidelight',(x+i*.019,.744,.529),(x+i*.019,.744,.563),.0013,chrome,k=8)
for a in (-1,1):
    stud('Lamp anchor',(a*.093,.637,.546),(a,0,0),r=.006)

# Handlebar nacelle, tilted speed window.
rod('Headstock seal',(0,.269,.829),(0,.259,.86),.071,ink,frame,48,.004)
rod('Steerer sleeve',(0,.283,.77),(0,.237,.91),.054,ink,steer,40,.005)
rod('Steerer collar',(0,.252,.876),(0,.245,.898),.066,black,steer,40,.003)
rod('Headstock',(0,.247,.895),(0,.214,.992),.049,aqua,steer,40,.005)
def bar(n,base,m):
    return skin(n,[[(x,.225+.024*(1-abs(x/.21)) + dy*oval(i*tau/48,.709)[0],
                    base+mid+dz*oval(i*tau/48,.709)[1]+.012*oval(i*tau/48,.709)[0])
        for i in range(48)] for x,dy,dz,mid in [(-x,y,z,u) for x,y,z,u in reversed(shape[1:])]+shape],m,steer)
shape=[(0,.121,.072,-.006),(.04,.119,.0715,-.005),(.075,.111,.066,-.002),(.108,.093,.056,.002),(.153,.076,.05,.005),(.174,.063,.046,.006),(.187,.053,.04,.006),(.194,.045,.034,.006),(.197,.036,.029,.006)]
cover=bar('Handlebar fairing',1.012,aqua)
project('WhaleLogo',cover,(0,.333,1.044),(-.159,0,0),(0,-.023,.040),54,24,bias=.0011)
for s in [-1,1]:
    project('BellTab' if s<0 else 'TurnTab',cover,(s*.153,.17,1.033),(.042,0,0),(0,.006,.012),18,8,bias=.0011)

# Recessed single-piece lens follows the handlebar skin; instrument height 1.9 mm.
c=Vector((0,.185,1.059))
q=Vector((0,.823,.568)).normalized()
project('Console',cover,c,(.085,0,0),q*.126,40,60,bias=.0013)
screen=project('DashFace',cover,c+q*.020,(.061,0,0),q*.035,32,18,lcd,bias=.00195)
for side in (-1,1):
    project('NameTab',bpy.data.objects['Lower hull'],(side*.147,.344,.563),(0,side*.027,0),(0,-.028,.082),12,24)
for a in (-1,1):
    def axis(x):return (a*x,.224-(x-.198)*.16,1.018-(x-.198)*.043)
    def griprod(n,x,y,r,m,parent=steer,k=44,edge=.001):
        rod(n,axis(x),axis(y),r,m,parent,k,edge)
    griprod('Bar core',.17,.319,.012,iron)
    griprod('Clutch',.193,.211,.031,black)
    griprod('Handle sleeve',.212,.314,.0197,grip)
    griprod('Grip shoulder',.225,.232,.023,grip)
    for i in range(22):
        x=.235+i*.00343
        griprod('Grip tread',x,x+.00127,.02039,iron,k=28,edge=0)
    griprod('End stop',.309,.318,.0223,grip)
    griprod('Bar end cap',.317,.324,.0195,chrome,edge=.003)
    griprod('Bar end bolt',.323,.325,.0064,iron,k=6,edge=.0005)
    if a<0:
        bell=empty('Bell',axis(.217),steer)
        griprod('Bell flange',.207,.212,.0324,ring,bell)
        griprod('Bell barrel',.209,.226,.027,ring,bell)
        for j in range(24):
            t=j*tau/24
            v=Vector((.16*a*cos(t)+.043*a*sin(t),cos(t),sin(t)))*.027
            rod('Bell knurl',Vector(axis(.211))+v,Vector(axis(.225))+v,.00175,ring,bell,k=8)
    else:
        griprod('Throttle',.209,.224,.0258,iron)
        griprod('Throttle rim',.21,.212,.026,chrome)
    box('Lever saddle',(a*.168,.277,1.012),(.039,.063,.038),iron,.01,steer)
    lever=empty('LeverL' if a<0 else 'LeverR',(a*.172,.297,1.012),steer)
    tube('Brake pull',[(a*.17,.291,1.012),(a*.19,.311,1.009),(a*.23,.299,1.005),(a*.265,.287,1.000),(a*.299,.276,.997),(a*.306,.28,1.001)],.0076,black,lever)
    rod('Lever ball',(a*.306,.28,.996),(a*.306,.28,1.006),.0104,black,lever,24,.0048)
    stud('Pin',(a*.17,.296,1.031),(0,0,1),chrome,steer,.006)
    stud('Mould screw',(a*.162,.219,1.065),(0,0,1),black,steer,.0055)
    sleeve=Vector((a*.15,.292,.999))
    direction=(Vector((a*.139,.315,.934))-sleeve).normalized()
    for start,end,radius,finish in [(-.007,.003,.006,iron),(.003,.012,.005,chrome),(.012,.023,.0045,grip)]:
        rod('Cable ferrule',sleeve+direction*start,sleeve+direction*end,radius,finish,steer,24,.00045)
    for j in range(4):
        pos=sleeve+direction*(.013+j*.0027)
        rod('Strain relief',pos,pos+direction*.0014,.0052,grip,steer,20,.00035)
    tube('Brake hose',[(a*.15,.292,.999),(a*.139,.315,.934),(a*.096,.31,.881),(a*.048,.254,.862),(a*.037,.246,.87)],.0034,grip,steer)
    tube('Bar joint',[(a*.193,.197,1.008),(a*.188,.186,1.025),(a*.167,.190,1.052),(a*.162,.216,1.065),(a*.159,.248,1.066)],.00067,tide,steer)
# Keep source editing hierarchy, convert curves only in the export copy.
if 'partial' not in sys.argv:
    import running,basket
    running.build(frame,steer,rear,front)
    helmet,chin=basket.build(frame)
    chin.scale=(.06,.06,.06)  # Strap folds up inside the stowed shell.
    up=Vector((0,-.40,.9165)).normalized()
    n=Vector((-1,0,0)).cross(up)
    project('Plate',None,Vector((0,.463,.792))+n*.00383,(-.125,0,0),up*.0564,1,1,parent=frame)
    a=1.935
    project('QR',None,(0,-.52934+.2203*cos(a),.19+.2203*sin(a)),(.032,0,0),(0,.032*sin(a),-.032*cos(a)),1,1,parent=frame)
def marker(n,pos,par):
    o=empty(n,pos,par);o.empty_display_type='SPHERE';o.empty_display_size=.009
marker('PalmL',(-.268,.213,1.015),steer);marker('PalmR',(.268,.213,1.015),steer)
marker('Sit',(0,-.28,.776),frame);marker('Beam',(0,.755,.545),frame)
for i in (-1,1): marker('SoleL' if i<0 else 'SoleR',(i*.078,.115,.258),frame)
bpy.context.view_layer.update()
if 'partial' not in sys.argv:
    bpy.ops.object.select_all(action='DESELECT')
    for ar in bpy.context.screen.areas if bpy.context.screen else []:
        if ar.type=='VIEW_3D':
            for spc in ar.spaces:
                if spc.type=='VIEW_3D':
                    spc.clip_start=.006;spc.region_3d.view_distance=2.4;spc.region_3d.view_location=(0,0,.53)
                    spc.shading.color_type='MATERIAL'
    bpy.context.preferences.filepaths.save_version=0
    # Decals are packed. Use relative fallback paths on other machines.
    for img in bpy.data.images:
        if img.packed_file:
            img.filepath_raw='//制作/'+Path(img.filepath).name
            for item in img.packed_files:item.filepath=img.filepath
    for font in list(bpy.data.fonts):
        if not font.users and font.filepath!='<builtin>':bpy.data.fonts.remove(font)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'蓝鲸号.blend'),compress=True)
    bpy.ops.object.select_all(action='DESELECT')
    for ob in list(scene.objects):
        if ob.type in {'CURVE','FONT','MESH'}:ob.select_set(True)
    bpy.context.view_layer.objects.active=bpy.context.selected_objects[0]
    bpy.ops.object.convert(target='MESH')
    # Batch static components per joint, preserving live interaction nodes.
    exclusions={'DashFace','Console','Plate','QR'}
    for pivot in [o for o in scene.objects if o.type=='EMPTY']:
        children=[c for c in pivot.children if c.type=='MESH' and c.name not in exclusions]
        if len(children)<2:continue
        bpy.ops.object.select_all(action='DESELECT')
        for ob in children:ob.select_set(True)
        bpy.context.view_layer.objects.active=max(children,key=lambda o:len(o.data.vertices))
        bpy.ops.object.join()
        bpy.context.object.name=pivot.name+'Assembly'
    for ob in scene.objects:
        if ob.type=='MESH':
            uv=ob.data.uv_layers
            if 'Print' in uv:
                for layer in list(uv):
                    if layer.name!='Print':uv.remove(layer)
                uv['Print'].active_render=True
    bpy.ops.export_scene.gltf(filepath=str(OUT/'blue-whale.glb'),export_format='GLB',export_animations=False,export_extras=True,export_yup=True)
if not 'skip' in sys.argv:
    exec((D/'studio.py').read_text('utf-8'))
