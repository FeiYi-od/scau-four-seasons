# SPDX-License-Identifier: GPL-3.0-only
"""Original F-16C model, SI units. X nose, Y port, Z up. All geometry generated locally."""
import bpy
from math import tau, pi, sin, cos, radians, atan2
from mathutils import Vector as V, Matrix
from forge import mat, node

def rz(a):
    return Matrix.Rotation(a,3,'Z')
def ry(a):
    return Matrix.Rotation(a,3,'Y')

class Parts:
    def __init__(self):
        self.v=[]; self.f=[]; self.mi=[]; self.sm=[]; self.m={}
    def face(self,a,c,s=False):
        self.f.append(a)
        self.mi.append(self.m.setdefault(c,len(self.m)))
        self.sm.append(s)
    def loft(self,rows,c,cap=True,smooth=False):
        n=len(rows[0]); off=len(self.v)
        for row in rows: self.v.extend(row)
        colors=[c]*(len(rows)-1) if isinstance(c,str) else c
        if cap:self.face(tuple(reversed(range(off,off+n))),colors[0])
        for i,co in enumerate(colors):
            for j in range(n):
                a=off+j; b=off+(j+1)%n
                self.face((a,b,b+n,a+n),co,smooth if isinstance(smooth,bool) else smooth[i])
            off+=n
        if cap:self.face(tuple(range(off,off+n)),colors[-1])
    def slab(self,p,z,Z,c):
        self.loft([[(x,y,w) for x,y in p] for w in (z,Z)],c)
    def box(self,x,y,z,X,Y,Z,c='paint',r=0,rot=None):
        a,b,h=X/2,Y/2,Z/2
        r=min(r,a*.9,b*.9)
        p=[(-a,-b),(a,-b),(a,b),(-a,b)] if not r else [
          (-a+r,-b),(a-r,-b),(a,-b+r),(a,b-r),(a-r,b),(-a+r,b),(-a,b-r),(-a,-b+r)]
        if rot is None:self.slab([(x+u,y+v) for u,v in p],z-h,z+h,c)
        else:
            o=V((x,y,z))
            self.loft([[o+rot@V((u,v,w)) for u,v in p] for w in (-h,h)],c)
    def beam(self,p,q,b,h,c='paint'):
        d=V(q)-V(p)
        self.box(*((V(p)+V(q))/2),d.length,b,h,c,rot=d.to_track_quat('X','Z').to_matrix())
    def rod(self,p,q,r,c='paint',n=12,r2=None,flat=False):
        o=V(p); t=V(q); a=(t-o).normalized()
        u=a.cross(V((0,0,1) if abs(a.z)<.99 else (1,0,0))).normalized(); v=a.cross(u)
        unit=[u*cos(j*tau/n)+v*sin(j*tau/n) for j in range(n)]
        self.loft([[loc+R*i for i in unit] for loc,R in [(o,r),(t,r if r2 is None else r2)]],c,True,not flat and n>7)
    def path(self,p,r,c='paint',n=8):
        # Bisect each corner to form a continuous mitered pipe.
        p=list(map(V,p))
        ds=[(b-a).normalized() for a,b in zip(p,p[1:])]
        rows=[]
        for i,o in enumerate(p):
            a=(ds[max(0,i-1)]+ds[min(i,len(ds)-1)]).normalized()
            if not i:u=a.orthogonal().normalized()
            else:u=prev.rotation_difference(a)@u
            prev=a; v=a.cross(u)
            rows.append([o+r*(u*cos(j*tau/n)+v*sin(j*tau/n)) for j in range(n)])
        self.loft(rows,c,True,True)
    def tx(self,x,y,z,L,r,c='paint',n=16):
        self.rod((x-L/2,y,z),(x+L/2,y,z),r,c,n)
    def ty(self,x,y,z,L,r,c='paint',n=16):
        self.rod((x,y-L/2,z),(x,y+L/2,z),r,c,n)
    def tz(self,x,y,z,L,r,c='paint',n=16):
        self.rod((x,y,z-L/2),(x,y,z+L/2),r,c,n)
    def lathe(self,x,y,z,p,c,n=48,axis='Z',cap=True):
        rows=[]; sm=[]
        for i,pt in enumerate(p):
            u,r=pt[:2]; h=pt[2] if len(pt)>2 else 0
            rows.append([(x+u,y+r*cos(j*tau/n),z+h+r*sin(j*tau/n)) if axis=='X' else
                         (x+r*cos(j*tau/n),y+r*sin(j*tau/n),z+u) for j in range(n)])
            if i:sm.append(abs(u-p[i-1][0])>1e-6)
        self.loft(rows,c,cap,sm)
    def bolt(self,x,y,z,r=.011,c='bolt'):
        self.tz(x,y,z+r*.17,r*.38,r*1.32,'shade',10)
        self.tz(x,y,z+r*.6,r*.72,r,c,6)
    def bolts(self,x,y,z,r,n=12,b=.011):
        for i in range(n):self.bolt(x+r*cos(tau*i/n),y+r*sin(tau*i/n),z,b)
    def handle(self,x,y,z,w,h,axis='Y',r=.009,c='paint'):
        p=[(-w/2,0),(-w/2,h*.64),(-w*.41,h),(w*.41,h),(w/2,h*.64),(w/2,0)]
        self.path([(x+(u if axis=='X' else 0),y+(u if axis=='Y' else 0),z+v) for u,v in p],r,c)
    def finish(self,name,parent,loc=(0,0,0),offset=None,bevel=0):
        mesh=bpy.data.meshes.new(name)
        if offset:self.v=[V(x)-V(offset) for x in self.v]
        mesh.from_pydata(self.v,[],self.f)
        for m in self.m:mesh.materials.append(mat(m))
        mesh.polygons.foreach_set('material_index',self.mi)
        mesh.polygons.foreach_set('use_smooth',self.sm)
        mesh.update()
        if name.startswith(('F01_','F_EngineCover','F10_Wing','F_WingCover')):
            # Adjacent loft strips meet along common frames. Weld only coincident
            # points and leave strong creases at the sill and hinge cutouts.
            import bmesh
            bm=bmesh.new()
            bm.from_mesh(mesh)
            bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=.000001)
            bm.normal_update()
            for e in bm.edges:
                if e.is_manifold and e.calc_face_angle()>.69:e.smooth=False
            bm.to_mesh(mesh);bm.free();mesh.update()
        o=node(name,parent,loc,mesh)
        if bevel:
            mod=o.modifiers.new('Plate edge radius','BEVEL')
            mod.width=bevel; mod.segments=2; mod.limit_method='ANGLE'
            mod.angle_limit=.36; mod.harden_normals=True
        return o



from forge import custom
from math import sqrt, copysign
def colors():
    for key,rgb,m,rough in [
        ('Viper_Gunship','626D7B',.19,.53),('Viper_Gray','94A2AD',.17,.54),
        ('Viper_Light','B6C0C6',.14,.57),('Viper_Belly','A6B2BD',.14,.56),
        ('Viper_Radome','747A7F',.11,.61),('Viper_Joint','44505D',.24,.61),
        ('Viper_Seal','2D3336',.32,.54),('Viper_Insignia','252B31',.29,.62),
        ('Viper_Burn','504946',.67,.37),('Viper_Ti','847972',.79,.37),
        ('Viper_Primer','8B9646',.22,.52),('Viper_Gear','DCDAD3',.33,.4),
        ('Viper_Wall','AFB8AC',.23,.46),('Viper_Brass','AB8351',.59,.42),
        ('Viper_Tape','C1AF89',.21,.56),('Viper_Blade','626977',.75,.295),
        ('Viper_Chartreuse','C7CF92',.05,.64)]:
        custom(key,rgb,m,rough)
gun='Viper_Gunship'; mid='Viper_Gray'; pale='Viper_Light'; belly='Viper_Belly'
radome='Viper_Radome'; seam='Viper_Joint'; seal='Viper_Seal'; ink='Viper_Insignia'
burn='Viper_Burn'; ti='Viper_Ti'; zinc='Viper_Primer'; gear='Viper_Gear'
wall='Viper_Wall'; brass='Viper_Brass'; tape='Viper_Tape'; blade='Viper_Blade'; lowviz='Viper_Chartreuse'
def patch(B,rows,c,smooth=True,invert=False):
    # Open sheets with shared vertices, avoiding fake occlusion over inspection openings.
    off=len(B.v); n=len(rows[0])
    for row in rows:B.v.extend(row)
    for i in range(len(rows)-1):
        for j in range(n-1):
            a=off+j; f=(a,a+1,a+1+n,a+n)
            B.face(f[::-1] if invert else f,c(i,j) if callable(c) else c,smooth)
        off+=n
def plate(B,points,c,reverse=False):
    i=len(B.v);B.v.extend(points);f=tuple(range(i,i+len(points)))
    B.face(f[::-1] if reverse else f,c)
def rotX(a):return Matrix.Rotation(a,3,'X')
def mix(a,b,t):return a*(1-t)+b*t
def lerp(keys,x):
    for i in range(len(keys)-1):
        p,q=keys[i:i+2]
        if x<=q[0]:
            t=max(0,min(1,(x-p[0])/(q[0]-p[0])))
            return tuple(mix(a,b,t) for a,b in zip(p[1:],q[1:]))
    return tuple(keys[-1][1:])
def spline(keys,steps):
    # Cubic Hermite interpolation, chordwise tangents in physical units.
    out=[]
    for i in range(len(keys)-1):
        p=keys[i]; q=keys[i+1]; a=keys[max(i-1,0)]; b=keys[min(i+2,len(keys)-1)]
        dx=q[0]-p[0]
        for j in range(steps):
            u=j/steps
            row=[mix(p[0],q[0],u)]
            for k in range(1,len(p)):
                m=(q[k]-a[k])/(q[0]-a[0])*dx; n=(b[k]-p[k])/(b[0]-p[0])*dx
                row.append(mix(p[k],q[k],u*u*(3-2*u))+u*(1-u)*((1-u)*m-u*n))
            out.append(row)
    return out+[keys[-1]]
def ranged(a,b,n):return [mix(a,b,j/n) for j in range(n+1)]
def pivot(name,parent,origin,B):
    obj=node(name,parent,origin)
    B.finish(name+'_assembly',obj,offset=origin)
    return obj

# x station, half-breadth, keel height, shoulder height, top of shoulder,
# upper crown inset, spine height. The inset describes the actual canopy cutout.
stations=[
(-6.38,.598,1.372,1.966,2.498,.196,2.551),
(-6.02,.66,1.291,1.97,2.561,.252,2.634),
(-5.51,.701,1.237,1.965,2.599,.287,2.667),
(-4.81,.743,1.164,1.963,2.619,.309,2.688),
(-4.13,.797,1.116,1.953,2.628,.33,2.718),
(-3.38,.872,1.076,1.963,2.642,.35,2.76),
(-2.57,.926,1.038,1.997,2.655,.371,2.788),
(-1.84,.961,1.012,2.021,2.668,.397,2.803),
(-1.36,.957,1.001,2.037,2.679,.401,2.808),
(-.81,.948,1.012,2.041,2.688,.417,2.817),
(-.2,.901,1.041,2.062,2.708,.424,2.835),
(.466,.822,1.25,2.093,2.706,.431,2.845),
(.968,.763,1.486,2.12,2.648,.463,2.931),
(1.295,.728,1.563,2.133,2.596,.491,2.992),
(1.52,.713,1.587,2.13,2.58,.496,3.0),
(2.13,.68,1.62,2.122,2.58,.493,2.906),
(2.81,.651,1.644,2.103,2.58,.492,2.791),
(3.45,.612,1.665,2.072,2.58,.491,2.72),
(3.93,.578,1.679,2.039,2.58,.49,2.692),
(4.18,.55,1.687,2.027,2.58,.488,2.651),
(4.39,.526,1.681,2.019,2.541,.416,2.604),
(4.85,.482,1.67,2.008,2.452,.247,2.528),
(5.262,.441,1.656,1.995,2.391,.144,2.43),
(5.69,.383,1.651,1.967,2.311,.111,2.338),
(6.124,.297,1.666,1.931,2.196,.083,2.211),
(6.483,.203,1.724,1.91,2.088,.068,2.105),
(6.742,.117,1.777,1.89,1.992,.046,2.003),
(6.935,.043,1.841,1.882,1.922,.016,1.925),
(6.972,.023,1.858,1.881,1.902,.008,1.904)]
samples=spline(stations,4)
def skin(x,t,s=1,gap=0):
    w,b,z,h,k,a=lerp(samples,x)
    if t<=1:
        q=t*pi*.5
        y=k*sin(q); Z=h+(a-h)*cos(q)
    elif t<=2:
        q=(t-1)*pi*.5
        y=k+(w-k)*sin(q)
        Z=z+(h-z)*cos(q)
    else:
        q=(t-2)*pi*.5
        underseat=max(0,min(1,(x-.776)/1.25,(5.139-x)/.986))
        exponent=1-max(.34*max(0,min(1,(x+4.55)/1.9,(1.57-x)/1.6)),.46*underseat)
        y=w*max(0,cos(q))**exponent
        Z=z-(z-b)*max(0,sin(q))**exponent
    return (x,s*(y+gap*(1-abs(2-t)*.49)),Z+gap*max(-1,min(1,2-t)))
def sidepanel(B,poly,s,c,off=.004):
    plate(B,[skin(x,t,s,off) for x,t in poly],c,reverse=s<0)
def body(root):
    B=Parts(); C=Parts(); Q=Parts()
    for s in (-1,1):
        for i in range(len(samples)-1):
            x=samples[i][0]; X=samples[i+1][0]
            for j,(u,v,n) in enumerate([(0,1,8),(1,1.89,13),(1.89,2.134,4),(2.134,3,14)]):
                if x>=1.52 and X<=4.18 and j==0:continue
                iscover=(x>=-6.02 and X<=-3.38 and j==1)
                group=C if iscover else B
                def col(ia,jb):
                    t=mix(u,v,(jb+.5)/n)
                    if x>=5.262:return radome
                    if t>2.134:return belly
                    if t>1.89 and x<1.52:return mid
                    if x<1.52 or (x<2.13 and t>1.6):return gun
                    return mid
                patch(group,[[skin(d,t,s) for t in ranged(u,v,n)] for d in (x,X)],col,True,s>0)
        # Transverse inspection seams and recessed access doors.
        for x in (-6.31,-6.016,-5.57,-4.821,-4.127,-3.381,-2.49,-1.86,-1.32,-.525,.44,1.32,1.59,2.13,3.47,4.18,4.84,5.262):
            a=1 if 1.52<=x<=4.18 else 0
            for lo,hi in [(a,1),(1,1.89),(1.89,3)]:
                if hi<=lo:continue
                g=C if -6.02<x<-3.38 and lo==1 else Q
                g.path([skin(x,t,s,.001) for t in ranged(lo,hi,17)],.0042 if x==5.262 else .00245,seam,5)
        for u,v,t in [(-6.02,-3.38,1),(-6.02,-3.38,1.89),(-6.36,-.23,2.333),
                      (-6.31,.44,.692),(.5,1.52,1.001),(1.527,4.183,1.514),
                      (2.916,5.26,2.302),(4.18,5.26,1.09),(5.269,6.79,1.71)]:
            Q.path([skin(x,t,s,.002) for x in ranged(u,v,25)],.0024,seam,5)
        for x,w,t,d in [(-5.475,.58,1.17,.42),(-4.63,.62,1.24,.48),(-3.923,.401,1.103,.64),
            (-2.224,.255,1.25,.332),(-1.042,.523,.176,.541),(-.344,.64,1.06,.531),
            (.77,.59,.151,.5),(1.705,.302,1.12,.349),(2.29,.732,1.633,.531),
            (3.167,.763,1.629,.51),(3.687,.203,1.1,.285),(4.32,.415,1.214,.707),
            (4.942,.238,1.225,.825)]:
            g=C if x<-3 else Q
            outline=[(x,t+.041),(x+.033,t),(x+w-.036,t),(x+w,t+.051),(x+w,t+d-.051),(x+w-.03,t+d),
                     (x+.036,t+d),(x,t+d-.046),(x,t+.041)]
            points=[]
            for p,q in zip(outline,outline[1:]):
                points.extend([skin(mix(p[0],q[0],u),mix(p[1],q[1],u),s,.003) for u in (0,.2,.4,.6,.8)])
            g.path(points+[points[0]],.0034,seam,6)
            for tx in (x+.053,x+w-.053):
                for tt in (t+.073,t+d-.073):
                    g.rod(skin(tx,tt,s,-.002),skin(tx,tt,s,.005),.008,seal,7)
        # Fine stencil blocks, rescue arrow and triangular ejection warning.
        for x,t,l in [(1.74,1.585,.211),(3.537,1.26,.185),(4.465,1.996,.225),(-2.43,1.797,.167),(.94,1.359,.225)]:
            for i in range(3):
                h=t+i*.033
                sidepanel(Q,[(x,h),(x+l*(1-.16*i),h),(x+l*(1-.16*i),h+.01),(x,h+.01)],s,ink,.008)
        sidepanel(Q,[(2.28,1.16),(2.563,1.16),(2.423,1.479)],s,ink,.007)
        sidepanel(Q,[(2.318,1.193),(2.529,1.193),(2.422,1.423)],s,mid,.012)
        sidepanel(Q,[(2.394,1.258),(2.456,1.258),(2.422,1.356)],s,ink,.016)
        sidepanel(Q,[(2.596,1.338),(2.72,1.255),(2.72,1.293),(2.988,1.293),
                     (2.988,1.375),(2.72,1.375),(2.72,1.416)],s,'yellow',.008)
        for i in range(6):
            a=2.755+i*.034
            sidepanel(Q,[(a,1.318),(a+.021,1.318),(a+.021,1.353),(a,1.353)],s,ink,.015)
        # Pressure probes and radome strip conductors.
        for t in (.798,1.789,2.48):
            Q.path([skin(x,t,s,.001) for x in ranged(5.31,6.635,17)],.003,'haze',6)
        Q.ty(4.883,s*.505,2.023,.081,.043,'steel',16)
        Q.rod((4.87,.532*s,2.023),(5.182,.615*s,1.976),.026,'steel',12,.009)
        for j in range(7):
            x=4.372+j*.041
            Q.rod(skin(x,2.023,s,.005),skin(x,2.196,s,.005),.008,seal,6)
        for x in (-6.015,-3.388):
            Q.path([skin(x,t,s,-.018) for t in ranged(.95,1.93,19)],.017,gun,10)
    Q.lathe(0,0,1.881,[(6.927,.043),(6.981,.036),(7.004,.027),(7.384,.013),(7.432,.014),(7.529,.009)],
            [radome,'steel','steel','dark','steel'],24,'X')
    # Four IFF vanes forward of the cockpit.
    for j in (-1.5,-.5,.5,1.5):
        x=4.587-abs(j)*.05;y=j*.129
        z=lerp(samples,x)[-1]-.013*j*j
        Q.box(x,y,z,.243,.035,.041,mid,.014,ry(.154))
        Q.box(x+.011,y,z+.034,.163,.022,.063,gun,.009,ry(.226))
    B.finish('F01_Airframe • variable loft',root)
    C.finish('F_EngineCover',root)
    Q.finish('F02_Panel breaks, vanes & sensors',root)


profile=spline([(1.52,.495,3.0),(1.661,.518,3.087),(1.899,.541,3.191),(2.17,.554,3.24),
                (2.514,.56,3.264),(2.805,.558,3.242),(3.099,.546,3.19),(3.37,.527,3.111),
                (3.68,.502,2.987),(3.97,.487,2.82),(4.18,.483,2.651)],6)
def bubble(x,a,delta=0):
    w,h=lerp(profile,x)
    y=(.487+(w-.487)*min(1,cos(a)*3.1)+delta)*sin(a)
    return (x,y,2.58+(h-2.58+delta)*cos(a))
def canopy(root):
    loc=(1.52,0,2.997)
    hinge=node('F_Canopy',root,loc)
    A=Parts(); B=Parts(); C=Parts()
    patch(A,[[bubble(x,a) for a in ranged(-pi/2,pi/2,44)] for x,w,h in profile],'tint',True,True)
    for x,w in [(1.52,.038),(1.584,.017),(4.163,.015)]:
        patch(B,[[bubble(u,a,.006) for a in ranged(-pi/2,pi/2,44)] for u in (x,x+w)],gun,True,True)
        B.path([bubble(x,a,.005) for a in ranged(-pi/2,pi/2,37)],.009,seal)
    B.path([bubble(1.563,a,-.009) for a in ranged(-pi/2,pi/2,30)],.013,'dark')
    for s in (-1,1):
        for t,w,c in [(1.478,.013,seal),(1.503,.018,tape),(1.547,.027,gun)]:
            B.path([bubble(x,t*s,.003) for x,u,v in profile],w,c,8)
        C.box(2.835,.485*s,2.568,2.685,.068,.049,gun,.018)
        C.box(2.835,.475*s,2.592,2.699,.051,.011,seal,.013)
        B.box(2.845,s*.478,2.611,2.641,.051,.042,gun,.011)
        B.box(2.841,s*.451,2.613,2.637,.013,.038,'seat',.004)
        for x in (1.658,2.193,2.831,3.48,4.035):
            B.box(x,.452*s,2.591,.064,.023,.052,'steel',.007)
            C.box(x,.457*s,2.563,.136,.041,.028,'steel',.005)
            B.ty(x,s*.441,2.611,.019,.009,seal,6)
        for i in range(25):
            x=1.645+i*.101
            B.ty(x,.51*s,2.613,.008,.005,'steel',7)
        B.path([(1.796,s*.416,2.62),(1.832,s*.407,2.717),(1.871,s*.407,2.745),
                (2.032,s*.405,2.745),(2.083,s*.411,2.697),(2.105,s*.417,2.62)],.01,'seat')
    # Pressure bulkheads seal the cockpit from the avionics bays.
    for x in (1.521,4.18):
        h=3.001 if x<2 else 2.651
        p=[(x,-.484,2.558),(x,.484,2.558)]+[(x,.484*cos(a),2.58+(h-2.58)*sin(a)) for a in ranged(0,pi,30)]
        plate(C,p,'seat',x>2)
    C.ty(1.514,0,2.992,.226,.025,gun)
    B.ty(1.52,0,2.999,.122,.028,'steel')
    A.finish('F03_Canopy transparency',hinge,offset=loc)
    B.finish('F04_Frame, latches and seals',hinge,offset=loc)
    C.finish('F05_Longeron and canopy sill',root)

def chin(root):
    # Rounded D inlet under a narrow boundary-layer splitter.
    B=Parts()
    def duct(x,w,h,z,slope=0):
        row=[]
        for i in range(68):
            a=tau*i/68
            y=w*copysign(abs(cos(a))**.77,cos(a))
            dz=h*(.48 if sin(a)>=0 else 1)*copysign(abs(sin(a))**(.47 if sin(a)>=0 else .91),sin(a))
            row.append((x+dz*slope,y,z+dz))
        return row
    shell=[(-1.431,.793,.548,1.552),(-.286,.819,.549,1.535),(.475,.779,.55,1.515),
           (1.298,.751,.532,1.494),(2.16,.713,.502,1.465),(2.684,.673,.459,1.417,.103),
           (2.959,.65,.438,1.391,.224),(3.079,.636,.427,1.381,.293),
           (3.117,.62,.414,1.379,.303),(3.132,.607,.394,1.376,.314),
           (3.126,.585,.371,1.375,.312),(3.097,.574,.366,1.375,.303),
           (2.992,.567,.361,1.381,.239),(2.932,.561,.352,1.396,.19),
           (2.864,.561,.343,1.415,.063),(2.796,.552,.334,1.427), (2.733,.544,.329,1.433)]
    B.loft([duct(*r) for r in shell],[belly]*7+[mid,mid,seal,pale,wall,radome,seam,seal,'black'],False,True)
    # Shadow baffle ahead of the nose well. The S-duct turns up behind this lip.
    plate(B,duct(2.728,.546,.331,1.433),'black')
    for row in (shell[5],shell[6]):
        ring=duct(*row); B.path(ring+[ring[0]],.0037,seam,6)
    B.box(2.355,0,1.626,1.413,.957,.048,belly,.141,ry(-.003))
    B.box(2.364,0,1.627,1.293,.192,.138,mid,.025)
    B.box(2.786,0,1.623,.521,.061,.065,mid,.027)
    for s in (-1,1):
        B.rod((2.861,.323*s,1.581),(2.949,.365*s,1.643),.019,mid,8)
        B.path([(2.784,.673*s,1.39),(2.298,.712*s,1.417),(1.31,.752*s,1.445),
                (.477,.78*s,1.463)],.004,seam,6)
        B.box(2.454,.714*s,1.361,.262,.023,.083,mid,.01,rz(-s*.059))
        B.box(2.457,.729*s,1.367,.231,.012,.037,lowviz,.006,rz(-s*.059))
        B.box(2.304,.726*s,1.389,.079,.052,.054,seal,.02)
        B.ty(2.302,.753*s,1.392,.019,.021,'ledRed' if s==1 else 'ledGreen')
        for j in range(9):
            x=1.771+.04*j
            B.rod((x,.725*s,1.338),(x+.025,.71*s,1.225),.0075,seal,6)
    B.finish('F06_Chin inlet, splitter & duct',root)


def naca(t):
    t=max(0,min(t,1))
    return 2*5*(.2969*sqrt(t)-.126*t-.3516*t*t+.2843*t**3-.1015*t**4)
def wing_xy(y):
    u=(y-1.20)/3.695
    return .539-2.787*u,-3.307+.028*u,2.054-.039*u,.132-.09*u
def wp(y,u,s,up=1,d=0):
    front,rear,z,r=wing_xy(y)
    x=mix(front,-2.785,u)
    t=(x-front)/(rear-front)
    return (x,y*s,z+up*(naca(t)*r+d))
def wingSurface(x,y,d=.004):
    f,r,z,h=wing_xy(abs(y))
    return (x,y,z+naca((x-f)/(r-f))*h+d)
def markings(B,s):
    # Dark low-visibility star-and-bars, conformed to the upper or lower skin.
    X=-2.146;Y=s*3.268
    def plane(x,y,h):
        x,y,Z=wingSurface(x+X,y+Y,h)
        return (x,y,Z if s==1 else 2*wing_xy(abs(y))[2]-Z)
    def triangle_fan(p,c,h):
        o=plane(0,0,h)
        for a,b in zip(p,p[1:]+p[:1]):
            plate(B,[o,plane(*a,h),plane(*b,h)],c,s==-1)
    def disk(r,c,h):
        triangle_fan([(r*cos(tau*j/40),r*sin(tau*j/40)) for j in range(40)],c,h)
    c=gun if s==1 else belly
    disk(.313,ink,.006)
    for t in (-1,1):
        for x1,x2,y1,y2,k,h in [(-.117,.117,.246,.61,ink,.006),(-.084,.084,.284,.577,c,.008),(-.025,.025,.295,.58,ink,.01)]:
            p=[(x1,y1*t),(x2,y1*t),(x2,y2*t),(x1,y2*t)]
            plate(B,[plane(x,y,h) for x,y in p],k,s*t<0)
    triangle_fan([((.289 if i%2==0 else .115)*cos(tau*i/10),(.289 if i%2==0 else .115)*sin(tau*i/10)) for i in range(10)],c,.012)

def wings(root):
    for s,code in ((1,'L'),(-1,'R')):
        B=Parts(); C=Parts(); F=Parts(); I=Parts()
        # Long, thin leading edge root extensions with radiused shoulders.
        chines=spline([(-5.97,1.062,1.979,.05),(-5.752,1.125,1.992,.086),(-4.871,1.137,2.012,.12),
            (-3.95,1.154,2.03,.139),(-3.35,1.216,2.05,.166),(-2.546,1.269,2.059,.201),
            (-1.281,1.343,2.074,.229),(-.096,1.404,2.088,.198),(.478,1.287,2.095,.142),
            (1.362,1.054,2.113,.097),(2.127,.867,2.112,.065),(2.82,.715,2.094,.042),
            (3.49,.59,2.076,.024)],4)
        rows=[]
        for x,y,z,h in chines:
            inside=lerp(samples,x)[0]*.65
            row=[]
            for a in ranged(-pi/2,pi/2,18):
                row.append((x,s*(inside+(y-inside)*cos(a)),z+h*sin(a)))
            rows.append(row)
        patch(B,rows,lambda i,j:gun if j>8 else belly,True,s<0)
        B.path([(x,y*s,z) for x,y,z,h in chines[-17:]],.006,mid)
        for X in (-5.715,-4.992,-4.2,-3.659,-3.326,.403,.72,1.257,1.792,2.229):
            w,z,h=lerp(chines,X); inn=lerp(samples,X)[0]*.65
            B.path([(X,(inn+(w-inn)*cos(a))*s,z+h*sin(a)) for a in ranged(-.059,1.5,17)],.003,seam,6)
        # Internal ribs follow the true section thickness. The upper skin can lift off.
        stations=[1.039,1.248]+[1.454+i*.304 for i in range(11)]+[4.693,4.895]
        for u,v,n in [(0,.126,9),(.126,.943,13),(.943,1,2)]:
            us=ranged(u,v,n)
            if u==0:us=[v*(j/n)**2 for j in range(n+1)]
            for j,(y,Y) in enumerate(zip(stations,stations[1:])):
                for sign in (-1,1):
                    opens=(sign==1 and u==.126 and 2<=j<12)
                    mesh=C if opens else B
                    patch(mesh,[[wp(d,t,s,sign) for t in us] for d in (y,Y)],
                        gun if sign==1 else belly,True,sign*s>0)
        # Hinge cove and the tip portions immediately outboard of the flaperon.
        patch(B,[[wp(y,1,s,sign) for sign in (1,-1)] for y in stations],seam,False,s>0)
        for y,Y,A in [(1.047,1.337,B),(1.354,4.472,F),(4.487,4.889,B)]:
            frames=[]
            for d in ranged(y,Y,8):
                x0,x1,z,h=wing_xy(d)
                def part(t,p):
                    x=mix(-2.797,x1,t); w=h*naca((x-x0)/(x1-x0))+.001
                    return (x,s*d,z+p*w)
                # xz polygon extruded along the span.
                frame=[part(t,1) for t in ranged(0,1,5)]+[part(t,-1) for t in ranged(1,0,5)]
                frames.append(frame[::-1] if s>0 else frame)
            A.loft(frames,gun,True,False)
            for d in ranged(y+.031,Y-.031,2 if A==B else 7):
                x0,x1,z,h=wing_xy(d)
                A.path([wingSurface(x,s*d,.0025) for x in ranged(-2.83,x1+.026,5)],.0028,seam,5)
                if A==F:
                    A.ty(-2.79,d*s,z,.114,.025,seal)
                    A.ty(-2.79,d*s,z,.085,.029,mid)
        # Slat edges, service doors, bolt lines and no-step walkways.
        for u in (.126,.943,.998):
            B.path([wp(y,u,s,1,.002) for y in ranged(1.26,4.881,28)],.004,seam,6)
        for j,y in enumerate(stations[2:-1]):
            g=C if j<10 else B
            for u,v in [(0,.126),(.126,.943),(.943,1)]:
                if (j%3 and u==0) or (j%2 and u==.126): continue
                h=g if u==.126 else B
                h.path([wp(y,t,s,1,.002) for t in ranged(u,v,16)],.0026,seam,5)
            if j>=10:continue
            for t in ranged(.157,.916,14):
                q=V(wp(y+.019,t,s,1,.0027))
                C.tz(*q,.003,.0063,seam,7)
        for t in (.233,.537,.861):
            C.path([wp(y,t,s,1,.002) for y in ranged(1.463,4.477,26)],.0021,seam,5)
        for j,y in enumerate((1.669,2.143,2.751,3.967,4.271)):
            t=.561 if j%2 else .338
            for r,c,h in [(.081,seam,.004),(.074,gun,.006),(.023,mid,.009)]:
                x,y0,z=wp(y,t,s)
                plate(C,[wingSurface(x+r*cos(a),y0+r*sin(a),h) for a in ranged(0,tau*19/20,19)],c)
        for index,y in enumerate((1.478,2.049,2.653,3.261,3.869)):
            for j in range(3):
                a=.177+j*.031
                C.path([wp(y+.057,a,s,1,.004),wp(y+.201,a,s,1,.004)],.005,mid,5)
        # Walkway boundary around the inboard skin.
        C.path([wp(1.491,.904,s,1,.004),wp(1.491,.708,s,1,.004),wp(1.497,.402,s,1,.004),
                wp(1.5,.186,s,1,.004),wp(1.927,.183,s,1,.004),wp(2.091,.178,s,1,.004)],.008,mid,6)
        markings(C if s==1 else B,s)
        for j,y in enumerate(stations[2:13]):
            for u in (.148,.417,.712,.924):
                I.box(*wp(y,u,s,0),.026,.039,.058,zinc,.003)
            # Rib web with oval lightening holes, and upper and lower flanges.
            for t,v in zip((.126,.26,.405,.535,.665,.791),(.26,.405,.535,.665,.791,.943)):
                a=V(wp(y,t,s,0)); b=V(wp(y,v,s,0))
                ha=wp(y,t,s)[2]-a.z; hb=wp(y,v,s)[2]-b.z
                h=min(ha,hb)*.77
                for sign in (-1,1):
                    p=a+V((0,0,sign*ha*.827)); q=b+V((0,0,sign*hb*.827))
                    I.beam(p,q,.034,.008,zinc)
                # Ring between a rectangular web and a circular cutout.
                rows=[]
                for k in (0,1):
                    row=[]
                    for a1 in ranged(0,tau,16):
                        rmax=max(abs(cos(a1)),abs(sin(a1)))
                        dx=.5*cos(a1)/rmax if k==0 else .278*cos(a1)
                        dz=sin(a1)/rmax if k==0 else .66*sin(a1)
                        row.append(a.lerp(b,.5+dx)+V((0,0,h*dz)))
                    rows.append(row)
                patch(I,rows,zinc,False,s<0)
                I.path(rows[1],.0038,'frame',6)
        for i,u in enumerate((.135,.417,.712,.938)):
            for y,Y in zip(stations[2:12],stations[3:13]):
                p=V(wp(y,u,s,0)); q=V(wp(Y,u,s,0))
                h=(wp(Y,u,s)[2]-q.z)*1.64
                I.beam(p,q,.016,h,zinc)
                for sign in (-1,1):
                    I.beam(p+V((0,0,h*.5*sign)),q+V((0,0,h*.5*sign)),.031,.007,'frame')
        for i,u in enumerate((.347,.372,.597,.623,.829)):
            I.path([wp(y,u,s,-.251) for y in stations[2:13]],.009 if i<2 else .007,
                   [brass,'steel','dial','steel','blue'][i],8)
        for y in (1.77,2.378,3.291,3.901):
            for u in (.571,.806):
                I.box(*wp(y+.103,u,s,0),.111,.136,.054,seal,.012)
                I.box(*wp(y+.103,u,s,.331),.089,.119,.021,mid,.006)
        # Wingtip launch rail, left empty. Slender static wicks sit on the trailing edge.
        y=4.907*s; z=2.017
        B.box(-2.478,y,z,1.826,.112,.111,mid,.035)
        B.box(-2.622,y,z-.047,1.513,.139,.035,seam,.01)
        B.box(-2.609,y+.054*s,z,1.47,.029,.031,seal,.006)
        B.rod((-1.574,y,z),(-1.398,y,z),.061,mid,12,.026)
        B.ty(-1.726,4.968*s,z,.025,.032,'ledRed' if s==1 else 'ledGreen',16)
        for d in (4.619,4.818):
            B.rod((-3.26,d*s,2.015),(-3.475,d*s,2.01),.007,seal,8,.004)
        B.finish('F10_Wing and leading edge '+code,root)
        C.finish('F_WingCover_'+code,root)
        I.finish('F11_Spars, ribs & lines '+code,root)
        pivot('F_Flap_'+code,root,(-2.791,2.913*s,2.035),F)


def lettering(B,name,x,z,s,width,height,depth,c):
    # Convert a local vector typeface to triangles once. No font dependency at runtime.
    data=bpy.data.curves.new('Stencil','FONT')
    data.body=name; data.align_x='CENTER'; data.align_y='CENTER'
    data.space_character=1.085; data.resolution_u=5
    obj=bpy.data.objects.new('Stencil',data);bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.update()
    evalobj=obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh=evalobj.to_mesh()
    xx=[v.co.x for v in mesh.vertices]; yy=[v.co.y for v in mesh.vertices]
    if xx and yy:
        xc=(max(xx)+min(xx))/2; zc=(max(yy)+min(yy))/2
        dx=width/(max(xx)-min(xx)); dz=height/(max(yy)-min(yy))
        start=len(B.v)
        for u,v in zip(xx,yy):
            X=x-s*(u-xc)*dx; Z=z+(v-zc)*dz
            B.v.append((X,s*depth(X,Z),Z))
        for face in mesh.polygons:B.face(tuple(start+i for i in face.vertices),c)
    evalobj.to_mesh_clear();bpy.data.objects.remove(obj,do_unlink=True);bpy.data.curves.remove(data)

def tail(root):
    B=Parts(); F=Parts(); R=Parts()
    # Tail base fairing, fairlead and two swept ventral fins.
    spine=[(-6.489,.165,2.793),(-6.16,.207,2.868),(-5.73,.23,2.89),(-4.64,.254,2.896),
            (-4.033,.231,2.875),(-3.391,.185,2.857),(-2.98,.146,2.839),(-2.465,.072,2.785)]
    rows=[]
    for x,w,z in spline(spine,4):
        b=2.436 if x<-5.991 else 2.536
        rows.append([(x,y*w,h) for y,h in [(1,b),(.947,z-.077),(.688,z-.017),
                      (.524,z),(-.524,z),(-.688,z-.017),(-.947,z-.077),(-1,b)]])
    B.loft(rows,gun,True,False)
    B.tx(-6.506,0,2.705,.113,.083,seal,20)
    B.tx(-6.573,0,2.705,.035,.062,mid,20)
    B.tx(-6.596,0,2.705,.022,.039,'lamp',20)
    for s,k in ((1,'L'),(-1,'R')):
        B.box(-5.48,.244*s,2.768,.784,.024,.071,seal,.008)
        B.box(-5.48,.26*s,2.768,.738,.012,.043,lowviz,.009)
        for j in range(5):B.box(-5.721+.119*j,.269*s,2.768,.006,.009,.047,seal)
        for x in (-6.081,-5.948,-4.93,-4.043,-3.507):
            y,z=lerp(spine,x);B.path([(x,s*y,2.611),(x,.948*y*s,z-.071),(x,.64*y*s,z-.012),(x,0,z)],.004,seam)
        def ventral(y):
            return [(x,s*(y+.349*(1.395-z)),z) for x,z in [(-4.684,1.417),(-4.678,1.159),(-3.667,.872),(-3.512,.883),(-3.009,1.445)]]
        v=[ventral(.574),ventral(.648)]
        B.loft(v if s<0 else v[::-1],belly)
        B.rod((-4.649,.72*s,1.161),(-3.681,.823*s,.879),.014,mid,8)
        # Hinged speed-brake fairing between stabilator and tailpipe.
        p=[(-6.488,.773),(-5.504,.739),(-5.54,1.127),(-6.397,1.127),(-6.488,1.069)]
        for up in (-1,1):
            def row(h):
                return [(x,y*s,1.986+up*h*(.65+(x+6.488)*.39)) for x,y in p]
            q=[row(.006),row(.095)]
            B.loft(q if up*s>0 else q[::-1],gun if up>0 else mid)
        B.box(-6.033,.945*s,1.986,.815,.311,.014,seal)
        for i in range(2):
            y=(.81+.249*i)*s
            B.tx(-5.696,y,2.075,.339,.028,mid,10)
        # One-piece differential stabilators, with clipped tip and drooped span.
        T=Parts(); frames=[]
        outlines=[(1.046,-4.274,-6.458),(1.263,-4.446,-6.689),(2.613,-5.562,-6.697),(2.827,-5.742,-6.49)]
        for y,front,rear in outlines:
            z=1.978-.086*(y-1.046)
            def pt(t,sign):
                return (mix(front,rear,t),y*s,z+sign*(naca(t)*(.082-.018*(y-1.046))+.002))
            ts=[.0,.014,.038,.083,.151,.24,.38,.527,.694,.835,.953,1]
            row=[pt(t,1) for t in ts]+[pt(t,-1) for t in reversed(ts)]
            frames.append(row[::-1] if s>0 else row)
        T.loft(frames,gun,True,True)
        def hp(y,t):
            f,r=lerp(outlines,y)
            return (mix(f,r,t),y*s,1.978-.086*(y-1.046)+naca(t)*(.082-.018*(y-1.046))+.003)
        for t in (.124,.799):
            T.path([hp(y,t) for y in ranged(1.054,2.816,24)],.0038,seam,6)
        for y in (1.307,2.577):
            T.path([hp(y,t) for t in ranged(.026,.972,20)],.0037,seam,6)
        T.ty(-5.428,1.106*s,1.981,.342,.057,'steel',18)
        for y in (2.48,2.612):
            a=V(hp(y,1));T.rod(a,a+V((-.175,0,-.012)),.007,seal,8,.003)
        pivot('F_Stab_'+k,root,(-5.428,1.089*s,1.981),T)
    # The hinge leans aft. A stationary basis keeps the rudder animator a single Z rotation.
    z0=2.842; high=4.981; slope=.671
    def hinge(z):return -5.486-(z-z0)*slope
    def lead(z):return -3.844-(z-z0)*1.046
    def width(z):return .083-.015*(z-z0)
    contour=[]
    for z in (z0,2.952,3.231,3.789,4.697,4.895,high):
        xh=hinge(z); xf=lead(z); w=width(z)
        contour.append([(x,y*w,z) for x,y in [(xh,-.83),(xh+.154,-1),(xf-.115,-1),(xf-.023,-.661),(xf,-.18),
                       (xf,.18),(xf-.023,.661),(xf-.115,1),(xh+.154,1),(xh,.83)]])
    F.loft(contour,mid,True,False)
    aft=[]
    for z in (z0+.042,3.516,4.121,4.86,high-.013):
        x=hinge(z)-.014; w=width(z)*.839
        aft.append([(x,y*w,z) for x,y in [(x-.543,-.18),(x-.143,-.815),(x,-1),(x,1),(x-.143,.815),(x-.543,.18)]])
    R.loft(aft,mid)
    for s in (-1,1):
        for u in (-.201,-.393):
            R.path([(hinge(z)+u,width(z)*(.968+u)*s,z) for z in ranged(3.025,4.813,7)],.004,seam,6)
        for z in (2.953,3.721,4.493,4.851):
            R.rod((hinge(z)-.029,s*width(z)*.81,z),(hinge(z)-.093,s*width(z)*.806,z+.095),.011,blade,8)
            F.path([(hinge(z)+.051,width(z)*s,z),(lead(z)-.118,width(z)*s,z)],.004,seam,6)
        for z in (3.081,3.385,3.698,4.082,4.541):
            R.rod((hinge(z)-.539,0,z),(hinge(z)-.682,0,z),.006,seal,7,.003)
        def faceY(x,z):return width(z)+.0046
        def onfin(p,c,off=.002):
            plate(F,[(x,s*(width(z)+off),z) for x,z in p],c,s>0)
        for a,b,c in ((4.663,4.686,ink),(4.694,4.858,'blue'),(4.86,4.884,ink)):
            onfin([(hinge(a)+.079,a),(lead(a)-.069,a),(lead(b)-.069,b),(hinge(b)+.079,b)],c,.004)
        lettering(F,'SW',-5.862,4.132,s,.711,.385,faceY,ink)
        lettering(F,'042',-5.288-.168*s,3.459,s,.595,.266,faceY,ink)
        lettering(F,'AF',-5.288+.292*s,3.543,s,.189,.094,faceY,ink)
        lettering(F,'94',-5.288+.292*s,3.411,s,.186,.109,faceY,ink)
        lettering(F,'SHAW',-6.279,4.773,s,.505,.079,lambda x,z:width(z)+.007,'white')
        F.path([(lead(z)-.14,width(z)*s,z) for z in ranged(2.914,4.96,9)],.0048,seam,7)
        for i in range(9):
            x=-4.423-i*.049
            B.ty(x,.255*s,2.794,.013,.01,seal,6)
    F.box(-6.776,0,5.011,1.411,.133,.078,gun,.044)
    F.tx(-6.823,0,5.04,1.273,.046,mid,16)
    F.tx(-7.427,0,5.019,.134,.043,seal,16)
    F.tx(-7.489,0,5.019,.023,.029,'lamp',14)
    F.tx(-6.02,0,5.003,.132,.041,mid,12)
    B.finish('F20_Aft fairings and airbrakes',root)
    F.finish('F21_Fin • 20 FW',root)
    loc=(-5.486,0,z0)
    basis=node('F_RudderHinge',root,loc);basis.rotation_euler.y=-atan2(slope,1)
    ctrl=node('F_Rudder',basis)
    o=R.finish('F22_Balanced rudder',ctrl,offset=loc)
    o.rotation_euler.y=atan2(slope,1)


def engine(root):
    """Visible fan and spool, split accessory shell and overlapping nozzle leaves."""
    B=Parts(); C=Parts(); T=Parts()
    z=1.963
    def circ(x,r,a):return V((x,r*cos(a),z+r*sin(a)))
    def spin(p,c,n=64,cap=True):B.lathe(0,0,z,p,c,n,'X',cap)
    def chamber(p,a,b,c,n=52):
        patch(B,[[circ(x,r,t) for t in ranged(a,b,n)] for x,r in p],c,True)
    # Exposed high- and low-pressure sections are layered beneath port/starboard engine doors.
    spin([(-6.409,.538),(-6.223,.566),(-6.051,.57),(-5.92,.556),(-5.731,.532),
          (-5.66,.51),(-5.126,.507),(-5.05,.454),(-4.86,.439),(-4.78,.361),
          (-4.507,.357),(-4.352,.319),(-4.302,.162),(-3.356,.165),(-3.247,.25)],
          [ti,burn,ti,burn,blade,burn,ti,burn,blade,ti,brass,ti,seal,blade])
    chamber([(-4.99,.482),(-4.74,.478),(-4.497,.469),(-4.32,.461),
             (-3.89,.517),(-3.441,.563),(-3.331,.588)],2.474,tau+.319,blade)
    chamber([(-4.987,.486),(-4.341,.474),(-3.809,.523),(-3.348,.596)],1.226,1.984,burn,15)
    for x,r,h in [(-6.222,.572,.047),(-6.082,.585,.031),(-5.908,.555,.037),
            (-5.601,.526,.071),(-5.164,.525,.038),(-5.034,.481,.025),
            (-4.824,.47,.022),(-4.394,.465,.037),(-4.314,.473,.035),
            (-4.015,.515,.031),(-3.737,.555,.036),(-3.529,.578,.037),(-3.372,.607,.052)]:
        spin([(x-h/2,r-.019),(x-h*.35,r),(x+h*.35,r),(x+h*.5,r-.019),
              (x+h*.5,r-.039),(x-h*.5,r-.039),(x-h*.5,r-.019)],['steel',ti,'steel',seal,burn,seal],48,False)
        for i in range(12):
            a=(i+.5)*pi/12
            B.rod(circ(x,r,a),circ(x,r+.014,a),.009,'steel',6)
    def blades(x,r0,r,number,offset=0,depth=.056,twist=.117):
        T.tx(x,0,z,depth*.95,r0+.018,blade,40)
        T.tx(x,0,z,depth*.7,r0+.022,ti,40)
        for i in range(number):
            a=(i+offset)*tau/number
            fins=[]
            for t in (0,.56,1):
                radius=mix(r0,r,t)
                theta=a-twist*t+.011*t*t
                da=(.29-.08*t)*tau/number
                dx=depth*(.51-.23*t)
                row=[circ(x+h*dx,radius,theta+k*da) for h,k in [(-1,-1.13),(.15,-.28),(1,.86),(.92,1.1),(-.117,.189),(-1,-.87)]]
                fins.append(row[::-1])
            T.loft(fins,'steel' if i%3 else blade)
    for i in range(7):
        blades(-3.455-.127*i,.213+.011*i,.547-.017*i,26+2*i,.4*i,.082,.099)
        if i<6:
            x=-3.521-.127*i; r=.541-.017*i
            for k in range(15):
                a=(k+.3*i)*pi/15
                B.beam(circ(x,.258+.009*i,a),circ(x+.026,r,a+.082),.018,.029,brass if i==5 else blade)
    # Combustor cans and fuel distribution ring.
    for j in range(21):
        a=tau*j/21
        p=circ(-4.762,.382,a); q=circ(-4.434,.367,a)
        B.rod(p,q,.053,ti if j%2 else brass,14,.049)
        B.rod(p,circ(-4.728,.38,a),.057,blade,12)
        B.rod(q,circ(-4.467,.369,a),.054,blade,12)
        B.path([circ(-4.596,.424,a),circ(-4.59,.451,a),circ(-4.555,.455,a+.026),circ(-4.435,.443,a+.03)],.008,'steel')
    for x,r in [(-4.798,.447),(-4.542,.448),(-4.481,.452),(-4.369,.456)]:
        B.path([circ(x,r,a) for a in ranged(0,tau,48)],.008,brass,8)
    for s in (-1,1):
        def polar(x,r,a):return circ(x,r,a if s>0 else pi-a)
        for k in range(7):
            a=.305+.103*k
            n=[polar(x,r,a+d) for x,r,d in [(-5.933,.577,0),(-5.79,.562,0),(-5.703,.542,.042),
                     (-5.26,.551,.042),(-5.013,.506,.023),(-4.887,.51,.01),(-4.606,.493,-.052)]]
            B.path(n,.011 if k%2 else .016,[ti,'steel',brass,blade][k%4],8)
            for i in (1,3,5):B.rod(n[i],n[i].lerp(n[i+1],.19),.019,'steel',8)
        for j in range(4):
            a=.282+j*.079
            B.path([polar(-4.822,.504,a),polar(-4.464,.487,a),polar(-4.184,.519,a-.091),
                    polar(-3.775,.603,a-.108),polar(-3.449,.625,a-.067)],.009,brass if j%2 else 'steel')
        for x in (-5.694,-5.033,-4.352,-3.659):
            # Airframe ring frames visible in the open bay.
            B.path([skin(x,t,s,-.032) for t in ranged(.931,1.954,24)],.019,zinc,9)
            B.path([skin(x-.014,t,s,-.052) for t in ranged(.949,1.947,24)],.008,'frame')
            for t in (1.08,1.298,1.51,1.693,1.862):
                B.rod(skin(x,t,s,-.053),skin(x,t,s,-.016),.009,'steel',6)
        for t in (1.012,1.86):
            B.path([skin(x,t,s,-.023) for x in ranged(-6.028,-3.369,24)],.02,zinc)
        for x in (-5.444,-5.286):
            B.box(x,s*.448,2.262,.121,.118,.151,blade,.016,rotX(s*.64))
            B.tx(x,s*.47,2.287,.142,.025,brass,10)
    # Rear nozzle collar, flameholder and shaded throat. Petals are separate tapered solids.
    C.lathe(0,0,z,[(-7.081,.428),(-7.023,.459),(-6.742,.499),(-6.604,.535),
                    (-6.531,.549),(-6.492,.574),(-6.424,.59),(-6.374,.6),(-6.206,.593)],
             [burn,burn,ti,blade,'steel',burn,blade,ti],72,'X',False)
    C.lathe(0,0,z,[(-6.451,.395),(-6.704,.399),(-7.042,.405),(-7.082,.407),(-7.082,.43)],
             ['black',burn,'steel',burn],72,'X',False)
    C.tx(-6.423,0,z,.019,.424,'black',48)
    blades(-6.48,.078,.374,35,0,.045,.202)
    T.rod((-6.518,0,z),(-6.472,0,z),.059,burn,28,.105)
    for rr in (.164,.295,.386):
        C.path([circ(-6.655,rr,a) for a in ranged(0,tau,52)],.008,burn,9)
    for i in range(9):
        a=tau*i/9
        C.rod(circ(-6.613,.05,a),circ(-6.671,.403,a+.056),.008,ti,8)
    for i in range(18):
        a=tau*i/18
        rows=[]
        for x,r,da in [(-7.096,.443,.146),(-7.008,.474,.164),(-6.654,.538,.166),(-6.526,.568,.161)]:
            rows.append([circ(x,r,t) for t in ranged(a-da,a+da,4)]+[circ(x,r-.014,t) for t in ranged(a+da,a-da,4)])
        C.loft(rows,[ti if i%3 else blade,burn if i%4==0 else ti,blade],True,False)
        C.path([circ(x,r,a+.134) for x,r in [(-7.075,.452),(-7.009,.479),(-6.672,.541),(-6.538,.568)]],.0052,seal,6)
        C.beam(circ(-6.745,.526,a),circ(-6.49,.584,a),.037,.018,burn)
        C.rod(circ(-6.559,.563,a),circ(-6.559,.591,a),.017,'steel',7)
        C.path([circ(-6.473,.583,a-.104),circ(-6.381,.599,a-.078),circ(-6.292,.599,a-.065)],.008,seal)
        C.rod(circ(-7.032,.399,a),circ(-6.688,.396,a+.029),.007,ti,7)
    B.finish('F30_Core, plumbing & engine mounts',root)
    C.finish('F31_Exhaust petals and afterburner liner',root)
    pivot('F_Fan',root,(-4.121,0,z),T)


def wheel(root,k,center,r,w):
    """Wheel origin at axle. A positive local Y turn corresponds to forward travel."""
    B=Parts()
    def turn(p,c,n=40):
        rows=[[(R*cos(a),u,-R*sin(a)) for a in (tau*i/n for i in range(n))] for u,R in p]
        B.loft(rows,c,False,True)
    a=w*.5; b=r*.568
    p=[(-a*.704,b*.929),(-a*.91,b),(-a*1.036,r*.655),(-a*1.062,r*.758),
       (-a*1.04,r*.863),(-a*.922,r*.941),(-a*.736,r*.985),(-a*.56,r*.999)]
    for j in (-.44,-.145,.145,.44):
        p.extend([((j-.04)*a,r),((j-.027)*a,r-.009),((j+.027)*a,r-.009),((j+.04)*a,r)])
    p+= [(-x,y) for x,y in reversed(p[:8])]+[p[0]]
    turn(p,'tire',52)
    B.ty(0,0,0,w*1.876/2,b*1.008,gear,40)
    for s in (-1,1):
        for ra,dep,matkey in [(.991,.979,gear),(.849,.989,seal),(.804,1.005,gear),
                         (.473,1.083,'steel'),(.353,1.151,gear),(.189,1.201,blade)]:
            B.ty(0,a*dep*s,0,.02,ra*b,matkey,32)
        for j in range(10 if k!='N' else 8):
            t=tau*j/(10 if k!='N' else 8)
            x=b*cos(t); z=b*sin(t)
            B.ty(x*.645,s*a*1.026,z*.645,.022,b*.105,blade,12)
            B.ty(x*.643,s*a*1.047,z*.643,.021,b*.076,seal,12)
            B.ty(x*.396,s*a*1.136,z*.396,.017,b*.041,'dark',6)
            B.ty(x*.887,s*a*.992,z*.887,.016,b*.034,ti,6)
            if j in (2,7):
                B.box(r*.78*cos(t),1.065*s*a,r*.78*sin(t),.012,.004,r*.15,mid,rot=ry(-t))
        B.ty(.63*b,s*a*1.147,0,.035,b*.044,seal,8)
    return B.finish('F_Wheel_'+k,root,center)

def gearset(root):
    S=Parts()
    # Gear wells use recessed dark liners and fixed structural rails.
    for s in (-1,1):
        rows=[]
        for x,m in [(-2.386,.14),(-2.073,.58),(-1.807,.969),(-1.691,1),(-.225,1),
                    (-.124,.988),(.242,.581),(.638,.231),(.829,.04)]:
            row=[(x,s*(.52+(u-.52)*m),1.321+(z-1.321)*m) for u,z in [
                (.099,1.042),(.804,1.042),(.839,1.059),(.874,1.118),(.906,1.239),(.933,1.584),(.884,1.719),(.099,1.69)]]
            rows.append(row if s>0 else row[::-1])
        S.loft(rows,belly,True,True)
        for x in (-1.694,-.286):
            S.path([(x,s*y,z) for y,z in [(.822,1.047),(.847,1.061),(.881,1.118),(.91,1.239),(.923,1.381)]],.004,seam,6)
        S.path([(x,.873*s,1.113) for x in ranged(-1.693,-.226,8)],.0035,seam)
        for j in range(7):
            S.ty(-1.58+.21*j,.873*s,1.122,.014,.009,mid,7)
    for x,y,z,w,d in [(-.836,.511,1.067,1.563,.642),(-.836,-.511,1.067,1.563,.642),
                        (1.891,0,.968,1.229,.475)]:
        S.box(x,y,z,w,d,.023,seal,.056)
        S.box(x,y,z-.012,w-.049,d-.037,.019,wall,.047)
        for j in range(9):
            a=x+(j/8-.5)*(w-.124)
            S.box(a,y,z-.023,.018,d-.071,.029,gear,.005)
        for i in range(3):
            b=y+(i-1)*d*.217
            S.tx(x,b,z-.036,w-.16,.008,'steel' if i==0 else 'dark',8)
        for j in (-1,1):
            S.box(x+j*(w*.5-.074),y,z-.028,.081,d*.568,.026,blade,.008)
    S.finish('F40_Wells and hydraulic lines',root)
    for s,k in [(1,'L'),(-1,'R')]:
        base=V((-1.835,.49*s,1.379)); end=V((-1.948,1.186*s,.337))
        d=end-base
        g=node('F_Gear_'+k,root,base)
        tilt=node('F_Tuck_'+k,g)
        B=Parts()
        axis=d.normalized()
        axle=d+V((0,-.148*s,.011))
        knuckle=axle+V((.086,-.052*s,.119))
        B.ty(0,0,0,.24,.084,gear,18)
        B.ty(0,.103*s,0,.071,.095,'steel',18)
        B.rod((0,0,0),knuckle,.069,gear,20,.062)
        for i,j,r,c in [(0,.135,.091,gear),(.144,.25,.071,gear),(.283,.34,.076,wall),(.377,.412,.083,gear),
                          (.425,.603,.071,gear),(.608,.652,.083,'steel'),(.664,.861,.063,'steel'),
                          (.879,.932,.072,gear),(.957,1.01,.081,gear)]:
            B.rod(knuckle*i,knuckle*j,r,c,18)
        B.rod(knuckle,axle,.076,gear,15,.056)
        B.ty(*axle,.238,.068,gear,18)
        B.ty(*(d+V((0,-.163*s,0))),.054,.102,blade,22)
        B.ty(*(d+V((0,-.198*s,0))),.028,.081,gear,18)
        # Drag brace, scissor links, brake loop and damper.
        anchor=V((.594,-.065*s,-.022)); midpoint=V((.419,.108*s,-.366))
        B.rod(anchor,midpoint,.043,gear,14,.036)
        B.beam(midpoint,knuckle*.662,.047,.063,gear)
        B.rod(anchor,knuckle*.328,.032,blade,12)
        B.rod(anchor.lerp(knuckle*.328,.5),knuckle*.328,.023,'steel',12)
        B.ty(*midpoint,.135,.044,gear)
        B.ty(*(midpoint+V((0,.071*s,0))),.021,.027,blade,10)
        for h in (-.044,.044):
            joint=knuckle*.79+V((.168,h,-.03))
            B.beam(knuckle*.647+V((0,h,0)),joint,.031,.035,gear)
            B.beam(knuckle*.954+V((0,h,0)),joint,.031,.034,gear)
            B.ty(*joint,.043,.026,blade,8)
        for relief in (-.021,.021):
            B.path([knuckle*.09+V((-.078,relief,0)),knuckle*.443+V((-.077,relief,0)),
                    knuckle*.698+V((-.113,relief,0)),knuckle*.838+V((-.122,relief,-.033)),
                    axle+V((-.092,relief,-.008)),axle+V((-.036,relief,-.063))],.009,seal)
        B.finish('F41_Strut '+k,tilt)
        wheel(tilt,k,d,.337,.219)
        D=Parts()
        D.box(0,-.318*s,-.033,1.535,.631,.039,belly,.067)
        D.box(0,-.317*s,-.007,1.448,.584,.021,gear,.064)
        D.box(-.069,-.32*s,.009,1.146,.393,.012,wall,.054)
        for j in range(5):
            D.box(-.522+.249*j,-.317*s,.019,.025,.511,.022,gear,.007)
        for x in (-.526,.49):
            D.tx(x,0,0,.159,.026,blade,10)
            D.box(x,-.075*s,.02,.081,.179,.034,gear,.012)
        for i in range(7):
            D.tz(-.654+i*.212,-.592*s,-.054,.006,.009,seam,6)
        door=D.finish('F_Door_'+k,root,(-.836,.836*s,1.053))
        door.rotation_euler.x=radians(86*s)
    # Nose strut mounted on the roof of the centerline well.
    base=V((2.639,0,1.157)); center=V((2.389,0,.223))
    front=node('F_Gear_N',root,base); B=Parts()
    d=center-base
    foot=V((-.106,0,-.631))
    B.ty(0,0,0,.296,.062,gear,16)
    B.rod((0,0,0),foot,.051,gear,16)
    for a,b,r,c in [(.094,.288,.071,gear),(.324,.378,.065,blade),(.411,.59,.063,gear),
                      (.608,.686,.061,gear),(.695,.951,.053,'steel'),(.948,1.037,.068,gear)]:
        B.rod(foot*a,foot*b,r,c,14)
    B.rod((-.58,0,-.027),(-.347,0,-.343),.034,gear)
    B.rod((-.347,0,-.343),foot*.782,.031,gear)
    B.rod((-.417,.019,-.221),foot*.344,.021,'steel')
    B.ty(-.347,0,-.343,.114,.037,blade)
    B.ty(*foot,.268,.046,gear)
    for s in (-1,1):
        p=foot+V((0,.109*s,0)); q=d+V((0,.109*s,0))
        B.beam(p,q,.038,.065,gear)
        B.ty(*q,.064,.049,gear)
        B.ty(*(q+V((0,.035*s,0))),.027,.023,'steel',8)
        B.rod(p,p.lerp(q,.243),.044,gear,12)
    B.path([(-.064,.06,-.093),(-.088,.061,-.366),(-.176,.09,-.547),(-.188,.108,-.631),(-.258,.127,-.912)],.009,seal)
    for i in (0,1):
        x=-.009-.02*i; z=-.296-.126*i
        B.tx(x,.081,z,.132,.061,gear,20)
        B.tx(x+.066,.081,z,.028,.056,'steel',20)
        B.tx(x+.081,.081,z,.011,.045,'lamp',20)
    B.finish('F42_Nose strut and taxi lights',front)
    wheel(front,'N',d,.223,.16)
    D=Parts()
    D.box(0,.236,-.031,1.22,.466,.034,belly,.039)
    D.box(0,.235,-.007,1.167,.423,.022,gear,.042)
    D.box(0,.235,.012,.966,.273,.018,wall,.036)
    for x in (-.439,-.21,0,.21,.439):
        D.box(x,.235,.023,.018,.388,.016,gear)
    D.tx(-.382,0,0,.25,.023,blade)
    D.tx(.343,0,0,.25,.023,blade)
    door=D.finish('F_Door_N',root,(1.891,-.236,.956))
    door.rotation_euler.x=radians(-88)

def build(parent):
    colors()
    for fn in (body,chin,canopy,wings,tail,engine,gearset):
        fn(parent)
    bpy.context.view_layer.update()
    return parent
