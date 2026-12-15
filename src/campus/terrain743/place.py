# SPDX-License-Identifier: GPL-3.0-only
"""Classify connected R60 objects with their host buildings and seasons.
The published schedule retains one movement rule and one audit row per root."""
from base74 import *
from trend import gymlevel
from fore import fore
from profiles import fast
import csv,collections
folder=ROOT/'model'
inv=read('anchors.json');sp=read('spatial.json');act=read('actionloc.json')
pad=read(folder/'pad.json')
codes={k[:10]:k for k in pad if len(k)>15}
f=np.load(folder/'final.npz')
fields={k:f[k] for k in ('diff','wet','pitch','road','z','lake','bed','previous','drive','foot')}
if 'walkbed'in f:fields['bed']=f['walkbed']
mapping=read(folder/'sediment.json')|read(folder/'roads.json')|read(folder/'spans.json')
if (folder/'extras.json').exists():mapping.update(read(folder/'extras.json'))
terrain='五山地貌 · DSM 滤波与场坪修正';far='广州 · 外围地貌与山脊 / GLO-30'
waterdict={'洪泽':-3.35,'宁荫':2.85,'昭阳':-4.72,'邵阳':-4.72,'泰山水面':-4.2,'竹园宾馆北侧水面':-1.95,'鄱阳湖':-5.15,'西湖':.35,'树木园池塘':3.55,'北侧养殖水塘':-12.9}
def host(k):
 if str(k)not in pad:raise ValueError(str(k))
 n,x,y,h,b=pad[str(k)];return b-h
def at(k,x,y):
 return float(sample(fields[k],x,y))
def grad(x,y):return at('diff',x,y)
def coordinate(n,i):
 x,y,z=i[10];a,b,lo,c,d,hi=i[11]
 if not ((abs(x)+abs(y)>1 and a-1<x<c+1 and b-1<y<d+1) or i[1]in('EMPTY','LIGHT','CAMERA')):
  x,y=(a+c)/2,(b+d)/2
 return (x,y)
def camera(x,y,z0):
 if z0>110:return 0.
 if 620<x<824 and -649<y<-494:return host(205381523)
 if 682<x<797 and 257<y<479:return host(957193796)
 if 743<x<802 and -472<y<-391:return host(205495147)
 if 890<x<951 and -474<y<-439:return host(205502451)
 if -753<x<-682 and 346<y<432:return host(8503651)
 if -558<x<-437 and -43<y<68:return pad['614119184'][-1]
 if -557<x<-421 and -293<y<-159:return float(fore(x,y))
 if -744<x<-610 and 63<y<121:return host(205503549)
 if -347<x<-283 and -90<y<-30:return host(205503559)
 if -380<x<-324 and -157<y<-94:return host(317102400)
 if -696<x<-642 and -45<y<5:return 7.48
 if -838<x<-800 and -235<y<-184:return -3.35
 if -570<x<-544 and 311<y<341:return 2.85
 if -164<x<-101 and -570<y<-495:return 1.05
 if -73<x<304 and -587<y<-507:return float(gymlevel(x,y)-30)
 return grad(x,y)*np.clip((115-z0)/55,0.,1.)
def route(n,i):
 group,ty,mesh,parent,ani,ct,mod,instance,hr,hv,loc,bb,nv,users,ma,keys=i
 g=(group or ['_'])[0];x,y=coordinate(n,i);z=loc[2]
 a,b,c,e,f1,h=bb
 d=max(e-a,f1-b)
 def lift(v,tag):return ['Z',float(v),tag]
 def change(op,tag):return [op,0.,tag]
 def O(i,tag):return lift(host(i),tag)
 def near(tag='落地'):return lift(grad(x,y),tag)
 if n in mapping:return ['mesh',0.,mapping[n]]
 if n==terrain:return change('terrain','校区地形')
 if n==far:return change('far','外部地形')
 if n not in sp:return change('skip','库对象')
 if parent:return change('skip','随父级')
 if ty=='LIGHT' and ('日光'in n or '太阳'in n or z>90 or '填光'in n or '天光'in n):return change('skip','环境光')
 if ty in ('SPEAKER','CAMERA') or ('!00'in g and d<.1):return lift(camera(x,y,z),'相机')
 if max(abs(a),abs(b),abs(e),abs(f1))<40 or d>4700 or abs(z)>780:return change('skip','局部原型与环境')
 # Explicit host, before any rules based on bounding box size.
 if g=='地形与水系' or '散石与水生草带'in n:
  for lake,t in waterdict.items():
   if lake in n:return lift(t,'水岸·'+lake)
  return lift(at('wet',x,y),'水岸')
 if g=='五山 · 快速路交通 25':return lift(0.,'高速行车')
 if n.startswith(('湖上风 · hongze','洪泽湖 · 水下','惠泽亭西岸','岸缘 · hongze'))or g.startswith(('HZ55','洪泽湖')):return lift(-3.35,'洪泽湖')
 if n.startswith(('湖上风 · ningyin','宁荫湖 · 水下','宁荫湖北侧','宁荫湖南侧','岸缘 · north','岸缘 · south'))or g.startswith(('夏 · 莲塘','静思','05　静思','11　水生','亭岸')):return lift(2.85,'宁荫湖')
 if g.startswith('05　宁荫'):return change('arch','宁荫桥接岸')
 if g.startswith(('西岸','17　平面复核')):return change('bankW','西岸坡脚') if d>3 else lift(2.85+1.70*float(np.clip((-x-587.5)/4.5,0,1)),'西岸栽植')
 if g.startswith('西坡'):
  if '顺坡面层'in n or '伸缩缝和浅路牙'in n:return change('westlane','艺术学院路面')
  if '入土砼边'in n:return change('ground','西坡面层')
  if d>9:return change('westcover','西坡面层')
  return near('西坡缓冲')
 if g.startswith(('09　水岸','湿土 · 岸','07　沿湖','落羽杉 ·','10　两湖','时令 · 冬')):
  if at('lake',x,y)<7 or g.startswith(('09　','10　')):return lift(at('wet',x,y),'沿水')
  return near('杉林')
 if n in ('bed','mud')and g=='四景 · 自建近景':return change('wet','并合水床')
 if '运动场地'in g:return lift(at('pitch',x,y),'运动场地')
 if '农林试验地'in g:return change('ground','试验田')
 if n.startswith(('鄱阳路 ·','南广场 · 倒角','前庭 · 弧形','广场 · 横向分色','路边风积 · 卷叶'))and x<-350:return change('court','前庭缓坡')
 if g.startswith(('02　行政','行政楼','18　行政','花序标本','稻香花落'))or n.startswith('行政楼｜'):
  if b< -226 and d>4:return change('court','稻香坡地')
  return lift(fore(x,y),'行政楼')
 if g.startswith('03　牌坊')or g.startswith(('15　牌坊','茶山 ·','异木棉落花')) or n.startswith('路边风积 · 卷叶'):
  if n.startswith(('热熔标线','井盖 · 铸铁')):return change('gatelines','茶山环岛标线')
  if '路面'in n or '石板'in n or '铺地'in n or '路缘'in n:return change('gatefloor','茶山铺地')
  return lift(1.05,'牌坊')
 if g.startswith('西南门')or n.startswith('西南门'):return lift(.13,'西南门')
 if g.startswith(('01 西 · 游泳馆','02 中 · 竞赛馆','03 东 · 训练馆','竞赛馆 ·','三馆 · C1')):return lift(8.32 if '训练馆'in g else 6.23,'三馆主体')
 if g.startswith(('04 步行','三馆 · 28','三馆近景'))or n.startswith(('三馆 ·','28 · 0')):
  if d>4 and ty=='MESH':return change('gym','三馆连廊')
  return lift(6.23 if x<214 else gymlevel(x,y)-30,'三馆活动')
 if g.startswith('05 树伞广场') or n.startswith('树伞'):
  return lift(6.23,'树伞广场')
 if g.startswith(('西校','东实','教四','423','四 ·','排演 · 听课','东圆台','实梯行','实梯景','随片校时','上楼'))or n.startswith(('泰山钟楼','教四 ∙','教四 ·','泰山时计')):
  if '东坪'in g:return O(205381523,'东坪 · 整组')
  return O(205381523,'教四东实')
 if g.startswith(('芷园','排演 · 午间')):return O(205495147,'芷园')
 if g.startswith(('泰9','泰九'))or n.startswith(('泰九 ·','泰山公寓')):return O(205502451,'泰九')
 if g.startswith('数信'):return O(8503651,'数信')
 if g.startswith('经管'):return O(205486720,'经管')
 if g.startswith(('R41 · 第三','J56 · 第三'))or n.startswith(('教三41','教三56')):return O(205503549,'教三')
 if g.startswith('R41 · 竹铭'):
  if ('成熟阔叶'in n or d<4 or '樟树'in n):return near('竹铭树木')
  return change('ground','竹铭坡面')
 if g.startswith(('R56 · 教五','教五56'))or n.startswith('教五56'):return O(957193796,'教五')
 if g.startswith('R41 · 绿榕'):
  if n.startswith(('沿街树荫','沿街树')):return near('绿榕外')
  return O(317102400,'绿榕园')
 if g.startswith(('三角市','B56'))or n.startswith(('三角市 /','三角市 ·')):
  if re.search('绿榕园|饭堂|二层刷卡',g):return O(317102400,'绿榕园')
  if '路缘'in g:return change('ground','三角市接路')
  return O(205503559,'三角市')
 if '614119183'in n:return O(614119183,'图书馆后座')
 if g.startswith(('图书馆','馆 ·'))or n.startswith(('总馆 ·','图书馆 ·')):return lift(pad['614119184'][-1],'总馆')
 if g.startswith('红满堂'):return O(205489317,'红满堂')
 if g.startswith('石坊钟亭'):return lift(4.1,'石坊钟亭')
 if g.startswith('狮头喷水池'):return lift(6.15,'喷泉')
 if g.startswith('五号楼')or n.startswith(('校史馆西','门前石板 · 接通五号')):return lift(8.5,'校史馆')
 if g.startswith('十号楼'):return lift(16.55,'天文台')
 if g.startswith('十六号楼'):return lift(7.48,'农业博物馆')
 if g.startswith('二号楼'):return O(614119153,'农林化学馆')
 if g.startswith('三号楼'):return lift(5.45,'农学馆')
 if g.startswith('四号楼'):return O(371361763,'理学院旧址')
 if n.startswith('农学与化学馆之间'):return lift(5.45,'庭院')
 if g.startswith('棕榈庭'):
  for c1,u,v in [('A座',598,-680),('B座',634,-692),('C座',676,-703),('D座',722,-715)]:
   if c1 in g:return lift(grad(u,v),'棕榈庭主楼')
  if d>26 and ty=='MESH':return change('ground','棕榈庭铺装')
  return near('棕榈庭栽植')
 if g=='竹园与稻香园' or n.startswith(('稻香园 ·','竹园 ·')):
  return lift(grad(1226,663)if x>0 else grad(-258,-256),'餐厅')
 if g.startswith('借还 ·'):return near('共享车辆')
 if g.startswith('五山老宿舍'):
  for direction,hostid in [('东北',516062693),('东南',516063460),('西北',516062691),('西南',516063459)]:
   if direction in n:return O(hostid,'老宿舍北台 · 图4-9')
  pref=n.split('｜')[0]
  shared=next((coordinate(k,j)for k,j in inv.items()if k.startswith(pref+'｜')and '砌体'in k), (x,y))
  return lift(grad(*shared),'宿舍成组')
 if g.startswith(('排演','多算一步','箱','绕行','脚步','试走','进厅','背包','随行','出门 ∙','上午 ∙','傍晚 ∙')):return lift(camera(x,y,z),'排演')
 oid=n.split('｜')[-1].strip().split('.')[0]
 if oid in codes:oid=codes[oid]
 if oid in pad:return O(oid,'建筑基座')
 if ty=='MESH' and ('NODES'in mod or sp[n][2]==0) and d>4:
  return change('plant','实例落地')
 if ty=='MESH' and d>=31 and (h-c<7.5 or d>108)and users==1:return change('ground','大面随坡')
 if ty=='MESH' and (d>9 and h-c<1.3) and users==1:return change('ground','铺地随坡')
 if ty=='LIGHT'and (abs(z)>65 or z< -25):return change('skip','环境光')
 if ('湖中'in n or '水中'in n or '湖面'in n)and at('lake',x,y)<1.:return lift(at('wet',x,y),'湖面')
 if g.startswith(('13　行人','课间 · 公共','休憩','单车','排水与局','街道','校巴')):return lift(camera(x,y,z),'日常')
 if ty=='EMPTY' or ty=='FONT':return lift(camera(x,y,z),'实例')
 return near()
def prepare():
 moves={};counts=collections.Counter();audit=[]
 for n,i in inv.items():
  op=route(n,i);moves[n]=op
  counts[op[0]]+=1
  if op[0]!='skip':audit.append([n,(i[0]or [''])[0],op[0],op[2],*np.round(coordinate(n,i),3),round(op[1],4)])
 (folder/'moves.json').write_text(json.dumps(moves,ensure_ascii=False,separators=(',',':')))
 with open(folder/'attachment.csv','w',encoding='utf-8-sig') as fp:
  w=csv.writer(fp);w.writerow(['对象','集合','动作','依据','参考X','参考Y','整体高差m']);w.writerows(audit)
 print(counts);print('moved',len(audit),flush=True)
 # Edit the Z curve without touching XY, frame timing, focal length or modifier stacks.
 curves={}
 for n,(ac,seq)in act.items():
  op,dh,tag=moves[n];r=inv[n];g=(r[0]or['_'])[0]
  if tag not in ('高速行车','相机','排演','日常') or op!='Z':continue
  ky={k:np.asarray(v)for k,v in seq}
  if 2 not in ky or len(ky[2])<2:continue
  ts,z=ky[2].T
  x,y=[np.interp(ts,ky[k][:,0],ky[k][:,1])if k in ky else np.full(len(ts),r[10][k]) for k in [0,1]]
  if tag=='高速行车':
   # Wheel contact was keyed on the old freeway centre profile.
   oldh=sample(old,x,y)+.157+7.5*np.clip(1-np.abs(y-250)/317,0,1)
   residual=np.clip(z-oldh,-.12,.32)
   dz=fast(y)+np.median(residual)-z
  else:dz=np.array([camera(u,v,w)for u,v,w in zip(x,y,z)])
  if not np.isfinite(dz).all():continue
  curves[n]=[ts.tolist(),dz.tolist()]
 (folder/'tracks.json').write_text(json.dumps(curves,ensure_ascii=False))
 print('curves',len(curves))
if __name__=='__main__':prepare()
