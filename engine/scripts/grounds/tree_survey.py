# SPDX-License-Identifier: MIT
"""Take a local backdrop sample of the original R78 forest pack.
Input is web/source/web/assets/forest.gz. Y-up in game, -north on Z.
No coordinates inside the playable gates. Those use matching contact IDs.
"""
import gzip,json,struct,sys
from pathlib import Path
heights=[10.5,12.8,9.5,8.6,15.4,13,8.5,8,11]
widths=[4.2,6.4,4.9,4.3,2.9,3,3.7,3.9,4.25]
trees=[]
for x,y,z,t,_,w,d,h,_ in struct.iter_unpack('<hhh6B',gzip.decompress(Path(sys.argv[1]).read_bytes())):
    x=x/10;z=-y/10
    if (x-142)**2+(z-490)**2>215**2:continue
    if 83<=x<=201 and 449<=z<=578:continue
    if 502<z<594 and x<320:continue
    t=t%16
    trees.append([x,z,t,round(widths[t]*(w+d)/220,2),round(heights[t]*h/110,2)])
target=Path(sys.argv[2])
target.parent.mkdir(exist_ok=True,parents=True)
target.write_text(json.dumps(sorted(trees),separators=(',',':'))+'\n')
print(len(trees),'backdrop trees')
