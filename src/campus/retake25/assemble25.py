# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path
import sys,bpy,json,time,os,csv,io
base=Path(__file__).resolve().parent;root=base.parent;sys.path[:0]=[str(base),str(root/'journey24'),str(root)]
import takes,roof25,walk25,swan25,lotus25,flight25,belts25,traffic25,porch25,lintel25,fabric25,galleries25,ground25,surface25,feathers25
D=bpy.data
def apply():
 filename=os.getenv('R25_FILE','Wushan_25f')
 out=root/'build'/(filename+'.blend');assert not out.exists(),out
 details={}
 for m in [flight25,walk25,roof25,lotus25,swan25,belts25,traffic25,porch25,lintel25,fabric25,galleries25,ground25,surface25,feathers25]:
  print('APPLY',m.__name__,time.ctime(),flush=True)
  details[m.__name__]=m.apply()
  print('RESULT',str(details[m.__name__])[:760],flush=True)
 details['波高倍率']=1.42
 for g in D.node_groups:
  for node in g.nodes:
   if node.name.startswith('涟漪增益 | '):node.inputs[1].default_value=details['波高倍率']
 table=list(csv.reader(io.StringIO(D.texts['镜头表.csv'].as_string())))
 table[0]+=['平移坐标系','镜头修订']
 for i,r in enumerate(table[1:],1):
  assert int(r[0])==i
  if i==1:r[6:9]=[-97,58,-91]
  if i==42:r[6:9]=[-85,83,81]
  note={1:'32.22 → 39.32 mm，全校首帧',42:'37.92 → 32.22 mm，全校末帧',7:'垂直移轴 -0.087',18:'垂直移轴 -0.030'}
  r+=['世界 X / Y / Z' if i in (1,42) else '轨道横移 / 前进 / 世界升降',note.get(i,'')]
 buff=io.StringIO();csv.writer(buff).writerows(table)
 D.texts['镜头表.csv'].from_string(buff.getvalue())
 (root/'build'/(filename+'-shots.csv')).write_text(buff.getvalue(),encoding='utf-8-sig')
 # J07: let the full plaque and lintel sit above the bottom text-safe area.
 for i,shift in [(7,-.087),(18,-.03)]:
  a=takes.getshot(i);print('SHIFT Y',i,a.data.shift_y,shift);a.data.shift_y+=shift
 for i in (13,22,40,2):takes.set_take(i,go=False)
 bpy.context.window.scene=D.scenes['春 · 五山']
 note=D.texts.new('R25 · 校界、步行和湖面.txt')
 note.write('全校游历拍摄修订。运行 takes.py，通过五山面板进入运镜。\nJ01 开始、J42 最后为完整三片校界取景。J05、21、22、28 加入步行。\nJ07 字形及彩梁按照片手工重建，J21 补挑廊，J29/32 衣物与窗帘按户分配。\nJ12 花瓣与花心已换冠，J13、41 胸波和尾波保留在原几何节点内。检修道、周边补植、车流按空间估算。车流动画范围 0 至 258 帧。\n')
 (root/'build'/(filename+'-report.json')).write_text(json.dumps(details,ensure_ascii=False,indent=1))
 bpy.context.preferences.filepaths.save_version=0
 bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
 print('PACKED',time.ctime(),flush=True)
if __name__=='__main__':apply()
