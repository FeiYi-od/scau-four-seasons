# SPDX-License-Identifier: GPL-3.0-only
"""R09. Use CHMv2 as a spatial prior, preserving observed trees and foreground exclusions."""
from studio import *
class Estimate:
 def __init__(self):
  ds=np.load(root/'research/crown/crown.npz')
  self.hm=ds['h']*.1;self.x0=float(ds['x'][0]);self.y0=float(ds['y'][0])
 def get(self,x,y):
  ix=round(x-self.x0);iy=round(self.y0-y)
  if not (6<=ix<self.hm.shape[1]-6 and 6<=iy<self.hm.shape[0]-6):return 0.,0.,0.
  p=self.hm[iy-5:iy+6,ix-5:ix+6]
  return p[4:7,4:7].mean(),p[1:-1,1:-1].max(),p.mean()
estimate=Estimate()
def revise(common):
 trees=D.collections['06　常绿乔木 · 链接网格']
 seeds=json.loads((root/'stage/grove.json').read_text())
 sizes={(round(x,1),round(y,1)):h for x,y,h in seeds}
 r=random.Random(609);stats=[0,0,0];remove=[]
 for o in list(trees.objects):
  x,y,z=o.location;key=(round(x,1),round(y,1))
  if key not in sizes:continue
  old=sizes[key];centre,high,mean=estimate.get(x,y)
  # Water margins, hand-authored seasonal stands and historic-site focal areas are separate.
  if x<-788 and -236<y<-172:continue
  if min(hypot(x-X,y-Y) for X,Y in [(-491,-199),(-460,221),(-134,-540),(-821,-209)])<62:continue
  # One-pixel errors shouldn't remove planted avenues. Only thin wider gaps.
  if high<3.2 and mean<1.7 and r.random()<.73:
   remove.append(o);stats[0]+=1;continue
  support=.65*high+.2*centre+.15*mean
  proposed=old*.32+.68*max(4.6,support)
  ratio=min(1.54,max(.55,proposed/old));reach=math.sqrt(ratio)*r.uniform(.86,1.17)
  o.scale.x*=reach;o.scale.y*=reach*r.uniform(.86,1.13);o.scale.z*=ratio
  o.rotation_euler.x=r.uniform(-.101,.103);o.rotation_euler.y=r.uniform(-.094,.093)
  o['CHMv2邻域峰值_m']=round(float(high),2);o['候选树高_m']=round(old,2)
  stats[1]+=1
 # The trees in the outer band correspond only to large-scale luminous gaps in the skyline.
 # The far field is not used for locating individual exteriors or paths.
 g=D.collections['12　远山 · 地表过渡'];sample=0
 for o in list(g.objects):
  if not o.name.startswith('远林 · 混生阔叶'):continue
  x,y,z=o.location
  c,h,m=estimate.get(x,y)
  if h<4.2 and m<1.7 and r.random()<.91:
   remove.append(o);stats[2]+=1;continue
  if c<1 and m<3 and r.random()<.49:
   remove.append(o);stats[2]+=1;continue
  l=o.data.name
  nominal=19.47 if 'jacaranda' in l else 5.03 if 'island_tree_01' in l else 3.41 if 'island_tree_02' in l else 4.56
  prior=nominal*o.scale.z;goal=min(29,max(5,.25*prior+.75*(.65*h+.35*m)))
  f=goal/prior
  o.scale.z*=f;o.scale.x*=f**.72;o.scale.y*=f**.76
  o.rotation_euler.y=r.uniform(-.112,.127);sample+=1
 if remove:D.batch_remove(ids=remove)
 print('CHMv2 thinned / height adjusted / background thinned / background retuned',*stats,sample,flush=True)
