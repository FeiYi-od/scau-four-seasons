# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path
import os,numpy as np,bpy as b
t=Path(os.environ.get('T','.'))
d=b.data.objects['五山地貌 · DSM 滤波与场坪修正'].data
m=np.empty(len(d.polygons),'i');d.polygons.foreach_get('material_index',m)
print(len(m),np.bincount(m),[k.name for k in d.materials])
assert len(m) in (1779*1139,1779*1139*2)
np.savez_compressed(t/'baselines'/'paint.npz',m=m.astype('uint8'))
