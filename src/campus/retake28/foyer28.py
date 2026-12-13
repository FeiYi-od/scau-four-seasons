# SPDX-License-Identifier: GPL-3.0-only
"""Only the swimming hall, after glass24. All coordinates in metres, design axes per gym.py."""
import bpy, math
from mathutils import Vector as V
from arena.gym import POOL, inset, frame, loop
from plaza28 import Part, finish

D = bpy.data
GROUP = '泳馆 · 28 透光门厅与上悬扇'
OWNER = '西馆 · 游泳 / 内墙、通透首层'
HALL = '窗内24 / 西馆 · 游泳 · 内廊'
# Nominal zero-angle coated contributions, roughness, transmitted colour, linear.
COATING = {
    '中空': (.186, .031, (.72, .85, .881, 1.)),
    '清片': (.137, .026, (.895, .954, .928, 1.)),
    '隔热': (.221, .043, (.625, .76, .805, 1.)),
}

def coated(origin, label):
    m=origin.copy();m.name='泳馆 28 · 低铁镀膜 / '+label
    k,r,t=COATING[label]
    nodes=m.node_tree.nodes
    def node(typ):return next(x for x in nodes if x.type==typ)
    # Single optical thin sheet, not two coincident transparent layers.
    spec=node('BSDF_PRINCIPLED')
    spec.inputs['Roughness'].default_value=r
    spec.inputs['Base Color'].default_value=(.818,.928,.954,1.)
    node('BSDF_TRANSPARENT').inputs[0].default_value=t
    fr=node('FRESNEL');fr.inputs[0].default_value=1.515
    a=node('MAP_RANGE');a.inputs[3].default_value=k
    a.label='外片镀层与内片回反'
    bp=node('BUMP');bp.inputs['Strength'].default_value=.37
    bp.inputs['Distance'].default_value=.0031
    return m

def apply():
    if GROUP in D.collections:return {'exists':True}
    ob=D.objects[OWNER];inner=D.objects[HALL]
    if ob.data.users>1:ob.data=ob.data.copy()
    if inner.data.users>1:inner.data=inner.data.copy()
    m=ob.data;old=inner.data
    c=D.collections.new(GROUP);ob.users_collection[0].children.link(c)
    slots={i:s.name.split(' / ')[1] for i,s in enumerate(m.materials)
           if s.name.startswith('窗内24 / ') and s.name.split(' / ')[1] in COATING}
    assert len(slots)==3
    for i,label in slots.items():m.materials[i]=coated(m.materials[i],label)
    # Brushed handle material replaces the original finish on the pulls only.
    metal=finish('泳馆 · 拉丝钢','c9c7bb',.305,.78)
    rail=finish('泳馆 · 外压盖','4c555a',.33,.59)
    trim=finish('泳馆 · 门套','263138',.425,.48)
    rubber=finish('泳馆 · 胶条','1c2022',.64,.04)
    plate=finish('泳馆 · 高窗铝边','657174',.34,.66)
    diffuser=finish('泳馆 · 内廊筒灯','fff2d9',.35,.02)
    b=next(n for n in diffuser.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Emission Color'].default_value=(1.,.853,.69,1.)
    b.inputs['Emission Strength'].default_value=2.6
    diffuser.cycles.emission_sampling='NONE'
    details=Part('泳馆 · 外压盖与门扇五金')
    openpanes=Part('泳馆 · 上悬开启扇')
    lights=Part('泳馆 · 门内吊顶筒灯')
    derived=[(f,ob.matrix_world@f.center) for f in m.polygons if f.material_index in slots]
    pos={v.index:inner.matrix_world@v.co for v in old.vertices}
    pullids=set(i for p in old.polygons if old.materials[p.material_index].name=='窗内24 / 铝'
                for i in p.vertices if .0001>min(abs(pos[i].z-.87),abs(pos[i].z-1.6)))
    assert len(pullids)==192
    metalid=len(old.materials);old.materials.append(metal)
    chosen=set();details_per_edge={}
    oak=inset(POOL,1.60)
    for eid,(a,b) in enumerate(loop(oak)):
        if eid not in (0,2):continue
        length,P=frame(a,b);n=round(length/1.51);w=length/n
        details_per_edge[eid]={'doors':0,'sashes':0}
        # The design helper's positive depth points outwards.
        def box(u,v,a,b,z,Z,key,part=details):
            def ring(h):return [P(u,b,h),P(v,b,h),P(v,a,h),P(u,a,h)]
            part.solid(ring(z),ring(Z),key)
        def shaft(u,a,b,z,r,key):
            details.rod(P(u,a,z),P(u,b,z),r,r,key)
        opened={1:13,2:10,8:14,12:9,13:12,22:9,33:13,40:10,46:14} if eid==0 else {1:12,2:11,7:14,13:8,15:9,19:10,26:12,33:9}
        zo,zt=(2.213,2.815) if eid==0 else (5.463,6.175)
        for j in range(n):
            u=j*w;v=u+w
            # Drained transom, narrow aluminium cap atop the existing structural frame.
            box(u+.035,v-.035,.009,.093,zo-.035,zo+.029,trim)
            box(u+.035,v-.035,.091,.103,zo-.021,zo+.014,rail)
            box(u-.024,u+.024,.132,.145,.208,2.78,rail)
            box(u+.041,v-.041,.097,.133,.19,.215,plate)
            if j in opened:
                pt=V(P((u+v)/2,.02,3))
                face,center=min(derived,key=lambda it:(it[1].xy-pt.xy).length)
                assert (center.xy-pt.xy).length < .011
                topids=face.vertices[2:4]
                top=[(ob.matrix_world@m.vertices[i].co).z for i in topids]
                assert min(top)>zt+.05
                mat=m.materials[face.material_index]
                # Retain the existing lower glass. Open a real slot in its top.
                for ix in topids:
                    vert=m.vertices[ix]
                    co=ob.matrix_world@vert.co;co.z=zo
                    vert.co=ob.matrix_world.inverted()@co
                openpanes.face([P(u,.02,zt),P(v,.02,zt),P(v,.02,top[0]),P(u,.02,top[1])],mat)
                alpha=math.radians(opened[j])
                def swing(x,h,d):
                    return P(x,.064+(zt-h)*math.sin(alpha)+d*math.cos(alpha),zt-(zt-h)*math.cos(alpha)+d*math.sin(alpha))
                def rim(x,X,h,H):
                    def ring(z):return [swing(x,z,.032),swing(X,z,.032),swing(X,z,-.018),swing(x,z,-.018)]
                    openpanes.solid(ring(h),ring(H),trim)
                L,R=u+.054,v-.054
                rim(L,R,zo+.026,zo+.071);rim(L,R,zt-.044,zt)
                for x in (L,R-.042):
                    rim(x,x+.042,zo+.071,zt-.044)
                    openpanes.rod(P(x+.02,.057,zo+.195),swing(x+.02,zo+.092,-.01),.010,.010,metal)
                openpanes.face([swing(L+.038,zo+.061,0),swing(R-.038,zo+.061,0),
                                swing(R-.038,zt-.041,0),swing(L+.038,zt-.041,0)],mat)
                details_per_edge[eid]['sashes']+=1
            if j not in (4,5,18,19,28,29):continue
            raised=(eid==2 and j in (4,5))
            # Keep the outside pair over the modelled landing.
            dz=.65 if raised else 0.
            z1,z2=.198+dz,2.79 if raised else 2.21
            for x in (u+.04,v-.092):
                box(x,x+.052,.023,.096,z1,z2,trim)
                box(x+.016,x+.036,.095,.103,z1,z2,rail)
                box(x+.046,x+.058,.017,.028,z1,z2,rubber)
            box(u+.092,v-.092,.022,.102,z1,z1+.095,rail)
            box(u+.092,v-.092,.022,.111,z2-.071,z2,trim)
            hinge=u+.073 if j%2==0 else v-.073
            for z in (z1+.24,z2-.21):
                details.rod(P(hinge,.115,z),P(hinge,.115,z+.105),.014,.014,metal)
            target=u+.181 if j%2 else v-.181
            source=u+.88*w
            ids=[i for i in pullids if (pos[i].xy-V(P(source,.108,1)).xy).length<.035]
            assert len(ids)==8
            delta=V(P(target,.132,dz))-V(P(source,.108,0))
            for i in ids:old.vertices[i].co=inner.matrix_world.inverted()@(pos[i]+delta)
            chosen.update(ids)
            for z in (.932+dz,1.536+dz):
                shaft(target,.018,.045,z,.029,metal)
                shaft(target,.043,.121,z,.015,metal)
            if j%2==0:
                # Small visible lamps recessed in the existing inside ceiling.
                for x in (u+.71,v+.70):
                    for z,Z,r,key in ((2.854,2.875,.096,trim),(2.85,2.855,.078,diffuser)):
                        lights.rod(P(x,-.915,z),P(x,-.915,Z),r,r,key)
            details_per_edge[eid]['doors']+=1
    assert len(chosen)==96
    for p in old.polygons:
        if all(i in chosen for i in p.vertices):p.material_index=metalid
    m.update();old.update()
    counts={}
    for part,bevel in ((details,.0016),(openpanes,0),(lights,0)):
        obj=part.build(c,bevel);counts[obj.name]=len(obj.data.polygons)
        obj.parent=ob;obj.matrix_parent_inverse=ob.matrix_world.inverted()
        obj['依据']='同组场馆照片和原泳馆模型，按可见构造推断。'
    return {'faces':counts,'pool_glazing':len(derived),'rows':details_per_edge,'handle_vertices':len(chosen),
            'coating':COATING,'floor_or_camera_edited':False}
