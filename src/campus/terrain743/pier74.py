# SPDX-License-Identifier: GPL-3.0-only
"""Actual bridge piers and cap beams vs the top of every carriageway.
Uses XY intersections between the sloped triangles and the footprints of the blocks."""
from approaches import *
def pillars(folder,save=True):
 piers=json.loads(Path('model/pierIndex.json').read_text());blocks=[];code=[]
 for key,(start,n) in piers.items():
  p=np.load(folder/('span_'+key+'.npz'))['p']
  assert start+16*n==len(p),(key,len(p),start,n)
  b=p[start:].astype('d').reshape(-1,8,3)
  blocks.append(b);code.extend([(int(key),int(j%n),'柱' if j<n else '帽梁')for j in range(2*n)])
 blocks=np.vstack(blocks)
 a=targets(folder)
 below=ground_for(blocks,folder)
 pairs=[]
 for q in [a,below]:
  rows=overlap(q,blocks,limit=4.5,margin=.0005,buffer=.001)
  for k,id,x,y,z,h in rows:
   if id==code[k][0]:continue
   pairs.append([*code[k],id,x,y,z,h])
 print('pier/cap',len(blocks)//2,'conflict',len(pairs))
 for item in pairs[:12]:print(*item)
 if save:
  with open(folder/'支柱检查.csv','w',encoding='utf-8-sig')as f:
   w=csv.writer(f);w.writerow(['桥段','顺序','构件','受影响路段','X','Y','顶距','底距']);w.writerows(pairs)
 return pairs
if __name__=='__main__':pillars(Path(sys.argv[1]))
