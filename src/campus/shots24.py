# SPDX-License-Identifier: GPL-3.0-only
"""Additional exterior positions for physical shot tests. Locations in SCAU project coordinates in metres."""
import bpy
from mathutils import Vector as V
D=bpy.data
newshots=[
 ('西南门 · 侧页校名',(-685.33,-499.93,3.72),(-692.8,-488.69,5.42),34),
 ('西南门 · 校车出发',(-677.83,-506.87,1.77),(-685.93,-485.03,2.74),34),
 ('稻香园 · 屋顶和宿舍',(1254.38,587.19,38.3),(1225,651.61,1.87),35),
 ('稻香园 · 入口瓷砖',(1219.72,633.85,.68),(1216.84,639.88,2.86),44),
 ('稻香园 · 廊下长桌',(1227.65,636.74,.388),(1219.53,642.16,.91),34),
 ('五号楼 · 西面台阶',(-933.07,-25.66,2.88),(-921.76,-21.11,5.53),23),
 ('五号楼 · 门额与斗拱',(-938.36,-21.91,6.54),(-924.01,-21.18,7.04),68),
 ('泳馆 · 树池与车列',(-51.85,-566.2,1.58),(-42.15,-560.85,1.12),43),
 ('泳馆 · 街角',(-81.5,-588.71,14.37),(-16.72,-552.7,6.92),33),
 ('图书馆 · 凹刻',(-482.22,-22.24,1.57),(-484.66,-19.19,1.46),42),
 ('图书馆 · 格窗',(-493.61,-19.49,8.44),(-503.16,2.28,14.62),42),
 ('教四 · 外廊与钟楼',(641.98,-577.4,25.49),(683.03,-559.39,25.93),19.3),
 ('教四 · 圆厅檐口',(715.44,-551.72,21.12),(703.58,-560.68,19.46),44),
 ('老传达室 · 窗与门楣',(-1213.69,55.41,3.74),(-1216.51,59.41,3.81),59),
 ('标本园 · 树梢',(-1207.12,43.48,16.53),(-1216.12,60.12,3.16),39),
 ('西南门 · 粤汉路上空',(-658.01,-536.45,47.58),(-685,-476,4.5),35)]
def apply():
 src=next(i for i in D.objects if i.name.startswith('W83 ·'))
 for j,(name,p,q,lens) in enumerate(newshots,84):
  target='W%02d · '%j
  ob=next((i for i in D.objects if i.name.startswith(target)),None)
  if ob is None:
   ob=src.copy();ob.data=src.data.copy();src.users_collection[0].objects.link(ob)
  ob.name=target+name;ob.data.name=name;ob.location=p;v=V(q)-V(p)
  ob.data.dof.focus_distance=v.length;ob.rotation_euler=v.to_track_quat('-Z','Y').to_euler();ob.data.lens=lens
  ob.data.dof.aperture_fstop=6.3 if v.length>18 else 4.5;ob['近景']=v.length<47;ob['坐标版本']='R24'
