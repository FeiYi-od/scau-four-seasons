# SPDX-License-Identifier: MIT
"""Estimate canopy offsets relative to the footprints. Never assume an unobstructed road has no overhanging trees."""
import numpy as np,shapely as S,json,math,sys
from pathlib import Path
from scipy import ndimage as nd
here=Path(__file__).resolve().parent
geo=here.parent/'geo'
sites=json.loads((geo/'sites.json').read_text())
features=json.loads((geo/'context.json').read_text())['features']
ds=np.load(here/'crown.npz');field=ds['h'].astype('f')*.1;X=ds['x'];Y=ds['y']
pts=np.array(json.loads((here.parents[1]/'stage/grove.json').read_text()))
def point(x,y):return field[np.rint(Y[0]-y).astype(int),np.rint(x-X[0]).astype(int)]
def pix(geom):
 a,b,c,d=geom.bounds
 x,y=np.meshgrid(np.arange(math.floor(a),math.ceil(c)+1),np.arange(math.floor(b),math.ceil(d)+1))
 S.prepare(geom);k=S.contains_xy(geom,x,y)
 return x[k],y[k]
def poly(n):
 return S.Polygon(sites[n]['xy']).buffer(0)
def describe(h):
 return dict(n=len(h),over4_fraction=round(float(np.mean(h>=4)),3),quartiles_m=np.round(np.percentile(h,[10,25,50,75,90]),1).tolist(),mean_m=round(float(np.mean(h)),1))
def qscore(g):
 x,y=pix(g.buffer(-2));a,b=pix(g.buffer(6).difference(g.buffer(2)))
 h=(field>4).astype('f')
 def frac(xx,yy):
  P=np.array([[np.mean(h[Y[0]-yy[::3]-dy,xx[::3]-X[0]+dx]) for dx in range(-10,11)] for dy in range(-10,11)])
  return P
 contrast=frac(a,b)-frac(x,y)
 i,j=np.unravel_index(contrast.argmax(),contrast.shape)
 return {'shift_xy_m':[int(j-10),int(i-10)],'contrast_unshifted':round(float(contrast[10,10]),3),'contrast_best':round(float(contrast.max()),3)}
zones=dict(admin=poly('admin'),plaza=S.box(-502,-286,-480,-228),hongze=poly('hongze'),west=poly('ningyin_w'),east=poly('ningyin_e'),library=S.Polygon(next(q['xy']for q in features if q['way']==614119183)).buffer(0))
if __name__=='__main__':
 info={k:qscore(g) for k,g in zones.items()}
 print(info)
 for name,x,y in [('spring',-491,-202),('summer',-460,221),('autumn',-134,-540),('winter',-821,-209)]:
  data=S.Point(x,y).buffer(155)
  idx=S.contains_xy(data,pts[:,0],pts[:,1]);trees=pts[idx]
  area=point(*pix(data))
  at=point(trees[:,0],trees[:,1])
  near=nd.maximum_filter(field,size=9)[np.rint(Y[0]-trees[:,1]).astype(int),np.rint(trees[:,0]-X[0]).astype(int)]
  info[name]={'area':describe(area),'R08_candidates':describe(trees[:,2]),'at_R08':describe(at),'near_R08':describe(near)}
  print(name,len(at),np.mean(at<4),np.mean(near<4))
 (here/'alignment.json').write_text(json.dumps(info,ensure_ascii=False,indent=2))
 import matplotlib
 matplotlib.use('Agg')
 import matplotlib.pyplot as plt
 from matplotlib.colors import LinearSegmentedColormap
 from matplotlib.font_manager import FontProperties
 zh=FontProperties(fname='/System/Library/Fonts/PingFang.ttc')
 if not Path(zh.get_file()).exists():zh=FontProperties(fname='/System/Library/Fonts/STHeiti Light.ttc')
 fig,axs=plt.subplots(2,2,figsize=(12,9),layout='constrained');fig.set_facecolor('#f8f6ef')
 cmap=LinearSegmentedColormap.from_list('canopy',['#f2eddc','#d6e0b2','#8fb48c','#42886e','#19533f','#132e2b'])
 for ax,(n,x,y) in zip(axs.ravel(),[('行政楼 · 稻香草海',-491,-207),('宁荫湖 · 玉泉路桥',-456,226),('牌坊门 · 茶山',-134,-536),('洪泽湖 · 惠泽亭',-799,-214)]):
  xa,xb=x-149,x+149;ya,yb=y-103,y+103
  img=ax.imshow(field[Y[0]-yb:Y[0]-ya+1,xa-X[0]:xb-X[0]+1],vmin=0,vmax=26,extent=(xa-.5,xb+.5,ya-.5,yb+.5),cmap=cmap,interpolation='nearest')
  for q in features:
   t=q['tags'];a,b,c,d=q['bbox']
   if a>xb or b>yb or c<xa or d<ya:continue
   col='#99442a' if 'building' in t else '#1280aa' if t.get('natural')=='water' else '#645847' if 'highway' in t else None
   if col:ax.plot(*np.array(q['xy']).T,color=col,linewidth=1.05 if 'highway' not in t else .45,alpha=.83)
  ax.set_xlim(xa,xb);ax.set_ylim(ya,yb)
  ax.set_title(n,fontproperties=zh,loc='left',size=16);ax.spines[:].set_visible(False)
  ax.tick_params(labelsize=8,length=0);ax.set_aspect(1)
 cb=fig.colorbar(img,ax=axs,shrink=.82,pad=.02);cb.set_label('Estimated crown height above ground  /  m',size=11)
 fig.suptitle('五山  /  树冠估高与地图轮廓      CHMv2  ×  OSM',fontproperties=zh,size=20)
 fig.supxlabel('Metres east / north from 113.353° E, 23.160° N    •    Meta & WRI 2026, CHMv2  /  CC BY 4.0    •    © OpenStreetMap contributors  /  ODbL',size=9)
 fig.savefig(here/'crown.png',dpi=142)
