# SPDX-License-Identifier: GPL-3.0-only
"""Shopfitting with fixed, open and refrigerated bays. All work surfaces are in metres."""
from merch62 import *
P=.93
LOW=(.151,.426,.701,.976,1.251)
WALL=(.157,.425,.693,.961,1.229,1.497,1.765)
BULK=(.157,.587,.854,1.121,1.388,1.655)
COLD=(.365,.622,.879,1.136,1.393,1.650)
OPEN=(.377,.603,.829,1.055,1.281,1.507,1.733)
TIER={'island':LOW,'end':LOW,'wall':WALL,'bulk':BULK,'cold':COLD,'open':OPEN}
DEPTH={'island':.392,'end':.346,'wall':.423,'bulk':.423,'cold':.423,'open':.423}
TOP={'island':1.509,'end':1.509,'wall':2.02,'bulk':1.94,'cold':1.907,'open':1.921}
COLD_BAY=('cold','open')
MINT='teal'
def deck(g,z,deep,chilled):
 # Standard 18 mm rolled shelf with stiffened front edge and clear price channel.
 g.box((0,(deep+.012)*.5,z-.009),(.886,deep+.012,.018),'ivory' if not chilled else 'liner')
 g.box((0,.014,z-.029),(.884,.020,.023),'rail')
 g.box((0,-.0028,z-.022),(.887,.0088,.050),'rail' if chilled else 'frame')
 g.box((0,-.00885,z+.0024),(.886,.0063,.0036),'alloy' if chilled else 'teal')
 g.box((0,-.00884,z-.0461),(.886,.0063,.0034),'steel' if chilled else 'darksteel')
 for x in [-.434,.434]:
  g.box((x,.016,z+.013),(.005,.005,.028),'steel')
  g.box((x,deep*.55,z-.028),(.011,deep*.91,.020),'rail')
  g.beam((x,deep-.046,z-.061),(x,deep*.57,z-.032),.012,.012,'rail')
 # Front wire is above the ticket, avoids hiding product copy.
 g.rod((-.435,.016,z+.027),(.435,.016,z+.027),.0026,'alloy',7)
 for x in (-.141,.141):g.box((x,deep*.483+.012,z+.007),(.0017,deep*.963,.014),'clear' if chilled else 'frame')
 if chilled:
  for y in (.063,.143,.223,.303,.382):
   g.box((0,y,z+.00026),(.882,.00145,.00042),'steel')
  g.box((0,.034,z-.030),(.798,.015,.008),'led')

def frame(k):
 g=G();zc=TOP[k];tiers=TIER[k];d=DEPTH[k];cold=k in COLD_BAY
 if not cold:
  # Recessed kick plate; levelling pads on the actual floor.
  g.box((0,d*.5+.046,.064),(.903,d-.032,.107),'darksteel')
  g.box((0,.053,.082),(.902,.013,.070),'teal')
  for s in [-1,1]:
   for y in [.065,d-.03]:
    g.rod((s*.401,y,0),(s*.401,y,.025),.024,'rubber',9)
  g.box((0,d+.026,zc*.5),(.886,.014,zc-.044),'til')
 else:
  g.box((0,d+.031,(.27+zc)*.5),(.896,.010,zc-.27),'ivory')
 for s in [-1,1]:
  x=s*(.438 if cold else .451)
  g.box((x,d+.018,(zc+(.283 if cold else .0145))*.5),(.023,.039,zc-(.283 if cold else .0145)),'alloy' if cold else 'rail')
  if not cold:g.box((s*.449,.5*d+.041,.067),(.027,d-.005,.117),'rail')
  for j in range(int((zc-.43)/.075)):
   g.box((x,d-.0018,.345+j*.075),(.007,.00052,.022),'darksteel')
 if not cold:
  g.box((0,d+.022,zc-.011),(.925,.031,.022),'frame')
  g.box((0,d-.018,zc-.024),(.875,.049,.012),'wood')
  # Inset perforations in a panel where they remain visible between tiers.
  for z in tiers:
   for j in range(20):g.box((.043*(j-9.5),d+.0187,z+.173),(.007,.00048,.004),'liner')
 for z in tiers:deck(g,z,d,cold)
 return g

def bay(site,grp,par,label,at,az,k,order,seq=0):
 tiers=TIER[k];d=DEPTH[k]
 if len(order)!=len(tiers):raise ValueError((label,order,tiers))
 parent=site.put(grp,label,None,at,az,par)
 key=('frame',k)
 site.put(grp,label+' · 层板及卡条',None if key in site.cache else frame(k),parent=parent,key=key)
 for j,(z,cat) in enumerate(zip(tiers,order)):
  slots=CAT[cat] if isinstance(cat,str)else cat
  start=(seq*2+j*(len(slots)-1))%len(slots) if isinstance(cat,str)else 0
  free=(tiers[j+1]-.018 if j+1<len(tiers)else TOP[k]-.030)-z
  for i in range(3):
   key=slots[(start+i)%len(slots)]
   var=int(site.rng.random()<.265)
   load_stock(site,grp,parent,key,d,var,(i-1)*.282,z,free,f'{j+1:02d}/{i+1}')
 return parent

def crown(txt,width=.921,ht=.164,bg='teal',fg='ivory',serial=None):
 g=G()
 g.round((0,.025,0),(width,ht,.05),.014,bg,3,r=FACE,ch=.004)
 g.box((0,-.00093,-ht*.434),(width-.019,.0023,.008),'accent')
 g.ink(txt,(.042 if serial else 0,-.0018,.004),width*.661,ht*.463,fg)
 if serial:
  g.round((-width*.381,-.0016,.006),(ht*.75,ht*.652,.0026),.009,'ivory',3,r=FACE)
  g.ink(str(serial),(-width*.381,-.0032,.006),ht*.623,ht*.422,'teal')
 return g

def hanging(site,grp,parent,order,txt,at,z_anchor=3.06):
 g=G()
 for s in [-1,1]:
  x=.267*s
  g.rod((x,0,.112),(x,0,z_anchor-at[2]-.020),.0032,'steel',8)
  g.rod((x,0,z_anchor-at[2]-.020),(x,0,z_anchor-at[2]-.001),.020,'darksteel',11)
  g.rod((x,0,.109),(x,0,.124),.009,'alloy',9)
 g.round((0,0,0),(.838,.227,.058),.016,'teal',4,r=FACE,ch=.005)
 for r in (0,pi):
  F=G();F.round((-.304,-.0296,0),(.159,.156,.002),.017,'ivory',3,r=FACE)
  F.ink(order,(-.304,-.0311,0),.123,.091,'teal')
  F.ink(txt,(.089,-.0308,.006),.521,.088,'ivory')
  F.box((.088,-.031,-.073),(.47,.0026,.0075),'accent')
  g.add(F,r=r)
 site.put(grp,'吊牌 '+order+' · '+txt,g,at,None,parent)

# Front + back endcap, then left and right merchandising plan along depth.
ISLANDS=[
 (-4.48,'文具数码',[
  ['study','note','pen','wire','note'],['note','pen','study','note','wire'],
  ['note','note','note','pen','pen'],['study','study','pen','pen','wire'],
  ['note','note','study','wire','wire'],['wire','study','pen','note','study']]),
 (-1.48,'饮品面点',[
  ['water','juice','tea','tea','can'],['noodle','noodle','noodle','brick','brick'],
  ['brick','brick','brick','coffee','coffee'],['bread','bread','bread','biscuit','biscuit'],['noodle','noodle','noodle','noodle','noodle'],['noodle','noodle','noodle','noodle','noodle'],['brick','brick','coffee','brick','coffee'],
  ['water','water','tea','tea','can'],['juice','can','can','coffee','coffee'],['water','tea','tea','tea','water'],['water','juice','juice','can','can'],['water','water','tea','tea','tea']]),
 (1.48,'休闲零食',[
  ['chip','chip','chip','chip','chip'],['nut','dried','nut','dried','candy'],
  ['chip','chip','chip','chip','nut'],['chip','chip','dried','nut','nut'],['spice','spice','spice','dried','dried'],['nut','dried','dried','nut','nut'],['biscuit','biscuit','biscuit','biscuit','candy'],
  ['biscuit','biscuit','candy','candy','candy'],['spice','spice','spice','spice','nut'],['biscuit','biscuit','biscuit','candy','candy'],['chip','chip','nut','nut','dried'],['chip','chip','chip','chip','chip']]),
 (4.48,'洗护日用',[
  ['paper','paper','clean','clean','clean'],['home','home','home','paper','paper'],
  ['clean','clean','clean','clean','clean'],['clean','clean','hygiene','hygiene','hygiene'],['home','home','home','home','paper'],['paper','paper','paper','paper','paper'],
  ['clean','clean','clean','hygiene','hygiene'],['hygiene','hygiene','hygiene','hygiene','hygiene'],['home','home','paper','paper','paper'],['home','paper','paper','paper','home']])]
def gondolas(site):
 for n,(x,txt,spec)in enumerate(ISLANDS,1):
  grp=f'{10+n} 岛架 · '+txt;N=(len(spec)-2)//2;front=7.59-P*N
  parent=site.put(grp,txt+' · 整列',None,(x,front,0))
  # Central fence keeps individual shelf faces independently editable.
  cm=G()
  for z in (.092,1.464):
   cm.box((0,N*P*.5,z),(.059,N*P-.001,.034),'steel')
  cm.box((0,N*P*.5,1.509),(.14,N*P,.03),'wood')
  for s in [0,N*P]:
   cm.box((0,s+(.021 if not s else -.021),.765),(.843,.039,1.486),'frame')
  site.put(grp,'连结梁 · '+txt,cm,parent=parent)
  site.solid(txt,x-.47,x+.47,front-.404,7.994,0,1.524)
  for j in range(N):
   for side in [-1,1]:
    ident=2+j+(N if side==1 else 0)
    bay(site,grp,parent,txt+('左'if side<0 else'右')+str(j+1),(side*.456,(j+.5)*P,0),side*pi/2,'island',spec[ident],j+n*2+side)
  bay(site,grp,parent,txt+' · 迎门',(0,-.39,0),0,'end',spec[0],n)
  bay(site,grp,parent,txt+' · 尾架',(0,N*P+.39,0),pi,'end',spec[1],n+2)
  hanging(site,grp,parent,f'{n:02d}',txt,(0,.03,2.438))
  # A capped end upright and bumper protect the projecting price channels.
  for sign in [-1,1]:
   a=G()
   for s in [-1,1]:
    a.box((s*.455,.182,.077),(.017,.334,.110),'frame')
    a.round((s*.447,.009,.073),(.045,.062,.093),.015,'rubber',3,ch=.003)
    a.box((s*.450,.367,.789),(.019,.036,1.414),'ivory')
   a.box((0,.419,1.498),(.892,.046,.044),'wood')
   site.put(grp,'端架护角 · '+txt,a,(0,-.39 if sign<0 else N*P+.39,0),0 if sign<0 else pi,parent)

def retailwall(site):
 plans=[
 ('20 左墙 · 学习用品',-6.543,4.075,pi/2,[
  ('书写工具',['note','note','study','pen','pen','pen','study']),('笔记簿',['note','note','note','note','note','study','study']),('数码配件',['note','study','wire','wire','wire','wire','study']),
  ('家庭清洁',['home','home','home','clean','clean','clean','paper']),('纸品',['paper','paper','paper','paper','paper','paper','paper'])]),
 ('21 右墙 · 卫生日杂',6.543,1.316,-pi/2,[
  ('家居日用',['home','home','home','home','home','home','home']),('生活用纸',['paper','paper','paper','paper','paper','paper','paper']),('洗衣液',['clean','clean','clean','clean','clean','clean','clean']),
  ('个人护理',['clean','clean','clean','clean','hygiene','hygiene','hygiene']),('洁面沐浴',['clean','clean','clean','clean','clean','paper','paper']),
  ('口腔护理',['hygiene','hygiene','hygiene','hygiene','hygiene','hygiene','hygiene']),('厨房清洁',['home','home','home','home','home','paper','paper']),('纸巾湿巾',['paper','paper','paper','paper','paper','paper','paper'])])]
 for grp,x,y,az,rows in plans:
  parent=site.put(grp,'整面墙架',None,(x,y,0))
  site.solid(grp,min(x-.027,x-.474 if x<0 else x),max(x+.027,x+.474 if x>0 else x),y,y+P*len(rows),0,2.219)
  for i,(name,desc)in enumerate(rows):
   sp=bay(site,grp,parent,name,(0,(i+.5)*P,0),az,'wall',desc,2*i+8)
   top_sign(site,grp,sp,name,'wall')
 grp='22 后墙 · 粮油饮水'
 parent=site.put(grp,'整面墙架',None,(-6.51,10.245,0));site.solid(grp,-6.51,-.93,10.217,10.719,0,2.147)
 rows=[
 ('大米',[['bulk4','bulk5','bulk4'],'daily','daily','daily','daily','daily']),
 ('糖及调味',[['bulk5','bulk5','bulk4'],['daily3','daily4','daily3'],['daily1','daily2','daily1'],'daily','daily','daily']),
 ('谷物冲调',[['bulk3','bulk3','bulk2'],'daily','daily','brick','brick','brick']),
 ('整箱饮水',[['bulk3','bulk2','bulk3'],'water','water','water','water','water']),
 ('大瓶饮水',[['bulk1','bulk1','bulk1'],'water','water','water','water','water']),
 ('即食面食',[['bulk2','bulk1','bulk1'],'noodle','noodle','noodle','noodle','noodle'])]
 for i,(name,desc)in enumerate(rows):
  sp=bay(site,grp,parent,name,((i+.5)*P,0,0),0,'bulk',desc,i)
  top_sign(site,grp,sp,name,'bulk')

def top_sign(site,grp,sp,name,k):
 g=G();zc=TOP[k]
 g.box((0,.233,zc+.0175),(.926,.461,.035),'frame')
 g.add(crown(name,.927,.16,'teal','ivory'),(0,-.024,zc+.105))
 g.box((0,.218,zc+.184),(.926,.481,.012),'ivory')
 g.box((0,.103,zc-.001),(.734,.024,.006),'ivory')
 for s in [-1,1]:
  g.box((s*.451,.238,zc+.109),(.019,.418,.143),'rail')
 site.put(grp,'分类 · '+name,g,parent=sp)

def hingenode(site,grp,par,s,tag):
 p=site.put(grp,tag+(' · 左门' if s<0 else ' · 右门'),None,(.895*s,.057,.298),0,par)
 c=p.constraints.new('LIMIT_ROTATION');c.owner_space='LOCAL'
 c.use_limit_x=c.use_limit_y=c.use_limit_z=True
 c.min_x=c.max_x=c.min_y=c.max_y=0;c.min_z=min(0,s*radians(84));c.max_z=max(0,s*radians(84));c.use_transform_limit=True
 p['操作']='绕局部 Z 转动 0 至 '+('−84' if s<0 else '84')+' 度'
 if not hasattr(site,'hinges'):site.hinges=[]
 site.hinges.append(p)
 g=G();x=-s*.444;h=1.608;w=.883
 # Hollow aluminium frames, gaskets and one transparent pane per leaf.
 for a in [-1,1]:
  g.box((x+a*(w/2-.018),0,h/2),(.036,.044,h),'darksteel')
  g.box((x+a*(w/2-.018),-.0217,h/2),(.024,.0054,h-.009),'steel')
  g.box((x+a*(w/2-.039),-.003,h/2),(.007,.015,h-.072),'rubber')
  z=h*.5+a*(h*.5-.017)
  g.box((x,0,z),(w-.072,.043,.034),'darksteel')
  g.box((x,-.0217,z),(w-.068,.0054,.026),'steel')
  g.box((x,0,h*.5+a*(h*.5-.037)),(w-.074,.012,.008),'rubber')
  g.spin((0,0,h*.5+a*(h*.5-.021)),[(.012,-.021),(.012,.021)],'alloy',10)
 g.pane(x,.003,h*.5,w-.081,h-.077)
 g.box((x,-.006,h-.068),(w-.083,.00079,.007),'ivory')
 g.box((x,-.006,.058),(w-.083,.00084,.0038),'ivory')
 # Forward standoffs and a tubular handle leave a real gap for fingers.
 handle=-s*.843
 for z in [.551,1.056]:
  g.rod((handle,-.018,z),(handle,-.085,z),.011,'steel',10)
  g.rod((handle,-.023,z),(handle,-.028,z),.017,'rubber',10)
 g.rod((handle,-.088,.523),(handle,-.088,1.084),.014,'darksteel',14)
 for z in [.543,1.065]:g.rod((handle,-.088,z-.011),(handle,-.088,z+.011),.0146,'alloy',10)
 # Pull direction marker attached to the door, not to the case.
 g.round((handle,-.024,1.18),(.029,.041,.004),.003,'teal',2,r=FACE)
 g.ink('拉',(handle,-.02648,1.181),.022,.025,'ivory')
 site.put(grp,tag+' · 门框拉手与玻璃',g,parent=p)
 return p

def coldcase(name,opened,temp):
 g=G()
 for x in [-.813,.813]:
  for y in [.148,.692]:
   g.spin((x,y,0),[(.036,0),(.036,.012),(.026,.021),(.022,.057)],'rubber',9)
 g.round((0,.425,.161),(1.849,.752,.236),.014,'darksteel',3,ch=.005)
 g.box((0,.415,.267),(1.849,.785,.055),'ivory')
 g.box((0,.791,1.123),(1.85,.065,2.161),'liner')
 g.box((0,.695,1.101),(1.79,.128,1.615),'ivory')
 g.box((0,.047,.165),(1.794,.006,.126),'rubber')
 for x in [-.598,0,.598]:
  for j in range(6):
   g.round((x,.038,.112+j*.021),(.568,.016,.007),.002,'darksteel',2,r=RX(.163))
  for q in [-1,1]:g.box((x+q*.28,.038,.163),(.007,.014,.124),'steel')
 for s in [-1,1]:
  x=s*.913
  g.box((s*.921,.423,1.097),(.012,.755,1.628),'rail')
  g.box((x,.091,1.105),(.028,.047,1.632),'alloy')
  g.box((s*.899,.111,1.112),(.011,.028,1.506),'led')
  if opened:
   g.box((s*.894,.118,1.092),(.006,.068,1.566),'clear')
  else:
   for z in [.288,1.918]:
    g.box((s*.895,.067,z),(.047,.057,.021),'darksteel')
  g.box((s*.464,.382,1.913),(.872,.511,.023),'soft')
  # Fan shroud and radial guard in ceiling return.
  g.spin((s*.464,.494,1.894),[(.108,0),(.111,.012)],'darksteel',20)
  for j in range(12):
   a=pi*j/6
   g.rod((s*.464,.494,1.893),(s*.464+.108*cos(a),.494+.108*sin(a),1.893),.0022,'steel',6)
  g.rod((s*.464,.494,1.89),(s*.464,.494,1.897),.018,'rail',9)
 g.round((0,.422,2.058),(1.852,.796,.274),.012,'rail',3,ch=.004)
 g.box((0,.057,1.941),(1.814,.091,.044),'darksteel')
 g.box((0,.119,1.914),(1.733,.023,.022),'led')
 g.round((0,.022,2.073),(1.799,.185,.014),.012,'display',3,r=FACE)
 g.box((0,.0136,2.15),(1.794,.003,.014),'teal')
 g.ink(name,(-.053,.012,2.056),1.095,.104,'teal')
 for i in [-1,1]:
  g.box((i*.471-.052,.013,2.056),(.21,.0024,.0047),'teal')
 g.round((.741,.012,2.056),(.218,.092,.017),.011,'black',3,r=FACE)
 g.round((.721,.0022,2.056),(.138,.065,.005),.004,'oled',3,r=FACE)
 g.ink(str(temp)+'°C',(.719,-.00067,2.056),.114,.045,'readout')
 for z in [2.04,2.073]:g.rod((.819,.005,z),(.819,-.001,z),.009,'liner',8)
 if opened:
  g.box((0,.077,.297),(1.813,.075,.052),'teal')
  g.box((0,.065,.344),(1.76,.009,.054),'glass')
  g.box((0,.065,.372),(1.784,.015,.01),'alloy')
 else:
  g.box((0,.094,1.097),(.029,.026,1.616),'darksteel')
  g.box((0,.112,1.097),(.022,.010,1.525),'led')
 return g

def cabinets(site):
 units=[('早餐鲜食',4,[
  ['fresh','fresh','fresh','fresh','fresh','fresh','fresh'],['bread','bread','fresh','fresh','fresh','fresh','bread']]),
 ('鲜奶酸奶',4,[
  ['milk','milk','milk','milk','milk','milk'],['yogurt','yogurt','yogurt','yogurt','yogurt','yogurt']]),
 ('果汁茶饮',5,[
  ['juice','juice','juice','tea','tea','tea'],['tea','tea','tea','can','can','coffee']]),
 ('饮用水',5,[
  ['water','water','water','water','water','water'],['water','water','water','water','water','water']])]
 for i,(name,temp,orders)in enumerate(units):
  grp='23 鲜食开架' if not i else '24 冷藏饮品'
  k='open' if not i else 'cold';x=i*1.86;y=9.866
  parent=site.put(grp,name+' · 整柜',None,(x,y,0))
  site.solid(name,x-.928,x+.928,y-(.055 if i else .005),y+.825,0,2.204)
  site.put(grp,name+' · 风幕柜'if not i else name+' · 双门柜',coldcase(name,not i,temp),parent=parent)
  for side in [-1,1]:
   bay(site,grp,parent,name+('左侧'if side==-1 else'右侧'),(.465*side,.158,0),0,k,orders[side>0],i+side)
   if i:hingenode(site,grp,parent,side,name)
