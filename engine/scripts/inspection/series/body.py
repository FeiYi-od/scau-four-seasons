# SPDX-License-Identifier: MIT
"""Lofted shell with open wheel wells and two real front door apertures."""
from math import pi
import numpy as np
from scipy.interpolate import PchipInterpolator

from .mesh import ease, rows, xyz, norm_grid, unit, spl, angle

LEFT=-1
RIGHT=1
FRONT=-1
REAR=1
JOIN=2.018
COWL=-1.035
A=-.932
B=.293
ARCH_CENTRE=1.5
PILLAR=.333
SAMPLES=rows(np.sin(np.linspace(0,pi/2,31)),[.05,.18,.34,.45,.48,.52,.64,.7,.75,.81,.89,.95,.968,.988])
SIDE_SECTION=PchipInterpolator([0,.049,.102,.144,.21,.37,.58,.746,.817,.87,.907,.939,.967,.986,.995,1],
                               [.104,.083,.052,.044,.058,.053,.028,.011,.004,.002,.005,.012,.021,.033,.045,.061])
SIDE_RINGS=[0.,.039,.086,.118,.151,.224,.35,.488,.61,.71,.785,.835,.872,.909,.937,.962,.981,.992,1.]
FRONT_SECTION=PchipInterpolator([0.,.067,.125,.21,.355,.48,.637,.765,.834,.896,.961,1.],
                                [.071,.062,.08,.078,.048,.025,.012,0.,.001,.008,.021,.054])
REAR_SECTION=PchipInterpolator([0.,.081,.157,.269,.365,.465,.58,.755,.831,.892,.955,1.],
                               [.154,.079,.043,.003,.011,.054,.049,.023,.01,0.,.014,.041])


def leaf(side):
    return 'doorL' if side<0 else 'doorR'


def stations(z,marks):
    return [int(np.argmin(abs(z-m))) for m in marks]


class Shell:
    def __init__(self,t,s):
        self.t=t
        self.s=s
        self.c=int(t.cove)
        c=self.c
        length,width,height=s['dimensions']
        self.extent=length*.5
        self.half=width*.5
        self.top=height
        self.floor=.142+.044*c
        self.sill=s['steps'][0][1]
        self.radius=s['wheelRadius']
        self.cut=self.radius+.041+.012*c
        # The broad soft cladding of the crossover projects 4.2 mm
        # further into the well than the thin painted return on the saloon.
        self.rise=s['springTravel']-(self.cut-self.radius)+.017+.0045*c
        self.C=1.817+.101*c
        self.waist=spl([(-JOIN,.808),(-1.68,.856),(-1.42,.869),(-1.13,.856),
                        (-.78,.843),(-.2,.848),(.55,.875),(.998,.927),(1.51,.966),(1.84,.962),(JOIN,.957)])
        self.ross=spl([(-JOIN,.916),(-1.83,.948),(-1.46,.966),(-1.16,.958),
                       (-.64,.927),(-.12,.924),(.49,.936),(.907,.954),(1.35,.978),
                       (1.63,.976),(1.87,.953),(JOIN,.916)])
        self.width=self.ross(np.linspace(-JOIN,JOIN,1001)).max()+.013+.0017*c
        self.black=.017+.005*c
        self.glass=spl([(COWL,.812),(-.67,.827),(-.04,.824),(.502,.819),
                        (1.166,.835),(1.571,.816),(self.C,.775)])
        self.crown=spl([(COWL,self.belt(COWL)+.042),(-.82,1.047+.094*c),
                        (-.54,1.233+.125*c),(-.28,1.368+.127*c),(-.034,1.427+.127*c),
                        (.291,height-.001),(.478,height-.003+.002*c),(.777,1.415+.172*c),
                        (1.096,1.342+.193*c),(1.452,1.189+.215*c),(self.C,self.belt(self.C)+.042)])
        self.hood=spl([(-JOIN,.694+.084*c),(-1.76,.745+.092*c),(-1.43,.788+.101*c),
                       (-1.158,.817+.108*c),(COWL,self.belt(COWL)+.042)])
        self.deck=spl([(self.C,self.belt(self.C)+.042),((JOIN+self.C)*.5,.99+.093*c),
                       (JOIN,.986+.084*c)])

    def belt(self,z):
        return self.waist(z)+(.084+.011*np.exp(-((z+.2)/1.26)**2))*self.c

    def wheel_station(self,z):
        return abs(abs(z)-ARCH_CENTRE)

    def cutout(self,z):
        d=self.wheel_station(z)
        u=np.clip((d-self.cut)/.022,0.,1.)
        circle=np.sqrt(np.maximum(self.cut**2-d**2,0.))
        return self.radius+self.rise+circle-(self.radius+self.rise-self.floor)*u

    def side_width(self,z,y):
        q=(y-self.floor)/(self.belt(z)-self.floor)
        # A shallow diagonal undercut, deeper at the rear of the doors.
        d=self.wheel_station(z)
        strength=np.exp(-(d/.61)**4)
        lo=ease(.03,.35,q)*(1-ease(.46,.88,q))
        depth=SIDE_SECTION(q)*(1-.442*strength*lo)
        channel=.022*np.exp(-((q-.36-.088*z)/.15)**2)*np.exp(-((z-.294)/.986)**4)
        # A narrow reflected line runs down the flank and lifts into the rear shoulder.
        breakline=.005*np.exp(-((q-.733+.051*z)/.042)**2)*np.exp(-(z/1.254)**4)
        reach=np.sqrt(d**2+np.maximum(0.,y-self.radius-self.rise)**2)
        rim=.017*np.exp(-((reach-self.cut-.016)/.024)**2)
        return self.ross(z)-self.width+self.half-depth-channel+breakline+rim

    def side_point(self,z,y,k=RIGHT):
        return xyz(k*self.side_width(z,y),y,z)

    def arch(self):
        r=self.cut
        # Close-to-vertical flanks join a circular opening, without a stair
        # at axle height or triangles stretched across an empty wheel bay.
        return rows(np.sin(np.linspace(-pi/2,pi/2,31))*r,
                    [-r-.022,-r-.018,-r-.012,-r-.006,r+.006,r+.012,r+.018,r+.022])

    def shoulder(self,k):
        t=self.t
        z=rows(np.linspace(-JOIN,JOIN,45),self.arch()-1.5,self.arch()+1.5,
               [-JOIN,-1.985,-1.951,-1.928,-1.06,COWL,-.995,-.971,A,-.899,B,PILLAR,
                1.048,1.073,1.918,1.943,1.972,JOIN])
        top=self.belt(z)
        low=self.cutout(z)
        sill_factor=(self.sill-self.floor)/(self.belt(0.)-self.floor)
        f=rows(SIDE_RINGS,[sill_factor])
        y=low[:,None]+(top-low)[:,None]*f
        p=self.side_point(z[:,None],y,k)
        grid=z[:,None]
        eps=.0002
        dz=self.side_width(grid-eps,y)-self.side_width(grid+eps,y)
        dy=self.side_width(grid,y-eps)-self.side_width(grid,y+eps)
        # Raw grid advances along +Z then +Y, so its winding points
        # toward -X on both sides. Skin.patch flips the right-hand side.
        n=unit(xyz(2*eps*k,dy,dz))*(-k)
        i,j=stations(z,[A,B])
        b=stations(f,[sill_factor])[0]
        a=stations(f,[.086])[0]
        for name,lo,hi,first,last in [('body',0,len(z)-1,0,a),('body',0,i,a,len(f)-1),
            ('body',i,j,a,b),(leaf(k),i,j,b,len(f)-1),('body',j,len(z)-1,a,len(f)-1)]:
            sel=np.s_[lo:hi+1,first:last+1]
            t.patch(name,'carbon' if first==0 else 'coat',p[sel],[k,0,0],n[sel])
        # Closed edge, return and recess travel with the outer door skin.
        border=np.concatenate((p[i,b:][::-1],p[i+1:j,b],p[j,b:]))
        t.bead(leaf(k),'ink',border+[k*.0005,0,0],.00315)
        inside=border.copy()
        inside[:,0]=k*(.753+.014*self.c)
        name=leaf(k)
        lip=border.copy()
        lip[:,0]*=.985
        t.bridge(name,'coat',border,lip,[0,-1,0])
        t.bridge(name,'carbon',lip,inside,[0,-1,0])
        # Opaque trim spans the inside of the front door; the window can
        # still be seen through when the leaf swings out.
        upper=self.belt(z[i:j+1])
        u=np.linspace(0,1,11)
        g=self.side_point(z[i:j+1,None],y[i:j+1,b,None]+u*(upper-y[i:j+1,b])[:,None],k)
        g[:,:,0]=k*(.753+.014*self.c)
        t.patch(name,'satin',g,[-k,0,0])
        t.bridge(name,'leather',g[:,-1],p[i:j+1,-1],[0,1,0])
        for at,sign in ((i,-1),(j,1)):
            x=p[at,b:]+[0,0,sign*.005]
            q=x.copy();q[:,0]=k*.741
            t.bridge('body','ink',x,q,[0,0,-sign])
            t.bead('body','leather',q,.014)
        # Deep sill and seal stay on the fixed shell.
        q=p[i:j+1,b]+[0,-.003,0]
        g=q.copy();g[:,0]=k*.612
        t.bridge('body','carbon',q,g,[0,1,0])
        t.bead('body','stripe',q+[-k*.039,0,0],.006)
        t.pad('body','gunmetal',[k*.776,self.sill-.001,-.22],[.057,.008,.656],.003)
        # Each true opening has a flange, a liner, then a dark inner wall.
        for axle in (-1.5,1.5):
            local=z[(abs(z-axle)<self.cut+.02201)]
            outer=self.side_point(local,self.cutout(local),k)
            inner=outer.copy();inner[:,0]=k*.486
            flange=outer.copy();flange[:,0]-=k*.033
            # The inward shoulder of the turned front tyre sweeps further
            # up the liner than the visible side wall at the wheel lip.
            vault=outer.copy();vault[:,0]=k*.764
            rise=ease(self.radius,self.radius+.312,outer[:,1])
            flange[:,1]+=.012*rise
            vault[:,1]+=.022*rise
            t.bridge('body','carbon' if self.c else 'coat',outer,flange,[0,-1,0])
            t.bridge('body','shadow',flange,vault,[0,-1,0])
            t.bridge('body','shadow',vault,inner,[0,-1,0])
            low=inner.copy();low[:,1]=self.floor
            t.bridge('body','shadow',inner,low,[k,0,0])
            t.bead('body','carbon' if self.c else 'coat',outer,.008 if self.c else .0038,6)
        # Lower skirt closes the section between the two wheel openings.
        i,j=stations(z,[-1.5+self.cut+.022,1.5-self.cut-.022])
        edge=p[i:j+1,0]
        t.bridge('body','ink',edge,edge+[-k*.445,0,0],[0,-1,0])
        flare=p[i:j+1,1]+[k*.043,0,0]
        t.bridge('body','gunmetal',flare,p[i:j+1,a],[k,1,0])
        t.bridge('body','carbon',flare,edge,[k,-1,0])
        t.bead('body','alloy',flare,.0024)
        # A crescent-shaped cutline curves round the rear arch.
        y=self.belt(1.313)-(self.belt(1.313)-self.sill)*(1-np.linspace(0,1,42))**1.71
        z=.91+.403*ease(self.sill+.091,self.belt(1.313),y)
        # Follow the actual chords between samples at the rear flare.
        q=self.side_point(z,y,k)
        for a,point in enumerate(q):
            j=np.clip(np.searchsorted(p[:,0,2],point[2]),1,len(p)-1)
            edge=p[j-1:j+1]
            x=[np.interp(point[1],e[:,1],e[:,0])for e in edge]
            q[a,0]=np.interp(point[2],edge[:,0,2],x)
        t.bead('body','ink',q+[k*.0013,0,0],.0027)
        self.handles(k)

    def handles(self,k):
        t=self.t
        for door,z in [(leaf(k),.128),('body',1.10)]:
            y=self.belt(z)-.113
            at=self.side_point(z,y,k)
            a=(self.side_width(z+.007,y)-self.side_width(z-.007,y))/.014
            m=angle(1,k*np.arctan(a))
            t.pad(door,'ink',at,[.009,.032,.17],.004,m)
            t.pad(door,'coat',at+[k*.004,.002,0],[.008,.024,.162],.003,m)
            t.pad(door,'edge',at+[k*.008,.001,.061],[.002,.007,.012],.0,m)
        # Chamfered outlet aft of the front wheel.
        z=np.linspace(-1.065,-.953,9)
        y=self.belt(z)-.119
        line=self.side_point(z,y,k)
        t.bead('body','carbon',line,.011,6)
        t.bead('body','edge',line+[k*.009,.004,0],.002)
        if self.c:
            for i in range(3):
                z=np.linspace(-1.037+i*.033,-1.001+i*.033,8)
                line=self.side_point(z,np.linspace(.761,.809,8),k)
                t.bead('body','carbon',line,.009,6)
                t.bead('body','gunmetal',line+[k*.008,0,0],.0025)

    def cap_h(self,f,sgn):
        y=self.belt(sgn*JOIN)
        if sgn<0:
            return y-.204*(1-f**2)+.032*np.sin(f*pi)**3
        return y+.021*(1-f*f)+.018*np.cos(pi*f*.5)**3

    def face(self,f,y,sgn=FRONT,k=RIGHT,depth=0.):
        """Locate a point on a bumper; depth is measured outward."""
        z=sgn*JOIN
        g=np.sqrt(np.maximum(1.-f*f,0.))**.81
        h=(y-self.floor)/(self.cap_h(f,sgn)-self.floor)
        dz=(FRONT_SECTION if sgn<0 else REAR_SECTION)(h)
        w=self.side_width(z,self.floor+(self.belt(z)-self.floor)*np.clip(h,0.,1.))
        recess=(.0133+.0024*self.c) if sgn<0 else .0284
        return xyz(k*(w+depth)*f,y,z+sgn*(self.extent-JOIN-recess-dz+depth)*g)

    def bumper(self,k,end):
        t=self.t
        v=rows(SIDE_RINGS,[(self.sill-self.floor)/(self.belt(0.)-self.floor)])
        h=self.floor+v*(self.cap_h(SAMPLES[:,None],end)-self.floor)
        p=self.face(SAMPLES[:,None],h,end,k)
        n=norm_grid(p)
        for key,sl in [('carbon',np.s_[:,:3]),('coat',np.s_[:,2:])]:
            t.patch('body',key,p[sl],[k,0,end],n[sl])
        floor=p[:,0]*[.8,1,.928]
        floor[:,2]=end*np.maximum(1.973,abs(floor[:,2]))
        t.bridge('body','shadow',p[:,0],floor,[0,-1,0])
        t.bead('body','carbon',p[:,1]+[0,0,end*.015],.013,6)

    def ledge(self,z):
        return self.glass(z)+self.c*.011

    def roof(self,z,u,k=RIGHT):
        r=self.crown(z)
        shoulder=self.belt(z)
        h=np.maximum(0.,r-.042-shoulder)
        w=self.ledge(z)-h*(.321-.042*self.c)
        dz=-.126*np.exp(-((z-COWL)/.68)**2)+.099*np.exp(-((z-self.C)/.61)**2)
        return xyz(k*w*u,r-.042*u**2,z+dz*(1.-u**2))

    def lid(self,k,end):
        t=self.t
        z0=end*JOIN
        z1=COWL if end<0 else self.C
        s=np.linspace(0.,1.,21 if end<0 else 11)[:,None]
        z=z0*(1.-s)+z1*s
        u=SAMPLES[None,:]
        g=self.face(u,self.cap_h(u,end),end,k)
        b=self.belt(z)
        w=self.side_width(z,b)
        u2=np.minimum(1.,u*self.side_width(z1,self.belt(z1))/self.ledge(z1))
        edge=self.roof(z1,u2,k)
        ca=(1.-s)**2
        cb=ease(.51,1.,s)
        x=k*u*w+ca*(g[...,0]-k*u*self.side_width(z0,self.belt(z0)))
        Z=z+ca*(g[...,2]-z0)+cb*(edge[...,2]-z1)
        if end<0:
            centre=self.hood(z)
            # Two raised shoulders flow into the A posts. The pressed line
            # runs between the slightly concave bonnet and each front wing.
            y=centre+(b-centre)*ease(.283,.858,u)
            y+=(.019*np.exp(-((u-.81)/.145)**2)-.006*np.exp(-((u-.63)/.052)**2))*np.sin(pi*u)
        else:
            centre=self.deck(z)
            y=b+(centre-b)*(1.-u**2)+.008*np.sin(pi*u)
        y=y*(1.-ca)+ca*(g[...,1]+b-self.belt(z0))
        y=y*(1.-cb)+cb*(edge[...,1]+b-self.belt(z1))
        p=xyz(x,y,Z)
        t.patch('body','coat',p,[0,1,0])
        if end<0:
            j=stations(u[0],[.64])[0]
            t.bead('body','inkBlue',p[2:,j]+[0,.0002,0],.00175)
            t.bead('body','inkBlue',p[2,:j+1],.00165)
            self.nose_badge=p[4,0]
        else:
            t.bead('body','coat',p[1]+[0,.002,0],.009,6)

    def make(self):
        for k in (LEFT,RIGHT):
            self.shoulder(k)
            for end in (FRONT,REAR):
                self.bumper(k,end)
                self.lid(k,end)
        self.t.pad('body','shadow',[0,self.floor+.046,0],[.959,.092,4.31],.015)
