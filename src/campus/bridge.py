# SPDX-License-Identifier: GPL-3.0-only
"""Ningyin Lake, western pedestrian bridge 693383709.
Map endpoints include approach paths. Separate these from the high single arch.
A measured profile is not available. All inferred dimensions are in metres.
"""
from archkit import Build,palette
from math import cos,sin,acos,pi,sqrt
from random import Random
from mathutils import Vector
import bpy
D=bpy.data
def section(name,parent):
 c=D.collections.new(name);parent.children.link(c);return c
def shift(obs,g,p):
 for ob in obs:
  for c in list(ob.users_collection):c.objects.unlink(ob)
  g.objects.link(ob);ob.location+=p

CENTER=Vector((-576.812,335.4524,0))
GAZEBO=Vector((-559.4,325.4,0))
WIDTH=3.64
H=5.44
A=15.29
SPAN=5.84
BASE=.062
def rise(x):
 return BASE+.5*H*(1+cos(pi*min(abs(x)/A,1)))
def ceiling(x):
 return -.587+4.96*sqrt(max(0,1-(x/SPAN)**2))
def install(common):
 m=Build('宁荫湖西 · 过水步桥');g=section('05　宁荫湖 · 单孔拱桥',common)
 rand=Random(693383709)
 mats=['香灰条石','青灰条石','雨淋浅石','拱券石','阴湿石','拱腹','旧石缝','步道糙石']
 for name,c in zip(mats,['B3B5AF','A6A9A5','C6C7BF','ACAEA5','676E62','959C96','7D8077','CDCCC3']):palette[name]=(c,.812,0,'stone')
 def stone():return rand.choices(mats[:4],[33,13,27,17])[0]
 # Rings proceed west to east, looking from east. Cross section is counterclockwise in y,z.
 def rib(x,y0,y1,lo,hi):return [(x,y0,lo),(x,y1,lo),(x,y1,hi),(x,y0,hi)]
 def strip(a,b,y0,y1,low,high,mat,n=1):
  m.skin([rib(x,y0,y1,low(x),high(x)) for x in [a+(b-a)*j/n for j in range(n+1)]],mat,False,True,True)
 W=WIDTH*.5
 m.g('拱腹与台身')
 xs=[-A+(A-SPAN)*j/59 for j in range(59)]+[-SPAN*cos(j*pi/100) for j in range(101)]+[SPAN+(A-SPAN)*j/59 for j in range(1,60)]
 m.skin([rib(x,-W+.04,W-.04,ceiling(x) if abs(x)<=SPAN else -.59,rise(x)-.196) for x in xs],mats[5],False,True,True)
 for side in [-1,1]:
  m.box(side*(SPAN+A)/2,0,-.973,A-SPAN,WIDTH-.08,.782,mats[4])
  # Masonry of the spandrel, split at bed joints. Each stone follows the extrados.
  m.g('砌石拱肩',.002)
  for k in range(19):
   z1=-.593+k*.328;z2=z1+.323
   if z1+.095>rise(0):continue
   inn=(SPAN+.37)*sqrt(max(0,1-((z1+.587)/5.31)**2))
   out=A*acos(max(-1,min(1,2*(z1+.086-BASE)/H-1)))/pi
   left=max(inn,.003)
   while left<out-.019:
    end=min(out,left+rand.uniform(.63,1.295))
    if out-end<.119:end=out
    for face in [-1,1]:
     y=face*(W+rand.uniform(-.012,.006))
     strip(*sorted((side*(left+.003),side*(end-.003))),y-.047,y+.047,lambda x:z1,lambda x:min(z2,rise(x)-.062),mats[4] if k==0 else stone(),3)
    left=end
  m.g('桥面接坡')
  end=19.49 if side<0 else 27.642
  m.box(side*(A+end)/2,0,.002,end-A+.008,WIDTH,.12,mats[7])
 # Stone barrel and radial voussoirs, including individual returns into the tunnel.
 m.g('楔形拱券',.003)
 for q in range(39):
  a=pi*q/39+.0008;b=pi*(q+1)/39-.0008
  for y0,y1 in [(-W-.082,-W+.397),(-W+.401,W-.401),(W-.397,W+.082)]:
   m.skin([[(r*cos(t),y,-.587+h*sin(t)) for y,r,h in [(y0,SPAN+.393,5.36),(y1,SPAN+.393,5.36),(y1,SPAN-.009,4.951),(y0,SPAN-.009,4.951)]] for t in [a,b]],stone(),False,True,True)
 # Treads beside a smooth central wheeling strip. Cut levels by inverting the arch profile.
 m.g('阶面与中推道',.003)
 for side in (-1,1):
  for k in range(34):
   l=A*acos(2*k/34-1)/pi;r=A*acos(2*(k+1)/34-1)/pi
   a,b=sorted((side*l,side*r))
   for edge in (-1,1):
    m.box((a+b)/2,edge*.951,BASE+.16*(k+1)-.185,b-a-.001,1.361,.37,rand.choice([mats[7],mats[7],mats[2]]))
  for k in range(36):
   a,b=sorted((side*A*k/36,side*A*(k+1)/36))
   strip(a,b,-.273,.273,lambda x:rise(x)-.215,lambda x:rise(x)+.042,mats[7],5)
 # Closed lower wall, pierced rail and square caps. Form continuous curved arrises.
 m.g('曲栏与望柱',.004)
 N=24
 for edge in [-1,1]:
  y=edge*(W-.108)
  for j in range(N+1):
   a=A*(2*j/N-1);b=a+2*A/N
   m.box(a,y,rise(a)+.401,.209,.224,1.226,stone())
   m.box(a,y,rise(a)+1.027,.238,.253,.068,mats[2])
   if j==N:continue
   for lo,hi,w in [(-.218,.138,.31),(.116,.572,.166),(.558,.622,.21),(.856,.958,.186)]:
    strip(a+.001,b-.001,y-w/2,y+w/2,lambda x:rise(x)+lo,lambda x:rise(x)+hi,stone(),8)
   if j in (2,7,11,13,17,22):m.box((a+b)/2,y,rise((a+b)/2)+.737,.081,.092,.265,mats[1])
 # Apron at the east-end path runs to the north-facing pavilion opening.
 m.g('亭前引道',.003)
 x0=GAZEBO.x-CENTER.x
 for j in range(14):
  m.box(x0,-1.778-j*.48,.024,1.822,.477,.09,mats[7])
 obs=m.finish()
 for o in obs:o['依据']='华农宁荫湖介绍、校园手绘图、zengsx 桥亭照片、OSM 693383709。桥高及亭址估计。'
 shift(obs,g,CENTER)
 return obs
