# SPDX-License-Identifier: GPL-3.0-only
"""Bathymetry and site-control plates using actual reopened meshes."""
from stationmap import *
from lakeqa import get,group,geom
from lakebed import targets,shape
from matplotlib.tri import Triangulation
from matplotlib.lines import Line2D
def rule(fig,x,y,x1,y1,c='#c6d2c9',w=.7):
 fig.add_artist(Line2D((x,x1),(y,y1),transform=fig.transFigure,color=c,lw=w))
def water(path,out):
 fig=fig0()
 header(fig,'03','五湖的岸线与水深','北向朝上。各图比例尺单独标注，水深共用同一色标。')
 tab=list(csv.reader((path/'湖床与岸线.csv').open(encoding='utf-8-sig')))[1:]
 cmap=LinearSegmentedColormap.from_list('depth',['#e4dcc1','#b1cfbd','#74b3ac','#4b999a','#297e8b','#1f6579','#144a61','#13384c'])
 for j,i in enumerate([1,0,5,6,2,3,4]):
  title,key,H,avg,maximum,ref=targets[i];name=key if i>1 else title
  if i<2:
   p,t=get(path,'siltMain')
   t=t[(p[t[:,0],1]<0) if i==0 else (p[t[:,0],1]>0)]
   keep,idx=np.unique(t,return_inverse=True);p=p[keep];t=idx.reshape(-1,3)
  else:p,t=geom(group([get(path,'silt%d_%d'%(i,k))for k in range(3)]))
  x0=.045+(j%4)*.233;yt=.829-(j//4)*.371
  g=shape(key);ax=fig.add_axes([x0,yt-.251,.204,.196])
  tx(fig,x0,yt,title,16,ink)
  tx(fig,x0+.205,yt,f'水面约 {H+30:.2f} m',10,blue,'right')
  rule(fig,x0,yt-.025,x0+.205,yt-.025)
  tri=Triangulation(*p[:,:2].T,triangles=t)
  dep=H-p[:,2]
  ax.tripcolor(tri,dep,shading='gouraud',cmap=cmap,vmin=0,vmax=2.1,rasterized=True)
  ax.tricontour(tri,dep,levels=np.arange(.4,maximum-.016,.4),linewidths=.42,colors='#f2f6eb',alpha=.64)
  for ring in [g.exterior,*g.interiors]:ax.plot(*ring.xy,color='#34665e',lw=.68)
  left,bottom,right,top=g.bounds
  length=max((right-left)*1.035,(top-bottom)*1.60)
  dx=.5*(right+left);dy=.5*(top+bottom)
  ax.set_xlim(dx-.5*length,dx+.5*length);ax.set_ylim(dy-length*.345,dy+length*.345)
  ax.set_aspect('equal');ax.axis('off')
  q=100 if length>370 else 50 if length>168 else 25
  line=.204*q/length
  rule(fig,x0,yt-.275,x0+line,yt-.275,ink,1.4)
  rule(fig,x0,yt-.275,x0+line*.5,yt-.275,pine,2.1)
  tx(fig,x0+line+.004,yt-.275,f'{q} m',8.8,soft)
  tx(fig,x0+.205,yt-.275,f'{float(tab[i][9])/10000:.2f} 公顷',10,soft,'right')
  tx(fig,x0,yt-.316,f'平均 {float(tab[i][4]):.2f} m',12,blue)
  tx(fig,x0+.205,yt-.316,f'最深 {float(tab[i][6]):.2f} m',12,blue,'right')
 tx(fig,.744,.458,'水深  /  米',16,ink)
 rule(fig,.744,.433,.949,.433)
 ax=fig.add_axes([.744,.37,.205,.022]);ax.imshow(np.linspace(0,1,512)[None,:],aspect='auto',cmap=cmap)
 ax.axis('off')
 for j in range(4):tx(fig,.744+.205*j/3,.349,'%g'%(j*.7),10,soft,['left','center','center','right'][j])
 for y,s in [(.299,'平均和最大水深取自区水系规划草案。'),(.264,'沿现有岸线向内推算，湖底形状待实测。'),(.209,'鄱阳湖各段按位置和面积暂配。'),(.174,'七处轮廓面积比表中小约 7% 至 22%。'),(.139,'湖面标高由模型推算，独立于水深。')]:
  tx(fig,.744,y,s,10.9,soft)
 rule(fig,.045,.094,.949,.094)
 tx(fig,.045,.05,'依据《天河区河涌水系规划》附表附图征求意见稿第 6 页。面积按本次三维湖底网格的水平投影计算，扣除岛屿。',10,soft)
 tx(fig,.951,.05,'© OpenStreetMap contributors',10,soft,'right')
 fig.savefig(out/'03 湖岸与水深.png',dpi=172);plt.close()
def control(path,out):
 tab=list(csv.reader((path/'粤汉路控制点.csv').open(encoding='utf-8-sig')))[1:]
 pts=np.array([[float(q[i])for i in [0,1,2,4,5]]for q in tab])
 fig=fig0();header(fig,'04','粤汉路西侧的高差','校建图在这片坡地标了 18 个点。圆点编号与右表一致。')
 ax=fig.add_axes([.044,.181,.462,.651])
 x0,x1=-735,-568;y0,y1=277,451
 data0=np.load('model/final.npz');z=np.load(path/'bed.npy').astype('d')+(data0['walkbed']-data0['prebank'])+30.
 x=(xs>x0-9)&(xs<x1+9);y=(ys>y0-9)&(ys<y1+9);xv=xs[x];yv=ys[y]
 zz=gaussian_filter(z[np.ix_(y,x)],.76)
 f=LinearSegmentedColormap.from_list('land',['#a0c2b7','#c6d5ba','#e5d6b2','#d1a271','#a86c42'])
 mat=LightSource(azdeg=313,altdeg=52).shade(zz,cmap=f,vmin=30,vmax=48,dx=2.,dy=2.,blend_mode='overlay',vert_exag=1.15)
 ax.imshow(mat,extent=(xv[0]-1,xv[-1]+1,yv[-1]-1,yv[0]+1))
 cs=ax.contour(xv,yv,zz,levels=np.arange(30,49,2),linewidths=.62,colors='#4e4330',alpha=.52)
 roads0=sh.from_wkb(Path('drives.wkb').read_bytes()).intersection(box(x0,y0,x1,y1))
 for p in sh.get_parts(roads0):
  if p.area<.001:continue
  ax.fill(*p.exterior.xy,fc='#f9f5e9',ec='#f9f5e9',lw=.5)
  for hole in p.interiors:ax.fill(*hole.xy,fc='#cfbd96',ec='#d9c4a7')
 for _,_,u,*_ in read('blocks.json'):
  p=sh.from_geojson(u)
  if p.intersects(box(x0,y0,x1,y1)):
   for poly in sh.get_parts(p):ax.fill(*poly.exterior.xy,fc='#655d51',ec=paper,alpha=.53,lw=.7)
 lake=shape('湖上风 · ningyin')
 ax.fill(*lake.exterior.xy,fc='#6c9fa8',ec='#5f8e97')
 ax.text(-575,369,'宁\n荫\n湖',color='white',fontproperties=cn,fontsize=13,va='center',ha='center')
 ax.text(-595,410,'粤\n汉\n路',color=ink,fontproperties=cn,fontsize=11,va='center',ha='center')
 ax.annotate('',xy=(-727,444),xytext=(-727,430),arrowprops=dict(arrowstyle='-|>',color=ink,lw=1.3,mutation_scale=15))
 ax.text(-727,446,'北',ha='center',va='bottom',fontproperties=cn,color=ink,fontsize=10)
 ax.plot([-727,-702],[282,282],lw=2,color=ink)
 ax.text(-714.5,284.5,'25 m',ha='center',color=ink,fontsize=10)
 for i,(xx,yy,h,j,d)in enumerate(pts,1):
  col=terr if abs(d)>.5 else blue if i in [4,7,12,18] else pine
  ax.scatter([xx],[yy],s=264,color=col,ec=paper,linewidths=.92,zorder=6)
  ax.text(xx,yy,str(i),size=9.9,color='white',ha='center',va='center',zorder=7)
 ax.set(xlim=(x0,x1),ylim=(y0,y1));ax.axis('off')
 columns=[.552,.69,.806,.938]
 for x,k in zip(columns,['点号','图示标高','模型标高','差值  /  米']):tx(fig,x,.826,k,12.7,soft,'left' if x==columns[0]else'right')
 rule(fig,.55,.806,.94,.806)
 for j,row in enumerate(pts):
  x,y,h,m,d=row;col=terr if abs(d)>.5 else blue if j+1 in [4,7,12,18] else pine
  cy=.78-.0347*j
  for k,(xx,w)in enumerate(zip(columns,['%02d'%(j+1),'%.2f'%h,'%.2f'%m,'%+.2f'%d])):
   tx(fig,xx,cy,w,12.1,col if k in [0,3]else ink,'left' if k==0 else'right')
  if (j+1)%3==0:rule(fig,.55,cy-.017,.94,cy-.017,'#d9e0db',.5)
 tx(fig,.045,.14,'绿点与橙点取地面，蓝点取车道。橙点差值超过半米。',11.7,soft)
 tx(fig,.55,.14,'差值为模型减图示。点位从图中配准，已参与拟合。',11.7,soft)
 rule(fig,.045,.104,.946,.104)
 tx(fig,.045,.058,'第 17 点紧邻现有建筑基座，附近另有手工坡面。保留入口和台地关系，未将基座压至图示高度。图中等高距为 2 米。',10.6,soft)
 tx(fig,.95,.058,'图源依据  /  校建项目建议书图 4-5',10.5,soft,'right')
 fig.savefig(out/'04 粤汉路西坡标高.png',dpi=172);plt.close()
if __name__=='__main__':
 path=Path(sys.argv[1]);out=Path(sys.argv[2]);out.mkdir(exist_ok=True,parents=True)
 water(path,out);control(path,out)
