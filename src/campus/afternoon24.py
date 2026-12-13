# SPDX-License-Identifier: GPL-3.0-only
"""Wushan R24. Exterior photography and secondary fixes verified against the N study."""
import os,sys,csv,bpy,math,random
from pathlib import Path
from mathutils import Vector as V
import numpy as np
root=Path(__file__).resolve().parent;os.chdir(root)
sys.path[:0]=[str(root),str(root/'arena'),str(root/'landmarks')]
import panel24,people24,avenue24
D=bpy.data
def camera(i):
 return next(o for o in D.objects if o.name.startswith('W%02d · '%i))
def dial(i,season='春',angle=0,ev=0):
 o=camera(i)
 o[season+'季天光偏转']=float(angle);o[season+'季曝光补偿']=float(ev)
def light():
 for sc in D.scenes:
  sc.world['五山_基准角度']=sc.world.node_tree.nodes['Mapping'].inputs['Rotation'].default_value.z
 # 28° sun on the SW facing quarter. Azimuth relative to +X is approx. -147°.
 for k in (21,56,71,75,89,90):dial(k,'春',131,-.35 if k in (89,90) else -.19)
 for k in (59,91,92):dial(k,'夏',120,-.65 if k!=92 else -.36)
 for k in (67,87,88,86):dial(k,'春',0,(-.08 if k==67 else -.4) if k!=86 else -.15)
 for k in (57,78,95):dial(k,'春',0,-.25)
 for k in (70,84,85):dial(k,'秋',0,.19)
 for k in (83,97,98):dial(k,'冬',0,-.17)
 # Keep both the roof and the steps in the same field.
 cam=camera(62)
 cam.location=V((665.26,-556.89,12.37))
 delta=V((700.44,-567.26,16.69))-cam.location
 cam.rotation_euler=delta.to_track_quat('-Z','Y').to_euler();cam.data.dof.focus_distance=delta.length;cam.data.lens=24.6
 dial(62,'春',129,-.10)
 camera(75).data.lens=23.7;camera(75).data.shift_y=.016
 camera(83).data.lens=31.5;camera(83).data.shift_y=-.014
 camera(95).data.lens=18.1;camera(95).data.shift_y=.012
 camera(70).data.shift_y=.035;camera(70).data.lens=29.4
 camera(57).location.z+=.32
 camera(57).data.shift_y=-.019
 camera(88).data.lens=37.
 camera(88).data.shift_x=.037
 # The red hall is now sunlit. Retain a weak fill rather than front illumination.
 D.objects['五号楼 · 反光面'].data.energy=320.
 D.texts['wushan_panel.py'].from_string((root/'panel24.py').read_text())
 for sc in D.scenes:
  panel24._exposure(sc,sc.camera)
def edge():
 dem=np.load(root/'build/relief.npy',mmap_mode='r')
 rnd=random.Random(811299);u=rnd.uniform
 total=0
 for i in range(3):
  mesh=D.objects['旧园 · 蕨群 '+str(i)].data
  for v in mesh.vertices:
   if v.co.x>-1214.83:
    x,y=rnd.choice([(-1217.7,64.46),(-1220.31,63.15),(-1214.21,55.71),(-1222.,58.32),(-1220.24,53.64)])
    x+=u(-.7,.7);y+=u(-.72,.72)
    v.co=(x,y,avenue24.soil(x,y,dem)-.064);total+=1
  mesh.update()
 print('FERNS',total,flush=True)
 # Stagger visitors walking past the front of the building. Refit feet below ankles.
 foot=people24._floors();rows=[]
 for j,x,y,z,a in [(8,-930.84,-20.12,.71,1.08),(9,-931.83,-19.04,.76,1.33),(3,1222.89,635.67,-1.60,-1.19)]:
  o=D.objects['城中 · 路人.%03d'%j];o.location=x,y,z;o.rotation_euler.z=a
  o.data=o.data.copy();v=people24._verts(o.data)
  if j!=3:
   # Separate shoe positions while smoothly distributing stride below the pelvis.
   h=v[:,2];A=people24._smooth((v[:,0]+.024)/.048)*2-1
   footY=[v[(h<.135)&(v[:,0]*k>0),1].mean() for k in [-1,1]]
   r=.215-(footY[1]-footY[0])*.5
   if footY[1]<footY[0]:r=-.215-(footY[1]-footY[0])*.5
   v[:,1]+=A*r*(1-people24._smooth((h-.131)/.711))-.064*people24._smooth((h-.84)/.93)
  people24._contact(o,v,foot,True)
  o.data.vertices.foreach_set('co',np.asarray(v,'f').ravel());o.data.update()
  dist=people24._contact(o,people24._verts(o.data),foot)
  print('WALK',o.name,dist,flush=True);assert max(map(abs,dist))<.003
  rows.append((o.name,*dist))
 return rows
def save():
 import cycle24,ornament24,kitchen24,frieze24
 assert all(sc['五山全校版本']=='R24' and '五山_基准角度' not in sc.world for sc in D.scenes)
 rows=edge();light();ornament24.apply();kitchen24.apply();frieze24.apply()
 bikes=cycle24.apply()
 with (root/'build'/'cycles-P.csv').open('w',encoding='utf-8-sig',newline='') as fp:
  w=csv.writer(fp);w.writerow(['名称','调整前轮一 m','调整前轮二 m','调整后轮一 m','调整后轮二 m','调整后脚撑 m']);w.writerows(bikes)
 with (root/'build'/'ground-P.csv').open('w',encoding='utf-8-sig',newline='') as fp:
  w=csv.writer(fp);w.writerow(['复调行人','负X脚底偏差 m','正X脚底偏差 m']);w.writerows(rows)
 txt=D.texts['先读我 · 五山.txt']
 txt.from_string('R24 · 取景修订    使用内置 wushan_panel.py 切换机位并同步曝光和拍摄光向。\n五号楼与泳馆增加侧光拍摄预设。选择原四景或 W00 可恢复相应季节的原始天光。\n\n'+txt.as_string())
 out=root/'build/Wushan_P.blend';assert not out.exists()
 bpy.context.preferences.filepaths.save_version=0
 bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
 print('READY',out,flush=True)
if __name__=='__main__':save()
