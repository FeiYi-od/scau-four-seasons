# SPDX-License-Identifier: GPL-3.0-only
from places import *
def wind(o,seed,amplitude=.038):
 m=o.data
 if m.shape_keys:return
 o.shape_key_add(name='Basis');n=len(m.vertices);pts=np.empty(n*3,dtype='f');m.vertices.foreach_get('co',pts);pts=pts.reshape(-1,3)
 z=np.clip(pts[:,2]/7,0,1)
 for k in range(2):
  key=o.shape_key_add(name=['梢端 · 阵风','支脉 · 回弹'][k]);res=pts.copy()
  d=z*(np.sin(.9*pts[:,0]+.7*pts[:,1]+pts[:,2]*.41+seed)+.62*np.sin(4*pts[:,0]+pts[:,1]*5+seed))*amplitude*(.56 if k else 1)
  res[:,k]+=d;res[:,2]+=.26*d
  key.data.foreach_set('co',res.ravel());key.slider_min=-1
  for j in range(25):
   key.value=.48*sin(j*.83+seed+.5*k)+.22*sin(j*(.31+seed*.08))+.2*cos(2.2*j+seed+k)
   key.keyframe_insert('value',frame=j*10+1)
def loadlib():
 for name in ['arboretum','green']:
  with D.libraries.load(str(root/'stage'/(name+'.blend'))) as (src,dst):
   dst.meshes=src.meshes[:]
 return {m.name:m for m in D.meshes}
def branch_correction(lib):
 # Apply the identical continuous deformation to cambium and both leaf states before wind.
 # The nursery remains unchanged on disk. Three source trees, varied lower branch clearance.
 for i in range(3):
  for part in 'blw':
   m=lib['cedar.'+part+str(i)]
   pts=np.empty((len(m.vertices),3),dtype='f')
   m.vertices.foreach_get('co',pts.ravel())
   for j in range(0,len(pts),240000):
    x,y,z=pts[j:j+240000].T
    radius=np.hypot(x,y)
    u=np.clip((z-1.2)/1.72,0,1)
    reach=np.clip((radius-.37)/3.4,0,1)
    # Draped distal branches. Slightly asymmetrical root flares with varying lengths.
    lift=(.78+.22*np.sin(x*.89+y*.44+i*2.3))
    sag=(1.45,.72,1.91)[i]*u*reach**1.47*lift*np.clip((11-z)/6.,0,1)
    d=1+(.31,.16,.49)[i]*np.exp(-np.maximum(z,0)*1.06)*(.82+.18*np.sin(np.arctan2(y,x)*5+.4*i))
    x*=d;y*=d
    z-=np.minimum(np.maximum(z-.24,0)*.74,sag)
   m.vertices.foreach_set('co',pts.ravel());m.update()
 # Olive transition amongst bronze and yellow needles.
 for idx,col in enumerate((('ba581f','d99b34','8b451d','bf7d18'),('879634','dab12d','ba691f','b99421'),('a74b19','d7841c','7d4724','bf6718'))):
  for k,t in enumerate(col):lib['cedar.w'+str(idx)].materials[k]=foliage('十二月 · 杉羽 '+str(idx)+'-'+str(k),t,.395)

def westbank(common,pts):
 # Masonry lip parallel to the actual working water polyline. Three uneven courses.
 g=section('洪泽湖 · 惠泽亭驳岸与窄道',common)
 rng=random.Random(73415);u=rng.uniform
 rock=[surface('洪泽石岸 · '+str(i),'concrete_tiles_02',1.32,v,.027) for i,v in enumerate([(.71,.68,.57),(.55,.53,.43),(.94,.9,.73),(.52,.54,.48),(.82,.77,.66)])]
 moss=surface('洪泽石岸 · 水迹','brown_mud_leaves_01',1.55,(.67,.79,.44),.018)
 b0=Batch();wood=Batch()
 for (x,y),(X,Y) in zip(pts,pts[1:]):
  if not(-231<y<-173 and x<-809):continue
  d=V((X-x,Y-y,0));L=d.length
  if L<.14:continue
  d.normalize();v=V((d.y,-d.x,0));base=V((x,y,0));ang=atan2(d.y,d.x)
  # Low lip under the pavilion gives way to taller exposed stonework by the grove.
  top=-.115+.146*min(1,abs(y+209.38)/11)
  a=base+d*L*.5-v*.275
  b0.cube(a.x,a.y,(top-.86)/2,L+.04,.596,top+.86,5,ang)
  for j in range(3):
   n=max(1,int(L/u(.27,.49)));s0=0.
   for k in range(n):
    s1=L if k==n-1 else L*(k+1+u(-.17,.17))/n
    low=-.68+(top+.65)*j/3;hi=low+(top+.65)/3
    width=u(.025,.083);off=u(-.057,.057)
    loop=[]
    for q,z0 in [(s0+.006,low+.021),(s1-.021,low+.005),(s1+.002,hi-.058),(s1-.08,hi-.005),(s0+.032,hi-.008),(s0-.013,hi-.06)]:
     loop.append(base+d*(q+off*(z0-low)*3)+V((0,0,z0+u(-.026,.021))))
    # Tangent x up points toward water on this bank.
    main=[p+v*(width+u(.013,.044)) for p in loop];back=[p-v*.175 for p in loop]
    mat=rng.randrange(5) if j else rng.choice([1,3,5,5])
    b0.face(main,mat);b0.face(back[::-1],mat)
    for l in range(6):b0.face([back[l-1],back[l],main[l],main[l-1]],mat)
    s0=s1
  a=base+d*L*.5-v*.171
  b0.cube(a.x,a.y,top-.016,L-.006,.487,.077,rng.choice([0,2,4]),ang)
  # Retain an open apron directly in front of the stone plinth.
  if abs(y+209.38)>4.7:
   a=base+d*L*.5-v*2.8
   for j in range(6):
    q=a+d*(L*((j+.5)/6-.5))
    wood.cube(q.x,q.y,.065,L/6-.006,1.42,.092,rng.randrange(3),ang)
   for side in (-.55,.55):
    q=a+v*side
    wood.cube(q.x,q.y,-.075,.153,.143,.245,1,ang)
 add('临水 · 灰石驳岸',b0.finish('不等高错缝砌石',rock+[moss]),g)
 add('离地窄道 · 缝与支托',wood.finish('水岸窄道',[basic('岸路 · '+c,c,.76) for c in ['8a8171','615948','a29c89']]),g)

def planting(common,seasons):
 r=random.Random(203);u=r.uniform;meshlib=loadlib()
 branch_correction(meshlib)
 coll=section('06　常绿乔木 · 链接网格',common);tree=section('07　沿湖 · 杉林',common);avenue=section('08　行道树与花木',common);edge=section('09　水岸石与林下层',common)
 groups=[section(s.name+' | 当季冠层',s) for s in seasons]
 summer=section('盛叶期 · 羊蹄甲与风铃木');aut=section('盛叶期 · 美丽异木棉');wet=section('落羽杉 · 生长期')
 for k,g in enumerate(groups):
  if k!=0:g.children.link(summer)
  if k!=2:g.children.link(aut)
  if k!=3:g.children.link(wet)
 canopy=[('jacaranda_tree',19.47),('island_tree_01',5.03),('island_tree_02',3.41),('tree_small_02',4.56)]
 # Animate only one source object per branch archetype. Evaluated deformation
 # is shared by all collection instances and remains editable in the master.
 cache={}
 def template(n,keyname,grp,loc,a,sc,phase,amp):
  if keyname not in cache:
   cache[keyname]=src=section('苗圃 · '+keyname)
   obj=add(n,meshlib[keyname],src);wind(obj,phase,amp)
   obj.display_type='BOUNDS'
  ob=add(n,None,grp,loc,a,sc);ob.instance_type='COLLECTION';ob.instance_collection=cache[keyname];ob.empty_display_size=.24
  return ob
 def broad(x,y,h,z=-.04,k=None):
  if k==None:k=r.choice([0,0,0,1,2,3]) if h>13 else r.choice([1,2,3])
  n,size=canopy[k];s=h/size;w=u(.7,1.15)
  if x<-809 and x>-823 and -232<y<-173:
   u(0,tau);u(.71,1.15);return
  ob=add('常绿冠层 · '+n,meshlib['PH_'+n+'_LOD1'],coll,(x,y,z),u(0,tau),(w*s,u(.71,1.15)*s,s));ob.display_type='BOUNDS'
 def shrub(x,y,size,z=0):
  n=r.choice(['shrub_02_a_LOD1','shrub_02_b_LOD1','shrub_02_b_LOD1','fern_02_c','fern_02_b'])
  o=add('林下 · '+n,meshlib['PH_'+n],edge,(x,y,z),u(0,tau),size);o.display_type='BOUNDS'
 def palm(x,y,scale,z=0):
  a=u(0,tau);i=str(r.randrange(2))
  for part in ['b','l']:
   o=add('大王椰',meshlib['palm.'+part+i],avenue,(x,y,z),a,scale)
   if part=='l':wind(o,int(i),.086)
 def cedar(x,y,z,h,i=None,controlled=False):
  sc=h/16;a=u(0,tau);i=r.randrange(3) if i is None else i
  sc=(sc*u(.76,1.26),sc*u(.75,1.15),sc)
  # Cambium follows the same inclination as the summer and winter branch systems.
  rnd=random.Random(round(x*52+y*127))
  sc=(sc[0]*rnd.uniform(.85,1.14),sc[1]*rnd.uniform(.83,1.14),sc[2]*rnd.uniform(.91,1.07))
  a=(rnd.uniform(-.085,.106),rnd.uniform(-.113,.09),a)
  if x<-794 and -232<y<-173 and not controlled:return
  if controlled:
   ht=(16.35486,17.79436,18.29355)[i]
   sc=(rnd.uniform(.85,1.11),rnd.uniform(.83,1.08),h/ht)
   a=(a[0]*.49,a[1]*.69,a[2])
  for part,grp in [('b',tree),('l',wet),('w',groups[3])]:
   if part=='b':add('落羽杉 · '+part,meshlib['cedar.'+part+str(i)],grp,(x,y,z),a,sc)
   else:template('落羽杉 · '+part,'cedar.'+part+str(i),grp,(x,y,z),a,sc,i+4,.047)
 def blossom(x,y,variant,scale,z=0):
  a=u(0,tau);sc=(u(.84,1.13)*scale,u(.86,1.16)*scale,scale);si=2 if variant==2 else 0
  for part,grp in [('b',avenue),('l',aut if si==2 else summer),('f',groups[si])]:
   o=template(['宫粉羊蹄甲','黄花风铃木','美丽异木棉','白花羊蹄甲','宫粉羊蹄甲'][variant]+' · '+part,'bloom.'+part+str(variant),grp,(x,y,z),a,sc,variant+2,.021)
  return o
 for x,y,h in jsonload('grove'):
  if (-561<x<-421 and -300<y<-170) or (-159<x<-108 and -603<y<-472):continue
  if abs(x+491)<9 and -360<y<-285:continue
  if -481<x<-448 and 202<y<244 and y<214:continue
  if h<8 and r.random()<.26:continue
  if r.random()<.22 and min(hypot(x-p.x,y-p.y) for p in [A,G,H,N])>105:continue
  broad(x,y,h)
 for s in [-1,1]:
  for j in range(5):
   t=j/4;palm(A.x+s*(14.85+16*t),A.y-20.8-8*t,.68+.13*sin(t*5),.04)
  for j in range(6):palm(A.x+s*(24+j*2.9),A.y-14.1-u(0,1.9),u(.92,1.32))
  for j in range(40):shrub(A.x+s*u(14,33),A.y-u(20,28),u(.42,1.13))
  for j in range(14):
   y=G.y-14.5+j*7.17;palm(G.x+s*18.6,y,u(1.05,1.43))
  for j in range(8):
   blossom(G.x+s*u(21,24),G.y+4+j*8,2,u(1.29,1.72))
  for idx in range(21):
   x=13.45+(idx%2)*4.7
   blossom(A.x+s*(x+u(-.31,.31)),A.y-38.5-idx*2.56+u(-.42,.42),1,u(.84,1.24))
  for x in [24.5,31.5,38.5,46.5,54.5,62.5]:
   for j in range(8):
    y=-39-j*7.4
    if x>42 and j>=4 and r.random()<.37:continue
    if x>21 and r.random()<.075:broad(A.x+s*x,A.y+y,u(7,13));continue
    blossom(A.x+s*(x+u(-.67,.67)),A.y+y+u(-.74,.74),r.choice([0,0,4,3,4]),u(.97,1.58))
  for j in range(12):
   broad(A.x+s*u(59,68),A.y-30+j*5,u(8,16))
 for j in range(9):
  blossom(G.x+(-1)**j*(7+j*.86),G.y-29-j*1.43,2,u(1.18,1.55))
 for x,y in [(-123,-566),(-147,-565),(-142,-569)]:blossom(x,y,2,1.37)
 for lname,pts in jsonload('shore').items():
  if lname not in ('hongze','ningyin'):continue
  for idx,(x,y) in enumerate(pts[:-1]):
   dx,dy=V(pts[idx+1])-V((x,y));out=V((-dy,dx)).normalized();p=V((x,y));v=p+out*u(.01,.21)
   if hypot(x-H.x,y-H.y)<4.2:continue
   a=atan2(dy,dx);s=u(.48,.77)
   o=add('驳岸石',meshlib['PH_rock_moss_set_01_rock0'+str(r.choice([1,2,4,5,6]))],edge,(*v,-.49),a+pi/2+pi*r.randint(0,1),(.38,s,u(.48,.83)));o.display_type='BOUNDS'
   if r.random()<.64:shrub(*(p+out*u(.62,1.86)),u(.38,1.16),-.1)
   if lname=='ningyin' and -480<x<-447 and y<220:continue
   if idx%3:continue
   if any(hypot(x-f[0],y-f[1])<6 for f in [(-441,200),(-439,231),(-414,234),(-586,335),(-569,335)]):continue
   if lname=='hongze' and x<-795 and -231<y<-201:continue
   if r.random()<(.68 if lname=='hongze' else .26):
    z=u(-1.4,1.25);v=p+out*z;cedar(*v,-.55+max(0,z)*.32,u(11,21))
   else:
    broad(*(p+out*u(2.2,5.4)),u(8,16))
   if idx%6==0:broad(*(p+out*u(6.4,9.5)),u(12,19))
 # Remove leftover randomized west-bank stones; preserve the independent shore generator elsewhere.
 for obj in list(edge.objects):
  x,y,z=obj.location
  if -232<y<-173 and x<-810 and obj.name.startswith('驳岸石'):D.objects.remove(obj,do_unlink=True)
 westbank(common,jsonload('shore')['hongze'])
 # winter_24: continuous evergreen backdrop south of the pavilion, three clusters to its north.
 for j,(x,y,ht,i) in enumerate([(-816.60,-199.58,14.7,2),(-817.53,-197.96,13.5,1),(-815.25,-196.40,15.7,0),(-819.36,-189.13,12.9,2),(-817.10,-187.55,11.9,0),(-816.7,-180.80,13.3,1),(-815.3,-175.92,12.3,1)]):
  cedar(x,y,-.55,ht,i,True)
 for x,y,sz in [(-821.53,-213.37,.692),(-822.98,-219.94,.587),(-824.81,-220.11,.659),(-827.82,-214.82,.788),(-828.54,-200.15,.684)]:
  palm(x,y,sz)
 for x,y,h in [(-829,-222.3,14.6),(-829.94,-211.5,13.4),(-834.7,-201.2,16.2),(-829.1,-193,17.3),(-826.2,-185.9,14.1),(-833.1,-175.6,17.3),(-829.5,-168.8,19.2)]:
  broad(x,y,h,k=0)
 return meshlib
def life(common,seasons):
 import aquatic as aq
 birds=section('10　两湖 · 黑天鹅',common);water=section('夏 · 莲塘',seasons[1]);reeds=section('11　水生草本',common)
 def move(grp):shift(list(b.context.collection.objects),grp,(0,0,-.55))
 for x,y,a,k in [(-461.24,221.05,-.3,32),(-459.70,221.53,.088,28),(-805.6,-207.92,1.64,13),(-804.5,-211.79,1.02,18)]:aq.swan(x,y,a,k)
 move(birds)
 for j,(x,y,d) in enumerate([(-466.21,218.1,1.45),(-469.3,220,2.66),(-458.2,217.6,1.12),(-463.5,225.7,2.7),(-456.8,225.5,2.68),(-454.3,227.7,3.55),(-475.2,217.6,2.42),(-474,216.3,2.4),(-449,224.6,2.3),(-457.3,217.5,.84)]):aq.lotus_patch(x,y,d,j+31)
 # Edge plants are thinly linked between patches in bands along the shallows.
 margin=random.Random(788)
 for k in range(58):
  if k<25:
   x=margin.uniform(-473,-465.85);y=margin.uniform(215.82,218.75)
  elif k<41:
   x=margin.uniform(-456.4,-450.55);y=margin.uniform(217.32,222.45)
  else:
   x=margin.uniform(-467.61,-456.61);y=margin.uniform(224.09,226.95)
  aq.lotus_patch(x,y,margin.uniform(.17,.31),1521+k)
 for j,(x,y,dist) in enumerate([(-464.6,217.21,.48),(-465.2,216.38,.46),(-458.72,216.16,.62),(-457.1,216.38,.92),(-454.8,218.6,.84),(-454.0,217.78,.66),(-461.1,225.67,.71),(-461.91,226.32,.53),(-453.9,223.63,.88),(-452.9,220.46,1.18),(-457.3,224.41,.48),(-450.08,221.23,.56),(-466.67,219.45,.84),(-463,219.21,.34)]):
  aq.lotus_patch(x,y,dist,156+j)
 aq.lotus(-461,218.82,.86,57);aq.lotus(-461.26,218.99,.728,44,'bud')
 aq.lotus_patch(-461.89,218.99,.31,951)
 aq.lotus_patch(-461.23,219.41,.54,77)
 move(water)
 rr=random.Random(102)
 for j in range(24):aq.reed_clump(-469+j*1.08,216-(j*.21)+rr.uniform(-.13,.86),j,radius=.38)
 move(reeds)
