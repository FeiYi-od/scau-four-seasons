# SPDX-License-Identifier: MIT
"""Original, legible illustrations. No names, portraits, invented statistics or sampled photos."""
import os
from functools import lru_cache
from math import pi,sin,cos
import numpy as np
from PIL import ImageDraw
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen
from shapely import Polygon, simplify
from shapely.geometry.polygon import orient
from mesh import QUAD, tris, font

class Stroke(BasePen):
    def __init__(self,gs):
        super().__init__(gs)
        self.poly=Polygon()
    def _moveTo(self,p):self.line=[p]
    def _lineTo(self,p):self.line.append(p)
    def _curveToOne(self,p1,p2,p3):
        p0=np.array(self.line[-1])
        n=np.array([p0,p1,p2,p3])
        for t in (.25,.5,.75,1):
            self.line.append(np.array([(1-t)**3,3*t*(1-t)**2,3*t*t*(1-t),t**3])@n)
    def _qCurveToOne(self,p1,p2):
        p0=np.array(self.line[-1])
        for t in (1/3,2/3,1):
            self.line.append((1-t)**2*p0+2*(1-t)*t*np.array(p1)+t*t*np.array(p2))
    def _closePath(self):
        if len(self.line)>2:
            self.poly=self.poly.symmetric_difference(Polygon(self.line).buffer(0))
    _endPath=_closePath

@lru_cache(None)
def face():
    path=os.environ.get('WUSHAN_BOLD') or os.environ.get('WUSHAN_FONT') or font(12).path
    f=TTFont(path,fontNumber=0)
    return f.getGlyphSet(),f.getBestCmap()

@lru_cache(None)
def shape(ch):
    gs,cmap=face()
    g=gs[cmap[ord(ch)]]
    pen=Stroke(gs)
    g.draw(pen)
    obj=simplify(pen.poly,3.6)
    front=[];flank=[]
    for p in getattr(obj,'geoms',[obj]):
        if not p.area:continue
        links=tris(p)
        a,b,c=links.transpose(1,0,2)
        pos=(b[:,0]-a[:,0])*(c[:,1]-a[:,1]) < (b[:,1]-a[:,1])*(c[:,0]-a[:,0])
        links[pos]=links[pos,::-1]
        front.append(np.dstack([links[:,:,0],np.zeros(links.shape[:2]),links[:,:,1]]))
        p=orient(p)
        for ring in [p.exterior,*p.interiors]:
            line=np.array(ring.coords)
            xz=np.column_stack([line[:,0],np.zeros(len(line)),line[:,1]])
            a=xz[:-1];b=xz[1:]
            flank.append(np.stack([a,a+[0,1,0],b+[0,1,0],b],axis=1)[:,QUAD].reshape(-1,3,3))
    return (np.concatenate(front),np.concatenate(flank),g.width) if front else (None,None,g.width)

def lettering(s,x,y,z,w,h,text,paint,depth=.034,side='303f49',track=28):
    front=[];sides=[]
    cursor=0
    for ch in text:
        a,b,step=shape(ch)
        if a is not None:
            front.append(a+[cursor,0,0]);sides.append(b+[cursor,0,0])
        cursor+=step+track
    front=np.concatenate(front);flank=np.concatenate(sides)
    bounds=front.reshape(-1,3)
    scale=[w/np.ptp(bounds[:,0]),depth,h/np.ptp(bounds[:,2])]
    pivot=(bounds.min(0)+bounds.max(0))/2
    s.put((front-pivot)*scale+[x,y,z],paint)
    s.put((flank-pivot)*scale+[x,y,z],side)
    s.put((front[:,::-1]-pivot)*scale+[x,y+depth,z],side)

def print_panel(im,label,title,sub,back,fore,kind):
    d=ImageDraw.Draw(im)
    w,h=im.size
    def xy(x,y):return round(x*w),round(y*h)
    def oval(x,y,rx,ry,c):
        d.ellipse([*xy(x-rx,y-ry),*xy(x+rx,y+ry)],fill='#'+c)
    def line(p,col,width=3):
        d.line([xy(x,y)for x,y in p],fill='#'+col,width=width,joint='curve')
    def wave(color,base,amp,phase):
        d.polygon([(0,h)]+[xy(i/80,base+amp*sin(i/80*5.6+phase)) for i in range(81)]+[(w,h)],fill='#'+color)
    if kind=='disc' and title=='食品学院':
        # Abstract green lozenge and food lettering, redrawn against the host's round sign.
        oval(.5,.5,.499,.499,'e6e6dd')
        oval(.5,.5,.488,.488,back)
        pts=[(.5,.096),(.887,.5),(.5,.923),(.087,.5),(.5,.096)]
        line(pts,fore,round(w*.118))
        d.polygon([xy(*p)for p in pts],fill='#'+fore)
        line([(.028,.612),(.311,.612),(.311,.46),(.891,.46)],back,round(w*.031))
        line([(.311,.612),(.311,.292),(.404,.226),(.879,.226)],back,round(w*.026))
        label('o o d',w*.582,h*.539,w*.315,h*.11,back)
        return
    if kind=='disc':
        # The circular sign above the door. An abstract two-leaf silhouette, no scanned logo.
        for size,c in [(.499,'c4c7bd'),(.486,'edefe6'),(.468,fore),(.459,back),(.341,'b3c3b6'),(.336,back)]:
            oval(.5,.5,size,size,c)
        for j,ch in enumerate('华南农业大学'):
            a=(j-2.5)*.372
            label(ch,w*(.50+.396*sin(a)),h*(.49-.39*cos(a)),w*.095,h*.09,fore)
        for j,ch in enumerate('生命科学学院'):
            a=(j-2.5)*.389
            label(ch,w*(.50+.396*sin(a)),h*(.51+.384*cos(a)),w*.087,h*.085,fore)
        pts=[(.5+.178*sin(t*6.1),.28+.426*t)for t in np.linspace(0,1,41)]
        line(pts,fore,20)
        for i in (-1,1):
            line([(.5+.261*i*cos(a),.5+.261*i*sin(a))for a in np.linspace(-1.04,1.43,29)],fore,5)
            for a in np.linspace(-.88,.94,6):
                line([(.5+.261*i*cos(a),.5+.261*i*sin(a)),(.5+.214*i*cos(a+.22),.5+.214*i*sin(a+.22))],fore,5)
        return
    style=kind.split('/')[1]
    if style=='marinelife':
        # Schematic illustrations only. Avoid fabricating names and species lists.
        idx=int(kind.split('/')[2])
        d.rectangle([xy(0,.0),xy(1,.262)],fill='#c1d8df')
        for j in range(2):line([(.073,.058+j*.057),(.79-.16*j,.058+j*.057)],'688494',2)
        wave('62a0ad',.354,.025,idx)
        wave('2d7689',.583,.046,idx+1)
        wave('184b62',.876,.041,idx)
        for j in range(2+idx):
            x=.165+.713*((j*7+idx)%6)/6;y=.433+.299*((j*3+idx)%4)/4
            c=['e4c366','eca36d','d2d5b8'][(j+idx)%3]
            oval(x,y,.088,.036,c)
            d.polygon([xy(x-.065,y),xy(x-.139,y-.041),xy(x-.135,y+.041)],fill='#'+c)
            oval(x+.063,y-.005,.007,.009,'224653')
        return
    if style=='foodplate':
        if title:
            label(title,w*.5,h*.354,w*.856,h*.264,fore)
            label(sub,w*.5,h*.67,w*.813,h*.221,fore)
        else:
            idx=int(kind.split('/')[2])
            for i in range(2):
                x=.3 if i==1 else .18
                for j in range(9 if i==1 else 14):
                    y=.344+.24*i
                    d.rectangle([xy(x+j*.046,y),xy(x+.028+j*.046,y+.072)],fill='#'+('e9e7c6' if idx%2 else 'bfdfc2'))
        return
    if style=='achievements':
        idx=int(kind.split('/')[-1])
        # The permanent black-framed, red-headed posters. No invented names, figures or award lists.
        wave('d9effb',.072,.023,.1)
        wave('f7f5ea',.116,.017,.6)
        d.polygon([xy(0,0),xy(.465,0),xy(.214,.071),xy(0,.074)],fill='#ac2433')
        d.rounded_rectangle([xy(.114,.085),xy(.886,.133)],h*.018,fill='#bc3438')
        label(title,.5*w,.11*h,.691*w,.028*h,'ffedbc')
        for block in range(2):
            by=.174+.378*block
            for row in range(5):
                d.line([xy(.077,by+row*.019),xy(.909-(.192 if row==4 else 0),by+row*.019)],fill='#a49585',width=3)
            for j in range(3):
                x=.067+.299*j
                c=('9aab80','bea785','81aba7','ad7460','9da2bf')[(idx+j+block*2)%5]
                d.rectangle([xy(x,by+.114),xy(x+.261,by+.211)],fill='#'+c)
                y=by+.114
                # Three small vector studies rather than photocopies or simulated body text.
                style0=(j+idx*2+block)%3
                if style0==0:
                    for k in range(3):
                        u=x+.038+.083*k
                        d.polygon([xy(u-.028,y+.078),xy(u+.006,y+.024),xy(u+.045,y+.078)],fill='#ecd478')
                        oval(u+.01,y+.062,.02,.009,'d48449')
                        d.rectangle([xy(u-.02,y+.082),xy(u+.038,y+.089)],fill='#dbdfd9')
                elif style0==1:
                    for k in range(4):
                        u=x+.023+.06*k;yo=y+.018+.007*((idx+j+k)%3)
                        d.rectangle([xy(u,yo),xy(u+.033,y+.08)],fill='#edf2ec')
                        d.rectangle([xy(u-.006,yo),xy(u+.039,yo+.006)],fill='#f6da65')
                        oval(u+.017,y+.058,.019,.01,'638672')
                else:
                    for k in range(20):
                        u=x+.053+.154*((k*19+block*5)%23)/23
                        v=y+.017+.064*((k*7+7*j)%21)/21
                        oval(u,v,.019,.012,('f2dbad','cdaf77','eac788','fff0cd','b58a60')[k%5])
            for row in range(4):
                d.line([xy(.08,by+.249+row*.02),xy(.931-.216*(row%3==0),by+.249+row*.02)],fill='#958875',width=3)
        wave('efb353',.947,.016,.2)
        wave('af2c31',.957,.023,.12)
        return
    if style=='study':
        label(title,w*.492,h*.124,w*.883,.071*h,fore)
        for j in range(7):
            for k in range(2 if j%2==0 else 1):
                d.line([xy(.102,.224+j*.09+k*.029),xy(.917 if k==0 else .56,.224+j*.09+k*.029)],fill='#a2a9a7',width=3)
        wave('a8ccc5',.864,.029,.76)
        wave('9abac9',.913,.03,1.14)
        return
    if style=='redframe':
        # Gold edge and layered lower ribbon without attributing a fabricated quotation.
        for i in range(3):
            wave(('be422e','d46b39','8e211d')[i],.84+i*.051,.089,.64*i)
        for i in range(2):
            x=.045 if i==0 else .955
            d.line([xy(x,.185),xy(x,.787)],fill='#e49b54',width=2)
            d.line([xy(.045,.185+i*.601),xy(.955,.185+i*.601)],fill='#c57646',width=2)
        return
    def sprig(x,y,s,alt=0):
        col=['427757','738940','415453','55534a'][alt%4]
        height=s*w/h
        line([(x,y+height*.5),(x-.08*s,y-height*.4)],col,max(2,int(s*9)))
        for j in range(7):
            a=(-1)**j
            ang=.38+j*.08
            loc=x+(.1*j-.3)*s*.116
            v=y+(.4-j*.125)*height
            pts=[(loc+a*s*(.34-.023*j)*t,v-height*(.159*t+cos(ang)*sin(t*pi)*f*.065))for f in (1,-1)for t in np.linspace(.0 if f>0 else 1.,1. if f>0 else .0,9)]
            d.polygon([xy(*p)for p in pts],fill='#'+col)
    if style=='leaf':
        i=int(kind.split('/')[-1])
        d.rectangle([*xy(.052,.04),*xy(.95,.957)],outline='#d1d0c0',width=2)
        if i%3==0:
            for y in (.32,.69):
                for x in (.31,.67):sprig(x,y,.366,2+i%2)
        elif i%3==1:
            sprig(.46,.523,.92,2+i%2)
        else:
            for x,y in ((.37,.35),(.72,.52),(.373,.72)):
                for angle in np.arange(0,6.25,pi/3):oval(x+.092*cos(angle),y+.07*sin(angle),.062,.045,'696c62')
                oval(x,y,.058,.045,'45443b')
        return
    if style=='banner':
        wave(fore,.012,.025,.45)
        for i in range(100):
            d.line([(0,h*i/164),(w,h*i/164)],fill=tuple(round(a+(b-a)*i/99) for a,b in zip((116,215,82),(239,249,218))))
        wave('c6e998',.89,.062,3.15)
        wave('91ca4c',.942,.048,1.37)
        if title=='院训':
            label('厚生格物',w*.184,h*.33,w*.31,h*.184,'416d2a')
            label('明德尚新',w*.184,h*.60,w*.31,h*.184,'1b542d')
            label('院 训',w*.463,h*.175,w*.22,h*.145,'ffffff')
            for i,ch in enumerate(('厚生','格物','明德','尚新')):
                x=.46+.134*i
                d.rectangle([*xy(x-.049,.331),*xy(x+.049,.625)],fill='#509441')
                label(ch,w*x,h*.478,w*.079,h*.122,back)
            label('生命科学学院',w*.664,h*.752,w*.48,h*.093,'3b6331')
        else:
            label(title,w*.246,h*.18,w*.34,h*.13,'ffffff')
            label('华南农业大学',w*.237,h*.44,w*.372,h*.118,'34632f')
            label(sub,w*.236,h*.62,w*.249,h*.103,'428343')
            for i,n in enumerate(('丁颖','卢永根','刘耀光')):
                x=.529+.171*i
                d.rectangle([*xy(x-.076,.207),*xy(x+.076,.803)],fill='#fafbec')
                sprig(x,.424,.119,i)
                label(n,w*x,h*.694,w*.132,h*.099,'275944')
        return
    if style=='botany':
        for i in range(2):
            for j in range(3):
                x=.265+.469*i;y=.195+j*.297
                color=['fcfbf8','f0f5ed','f5eddf','f6eed6','9ed0a3','eadaad'][i*3+j]
                d.rectangle([*xy(x-.222,y-.137),*xy(x+.222,y+.137)],fill='#'+color)
                sprig(x,y,.355,i+j)
                if i==1:
                    for angle in np.linspace(0,5.43,7):
                        oval(x+.096*cos(angle),y-.058+.05*sin(angle),.047,.026,['fbb425','fbadbb','ee7d7e'][j])
                    oval(x,y-.06,.034,.022,'e5d67d')
        return
    if style=='pedestal':
        # Only categories documented on the college page.
        c='ffe7ac'if fore!='fffefa'else fore
        if sub:
            oval(.5,.205,.062,.103,c)
            oval(.5,.205,.046,.075,back)
            line([(.466,.243),(.5,.163),(.534,.243)],c,3)
        label(title,w*.5,h*(.54 if sub else .5),w*.918,h*.2,c)
        label(sub,w*.5,h*.753,w*.864,h*.135,c)
        return
    # Six distinct backlit panels in the order visible in the 2025/2026 photographs.
    # Keep the headings. Use new scientific illustrations in lieu of faces and unreadable text.
    no=int(kind.split('/')[-1])
    rgb=tuple(bytes.fromhex(fore))
    for n in range(h):
        t=min(1,max(0,(n/h-.04)*1.3))**.7
        d.line([(0,n),(w,n)],fill=tuple(round(a+(249-a)*t)for a in rgb))
    for x in (.837,.925):
        oval(x,.069,.034,.022,'fafbf8')
        oval(x,.069,.019,.012,'a9c7b7')
    d.polygon([xy(0,.064),xy(.61,.064),xy(.735,.128),xy(.98,.128),xy(.98,.15),xy(0,.15)],fill='#'+fore)
    label(title,w*.266,h*.102,w*.394,h*.058,'ffffff')
    d.rounded_rectangle([*xy(.042,.159),*xy(.958,.928)],radius=9,fill='#f6f9f8')
    label(sub,w*.5,h*.212,w*.736,h*.042,'345854')
    def card(x,y,wide,high,bg):
        d.rounded_rectangle([*xy(x-wide/2,y-high/2),*xy(x+wide/2,y+high/2)],radius=6,fill='#'+bg)
    def helix(x,y,r,col):
        for f in (-1,1):
            line([(x+r*f*sin(t*7.22),y+(t-.5)*r*2.028)for t in np.linspace(0,1,30)],col,max(2,int(24*r)))
        for t in np.linspace(.057,.94,14):
            a=r*sin(t*7.22)
            line([(x-a,y+(t-.5)*r*2.028),(x+a,y+(t-.5)*r*2.028)],'dcbd56',2)
    def flower(x,y,r,k=0):
        for a in np.arange(0,6.26,pi/(3+k)):
            oval(x+r*.64*cos(a),y+r*.42*sin(a),r*.323,r*.211,['e79084','8da857','beb2dc','dc9b49'][k%4])
        oval(x,y,r*.33,r*.22,'f5d36b')
        oval(x,y,r*.165,r*.112,'7c5d46')
    def rice(x,y,r):
        for i in range(4):
            a=x+r*(i-1.5)*.18
            b=y-r*.181*(i%2)
            line([(x,y+r*.581),(a,b-r*.419)],'628d41',4)
            for j in range(6):
                oval(a+r*.046*(-1)**j,b+r*(.097*j-.403),.053*r,.05*r,'d4b446')
    def tile(x,y,r,k):
        card(x,y,r*2.5,r*1.76,['f4e1c8','c9ded3','ebe4ca','d5e8ee'][k%4])
        if k%4==0:flower(x,y,r,k%3)
        if k%4==1:sprig(x,y,r*1.9,k%4)
        if k%4==2:rice(x,y,r*1.2)
        if k%4==3:helix(x,y,r*.7,fore)
    if no==0:
        card(.5,.389,.815,.222,'f1e1dd')
        for i,t in enumerate(['厚生','格物','明德','尚新']):
            x=.195+i*.204
            card(x,.389,.166,.125,'bb3937')
            label(t,x*w,h*.39,w*.138,h*.093,'fff6ca')
        for i in range(2):
            for j in range(2):tile(.295+i*.409,.606+j*.181,.147,i+j*2)
    elif no==1:
        card(.282,.435,.378,.349,'c1ddec')
        helix(.282,.435,.131,fore)
        for j in range(2):tile(.714,.348+j*.186,.142,j+1)
        card(.5,.757,.826,.237,'e2eacb')
        for j in range(5):sprig(.186+.155*j,.754,.161,j)
    elif no==2:
        card(.5,.383,.806,.206,'dbe9c6')
        for i in range(3):rice(.233+.267*i,.404,.149-.021*i)
        for j in range(2):
            for k in range(3):tile(.231+.267*k,.603+.189*j,.098,k+2*j)
    elif no==3:
        for j in range(2):tile(.282+.435*j,.403,.151,2-j)
        card(.281,.69,.368,.281,'e9e7df')
        for i in range(3):
            for j in range(3):flower(.163+i*.118,.609+j*.082,.051,(3*i+j)%4)
        oval(.699,.662,.18,.116,'d1e3cd');sprig(.701,.655,.249,0)
    elif no==4:
        card(.5,.417,.824,.261,'e6f0f8')
        for i in range(5):
            x=.188+.154*i
            sprig(x,.421,.144,i)
        for j in range(3):tile(.212+.291*j,.678+.069*(j%2),.105,j+3)
        label('生命科学学院',w*.5,h*.851,w*.559,h*.033,'486873')
    else:
        for j in range(3):
            for i in range(2+j%2):
                tile(.5+(i-(1+j%2)/2)*(.392-.118*(j%2)),.365+j*.207,.142-.05*(j%2),j+i+4)
    wave('f5d875',.922,.021,.75)
    wave(fore,.946,.026,1.12)
    wave('f9fefa',1.021,.063,4.04)
