# SPDX-License-Identifier: MIT
"""Replace the projected overpass with a low timber walk around the island.
See South / ruting.md, conflict with OSM bridge way/693481411.
"""
import numpy as np
from common import load
from seams import fall
from authored import Part,normals,linear

def station(p,x,z):
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
    dist=np.full(x.shape,np.inf)
    u=np.zeros(x.shape)
    for i,((x0,z0),(x1,z1)) in enumerate(zip(p,p[1:])):
        dx,dz=x1-x0,z1-z0
        t=np.clip(((x-x0)*dx+(z-z0)*dz)/(dx*dx+dz*dz),0,1)
        d=np.hypot(x-x0-t*dx,z-z0-t*dz)
        u=np.where(d<dist,s[i]+t*(s[i+1]-s[i]),u)
        dist=np.minimum(dist,d)
    return dist,u

def island(item,apron,hut):
    way,=[w for w in load('base')['roads'] if w['id']==693481411]
    old=np.array(way['xy'])*[1,-1]
    if way['length_m']!=78.21 or way['width_m']!=2.3:raise ValueError('Resurvey bridge')
    # A tangent diversion just north of the original stone apron clears
    # the bay. Both banks and their paths remain at surveyed coordinates.
    p=np.vstack([old[:6],[-364.2,450.9],[-360.42,448.77],[-357.25,448.45],
        [-354.21,449.14],[-350.66,452.06],old[9:]])
    delta=np.diff(p,axis=0)
    lengths=np.linalg.norm(delta,axis=1)
    s=np.r_[0,np.cumsum(lengths)]
    side=delta[:,[1,0]]*[-1,1]/lengths[:,None]
    corners=side[:-1]+side[1:]
    corners/=np.sum(corners*side[1:],axis=1)[:,None]
    side=np.vstack([side[0],corners,side[-1]])
    def level(t):
        return np.interp(t,[0,6,17,30,s[7],s[9],s[-1]-23,s[-1]-10,s[-1]-3,s[-1]],
            [-9.36,-9.62,-10.56,-11.04,-11.313,-11.313,-10.96,-9.93,-8.71,-8.85])
    def grade(x,z,y):
        d,t=station(p,x,z)
        k,h=station(old,x,z)
        wet=fall((4.6-d)/2.65)*fall(t/3.6)*fall((s[-1]-t)/2.6)
        a=y+np.minimum(0,level(t)-.215-y)*wet
        # Retire only the high berm of the previous overpass.
        u=fall((4.6-k)/2.5)*fall(h/4)*fall((78.21-h)/4)
        a+=np.minimum(0,level(h*s[-1]/78.21)-.255-a)*u
        return apron(x,z,a)
    def mask(v,source,c):
        base=hut(v,source,c)
        if c is None and source=='wall-ground':
            x,y,z=v.mean(1).T
            d,_=station(old,x,z)
            base|=(d<3.42)&(y< -6.75)&(y> -20.2)
        return base
    # Stable ground face addresses in the signed survey, before WSP tiling.
    item.withdraw=[(667928,668815,[181,173,153]),(670113,670378,[119,124,124]),(670379,670606,[181,187,180])]
    item.grade=grade
    item.mask=mask
    item.notes='原亭与台基来自 R79。游戏按南区儒亭冲突记录重建 way/693481411 低栈道，原路两端不变，亭前避让柱网。此为通行设计，不是测绘实录。'
    deck=[];skin=[];tones=[];rail=[];rgb=[]
    rng=np.random.default_rng(693481411)
    def quad(batch,a,b,c,d):
        batch.extend([[a,b,c],[a,c,d]])
    for i,total in enumerate(lengths):
        def q(f,lift,across):
            x,z=p[i]+delta[i]*f+across*(side[i]*(1-f)+side[i+1]*f)
            return [x,level(s[i]+total*f)+lift,z]
        def beam(a,b,x0,x1,lo,hi,color,out=skin,ink=tones):
            u,v,w,t=[q(f,hi,x) for f,x in [(a,x0),(a,x1),(b,x1),(b,x0)]]
            e,f,g,h=[q(m,lo,x) for m,x in [(a,x0),(a,x1),(b,x1),(b,x0)]]
            quad(out,u,v,w,t)
            quad(out,f,e,h,g)
            quad(out,u,e,f,v);quad(out,v,f,g,w)
            quad(out,w,g,h,t);quad(out,t,h,e,u)
            ink.extend([color]*2+[color*.55]*2+[color*.79]*8)
        quad(deck,q(0,0,-1.15),q(0,0,1.15),q(1,0,1.15),q(1,0,-1.15))
        beam(0,1,-1.123,1.123,-.208,-.034,linear([73,53,38]))
        count=round(total/.186)
        for j in range(count):
            x=(j+.012)/count;y=(j+.988)/count
            beam(x,y,-1.15,1.15,-.055,0,linear([159,115,79])*rng.uniform(.81,1.12))
        # Keep the platform edge open at the temple and landings.
        for sign in [-1,1]:
            if sign==1 and 6<=i<=10:continue
            a,b=sign*1.092,sign*1.15
            beam(0,1,min(a,b),max(a,b),-.045,.094,linear([102,80,61]))
            if i in (0,len(lengths)-1):continue
            posts=max(1,round(total/2.23))
            for j in range(posts):
                f=j/posts
                a,b=sorted([sign*.887,sign*1.042])
                beam(f,f+.157/total,a,b,-2.24,-.20,linear([98,92,78]),rail,rgb)
    for label,t,colors,key in [('亲水步桥 · 防滑木板与缘木',skin,tones,'deck'),('亲水步桥 · 暗色桩脚',rail,rgb,'piles')]:
        t=np.array(t)
        source='way.693481411.'+key
        item.extra.append(Part(source,label,t,normals(t),np.array(colors)))
        item.packet.source[source]=dict(source='way/693481411 / south/ruting.md',collection='游戏整合 · 低栈道')
    item.add('walk',np.array(deck),True)
    item.anchor('west','儒亭 · 西岸栈道',[-382.8,-9.56,472.355],[-376.7,-9.41,461.79])
    item.anchor('east','儒亭 · 东岸栈道',[-329.05,-9.27,460.68],[-343.3,-9.71,455.69])
