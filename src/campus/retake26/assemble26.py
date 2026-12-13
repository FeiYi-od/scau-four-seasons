# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path
import sys,bpy,json,time,os,csv,io
base=Path(__file__).resolve().parent;root=base.parent;sys.path[:0]=[str(base),str(root/'retake25'),str(root/'journey24'),str(root)]
import takes,axis26,lotus26,facade26,plumbing26,avenue26
D=bpy.data
def apply():
 filename=os.getenv('R26_FILE','Wushan_26a');out=root/'build'/(filename+'.blend');assert not out.exists(),out
 details={}
 for m in [axis26,avenue26,facade26,lotus26,plumbing26]:
  print('APPLY',m.__name__,time.ctime(),flush=True)
  details[m.__name__]=m.apply();print('RESULT',str(details[m.__name__])[:740],flush=True)
 table=list(csv.reader(io.StringIO(D.texts['镜头表.csv'].as_string())))
 row=table[3];assert int(row[0])==3 and len(row)==13
 q=details['axis26'];row[5]='西南门内 · 棕榈道';row[6:9]=[round(e-s,5) for s,e in zip(q['start'],q['end'])];row[11]='世界 X / Y / Z';row[12]='从校巴侧面驶入粤汉路，26.4 mm'
 buff=io.StringIO();csv.writer(buff).writerows(table)
 D.texts['镜头表.csv'].from_string(buff.getvalue())
 (root/'build'/(filename+'-shots.csv')).write_text(buff.getvalue(),encoding='utf-8-sig')
 for i in (13,22,40,3):takes.set_take(i,go=False)
 bpy.context.window.scene=D.scenes['春 · 五山']
 note=D.texts.new('R26 · 入校与近景.txt')
 note.write('运行文本块 takes.py，打开 N 侧栏的五山，切换 42 条镜头。J03 沿粤汉路北行，真实相机位移 15.43 米，步行与车轮可分层修改。J06、07 西廊增加实体砖、上亮和彩绘。J12 和 13 湖面修订叶片、花被及透光。J29、32 屋面附加设备接管与积灰。铺装与设备位置为估算。')
 (root/'build'/(filename+'-report.json')).write_text(json.dumps(details,ensure_ascii=False,indent=1))
 bpy.context.preferences.filepaths.save_version=0
 bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
 print('PACKED',time.ctime(),flush=True)
if __name__=='__main__':apply()
