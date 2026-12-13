# SPDX-License-Identifier: GPL-3.0-only
"""Second pass. Open the saved 26a model. Keep the first take in its original file."""
import bpy,sys,time,csv,io,json,os
from pathlib import Path
base=Path(__file__).resolve().parent;root=base.parent
sys.path[:0]=[str(base),str(root/'retake25'),str(root/'journey24'),str(root)]
import takes,pits26,slope26,eaves26,pond26
D=bpy.data
assert Path(D.filepath).name=='Wushan_26a.blend'
out=root/'build'/os.getenv('R26_FILE','Wushan_26b')
assert not out.with_suffix('.blend').exists()
q=json.loads((root/'build/Wushan_26a-report.json').read_text())
s=takes.set_take(3)
for mod in [pits26,slope26,eaves26,pond26]:
 print('APPLY',mod.__name__,time.ctime(),flush=True)
 q[mod.__name__]=mod.apply()
 print('RESULT',str(q[mod.__name__])[:620],flush=True)
D.texts['R26 · 入校与近景.txt'].write('\n复核后补绘檐口、灯座、树池和入水处。粤汉路三人步行检查范围 154–249 帧。\n')
(root/'build'/(out.name+'-report.json')).write_text(json.dumps(q,ensure_ascii=False,indent=1))
(root/'build'/(out.name+'-shots.csv')).write_text(D.texts['镜头表.csv'].as_string(),encoding='utf-8-sig')
for i in (13,22,40,3):takes.set_take(i,go=False)
bpy.context.window.scene=D.scenes['春 · 五山']
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out.with_suffix('.blend')),compress=True)
print('PACKED',time.ctime(),flush=True)
