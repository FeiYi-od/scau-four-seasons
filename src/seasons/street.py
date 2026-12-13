# SPDX-License-Identifier: GPL-3.0-only
"""Roadside objects. Local construction coordinates in metres. All assets directly editable.
Locations approximate, except for reference to objects in places.py. No imported art or fonts.
"""
import bpy
from studio import Batch,V,add,basic,section,nod,wire,noise,colorramp,rgba,sin,cos,tau,pi,random
def _finish(name,color,rough,metal=0,grain=None,bump=.0004):
    m=basic('设施  ·  '+name,color,rough,metal)
    t=m.node_tree;p=t.nodes.get('Principled BSDF')
    uv=nod(t,'TexCoord',-1110,260)
    sz=nod(t,'VectorMath',-929,220);sz.operation='MULTIPLY'
    wire(t,uv,'Object',sz,0)
    sz.inputs[1].default_value=grain or (18.,18.,18.)
    tex=noise(t,sz,0,1,-680,400,detail=4,rough=.61)
    if grain:tex.inputs['Distortion'].default_value=1.85
    arr=rgba(color)[:3]
    def mul(k):return [c*k for c in arr]
    ramp=colorramp(t,[(.27,mul(.55 if grain else .86)),(.58,mul(1.03)),(.79,mul(1.36 if grain else 1.12))],-402,500)
    wire(t,tex,0,ramp,0);wire(t,ramp,0,p,'Base Color')
    micro=noise(t,uv,'Object',340,-664,25,detail=3,rough=.52)
    b=nod(t,'Bump',-293,100);b.inputs['Strength'].default_value=.28;b.inputs['Distance'].default_value=bump
    wire(t,micro,0,b,'Height');wire(t,b,0,p,'Normal')
    return m

def _palette():
    return [
        _finish('烤漆钢架','242c29',.46,.52),  #0
        _finish('光面铝合金','bcbdb8',.27,.81),
        _finish('胎壁','252422',.75),
        _finish('车座','211e1a',.49),
        _finish('轮圈蓝','10a2d3',.3,.31),
        _finish('温白釉','e0dcca',.32,.25),
        _finish('挡泥板灰','666b68',.43,.22),
        _finish('尾灯红','b62618',.2,.15),
        _finish('反光片','f8ad24',.27,.28),
        _finish('木条','825737',.48,0,(.72,57,34),.001),
        _finish('风化木条','956744',.57,0,(1.45,61,29),.001),
        _finish('消光深绿','1c514a',.58,.22),
        _finish('垃圾分类蓝','216494',.61,.18),
        _finish('缝内泥土','383329',.89),
        _finish('拉丝铁','535752',.49,.68),
        _finish('亚光青灰','718d8b',.36,.3),
        _finish('粉末黄','d29e2f',.37,.21),
        _finish('细面麻石','9c9989',.8,0,None,.003),
        _finish('乳白灯罩','d8d7be',.26,.06),
        _finish('砂石','827b6d',.74),
    ]
class Part(Batch):
    def __init__(self):
        super().__init__()
        self.rounded=[]
    def smooth(self,n):
        self.rounded.extend(range(n,len(self.f)))
    def pipe(self,pts,r,idx,sides=10,caps=True):
        nf=len(self.f)
        p=[V(a) for a in pts];s=len(self.v)
        self.tube(p,r if isinstance(r,list) else [r]*len(p),sides,idx)
        if sides>=6:self.smooth(nf)
        if caps:
            self.f.append(tuple(range(s+sides-1,s-1,-1)));self.mi.append(idx)
            self.f.append(tuple(range(len(self.v)-sides,len(self.v))));self.mi.append(idx)
    def line(self,a,b,r,i,n=10):self.pipe([a,b],r,i,n)
    def ball(self,x,y,z,w,d,h,i,n=20,rows=10):
        grid=[]
        for j in range(rows+1):
            a=pi*((j+.005)/(rows+.01)-.5)
            grid.append([(x+w*cos(k*tau/n)*cos(a),y+d*sin(k*tau/n)*cos(a),z+h*sin(a)) for k in range(n)])
        nf=len(self.f);self.grid(grid,i,True);self.smooth(nf)
    def ring(self,x,y,z,R,r,i,n=40,sides=8):
        grid=[]
        for j in range(n+1):
            a=tau*j/n
            grid.append([(x+cos(a)*(R+r*cos(tau*k/sides)),y+r*sin(tau*k/sides),z+sin(a)*(R+r*cos(tau*k/sides))) for k in range(sides)])
        nf=len(self.f);self.grid(grid,i,True);self.smooth(nf)
    def boxrim(self,cx,cy,z,w,d,r,i):
        u,v=w*.5,d*.5
        self.pipe([(cx+a*u,cy+b*v,z) for a,b in ((-1,-1),(1,-1),(1,1),(-1,1),(-1,-1))],r,i,6,False)
    def mount(self,n,mats,col,loc,ang=0,bevel=0):
        m=self.finish(n,mats)
        for f in self.rounded:m.polygons[f].use_smooth=True
        o=add(n,m,col,loc,ang)
        if bevel:
            mod=o.modifiers.new('边缘圆角','BEVEL');mod.width=bevel;mod.segments=2;mod.limit_method='ANGLE'
        return o

def _wheel(q,cx,R,accent,electric):
    tire=.044 if electric else .0225
    q.ring(cx,0,R,R-tire,tire,2,56,12)
    q.ring(cx,0,R,R-2*tire,.014,accent,48)
    rim=R-2*tire-.014
    for s in (-1,1):q.ring(cx,s*tire*.82,R,R-tire*.82,.002,6,48,6)
    q.line((cx,-.068,R),(cx,.068,R),.026,1,12)
    q.line((cx,-.037,R),(cx,.037,R),.088 if electric else .018,6,20)
    for j in range(12 if electric else 28):
        a=j*tau/(12 if electric else 28)
        side=(-1)**j
        q.line((cx+.014*cos(a-.6),side*.028,R+.014*sin(a-.6)),(cx+cos(a)*rim,0,R+sin(a)*rim),.0067 if electric else .00115,1,5)
    q.cube(cx+rim*.71,0,R,.026,.01,.054,8)
    # Paint and rolled edge of the curved sheet-metal fender.
    grid=[]
    for j in range(24):
        a=(.065 if cx<0 else .31)*pi+j*(.97 if cx<0 else .82)*pi/23
        grid.append([(cx+(R+.021+.012*cos(t*pi/2))*cos(a),t*(tire+.011),R+(R+.021+.012*cos(t*pi/2))*sin(a)) for t in (-1,-.55,0,.55,1)])
    q.grid(grid,accent if electric else 6)
    for s in (1,-1):
        a=.89*pi
        q.line((cx,.055*s,R),(cx+(R+.022)*cos(a),.025*s,R+(R+.022)*sin(a)),.003,14,6)

def _bike(paint,seed,electric=False,basket=True):
    q=Part();r=random.Random(seed)
    R=.211 if electric else .322
    cx=.55 if electric else .502
    rim=0 if electric else (4 if paint==5 else 1)
    for x in [-cx,cx]:_wheel(q,x,R,rim,electric)
    core=(-.052,0,.283)
    for s in (-1,1):
        q.line((-cx,s*.052,R),core,.017,paint)
        q.line((-cx,s*.052,R),(-.172,0,.68),.0125,paint)
        q.pipe([(cx,s*.056,R),(cx-.054,s*.05,R+.119),(.408,s*.038,.646),(.4,0,.702)],[.015,.019,.014,.012],paint,9)
    q.line(core,(-.182,0,.717),.024,paint)
    q.pipe([(-.095,0,.351),(.13,0,.378),(.24,0,.466),(.425,0,.706)],[.032,.029,.027,.024],paint)
    if paint not in (4,5,15) and not electric:q.line((-.171,0,.675),(.397,0,.71),.016,paint)
    if electric:
        q.pipe([(-.223,0,h) for h in [.305,.323,.337,.591,.651,.669]],[.094,.115,.138,.138,.126,.093],paint,20)
        q.line((-.223,0,.625),(-.223,0,.648),.135,0,24)
        q.line((-.223,0,.344),(-.223,0,.353),.138,0,24)
        for side in (-1,1):
            q.cube(-.223,side*.137,.475,.079,.006,.021,1)
            q.cube(-.223,side*.142,.475,.071,.006,.016,0)
        q.cube(.051,0,.246,.47,.286,.069,paint);q.cube(.049,0,.29,.474,.279,.025,2)
        for k in range(8):q.cube(k*.038-.062,0,.305,.008,.262,.008,6)
        q.pipe([(.19,0,.28),(.348,0,.489),(.422,0,.73)],[.088,.076,.054],paint,22)
        q.ball(.432,0,.935,.107,.094,.081,paint)
        q.line((.505,0,.938),(.542,0,.938),.067,1,24);q.ball(.539,0,.938,.017,.06,.06,18)
        q.ball(-.441,0,.704,.178,.137,.049,3)
        q.ball(-.575,0,.633,.061,.081,.032,7)
        q.cube(-.618,0,.542,.009,.18,.099,11)
        q.cube(-.624,0,.542,.004,.172,.089,5)
        for s in (1,-1):q.line((-.54,s*.056,.215),(-.57,s*.057,.662),.015,1)
    else:
        q.line((-.052,-.097,.283),(-.052,.097,.283),.027,14)
        q.ring(-.052,-.074,.283,.093,.009,0,36)
        q.line((-.502,-.054,.322),(-.502,-.075,.322),.04,14,18)
        for s in (1,-1):
            q.line((-.502,-.072,.322+.04*s),(-.052,-.073,.283+.093*s),.0036,14,6)
            for j in range(5):
                a=j*tau/5
                q.line((-.052,-.074,.283),(-.052+.091*cos(a),-.074,.283+.091*sin(a)),.007,14,6)
        ang=r.random()*tau
        for s in (-1,1):
            x=-.052+.153*s*cos(ang);z=.283+.153*s*sin(ang)
            q.line((-.052,.091*s,.283),(x,.091*s,z),.0115,1,8)
            q.cube(x,.137*s,z,.069,.089,.022,2)
            q.cube(x+.035,.132*s,z,.005,.064,.01,8)
    # Saddle, kickstand, fork, cable sleeves, handlebar grips.
    h=.762 if electric else r.uniform(.783,.91)
    q.line((-.171,0,.665),(-.214,0,h),.017,1)
    q.line((-.182,0,.704),(-.19,0,.734),.026,0)
    q.ball(-.233,0,h,.117 if not electric else .174,.099 if not electric else .132,.042 if not electric else .063,3)
    q.ball(-.143,0,h-.006,.095,.047,.031,3)
    q.pipe([(-.233,-.019,.29),(-.274,-.144,.15),(-.327,-.238,.009)],.01,14)
    q.cube(-.34,-.245,.008,.059,.024,.016,2)
    q.line((.427,0,.633),(.383,0,.838),.029,paint)
    q.line((.399,0,.79),(.347,0,.994),.016,1)
    q.cube((.344),0,1.01,.081,.091,.05,0)
    q.cube(.344,0,1.036,.051,.06,.005,15)
    for s in (-1,1):
        q.pipe([(.349,0,.977),(.362,s*.12,1.005),(.324,s*.178,1.035),(.245,s*.293,1.042)],.012,14)
        q.line((.315,s*.194,1.038),(.24,s*.297,1.043),.019,2)
        q.pipe([(.333,s*.177,1.022),(.357,s*.224,1.022),(.316,s*.296,1.012)],.006,1,7)
        q.pipe([(.327,s*.165,1.015),(.439,s*.119,.94),(.416,s*.08,.747),(.286,s*.041,.555),(.06,s*.028,.381)],.0028,2,5)
    if basket:
        q.line((.386,0,.78),(.56,0,.725),.013,14)
        q.cube(.598,0,.727,.221,.281,.009,0)
        for j in range(6):
            q.boxrim(.598,0,.73+j*.04,.221+.016*j,.278+.016*j,.0047 if j==5 else .0017,0)
        for s in (-1,1):
            for j in range(11):
                a=(j-5)*.2
                q.line((.598+.11*s,a*.139,.731),(.598+.15*s,a*.179,.931),.0022,0,5)
                q.line((.598+a*.11,s*.139,.731),(.598+a*.15,s*.179,.931),.0022,0,5)
    if not electric:
        for s in (-1,1):q.line((-.509,s*.04,.326),(-.582,s*.053,.714),.007,14)
        q.boxrim(-.46,0,.72,.293,.139,.008,14)
        for j in range(5):q.line((-.311-j*.069,-.068,.716),(-.311-j*.069,.068,.716),.005,14,6)
        q.line((-.322,0,.72),(-.181,0,.694),.009,14)
        q.cube(-.611,0,.698,.022,.088,.041,7)
    return q

def _bench():
    q=Part()
    for s in (-1,1):
        x=.695*s
        for a in [-1,1]:
            q.pipe([(x,a*.224,.024),(x,a*.13,.31),(x,a*.133,.393)],[.026,.023,.027],0)
            q.cube(x,a*.224,.018,.122,.093,.036,0)
            for t in [-1,1]:q.line((x+t*.044,a*.224,.035),(x+t*.044,a*.224,.044),.008,1,6)
        q.cube(x,0,.377,.055,.478,.054,0)
        q.pipe([(x,.179,.377),(x,.227,.502),(x,.318,.849)],.022,0)
        q.pipe([(x,-.173,.388),(x,-.171,.576),(x,-.135,.607),(x,.216,.61),(x,.252,.566)],.017,0)
    q.line((-.696,.069,.307),(.696,.069,.307),.018,0)
    for j in range(6):
        y=(j-2.5)*.083;z=.422+.31*y*y
        q.cube(0,y,z,1.79,.071,.039,9+j%2)
        for x in (-.695,.695):q.line((x,y,z+.018),(x,y,z+.023),.007,1,6)
    for j in range(4):
        y=.19+j*.022;z=.549+j*.084
        q.cube(0,y,z,1.79,.039,.075,10-j%2)
        for x in (-.695,.695):q.line((x,y-.02,z),(x,y-.024,z),.007,1,6)
    return q

def _bin():
    q=Part()
    for s in (-1,1):
        x=s*.221
        q.cube(x,0,.37,.42,.377,.674,11 if s<0 else 12)
        for j in range(6):q.cube(x+(j-2.5)*.065,-.198,.313,.056,.019,.478,9+(j%2))
        q.cube(x,-.199,.632,.159,.006,.062,5)
        for j in range(3):
            a=j*tau/3;u=x+.022*cos(a);w=.632+.022*sin(a)
            v=V((u,-.204,w));to=V((x+.022*cos(a+1.7),-.204,.632+.022*sin(a+1.7)));axis=(to-v).normalized();cross=axis.cross(V((0,1,0)))
            q.line(v,to-axis*.007,.003,11,5)
            q.face([to,to-axis*.012+cross*.008,to-axis*.012-cross*.008],11)
        q.cube(x,0,.712,.394,.363,.011,2);q.boxrim(x,0,.722,.417,.382,.011,14)
    for x in (-.45,0,.45):q.cube(x,0,.487,.034,.373,.947,14)
    q.cube(0,0,.034,.961,.405,.068,14)
    q.cube(0,0,.952,1.012,.465,.042,14)
    return q

def _light():
    q=Part()
    q.pipe([(0,0,z) for z in [-.01,.04,.075,.093,.126,.427,.469,.505,.564,3.41,3.46,3.48,3.548]],[.176,.176,.146,.146,.116,.11,.086,.083,.058,.047,.087,.087,.05],0,20)
    for h in [.164,.44,3.258,3.283]:q.line((0,0,h),(0,0,h+.017),.119 if h<1 else .053,14,20)
    q.ball(0,0,3.723,.217,.217,.221,18,26,14)
    q.pipe([(0,0,3.864),(0,0,3.912),(0,0,3.962),(0,0,4.006)],[.179,.147,.046,.011],0,24)
    for j in range(4):
        a=tau*j/4
        q.pipe([(cos(a)*r,sin(a)*r,z) for z,r in [(3.491,.059),(3.56,.154),(3.726,.222),(3.87,.171)]],.005,0,6)
    return q

def _notice():
    q=Part()
    for s in (-1,1):
        x=s*1.174
        q.line((x,0,0),(x,0,2.059),.044,11,16)
        q.cube(x,0,.054,.206,.226,.118,17)
        q.cube(x,0,.018,.248,.268,.037,19)
        q.cube(x,0,2.107,.078,.442,.098,11)
    q.cube(0,0,1.403,2.64,.088,1.075,11);q.cube(0,-.049,1.403,2.56,.016,1,5)
    q.cube(0,0,2.179,2.93,.706,.067,11)
    for j in range(32):q.cube(.09*(j-15.5),0,2.225,.032,.7,.024,11)
    for x in (-1.277,0,1.277):q.cube(x,-.082,1.403,.041,.076,.992,14)
    for z in (.901,1.918):q.cube(0,-.082,z,2.559,.072,.04,14)
    for j in range(4):
        x=(j-1.5)*.614
        q.cube(x,-.062,1.412,.524,.006,.793,[15,17,12,11][j])
        q.cube(x,-.066,1.526,.455,.008,.024,5)
        q.cube(x,-.066,1.641,.397,.008,.047,5)
        for i in range(4):
            q.cube(x-.026,-.065,1.283-i*.037,.352+(i%2)*.05,.008,.009,5)
    return q

def _drain():
    q=Part()
    q.cube(0,0,.001,.358,.711,.002,2)
    for s in (-1,1):
        q.cube(s*.169,0,.004,.022,.706,.008,14)
        q.cube(0,s*.346,.004,.357,.022,.008,14)
    for j in range(16):q.cube(0,(j-7.5)*.041,.004,.342,.016,.008,14)
    q.cube(0,0,.004,.022,.69,.008,14)
    for x in (-.137,.137):
        for y in (-.313,.313):q.line((x,y,.006),(x,y,.011),.008,6,6)
    return q

def _wear(seed):
    rng=random.Random(seed);q=Part()
    def crack(p,dir,count,width):
        for j in range(count):
            dir+=rng.uniform(-.47,.47)
            l=rng.uniform(.032,.129);d=V((cos(dir),sin(dir),0))
            t=V((-sin(dir),cos(dir),0))*width*.5*(1-.82*j/count)
            a=p+d*l
            q.face([p-t,a-t*.8,a+t*.8,p+t],13)
            if j<count-3 and count>9 and rng.random()<.136:crack(a,dir+rng.choice((-.95,.95)),rng.randrange(3,7),width*.57)
            p=a
    crack(V((0,0,.0015)),rng.uniform(-1,1),rng.randrange(11,22),rng.uniform(.003,.012))
    for j in range(74):
        a=rng.uniform(0,tau);x=rng.gauss(.2,.37);y=rng.gauss(0,.112);l=rng.uniform(.003,.016)
        q.face([(x+cos(a+i*2.095)*l,y+sin(a+i*2.095)*l,.0017) for i in range(3)],rng.choice([13,19,17]))
    return q

def dress(common):
    """Collections can be toggled independently. Bearings measured CCW from +X."""
    mats=_palette()
    c=section('12　交通与校园设施 · 位置推定',common)
    parking=section('单车与电动自行车',c)
    resting=section('休憩与信息',c)
    water=section('排水与局部磨损',c)
    rng=random.Random(913)
    rot=pi/2
    # The southwest band of the pavilion is backed by a row of palms.
    cycles=[]
    for j in range(6):
        cycles.append((-823.57+rng.uniform(-.13,.19),-214.96-j*.936,0,.68+rng.uniform(-.135,.13),5,False))
    for j in range(3):
        cycles.append((-823.94+rng.uniform(-.15,.16),-204.46+j*.94,0,-.61+rng.uniform(-.1,.13),[5,4,5][j],False))
    cycles.extend([(-502.04,-238.71,.0365,1.49,15,True),(-502.04,-240.72,.0365,1.66,16,False),(-480.37,-259.08,.0365,1.7,0,False),(-480.43,-256.84,.0365,1.47,5,False),
        (-151.78,-551,.14,1.49,15,True),(-151.62,-548.66,.14,1.72,0,False),
        (-117.25,-548.8,.14,1.51,5,False),(-117.25,-545.4,.14,1.55,5,True)])
    for j,(x,y,z,a,col,electric) in enumerate(cycles):
        q=_bike(col,j,electric,j not in [10,11,14])
        o=q.mount('电动自行车' if electric else '通勤单车',mats,parking,(x,y,z),a)
        o['类别']='按日常活动推定停车点，无品牌、无个人标识'
    bench=_bench();bin0=_bin();lamp=_light();notice=_notice();drain=_drain()
    for s in [-1,1]:
        x=-491.27+12.05*s;angle=-s*rot
        for y in [-244.4,-251.32,-267.3,-280.3]:
            bench.mount('木条长椅',mats,resting,(x,y,0),angle,.0043)
        for y in [-233.14,-263.22,-288.6]:
            lamp.mount('步道灯',mats,resting,(x,y,0),angle)
        for y in [-246.2,-269.49]:
            bin0.mount('双桶分类箱',mats,resting,(x,y,0),angle,.0028)
        for j in range(5):
            drain.mount('雨水口 · 盖板',mats,water,(-491.27+s*11.063,-235.21-j*12.77,.0367),0,.001)
        for j in range(4):
            drain.mount('雨水口 · 路沿',mats,water,(-134.44+s*14.181,-552.12+j*11.5,.0456),0,.001)
        for j in range(15):
            x=-491.27+s*rng.uniform(5.8,10.21)
            _wear(14+2*j+s).mount('铺面 · 细裂与砂石',mats,water,(x,rng.uniform(-287,-230),.037),angle+rng.uniform(-.66,.66))
        for j in range(7):
            x=-134.44+s*rng.uniform(9.8,13.1)
            _wear(39+2*j+s).mount('沥青 · 细裂与砂石',mats,water,(x,rng.uniform(-553,-528),.045),angle+rng.uniform(-.71,.71))
    notice.mount('步道宣传栏',mats,resting,(-472.05,-258,.001),-rot,.003)
    notice.mount('入口宣传栏',mats,resting,(-151.61,-544.98,.141),rot,.003)
    bin0.mount('双桶分类箱',mats,resting,(-151.77,-541.1,.141),rot,.0028)
    bench.mount('木条长椅',mats,resting,(-823.58,-213.02,0),rot,.0043)
    lamp.mount('步道灯',mats,resting,(-823.66,-211.87,0),rot)
    _campus_bus(mats,section('校巴 · 视距 25 米以上',c),(-121.89,-514.32,.0455),rot)
    return c

def _campus_bus(mats,col,loc,ang):
    """SCAU VI B3-17. Curbside coach study, length 8.63m. +X front."""
    q=Part()
    mats=list(mats)
    paint=mats[5]=basic('校巴 · 象牙色烤漆','d7d6d1',.279,.12)
    p=paint.node_tree.nodes.get('Principled BSDF')
    p.inputs['Coat Weight'].default_value=.41
    p.inputs['Coat Roughness'].default_value=.168
    # Slight spray near sill, with an uneven top edge.
    t=paint.node_tree
    uv=nod(t,'TexCoord',-1150,250);nz=noise(t,uv,'Object',3,-953,457,detail=4,rough=.6)
    z=nod(t,'SeparateXYZ',-948,10);wire(t,uv,'Object',z,0)
    ma=nod(t,'Math',-688,193);ma.operation='MULTIPLY_ADD';ma.inputs[1].default_value=.715;wire(t,nz,0,ma,0);wire(t,z,2,ma,2)
    rr=colorramp(t,[(.58,'918877'),(.94,'c6c5be'),(1.,'d7d6d1')],-401,346)
    wire(t,ma,0,rr,0);wire(t,rr,0,p,'Base Color')
    glass=basic('校车 · 隔热玻璃','1f3036',.094,.29);p=glass.node_tree.nodes.get('Principled BSDF')
    p.inputs['Coat Weight'].default_value=.72
    p.inputs['Coat Roughness'].default_value=.094
    p.inputs['Transmission Weight'].default_value=.19
    mats.extend([glass,basic('校车 · 紫荆色','a1206c',.29,.12),basic('校车 · 绿绶带','087050',.3,.18),basic('校车 · 向日葵黄','ebb321',.31,.13)])
    # Side silhouette and curved corner sections
    def row(z,x0,x1,y,r):
        verts=[]
        for cx,cy,a in [(x1-r,y-r,0),(x0+r,y-r,pi/2),(x0+r,-y+r,pi),(x1-r,-y+r,pi*1.5)]:
            for j in range(7):verts.append((cx+r*cos(a+j*pi/12),cy+r*sin(a+j*pi/12),z))
        return verts
    rings=[row(*v) for v in [(.411,-4.185,4.188,1.091,.289),(.473,-4.244,4.25,1.135,.25),(.558,-4.255,4.286,1.155,.23),(.682,-4.258,4.301,1.166,.224),(1.07,-4.263,4.342,1.171,.236),(1.258,-4.254,4.364,1.163,.255),(1.751,-4.24,4.295,1.158,.256),(1.809,-4.228,4.281,1.158,.249),(2.185,-4.193,4.164,1.151,.293),(2.768,-4.129,3.867,1.123,.328),(2.91,-4.1,3.743,1.09,.354),(2.973,-4.02,3.666,1.012,.413),(3.01,-3.945,3.562,.88,.46)]]
    nf=len(q.f);q.grid(rings,[6,5,5,5,5,5,0,20,20,20,5,5],True);q.smooth(nf)
    q.face(rings[0][::-1],0);q.face(rings[-1],5)
    q.cube(-.82,0,3.053,2.59,1.636,.138,5)
    for j in range(14):q.cube(-1.893+j*.15,0,3.125,.051,1.06,.009,6)
    for s in (-1,1):
        # Wheels and wheel-arch surrounds
        for x in (-2.30,2.356):
            y=s*1.151
            q.line((x,s*1.077,.474),(x,s*1.193,.474),.528,2,54)
            q.line((x,s*1.122,.453),(x,s*1.244,.453),.441,2,54)
            q.ring(x,s*1.221,.453,.407,.045,2,52,12)
            q.line((x,s*1.175,.453),(x,s*1.255,.453),.284,1,48)
            q.ring(x,s*1.259,.453,.273,.012,6,44)
            q.line((x,s*1.251,.453),(x,s*1.299,.453),.146,14,32)
            q.line((x,s*1.296,.453),(x,s*1.314,.453),.091,1,32)
            for j in range(10):
                a=j*tau/10
                u=x+.222*cos(a);v=.453+.222*sin(a)
                q.line((u,s*1.254,v),(u,s*1.258,v),.034,0,10)
                u=x+.116*cos(a);v=.453+.116*sin(a)
                q.line((u,s*1.296,v),(u,s*1.313,v),.013,1,7)
            q.pipe([(x+.557*cos(j*pi/22),s*1.186,.465+.557*sin(j*pi/22)) for j in range(23)],.017,5,8)
        # Smoked side windows, windscreen trim, wiper and readers
        for x in (-3.886,-2.682,-1.47,-.262,.94,2.166,3.264):
            q.pipe([(x,1.158*s,1.792),(x,1.152*s,2.187),(x,1.124*s,2.765),(x,1.09*s,2.903)],.018,0,6)
        q.line((-3.845,1.153*s,2.20),(3.284,1.153*s,2.20),.013,0,6)
        q.line((-3.865,1.13*s,2.718),(3.318,1.13*s,2.718),.008,6,6)
        # Roadside graphics use narrow, tapering pigmented strips; they stay on body geometry.
        for idx,(z0,z1,wid,mat) in enumerate([(.576,1.161,.308,21),(1.439,.775,.294,22),(.984,.672,.214,23)]):
            rows=[]
            for i in range(41):
                t=i/40;x=-3.921+5.93*t;z=z0+(z1-z0)*(.5-.5*cos(t*pi));w=wid*(.96-.946*t)
                rows.append([(x,(1.174+.0016*idx)*s,z+dy*w) for dy in [-.49,.49]])
            q.grid(rows,mat)
        q.pipe([(3.659,s*1.116,2.67),(4.087,s*1.314,2.696),(4.35,s*1.373,2.644),(4.389,s*1.391,2.417)],.036,0)
        q.ball(4.382,s*1.385,2.367,.072,.126,.218,0)
        q.ball(4.337,s*1.385,2.358,.042,.105,.196,14)
        for x in [-3.784,-1.54,.17,1.636,3.637]:
            q.cube(x,s*1.176,.657,.122,.022,.048,8)
        for x in [-1.384,.02,1.39]:
            q.line((x,s*1.179,.48),(x,s*1.179,1.214),.005,14,5)
            q.cube(x+.113,s*1.181,1.12,.156,.012,.035,6)
        q.ball(4.306,.796*s,.867,.09,.225,.115,6)
        q.ball(4.351,.795*s,.87,.054,.172,.082,18)
        q.ball(4.347,.974*s,.893,.036,.045,.077,8)
        q.pipe([(4.103,s*.674,2.347),(4.185,s*.682,2.185),(4.317,s*.739,1.801),(4.392,s*.765,1.252)],.016,0,7)
        q.line((4.387,s*.712,1.277),(4.328,s*.132,1.802),.014,0,6)
        q.ball(-4.234,s*.917,1.117,.072,.124,.29,7)
        q.ball(-4.257,s*.917,1.123,.079,.127,.044,18)
    # Lower front glazing and footwell glazing on the passenger side.
    q.grid([[(4.379,y,1.264) for y in (-1.002,1.002)],[(4.31,y,1.784) for y in (-1.002,1.002)]],20)
    q.cube(3.466,-1.177,1.449,.88,.028,1.857,0)
    q.cube(3.466,-1.196,1.774,.776,.018,1.097,20)
    q.cube(3.466,-1.206,.88,.775,.019,.509,20)
    q.cube(3.466,-1.219,1.46,.035,.015,1.803,0)
    q.cube(4.347,0,.832,.019,.824,.231,6)
    for j in range(5):q.cube(4.361,0,.748+j*.041,.017,.717,.016,0)
    q.cube(4.341,0,.611,.036,.45,.123,11)
    q.cube(-4.267,0,.822,.023,.48,.156,11)
    q.cube(3.856,0,2.446,.02,.813,.119,0)
    q.cube(-.3,0,.379,7.65,1.85,.153,0)
    q.cube(-.3,0,.311,6.26,1.42,.106,2)
    q.cube(-4.274,0,1.246,.026,1.318,.058,14)
    q.cube(-4.277,0,1.451,.027,1.355,.236,0)
    for j in range(7):q.cube(-4.292,0,1.364+.029*j,.012,1.307,.012,6)
    o=q.mount('校巴 · 中巴外观研究',mats,col,loc,ang)
    o['依据']='学校 VIS B3-17。车身约 8.6 m，按配色示意绘制，停靠位置估算。'
    return o
