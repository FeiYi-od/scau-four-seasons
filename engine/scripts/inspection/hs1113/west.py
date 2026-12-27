# SPDX-License-Identifier: MIT
"""West stairs between Huashan 12 and 13, in metres.

Datum is the middle of the west edge of the surveyed brick court. U is
uphill/east, V north towards 13, elevation Y up. The old parcel was scaled
horizontally by .935. Do not apply that scale to surveyed tile/riser sizes.
"""
from math import cos, sin, pi, hypot
from random import Random

import numpy as np


C, S = cos(.003), sin(.003)
K = .935
X0 = -1106 + K * (24*C - 8*S)
Z0 = -377.1 - K * (24*S + 8*C)
TOP, MID, LOW = .66, -.54, -1.74
RISE, PITCH = .15, .30
RUN, FLAT = 7*PITCH, 1.54
AXIS, HALF, CLEAR = .17, 4.77, 3.87
# Upper nosing, excluding the facing on the planter coping.
HEAD = .35
TOE = HEAD - 2*RUN - FLAT
FOOT, NECK, MOUTH = -10.85*K, -14*K+.410, -28.7*K
PAD, PASS, BANK = 5.32, 1.75, 5.59
WHITE = ('f3e9d7', 'fbf3e0', 'ecdfca', 'f1e9d7', 'fbf6e7', 'e9e4dc')
PINK = ('bf9690', 'dfb4aa', 'c49790', 'dfb0ac', 'ddbeb6')
TILE = ('e6e5db', 'dfdfd8', 'e8e7df', 'd9dacf')
GRASS = ('54733a', '486434', '5f7d44', '627c40', '3d5f32', '698046')
LEAF = ('647340', '878a49', '989c58', 'a3a762', 'afb575', '747b4b', '4a6030')


def point(u, v, y):
    return X0 + u*C - v*S, y, Z0 - u*S - v*C


def uv(p):
    a, b = p[..., 0] - X0, Z0 - p[..., 2]
    return a*C + b*S, b*C - a*S


def _limits(p):
    u, v = uv(p.astype(np.float64))
    a, b, h = u/K+24, v/K+8, p[:, :, 1]
    return a.min(1), a.max(1), b.min(1), b.max(1), h.min(1), h.max(1)


def _apron_foot(a, b, c, d, h, H):
    # Twelve original native foundation faces extend under both wings.
    return ((a>-.03) & (b<98.04) & (c>-11.03) & (d<27.03)
            & (abs(h-1.06)<.015) & (abs(H-1.06)<.015))


def _throat(a, b, c, d):
    # Use a single mask for the entrance and the adjoining planted slope:
    # some original bank triangles straddle both.
    opening = (a<24+(TOE-.18)/K) & (d>8-7.48/K) & (c<8+BANK/K)
    slope = (a<24-3.74/K) & (d>8-17.85/K) & (c<8-7.48/K)
    mouth = (b>24-30.42/K) & (a<24+MOUTH/K) & (d>8+1.84/K) & (c<8+5.32/K)
    shoulder = (a<24-7.48/K) & (d>8+BANK/K) & (c<8+7.48/K)
    recess = (b>24-17.38/K) & (a<24-7.48/K) & (d>8+7.48/K) & (c<8+9.43/K)
    return ((b>24+MOUTH/K) & (opening | slope | shoulder)) | mouth | recess


def _render_cut(p, rgb, key):
    if not key.startswith('wsp:') and key not in ('glb:hslane:hslane-entries-mesh',
                                                 'glb:hsyard:hsyard-west-bank'):
        return False
    a,b,c,d,h,H = _limits(p)
    if key == 'glb:hslane:hslane-entries-mesh':
        return (a>-4.75) & (b<10.36) & (c>6.00) & (d<9.74) & (H<2.03)
    if key == 'glb:hsyard:hsyard-west-bank':
        pad = (a>9.96) & (b<16.04) & (c>2.27) & (d<13.73) & (H<1.2)
        return pad | _throat(a,b,c,d)
    rgb = rgb.astype(np.int32)
    ink = (rgb[:,0]<<16) + (rgb[:,1]<<8) + rgb[:,2]
    old = (a>15.97) & (b<24.025) & (c>-.025) & (d<16.025) & (h>.96) & (H<3.02)
    mosaic = np.isin(ink, (0xe7e5de,0xb0736a,0x676f48,0xaeb3b6,0x35353a))
    railing = (a>9.91) & (b<16.07) & (c>2.19) & (d<13.81) & (H<2.41)
    trim = np.isin(ink, (0xbab19e,0x485c56,0xa59e8f,0x40544f,0x4e625c))
    bank = _throat(a,b,c,d) & np.isin(ink, (0x99b761,0x959081,0xaeaa99))
    foundation = (ink==0x9c9685) & _apron_foot(a,b,c,d,h,H)
    # Eight palm crowns directly above the relocated lakeside road, and six
    # others suspended over the former apron. No trunks survive in live WSP.
    leaf = (a>11.94) & (b<16.85) & (c>-11.02) & (d<5.12) & (h>2.11) & (H<8.71)
    leaf &= (rgb[:,1]>1.56*rgb[:,0]) & (rgb[:,1]<1.64*rgb[:,0]) & (rgb[:,1]>2*rgb[:,2])
    # Only the previously misregistered service lids on the red paving.
    lids = (a>25.81)&(b<29.89)&(h>2.715)&(H<2.75)&(c>2.02)&(d<13.07)
    lids &= np.isin(ink,(0xaeb3b6,0x35353a,0x2a2929,0x2b2e31))
    # Only the former western straight and quarter-circle bed ends. Its
    # two long eastbound copings, inner soil and tree bases are retained.
    rim = (ink==0xc57f6f)&(a>30.95)&(b<32.02)&(h>2.70)&(H<3.09)&(c>5.3)&(d<10.7)
    # The darker interlocking overlay and the long garden replace these
    # buried tile faces. No original joints under exposed brick are removed.
    x,w,z,t = (a-24)*K,(b-24)*K,(c-8)*K,(d-8)*K
    hidden = ((ink==0xb0654f) & (h>2.706) & (H<2.718) & (x>=HEAD)
        & (z>=-7.47) & (t<=7.47) & ((w<=4.54) |
           ((w<=10.08) & ((z>=2.425)|(t<=-2.425))) |
           ((x>=5.34) & (w<=23.65) & (z>=-2.24) & (t<=2.24))))
    return hidden | _court_objects(a,b,c,d,h,H,ink) | ((old & mosaic) | (railing & trim) | foundation | bank | leaf | lids | rim
            | _rebuild(a,b,c,d,h,H))


def _contact_cut(p, key):
    if not key.startswith(('surface.floor.', 'surface.footing.', 'surface.building.',
                           'surface.hsreal-west-apron.', 'surface.retaining.', 'surface.land.')):
        return False
    a,b,c,d,h,H = _limits(p)
    if key.startswith('surface.footing.'):
        return _apron_foot(a,b,c,d,h,H)
    if key.startswith(('surface.retaining.', 'surface.land.')):
        return _throat(a,b,c,d)
    if key.startswith('surface.hsreal-west-apron.'):
        return (a>8.0) & (b<10.13) & (c>6.17) & (d<9.73)
    old = (a>9.89) & (b<24.07) & (c>2.19) & (d<13.82) & (h>1.05) & (H<3.03)
    return old | _course_contacts(p,key)


def _split(poly, axis, value, sign):
    """Bisect a triangular bank fragment, preserving winding and elevation."""
    inside, outside = [], []
    a = poly[-1]
    distance = lambda v: sign*((v[axis] if axis<2 else v[1]+_road_edge(v[0])[0])-value)
    da = distance(a)
    for b in poly:
        db = distance(b)
        if da * db < 0:
            t = da / (da-db)
            mid = tuple(x + (y-x)*t for x, y in zip(a,b))
            inside.append(mid)
            outside.append(mid)
        (inside if db>=0 else outside).append(b)
        a, da = b, db
    return inside, outside


def _trim_bank(s):
    """Keep the banks outside the new throat, including partial triangles."""
    import survey

    def restore(p, draw, shade=None):
        u,v = uv(p.astype(np.float64))
        poly = list(zip(u, v, p[:,1].astype(np.float64)))
        # Each of these convex domains is replaced by a closed new surface.
        # Retain the triangles outside the diagonal street boundary.
        parts = [poly]
        for clip in (((0,MOUTH,1),(0,TOE-.18,-1),(1,-7.48,1),(1,BANK,-1)),
                     ((0,MOUTH,1),(0,-3.74,-1),(1,-17.85,1),(1,-7.48,-1),(2,0.,1)),
                     ((0,-30.42,1),(0,MOUTH,-1),(1,1.84,1),(1,5.32,-1)),
                     ((0,MOUTH,1),(0,-7.48,-1),(1,BANK,1),(1,7.48,-1)),
                     ((0,-17.38,1),(0,-7.48,-1),(1,7.48,1),(1,9.43,-1))):
            kept = []
            for shape in parts:
                for axis,edge,sign in clip:
                    if len(shape)<3:
                        break
                    shape,rem = _split(shape,axis,edge,sign)
                    if len(rem)>=3:
                        kept.append(rem)
            parts = kept
        for rem in parts:
            for j in range(1,len(rem)-1):
                samples = rem[0],rem[j],rem[j+1]
                # Submillimetre cut-throughs in the legacy retaining wall
                # coincide with the new built returns at both gallery ends.
                # Remove only fragments inside the sealed edge of that wall.
                us,vs,ys = zip(*samples)
                if max(ys)>1.0:
                    if (min(us)>-5.58 and max(us)<-3.73 and min(vs)>-9.46 and max(vs)<-7.47):
                        continue
                    if min(us)>-7.50 and max(us)<-7.45 and min(vs)>5.57 and max(vs)<7.90:
                        continue
                def restored(u,v,y):
                    # Shared edge with the original terrain north of No. 13.
                    if -26.84 <= u < -24.50 and 7.4799 <= v < 8.95 and y > .58:
                        y = min(.60,-.73+(u-MOUTH)*.56)
                    elif -24.50 <= u <= -17.3799 and 7.4799 <= v <= 17.77 and y >= 1.05:
                        y = min(y-DROP,.60)
                    if -5.581 <= u <= -3.738 and -19.334 <= v <= -17.849 and y > -3.18:
                        # The north side of this cut is the new gallery
                        # verge. Carry its actual edge to the road, leaving
                        # the asphalt and its narrow granite lip untouched.
                        end = -4.04447368421052
                        a = _south_ground(-5.58,-17.85)
                        b = _south_ground(end,-17.85)
                        top = a+(b-a)*(u+5.58)/(end+5.58)
                        d,road = _road_edge(u)
                        if -v<=d:
                            y = top+(road-.012-top)*(-v-17.85)/(d-17.85)
                    return point(u,v,y)
                verts = [restored(*r) for r in samples]
                a,b,c = np.asarray(verts)
                if np.linalg.norm(np.cross(b-a,c-a))<1e-7:
                    continue
                if shade is None:
                    # Discard only fragments which would be collinear on
                    # the physical archive's integral centimetre grid.
                    ab,bc = np.diff(np.rint(np.array(verts)*100),axis=0)
                    if np.cross(ab,bc).any():
                        draw(*verts)
                else:
                    paint = '4d5735' if min(us)>-5.59 and max(us)<-3.73 and max(vs)<-17.84 else shade
                    draw(*verts, paint)

    for p, rgb, key in survey.render_blocks():
        if not key.startswith('wsp:') and key!='glb:hsyard:hsyard-west-bank':
            continue
        limited = (p[:,:,0].min(1)<X0-3.64) & (p[:,:,0].max(1)>X0-30.5)
        if not limited.any():
            continue
        p, rgb = p[limited],rgb[limited]
        a,b,c,d,h,H = _limits(p)
        m = _throat(a,b,c,d)
        if key.startswith('wsp:'):
            m &= ((rgb==[153,183,97]).all(1) | (rgb==[149,144,129]).all(1) | (rgb==[174,170,153]).all(1))
        else:
            m &= ~((a>9.96) & (b<16.04) & (c>2.27) & (d<13.73) & (H<1.2))
        for tri, ink in zip(p[m],rgb[m]):
            if key.startswith('glb:'):
                # seam.py re-cuts this corner of hsyard-west-bank to the
                # surveyed kerb and the approach steps on the north grade.
                if (key == 'glb:hsyard:hsyard-west-bank' and tri[:,0].min() < -1106.01
                        and tri[:,2].max() > -401.99 and tri[:,2].min() < -387.01):
                    continue
                f = ink.astype(float)/255
                srgb = np.where(f<=.0031308,f*12.92,1.055*f**(1/2.4)-.055)
                ink = np.rint(srgb*255).astype('u1')
            restore(tri,s.tri,ink.tobytes().hex())
    for p, key in survey.contact_blocks():
        if key.startswith(('surface.land.', 'surface.retaining.')):
            for tri in p[_contact_cut(p,key)]:
                restore(tri, s.wall if key.startswith('surface.retaining.') else s.floor)


# The original, uninterrupted basement wall separates the drying area
# from the east tower. The two outside galleries retain their own ramps.
TOWER_WALL = 41.79
NATIVE_TOP = 2.71
DROP = NATIVE_TOP - TOP


def _court_mask(a,b,c,d,h,H):
    return ((a>23.977) & (a<24+TOWER_WALL/K) & (c>-.22) & (d<16.22)
            & (h>1.10) & (h<8.))


def _rebuild(a,b,c,d,h,H):
    # Face-addressed grading suffices within each straight run. Long slabs
    # and copings that straddle a change of grade need a vertex on the join.
    start,end = (a-24)*K,(b-24)*K
    split = (start<HEAD) | (end>TOWER_WALL)
    return _court_mask(a,b,c,d,h,H) & split & (h<3.11)


def shifts(p,rgb,key,attrs):
    """Keep the signed WSP bricks, inlays, drains, beds and trunks in place."""
    if not key.startswith('wsp:'):
        return
    limits = _limits(p)
    moved = _court_mask(*limits)
    if not moved.any():
        return
    moved &= ~_render_cut(p,rgb,key)
    if not moved.any():
        return
    result = np.full((len(p),3),np.nan)
    u,_ = uv(p[moved].astype(float))
    y = p[moved,:,1].astype(float)
    # The canopy is shared by several floors. Retain the upper branches
    # while lengthening the bole to its new root on the lowered planting bed.
    fraction = np.where(u<35.,(5.7-y)/2.25,(6.35-y)/1.4)
    fraction = np.clip(fraction,0.,1.)
    if not np.any(fraction):
        return
    result[moved] = np.where(fraction>0., y - DROP*fraction, np.nan)
    return result


def _course_contacts(p,key):
    a,b,c,d,h,H = _limits(p)
    m = _court_mask(a,b,c,d,h,H)
    if key.startswith('surface.floor.'):
        return m & (h>2.70) & (H<3.02) & (a<24+41.60/K)
    if key.startswith('surface.building.'):
        return (m & (h>2.62) & (a<24+41.6/K)) | _court_fixture(a,b,c,d,h,H)
    return np.zeros(len(p),dtype=bool)


def _level_court(s):
    """Re-cut the native red court, stairs to No. 13 and their foundations."""
    import survey

    def insert(tri, mode, color=None):
        u,v = uv(tri.astype(float))
        poly = list(zip(u,v,tri[:,1].astype(float)))
        if mode!='base':
            poly,_ = _split(poly,0,HEAD,1)
        for x in (TOWER_WALL, 100.):
            if len(poly)<3:
                break
            part,poly = _split(poly,0,x,-1)
            if len(part)<3:
                continue
            def lowered(u,v,y):
                if x==TOWER_WALL:
                    y = LOW-.46 if mode=='base' else y-DROP
                return point(u,v,y)
            verts = [lowered(*r) for r in part]
            for j in range(1,len(verts)-1):
                a,b,c = verts[0],verts[j],verts[j+1]
                sides = np.diff(np.asarray([a,b,c]),axis=0)
                if color is None:
                    sides = np.diff(np.rint(np.asarray([a,b,c])*100),axis=0)
                if np.linalg.norm(np.cross(*sides))<1.e-7:
                    continue
                if color is not None:
                    s.tri(a,b,c,color)
                elif mode=='base':
                    s.footing(a,b,c)
                elif mode=='paving':
                    s.floor(a,b,c)
                else:
                    s.wall(a,b,c)

    # Continue the original sealed tower wall down to the lower court.
    _face(s,(41.66,7.52),(41.66,-7.52),(TOP-.23,)*2,(3.04,)*2,'a5aba2',True)
    for v,start in ((-7.479,35.420789),(7.479,36.801)):
        a,b = (start,v),(41.79,v)
        if v<0:
            a,b = b,a
        _face(s,a,b,(TOP-.13,)*2,(2.98,)*2,'869991',True)
        for h in np.linspace(TOP+.14,2.95,13):
            _face(s,(a[0],v*.9992),(b[0],v*.9992),(h,)*2,(h+.012,)*2,'6a7e78')
    for p,rgb,key in survey.render_blocks():
        if not key.startswith('wsp:'):
            continue
        limits = _limits(p)
        # Reuse only the native front trim that is still visible east of
        # the new top riser. Old lids and bed ends have their own replacements.
        m = _rebuild(*limits)
        for tri,ink in zip(p[m],rgb[m]):
            insert(tri,'paving',ink.tobytes().hex())
        m = _apron_foot(*limits) & (rgb==[156,150,133]).all(1)
        for tri in p[m]:
            insert(tri,'base','9c9685')
    for p,key in survey.contact_blocks():
        if key.startswith('surface.footing.'):
            for tri in p[_apron_foot(*_limits(p))]:
                insert(tri,'base')
        if key.startswith(('surface.floor.','surface.building.')):
            m = _course_contacts(p,key)
            if key.startswith('surface.building.'):
                m &= ~_court_fixture(*_limits(p))
            for tri in p[m]:
                insert(tri,'paving' if key.startswith('surface.floor.') else 'bed')



def _rect(s, a,b,c,d, y,z, color=None, contact=None):
    p = point(a,c,y), point(b,c,z), point(b,d,z), point(a,d,y)
    if color:
        s.quad(*p,color)
    if contact:
        contact(*p)


def _face(s, a,b,lo,hi, color=None, wall=False):
    """Side from a to b. Outward normal to the right in (U,V) plan."""
    p = (point(*a,lo[0]),point(*b,lo[1]),point(*b,hi[1]),point(*a,hi[0]))
    if color:
        s.quad(*p, color)
    if wall:
        s.wall(*p)


def _rim(s, a,b, lo,hi, width, color, cap, wall=True):
    """Sloping curb. Path is clockwise around its open side."""
    u,v = b[0]-a[0], b[1]-a[1]
    norm = width / hypot(u,v)
    du, dv = -v*norm, u*norm
    c,d = (a[0]+du,a[1]+dv), (b[0]+du,b[1]+dv)
    _face(s,a,b,lo,hi,color,wall)
    _face(s,d,c,lo[::-1],hi[::-1],color)
    s.quad(point(*a,hi[0]),point(*b,hi[1]),point(*d,hi[1]),point(*c,hi[0]),cap)
    for i,(x,y) in enumerate(((c,a),(b,d))):
        _face(s,x,y,(lo[i],)*2,(hi[i],)*2,color)


def _tile(rng, u,v, apron=False):
    pink = abs(v-AXIS-round((v-AXIS)/2.15)*2.15)<.161
    if apron:
        pink |= abs(u-round(u/2.15)*2.15-.60)<.161
    # Individual replacements, worn glaze and short patches of grit.
    # Keep the tile generator's sampling sequence independent of the finish.
    if rng.random()<.018:
        return rng.choice(('91786b','a79d89','b7a075','857770'))
    tile = rng.choice(PINK if pink else WHITE)
    n = (round(u*113)*37 + round(v*79)*11) % 127
    if n in (4,37,72) or (abs(v)>3.43 and n%11==2):
        return ('847666','8e7c6a','9e9080','73675a')[n%4]
    return tile


def _pave(s,rng,a,b,c,d,y,z,rows,cols,apron=False):
    # Recessed grout. Each visible chip is a separate top face, no intersecting
    # coplanar layers. The joints stay continuous over each nosing.
    gap = .005
    _rect(s,a,b,c,d,y-.006,z-.006,'92887e')
    da, db = (b-a)/rows, (d-c)/cols
    for i in range(rows):
        l, r = a+i*da, a+(i+1)*da
        y0 = y+(z-y)*(l-a)/(b-a)
        y1 = y+(z-y)*(r-a)/(b-a)
        for j in range(cols):
            v = c+j*db
            col = _tile(rng,(l+r)/2,v+db/2,apron)
            _rect(s,l+gap,r-gap,v+gap,v+db-gap,y0,y1,col)


def _flight(s,rng,u,y):
    n = 66
    dv = 2*CLEAR/n
    lo,hi = AXIS-CLEAR, AXIS+CLEAR
    # One continuous support per flight matches the side strips and avoids
    # blocking the character controller at individual nosings.
    _rect(s,u,u+RUN,AXIS-HALF,AXIS+HALF,y,y+8*RISE,contact=s.floor)
    for c,d in ((AXIS-HALF,lo),(hi,AXIS+HALF)):
        _pave(s,rng,u,u+RUN,c,d,y,y+8*RISE,21,8)
    for i in range(8):
        x, h = u+i*PITCH, y+i*RISE
        # Recessed shadow, individual faces and a worn porcelain lip. Seen
        # from below, it is the thin shadow at the foot that separates risers.
        _face(s,(x,hi),(x,lo),(h-.006,)*2,(h+RISE,)*2,'766d61')
        a,b = (x-.005,hi),(x-.005,lo)
        # The upper flight catches more sky. Preserve a short streak of
        # staining on individual chips, leaving the top run visibly pale.
        shadow = ('807366','76695b','877968','796b60') if y==LOW else (
            'afa799','9a9084','b5ada1','a7a08f')
        _face(s,a,b,(h,)*2,(h+.039,)*2,shadow[i%4])
        _face(s,a,b,(h+RISE-.018,)*2,(h+RISE,)*2,'f0ead9')
        for j in range(n):
            v = lo+j*dv
            col = _tile(rng,x,v+dv/2)
            if ((j+3*i)%31 in (3,4) or (j+7*i)%47==8) and abs(v)>.28:
                col = ('766d61','948373','ad9a82')[(i+j)%3]
            _face(s,(x-.005,v+dv-.005),(x-.005,v+.005),(h+.041,)*2,(h+RISE-.020,)*2,col)
        if i==7:
            continue
        _pave(s,rng,x,x+PITCH,lo,hi,h+RISE,h+RISE,3,n)
        # Split each triangular return where the adjacent side ramp intersects
        # the horizontal tread. Only one face is visible on either side.
        for side in (-1,1):
            v = AXIS+side*CLEAR
            base = point(x,v,y+8*RISE*i/7)
            end = point(x+PITCH,v,y+8*RISE*(i+1)/7)
            mid = point(x+PITCH*(7-i)/8,v,h+RISE)
            edge, nxt = point(x,v,h+RISE),point(x+PITCH,v,h+RISE)
            if side>0:
                s.tri(base,edge,mid,'b8b4a8')
                s.tri(mid,nxt,end,'c5c2b8')
            else:
                s.tri(mid,edge,base,'b8b4a8')
                s.tri(end,nxt,mid,'c5c2b8')


def _grass(s,rng,a,b,c,d,y,z,density=14):
    # Low ground cover. Blades follow the local grade, not a horizontal block.
    _rect(s,a,b,c,d,y,z,contact=s.footing)
    _green(s,(point(a,c,y),point(b,c,z),point(b,d,z),point(a,d,y)),'fdfff2')
    for _ in range(round((b-a)*(d-c)*density)):
        u,v = rng.uniform(a+.03,b-.03),rng.uniform(c+.03,d-.03)
        h = y+(z-y)*(u-a)/(b-a)
        angle = rng.uniform(0,pi)
        for j in range(3):
            angle += 2.094
            dx,dv = .040*cos(angle),.040*sin(angle)
            t = rng.uniform(1.2,2.3)
            l = point(u-dv*.81,v+dx*.81,h-.022)
            r = point(u+dv*.81,v-dx*.81,h-.022)
            tip = point(u+t*dx,v+t*dv,h+.064+.018*t)
            s.tri(r,tip,l,rng.choice(LEAF))


def _bed(s,rng):
    outer = 8*K
    edge = .145
    # The pale mosaic coping changes grade at both ends of the landing.
    axes = [(TOE-.18,LOW+.11),(TOE,LOW+.11),(TOE+RUN,MID+.11),
            (HEAD-RUN,MID+.11),(HEAD,TOP+.11),(HEAD+.045,TOP+.11)]
    for side in (-1,1):
        for i,((a,y),(b,z)) in enumerate(zip(axes,axes[1:])):
            m, n = AXIS+side*HALF,side*outer
            c,d = sorted((m,n))
            if 0<i<4:
                _grass(s,rng,a,b,c+edge,d-edge,y,z,24)
            else:
                _rect(s,a,b,c+edge,d-edge,y+.16,z+.16,'dfded3')
            for v,align in ((m,side),(n,-side)):
                # Reverse the rail direction to follow each outer face.
                x,w = ((a,v),(b,v)) if align>0 else ((b,v),(a,v))
                ends = (y+.16,z+.16) if align>0 else (z+.16,y+.16)
                _rim(s,x,w,(LOW-.49,LOW-.49),ends,.035 if side<0 and v==n else edge,'c6c7be','e8e8df',wall=True)
                # Fine vertical tile divisions on the visible inside face.
                if v==m:
                    count=max(1,round((b-a)/.106))
                    for j in range(count):
                        t = j/count
                        q = a+(b-a)*t
                        h = y+(z-y)*t+.16
                        oa = (q,m-.004*side)
                        ob = (q+.007,m-.004*side)
                        _face(s,*( (oa,ob) if side>0 else (ob,oa) ),
                              (h-.255,)*2,(h,)*2,'8d8f87')
        for x,Y,sign in ((TOE-.18,LOW+.27,-1), (HEAD+.045,TOP+.27,1)):
            c,d = sorted((AXIS+side*HALF,side*outer))
            v,w = (c,d) if sign>0 else (d,c)
            _face(s,(x,v),(x,w),(LOW-.46,)*2,(Y,)*2,'d0d0c7',True)
        if side<0:
            continue
        c,d = sorted((side*PAD,side*outer))
        # Returned grass bed between the stair toe and the old parcel wall.
        _grass(s,rng,-8*K,TOE-.18,c,d,LOW+.14,LOW+.10)
        v = side*PAD
        a,b = (-8*K,v),(TOE-.18,v)
        _rim(s,*((a,b) if side>0 else (b,a)),(LOW-.44,)*2,(LOW+.22,)*2,
             .12,'c7c5b8','e4e1d9')
        v,w = sorted((side*PAD,side*outer),reverse=True)
        _face(s,(-8*K,v),(-8*K,w),(LOW-.28,)*2,(LOW+.14,)*2,'847e6a',True)
        a,b = (-8*K,side*outer),(TOE-.18,side*outer)
        _face(s,*((b,a) if side>0 else (a,b)),(LOW-.28,)*2,(LOW+.14,)*2,'908e82',True)


def _disc(s,u,v,y,r,shade,n=20):
    center = point(u,v,y)
    for j in range(n):
        a,b = 2*pi*j/n, 2*pi*(j+1)/n
        s.tri(center,point(u+r*cos(a),v+r*sin(a),y),
              point(u+r*cos(b),v+r*sin(b),y),shade)


def _stem(s,u,v,y,z,r,R,color,segments=8):
    for j in range(segments):
        a,b = 2*pi*j/segments,2*pi*(j+1)/segments
        s.quad(point(u+r*cos(a),v+r*sin(a),y),point(u+r*cos(b),v+r*sin(b),y),
               point(u+R*cos(b),v+R*sin(b),z),point(u+R*cos(a),v+R*sin(a),z),color)


def _limb(s,a,b,r0,r1,col):
    """Tapered branch, joined to its parent at a shared centre."""
    u,v,y = a
    x,w,h = b
    d = hypot(x-u,w-v)
    dx,dv = (x-u)/d,(w-v)/d
    slope = (h-y)/hypot(d,h-y)
    lift = d/hypot(d,h-y)
    def ring(p,r,t):
        a,b,c = p
        return point(a+r*(dv*cos(t)-dx*slope*sin(t)),
                     b-r*(dx*cos(t)+dv*slope*sin(t)), c+r*lift*sin(t))
    for i in range(5):
        t,q = 2*pi*i/5,2*pi*(i+1)/5
        s.quad(ring(a,r0,t),ring(b,r1,t),ring(b,r1,q),ring(a,r0,q),col)


def _rounded(s,rng,x0,x1,v0,v1,r,h,pink):
    def ring(inset):
        pts=[]
        for j,(x,v) in enumerate(((x1-r,v0+r),(x1-r,v1-r),(x0+r,v1-r),(x0+r,v0+r))):
            for i in range(5):
                a = (j-1+i/4)*pi/2
                pts.append((x+(r-inset)*cos(a),v+(r-inset)*sin(a)))
        return pts
    outer,inner = ring(0),ring(.145)
    colors = ('aa6a5d','c57e72','cd8c80','dfaa98') if pink else ('b0a899','c9c3b4','d4cdbd','e6dfd2')
    top = h+.38
    center = point((x0+x1)/2,(v0+v1)/2,top-.072)
    for i in range(len(outer)):
        a,b = outer[i-1],outer[i]
        c,d = inner[i-1],inner[i]
        # The pink continuous edging is banded. The small pale planter
        # boxes at the lake have square mosaic tiles, including the returns.
        # Only the lowest backing course is buried. Continue the pink
        # masonry down the riser on the two exposed ends of the beds.
        if pink:
            _face(s,a,b,(h-2.9,)*2,(h+.044,)*2,wall=True)
            count = 4 if (11<=i<=19 or (i==0 and v1<0)) else 0
            _face(s,a,b,(h-2.9,)*2,(h+.044-.112*count,)*2,'916b5e')
            for j in range(count):
                z = h+.044-.112*(count-j)
                _face(s,a,b,(z,)*2,(z+.104,)*2,('ab776b','bc8273')[j%2])
                _face(s,a,b,(z+.104,)*2,(z+.112,)*2,'704d43')
        else:
            _face(s,a,b,(h-2.9,)*2,(h+.044,)*2,'c3bbae',True)
        if pink:
            for j in range(3):
                z = h+.044+j*.112
                _face(s,a,b,(z,)*2,(z+.105,)*2,colors[j])
                _face(s,a,b,(z+.105,)*2,(z+.112,)*2,'805d50')
        else:
            for j in range(5):
                z = h+.044+j*.0672
                _face(s,a,b,(z,)*2,(z+.061,)*2,colors[2-j%2])
                _face(s,a,b,(z+.061,)*2,(z+.0672,)*2,'867a6d')
            dx,dv = b[0]-a[0],b[1]-a[1]
            length = hypot(dx,dv)
            count = max(1,round(length/.067))
            for j in range(count):
                x,v = a[0]+dx*j/count,a[1]+dv*j/count
                e = x+.003*dv/length,v-.003*dx/length
                f = e[0]+.006*dx/length,e[1]+.006*dv/length
                _face(s,e,f,(h-.135,)*2,(top,)*2,'8f8374')
                m = c[0]+(d[0]-c[0])*j/count,c[1]+(d[1]-c[1])*j/count
                n = m[0]+.006*dx/length,m[1]+.006*dv/length
                s.quad(point(x,v,top+.002),point(*f,top+.002),
                       point(*n,top+.002),point(*m,top+.002),'94897d')
        s.wall(point(*a,h),point(*b,h),point(*b,top+.30),point(*a,top+.30))
        _face(s,d,c,(top-.079,)*2,(top,)*2,colors[0])
        s.quad(point(*a,top),point(*b,top),point(*d,top),point(*c,top),colors[3])
        s.tri(center,point(*c,top-.072),point(*d,top-.072),rng.choice(('485c31','48582f','465930')))
    return top-.072


# The kerb follows the edge picked on frames 1272–1312. Positive V faces
# No. 13. The bed is continuous across the old, erroneous central passage.
GARDEN_WEST, GARDEN_EAST = -17.82, -9.79
GARDEN_SOUTH, GARDEN_NORTH = -3.02, 2.30
SOUTH_EDGE, NORTH_EDGE = -5.36, 5.32
SOUTH_HEAD = -10.84
WEST_LOWER = (-1091.70, LOW, -384.61)
LAKE_TURN = (-1106.40, -1.878, -388.32)
# The north tile lines in the two reverse photographs give a shallow
# fall at the flower bed. The old grid traced a full extra bank here.
PROFILE = ((MOUTH,-1.935),(-25.40,-1.920),(-21.10,-1.850),
           (-17.00,-1.785),(-14.10,-1.750),(NECK,LOW))


def _grade(u):
    for (a,y),(b,z) in zip(PROFILE,PROFILE[1:]):
        if u<=b:
            return y+(z-y)*(u-a)/(b-a)
    return LOW


def _road_edge(u):
    """Distance south to the inner granite kerb and its installed level."""
    return 1.5565+(u+20.8381)*1.08905, -2.167-(u+20.8381)*.04398


def _south_mouth(v):
    return -20.8381+(-v-1.5565)/1.08905-.13


def _south_grade(u,v):
    a = _south_mouth(v)
    y = _road_edge(a)[1]-.052
    return y+(LOW-y)*min(1.,max(0.,(u-a)/(SOUTH_HEAD-a)))


def _south_ground(u,v):
    """Verge on the road side of No. 12. Bodies take this root height too."""
    d,road = _road_edge(u)
    # At the shared end of the rounded corner, both strips interpolate
    # from the same crest. A second crest here would expose a vertical slit.
    if u>-9.99:
        start = 7.48
    elif u==-9.99:
        start = 6.21
    elif u>=SOUTH_HEAD:
        start = 6.21-(.85**2-(u-SOUTH_HEAD)**2)**.5
    else:
        start = -SOUTH_EDGE
    h = _south_grade(u,-start)-.055
    t = min(1.,max(0.,(-v-start)/max(.03,d-start)))
    return h+(road-.012-h)*t


def _garden_height(u,v):
    """Topsoil, including the cross fall towards the narrow south path."""
    fall = min(1.,max(0.,-v/-GARDEN_SOUTH))
    return _grade(u)+.24+fall*(_south_grade(u,GARDEN_SOUTH)-_grade(u))


def _mosaic(s,a,b,c,d,xyz,warped=False,kerb=False):
    """Lay a continuous cream and rose mosaic between four measured edges."""
    def p(x,v,offset):
        u,w,h = xyz(x,v)
        return point(u,w,h+offset)
    def strip(l,r,v,w,h,color):
        if r-l<.0005 or w-v<.0005:
            return
        if kerb:
            # The original kerb bends at V=3.6538. Cut only the visible
            # tiles. The bearing surface continues below the granite.
            def edge(t):
                return -26.5382-(t-3.6538)*(1.1177 if t<3.6538 else 1.1706)-.027
            for lo,hi in ((v,min(w,3.6538)),(max(v,3.6538),w)):
                if hi-lo < .0005:
                    continue
                polygon = [(l,lo),(r,lo),(r,hi),(l,hi)]
                clipped = []
                x,t = polygon[-1]
                g = x-edge(t)
                for u,q in polygon:
                    f = u-edge(q)
                    if g*f < 0.:
                        k = g/(g-f)
                        clipped.append(p(x+k*(u-x),t+k*(q-t),h))
                    if f >= 0.:
                        clipped.append(p(u,q,h))
                    x,t,g = u,q,f
                for j in range(1,len(clipped)-1):
                    s.tri(clipped[0],clipped[j],clipped[j+1],color)
            return
        s.quad(p(l,v,h),p(r,v,h),p(r,w,h),p(l,w,h),color)
    # Subdivide the bed of each warped course too. The diagonal of a
    # single four-corner patch can otherwise cross its inlaid tile lines.
    n,m = (8,max(1,round((d-c)/.38))) if warped else (1,1)
    for i in range(n):
        x,y = a+(b-a)*i/n,a+(b-a)*(i+1)/n
        for j in range(m):
            v,w = c+(d-c)*j/m,c+(d-c)*(j+1)/m
            s.floor(p(x,v,0),p(y,v,0),p(y,w,0),p(x,w,0))
            strip(x,y,v,w,0,'e6ded0')
    # All sections use the same origin, even where the mouth is tapered.
    for step,offset,width,lev,col in ((2.15,-8.10,.322,.003,'d3a7a1'),
                                      (.1075,-8.10,.009,.009,'71685e')):
        i = int((a-offset)//step)
        while (x:=i*step+offset)<b+width:
            strip(max(a,x-width/2),min(b,x+width/2),c,d,lev,col)
            i+=1
    for step,offset,width,lev,col in ((2.15,-.26,.322,.006,'d9b1aa'),
                                     (.1075,-.26,.009,.012,'72695f')):
        i = int((c-offset)//step)
        while (v:=i*step+offset)<d+width:
            strip(a,b,max(c,v-width/2),min(d,v+width/2),lev,col)
            i+=1


def _cover(s,u,v,h,r=.282,grade=None):
    """Recessed cast-iron cover, including the rim, lifting slots and ribs."""
    start = len(s.triangles)
    _disc(s,u,v,h+.017,r,'a6a397',24)
    _disc(s,u,v,h+.021,r-.021,'303335',24)
    _disc(s,u,v,h+.024,r-.052,'424346',20)
    for i in range(-3,4):
        t = r*.189*i
        span = ((r-.057)**2-t*t)**.5
        _rect(s,u-span,u+span,v+t-.007,v+t+.007,h+.028,h+.028,'303233')
    for k in (-1,1):
        _rect(s,u+.17*k-.013,u+.17*k+.013,v-.03,v+.03,h+.030,h+.030,'202327')

    if grade:
        for i in range(start,len(s.triangles)):
            vertices = np.array(s.triangles[i])
            x,_ = uv(vertices)
            vertices[:,1] += np.array([grade(t)-grade(u) for t in x])
            s.triangles[i] = tuple(map(tuple,vertices))


def _grate(s,u,v,h):
    _rect(s,u-.256,u+.256,v-.178,v+.178,h+.018,h+.018,'242321')
    for i in range(8):
        x = u-.235+.065*i
        _rect(s,x,x+.014,v-.17,v+.17,h+.024,h+.024,'5c5956')
    for i in (-1,0,1):
        z = v+i*.156
        _rect(s,u-.246,u+.246,z-.008,z+.008,h+.027,h+.027,'484745')


# The four benches on each walk face the long bed. Their openings and
# the pair of covers beyond the east end are common to views 381 and 382.
BED_END = 24.65
BENCHES = (10.30,15.02,19.74,24.46)
COURT_LIDS = ((4.007,-5.182),(3.806,-3.591),(2.211,4.934),(6.438,4.067),
              (8.813,4.829),(15.41,3.81),(22.26,3.89),(27.81,3.83),(28.21,4.86))


def _court_objects(a,b,c,d,h,H,ink):
    """Old garden outlines and the baked plants rooted in those beds."""
    x,w,z,t = (a-24)*K,(b-24)*K,(c-8)*K,(d-8)*K
    bench = ((x>4.43)&(w<34.86)&(z>4.05)&(t<5.44)&(h>2.69)&(H<3.2)&(ink==0xe7e5de))
    central = (x>6.49)&(w<34.68)&(z>-2.46)&(t<2.46)&(h>2.70)&(H<3.1)
    central &= np.isin(ink,(0xc57f6f,0x676f48))
    lids = (x>12.6)&(w<34.84)&(z>-4.7)&(t<5.25)&(h>2.715)&(H<2.752)
    lids &= np.isin(ink,(0xaeb3b6,0x35353a,0x2a2929,0x2b2e31))
    # The original broad-leaved trees at U=8.5 and U=12.7 remain. Remove
    # the old east trunks and their crowns together, including whitewash.
    east = (x>17.1)&(w<35.92)&(z>-5.50)&(t<5.56)&(h>2.81)&(H<25.8)
    east &= (h>3.24) | ((z>-3.65)&(t<3.65))
    # Only the obsolete shrubs. Keep the tall, textured tree trunks.
    brush = (x>11.2)&(w<35.86)&(z>-3.82)&(t<3.82)&(h>2.85)&(H<9.25)
    brush &= ((ink==0x524437) | (ink==0x3f6b32) | (ink==0x566038) |
              (ink==0x2e5028) | (ink==0x5f6e3c) |
              ((h<8.9)&(((ink>>8)&255)>(ink>>16)+15)&((ink&255)<85)))
    # The south walk has an inset semicircular return in each section of
    # low planting. The gallery and its door thresholds are outside it.
    south = (x>4.40)&(w<34.87)&(z>-7.73)&(t<-4.52)&(h>1.81)&(H<4.8)
    south &= np.isin(ink,(0xe7e5de,0x676f48,0x524437,0x3f6b32,0x566038,0x2e5028,0x5f6e3c))
    return bench | central | lids | east | brush | south


def _court_fixture(a,b,c,d,h,H):
    x,w,z,t = (a-24)*K,(b-24)*K,(c-8)*K,(d-8)*K
    return ((h>2.62)&(H<3.42)&(x>4.48)&(w<34.90)&
            (((z>-2.49)&(t<2.49))|((z>3.96)&(t<5.43))|((z>-7.27)&(t<-4.94))))


def _indexed(palette, indices):
    """A repeatable indexed PNG, kept in the same signed model as the court."""
    import struct
    import zlib

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))

    grid = np.asarray(indices, np.uint8)
    h, w = grid.shape
    rgb = np.asarray(palette, np.uint8)
    if not 0 < len(rgb) <= 256 or int(grid.max()) >= len(rgb):
        raise ValueError("West court palette overflow")
    scan = np.pad(grid, ((0, 0), (1, 0))).tobytes()
    return (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 3, 0, 0, 0))
            + chunk(b"PLTE", rgb.tobytes()) + chunk(b"IDAT", zlib.compress(scan, 9))
            + chunk(b"IEND", b""))


def _pavers():
    """Herringbone with two courses per block, worn edges and shaded joints."""
    y, x = np.indices((384, 384))
    i, j = x // 16, y // 16
    mode = (i-j) % 4
    a, b = (i-(mode==1)) % 24, (j-(mode==2)) % 24
    seed = (a*353 + b*719 + a*b*521 + (a+b)**3) % 191
    value = (5 + (seed % 9) + ((seed//9) % 6)
             + np.rint(1.86*np.sin((a+2*b)*pi/12) + 1.55*np.cos((2*a-b)*pi/12))).astype(int)
    value += (seed % 19 == 0) * 5
    # Keep the half-block join invisible when the pattern crosses a UV seam.
    dx = x%16 + (mode==1)*16
    dy = y%16 + (mode==2)*16
    delta = np.minimum(np.minimum(dx,15+(mode<=1)*16-dx),
                       np.minimum(dy,15+(mode>=2)*16-dy))
    value -= (delta==0)*2 + (delta==1)
    grain = (x*6719 + y*7537 + 31*x*y + 17*(x+y)**2) % 149
    value += (grain<22)*2 - (grain>122)*2 - (grain%57==0)*4
    value = np.clip(value,0,23)
    joint = (dx==0)|(dy==0)|((delta==0)&(grain<19))
    value[joint] = 24 + (grain[joint]%4)
    palette = [(108+4*k, 61+3*k, 46+int(2.5*k)) for k in range(24)]
    palette += [(86,60,47),(95,67,53),(101,72,57),(114,76,58)]
    return _indexed(palette, value)


def _ceramic():
    """Small off-white kiln tiles with darker grout on inside faces."""
    y, x = np.indices((128, 128))
    i, j = x//16, y//16
    shade = ((11*i + 7*j + 13*i*j) % 5).astype(int)
    shade[(x%16==0)|(y%16==0)] = 5
    shade[((x%16==1)|(y%16==1)) & (shade!=5)] = 6
    return _indexed([(218,208,194),(222,213,201),(228,219,205),(225,217,206),
                     (231,223,211),(116,105,90),(195,184,170)], shade)


def _groundcover():
    """A 2.1 m repeat of small ground leaves, curled litter and mottled earth."""
    rng = Random(387390)
    y,x = np.indices((320,320))
    z = np.clip(np.rint(3+1.56*np.sin(x*pi/32)*np.cos(y*pi/20)
                        +.84*np.sin((x-y)*pi/8)),0,6).astype(np.uint8)
    # Neighbouring leaves branch in loose rosettes. Wrap the edges to avoid
    # lines where the pattern repeats across the long raised planter.
    for _ in range(1050):
        px,py = rng.randrange(320),rng.randrange(320)
        a = rng.random()*2*pi
        litter = rng.random()<.073
        for j in range(5):
            a += 1.22+rng.random()*.38
            xx,yy = cos(a),sin(a)
            length = rng.randrange(5,16)
            width = rng.uniform(1.45,3.19)
            start = rng.randrange(4)
            colour = rng.randrange(24,28) if litter else rng.randrange(7,20)
            for k in range(length):
                w = round(width*sin((k+.42)*pi/length)**.78)
                u,v = px+xx*(k+start),py+yy*(k+start)
                for m in range(-w,w+1):
                    z[round(v+m*xx)%320,round(u-m*yy)%320] = colour+(3 if m<0 else 1 if m else 0)
    palette = [(53+5*j,47+5*j,31+4*j) for j in range(7)]
    palette += [(42+4*j,56+4*j,27+2*j) for j in range(17)]
    palette += [(106+6*j,77+5*j,40+4*j) for j in range(7)]
    return _indexed(palette,z)


def _finish(s, label, p, coords, color='ffffff'):
    tile = s.west_finishes[label][1]
    for i in range(1,len(p)-1):
        tile.append(((p[0], p[i], p[i+1]), (coords[0], coords[i], coords[i+1]),
                     tuple(bytes.fromhex(color))))


def _green(s, p, tone='ffffff'):
    u,v = uv(np.asarray(p))
    _finish(s, 'groundcover', p, list(zip(u/2.1,v/2.1)),tone)


def _seat_tiles(s, p, width, height, offset=0, tone='ffffff'):
    a,b,h = offset/8, (offset+width)/8, height/8
    _finish(s,'ceramic',p,((a,0),(b,0),(b,h),(a,h)),tone)


def _tiled_face(s,a,b,lo,hi,offset=0,tone='ffffff'):
    p = (point(*a,lo), point(*b,lo), point(*b,hi), point(*a,hi))
    _seat_tiles(s,p,hypot(b[0]-a[0],b[1]-a[1])/.053,round((hi-lo)/.053),offset,tone)



def _bench(s,u,side):
    """Open semicircular mosaic seat. Both the back and hollow are solid."""
    n = 24
    v = 4.245*side
    def at(i,r):
        a = i*pi/n
        return u+r*cos(a),v+side*r*sin(a)
    for j in range(n):
        i,k = (j,j+1) if side>0 else (j+1,j)
        a,b = at(i,1.222),at(k,1.222)
        c,d = at(i,.804),at(k,.804)
        for P,Q,r0,first,last in ((a,b,1.222,i,k),(d,c,.804,k,i)):
            step = r0*pi/n/.053
            face = (point(*P,TOP-.016),point(*Q,TOP-.016),point(*Q,TOP+.406),point(*P,TOP+.406))
            uv = [(first*step/8,0),(last*step/8,0),(last*step/8,1),(first*step/8,1)]
            _finish(s,'ceramic',face,uv,'e9e5dd' if r0>1 else 'd4cfc2')
        _finish(s,'ceramic',[point(*p,TOP+.406) for p in (a,b,d,c)],
                [(i*2.5/8,0),(k*2.5/8,0),(k*2.5/8,1),(i*2.5/8,1)])
        if j%3==0:
            y,z = (j,j+3) if side>0 else (j+3,j)
            A,B,C,D = at(y,1.222),at(z,1.222),at(z,.804),at(y,.804)
            _face(s,A,B,(TOP-.022,)*2,(TOP+.406,)*2,wall=True)
            _face(s,C,D,(TOP-.022,)*2,(TOP+.406,)*2,wall=True)
            s.floor(*(point(*q,TOP+.406) for q in (A,B,C,D)))
    for i in (0,n):
        a,b = at(i,.804),at(i,1.222)
        if (i==0)!=(side>0):
            a,b = b,a
        _tiled_face(s,a,b,TOP-.016,TOP+.406,tone='e7e2d8')
        _face(s,a,b,(TOP-.016,)*2,(TOP+.406,)*2,wall=True)


def _upper_garden(s):
    rng = Random(381382)
    for x in BENCHES:
        _bench(s,x,1)
        _bench(s,x,-1)
    # South-side seat recesses. The short quarter turn at the first drain
    # continues west up to the glazing line seen behind the lid in photo B1.
    a,b,r = 4.40,24.78,.82
    def lip(x):
        if x<a+r:
            return -5.03-r+max(0.,r*r-(x-a-r)**2)**.5
        du = min(abs(x-c) for c in BENCHES)
        return -5.03-max(0.,1.34**2-du**2)**.5*.46
    nodes = [a+r-r*cos(j*pi/16) for j in range(9)]
    nodes += sorted(x+j*.25 for x in BENCHES for j in range(-6,7) if a+r<x+j*.25<b-.18)+[b]
    # Form the bed and its return as parallel inner and outer polylines,
    # joining each turn at the same vertex so no triangular gap survives.
    edge = [(a,-7.18)]+[(x,lip(x)) for x in nodes]+[(b,-7.18)]
    def offset(i):
        x,v = edge[i]
        if i==0 or i==len(edge)-1:
            return x+(.138 if i==0 else -.138),v
        def inward(j,k):
            du,dv = edge[k][0]-edge[j][0],edge[k][1]-edge[j][1]
            t = hypot(du,dv)
            return dv/t,-du/t
        (p,q),(r,t) = inward(i-1,i),inward(i,i+1)
        step = .138/(1+p*r+q*t)
        return x+step*(p+r),v+step*(q+t)
    inside = [offset(i) for i in range(len(edge))]
    length = 0
    for i,(p,q) in enumerate(zip(edge,edge[1:])):
        r0,r1 = inside[i:i+2]
        span = hypot(p[0]-q[0],p[1]-q[1])/.044
        _tiled_face(s,q,p,TOP-.025,TOP+.258,length+span,'ebe9df')
        _face(s,q,p,(TOP-.025,)*2,(TOP+.258,)*2,wall=True)
        _face(s,r0,r1,(TOP+.231,)*2,(TOP+.258,)*2,'958f7c')
        cap = [point(*v,TOP+.258) for v in (p,r0,r1,q)]
        _finish(s,'ceramic',cap,[(length/8,0),(length/8,3/8),((length+span)/8,3/8),((length+span)/8,0)])
        length += span
        if i in (0,len(edge)-2):
            continue
        patch = (point(r0[0],-7.18,TOP+.231),point(r1[0],-7.18,TOP+.231),
                 point(*r1,TOP+.231),point(*r0,TOP+.231))
        _green(s,patch,'eee1d2')
        s.floor(*patch)
    _face(s,(a,-7.18),(b,-7.18),(TOP-.03,)*2,(TOP+.258,)*2,'b7b19e',True)

    # One continuous rounded rose bed with the western corners of photo 389.
    def ring(r):
        corners = ((BED_END-.907,-1.524),(BED_END-.907,1.524),(5.34,1.524),(5.34,-1.524))
        return [(x+r*cos((q-1+i/8)*pi/2),v+r*sin((q-1+i/8)*pi/2))
                for q,(x,v) in enumerate(corners) for i in range(9)]
    outside,inside = ring(.907),ring(.715)
    center = point((BED_END+4.433)*.5,0.,TOP+.24)
    for j,b in enumerate(outside):
        a,d,c = outside[j-1],inside[j-1],inside[j]
        _face(s,a,b,(TOP-.012,)*2,(TOP+.33,)*2,'a46552',True)
        _face(s,c,d,(TOP+.24,)*2,(TOP+.33,)*2,'976152')
        s.quad(*(point(*p,TOP+.33) for p in (a,b,c,d)),'c68470')
        s.floor(*(point(*p,TOP+.33) for p in (a,b,c,d)))
        _green(s,(center,point(*d,TOP+.24),point(*c,TOP+.24)))
        s.floor(center,point(*d,TOP+.24),point(*c,TOP+.24))
        # Two shallow joints around the upright red ceramic facing.
        e,f = b[0]-a[0],b[1]-a[1]
        length = hypot(e,f)
        p,q = [(x+.003*f/length,v-.003*e/length) for x,v in (a,b)]
        for h in (.103,.215):
            _face(s,p,q,(TOP+h,)*2,(TOP+h+.009,)*2,'804e41')
        for i in range(1,max(1,round(length/.19))):
            def along(t):
                return p[0]+t*e,p[1]+t*f
            t = i/round(length/.19)
            _face(s,along(t),along(t+.009/length),(TOP+.004,)*2,(TOP+.328,)*2,'814f42')
    # Groundcover interspersed with exposed brown soil near the root flares.
    for j in range(520):
        if j<330:
            x,v = rng.uniform(5.21,BED_END-.82),rng.uniform(-2.07,2.07)
            h = TOP+.24
        else:
            x = rng.uniform(5.24,24.58)
            v = rng.uniform(-7.02,lip(x)-.28)
            h = TOP+.231
        a = rng.random()*2*pi
        # A curving pair of low blades grows from each rooted clump.
        for k in range(2):
            a += 2.1
            dx,dv = .083*cos(a),.083*sin(a)
            y = h+rng.uniform(.045,.095)
            s.quad(point(x,v,h-.008),point(x+.63*dx-.31*dv,v+.63*dv+.31*dx,y-.024),
                   point(x+dx,v+dv,y),point(x+.54*dx+.34*dv,v+.54*dv-.34*dx,y-.018),
                   rng.choice(('647341','66753d','718146','4b602d','47562b','5e6a31')))
    _garden_tree(s)
    # Multi-stemmed sword leaves at the two corners and in the centre.
    for x,v,reach,height in ((16.62,.11,.93,3.60),(17.11,.77,.75,2.77),(23.26,1.54,.55,1.41)):
        root = x,v,TOP+.225
        for j in range(5):
            a = j*2.3999
            tip = (x+reach*.87*cos(a),v+reach*.87*sin(a),TOP+.24+height*(.48+.12*j))
            _sword_head(s,rng,root,tip,reach,17)


def _garden_tree(s):
    """Pale root flare and a sparse high crown over the east half of the bed."""
    x,v,h = 20.68,-.24,TOP+.24
    axis = [(x,v,h-.04),(x+.04,v,h+.98),(x+.25,v+.08,h+5.75),
            (x+.67,v+.21,h+10.24),(x+.78,v+.46,h+14.41),(x+.47,v+.54,h+17.20)]
    for j,(a,b) in enumerate(zip(axis,axis[1:])):
        _limb(s,a,b,.232-.028*j,.204-.028*j,'dad3c1' if not j else '69513e')
    sprays = []
    rng = Random(381)
    for j in range(14):
        a = j*2.39996
        r = 3.77-.157*j
        root = axis[2 if j<3 else 3 if j<10 else 4]
        mid = x+.49+r*.53*cos(a),v+.27+r*.53*sin(a),root[2]+2.7
        end = x+.60+r*cos(a),v+.16+r*sin(a),h+11.48+j*.48
        _limb(s,root,mid,.087,.049,'604b39')
        _limb(s,mid,end,.049,.019,'584b3e')
        sprays.append((*point(*end),rng.uniform(1.50,2.13),rng.uniform(.31,.52),rng.uniform(.93,1.54)))
    s.crown('hs1113.west.court.east','华山 12、13 栋 · 花池东树',point(x,v,h),.003,sprays)


def _red_court(s):
    """Anchor the paving at the stair and continue it to the tower door."""
    rng = Random(389)
    # West and east share the same survey axes and charts. All four sides
    # extend to the plinth. The original 66 cm support remains untouched.
    def paving(a,b,c,d,y,turn=False):
        pts = [(a,c),(b,c),(b,d),(a,d)]
        ca,sa = (2**-.5,2**-.5) if turn else (1.,0.)
        uv = [((ca*u-sa*v)/2.51,(ca*v+sa*u)/2.51) for u,v in pts]
        _finish(s,'pavers',[point(*p,y) for p in pts],uv)
    paving(HEAD,25.01,-7.478,7.478,TOP+.013)
    paving(25.01,TOWER_WALL,-7.478,7.478,TOP+.013,True)
    # Warm ochre courses with fine inset joints. The side strips carry on
    # through the exposed pair of iron covers into the east forecourt.
    band = ('93714a','9b8058','94754f','aa895c','886e4d','997e54')
    for v in (-4.24,.18,4.30):
        end = 4.29 if abs(v)<1 else 35.75
        for j in range(round((end-HEAD)/.20)):
            x = HEAD+.20*j
            _rect(s,x,min(end,x+.191),v-.078,v+.078,TOP+.018,TOP+.018,rng.choice(band))
    for x in (HEAD+.105,4.22,25.01,31.79):
        for j in range(74):
            z = -7.4+j*.20
            _rect(s,x-.076,x+.076,z,z+.19,TOP+.022,TOP+.022,rng.choice(band))
    for u,v in COURT_LIDS:
        _cover(s,u,v,TOP+.011,.305)
    for u,v in ((4.606,-4.443),(5.456,4.067),(23.56,4.24)):
        _grate(s,u,v,TOP+.011)
    _upper_garden(s)


def _island(s):
    """Rounded planting island. A low walkable lip connects to both aisles."""
    left,right = GARDEN_WEST,GARDEN_EAST
    lo,hi = GARDEN_SOUTH,GARDEN_NORTH
    rad = .86
    # The middle of the planter is also a former save location. Build the
    # actual earth support continuously under its low ceramic edging.
    def section(u):
        dx = max(0.,left+rad-u,u-right+rad)
        inset = rad-max(0.,rad*rad-dx*dx)**.5
        return lo+inset,hi-inset
    def earth(x,v):
        return _garden_height(x,v)
    def edge(s,p,q,inward):
        u,v = p
        x,w = q
        y,z = earth(u,v),earth(x,w)
        for j,col in enumerate(('955c50','b57767','d08d81')):
            h0,h1 = y-.246+j*.109,z-.246+j*.109
            _face(s,p,q,(h0,h1),(h0+.099,h1+.099),col)
            _face(s,p,q,(h0+.099,h1+.099),(h0+.109,h1+.109),'724d47')
        a,b = inward
        s.quad(point(*p,y+.081),point(*q,z+.081),point(*b,earth(*b)+.081),
               point(*a,earth(*a)+.081),'d79788')
        _face(s,b,a,(earth(*b),earth(*a)),(earth(*b)+.081,earth(*a)+.081),'a56656')
        for i in (1,2):
            r = i/3
            c = tuple((1-r)*l+r*m for l,m in zip(p,a))
            d = tuple((1-r)*l+r*m for l,m in zip(q,b))
            e = tuple(l+(m-l)*.05 for l,m in zip(c,a))
            f = tuple(l+(m-l)*.05 for l,m in zip(d,b))
            s.quad(point(*c,earth(*c)+.084),point(*d,earth(*d)+.084),
                   point(*f,earth(*f)+.084),point(*e,earth(*e)+.084),'996358')
    def outline(x,k,r):
        v = lo+rad if k<0 else hi-rad
        dx = min(max(x,left+rad),right-rad)
        du = (x-dx)/rad
        return dx+du*(rad-r), v+k*(rad-r)*max(0,1-du*du)**.5
    corners = [rad*(1-cos(i*pi/12)) for i in range(7)]
    cuts = sorted(set([left+d for d in corners]+[right-d for d in corners]+
                      [-16.24,-15.,-14.10,NECK,-11.68,SOUTH_HEAD]))
    for a,b in zip(cuts,cuts[1:]):
        c,d = section(a)
        e,f = section(b)
        for sign in (-1,1):
            front = [outline(u,sign,0.) for u in (a,b)]
            cap = [outline(u,sign,.185) for u in (a,b)]
            if sign==1:
                front.reverse()
                cap.reverse()
            edge(s,*front,cap)
        def patch(t,g):
            v,w = section(t)
            return (v,v+.455,0.,w-.455,w)[g]
        for j in range(4):
            coords = [(t,patch(t,g)) for t,g in ((a,j),(b,j),(b,j+1),(a,j+1))]
            _green(s,tuple(point(x,v,earth(x,v)) for x,v in coords),'f4ecdc')
            def sole(x,v):
                l,r = section(x)
                height = .24*min(1.,(x-left)/.455,(right-x)/.455,(v-l)/.455,(r-v)/.455)
                return point(x,v,earth(x,v)-.24+height)
            s.floor(*(sole(x,v) for x,v in coords))
        for sign,l,r in ((-1,c,e),(1,d,f)):
            v = lo if sign<0 else hi
            def corner(x,w):
                return point(x,w,earth(x,w)-.24)
            if min(abs(l-v),abs(r-v))>.001:
                pts = [corner(a,v),corner(b,v),corner(b,r),corner(a,l)]
                if sign>0:
                    pts.reverse()
                s.quad(*pts,'d6cbbd')
                s.floor(*pts)
            elif max(abs(l-v),abs(r-v))>.001:
                x,w = (a,l) if abs(l-v)>.001 else (b,r)
                pts = [corner(a,v),corner(b,v),corner(x,w)]
                if sign>0:
                    pts.reverse()
                s.tri(*pts,'d6cbbd')
                s.floor(*pts)
    for x,y in ((left,left+.185),(right,right-.185)):
        l,r = (hi-rad,lo+rad) if x==left else (lo+rad,hi-rad)
        for a,b in ((l,0.),(0.,r)):
            edge(s,(x,a),(x,b),((y,a),(y,b)))

def _south_return(s):
    """Low ceramic edging behind the south walk in the lakeside view."""
    # The edging is behind the existing kerb. Each seam follows a U
    # station of the turf. No edge projects into either approach.
    cols = (-11.98,-11.35,-10.89)
    front,back = -5.382,-6.401
    def level(u,v):
        return _south_grade(u,SOUTH_EDGE)+.146+.10*(v-front)
    def top(u,v):
        return point(u,v,level(u,v))
    def facing(a,b):
        lo = LOW-.60
        h,j = level(*a),level(*b)
        span = hypot(a[0]-b[0],a[1]-b[1])/.362
        _finish(s,'ceramic',(point(*a,lo),point(*b,lo),top(*b),top(*a)),
                [(0,(lo-h)/.362),(span,(lo-j)/.362),(span,0),(0,0)],'f4e9dc')
    for u,x in zip(cols,cols[1:]):
        p = [(u,back),(x,back),(x,front),(u,front)]
        cap = [top(*a) for a in p]
        _finish(s,'ceramic',cap,[((a-cols[0])/.362,(b-back)/.362) for a,b in p],'fff6e7')
        s.floor(*cap)
        facing(p[0],p[1])
        facing(p[2],p[3])
    facing((cols[0],front),(cols[0],back))
    facing((cols[-1],back),(cols[-1],front))


def _banks(s):
    """Tie the two side walks into the original gallery and diagonal street."""
    # Terrain under the new lower paths must stay below the finished tiles.
    # The palm at (-1098.78,-377.82) stands on the lowered turf below.
    # The existing roadbed offsets are subcell samples. Lower just the grid
    # vertices which would otherwise poke through the finished shoulder.
    bed = {(-1112,-390):-1.96, (-1112,-388):-1.89,
           (-1108,-386):-2.01, (-1106,-386):-2.03,
           (-1110,-384):-2.19, (-1108,-384):-2.26, (-1106,-384):-2.32,
           (-1104,-384):-2.42, (-1102,-384):-2.13, (-1108,-382):-2.36,
           (-1106,-382):-2.50, (-1104,-382):-2.64, (-1102,-382):-2.19,
           (-1100,-380):-2.10}
    for x in range(-1110,-1095,2):
        u = (x-X0)/C
        for z in (-390,-388,-386,-384):
            bed.setdefault((x,z),_grade(u)-.18)
    for x in range(-1104,-1095,2):
        u = (x-X0)/C
        bed.setdefault((x,-382),min(_grade(u)-.26,_south_grade(u,-3.02)-.11))
        bed.setdefault((x,-380),min(_grade(u)-.35,_south_grade(u,-4.64)-.12))
    for x in range(-1106,-1093,2):
        bed[(x,-392)] = .58
    for x in range(-1098,-1091,2):
        for z in (-390,-388,-386,-384,-382,-380,-378):
            bed[(x,z)] = min(-2.16,bed.get((x,z),-2.16))
    for x in (-1090,-1088):
        bed[(x,-378)] = -2.51
    # The southern cut exposes two additional rows of the old west bank.
    # Keep the subgrade under the same 6-course turf, including the root
    # of the transplanted palm and the corner of the gallery return.
    bed.update({(-1100,-380):-2.21, (-1098,-378):-2.28, (-1096,-376):-2.35,
                (-1094,-376):-2.17, (-1094,-374):-2.40, (-1092,-376):-1.97,
                (-1092,-374):-2.21, (-1092,-372):-2.45, (-1090,-372):-2.36,
                (-1090,-370):-2.58})
    for (x,z),y in bed.items():
        s.grade(x,z,y)
    # Recessed return, topped by the continuous No. 13 gallery. The paving
    # to its south is now a usable aisle, not part of the vertical bank.
    cuts = [MOUTH,-25.40,-24.48,-21.1,-17.82,-17.,-14.1,NECK,-9.79,-8*K]
    for a,b in zip(cuts,cuts[1:]):
        def rear(u):
            return min(.60,-.73+(u-MOUTH)*.56)
        y,z = _grade(a),_grade(b)
        m,n = rear(a),rear(b)
        _face(s,(a,NORTH_EDGE),(b,NORTH_EDGE),(y-.72,z-.72),(m,n),'9eaead',True)
        s.quad(point(a,NORTH_EDGE,m),point(b,NORTH_EDGE,n),point(b,BANK,n),
               point(a,BANK,m),'d7d4c6')
        _rect(s,a,b,BANK,7.48,m,n,'74834b')
        _rect(s,a,b,NORTH_EDGE,7.48,m,n,contact=s.floor)
        _face(s,(a,NORTH_EDGE-.008),(b,NORTH_EDGE-.008),(y,z),(y+.16,z+.16),'beb4a3')
        _face(s,(a,NORTH_EDGE-.008),(b,NORTH_EDGE-.008),(m-.12,n-.12),(m,n),'cfcfbe')
        # Blue-grey laid tile on the long, recessed No. 13 foundation.
        count = max(1,round((b-a)/.44))
        for i in range(1,count):
            f = i/count
            l = a+(b-a)*f
            p,q = y+(z-y)*f,m+(n-m)*f
            _face(s,(l,NORTH_EDGE-.004),(l+.01,NORTH_EDGE-.004),(p+.16,)*2,
                  (q-.12,)*2,'859590')
        # Narrow horizontal courses reduce the exposed height of the plinth.
        for j in range(1,13):
            f = j/13.
            l,r = y+(m-y)*f,z+(n-z)*f
            _face(s,(a,NORTH_EDGE-.006),(b,NORTH_EDGE-.006),(l,r),(l+.014,r+.014),'788477')
    _rect(s,-17.38,-7.48,7.48,9.43,.60,.60,'74834b')
    _rect(s,-17.38,-7.48,7.48,9.43,.60,.60,contact=s.floor)
    _face(s,(MOUTH,7.48),(MOUTH,NORTH_EDGE),(-2.55,)*2,(-.73,)*2,'8a897c',True)
    _face(s,(-8*K,8*K),(-8*K,NORTH_EDGE),(LOW-.49,)*2,(TOP+.20,)*2,'9daba2',True)
    for side in (-1,1):
        a,b = ((-4.96 if side<0 else -8*K),side*(8*K+.002)),(0.,side*(8*K+.002))
        l,r = (a,b) if side>0 else (b,a)
        _face(s,l,r,(LOW-.63,)*2,(TOP+.20,)*2,'97a69e',True)
        _face(s,l,r,(TOP+.20,)*2,(TOP+.275,)*2,'dbdad2')
        for h in (TOP-.90,TOP-.75):
            _rim(s,l,r,(h,)*2,(h+.069,)*2,-.077,'cacbc4','ddded7',False)

    # Low grassy return from the outside of the small south walk down to
    # the lake. Use the same surface for roots, the bank and the tile skirt.
    def edge(x):
        if x>SOUTH_HEAD and x<-9.99:
            return -6.21+max(0.,.85**2-(x-SOUTH_HEAD)**2)**.5
        return -7.48 if x>=-9.99 else SOUTH_EDGE
    xs = [_south_mouth(SOUTH_EDGE)+.18,-16.95,-16.24,-15.22,-14.1,
          -13.19,-12.68,-11.98,-11.35,-10.89,SOUTH_HEAD]
    xs.extend([SOUTH_HEAD+.85*sin(i*pi/16) for i in range(1,8)])
    xs.extend([-9.99,-9.25,-8.29,-7.5,-6.35,TOE-.18])
    def bank(x,v):
        return point(x,v,_south_ground(x,v))
    litter = Random(120389)
    for a,b in zip(xs,xs[1:]):
        r1,_ = _road_edge(a)
        r2,_ = _road_edge(b)
        c,d = edge(a),(-6.21 if b==-9.99 else edge(b))
        for k in range(6):
            j,l = k/6,(k+1)/6
            v0,v1 = c-j*(r1+c),c-l*(r1+c)
            w0,w1 = d-j*(r2+d),d-l*(r2+d)
            verts = bank(a,v0),bank(a,v1),bank(b,w1),bank(b,w0)
            # Low turf on the open bank gives way to leaf mould under the
            # palms. Keep the same triangles as the roots and walking surface.
            # The triangular apron under the shore kerb is brick, not
            # planted, up to the tree bed. Preserve every supporting facet.
            if b<=-15.22:
                U,V = uv(np.asarray(verts))
                _finish(s,'pavers',verts,list(zip((U-V)/3.55,(V+U)/3.55)),'eaddcf')
                count = 0
            else:
                shade = 'ffffed' if b<=-12.68 else 'e2d7c6' if a<-9.25 else 'f5ecdd'
                _green(s,verts,shade)
                count = round(5.3*(b-a)*max(.0,v0-v1))
            # Short clumps and leaves under the palms. Their feet use the
            # actual triangular grass facets, including the curved return.
            for i in range(count):
                A,B,D = verts[0],verts[2],verts[1 if i%2 else 3]
                t = litter.uniform(.16,.80)
                r = litter.uniform(.08,.96-t)
                x,y,z = [l*(1-t-r)+m*t+n*r for l,m,n in zip(A,B,D)]
                theta = litter.random()*2*pi
                dx,dz = .038*cos(theta),.038*sin(theta)
                s.tri((x-dz,y-.009,z+dx),(x+dz,y-.009,z-dx),
                      (x+dx*1.51,y+litter.uniform(.035,.09),z+dz*1.51),
                      litter.choice(('6f7047','797144','695236','655838','546132','657743')))

            # A walker can step onto the lower verge from the street. Match
            # the visible triangles and omit only zero-width corner slivers.
            for tri in (verts[:3], (verts[0],verts[2],verts[3])):
                ab,bc = np.diff(np.rint(np.array(tri)*100),axis=0)
                if np.cross(ab,bc)[1]>0:
                    s.floor(*tri)
        # Preserve the original diagonal shore road above lowered grid
        # corners. The approach follows the existing 17 cm granite kerb,
        # then the asphalt, which is 9.6 cm below its upper face.
        def roadseat(x,d):
            v,level = _road_edge(x)
            return point(x,-v-d,level-.012 if d==0. else level-.096-.014*d)
        for near,far in ((0.,.251),(.251,2.15)):
            s.floor(roadseat(a,near),roadseat(a,far),roadseat(b,far),roadseat(b,near))
        y,z = _south_grade(a,c),_south_grade(b,d)
        _face(s,(a,c),(b,d),(-2.89,)*2,(y,z),'938977',True)
        _rim(s,(a,c),(b,d),(y-.03,z-.03),(y+.114,z+.114),.101,'b3ae9f','dedbc9',False)
    _face(s,(-9.99,-6.21),(-9.99,-7.48),(-2.88,)*2,(LOW,)*2,'9c907c',True)
    _rim(s,(-9.99,-6.21),(-9.99,-7.48),(LOW-.035,)*2,(LOW+.114,)*2,
         .101,'b6ada1','dedbc9',False)


def _lower(s,rng):
    # Projected courtyard edges in photo 389. The 12 side has the square
    # double-cover recess, while the 13 side returns into the gallery wall.
    sq = lambda x,v:(x,v,LOW)
    _mosaic(s,GARDEN_EAST,TOE,SOUTH_EDGE,NORTH_EDGE,sq)
    _mosaic(s,-9.99,TOE-.18,-7.48,SOUTH_EDGE,sq)
    _mosaic(s,SOUTH_HEAD,GARDEN_EAST,SOUTH_EDGE,GARDEN_SOUTH,sq)
    # Crescent between the square tiling and the white quarter-round.
    ctr = point(-9.99,SOUTH_EDGE,LOW)
    for k in range(8):
        p,q = (point(SOUTH_HEAD+.85*sin(i*pi/16),-6.21+.85*cos(i*pi/16),LOW)
               for i in (k,k+1))
        s.tri(ctr,p,q,'dbd6ca')
        s.floor(ctr,p,q)
    for u,v in ((-6.895,-5.478),(-7.842,-5.092),(-9.784,3.479),(-8.209,4.546)):
        _cover(s,u,v,LOW,.302)
    _grate(s,-9.369,-5.264,LOW)
    _island(s)
    _banks(s)
    _south_return(s)
    _red_court(s)
    _forecourt_grove(s,rng)


POTS = (-24.27,-22.83,-21.22,-19.71)


def _north_border(s):
    """Low wall planting and dark railing at the No. 13 ramp mouth."""
    # The four tall tubs start inside the low continuous planted return.
    rng = Random(12721284)
    a,b = -26.72,-24.92
    y,z = _grade(a),_grade(b)
    _rim(s,(a,4.84),(b,4.84),(y-.054,z-.054),(y+.137,z+.137),.088,'c7b59f','dfdacd')
    for u,v,h in ((a,5.32,y),(b,4.84,z)):
        r = 4.84 if u==a else 5.32
        _rim(s,(u,v),(u,r),(h-.054,)*2,(h+.137,)*2,.088,'baa795','dfd6c6')
    _rect(s,a+.087,b-.087,4.925,5.32,y+.086,z+.086,'5b5c35')
    for j in range(11):
        x=a+.046+.16*j
        _face(s,(x,4.838),(x+.009,4.838),(y+.008,)*2,(y+.132,)*2,'908779')
    for j in range(108):
        u,v = rng.uniform(a+.125,b-.125),rng.uniform(4.958,5.26)
        q = _grade(u)+.08
        t = rng.uniform(0.,pi*2)
        l = rng.uniform(.047,.134)
        h = q+rng.uniform(.09,.23)
        dx,dz = l*cos(t),l*sin(t)
        s.quad(point(u,v,q),point(u+.31*dx+.30*dz,v+.31*dz-.30*dx,h-.044),
               point(u+dx,v+dz,h),point(u+.31*dx-.30*dz,v+.31*dz+.30*dx,h-.044),
               rng.choice(('404824','455324','708536','908456','626c35')))
    # The strip sits on top of the retained wall, behind the clear aisle.
    for i in range(3):
        a,b = (-26.8345,-25.40,-24.48,-22.53)[i:i+2]
        f = lambda x:min(.60,-.73+(x-MOUTH)*.56)
        l,r = f(a),f(b)
        for h in (.105,.81,.925):
            _limb(s,(a,5.43,l+h),(b,5.43,r+h),.023,.023,'4c4541')
        n = max(3,round((b-a)/.14))
        for j in range(n):
            k = j/n
            x,h = a+(b-a)*k,l+(r-l)*k
            radius = .034 if not j else .011
            _stem(s,x,5.43,h if not j else h+.105,h+.925,radius,radius,'514943',4)
    _stem(s,b,5.43,r,r+.925,.034,.034,'514943',4)
    _face(s,(MOUTH,5.43),(b,5.43),(-.73,.60),(.195,1.525),wall=True)


def _shore(s,rng):
    # The north lane descends 19.5 cm from the apron to the lakeside kerb.
    cuts = [MOUTH,-25.4,-21.1,GARDEN_WEST,-17.,-14.10,NECK,GARDEN_EAST]
    for a,b in zip(cuts,cuts[1:]):
        _mosaic(s,a,b,GARDEN_NORTH,NORTH_EDGE,lambda x,v:(x,v,_grade(x)),kerb=a < -25.)
    # Secondary course. The opening in the shore kerb is diagonal and the
    # two ends are therefore at slightly different elevations.
    def south(x,v):
        a = _south_mouth(v)
        t = (x+18.40)/(18.40+SOUTH_HEAD)
        u = a+(SOUTH_HEAD-a)*t
        return u,v,_south_grade(u,v)
    for j in range(6):
        lo = SOUTH_EDGE+(GARDEN_SOUTH-SOUTH_EDGE)*j/6
        hi = SOUTH_EDGE+(GARDEN_SOUTH-SOUTH_EDGE)*(j+1)/6
        _mosaic(s,-18.40,SOUTH_HEAD,lo,hi,south,warped=True)
        # Preserve the finished road shoulder above the regraded subsoil
        # across the entry. Do not add a second visible road or kerb here.
        def road(v,dx):
            u = _south_mouth(v)
            return point(u+dx,v,_south_grade(u,v)+dx*.012)
        s.floor(road(lo,-4.20),road(lo,0.),road(hi,0.),road(hi,-4.20))

    # The short space behind the island fans out to meet the road. It is
    # not a continuation of the old white strip down the centre of the bed.
    def toe(x,v):
        if v<=-.9375:
            a = _south_mouth(v)
            y = _road_edge(a)[1]-.052
        else:
            a = -21.5366-(v+.9375)/.895
            y = -2.206-.0644*(a+21.54)
        t = (x+22.55)/(22.55+GARDEN_WEST)
        return a+(GARDEN_WEST-a)*t,v,y+(_garden_height(GARDEN_WEST,v)-.24-y)*t
    for l,r in ((GARDEN_SOUTH,-.9375),(-.9375,0.),(0.,GARDEN_NORTH)):
        _mosaic(s,-22.55,GARDEN_WEST,l,r,toe,warped=True)
    # Continue the bearing surface under the granite road edge between the
    # two tile mouths. The original street mesh, grates and markings remain.
    def shoulder(v):
        p,w,h = toe(-22.55,v)
        return point(p-4.2,v,h-.0504),point(p,v,h)
    for a,b in ((GARDEN_SOUTH,-.9375),(-.9375,0.),(0.,1.20),(1.20,GARDEN_NORTH)):
        l,r = shoulder(a)
        m,n = shoulder(b)
        s.floor(l,r,n,m)
    # The 2 m grid under the diagonal entry also carries part of the road.
    # Lowering it to clear the brick toe otherwise drops the walking surface
    # by up to 43 cm just outside the granite shoulder. These world sections
    # follow the hslane carriageway across the depressed cells, feathering
    # into the unchanged roadbed on all four sides. No new visible pavement.
    xs = (-1111.,-1109.5,-1107.,-1105.)
    sections = ((-383.,  (-2.18,-2.29,-2.25,-2.27)),
                (-382.,  (-2.20,-2.19,-2.29,-2.31)),
                (-380.5, (-2.28,-2.26,-2.32,-2.37)),
                (-379.,  (-2.40,-2.43,-2.51,-2.53)))
    rows = [[(x,y,z) for x,y in zip(xs,heights)] for z,heights in sections]
    for north,south in zip(rows,rows[1:]):
        for j in range(len(xs)-1):
            s.floor(south[j],south[j+1],north[j+1],north[j])

    # Diagonal north kerb seen from the lake. Trim the former bank precisely
    # to the road and make up the small triangle beyond the old landing.
    cross = (-MOUTH-22.261)/1.1706
    def nose(v):
        return min(MOUTH,-22.261-1.1706*v)
    def level(v):
        return -1.935+.092*(v-cross)/(NORTH_EDGE-cross)
    start = point(MOUTH,cross,_grade(MOUTH))
    end = point(MOUTH,NORTH_EDGE,_grade(MOUTH))
    corner = point(nose(NORTH_EDGE),NORTH_EDGE,level(NORTH_EDGE))
    s.tri(start,end,corner,'d7d0c4')
    s.floor(start,end,corner)
    _face(s,(nose(NORTH_EDGE),NORTH_EDGE),(MOUTH,NORTH_EDGE),
          (-2.64,)*2,(-1.754,-.73),'919b8e',True)
    for a,b in ((.12,1.2),(1.2,GARDEN_NORTH),(GARDEN_NORTH,cross),(cross,NORTH_EDGE)):
        def west(v):
            return point(-29.36,v,-2.000+.023*v)
        def lip(v):
            return point(nose(v),v,level(v) if v>cross else -1.935)
        s.floor(west(a),lip(a),lip(b),west(b))
    # Four mosaic tubs against the No. 13 wall, on the left when looking uphill.
    # Leave 2.27 m clear to the pink planter and keep the H67 access line.
    _north_border(s)
    for x in POTS:
        soil = _rounded(s,rng,x-.62,x+.62,4.57,5.26,.205,_grade(x)+.082,False)
        # The 69 cm tub is just wider than a walking capsule. Give the soil
        # and shrub a solid core so a restored actor cannot stand inside it.
        _face(s,(x-.474,4.915),(x+.474,4.915),(soil-.65,)*2,(soil+.27,)*2,wall=True)
        _rect(s,x-.456,x+.456,4.732,5.098,soil,soil,contact=s.wall)
    for x,v in ((-16.62,4.223),):
        _cover(s,x,v,_grade(x),.30,_grade)

def _fan_palm(s,rng,u,v,tip,du,dv,scale):
    """A ringed trunk, arched petioles and pleated leaves with divided, hanging tips."""
    g = _south_ground(u,v)
    neck = (u+du,v+dv,tip)
    # The lower metre is lime-washed. Bleed the butt into the sloping soil.
    _stem(s,u,v,g-.24,g+1.02,.182,.148,'dfded0',7)
    count = 9
    y = g+1.02
    for i in range(count):
        t,q = i/count,(i+1)/count
        _limb(s,(u+t*du,v+t*dv,y+t*(tip-y)),(u+q*du,v+q*dv,y+q*(tip-y)),
              .15-.027*t,.15-.027*q,rng.choice(('6b5944','544735','665038','7c674e')))
    phase = u*1.17+v*2.02
    # Lowest skirt, open middle fans and the younger upright leaves. The
    # center fold runs up the petiole. Neighboring creases share a tip
    # until about 70% of the radius and then break into separate strips.
    for j in range(22):
        a = phase+j*2.399963+rng.uniform(-.09,.09)
        dx,dz = cos(a),sin(a)
        layer = 0 if j < 7 else (1 if j < 16 else 2)
        elev = (-.69,.13,.96)[layer]+rng.uniform(-.21,.18)
        pitch = (-.10,.46,.96)[layer]+rng.uniform(-.13,.18)
        reach = scale*rng.uniform(1.005,1.36)*(1.-.065*layer)
        w = scale*rng.uniform(1.34,1.66)
        angle = rng.uniform(1.00,1.21)
        # The lowest fan leans inland. Older leaves fold over at the
        # crown margin, while the gallery-side fringe stops short of the rail.
        if tip < 8. and layer < 2:
            pitch -= .135 if layer == 0 else .08
            elev -= .086 if layer == 0 else .022
            w *= 1.16 if layer == 0 else 1.11
            angle *= 1.07
        low = rng.choice(('48634b','465f43','627c52','596a4a','526d53'))
        light = rng.choice(('abbf94','9ba980','d4dcbc','b4c896','a0b68d'))
        mid = rng.choice(('819966','71875b','759066','728553','93a57c'))
        def f(length,side,height):
            return point(neck[0]+dx*length-dz*side,neck[1]+dz*length+dx*side,tip+height)
        h = reach*sin(pitch)+.14*(layer-1)
        x = reach*cos(pitch)
        s.quad(f(0,-.026,-.06),f(x,-.031,h),f(x,.031,h),f(0,.026,-.06),'82905e')
        def ray(ang,t,fold,sag):
            r = w*t
            return f(x+r*cos(ang)*cos(elev)-fold*sin(elev), r*sin(ang),
                     h+r*cos(ang)*sin(elev)+fold*cos(elev)-sag-.13*abs(ang))
        hub = f(x,0,h)
        last = ray(-angle,.64,.03,.015)
        for i in range(9):
            theta = -angle+2*angle*(i+1)/9
            end = ray(theta,.71-.077*abs(theta),.051 if i%2 else -.062,.025)
            p = ray(theta-angle/9,rng.uniform(.92,1.14),.04,
                    (.71,.42,.19)[layer]*rng.uniform(.55,1.4))
            s.tri(hub,last,end,mid if i%2 else low)
            s.tri(last,p,end,light if i%2 else mid)
            if layer != 2 and not i%2:
                # The narrow terminal segment continues to droop
                # after the fan has opened. Its root stays on the pleat.
                tail = ray(theta-.004,1.025,.015,(.83,.51)[layer]+rng.uniform(.13,.43))
                s.tri(end,p,tail,mid)
            last = end


def _sword_head(s,rng,root,head,r,n):
    """Pointed lance-shaped blades on a gray-brown fork, with a recurved outer skirt."""
    x,v,h = head
    _limb(s,root,head,.078,.045,'66513f')
    for i in range(n):
        a = 2.399963*i+rng.uniform(-.1,.1)
        t = i/(n-1)
        pitch = -.40+1.96*t
        length = r*rng.uniform(.89,1.18)
        dx,dv = length*cos(pitch)*cos(a),length*cos(pitch)*sin(a)
        lift = length*sin(pitch)
        k = .48+.18*(1-t)
        w = r*rng.uniform(.061,.089)
        sag = length*(1-t)**1.66
        if x<0 and h>3.1:
            w *= 1.17
            sag *= 1.06
        p = point(x,v,h-.03)
        q = point(x+dx,v+dv,h+lift-.39*sag)
        a0 = point(x+k*dx+w*sin(a),v+k*dv-w*cos(a),h+k*lift+.13*sag)
        a1 = point(x+k*dx-w*sin(a),v+k*dv+w*cos(a),h+k*lift+.13*sag)
        s.tri(p,a0,a1,rng.choice(('243d33','3d5037','344a36','435544','354538')))
        s.tri(a0,q,a1,rng.choice(('758360','546b50','6e8060','859061','556856','7a8b64','889965','a4aa71')))


def _grove_tree(s,key,root,arms):
    """Join the measured canopy outline to a trunk on the finished soil."""
    u,v = root
    g = _grade(u)+.39 if v>0 else _south_ground(u,v)
    # The tree inside the white mosaic planter has a narrower root flare.
    flare,trunk = (.151,.13) if v>0 else (.228,.184)
    _stem(s,u,v,g-.22,g+1.08,flare,trunk,'d4d4c7')
    _stem(s,u,v,g+1.08,max(row[0] for row in arms)+.04,trunk,.10,'503e33')
    sprays = []
    for y,head,r,h,d in arms:
        x,z,t = head
        mid = (u+.46*(x-u),v+.46*(z-v),.4*y+.6*t)
        if v>0 and z<-.90:
            # A gently arching branch over the walk, below the middle fork.
            mid = (u+.57*(x-u),v+.49*(z-v),t+1.32)
        _limb(s,(u,v,y),mid,.096,.071,'554334')
        _limb(s,mid,head,.071,.022,'6c5643')
        sprays.append((*point(*head),r,h,d))
    label = '华山 12、13 栋 · 临湖花树' if v<0 else '华山 12、13 栋 · 西阶乔木'
    s.crown('hs1113.west.'+key,label,point(u,v,g),.003,sprays)


def _pink_sprays(s,rng,arms):
    """Grow panicles on the sunlit upper skin, avoiding the buried parts of overlapping sprays."""
    seen = []
    for _,head,r,h,d in arms:
        x,z,t = head
        count = 17 if 10.36<t<12.76 else (3 if t>12.76 else (9 if t>7.2 else 7))
        seeds = []
        for i in range(120):
            a = rng.uniform(-.48,3.48)
            b = rng.uniform(-.31,1.32)
            rad = rng.uniform(1.012,1.142)
            X = x+r*rad*cos(a)*cos(b)
            Z = z+d*rad*sin(a)*cos(b)
            H = t+h*rad*sin(b)
            # Reject flowers facing into another leaf cluster. Modulate
            # exposure for the open north-east side of the lake planting.
            dist = min(((X-j)/p)**2+((Z-k)/q)**2+((H-l)/m)**2
                       for _,(j,k,l),p,m,q in arms)
            if dist<.86: continue
            light = (.68*cos(a)+.73*sin(a))*cos(b)+.16*sin(b)
            seeds.append((light+.62*rng.random(),X,Z,H,a))
        for _,X,Z,H,a in sorted(seeds,reverse=True):
            if not count: break
            if any((X-i)**2+(Z-j)**2+(H-k)**2<.102 for i,j,k in seen):
                continue
            count -= 1
            seen.append((X,Z,H))
            # The peduncle runs back inside the host spray.
            root = x+.66*(X-x),z+.66*(Z-z),t+.66*(H-t)
            hub = point(X,Z,H)
            s.tri(point(*root),hub,point(root[0]+.018,root[1]-.026,root[2]-.011),'74503f')
            for j in range(3):
                phi = j*2.39996+rng.random()
                length = rng.uniform(.065,.176) if j else 0.
                u,v,y = X+length*cos(phi),Z+length*sin(phi),H+length*rng.uniform(-.79,.75)
                radius = rng.uniform(.051,.101)
                def petal(theta):
                    return point(u+radius*cos(theta),v+radius*sin(theta),y+radius*(.74-.65*cos(theta-a)))
                if j:
                    s.tri(hub,point(u,v,y),point(u+.018,v-.015,y-.014),'bc527e')
                for l in range(3):
                    angle = phi+l*2*pi/3
                    s.tri(point(u,v,y),petal(angle),petal(angle+1.89),
                          rng.choice(('e2719f','f2a6c7','ec86ae','c35382','f7bad0','c34c7e','d3729b')))


def _forecourt_grove(s,rng):
    """West balcony, reverse gallery and landing photographs, in local metres."""
    # Preserve the previous planted-object IDs as the court is repaved.
    # The old north border is now an open walk. Its low foliage belongs
    # inside the upper tree well, not along the new passage.
    rng = Random(389388)
    def shrub(key,u,v,y,r,h,d,stem):
        if stem:
            _stem(s,u,v,y-.047,y+stem,.046,.031,'584b36',5)
        else:
            _stem(s,u,v,y-.024,y+.062,.019,.013,'5d5541',3)
        s.crown('hs1113.west.hedge.'+key,'华山 12、13 栋 · 西阶绿篱',point(u,v,y),.003,
                [(*point(u,v,y+stem+.51*h),r,h,d)])
    for k,u,v in [(2205,6.01,.87),(2005,5.97,-.86),(1800,7.95,.87),
                  (1653,7.85,-.88),(1508,-13.19,-6.49),(1339,10.17,-.83),
                  (1184,12.60,.87),(1012,-11.35,-8.40),(836,15.15,-.46)]:
        # At the south mouth a clipped globe softens the foot of the
        # whitewashed tree. Its smaller neighbour stands behind the palm.
        if k in (1508,1012):
            dimensions = (.696,.882,.742,.565) if k==1508 else (.532,.503,.487,.32)
            shrub(str(k)+'.472',u,v,_south_ground(u,v),*dimensions)
            continue
        # The first two sprays sit on the extended return. Keep their
        # entire leaf cards within the inside face of the rounded lip.
        soil,w = (TOP+.24,.83) if u<7.52 else (TOP+.24,1.05)
        shrub(str(k)+'.472',u,v,soil,w,.134,.794 if u<14. else .928,0)
    # On the sloping southern half use the existing U breaks of the
    # triangulated island, so planting heights coincide with its soil.
    for key,u,v,r in [('923.-267',-10.80,-1.90,.73),('931.-385',-11.68,-.82,.66),
                      ('1364.-280',-14.53,.36,.73),('1446.-353',-16.12,1.12,.81)]:
        shrub(key,u,v,_garden_height(u,v),r*1.10,1.03*r,1.08*r,.255)
    # The lake approach sees a low row just inside the rounded western
    # face. Set the centres on the same U breaks as the triangular soil.
    # Keep the four original clipped globes and their interior sprays.
    for key,u,v,h,d in [('1440.-449',-16.96,-2.01,.73,.575),
                        ('1068.-259',-16.96,-.96,.66,.58),
                        ('1012.277',-16.96,.07,.56,.58),
                        ('1071.334',-16.96,1.17,.55,.60)]:
        shrub(key,u,v,_garden_height(u,v),.56,h,d,.335)
    # Short swards at the foot of the clipped shrubs. A separate seed
    # keeps changes to the planter independent of palm and sword-leaf fans.
    blades = Random(12721312)
    for i in range(94):
        x,v = blades.uniform(-14.76,-10.57),blades.uniform(.32,1.78)
        y = _garden_height(x,v)
        theta = blades.uniform(0.,2*pi)
        length = blades.uniform(.058,.163)
        height = blades.uniform(.056,.146)
        dx,dv = length*cos(theta),length*sin(theta)
        s.quad(point(x,v,y-.042),point(x+.47*dx+.29*dv,v+.47*dv-.29*dx,y+height*.54),
               point(x+dx,v+dv,y+height),point(x+.53*dx-.29*dv,v+.53*dv+.29*dx,y+height*.67),
               blades.choice(('6c8642','729142','507039','91a54f','566a30')))
    # The four pruned globes each have a denser, differently oriented interior.
    # Their understory stems stay inside the same soil bed.
    for key,u,v,r in [('1164.398',-10.83,-1.87,.73),('1366.385',-11.68,-.85,.66),
                      ('1473.382',-14.55,.33,.73),('1527.272',-16.09,1.09,.81)]:
        shrub(key,u,v,_garden_height(u,v),r*.97,r*.97,r*.93,.31)
    for k,u in zip((2432,2226,2010,1798),POTS):
        y = _grade(u)+.39
        shrub(str(k)+'.283',u+.19 if k==2010 else u,4.915,y,.54 if k==2010 else .77,1.13,.332,.245)
        for j in range(6):
            a = 2*pi*j/6
            x,v = u+.308*cos(a),4.915+.109*sin(a)
            for i in range(4):
                theta = i*2.39996+.67*j
                L = rng.uniform(.085,.163)
                q = y+rng.uniform(.13,.22)
                dx,dv = L*cos(theta),.43*L*sin(theta)
                s.quad(point(x,v,y-.013),point(x+.43*dx+.29*dv,v+.43*dv-.29*dx,q-.024),
                       point(x+dx,v+dv,q),point(x+.43*dx-.29*dv,v+.43*dv+.29*dx,q-.031),
                       rng.choice(('6c8642','729142','507039','91a54f','566a30')))

    # A high spreading tree seen over the white planter in the reverse
    # view. Leave over four metres of air above the entire north walk.
    _grove_tree(s,'tree.1897',(POTS[2],4.905),[
        (3.96,(-24.47,2.68,6.05),2.72,1.48,1.94),
        (5.02,(-21.61,-2.43,5.27),3.04,1.65,2.25),
        (4.61,(-20.88,.88,6.88),2.42,1.63,2.23),
        (5.23,(-24.23,2.28,8.14),2.85,1.67,2.16),
        (6.06,(-21.71,-.21,8.52),2.48,1.81,2.11),
        (6.64,(-23.44,1.73,10.06),2.65,1.74,2.16)])
    west_arms = [
        (2.61,(-16.16,-6.24,5.26),2.44,1.85,1.96),
        (3.12,(-14.81,-5.26,6.57),2.42,1.91,2.06),
        (4.55,(-17.37,-7.88,7.21),3.14,2.43,2.51),
        (5.13,(-14.77,-6.31,8.47),2.47,2.16,2.31),
        (5.61,(-16.95,-7.89,9.52),3.65,2.68,2.74),
        (6.35,(-15.72,-7.73,11.85),4.31,2.63,3.18)]
    shore_arms = [
        (3.75,(-13.68,-7.03,4.58),2.53,1.72,1.99),
        (4.16,(-12.63,-8.33,6.37),2.33,1.95,2.43),
        (4.61,(-13.91,-10.41,8.56),1.95,1.65,2.18),
        (5.27,(-8.75,-11.72,5.95),2.45,2.32,2.75),
        (5.89,(-11.73,-13.36,9.83),2.04,1.78,2.02),
        (6.26,(-9.62,-12.61,10.91),2.24,1.85,2.18),
        (6.98,(-9.66,-14.34,11.95),2.64,2.13,2.37),
        (7.41,(-12.61,-11.81,11.73),3.11,1.97,2.14),
        (7.91,(-13.92,-10.27,10.74),3.18,2.01,2.41),
        (8.19,(-10.83,-9.18,11.83),2.76,1.84,2.39),
        (8.62,(-9.21,-9.28,12.67),2.35,1.84,2.01),
        (9.14,(-8.23,-12.58,12.53),2.73,1.91,2.17)]
    _grove_tree(s,'tree.1624',(-13.19,-6.73),west_arms)
    _grove_tree(s,'shore',(-9.25,-9.47),shore_arms)
    _pink_sprays(s,Random(1272389),west_arms+shore_arms)

    # Branches start on the existing WSP stem and extend in horizontal
    # layers, leaving the path below clear and the balcony behind visible.
    sprays = []
    for y,x,z,t,r in [(6.31,4.20,-.44,6.36,1.53),(6.64,5.36,-2.16,6.77,1.76),
                      (7.38,3.51,-2.29,7.68,1.68),(7.64,5.92,.64,7.71,1.77),
                      (8.61,4.42,-3.09,8.81,1.83),(8.75,6.27,-1.40,8.90,1.89),
                      (9.55,3.10,-2.83,9.58,2.07),(9.68,5.42,-3.24,9.70,1.98),
                      (9.81,3.98,-1.97,9.73,2.03),(10.10,6.13,-.91,10.34,1.86),
                      (11.77,4.70,-2.82,11.69,1.76),(12.19,2.94,-3.50,12.31,2.13),
                      (12.18,5.72,-1.94,12.23,2.12),(13.73,5.17,-3.06,13.84,2.26)]:
        y,t = y-DROP, t-DROP
        elbow = (8.86+.56*(x-8.86),-.44+.56*(z+.44),t+.17)
        _limb(s,(8.86,-.44,y),elbow,.049,.024,'5e4e3d')
        _limb(s,elbow,(x,z,t),.027,.008,'655641')
        sprays.append((*point(x,z,t),.78*r,.113*r,.36*r))
    s.crown('hs1113.west.court','华山 12、13 栋 · 西阶横枝',point(8.86,-.44,TOP+.24),.003,sprays)

    # The tall palms are rooted on the verge on the lake side of the
    # drain. Only the sword-leaf plants originate in the rounded planter.
    _fan_palm(s,rng,-10.89,-8.67,6.65,.61,.46,1.08)
    _fan_palm(s,rng,-8.29,-12.91,9.24,.22,-.84,.96)
    _fan_palm(s,rng,-11.98,-7.24,8.94,.65,.63,1.01)

    # Limewashed lower trunks carry forks of different ages. Their heads
    # overlap on the lake-facing edge, leaving the inside corner grassy.
    for X,V in [(-12.68,-1.83),(-14.10,-1.28),(-16.24,-.92)]:
        base = _garden_height(X,V)
        _stem(s,X,V,base-.08,base+1.02,.148,.111,'d5d2c8',7)
    for u,v,t,r in [(-12.45,-1.64,2.31,1.16),(-12.18,-2.24,3.81,1.33),
                    (-12.97,-2.09,4.37,1.45),(-13.31,-2.12,5.29,1.63),
                    (-14.54,-1.28,5.18,2.12),(-14.46,-1.67,3.30,1.38),
                    (-13.66,-.62,2.22,1.15),(-14.14,-1.05,4.42,1.19),
                    (-15.80,-1.37,4.11,1.82),(-15.21,-.35,2.37,1.19),
                    (-16.96,-1.36,3.34,1.45),(-16.60,-.67,2.15,1.06),(-13.85,-1.68,3.52,1.23),
                    (-16.03,-1.72,2.41,1.36),(-17.25,-.57,3.18,1.34),(-14.86,-.95,4.51,1.56)]:
        X,V = (-12.68,-1.83) if u>-13.18 else ((-14.10,-1.28) if u>-15 else (-16.24,-.92))
        _sword_head(s,rng,(X,V,_garden_height(X,V)+1.01),(u,v,t-DROP),r,66 if r>1.38 else 59)
    for u,v,t,r in [(9.7,-1.06,2.42,1.21),(11.4,.03,4.71,1.32),
                    (12.25,1.26,1.22,1.06),(14.70,-1.5,2.17,.99)]:
        _sword_head(s,rng,(u-.14,v+.20,TOP+.18),(u,v,t+TOP+.24),r,43)


def _snap_detail(s):
    # Keep submillimetre joins and avoid storing noise on coplanar triangles.
    # Unrounded slivers at the old bank perimeter retain the native seam.
    xyz = np.asarray(s.triangles,dtype=float)
    snapped = np.rint(xyz*1024)/1024
    # Retain the specified elevations of each of the sixteen straight risers.
    u,v = uv(xyz)
    treads = (u>=TOE-.016)&(u<=HEAD+.016)&(abs(v-AXIS)<=CLEAR+.016)
    snapped[:,:,1][treads] = xyz[:,:,1][treads]
    a,b,c = snapped.transpose(1,0,2)
    keep = np.linalg.norm(np.cross(b-a,c-a),axis=1)<1.e-8
    snapped[keep] = xyz[keep]
    s.triangles = snapped.tolist()


def build(s):
    s.west_finishes = {"pavers": (_pavers(), []), "ceramic": (_ceramic(), []),
                       "groundcover": (_groundcover(), [])}
    rng = Random(121389)
    s.cut_render(_render_cut)
    s.cut_contact(_contact_cut)
    _trim_bank(s)
    _level_court(s)
    _shore(s,rng)
    _lower(s,rng)
    _flight(s,rng,TOE,LOW)
    _flight(s,rng,HEAD-RUN,MID)
    _pave(s,rng,TOE+RUN,HEAD-RUN,AXIS-HALF,AXIS+HALF,MID,MID,13,82)
    _rect(s,TOE+RUN,HEAD-RUN,AXIS-HALF,AXIS+HALF,MID,MID,contact=s.floor)
    _rect(s,HEAD,HEAD+.018,AXIS-HALF,AXIS+HALF,TOP,TOP,contact=s.floor)
    _bed(s,rng)
    _snap_detail(s)
    west = WEST_LOWER
    s.anchor('campus.hs.west',west)
    s.anchor('campus.hs.yard',(-1080.7776,.662,-384.6557),(-1066.4828,5.91,-388.2516))
    s.anchor('huashan.lowsteps',LAKE_TURN)
    s.corridor('campus.hs.west',25,[
        point(1.68,4.12,TOP),point(1.,1.58,TOP),point(HEAD,0.,TOP),
        point(HEAD-RUN,0.,MID),point(TOE+RUN,0.,MID),point(TOE,0.,LOW),west])


def parking(data):
    """The sixteen numbered vehicles keep their stands and use the north aisle."""
    before = [[-1109.7617,-2.11,-384.335],[-1106.0217,-1.2,-384.3462],
              [-1102.2818,-.27,-384.3574],[-1097.7006,.9,-384.4647],
              [-1096.4381,1.19,-384.3843],[-1088.0231,1.19,-384.4002],
              [-1085.9193,1.95,-384.4065],[-1085.3116,1.95,-384.4083]]
    corridor = [[-1110.12,-1.922,-388.20],[-1106.0217,-1.862,-388.34],
                [-1102.2818,-1.802,-388.35],[-1097.7006,-1.74,-388.35],
                [-1092.15,-1.73,-388.1],[-1089.2,-1.73,-384.4002],
                [-1086.7,-.53,-384.4065],[-1085.53,-.53,-384.4083]]
    expected = {f'hs-067-{i:02d}' for i in range(1,17)}
    rows = [r for r in data['branches'] if r['key'] in expected]
    if len(rows)!=16 or {r['key'] for r in rows}!=expected:
        raise ValueError('Expected the sixteen existing H67 parking paths')
    for row in rows:
        if row['points'][1:9]!=before:
            raise ValueError('Review west parking positions for '+row['key'])
        row['points'][1:9] = [p[:] for p in corridor]
        for p in row['points'][9:]:
            p[1] = round(p[1]-DROP,3)
    return data
