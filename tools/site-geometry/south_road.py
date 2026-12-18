# SPDX-License-Identifier: MIT
"""Fit the interrupted lakeside road around the Xiyuan stair landing."""
import gzip
import json
import numpy as np
import shapely as sh

from layers import flat, pieces


class SouthRoad:
    """One profile in road metres for paving, wheel contacts and the mini-map."""

    def __init__(self, layout, path, lines, terrain):
        cfg=layout['southRoad']
        with gzip.open(lines) as stream:
            segments=json.load(stream)['segments']
        row,=[r for r in segments if r[0]==cfg['way'] and r[2]==cfg['segment']]
        _,_,_,x,y,a,b,_=row
        self.origin=np.array([x,y])
        self.frame=np.array([[a,b],[b,-a]])
        assert abs(a*a+b*b-1)<1e-8
        start,apex,end=cfg['stations']
        if not start<apex<end or not all(float(2*s).is_integer() for s in (start,apex,end)):
            raise ValueError('Expected increasing half-metre stations')
        count=round((end-start)/.5)
        self.t=t=np.linspace(start,end,count+1)
        f=np.minimum((t-start)/(apex-start),(end-t)/(end-apex))
        ease=f*f*(3-2*f)
        # Taper both sidewalks at the pinch point. The blend has zero slope
        # at the original roadway and at the outside of the bend.
        centre=cfg['outset']*ease
        half=2-.25*ease
        outer=half+.925-.44*ease

        # The old straight centreline is the surveyed grade. Carry it across
        # the new bend. Sampling the hillside instead banks the outer wheel
        # towards the stairwell and leaves triangles above the riding plane.
        grid=np.fromfile(path/'heights-1.bin','<f').reshape(-1,3)
        low=grid[:,:2].min(axis=0)
        heights=grid[:,2].reshape(-1,len(np.unique(grid[:,1])))
        uv=2*(self.xy(t,0*t)-low)
        i,j=np.floor(uv).astype(int).T
        if i.min()<0 or j.min()<0 or i.max()+1>=heights.shape[0] or j.max()+1>=heights.shape[1]:
            raise ValueError('South approach exceeds ground survey')
        u,v=(uv-np.floor(uv)).T
        self.z=z=(1-v)*((1-u)*heights[i,j]+u*heights[i+1,j])+v*((1-u)*heights[i,j+1]+u*heights[i+1,j+1])
        if np.max(abs(np.diff(z)/np.diff(t)))>.1:raise ValueError('Unexpected approach step')
        layout['_road']={'source':cfg,'basis':[x,y,a,b],
                         'profile':np.c_[t,centre,half,outer,z].round(6).tolist()}

        left=self.xy(t,centre-outer)
        right=self.xy(t,centre+outer)
        self.deck=sh.Polygon(np.r_[left,right[::-1]])
        assert self.deck.is_valid and self.deck.distance(terrain)>.08,'approach enters stair cut'
        # Regrade the entire verge, including the thin cracks between
        # the old pavement and grass. Never bridge the stair excavation.
        inside=self.xy(t,0*t-3.12)
        outside=self.xy(t,np.maximum(centre+outer,3.12))
        self.cut=sh.Polygon(np.r_[inside,outside[::-1]])
        self.rim=self.cut.boundary.difference(terrain)
        self.parts=[]
        verge=[]
        for p,q in [(inside,left),(right,outside)]:
            for i in range(len(t)-1):
                strip=sh.Polygon([p[i],q[i],q[i+1],p[i+1]])
                if strip.area<1e-8:continue
                for tri in flat(strip.difference(terrain)):
                    along=(tri-self.origin)@self.frame[0]
                    verge.append(np.c_[tri,np.interp(along,t,z)])
        if verge:self.parts.append(pieces(verge,[153,183,97],4))
        bands=[left,self.xy(t,centre-half),self.xy(t,centre+half),right]
        for k,(p,q) in enumerate(zip(bands,bands[1:])):
            vertices=np.stack([np.c_[p,z],np.c_[q,z]],axis=1)
            # Positive cross products face up (the second basis vector points right).
            faces=[]
            for (a,b),(c,d) in zip(vertices,vertices[1:]):
                faces.extend(([a,b,c],[c,b,d]))
            self.parts.append(pieces(faces,[121,123,119] if k==1 else [181,173,153],5 if k==1 else 0))

    def xy(self,t,offset):
        return self.origin+np.c_[t,offset]@self.frame

    @staticmethod
    def surface(row):
        return row[13] in (4,5) or tuple(row[10:14])==(181,173,153,0)

    def join(self,face,plane):
        # Cut each original face exactly and join each exposed bank to the
        # road grade. This also closes the high shoulder on the uphill side.
        side=[]
        for line in sh.get_parts(face.intersection(self.rim)):
            if line.geom_type!='LineString' or line.length<1e-5:continue
            p=sh.get_coordinates(line)
            t=(p-self.origin)@self.frame[0]
            low=np.c_[p,np.interp(t,self.t,self.z)]
            high=np.c_[p,np.c_[p,np.ones(len(p))]@plane]
            for a,b,c,d in zip(low,low[1:],high,high[1:]):
                side.extend(([a,b,c],[b,d,c]))
        if side:self.parts.append(pieces(side,[150,147,136]))
