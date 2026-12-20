# SPDX-License-Identifier: MIT
"""The facing 1930s college buildings at Huashan, in survey metres.

Project proposal pp. 98–100, 311–314, 323–326, and the former electronic
engineering college film at 00:12, 00:16, 00:30, 08:19. See game/roads/
huashan-colleges.md. Origins follow src/campus/landmarks/landmarks.py.
"""
from itertools import pairwise
from math import cos, sin, radians, pi

IDS = (614119153, 614119152)
BRICK, DARK, IVORY = '#a25d47', '#693c32', '#e8d6b9'
STAIR, STONE, JOINT = '#a6a39a', '#bbb4a6', '#928a7c'
JADE, GILT = '#30564e', '#c19852'
GRADE = -.69


class Frame:
    """Local u goes right as one faces the facade. v points out into the court."""

    def __init__(self, m, x, y, angle):
        self.m, self.x, self.y, self.angle = m, x, y, angle
        self.a, self.b = cos(angle), sin(angle)

    def p(self, u, v, z=0.):
        return self.x+self.a*u+self.b*v, self.y+self.b*u-self.a*v, z

    def side(self, turn, u=0, v=0):
        return Frame(self.m, *self.p(u,v)[:2], self.angle+turn*pi/2)

    def box(self, u, v, z, w, d, h, color):
        self.m.box(self.p(u,v,z), (w,d,h), color, self.angle)

    def block(self, u, v, z, w, d, h):
        self.m.colleges.append((self.p(u,v,z), (w,d,h), self.angle))

    def bar(self, a, b, w, h, color):
        self.m.beam(self.p(*a), self.p(*b), w, h, color)

    def post(self, u, v, z, r, h, color, n=12):
        self.m.cylinder(self.p(u,v,z), r, h, color, n)

    def deck(self, u, v, z, w, d):
        self.m.step(*(self.p(u+i*w/2,v+j*d/2,z) for i,j in ((-1,1),(1,1),(1,-1),(-1,-1))))


def _roof(f, a, b, eave, height):
    # All four skirts meet at the *same* four hip curves. The short ends
    # converge to a point, the long ones to the two ends of the main ridge.
    # Each rib sits on a closed, two-sided shell even at glancing angles.
    def level(t, edge):
        return eave+height*t*(.49+.51*t)+.69*max(0,1-edge/4.4)**2*max(0,1-t*2.7)

    ridge = eave+height
    bands = 10
    for turn in range(4):
        g = f.side(turn)
        width, depth = (b,a) if turn%2 else (a,b)

        def p(u, t, lift=0):
            return g.p(u, depth-t*b, level(t,width-abs(u)-t*b)+lift)

        # A shallow curve across the eave lifts both corners. Follow the
        # tiled surface with the same walkable roof triangles, including hips.
        grid = []
        for j in range(bands+1):
            t = j/bands
            w = width-t*b
            grid.append([p(w*(2*i/24-1),t) for i in range(25)])
        for j,(lo,hi) in enumerate(pairwise(grid)):
            for i in range(24):
                q = [lo[i],lo[i+1],hi[i+1],hi[i]]
                if turn%2 and j==bands-1:
                    q.pop()
                g.m.mesh(q,[list(range(len(q)))], '#456b5b')
                g.m.mesh([(x,y,z-.19) for x,y,z in q],[list(reversed(range(len(q))))], '#413b32')
                g.m.steps.append(tuple(q[:3]))
                if len(q)==4:
                    g.m.steps.append((q[0],q[2],q[3]))
        for l,r in pairwise(grid[0]):
            g.m.beam((l[0],l[1],l[2]-.105),(r[0],r[1],r[2]-.105),.16,.24,JADE)
        # Rounded green cap tiles with separate highlights, clipped at each hip.
        count = round(width*2/.235)
        for i in range(count):
            u = width*((2*i+1)/count-1)
            end = min(1., (width-abs(u))/b)
            parts = max(2,round(9*end))
            color = ('#69856a','#597e6c','#63876f','#60806b','#638470')[i%5]
            points = []
            faces = []
            for j in range(parts+1):
                t = end*j/parts
                points.extend(p(u+offset,t,h) for offset,h in ((-.069,.01),(0,.077),(.069,.01)))
                if j:
                    k = (j-1)*3
                    faces.extend(((k,k+1,k+4,k+3),(k+1,k+2,k+5,k+4)))
            g.m.mesh(points,faces,color)
            z = level(0,width-abs(u))
            g.box(u,depth+.045,z-.034,.149,.14,.116,color)
            if not i%2:
                g.box(u,depth-.35,z-.226,.105,.85,.112,'#875040')
        # Hip roll, swept tip and small ceramic finials along its lower section.
        spine = [p(width-b*j/bands,j/bands,.122) for j in range(bands+1)]
        for start,stop in pairwise(spine):
            g.m.beam(start,stop,.31,.245,'#4c705b')
        g.bar((width-.42,depth-.42,level(.42/b,0)+.11),
              (width+.20,depth+.20,eave+1.05),.24,.22,JADE)
        for k in range(4):
            d = .55+.27*k
            g.post(width-d,depth-d,level(d/b,0)+.285,.093,.24,'#587460',7)
    f.box(0,0,ridge+.15,2*(a-b)+.55,.47,.40,'#416451')
    f.box(0,0,ridge+.38,2*(a-b)+.7,.55,.12,'#739479')
    for s in (-1,1):
        u = (a-b)*s
        f.bar((u-.36*s,0,ridge+.26),(u+.29*s,0,ridge+.76),.38,.24,JADE)
        f.post(u+.24*s,0,ridge+.75,.117,.37,'#597763')
    f.box(0,0,eave-.29,2*a-3.45,2*b-2.74,.37,'#593d30')


def _window(f, x, z, w, h, basement=False):
    # Deep steel casements with a top-light, a stone sill and basement grille.
    col = '#777d77' if basement else '#524e45'
    f.box(x,.025,z,w+.12,.09,h+.10,'#412f29')
    f.box(x,.082,z,w,.032,h,'#485756' if basement else '#354140')
    f.box(x,.105,z-h/2-.062,w+.27,.26,.12,'#9c9284' if basement else '#844c39')
    n = 8 if w>2.3 else 6 if w>1.6 else 4
    for k in range(n+1):
        f.box(x+w*(k/n-.5),.132,z,.053 if k%2==0 else .025,.049,h,col)
    for k in range(6 if not basement else 5):
        f.box(x,.134,z+h*(k/(4 if basement else 5)-.5),w,.05,
              .061 if k in (0,4,5) else .028,col)
    if basement:
        for s in (-1,1):
            f.box(x+s*w*.26,.167,z,w*.26,.033,.043,'#a4a393')
            f.box(x+s*w*.26,.168,z,.033,.035,h*.67,'#a4a393')
    else:
        f.box(x,.081,z+h/2+.155,w+.35,.08,.18,'#874a39')
        for k in range(13):
            f.box(x+(k-6)*w/12,.129,z+h/2+.155,.021,.018,.179,'#bb7b5d')


def _post(f, u, v, z, col):
    f.box(u,v,z+.557,.227,.227,1.114,col)
    f.box(u,v,z+.138,.295,.295,.276,col)
    f.post(u,v,z+1.166,.13,.195,col)
    for dz in (1.07,1.15,1.24):
        f.post(u,v,z+dz,.141,.035,col)


def _rail(f, x, start, end, z, top, col, post=True):
    # Each sloping part has its own run, so the balustrade stays level
    # across the half landing rather than cutting straight through it.
    def bar(h, width, thick, color, dx=0):
        f.bar((x+dx,start,z+h),(x+dx,end,top+h),width,thick,color)
    bar(.225,.192,.445,col)
    bar(.49,.23,.094,col)
    bar(.89,.183,.144,col)
    bar(.963,.203,.038,col)
    for s in (-1,1):
        bar(.185,.014,.035,'#ad896b',.097*s)
        bar(.376,.014,.021,'#ba9c80',.097*s)
    for frac in (.27,.73):
        v,h = start+frac*(end-start), z+frac*(top-z)
        f.post(x,v,h+.66,.074,.375,col,8)
        f.post(x,v,h+.766,.135,.096,col,8)
        f.post(x,v,h+.593,.108,.105,col,8)
    if post:
        _post(f,x,start,z,col)


def _gallery(f, start, end, y, z, n, col):
    # Rotate the standard carved panel from the stair to the balcony.
    g = f.side(1,0,y)
    for i in range(n):
        _rail(g,0,start+(end-start)*i/n,start+(end-start)*(i+1)/n,z,z,col)
    _post(f,end,y,z,col)


def _scroll(f, u, v, z, col):
    # Scroll-shaped carved stone terminals on the lower flight.
    for i in range(12):
        t = i*pi/6
        f.box(u,v+.268*cos(t),z+.36+.268*sin(t),.294,.143,.15,col)
    f.box(u,v,z+.32,.25,.48,.626,col)
    for s in (-1,1):
        for i in range(7):
            t = i*2*pi/7
            f.box(u+s*.152,v+.139*cos(t),z+.36+.139*sin(t),.052,.077,.069,col)


def _stairs(f, d, end, landing, width, z, chem):
    col = IVORY if chem else '#ba8474'
    if chem:
        rails = (-width/2,width/2)
        slopes = [(end,end-2.51,GRADE,(z+GRADE)/2),
                  (d+2.51,d,(z+GRADE)/2,z)]
        steps = 8
    else:
        rails = (-width/2,-width/6,width/6,width/2)
        slopes = [(end,d,GRADE,z)]
        steps = 18
    for direction in rails:
        f.block(direction,(end+d)/2,(z+GRADE)/2,.185,end-d,z-GRADE+1.72)
    for run,(start,stop,h0,h1) in enumerate(slopes):
        if run:
            a = slopes[run-1][1]
            f.box(0,(a+start)/2,(h0-1.19)/2,width+.16,a-start,h0+1.19,STAIR)
            f.deck(0,(a+start)/2,h0,width,a-start)
            for x in rails:
                _rail(f,x,a,start,h0,h0,col)
        pitch, rise = (start-stop)/steps, (h1-h0)/steps
        for i in range(steps):
            y,h = start-(i+.5)*pitch, h0+(i+1)*rise
            f.box(0,y,(h-1.22)/2,width+.1,pitch,h+1.14,'#8d887f')
            f.box(0,y+.016,h-.04,width+.127,pitch+.032,.08,STAIR if i%3 else '#aaa99f')
            f.deck(0,y,h,width,pitch)
            for x in (rails[0],rails[-1]):
                f.box(x,y,(h-1.08)/2,.258,pitch,h+1.08,STONE)
        for x in rails:
            _rail(f,x,start,stop,h0+.085,h1+.023,col)
            if not run:
                _scroll(f,x,start+.156,h0+.045,col)
            if stop==d:
                _post(f,x,stop,h1,col)
    f.deck(0,d-landing/2,z,width,landing)

def _beamwork(f, width, height, columns):
    # Painted beams, gilded inner panels and stepped brackets over the six piers.
    f.box(0,0,height,width,.54,.68,'#264c42')
    for dz in (-.345,.345):
        f.box(0,0,height+dz,width+.06,.63,.061,'#96603b')
        f.box(0,.302,height+dz*.83,width,.035,.038,GILT)
    for a,b in pairwise(columns):
        x = (a+b)/2
        f.box(x,.281,height,b-a-.72,.044,.41,'#346556')
        for s in (-1,1):
            for j in (-1,1):
                f.bar((x+s*(b-a-.86)/2,.309,height+j*.176),
                      (x+s*.51,.309,height+j*.176),.034,.034,GILT)
                f.bar((x+s*.51,.309,height+j*.176),(x+s*.28,.309,height),.034,.034,GILT)
    for x in columns:
        for i,(w,h) in enumerate(((.92,.13),(.68,.16),(1.25,.14))):
            f.box(x,0,height-.69+.142*i,w,.81+.10*i,h,('#365654',GILT,JADE)[i])
        for v in (-.28,.28):
            f.box(x+v,.015,height-.11,.094,1.27,.126,'#b99458')
    for j in range(round(width/.36)):
        f.box(-width/2+.18+.36*j,.25,height+.555,.143,2.95,.168,'#5e342b')


# Straight-stroke game lettering, drawn for the college film's 08:22
# view. The two vertical nameboards record the filmed, pre-rename facade.
_LETTERS = {
    "华": "4,0 0,5/2,3 2,7/6,0 6,5 7,6 11,6 12,4/11,1 8,3 4,4/0,8 12,8/6,6 6,12",
    "南": "1,2 11,2/6,0 6,4/1,12 1,4 11,4 11,12 9,12/4,5 5,7/8,5 7,7/3,7 9,7/3,9 9,9/6,7 6,12",
    "农": "1,5 1,2 11,2 10,5/6,0 5,4 3,7 0,9/4,6 4,12 7,10/6,4 8,9 12,12/11,6 8,8",
    "学": "2,0 3,2/5,0 6,2/10,0 8,3/1,5 1,3 11,3 11,5/3,5 9,5 6,7 6,12 4,12/0,8 12,8",
    "院": "1,12 1,1 4,1 2,5 4,8 3,10 1,10/7,0 8,2/5,4 5,2 11,2 11,4/6,5 10,5/4,7 12,7/7,7 6,10 4,12/9,7 9,11 10,12 12,11 12,10",
    "电": "1,9 1,2 11,2 11,8 1,8/1,5 11,5/6,0 6,10 7,12 11,12 12,10",
    "子": "2,1 10,1 6,5 6,11 5,12 3,11/0,6 12,6",
    "工": "1,2 11,2/6,2 6,11/0,11 12,11",
    "程": "4,0 1,1/0,4 5,4/3,1 3,12/3,4 0,9/3,5 5,8/6,1 11,1 11,4 6,4 6,1/5,6 12,6/6,9 11,9/5,12 12,12/8,6 8,12",
    "人": "6,0 6,4 4,8 0,12/6,4 8,8 12,12",
    "智": "2,0 0,3/1,1 6,1/3,1 3,4 0,6/0,3 6,3/3,4 5,6/7,1 11,1 11,5 7,5 7,1/2,12 2,7 10,7 10,12 2,12/2,9 10,9",
    "能": "3,0 0,3 6,3 5,1/1,12 1,5 5,5 5,12 4,12/1,7 5,7/1,9 5,9/7,0 7,5 11,5 12,4/11,1 7,3/7,6 7,11 11,12 12,10/11,7 7,9",
}


def _inscription(f, phrase, x, y, h, size, spacing, ink, vertical=False):
    for i, char in enumerate(phrase):
        at = (i-(len(phrase)-1)/2)*spacing
        u, z = (x,h-at) if vertical else (x+at,h)
        for path in _LETTERS[char].split('/'):
            row = []
            for point in path.split():
                a,b = map(int, point.split(','))
                row.append((u+(a-6)*size/12,y,z+(6-b)*size/12))
            for a,b in pairwise(row):
                f.bar(a,b,.012,size*.082,ink)


def _doors(f, z, upper, chem):
    # The recessed doorway ends at the unmodelled interior.
    if upper or not chem:
        f.box(0,.03,z+1.521,2.11,.09,3.042,'#292622')
    else:
        # A shallow view into the unplayable hall, with daylight behind the
        # far grille. The control surface stays at the door line.
        f.box(0,-1.98,z+1.49,2.32,.10,3.,'#352b26')
        f.box(0,-1.87,z+1.39,.74,.053,1.36,'#738775')
        for u in (-.38,-.21,0,.21,.38):
            f.box(u,-1.83,z+1.39,.041,.052,1.41,'#413e31')
        for h in (.7,1.,1.4,1.8,2.1):
            f.box(0,-1.82,z+h,.81,.043,.039,'#43392d')
        f.box(0,-1.,z+.037,2.24,2.06,.067,'#807261')
        f.box(0,-1.,z+2.511,2.24,2.06,.10,'#685743')
        for s in (-1,1):
            f.box(s*1.06,-1.,z+1.25,.111,2.10,2.5,'#756252')
    f.box(0,.103,z+2.75,1.97,.08,.481,'#424441')
    f.box(0,.113,z+2.46,2.03,.125,.12,'#64564b')
    if upper:
        f.box(0,.123,z+1.20,1.97,.08,2.40,'#343c38')
        f.box(0,.173,z+1.20,.077,.09,2.40,'#6e6457')
    else:
        for s in (-1,1):
            f.box(.935*s,.227,z+1.22,.096,.31,2.44,'#44352c')
            f.box(.89*s,.346,z+1.07,.054,.07,.28,'#bf9850')
    for s in (-1,1):
        f.box(1.096*s,.105,z+1.52,.138,.19,3.04,'#d2be9d')
        if not upper and chem:
            f.box(1.422*s,.128,z+1.56,.412,.18,1.916,'#4a271e')
            _inscription(f,'电子工程学院' if s<0 else '人工智能学院',
                         1.422*s,.239,z+1.56,.189,.265,'#fff2d8',True)
            for o in (-1,1):
                f.box(1.422*s+o*.175,.227,z+1.56,.018,.018,1.85,GILT)
                f.box(1.422*s,.227,z+1.56+o*.916,.35,.018,.018,GILT)
    f.box(0,.114,z+3.237,2.37,.236,.408,'#b8a484')
    if chem and not upper:
        _inscription(f,'华南农学院',0,.246,z+3.24,.191,.425,'#90382a')


def _bricks(f, w, z, h, entry=False):
    # Shallow face bonds on the porch and wings. Leave the plane of each
    # row behind the casement reveals. Small colour variations break long runs.
    def patch(u, v, y, width, height, color):
        f.m.mesh([f.p(u+i*width/2, v, y+j*height/2)
                  for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))], [(0,1,2,3)], color)

    for j in range(round(h/.116)):
        y = z+.116*j+.055
        color = ('#ab634d','#a85e49','#a7604b','#ac664e')[j%4]
        if entry and y < z+3.1:
            for s in (-1,1):
                patch(s*(w/2+1.06)/2,.016,y,w/2-1.06,.108,color)
        else:
            patch(0,.016,y,w,.108,color)
        for i in range(round(w/.83)):
            u = -w/2+(i+.5)*.83+(j%2)*.14
            if u+.137<w/2 and not (entry and abs(u)<1.22 and y<z+3.1):
                patch(u,.024,y,.262,.10,('#b26a52','#985745','#ac644a')[(j+i*5)%3])


def _plinth(f, width, z, windows, rear=False):
    for j in range(7):
        h = z-.191-.432*(j+.5)
        f.box(0,.004,h,width,.048,.42,('#bdb6a8','#b7b2a6','#c3bdaf')[j%3])
        for i in range(int(width/1.04)):
            u = -width/2+(i+.25+.5*(j%2))*1.04
            f.box(u,.031,h,.014,.019,.419,JOINT)
    f.box(0,.062,z-.16,width+.12,.215,.094,'#918c81')
    f.box(0,.063,z-.071,width+.26,.29,.123,'#d2cbbb')
    for x,w in windows:
        _window(f,x,z-1.56,w,1.39,True)
    if rear:
        f.box(0,.082,z-1.59,1.93,.143,2.36,'#594738')
        f.box(0,.167,z-1.59,.052,.054,2.35,JOINT)
    # Use a continuous stone footing. The old contact grid contains a
    # raised *indoor* floor behind the plinth and must not warp this strip.
    f.box(0,.48,GRADE-.253,width+1.96,1.00,.473,'#a39e93')
    f.box(0,.48,GRADE-.038,width, .96,.067,'#b4afa3')


def _unit(f, x, z):
    f.box(x,.336,z,.83,.37,.591,'#c5c5b9')
    f.box(x-.061,.529,z,.481,.031,.481,'#545957')
    for j in range(7):
        f.box(x-.061,.552,z+.065*(j-3),.471,.025,.016,'#a9b1a9')
    for s in (-1,1):
        f.box(x+s*.28,.321,z-.342,.074,.53,.074,'#605e56')


def _porch(f, cols, depth, floors, width, chem, rear):
    z, mid, top = floors
    tint = IVORY if chem else '#c28a77'
    n = 6 if chem else 7
    outer = cols[-1]
    back = f.side(0,0,-depth)
    _bricks(back,2*outer,z,top-z-.36,entry=chem)
    f.box(0,-depth/2,mid-.162,2*outer,depth+.045,.324,tint)
    for h in (z,mid):
        _doors(back,h,h>z,chem)
        for a,b in pairwise(cols):
            if a*b > 0:
                _window(back,(a+b)/2,h+2.17,2.35 if b-a<4.6 else 3.01,2.49)
    for x in cols:
        f.post(x,-.296,(z+top-.62)/2,.328,top-.62-z,'#a44d40' if chem else '#b37a69',20)
        for h in (z,mid):
            for dz,r,col in ((.071,.437,tint),(.173,.398,tint),(.245,.358,'#995240')):
                f.post(x,-.296,h+dz,r,.117,col,16)
        f.post(x,-.296,top-1.17,.371,.21,'#8c5543',16)
        f.block(x,-.296,(z+mid)/2,.513,.513,mid-z)
    _beamwork(f.side(0,0,-.296),outer*2+.45,top-.618,cols)
    _gallery(f,-outer+.132,outer-.132,-.09,mid,2*n,tint)
    if rear:
        _gallery(f,-outer+.132,outer-.132,-.09,z,2*n,tint)
        f.block(0,-.105,z+.434,2*outer,.18,.88)
    else:
        for s in (-1,1):
            _gallery(f,s*width/2,s*(outer-.15),-.09,z,n-1,tint)
            f.block(s*(outer+width/2)/2,-.105,z+.434,outer-width/2,.165,.88)
    for s in (-1,1):
        h = (z+top)/2
        f.box(s*outer,-depth/2,h,.19,depth,top-z,BRICK)
        f.block(s*outer,-depth/2,h,.175,depth,top-z)
    # Recess the masonry behind the porch. The upper slab ends above the door.
    f.block(0,-depth-.13,(z+top)/2,2*outer,.29,top-z)
    if not rear:
        for s in (-1,1):
            f.deck(s*(outer+width/2)/2,-depth/2,z,outer-width/2,depth)


def _college(f, chem):
    a,d,depth = (18.2,9.25,2.50) if chem else (16.6,8.9,2.20)
    cols = [-10.7,-6.7,-1.9,1.9,6.7,10.7] if chem else [-11.6,-6.3,-2.9,2.9,6.3,11.6]
    outer = cols[-1]
    width, toe = (4.80,15.93) if chem else (6.44,15.44)
    # Interior datums +3.30, +7.60 and +11.80. Exterior grade is above
    # the basement floor. Fit the two landings to the actual terrain.
    z = GRADE+(16 if chem else 18)*.165
    mid, top = z+4.30, z+8.50
    f.box(0,0,(z-1.48)/2,a*2,d*2,z+1.48,JOINT)
    f.box(0,0,z-.038,a*2+.09,d*2+.09,.076,'#b7aa99')
    f.block(0,0,(z-1.48)/2,2*a,2*d,z+1.407)
    rear = 0 if chem else depth
    if chem:
        for sign in (-1,1):
            f.box(sign*(outer+1.06)/2,-depth/2,(top+z)/2,outer-1.06,2*d-depth,top-z,BRICK)
        f.box(0,-depth/2,(top+z+3.055)/2,2.12,2*d-depth,top-z-3.055,BRICK)
        f.box(0,-(depth+2.1)/2,z+1.55,2.12,2*d-depth-2.1,3.1,BRICK)
    else:
        f.box(0,(rear-depth)/2,(top+z)/2,2*outer,2*d-rear-depth,top-z,BRICK)
    for s in (-1,1):
        x = s*(a+outer)/2
        f.box(x,0,(top+z)/2,a-outer,2*d,top-z,BRICK)
        f.block(x,0,(top+z)/2,a-outer,2*d,top-z)
        g = f.side(-s,s*a,0)
        _plinth(g,2*d,z,[(-5.45,2.66),(0,1.64),(5.45,2.66)])
        _bricks(g,2*d,z,top-z-.4)
        for y in (-d+2.5,-1.15,1.15,d-2.5):
            g.post(y,0,(top+z)/2,.223,top-z,'#994f42')
        for h in (z,mid):
            for u in (-4.14,0,4.14):
                _window(g,u,h+2.15,1.48 if not u else 2.77,2.52)
        if chem and s<0:
            for u in (-6.48,-1.98,2.21,6.36):
                _unit(g,u,z-2.23)
    for back in (False, True):
        g = f.side(2 if back else 0,0,-d if back else d)
        windows = [(s*x,w) for s in (-1,1) for x,w in (
            ((a+outer)/2,2.49), ((cols[-1]+cols[-2])/2,2.14), ((cols[-2]+cols[-3])/2,2.68))]
        _plinth(g,2*a,z,windows,back and chem)
        for s in (-1,1):
            wing = g.side(0,s*(a+outer)/2,0)
            _bricks(wing,a-outer,z,top-z-.4)
            for h in (z,mid):
                _window(wing,0,h+2.17,2.42,2.52)
        if chem and back:
            for u in cols:
                g.post(u,0,(z+top)/2,.241,top-z,'#9c5040')
            for h in (z,mid):
                for x,w in windows:
                    if abs(x)<outer:
                        _window(g,x,h+2.17,w,2.44)
            g.block(0,-.15,(z+top)/2,2*outer,.32,top-z)
        else:
            _porch(g,cols,depth,(z,mid,top),width,chem,back)
    if chem:
        for x in (3.14,5.89,9.94):
            _unit(f.side(0,0,d),x,z-1.86 if x==3.14 else z-2.27)
    _stairs(f,d,toe,depth,width,z,chem)
    _roof(f,a+2.27,d+1.84,top,5.90 if chem else 6.01)
    if chem:
        f.box(14.34,-6.16,top+2.03,.97,.74,4.71,BRICK)
        f.box(14.34,-6.16,top+4.52,1.21,.93,.27,'#91867a')


def build(m, geo):
    m.colleges = []
    records = {r["id"]:r for r in geo["buildings"]}
    for key,angle in zip(IDS,(94.266,-85.723)):
        _college(Frame(m,*records[key]["center"],radians(angle)),key==IDS[0])
