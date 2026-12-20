# SPDX-License-Identifier: MIT
"""Untextured cabin trim. Each finish is stored per vertex, not a draw call."""
from math import cos, sin, pi, tau

import numpy as np

from .coach_rig import cushion

# Trim finishes use authored, scene-linear diffuse values. The clear orange
# signal and the LED pixels get their varying intensity from the rig.
TRIM={
    'oak':(.182,.086,.046,.67,0), 'amber':(.31,.174,.087,.65,0),
    'fabric':(.106,.085,.068,.86,0), 'seam':(.35,.239,.153,.76,0),
    'ink':(.009,.012,.016,.72,0), 'rubber':(.016,.018,.022,.79,.01),
    'graphite':(.031,.04,.053,.61,.05), 'leather':(.025,.029,.033,.62,.02),
    'stripe':(.067,.074,.085,.46,.09), 'metal':(.229,.26,.283,.41,.56),
    'silver':(.534,.555,.579,.35,.62), 'piano':(.007,.011,.013,.265,.24),
    'optic':(.029,.053,.078,.22,.37), 'lcd':(.004,.018,.025,.27,.065),
    'tick':(.529,.741,.778,.43,.08), 'redLed':(.53,.014,.007,.27,.28),
    'indicator':(.867,.26,.013,.33,.13), 'daylight':(.85,.927,.957,.3,.46),
    'oxide':(.05,.024,.018,.52,.22), 'ceramic':(.725,.73,.722,.49,.21),
    'vinyl':(.052,.045,.039,.7,.008), 'belt':(.041,.045,.044,.81,.04),
}


def angle(axis,t):
    a,b=(axis+1)%3,(axis+2)%3
    m=np.eye(3)
    m[a,a]=m[b,b]=cos(t)
    m[b,a]=sin(t);m[a,b]=-sin(t)
    return m


def orient(axis):
    c=np.array(axis,dtype='f8')
    c/=np.linalg.norm(c)
    a=np.cross([0.,1.,0.] if abs(c[1])<.98 else [0.,0.,1.],c)
    a/=np.linalg.norm(a)
    return np.column_stack((a,np.cross(c,a),c))


class Trim:
    def __init__(self,parts,row):
        self.parts=parts
        self.paint=row['palette']
        for tag,(r,g,b,rough,metal) in TRIM.items():
            self.paint.append(dict(name=tag,albedo=[r,g,b],roughness=rough,metal=metal))
        self.ids={p['name']:i for i,p in enumerate(self.paint)}

    def add(self,role,key,p,n=None):
        p=np.asarray(p,dtype='f8')
        if not len(p):return
        if n is None:
            normal=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
            mag=np.linalg.norm(normal,axis=1)
            keep=mag>1.e-10
            p=p[keep]
            n=np.repeat((normal[keep]/mag[keep,None])[:,None],3,axis=1)
        self.parts[role].append((p,n,np.full(len(p),self.ids[key],'i4')))

    def pad(self,role,key,c,size,r=.007,m=None):
        """Compact rounded rectangle or six flat faces for fine trim."""
        if r>0:
            p,n=cushion(c,size,r,m)
            self.add(role,key,p,n)
            return
        corners=np.array([[x,y,z]for x in [-1,1]for y in [-1,1]for z in [-1,1]])*size*.5
        if m is not None:corners=corners@m.T
        corners+=c
        q=np.array([[0,1,3,2],[5,4,6,7],[0,4,5,1],[3,7,6,2],[4,0,2,6],[1,5,7,3]])
        self.add(role,key,corners[q[:,[0,1,2,0,2,3]]].reshape(-1,3,3))

    def tube(self,role,key,path,r,n=8,closed=False,cap=True,reference=None):
        """Parallel-transport sweep with shared radial normals, including
        the closing seam. A fixed reference works for planar rings."""
        p=np.array(path,dtype='f8')
        t=np.roll(p,-1,axis=0)-np.roll(p,1,axis=0)
        if not closed:t[0]=p[1]-p[0];t[-1]=p[-1]-p[-2]
        t/=np.linalg.norm(t,axis=1)[:,None]
        if reference is None:
            a=[orient(t[0])[:,0]]
            for tangent in t[1:]:
                v=a[-1]-np.dot(tangent,a[-1])*tangent
                a.append(v/np.linalg.norm(v))
            a=np.array(a)
        else:
            a=np.cross(t,reference)
            a/=np.linalg.norm(a,axis=1)[:,None]
        b=np.cross(t,a)
        phi=np.arange(n)*tau/n
        normal=a[:,None]*np.cos(phi)[None,:,None]+b[:,None]*np.sin(phi)[None,:,None]
        points=p[:,None]+normal*r
        i,j=np.indices((len(p)-(0 if closed else 1),n)).reshape(2,-1)
        k=(i+1)%len(p);l=(j+1)%n
        ii=np.stack((i,i,k,i,k,k),1)
        jj=np.stack((j,l,l,j,l,j),1)
        self.add(role,key,points[ii,jj].reshape(-1,3,3),normal[ii,jj].reshape(-1,3,3))
        if not closed and cap:
            ends=np.array([(0,i,i+1)for i in range(1,n-1)])
            for at,order in ((0,-1),(-1,1)):self.add(role,key,points[at][ends[:,::order]])

    def rod(self,role,key,a,b,r,n=8):
        self.tube(role,key,[a,b],r,n)

    def ring(self,role,key,c,m,r,t,n=24,edges=6,start=0.,end=tau):
        full=end-start>=tau-.0001
        u=np.linspace(start,end,n,endpoint=not full)
        path=c+(np.cos(u[:,None])*m[:,0]+np.sin(u[:,None])*m[:,1])*r
        self.tube(role,key,path,t,edges,closed=full,reference=m[:,2])


def circle(p,m,r,depth):
    u=np.asarray(p)
    return u-m[:,2]*depth*.5,u+m[:,2]*depth*.5,r
