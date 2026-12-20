# SPDX-License-Identifier: MIT
"""Bake terrain, contact and material ownership into one optional site layer."""
import argparse
from collections import Counter,defaultdict
import shapely as sh
from lineage import source_map
from identity import *
from section import Section,read

def work_frame(site):
    t=site['placement'];a=t['angle'];r=t['scale']
    c,s=np.cos(a),np.sin(a)
    # local U,V,rise -> X,Y,Z. Never scale or drape the height of a building.
    origin=np.asarray(world(site,[0,0,0]))
    basis=np.array([[c*r,0,-s*r],[-s*r,0,-c*r],[0,1,0]])
    inv=np.linalg.inv(basis)
    return (lambda p:(p-origin)@inv),(lambda p:p@basis+origin)

def change(a,b):
    ix=np.flatnonzero(a.ravel()!=b.ravel())
    return np.stack([ix,a.ravel()[ix],b.ravel()[ix]],1).astype(int).tolist()

def applied(p,orig,method,placement):
    # Match the exact signed integer grid of the active WSP page.
    base=np.asarray(placement[2:5]);step=placement[5]
    q=np.rint((p-base)/step).astype('i4')
    r=np.rint((orig-base)/step).astype('i4')
    check(np.max(np.abs(q))<=32767,method+' overflow')
    return r,q

class Assembly:
    def __init__(self,ledger,folder,trace,site,other=None):
        self.l=ledger;self.base=folder;self.site=site;self.trace=trace
        self.layout=next(s for s in load('walk')['sites']if s['id']==site)
        self.local,self.world=work_frame(self.layout)
        e=self.e=Section(folder).lineage(ledger)
        check(e.meta['contact']==ledger.atlas['contact']['sha256'] and
              e.meta['navigation']==ledger.atlas['navigation']['sha256'],'Stale contact survey')
        check(not any(a['path']=='campus/sitefit.bin.gz'for a in e.meta['layers']),'Capture unassembled map first')
        objects,find=source_map(ledger,trace,site)
        self.objects=objects
        self.owner=find(e.labels)
        self.src=np.array([o['source']for o in objects]+[-1])[self.owner]
        self.ink=e.tris['ink'];self.stage=e.view.p
        self.material=self.ink[:,3]
        self.style=np.zeros(len(e.tris),dtype='u1')
        self.omit=np.zeros(len(e.tris),dtype=bool)
        self.positions={}
        self.stats={}
        self.faces=[]
        self.contact={}
        self.grid=[];self.roots=[]
        self.labels=defaultdict(list)
        self.display=[]
        self.fit=None
        self.roadbed=next(r['sha256'] for r in e.meta['layers']if r['path']=='campus/roadbed.bin.gz')
    def apply(self,ids,p):
        for i,xyz in zip(ids,p,strict=True):
            check(i not in self.positions,'Overlapping construction operations')
            self.positions[i]=xyz
    def colour(self,ids,style):
        check(not self.material[ids].any(),'Attempt to recolour an atlas, road or glass')
        check(not self.style[ids].any(),'Two finishes on one face')
        self.style[ids]=style
    def display_rows(self):
        l,e=self.l,self.e
        ix=np.unique(np.r_[np.flatnonzero(self.omit|(self.style>0)),list(self.positions)].astype(int))
        check(not self.style[self.omit].any(),'Finishing a retired face')
        lookup={(l.pages[int(b[7])][11],int(b[8])):b for b in l.blocks}
        for j in np.unique(e.si[ix]):
            page,ch,band,first,n,_=e.scene[j]
            keys=ix[e.si[ix]==j]
            keys=keys[np.argsort(e.tris['face'][keys])]
            ids=e.tris['face'][keys].astype(int)
            check(len(np.unique(ids))==len(ids),'Unresolved draped fan '+page)
            check(ids[-1]<n,'Invalid corner')
            for a,b in l.occupied.get((page,ch),[]):
                check(not np.any((ids>=a)&(ids<a+b)),'Conflict with placement '+page)
            row=dict(page=page,chunk=ch,fragment=first,faces=n)
            loc=np.flatnonzero(self.omit[keys])
            if loc.size:row['omit']=spans(ids[loc])
            loc=np.flatnonzero(self.style[keys])
            if loc.size:
                styles=self.style[keys[loc]];a=ids[loc]
                stops=np.r_[0,np.flatnonzero((np.diff(a)!=1)|(np.diff(styles)!=0))+1,len(a)]
                row['finish']=[[int(a[i]),int(k-i),int(styles[i])] for i,k in zip(stops[:-1],stops[1:])]
            move=[idx for idx in keys if idx in self.positions]
            if move:
                block=lookup[page,ch]
                before,after=applied(np.array([self.positions[idx]for idx in move]),self.stage[move],page,block)
                raw=np.rint((l.faces['p'][e.ids[move]]-block[2:5])/block[5]).astype('i4')
                check(np.array_equal(raw,before),'Pre-existing drape, review '+page+'/'+str(ch))
                lines=change(before,after)
                for r in lines:r[0]=9*int(e.tris['face'][move[r[0]//9]])+r[0]%9
                if lines:row['move']=lines
            if len(row)>4:self.display.append(row)
        self.stats['moves']=sum(len(r.get('move',[]))for r in self.display)
        self.stats['omits']=int(self.omit.sum())
        self.stats['paints']={str(k):int(n)for k,n in zip(*np.unique(self.style,return_counts=True))if k}
        return self.display
    def plate(self,tri,kind):
        self.faces.append((kind,self.world(np.asarray(tri))))
    def report(self):
        self.display_rows()
        self.stats.update(ground=len(self.grid),roots=len(self.roots),blocks=len(self.display),contacts=len(self.contact))
        return dict(schema=1,roadbed=self.roadbed,grid=self.grid,roots=self.roots,display=self.display,
            contact=list(self.contact.values())),self.stats,self.faces

def package(l,plans,out,library=None,trim=(),models=None):
    from common import compact
    out=Path(out);out.mkdir(parents=True,exist_ok=True)
    blocks={};stats={};pieces=defaultdict(list);materials={}
    fit=dict(schema=1,roadbed=plans[0][1]['roadbed'],grid=[],roots=[],display=[],contact=[])
    for site,part,meta,faces in plans:
        stats[site]=meta
        for key in ('grid','roots','display','contact'):fit[key].extend(part[key])
        for kind,p in faces:
            label='sitefit-'+site+'-'+kind
            materials[label]='stone'
            ii=np.floor(p[:,[0,2]].mean(0)/32).astype(int)
            pieces[(int(ii[0]),int(ii[1]),label)].append(p)
    for key in ['grid','roots']:
        fit[key].sort()
        check(len({r[0]for r in fit[key]})==len(fit[key]),'Duplicate '+key)
    # Neighbouring authors routinely share one streaming chunk. Merge their
    # disjoint faces, never let the last writer replace a whole page.
    for r in fit['display']:
        key=(r['page'],r['chunk'])
        if key not in blocks:blocks[key]=r;continue
        prev=blocks[key]
        check(all(r[k]==prev[k]for k in ['fragment','faces']),'Stale native geometry')
        for k in ['omit','finish','move']:
            if k in r:prev.setdefault(k,[]).extend(r[k])
    fit['display']=list(blocks.values())
    for r in fit['display']:
        for k in ['omit','finish','move']:r.get(k,[]).sort()
        prev=-1
        for i,count,*_ in sorted(r.get('omit',[])+r.get('finish',[])):
            check(i>prev,('Overlapping surface ownership',r['page'],r['chunk'],i))
            prev=i+count-1
        check(len({k[0]for k in r.get('move',[])})==len(r.get('move',[])),'Regraded twice')
    check(len({b['page']for b in fit['contact']})==len(fit['contact']),'Conflicting contact ownership')
    h=dict(schema=1,name='sitefit',geometry=l.atlas['geometry']['sha256'],contact=l.atlas['contact']['sha256'],
        supports=sorted(materials),materials=materials,pages=[],fit=fit)
    body=[]
    for (x,z,kind),vals in sorted(pieces.items()):
        p=np.asarray(vals)
        q=np.rint((p-[x*32,0,z*32])*100)
        check(abs(q).max()<32767,'Contact offset overflow')
        h['pages'].append([x,z,kind,len(p),*np.floor(p[:,:,[0,2]].min((0,1))).astype(int).tolist(),
            *np.ceil(p[:,:,[0,2]].max((0,1))).astype(int).tolist()])
        body.append(q.astype('<i2').view('u1').reshape(-1,18).T.copy().tobytes())
    if library:
        fit['paint'],sheets=library
        body.append(sheets)
    if trim:
        check(library,'Aprons need the material library')
        fit['aprons']=[]
        for part in trim:
            entry,raw=part.finish()
            fit['aprons'].append(entry);body.append(raw)
        if models:h['models']=models
    data=compact(h)
    payload=gzip.compress(len(data).to_bytes(4,'little')+data+b''.join(body),compresslevel=9,mtime=0)
    file=dict(path='campus/sitefit.bin.gz',sha256=sha256(payload).hexdigest(),bytes=len(payload))
    (out/'sitefit.bin.gz').write_bytes(payload)
    (out/'report.json').write_text(json.dumps(dict(file=file,zones=stats),indent=2,ensure_ascii=False)+'\n')
    print(stats,file)
