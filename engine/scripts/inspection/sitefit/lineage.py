# SPDX-License-Identifier: MIT
"""Recover face -> authored object for the three legacy tiled campuses.
No closest-surface or colour-only inference. The mapper replays the pinned
upstream cut, including newly triangulated paving and the graded apron.
"""
from identity import *
import argparse
import inspect
from collections import defaultdict,Counter

LOCK={**PINS,
    'layers.py':'6ace52e6596876275a2c3cd08a6a5d3869ebd841485cdebfb21f8c54e57cae06',
    'frontage.py':'c996b453703a3456ef176bf823f267d2aa3b547c94631001b8e4e4baf7c2e869'}
def static(pack,name):
    # Resolve dependencies from the pinned author kit, not another project's similarly named module.
    spec=importlib.util.spec_from_file_location(name,pack/(name+'.py'))
    m=importlib.util.module_from_spec(spec)
    sys.modules[name]=m;spec.loader.exec_module(m)
    return m

def lookup(groups,tag,centre,step):
    rows=groups[tag]
    starts=np.cumsum([0]+[r[0]//3 for r in rows])
    raw=np.memmap(SURVEY/(tag+'.raw'),mode='r',dtype=RAW).reshape(-1,3)
    check(len(raw)==starts[-1],tag+' span')
    ix=np.concatenate([np.arange(starts[i],starts[i+1])for i,r in enumerate(rows)
        if r[1]==0 and r[2:5]==centre and r[5:8]==step and r[-1]==0])
    ids=packed(raw['p'][ix],raw['ink'][ix])
    order=np.argsort(ids,kind='stable')
    return ids[order],ix[order]

def trace(kit,mesh,survey,site,out):
    for k,v in LOCK.items():check(sha256((kit/k).read_bytes()).hexdigest()==v,'Author kit changed '+k)
    static(kit,'greenery')
    frontage=static(kit,'frontage')
    layers=static(kit,'layers')
    layout=json.loads((kit/'layouts'/(site+'.json')).read_bytes())
    if site=='xy':frontage.prepare_frontage(survey,layout)
    source=next(a for a in load('walk')['sites']if a['id']==site)
    check(source['placement']==layout['placement'],'Placement changed '+site)
    groups=load('groups');tag='site-'+site
    centre=groups[tag][0][2:5];step=groups[tag][0][5:8]
    tables={name:lookup(groups,name,centre,step)for name in ['site-base',tag]}
    objects=[];corners=[];colours=[];levels=[];rows=[]
    inputs=layers.models(mesh,layout)
    for p,ink,base in inputs:
        # The producer does not serialize a source span. Read the current source
        # of the yield; never depend on order after spatial sorting.
        state=inspect.getgeneratorlocals(inputs)
        if inputs.gi_yieldfrom is not None or 'f'in state:break
        note=dict(name=state['name'],group=state['group'],source=int(state['index']))
        key=len(objects);objects.append(note)
        sel=ink[:,0,3]==0
        if not sel.any():continue
        pos=np.rint((transform(layout,p[sel])-centre)/step)
        check(abs(pos).max()<=32767,'Invalid frame '+note['name'])
        n=np.cross((pos[:,1]-pos[:,0])*step,(pos[:,2]-pos[:,0])*step)
        ok=np.linalg.norm(n,axis=1)>1.e-10
        corners.append(pos[ok].astype('<i2'));colours.append(ink[sel][ok])
        levels.append(base[sel][ok]);rows.append(np.full(ok.sum(),key,'i4'))
    inputs.close()
    q,c,b,o=map(np.concatenate,[corners,colours,levels,rows])
    counts=Counter()
    spans_out={}
    for layer,base in [('site-base',True),(tag,False)]:
        ids,ix=tables[layer]
        k=np.flatnonzero(b==base)
        wanted=packed(q[k],c[k]);m=ids.searchsorted(wanted)
        ok=(m<len(ids))&(ids[np.minimum(m,len(ids)-1)]==wanted)
        check(ok.all(),(layer,'unmatched',int((~ok).sum()),[objects[t]for t in np.unique(o[k[~ok]])[:3]]))
        # Multiplicities can differ for coincident exported triangles. Never
        # give a face to two independent objects; exclude ambiguous copies.
        order=np.argsort(wanted,kind='stable')
        sorted_ids=wanted[order]
        first=np.r_[0,np.flatnonzero(sorted_ids[:-1]!=sorted_ids[1:])+1]
        n=np.diff(np.r_[first,len(order)])
        unique=sorted_ids[first]
        start=ids.searchsorted(unique);size=ids.searchsorted(unique,side='right')-start
        obj=o[k[order]]
        owner=np.minimum.reduceat(obj,first)
        owner[np.maximum.reduceat(obj,first)!=owner]=-1
        valid=(size==n)&(owner>=0)
        at=np.repeat(start[valid]-np.cumsum(size[valid])+size[valid],size[valid])
        uid=ix[at+np.arange(len(at))]
        names=np.repeat(owner[valid],size[valid])
        spans_out[layer]=np.stack([uid,names],1).astype('<u4')
        counts.update(dict(accepted=len(uid),ambiguous=len(k)-len(uid)))
        for r,num in zip(*np.unique(names,return_counts=True)):objects[r][layer]=int(num)
    out.mkdir(exist_ok=True,parents=True)
    meta=dict(schema=1,source=site,placement=layout['placement'],counts=counts,objects=objects,
              inputs={f.name:sha256(f.read_bytes()).hexdigest()for f in [mesh/(site+'.npz'),mesh/(site+'.json')]})
    (out/(site+'.json')).write_text(json.dumps(meta,ensure_ascii=False,indent=1)+'\n')
    np.savez(out/(site+'.npz'),**spans_out)
    print(site,counts,len(objects),'source yields')

def source_map(l,folder,site):
    meta=json.loads((folder/(site+'.json')).read_bytes())
    objects=meta['objects']
    with np.load(folder/(site+'.npz'))as spans:
        rows=np.concatenate([spans[k]+np.array([l.names.index(k)<<24,0],dtype='u4')for k in spans])
    order=np.argsort(rows[:,0]);tab=rows[order]
    def names(labels):
        i=tab[:,0].searchsorted(labels).clip(max=len(tab)-1)
        return np.where(tab[i,0]==labels,tab[i,1].astype('i4'),-1)
    return objects,names

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for key in ['kit','mesh','survey','out']:p.add_argument('--'+key,required=True,type=Path)
    p.add_argument('sites',nargs='*',default=['xy','js','hs'])
    a=p.parse_args()
    for site in a.sites:trace(a.kit,a.mesh,a.survey,site,a.out)
