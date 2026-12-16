# SPDX-License-Identifier: GPL-3.0-only
"""Generic campus groceries. Actual solids, text contours and shelf labels in metres."""
from shopgeom62 import *
from flex62 import softpack,softback
from collections import namedtuple
from math import floor
Item=namedtuple('Item','key name kind w d h main trim mark price size line')
SKU={};CAT={}
def contrast(k,l):
 a,b=sorted(sum(c*v for c,v in zip(rgb(PALETTE[t][0]),(.2126,.7152,.0722)))for t in (k,l))
 return (b+.05)/(a+.05)
def addcat(cat,kind,dims,rows):
 ids=[]
 for rec in rows:
  label,a,b,c,price,size,tag,*extra=rec
  typ=extra[0]if extra else kind
  if contrast(a,b)<2.85:
   # Maintain enough contrast even on a shelf in shadow.
   b=next(k for k in (c,'navy','paper','ink')if contrast(a,k)>=3.05)
  w,d,h=(extra[1]if len(extra)>1 else dims)
  key=cat+str(len(ids)+1);ids.append(key)
  SKU[key]=Item(key,label,typ,w*.001,d*.001,h*.001,a,b,c,price,size,tag)
 CAT[cat]=ids

addcat('tea','pet',(64,64,218),[
 ('茉莉绿茶','leaf','cream','pine',3.5,'500mL','茉莉花香'),
 ('青柑普洱','tea','honey','cream',5.5,'500mL','陈皮清香'),
 ('桂花乌龙','honey','milk','cocoa',4.0,'500mL','冷泡茶'),
 ('无糖红茶','wine','ivory','orange',4.0,'500mL','原叶茶'),
 ('白桃乌龙','pink','paper','wine',5.0,'500mL','淡淡桃香'),
 ('东方焙茶','coffee','cream','honey',4.5,'500mL','醇厚回甘')])
addcat('water','water',(65,65,211),[
 ('饮用水','blue','milk','aqua',1.5,'550mL','纯净水'),
 ('天然泉水','sea','ivory','navy',2.0,'520mL','低温灌装'),
 ('苏打水','navy','ivory','aqua',3.0,'450mL','清爽原味'),
 ('青柠气泡','lime','milk','pine',3.5,'450mL','零糖配方'),
 ('电解质水','aqua','ink','paper',4.0,'500mL','青柠味'),
 ('蜜桃气泡','plum','milk','pink',3.5,'450mL','桃子味')])
addcat('juice','juice',(70,70,202),[
 ('鲜橙汁','orange','paper','leaf',4.0,'450mL','橙汁饮料'),
 ('西柚汁','coral','cream','wine',4.5,'450mL','果粒满满'),
 ('冰糖雪梨','cream','basil','leaf',3.5,'450mL','清甜爽口'),
 ('葡萄汁','grape','paper','lime',4.0,'450mL','果味饮品'),
 ('芒果汁','honey','wine','orange',4.0,'450mL','鲜果风味')])
addcat('can','can',(64,64,123),[
 ('橙味汽水','orange','paper','navy',3.0,'330mL','气泡饮料'),
 ('柠檬汽水','tea','lemon','ivory',3.0,'330mL','清爽柠檬'),
 ('白桃汽水','pink','wine','milk',3.5,'330mL','桃味气泡'),
 ('冰咖啡','coffee','honey','cream',4.5,'310mL','深度烘焙'),
 ('薄荷苏打','aqua','navy','paper',3.5,'330mL','无糖'),
 ('乌梅饮','wine','cream','pink',4.0,'330mL','酸甜解暑')])
addcat('coffee','can',(55,55,145),[
 ('生椰拿铁','cream','coffee','sea',6.0,'250mL','椰香咖啡'),
 ('冷萃咖啡','ink','honey','ivory',5.0,'250mL','无糖'),
 ('燕麦拿铁','orange','navy','paper',5.0,'250mL','咖啡饮料'),
 ('拿铁咖啡','navy','milk','coffee',5.5,'250mL','醇香')])
addcat('milk','gable',(63,63,171),[
 ('鲜牛奶','milk','navy','blue',6.0,'450mL','冷藏鲜奶'),
 ('低脂鲜奶','milk','tea','aqua',6.5,'450mL','低脂'),
 ('风味乳','pink','wine','ivory',5.5,'450mL','草莓口味'),
 ('原味豆奶','cream','pine','honey',4.0,'450mL','清香豆乳'),
 ('燕麦乳','ivory','cocoa','orange',5.5,'450mL','谷物饮品')])
addcat('brick','carton',(55,41,126),[
 ('纯牛奶','milk','blue','navy',3.0,'250mL','全脂灭菌乳'),
 ('原味豆乳','lemon','tea','ivory',2.5,'250mL','黄豆制品'),
 ('巧克力奶','cocoa','cream','blue',3.5,'250mL','浓郁可可'),
 ('核桃奶','cream','wine','cocoa',3.5,'250mL','醇香核桃'),
 ('椰汁','sea','ivory','pine',3.5,'250mL','椰香浓郁'),
 ('柠檬茶','honey','navy','lime',2.5,'250mL','冰镇更佳')])
addcat('yogurt','cup',(80,80,96),[
 ('酸牛奶','paper','blue','leaf',3.5,'180g','原味'),
 ('草莓酸奶','pink','paper','wine',4.0,'180g','果粒酸奶'),
 ('蓝莓酸奶','grape','ivory','lilac',4.0,'180g','蓝莓果粒'),
 ('黄桃酸奶','honey','paper','orange',4.0,'180g','黄桃果肉'),
 ('浓酸奶','tea','cream','milk',5.0,'180g','低温发酵')])
addcat('fresh','sandwich',(113,58,115),[
 ('鸡蛋三明治','honey','paper','tea',6.5,'118g','今日鲜制'),
 ('双层火腿','pink','ivory','wine',7.5,'125g','早餐三明治'),
 ('鸡肉三明治','tea','paper','lemon',8.0,'130g','即食轻食'),
 ('金枪鱼饭团','ink','ivory','blue',5.5,'110g','即食饭团','rice',(108,42,107)),
 ('肉松饭团','navy','honey','milk',5.0,'110g','海苔饭团','rice',(108,42,107)),
 ('照烧饭团','wine','milk','orange',5.5,'110g','海苔饭团','rice',(108,42,107))])
addcat('bread','bread',(126,84,114),[
 ('黄油面包','orange','cream','cocoa',4.0,'100g','黄油香气'),
 ('紫米面包','plum','milk','honey',4.5,'118g','紫米夹心'),
 ('全麦餐包','tea','paper','sand',4.0,'110g','全麦粉'),
 ('巧克力包','coffee','cream','orange',4.0,'108g','浓郁可可'),
 ('红豆面包','wine','milk','honey',4.0,'108g','香甜红豆')])
addcat('chip','pouch',(124,63,194),[
 ('原味薯片','honey','wine','paper',5.5,'65g','轻盐原味'),
 ('番茄薯片','red','cream','lime',5.5,'65g','酸甜番茄'),
 ('青瓜薯片','leaf','milk','lime',5.5,'65g','清爽黄瓜'),
 ('海盐薯片','navy','paper','honey',6.0,'62g','薄脆'),
 ('玉米脆','orange','ivory','navy',4.0,'58g','烘烤玉米'),
 ('紫薯脆片','plum','paper','pink',6.5,'60g','轻脆香甜')])
addcat('nut','pouch',(115,52,156),[
 ('每日果仁','mint','pine','orange',6.5,'75g','烘焙混合'),
 ('琥珀核桃','cocoa','cream','honey',7.8,'75g','香脆坚果'),
 ('焦糖瓜子','wine','lemon','ivory',5.0,'86g','炒货'),
 ('香辣花生','red','lemon','ink',3.5,'80g','香辣'),
 ('椰子脆片','aqua','navy','milk',5.0,'65g','原味椰香')])
addcat('biscuit','box',(113,52,165),[
 ('夹心饼干','navy','milk','coffee',5.8,'115g','香草夹心'),
 ('海盐苏打','leaf','paper','honey',5.0,'120g','香葱苏打'),
 ('燕麦酥','cream','wine','honey',5.5,'115g','谷物饼干'),
 ('威化饼','pink','wine','milk',4.5,'110g','草莓夹心'),
 ('曲奇饼干','wine','milk','honey',7.5,'140g','黄油烘焙')])
addcat('candy','pouch',(105,46,147),[
 ('软糖','coral','paper','lemon',3.5,'68g','水蜜桃'),
 ('薄荷糖','sea','paper','aqua',4.5,'65g','清凉薄荷'),
 ('黑巧克力','coffee','honey','red',6.5,'60g','可可醇香'),
 ('牛奶糖','milk','blue','red',4.5,'68g','浓郁奶香'),
 ('果汁软糖','grape','lemon','lime',3.5,'68g','葡萄味')])
addcat('noodle','noodle',(121,121,111),[
 ('红烧牛肉面','wine','lemon','cream',5.5,'115g','香浓汤底'),
 ('鲜虾鱼板面','orange','navy','milk',5.5,'110g','鲜虾风味'),
 ('酸菜牛肉面','grape','paper','lime',5.5,'115g','老坛酸菜'),
 ('香菇鸡汤面','leaf','lemon','milk',5.0,'110g','鲜香'),
 ('番茄汤面','red','milk','leaf',5.5,'118g','酸甜汤面')])
addcat('paper','tissue',(132,95,97),[
 ('柔润抽纸','aqua','navy','ivory',5.5,'120抽','三层柔纸'),
 ('原木抽纸','cream','basil','kraft',5.5,'130抽','原生木浆'),
 ('洁面柔巾','pink','wine','milk',7.5,'80抽','柔软亲肤'),
 ('便携湿巾','mint','pine','paper',4.5,'60片','清洁湿巾')])
addcat('clean','pump',(87,62,214),[
 ('洗手液','mint','tea','paper',12.9,'450mL','清新绿茶'),
 ('柔顺洗发露','plum','milk','pink',19.9,'400mL','柔顺清洁'),
 ('沐浴露','milk','navy','aqua',16.8,'400mL','海洋清香'),
 ('护发素','honey','coffee','cream',18.9,'400mL','滋润顺滑'),
 ('洗衣液','blue','paper','orange',13.8,'500mL','清新洁净','cleaner',(93,69,199))])
addcat('hygiene','longbox',(53,42,193),[
 ('薄荷牙膏','blue','milk','mint',9.9,'120g','清新口气'),
 ('护龈牙膏','red','milk','navy',12.5,'105g','温和清洁'),
 ('软毛牙刷','sea','milk','honey',6.5,'1支','小刷头','brush',(45,23,208)),
 ('护齿牙刷','pink','wine','paper',7.9,'1支','细软刷毛','brush',(45,23,208))])
addcat('note','notebook',(122,38,177),[
 ('线圈笔记本','navy','milk','orange',7.9,'B6','横线内页'),
 ('方格笔记','mint','pine','lemon',6.5,'B6','方格内页'),
 ('课堂笔记','kraft','ink','paper',6.9,'B6','横线内页'),
 ('随身手账','plum','milk','pink',9.9,'B6','计划本')])
addcat('pen','pens',(75,29,176),[
 ('中性笔','navy','paper','blue',6.0,'3支','黑色 0.5'),
 ('可擦笔','blue','paper','honey',7.5,'3支','蓝色 0.5'),
 ('荧光笔','lemon','ink','mint',8.0,'3支','三色套装'),
 ('记号笔','red','milk','navy',7.5,'3支','双色套装')])
addcat('study','memo',(90,65,103),[
 ('便签纸','honey','navy','paper',4.9,'80张','横格'),
 ('索引贴','pink','ink','cream',4.5,'5色','分类标记'),
 ('便利贴','mint','tea','paper',5.0,'100张','方格'),
 ('修正带','aqua','navy','milk',5.9,'2支','替换装','box',(83,36,124))])
addcat('wire','wire',(97,42,151),[
 ('充电线','milk','teal','lime',18.0,'1m','双头接口'),
 ('数据线','teal','milk','honey',15.0,'1m','编织线'),
 ('有线耳机','navy','ivory','sky',22.0,'1副','入耳式')])
# Bulk items placed on the lowest wall decks. Sizes and prices are representative.
addcat('bulk','jug',(158,158,301),[
 ('大瓶饮用水','blue','milk','aqua',7.5,'4L','纯净水'),
 ('矿泉水整提','sea','milk','navy',18.0,'550mL×12','整提装','case',(206,275,220)),
 ('饮用水整箱','blue','ivory','paper',15.0,'4L×2','双瓶装','crate',(183,336,319)),
 ('丝苗米','leaf','paper','honey',35.5,'5kg','籼米','grain',(222,106,351)),
 ('香软大米','wine','honey','ivory',33.9,'5kg','稻米','grain',(222,106,351))])
addcat('daily','pouch',(121,58,180),[
 ('白砂糖','milk','blue','pink',5.5,'400g','食用白糖'),
 ('冰糖','aqua','navy','ivory',6.0,'350g','单晶冰糖'),
 ('芝麻酱','wine','cream','honey',11.9,'200g','纯芝麻酱','jar',(76,76,98)),
 ('花生酱','honey','coffee','ivory',12.8,'210g','幼滑','jar',(76,76,98)),
 ('燕麦片','cream','navy','leaf',12.5,'350g','即食燕麦')])
addcat('spice','pouch',(92,35,173),[
 ('辣条','red','lemon','milk',2.5,'62g','香辣味'),
 ('麻辣豆干','orange','wine','cream',3.0,'80g','调味豆制品'),
 ('手撕素肉','plum','ivory','honey',2.5,'65g','五香味'),
 ('香辣面筋','wine','paper','lime',3.5,'86g','香辣味')])
addcat('dried','pouch',(111,43,149),[
 ('芒果干','orange','pine','lemon',7.9,'68g','果脯'),
 ('葡萄干','grape','paper','lime',5.5,'85g','果干'),
 ('草莓干','pink','wine','milk',6.9,'45g','果干'),
 ('杏干','honey','coffee','cream',7.5,'78g','果脯')])
addcat('home','roll',(85,85,132),[
 ('抽绳垃圾袋','navy','milk','lime',5.5,'20只','加厚'),
 ('保鲜袋','tea','paper','aqua',6.5,'60只','食品用'),
 ('海绵百洁布','lime','navy','paper',4.5,'4片','厨房清洁','scrub',(103,55,182)),
 ('擦手毛巾','aqua','navy','paper',9.9,'1条','纯棉','towel',(123,73,164))])

def band(g,rad,z0,z1,k,n=20):
 g.spin((0,0,0),[(rad,z0),(rad,z1)],k,n,cap=False)

def print_band(g,item,rad,z,h,full):
 # Allow a small offset to accommodate the chord approximation of curved type.
 w=rad*1.84; rr=rad+.00057
 if full:
  g.ink(item.name,(0,-rr,z+h*.114),w,h*.36,item.trim,radius=rr)
  if rad>.035 or item.kind not in ('can','cup'):
   g.ink(item.line,(0,-rr,z-h*.145),w*.61,h*.115,item.trim,radius=rr)
  g.ink(item.size,(0,-rr,z-h*.361),w*.41,h*.101,item.trim,radius=rr)
  for i in [-1,1]:
   for j,(a,b)in enumerate([(.4,.62),(.31,.44)]):
    v=RZ(i*(1.36+.178*j))@V((0,-rr,z+h*(.26-.19*j)))
    g.oval(v,(w*.076,.00034,h*.083),item.mark,7,4,RZ(i*(1.36+.178*j))@RY(-i*(a+.5)))
  # Small print and a white micro barcode along the less visible right flank.
  for i in range(6):
   org=(i-3)*.053*w
   def arc(u,v,t):return ((rr+t)*sin(u/rr),(rr+t)*cos(u/rr),z+v)
   for k,ww,lift,vv in [('paper',.053*w,.00001,.275*h),('ink',(.011+.008*(i%2))*w,.00015,.205*h)]:
    g.quad([arc(org,-vv,lift),arc(org,vv,lift),arc(org+ww,vv,lift),arc(org+ww,-vv,lift)],k)
 else:
  band(g,rad+.00045,z-.092*h,z+.12*h,item.trim,10)

def fluted_cap(g,z0,z1,rr,k,full):
 n=20 if full else 10
 g.spin((0,0,0),[(rr*.92,z0),(rr,z0+.0007),(rr,z1-.001),(rr*.91,z1)],k,n,sm=False)
 if full:
  for i in range(n):
   a=2*pi*i/n;g.box((rr*cos(a),rr*sin(a),(z0+z1)/2),(.00052,.00105,(z1-z0)*.74),k,a)

def bottle(g,it,full):
 a,b,c=it.main,it.trim,it.mark;R=it.w/2-.0009;h=it.h
 jug=it.kind=='jug';juice=it.kind=='juice'
 body='pet' if it.kind in ('water','jug') else a if juice else ('biscuit' if a in ('pink','leaf','wine')else 'cocoa')
 n=(24 if jug else 20)if full else 10
 cap=.026 if jug else (.0175 if juice else .0148)
 # The grip, ribs, shoulder and seal are separate from the printed sleeve.
 rings=[(.76,0),(.96,.016),(1,.036),(1,.096),(.934,.112),(1,.133),(1,.199),(.958,.213),(.961,.57),(1,.589),(1,.64)]
 if full:
  for i in range(3):
   rings.extend([(.94,.653+i*.037),(1,.671+i*.037)])
 rings.extend([(.966,.767),(.923,.793),(.789,.817),(cap/R*.984,.883),(cap/R*.872,.901),(cap/R*.872,.936)])
 g.spin((0,0,0),[(R*r,h*z)for r,z in rings],body,n)
 lr=R*.975
 band(g,lr,.213*h,.57*h,a,n)
 band(g,lr+.00023,h*.226,h*.239,c,n)
 if full:band(g,lr+.00019,h*.539,h*.552,b,n)
 print_band(g,it,lr,h*.393,h*.319,full)
 g.spin((0,0,0),[(cap*.96,h*.912),(cap*1.058,h*.916),(cap*1.058,h*.926),(cap*.962,h*.929)],b if jug else a,n)
 fluted_cap(g,h*.931,h,cap,a if it.kind!='pet'else b,full)
 if jug:
  for s in [-1,1]:
   g.line([(s*.023,0,h*.92),(s*.046,.012,h*.899),(s*.051,.044,h*.926),(s*.048,.061,h*.965),(s*.039,.064,h*.973)],.004,'blue',8)
  g.rod((-.041,.064,h*.973),(.041,.064,h*.973),.006,'blue',9)
 if full:
  for j in range(5):
   ang=pi*.4*j;g.oval((R*.62*cos(ang),R*.62*sin(ang),h*.023),(R*.32,R*.32,h*.023),'pet' if body=='pet'else body,8,4)

def can(g,it,full):
 a,b,c=it.main,it.trim,it.mark;R=it.w/2-.00055;h=it.h;n=22 if full else 10
 g.spin((0,0,0),[(R*.84,0),(R*.9,.0018),(R,.0063),(R,h-.011),(R*.887,h-.0039),(R*.89,h-.0034)],['alloy',a,a,a,'alloy'],n)
 g.spin((0,0,0),[(R*.887,h-.0034),(R*.924,h-.0027),(R*.928,h-.0006),(R*.862,h),(R*.839,h-.001),(R*.816,h-.0027)],'alloy',n)
 band(g,R+.00023,h*.145,h*.177,c,n)
 if full:
  band(g,R+.00025,h*.821,h*.841,b,n)
  g.round((0,-R*.249,h-.0025),(R*.55,R*.7,.0004),R*.24,'darksteel',3)
  g.round((0,.003,h-.0017),(.014,.021,.0014),.006,'steel',3,ch=.0004)
  g.round((0,.007,h-.00097),(.009,.007,.00011),.003,'darksteel',3)
  g.spin((0,0,h-.001),[(.0018,0),(.0018,.0007)],'rail',8)
 print_band(g,it,R,h*.496,h*.545,full)

def jars(g,it,full):
 a,b,c=it.main,it.trim,it.mark;R=it.w*.5-.001;h=it.h;n=24 if full else 12
 if it.kind=='jar':
  g.spin((0,0,0),[(R*.85,0),(R*.97,.004),(R,.016),(R,.075),(R*.889,h*.85),(R*.88,h*.92)],'biscuit',n)
  band(g,R+.00022,h*.19,h*.74,a,n);fluted_cap(g,h*.836,h,R*.956,b,full)
  print_band(g,it,R,h*.457,h*.516,full);return
 # The noodle and yogurt tubs have tapered feet, straight printing and foil lids.
 r=R*.914
 g.spin((0,0,0),[(R*.697,0),(R*.725,.003),(r,h*.263),(r,h*.761),(R*.966,h*.933),(R,h*.948),(R,h*.986)],['ivory',a,a,a,b,b],n)
 g.spin((0,0,0),[(R*.975,h*.985),(R*.993,h)],a,n)
 band(g,r+.00027,h*.29,h*.307,c,n)
 print_band(g,it,r,h*.52,h*.438,full)
 if full:
  g.ink(it.name,(0,.002,h+.00021),R*1.48,h*.181,b,r=ID)
  g.ink(it.size,(0,-R*.41,h+.00024),R*.66,h*.091,b,r=ID)
  g.box((0,R*.911,h-.0005),(.018,R*.15,.00067),'silverfilm')

def flatcopy(g,it,y,z,w,h,full,decor=True,vertical=False):
 a,b,c=it.main,it.trim,it.mark
 if not full:
  g.pane(0,y-.0003,z+h*.127,w*.56,h*.121,b)
  return
 y-=.00028
 if vertical:
  for i,ch in enumerate(it.name):
   g.ink(ch,(0,y,z+h*(.41-(i+.5)*.72/len(it.name))),w*.49,h*.63/len(it.name),b)
 else:
  g.ink(it.name,(0,y,z+h*.161),w*.873,h*.318,b)
  g.ink(it.line,(0,y,z-.042*h),w*.617,h*.103,b)
 g.ink(it.size,(0,y,z-.379*h),w*.38,h*.074,b)
 if decor:
  for i in range(3):
   j=i-1
   if it.key.startswith('chip'):
    g.oval((j*w*.19,y-.00032,z+h*(-.181+.035*(i%2))),(w*.18,.00055,h*.068),'sweet' if i%2==0 else 'orange',11,4,RY(.56-.67*i))
   elif it.key.startswith('biscuit'):
    g.rod((j*w*.174,y-.00022,z+h*(-.216+.036*(i%2))),(j*w*.174,y-.00087-.0001*i,z+h*(-.216+.036*(i%2))),w*.096,'biscuit',10)
    for k in range(3):
     g.box((j*w*.174+w*.035*cos(k*pi*.667),y-.0013,z+h*(-.216+.036*(i%2))+w*.035*sin(k*pi*.667)),(.0022,.00019,.0022),'coffee')
   elif it.key.startswith('spice'):
    g.oval((j*w*.19,y-.00057,z+h*(-.217+.023*(i%2))),(w*.044,.00059,h*.087),'orange' if i%2==0 else 'biscuit',8,4,RY(.36))
   else:
    g.oval((j*w*.188,y-.00021,z+h*(-.224+.034*(i%2))),(w*.09,.00039,h*.071),c if j else b,8,4,RY(.52-.41*i))

def milkbox(g,it,full):
 a,b,c=it.main,it.trim,it.mark;w,d,h=it.w-.0012,it.d-(.0024 if it.kind=='gable' else .0076),it.h;X=w/2;Y=d/2
 roof=it.kind=='gable';t=h-.034 if roof else h
 g.round((0,0,t*.5),(w,d,t),.0025,a,2 if full else 1,ch=.0008)
 if roof:
  g.loft([[(x,y,z)for x,y in [(-X,-v),(X,-v),(X,v),(-X,v)]]for v,z in [(Y-.0006,t),(.001,h-.008)]],b,True,False)
  g.box((0,0,h-.004),(w,.0027,.008),a)
  if full:
   for s in [-1,1]:
    g.quad([(s*(X+.0001),-Y+.002,t),(s*(X+.0001),Y-.002,t),(s*(X+.0001),.001,h-.008),(s*(X+.0001),-.001,h-.008)],a)
   g.ink(it.line,(0,-Y*.501,t+.0137),w*.73,.011,a,r=RX(.705))
 elif full:
  g.box((0,0,h+.0002),(w-.003,.004,.0006),b)
  g.rod((X*.44,Y+.0014,.013),(X*.79,Y+.0014,h-.012),.0022,'ivory',7)
 g.pane(0,-Y-.00014,t*.109,w*.928,t*.078,b)
 g.pane(0,-Y-.00018,t*.866,w*.928,t*.061,c)
 flatcopy(g,it,-Y,t*.5,w*.916,t*.736,full)
 if full:
  for s in [-1,1]:
   g.box((s*(X+.00012),0,t*.559),(.00017,d*.67,t*.47),b)
   for j in range(6):g.box((s*(X+.00032),0,t*(.397+j*.062)),(.00011,d*(.38+j%3*.08),.0017),a)

def boxpack(g,it,full):
 a,b,c=it.main,it.trim,it.mark;w,d,h=it.w-.0014,it.d-.003,it.h-(.00125 if it.kind=='crate' else 0);Y=d/2
 g.round((0,0,h/2),(w,d,h),.0017,a,1,ch=.00054)if full else g.box((0,0,h/2),(w,d,h),a)
 if it.kind=='tissue':
  g.round((0,0,h+.00017),(.76*w,d*.29,.00032),.012,c,3)
  g.round((0,0,h+.00032),(.72*w,d*.24,.00025),.011,'paper',3)
  g.box((0,0,h+.00049),(w*.55,.001,.00019),'sand')
  g.pane(0,-Y-.00014,h*.152,w*.95,h*.109,b)
  flatcopy(g,it,-Y,h*.503,w*.86,h*.75,full,False)
 elif it.kind=='longbox':
  g.pane(0,-Y-.0001,h*.129,w*.917,h*.068,c)
  g.pane(0,-Y-.00015,h*.894,w*.917,h*.093,b)
  flatcopy(g,it,-Y,h*.505,w*.83,h*.816,full,False,True)
 elif it.kind=='crate':
  g.box((0,0,h/2),(w+.0002,d+.00015,h),'cardboard')
  g.pane(0,-Y-.00034,h*.53,w*.975,h*.742,a)
  g.box((0,0,h+.00047),(.042,d,.00084),'sand')
  g.box((0,0,h+.00092),(.0016,d,.00011),'kraft')
  for i in [-1,1]:
   g.box((i*w*.32,0,h+.00061),(.011,d+.0013,.0012),'ivory')
   g.box((i*w*.32,-Y-.0011,h/2),(.011,.0012,h),'ivory')
   g.box((i*w*.32,Y+.0011,h/2),(.011,.0012,h),'ivory')
  flatcopy(g,it,-Y-.00042,h*.524,w*.58,h*.535,full,False)
 else:
  g.pane(0,-Y-.00014,h*.122,w*.965,h*.039,c)
  g.pane(0,-Y-.00018,h*.875,w*.965,h*.126,b)
  flatcopy(g,it,-Y,h*.491,w*.892,h*.718,full)
 if full and it.kind!='crate':
  for s in [-1,1]:
   if it.kind!='tissue':g.box((s*w*.5,0,h*.862),(.00024,d*.976,h*.102),b)
  # Product facts and barcode on right panel.
  g.box((w/2+.00016,0,h*.46),(.00015,d*.718,h*.443),'paper')
  for j in range(8):g.box((w/2+.00032,0,h*(.295+j*.048)),(.00011,d*(.38+j%3*.086),.00082),'darksteel')
  for j in range(9):g.box((w/2+.00023,d*(j-4)*.044,h*.151),(.00018,d*(.012+j%2*.011),h*.085),b)

def pillow(g,it,full):
 if full:softpack(g,it,0)
 else:softback(g,it)

def freshpack(g,it,full):
 a,b,c=it.main,it.trim,it.mark;X=it.w*.485;Y=(it.d-.0022)*.5;h=it.h
 if it.kind=='rice':
  shape=[(-X*.892,0),(X*.896,0),(X,.123*h),(X*.868,.38*h),(X*.273,.918*h),(X*.124,.978*h),(-X*.162,.978*h),(-X*.303,.918*h),(-X*.901,.38*h),(-X,.14*h)]
  g.loft([[(x,y,z)for x,z in shape]for y in [Y,-Y]],'pine',True,False)
  for i in [-1,1]:
   g.quad([(i*.44*X,-Y-.00017,.139*h),(i*.885*X,-Y-.00017,.139*h),(i*.332*X,-Y-.00017,.81*h),(i*.159*X,-Y-.00017,.81*h)],'ivory')
  g.pane(0,-Y-.00022,h*.39,X*1.406,h*.304,a)
  if full:
   g.ink(it.name,(0,-Y-.00046,h*.404),X*1.29,h*.139,b)
   g.ink(it.size,(0,-Y-.00049,h*.294),X*.59,h*.057,b)
  g.pane(0,-Y-.00017,h*.842,X*.45,h*.192,'red')
  g.box((0,0,h*.989),(X*.53,Y*1.92,h*.022),'film')
 else:
  # Cut face with two loaves, lettuce, cream and filling per sandwich.
  shape=[(-X,0),(X,0),(X,.052*h),(-X*.866,.997*h),(-X,.997*h)]
  g.loft([[(x,y,z)for x,z in shape]for y in [Y,-Y]],'cream',True,False)
  for frac,k,width in [(0,'biscuit',.05),(.236,c,.088),(.324,'ivory',.141),(.464,'leaf',.066),(.53,'pink' if a=='pink' else 'sweet',.087),(.616,'lemon',.061),(.93,'biscuit',.051)]:
   g.pane(-X+X*.042,-Y-.00023,h*(frac+width/2),X*.076,h*width,k)
   g.quad([(-X+X*.018,-Y-.00024,h*frac),(X*(1-1.923*frac),-Y-.00024,h*frac),(X*(1-1.923*(frac+width)),-Y-.00024,h*(frac+width)),(-X+X*.018,-Y-.00024,h*(frac+width))],k)
  g.loft([[(1.009*x,y,1.002*z)for x,z in shape]for y in [Y+.00048,-Y-.00048]],'film',True,False)
  g.pane(-X*.13,-Y-.00069,h*.189,X*1.631,h*.251,a)
  if full:
   g.ink(it.name,(-X*.13,-Y-.00087,h*.203),X*1.42,h*.143,b)
   g.ink(it.size,(-X*.13,-Y-.00089,h*.112),X*.65,h*.048,b)

def bun(g,it,full):
 a,b,c=it.main,it.trim,it.mark;X=it.w*.489;Y=(it.d-.0028)*.5;h=it.h
 g.oval((0,0,h*.373),(X*.92,Y*.96,h*.373),'biscuit' if it.key!='bread4'else 'cocoa',14 if full else 8,7)
 if full:
  for i in range(12):
   f=i*2.3933;p=.68*sqrt((i+.75)/12)
   g.oval((X*.92*p*cos(f),Y*.96*p*sin(f),h*(.371+.374*sqrt(1-p*p))),(.0027,.00145,.001),'cream',7,3,RZ(f))
 profile=[(0,.714,.674),(.196,1,1),(.542,1,1),(.773,.884,.682),(.906,.712,.143),(1,.923,.069)]
 g.loft([[(x*X*u,y*Y*v,z*h)for x,y in [(-.811,-1),(.811,-1),(1,-.554),(1,.683),(.746,1),(-.764,1),(-1,.577),(-1,-.693)]]for z,u,v in profile],'film',True,False)
 g.box((0,0,h*.964),(X*1.833,Y*.286,h*.072),a)
 g.pane(0,-Y-.00021,h*.365,X*1.55,h*.325,a)
 if full:
  g.ink(it.name,(0,-Y-.00043,h*.397),X*1.331,h*.152,b)
  g.ink(it.size,(0,-Y-.00042,h*.265),X*.511,h*.058,b)

def washpack(g,it,full):
 a,b,c=it.main,it.trim,it.mark;X=it.w*.481;Y=(it.d-.0028)*.5;h=it.h
 pump=it.kind=='pump';t=.743 if pump else .792
 q=[(-.669,-1),(.669,-1),(.903,-.8),(1,-.448),(1,.45),(.906,.805),(.655,1),(-.65,1),(-.905,.795),(-1,.45),(-1,-.45),(-.904,-.797)]
 levels=[(0,.853,.858),(.035,1,1),(.113,1,1),(t-.106,.998,1),(t-.049,.878,.859),(t,.48,.524)]
 g.loft([[(x*X*u,y*Y*v,z*h)for x,y in q]for z,u,v in levels],a,True,False)
 g.spin((0,0,0),[(.016,h*t),(.017,h*(t+.032)),(.017,h*(t+.057))],c,12)
 if pump:
  fluted_cap(g,h*.79,h*.857,.0177,b,full)
  g.spin((0,0,0),[(.0054,h*.853),(.0054,h*.954)],'ivory',9)
  g.round((0,0,h*.976),(.028,.025,h*.048),.009,b,3,ch=.0015)
  g.line([(0,-.008,h*.976),(.007,-.017,h*.967),(.024,-.024,h*.957),(.028,-.026,h*.932)],.0043,b,8)
 else:fluted_cap(g,h*.831,h,.0227,'ivory',full)
 g.round((0,-Y-.00023,h*.379),(X*1.237,h*.378,.00042),.012,b,3,r=FACE)
 if full:
  g.ink(it.name,(0,-Y-.0006,h*.417),X*1.129,h*.105,a)
  g.ink(it.line,(0,-Y-.00068,h*.326),X*.912,h*.046,a)
  g.ink(it.size,(0,-Y-.00062,h*.245),X*.716,h*.038,a)
  for j in range(2):g.oval((X*(j*2-1)*.155,-Y-.0007,h*.505),(.003,.00031,.006),c,7,3,RY(j*1.361-.682))

def schoolpack(g,it,full):
 a,b,c=it.main,it.trim,it.mark;w,d,h=it.w-.002,it.d-.003,it.h;X=w/2;Y=d/2
 if it.kind=='notebook':
  # Three slim notebooks in a paper band, wirebound front.
  n=3 if full else 1
  for j in range(n):
   y=-Y+d*(j+.5)/n
   g.round((.002,y,h*.5),(w-.009,h-.004,d/n-.0019),.003,'ivory',2,r=FACE)
   g.round((.002,y-d*.5/n+.0006,h*.5),(w-.007,h,.0011),.003,a,2,r=FACE)
   g.box((-X+.006,y,h*.5),(.004,d/n,h-.002),a)
  g.pane(.005,-Y-.00021,h*.731,w*.721,h*.262,b)
  g.pane(.005,-Y-.00025,h*.167,w*.814,h*.058,c)
  if full:
   for i in range(14):
    z=h*(i+.53)/14
    g.box((-X+.009,-Y-.00015,z),(.003,.00028,.002),'ink')
    g.line([(-X+.009,-Y-.00015,z),(-X+.005,-Y-.00133,z),(-X,-Y+.0003,z),(-X,-Y+.009,z),(-X+.006,-Y+.012,z)],.00061,'steel',5)
   g.ink(it.name,(.005,-Y-.00038,h*.759),w*.612,h*.108,a)
   g.ink(it.line,(.005,-Y-.00041,h*.658),w*.467,h*.043,a)
   g.ink(it.size,(.006,-Y-.00038,h*.465),w*.36,h*.115,b)
  return
 if it.kind=='memo':
  for j,k in enumerate([a,'cream',c,'ivory',a]):
   g.round((0,Y*(1-(j+.5)*.4),h/2),(w,h,d*.199),.0023,k,2,r=FACE)
  g.pane(0,-Y-.00015,h*.447,w*.973,h*.342,b)
  if full:
   g.ink(it.name,(0,-Y-.00029,h*.501),w*.809,h*.154,a)
   g.ink(it.size,(0,-Y-.00029,h*.338),w*.671,h*.071,a)
   for j in range(4):g.box((0,-Y-.00014,h*(.713+j*.062)),(w*.764,.00018,.00042),b)
  return
 # Blister panels for toothbrushes, stationery and chargers.
 g.round((0,Y-.0008,h*.5),(w,h,.0016),.0047,a,2,r=FACE)
 g.round((0,Y-.00182,h*.958),(w*.427,.0041,.00033),.002,'ink',2,r=FACE)
 g.pane(0,Y-.00185,h*.463,w*.977,h*.731,'paper')
 g.box((0,0,.004),(w*.84,d,.008),a)
 g.box((0,0,h*.82),(w*.86,d,.0044),a)
 if full:
  g.ink(it.name,(0,Y-.00191,h*.893),w*.844,h*.08,b)
  g.ink(it.size,(0,-Y-.00057,h*.065),w*.683,h*.043,b)
 g.pane(0,-Y-.00024,h*.065,w*.837,h*.08,a)
 g.pane(0,-Y-.00009,h*.462,w*.832,h*.709,'film')
 for s in [-1,1]:
  g.box((s*w*.421,0,h*.432),(.0013,d,h*.778),'film')
 if it.kind=='wire':
  k='ink' if a=='milk' else b
  for j in range(3 if full else 1):
   r=.024+j*.0054;g.line([(r*cos(i*pi/10),-.002,.062+r*sin(i*pi/10))for i in range(21)],.00245,k,5,False)
  g.box((0,-.006,.063),(.014,.006,.072),a)
  for s in [-1,1]:
   g.line([(s*.016,-.005,.062),(s*.018,-.009,.08),(s*.016,-.005,.102)],.0027,k,6)
   if it.name=='有线耳机':
    g.oval((s*.015,-.004,.109),(.009,.006,.009),k,9,4)
    g.oval((s*.012,-.009,.109),(.004,.002,.004),'rubber',9,4)
   else:
    g.round((s*.016,-.005,.107),(.013,.008,.014),.002,k,2)
    g.round((s*.016,-.005,.117),(.009,.004,.007),.0015,'alloy',2)
 elif it.kind=='brush':
  g.line([(0,0,.024),(.002,0,.045),(-.0007,0,.094),(-.006,0,.119),(-.002,0,.143),(-.004,0,.163)],.0058,a,8)
  g.rod((.002,0,.04),(-.001,0,.083),.0068,c,8)
  g.round((-.004,0,.151),(.008,.022,.008),.003,a,2,r=FACE)
  for j in range(6):
   g.box((.004,-.0005,.142+.0036*j),(.012,.008,.0028),b if j%3 else c)
 else:
  for i in [-1,0,1]:
   x=.017*i;k=(a,'ink',c)[i+1] if it.name in ('荧光笔','记号笔')else a
   g.spin((x,0,.014),[(.001,0),(.0046,.012),(.0054,.017),(.0054,.075),(.005,.076),(.005,.104),(.0056,.105),(.0056,.121),(.0045,.124)],[k,k,k,'steel','milk',c,k,k],9)
   g.box((x,-.0055,.119),(.0025,.0014,.028),'steel')
   g.rod((x,0,.138),(x,0,.141),.0027,c,7)

def miscpack(g,it,full):
 a,b,c=it.main,it.trim,it.mark;X=it.w*.48;Y=(it.d-.0031)*.5;h=it.h
 if it.kind=='roll':
  r=it.w*.486;n=16 if full else 9
  g.spin((0,0,0),[(r*.94,0),(r,.002),(r,h-.003),(r*.974,h),(r*.189,h),(r*.188,0)],['black','black','black','darksteel','cardboard'],n,cap=False)
  band(g,r+.00023,h*.217,h*.786,a,n)
  print_band(g,it,r,h*.495,h*.476,full)
  return
 if it.kind=='scrub':
  for i in range(4):
   z0=h*i*.25
   g.round((0,0,z0+h*.021),(2*X,2*Y,h*.042),.007,'pine',2)
   g.round((0,0,z0+h*.144),(2*X,2*Y,h*.204),.008,'lemon',2,ch=.002)
 else:
  for i in range(3):
   g.round((0,0,h*(i+.492)/3),(2*X,2*Y,h*.328),.015,'denim' if i==1 else a,3,ch=.009)
   for j in range(2):g.box((X*.716,-Y-.00015,h*(i+.47+j*.086)/3),(.012,.00018,.0014),'milk')
 g.pane(0,-Y-.00031,h*.5,X*1.854,h*.296,b)
 if full:
  g.ink(it.name,(0,-Y-.00054,h*.542),X*1.75,h*.117,a)
  g.ink(it.size,(0,-Y-.00059,h*.421),X*1.085,h*.048,a)

def watercase(g,it,full):
 # 3 x 4 bottles with a shrink sleeve, carton floor and wrap.
 q=make('water2',False)
 for i in range(3):
  for j in range(4):
   g.add(q,((i-1)*.0664,(j-1.5)*.067,.004))
 g.round((0,0,.002),(.204,.27,.004),.011,'cardboard',2)
 g.round((0,0,.114),(.204,.273,.212),.023,'film',3,ch=.013)
 g.pane(0,-.13668,.115,.184,.091,it.main)
 if full:
  g.ink(it.name,(0,-.13694,.128),.144,.034,it.trim)
  g.ink(it.size,(0,-.13695,.09),.119,.015,it.trim)

builders={}
for fn,kinds in [(bottle,'pet juice water jug'),(can,'can'),(jars,'cup noodle jar'),(milkbox,'carton gable'),(boxpack,'box tissue longbox crate'),(pillow,'pouch grain'),(freshpack,'sandwich rice'),(bun,'bread'),(washpack,'pump cleaner'),(schoolpack,'notebook memo brush pens wire'),(miscpack,'roll towel scrub'),(watercase,'case')]:
 for k in kinds.split():builders[k]=fn
models={}
def make(key,full=True,style=0):
 soft=full and SKU[key].kind in ("pouch","grain")
 k=(key,full,style if soft else 0)
 if k not in models:
  it=SKU[key];g=G()
  if soft:softpack(g,it,style)
  elif it.kind in ('pouch','grain'):softback(g,it)
  else:builders[it.kind](g,it,full)
  h=np.array(g.v);ll=h.min(axis=0);uu=h.max(axis=0)
  g.bounds=np.asarray([ll,uu]);models[k]=g
 return models[k]

def ticket(g,it,offer):
 # Paper labels slide into the shelf lip. Small-size unit on the left, large price on right.
 w=.122;h=.046
 g.box((0,-.00761,-.022),(w,.00056,h),'yellowtag' if offer else 'paper')
 g.box((0,-.00802,-.0424),(w,.00021,.0044),'red' if offer else 'teal')
 g.box((.00059,-.00803,-.021),(.00044,.00022,.029),'liner')
 g.ink(it.name,(-.0295,-.00813,-.0096),.053,.01075,'ink')
 g.ink(it.size,(-.0296,-.00813,-.022),.039,.0071,'ink')
 g.ink('¥',(.0082,-.00816,-.0226),.009,.009,'wine' if offer else 'ink')
 g.ink(f'{it.price:.2f}',(.0358,-.00816,-.0207),.044,.0196,'red'if offer else 'ink')
 for i in range(23):
  g.box((-.0522+.00174*i,-.00805,-.03295),(.00031+.00022*((i*i+len(it.key)+i)%5),.00019,.0078),'ink')

def stock_model(key,depth,var,seed=62):
 it=SKU[key];s=random.Random(str((key,depth,var,seed)))
 g=G();rect=[];actual=[]
 # The same 282 mm pitch accommodates four slim bottles, two pouches or a 5 kg bag.
 n=max(1,int(.278/(it.w+.0049)));pitch=min(.276/n,(it.w+.009))
 margin=.027 if depth>.34 else .018
 m=min(5,max(1,int((depth-margin-.005)/(it.d+.0052))))
 qx=(.272-(n-1)*pitch-it.w)*.5
 for i in range(n):
  omit=(1 if var and i==var%n and m>=3 else 0)
  front=margin+(it.d+.0053)*omit+s.uniform(.001,.005)if omit else margin+s.uniform(.001,.009)
  for j in range(m-omit):
   pack=make(key,not j,(i+2*var)%4)
   dx=(i-(n-1)*.5)*pitch+s.uniform(-1,1)*min(.0007,qx*.4 if qx>0 else 0)
   dy=front+it.d/2+j*(it.d+.0052)
   # Limit yaw by the actual footprint. No interpenetrating bottles at 4-wide.
   maxyaw=min(.031,.0018/max(it.d,it.w))
   yaw=s.uniform(-maxyaw,maxyaw)
   ll,hh=pack.bounds
   axes=np.array([[cos(yaw),-sin(yaw)],[sin(yaw),cos(yaw)]])
   center=(np.array([dx,dy])+axes@((ll[:2]+hh[:2])*.5))
   ext=np.abs(axes)@((hh[:2]-ll[:2])*.5)
   left,top=center-ext;right,back=center+ext
   box=(left,right,top,back)
   if left<-.1401 or right>.1401 or top<.0135 or back>depth+.0007:
    raise ValueError(('stock envelope',key,i,j,n,m,depth,box))
   for e in rect:
    overlap=min(right,e[1])-max(left,e[0]),min(back,e[3])-max(top,e[2])
    if min(overlap)>0:raise ValueError(('intersect',key,i,j,e,box))
   rect.append(box);actual.append((i,j,dx,dy,yaw,float(hh[2])))
   g.add(pack,(dx,dy,0),yaw)
 ticket(g,it,var==1 and int(key[-1])%3==0)
 return g,actual,rect

def load_stock(site,grp,parent,key,depth,var,x,z,free,tag):
 sk=('pack',key,round(depth,4),var)
 g=None;it=SKU[key]
 if not hasattr(site,'packs'):site.packs={}
 if sk not in site.cache:
  g,actual,rect=stock_model(key,depth,var)
  bounds=np.asarray(rect)
  site.packs[sk]=dict(n=len(actual),front=sum(v[1]==0 for v in actual),height=max(v[-1]for v in actual),lo=bounds.min(axis=0)[[0,2]].tolist(),hi=bounds.max(axis=0)[[1,3]].tolist())
 spec=site.packs[sk]
 room=free-spec['height']
 if room<.007:raise ValueError(('height',tag,it.name,z,room,free))
 ob=site.put(grp,it.name+' · '+it.size,g,(x,0,z),None,parent,sk)
 if 's62.3_spec' not in ob.data:ob.data['s62.3_spec']=json.dumps(spec,separators=(',',':'))
 ob['货号']=key;ob['数量']=spec['n'];ob['标价']=it.price;ob['层位']=tag
 site.stock.append(dict(group=grp,bay=parent.name,tier=tag,item=key,name=it.name,units=spec['n'],front=spec['front'],z=round(z,4),headroom=round(room,5),backspace=round(depth-spec['hi'][1],5),sidespace=round(min(.141+spec['lo'][0],.141-spec['hi'][0]),5)))
 return ob
