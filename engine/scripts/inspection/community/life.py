# SPDX-License-Identifier: MIT
"""Life Sciences, Qilin South. Scale is inferred from the host, not a measured survey.
street-facing view is photograph 1, inside view photograph 2 in the college's March 2023 notice.
The third-from-right reference is ordinal. The origin below is an adjustable registration.
"""
from locations_local import *
from street import apron, header
from graphics import lettering
from cabinet import awards,volumes,trophy,event_chair

# Front elevation, looking south. Local x grows towards the viewer's right, i.e. campus west.
BAY=3.03515
ORIGIN=(879.84448+5*BAY,-6.765,-226.435)
DOOR=-1.477
GOLD='efb921'
BLUE='1a306f'
TRIM='766e59'
STONE='c9c4b8'
SLAT='865a3d'
MID='35643f'
RED='c63532'
DEPTH=8.92

def crest(q):
    header(q,BAY,0)
    s=q.part('生命科学学院 · 立体字与圆牌','sign')
    s.pipe([-2.6,-.554,3.603],[-2.6,-.476,3.603],.313,'b8b7ab',n=48)
    s.disc(-2.60,-.561,3.603,.302,'生命科学学院','f3f2ed','346751')
    lettering(s,-1.382,-.562,3.686,1.593,.286,'生命科学学院',BLUE,.067,'112557',track=53)
    lettering(s,-1.364,-.548,3.342,1.748,.158,'College of Life Sciences','182954',.049,'101e47',track=12)

def flourish(s,lo,hi):
    # Continue the actual window film across the two leaves in the closed-door coordinate system.
    # Transparent above the botanical ribbons, no opaque billboard in the opening.
    pts=[(-2.54,.037,.32,.631,.677),(-2,.312,.431,.58,.812),(-1.72,.27,.32,.56,.708),
         (-1.26,.105,.125,.345,.489),(-1.056,.109,.159,.441,.561),(-.75,.412,.504,.637,.756),
         (-.385,.632,.601,.691,.87),(.49,.366,.634,.669,.792),(.92,.285,.493,.52,.66),
         (1.39,.313,.554,.577,.579),(1.78,.203,.603,.679,.703),(2.137,.141,.583,.741,.826),
         (2.54,.104,.521,.789,.967)]
    from scipy.interpolate import PchipInterpolator
    f=PchipInterpolator(np.array(pts)[:,0],np.array(pts)[:,1:])
    xy=np.linspace(lo+.003,hi-.003,max(6,round((hi-lo)*36)))
    z=np.sort(f(xy),axis=1)
    for j,cl in enumerate(('9dcfba','e47881','a4cfa5')):
        a=xy-lo
        p=np.column_stack([a,np.full(len(a),-.018),z[:,j]])
        r=np.column_stack([a,np.full(len(a),-.018),z[:,j+1]])
        s.put(np.stack([p[:-1],p[1:],r[1:],r[:-1]],axis=1)[:,QUAD].reshape(-1,3,3),cl)
    # Small linework only in the vinyl, no physical equipment suggested by the graphics.
    for x in (-2.368,-.675,1.046,1.668):
        if lo<x-.116 and x+.116<hi:
            a=s.at(x-lo,-.024,.78,0)
            for X in (-1,1):
                a.bar([X*.028,0,.113],[X*.028,0,.017],.012,.008,'f5f4df','paint')
                a.bar([X*.028,0,.017],[X*.104,0,-.113],.012,.008,'f5f4df','paint')
            a.box(0,0,.121,.09,.009,.014,'ecebdd')
            a.box(0,0,-.113,.216,.009,.013,'ecebdd')
            a.box(0,0,-.048,.122,.009,.012,'ecebdd')

def portal(q):
    a=q.part('明黄色门套 · 白色收边','entry')
    for k in (-1,1):
        a.wall(k*2.789,-.04,1.472,.49,1.041,2.954,GOLD)
        a.box(k*2.721,-.57,1.372,.057,.034,2.746,IVORY)
        a.box(k*3.012,-.563,1.501,.035,.045,3.011,'dedcd1','metal')
        a.box(k*2.532,-.139,1.268,.036,.268,2.55,TRIM,'metal')
        for z in (.915,1.85):
            a.box(k*2.874,-.565,z,.235,.006,.009,'c89c2d')
    a.wall(0,-.039,2.766,6.03,1.051,.451,GOLD)
    a.box(0,-.575,2.719,5.477,.036,.05,IVORY)
    a.box(0,-.217,2.546,5.147,.403,.061,'a47a29')
    a.box(0,-.007,2.518,5.062,.128,.044,TRIM,'metal')
    # Real central placard column, not an open, centred door.
    a=q.part('正中信息柱 · 六块分层铭牌','sign')
    a.wall(.057,.006,1.268,.907,.237,2.536,TRIM,'metal')
    for i,(bg,title,sub)in enumerate([
        ('285a34','学生思政工作实务化基地','创想堂'),('cf3924','党建活动区','生命科学学院'),
        ('344f32','创新创业展示基地','生命科学学院'),('d33226','思政育人展示区','创想堂'),
        ('2c6633','辅导员工作区','生命科学学院'),('bf2325','生命科学学院','创想堂')]):
        z=2.299-i*.416
        a.box(.057,-.119,z,.813,.029,.399,bg)
        a.plaque(.057,-.137,z,.791,.388,title,bg,'f7e4ae',sub,'ill/pedestal')
    s=q.part('玻璃橱窗 · 波纹贴膜','window')
    def leaf(lo,hi,hinge=None):
        w=hi-lo
        u=s.at(lo,0) if hinge is None else q.at(lo if hinge==0 else hi,0,0,pi/2 if hinge==0 else -pi/2,
            name='开启的玻璃门扇 · 地弹簧与双面拉手',role='entry').at(0 if hinge==0 else -w,0)
        u.wall(.5*w,0,1.267,w-.005,.028,2.473,'9baead','pane')
        u.box(.5*w,0,.044,w,.052,.052,TRIM,'metal')
        flourish(u,lo,hi)
        if hinge is None:return
        h=.108 if hinge==1 else w-.108
        for t in (-1,1):
            u.pipe([h,t*.08,.884],[h,t*.08,1.675],.014,'c5c6b7',n=10)
            for z in (.951,1.601):u.pipe([h,0,z],[h,t*.081,z],.013,'959b96',n=8)
        for z in (.065,2.445):
            u.box(.089 if hinge==0 else w-.089,-.008,z,.164,.068,.095,'817e71','metal')
    left,right=DOOR-.643,DOOR+.643
    leaf(-2.507,left)
    leaf(left,DOOR,0);leaf(DOOR,right,1)
    leaf(right,-.40)
    leaf(.521,1.522);leaf(1.536,2.515)
    s.box(1.529,0,1.276,.048,.105,2.513,TRIM,'metal')
    for i in [-2.515,-.405,.512]:
        s.box(i,0,1.272,.056,.127,2.527,TRIM,'metal')
    s.box(DOOR,.0,.008,1.287,.117,.016,'bab4a5','metal')
    crest(q)

def shell(q):
    s=q.part('原架空层 · 展室围护','wall')
    s.box(0,DEPTH-.103,1.588,6.06,.205,3.206,'e2e1d8',hit='shell',grid={2:.224})
    for i in (-1,1):
        s.box(i*2.911,(DEPTH+.449)*.5,2.047,.262,DEPTH-.423,5.11,'eeeee5',hit='shell',grid={3 if i<0 else 5:.245})
        s.box(i*2.769,DEPTH/2,.053,.032,DEPTH-.433,.106,'89877e','stone')
    s.wall(0,4.15,3.885,6.054,9.001,1.551,'d6dcd6')
    s.box(0,4.353,3.096,5.664,9.041,.057,'e8ece7',grid={1:.351})
    f=q.part('地砖 · 通道','floor')
    f.slab(0,(DEPTH+.039)/2,0,2*BAY,DEPTH-.039,1.301,'dadad0',pitch=.134)
    tile_lines(f,0,4.446,0,5.541,8.792,.603,'b2b5ad')
    s=q.part('灯槽与白色结构梁','lighting')
    s.box(.01,4.406,2.952,.169,8.803,.253,'e3e6df')
    for x in (-1.284,1.284):
        for y in (1.524,3.783,6.615,8.017):
            s.box(x,y,3.022,.181,1.231,.056,'aaa9a3','metal')
            for sign in (-1,1):
                s.pipe([x+.043*sign,y-.568,2.984],[x+.043*sign,y+.568,2.984],.023,'fffdf2','light',8)
    s=q.part('门头横梁 · 空调管线','appliance')
    s.box(0,.999,2.808,5.543,.242,.512,'ebece5')
    for i in (-1,1):
        d=s.at(1.614*i,1.244,2.807,pi,name=('左'if i<0 else '右')+'侧壁挂空调')
        d.box(0,0,0,1.034,.257,.287,'eeeee9')
        d.box(0,-.13,-.093,1.002,.01,.062,'737477')
        d.box(.4,-.136,.017,.018,.015,.009,'89b1b7')
        for k in range(3):d.box(0,-.148,-.113+k*.019,.978,.035,.009,'d9d9cf')
        d.pipe([-.504*i,.04,-.118],[-1.079*i,.055,-.128],.019,'b9b4ad')
        d.pipe([-1.079*i,.055,-.128],[-1.155*i,.085,-.191],.019,'b9b4ad')
        d.pipe([-1.155*i,.085,-.191],[-1.155*i,.085,-.723],.019,'b9b4ad')
    # Visible on the reverse side of the freestanding sign (2025-12, 2026-05).
    u=q.at(.053,.137,0,pi,name='每月一主题 · 作品夹板',role='sign')
    u.box(0,0,1.281,.913,.036,2.556,'eaeae4')
    u.box(0,-.039,1.239,.878,.061,1.831,'9e764b','wood')
    u.plaque(0,-.077,1.317,.805,1.46,'每月一主题','f0ede1','547149','','ill/botany')
    lettering(u,0,-.053,2.258,.752,.119,'每月一主题','237a45',.023,'436845')
    a=q.at(-2.768,.843,0,pi/2,name='门侧名牌 · 创想堂',role='sign')
    a.plaque(0,-.015,1.701,.31,1.135,'创想堂','e6e9e4','404a4e',kind='vertical')
    a.plaque(.264,-.015,1.663,.184,1.336,'生命科学学院','e6e9e4','237052',kind='vertical')

def panels(q):
    # Three left lightboxes, three right lightboxes. Their text is a thematic redrawing.
    panels=[
        ('党建引领','党建活动区','d92925'),('科研创新','创新创业展示基地','1988dd'),
        ('人才培养','思政育人展示区','79bc3d'),('生物育种','生命科学学院','2dafcf'),
        ('朋辈榜样','生命科学学院','2baaca'),('校友风采','生命科学学院','1dabd6')]
    left=q.at(-2.773,3.095,0,pi/2,room='左墙展区',name='浅木地柜',role='furniture')
    left.wall(0,-.156,.313,4.038,.336,.626,'d5b37c','wood')
    for k in range(6):
        left.box((k-2.5)*.652,-.329,.338,.641,.032,.565,'e3c689','wood')
        left.box((k-2.5)*.652,-.35,.59,.21,.011,.022,'a99168','metal')
    left.box(0,-.182,.643,4.043,.398,.04,'b99461','wood')
    right=q.at(2.765,3.607,0,-pi/2,room='右墙展区',name='木格栅与灯箱基座',role='wall')
    right.box(0,-.048,1.27,3.176,.081,2.53,'594337','wood')
    slats(right,0,-.121,1.27,3.172,2.528,.068,.036,.086,SLAT)
    for s,width,offset in [(left,1.269,0),(right,1.007,3)]:
        for k in range(3):
            index=offset+k
            u=s.at((1-k if offset else k-1)*width,-.171,1.622,name='竖式灯箱 '+str(k+1),role='sign')
            title,sub,fg=panels[index]
            w=width-.094
            u.box(0,0,0,w,.127,1.786,'a1a69b','metal')
            u.box(0,-.068,0,w-.022,.018,1.771,'fffef9','light')
            u.plaque(0,-.079,0,w-.041,1.75,title,'fffefa',fg,sub,'ill/box/'+str(index))
        headline='胸怀国之大者  担当强农兴农使命'if offset else '学生思政工作实务化基地'
        u=s.part('墙面绿色字 · '+headline,'sign')
        lettering(u,0,-.103,2.763,width*2.44,.16,headline,'236346',.024,'295537',409)
    # Photo 2: the twelve small frames to the right of the entrance.
    a=q.at(2.763,1.169,0,-pi/2,name='植物图版 · 三行四列',role='sign')
    for j in range(3):
        for i in range(4):
            u=a.at(.354*(i-1.5),-.058,1.604-.472*(j-1),name='植物图版 '+str(j*4+i+1))
            u.box(0,0,0,.333,.039,.441,'48463b','wood')
            u.plaque(0,-.024,0,.297,.406,'','f1eee3','324638','','ill/leaf/'+str((j*4+i)%6))
    lettering(a,.017,-.074,2.441,.91,.132,'学生作品展','2b6942',.026,'315934',track=180)
    # Two lime-green lightboxes flanking the centre beam, confirmed in the 2025 and 2026 views.
    a=q.at(0,5.199,0,name='绿色横楣 · 灯箱',role='sign')
    a.wall(0,.134,2.642,5.55,.453,.83,'e3eee2')
    for i,(title,sub) in enumerate([('院训','厚生 格物 明德 尚新'),('一门三院士','水稻研究')]):
        s=a.at((i-.5)*2.872,-.124,2.618,name='横楣 · '+title)
        s.box(0,0,0,2.679,.087,.841,'bae2a3','light')
        s.plaque(0,-.052,0,2.651,.819,title,'f2f9e4','74c74b',sub,'ill/banner')
    a.box(0,-.088,2.631,.184,.298,.851,'d9ddda')
    a.box(0,.152,2.227,5.365,.489,.031,'745037','wood')
    for i in [-1,1]:
        a.wall(i*2.644,.039,1.152,.253,.251,2.311,'86664a','wood')
        slats(a,i*2.64,-.098,1.12,.254,2.222,.055,.032,.073,SLAT)
    for i in range(6):a.box(0,-.053+.074*i,2.219,5.16,.052,.043,SLAT,'wood')
    for x in (-1.28,1.28):
        a.box(x,.183,2.182,1.082,.05,.03,'f6f7f1','light')

def bottle(q):
    q.pole(0,0,.001,.023,.093,'e8e4d9','paint',n=9)
    q.pole(0,0,.031,.024,.042,'87a8a0','paint',n=9)
    q.pole(0,0,.094,.022,.016,'ebefe8','paint',n=9,top=.011)
    q.pole(0,0,.11,.013,.019,'3a514c','paint',n=9)

def pot(q):
    q.pole(0,0,.001,.047,.106,'f4f2e5','paint',n=12,top=.066)
    q.pole(0,0,.104,.067,.013,'ede7d8','paint',n=12)
    q.pole(0,0,.117,.062,.003,'4a3628','soil',n=10)
    for i in range(12):
        a=q.at(0,0,.12,i*2.401)
        h=.105+.028*(i%5)
        col=['266e43','419652','679944','4b8058'][i%4]
        a.bar([0,0,0],[0,.038,h*.58],.004,.005,'517a3e','paint')
        for j in [-1,1]:
            a.quad([[0,.036,.57*h],[j*.028,.069,h*.877],[0,.116,h*.95],[0,.07,h]],col)

def furniture(q):
    for k in (-1,1):
        s=q.at(k*1.272,3.031,room='左侧展桌' if k<0 else '右侧展桌',name='浅木长桌 · 黑钢方管脚',role='furniture')
        s.wall(0,0,.741,.736,3.246,.044,'dcb880','wood')
        s.box(0,0,.702,.705,3.206,.035,'413831','metal')
        for y in (-1.523,0,1.523):
            s.box(0,y,.017,.667,.035,.032,'282928','metal')
            for x in (-.318,.318):s.box(x,y,.367,.035,.036,.706,'302f2f','metal')
        for x in (-.31,.31):s.box(x,0,.432,.023,3.077,.028,'322f2e','metal')
        # A single contact hull, avoiding 18 invisible leg obstacles.
        s.box(0,0,.348,.661,3.161,.695,None,hit='shell')
        if k<0:
            for i in range(5):
                u=s.at(-.071,-1.25+i*.607,.763,rot=pi*.348-.11*(i%3),name='有机玻璃台卡 '+str(i+1),role='detail')
                u.box(0,0,.008,.192,.116,.011,'d7d9d2')
                u.box(0,.029,.126,.188,.009,.236,'a9d6dc','pane')
                u.box(0,.018,.126,.166,.006,.214,'e4ead6')
                u.plaque(0,.013,.126,.157,.207,'','fbf8ed','1d5641','','ill/leaf/'+str(i))
                for j in range(3 if i%2 else 2):
                    linked(u.at(-.104+j*.096,-.141,name='展示瓶',role='detail'),'samples',bottle,21)
        else:
            for i in range(3):
                linked(s.at(.019,-1.24+i*1.104,.763,name='绿植白盆',role='plant'),'smallpot',pot,28)
            for i in range(9):
                color=['8d4733','da8f36','53a2b3','55738c','eaebe4','e9ae59','88b6b6','efdab2','427c8d'][i]
                h=.21+(i*3%5)*.026
                r=s.at(.038,-.942+i*.2+.243*(i//4),.763,-pi*.338,name='陈列册 '+str(i+1),role='detail')
                r.box(0,0,h/2,.134,.063,h,color)
                r.box(0,-.032,h*.722,.112,.007,.028,'eee7d6')
                r.box(.0,-.035,h*.281,.07,.004,.01,'d4e6d9')
    # Low console on the right just inside the glass.
    s=q.at(2.013,.681,0,pi,room='门边',name='三层木架与盆栽',role='furniture')
    s.box(0,0,.395,1.196,.325,.794,None,hit='shell')
    for h in [.081,.416,.8]:s.box(0,0,h,1.219,.352,.044,'72513c','wood')
    for x in (-.588,.588):
        for y in (-.146,.146):s.box(x,y,.412,.031,.033,.821,'322f2b','metal')
    linked(s.at(-.303,-.08,.823,name='门内奖杯',role='detail'),'award',trophy,27)
    for i in range(3):
        linked(s.at(.448*(i-1),.004,.823,name='绿植白盆',role='plant'),'smallpot',pot,26)
        for h in [.233,.559]:s.box(.385*(i-1),0,h,.33,.281,.24,['6e847a','627b77','484f4c'][i])

def rear(q):
    # Rear furniture is visible in the wide photo and in the November 2025 event photograph.
    # Hidden partitions of the counselling area are deliberately omitted.
    s=q.at(-1.819,5.842,0,name='后排资料架',role='furniture')
    s.box(0,.021,1.008,1.367,.376,2.016,None,hit='shell')
    for k in (-1,1):
        for z in (-1,1):s.box(k*.682,.171*z,1.01,.038,.041,2.016,'373934','metal')
    for i in range(6):
        h=.104+i*.372
        s.box(0,0,h,1.39,.384,.033,'957854','wood')
        if i==5:break
        for j in range(4 if i==3 else 9):
            x=-.539+j*.134
            tone=['dfceb4','c9ae72','446970','9d6a4b','76754c','f0e1c2'][(i*5+j*7)%6]
            ht=.206+((j*3+i)%4)*.029
            s.box(x,.014,h+.017+ht/2,.107,.205,ht,tone)
            s.box(x,-.09,h+.149,.099,.006,.052,IVORY)
    s=q.at(1.591,5.832,name='移动显示屏 · 双柱窄边支架',role='appliance')
    s.box(0,.044,1.349,1.543,.091,.91,'21272b')
    s.box(0,-.009,1.349,1.507,.025,.854,'172732')
    s.box(.685,-.026,.913,.018,.009,.008,'66b4d9','light')
    for x in (-.347,.347):
        s.box(x,.077,.535,.062,.078,.94,'303a41','metal')
        s.box(x,.057,.098,.076,.664,.063,'414347','metal')
        for k in (-1,1):
            y=.058+k*.287
            s.pipe([x-.024,y,.042],[x+.024,y,.042],.041,'414444',n=9)
    s.box(.0,.009,.896,1.517,.352,1.781,None,hit='shell')
    s=q.at(0,8.427,name='后排奖杯架',role='furniture')
    awards(s)
    for x in (-1.786,1.786):
        linked(s.at(x,0,name='资料书架'),'life-books',volumes,34)
    for y in (6.871,7.857):
        linked(q.at(2.553,y,0,-pi/2,name='侧墙书架',role='furniture'),'narrow-books',lambda a:volumes(a,.948),35)
    a=q.at(-.278,7.798,0,name='移动白板',role='furniture')
    a.box(0,0,1.271,1.371,.064,.882,'525959','metal')
    a.box(0,-.037,1.271,1.316,.011,.829,'e4e6dc')
    a.box(0,-.059,.838,1.322,.086,.023,'b6bcb4','metal')
    for x in (-.648,.648):
        a.box(x,0,.454,.043,.049,.881,'41474b','metal')
        a.box(x,0,.048,.056,.399,.044,'41474b','metal')
    for i,x in enumerate([-1.549,-.701,.714,1.574]):
        event_chair(q.at(x,7.317,name='活动椅 '+str(i+1),role='seat'),'rear'+str(i+1))

def studio(reg):
    x,y,z=ORIGIN
    v=Venue(reg,'sichuang36','启林南 36 栋 · 生科院创想堂','qilin_south','1159609640',['QN-012'],
        '校方标注右起第三间。按北向沿街面与两结构跨试配，开间位置和进深为估计。门脸及室内据学院照片重建，展板为简绘。','life.py')
    s=v.frame(x,y,z,pi,room='街面')
    apron(s,BAY,ORIGIN[2],-.185,-.147,(1,));portal(s)
    a=s.at(room='创想堂')
    shell(a);panels(a);furniture(a);rear(a.at(room='后排活动区'))
    street=s.anchor('front','启林南 36 栋 · 创想堂门前',[DOOR,-4.64,-.126],[DOOR,.84,1.39])
    inside=s.anchor('life','生科院 · 创想堂',[0,2.242,.038],[0,5.922,1.44])
    camera(s,'life','elevation',[.03,-6.82,1.514],[.03,.295,1.787],49)
    camera(s,'life','apron',[-1.715,-4.577,1.642],[-1.325,.144,.614],53)
    camera(s,'life','street',[4.419,-7.618,1.637],[-.28,-.076,1.72],48)
    camera(s,'life','approach',[3.14,-14.616,1.6],[2.18,.194,2.067],53)
    camera(s,'front','door',[-2.646,-3.427,1.48],[-.489,.131,1.239],62)
    camera(s,'front','inside',[0,.487,1.56],[0,4.693,1.32],81)
    camera(s,'front','desk',[.427,4.668,1.339],[-1.303,3.245,1.08],64)
    camera(s,'front','rear',[0,3.817,1.472],[.633,6.201,1.344],60)
    camera(s,'front','exit',[.122,3.873,1.571],[.042,.02,1.36],58)
    def route(name,suffix,*pts):
        start(v.routes,s,name,suffix,['sichuang36-floor'])
        via(v.routes[name],s,*pts)
    path=[(DOOR,-.624),(DOOR,.814),(-.677,1.006),(-.037,1.374)]
    route('life-in','front',*path,inside,(.045,5.137),(0,6.563))
    route('life-out','life',*reversed(path),street)
    for i,x in enumerate([-1.549,-.701,.714,1.574]):
        name='life-seat'+str(i+1)
        route(name,'life',(0,6.633),(x,6.617))
        v.routes[name]['seat']=v.host+'.seat.rear'+str(i+1)+'.s1'
    v.install(False)
    return v
