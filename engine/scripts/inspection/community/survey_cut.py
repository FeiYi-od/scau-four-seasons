# SPDX-License-Identifier: MIT
"""Reversible openings in a single named WSP host. No area-wide masks or mesh surgery in Blender."""
from openings import fragments,touches
from pathlib import Path
import numpy as np,json

def area(t):
    return np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)*.5

def cut(p,box):
    for i in np.flatnonzero(touches(p,box)):
        before=p[i]
        rest=np.asarray(list(fragments(before,box)),dtype='f8').reshape(-1,3,3)
        rest=rest[area(rest)>1e-8]
        diff=area(before[None])[0]-area(rest).sum()
        if diff< -1e-6:raise ValueError('Cut produced overlapping fragments')
        if diff>1e-7:yield i,rest

def walled_bay(v,legacy,box):
    """Select the named district's visual face range, plus its own wall contacts.

    A portal cutting only part of a long facade must put back all untouched areas.
    Source keys in the audit refer to the original, immutable packet. Never let the cut
    consume arbitrary terrain, neighbouring models, roof contacts or entrance plinths.
    """
    l=v.region.ledger
    bounds=np.asarray(box,float)
    rng=(bounds[0,0]-2,bounds[0,2]-2,bounds[1,0]+2,bounds[1,2]+2)
    a,b=l.ranges[legacy]
    src=l.labels[l.legacy]&0xffffff
    want=l.legacy[(src>=a)&(src<b)]
    render=[];physical=[]
    audit={'source':legacy,'box':bounds.tolist(),'visual':[],'contact':[]}
    for page,chunk,frag,first,count,*_ in l.blocks_near(rng):
        lo,hi=want.searchsorted([first,first+count])
        if lo==hi:continue
        ids=want[lo:hi]
        p=l.faces['p'][ids].astype('f8')
        for j,rem in cut(p,bounds):
            k=int(ids[j])
            if any(start<=k-first<start+n for start,n in l.occupied[page,chunk]):
                raise ValueError(('Overlap with active layer',page,chunk,k))
            render.append(k)
            label=int(l.labels[k])&0xffffff
            audit['visual'].append([page,chunk,k-first,label,len(rem)])
            if not len(rem):continue
            s=v.frame(room='原首层保留部分').part('开间裁边 · 原墙 '+str(label),'wall')
            v.store(s,rem,bytes(l.faces['ink'][k,:3]).hex(),'paint')
    for name,k,first,src,t in l.physical_near(rng):
        if not(src=='base'and k=='wall-districts'):continue
        for i,rem in cut(t.astype('f8'),bounds):
            if any(start<=i<start+n for start,n in l.contacted[name]):raise ValueError('Existing portal '+name)
            physical.append(int(first+i))
            audit['contact'].append([name,int(i),len(rem)])
            if len(rem):v.add('shell',rem)
    if not render or not physical:raise ValueError('Missing door source for '+legacy)
    l.replaced_doors[v.site]=(np.array(sorted(render)),np.array(sorted(physical)))
    (v.region.out/(legacy+'-portal.json')).write_text(json.dumps(audit,ensure_ascii=False,indent=1)+'\n')
    return len(render),len(physical)
