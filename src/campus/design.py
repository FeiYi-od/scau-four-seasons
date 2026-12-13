# SPDX-License-Identifier: MIT
from drafting import *
openstage('structures')
override={383469184:(0,'体育教研部 · 12 号楼'),205502451:(0,'泰山 9 栋学生宿舍'),317102400:(3,'绿榕园饭堂'),8503653:(0,'兽医学院 47 号楼'),8503654:(0,'动物科学学院 48 号楼'),693341414:(0,'人文与法学学院 7 号楼'),205503548:(0,'教师发展中心所在楼'),857432476:(0,'原国立中山大学娱乐场 13 号楼'),614119183:(5,'图书馆 · 后座'),614119184:(4,'图书馆 · 总馆'),614119185:(3,'图书馆 · 信息楼'),205495146:(7,'第四教学大楼'),957193796:(7,'第五教学大楼'),205485830:(7,'第六教学大楼'),693383712:(1,'华瑞亭'),693481410:(1,'湿地水亭'),205486720:(7,'经济管理学院'),205485826:(2,'田家炳体育馆'),1091015028:(3,'启林北综合训练馆'),205491391:(3,'荷园饭堂'),205381523:(6,'公共基础课实验教学中心'),613936879:(2,'莘园饭堂'),317102401:(3,'西园饭堂'),400487945:(6,'农学院'),400487949:(6,'园艺学院'),1005782930:(5,'林学与风景园林学院'),1005782929:(5,'生命科学学院'),914297532:(6,'科技资环大楼'),693341416:(6,'工程学院'),8504759:(5,'食品学院'),693341412:(2,'丁颖故居')}
floors={};index=[];seen=0
def tower(m,xy,R,z=0):
 x,y=xy
 for j in range(3):m.prism(Point(x,y).buffer(R*(1.18-.09*j),quad_segs=2),-1,z+.17*(j+1),'slate')
 for j in range(8):
  a=j*pi/4;m.box(x+.78*R*cos(a),y+.78*R*sin(a),z+2.45,.235,.235,4.03,'wood',a)
  for u in range(8):
   def tip(j,f):
    a=j*pi/4;return (x+R*1.3*(1-f)*cos(a),y+R*1.3*(1-f)*sin(a),z+4.32+f*f*R*.81)
   m.surf([tip(j,u/8),tip(j+1,u/8),tip(j+1,(u+1)/8),tip(j,(u+1)/8)],'jade')
def library(m):
 # Reconstruct the southern staircase, gridded facade and thin white cap from the library's front photograph.
 X,Y=-496,19;rot=radians(11.73)
 def box1(u,v,z,s,d,h,c):
  m.box(X+u*cos(rot)-v*sin(rot)-ox,Y+u*sin(rot)+v*cos(rot)-oy,z,s,d,h,c,rot)
 for k in range(32):box1(-9.92,-33.8+.512*k,.073*(k+1),28.0,.517,.146*(k+1),'pale')
 box1(-9.92,-15.48,2.32,30,3.95,4.68,'granite')
 box1(-9.92,-14.1,12.02,32,.62,15,'brick')
 box1(-9.92,-14.89,6.29,22,.38,3.6,'shade')
 for j in range(10):box1(-20.30+j*2.3,-15.22,6.25,.105,.12,3.6,'frame')
 for j in range(32):
  x=-25.17+j*.984
  box1(x,-14.49,13.29,.905,.15,10.21,'glassA' if j%7 else 'glassB')
  box1(x-.47,-14.635,13.29,.087,.09,10.21,'white')
 for j in range(19):box1(-9.92,-14.685,8.2+j*.567,31.57,.16,.082,'white')
 for j in [-15.8,-11,-6,6,11,15.8]:box1(j-9.92,-14.78,14.96,.79,1.1,16.36 if abs(j)>=11 else 9.07,'brick')
 box1(-9.92,-9,21,32.1,10,4.24,'glassC')
 for j in range(5):box1(-9.92,-14.21,19.3+j*.77,32.1,.18,.072,'white')
 box1(-9.92,-9,23.3,38.96,19,.91,'white');box1(-9.92,-16.91,8.15,23,4.85,.49,'white')
 for j in range(9):box1(-9.92+(.5*j-2)*5.62,-14.77,6.25,.16,.26,3.52,'frame')
 for j in [-1,1]:
  for k in range(33):
   box1(-9.92+j*14.4,-33.8+.512*k,.146*(k+1)-.21,1.03,.52,.83,'brick')
   box1(-9.92+j*14.4,-33.8+.512*k,.146*(k+1)+1.04,.085,.53,.09,'frame')
   if k%3==0:box1(-9.92+j*14.4,-33.8+.512*k,.146*(k+1)+.59,.075,.075,1.19,'frame')
def shed(m,p,z):
 w,d,a=rectaxis(p);q=p.minimum_rotated_rectangle.centroid
 for j in range(19):
  def pt(t,s):return (q.x+w*s*cos(a)-t*d*.52*sin(a),q.y+w*s*sin(a)+t*d*.52*cos(a),z+.29+4.1*(1-t*t))
  u=j/9.5-1;v=u+1/9.5
  m.surf([pt(u,-.506),pt(u,.506),pt(v,.506),pt(v,-.506)],'alum' if j%3 else 'slate')
  for k in [-.506,.506]:m.surf([pt(u,k),pt(v,k),(*pt(v,k)[:2],z),(*pt(u,k)[:2],z)],'frame')
def construction(m,p,b,r):
 i=b['id'];t=b['tags'];kind=t['building'];q=override.get(i,(0,''))
 nm=q[1] or b['name'].replace('华南农业大学','').strip()
 if i in range(865561494,865561498):nm='原'+nm+' · 旧址'
 if i==1154193763:nm='校医院 · 北门'
 aliased=b['source']=='EAB';dorm=kind in ('residential','apartments','dormitory') or '宿舍' in nm
 lab=('教学' in nm or '学院' in nm or '实验' in nm or '图书馆' in nm)
 hall=i in (205485826,1091015028);dining=any(k in nm for k in ['园饭堂','芷园','食堂','餐厅','绿榕园'])
 if not nm:nm=('住宅' if dorm else '教学科研楼' if kind=='university' else '待核建筑' if aliased else '配套用房')
 if '亭' in nm or p.area<44 and not aliased:
  tower(m,(0,0),max(1.45,min(4,sqrt(p.area/pi))));return nm,1,'亭台'
 locfloor=int(t.get('building:levels','0')) if str(t.get('building:levels','0')).isdigit() else 0
 f=locfloor or q[0] or (r.choice([5,6,6,7]) if dorm else 1 if p.area<146 else 2 if p.area<350 else 3 if p.area<585 else r.choice([4,5,6]))
 floor=3.15 if dorm else (5.6 if hall else 4.31 if '图书馆' in nm or dining else 3.83 if lab else 3.52)
 h=f*floor+.43
 key='宿舍' if dorm else '体育建筑' if hall else '餐饮' if dining else '教学' if lab else '配套'
 wall=('brick' if lab or '图书馆' in nm else r.choice(['ochre','brick2','pale','terra','cream'] if dorm else ['brick','brick2','plaster','cream','lightstone','ochre']))
 top=r.choice(['tar','tin','ash','dust']);trim=r.choice(['plaster','pale','frame'])
 if hall:wall='plaster'
 if not inner:wall=r.choice(['ctx1','ctx2','ctx3']);top=r.choice(['tin','dust','ash','tar','tar'])
 if i==957193796:wall='terra'
 if i in (205495146,205381523):wall='bluewall';trim='plaster'
 east=p.buffer(.38,join_style=2,mitre_limit=2)
 m.prism(p,-2.8,h,wall);m.prism(east,-.36,.47,'granite')
 m.prism(east,h-.29,h+.16,trim,top)
 m.prism(p.difference(p.buffer(-.245,join_style=2)),h+.155,h+.71,'ledge','pale')
 if not inner and p.area<48:return nm,f,key
 bigwindow=lab or dining;detailed=lab or dorm or dining
 for ring in [p.exterior,*p.interiors]:
  xy=list(ring.coords)
  for A,B in zip(xy,xy[1:]):
   L=math.dist(A,B);a=atan2(B[1]-A[1],B[0]-A[0]);dx=cos(a);dy=sin(a)
   if L<2.32:continue
   def pt(u,v,z):return (A[0]+dx*u+dy*v,A[1]+dy*u-dx*v,z)
   def bar(u,v,z,w,d,h,c):m.box(*pt(u,v,z),w,d,h,c,a)
   def pane(u,v,z,w,h,c):
    m.surf([pt(u-.5*w,v,z-.5*h),pt(u+.5*w,v,z-.5*h),pt(u+.5*w,v,z+.5*h),pt(u-.5*w,v,z+.5*h)],c)
   n=max(1,round((L-.9)/(3.42 if dorm else 4.14)));step=(L-.65)/n
   if L>9:
    for k in range(1,f):bar(L/2,.15,.28+k*floor,L+.17,.57 if not dorm else .87,.18,trim)
    if detailed:
     for j in range(0,n+1,2 if lab else 3):
      bar(.33+j*step,.16,h*.48,.51,.45,h-.62,trim if lab else wall)
   highres=inner and (lab or dorm or dining or hall or not aliased)
   extra=random.Random(str(i)+str(A))
   if highres and L>10:
    for j in range(0,n,5):
     u=.288+j*step
     bar(u,.63,h*.522,.132,.135,h-.31,'frame')
     for k in range(f):bar(u,.626,.86+k*floor,.173,.185,.072,'steel')
   for j in range(n):
    u=.325+(j+.5)*step;ww=step*(.77 if bigwindow else .67);wh=floor*(.596 if bigwindow else .55)
    for k in range(f):
     z=.31+floor*(k+.536);glass=r.choices(['glassA','glassB','shade','glassC','curtain'],[7,5,3,2,1])[0]
     if k==0 and j==n//2 and n>4:
      pane(u,.077,1.9,ww+.14,3.36,'shade');bar(u,1.08,3.47,min(ww+1.45,5.36),2.5,.21,'pale')
      bar(u,.67,.28,ww+.58,1.56,.32,'slate')
      if highres:
       for side in (-1,1):
        bar(u+side*(ww*.5+.057),.37,1.87,.19,.63,3.39,trim)
        bar(u+side*.132,.21,1.45,.027,.09,.63,'frame')
        pane(u+side*ww*.25,.11,1.51,ww*.467,2.32,'glassB')
       for pz in [.15,2.74,3.14]:bar(u,.145,pz,ww,.125,.071,'frame')
       bar(u,.145,1.67,.082,.126,2.87,'frame')
       for stepid in range(3):bar(u,1.52+stepid*.31,.186-stepid*.171,ww+.65,.32,.171,'granite')
      continue
     pane(u,.064,z,ww,wh,glass);pane(u,.085,z,.078,wh,'frame')
     if detailed:pane(u,.085,z+.241*wh,ww,.088,'frame')
     if highres:
      for side in [-1.,1.]:
       bar(u+side*ww*.5,.10,z,.069,.152,wh+.089,trim)
       pane(u,.101,z+side*wh*.5,ww+.024,.074,'frame')
      if extra.random()<.154:
       # Top hinged glazing standing away from wall. Lower edge catches a different sky reflection.
       q=wh*.235;deep=extra.uniform(.14,.44)
       m.surf([pt(u-ww*.46,deep,z+wh*.23),pt(u-.044,deep,z+wh*.23),pt(u-.044,.099,z+wh*.46),pt(u-ww*.46,.099,z+wh*.46)],'glassB')
       bar(u-ww*.24,deep,z+wh*.23,ww*.445,.044,.037,'frame')
      if lab and j%3==0 and k>0:
       bar(u-ww*.22,.34,z-.69*wh,.81,.42,.51,'alum')
       for t in range(5):pane(u-ww*.22,.56,z-.69*wh-.14+t*.071,.646,.027,'grille')

     if (lab or dining or hall) and inner:
      bar(u,.23,z-.52*wh,ww+.29,.56,.12,'ledge')
      if j%3==1 and k>0:bar(u-ww*.54,.28,z,.11,.65,wh+.08,trim)
     elif dorm and n>4 and k>0:
      if abs(dx)>.67 or L>28:
       bar(u,.42,z-.91,step-.033,1.18,.142,'pale')
       if highres:
        for col in range(15):pane(u+(col-7)*step*.062,1.01,z-.42,.036,.88,'frame')
        bar(u,1.01,z-.74,step,.055,.053,'steel')
       else:pane(u,1.01,z-.32,step*.94,.56,'grille')
       bar(u,1.01,z+.03,step,.08,.069,'frame')
       bar(u-step*.47,.54,z+.35,.12,1.14,2.67,wall)
       if r.random()<.23:
        for l in range(r.choice([1,2,3])):
         cu=u+step*(l-1)*.17;cl=r.uniform(.5,.99);dye=r.choice(['linen','navy','cotton','clay'])
         for strip in range(8):
          def hem(s,v):return pt(cu+(s-4)*.058,.918+.033*sin(s*2.4+v*1.76),z+.85-cl*v+.024*v*sin(s*.99+l))
          m.surf([hem(strip,1),hem(strip+1,1),hem(strip+1,0),hem(strip,0)],dye)
         for d in [-.17,.17]:bar(cu+d,.924,z+.871,.017,.04,.083,'wood')
        bar(u,.924,z+.893,step*.86,.035,.033,'steel')
      if j%3==0 and r.random()<.69:bar(u+ww*.47,.34,z-.39,.77,.51,.62,'alum')
 if i==614119184:library(m)
 if hall:shed(m,p,h+.7)
 elif p.area>185:
  roof=p.buffer(-3.2)
  if not roof.is_empty:
   a=rectaxis(p)[2];pos=roof.representative_point()
   m.box(pos.x,pos.y,h+1.69,5.54,4.34,3.21,wall,a);m.box(pos.x,pos.y,h+3.35,5.98,4.72,.22,trim,a)
   for j in range(min(18,int(p.area/133))):
    x,y=r.uniform(roof.bounds[0],roof.bounds[2]),r.uniform(roof.bounds[1],roof.bounds[3])
    if roof.contains(Point(x,y)):
     m.box(x,y,h+.614,1.8,1.32,.91,'alum',a);m.box(x,y,h+1.084,1.31,.98,.04,'grille',a)
 if p.area>295 and inner and not hall:
  L,W,a=rectaxis(p);origin=p.minimum_rotated_rectangle.centroid
  def roofpoint(u,v):return origin.x+u*cos(a)-v*sin(a),origin.y+v*cos(a)+u*sin(a)
  # Service lanes, roof slabs, repetitive cooling fans; individually seeded service cores.
  q=p.buffer(-.71,join_style=2)
  if not q.is_empty:
   for y in np.arange(-W*.48,W*.49,7.4 if lab else 5.4):
    line0=LineString([roofpoint(-L,y),roofpoint(L,y)])
    rib=q.intersection(line0.buffer(.045 if lab else .029,cap_style=2));m.prism(rib,None,h+.188,'joint')
   for x in np.arange(-L*.49,L*.5,8.1):
    rib=q.intersection(LineString([roofpoint(x,-W),roofpoint(x,W)]).buffer(.033,cap_style=2));m.prism(rib,None,h+.184,'joint')
   if p.area>1100:
    for x in [-L*.32,L*.32]:
     for y in [0,W*.18,-W*.18]:
      u,v=roofpoint(x,y)
      if not p.contains(Point(u,v).buffer(3.65)):continue
      m.box(u,v,h+1.55,4.2,4.84,2.87,trim,a);m.box(u,v,h+3.16,4.54,5.33,.34,'slate',a)
      break
   if dorm or lab:
    skin=p.buffer(-1.74)
    for side in [1,-1]:
     if side<0 and r.random()<.42:continue
     x0=r.uniform(-.36,-.05)*L
     for j in range(min(12,int(L/6))):
      u=x0+2.31*j;v=.272*W*side;X,Y=roofpoint(u,v)
      if not skin.contains(Point(X,Y)):continue
      m.box(X,Y,h+.33,1.83,1.46,.26,'ledge',a)
      m.box(X,Y,h+.91,1.63,1.21,.92,'alum',a)
      m.box(X,Y,h+1.39,1.26,.94,.052,'grille',a)
      for kk in [-.36,0,.36]:
       x1,y1=roofpoint(u+kk,v);m.box(x1,y1,h+1.423,.049,.94,.035,'frame',a)
 return nm,f,key
for j,(b,g) in enumerate(building):
 i=b['id'];inner=site.contains(g.centroid)
 if i in special or i==205495150 or i in (516062691,516062693,516063459,516063460,986109451,'72bc83a8-6cd6-49a7-ab75-4d7b633a5998','03148d54-005f-426a-99f6-f6ea00ca288f'):continue
 for p in slices(g.simplify(.30)):
  if p.area<7:continue
  ox,oy=p.centroid.coords[0];m=Piece();rng=random.Random(str(i))
  q=sh.orient_polygons(affinity.translate(p,-ox,-oy))
  n,f,k=construction(m,q,b,rng);reg=district(ox,oy) if inner else '校外环境'
  if inner:
   addr=b['tags'].get('addr:place','')
   reg=next((k for k in ('启林北','启林南','华山','燕山','嵩山','泰山','茶山') if k in addr),reg)
   if reg=='启林南' and (ox>1340 and oy>200 or i==969710195):reg='启林北'
  h=level(ox,oy);aa=str(i)[:10]
  info={'地理编码':str(i),'来源':b['source'],'地上层数':f,'楼层依据':'启林分馆七楼，其他翼推定' if i==957193796 else '图书馆布局' if i in [614119183,614119184,614119185] else 'OSM' if b['tags'].get('building:levels') else '估算','立面':'类型推定' if i!=614119184 else '南入口实景比例重建，其他面估算'}
  m.finish('校舍 / '+reg+' / '+k if inner else '校外环境 / 周边建筑',n+' ｜ '+aa,(ox,oy,h),info)
  index.append({'建筑':n,'片区':reg,'类别':k,'东':round(ox,2),'北':round(oy,2),'估计基面':round(h,2),**info})
import csv,collections
with open('build/建筑台账.csv','w',encoding='utf-8-sig') as fp:
 out=csv.DictWriter(fp,index[0].keys());out.writeheader();out.writerows(index)
print(collections.Counter(a['片区'] for a in index))
