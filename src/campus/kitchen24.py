# SPDX-License-Identifier: GPL-3.0-only
"""Editable roof services and maintenance walk, inferred from the program and footprint."""
import bpy,math,random
from mathutils import Vector as V
from arena.gym import Fabric,FINISH,material
from avenue24 import dust
def apply():
 D=bpy.data;hall=D.objects['启林北 ∙ 稻香园 ∙ 弧面饭堂']
 FINISH.update({'风管铝皮':('a1a5a5',.41,.56),'保温卡箍':('737d7e',.38,.6),'水泥支座':('858179',.76,.01),'防水翻边':('655f59',.75,.07),'雨水篦口':('373e42',.45,.41),'管帽':('c9c9bd',.44,.21),'镀锌龙骨':('7c7f7a',.52,.43)})
 for n in ['风管铝皮','水泥支座','防水翻边','镀锌龙骨']:dust(material(n),.68,42.)
 m=Fabric(hall.users_collection[0]);m.part('稻香园 · 厨房排风和消声箱')
 b=m.box
 for x in [-14.8, 5.94,18.98]:
  cy=7.6 if x>0 else 4.9
  for y in (cy-1.02,cy+.97):
   b(x-1.13,x+1.13,y-.14,y+.14,9.36,9.65,'水泥支座')
  b(x-1,x+1,cy-1.16,cy+1.16,9.65,10.91,'风管铝皮')
  for i in range(11):
   z=9.75+i*.091
   b(x-.81,x+.81,cy-1.23,cy-1.153,z,z+.051,'雨水篦口')
   b(x+.999,x+1.053,cy-.92,cy+.94,z,z+.034,'保温卡箍')
  for k in range(3):
   m.column(x,cy,10.91+.4*k,11.30+.4*k,.44,'镀锌龙骨',28)
   m.column(x,cy,11.29+.4*k,11.335+.4*k,.478,'保温卡箍',28)
  for k in range(5):
   a=k*math.tau/5
   m.column(x+math.cos(a)*.4,cy+math.sin(a)*.4,12.098,12.332,.029,'雨水篦口')
  m.column(x,cy,12.322,12.44,.657,'风管铝皮',28)
  b(x-.44,x+.44,cy+1.15,16.22,9.819,10.617,'风管铝皮')
  b(x-.44,x+.44,15.47,16.22,9.35,9.826,'风管铝皮')
  for i in range(int((15.85-cy)/.76)):
   y=cy+1.412+i*.76
   b(x-.48,x+.48,y-.03,y+.03,9.788,10.652,'保温卡箍')
   if i%3==0:b(x-.53,x+.53,y-.13,y+.13,9.348,9.799,'水泥支座')
 m.part('稻香园 · 屋面检修道与管线')
 for i in range(58):
  x=-18.094+i*.764
  b(x,x+.745,1.15,2.15,9.376,9.407,'水泥支座')
  if i%3==0:b(x,x+.27,2.31,3.02,9.375,9.587,'防水翻边')
 for y in [2.47,2.79]:
  m.rod((-18.3,y,9.685),(25.71,y,9.685),.10,'管帽',16)
  for i in range(23):
   x=-18.18+1.96*i
   m.rod((x,y,9.685),(x+.11,y,9.685),.127,'镀锌龙骨',16)
  for x in [-18.3,25.71]:m.column(x,y,9.326,9.692,.1,'管帽',16)
 for x in [-18.78,-10.28,-1.78,6.72,15.22,23.72]:
  b(x-.022,x+.022,-14.683,21.9,9.371,9.386,'水泥支座')
 for y in [-13.8,-7.93,-2.06,3.81,9.68,15.55]:
  b(-19.97,27.51,y-.017,y+.017,9.371,9.386,'水泥支座')
  for x in [-19.24,26.39]:
   m.column(x,y,9.37,9.39,.22,'防水翻边',24)
   for k in range(-3,4):b(x-.11,x+.11,y+.032*k-.008,y+.032*k+.008,9.388,9.424,'雨水篦口')
 m.flush()
 for o in m.parts:
  o.location+=hall.location;o['依据']='厨房用途推定，机组与管线布置未实测'
 return len(m.parts)
