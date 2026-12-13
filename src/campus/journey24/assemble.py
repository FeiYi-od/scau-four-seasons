# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path
import bpy,sys,os,math,hashlib,json
base=Path(__file__).resolve().parent;root=base.parent
sys.path[:0]=[str(base),str(root)]
from dolly import D,prepare,camera,shots
import busmotion,walkmotion,takes
def make():
 out=root/'build'/'Wushan_Journey.blend'
 assert not out.exists(),out
 for s in D.scenes:
  prepare(s,'negative',1920,16)
  s.render.filepath='//游历输出/'
  s['五山来信']='42 段 / 5472 帧 / 24 fps / 03:48'
  s.render.image_settings.compression=15
 spring=D.scenes['春 · 五山'];bpy.context.window.scene=spring
 busmotion.animate(spring,5,160);walkmotion.animate(spring,6,52,195)
 for i,d in shots.items():
  s=D.scenes['春夏秋冬'[d['season']]+' · 五山']
  ob,pose=camera(s,d,True)
  ob['拍摄季节']=s.name[0];ob['取景参照']=d['station']
  ob['素材首帧']=d['local'];ob['素材末帧']=d['local']+d['count']-1
  ob['全片首帧']=d['start']+1;ob['全片末帧']=d['start']+d['count']
  ob['天光角度']=float(s.world.node_tree.nodes['Mapping'].inputs[2].default_value.z)
  ob['曝光 EV']=float(s.view_settings.exposure)
  ob['启用水域']='ningyin' if i in (12,13,14) else 'hongze' if i in (39,40,41) else 'off'
  ob.data.dof.aperture_blades=9
  print('TAKE',ob.name,ob['全片首帧'],ob['全片末帧'],flush=True)
 for i in (13,22,40,2):takes.set_take(i,go=False)
 for f in ['takes.py','镜头表.csv']:
  D.texts.new(f).write((base/f).read_text(encoding='utf-8-sig'))
 txt=D.texts['先读我 · 五山.txt']
 txt.from_string('《五山来信》    四季游历    03′48″  /  24 fps\n\n在文本编辑器运行 takes.py，打开 3D 视图侧栏 N → 五山 → 游历镜头。J01 至 J42 使用独立的素材帧范围。按空格预演选中镜头。\n整片剪辑次序及时间请见镜头表.csv。切换普通 W 镜头和天气用 wushan_panel.py。\n\n'+txt.as_string())
 bpy.context.preferences.filepaths.save_version=0
 bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
 print('SAVED',out,flush=True)
if __name__=='__main__':make()
