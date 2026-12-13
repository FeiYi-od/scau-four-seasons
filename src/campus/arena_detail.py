# SPDX-License-Identifier: GPL-3.0-only
"""Sports complex west entrance study. Ground-level photo plates 023 and 024, see sources."""
import bpy,json,random
from pathlib import Path
from math import cos,sin,pi
from arena.gym import Fabric,FINISH,PARASOLS,material
from entrance import typeface,raised_text
D=bpy.data
def badge(m,pt,key):
 for points,tris,rings in json.loads((Path(__file__).resolve().parent/'prep/school_metal.json').read_text()):
  base=[pt(u,v,0.) for u,v in points];high=[pt(u,v,.015) for u,v in points]
  for t in tris:m.face([high[i] for i in t],key)
  i=0
  for n in rings:
   for j in range(n):
    a=i+j;b=i+(j+1)%n;m.face([base[a],base[b],high[b],high[a]],key)
   i+=n
def build(parent):
 FINISH.update({'三馆校绿':('007B49',.27,.23),'三馆标白':('f2f2ea',.3,.16),'三馆锈钢':('723e28',.59,.34),'三馆砂石':('877e74',.82,.015),'三馆石灰':('a09b92',.79,.03),'三馆石浅':('bbb4ac',.7,.02),'三馆石深':('817a73',.75,.06)})
 m=Fabric(parent);m.part('竞赛馆 · 校徽浮雕 A1-01')
 m.rod((101.137,-583.52,18.75),(101.088,-583.52,18.75),1.684,'三馆标白',128)
 badge(m,lambda u,v,t:(101.083-t,-583.52-1.62*u,18.75+1.62*v),'三馆校绿')
 m.part('泳馆 · 入口石阶与指示字')
 # Angular planter and cut-metal lettering, on the plaza adjoining the competition entry.
 m.box(47.78,56.3,-548.32,-547.1,.084,.469,'烟灰粉末钢')
 m.box(47.9,56.16,-548.26,-547.16,.47,.535,'三馆砂石')
 m.box(48.09,55.93,-547.906,-547.809,.534,.606,'烟灰粉末钢')
 font=typeface(False)
 raised_text(m,'华南农业大学体育馆',(51.995,-547.84,.968),0,.786,'三馆标白',font,.052,7.61)
 if font and not font.users:D.fonts.remove(font)
 for j in range(5):
  m.box(38.31,47.7,-548.42+.36*j,-548.062+.36*j,.083,.228+.128*j,'三馆石灰')
  m.box(38.304,47.704,-548.456+.36*j,-548.17+.36*j,.221+.128*j,.239+.128*j,'三馆石浅')
 m.box(38.31,47.7,-546.622,-543.09,.078,.757,'三馆石灰')
 for i in range(12):m.box(38.456+.782*i,38.473+.782*i,-546.622,-543.09,.756,.759,'烟灰粉末钢')
 m.box(36.23,38.31,-548.43,-543.08,.013,.77,'三馆锈钢')
 m.box(36.38,38.19,-548.26,-543.14,.767,.789,'地被')
 # Bridge paving measured on the mesh, with narrow aggregate jointing.
 rng=random.Random(226)
 m.part('三馆 · 连桥水磨石与伸缩缝')
 for x in range(43):
  for y in range(12):
   x1=44.93+x*1.197;y1=-568.291+y*.673
   m.box(x1,x1+1.19,y1,y1+.666,5.211,5.233+rng.uniform(-.001,.001),rng.choices(['三馆石灰','三馆石浅','三馆石深'],[22,3,1])[0])
 for x in [50.38,59.48,82.26,91.4]:
  m.box(x,x+.063,-568.22,-560.34,5.233,5.238,'烟灰粉末钢')
 m.part('三馆 · 地面分格与导排')
 for i in range(23):
  x=40+1.2*i
  if x<58.15:
   for j in range(17):
    y=-559.21+j*.6
    m.box(x,x+1.192,y,y+.593,.001,.107+rng.uniform(-.001,.001),rng.choices(['三馆石灰','三馆石浅','三馆石深'],[22,3,1])[0])
 for x in (57.57,80.83):
  m.box(x,x+.167,-557.12,-517.15,.02,.116,'烟灰粉末钢')
  for j in range(850):
   y=-557.11+j*.047;m.box(x,x+.162,y,y+.021,.116,.123,'机组浅灰')
 m.part('树伞 · 环灯与连接螺栓')
 for i,(x,y) in enumerate(PARASOLS):
  z=7.46 if i<10 else 7.81
  for low,high,R,t in [(z,z+.072,.431,'封檐板'),(z+.072,z+.305,.396,'三馆标白'),(z+.305,z+.38,.429,'烟灰粉末钢')]:
   m.column(x,y,low,high,R,t,32)
  m.column(x,y,.108,.165,.41,'封檐板',24)
  for j in range(8):
   a=j*pi*.25;m.column(x+.34*cos(a),y+.34*sin(a),.165,.211,.033,'烟灰粉末钢',6)
 m.flush()
 for key in ['三馆石灰','三馆石浅','三馆石深','三馆砂石','三馆锈钢']:
  from finish import texture
  texture(material(key),.24,1.17)
