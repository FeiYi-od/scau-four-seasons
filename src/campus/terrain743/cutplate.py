# SPDX-License-Identifier: GPL-3.0-only
"""True-scale cuts of the actual wearing courses and both flights.
Section zeroes are chosen for visual comparison; the plan uses project metres."""
from stationmap import *
from roadcheck import height
from terrace743 import LOW,TOP,N,S
from matplotlib.patches import Rectangle
def baseax(fig,loc):
 ax=fig.add_axes(loc,facecolor=paper);ax.axis('off');return ax
def caption(ax,x,y,t,sz=11,col=soft,ha='left',va='center',**kw):
 ax.text(x,y,t,fontproperties=cn,fontsize=sz,color=col,ha=ha,va=va,**kw)
def finish(fig,out,name,text):
 tx(fig,.046,.041,text,10,soft)
 tx(fig,.954,.041,'© OpenStreetMap contributors',10,soft,'right')
 fig.savefig(out/name,dpi=180);plt.close(fig)
def sections(folder,out):
 fig=fig0();header(fig,'05','同一条路，左右两侧差多少？','沿底图方向看。三个断面各取该段旧路左右高差最大的位置。')
 f=np.load(folder/'driveqa.npz')
 meta=list(csv.reader(open(folder/'路面复测_drive.csv',encoding='utf-8-sig')))[1:]
 targets=[(188244789,'燕山路'),(188244805,'玉泉北路'),(852603758,'泰山二路')]
 js=[max((i for i,r in enumerate(meta) if int(r[0])==k and f['same'][i]),key=lambda j:f['old'][j,0])for k,_ in targets]
 q=f['xy_new'][js];uv=np.linspace(0,1,281)
 points=q[:,0,None,:]*(1-uv[None,:,None])+q[:,1,None,:]*uv[None,:,None]
 def z(src):
  h=height(src['p'],src['t'],points.reshape(-1,2),96).reshape(len(js),-1)
  assert np.isfinite(h).all()
  return h
 old=z(initial('校园车行道'));new=z(np.load(folder/'drive.npz'))
 for row,(k,label)in enumerate(targets):
  j=js[row];loc=.048+row*.310;w=np.linalg.norm(q[row,1]-q[row,0])
  tx(fig,loc,.801,chr(65+row)+'    '+label,15.5)
  tx(fig,loc,.756,'沿线 %.1f 米    ·    左右采样间距 %.2f 米'%(float(meta[j][5]),w),10.8,soft)
  ax=baseax(fig,[loc,.481,.278,.258])
  ax.set_aspect('equal');ax.set_xlim(-3.08,3.08);ax.set_ylim(-1.80,2.20)
  x=w*(uv-.5)
  for y in [-1.,0.,1.]:ax.plot([-3,3],[y,y],c='#dfe2d9',lw=.85)
  for i,(z0,s,c)in enumerate([(old[row],f['old'][j],terr),(new[row],f['new'][j],pine)]):
   assert np.max(abs(z0[[0,-1,len(uv)//2]]-s[4:7]))<.00001
   yy=z0-z0[len(uv)//2];ax.plot(x,yy,color=c,lw=2.05)
   ax.scatter(x[[0,-1]],yy[[0,-1]],c=c,s=24,zorder=4)
  caption(ax,x[0],-1.65,'左',10,ha='center');caption(ax,x[-1],-1.65,'右',10,ha='center')
  caption(ax,0,-1.65,'路心对齐  /  横纵同尺度',10,ha='center')
  tx(fig,loc,.446,'原路   %.1f 厘米'%(100*f['old'][j,0]),12.1,terr)
  tx(fig,loc+.275,.446,'修订   %.2f 厘米'%(100*f['new'][j,0]),12.1,pine,'right')
 ax=baseax(fig,[.046,.389,.909,.003]);ax.axhline(.5,color='#cad3c9',lw=.9)
 oldh=f['old'][f['same'],0];newh=f['new'][f['same'],0]
 tx(fig,.046,.337,'全校同位配对    /    %s 个车道断面'%format(len(oldh),','),15)
 tx(fig,.954,.337,'左右高差分布    ·    单位为厘米',11.4,soft,'right')
 for i,(name,pct) in enumerate([('中位数',50),('第 95 百分位',95),('第 99 百分位',99),('最大值',100)]):
  x=.047+i*.238
  tx(fig,x,.267,name,11,soft)
  tx(fig,x,.212,'%.2f'%np.percentile(oldh*100,pct),19.5,terr)
  tx(fig,x+.094,.212,'→',16,soft,'center')
  tx(fig,x+.132,.212,'%.2f'%np.percentile(newh*100,pct),19.5,pine)
 tx(fig,.046,.118,'橘线是旧路，绿线是新路。三幅小图均沿真实三角面取样，分别把新旧路心置于同一高度，只比较两侧倾斜。',11.3,soft)
 finish(fig,out,'05 三处路面横切.png','旧版 R60.1 与新版 R74.3 同位置、同方向，左右各取名义全宽的 39%。调整过线位的路段不计入配对统计。')
def court(folder,out):
 report=read(folder/'教四接坡.json')
 r=list(csv.reader(open(folder/'教四双梯.csv',encoding='utf-8-sig')))[1:]
 fig=fig0();header(fig,'06','教四东口的两层广场','西侧圆厅与泰山一路之间，利用原模型的台阶恢复连续落差。')
 tx(fig,.046,.816,'东实一侧    /    从西往东走',15)
 tx(fig,.953,.816,'横纵同尺度    ·    模型高度估计值，单位为米',11,soft,'right')
 ax=baseax(fig,[.046,.389,.91,.403]);ax.set_aspect('equal')
 ax.set_xlim(795.25,809.05);ax.set_ylim(4.65,9.01)
 a=[row for row in r if row[0]=='东实'];assert len(a)==21
 t=np.r_[795.5,798.06+np.arange(10)*.38,803.16+np.arange(10)*.38,808.83]
 h=np.r_[[float(row[5]) for row in a],float(a[-1][5])]
 for y in [TOP,TOP-1.43,LOW]:ax.plot([795.40,808.86],[y,y],ls=(0,(4,3)),color='#b7c4bb',lw=.86)
 ax.fill_between(t,h-.125,h,step='post',facecolor='#cad6cc')
 ax.step(t,h,where='post',color=pine,lw=2.2)
 for x,y,text in [(796.73,TOP,'上层    %.2f'%(TOP+30)),(802.32,TOP-1.43,'休息平台    %.2f'%(TOP+28.57)),(807.71,LOW,'下层    %.2f'%(LOW+30))]:
  caption(ax,x,y+.265,text,11.7,pine,'center')
 for x,y,t0 in [(800.12,7.19,'10 级'),(805.30,5.73,'10 级')]:
  caption(ax,x,y-.19,t0,10.6,soft,'center',bbox=dict(facecolor=paper,edgecolor="none",pad=1.65))
 ax.annotate('',(808.24,TOP),(808.24,LOW),arrowprops=dict(arrowstyle='<->',color=terr,lw=1.55,shrinkA=0,shrinkB=0))
 caption(ax,808.14,6.86,'落差 %.2f 米'%report['东实']['rise_m'],13,terr,'right',bbox=dict(facecolor=paper,edgecolor='none',pad=3))
 x=795.7;ax.plot([x,x+1],[5.03]*2,c=ink,lw=1.4);caption(ax,x+.5,5.22,'1 m',9.8,ink,'center')
 for i,(k,side)in enumerate([('东实','北'),('南翼','南')]):
  x=.046+i*.475
  d=report[k];j=report['路口'+side+'侧']
  tx(fig,x,.342,('东实一侧'if i==0 else'南翼一侧')+'   /   '+side+'侧路口',14)
  tx(fig,x,.276,'%d 个踏面及平台样点，合计下降 %.2f 米。'%(d['sections'],d['rise_m']),11.6,pine)
  tx(fig,x,.225,'踏面与下方地形、旧步道最小间隔 %.1f 厘米。'%(d['min_base_clearance_m']*100),11.2,soft)
  tx(fig,x,.174,'路中到铺装高差 %.1f 厘米，含两侧最大 %.1f 厘米。'%(j['lane_to_tile_mm'][1]/10,j['max_mm']/10),11.2,soft)
 tx(fig,.046,.104,'查看工程机位 88、90、95 和 96，可从广场上方、台阶下方与泰山一路两端核对。',11.4)
 finish(fig,out,'06 教四东口与泰山一路.png','台阶高度取重开模型的各级横向中位值。平面位置取原构件的设计线。2.86 米沿用旧工程结构尺度，未取得现场测量点。')
if __name__=='__main__':
 folder=Path(sys.argv[1]);out=Path(sys.argv[2]);out.mkdir(exist_ok=True,parents=True)
 sections(folder,out);court(folder,out)
