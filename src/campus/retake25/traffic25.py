# SPDX-License-Identifier: GPL-3.0-only
"""Wushan, aerial traffic pass. Shared, self-contained keyed objects.
Extract directed carriageways, not ramps. Follow existing render surfaces.
"""
from pathlib import Path
from math import sin,cos,atan2,pi,tau,ceil
from random import Random
from collections import Counter
import json,sys
import bpy
from mathutils.bvhtree import BVHTree
import numpy as np
ROOT=Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:sys.path.insert(0,str(ROOT))
from arena.gym import Fabric,FINISH
D=bpy.data
LABEL='五山 · 快速路交通 25'
# Directed chains of OSM ways extracted by landscape.py. Local east,north metres.
ROADS={
 '华南快速北行':[1557640936,123630270,1122231795,1122231794,256587002,1557640945,123630269,123630271,123630272],
 '华南快速南行':[387190113,123630299,123630283,1557640944,123630289,1557640954,1557640957,123630260],
 '环城高速东行':[366265618,365846134,365846133,365838725,365838726,365838722,365838721],
 '环城高速西行':[365834816,365838720,205491399,365838724,365838723,365846135,120195438]}
NOTE='两条快速路单向线来自 geo/base.json。车辆为示意，按当前道路模型净宽分道。仅覆盖本片各季素材帧 0–258，前后维持端点。'
PALETTE={'轮胎25':('242426',.84,.02),'轮毂25':('919590',.37,.59),
 '窗框25':('282b30',.46,.22),'挡风玻璃25':('335063',.146,.38),
 '行车灯25':('ede8d8',.185,.21),'尾灯25':('9e140d',.19,.20),
 '箱体25':('c3c1b9',.61,.22),'白釉25':('e2e0d8',.26,.30),
 '雾银25':('a4a7a5',.24,.48),'靛蓝25':('294457',.257,.32),
 '红棕25':('853829',.26,.35),'深墨25':('272c32',.25,.36),'湖青25':('2e746e',.26,.30)}
TYPES={'轿车':(4.61,1.82,1.47,1.364,.32),'两厢':(4.18,1.81,1.57,1.28,.329),
       '越野':(4.84,1.91,1.73,1.423,.365),'小客':(5.4,1.93,2.19,1.63,.361),
       '厢货':(7.51,2.32,3.107,2.17,.418)}
def _xyz(me):
    a=np.empty(3*len(me.vertices),np.float32);me.vertices.foreach_get('co',a)
    return a.reshape(-1,3)
def _road_tree(high):
    # The surface must be the asphalt and not the side rails or the land below.
    obs=[D.objects['华南快速 · '+str(k)] for k in range(1,18)] if high else [D.objects['校园车行道']]
    verts=[];faces=[]
    for ob in obs:
        me=ob.data
        if len(me.loops)!=3*len(me.polygons):me.calc_loop_triangles()
        ts=me.loop_triangles
        p=np.empty(3*len(ts),np.int32);ts.foreach_get('vertices',p);p=p.reshape(-1,3)
        if high:
            mid=np.empty(len(ts),np.int32);ts.foreach_get('material_index',mid)
            mat=next((j for j,m in enumerate(me.materials) if m and m.name=='五山 / asphalt'),0)
            p=p[mid==mat]
        v=_xyz(me)
        # The top of the bridge and the underlying shell have opposite winding;
        # ray casting from above selects the highest asphalt face, independent of winding.
        sel=np.unique(p.ravel());indices=np.empty(len(v),np.int32);indices[sel]=np.arange(len(sel))+len(verts)
        verts.extend((v[sel]@np.asarray(ob.matrix_world)[:3,:3].T+np.asarray(ob.matrix_world)[:3,3]).tolist())
        faces.extend(indices[p].tolist())
    return BVHTree.FromPolygons(verts,faces,all_triangles=True)
def _roads():
    src=json.loads((ROOT/'geo/base.json').read_text())
    ways={a['id']:a for k in ('roads','context_roads') for a in src[k]}
    for name,chain in ROADS.items():
        xy=[]
        for key in chain:
            way=ways[key]
            assert way['tags'].get('oneway')=='yes' and way['tags']['highway']=='motorway'
            pts=way['xy']
            if xy:assert np.linalg.norm(np.subtract(xy[-1],pts[0]))<.02
            xy.extend(pts[1:] if xy else pts)
        a=np.array(xy)
        d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(a,axis=0),axis=1))]
        s=np.arange(0,d[-1],.75)
        q=np.column_stack([np.interp(s,d,col) for col in a.T])
        # Smooth the digitised corners over a few metres, less than one lane.
        w=np.exp(-.5*(np.arange(-10,11)/3.58)**2);w/=w.sum()
        q=np.column_stack([np.convolve(np.pad(c,10,'edge'),w,'valid') for c in q.T])
        v=np.gradient(q,axis=0);v/=np.linalg.norm(v,axis=1)[:,None]
        yield name,q,np.column_stack((-v[:,1],v[:,0]))
def _trace(xy,tree):
    def height(p):
        z=tree.ray_cast((float(p[0]),float(p[1]),80.),(0.,0.,-1.),150.)[0]
        return np.nan if z is None else z.z
    return np.array([height(p) for p in xy])
def _path(q,side,offset,tree,high,lamps):
    xy=q+offset*side;z=_trace(xy,tree)
    left=_trace(xy+.87*side,tree);right=_trace(xy-.87*side,tree)
    # Preserve lane joins. Fill only single very short ray misses at segment seams.
    valid=np.ones(len(z),bool)
    for vec in (z,left,right):
        holes=np.isnan(vec);bad=holes&(np.roll(holes,1)|np.roll(holes,-1));valid&=~bad
        ok=np.flatnonzero(~holes)
        if not len(ok):raise ValueError('no carriageway')
        vec[holes]=np.interp(np.flatnonzero(holes),ok,vec[ok])
    valid&=(xy[:,0]>-1620)&(xy[:,0]<1620)&(xy[:,1]>-856)&(xy[:,1]<1160)
    # Ring road and the viaduct do not have surveyed vertical clearance at the
    # northern junction. The ring-road vehicles never pass through those rails.
    if not high:valid&=~((xy[:,0]>566)&(xy[:,0]<645))
    near=lamps[(lamps[:,0]>xy[:,0].min()-2)&(lamps[:,0]<xy[:,0].max()+2)&
               (lamps[:,1]>xy[:,1].min()-2)&(lamps[:,1]<xy[:,1].max()+2)]
    for x,y in near:
        valid&=((xy[:,0]-x)**2+(xy[:,1]-y)**2>1.58**2)
    d=np.r_[0.,np.cumsum(np.linalg.norm(np.diff(xy,axis=0),axis=1))]
    h=np.gradient(z,d)
    valid&=(np.abs(h)<(.267 if high else .152))&(np.abs(left-right)<.215)
    grad=lambda a:np.interp(d+1.51,d,a)-np.interp(d-1.51,d,a)
    yaw=np.unwrap(np.arctan2(grad(xy[:,1]),grad(xy[:,0])))
    pitch=-np.arctan(grad(z)/3.02)
    roll=np.arctan((left-right)/1.74)
    return d,np.column_stack((xy,z,roll,pitch,yaw)),valid
def _surface(low,hi,x1,x2,y,r=0.14):
    r=min(y*.66,r)
    def ring(x1,x2,y,z):
        return [(x1+r,-y,z),(x2-r,-y,z),(x2,-y+r,z),(x2,y-r,z),(x2-r,y,z),(x1+r,y,z),(x1,y-r,z),(x1,-y+r,z)]
    return ring(x1,x2,y,low),ring(x1,x2,y,hi)
def _shell(col,kind,paint):
    m=Fabric(col);m.part('车体 25 · '+kind+' · '+paint)
    L,W,H,axle,r=TYPES[kind];x=L/2;y=W/2
    b=m.box
    def hull(a,c,u,h,k,ink,top=None):
        lo,hi=_surface(h,k,a,c,u)
        if top:
            a,c,u=top
            _,hi=_surface(h,k,a,c,u)
        m.prism(lo,hi,ink)
    cab=kind in ('小客','厢货');truck=kind=='厢货'
    frame='窗框25';glass='挡风玻璃25'
    b(-x+.14,x-.14,-y+.23,y-.23,r*.82,r*1.48,frame)
    bumper=.42 if truck else .335
    sill=1.185 if cab else .91 if kind=='越野' else .84
    rear=x-2.08 if truck else -x
    # Actual wheel openings cut into the outer skirt, on both sides.
    hull(rear,x,y,r*1.92,sill,paint)
    for u,v in [(rear,-axle-r-.044),(-axle+r+.044,axle-r-.044),(axle+r+.044,x)]:
        if v-u>.02:b(u,v,-y,y,bumper,r*1.925,paint)
    if truck:
        b(-x+.18,rear-.1,-y+.22,y-.22,.72,.956,frame)
        b(-x,rear-.112,-y,y,.955,H,'箱体25')
        for j in range(4):
            dy=(j-1.5)*.534
            b(-x+.045,rear-.15,dy-.034,dy+.034,H,H+.038,'雾银25')
        for sign in (-1,1):
            b(-x-.035,-x,sign*.61-.037,sign*.61+.037,1.,H-.07,'轮毂25')
            b(-x+.04,rear-.15,sign*y-.02,sign*y+.02,1.12,1.19,'红棕25')
        cap=2.55
    else:cap=H
    a=rear+(.08 if cab else .125 if kind!='轿车' else .663)
    c=x-(.15 if cab else .973)
    ta=a+(.096 if cab else .446);tc=c-(.435 if cab else .745)
    hull(a,c,y-.064,sill,cap-.097,glass,(ta,tc,y-.161))
    hull(ta-.018,tc+.014,y-.137,cap-.098,cap,paint,(ta+.044,tc-.035,y-.186))
    for side in (-1,1):
        for u,v in [(a,ta),(c,tc),((a+c)*.5,(ta+tc)*.5)]:
            m.bar((u,side*(y-.112),sill),(v,side*(y-.197),cap-.071),.094,.084,frame)
        if kind=='小客':
            for t in (.246,.759):m.bar((a+t*(c-a),side*(y-.063),sill),(ta+t*(tc-ta),side*(y-.16),cap-.081),.087,.081,frame)
        b(x-.015,x+.022,side*y*.68-.142,side*y*.68+.142,sill-.205,sill-.079,'行车灯25')
        b(-x-.025,-x+.052,side*y*.69-.146,side*y*.69+.146,sill-.209,sill-.091,'尾灯25')
        b(c-.205,c+.031,side*y-.085,side*y+.085,sill-.02,sill+.102,paint)
    b(x-.025,x+.023,-.421,.421,sill-.276,sill-.135,frame)
    m.flush();ob=m.parts[-1];mesh=ob.data;mesh.transform(ob.matrix_basis)
    D.objects.remove(ob,do_unlink=True)
    return mesh
def _wheel(col,kind):
    L,W,H,axle,r=TYPES[kind];m=Fabric(col);m.part('车轴 25 · '+kind)
    for side in (-1,1):
        def p(d):return (0,side*(W*.5+d),0)
        m.rod(p(-.217),p(-.011),r,'轮胎25',16)
        m.rod(p(-.012),p(.003),r*.581,'轮毂25',12)
        m.rod(p(.003),p(.014),r*.214,'窗框25',8)
        for j in range(5):
            a=j*tau/5
            m.bar(p(.005),(.52*r*cos(a),p(.005)[1],.52*r*sin(a)),.021,.02,'雾银25')
    m.flush();o=m.parts[-1];mesh=o.data;mesh.transform(o.matrix_basis)
    D.objects.remove(o,do_unlink=True)
    return mesh
FRAMES=np.arange(0,259,3)
def _keys(o,dims):
    act=D.actions.new(o.name+' · 跟驰')
    o.animation_data_create();o.animation_data.action=act
    slot=act.slots.new(id_type='OBJECT',name=o.name)
    o.animation_data.action_slot=slot
    bag=act.layers.new('公路').strips.new(type='KEYFRAME').channelbags.new(slot)
    for field,offset,f,x in dims:
        fc=bag.fcurves.new(data_path=field,index=offset)
        pts=fc.keyframe_points;pts.add(len(f));pts.foreach_set('co',np.column_stack((f,x)).astype('f').ravel())
        for pt in pts:pt.interpolation='LINEAR'
        fc.update()
def apply():
    master=D.collections['五山 · 全域共用']
    if LABEL in master.children:return dict(master.children[LABEL].items())
    FINISH.update(PALETTE)
    col=D.collections.new(LABEL);master.children.link(col)
    counters=Counter();r=Random('SCAU/25/lanes')
    mesh_cache={};wheel_cache={};tally=0
    trees={hi:_road_tree(hi) for hi in (True,False)}
    poles=D.objects.get('行道路灯');lamps=_xyz(poles.data)[::24,:2] if poles else np.empty((0,2))
    for name,q,side in _roads():
        high=name.startswith('华南')
        lanes=[(3.33,21.4,124),(0.,18.9,102),(-3.35,16.31,162)] if high else [(2.05,21.91,106),(-2.04,18.16,123)]
        for lane,(off,vel,gap) in enumerate(lanes):
            d,track,ok=_path(q,side,off,trees[high],high,lamps)
            s=r.uniform(12,78);prev=None
            while s<d[-1]:
                speed=vel+r.uniform(-.62,.62)
                times=s+speed*FRAMES/24
                s+=r.uniform(.58,1.45)*gap
                if times[-1]>d[-1]-8:break
                if not ok[np.searchsorted(d,times[0]-6):np.searchsorted(d,times[-1]+6)+1].all():continue
                bulky=lane>0
                kind=r.choices(list(TYPES),[45,13,24,12 if bulky else 4,9 if bulky else 0])[0]
                paint=r.choices(list(PALETTE)[7:],[39,21,10,6,19,5])[0]
                v=np.column_stack([np.interp(times,d,col) for col in track.T])
                L,W,H,axle,rad=TYPES[kind]
                if prev is not None:assert np.min(times-prev)>22
                prev=times
                # Height at the tyre contact patches controls heave and pitch.
                z1=np.interp(times-axle,d,track[:,2]);z2=np.interp(times+axle,d,track[:,2])
                if np.max(np.abs(z1+z2-2*v[:,2]))>.221:continue
                v[:,2]=(z1+z2)*.5;v[:,4]=-np.arctan((z2-z1)/(2*axle))
                # Interpolated transforms must retain contact across way seams.
                # Do not place a vehicle whose actual tyres fall into a gap.
                if high:
                    F=np.arange(259)
                    xx,yy,zz,tilt,slope,yaw=[np.interp(F,FRAMES,a) for a in v.T]
                    cn,sn=np.cos(yaw),np.sin(yaw);skip=False
                    for sx,sy in [(-1,-1),(-1,1),(1,-1),(1,1)]:
                        u=sy*(W*.5-.1)
                        X=sx*axle*np.cos(slope)+u*np.sin(tilt)*np.sin(slope)
                        Y=u*np.cos(tilt)
                        Z=zz-sx*axle*np.sin(slope)+u*np.cos(slope)*np.sin(tilt)
                        hits=_trace(np.column_stack((xx+X*cn-Y*sn,yy+X*sn+Y*cn)),trees[True])
                        if not np.all(np.abs(Z-hits)<.068):
                            skip=True;break
                    if skip:continue
                body=(kind,paint)
                if body not in mesh_cache:mesh_cache[body]=_shell(col,kind,paint)
                if kind not in wheel_cache:wheel_cache[kind]=_wheel(col,kind)
                tally+=1
                obj=D.objects.new('%s · %03d · %s'%(name,tally,kind),mesh_cache[body]);col.objects.link(obj)
                obj['分道中心偏移_m']=off;obj['车速_kmh']=round(speed*3.6,1)
                obj['路径']=','.join(map(str,ROADS[name]))
                obj.location=v[0,:3];obj.rotation_euler=v[0,3:]
                _keys(obj,[('location' if j<3 else 'rotation_euler',j%3,FRAMES,v[:,j]) for j in range(6)])
                for sign in (-1,1):
                    wh=D.objects.new('车轮 25 · '+('%03d'%tally)+('前' if sign>0 else '后'),wheel_cache[kind])
                    col.objects.link(wh);wh.parent=obj;wh.location=(sign*axle,0,rad)
                    _keys(wh,[('rotation_euler',1,[0.,258.],[0.,(times[-1]-times[0])/rad])])
                counters[name]+=1;counters[kind]+=1
    for k,n in counters.items():col[k]=int(n)
    col['依据']=NOTE;col['车辆数']=tally;col['共享车壳']=len(mesh_cache);col['共享轮组']=len(wheel_cache)
    print('TRAFFIC25',dict(col.items()),flush=True)
    return dict(col.items())
