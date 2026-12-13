# SPDX-License-Identifier: GPL-3.0-only
"""Apply the R23 revisions to a copy of the linked four-season R22 campus."""
import bpy as b,sys,os
from pathlib import Path
root=Path(__file__).resolve().parent;os.chdir(root);sys.path[:0]=[str(root),str(root/'arena'),str(root/'landmarks')]
import grove,dial_finish,stone_finish
D=b.data
assert not D.collections.get('五山 · 林荫与日常')
grove.run()
print('DIAL',dial_finish.apply(),flush=True)
print('FACADE',stone_finish.apply(),flush=True)
next(o for o in D.objects if o.name.startswith('W83 ·')).data.dof.aperture_fstop=5.6
for sc in D.scenes:sc['五山全校版本']='R23'
txt=D.texts['先读我 · 五山.txt'];txt.from_string(txt.as_string().replace('R22','R23')+'\nR23 • 另见五号楼 W71 / W75、稻香园 W67、体育馆 W59、教四 W63 / W74、图书馆 W65。庭树位置、石材风化、钟面细部与日常停放按外景需要推定。\n')
if os.environ.get('NO_SAVE')!='1':
 dst=root/'build'/'Wushan_M.blend';assert not dst.exists(),dst
 b.context.preferences.filepaths.save_version=0
 b.ops.wm.save_as_mainfile(filepath=str(dst),compress=True)
