# SPDX-License-Identifier: GPL-3.0-only
"""Taishan · clock tower, three lecture halls and north gallery of Building 4.
The host keeps the long classroom wings (205495146 & 205381523), using this module
instead of the three smaller mapped halls. See landmarks/CLOCK.md for references.
"""
from math import sin,cos,radians,pi,tau,atan2,hypot
import sys
from pathlib import Path
# The entry compiler reads the same flight axes without starting Blender.
try:
    import bpy
except ModuleNotFoundError as exc:
    if exc.name!='bpy':raise
else:
    sys.path.insert(0,str(Path(__file__).resolve().parent/'landmarks'))
    import landmarks as lm
GRADE=10.24
CLOCK=(674.88,-551.95)
EAB='d080bc9d-e15d-4c0c-8853-130e87b24a51'
HALLS={205495149:(698.47,-574.47,14.91,14.83,10.38),
       205495154:(732.4,-579.2,15.93,17.81,11.17),
       205495143:(771.81,-587.21,20.44,22.82,12.58)}
REPLACE_IDS=set(HALLS)|{EAB}

# Both north stairs used to start 1.185 m inside the solid oval. The
# narrower corner of the centre hall still needs 30 mm of bearing.
# Blender XY is game X,-Z. Quantise on the common 4 mm / 1 cm lattice.
STAIR_CM=(50,-2,-82)
BASE=(2.061,2.746,3.616)
def stair_axis(src,*,legacy=False):
    _,_,r,s,_=HALLS[src]
    angle=1.026
    x,y=(r-1.185)*cos(angle),(s-1.185)*sin(angle)
    if legacy or src==205495143:return x,y,pi*.5+angle,0.
    dx,dz,dy=STAIR_CM
    return x+dx*.01,y-dy*.01,pi*.5+angle,dz*.01

def stair_posts(base,length):
    for j in range(5):
        u=j/4
        yield u*length,base*(1-u)+.124,.911,.032

def stone():
    m=lm.shader('钟体石材');nodes=m.node_tree.nodes;ln=m.node_tree.links.new
    if nodes.get('石英斑驳'):return
    p=nodes.get('Principled BSDF')
    tc=nodes.new('ShaderNodeTexCoord');tc.location=(-930,380)
    vm=nodes.new('ShaderNodeVectorMath');vm.operation='MULTIPLY';vm.inputs[1].default_value=(1.71,1.71,.63)
    vm.location=(-710,380);ln(tc.outputs['Object'],vm.inputs[0])
    noise=nodes.new('ShaderNodeTexNoise');noise.name='石英斑驳';noise.inputs['Scale'].default_value=1.16
    noise.location=(-522,380);noise.inputs['Detail'].default_value=6.5;ln(vm.outputs[0],noise.inputs[0])
    ramp=nodes.new('ShaderNodeValToRGB');ramp.location=(-280,366);ln(noise.outputs[0],ramp.inputs[0])
    colors=ramp.color_ramp.elements
    colors[0].position=.226;colors[0].color=(.126,.113,.092,1)
    colors[1].position=.774;colors[1].color=(.71,.704,.675,1)
    e=colors.new(.472);e.color=(.423,.404,.371,1)
    ln(ramp.outputs[0],p.inputs['Base Color'])

def commit(s,name,x,y,z=GRADE,source=''):
    data=bpy.data.meshes.new(name)
    data.from_pydata(s.verts,[],s.faces)
    for k in s.used:data.materials.append(lm.shader(k))
    data.polygons.foreach_set('material_index',s.slots);data.update()
    ob=bpy.data.objects.new(name,data);s.collection.objects.link(ob)
    ob.location=(x,y,z);ob['来源']=source;ob['基面']=z
    return ob
def part(c):return lm.Section('','',c)

def tower(c):
    # The EAB base is diamond-shaped with its corners on the compass axes.
    # Four triangular clock faces emerge between the corners and widen upwards.
    shaft=part(c);clock=part(c)
    a=6.22/4.3;h=22.6*a;dial_z=21.15*a
    def section(u,z):
        pts=[]
        for i in range(4):
            q=tau*i/4
            rr=4.328-u*1.73;half=.058+1.698*max(0,(u-.373)/.627)
            for lateral in (-half,half):
                pts.append((rr*sin(q)+lateral*cos(q),-rr*cos(q)+lateral*sin(q),z))
        return pts
    shaft.sweep([section(t,z) for t,z in ((0,-.128),(.373,.373*h),(1,h))],'钟体石材')
    shaft.body((0,0),[(h-.012,.228),(h+.211,.228),(h+.229,.146),(h+2.21,.103),(h+2.22,.088),(h+3.832,.074),(h+3.84,.054),(h+3.8*a,.031)],'合金',16)
    for i in range(4):
        f=clock.local(yaw=i*pi*.5)
        def disc(rad,y,deep,color,n=64):
            f.wire((0,y,dial_z),(0,y-deep,dial_z),rad,color,n)
        def pt(r,t,y):return (r*sin(t),y,dial_z+r*cos(t))
        disc(1.247,-2.603,.266,'釉铜')
        disc(1.198,-2.866,.046,'钢窗')
        disc(1.164,-2.909,.024,'钟盘')
        for rad in (1.14,.749):
            f.link([pt(rad,k*tau/56,-2.948) for k in range(57)],.023,'钢窗',5)
        for k in range(60):
            t=k*tau/60;r=.727 if k%5==0 else 1.052
            f.wire(pt(r,t,-2.958),pt(1.112,t,-2.958),.067 if k%15==0 else .044 if k%5==0 else .009,'钢窗',6)
        # A static 14:12 dial, estimated from the published photo.
        for t,r,y,thick in ((tau*(2.2/12),.643,-3.029,.081),(tau*.20,1.01,-3.072,.047)):
            f.wire(pt(-.16,t,y),pt(r,t,y),thick,'钢窗',8)
        disc(.149,-2.986,.166,'钢窗',20)
        disc(.062,-3.149,.021,'釉铜',16)
        for j in range(7):
            f.slab(.142*(j-3),-2.955,.088,.032,dial_z-.476,dial_z-.420,'釉铜')
        f.wire((0,-2.942,dial_z+.47),(0,-2.964,dial_z+.47),.071,'灯红',12)
    return [commit(shaft,'泰山钟楼 ∙ 水刷石折面与金属尖顶',*CLOCK,source=EAB),
            commit(clock,'泰山钟楼 ∙ 四面钟盘和指针',*CLOCK,source='校方 VIS A5-07-01 及留学招生折页')]

def room(c,index,src):
    x,y,r,s,h=HALLS[src]; shell=part(c);wall=part(c);trim=part(c);deck=part(c)
    n=72;step=tau/n
    def pt(t,delta,z):return ((r+delta)*cos(t),(s+delta)*sin(t),z)
    def oval(p,profile,m):
        p.sweep([[pt(j*step,d,z) for j in range(n)] for z,d in profile],m)
    base=BASE[index]
    oval(deck,[(-.24,-.008),(base-.19,-.008),(base-.138,.042),(base,.042)],'水泥')
    oval(deck,[(base,-.039),(base+.033,-.039)],'石英')
    oval(wall,[(base,-3.25),(h-.636,-3.25)],'窗蓝')
    for bottom,tall,offset,tint in [(base+.045,.34,-3.16,'灰钢'),(base+2.93,.198,-3.115,'合金'),
                                   (base+3.28,.101,-3.101,'钢窗'),(h-1.161,.436,-3.13,'灰钢')]:
        oval(wall,[(bottom,offset),(bottom+tall,offset)],tint)
    for j in range(n):
        a=j*step
        if 11<=j<15 or 29<=j<34 or 50<=j<55 or j<4:
            wall.polygon([pt(a,-3.061,base),pt(a+step,-3.061,base),
                          pt(a+step,-3.061,h-.671),pt(a,-3.061,h-.671)],'石英')
        for k in (0,.5):
            t=a+k*step
            trim.wire(pt(t,-3.165,base+.25),pt(t,-3.165,h-.796),.061 if k==0 else .029,'灰钢',5)
        if j%6==0:
            trim.body(pt(a,-2.982,0)[:2],[(base+.014,.206),(h-.718,.206)],'灰钢',12)
        if j%3==0:
            trim.body(pt(a,-.125,0)[:2],[(base,.035),(base+.938,.035)],'合金',6)
        if not (7<=j<13):
            for dz in (.513,.924):
                trim.wire(pt(a,-.122,base+dz),pt(a+step,-.122,base+dz),.032,'合金',6)
    # Cantilevered light-coloured metal deck and perimeter flashing.
    oval(shell,[(h-.767,-2.68),(h-.554,-.229),(h-.492,-.027),(h-.074,0),(h-.04,-.102)],'白檐')
    oval(shell,[(h-.078,-.081),(h+.053,-.084),(h+.092,-.178)],'灰钢')
    oval(shell,[(h+.067,-.171),(h+.109,-.238)],'屋顶铝板')
    for j in range(-int((s-.3)/.558),int((s-.3)/.558)+1):
        v=j*.558;u=(r-.251)*max(.0001,1-(v/(s-.24))**2)**.5
        shell.slab(0,v,2*u,.032,h+.108,h+.147,'合金')
    for k in (-1,1):
        m=trim.local(k*r*.511,s*.731,.117*k)
        m.slab(0,0,3.644,.418,base+.017,base+.309,'白檐')
        m.slab(0,0,3.598,.371,base+.309,base+.579,'灌丛')
    # Stair to the higher service band, descending towards the pedestrian axis.
    p=deck.local(*stair_axis(src))
    nstep=round(base/.161);length=nstep*.282
    lm.steps(p,3.834,base+.032,length,nstep,(),'水泥')
    for dx in (-1.91,1.91):
        for d,z,hpost,rpost in stair_posts(base,length):
            p.wire((dx,-d,z),(dx,-d,z+hpost),rpost,'合金')
        p.wire((dx,0,base+1.054),(dx,-length,1.054),.036,'合金')
    for t in (0,pi):
        q=wall.local((r-3.03)*cos(t),0,t+pi*.5)
        q.slab(0,-.155,5.851,.337,base+1.316,base+4.824,'水泥')
        q.slab(0,-.354,5.528,.122,base+1.482,base+4.661,'暗格')
    return [commit(mesh,'教四 ∙ '+('西','中','东')[index]+'圆厅 ∙ '+caption,x,y,source='OSM '+str(src))
            for mesh,caption in ((shell,'白色悬挑屋顶'),(wall,'玻璃幕墙'),(trim,'立柱与护栏'),(deck,'平台与阶梯'))]

def gallery(c):
    # This additive component fits the north facades of way 205495146.
    sc=part(c)
    line=[(632.156,-592.092),(646.431,-588.813),(670.607,-587.717),(699.72,-590.453),
          (727.511,-597.12),(731.576,-598.094),(762.337,-610.111),(790.907,-624.863),(812.329,-637.975)]
    for A,B in zip(line[:-1],line[1:]):
        dx=B[0]-A[0];dy=B[1]-A[1];L=hypot(dx,dy)
        x=.5*(A[0]+B[0]);y=.5*(A[1]+B[1])
        p=sc.local(x-720,y+610,atan2(dy,dx))
        for k in range(1,7):
            z=k*3.83+.287
            p.slab(0,1.181,L+.21,2.509,z-.192,z+.107,'白檐')
            p.slab(0,2.356,L+.34,.156,z+.091,z+.446,'白檐')
            p.slab(0,2.439,L+.334,.059,z+1.21,z+1.27,'合金')
            count=round(L/.54)
            for idx in range(count):
                p.slab((idx/count-.5)*L,2.43,.026,.059,z+.446,z+1.21,'合金')
            bays=max(1,round(L/9.466))
            for j in range(bays):
                u=((j+.5)/bays-.5)*L
                p.slab(u,2.512,min(3.13,L/bays*.54),.361,z-.314,z+1.249,'教四黄')
        p.slab(0,1.121,L+.31,2.451,26.91,27.343,'白檐')
        for j in range(round(L/8.3)+1):
            u=L*(j/max(1,round(L/8.3))-.5)
            p.slab(u,1.947,.297,.379,.03,27.032,'白檐')
    return commit(sc,'教四 ∙ 北廊、栅栏与黄色面砖',720,-610,source='OSM 205495146 北边线')

def build(parent_collection):
    lm.LOOK.update({'钟体石材':('b7b6ac',.83,0),'钟盘':('efefe0',.36,.12),
      '教四黄':('e5ac37',.542,.05),'白檐':('ebede9',.54,.02),'灌丛':('3b5a31',.68,0),'屋顶铝板':('d6d7cf',.474,.16)})
    stone()
    items=tower(parent_collection)
    for idx,src in enumerate(HALLS):items+=room(parent_collection,idx,src)
    items.append(gallery(parent_collection))
    items.extend(courtyard(parent_collection))
    return items

def courtyard(parent_collection):
    """Paving and furniture on the near-level hall access. Can patch a previous assembly."""
    if bpy.data.objects.get('教四 ∙ 庭院方格铺地与树池') is not None:return []
    lm.LOOK.update({'灰铺砖':('a29d92',.84,0),'灰铺砖浅':('b8b4a9',.82,0),
                    '地面引导':('c7b58f',.83,0),'树篱':('485e36',.69,0),
                    '常绿冠':('446133',.61,0),'梢叶暖':('6c793a',.67,0)})
    paving=part(parent_collection)
    def depth(x):
        profile=[(629,39),(676,39),(694,42),(730,49),(763,59),(803,59)]
        for (x1,y1),(x2,y2) in zip(profile,profile[1:]):
            if x<=x2:return y1+(y2-y1)*(x-x1)/(x2-x1)
        return 59
    for i in range(55):
        x0=629+3.16*i;x1=x0+3.16
        a=depth(x0);b=depth(x1)
        # Broad paving rises only a few centimetres above the site DEM.
        paving.polygon([(x0-715,-a,.054),(x1-715,-b,.054),(x1-715,0,.054),(x0-715,0,.054)],
                       '灰铺砖' if i%4 else '灰铺砖浅')
        paving.slab(x0-715,-a/2,.083,a,.052,.061,'地面引导')
        for j in range(1,int(min(a,b)/3.16)+1):
            paving.slab(x0+1.58-715,-3.16*j,3.16,.073,.052,.063,'地面引导')
            if j%2==0 and i%2==0:paving.slab(x0-715,-3.16*j,.238,.238,.063,.069,'麻石')
    for x in (687,718,752,796):
        for j in range(8):
            paving.slab(x+.344*j-715,-8.031,.174,15.77,.065,.08,'水泥')
    detail=part(parent_collection)
    # The field photograph shows white dish lamps and low square tree wells.
    for i,x in enumerate(range(641,805,17)):
        if abs(x-675)<8:continue
        q=detail.local(x-715,-4.313)
        q.body((0,0),[(.059,.159),(.456,.158),(.63,.073),(4.29,.058)],'粉刷',10)
        q.body((0,0),[(4.26,.106),(4.441,.307),(4.493,.398),(4.548,.37)],'石英',12)
        q.body((0,0),[(4.546,.369),(4.61,.342),(4.658,.087)],'白釉',12)
    for i,(x,y) in enumerate([(640,-568),(653,-576),(646,-554),(667,-568),(681,-553),
                              (696,-552),(707,-554),(724,-552),(736,-553),(748,-553),
                              (766,-556),(779,-555),(789,-556),(799,-555),(798,-571),(803,-593)]):
        q=detail.local(x-715,y+547,i*.24)
        q.slab(0,0,2.111,2.111,.052,.153,'麻石')
        q.slab(0,0,1.932,1.932,.146,.282,'树篱')
        # Canopies supplied by the full-detail campus nursery.
    return [commit(mesh,caption,715,-547,source='华农官号 2020 年教四航拍图，树位与铺装推定') for mesh,caption in
            ((paving,'教四 ∙ 庭院方格铺地与树池'),(detail,'教四 ∙ 庭树与照明'))]
