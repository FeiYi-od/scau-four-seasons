# SPDX-License-Identifier: MIT
"""Geometry tools for the original battery-electric series, in chassis metres.

Patches share their boundary coordinates. Splitting a skin across a hinge
preserves its shape and normals. Trim carries vertex paint, with no material
groups or runtime geometry generation.
"""
from collections import defaultdict
from math import pi
import numpy as np
from scipy.interpolate import CubicSpline

from ..street_trim import Trim, angle, orient

# Linear albedo, roughness and metalness. The OEM nameplates, modules
# and upholstery are drawn from 3D shapes; no raster photos are packed.
FINISHES = {
    'inkBlue': (.0035,.018,.035,.205,.255),
    'carbon': (.007,.011,.018,.382,.334),
    'glass': (.029,.052,.084,.114,.28),
    'frit': (.0035,.006,.008,.234,.19),
    'mirror': (.51,.591,.638,.098,.91),
    'gunmetal': (.096,.116,.134,.25,.712),
    'edge': (.51,.556,.609,.195,.785),
    'alloy': (.292,.321,.362,.244,.803),
    'bright': (.777,.812,.835,.187,.837),
    'ceramicBrake': (.87,.268,.012,.345,.21),
    'nickel': (.455,.395,.281,.286,.66),
    'cerulean': (.028,.299,.433,.333,.175),
    'diode': (.927,.956,1.,.212,.229),
    'ember': (.74,.006,.009,.211,.189),
    'bordeaux': (.145,.003,.004,.244,.295),
    'garnet': (.043,.003,.005,.242,.185),
    'ivory': (.767,.683,.526,.603,.008),
    'oat': (.592,.482,.347,.701,.008),
    'piping': (.929,.785,.591,.576,.013),
    'teal': (.022,.185,.235,.499,.075),
    'satin': (.086,.091,.106,.582,.038),
    'shadow': (.006,.008,.011,.771,.0),
    'tyre': (.018,.019,.022,.743,.012),
    'sidewall': (.023,.024,.027,.672,.021),
    'carpet': (.035,.038,.041,.925,.0),
    'nubuck': (.069,.066,.064,.81,.027),
    'translucent': (.093,.144,.151,.21,.31),
}


def unit(a):
    a=np.asarray(a,dtype=float)
    return a/np.maximum(1.e-12,np.linalg.norm(a,axis=-1,keepdims=True))


def spl(knots):
    xy=np.asarray(knots,dtype=float)
    return CubicSpline(xy[:,0],xy[:,1:] if xy.shape[1]>2 else xy[:,1])


def ease(a,b,x):
    f=np.clip((x-a)/(b-a),0.,1.)
    return f*f*(3.-2.*f)


def xyz(x,y,z):
    return np.stack(np.broadcast_arrays(x,y,z),axis=-1)


def rows(*runs):
    return np.unique(np.round(np.concatenate([np.atleast_1d(r) for r in runs]),9))


def norm_grid(points):
    a,b=np.gradient(points,axis=(0,1))
    return unit(np.cross(a,b))


class Skin(Trim):
    def __init__(self,cove):
        self.cove=cove
        self.store=defaultdict(list)
        super().__init__(self.store,dict(palette=[]))
        paints={**FINISHES,'coat':(.014,.194,.143,.239,.415) if cove else (.006,.382,.489,.239,.415)}
        for tag,(r,g,b,rough,metal) in paints.items():
            self.ids[tag]=len(self.paint)
            self.paint.append(dict(name=tag,albedo=[r,g,b],roughness=rough,metal=metal))

    def patch(self,role,key,p,out,n=None):
        """Emit an ordered mesh with one corner normal at each sample.
        out is a direction or direction field defining the front faces."""
        p=np.asarray(p,dtype=float)
        if n is None:n=norm_grid(p)
        if np.sum(n*out)<0:
            n=-n[:,::-1]
            p=p[:,::-1]
        i,j=np.indices((len(p)-1,p.shape[1]-1)).reshape(2,-1)
        ii=np.stack((i,i+1,i+1,i,i+1,i),1)
        jj=np.stack((j,j,j+1,j,j+1,j+1),1)
        faces=p[ii,jj].reshape(-1,3,3)
        normal=n[ii,jj].reshape(-1,3,3)
        cross=np.cross(faces[:,1]-faces[:,0],faces[:,2]-faces[:,0])
        mag=np.linalg.norm(cross,axis=1)
        ok=mag>1.e-11
        flat=unit(cross)
        singular=np.linalg.norm(normal,axis=2)<.9
        if singular.any():
            normal=np.where(singular[:,:,None],flat[:,None],normal)
        self.add(role,key,faces[ok],normal[ok])

    def bridge(self,role,key,a,b,out):
        self.patch(role,key,np.stack([a,b]),out)

    def bead(self,role,key,path,r=.002,n=5,loop=False):
        a=np.asarray(path)
        keep=np.r_[True,np.linalg.norm(np.diff(a,axis=0),axis=1)>1.e-7]
        if np.sum(keep)>1:self.tube(role,key,a[keep],r,n,closed=loop)

    def lens(self,role,key,c,size,m=None,sides=18,rings=9):
        """Smooth ellipsoid in a local basis. Reuse seam normals."""
        a=np.linspace(0,2*pi,sides+1)
        t=np.linspace(-.5*pi,.5*pi,rings+1)[:,None]
        dirs=xyz(np.cos(a)*np.cos(t),np.sin(t),np.sin(a)*np.cos(t))
        q=dirs*np.array(size)*.5
        n=unit(dirs/size)
        if m is not None:q,n=q@m.T,n@m.T
        self.patch(role,key,q+c,n,n)

    def rim(self,role,key,centre,rot,section,n=48):
        """Surface of revolution; the section is (radius, axial offset).
        Sections run from the outer wall to the face to the inner wall."""
        a=np.linspace(0,2*pi,n+1)
        r,z=np.asarray(section).T[:,:,None]
        p=xyz(r*np.cos(a),r*np.sin(a),z)
        m=unit(np.gradient(np.asarray(section),axis=0))
        normals=xyz(m[:,1,None]*np.cos(a),m[:,1,None]*np.sin(a),-m[:,0,None])
        self.patch(role,key,p@rot.T+centre,normals@rot.T,-normals@rot.T)

    def emblem(self,role,c,m,scale=1.):
        """Two tapered grain marks in a brushed metal lozenge."""
        if role!='steering':
            self.pad(role,'gunmetal',c,np.array([.078,.049,.005])*scale,.0024*scale,m)
        for side in (-1,1):
            basis=m@angle(2,side*.53)
            self.lens(role,'bright',c+m@([side*.012*scale,0.,.003*scale]),
                      np.array([.013,.035,.005])*scale,basis,12,6)
