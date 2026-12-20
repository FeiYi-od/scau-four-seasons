# SPDX-License-Identifier: MIT
"""Vertical-ray audit, separate from the dynamic character traversal test."""
from collections import Counter

import numpy as np
import shapely as sh

from common import TILE
from .source import SCENE_TAGS, ARENA


def rays(outlines):
    points,owner = [],[]
    for i,s in enumerate(outlines):
        x,z,u,v = s.bounds
        a,b = np.meshgrid(np.arange(np.floor(x)+.5,u),np.arange(np.floor(z)+.5,v))
        ids = sh.contains_xy(s,a,b)
        pts = np.stack([a[ids],b[ids]],1)
        if not len(pts):
            pts = np.array(list(s.representative_point().coords))
        points.append(pts)
        owner.extend([i]*len(pts))
    return np.concatenate(points),np.array(owner)


class Column:
    """Closest projected triangle above a lower threshold at each point."""
    def __init__(self,points,floor):
        self.xz = points
        self.floor = floor
        self.tree = sh.STRtree(sh.points(points))
        self.y = np.full(len(points),-1e4)
        self.ref = np.full(len(points),-1,'i4')

    def hit(self,p,ids=None):
        u,v = p[:,1]-p[:,0],p[:,2]-p[:,0]
        n = np.cross(u,v)
        d = -n[:,1]
        good = (abs(d)>(1e-6 if ids is None else .025))&(d*d>.30*np.sum(n*n,axis=1))
        q = np.flatnonzero(good)
        for k in range(0,len(q),16000):
            eligible = q[k:k+16000]
            poly = sh.polygons(p[eligible][:,:,[0,2]])
            j,r = self.tree.query(poly)
            a = eligible[j]
            dx,dz = self.xz[r,0]-p[a,0,0],self.xz[r,1]-p[a,0,2]
            s = (dx*v[a,2]-dz*v[a,0])/d[a]
            t = (dz*u[a,0]-dx*u[a,2])/d[a]
            y = p[a,0,1]+u[a,1]*s+v[a,1]*t
            inside = (s>=-1e-6)&(t>=-1e-6)&(s+t<=1.000001)&(y>self.floor[r])
            np.maximum.at(self.y,r[inside],y[inside])
            if ids is not None:
                update = inside&(y==self.y[r])
                self.ref[r[update]] = ids[a[update]]


class Audit:
    def __init__(self,src,grid):
        self.src = src
        self.xz,self.group = rays(src.outlines)
        self.floor = np.maximum(src.base[self.group],grid(*self.xz.T)-.55)+1.95
        self.names = [*src.names,ARENA]

    def screen(self,layer=None):
        src = self.src
        visible = Column(self.xz,self.floor)
        tags = [src.names.index(t) for t in SCENE_TAGS]
        if layer:
            rows = np.concatenate([w for w,_,_ in layer.visible])
            values = np.concatenate([q for _,q,_ in layer.visible])
            shift,step = layer.frame(rows)
            lookup = np.argsort(rows)
            rows = rows[lookup]
            values = (values*step+shift)[lookup]
            # The per-component transform also affects horizontal ray sites.
            moved = {}
            for ids,_,parts in layer.visible:
                for owner in np.unique(parts):
                    if owner in layer.displacements:
                        moved.update((int(i),layer.displacements[owner]) for i in ids[parts==owner])
            moving = np.asarray(sorted(moved),dtype='i8')
        for k in range(0,len(src.faces),160000):
            sl = slice(k,k+160000)
            part = src.faces[sl]
            p = part['p'].copy()
            if layer:
                i,j = np.searchsorted(rows,[k,k+len(part)])
                p[rows[i:j]-k,:,1] = values[i:j]
                a,b = np.searchsorted(moving,[k,k+len(part)])
                for index in moving[a:b]:
                    p[index-k,:,:][:,[0,2]] += moved[index]
            valid = np.isin(src.labels[sl]>>24,tags)&~np.isin(part['ink'][:,3],[3,4,5,7,8,9,70,71,72])
            if layer and layer.renewal:
                a,b = np.searchsorted(layer.hidden,[k,k+len(part)])
                valid[layer.hidden[a:b]-k] = False
            visible.hit(p[valid],np.flatnonzero(valid)+k)
        visible.hit(src.facade,src.nfaces+np.arange(len(src.facade)))
        return visible

    def physical(self,layer=None):
        support = Column(self.xz,self.floor)
        fields = [p for _,_,p in self.src.contacts()]
        p = np.concatenate(fields)
        if layer:
            for w,q,parts in layer.solid:
                p[w,:,1] = q*.01
                for owner in np.unique(parts):
                    if owner in layer.displacements:
                        dx,dz = layer.displacements[owner]
                        active = w[parts==owner]
                        p[active,:,0] += dx
                        p[active,:,2] += dz
            extra = []
            for (tx,tz,_,length,*_bounds),buf in zip(layer.groups,layer.chunks):
                u = np.frombuffer(buf,'u1').reshape(18,length).T.copy().view('<i2').reshape(length,3,3)
                extra.append(u*.01+[tx*TILE,0,tz*TILE])
            if layer.renewal:
                p = np.delete(p,layer.hidden_walls,axis=0)
            p = np.concatenate([p,*extra])
        support.hit(p)
        for item in self.src.arena['boxes']:
            x,y,z = item['center']
            w,h,length = np.array(item['size'])*.5
            yaw = item.get('yaw',0)
            u,v = self.xz[:,0]-x,self.xz[:,1]-z
            c,s = np.cos(yaw),np.sin(yaw)
            q = np.flatnonzero((abs(u*c-v*s)<=w)&(abs(u*s+v*c)<=length)&(y+h>self.floor))
            support.y[q] = np.maximum(support.y[q],y+h)
        return support

    def tags(self,ref):
        v = np.full(len(ref),-1,'i4')
        valid = (ref>=0)&(ref<self.src.nfaces)
        v[valid] = self.src.labels[ref[valid]]>>24
        v[ref>=self.src.nfaces] = self.src.names.index(ARENA) if ARENA in self.src.names else len(self.src.names)
        return v

    def compare(self,layer,original):
        current = self.screen(layer)
        results = []
        for view,body in ((original,self.physical()),(current,self.physical(layer))):
            ok = view.ref>=0
            hit = ok&(abs(view.y-body.y)<=.035)
            n = np.bincount(self.group[ok],minlength=len(self.src.plots))
            m = np.bincount(self.group[hit],minlength=len(self.src.plots))
            results.append((n,m))
        before,after = results
        summary = dict(probes=len(self.group),oldCandidates=int(before[0].sum()),oldMatched=int(before[1].sum()),
                       candidates=int(after[0].sum()),matched=int(after[1].sum()),withSupport=int(sum(after[1]>0)))
        layer.audit['projection'] = summary
        layer.audit['parcels'] = [
            dict(id=p['id'],name=p['name'],before=[int(t[i]) for t in before],after=[int(t[i]) for t in after],
                 reason=layer.notes.get(i)) for i,p in enumerate(self.src.plots)]
        print('Projections',summary,flush=True)
