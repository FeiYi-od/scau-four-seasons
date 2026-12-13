# SPDX-License-Identifier: GPL-3.0-only
"""Parked cycles at the pool and newer courtyards. Work in metres. Preserve the
original street furniture, linked source models and distant emitter meshes."""
import bpy, bmesh, random
import numpy as np
from mathutils import Euler, Vector as V
from math import pi, tau, cos, sin, radians
from people24 import _floors, _verts
from arena.gym import Fabric

D=bpy.data
PREFIX=('廊下 · 课间停放','停驻 · 车列')

def wheels(v):
    # Restrict the fit to the physical tyre tread. Excludes the old prop stand,
    # mudguards, crank, drive chain, tread reflector and all spokes.
    return [v[(v[:,0]*s>.30)&(np.abs(v[:,1])<.057)&(v[:,2]<.034)] for s in (-1,1)]

def pose(obj,tires,cast,yaw,roll):
    x,y,z=obj.location
    scale=np.array(obj.scale)
    def distance(rot,height):
        basis=np.asarray(rot.to_matrix())*scale
        out=[]
        for p in tires:
            xyz=p@basis.T+(x,y,height)
            # Tread vertices nearest each contact patch, using the true local
            # deck, curb and paving seam heights rather than the frame origin.
            xyz=xyz[xyz[:,2]<xyz[:,2].min()+.024]
            hits=[(h-cast(a,b),j) for j,(a,b,h) in enumerate(xyz)]
            delta,j=min(hits)
            if abs(delta)>.37:raise RuntimeError(('Unsupported wheel',obj.name,delta))
            out.append((delta,float(p[:,0].mean())*scale[0]))
        return out
    old=distance(obj.rotation_euler,z)
    pitch=0.
    for _ in range(6):
        rot=Euler((roll,pitch,yaw),'XYZ')
        (rear,a),(front,b)=distance(rot,z)
        if max(abs(rear+.0028),abs(front+.0028))<.00015:break
        pitch+=(front-rear)/(b-a)
        z-=.5*(rear+front)+.0028
    obj.rotation_euler=(roll,pitch,yaw)
    obj.location.z=z
    new=distance(obj.rotation_euler,obj.location.z)
    return [q[0] for q in old],[q[0] for q in new]

def equip(obj,v,cast,electric,ident,close):
    data=obj.data
    # street._bike has a three-ring side stand and the sole. Remove only this
    # connected hardware from this copy and put its hinged pivot on the stay.
    low=np.flatnonzero((v[:,2]<.03)&(v[:,1]<-.18))
    assert len(low)==18 and low[-1]-low[0]==17
    first=low[0]-20
    assert np.linalg.norm(v[first:first+10].mean(0)-[-.233,-.019,.29])<.001
    mesh=data.copy()
    mesh.name='停车 · '+obj.name
    obj.data=mesh
    bm=bmesh.new();bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm,geom=[bm.verts[j] for j in range(first,first+38)],context='VERTS')
    m=Fabric(None);m.part('支架')
    def rod(a,b,r,k=14,n=8):m.rod(a,b,r,k,n)
    def path(q,r,k=14,n=8):
        for a,b in zip(q,q[1:]):rod(a,b,r,k,n)
    pos=np.asarray(obj.location)
    rot=np.asarray(obj.rotation_euler.to_matrix())*np.array(obj.scale)
    def level(a,b):
        z=0.
        for _ in range(3):
            x,y,h=rot@(a,b,z)+pos
            dz=cast(x,y)-h
            if abs(dz)>.36:raise RuntimeError(('Unsupported stand',obj.name,dz))
            z+=dz/rot[2,2]
        return z
    # On conventional cycles the left stay runs from the crank to the rear axle.
    cx=-.255 if electric else -.238
    cz=.228 if electric else .299
    cy=-.125 if electric else -.022
    pivot=V((cx,cy-.045,cz-.01))
    rod((cx,cy+.021,cz),(cx,cy-.041,cz),.027,0,12)
    rod((cx,cy-.034,cz-.01),pivot+V((0,-.014,0)),.018,1,10)
    rod(pivot+V((0,-.013,0)),pivot+V((0,-.024,0)),.009,14,6)
    foot_x=-.373-.019*(ident%4)
    foot_y=-.317-.016*(ident%3)
    # Move a few centimetres where a shoe would otherwise straddle the
    # raised lip of a drain or land in a joint between pavestones.
    offsets=[(0,0),(-.041,0),(.041,0),(0,.049),(0,-.048),(.077,.043),(-.069,.049)]
    for dx,dy in offsets:
        h=level(foot_x+dx,foot_y+dy)
        if max(abs(level(foot_x+dx+sx,foot_y+dy+sy)-h) for sx in (-.04,0,.04) for sy in (-.023,.023))<.008:
            foot_x+=dx;foot_y+=dy;break
    h=level(foot_x,foot_y)
    end=V((foot_x,foot_y,h+.012))
    knee=pivot.lerp(end,.58)+V((.016,-.011,0))
    rod(pivot,knee,.014,14 if ident%3 else 1,10)
    rod(knee,end,.011,1 if ident%3 else 14,10)
    rod(pivot,pivot.lerp(knee,.28),.019,0,10)
    rod(knee.lerp(end,.77),end,.016,2,10)
    # A chamfered rubber shoe. Fit its underside independently of frame roll.
    section=[(-.034,-.011),(-.026,-.022),(.029,-.022),(.038,-.009),(.033,.017),(-.032,.018)]
    sole=[(foot_x+dx,foot_y+dy,level(foot_x+dx,foot_y+dy)-.0016) for dx,dy in section]
    heights=np.array([q[2] for q in sole])
    # Keep the foot rigid if one corner is over a narrow paver joint.
    if np.ptp(heights)>.015:
        h=max(z+.0016+(rot[2,0]*(a-foot_x)+rot[2,1]*(b-foot_y))/rot[2,2] for a,b,z in sole)
        sole=[(a,b,h-.0016+(rot[2,0]*(foot_x-a)+rot[2,1]*(foot_y-b))/rot[2,2]) for a,b,_ in sole]
    m.prism(sole,[(a,b,h+.019) for a,b,_ in sole],2)
    if close:
        # Retraction spring secured between the bracket and the stand.
        a=V((cx-.042,cy-.028,cz+.007));b=pivot.lerp(knee,.66)+V((-.015,.003,.0))
        rod((cx,cy,cz),a,.006)
        d=(b-a).normalized();u=d.orthogonal().normalized()*.007;w=d.cross(u)
        path([a.lerp(b,i/58)+u*cos(i*tau/6)+w*sin(i*tau/6) for i in range(59)],.00165,1,5)
        rod(b,pivot.lerp(knee,.66),.004,1)
        if ident%3!=1 and not electric:
            # A flexible lock loops through the left rack strut and rear wheel.
            key=(2,4,0,14)[ident%4]
            cable=[(-.519+.141*cos(j*tau/28),-.097+.042*cos(j*tau/28),.538+.161*sin(j*tau/28)) for j in range(29)]
            path(cable,.010,key)
            rod(cable[10],cable[12],.019,2,10)
            rod(cable[12],cable[13],.017,1)
            rod((-.578,-.055,.684),(-.578,-.117,.684),.011,2)
        if ident%3==1 and not electric:
            # Rear pannier with a flap, two hanging clips and a reflector.
            m.box(-.619,-.344,-.228,-.079,.414,.685,0)
            m.box(-.628,-.335,-.236,-.076,.622,.694,6)
            for x in (-.588,-.387):
                m.box(x-.009,x+.009,-.241,-.228,.452,.685,2)
                path([(x,-.159,.693),(x,-.147,.719),(x,-.073,.732),(x,-.054,.706)],.007,14)
                m.box(x-.018,x+.018,-.243,-.232,.562,.598,1)
            m.box(-.628,-.62,-.195,-.114,.491,.527,7)
        if ident%4==0:
            # Keep the existing carrier and add a pair of elastic straps.
            for s in (-1,1):
                path([(-.591,s*.069,.706),(-.581,s*.067,.735),(-.353,-s*.069,.734),(-.342,-s*.068,.718)],.0055,2)
    verts=[bm.verts.new(q) for q in m.v];smooth=set(m.smooth)
    for j,(face,k) in enumerate(zip(m.f,m.colors)):
        p=bm.faces.new([verts[i] for i in face])
        p.material_index=k;p.smooth=j in smooth
    bm.to_mesh(mesh);bm.free()
    mesh.validate();mesh.update()
    return min((lambda p:p[2]-cast(*p[:2]))(rot@q+pos) for q in sole)

def apply():
    floor=_floors()
    rng=random.Random(563711)
    records=[]
    for i,ob in enumerate(sorted((o for o in D.objects if o.name.startswith(PREFIX) and o.type=='MESH'),key=lambda o:o.name)):
        if ob.get('停放修订')==24:continue
        close=ob.name.startswith(PREFIX[0]) and ob.location.x<0
        el=ob.data.name.startswith('电动自行车')
        v=_verts(ob.data)
        cast=floor(*ob.location)
        yaw=ob.rotation_euler.z
        if close:
            j=int(ob.name[-3:]) if ob.name[-3:].isdigit() else 0
            # Face a few bikes outward. The closest rack and stand now face the aisle.
            yaw+=(pi if j in (0,2,5,8) else 0)+radians([6,-3,4,-8,3,8,-4,4,1,-6][j])
        roll=radians(rng.uniform(4.2,9.2) if not el else rng.uniform(3.9,5.8))
        before,after=pose(ob,wheels(v),cast,yaw,roll)
        toe=equip(ob,v,cast,el,j if close else i,close)
        ob['停放修订']=24
        records.append((ob.name,*before,*after,toe))
        print('CYCLE24',ob.name,'mm',np.round(np.array(records[-1][1:])*1000,2),flush=True)
    return records
