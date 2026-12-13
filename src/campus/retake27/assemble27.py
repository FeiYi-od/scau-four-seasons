# SPDX-License-Identifier: GPL-3.0-only
"""Work from a clean copy of 26b. Save a separate fully editable model."""
from pathlib import Path
import bpy,json,os,sys,time
base=Path(__file__).resolve().parent;root=base.parent
sys.path[:0]=[str(base),str(root/'retake26'),str(root/'retake25'),str(root/'journey24'),str(root)]
import flower27,pads27,swan27,water27,takes
D=bpy.data
def main():
 assert Path(D.filepath).name=='Wushan_26b.blend'
 stem=os.getenv('R27_FILE','Wushan_27a')
 out=root/'build'/stem
 assert not out.with_suffix('.blend').exists()
 data={}
 for module in [flower27,pads27,swan27,water27]:
  print('APPLY',module.__name__,time.ctime(),flush=True)
  data[module.__name__]=module.apply()
  print('STATS',str(data[module.__name__])[:310],flush=True)
 if os.getenv('REWORK'):
  import importlib
  for name in os.environ['REWORK'].split(','):
   data[name]=importlib.import_module(name).apply()
   print('REWORK',name,str(data[name])[:210],flush=True)
 for i in (3,22,41,12):takes.set_take(i,go=False)
 bpy.context.window.scene=D.scenes['夏 · 五山']
 note=D.texts.new('R27 · 宁荫与洪泽.txt')
 note.write('当前镜头 J12，运行文本块 takes.py 打开 N 侧栏的五山运镜菜单。J12、J13 共用宁荫湖莲塘。莲叶、花被和花托沿原有花梗与动画建模。J13、J41 检查两处水鸟。各湖表面的浸水节点可以调整波纹。莲花品种、花期与局部株位属场景推测。局部水面采用解析波形。另备 B12 · 从花心到水面。选好 J12 后改用此摄像机，从第 21 帧播放至第 116 帧。它和 J13 切换时有动作跳变，未排入正片。')
 out.with_name(stem+'-report.json').write_text(json.dumps(data,ensure_ascii=False,indent=1))
 out.with_name(stem+'-shots.csv').write_text(D.texts['镜头表.csv'].as_string(),encoding='utf-8-sig')
 bpy.context.preferences.filepaths.save_version=0
 bpy.ops.wm.save_as_mainfile(filepath=str(out.with_suffix('.blend')),compress=True)
 print('PACKED',out,time.ctime(),flush=True)
if __name__=='__main__':main()
