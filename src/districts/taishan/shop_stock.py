# SPDX-License-Identifier: GPL-3.0-only
"""校方图 280、285 的陈列视线。借用 S62.3 的单件和层架，门店平面重新布置。"""
from math import pi, sin, cos


def cashier(h):
    a=h.api
    label='30 · 收银通道'
    till=h.put(label,'双高度收银台',None,(-3.886,9.059,0),pi/2)
    for title,model,p,yaw in (
        ('工作台、传送带及台下柜',a.countertop,(0,0,0),0),
        ('顾客屏和操作屏',a.posmachine,(-.233,.603,.918),0),
        ('读卡终端',a.keypad,(-.334,.183,.918),0),
        ('热敏机和小票',a.receipt,(.331,.716,.918),pi),
        ('手持扫码器和线缆',a.reader,(.678,.703,.918),pi/2),
        ('提袋架',a.bagholder,(-.914,.565,.784),0)):
        h.put(label,title,model(),p,yaw,parent=till)
    for sku,x,y,yaw in [('fresh1',.579,.382,.132),('milk1',.828,.253,-.149),('water1',.974,.402,.041)]:
        h.put(label,'待结算 · '+a.SKU[sku].name,a.make(sku),(x,y,.946),yaw,parent=till)
        h.goods+=1
    h.zone('收银台',-4.78,-3.76,7.738,10.39,1.487)
    # 图 285 里收银口外侧可见浅色木圆片，保留原收银件的背板、抽屉和台面。
    g=h.G()
    for x,w,z in [(-.946,.703,.776),(.369,1.846,.918)]:
        g.box((x,-.036,z/2),(w,.034,z-.124),'13奶白')
        nx=round(w/.221)
        for i in range(nx):
            xx=x+(i-(nx-1)*.5)*w/nx
            for j in range(3):
                g.spin((xx,-.054,z/2+(j-1)*.195),[(.094,0),(.094,.005),(.091,.008)],
                       '13木口' if (i+j)%2 else '13浅木',32,h.sg.FACE)
        g.box((x,-.058,z-.063),(w+.01,.042,.018),'13钛银')
    h.put(label,'柜面木纹圆饰和不锈钢收边',g,parent=till)
    for side in (1,-1):
        g=h.G()
        g.round((0,0,.187),(.300,.307,.339),.035,'13钛黑',6,ch=.006)
        g.round((0,0,.376),(.316,.319,.033),.023,'13钛银',4,ch=.003)
        for u in (-1,1):
            g.box((u*.145,0,.431),(.019,.306,.115),'13钛银')
        g.round((0,0,.499),(.314,.319,.016),.016,'13钛银',4,ch=.004)
        h.panel(g,(0,-.163,.263),.242,.136,.018,'13漆黑')
        h.text(g,'回收',(0,-.173,.267),.064,'13小字')
        h.put(label,'收银旁回收筐',g,(-4.211,9.038+side*1.597,0),pi/2)


def freezer(h,x,y,name,orders,index):
    a=h.api
    k='open' if not index else 'cold'
    grp='23 · 立式鲜食柜' if not index else '24 · 双门冷柜'
    base=h.put(grp,name+' · 独立柜',None,(x,y,0))
    h.put(grp,name+' · 柜体和制冷组件',a.coldcase(name,not index,5 if index>1 else 4),parent=base)
    for side in (-1,1):
        a.bay(h.site,grp,base,name+('左' if side<0 else '右'),(.465*side,.158,0),0,k,orders[side>0],index+side)
        if index:
            a.hingenode(h.site,grp,base,side,name)
    h.zone(name,x-.928,x+.928,y-(.055 if index else .005),y+.825,2.204)


def island(h,x,y,picks,tag):
    """用真实端架、双面货位和共用网格，避免整家超市的吊牌和摆位混入。"""
    a=h.api
    n=len(picks)-2
    grp='25 · '+tag
    parent=h.put(grp,tag+' · 岛架定位',None,(x,y,0))
    g=h.G()
    for z in (.092,1.464):
        g.box((0,n*.465,z),(.059,n*.93-.001,.034),'steel')
    g.box((0,n*.465,1.509),(.14,n*.93,.03),'13木口')
    for offset in (0.,n*.93):
        g.box((0,offset+(.021 if not offset else -.021),.765),(.843,.039,1.486),'frame')
    h.put(grp,tag+' · 中脊与矮挡板',g,parent=parent)
    for side in (-1,1):
        for j in range(n):
            a.bay(h.site,grp,parent,tag+('内' if side<0 else '外')+str(j+1),
                  (side*.456,(j+.5)*.93,0),side*pi/2,'island',picks[j+1][side>0],j+4+side)
    for index in (0,1):
        pos=0,n*.93+.39 if index else -.39,0
        yaw=pi if index else 0
        a.bay(h.site,grp,parent,tag+('尾架' if index else '端架'),pos,yaw,'end',picks[-1 if index else 0],index+2)
        g=h.G()
        for s in (-1,1):
            g.box((s*.455,.182,.077),(.017,.334,.110),'frame')
            g.round((s*.447,.009,.073),(.045,.062,.093),.015,'rubber',3,ch=.003)
            g.box((s*.450,.367,.789),(.019,.036,1.414),'ivory')
        g.box((0,.419,1.498),(.892,.046,.044),'wood')
        h.put(grp,tag+' · 护脚、价签槽和顶盖',g,pos,yaw,parent=parent)
    h.zone(tag,x-.47,x+.47,y-.404,y+n*.93+.404,1.524)


def loose(h,group,obj,sku,position,yaw=0,variant=0,front=True):
    key=('ts13-display',sku,variant,bool(front))
    piece=None if key in h.site.cache else h.api.make(sku,front,variant)
    h.put(group,h.api.SKU[sku].name,piece,position,yaw,key=key,parent=obj)
    h.goods+=1


def clip(h,parent,k,x,y,z):
    item=h.api.SKU[k]
    grp='32 · 台面价签'
    key=('ts13-ticket',k)
    g=None
    if key not in h.site.cache:
        g=h.G()
        g.round((0,0,.008),(.075,.061,.016),.006,'13亚克力',4,ch=.002)
        g.rod((0,0,.012),(0,0,.114),.0046,'13钛银',10)
        h.panel(g,(0,.001,.132),.134,.088,.004,'13亚克力',.006)
        g.pane(0,-.0014,.132,.128,.082,'yellowtag')
        g.pane(0,-.0017,.157,.127,.024,'ivory')
        g.ink(item.name,(0,-.0021,.156),.092,.015,'black')
        g.ink('¥ %.2f'%item.price,(0,-.0022,.121),.103,.032,'wine')
        for q in (-1,1):
            g.box((q*.055,.0002,.106),(.004,.006,.037),'13亚克力')
    h.put(grp,item.name+' · 台卡',g,(x,y,z),key=key,parent=parent)


def end_table(h):
    # 实拍可见近门端两座不同高度的黑钢货台。前台做低矮堆头，第二座陈列盒装饼干与饮料。
    for v,(x0,y0,w,d) in enumerate(((-.597,7.503,1.407,1.476),(-.561,10.756,1.464,1.953))):
        top=(.632,1.031)[v]
        grp='31 · 入口堆头' if not v else '33 · 咖啡饼干中岛'
        obj=h.put(grp,'黑框货台 '+str(v+1),None,(x0,y0,0))
        g=h.G()
        for i in (-1,1):
            for j in (-1,1):
                x,y=i*(w/2-.038),j*(d/2-.041)
                g.round((x,y,.021),(.068,.066,.041),.008,'13黑胶',4,ch=.004)
                g.box((x,y,(top+.022)/2),(.038,.038,top-.041),'13漆黑')
        rows=(.105,.375) if not v else (.104,.387,.688)
        for height in (*rows,top):
            g.round((0,0,height-.019),(w,d,.038),.012,'13钛黑',4,ch=.002)
            for j in (-1,1):
                g.box((0,j*(d/2+.001),height-.022),(w-.021,.006,.017),'13喷砂')
        h.put(grp,'黑漆钢架、封口和胶脚',g,parent=obj,bevel=.0012)
        h.zone(grp,x0-w*.5,x0+w*.5,y0-d*.5,y0+d*.5,top+.643)
        for j,height in enumerate(rows):
            picks=(('biscuit3','biscuit5','biscuit2','biscuit4'),
                   ('chip1','chip2','chip3','chip5'),('nut2','nut3','nut4','nut1'))[j]
            for k,sku in enumerate(picks):
                for sign in (-1,1):
                    a=h.api
                    stock=h.put(grp,'板边 '+str(j+1),None,((k-1.5)*.306,sign*(d*.5-.019),height),
                                pi if sign>0 else 0,parent=obj)
                    a.load_stock(h.site,grp,stock,sku,.346,(v+k+j)%2,0,0,.229,'端面'+str(j+1))
            for sign in (-1,1):
                count=2 if not v else 4
                for k in range(count):
                    stock=h.put(grp,'侧边 '+str(j+1),None,(sign*(w*.5-.025),(k-(count-1)/2)*.283,height),
                                sign*pi/2,parent=obj)
                    h.api.load_stock(h.site,grp,stock,picks[(k+sign+v+j)%4],.346,0,0,0,.229,'侧面'+str(j+1))
        if not v:
            # 透明袋包、纸盒低垛、罐装饮料。整包平放时，印刷面朝上。
            for k,(category,qty) in enumerate((('bread1',2),('bread3',2),('biscuit3',4),('biscuit5',5))):
                x=(k-1.5)*.313
                for i in (-1,1):
                    for j in range(3):
                        for t in range(qty-(1 if j==0 else 0)-(k>2 and i==-1 and j<2)):
                            yaw=.039*sin(k*4+j*17+t*3)
                            if category.startswith('bread'):
                                # 靠前两列直立，内列略高，包装封口与价签之间留缝。
                                if t: continue
                                loose(h,grp,obj,category,(x+i*.069,-.535+j*.099+.003*cos(2.32*i+j),top),yaw,0,True)
                            else:
                                orient=h.sg.RZ(yaw)@h.sg.RX(-pi/2)
                                loose(h,grp,obj,category,(x+i*.067+.002*cos(t),-.639+j*.179,top+.026+t*.052),orient)
                clip(h,obj,category,x,-.696 if category.startswith('bread') else -.710,top)
            # 小盒陈列台，逐级抬升。前后层分开以免与横放纸盒冲突。
            g=h.G()
            for j in range(2):
                sy=.078+j*.317
                rise=.159+j*.164
                g.round((0,sy,rise*.5),(1.24,.309,rise),.011,'13木口',4,ch=.002)
                g.round((0,sy,rise-.004),(1.247,.312,.011),.007,'13浅木',4,ch=.001)
            h.put(grp,'木面双级台',g,(0,0,top),parent=obj)
            for tier in range(2):
                sy=.078+tier*.317
                rise=.1605+.164*tier
                for i in range(16):
                    for j in range(3):
                        if j==0 and (i+tier*2) in (0,3,6,12,17): continue
                        if j==1 and (i==3 or (i==13 and tier)): continue
                        sku=(('brick5','brick2','brick1','brick3'),('coffee1','coffee3','coffee2','coffee4'))[tier][i//4]
                        loose(h,grp,obj,sku,((i-7.5)*.074,sy-.075+j*.074+.006*sin(i+tier*4),top+rise),.19*sin(i*21+j*3))
                for j,key in enumerate((('brick5','brick3'),('coffee1','coffee4'))[tier]):
                    clip(h,obj,key,(-.32,.32)[j],sy-.123,top+rise)
            for j in range(9):
                for i in range(2):
                    loose(h,grp,obj,'biscuit3' if j%3 else 'biscuit2',((j-4)*.129,.598+i*.068,top))
        else:
            for j in range(7):
                for i in range(10):
                    sku=('biscuit2','biscuit5','biscuit3','biscuit1')[i//3]
                    if j>=4:
                        sku=('biscuit3','biscuit2','biscuit5')[(i+j//3)%3]
                    n=(3,3,3,2,3,2,2,2,2,1)[i]
                    if j==0 and i in (0,3,6): n-=1
                    if j>=4: n=1+(i+j)%2
                    for tier in range(n):
                        loose(h,grp,obj,sku,((i-4.5)*.121+.0011*sin(i+j+tier),-.824+j*.068+.003*sin(i-j+tier),top+tier*.165),.038*sin(i+j*4+tier))
            for i,sku in enumerate(('biscuit2','biscuit5','biscuit3')):
                clip(h,obj,sku,(i-1)*.402,-.926,top)
            for j in range(11):
                for i in range(15):
                    if (i*5+j*13)%37==0 or (i in (0,3,7,11) and j<2): continue
                    loose(h,grp,obj,('water5','tea1','tea4','tea6','juice1')[i//3],
                          ((i-7)*.089,-.238+j*.095,top),.29*sin(i*4+j*17),0,j<=2 or i in (0,14))


def baskets(h):
    grp='35 · 提篮'
    # 280 里入口偏右的蓝色叠篮与红色单筐。
    for x,y,qty,kind in ((2.27,4.584,6,'blue'),(.032,5.921,3,'basket')):
        obj=h.put(grp,'篮座',None,(x,y,-.021 if y<5.1 else 0))
        g=h.G()
        g.round((0,0,.046),(.458,.373,.052),.016,'13喷砂',5,ch=.004)
        for i in (-1,1):
            for j in (-1,1):
                g.rod((i*.191,j*.143,0),(i*.191,j*.143,.031),.018,'rubber',10)
        h.put(grp,'提篮托盘',g,parent=obj)
        for j in range(qty):
            key=('hand',kind)
            h.put(grp,'手提篮',None if key in h.site.cache else h.api.handbasket(kind),
                  (0,0,.072+j*.069),key=key,parent=obj)
        h.zone('提篮',x-.235,x+.235,y-.197,y+.197,.75)


def build(h):
    end_table(h)
    cashier(h)
    baskets(h)
    cold = [('早餐鲜食',(['fresh']*7,['bread']*3+['fresh']*4)),
            ('鲜奶酸奶',(['milk']*6,['yogurt']*6)),
            ('果汁茶饮',(['tea']*3+['juice']*3,['coffee']*2+['can']*2+['tea']*2)),
            ('饮用水',(['water']*6,['water']*6))]
    for i,x in enumerate((-.735,1.157,3.049,4.941)):
        freezer(h,x,15.386,*cold[i],i)
    # 两列临右手过道。主镜头可见冷柜、封边、软袋和左边的取餐台。
    island(h,2.109,7.86,[
        ['juice','tea','tea','can','milk'],
        (['water','juice','tea','tea','can'],['bread','bread','biscuit','biscuit','biscuit']),
        (['tea','juice','juice','coffee','coffee'],['biscuit','biscuit','candy','candy','candy']),
        (['brick','brick','bread','bread','bread'],['noodle','noodle','noodle','brick','brick']),
        (['chip','chip','nut','dried','nut'],['spice','chip','chip','nut','nut']),
        ['chip','nut','dried','candy','chip']],'饮品与面点')
    island(h,5.087,8.868,[
        ['chip','chip','chip','chip','chip'],
        (['nut','nut','candy','dried','nut'],['biscuit','biscuit','candy','biscuit','biscuit']),
        (['candy','dried','dried','spice','spice'],['chip','chip','chip','nut','nut']),
        (['nut','nut','chip','chip','dried'],['dried','candy','candy','biscuit','nut']),
        (['biscuit','biscuit','candy','chip','chip'],['spice','nut','nut','dried','candy']),
        ['chip','chip','biscuit','biscuit','candy']],'饼干与休闲零食')
    a=h.api
    for i,x in enumerate((-5.664,-4.729,-3.794,-2.859)):
        a.bay(h.site,'27 · 后排陈列',h.site.anchor,'后排货架 '+str(i+1),(x,15.736,0),0,'wall',
              ['brick','tea','tea','bread','biscuit','dried','dried'],i)
        h.zone('后排陈列',x-.465,x+.465,15.684,16.214,2.11)
