# SPDX-License-Identifier: GPL-3.0-only
"""Stone screens, shallow derivative fitted to the two south panels. No texture or projection mapping."""
import numpy as np
from pathlib import Path
def relief(m,pt,x,side):
 from architecture import palette
 origin=Path(__file__).resolve().parent
 d=np.load(origin/'stage/panels13.npz')
 sign='west' if x<0 else 'east'
 # The returns have no photographic evidence. Do not extrapolate the south iconography there.
 if side:return
 mat='南石屏 · 浅米砂岩'
 palette[mat]=('B78E74',.79,0,'stone')
 z=d[sign].astype('f')*.000077
 h,w=z.shape
 m.g('南石屏 · 西翼' if x<0 else '南石屏 · 东翼')
 p=len(m.verts)
 for j in range(h):
  for i in range(w):
   m.verts.append(pt((i/(w-1)-.5)*6.586,.5914+float(z[j,i]),(.5-j/(h-1))*4.882))
 for j in range(h-1):
  for i in range(w-1):
   a=p+j*w+i
   m.face((a,a+w,a+w+1,a+1),mat,True)
 m.g('端楼石屏与扣件')
