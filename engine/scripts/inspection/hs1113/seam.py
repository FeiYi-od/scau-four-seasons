# SPDX-License-Identifier: MIT
"""HS17 joints, lower masonry and terrain behind the original basement bays."""
from functools import lru_cache
from importlib import util

import numpy as np

from relevel import SOUTH,NORTH,RUN,OLD,NEW,DELTA,elevation,local,global_xyz,clip
import survey

BANK = "glb:hsyard:hsyard-west-bank"
PLINTH = "glb:hscourtyard:hscourtyard-south_gallery-0"
BRICKS = "glb:hsreturns:hsreturns-south_gallery-16"
NORTH_BANK = {f"surface.{kind}.{x}.-13" for kind in ("land","retaining") for x in (-35,-34,-33)}


@lru_cache(None)
def west():
    spec = util.spec_from_file_location("hs1113_banks",survey.HERE/"west.py")
    module = util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def north_lift(u,v,h):
    # Between the western abutment and the first bike bay, retain the
    # original diagonal below the 66 cm apron. No raised terrain over it.
    lip = (u < -16.34)&(v<19.44)
    return np.where(lip,np.minimum(h-2.05,.60),h-2.05)


def shifts_contact(p,key):
    if key not in NORTH_BANK:
        return
    q = local(p.astype(float))
    u,v,h = np.moveaxis(q,-1,0)
    take = (v>7.46)&(v<19.44)&(u>=-24.50)&(u<37.70)&(h>=1.045)
    take &= ~west()._contact_cut(p,key)[:,None]
    if take.any():
        return np.where(take,north_lift(u,v,h),np.nan)


def shifts(p,rgb,key,attrs):
    if not key.startswith("wsp:") or attrs["material"]!=0:
        return
    q = local(p.astype(float))
    u,v,h = np.moveaxis(q,-1,0)
    take = (u>=-24.51)&(u<=37.70)&(v>=7.46)&(v<22.45)&(h>=1.045)&(h<=3.22)
    take &= (q[:,:,1].min(1)>7.30)[:,None]
    result = np.where(take,north_lift(u,v,h),np.nan)
    # The original wall and its backing soil are below the south apron.
    soil = (u>=-4.48)&(u<36.20)&(v<-7.45)&(v>-19.31)&(h>.56)&(h<3.9)
    soil &= (q[:,:,1].max(1)<-7.30)[:,None]
    result[soil] = np.minimum(h[soil]-2.05,.57)
    result[west()._render_cut(p,rgb,key)] = np.nan
    other = west().shifts(p,rgb,key,attrs)
    if other is not None:
        result[np.isfinite(other)] = np.nan
    if np.isfinite(result).any():
        return result


def lower(q):
    """Apply the west headroom change before creating the transition."""
    p = np.array(q,dtype=float)
    u,v,h = np.moveaxis(local(p),-1,0)
    p[...,1] = elevation(u,v,h)
    return p


def move_end(s):
    s.triangles[:] = list(lower(s.triangles))
    for name,faces in s.contacts.items():
        if faces:
            faces[:] = list(lower(faces))
    for rows in s.textured.values():
        for j,(p,uv) in enumerate(rows):
            p = lower(p)
            uv[:,1] = -p[:,1]/.6
            rows[j] = p,uv


def lake_mask(p):
    # This 0.5 m lattice used to cross the street and the abutment. West
    # trims the fragments in the entrance. Return their full bank here.
    return ((p[:,:,0].min(1)<-1106.01) & (p[:,:,2].max(1)>-401.99) & (p[:,:,2].min(1)<-387.01))


def lake_bank(s):
    """Regrade the original turf up to the granite kerb and the western footing."""
    raw = edge = None
    for p,ink,key,_,_ in survey.glb_blocks((-1119,-403,-1105,-387)):
        if key==BANK:
            raw = p[lake_mask(p)].reshape(-1,3).astype(float)
        if key=="glb:hslane:hslane-streets-0":
            q = local(p[(ink==[154,139,115]).all(1)].astype(float))
            q = np.unique(q.reshape(-1,3),axis=0)
            # Inner edge of the original street. The outside row lies
            # 26 cm to the west of this line at equal northing.
            edge = q[(np.abs(q[:,0]+22.261+1.1706*q[:,1])<.02) &
                     (q[:,1]>4.7) & (q[:,1]<10.6)]
            edge = edge[edge[:,1].argsort()]
    if raw is None or len(raw)!=4320 or edge is None or len(edge)!=11:
        raise ValueError("Unexpected No.13 hillside or granite kerb")
    x,z = np.unique(raw[:,0]),np.unique(raw[:,2])
    if (len(x),len(z)) != (25,31):
        raise ValueError("Missing No.13 bank survey sample")
    y = np.full((len(x),len(z)),np.nan)
    y[np.searchsorted(x,raw[:,0]),np.searchsorted(z,raw[:,2])] = raw[:,1]
    if not np.isfinite(y).all():
        raise ValueError("Hole in source bank")

    def height(u,v):
        px,_,pz = global_xyz(np.array([u,v,0.]))
        i = int(np.clip(np.searchsorted(x,px)-1,0,len(x)-2))
        t = np.clip(2*(px-x[i]),0.,1.)
        return (1-t)*np.interp(pz,z,y[i])+t*np.interp(pz,z,y[i+1])

    # Native turf is 12.5 cm below the actual subgrade. Retain the
    # existing high points along the western ridge and step down to the
    # granite with a narrow vertical soil edge instead of crossing it.
    def grade(u,v):
        h = height(u,v)+.183
        if -33.<u<-27.5:
            ridge = np.interp(v,[12.45,13.15,13.90,14.49,14.94],[0.,.09,.172,.055,0.])
            h += ridge*np.interp(u,[-33.,-31.9,-30.40,-28.48,-27.5],[0.,.55,1.,.48,0.])
        if v>16.44 and u<-26.8:
            start = height(u,16.44)+.183
            h = max(h,start-1.31*(v-16.44))
        return h

    mouth = west().MOUTH
    shoulder = (mouth,-25.40,-24.48,-21.1)
    rise = [min(.60,-.73+(u-mouth)*.56) for u in shoulder]
    nose = -22.261-1.1706*5.32
    end = -22.427
    # Keep the original half-metre contour spacing. Insert an exact
    # transverse section at each street joint and each shoulder corner.
    knots = sorted([*np.arange(-33.9,-26.89,.5),mouth,-26.40,-25.90,-25.40,-24.90,
                    -24.48,-23.96,-23.45,-22.94,end])
    cuts = [5.32,7.48,16.63,17.43,*edge[1:,1],*np.arange(10.94,16.5,.5)]

    def section(v):
        a = np.interp(v,edge[:,1],edge[:,0]) if v<=edge[-1,1] else -34.38
        if v==5.32:
            a = nose
        b = mouth if v<7.48 else end
        curb = np.interp(v,edge[:,1],edge[:,2])-.012
        if v==5.32:
            curb = -1.754
        left = grade(-28.40,v)
        mid = max(.36*height(-26.40,v)+.103,.5*(left+.626)+.038)
        # Preserve the fall towards the northern lake bank. Its upper
        # east corner meets the old masonry, which remains exposed below.
        north = np.interp(v,[15.43,16.63,17.43],[0.,.28,1.])
        mid = (1-north)*mid+north*(-1.96)
        right = np.interp(v,[16.63,17.43],[.626,-.408])
        row = []
        for u in [a,*(r for r in knots if a+.075<r<=b)]:
            if v<7.48:
                # Tie directly into the sloping coping at the mouth.
                top = np.interp(v,[5.32,7.48],[-1.754,left])
                if v==5.32:
                    h = np.interp(u,[a,mouth],[curb,-.73])
                else:
                    h = np.interp(u,[a,-28.4,mouth],[curb,top,-.73])
            elif u<=-28.4:
                h = grade(u,v)
            else:
                apron = np.interp(u,[-28.40,-26.40,-24.48,end],[left,mid,right,.626])
                if u>=mouth:
                    sill = np.interp(u,shoulder,rise)
                else:
                    sill = np.interp(u,[-28.40,mouth],[left,-.73])
                h = np.interp(v,[7.48,9.42],[sill,apron])
            if u<mouth and 5.32<v<7.48:
                # The original street subgrade is higher than the kerb
                # across the bend. Preserve it on the road side.
                bank = grade(u,v)
                if u>-28.4:
                    bank = np.interp(u,[-28.4,mouth],[left,-.73])
                h = max(h,h+(bank-h)*min(1.,(v-5.32)/.28))
            if v<=edge[-1,1] and u==a:
                h = max(h,curb)
                if v>5.32:
                    u += .003
            row.append((u,v,h))
        return row

    def face(a,b,c):
        p = global_xyz(np.array([a,b,c]))
        s.tile("hsreturns","hsreturns-lake-17",p,
               [(.38*(x+1000),.38*(z-.31*y)) for x,y,z in p])
        q = np.array([a,b,c])
        q[(q[:,1]==7.48)&(q[:,0]>=mouth),1] -= .012
        q[q[:,1]==5.32,1] -= .012
        q[abs(q[:,0]+22.261+1.1706*q[:,1])<.035,0] -= .009
        s.floor(*global_xyz(q))

    def join(lo,hi):
        # Merge the two sorted incidence lists. Each interior edge occurs
        # twice, even where a kerb joint starts a new row of triangles.
        i = j = 0
        while i+1<len(lo) or j+1<len(hi):
            if j+1==len(hi) or (i+1<len(lo) and lo[i+1][0]<=hi[j+1][0]):
                face(lo[i],lo[i+1],hi[j])
                i += 1
            else:
                face(lo[i],hi[j+1],hi[j])
                j += 1

    rows = [section(v) for v in sorted(cuts)]
    for lo,hi in zip(rows,rows[1:]):
        join(lo, [p for p in hi if p[0]<=mouth] if lo[0][1]<7.48 else hi)
    def return_edge(a,b,ya,yb,colour):
        # These are the vertical faces of the soil itself, outside the
        # street contact. Their heels terminate in the retained ground.
        reach = .006 if colour=="867f6f" else 0.
        p = global_xyz(np.array([a,b,(b[0]-reach,b[1],yb),(a[0]-reach,a[1],ya)]))
        s.quad(*p,colour)
    for lo,hi in zip(rows,rows[1:]):
        a,b = lo[0],hi[0]
        if b[1]<=edge[-1,1]:
            return_edge(a,b,np.interp(a[1],edge[:,1],edge[:,2])-.045,
                         np.interp(b[1],edge[:,1],edge[:,2])-.045,"867f6f")
        else:
            return_edge(a,b,-4.15,-4.15,"635e42")
    for lo,hi in zip(rows,rows[1:]):
        if lo[-1][0]==end:
            return_edge(hi[-1],lo[-1],.535,.535,"867f6f")
    for a,b in zip(rows[-1],rows[-1][1:]):
        return_edge(a,b,-4.15,-4.15,"635e42")
    # Lower only legacy earth vertices above the new supporting skin.
    # The roadway itself and the original gallery footing do not move.
    for x,z,cm in ((-1110,-392,-84),(-1108,-392,26),(-1110,-394,12),
                   (-1108,-394,51),(-1110,-396,33),(-1108,-396,54),
                   (-1110,-398,27),(-1108,-398,54),(-1110,-400,7),
                   (-1108,-400,47)):
        s.grade(x,z,cm/100)


def render_cut(p,rgb,key):
    if key not in (BANK,PLINTH,BRICKS):
        return False
    q = local(p.astype(float))
    if key==BANK:
        return ((lake_mask(p) | ((q[:,:,0].max(1)>=-24.51)&(q[:,:,0].min(1)<-17.37)&(q[:,:,1].max(1)>7.46)))
                & ~west()._render_cut(p,rgb,key))
    if key==BRICKS:
        return q[:,:,0].min(1)<SOUTH
    return q[:,:,0].min(1)<SOUTH


def contact_cut(p,key):
    if key not in ("surface.land.-34.-12","surface.retaining.-34.-12",
                   "surface.hsreal-east-rail.-34.-12","surface.hsreal-east-rail.-33.-12"):
        return False
    q = local(p.astype(float))
    lo,hi = q.min(1),q.max(1)
    if "east-rail" in key:
        return (lo[:,0]>-.53)&(lo[:,0]<SOUTH)&(lo[:,1]>-21.0)&(hi[:,1]<-20.73)&(abs(hi[:,2]-2.5)<.01)
    return ((hi[:,0]>-3.755)&(lo[:,0]<10.)&(hi[:,1]<-7.45)&(lo[:,1]>-18.71)
            &(hi[:,2]>.57)&~west()._contact_cut(p,key))


def plinth(g):
    """Return both halves of each cut plinth including the original facing."""
    s = g.s
    s.cut_render(render_cut)
    s.cut_contact(contact_cut)
    lake_bank(s)
    for p,rgb,key,_,_ in survey.glb_blocks():
        selected = render_cut(p,rgb,key)
        if selected is False or not selected.any() or key==BRICKS:
            continue
        if key==BANK:
            selected &= ~lake_mask(p)
        for tri,ink in zip(local(p[selected].astype(float)),rgb[selected]):
            # Site surveys keep the normalized linear vertex colours.
            linear = ink.astype(float)/255
            srgb = np.where(linear<.0031308,12.92*linear,1.055*linear**(1/2.4)-.055)
            colour = np.rint(srgb*255).astype("u1").tobytes().hex()
            if key==BANK:
                u,v,h = tri.T
                a = (u>=-24.51)&(h>1.045)
                h[a] = north_lift(u[a],v[a],h[a])
                s.tri(*global_xyz(tri),colour)
                continue
            for side in (True,False):
                for face in clip(tri,tri[:,0]-SOUTH,side):
                    if side:
                        face[:,2] -= np.clip((face[:,2]+3.48)/5.79,0,1)*2.05
                    s.tri(*global_xyz(face),colour)
    for p,key in survey.contact_blocks():
        take = contact_cut(p,key)
        if take is False or not take.any():
            continue
        for face in local(p[take].astype(float)):
            if "east-rail" in key:
                for side in (True,False):
                    for tri in clip(face,face[:,0]-SOUTH,side):
                        if side:
                            tri[:,2] -= (tri[:,2]+3)*2.05/5.5
                        s.wall(*global_xyz(tri))
            else:
                face[:,2] = np.minimum(face[:,2],.57)
                if "land" in key:
                    s.floor(*global_xyz(face))
                else:
                    # No upright retaining shell is needed behind the solid
                    # plinth where the two old edges meet the same rock bed.
                    if np.ptp(face[:,2])>.012:
                        s.footing(*global_xyz(face))
    # Extend the original brick module (1.2 m x .6 m) to each new soffit.
    for a,b,top in ((-.5084736842,SOUTH,.931),(SOUTH,67.8140526316,2.981)):
        v,w,base = -20.867,-20.744,-3.48
        g.box(a,b,v+.002,w-.002,base,top,"9e695b")
        for line,x,y in ((v,a,b),(w,b,a)):
            r = np.array([(x,line,base),(y,line,base),(y,line,top),(x,line,top)])
            for ix in ([0,1,2],[0,2,3]):
                face = r[ix]
                s.tile("hsreturns","hsreturns-south_gallery-16",global_xyz(face),
                       [(u/1.2,-h/.6) for u,_,h in face])
    for x,y,z in survey.grid_points():
        if -1100<=x<=-1046 and z in (-406,-404) and y>1.045:
            s.grade(x,z,min(y-2.05,.60) if x<=-1100 else y-2.05)


def joins(g):
    """Connect adjacent storeys outside the sealed room bays.

    The north stair and all passages below it stay level. A low return on
    the court side closes the step down to the original entrance apron.
    """
    s = g.s
    for sign,edge in ((-1,SOUTH),(1,NORTH)):
        def at(u,v,y):
            return global_xyz(np.array([u,sign*v,y]))
        def surface(q,ink,kind=None):
            p = [at(*a) for a in q]
            if sign<0:
                p.reverse()
            if ink:
                s.quad(*p,ink)
            if kind:
                getattr(s,kind)(*p)
        # Join each adjacent pair within the two-metre gallery. Lower runs
        # slope down to the east. The two top runs slope down to the west.
        for i,(y,h) in enumerate(zip(NEW[1:],OLD[:-1])):
            if y>=h:
                # Leave an entirely level threshold and door swing for the
                # first east room. The service cabinet sits clear above it.
                length = 1.10 if sign<0 and i in (1,2,3) else RUN
                a,b = edge,edge+length
            else:
                length = edge-34.68 if i==4 else RUN
                a,b = edge-length,edge
            z,w = 7.46,9.48
            surface(((a,z,y),(b,z,h),(b,w,h),(a,w,y)),"cfcbbe","floor")
            for v in (z,w):
                surface(((a,v,y),(b,v,h),(b,v,min(y,h)-.18),(a,v,min(y,h)-.18)),"e8e3d9")
            for j in range(1,6):
                l,r = (j-.006)/6,(j+.006)/6
                surface(((a+(b-a)*l,z,y+(h-y)*l+.002),(a+(b-a)*r,z,y+(h-y)*r+.002),
                         (a+(b-a)*r,w,y+(h-y)*r+.002),(a+(b-a)*l,w,y+(h-y)*l+.002)),"918c82")
            # Shoe stop, intermediate rails and end standards. The north
            # ground-floor recess and the roof each have a second free edge.
            for side in ((z,w) if (sign>0 and i==0) or i==5 else (z,)):
                inward = 1 if side==z else -1
                outer,inner = side,side+inward*.072
                centre = sign*(outer+inner)*.5
                surface(((a,side,y-.11),(b,side,h-.11),(b,side,h+1.04),(a,side,y+1.04)),None,"wall")
                for v in (outer,inner):
                    surface(((a,v,y-.08),(b,v,h-.08),(b,v,h+.135),(a,v,y+.135)),"beb6a8")
                surface(((a,outer,y+.135),(b,outer,h+.135),(b,inner,h+.135),(a,inner,y+.135)),"e5e1d6")
                for u,k in ((a,y),(b,h)):
                    surface(((u,outer,k),(u,inner,k),(u,inner,k+.135),(u,outer,k+.135)),"bcb3a5")
                for rise in (.36,.68,1.015):
                    g.pipe((a,centre,y+rise),(b,centre,h+rise),.031 if rise>1 else .018,"a5a49e",8)
                for t in ((0.,.5,1.) if b-a>1.5 else (0.,1.)):
                    u,k = a+(b-a)*t,y+(h-y)*t
                    g.pipe((u,centre,k+.133),(u,centre,k+1.015),.024,"8b8580",8)
        g.wall((edge,sign*7.46),(edge,sign*9.47),.88,3.94)
        lo,hi = sorted((sign*7.46,sign*9.47))
        g.box(edge,edge+.04,lo,hi,.65,3.93,"c3bfae")
        # Seal the rise between the end of the lower roof and the partition
        # of the higher block, without putting a ramp inside a room.
        lo,hi = sorted((sign*9.48,sign*20.77))
        g.box(edge-.035,edge+.035,lo,hi,.60,24.39,"af796f")
        g.wall((edge,lo),(edge,hi),.60,24.39)

    # West return at No.13. Keep a slim landing contiguous with the
    # existing first ramp. The original structural column sits at V=20.77.
    a,b = 3.825,4.04
    v,w = 17.04,17.58
    p = global_xyz(np.array([(a,v,.95),(b,v,1.265),(b,w,.95),(a,w,.95)]))
    s.floor(*p)
    s.quad(*p,"bcae97")
    for start,top in zip(OLD[:4],OLD[1:5]):
        for a,b,r,ink in ((-.615,-.415,21.287,"e2dfd6"),(-.415,-.295,21.259,"8fada2"),
                          (-.295,-.015,21.287,"eceadf")):
            g.box(NORTH,50.945,21.012,r,top+a,top+b,ink)
