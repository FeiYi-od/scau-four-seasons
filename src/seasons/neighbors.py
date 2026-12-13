# SPDX-License-Identifier: GPL-3.0-only
"""3D architecture for context within the four camera studies. See research/周边建筑.md."""
from studio import *
import architecture as ar
# Re-use the component study meshes, not flattened views or the former presentation materials.
assets={'library':('图书馆 · 总馆、信息楼及档案楼','614119183/4/5'),
        'hong':('红满堂','205489317'), 'museum':('华南农业博物馆','205503560'),
        'schoolgate':('农林讲习所门楼','复建位置推定'), 'econ':('经济管理学院','205486720'),
        'six':('第六教学大楼','205485830'), 'five':('五号楼','614119155')}
# Additional structures are only built within the working domains, not across the school.
# Levels for untagged buildings are approximate. Store both source and uncertainty on each mesh.
floors={205503548:7,205503562:4,317102400:5,383469181:4,383469182:3,383469183:3,383469184:2,599670062:6,
        599670063:6,599670065:6,613986253:5,693341412:2,693376766:6,693376767:6,693487419:4,
        694564811:2,754556855:7,856284169:6,856284170:6,857432470:4,857432476:2,865561494:3,
        875393865:4,966503354:5,966503355:5,966503356:7,966503358:6,1065818656:4,1065818657:4,1065818658:4,
        1152354205:3,1575982219:2,1575982220:4,1575982222:3,1575982224:2,1575982226:3,1575982229:3}
def materials():
 # Tinted laminated glazing with separate finish for the older buildings.
 items=[ar.material(k) for k in ('朱陶面砖','黛红面砖','走廊米白漆','乳白石漆','基座花岗石','女儿墙收边',
                                  '铝窗框','空调机箱','黑色龙骨','绿釉筒瓦','不锈钢','带锈石')]
 for name,c,rough,met in [('旧幕墙','3F555B',.15,.45),('浅色镀膜','788887',.12,.31),('深色镀膜','2B3B43',.105,.51),('蓝灰玻璃','597888',.095,.39)]:
  m=basic('校舍 · '+name,c,rough,met)
  t=m.node_tree;bs=t.nodes['Principled BSDF'];bs.inputs['Coat Weight'].default_value=.43;bs.inputs['Coat Roughness'].default_value=.09
  uv=nod(t,'TexCoord',-960,240);a=noise(t,uv,'Object',.7,-610,190,detail=2);bn=nod(t,'Bump',-300,160)
  wire(t,a,0,bn,'Height');bn.inputs['Distance'].default_value=.012;bn.inputs['Strength'].default_value=.52
  wire(t,bn,0,bs,'Normal');items.append(m)
 items += [basic('檐下 · 阴面','53473c'),basic('铁灰瓦','52534f',.71),basic('旧砖 · 风化','95553e',.76),
           basic('遮阳帘','b7ada0',.8),basic('葡萄架 · 防锈漆','78756d',.64,.16),basic('水泥屋面','827d72',.82)]
 return items
def convert(t):
 if t in ('29424c','304443','394545','384748','334c50'):return 14
 if t in ('567073','385864','468297','637571'):return 12
 if t in ('87a5a3','789087','cbd9d3'):return 13
 if t in ('577a82','428584'):return 15
 if t in ('245448','336959','367463','579581','617773'):return 9
 r,g,b=bytes.fromhex(t)
 if r>g*1.35 and r>115:return 1 if r<176 else 0 if r<197 else 18
 if r>g*1.3:return 16
 if r>230:return 2
 if r>204 and g<187:return 11
 if r>198:return 3
 if r>164:return 4
 if r>126:return 6
 return 16
def library_additions(group,mats,x,y,theta):
 q=Batch();b=q.cube
 # Reading-room bays: transoms, four vertical mullions, sill, raised roof coping.
 def block(cx,cy,w,d,num,h):
  for side in (-1,1):
   for axis in (0,1):
    length,deep=(w,d) if axis==0 else (d,w)
    nx=round(length/7.15);nx=max(nx,2)
    spacing=length/nx
    def panel(s,m,z,l,t,r,co):
     if axis:b(cx+side*(deep/2+m),cy+s,z,t,l,r,co)
     else:b(cx+s,cy+side*(deep/2+m),z,l,t,r,co)
    for off,z,l,h1,co in [(-.16,.58,.19,.49,0),(-.16,.849,.27,.061,5)]:
     panel(0,off,h*num+z,length,l,h1,co)
    for j in range(nx):
     s=(j+.5-nx*.5)*spacing
     for k in range(num):
      z=h*(k+.49)
      for zoff in (-.31,.13,.306):panel(s,.129,z+zoff*h,spacing-.8,.135,.059,6)
      for off in (-.5,-.25,.25,.5):panel(s+off*(spacing-.88),.139,z,.069,.131,h*.62,6)
      panel(s,.177,z-.324*h,spacing-.67,.367,.117,4)
      if (j+2*k+axis)%7==0:
       panel(s-.81,.063,z+.035*h,1.45,.019,.173*h,19)
  for shift in (-1,1):
   # Roof ventilators and paired louvres.
   cy0=cy+shift*(d/2-3.14);cx0=cx+(-1 if cy>28 else 1)*(w/2-6.7)
   b(cx0,cy0,h*num+.732,3.92,1.63,.83,4)
   b(cx0,cy0,h*num+1.17,4.06,1.76,.09,7)
   for k in range(3):
    q.tube([V((cx0+1.25*(k-1),cy0,z1)) for z1 in (h*num+1.21,h*num+1.29)],[.55,.55],14,8)
    b(cx0+1.25*(k-1),cy0,h*num+1.22,.79,.79,.028,8)
    for i in range(-3,4):b(cx0+1.25*(k-1),cy0+.136*i,h*num+1.297,.98,.026,.01,6)
 for data in [(45,-39.44,42.1,50.5,4,4.66),(49,18.42,33.7,23,4,4.66),(49.95,63,35.5,23,4,4.48),
              (-38.83,7.41,38.3,18.1,4,4.48),(-42.73,42.73,38.27,16.26,4,4.48),(-12.48,55.94,39.48,10.39,5,3.85),
              (-55.62,-51.41,30.69,19.78,3,4.42),(-51.28,-37.15,20.29,8.29,3,4.42),(-50.2,-66.19,15.4,11.31,3,4.42)]:block(*data)
 arc=[(-40,-72),(-34.4,-71.3),(-30.3,-69.9),(-24.8,-67.5),(-20.2,-64.6),(-17.5,-61.3),(-14.1,-56.4),(-12.6,-53.1)]
 for a,c in zip(arc,arc[1:]):
  dx,dy=c[0]-a[0],c[1]-a[1];l=hypot(dx,dy);ang=atan2(dy,dx)
  for j in range(3):
   for i in range(1,4):
    b(a[0]+dx*i/4+dy*.155/l,a[1]+dy*i/4-dx*.155/l,2.35+4.3*j,.071,.116,2.66,6,ang)
   b(a[0]+dx/2+dy*.155/l,a[1]+dy/2-dx*.155/l,2.91+4.3*j,l,.116,.088,6,ang)
  b(a[0]+dx/2,a[1]+dy/2,13.96,l,.18,.851,0,ang)
 for i in range(21):b(-6,1.98*(i-10),23.69,34.34,.071,.093,6)
 for x1 in [-6+2.05*i for i in range(-7,8)]:b(x1,-19.79,20.74,.053,.19,3.19,6)
 for z1 in (19.3,20.35,21.55,22.33):b(-6,-19.85,z1,32.7,.101,.084,3)
 for side in (-1,1):
  for k in range(13):
   x1=-6+side*10.02;y1=-39.88+10.3*k/12
   q.tube([V((x1,y1,z1+4.6*k/12)) for z1 in (0,1.18)],[.041,.041],6,10)
  for z1 in (.53,.84,1.18):q.tube([V((-6+side*10.02,-39.88,z1)),V((-6+side*10.02,-29.58,z1+4.6))],[.038,.038],6,10)
 name='图书馆 · 窗楣、采光顶、屋盖及护栏'
 add(name,q.finish(name,mats),group,(x,y,0),float(theta))

def special(lib,dst,mats):
 for k,(name,source) in assets.items():
  v=lib[k+'_vertices'];f=lib[k+'_faces'];colors=lib[k+'_swatches']
  x,y,z,theta,sx,sy,sz=lib[k+'_xform']
  if k=='library':library_additions(dst,mats,x,y,theta)
  # Palette lookup maps each source face to architecture materials.
  lut,ids=np.unique(colors,axis=0,return_inverse=True)
  mat=np.array([convert(bytes(co).hex()) for co in lut],dtype='i4')[ids.ravel()]
  m=mesh(name,v.tolist(),f.tolist(),mats,mat)
  o=add('邻景｜'+name,m,dst,(x,y,z),float(theta),(sx,sy,sz));o['位置依据']=source
  o['精度']='工作区既有外观模型 · 更换材质，作中远景使用'
def site_building(g,mats):
 n=g['way'];r=random.Random(n+1531);x,y=g['center'];t=g['tags'];q=Batch()
 levels=int(t.get('building:levels') or floors[n]);dorm=t.get('building') in ['residential','dormitory']
 residential=n==693341412
 old=n in (383469181,383469182,693341412)
 school=n==205503548
 color=3 if residential else (r.choice([3,3,11]) if dorm else (0 if school else r.choice([0,0,1,3,11])))
 frame=6 if not dorm else 3
 floor=3.14 if dorm else 3.55 if residential else 4.20 if school else 3.83
 h=levels*floor+.33
 pts=[V((a-x,c-y,0)) for a,c in g['xy'][:-1]]
 if sum(a.x*b.y-a.y*b.x for a,b in zip(pts,pts[1:]+pts[:1]))<0:pts.reverse()
 up=V((0,0,1))
 q.face([p+up*h for p in pts],21)
 q.face([p-up*.04 for p in pts[::-1]],4)
 best=max((p1-p).length for p,p1 in zip(pts,pts[1:]+pts[:1]))
 for a,b in zip(pts,pts[1:]+pts[:1]):
  l=(b-a).length
  if l<.01:continue
  u=(b-a)/l;d=u.cross(up);theta=atan2(u.y,u.x)
  def pos(s,w,z):return a+u*s+d*w+up*z
  def box(s,w,z,sz,depth,dz,co):q.cube(*pos(s,w,z),sz,depth,dz,co,theta)
  def pane(s,w,z,sz,dz,co):
   q.face([pos(s+e*sz,w,z+i*dz) for e,i in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]],co)
  q.face([a-up*.04,b-up*.04,b+up*h,a+up*h],color)
  box(l/2,.046,.26,l+.1,.14,.54,4)
  box(l/2,.21,h-.16,l+.41,.59,.29,2 if school or residential else 3)
  if not old:
   box(l/2,-.086,h+.38,l+.12,.223,.77,color)
   box(l/2,-.086,h+.77,l+.209,.318,.092,5)
   if l>9 and not dorm:
    box(l*.25,-2.8,h+.81,3,2,1.52,4)
    for j in [-1,1]:
     box(l*.25+j*.7,-2.8,h+1.61,1.28,1.24,.11,8)
     for i in range(6):box(l*.25+j*.7,-3.34+i*.207,h+1.685,1.26,.032,.029,6)
  if l<2.84:continue
  count=max(1,round(l/(3.61 if dorm else (3.52 if residential else 4.09))))
  step=l/count;w=step*(.77 if school else .57 if residential else .67)
  if not residential:
   for i in range(1,levels):box(l*.5,.092,.32+floor*i,l+.18,.28,.153,3 if not old else 18)
  if l>10 and not residential:
   for i in [1,l-1]:box(i,.15,h*.5,.116,.16,h-.35,5)
  for j in range(count):
   s=step*(j+.5)
   for i in range(levels):
    z= .33+floor*(i+.51);wh=floor*.535
    entry=not i and j==count//2 and (l>best*.8 or (l>11 and r.random()<.25))
    if entry:
     z=1.55;wh=3.06
     box(s,.82,3.20,w+.86,1.77,.195,3);box(s,.64,.09,w+.9,1.29,.18,4)
    sills=not dorm or abs(d.x)>.78 or l<10
    mat=r.choice([12,12,13,14,14,15])
    pane(s,.036,z,w+.14,wh+.11,8)
    pane(s,.051,z,w,wh,mat)
    if not entry and r.random()<.32:
     f=r.uniform(.125,.85)*wh
     pane(s,.071,z+wh*.5-f*.5,w,f,19 if r.random()<.3 else 13)
    for e in (-1,1):
     pane(s+e*w*.5,.08,z,.083,wh+.076,frame)
     if not residential:pane(s+e*w*.166,.084,z,.049,wh,frame)
    if residential or entry:pane(s,.083,z,.059,wh,frame)
    pane(s,.087,z+wh*.22,w,.067,frame)
    box(s,.12,z-wh*.5,w+.21,.273,.096,4)
    if not sills and not entry:
     box(s,.533,z-wh*.5-.215,step,1.11,.179,4)
     box(s,1.04,z-wh*.5+.26,step,.115,.81,3)
     box(s,1.04,z-wh*.5+.86,step,.045,.058,8)
     box(s-step*.5,.52,z, .112,1.1, floor,3)
     for i0 in (-1,1):box(s+i0*step*.33,1.04,z-wh*.5+.76,.029,.034,.22,8)
    elif not residential and not entry and r.random() < (.49 if dorm else .26):
     side=r.choice([-1,1]);c=s+side*(w*.5-.42);p=z-wh*.5-.42
     box(c,.271,p,.896,.436,.61,7);pane(c-.12,.492,p,.444,.447,8)
     for i0 in range(3):pane(c-.12,.494,p+.13*(i0-1),.448,.031,6)
     box(c,.263,p-.337,.96,.384,.051,5)
 if old:
  # Roof is inferred from the longest wall and orthogonal projection, preserving wall outlines.
  p1,p2=max(zip(pts,pts[1:]+pts[:1]),key=lambda ps:(ps[1]-ps[0]).length)
  axis=(p2-p1).normalized();cross=up.cross(axis)
  def mid(u):
   v=[p.dot(u) for p in pts];return (max(v)+min(v))/2,(max(v)-min(v))/2+.65
  u,w=mid(axis);v,d=mid(cross);c=u*axis+v*cross+up*h
  corners=[c+axis*(j*w)+cross*(i*d) for j,i in [(-1,-1),(1,-1),(1,1),(-1,1)]]
  lo=c-axis*(w-.72*d)+up*(.44*d);hi=c+axis*(w-.72*d)+up*(.44*d)
  roof=17 if residential else 9
  for poly in [[corners[0],corners[1],hi,lo],[corners[1],corners[2],hi],[corners[2],corners[3],lo,hi],[corners[3],corners[0],lo]]:q.face(poly,roof)
  for a,b in zip(corners,[lo,hi,hi,lo]):q.tube([a,b],[.139,.156],8,roof)
  q.tube([lo,hi],[.16,.16],8,roof)
 return q,levels
def build(common):
 group=section('12　邻楼 · 四处样区',common);landmarks=section('中远景 · 已有地标几何',group)
 mats=materials()
 with np.load(root/'stage/neighborhood.npz',allow_pickle=False) as lib:special(lib,landmarks,mats)
 extras=section('四周校舍 · 按轮廓与估算立面',group)
 data=json.loads((root/'research/geo/context.json').read_text())['features']
 for g in data:
  if g['way'] not in floors:continue
  q,l=site_building(g,mats)
  name=g['tags'].get('name','校舍').strip()+' · '+str(g['way'])
  o=add(name,q.finish(name,mats),extras,(*g['center'],0))
  o['OSM']=str(g['way']);o['层数']=l;o['依据']='地图层数' if 'building:levels' in g['tags'] else ('校报层数' if g['way']==693341412 else '层数估计')
 # Extend just below grade in the two cases where registered footprints exceed the base.
 ground=D.materials.get('草海 · 枯荣斑驳') or basic('庭院地坪','808472',.82)
 q=Batch();q.cube(13,-412,-.399,150,145,.76);q.cube(-919,-15,-.399,75,132,.76)
 add('五号楼与经管地坪衔接',q.finish('衔接地坪',[ground]),extras)
 return group
