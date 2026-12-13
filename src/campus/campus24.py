# SPDX-License-Identifier: GPL-3.0-only
"""R24, linked campus. Rebuild against the R23 M step with the colocated source directory."""
import os,sys,bpy,json,csv
from pathlib import Path
root=Path(__file__).resolve().parent;os.chdir(root)
sys.path[:0]=[str(root),str(root/'arena'),str(root/'landmarks')]
import avenue24,underfoot24,people24,glass24,branch24,bus24,historic24,shots24
D=bpy.data
assert all(sc.get('五山全校版本')=='R23' for sc in D.scenes)
def run():
 import road24;road24.apply();group=avenue24.apply();bus24.apply();ornament=underfoot24.apply()
 shots24.apply()
 assert branch24.apply()==3
 glass=glass24.apply()
 roof=historic24.apply()
 if os.getenv('SCOUT')!='1':
  import canopy24
  canopy24.apply()
 rows=people24.apply()
 assert len(rows)==63 and max(abs(v) for row in rows for v in row[3:])<.003
 dest=root/'build'
 with (dest/('ground-'+os.getenv('TARGET','N')+'.csv')).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.writer(f);w.writerow(['人物','修改前负X脚底偏差 m','修改前正X脚底偏差 m','修改后负X脚底偏差 m','修改后正X脚底偏差 m']);w.writerows(rows)
 group['对照依据']='西南门立面、落客区与校巴来自校方公开影像。街树种类和列数、停靠动作、铺装、班次组合为视觉推定。'
 for sc in D.scenes:sc['五山全校版本']='R24'
 txt=D.texts['先读我 · 五山.txt'];txt.from_string('五山 R24    W01–W99  /  W00 环飞\nW84–W99 新增西南门、饭堂、五号楼、游泳馆、图书馆、教四、老传达室机位。\n运行 wushan_panel.py 后，可在 N 面板的五山页签切换季节、天气和镜头。\n先前版本的修订记录如下。\n\n'+txt.as_string())
 out=dest/('Wushan_'+os.getenv('TARGET','N')+'.blend');assert not out.exists(),out
 bpy.context.preferences.filepaths.save_version=0
 bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
 print('READY',out,flush=True)
if __name__=='__main__':run()
