# SPDX-License-Identifier: MIT
"""Complete the two missing stair-to-floor transitions in the original Blender interiors."""
import numpy as np
from structure import solid_boxes,approach
from authored import Part,linear

def gallery(a):
    # A 2.6 m gap follows the last arc riser. Continue its radial edge to
    # the actual inner edge of the east gallery. Do not extend the entire slab.
    upper=a.p(85).surfaces()[-2].astype(float)
    u=upper[1]-upper[2]
    u[1]=0;u/=np.linalg.norm(u)
    w=np.array([u[2],0,-u[0]])
    pin=upper[2]
    if not (pin[0]<-536 and 44.6<pin[2]<44.85 and 8.1<pin[1]<8.2):raise ValueError('Arc changed')
    balcony=a.p(82).surfaces()[1].astype(float)
    a0,a1=balcony[0],balcony[-1]
    edge=a1-a0
    def width(depth):
        d=a0-pin-w*depth
        return (d[0]*edge[2]-d[2]*edge[0])/(u[0]*edge[2]-u[2]*edge[0])
    from authored import normals
    pts=np.array([pin,pin+u*width(0),pin+w*2.07+u*width(2.07),pin+w*2.07])
    if not 2.5<width(1)<4.2:raise ValueError('Gallery moved')
    t=np.concatenate((pts,pts-[0,.22,0]))
    faces=t[np.array([[0,1,2],[0,2,3],[4,7,6],[4,6,5],[0,4,5],[0,5,1],[2,6,7],[2,7,3],[0,3,7],[0,7,4]])]
    if normals(faces)[0,0,1]<0:faces=faces[:,::-1]
    part=Part(a.host+'.landing','中庭弧梯 · 二层转角平台',faces,normals(faces),np.tile(a.p(82).rgb[0],(len(faces),1)))
    a.extra.append(part);a.add('landing',faces[:2],True)
    rails=[]
    stone=linear([224,220,209]);cap=linear([134,139,142])
    for origin,span in [(pin,w*2.07),(pin+w*2.07,u*width(2.07)),(pin+1.75*u,u*(width(0)-1.75))]:
        right=np.array([-span[2],0,span[0]])
        right*=.058/np.linalg.norm(right)
        rails.append((origin,span,[0,.87,0],right,stone))
        rails.append((origin+[0,.87,0],span,[0,.046,0],right,cap))
    rail=solid_boxes(Part(a.host+'.parapet','中庭弧梯 · 转角栏板',None,None,None),rails)
    a.extra.append(rail);a.add('parapet',rail.p,False)
    for o in (part,rail):a.packet.source[o.source]=dict(source='center-info-building / 85 → 82',collection='游戏整合 · 弧梯转角')
    approach(a,'gallery','二层回廊',-531.83,43.98,[-539.8,6.44,48.3],8.17)

def archive_stairs(a):
    # The two return flights in the author file intersect the flat slab at
    # each storey. Derive the stairwell from the original flight and platform
    # corners. Only the south strip of each upper slab is affected.
    floors=a.p(222);flights=a.p(227);landings=a.p(226)
    frame=floors.p[0].astype(float)
    u=frame[1]-frame[0];u/=np.linalg.norm(u)
    v=np.array([0,1.,0])
    w=np.cross(u,v)
    basis=np.stack([u,v,w])
    base=frame[0]*[1,0,1]
    def project(t):return (t-base)@basis.T
    def box(x0,x1,z0,z1,y0,y1,tint):
        return base+np.array([x0,y0,z0])@basis,(x1-x0)*u,(y1-y0)*v,(z1-z0)*w,tint
    steps=project(flights.p.reshape(4,-1,3))
    land=project(landings.p.reshape(2,-1,3))
    sl=project(floors.p.reshape(6,-1,3))
    left=steps[:,:,0].min();right=land[:,:,0].max()+.026
    near=min(steps[:,:,2].min(),land[:,:,2].min())-.036
    far=max(steps[:,:,2].max(),land[:,:,2].max())+.036
    if not (.74<left<1. and 4.9<right<5.4 and .34<near<.7 and 2.7<far<3.2):raise ValueError('Staircase changed')
    decks=[]
    for i,t in enumerate(sl):
        x0,y0,z0=t.min(0)
        x1,y1,z1=t.max(0)
        if i in (0,3):
            areas=[(x0,x1,z0,near),(x0,x1,far,z1),(x0,left,near,far),(right,x1,near,far)]
        else:areas=[(x0,x1,z0,z1)]
        decks.extend(box(*q,y0,y1,floors.rgb[12*i])for q in areas)
    a.packet.parts[222]=solid_boxes(floors,decks)
    heights=[5.13,land[0,:,1].max(),sl[0,:,1].max(),land[1,:,1].max(),sl[3,:,1].max()]
    blocks=[]
    for i,t in enumerate(steps):
        x0,_,z0=t.min(0);x1,_,z1=t.max(0)
        levels=np.linspace(heights[i],heights[i+1],12)
        xs=np.linspace(x0,x1,len(levels))
        if i%2:xs=xs[::-1]
        for j,h in enumerate(levels[1:]):
            start,stop=sorted(xs[j:j+2])
            blocks.append(box(start,stop,z0,z1,h-.31,h,flights.rgb[12*i]*(1 if j%2 else .94)))
    a.packet.parts[227]=solid_boxes(flights,blocks)
    a.notes+=' 依据原两段折返梯和平台边界开楼梯井，四跑斜板改为踏步。'
