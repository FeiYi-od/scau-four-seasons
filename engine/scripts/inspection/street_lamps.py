# SPDX-License-Identifier: MIT
"""Follow the original material boundaries for the lamp lenses and trim.

All measurements use metres in the axle frame. No identity marks or
registration numbers are baked into the model.
"""
from math import pi, sin, cos
import numpy as np

from .street_trim import angle,orient
from .stock import require


class Lens:
    """Lift a curve onto the existing triangulated bumper skin."""
    def __init__(self,p,axis,sign):
        self.axes=[i for i in range(3) if i!=axis]
        self.axis=axis
        self.sign=sign
        q=p[:,:,self.axes]
        mat=np.transpose(q[:,1:]-q[:,:1],(0,2,1))
        mask=np.abs(np.linalg.det(mat))>1.e-9
        self.matrix=np.linalg.inv(mat[mask])
        self.origin=q[mask,0]
        self.depth=p[mask,:,axis]

    def at(self,u,v,offset=.005):
        xy=np.einsum('ijk,ik->ij',self.matrix,[u,v]-self.origin)
        abc=np.column_stack((1-xy.sum(1),xy))
        scores=np.minimum(0.,np.min(abc,axis=1))
        best=np.argmax(scores)
        require(scores[best]>-.127,f'Point outside body skin: {u:.3f} {v:.3f} {scores[best]:.5f}')
        depth=self.depth[best]@abc[best]
        p=np.empty(3)
        p[self.axes]=[u,v];p[self.axis]=depth+self.sign*offset
        return p


def details(t,r,s,shell):
    p,n,inks,layer,block=shell
    mids=p.mean(1)
    # Per-side sheet metal and front/rear most bumper surfaces. Select
    # based on their assembly labels, not the final draw order.
    end=(layer=='end')&(np.bincount(block)[block]>400)
    front=Lens(p[end&(mids[:,2]<0)],2,-1)
    rear=Lens(p[end&(mids[:,2]>0)],2,1)
    width=r['width']
    length=r['length']
    base=r['clearance']+.067
    height=s['headlights'][0][1]
    tail=max(p[end&(mids[:,2]>0),:,1].ravel())-.093
    f=front.at
    b=rear.at
    # Mesh grille, two flush plate recesses and matching silver trim.
    w=width*.175
    for offset in (-.049,-.023,.003,.029):
        path=[f(x,height+offset,.009)for x in np.linspace(-w,w,13)]
        t.tube('body','stripe',path,.006,6)
    for offset in (-.069,.047):
        path=[f(x,height+offset,.011)for x in np.linspace(-w-.039,w+.039,13)]
        t.tube('body','metal',path,.006,6)
    for j in range(4):
        path=[f(x,base+.069+j*.031,.009) for x in np.linspace(-.42,.42,17)]
        t.tube('body','rubber',path,.006,6)
    for j in (-1,1):
        x=.332*j
        path=[f(x,y,.015)for y in np.linspace(base+.073,base+.171,6)]
        t.tube('body','graphite',path,.008,5)
    t.tube('body','metal',[f(x,base+.051,.008) for x in np.linspace(-.57,.57,17)],.009,6)
    t.tube('body','stripe',[b(x,base+.052,.008) for x in np.linspace(-.63,.63,17)],.011,6)
    t.tube('body','metal',[b(x,tail-.032,.008) for x in np.linspace(-.565,.565,15)],.009,6)
    for plane,y,sign in ((front,base+.143,-1),(rear,base+(tail-base)*.567,1)):
        positions=[plane.at(x,y) for x in np.linspace(-.209,.209,10)]
        z=sign*max(q[2]*sign for q in positions)
        t.pad('body','graphite',[0.,y,z+sign*.003],[.446,.13,.025],.009)
        t.pad('body','ceramic',[0.,y,z+sign*.018],[.414,.106,.008],.003)
        for x in (-.178,.178):
            t.rod('body','metal',[x,y+.03,z+sign*.02],[x,y+.03,z+sign*.025],.006,7)
    for side in (-1,1):
        # Two elliptical projector pods and individually swept lens rails.
        # The normals are sampled on both sides of each optical centre.
        x0=.301*width
        a=f((x0+.036)*side,height)
        d=f((x0-.036)*side,height)
        m=angle(1,float(np.arctan2(-(a-d)[2],abs(a[0]-d[0])))*side)
        for k in (0,-1):
            u=side*(x0+.095*k)
            c=f(u,height-.005,.009)
            t.rod('body','graphite',c+m[:,2]*.009,c-m[:,2]*.008,.044,16)
            t.ring('body','silver',c-.009*m[:,2],m,.035,.004,18,5)
            t.rod('headlamp','daylight',c-.009*m[:,2],c-.015*m[:,2],.025,14)
        path=[f(side*x,height+.046,.013)for x in np.linspace(width*.225,width*.354,10)]
        path.append(f(side*width*.355,height+.015,.013))
        t.tube('headlamp','daylight',path,.009,7)
        t.tube('signal','indicator',[f(side*x,height-.056,.009)for x in np.linspace(width*.27,width*.352,8)],.007,6)
        # Amber marker above the side return, white parking light at the corner.
        sidewall=Lens(p[(block==(2 if side>0 else 9))],0,side)
        path=[sidewall.at(height+.034,.037-length*.5+u,.009)for u in np.linspace(.015,.275,8)]
        t.tube('headlamp','daylight',path,.008,6)
        t.tube('signal','indicator',[sidewall.at(height+.032,.037-length*.5+u,.008) for u in (.28,.329)],.009,6)
        # Tail lights continue around the side shoulder of the original shell.
        for j in (-1,1):
            y=tail+.034*j
            path=[b(side*x,y,.01)for x in np.linspace(width*.238,width*.388,12)]
            t.tube('brake','redLed',path,.011,7)
            t.tube('brake','redLed',[sidewall.at(y,.037+length*.5-u,.008) for u in np.linspace(.014,.285,9)],.01,6)
        t.tube('signal','indicator',[b(side*x,tail-.079,.009)for x in np.linspace(width*.279,width*.378,7)],.009,6)
        t.tube('body','ceramic',[b(side*x,tail-.079,.009)for x in np.linspace(width*.239,width*.262,4)],.009,6)
        for x in (width*.239,width*.385):
            t.tube('brake','redLed',[b(side*x,tail+j*.033,.012)for j in (-1,1)],.009,6)
        # Fitted arch lip on each quarter. Keep the source wheel well clear.
        for z in (-s['axleLength']*.5,s['axleLength']*.5):
            radius=s['wheelRadius']+.062
            path=[]
            for a in np.linspace(.038,pi-.038,32):
                v=s['wheelRadius']+radius*sin(a)
                u=z+radius*cos(a)
                path.append(sidewall.at(v,u,.01))
            t.tube('body','rubber' if r['kind']=='wagon' else 'paint',path,.014,6,reference=[1.,0.,0.])
    # Moulded tailgate release. It follows the skin instead of floating at
    # a nominal chassis length. The high rear stop sits above the window.
    t.tube('body','graphite',[b(x,tail-.121,.007)for x in np.linspace(-.123,.123,7)],.011,8)
    if r['kind'] in ('wagon','hatch'):
        p0=.037-r['breaks'][1]*length*.5
        h=float(np.interp(.037-p0,[v[0] for v in r['sections']],[v[3] for v in r['sections']]))
        t.pad('brake','redLed',[0.,h+.018,p0+.095],[.392,.023,.019],.006)
    # Real wheel centres and rotating sidewall channels, not circles painted on bodywork.
    m=angle(1,pi*.5)
    for name,c in s['hubs'].items():
        tyre=.115 if r['kind']=='wagon' else .106
        sign=-1 if name[-1]=='L' else 1
        pivot=np.array(c)
        cap=pivot+np.array([sign*tyre*1.015,0.,0.])
        t.ring(name,'stripe',pivot+np.array([sign*tyre,0.,0.]),m,
               s['wheelRadius']*.822,.0038,40,4)
        t.rod(name,'metal',cap-m[:,2]*.009,cap+m[:,2]*.009,.031,16)
        for phi in np.arange(5)*2*pi/5:
            bolt=cap+.039*(m[:,0]*sin(phi)+m[:,1]*cos(phi))
            t.rod(name,'ink',bolt-m[:,2]*.008,bolt+m[:,2]*.008,.007,6)

def windscreen(t,r,s,shell):
    """Form a closed firewall at the bottom of the real curved screen.
    Sweep both parked blades on its exterior, not a flat approximation."""
    p,n,i,layer,block=shell
    ink=np.array([q['name'] for q in r['palette']])[i]
    screen=p[(ink=='screen')&(p[:,:,2].mean(1)<0)]
    xyz=screen.reshape(-1,3)
    base=float(xyz[:,2].min())
    line=np.unique(xyz[xyz[:,2]==base],axis=0)
    line=line[line[:,0].argsort()]
    # Vertical closure behind the hood. Its upper lip follows every vertex
    # of the factory screen, blocking downward peeks through the grille.
    band=[]
    for a,b in zip(line,line[1:]):
        outer=lambda v:v+[0.,-.001,.003]
        lower=lambda v:v+[0.,-.194,.013]
        aa,bb=outer(a),outer(b)
        band.extend([[aa,bb,lower(b)],[aa,lower(b),lower(a)]])
    t.add('cockpit','rubber',band)
    t.tube('body','ink',line+[0.,.001,.003],.008,6)
    surface=Lens(screen,1,1)
    for side in (-1,1):
        # A single arm parks beneath each blade at the natural rake.
        at=lambda x,u,extra:surface.at(x,base+u,extra)
        a=side*.31
        arm=[at(a-.215,.012,.009),at(a-.116,.019,.013),at(a+.026,.045,.012)]
        blade=[at(a+v,.038+v*.044,.008)for v in np.linspace(-.242,.242,9)]
        t.tube('body','ink',arm,.007,6)
        t.tube('body','rubber',blade,.006,6)
        t.rod('body','graphite',arm[0]-[0.,.009,0.],arm[0]+[0.,.003,0.],.017,10)
    rear=p[(ink=='screen')&(p[:,:,2].mean(1)>0)]
    if r['kind'] in ('hatch','wagon'):
        skin=Lens(rear,2,1)
        y=float(rear[:,:,1].min())+.088
        line=[skin.at(x,y+x*.034,.009) for x in np.linspace(-.48,-.012,11)]
        t.tube('body','rubber',line,.009,6)
        t.tube('body','graphite',[skin.at(.095,y-.029,.016),skin.at(-.023,y-.019,.014),
                                   skin.at(-.201,y+.002,.015)],.011,6)
