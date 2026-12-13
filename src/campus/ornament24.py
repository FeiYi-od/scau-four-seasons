# SPDX-License-Identifier: GPL-3.0-only
"""Gatehouse close details, applied after Wushan_N. Local archkit units are metres.
Provenance in history.md. The 399728 overview supports a rolled tiled roof,
not survey dimensions of its relief or hardware. These remain interpretations.
"""
from pathlib import Path
from random import Random
from math import sin,cos,pi,tau
import sys,bpy,bmesh
sys.path.insert(0,str(Path(__file__).resolve().parent))
import archkit as k
from aging import Nodes
import glass24
D=bpy.data
TAG='老园门 · 檐口与五金'
STEM='1935 标本园传达室｜'
def tone(name,colors,rough,metal=0,scale=7,glazed=False):
    a,c,d=map(k.rgb,colors.split())
    mat=D.materials.new(TAG+' / '+name)
    mat.use_nodes=True;mat.diffuse_color=c;mat.metallic=metal;mat.roughness=rough
    t=mat.node_tree;n=Nodes(t);b=t.nodes.get('Principled BSDF')
    p=n.add('TexCoord',-1950,200).outputs['Object']
    broad=n.noise(-1670,403,p,scale,3.45,'釉色变化' if glazed else '材质底色')
    fine=n.noise(-1670,-25,p,112,3.54,'釉面细孔' if glazed else '细粒')
    dry=n.noise(-1650,-460,p,31,4.23,'磨损及氧化')
    var=n.math(-1370,420,'MULTIPLY_ADD',broad,.69,n.math(-1360,150,'MULTIPLY',dry,.31))
    mask=n.remap(-1150,426,var,.33,.609,0,1)
    base=n.tint(-867,441,a,c,mask,'底釉深浅' if glazed else '氧化色','MIX')
    flake=n.remap(-859,118,dry,.591,.72,0,.82,'磨损露底')
    albedo=n.tint(-575,426,base,d,flake,'旧化','MIX')
    n.link(albedo,b.inputs['Base Color']);b.inputs['Metallic'].default_value=metal
    r=n.remap(-515,17,var,.36,.68,rough-.133,min(.95,rough+.31))
    n.link(r,b.inputs['Roughness'])
    if glazed:
        n.link(n.remap(-755,-222,var,.39,.637,.29,.018),b.inputs['Coat Weight'])
        n.link(r,b.inputs['Coat Roughness'])
    ripple=n.add('Bump',-501,-459);ripple.inputs['Distance'].default_value=.00078
    ripple.inputs['Strength'].default_value=.38;n.link(fine,ripple.inputs['Height'])
    bump=n.add('Bump',-250,-135);bump.inputs['Strength'].default_value=.44
    bump.inputs['Distance'].default_value=.00129 if glazed else .00079
    n.link(ripple.outputs[0],bump.inputs['Normal']);n.link(dry,bump.inputs['Height'])
    n.link(bump.outputs[0],b.inputs['Normal'])
    return mat
def remove(me,selector):
    bm=bmesh.new();bm.from_mesh(me)
    faces=[f for f in bm.faces if selector(f)]
    assert faces
    bmesh.ops.delete(bm,geom=faces,context='FACES')
    bm.to_mesh(me);bm.free();me.update()
    return len(faces)
def publish(b,owner,mat):
    total=0
    for (name,bev),(verts,faces,ids,smooth,mats) in b.groups.items():
        if not verts:continue
        me=D.meshes.new(TAG+' / '+name);me.from_pydata(verts,[],faces)
        for key in mats:me.materials.append(mat[key])
        me.polygons.foreach_set('material_index',ids);me.polygons.foreach_set('use_smooth',smooth)
        me.update()
        ob=D.objects.new(me.name,me);owner.users_collection[0].objects.link(ob);ob.parent=owner
        ob['细节依据']='校方 399728 照片和既有卷棚与木格定位，浮雕、五金、风化及帘布为外观推定。'
        if bev:
            m=ob.modifiers.new('压边','BEVEL');m.width=bev;m.segments=2;m.limit_method='ANGLE'
            m.angle_limit=.68;m.harden_normals=True
        total+=len(faces)
    return total
def fittings(b,rand):
    def fastener(x,y,z,s,r):
        # Recessed slotted heads, backed by a dark circular seat.
        b.rod((x,y-s*.001,z),(x,y+s*.0018,z),r*1.22,'oxide',14)
        b.rod((x,y+s*.0015,z),(x,y+s*.0038,z),r,'brass',12,r*.84)
        a=rand.uniform(.16,pi-.14)
        dx=.81*r*cos(a);dz=.81*r*sin(a)
        b.rod((x-dx,y+s*.0039,z-dz),(x+dx,y+s*.0039,z+dz),.00117,'slot',5)
    def hinge(x,s,z,u,front):
        # x is the axis of the knuckle. Existing door jamb returns at x=.236.
        b.g('合页及长拉手底板',.00075)
        a=[(.005,-.062),(.025,-.062),(.033,-.056),(.057,-.056),
           (.065,-.048),(.065,.048),(.057,.056),(.033,.056),(.025,.062),(.005,.062)]
        plate=[(x+u*i,z+u*j) for i,j in a]
        b.panel(plate,s*(front+.002),.006*u,'hinge')
        b.box(x-.010*u,s*(front+.001),z,.019*u,.006*u,.121*u,'oxide')
        b.g('五段转轴与开槽螺钉')
        y=s*(front+.009*u)
        b.rod((x,y,z-.076*u),(x,y,z+.076*u),.007*u,'slot',12)
        for i in range(5):
            lo=z+(i*.028-.07)*u
            b.rod((x,y,lo+.001*u),(x,y,lo+.026*u),.012*u,'hinge' if i%2 else 'brass',14)
            b.rod((x,y,lo+.024*u),(x,y,lo+.026*u),.0124*u,'polish',14)
        for sign in (-1,1):
            b.rod((x,y,z+sign*.069*u),(x,y,z+sign*.076*u),.0131*u,'brass',12,.010*u)
            b.rod((x,y,z+sign*.076*u),(x,y,z+sign*.081*u),.010*u,'hinge',6,.006*u)
        for dx,dz in ((.045,.035),(.026,0),(.045,-.035)):
            fastener(x+dx*u,s*(front+.002+.003*u),z+dz*u,s,u*.0085)
    b.g('合页及长拉手底板',.00075)
    b.box(.251,-1.398,1.132,.034,.054,2.083,'timber')
    for z in (.348,1.127,1.922):hinge(.265,-1,z,1.,1.4224)
    for a,s in ((-.78,-1),(0,1)):
        for z in (1.156,1.879):hinge(a-.444,s,z,.679,1.4694)
        b.g('合页及长拉手底板',.00075)
        b.box(a,1.481*s,1.431,.107,.008,.039,'hinge')
        b.g('窗扣与把手')
        for sign in (-1,1):fastener(a+sign*.041,1.485*s,1.431,s,.0052)
        b.rod((a-.019,1.481*s,1.431),(a-.019,s*1.504,1.431),.013,'brass',12)
        b.rod((a-.019,1.501*s,1.431),(a+.032,s*1.508,1.454),.0082,'brass',10,.006)
    # Deep cast handle stands clear of the stile. Position follows existing hand grip.
    x=1.126
    b.g('合页及长拉手底板',.00075)
    b.panel([(x+u,1.012+z) for u,z in [(-.03,-.149),(-.018,-.163),(.018,-.163),(.03,-.149),
              (.03,.149),(.018,.163),(-.018,.163),(-.03,.149)]],-1.425,.009,'hinge')
    b.g('窗扣与把手')
    for z in (.879,1.145):fastener(x,-1.4295,z,-1,.0079)
    for z in (.918,1.106):
        b.rod((x,-1.429,z),(x,-1.439,z),.024,'brass',18,.019)
        b.rod((x,-1.439,z),(x,-1.458,z),.017,'polish',14,.011)
    b.stroke([(x,-1.455,.918),(x,-1.476,.919),(x,-1.486,.928),(x,-1.491,.959),
              (x,-1.492,1.061),(x,-1.486,1.096),(x,-1.476,1.105),(x,-1.455,1.106)],.0133,'polish',14)
    for z in (.939,1.085):b.rod((x,-1.488,z-.004),(x,-1.488,z+.004),.015,'brass',14)
    b.rod((x,-1.422,.781),(x,-1.439,.781),.026,'hinge',18,.023)
    b.rod((x,-1.438,.781),(x,-1.443,.781),.013,'polish',14)
    b.box(x,-1.443,.78,.0026,.002,.017,'slot')
def tiles(b,r):
    b.g('卷棚两侧 · 瓦当与压印')
    chips=0
    for s in (-1,1):
        for i in range(-11,12):
            x=i*.178;z=2.783+r.uniform(-.0034,.0034)
            base=r.uniform(1.990,1.997)
            key=r.choice(('green','green','jade','jade','olive'))
            peel=r.random()<.31
            phase=r.uniform(-.28,.28)
            skew=r.uniform(-.073,.073);lean=r.uniform(-.067,.064)
            rad=r.uniform(.97,1.024);marks=r.uniform(.4,1.)
            def pt(a,R,y):
                u=cos(a)*R*rad;v=sin(a)*R
                return (x+u,s*(base+y+u*skew+v*lean),z+v)
            # Concave mould dish, rolled lip and darkened return. Axis ±Y.
            N=40;edge=r.randrange(N);foot=r.uniform(.004,.009) if peel else 0
            def ring(w,d,f):
                out=[]
                for j in range(N):
                    a=-s*tau*j/N
                    cut=foot*max(0.,1.-min((j-edge)%N,(edge-j)%N)/2.45)
                    out.append(pt(a,w+f*(.00097*sin(5*a+i)-cut),d-f*cut*.443))
                return out
            rings=[ring(.056,-.024,0),ring(.058,-.004,.55),ring(.055,.003,1.),
                   ring(.050,.005,1.),ring(.045,.001,.69),ring(.043,-.003,.06)]
            b.skin(rings,key,True,True)
            b.skin([rings[-1],ring(.036,-.0048,0),ring(.009,-.005,0)],'pool',True,True)
            if peel:
                chips+=1
                for j in (edge-1,edge):
                    a=j%N;c=(j+1)%N
                    # Exposed body of a nick along the lip. Slightly inset glaze cut.
                    for l in (1,2):
                        t=[rings[l][a],rings[l][c],rings[l+1][c],rings[l+1][a]]
                        start=len(b.verts);b.verts.extend((u,v+s*.00064,w) for u,v,w in t)
                        b.face(tuple(range(start,start+4)),'clay')
            petals=6
            for q in range(petals):
                angle=phase+tau*q/petals+r.uniform(-.051,.051)
                w=r.uniform(.284,.406);length=r.uniform(.033,.043)
                depth=.003+marks*r.uniform(.004,.011)
                if peel and q==edge%6:depth=.0011;length*=.77
                rows=[]
                for f,k0 in ((.0,.28),(.18,.73),(.53,1.),(.82,.73),(1.,.08)):
                    row=[]
                    for u in (-1,-.52,0,.52,1):
                        theta=angle+s*u*w*k0
                        dz=-.007+depth*k0*(1-u*u)**.71
                        row.append(pt(theta,.007+f*(length-.007),dz+.002))
                    rows.append(row)
                b.skin(rows,key if marks>.6 else 'jade',True,False,False,False)
            b.rod((x,s*(base-.009),z),(x,s*(base+.001),z),.011,key,14,.009)
            b.rod((x,s*(base+.001),z),(x,s*(base+.005),z),.009,'olive' if i%6 else key,14,.004)
    return chips
def panes(b):
    # Original recess is 24 mm between glazing and the sash's backing.
    b.g('窗内旧纱与阴影')
    for center,sign,y,w,z,h,panels in [(-.78,-1,1.414,.924,1.033,1.096,4),
           (0,1,1.414,.924,1.033,1.096,4),(.516,-1,1.399,.326,1.009,1.037,1),
           (.924,-1,1.399,.326,1.009,1.037,1)]:
        # A separate, gently imperfect old pane per light.
        b.box(center,sign*(y-.018),z+h/2,w,.002,h,'shadow')
        for j in range(panels):
            x=center+(j-(panels-1)*.5)*.219 if panels>1 else center
            width=.217 if panels>1 else .322
            for q in range(3 if panels>1 else 4):
                step=h/(3 if panels>1 else 4)
                y0=y+.002*sin(j*7+q*3+x)
                b.skin([[(x+u*width,y0*sign+v*.0027*cos(5*j-q),z+step*(q+v)) for u in (-.5,.5)]
                        for v in (0,1)],'clear' if (j+q)%4 else 'cloud',False,False,False,sign>0)
        n=35 if panels>1 else 15
        frac=.63 if panels>1 else (.23 if center<.7 else .09)
        def curtain(u,t):
            return (center-w*.495+w*frac*u,sign*(y-.009+.0048*sin(u*n*1.13+.34*t)),z+.026+(h-.028)*t)
        b.skin([[curtain(j/n,t) for j in range(n+1)] for t in (0,.51,1)],'linen',True,False,False,sign>0)
def apply():
    frame=D.objects[STEM+'花岗石门框与木格']
    if TAG in frame:return frame[TAG]
    roof=D.objects[STEM+'卷棚与釉瓦']
    join=D.objects['园门近景｜玻璃压条与搭扣']
    caps=D.objects['园门近景｜筒瓦压口与莲瓣瓦当']
    assert all(o.data.users==1 for o in (join,frame,roof,caps))
    m={}
    for key,label,colors,rough in [('green','松绿釉','1d362d 446e50 827750',.26),('jade','深翠釉','112d29 326752 7c8052',.31),
       ('olive','旧釉','253a2b 597549 958356',.41),('pool','凹边积釉','111f1a 2b4b3c 696c40',.49),
       ('clay','陶胎','5a4236 ae7854 c09974',.69)]:
        m[key]=tone(label,colors,rough,.02,8,key!='clay')
    for key,label,colors,rough,metal in [('oxide','铜锈','30281f 544735 466254',.55,.39),
         ('hinge','合页旧铜','443525 896236 446251',.43,.56),('brass','黄铜','755229 b28a52 645441',.37,.67),
         ('polish','握持区','886438 d4af65 91855b',.265,.76),('slot','缝隙','12100f 231c16 5f4636',.61,0),
         ('timber','红木','452820 863e29 96744c',.65,0),('shadow','窗内','121d1f 27302e 41413d',.89,0),
         ('linen','杭纱','716e5e a79c80 b3ad86',.8,0)]:
        m[key]=tone(label,colors,rough,metal,14)
    m['clear']=glass24.glass('旧园窗',(.77,.85,.86),.044,.061)
    m['cloud']=glass24.glass('旧园窗磨损',(.65,.739,.719),.049,.111)
    # Keep the old frames, tiled roof profile, eave laps and pendant triangles.
    remove(frame.data,lambda f:f.material_index in (2,3))
    remove(join.data,lambda f:f.material_index==1)
    remove(caps.data,lambda f:abs(f.calc_center_median().y)>1.973)
    # The prior central buttons extend through the new mould's recessed well.
    buttons=remove(roof.data,lambda f:f.material_index==1 and abs(f.calc_center_median().y)>1.970)
    assert buttons==46*14
    for key,i in (('pool',2),('olive',3),('green',4),('jade',5)):caps.data.materials[i]=m[key]
    for key,i in (('green',1),('jade',2),('jade',3),('olive',4)):roof.data.materials[i]=m[key]
    b=k.Build(TAG);r=Random(97038)
    fittings(b,r);panes(b)
    chips=tiles(b,r)
    faces=publish(b,frame,m)
    frame[TAG]='门合页 3、窗合页 4、木门拉手 1、开槽螺钉 27、六瓣瓦当 46、瓦口露胎 %d、新面 %d'%(chips,faces)
    print(TAG,frame[TAG],flush=True)
    return frame[TAG]
