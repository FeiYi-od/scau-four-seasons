# SPDX-License-Identifier: MIT
"""Source-addressed replacements and grading. Original WSP and contacts stay immutable."""
from collections import defaultdict,Counter
from pathlib import Path
import json,gzip,hashlib
import numpy as np
from inspection.shells import unpack,signed_scene
from structures.source import FACE
from common import SURVEY,load

def sha(data):
    return hashlib.sha256(data).hexdigest()

def spans(ids):
    if not len(ids):return []
    values=np.unique(ids).astype(int)
    i=np.r_[0,np.flatnonzero(np.diff(values)>1)+1]
    return np.stack([values[i],np.diff(np.r_[i,len(values)])],axis=1).tolist()

def decode(b,n,i,j):
    p=np.frombuffer(b,'u1',n*18).reshape(18,n).T.copy().view('<i2').reshape(-1,3,3)
    return p*.01+[32*i,0,32*j]

def fall(t):
    t=np.clip(t,0,1)
    return t*t*(3-2*t)

def bank(x,z,y):
    # R78 preview controls from the South district's east-bank reconstruction,
    # converted to the game datum. The high Dingying Road edge is unchanged.
    line=np.interp(z,[376,381.4,390.6,394.2,402,409.6,415.8,424.6,429.6,434.8,438.2,444],
        [-325,-325.85,-327.60,-330.05,-330.25,-329.65,-329.02,-327.32,-325.85,-325.55,-321.10,-325])
    court=(z>=390.1)&(z<=410.15)
    inlet=(z>410.15)&(z<413.2)
    south=(z>=428.9)&(z<=436)
    edge=np.select([court,inlet,south],[-317.8,-320.50,-319.40],default=line+2.95)
    shelf=np.select([court,inlet,south],[-5.22,-5.65,-5.26],default=-5.35)-6.13
    t=fall((x-edge)/(-300.5-edge))
    slope=shelf+.35+(y-shelf-.35)*t**.88
    stair=-11.43+np.clip((x+317.8)/16.6,0,1)*5.13
    s=fall((z-394.9)/1.4)*fall((408.4-z)/1.4)
    top=np.where(x<edge,shelf,slope+(np.minimum(stair,slope)-slope)*s)
    weight=fall((z-374)/5)*fall((443-z)/5)*fall((x+336)/3)*fall((-299.5-x)/1.1)
    return y+np.minimum(0,top-y)*weight

class Ledger:
    def __init__(self,base,cache):
        public=base/'public'
        self.base=base
        self.atlas=json.loads((base/'content/campus/atlas.json').read_bytes())
        files=self.atlas
        def read(ref):
            v=(public/ref['path']).read_bytes()
            if sha(v)!=ref['sha256']:raise ValueError(ref['path'])
            return unpack(gzip.decompress(v))
        v=json.loads((cache/'lineage.json').read_bytes())
        if v['inputs']['geometry']!=files['geometry']['sha256']:raise ValueError('Different scene')
        for k in ['lineage.u32','scene.bin','segments.npy']:
            with (cache/k).open('rb') as f:
                if hashlib.file_digest(f,'sha256').hexdigest()!=v['outputs'][k]:raise ValueError('Invalid '+k)
        wsp,_=unpack(signed_scene(public/'campus',files['geometry']))
        self.pages=wsp['pages']
        self.first=np.cumsum([0]+[p[3] for p in self.pages])
        self.faces=np.memmap(cache/'scene.bin',mode='r',dtype=FACE)
        self.labels=np.memmap(cache/'lineage.u32',mode='r',dtype='<u4')
        self.blocks=np.load(cache/'segments.npy')
        if self.first[-1]!=len(self.labels) or len(self.faces)!=len(self.labels):raise ValueError('Incomplete scene')
        tags=load('groups')
        self.names=list(tags)
        districts=load('districts')['sites']
        self.ranges={}
        at=0
        for k,row in zip(districts,tags['districts'],strict=True):
            if row[0]//3!=districts[k]['triangles']:raise ValueError(k)
            self.ranges[k]=(at,at+row[0]//3)
            at+=row[0]//3
        self.legacy=np.flatnonzero(self.labels>>24==self.names.index('districts'))
        self.replaced_doors={}
        self.occupied=defaultdict(list)
        self.contacted=defaultdict(list)
        self.grids=set()
        self.road_chunks=set()
        self.road_edits=set()
        self.road=None
        self.moved=set()
        road_grid=[]
        road_trees=[]
        refined=[]
        for r in files['layers']:
            h,data=read(r)
            if 'elevation' in h:
                self.parent=r['sha256']
                self.arch=h
                self.arch_body=data
                self.prepare_owners(h,data)
            if 'roadbed' in h:
                self.road=r['sha256']
                road_grid=h['roadbed']['grid']
                road_trees=h['roadbed']['roots']
                refined.extend(h['roadbed'].get('refine',[]))
                self.road_chunks.update((s['page'],s['chunk'])for s in h['roadbed'].get('render',[]))
                for row in h['roadbed'].get('grid',[]):self.road_edits.add(row[0])
            installs=h.get('placements',[])+([h['renewal']]if 'renewal'in h else [])
            for installed in installs:
                for chunk in installed['render']:
                    dest=self.occupied[chunk['page'],chunk['chunk']]
                    dest.extend(chunk['drop'])
                    dest.extend((i//3,1)for i,_,_ in chunk['lower'])
                for row in installed['physical']:self.contacted[row['id']].extend(row['drop'])
                self.grids.update(row[0]for row in installed.get('grid',[]))
                self.grids.update(row[0]for row in installed.get('survey',{}).get('grid',[]))
                self.moved.update(row[0]for row in installed.get('trees',[]))
        h,self.base_body=read(files['contact'])
        self.shape=h
        self.cols=1+h['width']//h['step']
        n=self.cols*(1+h['height']//h['step'])
        cells=(self.cols-1)*(n//self.cols-1)
        width=4*(self.cols-1)+1
        for p,_ in refined:
            x,z=p%width,p//width
            for i in range((x-1)//4,x//4+2):
                for j in range((z-1)//4,z//4+2):self.road_edits.add(i+j*self.cols)
        d=np.frombuffer(self.base_body,'u1',n*2).reshape(2,n).T.copy().view('<i2')
        self.grid=np.cumsum(d.reshape(-1,self.cols),axis=1,dtype='<i2').ravel()
        start=n*2+(n+7)//8+(cells+7)//8+12*h['trees']
        t=np.frombuffer(self.base_body,'u1',12*h['trees'],start-12*h['trees'])
        self.roots=t.reshape(6,2,-1).transpose(2,0,1).copy().view('<i2').reshape(-1,6)/[10,100,10,100,100,1]
        for k,_,y in road_trees:self.roots[k,1]=y*.01
        for k,_,y in road_grid:self.grid[k]=y
        self.contacts=[]
        for src,rows,offset in [('base',h['pages'],start),('architecture',self.arch['pages'],0)]:
            first=0
            for i,j,kind,count,x0,z0,x1,z1 in rows:
                self.contacts.append((i,j,kind,count,x0,z0,x1,z1,first,src,offset))
                first+=count
                offset+=count*18
        self.contact_owner=dict(self.arch['elevation'].get('owners',[]))
        self.plots={p['key']:p for p in json.loads((base/'content/campus/plots.json').read_bytes())}

    def prepare_owners(self,h,data):
        at=sum(row[3] for row in h['pages'])*18
        self.parts=h['elevation']['parts']
        self.owned=defaultdict(list)
        for i,p in enumerate(self.parts):self.owned[p[0]].append(i)
        self.channels={}
        for key in ['mesh','contact']:
            n,size=h['elevation'][key]
            ranges=np.frombuffer(data,'<u4',n*2,at).reshape(-1,2)
            at+=n*8
            self.channels[key]=(ranges[:,0],ranges[:,1]&65535,ranges[:,1]>>16)
            at+=size*6
        assert at==len(data)

    def claims(self,host,kind):
        first,count,ids=self.channels[kind]
        take=np.isin(ids,self.owned[host])
        if not np.any(take):return np.empty(0,dtype='i8')
        return np.concatenate([np.arange(int(i),int(i+j)) for i,j in zip(first[take],count[take])])

    def blocks_near(self,bounds):
        x0,z0,x1,z1=bounds
        ids=[i for i,pg in enumerate(self.pages) if pg[7]>=x0 and pg[9]>=z0 and pg[4]<=x1 and pg[6]<=z1]
        for n in np.flatnonzero(np.isin(self.blocks[:,7],ids)):
            s,count,x,y,z,step,mat,i,j=self.blocks[n]
            i,j,s,count=int(i),int(j),int(s),int(count)
            yield (self.pages[i][11],j,s-int(self.first[i]),s,count,float(y),float(step),int(mat))

    def physical_near(self,bounds,include=None):
        x0,z0,x1,z1=bounds
        for i,j,k,n,l,t,r,b,first,src,at in self.contacts:
            if r<x0 or b<z0 or l>x1 or t>z1:continue
            if include and k not in include:continue
            name=f'surface.{k}.{i}.{j}'
            body=self.base_body if src=='base'else self.arch_body
            yield name,k,first,src,decode(body[at:at+n*18],n,i,j)

    def replace(self,record,*,grade=None,inspect=None,trees=None,withdraw=()):
        site,asset,parcel=record['id'],record['asset'],record.get('parcel')
        host='campus.plot.'+str(parcel)
        vis=self.claims(host,'mesh')
        hit=self.claims(host,'contact')
        if site in self.replaced_doors:
            steps,walls=self.replaced_doors[site]
            vis=np.union1d(vis,steps)
            hit=np.union1d(hit,walls)
        legacy=None
        if site=='center-zhuyuan':legacy=site
        if site=='center-info-building':
            from info_louvers import roof_faces
            legacy='center-lib-info'
            vis=np.union1d(vis,roof_faces(self,record))
        if site=='center-dingying':
            from dingying_roof import roof_faces
            vis=np.union1d(vis,roof_faces(self,record))
        if legacy:
            a,b=self.ranges[legacy]
            raw=self.labels[self.legacy]&0xffffff
            vis=np.union1d(vis,self.legacy[(raw>=a)&(raw<b)])
        bounds=record['bounds']
        (x0,_,z0),(x1,_,z1)=bounds
        box=(x0-16,z0-16,x1+16,z1+16)
        stats=Counter()
        red,old,grid=[],[],[]
        retire=[]
        graded=[]
        for i in self.owned[host]:
            if self.parts[i][1]=='roof'and self.parts[i][5]:retire.append(host+'.roof')
        for page,chunk,frag,first,count,base,step,mat in self.blocks_near(box):
            if (page,chunk)in self.road_chunks:continue
            a,b=vis.searchsorted([first,first+count])
            remove=np.zeros(count,bool)
            remove[vis[a:b]-first]=True
            lower=[]
            values=self.faces[first:first+count]
            p=values['p']
            addr=self.labels[first:first+count]
            tags=addr>>24
            for start,end,rgb in withdraw:
                span=(addr>=start)&(addr<=end)
                if span.any():
                    if not np.all(values['ink'][span,:3]==rgb):raise ValueError('Source range changed')
                    remove|=span
            inside=None
            if grade is not None or inspect is not None:
                inside=np.flatnonzero((p[:,:,0].max(1)>box[0])&(p[:,:,0].min(1)<box[2])&
                    (p[:,:,2].max(1)>box[1])&(p[:,:,2].min(1)<box[3]))
                if len(inside) and inspect:
                    remove[inside]|=inspect(p[inside],tags[inside],values['ink'][inside])
            protect=np.zeros(count,bool)
            for i,n in self.occupied[page,chunk]:protect[i:i+n]=True
            remove[protect]=False
            drop=spans(np.flatnonzero(remove))
            if grade is not None and mat==0:
                ok=inside[~(protect|remove)[inside]]
                if len(ok):
                    ink=values['ink'][ok]
                    # Paths and cut shoreline ribbons often *replace* grass.
                    # Regrade their vertices too, never remove the shared strip.
                    take=ink[:,3]==4
                    for rgb in ([174,170,153],[170,148,122],[179,171,146]):
                        take|=np.all(ink[:,:3]==rgb,axis=1)
                    src=ok[take]
                    if len(src):
                        xyz=p[src].astype('f8').reshape(-1,3)
                        x,y,z=xyz.T
                        expected=grade(x,z,y)
                        q=np.rint((y-base)/step).astype(int)
                        after=np.clip(np.rint((expected-base)/step),-32768,32767).astype(int)
                        addr=(src[:,None]*3+np.arange(3)).reshape(-1)
                        edits=np.flatnonzero(after<q)
                        lower=np.stack([addr[edits],q[edits],after[edits]],axis=1).tolist()
            if drop or lower:
                red.append(dict(page=page,chunk=chunk,fragment=frag,faces=count,drop=drop,lower=lower))
                self.occupied[page,chunk].extend(drop)
                self.occupied[page,chunk].extend((v//3,1) for v,_,_ in lower)
                stats['drop']+=int(remove.sum())
                stats['lower']+=len(lower)
        if grade:
            h=self.shape
            rr=np.arange(max(0,int((box[1]-h['z'])/h['step'])),min(len(self.grid)//self.cols,int((box[3]-h['z'])/h['step'])+1))
            cc=np.arange(max(0,int((box[0]-h['x'])/h['step'])),min(self.cols,int((box[2]-h['x'])/h['step'])+1))
            j=(rr[:,None]*self.cols+cc).ravel()
            oldh=self.grid[j].astype(int)
            new=np.rint(grade((j%self.cols)*h['step']+h['x'],(j//self.cols)*h['step']+h['z'],oldh*.01)*100).astype(int)
            grid=[[int(k),int(before),int(after)] for k,before,after in zip(j,oldh,new)
                  if after<before and k not in self.grids]
            graded=[row for row in grid if row[0] in self.road_edits]
            if graded:stats['survey']=len(graded)
            self.grids.update(row[0] for row in grid)
            grid=[row for row in grid if row[0] not in self.road_edits]
            stats['grid']=len(grid)
        for name,k,first,src,v in self.physical_near(box):
            n=len(v)
            remove=np.zeros(n,bool)
            if src=='base':
                a,b=hit.searchsorted([first,first+n])
                remove[hit[a:b]-first]=True
            else:
                owner=self.contact_owner.get(k)
                if owner in self.owned[host] and self.parts[owner][1]!='roof':
                    remove[:]=True
            if inspect:remove|=inspect(v,k,None)
            for i,num in self.contacted[name]:remove[i:i+num]=False
            if remove.any():
                drop=spans(np.flatnonzero(remove))
                old.append(dict(id=name,faces=n,drop=drop))
                self.contacted[name].extend(drop)
                stats['physical']+=int(remove.sum())
        stats['roof']=len(retire)
        if not red and not old and not grid and not retire and not graded and not trees:return None,stats
        cut=dict(site=site,asset=asset,sha256=record['glbSHA256'],retire=retire,grid=grid,physical=old,render=red)
        if graded:cut['survey']=dict(road=self.road,grid=graded)
        if grade and trees is not None:
            x,y,z=self.roots[:,:3].T
            ids=np.flatnonzero((x>box[0])&(x<box[2])&(z>box[1])&(z<box[3]))
            for k,h in zip(ids,grade(x[ids],z[ids],y[ids])):
                if k not in self.moved and k not in trees and h<y[k]-.08:trees[k]=[x[k],h,z[k]]
        if trees:
            cut['trees']=[]
            for k,xyz in sorted(trees.items()):
                if k in self.moved:raise ValueError('Duplicate tree relocation')
                self.moved.add(k)
                cut['trees'].append([int(k),*np.rint(100*np.r_[self.roots[k,:3],xyz]).astype(int).tolist()])
            stats['trees']=len(trees)
        return cut,stats
