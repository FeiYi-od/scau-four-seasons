# SPDX-License-Identifier: GPL-3.0-only
"""Read the last 4 slabs of each stair, the landing, and sidewalk as built.
Two plan details and a walkline cut through both 90 degree corners."""
from cutplate import *
from toes import collect
from hardtop import Ground
from apron744 import surface
from localpatch import local
from barriers744 import beams
from matplotlib.patches import Patch
def chart(folder,out):
 fig=fig0();header(fig,'07','沿墙下楼，转身接上人行道','两处末级到人行道有 25 至 30 厘米高差，均从重开的模型量取。')
 elems=list(csv.reader(open(folder/'门前短接.csv',encoding='utf-8-sig')))[1:]
 pick={s.j:s for s in collect(folder) if s.key=='returnT' and s.j in (33,49)}
 detail=read('model/接台设计.json')['items']
 new=np.load(folder/'apron.npz')['p'].reshape(-1,8,3)[:,4:].astype(float)
 bed=np.load(folder/'bed.npy')
 fixed=Ground(folder,np.array([a.tip for a in pick.values()]),True,rad=6)
 things=['verge','drive','caps','walled','kerb']
 rings={n:beams(folder,n) for n in things[2:]}
 for j,(idx,title,fid) in enumerate([(33,'工程学院','107、108'),(49,'科技资环大楼','109')]):
  row=next(r for r in elems if r[2]=='returnT' and int(r[3])==idx)
  a=pick[idx];entry=next(k for k in detail if k['group']=='returnT' and k['index']==idx)
  h=entry['first'];step,platform=new[h:h+2]
  turn=entry['turn'];D=a.D;T=a.T*turn;vx=.044+.467*j
  tx(fig,vx,.81,title,18);tx(fig,vx+.443,.807,'机位 '+fid,11.5,soft,'right')
  ax=baseax(fig,[vx,.463,.443,.314]);ax.set_aspect('equal')
  def xy(q):return (q[...,:2]-a.tip)@np.stack((D,-T),axis=-1)
  L=entry['dist_m'];R=1.7+.67*L
  left=-2.05-.57*L
  ax.set_xlim(left,R);ax.set_ylim(-L-1.14,1.02)
  x0,x1,y0,y1=left,R,-L-1.14,1.02
  ax.add_patch(Rectangle((x0,y0),x1-x0,y1-y0,fc='#e5eadc',lw=0))
  box0=sh.Polygon([a.tip+D*x-T*y for x,y in [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]])
  ii=fixed.tree.query(box0,predicate='intersects')
  for k,color in [('drive','#acbabe'),('verge','#e0d8c5')]:
   ids=ii[fixed.names[fixed.codes[ii]]==k]
   ax.add_collection(PolyCollection(xy(fixed.v[ids]),facecolors=color,edgecolors=color,linewidths=.42))
  for k,c in [('kerb','#b8af9b'),('walled','#a3a89b'),('caps','#91998c')]:
   u=rings[k][sh.intersects(rings[k],box0)]
   if len(u):ax.add_collection(PolyCollection([xy(sh.get_coordinates(v))for v in u],facecolors=c,edgecolors=c,linewidths=.25))
  ax.add_collection(PolyCollection(xy(a.src[-12:]),facecolors='#f4f5ef',edgecolors='#6d7e72',linewidths=.76))
  ax.add_collection(PolyCollection(xy(np.stack((step,platform))),facecolors=['#c7653d','#85b9a2'],edgecolors=paper,linewidths=1.2))
  s=.317+.58
  ax.plot([left+.19,s,s],[0,0,-L-.44],lw=2,c=pine)
  ax.annotate('',xy=(s,-L-.58),xytext=(s,-L-.41),arrowprops=dict(arrowstyle='-|>',color=pine,mutation_scale=15,lw=1.5))
  caption(ax,left+.15,-L-.47,'人行道',11,ink)
  caption(ax,x1-.16,.81,'平面',9.8,soft,ha='right')
  width=1.
  ax.plot([x0+.18,x0+.18+width],[.826,.826],c=ink,lw=1.1,marker='|',ms=6)
  caption(ax,x0+1.26,.825,'1 米',9.7,ink)
  p=np.linspace(-1.14,s+L+.57,1501)
  q=a.tip+D*np.minimum(p,s)[:,None]+T*np.maximum(0.,p-s)[:,None]
  g=local(folder,bed,q);z0=a.Z[-1]
  foot=surface(fixed,q)[1]
  H=np.full(len(p),-300.)
  for v in list(a.src[-6:])+[step,platform]:
   for t in [v[[0,1,2]],v[[0,2,3]]]:
    n=np.cross(t[1]-t[0],t[2]-t[0])
    hit=sh.contains_xy(sh.Polygon(t[:,:2]).buffer(.0001),*q.T)
    H[hit]=np.maximum(H[hit],t[0,2]-(q[hit]-t[0,:2])@n[:2]/n[2])
  z=np.maximum.reduce([foot,H,g])-z0
  # Crop the 2 mm construction joints across the transect.
  valid=H>-299
  missing=(p<1.3)&(~valid)
  if missing.any():z[missing]=np.interp(p[missing],p[valid],z[valid])
  cut=baseax(fig,[vx,.236,.443,.179]);cut.set_xlim(p.min(),p.max());cut.set_ylim(-.61,.72)
  cut.fill_between(p,-.63,g-z0,color='#dce6d7',linewidth=0)
  cut.fill_between(p,g-z0,z,where=H>-280,color='#c4d8cd',linewidth=0)
  cut.plot(p,g-z0,color='#8b9d87',lw=.75)
  cut.plot(p,z,c=ink,lw=1.5)
  cut.axvline(s,color=soft,lw=.82,ls=':');cut.axhline(0,color=soft,ls=':',lw=.65)
  caption(cut,s+.06,.5,'转向',10,soft)
  caption(cut,p.max()-.02,.19,'末级为零',9.8,soft,ha='right')
  caption(cut,p.min()+.05,-.4,'铺装下方土面',10,pine)
  caption(cut,p.max()-.02,-.505,'沿线展开',9.4,soft,ha='right')
  tx(fig,vx,.193,'末级至路边  %.0f 厘米    /    补 1 级    /    平台横坡  %.2f%%'%(float(row[6])*100,float(row[9])),12.4,ink)
  val='%.1f 至 %.1f'%(float(row[11]),float(row[12])) if float(row[12])-float(row[11])>.08 else '约 %.1f'%float(row[11])
  tx(fig,vx,.146,'与人行道交界高差  '+val+' 毫米。',11.5,pine)
 tx(fig,.046,.089,'浅绿为平台，砖红为补级，深绿线为行走方向。下图沿行走线展开，纵向适当放大。',11,soft)
 finish(fig,out,'07 沿墙下楼与人行道.png','按重开后的三维工程取样。楼梯和平台以模型现有门槛、坡地与人行道为依据，具体位置和高度待现场核对。')
if __name__=='__main__':
 out=Path(sys.argv[2]);out.mkdir(exist_ok=True,parents=True);chart(Path(sys.argv[1]),out)
