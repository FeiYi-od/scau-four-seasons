# SPDX-License-Identifier: MIT
"""Compile a rigid Blender building. Only its surroundings follow the height field."""
from dataclasses import replace
import re
import numpy as np
from authored import Part
from seams import fall

def terrain(item,x,z):
    a=item.region.ledger
    u=(x-a.shape['x'])/a.shape['step'];v=(z-a.shape['z'])/a.shape['step']
    i,j=int(u),int(v)
    k=i+a.cols*j
    s,p,q,r=a.grid[[k,k+1,k+a.cols,k+a.cols+1]]*.01
    u-=i;v-=j
    return s+(p-s)*u+(q-s)*v+max(0,u+v-1)*(s-p-q+r)

def approach(item,key,name,x,z,aim,y=None):
    if y is None:
        y=terrain(item,x,z)
        if item.grade:y=item.grade(np.asarray(x),np.asarray(z),np.asarray(y))
    item.anchor(key,item.name+' · '+name,[x,y+.046,z],aim)

def cap(*levels):
    def grade(x,z,y):
        for x0,z0,x1,z1,target,fade in levels:
            distance=np.maximum.reduce([x0-x,x-x1,z0-z,z-z1])
            level=target(x,z)if callable(target)else target
            y=y+np.minimum(level-y,0)*fall(1-distance/fade)
        return y
    return grade

def amend(item,i,p,n=None,rgb=None):
    old=item.p(i)
    item.packet.parts[i]=replace(old,p=np.asarray(p,dtype='f4'),
        normal=old.normal if n is None else n,rgb=old.rgb if rgb is None else rgb)

def swing(item,ids,pivot,angle,subset=lambda p:np.ones(len(p),bool)):
    # Move the authored leaf, handle and safety stripe as one unit. Do not
    # leave a glass plane in the doorway or an invisible collision proxy.
    c,s=np.cos(angle),np.sin(angle)
    turn=np.array([[c,0,-s],[0,1,0],[s,0,c]])
    pin=np.array([pivot[0],0,pivot[1]])
    for i in ids:
        a=item.p(i)
        p=a.p.copy();n=a.normal.copy()
        pick=subset(p.mean(1))
        p[pick]=(p[pick]-pin)@turn.T+pin
        n[pick]=n[pick]@turn.T
        amend(item,i,p,n)

def adjusted(item,i,axis,at,new):
    # A single solid in the source can represent the whole frontage. Divide
    # a rectangular pane by mapping its end vertices to the new jambs.
    part=item.p(i)
    axis=np.asarray(axis)
    u=part.p@axis
    interval=(u.min(),u.max())
    if not (interval[0]<at[0]<at[1]<interval[1]):raise ValueError('Door outside pane')
    pieces=[]
    for a,b in ((interval[0],at[0]),(at[1],interval[1])):
        pieces.append(part.p+(np.interp(u,interval,[a,b])-u)[...,None]*axis)
    if new is not None:
        top=part.p+(np.interp(u,interval,at)-u)[...,None]*axis
        m=top[:,:,1]
        m[:]=np.interp(m,[m.min(),m.max()],[new,m.max()])
        pieces.append(top)
    amend(item,i,np.concatenate(pieces),np.tile(part.normal,(len(pieces),1,1)),np.tile(part.rgb,(len(pieces),1)))

def old_facade(bounds):
    x0,z0,x1,z1=bounds
    def mask(t,kind,c):
        if c is not None or kind!='wall-districts':return np.zeros(len(t),bool)
        x,y,z=t.mean(1).T
        return (x>=x0)&(x<=x1)&(z>=z0)&(z<=z1)
    return mask

def habitat(item,at,size):
    item.entity('place',item.name,at,zone=dict(size=size,place=True,priority=8))

def solid(item,*,include=(),exclude=(),no_walls=(),openwork=(),style=(),parts=None):
    # Keep broad structural faces, not thousands of little collisions on
    # each mullion, brick joint or line of lettering. Floor/step surfaces
    # use their own real triangles and share the same transform as the GLB.
    skip=re.compile('铭牌|涂装|饰条|字样|字母|空调|管线|刻线|缝|窗格|金字|标识|发光|射灯|灯管|筒灯|防滑|扣板|螺|浮雕|刻字|贴面|灯带|凹槽|装饰|墙砖|滴水|饰面|窗台|面砖|玻璃贴|吊顶分|细部|纹路|檐线|防撞条|栏杆立柱|百叶|横百叶|窗楣|窗套|磨边|贴花|瓦垄|铜字|店招')
    floor=re.compile('地面|路面|步道|承台|台基|地台|阶|石踏|平台|踏步|入口|坡道|接坡|室外|门槛|楼板|铺地|地坪|石地|歇台|地砖|地毯|门廊|缓台|前场|走廊|外廊|缓坡|檐廊|通道|地板|雨棚|挑板|阳台|顶板|天台|屋顶|屋面|瓦面|板面|压顶|坡顶|廊道|梯板|球场|场地|池底|看台|座台|舞台')
    facade=re.compile('墙|门框|门扇|玻璃|扶手|护栏|栅|柱|侧坎|挡边|门套|石墩|脚座|体块|台基|基座|主体|实墙|山墙|石栏|屋身|围挡|隔断|幕墙|铁栏|栏墙|门梃|栏板|窗扇|外窗|墩面|柜|接待台|梁|圆柱|框体|底座|墙体|栏杆|支撑|围墙|房间|体量|屋体|书架|栏片')
    steps=re.compile('台阶|石阶|踏步|石踏|踢面|立石|梯段实体|楼梯段')
    stands=[];block=[];roofs=[]
    for i in (range(len(item.packet.objects)) if parts is None else parts):
        desc=item.packet.objects[i]
        if i in exclude or not desc['triangles']:continue
        part=item.p(i);name=part.name
        if i in style:part.finish='pane'
        if i not in include and skip.search(name):continue
        t=part.p
        cross=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])
        area=np.linalg.norm(cross,axis=-1)
        if not len(area):continue
        normal=cross[:,1]/np.maximum(area,1e-10)
        if floor.search(name) or i in include or area.max()>3:
            top=(normal>.55)&(area>(.007 if i in include or steps.search(name)else .052))
            if top.any():
                (roofs if re.search('屋面|屋顶|天台|坡顶|瓦面',name)else stands).append(t[top])
        if i in no_walls or steps.search(name)or i in openwork:continue
        if facade.search(name)or i in include or area.max()>4:
            selected=(abs(normal)<.68)&(np.ptp(t[:,:,1],axis=1)>.20)&(area>.041)
            if selected.any():block.append(t[selected])
    for k,ls,support in [('floor',stands,True),('roof',roofs,True),('shell',block,False)]:
        if ls:item.add(k,np.concatenate(ls),support)
    if not stands or not block:raise ValueError('No usable shell '+item.site)

def bridge_steps(item,name,lips,outward,run=.34,rise=.158):
    """Build the short return flight between an exposed landing and the surveyed grade.
    The high edge is fixed to the actual platform. Width and slope come from
    that free edge and the measured approach, never a capsule-only ramp.
    """
    from authored import normals,linear
    start=np.asarray(lips,dtype=float)
    direction=np.array([outward[0],0,outward[1]],dtype=float)
    direction/=np.linalg.norm(direction)
    lip=start.mean(0)
    count=1
    for _ in range(5):
        x,_,z=lip+direction*count*run
        bottom=terrain(item,x,z)
        steps=max(1,int(np.ceil((lip[1]-bottom)/rise))-1)
        if steps==count:break
        count=steps
    if bottom>=lip[1] or count>16:raise ValueError('Recheck landing for '+item.name)
    t=[];c=[];top=[]
    def quad(a,b,d,e,light=1,walk=False):
        pair=np.array([[a,b,d],[a,d,e]])
        if walk:
            if normals(pair)[0,0,1]<0:pair=pair[:,::-1]
            top.extend(pair)
        t.extend(pair)
        c.extend([linear([178,172,155])*light]*2)
    for j in range(count):
        y=lip[1]+(bottom-lip[1])*(j+1)/(count+1)
        a,b=start+direction*(j*run)
        a[1]=b[1]=y
        u,v=np.array([a,b])+direction*run
        e=np.array([0,y-bottom+.28,0])
        quad(a,b,v,u,.96+.04*(j%2),True)
        quad(a,a-e,u-e,u,.70);quad(b,v,v-e,b-e,.68)
        quad(u,v,v-e,u-e,.74)
    source='landing.'+item.key+'.'+name
    item.extra.append(Part(source,'门廊 · 实测高差接阶',np.asarray(t),normals(np.asarray(t)),np.asarray(c)))
    item.packet.source[source]=dict(source=item.site+' / terrain / landing',collection='游戏整合 · 入口接阶')
    item.add(name,np.asarray(top),True)

def replant(item,index,x,z,lawn=None):
    y=terrain(item,x,z)
    if lawn is not None:
        t=item.p(lawn).surfaces(.38)
        p,b,c=t.transpose(1,0,2)
        b=b-p;c=c-p
        den=b[:,0]*c[:,2]-b[:,2]*c[:,0]
        u=((x-p[:,0])*c[:,2]-(z-p[:,2])*c[:,0])/den
        v=((z-p[:,2])*b[:,0]-(x-p[:,0])*b[:,2])/den
        valid=(u>=0)&(v>=0)&(u+v<=1)
        if valid.any():y=max(y,(p[:,1]+u*b[:,1]+v*c[:,1])[valid].max())
    item.trees[index]=[x,y,z]

def solid_boxes(part,boxes):
    """Parametric slab, axis-aligned in the building's authored local frame.
    Each box supplies its near lower corner and its three world edge vectors.
    """
    from authored import normals
    points=np.asarray([[x,y,z]for x in (0,1) for y in (0,1) for z in (0,1)])
    # Face order +Y is derived from the actual handedness of the author frame.
    sides=np.array([[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3],[0,1,3,2],[4,6,7,5]])
    indices=sides[:,[0,1,2,0,2,3]].reshape(-1,3)
    ps=[];rgb=[]
    for origin,u,v,w,tint in boxes:
        basis=np.array([u,v,w])
        if abs(np.linalg.det(basis))<1.e-9:raise ValueError('Empty frame')
        pos=origin+points@basis
        ps.append(pos[indices if np.linalg.det(basis)>0 else indices[:,::-1]])
        rgb.extend([tint]*12)
    p=np.concatenate(ps).astype('f4')
    return Part(part.source,part.name,p,normals(p),np.array(rgb))
