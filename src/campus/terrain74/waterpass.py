# SPDX-License-Identifier: GPL-3.0-only
from details import *
from riverfit import channels
from mesh74 import make
def culvert():
 # Underside of the short slabs, closed sides meet the edges of the full-width deck.
 G=Blocks();F=Blocks()
 region=channels(.72)
 g=side.intersection(region)
 u,t=make(g,1.31)
 z=R(*u.T)
 V=np.c_[u,z-.295]
 G.p.append(V);G.n=len(V);G.t.append(t[:,::-1]);G.m.append(np.zeros(len(t),'i'))
 for kind,h in [(g,.051)]:
  curves=sh.get_parts(sh.boundary(sh.segmentize(kind,1.54)))
  for c in curves:
   pts=sh.get_coordinates(c)
   if len(pts)<2:continue
   e=np.stack((pts[:-1],pts[1:]),1);a,n,d=tangent(e)
   mid=e.mean(1);grade=top(e)
   screen=~inside(side,mid+n*.035)|~inside(side,mid-n*.035)
   G.beam(e[:,0],e[:,1],grade-.31,grade+h,.053,0)
   back=bedheight(e)
   # Outer abutment segments don't close the opening across the stream.
   G.beam(e[:,0],e[:,1],np.minimum(back-.27,grade-.39),grade-.276,.36,2,~screen)
   if not screen.any():continue
   G.beam(e[:,0],e[:,1],grade-.11,grade+.17,.208,1,screen)
   for rise in [.61,1.107]:
    F.beam(e[:,0],e[:,1],grade+rise,grade+rise+.055,.063,3,screen)
   v=e[:,0];F.beam(v-.031*a,v+.031*a,(grade[:,0]+.147)[:,None],(grade[:,0]+1.15)[:,None],.065,3,screen)
 return G.save('R74 · 岑村河段 · 路桥下缘与端墙','flumeSlab')|F.save('R74 · 岑村河段 · 过水桥护栏','flumeRail')
if __name__=='__main__':
 old=read(root/'extras.json');old.update(culvert())
 (root/'extras.json').write_text(json.dumps(old,ensure_ascii=False,indent=1))
