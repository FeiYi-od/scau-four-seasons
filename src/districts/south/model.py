# SPDX-License-Identifier: MIT
"""Wushan / NQ-008 and NQ-009. Standalone editable replacement envelopes.

Metres, local frame x right and y into the building from the primary street.
All heights above the existing R74.4 parcel pad. See evidence.md for observations,
fitted dimensions and omissions. No photographs, font loads or network requests.
"""
from math import atan2, cos, dist, hypot, pi, radians, sin, tau
import json
from pathlib import Path

SIX = '205485830'
XIANG = '360207032'
SIX_BASE = (-222.195672, -351.689923)
XIANG_BASE = (-601.729044, -326.204747)
FRONT = (-262.953, -361.743)
FRONT_YAW = atan2(-38.962, 39.506)
HALL_YAW = atan2(.487, 51.865)
TOWER = (7.0662, 17.8882)
RADIUS = 19.187
WING = (-37.1099, 10.6952)
FAN = 104.1435
# The upper corridor follows its own smaller bow, not a concentric extrusion.
UPPER = (-1.994, 56.632)
INSET = 48.909

TERRA, DARK_RED, PALE_RED = '#B5674E', '#9B533E', '#BC7258'
BAND, SAND, PALE = '#D8B68E', '#BAA385', '#D6D1C4'
DARK, BRONZE, METAL, ALU = '#292A2A', '#543B31', '#7D8584', '#B9BBB3'
LIGHT = '#E6E3D9'
WINDOW = ('#4D656C', '#56727A', '#3A5058', '#51656A', '#637B83')
ROOF = '#A6A6A0'
STONE, EDGE = '#A8A49A', '#D0CDC1'
BRICK, GREY = '#B88161', '#86766A'
JADE = '#476F5F'
NEAR_BLACK = '#1D292C'


def orient(a, b, c):
    return (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0])


def triangulate(poly):
    """Ear clipping on a simple CCW outline. Refuse degenerate outlines."""
    ids = list(range(len(poly)))
    while len(ids) > 3:
        for j, b in enumerate(ids):
            a, c = ids[j-1], ids[(j+1) % len(ids)]
            A, B, C = poly[a], poly[b], poly[c]
            if orient(A, B, C) < 1.e-8:
                continue
            if any(min(orient(A, B, poly[i]), orient(B, C, poly[i]),
                       orient(C, A, poly[i])) >= -1.e-8
                   for i in ids if i not in (a, b, c)):
                continue
            yield a, b, c
            ids.pop(j)
            break
        else:
            raise ValueError('Invalid slab outline')
    yield tuple(ids)


def arc(o, radius, lo, hi, n):
    return [(o[0]+radius*cos(t), o[1]+radius*sin(t))
            for t in (radians(lo+(hi-lo)*j/n) for j in range(n+1))]


class Frame:
    def __init__(self, m, origin, yaw):
        self.m, self.o, self.yaw = m, origin, yaw
        self.c, self.s = cos(yaw), sin(yaw)

    def point(self, x, y, z):
        return self.o[0]+x*self.c-y*self.s, self.o[1]+x*self.s+y*self.c, z

    def child(self, x, y, turn=0):
        return Frame(self.m, self.point(x,y,0)[:2], self.yaw+turn)

    def side(self, p, q):
        return self.child(*p, atan2(q[1]-p[1], q[0]-p[0]))

    def box(self, name, x, y, z, w, d, h, mat):
        self.m.box(name, self.point(x, y, z), (w,d,h), mat, yaw=self.yaw)

    def rect(self, name, x0, x1, y0, y1, z0, z1, mat):
        self.box(name, (x0+x1)/2, (y0+y1)/2, (z0+z1)/2,
                 x1-x0, y1-y0, z1-z0, mat)

    def bar(self, name, p, q, w, h, mat):
        self.m.beam(name, self.point(*p), self.point(*q), w, h, mat)

    def rod(self, name, p, q, r, mat, n=8):
        self.m.cylinder(name, self.point(*p), self.point(*q), r, mat, sides=n)

    def slab(self, name, polygon, bottom, top, mat):
        shape=list(polygon)
        if sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(shape,shape[1:]+shape[:1]))<0:
            shape.reverse()
        pts=[self.point(x,y,z) for z in (bottom,top) for x,y in shape]
        n=len(shape)
        tris=list(triangulate(shape))
        faces=[(c,b,a) for a,b,c in tris]+[(n+a,n+b,n+c) for a,b,c in tris]
        faces += [(j,(j+1)%n,(j+1)%n+n,j+n) for j in range(n)]
        self.m.mesh(name,pts,faces,mat)

    def sheet(self, name, poly, depth, mat):
        # One closed roof facet. Shared diagonal for the two sloping skins.
        pts=[self.point(x,y,z+h) for h in (-depth,0) for x,y,z in poly]
        n=len(poly)
        faces=[(b+1,b,0) for b in range(1,n-1)]
        faces += [(n,n+b,n+b+1) for b in range(1,n-1)]
        faces += [(j,(j+1)%n,n+(j+1)%n,n+j) for j in range(n)]
        self.m.mesh(name,pts,faces,mat)

    def course(self, name, p, q, lo, hi, d, mat, shift=0):
        self.side(p,q).rect(name,0,dist(p,q),shift,shift+d,lo,hi,mat)

    def ring(self, name, c, r, low, high, segments, z0, z1, depth, mat):
        inner=arc(c,r-depth,low,high,segments)
        outer=arc(c,r,low,high,segments)
        self.slab(name,outer+inner[::-1],z0,z1,mat)


def sixth_frame(m):
    return Frame(m, FRONT, FRONT_YAW)


def hall_frame(m):
    return Frame(m, XIANG_BASE, HALL_YAW)


def hoop(f,group,center,r,t,material,vertical=True,n=24,sides=5):
    """Continuous ring. A vertical ring lies in XZ and faces the street."""
    x,y,z=center
    points=[]
    faces=[]
    for i in range(n):
        a=i*tau/n
        for j in range(sides):
            u=(r+t*cos(j*tau/sides))
            dy=t*sin(j*tau/sides)
            v=u*sin(a)
            points.append(f.point(x+u*cos(a),y-dy,z+v) if vertical
                          else f.point(x+u*cos(a),y+v,z+dy))
            p=i*sides
            q=((i+1)%n)*sides
            k=(j+1)%sides
            faces.append((p+j,q+j,q+k,p+k))
    f.m.mesh(group,points,faces,material)


def conduit(f,name,path,r,mat,n=8):
    """Closed polyline tube using transported local cross-sections."""
    def unit(p):
        d=hypot(*p)
        return tuple(a/d for a in p)
    def cross(a,b):
        return a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]
    points=[]
    faces=[tuple(reversed(range(n)))]
    tangents=[unit([d-c for c,d in zip(p,q)]) for p,q in zip(path,path[1:])]
    b=(0,0,1) if abs(tangents[0][2])<.87 else (1,0,0)
    for i,p in enumerate(path):
        direction=unit([x+y for x,y in zip(tangents[max(i-1,0)],tangents[min(i,len(tangents)-1)])])
        a=unit(cross(b,direction))
        b=cross(direction,a)
        for k in range(n):
            u,v=r*cos(k*tau/n),r*sin(k*tau/n)
            points.append(f.point(*(x+ax*u+bx*v for x,ax,bx in zip(p,a,b))))
            if i:
                start=(i-1)*n
                j=start+k
                h=start+(k+1)%n
                faces.append((j,h,h+n,j+n))
    faces.append(tuple(range(len(points)-n,len(points))))
    f.m.mesh(name,points,faces,mat)


def casement(f,group,x,width,sill,height,i,v=0.,angled=False):
    """Deep jamb, double-track sliding lights and a separate transom. The
    vent arms and the thickness of the gaskets are visible at eye level."""
    mid=sill+height/2
    tall=height>1.81
    wide=width>2.62
    head=sill+height
    rail=sill+height*(.735 if tall else 1.)
    divisions=4 if wide else 2
    w=(width-.074)/divisions
    lower=sill+.047
    f.box(group+' · 窗内阴影',x,v+.278,mid,width+.011,.047,height+.018,NEAR_BLACK)
    for sign in (-1,1):
        edge=x+sign*(width-.037)/2
        f.box(group+' · 竖框',edge,v+.094,mid,.069,.192,height+.042,ALU)
        f.box(group+' · 竖框止胶',edge-sign*.043,v+.04,mid,.013,.057,height-.078,DARK)
        f.box(group+' · 横框',x,v+.082,mid+sign*(height-.023)/2,width+.053,.179,.071,ALU)
    if tall:
        f.box(group+' · 亮子',x,v+.072,rail,width-.036,.119,.063,ALU)
    for k in range(divisions):
        u=x-width/2+.037+(k+.5)*w
        shade=i*7+k*11+int(x*2.013)
        # Blinds have identifiable bottom rails and are stopped independently.
        if shade%9 not in (0,1,6):
            drop=height*(.198,.469,.577,.837,.887,.93)[shade%6]
            z=head-drop
            cloth=('#76817E','#928875','#C1B5A1','#A9A79C')[shade%4]
            f.box(group+' · 室内遮帘',u,v+.222,z+drop*.5,w-.047,.027,drop,cloth)
            f.box(group+' · 帘下坠条',u,v+.207,z,w-.034,.037,.027,'#726D62')
        if k:
            f.box(group+' · 中梃',u-w/2,v+.068,mid,.059 if k!=2 else .087,.122,height-.033,ALU)
        tint=WINDOW[(i+2*k+i//5)%5]
        tilt=angled and not k
        if tilt:
            sash=f.child(u-w/2+.021,v+.124,-(.24+.073*(i%3)))
            dx=w/2-.021
            conduit(f,group+' · 窗撑',[(u-w*.094,v+.118,lower+.095),
                    (u+w*.071,v-.04,lower+.076),(u+w*.305,v-.121,lower+.074)],.013,METAL,6)
        else:
            sash=f.child(u,v+.115+.031*(k%2))
            dx=0
        z=(lower+rail)*.5
        sash.box(group+(' · 开扇窗玻' if tilt else ' · 窗玻'),dx,0,z,w-.046,.019,rail-lower-.033,tint)
        for side in (-1,1):
            sash.box(group+' · 扇边压条',dx+side*(w-.066)/2,-.009,z,.032,.049,rail-lower-.01,ALU)
            sash.box(group+' · 扇边胶条',dx+side*(w-.104)/2,-.016,z,.013,.019,rail-lower-.086,DARK)
        for h0 in (lower+.028,rail-.036):
            sash.box(group+' · 下框推轨',dx,-.007,h0,w-.036,.045,.042,ALU)
        if k in (0,2):
            sash.box(group+' · 窗搭扣',dx+w*.5-.065,-.042,lower+.517,.043,.034,.14,METAL)
        if tall:
            f.box(group+' · 亮窗玻璃',u,v+.14,(head+rail)*.5,w-.031,.017,head-rail-.067,
                  WINDOW[(i+k+2)%5])
    # Extruded sill with an outboard drip, separated from the structural lintel.
    f.box(group+' · 金属窗台',x,v-.015,sill-.028,width+.118,.219,.041,ALU)
    f.box(group+' · 窗台滴水',x,v-.121,sill-.047,width+.124,.026,.061,METAL)


def sixth_envelope(f):
    # The street-level arc and the outer classroom bow use separate fits to
    # the footprint, with a stepped connection to the north service wing.
    tower=arc(TOWER,RADIUS,181.25,343.5,33)
    fan=arc(WING,FAN,3.85,40.535,15)
    north=[(32.19,69.15),(18.22,83.50),(-26.01,38.62),
           (-19.13,31.56),(-32.14,18.91)]
    outer=tower+[(54.44,tower[-1][1]),(54.44,17.54)]+fan+north
    f.slab('教六 · 台基',outer,-3.10,.12,'concrete')
    # Recess only the photographed portion of the southeast arcade.
    colonnade=arc(WING,FAN-7.25,3.85,19.2,8)
    b=tower[-1][1]
    pier_wall=tower+[(44.622,b),(44.622,b+.369),(49.414,b+.369),
                     (49.414,b),(54.44,b),(54.44,17.54),(54.44,22.56),
                     (58.25,22.56),(59.52,27.94)]+colonnade[4:]+fan[7:]+north
    f.slab('教六 · 架空层后墙',pier_wall,.118,4.61,DARK_RED)
    f.slab('教六 · 门厅下影缝',outer,4.608,4.738,'#856956')
    # The masonry core is set back 34 cm under the punched window screens.
    inset=arc(TOWER,RADIUS-.39,181.25,343.5,33)
    # The straight portal spans between two separate returns. The old
    # generic inset was radial and offered only 8 mm behind its outer glass.
    # Give the photographed tall blinds and the glass doors physical space.
    b=tower[-1][1]
    core=inset+[(tower[-1][0]+.613,b+.118),(tower[-1][0]+.613,b+2.387),
                (53.882,b+2.387),(53.882,b+.144),(54.07,b+.144),(54.07,17.92)]
    core+=arc(WING,FAN-.39,3.85,40.535,15)+north
    f.slab('教六 · 上层围护',core,4.737,19.772,DARK_RED)
    wing_roof=inset+outer[len(tower):]
    f.slab('教六 · 东翼收檐',wing_roof,19.77,20.036,PALE_RED)
    f.slab('教六 · 东翼平屋面',wing_roof,20.034,20.119,ROOF)
    for i in range(2):
        f.ring('扇翼 · 女儿墙' if not i else '扇翼 · 金属泛水',WING,FAN+.026*i,
               3.85,40.535,15,20.119+.396*i,20.515+.074*i,.254+.047*i,TERRA if not i else ALU)
    for j in (0,2,4,6):
        # The photographed front support is wider than the following bays.
        x,y=arc(WING,FAN-1.05,5.05+j*2.26,6.0,1)[0]
        pier=f.child(x,y,radians(95.05+j*2.26))
        pier.box('扇翼 · 架空层砖柱',0,0,2.347,2.05 if j==0 else 1.13,1.18,4.60,TERRA)
        pier.box('扇翼 · 柱脚',0,0,.377,2.13 if j==0 else 1.21,1.25,.539,SAND)
    # Roof of the higher crescent retreats from the classroom wing. No extra
    # floor is inferred on the hidden north wing.
    raised=arc(UPPER,INSET,-52.174,25.906,24)
    f.slab('教六 · 高窗围护',raised+[(32.19,69.15),(9.12,62.08),(6.75,29.5)],
           20.119,24.04,TERRA)
    f.slab('教六 · 弧廊屋面',raised+[(32.19,69.15),(9.12,62.08),(6.75,29.5)],
           24.038,24.134,ROOF)
    disk=arc(TOWER,RADIUS,0,355,71)
    f.slab('圆楼 · 顶层鼓座',arc(TOWER,RADIUS-.38,0,355,71),20.071,24.387,TERRA)
    f.ring('圆楼 · 北侧围护',TOWER,RADIUS,-16.5,181.25,41,20.1,24.387,.427,TERRA)
    f.slab('圆楼 · 平顶',disk,24.387,24.495,'#CFCFC6')
    f.ring('圆楼 · 顶缘',TOWER,RADIUS+.052,0,180,36,24.28,24.6,.215,PALE)
    f.ring('圆楼 · 顶缘',TOWER,RADIUS+.052,179.98,360.02,36,24.28,24.6,.215,PALE)
    # The north wing is only seen in silhouette. Retain its datum; the
    # narrower four-storey windows are limited to the photographed end.
    back=[fan[-1],*north,tower[0]]
    for j,(p,q) in enumerate(zip(back,back[1:])):
        for h in (4.77,9.46,14.16,18.85):
            f.course('北翼 · 砖墙分带',p,q,h,h+.32,.113,BAND,-.037)
        f.course('北翼 · 收口栏板',p,q,20.108,20.49,.233,PALE_RED,-.023)
        f.course('北翼 · 压顶',p,q,20.48,20.553,.284,ALU,-.046)
    return tower,fan,raised

def sixth_bows(f,tower,fan,raised):
    # Thirteen window modules over the exposed part of the circular wall.
    # The plaster spandrels bend continuously, independent of the flat sashes.
    levels=(4.78,9.27,13.76,18.25)
    for i,z in enumerate(levels):
        # The canopy returns below the third row of windows. Keep both its
        # glazing cap and its flashing clear of the sill drip at every angle.
        sill=z+(1.307 if i==2 else .94)
        h=1.92 if i<2 else 1.64
        f.ring('圆楼 · 窗下砌体',TOWER,RADIUS,181.25,343.5,52,z+.139,sill,.427,TERRA)
        f.ring('圆楼 · 窗上砌体',TOWER,RADIUS,181.25,343.5,52,sill+h,
               z+4.489 if i<3 else 24.391,.459,TERRA)
        f.ring('圆楼 · 浅色水平砖带',TOWER,RADIUS+.058,181.25,343.5,39,z-.138,z+.251,.162,BAND)
        last=8 if i==3 else 13
        for j in range(last+1):
            a=181.25+j*162.25/13
            f.ring('圆楼 · 窗间砖墩',TOWER,RADIUS,max(181.25,a-2.983),
                   min(343.5,a+2.983),2,sill,sill+h,.45,TERRA)
            if j==last:
                if last<13:
                    f.ring('圆楼 · 顶层弧廊背墙',TOWER,RADIUS,a+2.983,
                           343.5,19,sill,sill+h,.423,TERRA)
                break
            ang=181.25+(j+.5)*162.25/13
            plane=arc(TOWER,RADIUS-.032,ang,ang+1,1)[0]
            u=f.child(*plane,radians(90+ang))
            casement(u,'圆楼双窗',0,2.203,sill,h,
                     j+3*i,angled=(i,j) in [(0,5),(1,6),(2,2)])
            u.box('圆楼 · 石窗台',0,.095,sill-.022,2.355,.291,.071,BAND)
    f.ring('圆楼 · 砖顶分带',TOWER,RADIUS+.056,181.25,343.5,39,22.52,22.924,.17,BAND)
    f.ring('圆楼 · 檐下带',TOWER,RADIUS,181.25,343.5,39,4.716,4.785,.4,TERRA)
    # Classroom bays in the southeast photo have three ranks over the open
    # ground level, not the seven copied stories in the legacy model.
    for i,h in enumerate([4.78,9.54,14.3]):
        sill=h+1.054
        for j,(p,q) in enumerate(zip(fan,fan[1:])):
            u=f.side(p,q)
            w=dist(p,q)
            center=w*(.549 if j in (0,1,2) else .487)
            win=[1.91,1.89,3.04,2.98,2.86,1.84,3.02,2.83,1.93,2.75,2.8,1.82,2.29,2.56,2.61][j]
            left,right=center-win/2,center+win/2
            u.rect('扇翼 · 窗下砖墙',0,w,.003,.426,h+.312,sill,TERRA)
            u.rect('扇翼 · 窗上过梁',0,w,.002,.44,sill+2.56,h+4.735,TERRA)
            u.rect('扇翼 · 窗间墙',0,left,.001,.448,sill,sill+2.56,TERRA)
            u.rect('扇翼 · 窗间墙',right,w,.001,.448,sill,sill+2.56,TERRA)
            casement(u,'东弧教室',center,win,sill,2.56,i+j,angled=(i,j) in [(1,3),(2,1),(2,8)])
            u.box('东弧教室 · 压槛',center,.03,sill-.021,win+.21,.33,.106,'#BEAEA0')
            # The source shows clusters, clear bays and paired condenser trays.
            if i in (1,2) and j in (2,3,4,5,6,7,8,10,11,13):
                for k in range(2 if j in (2,3,6,7) else 1):
                    x=center+(-.54+k*1.098 if j in (2,3,6,7) else -.24)
                    z=h+.47
                    condenser(u,x,z,i*17+j*3+k)
            if j in (2,5,9,12):
                xx=.224
                u.rod('东弧 · 竖向冷媒管',(xx,-.123,h-.005),(xx,-.123,h+4.777),.044,'#B5A998',9)
                for hh in (.614,3.516):
                    u.box('东弧 · 管卡',xx,-.072,h+hh,.128,.237,.049,METAL)
        f.ring('扇翼 · 浅色水平砖带',WING,FAN+.046,3.85,40.535,15,h-.028,h+.318,.449,BAND)
    f.ring('扇翼 · 窗上部封檐',WING,FAN,3.85,40.535,15,19.033,19.774,.431,TERRA)
    # The narrow upper band is set back from the curved classrooms.
    for j,(p,q) in enumerate(zip(raised,raised[1:])):
        u=f.side(p,q)
        w=dist(p,q)
        if 1<=j<=19:
            u.rect('退台弧廊 · 高窗玻璃',.044,w-.044,-.085,-.024,20.63,22.89,WINDOW[(j//4)%5])
            for t in (0,.25,.5,.75):
                u.box('退台弧廊 · 竖框',w*t,-.103,21.758,.084 if t else .167,.136,2.339,ALU)
            for k,h in enumerate((20.612,22.16,22.88)):
                u.box('退台弧廊 · 横框',w*.5,-.114,h,w,.112,.055 if k==1 else .119,ALU)
        u.box('退台弧廊 · 压顶',w*.5,.059,24.143,w+.024,.291,.16,BAND)
    # The third rank on the round wall lies behind the projected canopy. Use
    # a pair of mild flashings on the far return to avoid a hard cut.
    for h in (18.25,22.52):
        f.ring('圆楼 · 北侧分带',TOWER,RADIUS+.058,24,181.25,34,
               max(20.132,h) if h<20 else h,max(20.38,h+.405),.141,BAND)


def raised_letters(f,b):
    data=json.loads(Path(__file__).with_name('lettering.json').read_text(encoding='utf8'))
    def metal(label,ch,x,y,z,w,h,depth,colour):
        glyph=data[ch]
        pts=[f.point(x+u*w,t,z+v*h) for t in (y,y+depth) for u,v in glyph['points']]
        n=len(glyph['points'])
        faces=glyph['faces']+[(n+c,n+b,n+a) for a,b,c in glyph['faces']]
        faces.extend((a,n+a,n+b,b) for a,b in glyph['edges'])
        f.m.mesh(label+ch,pts,faces,colour)
    for line,x in [('第六教学大楼',63.98),('科技交流中心',61.102)]:
        for i,ch in enumerate(line):
            z=(18.071,16.653,15.298,13.463,11.934,10.488)[i]
            metal('教六 · 西南墙金属字 · ',ch,x,17.363,z,1.401,1.39,.19,'#9D9993')
    # In the low-angle campus photograph only the right-hand six characters
    # clear the hedge and the railing. Leave the obscured left side undecided.
    for i,ch in enumerate('第六教学大楼'):
        metal('教六 · 门楣小字 · ',ch,35.187+.481*i,b-.18,8.239,
              .427,.425,.055,'#C9B99C')
    f.box('平台 · 门头灯座',33.994,b-.15,8.539,.135,.116,.222,METAL)
    f.bar('平台 · 门头灯臂',(33.994,b-.194,8.586),(33.994,b-.342,8.469),.058,.043,ALU)
    f.rod('平台 · 门头罩', (33.994,b-.355,8.48),(33.994,b-.355,8.38),.123,METAL,16)
    f.rod('平台 · 门头灯片',(33.994,b-.355,8.399),(33.994,b-.355,8.366),.093,'#D3C5AA',16)


def sixth_entrance(f,tower,fan):
    # Portal: the broad upper glazing and landing occupy the inset plane.
    # The vertical inscription is on the return 5 m behind it.
    a,b=tower[-1]
    edge=54.44
    tail=fan[0][0]
    # Offset backing at the portal only. Sills, posts, lintels all return to
    # the existing supporting skin. A dark interior is set behind the doors.
    # The 2022 street view shows a transomed four-part light at pool level.
    # The earlier frontal view shows plain masonry at this point.
    for x0,x1 in ((a,44.851),(49.197,edge)):
        f.rect('正门 · 主墙',x0,x1,b-.112,b+.418,.12,4.7,TERRA)
    for z0,z1 in ((.12,.861),(3.558,4.7)):
        f.rect('正门 · 池窗上下墙',44.851,49.197,b-.112,b+.418,z0,z1,TERRA)
    casement(f,'池畔四联窗',47.024,4.346,.861,2.697,2,v=b-.117)
    f.rect('正门 · 门楣',a,edge,b-.131,b+.55,7.696,9.397,PALE_RED)
    f.rect('正门 · 砖混压梁',a,edge,b-.063,b+.457,13.419,19.823,TERRA)
    for x0,x1 in [(a,30.016),(37.94,edge)]:
        f.rect('正门 · 侧墙',x0,x1,b-.123,b+.417,4.717,7.696,TERRA)
    for x0,x1 in [(a,a+1.28),(edge-.91,edge)]:
        f.rect('正门 · 高窗侧墙',x0,x1,b-.097,b+.398,9.38,13.43,TERRA)
    # Three real courses. A subset of the middle lights tilt outward.
    x0,x1=a+1.28,edge-.91
    w=(x1-x0)/22
    f.rect('正门 · 带窗室内楼板',x0-.071,x1+.093,b+.13,b+2.511,9.128,9.365,'#8D806F')
    f.rect('正门 · 高窗内顶板',x0-.093,x1+.128,b+.148,b+2.512,13.411,13.655,'#8E867A')
    f.box('正门 · 帘轨',(x0+x1)*.5,b+.409,13.337,x1-x0,.146,.088,'#C4BAA8')
    for k in range(12):
        xx=x0+.125+k*(x1-x0-.25)/11
        f.box('正门 · 帘轨托架',xx,b+.356,13.421,.064,.509,.128,METAL)
    for j in range(22):
        x=x0+(j+.5)*w
        for lo,hi in ((9.405,10.683),(11.976,13.385)):
            f.box('正门 · 带窗玻璃',x,b+.058,(lo+hi)*.5,w-.034,.026,hi-lo,WINDOW[(j+1)%4])
        angle={3:.214,7:.12,12:.176,15:.231,19:.092}.get(j,0.)
        if not angle:
            f.box('正门 · 带窗玻璃',x,b+.055,11.323,w-.031,.024,1.218,WINDOW[(j+1)%4])
        else:
            dz=1.164
            def P(u,t):
                return x+u,b-.042-t*sin(angle),11.914-t*cos(angle)
            half=(w-.092)*.5
            frame=[P(u,t) for u,t in ((-half,dz),(half,dz),(half,0),(-half,0))]
            points=[f.point(u,v+off*cos(angle),z-off*sin(angle))
                    for off in (0.,.021) for u,v,z in frame]
            faces=[(0,1,2,3),(7,6,5,4),(1,0,4,5),(2,1,5,6),(3,2,6,7),(0,3,7,4)]
            f.m.mesh('正门 · 带窗玻璃上悬扇',points,faces,'#718886')
            for t in (0.,dz):
                f.bar('正门 · 扇边框',P(-half,t),P(half,t),.059,.051,ALU)
            for s in (-1,1):
                u=s*half
                f.bar('正门 · 扇竖框',P(u,0),P(u,dz),.042,.044,ALU)
                f.rod('正门 · 窗扇支撑',P(u,dz*.686),(x+u,b+.017,10.762),.011,METAL,8)
                f.rod('正门 · 扇合页',P(u,0),P(u*.692,0),.033,METAL,10)
        # Trimmed vertical strips pivot below a track. The clear intervals
        # are groups with pulled-back shades, rather than missing panes.
        count=3 if j in (1,5,6,11,18) else 9
        angle=.365+.297*cos(j*1.79)
        for i in range(count):
            xx=x-w*.5+.101+i*(w-.098)/9
            h=3.739-.088*sin(j*.72+i*.45)
            g=f.child(xx,b+.409,angle+.147*sin(i*.715+j))
            g.box('正门 · 竖帘',0,0,13.268-.5*h,.128,.011,h,
                  ('#CDC3A9','#B9A887','#D8CBB0','#C8BAA1')[(i+j//2)%4])
            g.box('正门 · 竖帘配重',0,0,13.295-h,.112,.019,.047,'#847963')
            g.box('正门 · 滑梭',0,0,13.287,.031,.025,.059,ALU)
    for j in range(23):
        f.box('正门 · 带窗竖梃',x0+j*w,b-.012,11.406,.067,.202,4.079,ALU)
    for z,h in [(9.37,.123),(10.688,.068),(11.963,.071),(13.409,.118)]:
        f.box('正门 · 带窗横框',(x1+x0)/2,b-.043,z,x1-x0+.125,.161,h,ALU)
    f.rect('正门 · 浅色窗台',x0-.142,x1+.146,b-.223,b+.31,9.264,9.366,PALE)
    for i,(z,h) in enumerate(((4.768,.382),(9.062,.262),(14.18,.436),(18.878,.404))):
        spans=((a+.005,29.811),(38.137,edge+.013)) if i==0 else ((a+.005,edge+.013),)
        for left,right in spans:
            f.rect('正门 · 浅黄腰线',left,right,b-.145,b+.373,z,z+h,BAND)
        f.rect('正门 · 转折腰线',edge-.197,edge+.069,b-.139,17.577,z-.005,z+h+.009,BAND)
        f.rect('题字墙 · 浅黄腰线',edge+.012,tail+.017,17.461,17.776,z,z+h,BAND)
    f.rect('正门 · 砖墙转折',edge-.407,edge+.006,b-.138,17.572,4.681,19.817,TERRA)
    f.rect('正门 · 侧面勒脚',edge-.175,edge+.059,b-.121,17.55,.085,.974,SAND)
    f.rect('题字墙 · 砖面',edge,tail,17.519,17.978,4.677,20.003,TERRA)
    f.rect('题字墙 · 压顶',edge-.04,tail+.043,17.465,17.859,19.978,20.164,BAND)
    f.rect('题字墙 · 穿堂梁',edge-.072,tail,17.495,18.815,3.999,4.764,TERRA)
    for x,w0 in [(55.19,1.48),(59.037,1.332),(66.0,1.462)]:
        f.box('题字墙 · 架空砖垛',x,18.11,2.104,w0,1.169,4.08,TERRA)
        f.box('题字墙 · 架空柱脚',x,18.113,.548,w0+.043,1.238,.888,SAND)
    f.rect('题字墙 · 架空顶',54.51,65.98,18.704,22.752,4.,4.13,'#695748')
    raised_letters(f,b)
    # Front platform doors and fine metalwork.
    left,right=30.01,37.947
    w=(right-left)/8
    f.rect('平台 · 门内地坪',left-.139,right+.139,b-.007,b+2.448,4.619,4.747,STONE)
    f.rect('平台 · 接缝门槛',left-.152,right+.151,b-.246,b+.078,4.739,4.797,ALU)
    f.rect('平台 · 门内暗踢脚',left-.203,right+.193,b+2.316,b+2.441,4.744,4.903,'#504337')
    f.rect('平台 · 门内上枋',left-.201,right+.149,b+.048,b+2.441,7.591,7.776,'#645C52')
    for x in (left+.074,right-.074):
        f.box('平台 · 门内收口',x,b+1.359,6.184,.146,2.244,2.933,'#867B66')
    for j in range(8):
        x=left+(j+.5)*w
        f.box('平台 · 玻璃门',x,b-.074,6.18,w-.025,.063,2.81,'#5B6D72' if j not in (3,4) else '#4B6264')
        for s in (-1,1):
            f.box('平台 · 门封条',x+s*(w-.082)*.5,b-.168,5.982,.012,.027,2.086,'#303331')
        f.box('平台 · 门闭器',x-.213,b-.214,6.864,.291,.084,.094,METAL)
        f.bar('平台 · 闭门支架',(x-.155,b-.228,6.931),(x+.041,b-.297,6.98),.025,.019,ALU)
        f.box('平台 · 门踢脚',x,b-.149,4.977,w-.021,.096,.248,ALU)
        if j in (1,2,3,4,5,6):
            xx=x+.294*(1 if j%2 else -1)
            f.rod('平台 · 门拉手',(xx,b-.321,5.528),(xx,b-.321,6.482),.023,ALU)
            for h in (5.563,6.445):
                f.rod('平台 · 拉手托脚',(xx,b-.329,h),(xx,b-.095,h),.019,ALU)
    for j in range(9):
        f.box('平台 · 门边框',left+j*w,b-.156,6.205,.064,.138,2.997,ALU)
    f.rect('平台 · 石门套',left-.226,right+.205,b-.257,b+.068,7.524,7.961,PALE)
    for x in (left-.111,right+.111):
        f.box('平台 · 石门套',x,b-.086,6.262,.228,.376,2.862,PALE)
    for z in (6.94,7.443):
        f.box('平台 · 门扇横压条',(left+right)/2,b-.162,z,right-left,.11,.091,ALU)
    # Brick cheek below the upper run. In the 2020 oblique and aerial
    # references its two grilles face the pond, perpendicular to the portal.
    cheek=f.child(40.672,0,pi/2)
    outline=[(.782,-.311),(6.666,-.311),(6.666,4.318),(.782,1.472)]
    points=[cheek.point(u,v,z) for v in (0,.476) for u,z in outline]
    faces=[(0,1,2,3),(7,6,5,4),(1,0,4,5),(2,1,5,6),(3,2,6,7),(0,3,7,4)]
    f.m.mesh('平台下 · 斜砖墙',points,faces,TERRA)
    cheek.rect('平台下 · 收口砖墙',6.666,10.907,.002,.492,-.297,4.313,TERRA)
    cheek.rect('平台下 · 石质勒脚',.737,10.938,-.047,.521,-.261,.487,SAND)
    for x,w in ((7.961,1.729),(9.938,1.051)):
        cheek.box('平台下 · 百叶背板',x,-.011,2.35,w,.09,2.193,DARK)
        for k in range(21):
            cheek.box('平台下 · 通风叶片',x,-.082,1.36+k*.099,w-.033,.085,.034,'#928D87')
        for sign in (-1,1):
            cheek.box('平台下 · 百叶竖框',x+sign*w*.49,-.069,2.349,.047,.128,2.212,ALU)
            cheek.box('平台下 · 百叶横框',x,-.069,2.349+sign*1.09,w+.064,.131,.06,ALU)
    cheek.box('平台下 · 中梃',7.961,-.121,2.349,.051,.057,2.177,ALU)
    # A single projecting condenser is visible at the east return of the
    # grey fascia, above the narrow recess in the college photograph.
    condenser(f.child(edge,0,pi*.5),16.104,15.057,11)
    for x in (a+.154,edge-.15):
        f.rod('正门 · 排水管',(x,b-.25,.108),(x,b-.25,15.07),.079,LIGHT,10)
        for h in (1.376,4.271,8.787,13.077):
            f.rod('正门 · 管卡',(x,b-.25,h),(x,b-.25,h+.091),.108,METAL,10)


def canopy(f):
    """One projecting pier and a glazed space grid returned into the drum."""
    # The first ribs stop at the cylinder. The roof has no second free column.
    def end(y):
        return TOWER[0]+max(0.,RADIUS**2-(y-TOWER[1])**2)**.5
    toe,top=0.017,12.53
    outer=55.21
    grid_x=[14.13+j*2.18 for j in range(19)]+[54.56]
    grid_y=[toe+.147+j*(top-toe-.147)/5 for j in range(6)]
    for j,y in enumerate(grid_y):
        a=end(y)-.065
        f.rect('雨棚 · 纵向钢梁',a,outer-.105,y-.106,y+.106,14.061,14.804,'#434C50')
        f.rect('雨棚 · 梁底翼缘',a-.01,outer-.148,y-.134,y+.135,13.983,14.087,'#58636A')
        if j==5:
            continue
        next_y=grid_y[j+1]-.024
        seam=[(end(v)-.018,v) for v in (y+(next_y-y)*j/8 for j in range(9))]
        poly=[seam[0],(outer-.071,y),(outer-.071,next_y),*seam[:0:-1]]
        for p,q in zip(seam,seam[1:]):
            f.course('雨棚 · 贴弧根部泛水',p,q,14.856,14.981,.131,ALU,-.118)
            f.course('雨棚 · 贴弧止水胶',p,q,14.976,14.997,.054,DARK,-.051)
        f.slab('雨棚 · 夹层玻璃',poly,14.776,14.865,'#9CABB2')
        f.rect('雨棚 · 压板',a,outer-.038,y-.087,y+.088,14.853,14.922,METAL)
    for x in grid_x:
        # A buried first rib once crossed the entire drum because an arc
        # intersection close to zero was confused with a clear full span.
        y=top if x>=TOWER[0]+RADIUS else min(top,TOWER[1]-(RADIUS**2-(x-TOWER[0])**2)**.5)
        if y<=.22:
            continue
        f.rect('雨棚 · 主肋',x-.108,x+.108,.121,y+.021,14.124,14.818,'#465052')
        f.rect('雨棚 · 横向胶缝',x-.048,x+.048,.091,y,14.838,14.922,'#5F6363')
    for x in (14.71,17.22,19.43,21.51,23.07):
        y=TOWER[1]-(RADIUS**2-(x-TOWER[0])**2)**.5
        f.box('雨棚 · 锚固支座',x,y-.066,13.954,.351,.492,.535,DARK)
    start=end(.18)-.355
    f.rect('雨棚 · 银灰封边',start,outer,-.192,.218,13.737,16.011,'#B8B6AF')
    f.rect('雨棚 · 东侧封边',outer-.387,outer+.014,.201,top+.07,13.73,16.019,'#A9AFB1')
    f.rect('雨棚 · 檐下滴水',start-.009,outer+.027,-.217,.235,13.699,13.752,METAL)
    for i in range(1,25):
        f.box('雨棚 · 金属分缝',start+i*(outer-start)/25,-.194,14.87,.023,.023,2.23,'#817E76')
    for i in range(1,8):
        f.box('雨棚 · 东侧分缝',outer+.016,i*1.565,14.87,.024,.023,2.246,METAL)
    f.rect('雨棚 · 顶折板',start-.05,outer+.051,-.244,.288,15.998,16.093,'#D0CCC2')
    f.rect('雨棚 · 东侧折板',outer-.428,outer+.057,.238,top+.083,16.001,16.095,ALU)
    f.box('雨棚 · 独柱',53.183,1.247,6.436,2.56,2.505,14.612,TERRA)
    f.box('雨棚 · 柱脚石',53.183,1.247,.606,2.637,2.582,1.021,SAND)
    for z in (4.917,9.292):
        f.box('雨棚 · 柱分带',53.183,1.247,z,2.598,2.543,.459,BAND)


def inclined(f,name,x,width,y0,y1,z0,z1,d,mat):
    f.sheet(name,[(x-width*.5,y0,z0),(x+width*.5,y0,z0),
                  (x+width*.5,y1,z1),(x-width*.5,y1,z1)],d,mat)


def baluster(f,x,y0,y1,z0,z1,count):
    for i,(h,r) in enumerate(((.132,.024),(.796,.021),(.896,.036))):
        if i==2:
            f.rod('宽阶 · 扶手管',(x,y0-.013,z0+h),(x,y1+.013,z1+h),r,ALU,14)
        else:
            f.bar('宽阶 · 横杆',(x,y0,z0+h),(x,y1,z1+h),r*2,r*2,METAL)
    for j in range(count+1):
        t=j/count
        y=y0+t*(y1-y0)
        z=z0+t*(z1-z0)
        main=j%5==0 or j==count
        if main:
            y_,z_=y,z
            # The collars and square shoes follow the local rake.
            k=(z1-z0)/(y1-y0)
            f.bar('宽阶 · 扶手底座',(x,y_-.056,z_-.056*k),(x,y_+.056,z_+.056*k),
                  .119,.039,METAL)
            f.box('宽阶 · 扶手套箍',x,y,z+.042,.068,.071,.086,ALU)
            for q in (-1,1):
                f.rod('宽阶 · 扶手锚固栓',(x+q*.043,y,z+.015),
                      (x+q*.043,y,z+.034),.009,METAL,6)
        f.box('宽阶 · 立柱' if main else '宽阶 · 栏杆',
              x,y,z+(.419 if main else .46),.048 if main else .023,
              .052 if main else .023,1.007 if main else .679,METAL if main else ALU)


# Top course of the retained R74.4 kerb, in the same local frame as the drum.
# Averaged at the narrow expansion joints. End stations lie inside a stone.
SOUTH_KERB=((22.137,-11.75351,-1.69013),(23.93983,-11.85431,-1.64655),
            (26.18473,-11.97991,-1.60712),(28.42963,-12.10550,-1.58165),
            (30.67452,-12.23109,-1.57026),(32.91942,-12.35670,-1.57433),
            (35.16432,-12.48228,-1.59456),(37.40920,-12.60788,-1.63014),
            (39.65410,-12.73347,-1.67851),(41.741,-12.85026,-1.73321))


def sixth_apron(f,y0,z0):
    """Continuous granite threshold over the old verge and its open margin.
    The street crown is curved. A compact triangulated skin takes its shape
    at the kerb and meets a straight first riser at the other end."""
    points=[]
    for i,((x,y,z),(x1,y1,z1)) in enumerate(zip(SOUTH_KERB,SOUTH_KERB[1:])):
        for j in range(4):
            u=j*.25
            points.append((x+u*(x1-x),y+u*(y1-y),z+u*(z1-z)))
    points.append(SOUTH_KERB[-1])
    rows=[]
    for x,y,z in points:
        y+=.00122
        z+=.00064
        rows.append([(x,y+(y0-y)*t,z+(z0-z)*t) for t in (0.,.17,.33,.5,.67,.83,1.)])
    w=len(rows[0])
    n=w*len(rows)
    faces=[]
    for i in range(len(rows)-1):
        for j in range(w-1):
            k=i*w+j
            for a,b,c in ((k,k+w,k+w+1),(k,k+w+1,k+1)):
                faces.extend(((a,b,c),(c+n,b+n,a+n)))
    outline=[*range(0,n-w,w),*range(n-w,n-1),*range(n-1,w-1,-w),*range(w-1,0,-1)]
    for a,b in zip(outline,outline[1:]+outline[:1]):
        faces.append((b,a,a+n,b+n))
    verts=[f.point(x,y,z-d) for d in (0.,.522) for row in rows for x,y,z in row]
    f.m.mesh('宽阶 · 前沿缓坡',verts,faces,STONE)


def sixth_stairs(f):
    """Three parallel lanes, divided planting troughs and two discrete flights."""
    x0=23.084
    troughs=[x0,x0+4.728,x0+12.976,x0+17.704]
    n=17
    depth=.346
    z0,z2=-.923,4.774
    z1=(z0+z2)*.5
    run=n*depth
    rise=(z2-z0)/(2*n)
    y0=-6.86
    y1=y0+run
    y2=y1+1.75
    y3=y2+run
    sixth_apron(f,y0,z0)
    f.rect('宽阶 · 石质基脚',x0-.467,troughs[-1]+.462,y0-.08,y0+.506,-1.552,z0-.002,GREY)
    f.rect('宽阶 · 中休平台',x0-.45,troughs[-1]+.45,y1-.012,y2+.024,z1-.458,z1,STONE)
    # Set the left rear corner of the terrace against the curved drum.
    deck=[(x0-.454,y3-.041),(troughs[-1]+.453,y3-.041),(troughs[-1]+.453,12.53),
          (25.399,12.53),(24.246,9.68)]
    f.slab('宽阶 · 二层门坪',deck,z2-.499,z2,STONE)
    # A broken bond of broad stone pavers continues onto the upper landing.
    for k in range(7):
        y=y3+.078+k*.807
        xa=22.714+.533*(y-y3)
        f.box('宽阶 · 门坪横缝',(xa+41.124)*.5,y,z2,41.124-xa,.011,.004,'#877E71')
        for j in range(12):
            x=23.311+1.497*j+.748*(k%2)
            if x>40.72 or x<xa+.429:
                continue
            f.box('宽阶 · 门坪纵缝',x,y+.399,z2,.01,.783,.004,'#877E71')
    f.rect('宽阶 · 门坪压边',troughs[-1]+.431,troughs[-1]+.518,y3-.05,12.466,z2-.417,z2+.046,SAND)
    for x in (26.95,36.8):
        f.box('宽阶 · 平台支柱',x,8.945,2.005,.619,.696,4.653,TERRA)
    # Midspan diagonal slab and projecting stone tread noses. The visible
    # underside remains clear, even from a shallow view along the street.
    for l,(start,low) in enumerate(((y0,z0),(y2,z1))):
        mid=x0+8.852
        inclined(f,'宽阶 · 钢筋混凝土梯板',mid,18.427,start,start+run,low+.013,low+17*rise+.013,.449,'#999085')
        for i in range(n):
            y=start+i*depth
            top=low+(i+1)*rise
            f.rect('宽阶 · 石阶',x0-.051,troughs[-1]+.052,y,y+depth,top-rise-.006,top,EDGE if i%3 else '#BEBAB0')
            f.rect('宽阶 · 防滑鼻口',x0-.06,troughs[-1]+.06,y-.018,y+.059,top-.042,top+.004,'#D8D5CB')
            for j in range(1,14):
                x=x0+(troughs[-1]-x0)*j/14
                if any(abs(x-q)<.504 for q in troughs):
                    continue
                f.box('宽阶 · 石材竖缝',x,y-.004,top-rise*.59,.008,.006,rise-.049,'#989793')
                f.box('宽阶 · 踏面拼缝',x,y+.184,top,.008,.269,.004,'#A69D8D')
            f.rect('宽阶 · 阴缝',x0+.116,troughs[-1]-.115,y-.003,y+.004,top-.067,top-.046,'#8E8C84')
        for i,x in enumerate(troughs):
            for s in (-1,1):
                inclined(f,'宽阶 · 石槽侧壁',x+s*.36,.169,start-.04,start+run+.013,
                         low+.36,low+run*rise/depth+.36,.798,SAND)
                inclined(f,'宽阶 · 石槽压顶',x+s*.36,.191,start-.041,start+run+.014,
                         low+.399,low+17*rise+.399,.047,PALE)
                if (i,s) not in [(0,-1),(3,1)]:
                    baluster(f,x+s*.351,start+.102,start+run-.092,low+.427,low+17*rise+.345,20)
            for y,z in ((start,low),(start+run-.128,low+17*rise-.054)):
                f.box('宽阶 · 槽端石',x,y+.052,z+.087,.741,.134,.601,SAND)
            inclined(f,'宽阶 · 槽土',x,.594,start+.051,start+run-.054,low+.331,low+17*rise+.329,.275,'earth')
    for i,x in enumerate(troughs):
        if i in (0,3):
            for s in (-1,1):
                f.box('宽阶 · 转台槽边',x+s*.358,(y1+y2)/2,z1-.044,.175,y2-y1,.806,SAND)
            f.box('宽阶 · 转台槽土',x,(y1+y2)/2,2.073,.541,y2-y1-.031,.294,'earth')
            baluster(f,x+(.35 if i==0 else -.35),y1+.028,y2-.04,z1+.316,z1+.316,9)
            baluster(f,x if i else 23.631,y3+.11,12.276 if i else 8.544,z2+.024,z2+.024,21 if i else 8)
    # Each walking lane remains unobstructed on the rest landing.
    for x0a,x1a in zip(troughs,troughs[1:]):
        for y in (y1+.315,y2-.267):
            f.rect('宽阶 · 平台嵌缝',x0a+.34,x1a-.34,y,y+.016,z1-.002,z1+.004,GREY)


def garden_stone(f):
    """Weathered pond outcrop. Intersect three tilted limestone ribs and
    leave three through-apertures. Derive a connected, editable surface net
    at 44 mm pitch. No image material or external mesher is required."""
    def field(x,y,z):
        # Large bedding planes, then narrow weather fissures. The broken
        # silhouette and the openings persist in the unshaded geometry.
        u=x+.054*sin(8*y+4*z)+.031*sin(15*z-10*x+9*y)
        v=y+.056*sin(5*x-4*z)+.032*sin(7*x+9*y+16*z)
        t=z+.073*sin(5*x+7*y)+.026*sin(13*x-16*y)
        def rib(px,py,pz,a,b,c,lean):
            return (((u-px-(t-pz)*lean)/a)**2+((v-py)/b)**2+((t-pz)/c)**2-1)*.157
        mass=min(rib(-.63,.14,.528,.411,.397,.663,-.38),
                 rib(-.049,-.03,.868,.425,.423,.936,-.135),
                 rib(.482,.092,.695,.334,.309,.735,.388),
                 rib(-.351,.075,1.052,.323,.371,.418,.704),
                 rib(.176,-.142,.457,.459,.319,.437,-.671))
        cut=max(.157-hypot(u+.128+.23*(t-1.146),.76*(t-1.146)),
                .095-hypot(u-.39+.258*(t-.61),.81*(t-.61)),
                .103-hypot(.76*(u+.439),t-.414+.33*u))
        edge=.013*sin(31*x+22*y+12*z)*cos(18*z-16*x-19*y)
        return max(.071-z,mass+edge,cut+.361*edge)
    # Each vertex is the average of the boundary crossings of one cell.
    # Explicit quads around sign-changing edges preserve both sides of holes.
    dx=.044
    nx,ny,nz=60,39,49
    points=[((i-30)*dx,(j-19)*dx,(k-1)*dx)
            for k in range(nz) for j in range(ny) for i in range(nx)]
    values=[field(*p) for p in points]
    # Regularise the checkerboard ambiguity in a few narrow creases.
    # Exactly two crossings per mixed square are required by the dual grid.
    band=[i for i,d in enumerate(values) if abs(d)<.128 and 0<i%nx<nx-1
          and 0<i//nx%ny<ny-1 and 0<i//(nx*ny)<nz-1]
    for _ in range(2):
        old=values[:]
        for i in band:
            values[i]=.4*old[i]+.1*sum(old[i+s]+old[i-s] for s in (1,nx,nx*ny))
    for _ in range(5):
        changed=0
        for i in band:
            for s,t in ((1,nx),(nx,nx*ny),(1,nx*ny)):
                sign=values[i]<0
                if (values[i+s]<0)==sign or (values[i+t]<0)==sign:
                    continue
                if (values[i+s+t]<0)==sign:
                    k=min((i,i+s,i+t,i+s+t),key=lambda a:abs(values[a]))
                    values[k]=.031 if values[k]<0 else -.031
                    changed+=1
        if not changed:
            break
    faces=[]
    crossings={}
    for i,a in enumerate(values):
        for stride,s,t in ((1,nx,nx*ny),(nx,nx*ny,1),(nx*ny,1,nx)):
            j=i+stride
            if j>=len(values) or (a<0)==(values[j]<0):
                continue
            cells=(i,i-s,i-s-t,i-t)
            u=a/(a-values[j])
            p=tuple(v+(w-v)*u for v,w in zip(points[i],points[j]))
            for key in cells:
                crossings.setdefault(key,[]).append(p)
            faces.append(cells if a<0 else cells[::-1])
    index={key:i for i,key in enumerate(crossings)}
    verts=[f.point(49.374+sum(x)/len(x),-.896+sum(y)/len(y),sum(z)/len(z))
           for x,y,z in (zip(*ps) for ps in crossings.values())]
    f.m.mesh('门前 · 池石',verts,[tuple(index[x] for x in face) for face in faces],'#868377')


def forecourt(f):
    # Wet reflecting basin visible to the right in both government/college
    # photographs. Water and the rim are kept off the road.
    f.rect('门前 · 平台基座',40.446,55.903,-3.573,13.069,-2.326,.092,'#A39786')
    f.rect('门前 · 石平台',40.427,55.935,-3.592,13.099,.083,.181,'#C0B4A6')
    f.rect('门前 · 水池阴边',41.361,54.955,-2.789,11.964,.171,.221,'#665F58')
    f.rect('门前 · 浅水面',41.464,54.858,-2.707,11.905,.212,.23,'#647575')
    for x in (41.237,55.084):
        f.box('门前 · 池沿',x,4.595,.223,.264,14.934,.211,'#D4C6B1')
    for y in (-2.9,12.087):
        f.box('门前 · 池沿',48.152,y,.217,14.102,.269,.222,'#CCBCAA')
    garden_stone(f)
    # Stone retaining wall with real grille blades and a return pipe.
    f.rect('门前 · 花台',41.12,55.915,-5.019,-3.532,-1.87,.155,'#B09C82')
    f.rect('门前 · 花台压顶',41.092,55.97,-5.076,-4.711,.144,.239,'#D2C6B3')
    f.rect('门前 · 花台种植土',41.157,55.848,-4.684,-3.605,.149,.212,'earth')
    for x in (52.114,54.818):
        f.box('门前 · 通风孔',x,-5.041,-.531,1.533,.069,.365,DARK)
        for i in range(5):
            f.box('门前 · 通风铝片',x,-5.091,-.662+i*.061,1.48,.088,.031,ALU)
    for i in range(7):
        x=41.22+i*2.067
        f.box('门前 · 石缝',x,-5.021,-.467,.019,.021,1.207,'#91806B')
    f.rod('门前 · 排水管',(53.373,-5.163,-1.739),(53.373,-5.163,.011),.105,PALE,10)
    f.rod('门前 · 排水管',(53.373,-5.175,.009),(53.373,-4.94,.078),.104,PALE,10)


def sixth(m):
    m.site('south-sixth','第六教学大楼 · 西南宽阶与弧形东翼',SIX_BASE,pad=SIX)
    f=sixth_frame(m)
    tower,fan,raised=sixth_envelope(f)
    sixth_bows(f,tower,fan,raised)
    sixth_entrance(f,tower,fan)
    canopy(f)
    sixth_stairs(f)
    forecourt(f)
    sixth_rooftops(f,tower)
    sixth_arcade(f)
    roof_joints(f,tower,fan,raised)
    canopy_connections(f)


# Former dining hall. The centre is proud of both side wings by 1.165 m.
# Outside wall dimensions fit the footprint described in the campus schedule.
MAIN_X, MAIN_Y = 14.30, 5.59
END_X, END_Y = 25.00, 4.425
WOOD, DRAGON, IVORY = '#854D37', '#355949', '#D6BA97'
OXIDE, MUSTARD, CLAY = '#7D4438', '#CA8E42', '#A55F49'
TILE, RIDGE = '#538073', '#88A08A'
SASH, PORCH = '#372D29', '#664036'
PANES = ('#303F41','#4B5452','#3C4544','#33413E','#3F494C')


def roof_profile(run,rise,y,d):
    """The ridge is steep, the flared drip line almost level. Both roof
    surfaces meeting along a diagonal use exactly the same lift at d=0."""
    t=y/run
    return rise*t*(.395+.605*t)+.421*(1-t)**4*max(0.,1-d/2.58)**2


def turned(f,name,base,profile,mat,n=12,outward=False):
    """Turn a sequence of height/radius pairs about +z or the street normal.
    Closely paired rings allow a rolled lip and inset centre within one casting."""
    x,y,z=base
    pts=[]
    faces=[tuple(range(n-1,-1,-1))]
    for j,(h,r) in enumerate(profile):
        for i in range(n):
            a=i*tau/n
            u=x+r*cos(a)
            v=r*sin(a)
            pts.append(f.point(u,y-h,z+v) if outward else f.point(u,y+v,z+h))
            if j:
                a=(j-1)*n+i
                b=(j-1)*n+(i+1)%n
                faces.append((a,b,b+n,a+n))
    faces.append(tuple(range(len(pts)-n,len(pts))))
    f.m.mesh(name,pts,faces,mat)


def tile_field(f,label,lo,hi,run,z0,rise,hip_left=True,hip_right=True,
               street=True):
    """Closed corrugated roof skin. Each green roll runs up the slope to
    its intersection with the hip. A second outline and a single underside
    fan seal the cut edge, with the ridges and upturned tips modelled apart."""
    n=round((hi-lo)/.240)
    dx=(hi-lo)/n
    rows=(0.,.145,.343,.527,.703,.856,.9987) if street else (0.,.22,.483,.748,.9984)
    nr=len(rows)
    profile=[(-.5,-.021),(-.352,-.016),(-.284,.002),(-.251,.037),
             (-.176,.061),(-.087,.076),(0.,.081),(.087,.076),
             (.176,.061),(.251,.037),(.284,.002),(.352,-.016)] if street else [
             (-.5,-.018),(-.294,.001),(-.212,.054),(0.,.084),(.212,.054),(.294,.001)]
    pts=[]
    for i in range(n+1):
        for q,h in profile if i<n else profile[:1]:
            x=lo+(i+.5+q)*dx
            x=max(lo+.003,min(hi-.003,x))
            d=min(x-lo if hip_left else 1e5,hi-x if hip_right else 1e5)
            for t in rows:
                y=t*min(run,d)
                z=roof_profile(run,rise,y,max(0,d-y))+z0
                pts.append(f.point(x,y,z+h))
    nx=len(pts)//nr
    last=(nx-1)*nr
    faces=[]
    for i in range(nx-1):
        for j in range(nr-1):
            a=i*nr+j
            faces.extend([(a,a+nr,a+nr+1),(a,a+nr+1,a+1)])
    outline=[*range(0,last,nr),*range(last,last+nr-1),
             *range(last+nr-1,nr-1,-nr),*range(nr-1,0,-1)]
    m=len(pts)
    length=len(outline)
    pts += [(pts[j][0],pts[j][1],pts[j][2]-.148) for j in outline]
    mid=len(pts)
    pts.append(f.point((lo+hi)*.5,.379*run,z0-.191+.11*rise))
    for i,a in enumerate(outline):
        j=(i+1)%length
        faces.extend([(a,m+i,m+j,outline[j]), (mid,m+j,m+i)])
    f.m.mesh(label+' · 曲面琉璃筒瓦',pts,faces,TILE)
    # Corner kick and fascia follow the tile profile, including the returns.
    def fascia(x):
        d=min(x-lo if hip_left else 1e5,hi-x if hip_right else 1e5)
        return z0+roof_profile(run,rise,.014,d)
    nodes=[lo,hi]
    for t in (.37,.89,1.62,2.64):
        if hip_left:
            nodes.append(lo+t)
        if hip_right:
            nodes.append(hi-t)
    nodes.sort()
    for a,b in zip(nodes,nodes[1:]):
        f.bar(label+' · 连檐板',(a,.179,fascia(a)-.151),
              (b,.179,fascia(b)-.151),.216,.214,OXIDE)
    if street:
        for i in range(n):
            x=lo+(i+.5)*dx
            z=fascia(x)
            # The closed circular barrel ends are stepped into their own
            # socket. A separate concave flat tile drops between each pair.
            turned(f,label+' · 瓦当',(x,0,z+.008),
                   [(-.173,.067),(.019,.069),(.028,.077),(.044,.076),
                    (.052,.062),(.046,.052),(.044,.024),(.053,.017)],
                   RIDGE,14,True)
            if i:
                u=x-dx*.5
                z1=fascia(u)
                f.sheet(label+' · 勾头滴水',
                        [(u-.082,.084,z1-.016),(u-.091,-.014,z1-.049),
                         (u,-.024,z1-.098),(u+.091,-.014,z1-.049),
                         (u+.082,.084,z1-.016)],.032,'#708970')
            if i%2==0:
                f.bar(label+' · 檐椽头',(x,.071,z-.27),
                      (x,1.17,z-.106),.111,.102,OXIDE)


def hip_roof(f,main,side=1):
    """Four slopes on central volume. Each lower wing terminates beneath
    the higher roof instead of introducing an exposed inner hip or gable."""
    label='正厅' if main else ('东梢间' if side>0 else '西梢间')
    h=6.64 if main else 5.411
    eave=4.774 if main else 4.302
    lift=2.881 if main else 2.314
    xl,xr=(-15.39,15.39) if main else ((9.539,25.878) if side>0 else (-25.878,-9.539))
    ends=(-1,1) if main else (side,)
    tile_field(f.child(0,-h),label+'南坡',xl,xr,h,eave,lift,-1 in ends,1 in ends)
    tile_field(f.child(0,h,pi),label+'北坡',-xr,-xl,h,eave,lift,1 in ends,-1 in ends,False)
    left=xl+h if -1 in ends else xl
    right=xr-h if 1 in ends else xr
    peak=eave+lift
    f.rect(label+' · 正脊胎',left-.08,right+.08,-.114,.114,peak-.119,peak+.142,DRAGON)
    f.rod(label+' · 绿琉璃正脊',(left-.08,0,peak+.131),(right+.08,0,peak+.131),.107,RIDGE,9)
    for sign in ends:
        x=xl if sign<0 else xr
        tile_field(f.child(x,0,sign*pi*.5),label+('东坡' if sign>0 else '西坡'),
                   -h,h,h,eave,lift,street=False)
        for sy in (-1,1):
            points=[]
            for i in range(12):
                t=i/11
                y=t*h
                z=eave+roof_profile(h,lift,y,0)
                points.append((x-sign*y,sy*(h-y),z+.053))
            for p,q in zip(points,points[1:]):
                f.bar(label+' · 戗脊胎',p,q,.256,.172,DRAGON)
            conduit(f,label+' · 琉璃垂脊',[(a,b,c+.082) for a,b,c in points],.083,RIDGE,12)
            conduit(f,label+' · 翘角封头',
                    [(x-sign*u,sy*(h-u),eave+v) for u,v in
                     ((.216,.511),(.113,.524),(0,.558),(-.082,.625),(-.118,.705))],
                    .057,JADE,10)
        # Short upcurl on the end of the ridge. No inferred animal figures.
        xx=x-sign*h
        path=[(xx+sign*u,0,peak+v) for u,v in
              ((-.11,.14),(.097,.18),(.225,.255),(.31,.402),(.306,.484),(.229,.553))]
        conduit(f,label+' · 脊端上卷',path,.047,DRAGON,12)
        conduit(f,label+' · 脊端压条',
                [(a,b,c-.029) for a,b,c in path[:4]],.059,JADE,10)


def hall_lamp(f,x,z):
    turned(f,'外墙灯 · 背盘',(x,0,z),[(-.009,.082),(.019,.083),(.043,.064),
           (.049,.035)],SASH,16,True)
    conduit(f,'外墙灯 · 曲臂',[(x,-.04,z),(x,-.09,z+.011),(x,-.121,z+.058),
            (x,-.15,z+.072),(x,-.195,z+.07),(x,-.227,z+.043),
            (x,-.243,z),(x,-.245,z-.046)],.014,SASH,9)
    turned(f,'外墙灯 · 搪瓷灯罩',(x,-.245,z),
           [(-.093,.126),(-.078,.127),(-.059,.079),(-.049,.043),
            (-.019,.034),(-.01,.025)],SASH,18)
    turned(f,'外墙灯 · 磨砂灯泡',(x,-.245,z),
           [(-.199,.014),(-.188,.039),(-.166,.051),(-.117,.052),(-.085,.043)],'#EED8AD',14)
    hoop(f,'外墙灯 · 灯罩卷口',(x,-.245,z-.088),.126,.0053,'#6D5F50',vertical=False,n=18)


def bead(f,name,x,y,z,width,height,t,d,mat):
    for a in (-1,1):
        f.box(name,x+a*(width-t)*.5,y,z,t,d,height,mat)
        f.box(name,x,y-.0015,z+a*(height-t)*.5,width-1.68*t,d,t,mat)


def hall_sash(f,x,w,sill,head,no,opened=0):
    """Metal casements below a two-light transom. Hinges are at the outer
    jambs. The open leaves turn outward about that edge and retain their rails."""
    top=head-.608
    z=(sill+top)/2
    mid=(sill+head)/2
    th=top-sill
    f.box('钢窗 · 侧向玻璃反光',x,.208,(top+head)/2,w-.047,.029,.592,PANES[(no+1)%5])
    f.box('钢窗 · 上亮分格',x,.143,(top+head)/2,.045,.089,.62,SASH)
    for k in (-1,1):
        f.box('钢窗 · 边框',x+k*(w-.027)/2,.121,mid,.067,.136,head-sill+.019,SASH)
    for z0 in (sill,top,head):
        f.box('钢窗 · 横梃',x,.132,z0,w+.016,.121,.064,SASH)
    dx=w/3
    for k in (-1,0,1):
        xx=x+k*dx
        if k and opened==k:
            pivot=f.child(x+k*(w/2-.044),.083,k*1.33)
            xx=-k*(dx/2-.029)
            pivot.box('钢窗 · 外开玻扇',xx,0,z,dx-.061,.026,th-.046,'#637574')
            for s in (-1,1):
                pivot.box('钢窗 · 外开边梃',xx+s*(dx-.081)*.5,0,z,.046,.063,th-.018,SASH)
            for j in (0,1,2,3):
                pivot.box('钢窗 · 外开横梃',xx,-.023,sill+.017+(th-.034)*j/3,
                          dx-.037,.05,.036,SASH)
            bead(pivot,'钢窗 · 玻璃压线',xx,-.033,z,dx-.116,th-.071,.013,.017,'#635349')
            for h0 in (sill+.117,top-.134):
                pivot.rod('钢窗 · 合页轴',(0,-.014,h0-.074),(0,-.014,h0+.074),.019,'#705F4F',9)
                pivot.box('钢窗 · 合页片',-k*.037,-.016,h0,.074,.021,.127,SASH)
            xh=-k*(dx-.066)
            pivot.box('钢窗 · 窗扣',xh,-.052,z,.044,.042,.111,SASH)
            conduit(pivot,'钢窗 · 执手',[(xh,-.057,z),(xh,-.105,z),
                    (xh+k*.022,-.117,z-.001),(xh+k*.124,-.117,z-.009)],.012,'#928470',7)
            f.bar('钢窗 · 伸缩撑挡',(x+k*(w/2-.321),.102,sill+.072),
                  (x+k*(w/2-.135),-.314,sill+.112),.018,.012,'#625A4C')
            continue
        f.box('钢窗 · 固定玻扇',xx,.199,z,dx-.019,.023,th-.04,
              PANES[(no+k)%5] if k else '#343E3B')
        bead(f,'钢窗 · 压缝细框',xx,.157,z,dx-.055,th-.065,.014,.037,'#604D46')
        if k:
            for h in (-th/6,th/6):
                f.box('钢窗 · 扇内细格',xx,.145,z+h,dx-.029,.066,.035,SASH)
    for k in (-1,1):
        f.box('钢窗 · 竖梃',x+k*dx*.5,.114,z,.05,.101,th,SASH)
    bead(f,'钢窗 · 上亮内线',x,.152,(head+top)*.5,w-.079,.549,.018,.038,'#594A3F')
    if w<2.1:
        bead(f,'梢间 · 中窗内嵌线',x,.135,z,dx-.166,th-.19,.027,.052,'#685243')
        bead(f,'梢间 · 中窗镶边',x,.123,z,dx-.248,th-.393,.013,.024,'#887055')
        f.box('梢间 · 中窗蓝色玻璃',x,.163,z,dx-.262,.022,th-.408,'#303C49')
    f.box('钢窗 · 挑窗台',x,.137,sill-.057,w+.178,.457,.126,'#8F6956')
    n=round((w+.22)/.075)
    p=(w+.22)/n
    for j in range(n):
        fx=x+(j-(n-1)*.5)*p
        f.box('钢窗 · 竖砌窗台砖',fx,-.056,sill-.053,p-.005,.162,.138,
              ('#B5836B','#B27759','#BA8566','#A87862','#BD8B70')[(3*j+no)%5])
    f.box('钢窗 · 滴水线',x,-.105,sill-.119,w+.183,.016,.024,'#765448')


def raised_panel(f,x,y,z,w,h):
    """Sunken painted edge, bevel line and a veneered timber panel."""
    f.box('木门 · 下扇芯',x,y-.011,z,w-.039,.038,h-.033,'#9C633F')
    bead(f,'木门 · 门芯槽',x,y-.016,z,w+.019,h+.019,.025,.026,'#633C29')
    bead(f,'木门 · 木压条',x,y-.038,z,w,h,.026,.031,'#A6714F')


def portrait_light(f,x,y,z,w,h):
    f.box('木门 · 侧扇小窗',x,y+.018,z,w-.026,.024,h-.031,'#374441')
    bead(f,'木门 · 玻璃压条',x,y-.022,z,w,h,.029,.048,'#966043')
    bead(f,'木门 · 密封条',x,y-.006,z,w-.047,h-.047,.009,.018,'#3D342D')


def hall_portal(f,side=False,back=False):
    """Three running glass lights in a timber sidelight or door leaf."""
    h=2.967 if side else 3.344
    width=1.727 if side else 2.961
    gap=1.576 if side else 1.69
    lintel=2.291 if side else 2.466
    body=lintel-.088
    for sign in (-1,1):
        f.box('木门 · 厚实边梃',sign*(width-.08)*.5,.127,(h+.073)/2,.119,.22,h-.014,WOOD)
    for z in (h,lintel):
        f.box('木门 · 通长上枋',0,.142,z,width+.03,.206,.097,WOOD)
    f.box('木门 · 门上亮窗',0,.188,(h+lintel)/2,width-.089,.027,h-lintel-.069,
          '#9EAFAE' if back else '#33403D')
    if not side:
        for s in (-1,1):
            f.box('木门 · 高边梃',s*(gap+.089)*.5,.122,(h+.073)/2,.098,.188,h-.014,WOOD)
            xx=s*(gap+width)*.25
            m=(width-gap)*.5-.116
            f.box('木门 · 侧扇底板',xx,.142,.432,m,.162,.713,WOOD)
            raised_panel(f,xx,.059,.459,m-.11,.562)
            bottom=.793
            pitch=(lintel-.058-bottom)/3
            for j in (-1,1):
                f.box('木门 · 侧扇直梃',xx+j*(m-.062)*.5,.13,(bottom+lintel)*.5,
                      .076,.159,lintel-bottom,WOOD)
            for j in range(4):
                f.box('木门 · 侧扇横梃',xx,.131,bottom+j*pitch,m-.071,.157,.112,WOOD)
                if j<3:
                    portrait_light(f,xx,.083,bottom+(j+.5)*pitch,m-.117,pitch-.098)
            bead(f,'木门 · 上亮侧格细线',xx,.154,(lintel+h)*.5,m-.19,h-lintel-.277,
                 .016,.047,'#886B49')
            for sign in (-1,1):
                f.box('木门 · 上亮细线贯通',xx+sign*(m-.19)*.5,.154,(lintel+h)*.5,
                      .011,.043,h-lintel-.072,'#8B765A')
                f.box('木门 · 上亮细线贯通',xx,.156,(lintel+h)*.5+sign*(h-lintel-.277)*.5,
                      m+.038,.044,.013,'#8B765A')
    bead(f,'木门 · 上亮细线',0,.156,(lintel+h)*.5,gap-.228,h-lintel-.277,.017,.043,'#937356')
    for sign in (-1,1):
        f.box('木门 · 中亮细线贯通',sign*(gap-.228)*.5,.157,(lintel+h)*.5,
              .011,.042,h-lintel-.069,'#937356')
        f.box('木门 · 中亮细线贯通',0,.157,(lintel+h)*.5+sign*(h-lintel-.277)*.5,
              gap+.013,.041,.012,'#937356')
    bead(f,'木门 · 外框贴脸',0,.002,(h+.103)*.5,width+.091,h-.024,.047,.053,'#794633')
    for s in (-1,1):
        pivot=f.child(s*gap/2,.165,0 if side or back else -s*1.337)
        # On the main entrance the two leaves swing inward, framing the
        # view through to the glazed rear vestibule.
        d=gap*.491
        u=-s*d*.5
        pivot.box('木门 · 下扇板',u,0,.407,d,.083,.672,WOOD)
        raised_panel(pivot,u,-.042,.419,d-.162,.535)
        for dz in (.283,1.212,lintel-.256):
            pivot.rod('木门 · 黄铜轴套',(0,-.039,dz-.068),(0,-.039,dz+.068),.012,'#A78C5E',8)
            pivot.box('木门 · 合页片',-s*.044,-.054,dz,.078,.012,.106,'#745D42')
        for j in range(3):
            bead(pivot,'木门 · 门扇压条',u,-.045,.759+(j+.5)*(lintel-.812)/3,
                 d-.118,(lintel-.812)/3-.041,.021,.025,'#9A6347')
        for k in (-1,1):
            pivot.box('木门 · 竖梃',u+k*(d-.046)/2,0,.076+body*.5,.081,.106,body,WOOD)
        pivot.box('木门 · 门芯玻璃',u,.013,(lintel+.714)*.5,d-.102,.045,lintel-.717,
                  '#9EAFAE' if back else '#374446')
        for j in range(4):
            pivot.box('木门 · 横梃',u,-.013,.759+j*(lintel-.812)/3,d-.064,.099,.061,WOOD)
        # Fix through the meeting stile, clear of the glass. A pull and
        # escutcheon on each side can be seen through the swing angle.
        hx=-s*(d-.034)
        pivot.box('木门 · 扇边包铜',-s*(d+.013),0,1.055,.009,.104,.579,'#735539')
        for face in (-1,1):
            def P(x,y,z):
                return x,face*y,z
            pivot.box('木门 · 拉手底板',hx,face*.056,1.117,.067,.014,.561,'#A17C4E')
            for h0 in (.871,1.363):
                pivot.rod('木门 · 把手底座',P(hx,.061,h0),P(hx,.079,h0),.039,'#927751',12)
                pivot.rod('木门 · 拉手连接',P(hx,.073,h0),P(hx,.148,h0),.017,'#AD9061',12)
                for k in (-1,1):
                    pivot.rod('木门 · 把手螺丝',P(hx+k*.023,.078,h0),P(hx+k*.023,.084,h0),
                              .0048,'#D1B882',7)
                pivot.rod('木门 · 拉手箍',P(hx,.133,h0-.029),P(hx,.133,h0+.031),.023,'#D1B882',14)
            pivot.rod('木门 · 拉手',P(hx,.133,.844),P(hx,.133,1.391),.019,'#B69A67',14)
            pivot.rod('木门 · 锁芯',P(hx,.063,.993),P(hx,.08,.993),.025,'#705034',16)
            pivot.rod('木门 · 锁面',P(hx,.079,.993),P(hx,.085,.993),.019,'#C5A369',14)
            pivot.box('木门 · 钥匙槽',hx,face*.086,.99,.0046,.004,.023,'#36281C')
        pivot.box('木门 · 门底铜条',u,-.046,.152,d-.084,.018,.046,'#866441')
        for j in range(5):
            x=u+(j-2)*.151
            pivot.rod('木门 · 门底铜钉',(x,-.051,.151),(x,-.059,.151),.0058,'#C5A369',7)
        if side:
            for k in (-2,-1,0,1,2):
                pivot.box('东门 · 直格',u+k*.107,-.069,1.504,.018,.019,1.452,'#654937')
            for k in range(7):
                pivot.box('东门 · 横格',u,-.065,.844+k*.214,d-.088,.021,.016,'#654937')
    f.rect('木门 · 石槛',-width/2-.15,width/2+.15,-.207,.487,.058,.103,GREY)
    if not side and not back:
        for k in (-1,1):
            f.box('门廊 · 金属侧板',k*2.382,-.961,2.222,.108,2.191,4.372,PORCH)
            f.box('门廊 · 收边',k*2.382,-2.061,2.225,.118,.068,4.374,'#7E523C')
            f.box('门廊 · 边饰',k*1.884,-.052,1.742,.032,.072,1.752,SASH)
            for h0 in (.961,2.58):
                f.box('门廊 · 边饰托脚',k*1.884,-.03,h0,.067,.108,.067,METAL)
            for j in (-1,1):
                f.box('门廊 · 立柱折边',k*2.382+j*.055,-2.031,2.226,.022,.084,4.372,'#573D31')
            f.box('门廊 · 柱脚折边',k*2.382,-.968,.13,.127,2.202,.141,'#583E34')
            for h0 in (.961,2.58):
                f.rod('门廊 · 边饰底座',(k*1.884,-.019,h0),(k*1.884,.007,h0),.056,'#5C4B3C',16)
                f.rod('门廊 · 边饰螺钉',(k*1.884,-.067,h0),(k*1.884,-.095,h0),.012,'#987C55',8)
            f.box('门廊 · 侧杆黄铜接边',k*1.886,-.096,1.766,.018,.019,1.57,'#806245')
            for j in range(6):
                z0=.253+.786*j
                f.rod('门廊 · 立边沉头钉',(k*2.382,-2.103,z0),(k*2.382,-2.112,z0),.012,'#885E49',9)
        for i in range(4):
            f.box('木门 · 门槛刻线',0,-.157+.033*i,.103,gap+.185,.013,.004,'#604D3F')
        f.box('木门 · 石槛包边',0,-.203,.093,gap+.263,.019,.031,'#976748')
        f.box('木门 · 门内过渡条',0,.445,.101,gap+.253,.038,.017,'#B08B57')
        f.rect('门廊 · 钢板挑檐',-2.452,2.452,-2.102,.127,4.313,4.427,PORCH)
        f.rect('门廊 · 前檐折边',-2.464,2.464,-2.122,-2.046,4.283,4.445,'#815439')


        f.rect('门廊 · 门楣滴水',-2.455,2.455,-2.148,-2.09,4.371,4.397,'#AD724F')
        for i in range(13):
            f.box('门廊 · 吊顶分缝',-2.257+i*.376,-1.002,4.313,.008,2.1,.013,'#402C25')
        # The small angled notice board is visible on the right. No legible text.
        u=f.child(2.818,-1.877,.117)
        notice(u)


def notice(u):
    """Etched sloping metal plaque. Reproduce the pale traces and spacing
    only. Neither a transcription nor a new name has been inferred."""
    u.rod('门口 · 斜牌立杆',(0,0,-.628),(0,0,1.074),.014,'#B49776',14)
    u.rod('门口 · 铜牌杆套',(0,0,.971),(0,0,1.067),.025,'#956A46',16)
    u.rod('门口 · 转轴',(-.086,0,1.06),(.086,0,1.06),.016,'#7B533B',14)
    for k in (-1,1):
        u.bar('门口 · 斜牌托臂',(k*.052,0,1.051),(k*.112,.039,1.096),.019,.027,'#7B533B')
    def at(x,t,n):
        return x,.647*t-.7625*n,1.091+.7625*t+.647*n
    def line(name,x,t,w,h,r,d,col):
        u.bar(name,at(x,t-h*.5,r),at(x,t+h*.5,r),w,d,col)
    line('门口 · 展示斜牌',0,0,.448,.269,0,.021,'#886449')
    for sign in (-1,1):
        line('门口 · 斜牌压边',sign*.204,0,.006,.22,.017,.004,'#C2A47E')
        line('门口 · 斜牌压边',0,sign*.109,.408,.006,.017,.004,'#C2A47E')
        for k in (-1,1):
            u.rod('门口 · 斜牌铆钉',at(sign*.193,k*.099,.017),
                  at(sign*.193,k*.099,.022),.006,'#D8C6A9',8)
    # Approximate luminance runs sampled from the central 23 x 11 px of
    # the frontal photo. Do not turn blurred traces into a fabricated name.
    # Fine discontinuities and varying reflectance follow the source.
    field=(
        '......44343332.........',
        '.....344444444345......',
        '.........33333333......',
        '......2444....3........',
        '.......................',
        '32553.3543...2....443..',
        '4332..4555.3443.345543.',
        '4454455444345543454442.',
        '235..24433433333334344.',
        '233....233...333.3.3...',
        '.3.....................')
    # The surviving marks are continuous shallow etching on a single plate.
    # Blend the measured luminance field over the smooth metal substrate.
    from math import exp
    def signal(x,t):
        a=x/.0125+11
        b=(.068-t)/.0131
        power=0.
        for j in range(max(0,int(b)-2),min(len(field),int(b)+3)):
            for k in range(max(0,int(a)-2),min(23,int(a)+3)):
                if field[j][k]!='.':
                    power+=int(field[j][k])*exp(-1.57*((a-k)**2+(b-j)**2))
        return min(1.,power*.116)
    w,h=79,43
    front=[]
    back=[]
    faces=[]
    for j in range(h):
        for i in range(w):
            x=.425*(i/(w-1)-.5)
            t=.244*(j/(h-1)-.5)
            front.append(u.point(*at(x,t,.0156+.00061*signal(x,t))))
            back.append(u.point(*at(x,t,.008)))
            if i and j:
                k=i+j*w
                faces.append((k-w-1,k-w,k,k-1))
    n=w*h
    faces.extend(tuple(n+p for p in reversed(face)) for face in faces[:])
    outline=[*range(w-1),*range(w-1,n-1,w),*range(n-1,n-w,-1),*range(n-w,0,-w)]
    for a,b in zip(outline,outline[1:]+outline[:1]):
        faces.append((b,a,a+n,b+n))
    u.m.mesh('门口 · 铜牌浅蚀残迹',front+back,faces,'#906E52')


def painted_beam(f,left,right,head,posts,porch=False):
    z=head+.064
    f.rect('檐下 · 朱红横枋',left,right,-.15,.411,z-.108,z+.217,OXIDE)
    f.rect('檐下 · 墨绿地仗',left+.013,right-.013,-.064,.361,z+.182,z+.769,DRAGON)
    f.rect('檐下 · 碧色压条',left-.03,right+.03,-.19,.221,z+.212,z+.277,'#387266')
    f.rect('檐下 · 朱红檐枋',left+.005,right-.005,-.346,.335,z+.741,z+1.029,OXIDE)
    for a,b in zip(posts,posts[1:]):
        f.rect('檐下 · 赭黄彩枋',a+.253,b-.253,-.103,-.02,z+.297,z+.699,MUSTARD)
        for x in (a+.316,b-.316):
            f.box('檐下 · 赭黄封头',x,-.112,z+.498,.111,.037,.406,IVORY)
    for i,x in enumerate(posts):
        if porch and i==len(posts)//2:
            continue
        f.box('檐下 · 斗拱承托',x,-.137,z+.499,.308,.349,.57,'#7D4939')
        f.box('檐下 · 斗拱出跳',x,-.206,z+.677,.493,.522,.164,OXIDE)
        f.box('檐下 · 斗口白边',x,-.194,z+.281,.316,.326,.107,IVORY)
        f.box('檐下 · 托木绿脚',x,-.172,z+.193,.291,.313,.093,'#45816A')
        f.box('檐下 · 斗口白边',x,-.219,z+.769,.492,.511,.068,IVORY)


def hall_wall(f,left,right,openings,main,posts,back=False,ends=False):
    """A wall built around its openings. Use the outer face as y=0."""
    head=3.398 if main else 3.009
    sill=1.197 if main else 1.042
    depth=.377 if main else .354
    last=left
    for i,(x,w,kind) in enumerate(openings):
        edge=x-w/2
        f.rect('原膳堂 · 窗间砖墙',last,edge,0,depth,.261,head,BRICK)
        f.rect('原膳堂 · 石勒脚',last,edge,-.023,depth+.012,.041,.273,GREY)
        if i and not back and not ends and abs((last+edge)*.5)>2.504:
            hall_lamp(f,(last+edge)*.5,head-.987)
        if kind in ('door','side'):
            hall_portal(f.child(x,0),side=(kind=='side'),back=back)
        else:
            f.rect('原膳堂 · 窗下砖墙',edge,x+w/2,.001,depth,.257,sill,BRICK)
            f.rect('原膳堂 · 石勒脚',edge,x+w/2,-.021,depth+.011,.043,.275,GREY)
            hall_sash(f,x,w,sill,head,i,int(kind))
        last=x+w/2
    f.rect('原膳堂 · 窗间砖墙',last,right,0,depth,.259,head,BRICK)
    f.rect('原膳堂 · 石勒脚',last,right,-.023,depth+.012,.041,.273,GREY)
    painted_beam(f,left,right,head,posts,main and not back)


def hall_structure(f):
    # Clear-through central sight line, with a low sill for the open doors.
    # There is no invented floor plan behind the street windows.
    poly=[(-MAIN_X,-MAIN_Y),(MAIN_X,-MAIN_Y),(MAIN_X,-END_Y),
          (END_X,-END_Y),(END_X,END_Y),(MAIN_X,END_Y),
          (MAIN_X,MAIN_Y),(-MAIN_X,MAIN_Y),(-MAIN_X,END_Y),
          (-END_X,END_Y),(-END_X,-END_Y),(-MAIN_X,-END_Y)]
    f.slab('原膳堂 · 条石基础',poly,-1.222,.054,GREY)
    f.slab('原膳堂 · 门内地坪',poly,.047,.083,'#B9A995')
    for back in (False,True):
        face=f.child(0,0,pi if back else 0)
        posts=[i*3.553 for i in range(-4,5)]
        openings=[]
        for i in range(-3,4):
            if not i:
                openings.append((0,3.007,'door'))
            else:
                left_open=-1 if i==-2 else 1 if i==2 else 0
                openings.append((i*3.814,2.206,0 if back else left_open))
        hall_wall(face.child(0,-MAIN_Y),-MAIN_X,MAIN_X,openings,True,posts,back)
        for s in (-1,1):
            left,right=sorted((s*(MAIN_X-.341),s*END_X))
            posts=[left+.219+(right-left-.438)*i/3 for i in range(4)]
            openings=[]
            for j in range(3):
                x=s*(16.63+j*3.233)
                if s==1 and not j and not back:
                    openings.append((x,1.733,'side'))
                else:
                    openings.append((x,1.91,-1 if not back and j==1 else 0))
            hall_wall(face.child(0,-END_Y),left,right,sorted(openings),False,posts,back)
        # Main body exposes only the short stepped returns at either end.
        for s in (-1,1):
            last=face.child(s*MAIN_X,-MAIN_Y,s*pi/2)
            a,b=sorted((s*.026,s*(MAIN_Y-END_Y+.338)))
            last.rect('原膳堂 · 转角砖墙',a,b,.001,.361,.241,3.404,BRICK)
            last.rect('原膳堂 · 转角石脚',a,b,-.016,.379,.047,.263,GREY)
            last.rect('檐下 · 端部朱枋',a,b,-.142,.34,3.366,3.68,OXIDE)
            last.rect('檐下 · 端部绿枋',a,b,-.062,.321,3.668,4.265,DRAGON)
            last.rect('檐下 · 端部赭黄彩枋',a+.088,b-.088,-.104,-.017,3.755,4.168,MUSTARD)
            last.rect('檐下 · 端部朱枋',a,b,-.274,.356,4.203,4.524,OXIDE)
    for s in (-1,1):
        end=f.child(s*END_X,0,s*pi/2)
        hall_wall(end,-END_Y+.318,END_Y-.318,[(-1.69,1.978,-1),(1.69,1.978,0)],
                  False,[-3.879,0.,3.879],ends=True)
        f.rect('原膳堂 · 梢间檐底板',*sorted((s*13.574,s*25.718)),
               -5.213,5.213,3.955,4.144,OXIDE)
    f.rect('原膳堂 · 正厅檐底板',-15.191,15.191,-6.395,6.395,4.45,4.608,OXIDE)
    # Narrow steel ties visible through the open entrance.
    for j in range(-3,4):
        f.box('原膳堂 · 门内屋架下弦',j*3.745,0,3.988,.097,10.684,.139,BRONZE)
    # Low planted box visible through the entry. Leave a gap at both ends.
    f.box('门内 · 木花箱',.206,2.089,.457,2.244,.761,.759,'#835C46')
    for s in (-1,1):
        f.box('门内 · 箱口',.206,2.089+s*.363,.837,2.295,.076,.083,'#986A4C')
        f.box('门内 · 箱口端',.206+s*1.103,2.089,.837,.086,.674,.084,'#986A4C')
    for s in (-1,1):
        f.box('门内 · 木箱底脚',.206+s*1.018,2.089,.14,.132,.788,.12,'#644739')
        f.box('门内 · 木箱接缝',.206+s*.387,1.705,.462,.007,.012,.674,'#644739')
        f.box('门内 · 箱沿下口',.206,2.089+s*.378,.774,2.252,.026,.036,'#704934')
    f.box('门内 · 箱内种植土',.206,2.089,.855,2.119,.658,.039,'earth')


def visible_hall_details(f):
    """The repair article shows the lower steel ties, focused lights and
    face-out books in stepped stacks. Limit coverage to the window returns."""
    # End plates and lighting track at the visible lower chord. Upper truss
    # geometry is beyond the street view and has deliberately not been inferred.
    for i in (-2,-1,0,1,2):
        x=i*3.745
        for y in (-4.51,-2.505,.098,2.653,4.532):
            f.box('门内 · 屋架节点板',x,y,4.052,.125,.257,.277,'#49372D')
            for s in (-1,1):
                f.bar('门内 · 斜杆端部',(x,y,4.107),(x,y+s*.315,4.501),.056,.052,BRONZE)
                for z in (3.986,4.116):
                    f.rod('门内 · 钢架螺栓',(x-.079,y+s*.088,z),(x+.079,y+s*.088,z),
                          .013,'#766656',7)
        f.box('门内 · 灯轨',x,0,3.906,.046,9.767,.044,'#2E2925')
        for y in (-3.61,-.462,3.14):
            f.box('门内 · 灯座',x,y,3.871,.061,.151,.044,'#37302A')
            f.rod('门内 · 筒射灯',(x,y,3.865),(x,y,3.723),.054,'#332F28',12)
            f.rod('门内 · 灯片',(x,y,3.732),(x,y,3.72),.045,'#F4D5A6',12)
    # Keep the axis from the entrance to the planter and rear glass open.
    # The surviving photograph shows the display style, not its exact plan.
    for s in (-1,1):
        for j in range(3):
            x=s*(3.372+j*1.156)
            y=.743+j*.585
            u=f.child(x,y,-.027*s)
            layers=4+j
            base=.145
            pitch=.363
            h=pitch*layers+.073
            u.box('门内 · 书架后板',0,.194,h*.5+base,1.124,.041,h,'#795038')
            u.box('门内 · 书架底脚',0,.001,.133,1.116,.422,.104,'#69452F')
            for sign in (-1,1):
                u.box('门内 · 书架立侧',sign*.554,0,h*.5+base,.043,.445,h+.011,'#915C3B')
            for k in range(layers+1):
                z=base+.029+pitch*k
                u.box('门内 · 展陈横板',0,-.011,z,1.08,.448,.037,'#A9754B')
                if k:
                    u.box('门内 · 架底暖光条',0,-.177,z-.026,1.049,.032,.013,'#F2C58F')
                if k==layers:
                    continue
                for i in range(5):
                    seed=7*i+19*k+3*j+s
                    w=.139+.026*cos(seed)
                    tall=.226+.052*sin(seed*.638)
                    bx=(i-2)*.202
                    colour=('#9E503C','#A26744','#C9AB7B','#C38D48','#72503E','#DBCEAE')[seed%6]
                    u.box('门内 · 书封',bx,-.055,z+.019+tall*.5,w,.042,tall,colour)
                    u.box('门内 · 书页',bx,-.032,z+.019+tall*.5,w-.007,.039,tall-.006,'#CCC0A8')
                    u.box('门内 · 书脊',bx-w*.5,-.039,z+.019+tall*.5,.012,.066,tall+.003,'#815139')


def brick_bench(f,x,y,z,w):
    """Recessed brick face and returns, with an open planter behind the cap.
    Soil height and planting extents are shared with the campus landscape."""
    a=f.child(x,y)
    a.box('花池 · 坐凳基础',0,-.011,z-.304,w-.153,.726,1.206,CLAY)
    a.box('花池 · 底部退台',0,-.071,z+.019,w-.099,.787,.134,'#A85D43')
    a.box('花池 · 盆土',0,.058,z+.614,w-.427,.522,.111,'earth')
    a.box('花池 · 土床',0,.056,z+.408,w-.341,.588,.317,'earth')
    a.box('花池 · 砖槽后缘',0,.37,z+.455,w-.111,.145,.429,CLAY)
    a.box('花池 · 砖槽前缘',0,-.276,z+.457,w-.104,.164,.426,CLAY)
    # At both ends the front runner steps forward around a vertical pier.
    # A shallow recess is visible between it and the low overhanging seat.
    a.box('花池 · 退台背砖',0,-.387,z+.327,w-.307,.108,.276,CLAY)
    a.box('花池 · 暗缝',0,-.434,z+.371,w-.361,.027,.038,'#5C392F')
    a.box('花池 · 坐面退脚',0,-.393,z+.169,w-.057,.377,.099,CLAY)
    a.box('花池 · 坐面底砖',0,-.437,z+.228,w+.019,.383,.053,'#A85D43')
    n=round(w/.244)
    for j in range(n):
        a.box('花池 · 伸出坐凳',(j-(n-1)*.5)*w/n,-.496,z+.279,
              w/n-.006,.318,.058,'#A85D43' if j%3 else CLAY)
    for k in (-1,1):
        u=k*(w/2-.132)
        a.box('花池 · 两端山砖',u,.019,z+.435,.174,.795,.448,CLAY)
        a.box('花池 · 端部压砖',u,.015,z+.661,.205,.837,.063,'#A85D43')
        a.box('花池 · 门形凸砖',u,-.414,z+.271,.227,.177,.424,'#A85D43')
        a.box('花池 · 坐面端挑',u,-.439,z+.477,.283,.235,.064,CLAY)
        b=k*(w/2-.718)
        a.box('花池 · 正面抱框',b,-.448,z+.292,.214,.136,.402,CLAY)
        a.box('花池 · 正面压眉',b,-.444,z+.475,.289,.174,.091,'#A85D43')
        a.box('花池 · 侧面压边',u+.089*k,-.091,z+.493,.042,.789,.103,'#A85D43')
        a.box('花池 · 侧面回纹',u+.091*k,.115,z+.355,.043,.153,.264,CLAY)
    a.box('花池 · 正面挑砖',0,-.408,z+.539,w-.269,.193,.178,CLAY)
    # Individual coping bricks divide the thin sill with running joints.
    for y0 in (-.326,.371):
        n=round((w-.471)/.22)
        dx=(w-.471)/n
        for j in range(n):
            a.box('花池 · 池沿压砖',(j-(n-1)*.5)*dx,y0,z+.661,dx-.006,
                  .212 if y0<0 else .152,.064,'#A85D43' if (j+int(x))%4 else CLAY)


def terrace_chair(f,seed):
    """Splayed painted legs, tilt to the back, small gaps between slats."""
    steel='#272729'
    for k in (-1,1):
        x=k*.214
        f.bar('外摆 · 前椅腿',(x*1.08,.232,.042),(x,.191,.642),.025,.029,steel)
        f.bar('外摆 · 后椅腿',(x*1.083,-.254,.043),(x,-.188,.463),.027,.027,steel)
        f.bar('外摆 · 后背斜架',(x,-.186,.451),(x,-.267,.918),.029,.031,steel)
        f.box('外摆 · 扶手托板',x,-.021,.646,.031,.477,.031,steel)
        f.box('外摆 · 扶手面',x,-.018,.664,.042,.473,.014,'#393431')
        f.box('外摆 · 座下角撑',x,.001,.431,.032,.421,.044,steel)
        for j in (-1,1):
            f.box('外摆 · 橡胶脚垫',x*(1.08 if j==1 else 1.083),.232 if j==1 else -.254,
                  .04,.032,.033,.029,'#3E3834')
        for y0,z0 in ((-.219,.63),(.192,.63),(-.256,.896)):
            f.rod('外摆 · 扶手紧固件',(x,y0,z0),(x+k*.019,y0,z0),.0072,'#9D9993',7)
    for y0 in (-.179,.186):
        f.box('外摆 · 坐框横档',0,y0,.43,.421,.036,.042,steel)
    for j in range(8):
        col=('#675E50','#51483F','#574F45','#796D5B')[(j+seed)%4]
        x=(j-3.5)*.049
        f.box('外摆 · 座面木条',x,.006,.464,.043,.403,.028,col)
    for j in range(10):
        x=(j-4.5)*.039
        d=.009*(x/.18)**2
        f.bar('外摆 · 靠背木条',(x,-.222+d,.624),(x,-.259+d,.892),
              .026,.032,'#433F39' if (j+seed)%4 else '#51483F')
    for y0,z0 in ((-.216,.625),(-.264,.905)):
        f.box('外摆 · 椅背横梁',0,y0,z0,.449,.046,.037,steel)


def cloth(f,label,w,r,low,high,sag,colour):
    """One closed, tensioned fabric canopy. Vary the drop between adjacent
    ribs. Its corner supports are computed from the same profile as the cloth."""
    def pt(i,t):
        x,y=((-1,-1),(1,-1),(1,1),(-1,1))[i//8%4]
        a,b=((-1,-1),(1,-1),(1,1),(-1,1))[(i//8+1)%4]
        v=i%8/8
        # Shallow concavity at midspan between the eight rib pockets.
        drop=sin(v*2*pi)**2
        d=w*(1-t)+r*t-sag*drop*(1-t)
        return ((x+(a-x)*v)*d,(y+(b-y)*v)*d,
                low+t*(high-low)-sag*(drop*(1-t)+.6*sin(t*pi)))
    rows=(0,.092,.301,.527,.764,1.)
    n=len(rows)
    points=[]
    faces=[]
    length=n*32
    for z in (0.,-.012):
        for i in range(32):
            for t in rows:
                x,y,h=pt(i,t)
                points.append(f.point(x,y,h+z))
    for i in range(32):
        a=i*n
        b=((i+1)%32)*n
        for j in range(n-1):
            indices=(a+j,b+j,b+j+1,a+j+1)
            faces.extend((indices,tuple(k+length for k in reversed(indices))))
        faces.append((a,a+length,b+length,b))
        faces.append((a+n-1,b+n-1,b+length+n-1,a+length+n-1))
    f.m.mesh(label,points,faces,colour)
    return pt


def patio_shade(g):
    """A square two-tier vented cantilever parasol, loaded on one side."""
    u=1.858
    steel='#37332F'
    # Cross-foot and individual ballast blocks with a visible centre socket.
    for k in (-1,1):
        for j in (-1,1):
            g.box('外摆 · 伞架配重',u+k*.173,j*.173,.083,.332,.332,.109,'#726F64')
        g.box('外摆 · 伞座槽钢',u,k*.006,.083,.713,.015,.121,steel)
    g.box('外摆 · 伞座横档',u,0,.084,.026,.714,.123,steel)
    g.box('外摆 · 底座法兰',u,0,.162,.244,.244,.061,'#605A49')
    g.box('外摆 · 伞柱',u,0,1.518,.069,.077,2.674,'#4B4238')
    g.box('外摆 · 立管封头',u,0,2.859,.079,.089,.023,steel)
    for j in (-1,1):
        for k in (-1,1):
            g.rod('外摆 · 伞架地脚栓',(u+j*.086,k*.086,.183),(u+j*.086,k*.086,.203),.011,METAL,6)
    # The long beam stays above the vent. A short diagonal joins its carriage.
    g.bar('外摆 · 方管挑臂',(u,0,2.795),(-.047,0,2.897),.052,.068,'#63594C')
    g.bar('外摆 · 斜撑',(u-.021,0,2.365),(1.385,0,2.812),.032,.044,'#514B41')
    for z in (2.781,2.359,1.24):
        g.box('外摆 · 抱箍',u,0,z,.091,.101,.112,steel)
        g.rod('外摆 · 伞架销轴',(u,-.063,z),(u,.063,z),.013,'#9D9993',8)
    conduit(g,'外摆 · 伞柄',[(u,-.043,1.24),(u,-.084,1.24),(u,-.092,1.224),
            (u,-.092,1.12),(u,-.101,1.108),(u,-.159,1.108)],.013,'#908671')
    g.rod('外摆 · 伞柄套',(u,-.107,1.108),(u,-.215,1.108),.023,steel,10)
    lower=cloth(g,'外摆 · 墨绿伞面',1.684,.42,2.236,2.603,.046,'#28584B')
    upper=cloth(g,'外摆 · 通风伞顶',.554,.058,2.666,2.762,.012,'#2C6251')
    for i in range(0,32,4):
        x,y,z=lower(i,0.)
        for j in range(4):
            a=lower(i+j,0.)
            b=lower(i+j+1,0.)
            g.bar('外摆 · 包边',a,b,.014,.021,'#284F43')
        nodes=[lower(i,v) for v in (0.,.092,.301,.527,.764,1.)]
        for p,q in zip(nodes,nodes[1:]):
            g.bar('外摆 · 拼片接缝',p,q,.011,.009,'#276050')
            g.bar('外摆 · 斜伞骨',(*p[:2],p[2]-.023),(*q[:2],q[2]-.023),
                  .019,.029,steel)
        p=nodes[-1];joint=nodes[-2]
        g.bar('外摆 · 伞骨内肋',(0,0,2.665),(*p[:2],p[2]-.023),.019,.03,steel)
        g.bar('外摆 · 分伞骨',(0,0,2.263),(*joint[:2],joint[2]-.022),.015,.021,'#756C5C')
        g.bar('外摆 · 伞尖套',(x*.946,y*.946,z-.013),(x,y,z-.009),.036,.035,'#1A3C33')
        a,b,h=upper(i,0.)
        g.bar('外摆 · 上层短骨',(0,0,2.742),(a,b,h-.013),.014,.019,steel)
    turned(g,'外摆 · 伞顶轴',(0,0,0),[(2.178,.023),(2.194,.044),(2.253,.046),
           (2.257,.078),(2.291,.078),(2.304,.031),(2.609,.031),(2.624,.082),
           (2.679,.087),(2.719,.056),(2.769,.076),(2.839,.041),(2.887,.043)],
           steel,14)


def terrace(f,x,y,parasol):
    """A small selection of the moveable patio furniture, clear of paths."""
    g=f.child(x,y,.103*sin(x))
    steel='#272729'
    g.box('外摆 · 方桌',0,0,.778,.976,.933,.043,steel)
    g.box('外摆 · 石质桌面',0,0,.801,.936,.89,.013,'#87867F')
    for j in (-1,1):
        g.box('外摆 · 桌下横档',0,j*.396,.735,.87,.03,.058,steel)
        g.box('外摆 · 桌下边框',j*.42,0,.736,.029,.823,.059,steel)
        for k in (-1,1):
            g.box('外摆 · 桌脚',j*.426,k*.397,.407,.045,.048,.702,steel)
            g.box('外摆 · 桌脚胶套',j*.426,k*.397,.046,.049,.053,.041,'#353330')
            g.bar('外摆 · 桌框角撑',(j*.406,k*.292,.717),(j*.31,k*.379,.717),
                  .016,.051,'#473F38')
    for i in range(4):
        yaw=i*pi/2
        d=.777+.079*sin(x*1.8+i*1.677)
        dx=.042*sin(i*2.93+x)
        a=g.child(d*sin(yaw)+dx*cos(yaw),-d*cos(yaw)+dx*sin(yaw),yaw+.156*sin(i+x))
        terrace_chair(a,i+int(3*x))
    if parasol:
        patio_shade(g)


def hall_approach(f):
    f.rect('南门 · 深色砖地坪',-2.515,2.515,-7.827,-5.548,-.622,.077,'#AE785C')
    for i in range(2):
        y=-7.822-.422*i
        z=-.043-.118*i
        f.rect('南门 · 接地石踏步',-2.577,2.577,y-.422,y,-.509,z,'#B69278')
        f.rect('南门 · 踏步包边',-2.581,2.581,y-.425,y-.355,z-.027,z+.009,'#C4B39C')
    f.rect('北门 · 小平台',-1.84,1.84,5.571,6.322,-.758,.078,STONE)
    for i in range(5):
        y=6.317+.299*i
        f.rect('北门 · 接地石踏步',-1.773,1.773,y,y+.299,-1.147,-.075-i*.156,STONE)
    f.rect('东梢间 · 门坪',15.26,17.929,-5.374,-4.405,-.315,.073,'#B2836C')
    for i in range(3):
        y=-5.35-.387*i
        f.rect('东梢间 · 接地石踏步',15.207,17.997,y-.387,y,-.551,-.051-i*.126,'#AD8971')
    for k in (-1,1):
        brick_bench(f,k*7.913,-6.887,.048,4.083)
        brick_bench(f,k*20.848,-5.645,-.118,4.854)
        # Lowered gravel pad above the small level zones in the legacy DEM.
        # Do not span the mapped walkway in front of the central entrance.
        a,b=sorted((k*4.795,k*18.715))
        f.rect('外摆 · 砾石铺地',a,b,-19.235,-14.667,-.518,.026,'#9A9994')
        for edge in (a,b):
            f.box('外摆 · 石缘端头',edge,-16.957,-.046,.073,4.491,.177,STONE)
        for s in (-19.265,-14.699):
            f.box('外摆 · 石缘',(a+b)/2,s,.002,b-a+.035,.113,.087,STONE)
        for i,x in enumerate((6.986,11.388,16.035)):
            terrace(f,k*x,-16.917+.277*sin(i*1.917+k),i!=0)


def hall(m):
    m.site('south-xiangyuan','原乙组膳堂 · 华农酸奶文化馆',XIANG_BASE,pad=XIANG)
    f=hall_frame(m)
    hall_structure(f)
    visible_hall_details(f)
    hip_roof(f,True)
    for side in (-1,1):
        hip_roof(f,False,side)
    hall_approach(f)


def build(m):
    sixth(m)
    hall(m)


def sixth_rooftops(f,tower):
    """The school's aerial (2020) shows a shallow white round roof with
    radial seams, a single column of four windows at the far west end,
    front terrace doors and several groupings of roof plant."""
    n=72
    outer=arc(TOWER,RADIUS-.311,0,355,n-1)
    pts=[f.point(x,y,z) for z in (24.469,24.537) for x,y in outer]
    pts += [f.point(*TOWER,24.469),f.point(*TOWER,26.18)]
    faces=[]
    for i in range(n):
        j=(i+1)%n
        faces.extend([(i,j,j+n,i+n),(j,i,2*n),(n+i,n+j,2*n+1)])
        if i%3==0:
            x,y=outer[i]
            f.bar('圆厅 · 放射金属收边',(x,y,24.551),(*TOWER,26.201),.069,.085,LIGHT)
    f.m.mesh('圆厅 · 浅坡白色金属屋顶',pts,faces,'#DCDDD8')
    f.rod('圆厅 · 屋顶压盘',(*TOWER,26.106),(*TOWER,26.294),.647,PALE,24)
    # SW end seen to the left of the drum. Adjacent north face occluded.
    west=f.side((-32.14,18.91),tower[0])
    for i,z in enumerate((1.041,5.756,10.411,15.155)):
        casement(west,'西端窄窗',4.621,1.728,z,2.261,i,v=-.246)
        west.box('西端窄窗 · 压槛',4.621,-.09,z-.058,1.891,.423,.139,SAND)
    # The upper rain terrace has glazed doors, small windows and condensers.
    inner=f.child(0,tower[-1][1])
    for j,(x,w) in enumerate([(27.73,2.713),(33.051,1.879),(36.132,1.784),
                              (41.072,3.652),(46.107,1.991)]):
        casement(inner,'雨棚上 · 露台门窗',x,w,16.037 if j in (0,3) else 16.591,
                 2.719 if j in (0,3) else 2.117,j,v=-.286)
        if j in (0,3):
            inner.box('雨棚上 · 门槛',x,-.223,15.986,w+.191,.511,.269,PALE)
            inner.box('雨棚上 · 门楣',x,-.119,18.819,w+.582,.469,.176,PALE)
    for j,x in enumerate([25.213,26.354,47.118,48.273,49.427]):
        z=15.224
        condenser(inner.child(0,-.85),x,15.319,j,terrace=True)
    # Narrow staggered return between circular and crescent roofs.
    path=[(19.319,3.673),(21.014,5.143),(22.642,6.846),(24.079,8.799),
          (25.436,10.981),(26.671,13.184),(27.851,15.21),(29.071,17.252),(30.183,19.794)]
    f.slab('圆厅 · 高窗转接',path+[(18.287,22.963),(16.552,10.112)],
           20.107,24.022,TERRA)
    f.slab('圆厅 · 高窗转接泛水',path+[(18.287,22.963),(16.552,10.112)],
           24.015,24.138,ROOF)
    for a,b in zip(path,path[1:]):
        f.course('圆厅 · 弧廊转接压顶',a,b,24.075,24.195,.253,BAND,-.03)
        f.course('圆厅 · 弧廊转接浅带',a,b,22.54,22.924,.174,BAND,-.051)
    # Visible banks only. End returns and support pads follow the existing
    # roof level. Duct route and standoffs are a reconstruction, not a survey.
    rear=f.side((18.22,83.5),(-26.01,38.62))
    for axis,z,positions in [(rear,20.119,[(x,3.57) for x in
                               (32.411,35.859,39.307,42.755,46.203,49.651,53.099)]),
                             (f,24.134,[(16.3,40.14),(16.3,43.112),(16.3,46.084),
                                      (16.3,49.056),(16.3,52.028)]),
                             (f,20.119,[(50.126,21.798),(52.74,21.798)])]:
        for x,y in positions:
            for s in (-1,1):
                axis.box('楼顶 · 设备支座',x+s*.776,y,z+.174,.357,1.963,.369,STONE)
            axis.box('楼顶 · 机箱',x,y,z+.896,2.467,1.648,1.111,'#C1C1B9')
            axis.box('楼顶 · 机箱上盖',x,y,z+1.472,2.522,1.697,.063,ALU)
            for s in (-1,1):
                axis.rod('楼顶 · 机顶风口',(x+s*.573,y,z+1.496),
                         (x+s*.573,y,z+1.565),.431,'#5F6769',12)
                for rad in (.178,.301,.419):
                    hoop(axis,'楼顶 · 风口护环',(x+s*.573,y,z+1.578),rad,.008,
                         '#CED2C8',vertical=False,n=20)
                for k in range(-7,8):
                    dx=k*.058
                    dy=(.416**2-dx**2)**.5
                    axis.box('楼顶 · 金属护网',x+s*.573+dx,y,z+1.585,.012,dy*2,.011,ALU)
                axis.rod('楼顶 · 中心压盖',(x+s*.573,y,z+1.562),
                         (x+s*.573,y,z+1.594),.106,METAL,10)
                for k in range(7):
                    axis.box('楼顶 · 风口格栅',x,y+s*.838,z+.502+k*.112,2.203,.075,.047,METAL)
    # Repeating slab drains and vertical joints are a conservative inference
    # from the observed downpipe details on the SW elevation.
    for axis,points in [(rear,[2.84,21.93,41.843,60.111]),(west,[.793,17.721])]:
        for x in points:
            axis.rod('北翼 · 檐沟落水管',(x,-.142,.209),(x,-.142,20.363),.084,ALU,10)
            axis.bar('北翼 · 檐沟出水口',(x,-.157,20.328),(x,.321,20.328),.197,.18,ALU)
            for k in range(10):
                z=.71+2.046*k
                axis.box('北翼 · 落水管卡',x,-.075,z,.239,.217,.073,METAL)
    rear.rect('北翼 · 檐口阴影线',.28,62.7,-.093,.11,19.508,19.658,'#77433A')


def sixth_arcade(f):
    # Lower, curved glass wall only where visible between the projecting
    # western balcony and the stair stringer.
    glass=arc(TOWER,RADIUS+.18,186,312,30)
    for j,(p,q) in enumerate(zip(glass,glass[1:])):
        u=f.side(p,q)
        w=dist(p,q)
        u.rect('圆厅 · 落地窗玻璃',.018,w-.018,-.003,.046,.383,4.238,
               '#44575A' if j%4 else '#66655B')
        for t in (0.,.5):
            u.box('圆厅 · 落地窗竖框',t*w,-.011,2.36,.065,.154,3.915,ALU)
        for h in (.417,2.982,4.201):
            u.box('圆厅 · 落地窗横框',w*.5,-.034,h,w,.128,.085,ALU)
        if j%4==1:
            u.box('圆厅 · 承重窗间墙',0,.045,2.339,.693,.414,4.336,TERRA)
    # The curved upper footway projects above the water and terminates at
    # the short square end. Thin uprights follow its arc in plan.
    f.ring('圆厅 · 弧形挑台',TOWER,RADIUS+2.066,178.02,236.19,23,3.994,4.687,2.271,STONE)
    f.ring('圆厅 · 挑台檐边',TOWER,RADIUS+2.097,178.02,236.19,23,4.579,4.741,.272,SAND)
    rail=arc(TOWER,RADIUS+1.978,178.02,236.19,15)
    for j,(x,y) in enumerate(rail):
        f.bar('圆厅 · 挑台栏杆',(x,y,4.707),(x,y,5.721),.049,.049,METAL)
        if j:
            for z in (4.922,5.321,5.688):
                f.bar('圆厅 · 挑台扶手',(*rail[j-1],z),(x,y,z),.043,.043,ALU)
    end=arc(TOWER,RADIUS-.021,236.19,237.19,1)[0]
    for z in (4.922,5.321,5.688):
        f.bar('圆厅 · 挑台扶手',(*rail[-1],z),(*end,z),.047,.044,ALU)
    mid=tuple(.5*(i+j) for i,j in zip(rail[-1],end))
    f.bar('圆厅 · 挑台栏杆',(*mid,4.594),(*mid,5.697),.051,.051,METAL)
    # Basin at the left of the SW stairs. Its water surface is trimmed to
    # the drum, and the projecting promenade has separate coping stones.
    side=arc(TOWER,RADIUS+.05,183.19,316.739,34)
    water=[(-20.735,-4.49),(21.074,-4.49),(21.074,4.19),*side[::-1],(-20.735,16.824)]
    f.slab('西池 · 条石池体',water,-2.984,.061,'#B19C84')
    f.slab('西池 · 内凹水面',water,.048,.089,'#4C6160')
    for a,b in [((-20.745,-4.49),(21.062,-4.49)),
                ((-20.748,-4.49),(-20.748,16.848)),
                ((21.042,-4.49),(21.042,4.499)),
                ((-20.746,16.834),(-11.842,16.834))]:
        f.course('西池 · 池沿',a,b,-.089,.262,.266,'#D4C6B1',-.132)
    f.rect('西池 · 贴墙步道',-20.694,-11.872,14.653,18.811,-.908,.175,STONE)
    f.rect('西池 · 步道铺装',-22.567,-20.734,-4.785,18.575,-2.792,.169,'#BFAF9E')


def condenser(f,x,z,seed,terrace=False):
    """Air-cooled wall unit. Carrier rails, bent insulated return,
    vents, face guard with three concentric wires and folded sheet lips."""
    u=f.child(x,0)
    steel=('#DBD7C9','#DFE0D7','#C8C9C0','#D0CABA')[seed%4]
    u.box('室外机 · 烤漆壳',0,-.304,z,1.004,.432,.718,steel)
    u.box('室外机 · 屋盖折角',0,-.307,z+.36,1.018,.449,.041,LIGHT)
    u.box('室外机 · 接管仓',.389,-.309,z-.031,.194,.445,.636,steel)
    u.box('室外机 · 压缝',.298,-.538,z-.019,.013,.016,.65,'#85867F')
    u.box('室外机 · 设备铭牌',.382,-.54,z+.215,.149,.022,.072,'#75898D')
    for k in range(6):
        u.box('室外机 · 机侧百叶',-.506,-.154-.053*k,z-.008,.017,.029,.473,'#747D79')
    cx=-.107
    u.rod('室外机 · 风轮暗腔',(cx,-.514,z),(cx,-.548,z),.309,'#495055',24)
    for k in range(4):
        a=k*pi*.5+seed*.312
        u.bar('室外机 · 风轮',(cx+.038*cos(a),-.549,z+.038*sin(a)),
              (cx+.252*cos(a),-.549,z+.252*sin(a)),.018,.083,'#6E7577')
    for rr in (.131,.223,.293):
        hoop(u,'室外机 · 同心网圈',(cx,-.561,z),rr,.006 if rr<.27 else .012,steel,n=18)
    for i in range(-8,9):
        dx=i*.035
        dz=(.295**2-dx**2)**.5
        u.rod('室外机 · 格栅丝',(cx+dx,-.568,z-dz),(cx+dx,-.568,z+dz),.0053,steel,5)
    u.rod('室外机 · 风帽',(cx,-.555,z),(cx,-.597,z),.071,steel,12)
    for j in (-1,1):
        xj=.365*j
        u.box('室外机 · 减振橡胶',xj,-.288,z-.374,.098,.359,.047,'#69615B')
        u.box('室外机 · 角钢托架',xj,-.304,z-.411,.071,.635,.038,METAL)
        u.box('室外机 · 角钢竖肢',xj+.027,-.304,z-.43,.016,.621,.051,'#939597')
        if not terrace:
            u.box('室外机 · 锚固板',xj,-.042,z-.517,.099,.081,.389,METAL)
            u.bar('室外机 · 三角支撑',(xj,-.065,z-.663),(xj,-.486,z-.44),.038,.044,METAL)
        else:
            u.box('室外机 · 屋面支座',xj,-.302,z-.433,.121,.614,.081,METAL)
    conduit(u,'室外机 · 铜管保温层',[(.506,-.223,z-.154),(.532,-.22,z-.154),
            (.568,-.194,z-.147),(.592,-.152,z-.107),(.598,-.118,z+.014),
            (.635,-.094,z+.146),(.683,-.063,z+.219),(.699,.017,z+.246)],.028,'#A8A493')


def clip_line(outline,fixed,j):
    # Pair polygon crossings with a half-open rule, including at roof returns.
    points=[]
    for p,q in zip(outline,outline[1:]+outline[:1]):
        if min(p[j],q[j])<=fixed<max(p[j],q[j]):
            s=(fixed-p[j])/(q[j]-p[j])
            points.append(p[1-j]+(q[1-j]-p[1-j])*s)
    points.sort()
    return list(zip(points[::2],points[1::2]))


def roof_joints(f,tower,fan,raised):
    """Membrane joints and returns. Separate outlines are trimmed to the
    upper crescent, its end return and the circular metal roof."""
    footprint=tower+[(54.44,tower[-1][1]),(54.44,17.54)]+fan+[
        (32.19,69.15),(18.22,83.50),(-26.01,38.62),(-19.13,31.56),(-32.14,18.91)]
    crescent=raised+[(32.19,69.15),(9.12,62.08),(6.75,29.5)]
    circle=arc(TOWER,RADIUS+.23,0,355,71)
    turn=[(18.71,2.951),(26.45,11.12),(30.86,20.45),(15.92,20.68)]
    for z,poly,voids in ((20.119,footprint,[circle,crescent,turn]),
                         (24.134,crescent,[circle])):
        for j,spacing in ((0,4.412),(1,4.013)):
            lower=min(p[j] for p in poly)
            upper=max(p[j] for p in poly)
            for i in range(int((upper-lower)/spacing)+1):
                fixed=lower+1.763+i*spacing
                pieces=clip_line(poly,fixed,j)
                for hole in voids:
                    for a,b in clip_line(hole,fixed,j):
                        pieces=[s for c,d in pieces for s in ((c,min(d,a)), (max(c,b),d))
                                if s[1]-s[0]>.48]
                for lo,hi in pieces:
                    if hi-lo<.87:
                        continue
                    x,y=(fixed,(lo+hi)/2) if j==0 else ((lo+hi)/2,fixed)
                    w,d=(.032,hi-lo-.376) if j==0 else (hi-lo-.376,.032)
                    f.box('屋顶 · 分仓密封胶',x,y,z+.003+j*.002,w,d,.012,'#666663')
                    f.box('屋顶 · 分仓压边',x+.024*(1-j),y+.024*j,z+.003+j*.003,
                          .013 if j==0 else w,d if j==0 else .013,.014,'#C5C3B4')
    # Interior upstand and drip flashing on the visible classroom roof.
    f.ring('教室屋面 · 卷材翻边',WING,FAN-.237,3.865,40.519,15,20.108,20.276,.122,'#80796D')
    f.ring('教室屋面 · 披水压条',WING,FAN-.198,3.856,40.529,15,20.287,20.354,.176,ALU)
    for p,q in zip(fan,fan[1:]):
        u=f.side(p,q)
        u.box('教室屋面 · 女儿墙伸缩缝',0,.093,20.336,.044,.272,.417,'#96654E')
        u.box('教室屋面 · 压顶接缝',0,.1,20.554,.086,.367,.098,'#83817B')
    # Low conduits are carried on isolated masonry saddles along the rear plant.
    rear=f.side((18.22,83.50),(-26.01,38.62))
    for u,y,z in [(rear,4.754,20.119),(f.child(16.3,40.14,pi/2),1.16,24.134)]:
        lo,hi=(31.19,54.38) if z<21 else (-1.26,13.111)
        for j in range(3):
            v=y+.159*j
            u.rod('楼顶 · 机组汇管',(lo,v,z+.305),(hi,v,z+.305),.064 if j else .051,
                  '#969893' if j else METAL,9)
        for k in range(int((hi-lo)/2.35)+1):
            x=lo+.062+2.35*k
            u.box('楼顶 · 汇管墩',x,y+.169,z+.097,.238,.648,.228,STONE)
            u.box('楼顶 · 汇管托架',x,y+.161,z+.226,.171,.606,.062,'#656D6A')
    for j in range(7):
        x=32.411+j*3.448
        for s in (-1,1):
            conduit(rear,'楼顶 · 支管弯头',[(x+.551*s,4.35,20.84),(x+.551*s,4.457,20.84),
                    (x+.551*s,4.556,20.799),(x+.551*s,4.6,20.694),
                    (x+.551*s,4.6,20.481),(x+.551*s,4.72,20.446)],.039,'#8A918F')
    # Lifted curb singularities at the bases of the rear water outlets.
    for x in (2.84,21.93,41.843,60.111):
        rear.box('北翼 · 雨水斗',x,-.188,20.125,.306,.331,.372,'#A9ADA7')
        rear.box('北翼 · 雨水斗翻边',x,-.187,20.315,.359,.38,.058,METAL)
        rear.box('北翼 · 内排口',x,.497,20.129,.41,.29,.036,'#494C49')
        for k in range(7):
            rear.box('北翼 · 排口金属篦',x-.173+k*.0577,.498,20.153,.018,.278,.021,ALU)


def canopy_connections(f):
    # Rolled square grid, deck seals, glazing caps and lapped metal fascia.
    outer=55.21
    ys=[.164+j*2.4732 for j in range(6)]
    for y in ys:
        # The glazed deck turns into the cylindrical face rather than
        # continuing through the drum or its ribbon of punched windows.
        a=TOWER[0]+max(0.,RADIUS**2-(y-TOWER[1])**2)**.5
        f.rect('雨棚 · 内侧角钢',a+.035,outer-.28,y+.11,y+.152,14.118,14.197,'#363E40')
        f.rect('雨棚 · 盖板压胶',a+.042,outer-.358,y-.039,y+.039,14.924,14.938,'#344244')
        for j in range(19):
            x=14.13+j*2.18
            if x<a+.345 or x>54.816:
                continue
            f.box('雨棚 · 十字节点板',x,y,14.049,.405,.413,.163,'#404E54')
            f.box('雨棚 · 玻璃扣盖',x,y,14.939,.158,.159,.066,'#949D9A')
            if (j+int(y*2))%3==0:
                for u in (-.117,.117):
                    f.rod('雨棚 · 节点螺帽',(x+u,y-.088,13.952),
                          (x+u,y-.088,13.978),.026,ALU,6)
    for j in range(19):
        x=14.13+j*2.18
        end=TOWER[1]-(max(0.,RADIUS**2-(x-TOWER[0])**2)**.5)
        reach=min(12.491,end+.013)
        if reach>.51:
            f.box('雨棚 · 跨间梁底翼缘',x,(reach+.159)*.5,14.079,
                  .289,reach-.159,.131,'#556167')
            f.box('雨棚 · 板缝胶条',x,(reach+.18)*.5,14.931,
                  .031,reach-.18,.023,'#333A3D')
    start=TOWER[0]+(RADIUS**2-(.18-TOWER[1])**2)**.5-.355
    for j in range(25):
        a=start+(j+.5)*(outer-start)/25
        # Fine rivets and folded edges. The hanging face stays shallow.
        for z in (13.832,15.907):
            f.rod('雨棚 · 铝板固定钉',(a,-.194,z),(a,-.212,z),.018,'#555D5E',7)
    for x,y,len_,yaw in [(start,-.196,outer-start,0),(outer+.015,.189,12.358,pi/2)]:
        u=f.child(x,y,yaw)
        for z,d,h in ((13.706,.063,.074),(13.862,.013,.028),(15.93,.031,.037),(16.097,.114,.046)):
            u.box('雨棚 · 泛水折边',len_*.5,0,z,len_-.011,d,h,'#8E9292' if h<.041 else ALU)
    # Clad steel base and head of the sole projecting square pier.
    for z,w,d,h,col in ((.141,2.719,2.654,.144,PALE),
                         (1.082,2.658,2.614,.084,BAND),
                         (13.577,2.662,2.63,.144,'#655245'),
                         (13.684,2.841,2.732,.082,METAL)):
        f.box('雨棚 · 柱头及石脚收边',53.183,1.247,z,w,d,h,col)
    for z in (4.917,9.292):
        for i in range(1,8):
            f.box('雨棚 · 釉砖柱缝',51.884+i*2.598/8,-.025,z,.011,.017,.411,'#A5876C')
    # Downstand end drip and the drain running from the roof to the pier.
    f.rect('雨棚 · 槽内排水沟',54.294,54.767,.286,12.385,14.881,14.985,'#5F6967')
    f.rect('雨棚 · 天沟翻角',54.264,54.318,.287,12.387,14.878,15.109,ALU)
    for i in range(8):
        y=.395+i*.071
        f.box('雨棚 · 格栅排口',54.51,y,15.02,.413,.031,.079,LIGHT)
    f.rod('雨棚 · 独柱背侧落水管',(54.514,1.924,.524),(54.514,1.924,14.861),.089,ALU,12)
    for i in range(6):
        f.box('雨棚 · 落水管箍',54.473,1.924,.781+2.43*i,.283,.211,.042,METAL)
