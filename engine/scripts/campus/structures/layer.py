# SPDX-License-Identifier: MIT
"""Pair source faces to existing walls, then serialize the optional contact layer."""
from collections import Counter, defaultdict
import hashlib
import json

import numpy as np
from scipy.spatial import cKDTree

from common import binary, compact, zipped
from pathlib import Path
from surface import contact_pages


def project(p):
    """Same endpoints and third corner as campusContacts obstacle triangles."""
    xz = p[:,:,[0,2]]
    first = np.argmax(np.sum((xz-np.roll(xz,-1,axis=1))**2,axis=2),axis=1)
    u,v = np.where(first==1,1,0), np.where(first==0,1,2)
    indices = np.stack([u,3-u-v,v],1)
    r = np.arange(len(p))
    q = p[r[:,None],indices]
    s,t = q[:,0,[0,2]]-q[:,1,[0,2]],q[:,2,[0,2]]-q[:,1,[0,2]]
    endpoint = np.where(np.sum(s*s,1)<=np.sum(t*t,1),0,2)
    q[:,1,0] = q[r,endpoint,0]
    q[:,1,2] = q[r,endpoint,2]
    return q,indices


def pair(p,old,target):
    """Centroids narrow the search only. All three corners need a 1:1 match."""
    q,order = project(p)
    a,b = cKDTree(q.mean(1)),cKDTree(old.mean(1))
    cand = a.sparse_distance_matrix(b,.016,output_type='coo_matrix')
    i,j = cand.row,cand.col
    separation = abs(old[j,None,:,:]-q[i,:,None,:]).max(axis=3)
    perm = separation.argmin(1)
    good = (separation.min(1).max(1)<=.008)&(np.sort(perm,axis=1)==np.arange(3)).all(1)
    i,j,perm = i[good],j[good],perm[good]
    heights = np.take_along_axis(target[i],np.take_along_axis(order[i],perm,1),1)
    idx,first = np.unique(j,return_index=True)
    if len(j) != len(idx):
        seen = np.searchsorted(idx,j)
        if np.any(abs(heights-heights[first[seen]])>.005):
            raise ValueError('A base contact has conflicting elevation claims')
    return i[first],idx,heights[first]


def encode(channel):
    """Unsigned first face, count, owner, then signed triples in source order."""
    if not channel:
        return [0,0],b''
    w,q,g = (np.concatenate(v) for v in zip(*channel))
    r = np.argsort(w)
    w,q,g = w[r],q[r],g[r]
    if np.any(np.diff(w)<=0):
        raise ValueError('A source face was assigned twice')
    pos = np.r_[0,np.flatnonzero((np.diff(w)>1)|(np.diff(g)!=0))+1]
    count = np.diff(np.r_[pos,len(w)])
    if max(count)>65535 or max(g)>65535 or len(pos)>500000 or len(w)>4000000:
        raise ValueError('Elevation span limit')
    view = np.stack([w[pos],count+g[pos]*65536],1).astype('<u4')
    return [len(pos),len(w)],view.tobytes()+q.astype('<i2').tobytes()


class Layer:
    def __init__(self,src):
        self.src = src
        # Source projects may own a set of buildings outside the surveyed
        # cadastral parcels. These get their own host, never the nearest plot.
        self.hosts = list(src.plots)
        self.parts = []
        self.lookup = {}
        self.owners = {}
        self.notes = {}
        self.visible,self.solid = [],[]
        self.groups,self.chunks = [],[]
        self.supports = set()
        self.bounds = {}
        self.counts = Counter()
        self.contacts = defaultdict(list)
        for first,kind,p in src.contacts():
            self.contacts[kind].append((first,p))
        self.proposals = defaultdict(list)
        self.assigned = np.zeros(src.nfaces,bool)
        self.audit = {}
        self.translations,self.displacements = [],{}
        self.withdrawn,self.renewal,self.hidden = set(),None,np.empty(0,dtype="i4")

    def register(self,identity,key,name):
        if any(h['id']==identity or h['key']==key for h in self.hosts):
            raise ValueError('Duplicate source building '+identity)
        self.hosts.append(dict(id=identity,key=key,name=name))
        return len(self.hosts)-1

    def part(self,j,role,source):
        host = self.hosts[j]['id']
        key = host+'.'+role
        if key in self.lookup:
            nr = self.lookup[key]
            if source not in self.parts[nr][2].split('+'):
                self.parts[nr][2] += '+'+source
            return nr
        nr = len(self.parts)
        self.lookup[key] = nr
        self.parts.append([host,role,source,0,0,0])
        return nr

    def bind(self,owner,role,source):
        slots = np.full(len(self.hosts),-1,'i4')
        for j in np.unique(owner):
            slots[j] = self.part(j,role,source)
        return slots[owner]

    def records(self,ids,q,owners,channel):
        if not len(ids):
            return
        if not np.isfinite(q).all() or np.max(abs(q))>32767 or min(owners)<0:
            raise ValueError('Out-of-range elevation')
        for idx,n in enumerate(np.bincount(owners)):
            self.parts[idx][3+channel] += int(n)
        channel = self.solid if channel else self.visible
        channel.append((ids.astype(np.int64),q.astype('<i2'),owners.astype(np.int32)))

    def frame(self,w):
        seg = self.src.segments
        s = np.searchsorted(seg[:,0],w,side='right')-1
        return seg[s,3,None],seg[s,5,None]

    def visual(self,w,v,owners):
        if self.assigned[w].any():
            raise ValueError('Overlapping source selection')
        self.assigned[w] = True
        shift,step = self.frame(w)
        q = np.rint((v-shift)/step)
        actual = shift+step*q
        pages = self.src.faces['page'][w]
        lo = np.full(len(self.src.pages),np.inf)
        hi = -lo
        np.minimum.at(lo,pages,actual.min(1))
        np.maximum.at(hi,pages,actual.max(1))
        for j in np.unique(pages).tolist():
            pg = self.src.pages[j]
            a,b = self.bounds.get(j,(pg[5],pg[8]))
            if lo[j]<a or hi[j]>b:
                self.bounds[j] = (min(a,int(np.floor(lo[j]))),max(b,int(np.ceil(hi[j]))))
        self.records(w,q,owners,0)
        return actual

    def match(self,tag,w,values,owners,required=None,covered=None):
        rows = self.contacts['wall-'+tag]
        if not rows:
            return 0
        old = np.concatenate([p for first,p in rows])
        ids = np.concatenate([first+np.arange(len(p)) for first,p in rows])
        p = self.src.faces['p'][w]
        normal = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
        vertical = (np.ptp(p[:,:,1],axis=1)>.37)&(abs(normal[:,1])<=.28*np.linalg.norm(normal,axis=1))
        positions = np.flatnonzero(vertical)
        i,j,y = pair(p[positions],old,values[positions])
        ref = positions[i]
        if covered is not None:
            covered[ref] = True
        if required is not None and len(np.setdiff1d(required,w[ref])):
            raise ValueError('A protected shell has no matching base contact')
        self.records(ids[j],np.rint(y*100),owners[ref],1)
        return len(j)

    def add_roof(self,owner,faces,source,*,selected=False):
        # A source face can have independent occupancy and visual roles.
        # Never manufacture a roof by extruding a plot or filling a hole.
        normal = np.cross(faces[:,1]-faces[:,0],faces[:,2]-faces[:,0])
        norm = np.linalg.norm(normal,axis=1)
        top = ((abs(normal[:,1]) if selected else normal[:,1])>.5*norm)&(norm>1e-5)
        edge = (abs(normal[:,1])<=.5*norm)&(norm>.002)&(np.ptp(faces[:,:,1],axis=1)>.105)
        for label,mask in [('roof',top),('edge',edge)]:
            rows = np.flatnonzero(mask)
            if not len(rows):
                continue
            rows = rows[np.argsort(owner[rows],kind='stable')]
            tags,n = np.unique(owner[rows],return_counts=True)
            for j,indices in zip(tags,np.split(rows,np.cumsum(n[:-1]))):
                part = self.part(j,'roof',source)
                kind = 'architecture-'+label+'-'+self.hosts[j]['key']
                if self.owners.setdefault(kind,part) != part:
                    raise ValueError('Overlapping support IDs')
                self.proposals[(kind,label)].append(faces[indices])

    def add_walk(self,j,role,source,triangles):
        # Only measured upper surfaces from the source model belong here.
        # Keep a separate support role from the roof to avoid false climbs.
        if not len(triangles):
            return
        part = self.part(j,role,source)
        kind = 'architecture-'+role+'-'+self.hosts[j]['key']
        if self.owners.setdefault(kind,part)!=part:
            raise ValueError('Conflicting walking surface '+kind)
        self.proposals[(kind,'deck')].append(triangles)

    def balconies(self,owners,faces,bands,covered):
        # A graded plane in the old vertical-only stream sometimes projected
        # onto its long edge. It does not replace the actual cap or soffit.
        n = np.cross(faces[:,1]-faces[:,0],faces[:,2]-faces[:,0])[:,1]
        existing = covered&(abs(n)<.00001)
        for label,mask in [('balcony',bands.top),('guard',bands.components&~bands.top&~existing)]:
            rows = np.flatnonzero(mask)
            if not len(rows):
                continue
            rows = rows[np.argsort(owners[rows],kind='stable')]
            tags,count = np.unique(owners[rows],return_counts=True)
            for j,indices in zip(tags,np.split(rows,np.cumsum(count[:-1]))):
                part = self.part(j,'balcony','walls')
                kind = 'architecture-'+label+'-'+self.hosts[j]['key']
                if self.owners.setdefault(kind,part) != part:
                    raise ValueError('Overlapping gallery IDs')
                self.proposals[(kind,label)].append(faces[indices])
        self.audit['balcony'] = dict(hosts=len(np.unique(owners[bands.top])),
            kept=int(np.sum(existing&bands.components)),**bands.counts)
        print('Balcony',self.audit['balcony'],flush=True)

    def bake(self):
        for (kind,label),batches in sorted(self.proposals.items()):
            part = self.owners[kind]
            prev = len(self.groups)
            support = label in ('roof','balcony','deck')
            for row,data in contact_pages('floor' if support else 'wall',np.concatenate(batches)):
                row[2] = kind
                self.groups.append(row)
                self.chunks.append(data)
                self.parts[part][5] += row[3]
                self.counts[label] += row[3]
                if support:
                    self.supports.add(kind)
            if len(self.groups)==prev:
                del self.owners[kind]

    def finish(self,dst):
        mesh,visual = encode(self.visible)
        contact,solid = encode(self.solid)
        limits = [[j,*bounds] for j,bounds in sorted(self.bounds.items())]
        atlas = self.src.atlas
        notes = [[self.hosts[i]['id'],reason] for i,reason in sorted(self.notes.items())]
        table = dict(schema=1,parts=self.parts,mesh=mesh,contact=contact,bounds=limits,
                     owners=sorted(self.owners.items()),notes=notes)
        if self.translations:
            table['translations'] = self.translations
        meta = dict(schema=1,geometry=atlas['geometry']['sha256'],contact=atlas['contact']['sha256'],
                    name='architecture',supports=sorted(self.supports),pages=self.groups,elevation=table)
        if self.renewal:
            if self.assigned[self.hidden].any():
                raise ValueError("A withdrawn surface is still in use")
            meta["renewal"] = self.renewal
        if any('arena.glb' in entry[2].split('+') for entry in self.parts):
            archive = Path('public/models/arena.glb.gz').read_bytes()
            meta['models'] = dict(arena=hashlib.sha256(archive).hexdigest())
        packet = binary(meta,b''.join(self.chunks)+visual+solid)
        archive = zipped(packet,7)
        if len(archive)>8*1024**2 or len(packet)>32*1024**2:
            raise ValueError('Layer exceeds runtime budget')
        row = dict(path='campus/architecture.bin.gz',bytes=len(archive),sha256=hashlib.sha256(archive).hexdigest())
        manifest = {**atlas,'layers':[r for r in atlas.get('layers',[]) if r['path']!=row['path']]+[row]}
        self.audit.update(geometry=meta['geometry'],contact=meta['contact'],source=self.src.atlas['source'],
                          lineage=self.src.proof['outputs']['lineage.u32'],arena=self.src.arena['asset']['sha256'],
                          mesh=mesh,wall=contact,new=self.counts,pages=len(self.groups),supports=len(self.supports),
                          parts=len(self.parts),bounds=len(limits),decoded=len(packet),archive=row)
        dst.mkdir(parents=True,exist_ok=False)
        (dst/'architecture.bin.gz').write_bytes(archive)
        (dst/'atlas.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False)+'\n')
        (dst/'catalog.json').write_bytes(compact(meta))
        (dst/'summary.json').write_text(json.dumps(self.audit,indent=2,ensure_ascii=False)+'\n')
        print('Visible',mesh,'paired',contact,'added',self.counts,'parts',len(self.parts))
        print('Supports',len(self.supports),'pages',len(self.groups),'decoded',len(packet),row)


def ordinary(layer,claims,notes,stats,*,balconies=False):
    layer.notes.update(notes)
    for c in claims:
        owners = layer.bind(c.owner,c.role,c.tag)
        bands = None
        covered = None
        if balconies and c.role=='detail' and c.tag=='walls':
            from .balconies import galleries
            q = layer.src.faces[c.faces]
            v = q['p'].astype('f8')
            v[:,:,1] = c.target
            bands = galleries(v,q['ink'],c.owner,layer.src.base)
            covered = np.zeros(len(v),bool)
            mask = bands.components
            owners[mask] = layer.bind(c.owner[mask],'balcony',c.tag)
        y = layer.visual(c.faces,c.target,owners)
        if c.role=='roof':
            p = layer.src.faces['p'][c.faces].astype('f8')
            p[:,:,1] = y
            layer.add_roof(c.owner,p,c.tag)
        else:
            required = c.faces if c.role=='shell' else None
            # Quantise contacts directly from the common authored height.
            # Neighbouring WSP fragments may store the same deck on 1 mm
            # and 2 mm grids. Rounding visual Y twice creates a 1 cm ridge.
            if bands is not None:
                y[bands.components] = c.target[bands.components]
            count = layer.match(c.tag,c.faces,y,owners,required,covered)
            stats[c.role+'Matched'] = count
            if bands is not None:
                layer.balconies(c.owner,v,bands,covered)
    layer.audit['rigid'] = stats
    print('Rigid',stats,flush=True)
