# SPDX-License-Identifier: GPL-3.0-only
"""Display-only period flag texture. No dependency from the mosaic edition."""
import numpy as np
def draw():
    v,u=np.mgrid[0:512,0:768]
    x=u-768*.4;y=v-256
    red=(np.hypot(x,y)<.30*512)|(np.cos(np.arctan2(y,x)*16)>0)
    return np.where(red[:,:,None],[173,28,48],[242,236,222])
