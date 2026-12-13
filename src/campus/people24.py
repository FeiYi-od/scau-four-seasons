# SPDX-License-Identifier: GPL-3.0-only
"""R24. Place the 63 additional pedestrians in shared 3D space.
Run apply() once after loading Wushan_M. No camera, material, light, original
visitor or source mesh edits. The paired shoe measurements use metres.
"""
import bpy
import numpy as np
from math import cos, sin, radians, pi
from mathutils import Vector

D = bpy.data
FLOORS = ('五山地貌 · DSM','路缘石及慢行带','人行道与连通路径','校园车行道','入口铺地与校道',
          '老舍、竹园、饭堂与校史馆 ∙ 庭院步路','启林北 ∙ 稻香园 ∙ 前廊题字和露台',
          '图书馆 · 总馆 ｜','图书馆 · 南入口｜石阶','图书馆 · 南入口｜前坪',
          '教四 ∙ 庭院方格','树伞广场 / 花池','庭院与泳馆 · 石砌树池',
          '泳馆 · 入口石阶','三馆 · 地面分格','三馆 · 连桥水磨石','环廊 / 西侧楼梯',
          '西南门 · 花坛及人行道','西南门 · 前景灌丛')
def _floors():
    planes=[]
    for o in bpy.context.scene.objects:
        if o.type!='MESH' or o.hide_render or not o.name.startswith(FLOORS): continue
        box=np.asarray([o.matrix_world @ Vector(v) for v in o.bound_box])
        inv=o.matrix_world.inverted()
        planes.append((o,box.min(0),box.max(0),inv,inv.to_3x3() @ Vector((0,0,-1))))
    def local(x,y,z):
        nearby=[(o,inv,d) for o,a,b,inv,d in planes
                if a[0]-1<x<b[0]+1 and a[1]-1<y<b[1]+1 and a[2]-.6<z<b[2]+.9]
        def sample(px,py):
            start=Vector((px,py,z+.55))
            top=-1e6
            for ob,inv,down in nearby:
                hit,point,normal,_=ob.ray_cast(inv@start,down,distance=1.45)
                if hit and normal.z>.68: top=max(top,(ob.matrix_world@point).z)
            return top
        return sample
    return local

def _positions():
    items={}
    def put(name,i,x,y,z,angle,model='',step=False):
        k=name+('.%03d'%i if i else '')
        items[k]=(x,y,z,angle,model,step)
    E='教四 · 课间'
    # Opposite walking flows between the lecture hall and the plaza.
    put(E,2,680.8,-564.36,10.3,1.40,'woman-in-jeans')
    put('教四 · 同行',0,681.51,-565.71,10.3,1.72,'young-man-in-white-t-shirt')
    put(E,4,701.62,-549.89,10.3,.87)
    put(E,5,685.55,-561.39,10.3,-1.76,'student-with-backpack')
    put('教四 · 同行',1,685.07,-560.14,10.3,-1.27)
    put(E,0,663.53,-569.67,10.3,2.48,'man-in-shorts')
    put(E,1,661.29,-562.81,10.3,-.93)
    put(E,3,659.97,-562.46,10.3,-1.24)
    put(E,12,649.48,-561.82,10.3,2.70,'young-man-in-white-t-shirt')
    put(E,11,653.81,-555.38,10.3,.39,'student-with-backpack')
    put(E,6,715.59,-552.23,10.3,-1.26)
    put(E,7,751.02,-563.91,10.3,-1.67)
    put('三馆 · 同行',2,42.34,-545.16,.757,-.85)
    put('三馆 · 课间',10,43.64,-544.58,.757,-1.18)
    put('三馆 · 同行',1,72.4,-563.43,5.233,-1.57)
    put('城中 · 路人',5,-211.12,-241.96,3.62,-.79)
    put('城中 · 路人',8,-933.19,-23.38,.72,1.30,'student-with-backpack')
    put('城中 · 路人',9,-932.33,-24.63,.68,1.85,'woman-in-jeans')
    put('城中 · 路人',3,1224.15,636.31,-1.59,-1.19)
    # Gate-local coordinates. Both sidewalks leave the shuttle lane clear.
    a=.14471
    for i,x,y,theta in [(0,-5.74,4.36,.10),(1,6.43,3.52,3.32),(2,8.01,11.26,1.59),
                         (3,12.61,7.3,3.29),(4,8.23,3.67,-2.6),(5,-9.87,11.04,2.88),
                         (-1,9.09,11.88,-1.36)]:
        put('西南门 · '+('同行' if i<0 else '课间'),max(i,0),-683.794+x*cos(a)-y*sin(a),
            -487.591+x*sin(a)+y*cos(a),.135,a+theta)
    # Tread centres in the library's local frame. k is the lower tread.
    a=radians(11.73)
    for i,x,k,heading,model in [(2,-9.54,11,.11,'man-in-polo-shirt'),
            (3,6.63,16,pi+.15,'korean-woman-in-casual-clothes'),
            (4,-8.39,13,-.16,'woman-in-jeans'),(5,7.82,18,pi-.11,'young-man-in-white-t-shirt'),
            (6,2.24,28,.32,'woman-in-summer-dress'),(7,-5.57,31,1.07,'student-with-backpack')]:
        walking=k<31
        y=-33.8+.512*k+(.244 if walking else .32)
        put('图书馆 · 课间',i,-496+(x-9.92)*cos(a)-y*sin(a),
            19+(x-9.92)*sin(a)+y*cos(a),.146*(k+1)+.03,a+heading,model,walking)
    return items

def _verts(mesh):
    v=np.empty((len(mesh.vertices),3),'f')
    mesh.vertices.foreach_get('co',v.ravel())
    return v.astype(float)

def _smooth(x):
    r=np.clip(x,0.,1.)
    return r*r*(3-2*r)

def _contact(ob,v,ground,fit=False):
    """Query the actual low vertices on each shoe. Fit the incline below the
    ankle, blending foot heights into a common pelvis, leaving the trunk upright."""
    x,y,z=ob.location
    scale=ob.scale.x
    a=ob.rotation_euler.z
    basis=np.array([[cos(a),sin(a)],[-sin(a),cos(a)]])*scale
    cast=ground(x,y,z)
    dz=[]
    for side in (-1,1):
        vs=v[side*v[:,0]>0]
        vs=vs[vs[:,2]<vs[:,2].min()+.042]
        xy=vs[:,:2]@basis+[x,y]
        floor=np.array([cast(*p) for p in xy])
        valid=floor>-1e5
        if not valid.any():raise ValueError('No walking surface under '+ob.name)
        # Restrict the local slope estimate to the top of the supporting
        # surface. Discard tile joints and adjacent lower treads.
        vs=vs[valid];floor=floor[valid]
        h=vs[:,2]*scale+z
        if fit:
            ok=floor>=max(floor)-.095
            pts=vs[ok,:2]
            centre=pts.mean(0)
            grad=np.linalg.lstsq(pts-centre,floor[ok]-floor[ok].mean(),rcond=None)[0]
            if np.linalg.norm(grad)<.28:
                weight=(side*v[:,0]>0)*(1-_smooth((v[:,2]-.145)/.24))
                v[:,2]+=((v[:,:2]-centre)@grad)*weight/scale
                h+=(vs[:,:2]-centre)@grad
        dz.append(float(np.min(h-floor)))
    if fit:
        # 1.5 mm contact compression prevents grazing light leaking under shoes.
        rise=-np.mean(dz)-.0015
        ob.location.z+=rise
        blend=(2*_smooth((v[:,0]+.032)/.064)-1)
        blend=np.where(v[:,2]<.15,np.sign(v[:,0]),blend)
        v[:,2]+=(dz[0]-dz[1])*.5/scale*blend*(1-_smooth((v[:,2]-.165)/.74))
    return dz

def _stride(ob,v):
    # The two original shoes remain rigid. Centre each on a separate tread.
    x,y,z=v.T
    a=ob.rotation_euler.z-radians(11.73)
    scale=ob.scale.x
    low=z<.09
    for side in (-1,1):
        mask=low&(side*x>0)
        fwd=(y[mask]*cos(a)+x[mask]*sin(a))*scale
        centre=(fwd.min()+fwd.max())*.5
        target=.215*np.sign(centre)
        leg=_smooth((side*x+.025)/.05)
        y+=(target-centre)/(cos(a)*scale)*leg*(1-_smooth((z-.145)/.7))
        if target>0:
            y-=.087*leg*np.exp(-((z-.49)/.169)**2)
    y-=(.091 if cos(a)<0 else .054)*_smooth((z-.8)/.85)

def apply():
    bpy.context.view_layer.update()
    positions=_positions()
    ground=_floors()
    people=sorted((o for o in bpy.context.scene.objects if o.type=='MESH'
                   and o.data.name.startswith('Mint · ') and not o.name.startswith('访客')),
                   key=lambda o:o.name)
    rows=[]
    for ob in people:
        before=_contact(ob,_verts(ob.data),ground)
        walking=False
        if ob.name in positions:
            x,y,z,a,model,walking=positions[ob.name]
            ob.location=(x,y,z)
            ob.rotation_euler.z=a
            if model: ob.data=D.meshes['Mint · '+model]
        original=ob.data
        v=_verts(original)
        if walking:_stride(ob,v)
        _contact(ob,v,ground,True)
        ob.visible_shadow=True
        if np.max(np.abs(v-_verts(original)))>.0001:
            mesh=original.copy()
            mesh.name='五山 · 步态 / '+ob.name
            mesh.vertices.foreach_set('co',np.asarray(v,'f').ravel())
            mesh.update()
            ob.data=mesh
        after=_contact(ob,_verts(ob.data),ground)
        rows.append((ob.name,*before,*after))
    bpy.context.view_layer.update()
    print('R24 walkers',len(rows),'pre/post max sole error (m)',
          max(abs(q) for row in rows for q in row[1:3]),
          max(abs(q) for row in rows for q in row[3:]),flush=True)
    return rows
