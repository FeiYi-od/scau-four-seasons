# SPDX-License-Identifier: GPL-3.0-only
"""Original cockpit meshes for the UH-1H / F-16C display models.
Optional atlas rebuild outside Blender: python cabin.py --atlas (Pillow).
"""
from pathlib import Path
from math import cos, sin, atan2, radians, pi, tau
import sys

ATLAS=Path(__file__).parent/'art'/'panel.png'

def draw_atlas():
    from PIL import Image, ImageDraw, ImageFont
    from functools import lru_cache
    @lru_cache(None)
    def font(size,mono=False):
        for f in (('consolab.ttf','DejaVuSansMono-Bold.ttf') if mono else ('arialbd.ttf','DejaVuSans-Bold.ttf')):
            try:return ImageFont.truetype(f,size)
            except OSError:pass
        return ImageFont.load_default(size)
    def label(x,y,msg,size,c='#d5dcd5',mono=False):
        d.text((x,y),str(msg),font=font(size,mono),anchor='mm',fill=c)
    def polar(a,r):
        return (256+sin(radians(a))*r,256-cos(radians(a))*r)
    def line(points,w=3,c='#dae3e3'):
        d.line(points,fill=c,width=w)
    def circ(r,c,w=2):
        d.ellipse((256-r,256-r,256+r,256+r),outline=c,width=w)
    out=Image.new('RGB',(4096,2048),'#0b1011')
    names=['AIRSPEED','ALT','ATT','HDG','VERTICAL','OIL PSI','RPM','TEMP','FUEL','N2 RPM','DC VOLTS','CLOCK','ROTOR','CRS','GAS PROD','AIRSPEED']
    units=['KNOTS','FEET','DEG','MAG','FT / MIN','x 10','PERCENT','C','LBS','x 10','V','UTC','x 10','NAV','x 10','KNOTS']
    amber,red,lime,cyan='#fac348','#ff5445','#86ef8a','#67e2db'
    for i in range(32):
        im=Image.new('RGB',(512,512),'#10181a')
        d=ImageDraw.Draw(im)
        if i<16:
            circ(249,'#34383a',9)
            if i==2:
                d.ellipse((43,43,469,469),'#865436')
                d.pieslice((43,43,469,469),180,360,'#407898')
                for t in range(-5,6):
                    w=212 if t==0 else 66 if t%2==0 else 35
                    y=256+t*30
                    line([(256-w,y),(256+w,y)],4)
                    if t and not t%2:
                        for x in (168,344):label(x,y,abs(t)*5,19)
                for x in (1,-1):
                    line([(256+x*u,256+v) for u,v in [(170,0),(51,0),(51,22),(27,22)]],14,'#172027')
                    line([(256+x*u,256+v) for u,v in [(170,0),(51,0),(51,22),(27,22)]],6,amber)
                d.ellipse((248,248,264,264),amber)
                for t in [-60,-45,-30,-20,-10,0,10,20,30,45,60]:
                    line([polar(t,211),polar(t,239 if t%30==0 else 226)],6)
                d.polygon([(242,76),(270,76),(256,45)],amber)
            elif i in (3,13):
                for t in range(72):
                    line([polar(t*5,227),polar(t*5,200 if t%6==0 else 212)],5)
                    if not t%6:label(*polar(t*5,172),['N','3','6','E','12','15','S','21','24','W','30','33'][t//6],36)
                for x in range(-3,4):d.ellipse((251+x*33,251,261+x*33,261),'#e2eae4')
                line([(256,155),(256,355)],9,amber)
                line([(178,242),(334,242)],9,amber)
                line([(220,326),(292,326)],9,amber)
                line([polar(25,128),polar(205,126)],6,cyan)
                d.polygon([polar(25,155),polar(18,112),polar(32,112)],cyan)
                d.polygon([(240,12),(272,12),(256,35)],amber)
            else:
                full=i in (1,11)
                n=10 if i==1 else 12 if i==11 else 9 if i==0 else 8 if i==15 else 10
                def angle(t):return t*360 if full else -138+276*t
                if not full:
                    for a,b,c in [(.17,.69,'#75c497'),(.69,.83,amber),(.84,.97,red)]:
                        d.arc((23,23,489,489),angle(a)-90,angle(b)-90,fill=c,width=11)
                for t in range(5*n+(0 if full else 1)):
                    a=angle(t/(5*n))
                    line([polar(a,219),polar(a,187 if t%5==0 else 205)],6 if not t%5 else 3)
                    if not t%5:
                        k=t//5
                        v=(k or 12) if i==11 else k*(20 if i==0 else 100 if i==15 else 10 if i in (6,7,8) else 1)
                        label(*polar(a,155),v,30 if i in (0,15) else 37)
                label(256,187,names[i],25)
                label(256,321,units[i],22)
                if i==1:
                    d.rectangle((184,340,328,374),'#050909','#aaa79e',2)
                    label(256,357,'10 13',26,'#f1ebdb',True)
                elif not full:label(256,422,'U.S.',20,'#999f96')
        elif i in (16,17):
            d.rectangle((0,0,511,511),'#081519')
            for x,s in zip(range(53,500,101),['NAV',' 1 ','MAP','DATA','CNTL'] if i==16 else ['ENG','SYS','FUEL','TEMP','STAT']):
                label(x,26,s,23,lime,True)
            if i==16:
                for j in range(4):
                    line([(x,130+65*j+24*sin(.03*x+j)) for x in range(0,512,3)],2,'#194335')
                for r in (74,145,207):circ(r,'#326658',2)
                line([(43,388),(114,306),(177,306),(256,214),(290,113),(425,93)],4,cyan)
                for x,y in ((114,306),(177,306),(256,214),(290,113),(425,93)):
                    d.polygon([(x-7,y),(x,y-7),(x+7,y),(x,y+7)],outline='#c8ffff',width=3)
                d.polygon([(256,228),(245,277),(256,268),(267,277)],lime)
                label(83,69,'N  023',24,lime,True)
                label(388,414,'SCAU',24,lime,True)
            else:
                label(250,77,'ENGINE   STATUS',29,lime,True)
                for j,(s,v) in enumerate([('RPM',76),('FUEL',93),('NOZ',46),('OIL',68),('HYD',95),('TEMP',64)]):
                    h=139+j*54
                    label(68,h,s,23,lime,True)
                    d.rectangle((135,h-9,378,h+9),outline='#79bf9f',width=2)
                    d.rectangle((135,h-9,135+v*2.43,h+9),fill=cyan if j==1 else lime)
                    line([(355,h-15),(355,h+15)],3,amber)
                    label(444,h,v,24,lime,True)
            label(256,483,'SWAP   FLCS   HSD   DTE   TEST',23,lime,True)
        elif i==18:
            d.rectangle((0,0,511,511),'#30363a')
            for y,row in enumerate(['COM1 IFF LIST COM2','1 2 3 RTN','4 5 6 ENTR','7 8 9 RCL','DRIFT 0 WARN SEQ']):
                for x,s in enumerate(row.split()):
                    u,v=64+128*x,53+101*y
                    d.rounded_rectangle((u-52,v-40,u+52,v+40),8,'#101213','#778687',3)
                    label(u,v,s,28 if len(s)>1 else 45)
        elif i==19:
            for j,s in enumerate(['UHF   225.000    STPT  01','VHF   121.500     12:24:36','M 1    0000      T  001X']):
                label(256,85+162*j,s,30,lime,True)
        elif i==20:
            for y,row in enumerate(['FUEL ENG AUX','RPM GEN BATT','OIL CHIP TEMP','PUMP HYD PITOT','PWR MAIN LOW']):
                for x,s in enumerate(row.split()):
                    u,v=86+169*x,52+101*y
                    on=(x+y*3 in (1,4,8))
                    d.rectangle((u-78,v-45,u+78,v+45),'#aa5520' if on else '#262f31','#696c68',3)
                    label(u,v,s,34,'#ffe1a9' if on else '#a0a4a9')
        elif i in (21,22,23,24):
            label(256,50,['COMM   1','VHF  NAV','UHF  PRESET','TRANSPONDER'][i-21],45)
            d.rectangle((26,115,486,333),'#071210','#616966',5)
            label(256,223,['121.500','108.300','225.000','1 2 0 0'][i-21],98,amber if i%2 else lime,True)
            label(256,427,'VOL    TEST     SET    PWR',28)
        else:
            label(256,69,['CAUTION','FLIGHT','AUDIO','LIGHTS','HYD','ELEC','CABIN'][i-25],53)
            line([(24,136),(488,136)],5)
            for y in (203,437):
                label(256,y,'OFF      AUTO       ON',28)
            line([(25,255),(25,351),(488,351),(488,255)],4)
        out.paste(im,((i%8)*512,(i//8)*512))
    ATLAS.parent.mkdir(exist_ok=True)
    out.save(ATLAS)

if __name__=='__main__' and '--atlas' in sys.argv:
    draw_atlas()
    sys.exit(0)

import bpy
from mathutils import Vector as V, Matrix as M
from forge import mat,node,custom

from huey import Surface as Mesh, palette

X,Y,Z=V((1,0,0)),V((0,1,0)),V((0,0,1))
K='black';N='navy';D='dial';G='slate';S='steel';W='white';H='haze';R='rubber'
def ry(a):return M.Rotation(a,3,'Y')
def rx(a):return M.Rotation(a,3,'X')
def rz(a):return M.Rotation(a,3,'Z')


class Instruments:
    """Pack cockpit graphics as one set of UVs per cabin."""
    def __init__(self):
        self.v=[];self.f=[];self.uv=[]
        custom('ledPointer','E5EFD8',.04,.47)

    def face(self,index,p,w,h,A=None,round_face=False):
        ctr=V(p)
        A=M.Identity(3) if A is None else A
        n=40 if round_face else 4
        self.f.append(tuple(range(len(self.v),len(self.v)+n)))
        points=[(cos(i*tau/n),sin(i*tau/n)) for i in range(n)] if round_face else [
            (-1,-1),(1,-1),(1,1),(-1,1)]
        for u,v in points:
            self.v.append(ctr+A@V((0,-u*w/2,v*h/2)))
            self.uv.append(((index%8+.5+.491*u)/8,1-(index//8+.5-.491*v)/4))

    def finish(self,name,parent):
        m=bpy.data.materials.get('AV_Panel')
        if not m:
            m=bpy.data.materials.new('AV_Panel')
            m.use_nodes=True
            p=m.node_tree.nodes.get('Principled BSDF')
            t=m.node_tree.nodes.new('ShaderNodeTexImage')
            t.image=bpy.data.images.load(str(ATLAS))
            t.image.pack()
            t.location.x=-390
            p.inputs['Roughness'].default_value=.52
            m.node_tree.links.new(t.outputs[0],p.inputs['Base Color'])
            m.node_tree.links.new(t.outputs[0],p.inputs['Emission Color'])
            p.inputs['Emission Strength'].default_value=.52
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(self.v,[],self.f)
        mesh.materials.append(m)
        uv=mesh.uv_layers.new(name='FlightDeck')
        uv.data.foreach_set('uv',[v for u in self.uv for v in u])
        mesh.update()
        return node(name,parent,mesh=mesh)


def _dial(b,art,parent,x,y,z,r,i,a=27,name=None):
    # Recessed instrument, stepped bezel and individually mounted pointer.
    def c(t,length,f,k,n=36):
        b.cyl(x-t*r,y,z,length*r,r*f,k,n,X)
    b.box(x-.016*r,y,z,.095*r,2.17*r,2.17*r,'tire',.035*r)
    c(.072,.15,1.035,K)
    c(.129,.06,.984,G)
    c(.160,.05,.948,D)
    c(.181,.016,.907,K)
    art.face(i,(x-.191*r,y,z),1.796*r,1.796*r,None,True)
    for j in (-1,1):
        for k in (-1,1):
            b.cyl(x-.087*r,y+r*j*.914,z+r*k*.914,.055*r,r*.061,S,8,X)
            b.box(x-.119*r,y+r*j*.914,z+r*k*.914,.012*r,r*.092,r*.016,K,0,rx(j*k*.63))
    if i in (2,3,13):return
    o=V((x-.23*r,y,z))
    q=Mesh() if name else b
    A=rx(0 if name else radians(a))
    center=V((0,0,0)) if name else o
    tip=[(-.049,-.19),(.049,-.19),(.045,.36),(.031,.76),(0,.824),(-.031,.76),(-.045,.36)]
    q.loft([[center+A@V((u*r,t*r,v*r)) for t,v in tip] for u in (-.019,.019)],'ledPointer')
    q.box(*(center+A@V((-.021*r,0,.713*r))),.011*r,.052*r,.171*r,'ledAmber' if i in (6,8,12) else 'ledPointer',0,A)
    c(.258,.126,.111,'tire',20)
    c(.322,.02,.059,S,10)
    if name:
        ob=q.finish(name,parent);ob.location=o;ob.rotation_euler.x=radians(a)


def _panel(b,art,x,y,z,w,h,i,angle=0,controls='bank'):
    # Angled equipment panel with raised toggles, rotary caps and legends.
    A=ry(angle)
    def p(t,u,v):return V((x,y,z))+A@V((-t,-u,v))
    def box(t,u,v,d,a,c,k,r=0):
        b.box(*p(t,u,v),d,a,c,k,r,A)
    def cyl(t,u,v,d,r,k,n=12):
        b.cyl(*p(t,u,v),d,r,k,n,A@X)
    box(-.008,0,0,.016,w,h,'tire',.003)
    box(.001,0,0,.004,w-.008,h-.008,K)
    art.face(i,p(.0037,0,0),w-.014,h-.014,A)
    for side in (-1,1):
        for end in (-1,1):
            cyl(.004,side*(w/2-.005),end*(h/2-.005),.002,.0028,S,6)
    if controls=='none':return
    if controls=='mfd':
        for side in (-1,1):
            for j in range(5):
                a=(j-2)*.167
                for u,v in ((side*.507,a),(a,side*.507)):
                    box(.003,u*w,v*h,.012,.016,.014,G,.002)
                    box(.010,u*w,v*h,.003,.012,.009,H,.001)
            for end in (-1,1):
                cyl(.008,side*w*.479,end*h*.479,.017,.009,'seat')
                cyl(.017,side*w*.479,end*h*.479,.004,.008,G)
    elif controls=='radio':
        for j in (-1,1):
            u=j*w*.416
            cyl(.010,u,0,.017,.011,'tire',16)
            cyl(.019,u,0,.005,.008,G,10)
            box(.022,u,.004,.002,.001,.007,W)
    elif controls=='keys':
        for j in range(5):
            for k in range(4):
                v=(2-j)*(h-.014)/5
                u=(k-1.5)*(w-.014)/4
                box(.006,u,v,.006,(w-.014)*.204,(h-.014)*.159,G,.002)
                # Individual raised keycaps use the same printed glyphs.
                f0=len(art.uv)
                art.face(18,p(.0095,u,v),(w-.014)*.195,(h-.014)*.157,A)
                for idx in range(f0,f0+4):
                    U,Vv=art.uv[idx]
                    du,dv=U*8-2.5,(Vv-1)*4+2.5
                    art.uv[idx]=((2.5+du*.20+(k-1.5)/4)/8,1-(2.5-dv*.16+(j-2)/5)/4)
    else:
        for j in (-1,0,1):
            u=j*w*.31; v=-h*.083
            cyl(.006,u,v,.006,.008,S,8)
            if j or i%2:
                b.rod(p(.009,u,v),p(.027,u,v+(1 if j<=0 else -1)*.007),.0025,H,8,.0036)
            else:
                cyl(.013,u,v,.016,.009,'tire',12)
                box(.022,u,v,.002,.002,.013,W)


def _grip(b,x,y,z):
    # Moulded palm swell, thumb rest, hat switch and trigger.
    b.rod((x,y,z),(x-.024,y,z+.110),.020,K,20,.026)
    for j in range(5):
        b.cyl(x-.004-j*.0035,y,z+.011+j*.016,.009,.022+j*.0008,R,14,ry(-.21)@Z)
    b.box(x-.023,y,z+.128,.068,.066,.065,'seat',.013,ry(-.18))
    b.box(x+.006,y,z+.094,.011,.036,.036,'red',.004,ry(.26))
    b.cyl(x-.021,y+.016,z+.161,.017,.012,'red',16)
    b.cyl(x-.014,y-.014,z+.158,.019,.010,G,12)
    b.cyl(x-.053,y-.010,z+.126,.016,.014,'tire',12,X)
    b.cyl(x-.061,y-.010,z+.126,.006,.010,H,8,X)
    b.cyl(x-.053,y+.015,z+.137,.012,.008,'ledAmber',12,X)


def _pedals(b,x,y,z,span):
    for j in (-1,1):
        v=y+j*span
        b.rod((x+.052,v,z-.09),(x,v,z+.015),.013,G,12)
        b.cyl(x,v,z,.114,.015,S,14,Y)
        b.box(x-.011,v,z+.021,.016,.104,.11,'pad',.005,ry(.33))
        for i in range(6):
            u=.014*i-.034
            b.box(x-.023+u*.34,v,z+.021+u,.007,.092,.006,'tire',.001,ry(.33))


def _web(b,points,w,color):
    # Continuous cloth strip with a small but real edge thickness.
    p=list(map(V,points))
    rows=[]
    for j,o in enumerate(p):
        d=(p[min(j+1,len(p)-1)]-p[max(0,j-1)]).normalized()
        t=d.cross(Y).normalized(); u=t.cross(d)
        rows.append([o+u*a*w+t*v*.002 for a,v in [(-.5,-1),(.5,-1),(.5,1),(-.5,1)]])
    b.loft(rows,color)


def _pilot(b,x,y,z,fighter=False):
    # Anchor is the back edge of the seat cushion. Cockpit shells share no people.
    tilt=-.385 if fighter else -.105
    A=ry(tilt)
    def at(u,v,w):return V((x,y,z))+A@V((u,v,w))
    shell='seat' if fighter else 'olive'
    pad='fabric' if fighter else 'slate'
    height=.94 if fighter else .86
    b.box(x+.177,y,z-.067,.465,.475,.091,shell,.019)
    b.box(x+.205,y,z+.012,.408,.441,.089,pad,.033,ry(.055))
    b.box(*at(-.037,0,.412),.085,.457,.839,shell,.018,A)
    for j in range(5):
        b.box(*at(.032,0,.122+j*.107),.075,.400,.116,pad,.025,A)
    b.box(*at(-.02,0,height-.125),.158,.32,.243,shell,.026,A)
    b.box(*at(.061,0,height-.121),.071,.286,.199,'seat',.022,A)
    for s in (-1,1):
        b.box(*at(-.034,s*.214,.386),.096,.038,.723,'slate',.011,A)
        b.box(*at(.065,s*.203,.292),.101,.050,.412,shell,.019,A)
        for h in (.072,.293,.514,.704):
            b.cyl(*at(.018,s*.214,h),.018,.008,S,10,A@X)
        color='haze' if fighter else 'canvas'
        _web(b,[at(-.059,s*.151,.600),at(.079,s*.138,.643),
                at(.09,s*.120,.506),at(.085,s*.093,.194),at(.096,s*.085,.077),
                (x+.212,y+s*.027,z+.077)],.047,color)
        b.box(*at(.091,s*.11,.419),.013,.065,.056,S,.003,A)
        b.box(*at(.101,s*.11,.419),.01,.048,.034,color,.001,A)
        _web(b,[(x+.125,y+s*.236,z-.042),(x+.131,y+s*.217,z+.053),
                (x+.161,y+s*.165,z+.075),(x+.207,y+s*.025,z+.080)],.045,color)
    b.cyl(x+.209,y,z+.086,.021,.037,'steel',16)
    b.cyl(x+.209,y,z+.099,.011,.023,'tire',16)
    b.box(x+.213,y,z+.107,.012,.044,.007,'red',.002)
    if fighter:
        for j in (-1,1):
            b.box(*at(-.031,j*.177,.802),.111,.053,.204,'tire',.018,A)
            b.box(*at(.016,j*.179,.812),.018,.055,.092,'yellow',.003,A)
            for k in range(3):
                b.box(*at(.027,j*.179,.785+k*.024),.005,.052,.009,K,0,A)
        b.tube([(x+.400,y-.06,z+.025),(x+.406,y-.053,z+.081),(x+.406,y+.053,z+.081),(x+.4,y+.06,z+.025)],.009,'yellow')
        for j in range(5):
            b.cyl(x+.406,y+.021*(j-2),z+.081,.010,.0095,'tire',12,Y)


def _hud(b,parent):
    # Laminated glass combiner and carrier, no targeting overlay.
    glass=Mesh()
    x=3.132
    hull=[(-.116,2.820),(-.116,3.031),(-.092,3.067),(.092,3.067),(.116,3.031),(.116,2.820)]
    glass.loft([[(x+.215*(v-2.827)+t,u,v) for u,v in hull[::-1]] for t in (-.003,.003)],'hud')
    glass.finish('F16_HUD_Glass',parent)
    b.box(x+.028,0,2.802,.226,.257,.038,K,.008)
    b.cyl(x+.075,0,2.822,.010,.063,'glass',36)
    b.cyl(x+.075,0,2.827,.002,.046,'optic',36)
    for s in (-1,1):
        y=s*.119
        b.box(x+.045,y,2.871,.150,.026,.131,'seat',.011,ry(.20))
        b.box(x+.024,y,2.953,.055,.018,.190,K,.006,ry(.215))
        b.rod((x+.035,y,2.960),(x+.045,y,3.031),.009,G)
        b.tube([(x+.016,y,2.988),(x+.029,y,3.035),(x+.043,y*.795,3.071)],.0045,K)
        for j in (0,1):
            b.cyl(x-.038+j*.025,y,2.831+j*.062,.014,.006,H,12,X)
    # Thin luminous reference bars, flight-path datum and bank marks.
    g=Mesh()
    # Faint masking behind the luminous reticle keeps it readable against sky.
    custom('ledCue','54FF79',.01,.76)
    def point(u,v,offset=.008):
        z=2.960+v
        return (x+.215*(z-2.827)-offset,u,z)
    def bar(u,v,a,c):
        g.rod(point(u,v,.005),point(a,c,.005),.00136,'display',6)
        g.rod(point(u,v),point(a,c),.00090,'ledCue',6)
    for s in (-1,1):
        bar(s*.008,0,s*.024,0)
        for j in range(-2,3):
            v=j*.030
            bar(s*.034,v,s*(.084 if j==0 else .066),v)
            bar(s*.066,v,s*.066,v-.003)
        for j in range(6):
            bar(s*.095,.048-.012*j,s*(.086 if j%3==0 else .091),.048-.012*j)
        for j in range(5):
            u=s*(.019*j+.009)
            bar(u,.083,u,.079)
    for offset,radius,ink in [(.005,.00143,'display'),(.008,.00093,'ledCue')]:
        g.tube([point(cos(i*tau/20)*.008,sin(i*tau/20)*.008,offset) for i in range(21)],radius,ink,6)
    bar(0,.008,0,.014)
    g.finish('F16_FlightReference',parent)


def falcon(parent):
    palette()
    b=Mesh()
    art=Instruments()
    b.box(2.854,0,1.804,2.648,.895,.024,'tire')
    b.box(1.562,0,2.194,.073,.928,.763,'seat')
    b.box(3.796,0,2.176,.746,.894,.738,'seat',.016)
    for s in (-1,1):
        b.box(2.835,s*.462,2.185,2.606,.038,.775,G)
        b.box(2.78,s*.448,2.558,2.462,.047,.037,'tire',.006)
        b.box(2.558,s*.353,2.055,1.726,.212,.584,G,.012)
        b.box(2.581,s*.351,2.355,1.450,.211,.014,K)
        b.box(2.817,s*.428,2.463,.820,.033,.171,'seat',.007)
        b.rod((1.917,s*.236,2.19),(2.094,s*.236,2.656),.025,G)
        b.box(2.288,s*.212,2.458,.073,.040,1.061,G,.009,ry(-.388))
        for j in range(9):
            b.cyl(1.922+.212*j,s*.439,2.578,.006,.006,H,8)
        for j,x in enumerate((2.09,2.20,2.31,2.42,2.53,2.64,2.971,3.08)):
            _panel(b,art,x,s*.347,2.367,.170,.103,25+j%7,pi/2)
        for j in range(2):
            b.tube([(2.08+.075*j,s*.256,2.38),(2.18+.07*j,s*.254,2.53),
                    (2.268+.06*j,s*.263,2.534),(2.374+.06*j,s*.278,2.396)],.006,K)
        b.box(2.430,s*.413,2.486,.172,.043,.024,'yellow',.006)
        for j in range(5):b.box(2.37+j*.03,s*.413,2.5,.014,.039,.004,K,0,rz(-.32))
    b.box(2.478,0,1.994,.688,.463,.363,'seat',.023)
    b.box(1.805,0,2.343,.498,.724,.497,K,.014)
    for j in range(11):b.box(1.8,.045*(j-5),2.598,.278,.016,.015,G,.003)
    _pilot(b,2.553,0,2.136,True)
    _pedals(b,3.244,0,1.962,.122)
    # Large hinged throttle and a short-travel side stick.
    for s in (-1,1):
        b.box(2.814,s*.342,2.38,.188,.126,.040,'seat',.01)
        for j in range(8):b.box(2.751+j*.018,s*.407,2.393,.005,.014,.008,W)
    b.cyl(2.819,-.335,2.414,.044,.045,'rubber',24)
    q=Mesh()
    q.cyl(0,0,.022,.075,.020,'tire',16)
    _grip(q,0,0,.048)
    q.finish('F16_Stick',parent).location=(2.819,-.335,2.416)
    q=Mesh()
    q.rod((0,0,0),(-.014,0,.092),.018,G)
    q.box(-.022,0,.106,.093,.124,.060,K,.018)
    q.cyl(-.048,-.061,.104,.018,.025,G,14,Y)
    q.cyl(-.033,.012,.136,.011,.009,'red')
    for i in (-1,1):q.box(-.062,i*.022,.130,.021,.015,.020,H,.003)
    q.finish('F16_Throttle',parent).location=(2.779,.336,2.384)
    # Cowl and instrument stack. The primary display remains below the eye.
    b.box(3.343,0,2.467,.446,.877,.335,'seat',.028)
    b.box(3.149,0,2.519,.081,.801,.315,G,.016)
    b.box(3.172,0,2.682,.226,.685,.043,K,.013)
    b.box(3.308,0,2.682,.402,.298,.195,'tire',.023)
    b.box(3.606,0,2.608,.405,.495,.108,'seat',.017,ry(.157))
    for s in (-1,1):
        b.box(3.129,s*.196,2.519,.081,.213,.235,'tire',.009)
        _panel(b,art,3.084,s*.196,2.518,.183,.183,16 if s>0 else 17,0,'mfd')
        b.box(3.219,s*.336,2.644,.245,.124,.047,K,.010,rx(s*-.38))
        b.box(3.18,s*.134,2.732,.246,.054,.129,'seat',.009)
        b.box(3.103,s*.191,2.381,.058,.198,.036,'tire',.004)
        for j in range(8):
            b.box(3.070,s*.191+.022*(j-3.5),2.381,.012,.015,.020,'ledAmber' if j==4 else G,.002)
        for j in range(3):_dial(b,art,parent,3.101,s*.356,2.410+j*.079,.033,(5+j if s<0 else 10+j),-50+j*51)
    b.box(3.092,0,2.701,.056,.173,.154,K,.006)
    _panel(b,art,3.061,0,2.702,.166,.147,18,0,'keys')
    _panel(b,art,3.054,-.213,2.676,.156,.058,19,0,'none')
    _panel(b,art,3.054,.213,2.671,.157,.062,20,0,'none')
    for y,z,i,a,name in [(.043,2.550,15,-68,'F16_Airspeed'),(-.043,2.550,1,75,'F16_Altimeter'),
                         (.043,2.463,2,0,None),(-.043,2.463,3,0,None),
                         (.043,2.387,4,27,None),(-.043,2.387,11,-28,None)]:
        _dial(b,art,parent,3.102,y,z,.037,i,a,name)
    _hud(b,parent)
    b.finish('F16_Interior',parent)
    art.finish('F16_Instruments',parent)



def _troop_row(b,x,s):
    # Four canvas slings on folding tubular supports. Both doorways remain open.
    def p(a,y,z):return V((x+s*a,y,z))
    color='fabric'
    for a,z in ((.02,1.091),(.422,1.091),(.016,1.631)):
        b.cyl(x+s*a,0,z,1.989,.015,'pipe',14,Y)
    for i in range(5):
        y=.489*(i-2)
        b.rod(p(.025,y,.794),p(.017,y,1.629),.014,'case')
        b.rod(p(.422,y,1.092),p(.43,y,.795),.013,'gun')
        b.rod(p(.018,y,.833),p(.378,y,1.083),.009,'pipe')
        for a in (.02,.43):
            b.box(*p(a,y,.796),.10,.051,.020,'case',.004)
            b.cyl(*p(a+.029,y,.812),.012,.008,S,8)
            b.cyl(*p(a,y,1.092),.031,.025,'case',16,Y)
        b.rod(p(.020,y,1.09),p(.427,y,1.09),.014,'gun')
        b.cyl(*p(.018,y,1.63),.035,.020,'tire',12,Y)
    for i in range(4):
        y=.489*(i-1.5)
        # Slight sag in both the backrest and cushion under tension.
        path=[(.017,1.634),(.048,1.54),(.049,1.314),(.052,1.214),(.081,1.115),
              (.149,1.096),(.234,1.088),(.341,1.092),(.424,1.105)]
        b.tube([p(a,y,z) for a,z in path],.004,'fabric')
        for k in (-1,1):
            b.tube([p(a,y+k*.219,z) for a,z in path],.007,'canvas')
        for (u,z),(v,t) in zip(path,path[1:]):
            b.box(*p((u+v)/2,y,(z+t)/2),((v-u)**2+(t-z)**2)**.5+.006,.433,.010,color,
                   0,ry(-atan2(t-z,(v-u)*s)))
        for j in (-1,0,1):
            b.cyl(*p(.016,y+j*.165,1.63),.048,.024,color,14,Y)
            b.cyl(*p(.421,y+j*.165,1.09),.055,.023,color,14,Y)
        b.box(*p(.056,y,1.489),.014,.387,.050,'olive')
        for k in (-1,1):
            _web(b,[p(.015,y+k*.221,1.072),p(.151,y+k*.177,1.115),
                    p(.22,y+k*.124,1.111),p(.273,y+k*.063,1.113)],.047,'seat')
            b.box(*p(.268,y+k*.062,1.120),.065,.049,.011,S,.005,rz(-k*s*.87))
            b.box(*p(.268,y+k*.062,1.127),.031,.029,.009,'tire',.003,rz(-k*s*.87))
        b.box(*p(.061,y,1.49),.009,.052,.027,'canvas')


def _huey_lining(b):
    # Flush deck strips and recessed cargo lashings.
    b.box(.521,0,.779,4.018,2.185,.012,'case')
    b.slab([(2.52,-1.088),(2.91,-.88),(3.129,-.677),(3.129,.677),(2.91,.88),(2.52,1.088)],.762,.023,'case')
    for j in range(7):
        y=(j-3)*.301
        b.box(.55,y,.786,3.89,.033,.004,'gun')
        b.box(.55,y,.788,3.88,.017,.002,'pipe')
        for x in (-1.151,-.635,-.111,.417,.909,1.612,2.239):
            b.cyl(x,y,.788,.004,.026,'gun',12)
            b.cyl(x,y,.792,.005,.015,'dark',12)
            b.cyl(x,y,.796,.012,.004,H,8,Y)
    for s in (-1,1):
        b.box(-.467,s*1.077,.790,1.889,.039,.009,'pipe',.002)
        for j in range(11):
            b.box(-1.31+j*.17,s*1.077,.796,.072,.030,.005,'black')
    # Bulkhead, overhead acoustic insulation, hat channels, tie points.
    b.box(-1.424,0,1.503,.027,2.174,1.411,'case')
    b.box(-.019,0,2.211,2.876,2.075,.015,'case')
    for j in range(6):
        y=.347*(j-2.5)
        for k in range(3):
            z=1.088+.43*k
            b.box(-1.398,y,z,.044,.337,.42,'fabric',.020)
            for s in (-1,1):
                b.rod((-1.371,y-.14,z-s*.177),(-1.371,y+.14,z+s*.177),.0036,'olive',6)
            b.cyl(-1.366,y,z,.008,.012,'case',10,X)
        for k in range(7):
            x=-1.201+.397*k
            b.box(x,y,2.196,.384,.338,.026,'fabric',.012)
            for s in (-1,1):
                b.rod((x-.157,y-.131*s,2.182),(x+.157,y+.131*s,2.182),.0034,'olive',6)
            b.cyl(x,y,2.179,.007,.010,'case',8)
    for x in (-1.401,-.605,.190,.983,1.402):
        b.box(x,0,2.183,.051,2.145,.039,'gun',.007)
        for j in range(13):
            b.cyl(x,.156*(j-6),2.16,.010,.007,'pipe',6)
    for s in (-1,1):
        b.box(.458,s*1.025,2.173,3.886,.119,.059,'case',.012)
        b.box(-.018,s*.699,2.155,2.719,.055,.037,'gun',.008)
        for x in (-.915,-.135,.654):
            b.tube([(x+u,s*.70,z) for u,z in [(-.12,2.173),(-.12,2.078),(-.10,2.058),(.10,2.058),(.12,2.078),(.12,2.173)]],.012,'tire')
            b.box(x,s*.91,2.141,.170,.076,.028,'gun',.005)
            b.box(x,s*.91,2.127,.135,.046,.012,'lamp',.003)
        for x in (-1.357,1.160):
            b.tube([(x,s*.991,1.183),(x,s*1.008,1.744),(x,s*1.013,2.161)],.011,'gun')
    _troop_row(b,-1.331,1)
    _troop_row(b,1.081,-1)
    # A first-aid pouch on the back of the cabin.
    b.box(-1.32,0,1.912,.102,.334,.233,'olive',.025)
    b.box(-1.259,0,1.915,.033,.142,.140,'white',.006)
    b.box(-1.237,0,1.915,.018,.038,.116,'red')
    b.box(-1.236,0,1.915,.019,.117,.035,'red')
    for y in (-.118,.118):
        b.box(-1.258,y,1.912,.029,.032,.220,'fabric',.005)
        b.box(-1.240,y,1.891,.015,.047,.041,'steel',.004)


def _huey_seats(b,parent):
    for s,tag in [(1,'L'),(-1,'R')]:
        y=s*.545
        for j in (-1,1):
            v=y+j*.194
            b.box(1.937,v,.815,.686,.048,.041,'gun',.006)
            b.box(1.927,v,.910,.462,.037,.143,'case',.010)
            b.box(1.906,v,.995,.378,.049,.041,'dark',.005)
            for a in range(5):b.cyl(1.774+a*.064,v,.918,.041,.017,'gun',10,Y)
            b.rod((1.711,v,.827),(1.592,v,1.712),.014,'pipe',14)
            b.cyl(1.716,v,.918,.073,.031,'gun',14,Y)
        _pilot(b,1.710,y,1.072)
        b.box(1.842,y+s*.234,1.332,.297,.034,.510,'olive',.011,ry(-.084))
        b.box(1.831,y+s*.255,1.317,.238,.013,.385,'gun',.006,ry(-.084))
        b.box(1.864,y+s*.234,1.583,.303,.049,.036,'tire',.011,ry(-.084))
        for j in range(4):
            b.cyl(1.741+j*.066,y+s*.265,1.434,.012,.007,'pipe',8,Y)
        for j in range(2):
            b.box(1.558,y+(j-.5)*.178,1.417,.087,.152,.257,'olive',.017)
            b.box(1.509,y+(j-.5)*.178,1.479,.027,.158,.103,'fabric',.008)
            b.cyl(1.491,y+(j-.5)*.178,1.453,.013,.011,S,8,X)
        # Bifurcated pedals, cyclic gaiter and moulded palm grip.
        _pedals(b,2.69,y,.920,.114)
        b.box(2.308,y,.805,.137,.142,.036,'case',.007)
        for j in range(5):
            b.cyl(2.308,y,.827+.013*j,.016,.056-.006*j,'tire',20)
        q=Mesh()
        q.tube([(0,0,0),(.007,0,.187),(.001,0,.207),(-.029,0,.235),
                (-.109,0,.292),(-.125,0,.313),(-.125,0,.375)],.013,'gun',14)
        q.cyl(-.125,0,.363,.051,.017,'pipe',14)
        _grip(q,-.125,0,.372)
        q.finish('UH_Stick_'+tag,parent).location=(2.308,y,.856)
        # The collective is always to the pilot's left.
        v=y+.303
        b.cyl(1.762,v,1.009,.088,.049,'case',20,Y)
        b.rod((1.739,v,.798),(1.762,v,1.009),.026,'dark',12)
        q=Mesh()
        q.rod((0,0,0),(.391,0,.062),.021,'gun',16)
        q.rod((.182,0,.029),(.35,0,.055),.026,K,20)
        for j in range(9):
            q.cyl(.209+j*.015,0,.033+j*.0024,.004,.0273,'seat',18,ry(-.155)@X)
        q.box(.398,0,.078,.107,.074,.063,'tire',.009,ry(-.155))
        for i in (-1,0,1):
            q.cyl(.384,.018*i,.115,.016,.007,'red' if i==1 else H,10)
        q.finish('UH_Collective_'+tag,parent).location=(1.762,v,1.009)


def _huey_console(b,art):
    b.box(2.124,0,.907,1.077,.377,.232,'gun',.018)
    b.box(2.130,0,1.026,1.076,.369,.033,'tire',.007)
    for k in range(8):
        x=1.698+.125*k
        for s in (-1,1):
            i=21+k if k<4 and s==1 else 25+((2*k+int(s==1))%7)
            _panel(b,art,x,s*.090,1.057,.176,.121,i,pi*.5,'radio' if i<25 else 'bank')
    for y in (-.183,.183):
        b.box(2.12,y,1.055,1.024,.012,.020,'pipe',.003)
        for j in range(11):
            b.cyl(1.659+j*.092,y,1.068,.008,.004,S,6)
    # Overhead circuit breaker banks, lamps and switch guards.
    b.box(1.933,0,2.166,1.019,.471,.107,'case',.015)
    for s in (-1,1):
        for k in range(6):
            _panel(b,art,1.538+k*.151,s*.104,2.099,.199,.139,25+k,-pi/2)
        b.tube([(1.586,s*.219,2.120),(1.647,s*.219,2.065),(1.869,s*.219,2.065),
                (1.926,s*.219,2.12)],.009,'tire')
        b.box(2.362,s*.122,2.116,.083,.121,.030,'gun',.006)
        b.cyl(2.369,s*.122,2.097,.023,.032,'lamp',20)


def _huey_dash(b,art,parent):
    # Broad black glare shield, three main instrument banks and avionics.
    b.box(2.726,0,1.342,.227,1.715,.444,'case',.047)
    b.box(2.766,0,1.061,.267,.591,.439,'seat',.024)
    b.box(2.630,0,1.342,.054,1.706,.443,'tire',.011)
    b.box(2.712,0,1.572,.426,1.655,.041,'seat',.014)
    b.cyl(2.499,0,1.570,1.628,.019,'rubber',16,Y)
    for s in (-1,1):
        b.box(2.659,s*.839,1.356,.278,.044,.421,'seat',.012)
        b.box(2.592,s*.373,1.342,.020,.711,.411,'gun',.005)
        b.box(2.582,s*.350,1.342,.009,.035,.401,'slate',.004)
        for j in range(7):
            b.cyl(2.574,s*.35,1.162+j*.061,.008,.0055,'steel',8,X)
        for j in range(4):
            _dial(b,art,parent,2.585,s*.776,1.204+j*.092,.039,((8+j+int(s==1))%13),11+j*38)
        # Primary flight instruments. Identically laid out in each pilot's view.
        for j,row in enumerate([[0,2,1],[4,3,11],[6,13,7]]):
            for k,i in enumerate(row):
                y=s*.546+(.124*(1-k)); z=1.469-j*.120
                name=None
                if s<0 and i in (0,1):name='UH_Airspeed' if i==0 else 'UH_Altimeter'
                _dial(b,art,parent,2.578,y,z,.052,i,[-27,0,65,-51,0,108,52,0,33][j*3+k],name)
        for j in range(8):
            b.box(2.569,s*.546+.041*(j-3.5),1.156,.027,.026,.021,
                  'ledGreen' if j==2 else 'ledAmber' if j==6 else 'seat',.004)
        for j in range(3):
            for k in range(2):
                i=[6,12,7,8,9,10][j*2+k]
                _dial(b,art,parent,2.579,s*(.172+.103*k),1.476-j*.106,.044,
                      i,(68*j+43*k)%150-74)
        for j in range(4):
            y=s*(.139+j*.052)
            b.cyl(2.570,y,1.177,.028,.016,'black',10,X)
            b.rod((2.555,y,1.177),(2.529,y,1.190),.005,'steel',10)
    for j in range(3):
        i=[20,21,22][j]
        _panel(b,art,2.562,0,1.451-j*.116,.219,.112,i,0,'none' if j==0 else 'radio')
    b.box(2.608,0,1.339,.065,.236,.402,'tire',.011)
    for j in range(6):
        b.box(2.556,.032*(j-2.5),1.148,.029,.023,.035,'slate',.004)
    # Dimmer knobs, engraved identification strips and fasteners on the hood.
    for s in (-1,1):
        for j in range(4):
            y=s*(.118+.096*j)
            b.cyl(2.496,y,1.565,.011,.005,H,8,X)
        for j in range(3):
            y=s*(.635+j*.067)
            b.cyl(2.482,y,1.559,.027,.011,'tire',14,X)
            b.cyl(2.468,y,1.559,.005,.0095,'slate',12,X)
            b.box(2.465,y,1.562,.003,.0019,.011,W)
    # Front demisters and magnetic compass.
    for s in (-1,1):
        b.box(2.703,s*.417,1.594,.105,.349,.014,'gun',.005)
        for j in range(7):
            b.box(2.664+.013*j,s*.417,1.601,.007,.325,.003,'black')
    b.box(2.718,0,1.644,.117,.150,.113,'seat',.014)
    _dial(b,art,parent,2.656,0,1.649,.043,13)


def huey(parent):
    palette()
    art=Instruments()
    b=Mesh()
    _huey_lining(b)
    b.finish('UH_Cabin_Furniture',parent)
    b=Mesh()
    _huey_seats(b,parent)
    _huey_console(b,art)
    _huey_dash(b,art,parent)
    b.finish('UH_FlightDeck',parent)
    art.finish('UH_Instruments',parent)
