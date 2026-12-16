# SPDX-License-Identifier: GPL-3.0-only
"""Two-height checkout, thermal receipt, scanner, working rolling baskets."""
from fixtures62 import *

def totalscreen(staff):
 # Screen coordinate system: x horizontal, y vertical, z out of the screen.
 g=G();w=.431 if staff else .323;h=.287 if staff else .207
 g.round((0,0,0),(w,h,.032),.014,'black',4,ch=.005)
 g.round((0,0,.0163),(w-.022,h-.023,.002),.006,'oled',3)
 def rect(x,y,a,b,c,z=.0175):
  g.box((x*w,y*h,z),(a*w,b*h,.00037),c)
 def ink(t,x,y,a,b,c='paper'):
  g.ink(t,(x*w,y*h,.01812),a*w,b*h,c,r=ID)
 rect(.0,.357,.918,.134,'teal')
 ink('商品明细'if staff else'欢迎光临',-.265,.359,.25,.083)
 ink('3件',.326,.359,.202,.079)
 for i,(n,p)in enumerate([('鲜牛奶','6.00'),('鸡蛋三明治','6.50'),('饮用水','1.50')]):
  y=.192-i*.132
  ink(n,-.246,y,.328,.071)
  ink('1',.039,y,.056,.066,'readout')
  ink(p,.197 if staff else .298,y,.124,.077)
  rect(-.068 if staff else .0,y-.066,.711 if staff else .846,.0033,'soft')
 if staff:
  for i,k in enumerate(['撤销','查询','结算']):
   rect(.366,.185-i*.173,.154,.124,'teal' if i<2 else 'orange')
   ink(k,.366,.185-i*.173,.126,.066)
 rect(-.003,-.296,.864,.184,'ink')
 ink('合计',-.267,-.297,.185,.106)
 ink('¥ 14.00',.183,-.294,.374,.124,'readout')
 g.rod((w*.392,-h*.469,.0158),(w*.392,-h*.469,.01654),.0019,'readout',8)
 for x in [-1,1]:
  for i in range(8):g.box((x*w*.344,.045-i*.011,-.01627),(w*.134,.004,.00031),'rubber')
 return g

def posmachine():
 g=G()
 # Counter surface is z=0. Cable pass-through and steel articulated stand.
 g.round((0,0,.012),(.236,.201,.024),.025,'black',4,ch=.005)
 g.rod((0,0,.021),(0,0,.351),.027,'darksteel',16)
 g.rod((0,0,.043),(0,0,.07),.036,'rubber',14)
 for i in [-1,1]:
  isstaff=i==1
  p=(0,.104*i,.324 if isstaff else .292)
  tr=RZ(pi if isstaff else 0)@RX(pi/2-(.184 if isstaff else .094))
  g.rod((0,0,p[2]),(0,.103*i,p[2]),.017,'steel',12)
  g.rod((-.045,.079*i,p[2]),(.045,.079*i,p[2]),.018,'black',11)
  g.add(totalscreen(isstaff),p,tr)
 for q in [-1,1]:
  g.line([(.024*q,.061*q,.289),(.038*q,.048*q,.218),(.032*q,.021*q,.125),(.046*q,.009*q,.071),(.124*q,0,.025),(.153*q,.035,.008)],.0037,'rubber',7)
  g.rod((.153*q,.035,0),(.153*q,.035,.003),.014,'black',10)
 return g

def keypad():
 g=G()
 g.round((0,0,.008),(.158,.221,.016),.016,'rubber',3,ch=.004)
 f=G();f.round((0,0,0),(.146,.211,.034),.012,'darksteel',3,ch=.004)
 f.round((0,.058,.0178),(.119,.068,.003),.005,'oled',3)
 f.ink('请付款',(0,.072,.0196),.08,.021,'paper',r=ID)
 f.ink('14.00',(0,.043,.0199),.088,.019,'readout',r=ID)
 for i in range(4):
  for j in range(4):
   x=(j-1.5)*.0293;y=.005-.026*i
   col=('red','honey','honey','leaf')[i] if j==3 else 'ink'
   c=['1','2','3','消','4','5','6','退','7','8','9','清','·','0','00','确'][i*4+j]
   f.round((x,y,.02),(.025,.021,.007),.003,col,2,ch=.0015)
   f.ink(c,(x,y,.02378),.019,.0107,'ivory'if col!='honey' else 'ink',r=ID)
 g.add(f,(0,0,.048),RX(.161))
 g.box((0,.069,.027),(.1,.049,.032),'black')
 return g

def receipt():
 g=G()
 g.round((0,0,.069),(.142,.167,.138),.014,'black',4,ch=.005)
 g.round((0,.015,.145),(.14,.125,.021),.014,'darksteel',3,ch=.005)
 g.box((0,-.038,.156),(.113,.012,.005),'rubber')
 g.rod((-.048,-.037,.156),(.048,-.037,.156),.003,'steel',8)
 # Curved thermal paper curls towards the operator.
 arc=[(-.037,.157),(-.035,.188),(-.028,.217),(-.017,.235),(.001,.248),(.019,.256),(.044,.257),(.072,.251),(.082,.246)]
 for (u,v),(a,b)in zip(arc,arc[1:]):
  g.quad([(-.041,u,v),(.041,u,v),(.041,a,b),(-.041,a,b)],'paper')
  for j in range(2):
   y=u+(a-u)*(.28+j*.427);z=v+(b-v)*(.28+j*.427)
   g.box((-.006,y-.00021,z+.00021),(.047+.007*j,.00079,.00028),'darksteel',RX(atan2(b-v,a-u)))
   g.box((.028,y-.00021,z+.00021),(.012,.00069,.00028),'ink',RX(atan2(b-v,a-u)))
 for i in range(3):g.rod((.051-i*.016,-.064,.131),(.051-i*.016,-.064,.14),.0036,'readout' if not i else'liner',7)
 return g

def reader():
 g=G();g.round((0,0,.009),(.132,.126,.018),.019,'black',3,ch=.003)
 g.rod((0,.012,.017),(0,.034,.168),.014,'darksteel',10)
 g.rod((0,.031,.129),(0,-.016,.128),.018,'black',10)
 g.beam((0,.011,.033),(0,-.027,.178),.035,.042,'rubber')
 g.beam((0,-.026,.115),(0,-.038,.146),.024,.019,'basket')
 g.round((0,-.027,.173),(.078,.111,.059),.021,'black',4,r=RX(.174),ch=.009)
 g.round((0,-.080,.163),(.067,.044,.012),.007,'darksteel',3,r=RX(1.744))
 g.round((0,-.087,.162),(.058,.033,.003),.005,'oled',3,r=RX(1.744))
 g.box((0,-.089,.162),(.049,.001,.0016),'hot')
 g.line([(0,.011,.036),(.013,.047,.017),(.054,.067,.009),(.074,.068,.004),(.115,.033,.004),(.096,-.043,.004),(.088,-.106,.004),(.103,-.157,.006)],.0029,'rubber',6)
 g.rod((.103,-.157,0),(.103,-.157,.003),.014,'black',8)
 return g

def countertop():
 g=G()
 # Two heights, bag shelf retained at the exit end.
 for x,w,z in [(-.946,.726,.776),(.369,1.893,.918)]:
  g.round((x,.424,.049),(w-.047,.717,.098),.025,'darksteel',3,ch=.008)
  g.round((x,.412,(z+.064)*.5),(w-.012,.783,z-.11),.024,'frame',4,ch=.007)
  g.box((x,.016,.108),(w-.061,.014,.061),'steel')
  g.box((x,.011,z*.529),(w-.054,.023,z-.204),'teal')
  for j in range(int(w/.088)):
   g.box((x+.088*(j-(int(w/.088)-1)*.5),-.0013,z*.527),(.0054,.0034,z-.211),'pine')
  g.box((x,.007,z-.111),(w-.056,.031,.017),'accent')
  g.round((x,.408,z-.024),(w+.002,.845,.048),.026,'ivory',4,ch=.006)
  g.box((x,-.012,z-.024),(w-.045,.01,.022),'wood')
  for j in range(2 if z<.8 else 4):
   m=2 if z<.8 else 4;xx=x+(j-(m-1)*.5)*w/m
   g.box((xx,.810,(z+.051)*.5),(w/m-.031,.018,z-.225),'liner')
   g.box((xx,.826,z-.233),(.137,.027,.017),'darksteel')
 # Counter edge label has real thickness and cut-in under-light.
 g.round((.026,-.008,.468),(.548,.216,.017),.018,'ivory',4,r=FACE,ch=.003)
 g.ink('收银',(.025,-.0176,.474),.36,.138,'teal')
 g.round((-.944,.384,.779),(.64,.646,.006),.033,'soft',4)
 for i in range(10):g.box((-.947+.051*(i-4.5),.414,.783),(.007,.55,.002),'rail')
 # Rubber conveyor, end rollers and side tracks.
 g.round((.77,.341,.928),(.953,.528,.02),.024,'darksteel',4,ch=.004)
 g.round((.77,.341,.938),(.894,.469,.016),.018,'rubber',3)
 for i in [-1,1]:
  g.rod((.77+i*.454,.106,.928),(.77+i*.454,.576,.928),.016,'steel',14)
  g.box((.77,.341+i*.251,.946),(.941,.024,.025),'alloy')
  g.rod((.347,.341+i*.251,.956),(1.2,.341+i*.251,.956),.011,'steel',10)
 for x in [.426,.912]:g.box((x,.341,.9464),(.0023,.466,.00068),'darksteel')
 # Built-in barcode window and two-axis sensor.
 g.round((.114,.337,.922),(.307,.315,.008),.017,'steel',3)
 g.round((.114,.337,.928),(.241,.272,.009),.017,'darksteel',3)
 g.round((.114,.337,.933),(.211,.237,.003),.015,'oled',3)
 for a in [-.5,.5]:
  g.box((.114,.337,.9347),(.192,.001,.0002),'hot',a)
 g.round((.108,.521,.992),(.241,.144,.054),.015,'black',3,r=FACE,ch=.006)
 g.pane(.108,.4934,1,.179,.084,'oled')
 g.pane(.108,.4927,1,.132,.002,'hot')
 g.box((-.226,.824,.739),(.532,.069,.102),'black')
 g.box((-.226,.863,.742),(.426,.018,.015),'steel')
 g.rod((-.224,.865,.717),(-.224,.878,.717),.0113,'alloy',8)
 return g

def bagholder():
 g=G()
 g.round((0,0,.009),(.317,.233,.018),.014,'darksteel',3,ch=.003)
 for s in [-1,1]:
  g.line([(s*.132,-.093,.016),(s*.132,-.093,.218),(s*.132,-.081,.229),(s*.132,.085,.229),(s*.132,.096,.221),(s*.132,.096,.016)],.006,'steel',9)
 for j in range(10):
  y=.065-j*.0096
  g.round((0,y,.117),(.232,.203,.009),.004,'kraft' if j%2 else 'cardboard',2,r=FACE)
  g.line([(-.045,y,.2),(-.045,y,.258),(-.035,y,.265),(.035,y,.265),(.045,y,.258),(.045,y,.2)],.0022,'sand',6)
 return g

def backstation():
 g=G()
 for x in [-.581,.581]:
  g.box((x,.183,.062),(1.094,.318,.124),'darksteel')
  g.round((x,.166,.513),(1.159,.347,.851),.009,'frame',3,ch=.004)
  for j in range(3):
   xx=x+.371*(j-1)
   g.box((xx,-.011,.505),(.362,.016,.794),'liner')
   g.box((xx,-.025,.761),(.146,.019,.016),'steel')
 g.round((0,.157,.954),(2.33,.397,.042),.014,'wood',3,ch=.005)
 g.box((0,.339,1.448),(2.31,.021,.974),'ivory')
 for z in [1.388,1.844]:
  g.box((0,.178,z),(2.31,.333,.026),'wood')
  g.box((0,.009,z),(2.31,.013,.016),'teal')
 for x in [-1.143,-.572,0,.572,1.143]:
  g.box((x,.194,1.412),(.023,.302,.874),'frame')
 for i in range(4):
  x=(i-1.5)*.565
  # Supplies for the cashier: rolled thermal paper, blank bags, returnable bins.
  g.round((x,.161,1.098),(.486,.283,.246),.025,'greenbox'if i<2 else'denim',3,ch=.007)
  g.round((x,.161,1.195),(.494,.289,.021),.025,'sea'if i<2 else'navy',3)
  g.pane(x,.017,1.109,.223,.059,'ivory')
  g.ink(('包装袋','耗材','寄存','退换')[i],(x,.0166,1.109),.183,.038,'ink')
  if i<2:
   for j in range(5):
    xx=x+(j-2)*.098
    for q in range(3):
     g.rod((xx,.139,1.401+.087*q),(xx,.139,1.488+.087*q),.045,'paper',10)
     g.rod((xx,.139,1.488+.087*q),(xx,.139,1.4886+.087*q),.014,'kraft',7)
  else:
   for j in range(9):
    g.box((x,.16,1.414+.026*j),(.42,.255,.0255),'cardboard'if j%2 else'kraft')
    g.box((x+.037,.029,1.414+.026*j),(.062,.01,.0259),'sand')
 return g

def checkout(site):
 grp='31 收银台'
 pos=site.put(grp,'收银 · 柜台基准',None,(-4.052,2.224,0),pi/2)
 site.put(grp,'收银 · 台体及传送带',countertop(),parent=pos)
 site.put(grp,'双面显示及金额',posmachine(),(-.233,.603,.918),None,pos)
 site.put(grp,'读卡终端',keypad(),(-.334,.183,.918),None,pos)
 site.put(grp,'小票打印机',receipt(),(.331,.716,.918),pi,pos)
 site.put(grp,'手持扫码器',reader(),(.678,.703,.918),pi/2,pos)
 site.put(grp,'纸袋架',bagholder(),(-.914,.565,.784),None,pos)
 for key,x,y,yaw in [('fresh1',.579,.382,.132),('milk1',.828,.253,-.149),('water1',.974,.402,.041)]:
  site.put(grp,'待结算 · '+SKU[key].name,make(key), (x,y,.946),yaw,pos)
 hanging(site,grp,pos,'¥','收银结算',(-.079,.197,2.438))
 site.put(grp,'收银 · 备品柜',backstation(),(-6.674,2.32,0),pi/2)
 site.solid('收银台',-4.94,-4.013,.907,3.546,0,1.412)
 site.solid('备品柜',-7.038,-6.63,1.148,3.493,0,1.95)

def basketbody(w,d,h,col):
 # A genuinely open shell with tapered sides, through slots and carry grips.
 g=G();X=w/2;Y=d/2;U=X-.043;Vv=Y-.042
 def ring(z,u,v,thick,height,mat):
  for q in [-1,1]:
   g.box((q*u,0,z),(thick,2*v+thick,height),mat)
   g.box((0,q*v,z),(2*u,thick,height),mat)
 g.round((0,0,.006),(2*U+.006,2*Vv+.006,.012),.01,col,3,ch=.002)
 for z in [.019,h*.361,h*.679,h-.026,h-.008]:
  f=z/h;ring(z,U+(X-U)*f,Vv+(Y-Vv)*f,.006 if z<h-.009 else .012,.016 if z<h-.034 else .026,col)
 for s in [-1,1]:
  for axis in range(2):
   N=int((w if axis==0 else d)/.029)
   for j in range(N+1):
    t=(2*j/N-1)
    p,q=((U*t,s*Vv,.006),(X*t,s*Y,h-.005)) if not axis else ((s*U,Vv*t,.006),(s*X,Y*t,h-.005))
    if j==0 or j==N:
     g.rod(p,q,.00455,col,6)
    else:
     g.rod(p,q,.0038,col,6)
 for s in [-1,1]:
  for z in (h-.007,h-.025):
   g.box((s*(X+.002),0,z),(.012,.141,.006),'black'if z>h-.01 else col)
 return g

def handbasket(col):
 g=basketbody(.423,.313,.241,col)
 for s in [-1,1]:
  for t in [-1,1]:
   g.rod((t*.207,s*.018,.226),(t*.224,s*.018,.226),.007,'darksteel',9)
  g.line([(-.222,s*.018,.226),(-.222,s*.132,.237),(-.211,s*.158,.247),(-.184,s*.164,.248),(.184,s*.164,.248),(.211,s*.158,.247),(.222,s*.132,.237),(.222,s*.018,.226)],.0052,'darksteel',8)
  g.rod((-.093,s*.164,.248),(.093,s*.164,.248),.0091,'rubber',10)
 return g

def wheel():
 g=G();r=RY(pi/2)
 g.spin((0,0,0),[(.029,-.013),(.034,-.012),(.037,-.008),(.037,.008),(.034,.012),(.029,.013)],'rubber',20,r)
 for s in [-1,1]:
  g.rod((s*.013,0,0),(s*.0151,0,0),.026,'liner',16)
  g.rod((s*.0151,0,0),(s*.017,0,0),.010,'steel',10)
  for j in range(5):
   y=.018*cos(j*2*pi/5);z=.018*sin(j*2*pi/5)
   g.rod((s*.015,y,z),(s*.0156,y,z),.0044,'darksteel',7)
 return g

def caster():
 g=G();g.spin((0,0,0),[(.017,.043),(.017,.048),(.006,.049),(.006,.054),(.017,.055),(.017,.06)],'steel',10)
 for t in [-1,1]:
  g.box((t*.019,0,.023),(.004,.022,.046),'darksteel')
  g.rod((t*.016,0,0),(t*.024,0,0),.0065,'steel',8)
 g.box((0,0,.043),(.039,.024,.005),'darksteel')
 return g

def basketcart(col):
 g=basketbody(.389,.472,.351,col)
 g.box((0,0,.014),(.294,.35,.011),col)
 for s in [-1,1]:
  g.box((s*.14,0,.010),(.037,.36,.018),'black')
  g.box((s*.08,-.24,.174),(.023,.023,.338),'darksteel')
  g.beam((s*.08,-.241,.021),(s*.08,-.183,.017),.021,.018,'darksteel')
  g.box((s*.08,-.239,.329),(.033,.033,.028),'rubber')
  g.line([(-.167,s*.235,.316),(-.139,s*.248,.307),(.139,s*.248,.307),(.167,s*.235,.316)],.007,'black',8)
  g.rod((-.072,s*.249,.306),(.072,s*.249,.306),.009,'rubber',9)
 g.round((0,-.219,.186),(.171,.082,.006),.006,'teal',3,r=FACE)
 g.ink('购物篮',(0,-.223,.186),.123,.039,'ivory')
 return g

def follow_axis(ob,path,axis,source,prop,mult):
 # Native single-property driver, no expressions or startup scripts.
 f=ob.driver_add(path,axis);dr=f.driver;dr.type='SUM'
 v=dr.variables.new();v.type='SINGLE_PROP';v.name='travel';v.targets[0].id=source;v.targets[0].data_path=prop
 for q in list(f.modifiers):f.modifiers.remove(q)
 m=f.modifiers.new('GENERATOR');m.poly_order=1;m.coefficients=(0.,mult)
 return f

def addcart(site,grp,index,x,y,az,col,extension):
 base=site.put(grp,f'滚轮篮 {index} · 车位',None,(x,y,0),az)
 cart=site.put(grp,f'滚轮篮 {index} · 沿本地 Y 推行',None,parent=base)
 cart['手柄伸长']=extension;cart.id_properties_ui('手柄伸长').update(min=0.,max=.422,soft_min=0.,soft_max=.422,description='双级拉杆总行程，单位米')
 cart['操作']='沿本地 Y 推动，四轮按行程滚动。转向请转动车位。'
 site.put(grp,f'滚轮篮 {index} · 镂空篮体',basketcart(col),(0,0,.097),None,cart)
 wheelset=[]
 for s in [-1,1]:
  for t in [-1,1]:
   at=(.140*s,.161*t,.037)
   pivot=site.put(grp,'转向支点',None,at,None,cart);pivot.empty_display_size=.022
   site.put(grp,'轮叉',None if 'fork' in site.cache else caster(),parent=pivot,key='fork')
   ob=site.put(grp,'滚轮 · 直径 74 mm',None if 'wheel'in site.cache else wheel(),parent=pivot,key='wheel')
   ob.rotation_mode='XYZ'
   follow_axis(ob,'rotation_euler',0,cart,'location[1]',-1/.037)
   wheelset.append(ob)
 rails=[]
 for j in range(2):
  g=G()
  for s in [-1,1]:
   g.box((s*.08,-.24,.34+j*.016),(.016-j*.004,.016-j*.004,.257),'alloy' if j==0 else 'steel')
   g.box((s*.08,-.24,.46+j*.016),(.019-j*.003,.019-j*.003,.017),'rubber')
  if j==1:
   g.line([(-.08,-.24,.476),(-.08,-.24,.512),(-.071,-.24,.521),(.071,-.24,.521),(.08,-.24,.512),(.08,-.24,.476)],.0095,'black',9)
   g.rod((-.058,-.24,.521),(.058,-.24,.521),.013,'rubber',11)
   g.box((0,-.24,.534),(.048,.016,.005),'basket')
  ob=site.put(grp,'伸缩杆 '+str(j+1),g,parent=cart)
  follow_axis(ob,'location',2,cart,'["手柄伸长"]',(j+1)*.5)
  rails.append(ob)
 if not hasattr(site,'carts'):site.carts=[]
 site.carts.append((cart,wheelset,rails))
 site.solid('滚轮篮 '+str(index),x-.234,x+.234,y-.283,y+.283,0,.966)

def baskets(site):
 grp='32 购物篮与滚轮'
 addcart(site,grp,1,3.155,.99,-.082,'basket',.398)
 addcart(site,grp,2,3.747,.882,.024,'teal',.031)
 stand=site.put(grp,'提篮架',None,(4.859,.97,0))
 g=G()
 for s in [-1,1]:
  for t in [-1,1]:g.rod((s*.493,t*.174,0),(s*.493,t*.174,.078),.022,'rubber',9)
  g.rod((s*.491,.218,.043),(s*.491,.218,1.013),.012,'steel',10)
  g.line([(s*.54,-.173,.061),(s*.54,-.173,.281),(s*.54,-.158,.296),(s*.54,.191,.296),(s*.54,.209,.281),(s*.54,.209,.059)],.009,'steel',9)
 g.round((0,0,.071),(1.102,.46,.074),.025,'darksteel',3,ch=.008)
 g.round((0,0,.111),(1.104,.461,.008),.025,'rail',3)
 g.round((0,.217,.963),(1.023,.157,.027),.018,'teal',3,r=FACE,ch=.004)
 g.ink('购物篮',(0,.202,.964),.431,.091,'ivory')
 g.rod((0,-.201,.119),(0,.207,.119),.0075,'steel',10)
 site.put(grp,'提篮架 · 底座及托杆',g,parent=stand)
 for s,num,col in [(-1,7,'basket'),(1,5,'teal')]:
  for j in range(num):
   key=('hand',col)
   site.put(grp,'手提篮 · 可单独取出',None if key in site.cache else handbasket(col),(s*.267,0,.115+.067*j),None,stand,key)
 site.solid('提篮架',4.294,5.421,.732,1.206,0,1.057)
