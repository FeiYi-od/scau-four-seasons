# SPDX-License-Identifier: MIT
"""Measured-plan furniture families for Xiyuan. Dimensions in m, Z up."""
from math import sin, cos, pi, exp, hypot
from mathutils import Vector, Matrix
import bpy, random
import numpy as np

# sRGB, roughness, metallic. The cast plastic, steel and painted pieces
# deliberately have different highlight widths in the fluorescent light.
palette={
 'chrome':('B8BCB9',.255,.85),'inox':('AAAFAE',.32,.78),'silver':('B0ADA3',.38,.54),
 'shadow':('292B2A',.56,.16),'feet':('191A17',.75,0),'base':('333735',.32,.62),
 'oak':('C28C4B',.385,0),'maple':('E1BB88',.41,0),'walnut':('74381D',.32,0),
 'teal':('235F53',.39,0),'seam':('417C68',.42,0),'suede':('BCA585',.63,0),
 'piping':('D3BE9C',.55,0),'hide':('8E5037',.47,0),'gold':('CFA356',.255,.79),
 'opal':('EEE7D9',.26,0),'mint':('92C6CB',.19,0),'edge':('547F7B',.24,.15),
 'tableGreen':('78A959',.305,.04),
 'enamel':('4B933D',.28,.25),'shell':('E1D9BF',.33,0),'tangerine':('E6873F',.34,0),'sage':('839059',.37,0),
 'glass':('152A33',.145,.22),'lcd':('5EBEC7',.24,.18),'red':('BA2E22',.37,0),
 'porcelain':('F7F3ED',.19,0),'soy':('8B4120',.29,0),'leaf':('527631',.35,0),
 'pepper':('CB4930',.34,0),'chive':('89A541',.38,0),'egg':('FCBC42',.38,0),
 'tofu':('E8C17E',.38,0),'braise':('B8662D',.315,0),'rice':('F1E3BE',.52,0)}
def material(key):
    name='XY11 / '+key
    if name in bpy.data.materials:return bpy.data.materials[name]
    rgb,r,m=palette[key]
    color=tuple((i/255)**2.2 for i in bytes.fromhex(rgb))+(1.,)
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    mat.diffuse_color=color;mat.roughness=r;mat.metallic=m
    nt=mat.node_tree;bs=nt.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=color
    bs.inputs['Roughness'].default_value=r;bs.inputs['Metallic'].default_value=m
    if key in ('teal','suede','hide','oak','walnut','maple','inox','opal'):
        wood=key in ('oak','walnut','maple')
        def node(t,x,y):
            d=nt.nodes.new('ShaderNode'+t);d.location=(x,y);return d
        coord=node('TexCoord',-1160,150);scale=node('VectorMath',-950,150)
        scale.operation='MULTIPLY';scale.inputs[1].default_value=(12,1,6) if wood else (1,9,1) if key=='inox' else (1,1,1)
        noise=node('TexNoise',-740,150);noise.inputs['Scale'].default_value=4.5 if wood else 315
        noise.inputs['Detail'].default_value=3.0
        mix=node('MixRGB',-455,275)
        mix.inputs[1].default_value=tuple(k*(.65 if wood else .88) for k in color[:3])+(1.,)
        mix.inputs[2].default_value=tuple(min(1,k*(1.32 if wood else 1.11)) for k in color[:3])+(1.,)
        bump=node('Bump',-425,-100);bump.inputs['Strength'].default_value=.18
        bump.inputs['Distance'].default_value=.0015 if wood else .00046
        for a,i,b,j in [(coord,'Object',scale,0),(scale,0,noise,0),(noise,0,mix,0),(mix,0,bs,0),(noise,0,bump,'Height'),(bump,0,bs,'Normal')]:
            nt.links.new(a.outputs[i],b.inputs[j])
    if key=='lcd':
        bs.inputs['Emission Color'].default_value=color;bs.inputs['Emission Strength'].default_value=.92
    return mat

I=Matrix.Identity(4)
def pose(x,y,z=0,yaw=0):return Matrix.Translation((x,y,z))@Matrix.Rotation(yaw,4,'Z')
def circle(x,y,r,n=24):return [(x+r*cos(2*pi*i/n),y+r*sin(2*pi*i/n)) for i in range(n)]
def outline(w,d,r,n=4):
    a=w/2-r;b=d/2-r
    return [(x+r*cos(t),y+r*sin(t)) for k,(x,y) in enumerate(((a,b),(-a,b),(-a,-b),(a,-b)))
            for i in range(n+1) for t in [(k+i/n)*pi/2]]

class Builder:
    def __init__(self):
        self.v=[];self.faces=[];self.col=[];self.slots=[];self.smooth=[];self.M=I
    def verts(self,points):
        i=len(self.v)
        self.v.extend(tuple(self.M@Vector(p)) for p in points)
        return list(range(i,len(self.v)))
    def face(self,indices,mat,smooth=True):
        if mat not in self.slots:self.slots.append(mat)
        self.faces.append(indices);self.smooth.append(smooth);self.col.append(self.slots.index(mat))
    def loft(self,profiles,mat,cap=True,close=False):
        rings=[self.verts(p) for p in profiles]
        for a,b in zip(rings,rings[1:]+(rings[:1] if close else [])):
            for j in range(len(a)):self.face((a[j-1],a[j],b[j],b[j-1]),mat)
        if cap:
            self.face(rings[0][::-1],mat,False);self.face(rings[-1],mat,False)
    def box(self,x,y,z,w,d,h,mat,r=.006,e=.002,n=3):
        r=min(r,w*.486,d*.486);e=min(r*.9,e,h*.444)
        rings=[]
        for dz,t in [(0,e),(.28*e,.3*e),(e,0),(h-e,0),(h-.28*e,.3*e),(h,e)]:
            rings.append([(x+a,y+b,z+dz) for a,b in outline(w-2*t,d-2*t,r-t,n)])
        self.loft(rings,mat)
    def turn(self,x,y,profile,mat,n=28,**kw):
        self.loft([[(a,b,z) for a,b in circle(x,y,r,n)] for z,r in profile],mat,**kw)
    def tube(self,points,r,mat='chrome',n=12,closed=False):
        pts=list(map(Vector,points));rings=[];ref=None
        for i,p in enumerate(pts):
            f=(pts[(i+1)%len(pts)]-p).normalized() if closed or i<len(pts)-1 else None
            b=(p-pts[i-1]).normalized() if closed or i else None
            t=((b+f).normalized() if f and b else f or b)
            if ref is None:ref=Vector((0,0,1)) if abs(t.z)<.92 else Vector((1,0,0))
            v=t.cross(ref).normalized();ref=v.cross(t)
            rings.append([p+r*(a*ref+b*v) for a,b in circle(0,0,1,n)])
        self.loft(rings,mat,cap=not closed,close=closed)
    def rod(self,a,b,r,m='chrome',n=12):self.tube([a,b],r,m,n)
    def mesh(self,name):
        m=bpy.data.meshes.new(name);m.from_pydata(self.v,[],self.faces);m.update()
        for s in self.slots:m.materials.append(material(s))
        m.polygons.foreach_set('material_index',np.asarray(self.col,np.int32))
        m.polygons.foreach_set('use_smooth',np.asarray(self.smooth,bool))
        m.validate(verbose=False);m.update()
        return m

def label(b,x,y,z):
    b.box(x,y,z,.096,.143,.0013,'porcelain',.004,.0004)
    b.box(x,y+.051,z+.0013,.088,.03,.0006,'teal')
    for i in range(4):b.box(x,y-.028+i*.014,z+.0013,.074-.009*(i%3),.004,.0006,'edge',n=1)
def top(b,w,d,z,mat):
    b.box(0,0,z-.069,w-.14,d-.13,.036,'silver' if mat=='mint' else 'base')
    b.box(0,0,z-.046,w-.006,d-.006,.038,'edge' if mat=='mint' else 'maple' if mat=='oak' else 'shell',.028,.003,6)
    b.box(0,0,z-.039,w,d,.039,mat,.029,.005,6)
    if mat=='mint':b.box(0,0,z-.008,w+.002,d+.002,.009,mat,.029,.003,5)
    label(b,0,0,z+.001)
def pedestal(b,z,r=.274):
    b.turn(0,0,[(.005,r-.019),(.01,r),(.028,r),(.039,r-.015),(.043,.09),(.062,.07),(.079,.058),
         (z-.113,.058),(z-.087,.076),(z-.082,.18),(z-.063,.18)],'base',40)
    for h in [.047,z-.117]:b.turn(0,0,[(h,.074),(h+.009,.074)],'chrome')
def legs(b,x,y,h,mat):
    for i in [-x,x]:
        for j in [-y,y]:
            b.box(i,j,.014,.043,.043,h-.078,mat,.004)
            b.box(i,j,.002,.047,.047,.022,'feet')
            b.box(i,j,h-.116,.046,.046,.012,'inox')
        b.box(i,0,h-.117,.027,2*y,.051,mat)
    for j in [-y,y]:b.box(0,j,h-.114,2*x,.027,.05,mat)
def chair(b,x,y,angle=0,style='loose'):
    prev=b.M;b.M=prev@pose(x,y,0,angle)
    carved=style=='carved';wood=style in ('looseOak','carved','green')
    mat='walnut' if carved else 'oak' if wood else 'silver'
    for s in (-1,1):
        for t in (-1,1):
            p=(.185*s,.183*t,.031);q=(.165*s,.16*t,.404)
            b.rod((p[0],p[1],.003),p,.018,'feet')
            if wood:
                b.tube([p,(s*.18,t*.18,.114),q],.0195,mat)
                for z in (.087,.102,.35):b.rod((s*.18,t*.18,z),(s*.18,t*.18,z+.009),.021,mat if not carved else 'gold')
            else:b.box(p[0],p[1],.022,.028,.028,.401,'silver',.004)
        b.rod((s*.18,-.18,.179),(s*.18,.18,.179),.012,mat)
        b.box(.175*s,0,.368,.03,.38,.048,mat)
        if not wood:b.box(.185*s,.183,.395,.028,.028,.445,mat,.004)
    b.rod((-.18,.177,.202),(.18,.177,.202),.012,mat)
    b.box(0,0,.407,.421,.416,.047,'hide' if carved else 'teal' if style=='green' else 'oak' if wood else 'maple',.046,.012,6)
    if carved:
        b.box(0,.207,.478,.381,.055,.442,'hide',.026,.016)
        for s in [-1,1]:
            b.tube([(.17*s,.155,.392),(.195*s,.204,.524),(.2*s,.216,.805),(.182*s,.216,.911),
                    (.132*s,.222,.945),(.098*s,.217,.926),(0,.219,.964)],.024,'walnut',16)
            b.tube([(s*(.127+.032*cos(i*.31)),.196,.909+.033*sin(i*.31)) for i in range(21)],.009,'walnut')
        for r,m in [(.066,'walnut'),(.046,'gold')]:
            b.rod((0,.168,.921),(0,.208,.921),r,m,28)
        b.rod((0,.154,.921),(0,.172,.921),.034,'gold',24)
    elif wood:
        for j in range(-3,4):
            u=j*.057
            b.tube([(u,.156,.432),(u,.181,.563),(u,.211-u*u,.793)],.013 if abs(j)<3 else .021,mat)
        b.tube([(u,.21-u*u,.798-u*u*.27) for u in np.linspace(-.207,.207,17)],.033,mat,16)
    else:
        for z in [.535,.665,.793]:
            b.box(0,.184,z,.406,.028,.058,mat,.007,.004)
            for s in [-1,1]:b.rod((s*.181,.199,z+.029),(s*.181,.202,z+.029),.005,'chrome',10)
    b.M=prev


def shell(b,x,y,yaw,mat,tall):
    # Sweep a closed rolled lip around two smoothly interpolated surfaces.
    prev=b.M;b.M=prev@pose(x,y,0,yaw)
    knots=[(-.215,.451,.157),(-.202,.468,.19),(-.151,.461,.216),(.03,.441,.21),(.124,.453,.206),
           (.176,.488,.194),(.206,.56,.189),(.235,.741,.214),(.241,.81,.204),(.236,.846,.165)]
    if not tall:knots=knots[:6]+[(.202,.554,.213),(.227,.609,.212),(.224,.641,.174)]
    K=np.asarray(knots);values=[]
    for i in range(len(K)-1):
        a,c,d,f=K[max(i-1,0)],K[i],K[i+1],K[min(i+2,len(K)-1)]
        for t in (0,.25,.5,.75):
            values.append(c+.5*t*((d-a)+t*((2*a-5*c+4*d-f)+t*(-a+3*c-3*d+f))))
    values.append(K[-1])
    rows=[]
    for i,(v,z,r) in enumerate(values):
        dy,dz,_=values[min(len(values)-1,i+1)]-values[max(i-1,0)]
        norm=hypot(dy,dz);dy/=norm;dz/=norm
        def point(u,t):
            return (r*u,v-u*u*max(0,min(1,(v+.016)*4))*.061-t*dz,
                     z+(.018-.042*max(0,(i-len(values)+5)/4))*u*u+t*dy)
        across=[j/10 for j in range(-10,11)]
        ring=[point(u,.006) for u in across]+[point(1.023,0)]+[point(u,-.006) for u in reversed(across)]+[point(-1.023,0)]
        rows.append(ring)
    b.loft(rows,mat)
    for s in [-1,1]:
        b.rod((s*.132,-.132,.423),(s*.132,.135,.423),.011,'base')
        for t in [-1,1]:
            b.rod((s*.133,t*.106,.414),(s*.133,t*.106,.446),.018,'shadow')
            if tall:
                b.rod((.202*s,.207*t,.021),(.141*s,.127*t,.425),.011,'sage')
                b.rod((.203*s,.208*t,.002),(.201*s,.206*t,.032),.014,'feet')
        if tall:b.rod((-.145,.123*s,.415),(.145,.123*s,.415),.009,'base')
    b.M=prev
def row(b,k):
    third=k=='third';linked=k in ('row0','row1')
    if third:
        top(b,1.444,.782,.755,'tableGreen')
        b.box(0,0,.01,1.096,.479,.043,'enamel',.035,.005)
        for s in [-1,1]:
            b.box(.391*s,0,.05,.065,.302,.64,'enamel')
            b.box(.391*s,0,.68,.195,.439,.019,'enamel')
            for t in [-1,1]:shell(b,.366*t,.69*s,0 if s>0 else pi,'sage',True)
        b.box(.214,0,.755,.132,.083,.092,'maple')
        b.box(.214,0,.847,.061,.012,.003,'shadow')
    elif linked:
        top(b,.742,1.272,.758,'mint' if k=='row0' else 'shell')
        for s in [-1,1]:
            x=s*.625
            b.rod((-s*.165,0,.686),(x,0,.286),.038)
            b.rod((x,-.357,.287),(x,.357,.287),.023)
            for t in [-1,1]:
                path=[(x,t*(.357+.075*sin(a*pi/20)),.212+.075*cos(a*pi/20)) for a in range(11)]
                b.tube(path+[(x,t*.432,.019)],.023,'chrome',16)
                b.turn(x,t*.432,[(.001,.031),(.004,.035),(.02,.035),(.027,.028)],'feet',14)
                b.rod((x,t*.296,.286),(x,t*.296,.414),.027)
                b.box(x,t*.296,.399,.223,.302,.019,'inox')
                shell(b,x,t*.296,-s*pi/2,'shell' if k=='row0' else 'tangerine',False)
    else:
        second=k=='row2';oak=k=='oakSet'
        w,d,z=(.742,1.272,.758) if second else (.79,1.337,.778)
        top(b,w,d,z,'mint' if second else 'oak' if oak else 'opal')
        legs(b,.237 if second else .278,.539,z,'oak' if oak else 'inox')
        for s in [-1,1]:
            for t in [-1,1]:chair(b,s*(.669 if second else .604),t*d/4,-s*pi/2,'looseOak' if oak else 'loose')
def piping(b,x,y,z,w,d,r,m):
    b.tube([(x+u,y+v,z) for u,v in outline(w,d,r,6)],.0023,m,8,True)
def booth(b,padded):
    if padded:b.M=pose(0,0,0,pi/2)
    z=.764 if padded else .778
    top(b,.763 if padded else .751,1.247 if padded else 1.305,z,'mint' if padded else 'maple')
    if padded:
        for s in (-1,1):
            y=s*.472
            b.rod((0,y,.081),(0,y,z-.06),.031)
            for t in (-1,1):
                b.rod((0,y,.194),(.298*t,y,.038),.023)
                b.rod((.298*t,y,.003),(.298*t,y,.049),.033,'feet')
    else:pedestal(b,z)
    d=1.274 if padded else 1.461
    m='suede' if padded else 'teal';edge='piping' if padded else 'seam'
    for s in [-1,1]:
        b.box(.781*s,0,.015,.499,d-.112,.101,'shadow')
        b.box(.781*s,0,.089,.591,d,.321,'maple',.017,.004)
        b.box(1.03*s,0,.105,.095,d,.972,'maple',.021,.006)
        b.box(.773*s,0,.399,.525,d-.027,.088,m,.039,.032,6)
        for h in (.42,.467):piping(b,.773*s,0,h,.524,d-.027,.039,edge)
        b.box(.934*s,0,.467,.122,d-.037,.588,m,.041,.029,7)
        b.box(1.026*s,0,1.068,.112,d+.004,.019,'oak',.017,.005)
        if padded:
            # Draw the upholstery in at the 21 buttons, with a solid backing.
            rows=[]
            for j in range(49):
                z=.477+.561*j/48
                line=[]
                for i in range(89):
                    y=(i-44)*.01365
                    dz=min(abs(z-h) for h in (.591,.755,.918))
                    dy=min(abs(y-.16*a) for a in range(-3,4))
                    inset=.031*exp(-((dy/.036)**2+(dz/.038)**2))
                    line.append((s*(.84+inset),y,z))
                rows.append(b.verts(line))
            for a,c in zip(rows,rows[1:]):
                for j in range(1,len(a)):b.face((a[j-1],c[j-1],c[j],a[j])[::s],m)
            for i in range(-3,4):
                for z in (.591,.755,.918):b.rod((s*.863,i*.16,z),(s*.878,i*.16,z),.013,'suede')
            for y in [-.602,.602]:b.rod((s*.855,y,.475),(s*.855,y,1.038),.021,m)
            for z in [.48,1.027]:b.rod((s*.857,-.602,z),(s*.857,.602,z),.022,m)
        else:
            for y in (-d/2+.034,d/2-.034):
                b.rod((.891*s,y,.495),(.891*s,y,1.016),.003,edge)
            for z in [.518,1.019]:b.rod((s*.874,-d/2+.05,z),(s*.874,d/2-.05,z),.002,edge,8)
def arc(b):
    pedestal(b,.768,.318)
    b.turn(0,0,[(.71,.625),(.718,.642),(.756,.642),(.766,.636)],'maple',64)
    label(b,0,0,.767)
    # Continuous outer casing, raised kick panel, segmented padded back.
    for r,R,h,H,m in [(.8,1.14,.012,.139,'base'),(.739,1.18,.115,.407,'maple'),(1.103,1.18,.387,1.064,'maple'),(.738,1.126,.392,.49,'teal')]:
        b.loft([[(-v*cos(t),-v*sin(t),z) for v,z in [(r,h),(r,H),(R,H),(R,h)]] for t in np.linspace(0,pi,81)],m)
    for i in range(27):
        a=(i+.5)*pi/27
        b.M=pose(-1.049*cos(a),-1.049*sin(a),0,a-pi/2)
        b.box(0,0,.472,.119,.128,.571,'teal',.036,.027,6)
    b.M=I
    for s in [-1,1]:chair(b,s*.41,.79,-s*.35,'green')


def pan(b,k):
    # Drawn stainless bain-marie tray. Inner reveal, rim and sauce level.
    b.loft([[(u,v,h) for u,v in outline(w,d,.024,5)] for w,d,h in
        [(.18,.279,-.031),(.216,.325,.054),(.24,.35,.055),(.24,.35,.061),(.212,.321,.064),(.204,.312,.057),(.187,.298,.012)]],'chrome')
    foods=[('soy','braise','leaf'),('leaf','chive','pepper'),('egg','pepper','egg'),('rice','tofu','chive'),('braise','tofu','pepper')][k]
    b.box(0,0,.016,.193,.299,.028,foods[0],.021,.007)
    rng=random.Random(113+k)
    for i in range(62):
        x=rng.uniform(-.076,.076);y=rng.uniform(-.126,.126)
        h=.046+.019*exp(-65*(x*x+y*y))+rng.uniform(-.014,.012)
        b.M=pose(x,y,h,rng.uniform(-pi,pi))@Matrix.Rotation(rng.uniform(-.61,.61),4,'X')
        r=rng.uniform(.009,.022);m=rng.choice(foods if i%3 else foods[:2])
        b.turn(0,0,[(-.012,r*.73),(-.006,r),(r*.36,r*.88),(r*.59,r*.42)],m,7)
    b.M=pose(.061,-.091,.08,-.16)
    b.turn(0,0,[(-.012,.012),(.002,.031),(.009,.032),(.009,.03),(0,.024),(-.008,.01)],'inox',20)
    b.tube([(0,-.026,.007),(0,-.067,.024),(0,-.161,.041)],.005,'chrome',10)
def prep(b,k):
    b.turn(-.119,0,[(0,.131),(.009,.141),(.017,.143),(.211,.143),(.215,.151),(.222,.151),
        (.224,.135),(.23,.135),(.25,.073),(.255,.012)],'inox',40)
    b.turn(-.119,0,[(.254,.017),(.276,.015),(.277,.031),(.289,.029)],'feet')
    for s in [-1,1]:
        b.tube([(-.119+s*.133,y,z) for y,z in [(-.052,.16),(-.051,.18),(0,.191),(.051,.18),(.052,.16)]],.009)
    for i in range(5+3*k):
        h=i*.018
        b.turn(.151,-.04,[(h,.042),(h+.009,.042),(h+.023,.068),(h+.061,.095),(h+.068,.095),
              (h+.068,.09),(h+.043,.078),(h+.011,.041)],'porcelain',24)
    b.turn(.137,.14,[(0,.042),(.121,.042),(.124,.037),(.023,.037)],'inox',18)
    for i in range(9):
        t=i*2*pi/9
        b.rod((.137+.019*cos(t),.14+.018*sin(t),.046),(.137+.043*cos(t),.14+.046*sin(t),.23+.026*cos(t*3)),.004,'walnut',8)
def till(b):
    b.box(0,0,0,.138,.111,.019,'shadow',.024)
    b.turn(0,0,[(.017,.026),(.034,.018),(.127,.018)],'inox')
    b.M=pose(0,0,.155)@Matrix.Rotation(-.255,4,'X')
    b.box(0,0,-.079,.194,.062,.158,'base',.015,.008)
    for s in [-1,1]:
        b.box(0,.031*s,-.059,.172,.006,.118,'glass')
        b.box(0,.035*s,.011,.149,.004,.03,'lcd')
        for j in range(5):b.box((j-2)*.026,.035*s,-.04,.015,.004,.014,'red' if j==4 else 'silver')
def build(kind,variant):
    b=Builder()
    if kind in ('third','row0','row1','row2','oakSet','steelSet'):row(b,kind)
    elif kind in ('booth','padded'):booth(b,kind=='padded')
    elif kind in ('looseOak','loose','carved'):chair(b,0,0,0,kind)
    elif kind=='terraceSeat':
        top(b,.953,1.328,.771,'opal');pedestal(b,.771)
        for s in [-1,1]:
            b.box(1.005*s,0,.012,.538,1.414,.358,'maple',.02)
            b.box(.96*s,0,.35,.573,1.415,.106,'hide',.044,.035,6)
            piping(b,.96*s,0,.406,.572,1.414,.045,'piping')
            b.box(1.222*s,0,.341,.125,1.416,.604,'maple',.014)
            b.box(.982*s,.686,.302,.617,.056,.207,'oak')
            for i in range(8):
                b.box(1.144*s,(i-3.5)*.173,.46,.153,.172,.447,'suede',.038,.03,5)
        b.box(.218,-.49,.771,.174,.105,.127,'maple')
        b.box(.218,-.49,.898,.122,.017,.002,'shadow')
    elif kind=='arc':arc(b)
    elif kind=='pan':pan(b,variant)
    elif kind=='prep':prep(b,variant)
    elif kind=='till':till(b)
    else:extras(b,kind,variant)
    return b.mesh('XY11_'+kind+'_'+str(variant))


def extras(b,kind,k):
    if kind=='picnic':
        w=k*.001
        b.box(0,0,.718,w,.746,.033,'maple',.072,.005,7)
        label(b,w*.345,.25,.751)
        for s in (-1,1):
            b.box(0,.725*s,.424,w-.128,.278,.032,'maple',.093,.006,7)
            b.box(0,.725*s,.389,w-.303,.063,.039,'silver')
            b.box(0,.194*s,.681,w-.173,.054,.036,'inox')
            for t in (-1,1):
                u=t*(w/2-.239)
                path=[(.737,.016),(.737,.326)]+[(.667+.07*cos(i*pi/16),.326+.07*sin(i*pi/16)) for i in range(1,9)]
                path+=[(.161,.396)]+[(.161-.1*sin(i*pi/16),.496-.1*cos(i*pi/16)) for i in range(1,9)]+[(.061,.698)]
                b.tube([(u,s*v,z) for v,z in path],.022,'silver',18)
                b.turn(u,.737*s,[(0,.026),(.028,.026)],'feet')
                for v,z in [(.725,.407),(.178,.701)]:
                    b.box(u,v*s,z,.068,.213,.017,'inox')
                    for j in [-1,1]:b.rod((u,v*s+.079*j,z-.004),(u,v*s+.079*j,z+.005),.006,'chrome',8)
    elif kind=='roast':
        b.M=pose(0,0,0,.19*k-.17)@Matrix.Rotation(.055*(k-1),4,'Y')
        b.turn(0,0,[(0,.028),(.025,.062),(.093,.106),(.196,.113),(.282,.091),(.362,.056),
                    (.389,.039),(.433,.029),(.483,.017)],'braise',24)
        for s in [-1,1]:
            b.tube([(.052*s,.038,.272),(.104*s,.063,.235),(.101*s,.076,.127),(.049*s,.072,.075)],.022,'soy')
            b.tube([(.042*s,.018,.322),(.085*s,.041,.371),(.085*s,.028,.425),(.051*s,.016,.458)],.024,'braise')
        b.tube([(0,.017,.435),(0,-.029,.475),(0,-.018,.744),(0,.005,.775),(0,.042,.773),(0,.052,.731)],.005,'inox')
    elif kind=='drinks':
        for i in range(3):
            h=.129+.045*i
            b.turn(.103*(i-1),0,[(0,.032),(h,.046),(h+.006,.048),(h+.014,.044)],'porcelain',22)
            b.turn(.103*(i-1),0,[(.04,.037),(.091,.042)],'red' if k else 'soy',22)
            b.turn(.103*(i-1),0,[(h+.007,.049),(h+.018,.047)],'shadow',22)
    elif kind=='shelf':
        if k==1:
            for s in (-1,1):
                for i in range(8):
                    z=i*.021
                    b.turn(.145*s,0,[(z,.056),(z+.006,.06),(z+.03,.102),(z+.037,.109),
                           (z+.039,.104),(z+.011,.055)],'porcelain',24)
        elif k==2:
            for i in range(4):
                b.box(0,0,.038*i,.421,.204,.041,'inox',.025,.006)
                b.box(0,0,.038*i+.033,.434,.214,.008,'chrome',.025)
        else:
            for i in range(5):
                x=(i-2)*.102;h=.154+(i%3)*.031
                b.turn(x,0,[(0,.038),(.016,.043),(h-.04,.043),(h-.02,.024),(h,.022)],'soy' if i%2 else 'opal',18)
                b.turn(x,0,[(.043,.0435),(.098,.0435)],'red' if i%2 else 'teal',18)
                b.turn(x,0,[(h,.024),(h+.022,.024)],'red',18)
    elif kind=='fern':
        rand=random.Random(k)
        for clump in range(8):
            a=clump*2.4
            b.M=pose(.422*sin(a),.422*cos(a),0,a)
            for j in range(11):
                t=rand.random()*2*pi;h=rand.uniform(.09,.216);length=rand.uniform(.09,.217)
                last=None;mat=rand.choice(['leaf','chive','sage','teal'])
                for i in range(7):
                    f=i/6;x=f*length;z=h*(2*f-1.48*f*f)
                    w=.017*sin(pi*f)**.55+.0004
                    row=b.verts([(x*cos(t)+p*w*sin(t),x*sin(t)-p*w*cos(t),z-abs(p)*w*.31) for p in (-1,0,1)])
                    if last:
                        for n in (0,1):b.face((last[n],last[n+1],row[n+1],row[n]),mat)
                    last=row
    else:raise ValueError(kind)
