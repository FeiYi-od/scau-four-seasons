# SPDX-License-Identifier: MIT
"""Reversible game-side joints between models authored on separate days.

Do not warp the authored storeys. Operate on complete rectangular solids,
using their actual end faces. Every added floor is both drawn and walked.
"""
import numpy as np
from structure import amend,solid_boxes,terrain
from authored import normals,linear

def notch(a,index,axis,lo,hi,levels):
    """Cut overlapping rectangular returns, expressed in metres in world
    X or Z. The other plan coordinate retains the author's building skew.
    'levels' lists required vertical apertures, in the same source frame.
    """
    src=a.p(index)
    cells=[];norm=[];tint=[]
    rows=src.p.reshape(-1,12,3,3)
    def emit(t,j):
        cells.append(t)
        norm.append(src.normal[j*12:j*12+12]);tint.append(src.rgb[j*12:j*12+12])
    for j,t in enumerate(rows):
        x=t[:,:,axis];y=t[:,:,1]
        x0,x1=x.min(),x.max()
        y0,y1=y.min(),y.max()
        slices=[(max(y0,l),min(y1,h))for l,h in levels if h>y0+.0005 and l<y1-.0005]
        if x1<lo+.002 or x0>hi-.002 or not slices:
            emit(t,j);continue
        if len(np.unique(t.reshape(-1,3),axis=0))!=8:
            raise ValueError('Not a rectangular member '+src.name)
        # Move endpoints along their true horizontal edge, not through the
        # frame normal. The trim plane remains parallel to the original end.
        p=t.reshape(-1,3)
        ends=p-p[np.argmin(p[:,axis])]
        lengths=np.linalg.norm(ends,axis=1)
        keep=(np.abs(ends[:,1])<.001)&(ends[:,axis]>.5*(x1-x0))
        edge=ends[np.argmin(np.where(keep,lengths,np.inf))]
        if edge[axis]<=0:raise ValueError('No horizontal edge '+src.name)
        v=edge/edge[axis]
        if lo-x0>.012:
            emit(t+np.where((x>(x0+x1)/2)[...,None],(lo-x1)*v,0),j)
        if x1-hi>.012:
            emit(t+np.where((x<(x0+x1)/2)[...,None],(hi-x0)*v,0),j)
        span=t+np.where((x>(x0+x1)/2)[...,None],min(0,hi-x1)*v,max(0,lo-x0)*v)
        floor=y0
        for l,h in sorted(slices)+[(y1,y1)]:
            if l-floor>.01:
                residual=span.copy()
                residual[:,:,1]=np.where(y>(y0+y1)/2,l,floor)
                emit(residual,j)
            floor=h
    if not cells:raise ValueError('Removed an entire component '+src.name)
    amend(a,index,np.concatenate(cells),np.concatenate(norm),np.concatenate(tint))

class Joinery:
    def __init__(self,a,name,title):
        self.item=a;self.name=name;self.title=title
        self.parts=[]
        self.tops=[];self.barriers=[]
    def add(self,o,u,v,w,tint,walk=False,barrier=False):
        self.parts.append((np.asarray(o),u,v,w,linear(tint)))
        if walk:self.tops.append(len(self.parts)-1)
        if barrier:self.barriers.append(len(self.parts)-1)
    def slab(self,x,z,y,w,d,thick=.17,colour=(180,182,175)):
        self.add([x,y-thick,z],[w,0,0],[0,thick,0],[0,0,d],colour,walk=True)
    def finish(self):
        from types import SimpleNamespace
        key='join.'+self.item.key+'.'+self.name
        part=solid_boxes(SimpleNamespace(source=key,name=self.title),self.parts)
        self.item.extra.append(part)
        self.item.packet.source[key]=dict(source=self.item.site+' / assembly / '+self.name,collection='游戏整合 · 楼层衔接')
        t=part.p.reshape(-1,12,3,3)
        walk=t[self.tops].reshape(-1,3,3)
        self.item.add(self.name,walk[normals(walk)[:,0,1]>.65],True)
        if self.barriers:
            walls=t[self.barriers].reshape(-1,3,3)
            self.item.add(self.name+'wall',walls[np.abs(normals(walls)[:,0,1])<.68],False)
    def flight(self,x,z,y,foot,run,count,width,*,rail=True):
        # +X points out from the gallery. Landing and flights meet exactly.
        rise=(y-foot)/count
        if not .115<rise<.20:raise ValueError(('irregular stair',rise))
        length=run*count
        for i in range(count):
            u=x+run*i
            top=y-rise*(i+1)
            self.slab(u,z,top,run,width,.29,(175,172,164)if i%2 else (182,179,171))
            self.add([u+run-.06,top+.002,z+.045],[.027,0,0],[0,.003,0],[0,0,width-.09],[109,111,110])
        for sign in [0,width-.066]:
            self.add([x,y-.425,z+sign],[length,-rise*count,0],[0,.26,0],[0,0,.066],[82,110,138])
            if not rail:continue
            for j in range(0,count,3):
                self.add([x+j*run+.033,y-rise*(j+1)-.041,z+sign],[.046,0,0],[0,1.09,0],[0,0,.06],[94,111,123])
            for dh in [.49,.96]:
                self.add([x,y+dh,z+sign],[length,-rise*count,0],[0,.062,0],[0,0,.066],[123,140,151])
            # The bottom and handrail bound a continuous curb panel.
            self.add([x,y-.14,z+sign],[length,-rise*count,0],[0,.5,0],[0,0,.061],[83,117,153],barrier=True)
    def supports(self,x,z,y,w,d):
        for a in [x+.11,x+w-.29]:
            for b in [z+.09,z+d-.27]:
                level=terrain(self.item,a,b)-.21
                self.add([a,level,b],[.18,0,0],[0,y-level-.11,0],[0,0,.18],[179,177,167],barrier=True)

def tower_landing(a):
    # The sixth return ends in midair: six floor landings serve seven
    # levels. Reuse one identical slab at the missing end. Keep the height
    # of each window, lifting the roof cap as a rigid assembly.
    p=a.p(987)
    if len(p.p)!=72 or abs(p.p[:,:,1].max()-7.077)>.004:raise ValueError('Tower changed')
    amend(a,987,np.r_[p.p,p.p[-12:]+[0,3.04,0]],np.r_[p.normal,p.normal[-12:]],np.r_[p.rgb,p.rgb[-12:]])
    for i in (968,969,974,975,980,986):
        t=a.p(i).p.copy()
        t[:,:,1]+=(t[:,:,1]>11.56)*1.06
        amend(a,i,t)
    for i in (990,991,992):amend(a,i,a.p(i).p+[0,1.06,0])
    p=a.p(973).p.copy()
    p[:,:,1]=np.where(p[:,:,1]<11,12.376,12.657)
    amend(a,973,p)

def end_passage(a):
    # 31 ends at a blind solid left by the earlier 32. This 1.42m strip
    # has no rooms, furnishings or window bays. Keep the floors above
    # and below the six incoming galleries sealed.
    l,r=979.84,981.26
    decks=[-5.083+3.04*i for i in range(6)]
    for i,o in enumerate(a.packet.objects):
        if not o.get('collection')or not o['triangles']:continue
        b,c=o['bounds']
        if b[0]<r and c[0]>l and b[2]<-119.37 and c[2]>-129.28 and c[1]>decks[0] and b[1]<decks[-1]+2.3:
            raise ValueError('Incoming corridor crosses a fitted bay '+o['name'])
    for i in (2621,2627,2650,2732):notch(a,i,0,l,r,[(y-.03,y+2.40)for y in decks])
    link=Joinery(a,'through','东端跨栋通道 · 楼板与门槛')
    for y in decks:
        link.slab(l-.04,-129.11,y+.006,r-l+.08,9.73)
    link.finish()

def east_return(a):
    # 35: the stair points straight at the elevated south podium. A short
    # quarter-turn at its foot lets the lower flight land in the side yard.
    link=Joinery(a,'foot','东梯 · 转角平台与石踏步')
    for i in range(5):
        link.slab(980.17,-206.34+i*.279,-5.11-.174*i,1.56,.279,.3)
    x,z,w,d=980.17,-204.945,1.56,1.36
    y=-5.98
    link.slab(x,z,y,w,d,.26)
    link.supports(x,z,y,w,d)
    level=terrain(a,x+w+2.94,z+.68)
    count=round((y-level)/.17)-1
    link.flight(x+w,z,y,level+(y-level)/(count+1),2.94/count,count,d,rail=False)
    link.finish()

def east_gate(a):
    for i in range(3817,3823):notch(a,i,0,979.02,983.59,[(-1.93,21.2)])
    link=Joinery(a,'gap','东跨连廊 · 伸缩缝盖板')
    for i in range(8):
        link.slab(979.015,-215.86,-1.679+3.04*i,4.44,.365,.062,(152,158,158))
    link.finish()

def gallery_flight(a):
    # Entry behind the semicircle. The photograph-facing arcade and west
    # tower remain intact. Two flights, with a flat rest between them.
    x,z,y=828.,-282.26,-4.817
    w,d=1.44,1.98
    for i in range(1253,1257):notch(a,i,2,z-.04,z+d+.04,[(-5.20,-3.2)])
    link=Joinery(a,'foot','半圆连廊内院 · 靠廊双段梯')
    landing=x+12*.298
    end=landing+w+11*.298
    terrain_h=terrain(a,end,z+d*.5)
    rise=(y-terrain_h)/24
    mid=y-rise*12
    link.slab(x-.2,z,y,.20,d,.22)
    link.flight(x,z,y,mid,.298,12,d)
    link.slab(landing,z,mid,w,d,.24)
    link.supports(landing,z,mid,w,d)
    for edge in (z,z+d-.066):
        link.add([landing,mid-.10,edge],[w,0,0],[0,.47,0],[0,0,.066],[83,117,153],barrier=True)
        for dh in (.49,.96):
            link.add([landing,mid+dh,edge],[w,0,0],[0,.062,0],[0,0,.066],[123,140,151])
        for dx in (0.,w-.055):
            link.add([landing+dx,mid,edge],[.05,0,0],[0,1.,0],[0,0,.06],[94,111,123])
    link.flight(landing+w,z,mid,terrain_h+rise,.298,11,d)
    link.finish()

class RoadSurface:
    """Sample drawn street and soil triangles as a second datum. Near the
    edge of a retaining wall a large WSP triangle may cut above the regular
    height field. Exclude buildings, bridges and non-ground fragments.
    """
    def __init__(self,a):
        import shapely
        ledger=a.region.ledger
        (x,_,z),(r,_,b)=a.packet.doc['bounds']
        tri=[]
        for page,ch,fragment,start,count,base,step,mat in ledger.blocks_near((x-1,z-1,r+1,b+1)):
            if mat or (page,ch)in ledger.road_chunks:continue
            values=ledger.faces[start:start+count]
            c=values['ink'];p=values['p']
            allowed=c[:,3]==4
            for rgb in ((174,170,153),(170,148,122),(179,171,146)):
                allowed|=(c[:,3]==0)&np.all(c[:,:3]==rgb,axis=1)
            allowed&=(p[:,:,0].max(1)>x-1)&(p[:,:,0].min(1)<r+1)&(p[:,:,2].max(1)>z-1)&(p[:,:,2].min(1)<b+1)
            if allowed.any():tri.append(p[allowed])
        if not tri:raise ValueError('No terrain at '+a.site)
        points=np.concatenate(tri).astype(float)
        cross=np.cross(points[:,1]-points[:,0],points[:,2]-points[:,0])
        ok=(abs(cross[:,1])>.0001)&(np.ptp(points[:,:,0],axis=1)<45)&(np.ptp(points[:,:,2],axis=1)<45)
        self.tree=shapely.STRtree(shapely.polygons(points[ok][:,:,[0,2]]))
        self.anchor=points[ok,0]
        self.gradient=-cross[ok][:,[0,2]]/cross[ok,1:2]
    def surface(self,xz,y):
        import shapely
        point,face=self.tree.query(shapely.points(xz),predicate='intersects')
        ground=self.anchor[face,1]+((xz[point]-self.anchor[face][:,[0,2]])*self.gradient[face]).sum(1)
        keep=abs(ground-y[point])<.30
        np.maximum.at(y,point[keep],ground[keep])
        return y

def paving(a,shell):
    """Port the source courtyard_ground profile to the running game's TIN.

    The Blender tooling derives all these 4-corner pavers from a local 2m
    survey. An old survey can disagree by ~80 cm at a single kerb. Re-fit
    ONLY ground accessories, preserving the source reveal, face IDs, order,
    thickness, expansion joints, and the rigid structure of the building.
    """
    import re
    names=re.compile('散水|土缘|硬地|护坡牙|半圆门廊石[板牙]|接驳铺地')
    fitted=[]
    road=RoadSurface(a)
    deviations=[]
    for i in shell:
        cell=a.p(i)
        if not names.search(cell.name):continue
        t=cell.p.copy()
        blocks=t.reshape(-1,36,3)
        # Local key includes the slab number. At the same coordinate the
        # stone face, grout bed and soil retain different elevations.
        keys=np.empty((len(blocks),36,3),dtype=np.int64)
        keys[:,:,0]=np.arange(len(blocks))[:,None]
        keys[:,:,1:]=np.rint(blocks[:,:,[0,2]].astype(float)*1e5)
        _,idx,back=np.unique(keys.reshape(-1,3),axis=0,return_index=True,return_inverse=True)
        if len(idx)!=len(blocks)*4:raise ValueError('Unexpected paver section '+cell.name)
        p=t.reshape(-1,3)
        top=np.full(len(idx),-np.inf)
        np.maximum.at(top,back.ravel(),p[:,1])
        # Same vertical profile as the original dormXX.py courtyard_ground.
        offset=.018 if '土缘' in cell.name else .058 if '牙' in cell.name else .027 if '垫层' in cell.name else .042
        plane=np.array([terrain(a,float(x),float(z))for x,_,z in p[idx]])
        plane=road.surface(p[idx][:,[0,2]],plane)
        delta=plane+offset-top
        if abs(delta).max()>1.5:raise ValueError('Survey frame drift: '+cell.name)
        deviations.extend(delta)
        upper=top[back.ravel()]
        p[:,1]+=delta[back.ravel()]
        if '土缘' in cell.name or '牙' in cell.name:
            base=upper+delta[back.ravel()]
            bottom=p[:,1]<base-.002
            p[bottom,1]=np.minimum(p[bottom,1],base[bottom]-.21)
        check=np.full(len(idx),-np.inf)
        np.maximum.at(check,back.ravel(),p[:,1])
        if abs(check-plane-offset).max()>.0001:raise ValueError('Paver fitting drift')
        amend(a,i,t,normals(t))
        fitted.append(i)
    if not fitted:raise ValueError('No courtyard profile: '+a.key)
    print(a.key,'ground accessories',len(fitted),'slabs',len(deviations)//4,
          'max datum difference',round(float(np.abs(deviations).max()),3),flush=True)
    return fitted
