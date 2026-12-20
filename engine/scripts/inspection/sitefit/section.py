# SPDX-License-Identifier: MIT
"""Multi-level cross-sections from the live view and collision capture. Geometry is Y up."""
import json
from pathlib import Path
import numpy as np

VISIBLE=np.dtype([('face','<u4'),('ink','u1',(4,)),('p','<f4',(3,3))])

def read(path):return json.loads(Path(path).read_bytes())

class Field:
    def __init__(self,p,size=4):
        self.p=p;self.size=size
        self.lo=p.min(1);self.hi=p.max(1)
        # Chunked query. A world-sized background must not be replicated into a million bins.
        self.bin={}
    def near(self,x,z,margin=.0):
        i=int(np.floor(x/self.size));j=int(np.floor(z/self.size))
        key=i,j,margin
        if key not in self.bin:
            self.bin[key]=np.flatnonzero((self.hi[:,0]>=i*self.size-margin)&(self.lo[:,0]<=(i+1)*self.size+margin)&
                (self.hi[:,2]>=j*self.size-margin)&(self.lo[:,2]<=(j+1)*self.size+margin))
        return self.bin[key]
    def ray(self,x,z):
        ix=self.near(x,z)
        lo,hi=self.lo[ix],self.hi[ix]
        ix=ix[(lo[:,0]<=x)&(hi[:,0]>=x)&(lo[:,2]<=z)&(hi[:,2]>=z)]
        p=self.p[ix].astype(float)
        a=p[:,0];b=p[:,1]-a;c=p[:,2]-a
        area=b[:,0]*c[:,2]-c[:,0]*b[:,2]
        area[np.abs(area)<1.e-8]=np.nan
        u=((x-a[:,0])*c[:,2]-(z-a[:,2])*c[:,0])/area
        v=((z-a[:,2])*b[:,0]-(x-a[:,0])*b[:,2])/area
        h=(u>=-1e-6)&(v>=-1e-6)&(u+v<=1.000001)
        y=a[:,1]+u*b[:,1]+v*c[:,1]
        q=np.flatnonzero(h)
        q=q[np.argsort(y[q])]
        return ix[q],y[q]

class Section:
    def __init__(self,base):
        self.path=base=Path(base)
        self.meta=read(base/'capture.json')
        self.physics=read(base/'active.json')
        self.scene=read(base/'visible.json')
        self.tris=np.memmap(base/'visible.bin',mode='r',dtype=VISIBLE)
        self.solid=Field(np.memmap(base/'active.bin',mode='r',dtype='<f4').reshape(-1,3,3))
        self.view=Field(self.tris['p'])
        self.grid=np.memmap(base/'grid.f32',mode='r',dtype='<f4').reshape(self.meta['h'],self.meta['w'],5)
        self.si=np.repeat(np.arange(len(self.scene)),[r[-1]for r in self.scene])
        self.ci=np.repeat(np.arange(len(self.physics)),[r[1]for r in self.physics])
        if len(self.si)!=len(self.tris) or len(self.ci)!=len(self.solid.p):raise ValueError('Incomplete capture')
    def lineage(self,l):
        if self.meta['geometry']!=l.atlas['geometry']['sha256']:raise ValueError('Stale scene')
        offsets={r[11]:l.first[i]for i,r in enumerate(l.pages)}
        self.ids=np.array([offsets[r[0]]+r[3]for r in self.scene])[self.si]+self.tris['face']
        self.labels=l.labels[self.ids]
        self.kinds=self.labels>>24
        self.names=l.names
        return self
    def hits(self,x,z,y,window=2):
        for domain,field in [('contact',self.solid),('view',self.view)]:
            ix,yy=field.ray(x,z)
            for i,h in zip(ix,yy,strict=True):
                if abs(h-y)>window:continue
                if domain=='contact':source=self.physics[self.ci[i]][0]
                else:
                    key,chunk,band,*_=self.scene[self.si[i]]
                    source=[key,chunk,band,int(self.tris['face'][i]),self.tris['ink'][i].tolist()]
                    if hasattr(self,'kinds'):source+=[self.names[self.kinds[i]],int(self.labels[i]&0xffffff)]
                yield domain,float(h),source,int(i)
