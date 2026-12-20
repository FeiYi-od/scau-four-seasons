# SPDX-License-Identifier: MIT
"""Bind complete old canopy assemblies to the axis of their R74.4 porch.

The old façade generator placed some canopies half a bay to one side. Resolve
the cap and both posts as one original assembly. Require all 26 triangles
and signed wall contacts. Preserve the authored depth, orientation, spans
and eave. A height field may only extend the lower ends of the posts.
"""
from collections import Counter
import numpy as np
import shapely as sh
from scipy.spatial import cKDTree

from .entrances import read
from .layer import pair


def identify(src):
    catalog=read(src)
    doors=[e for e in catalog['items'] if e.get('route')]
    goals=np.asarray([e['route']['centers'][0] for e in doors])[:,[0,2]]
    plots={p['key']:k for k,p in enumerate(src.plots)}
    locations=cKDTree(goals)
    indices,faces,heights=src.frames('walls')
    mask=(faces['ink']==[226,221,208,0]).all(1)
    refs=indices[mask]
    v=faces['p'][mask][:,:,[0,2]].astype('f8')
    y=heights[mask].astype('f8')
    # The two top triangles share the long diagonal. Both agree at the
    # same source centre, even if their WSP pages have different precision.
    edges=v-np.roll(v,-1,axis=1)
    length=np.linalg.norm(edges,axis=2)
    ids=np.flatnonzero((np.ptp(y,axis=1)<.005)&(abs(length.min(1)-2.73)<.006)&
                       (abs(np.sort(length,1)[:,1]-6.1)<.006))
    index=cKDTree(v.mean(1))
    matches={}
    for k in ids:
        h=y[k,0]
        along=edges[k,np.argmin(length[k])]/length[k].min()
        j=length[k].argmax()
        center=(v[k,j]+v[k,(j+1)%3])/2
        for d in locations.query_ball_point(center,3.6):
            e=doors[d]
            p=plots[e['key']]
            if not abs(h-src.original[p]-3.52)<.011:
                continue
            delta=goals[d]-center
            axis=np.array(e['axis'])*[1,-1]
            out=along*np.sign(along@axis)
            side=out[::-1]*[-1,1]
            if abs(out@axis)<.9995 or abs(delta@out+.645)>.09:
                continue
            q=np.asarray(index.query_ball_point(center,3.75))
            xy=v[q]-center
            t,b,z=xy@side,xy@out,y[q]-h
            cap=(abs(abs(t)-3.05)<.009)&(abs(abs(b)-1.365)<.009)&(abs(abs(z+.14)-.14)<.008)
            post=(abs(abs(abs(t)-2.31)-.17)<.009)&(abs(abs(b-.72)-.235)<.009)&(abs(abs(z+1.92)-1.635)<.008)
            pieces=[cap.all(1),post.all(1)&(t[:,0]>0),post.all(1)&(t[:,0]<0)]
            seq=np.concatenate([q[u] for u in pieces])
            hit=dict(entry=e,w=refs[seq],host=p,raw=y[seq],center=center,
                     side=side,out=out,amount=delta@side,counts=[int(r.sum()) for r in pieces])
            matches.setdefault(e['row'],[]).append(hit)
    return matches


def spans(w,scale):
    # Every face in one run uses the same quantisation unit. Author the
    # integer displacement once, make every chunk exactly represent it.
    order=np.argsort(w)
    face=w[order]
    unit=np.rint(scale[order]*1e6).astype('i8')
    st=np.r_[0,np.flatnonzero((np.diff(face)!=1)|(np.diff(unit)!=0))+1]
    return np.stack([face[st],np.diff(np.r_[st,len(face)]),unit[st]],1).tolist()


def compile_porticoes(layer,claims,grid):
    src=layer.src
    groups=identify(src)
    rows=layer.contacts['wall-walls']
    old=np.concatenate([p for _,p in rows])
    address=np.concatenate([i+np.arange(len(p)) for i,p in rows])
    source_ids=np.load(src.cache/'walls-ids.npy',mmap_mode='r')
    stats=Counter()
    plans=[]
    reports=[]
    used=set()
    for key,hits in sorted(groups.items()):
        if key in layer.withdrawn:
            continue
        hit=hits[0]
        e=hit['entry']
        w=hit['w']
        center=hit['center']
        t=hit['amount']
        report=dict(key=e['key'],entry=e['index'],row=key,center=center.round(4).tolist(),
                    offset=round(float(t),5),faces=len(w),
                    source=sorted(source_ids[src.labels[w]&0xffffff].tolist()))
        reports.append(report)
        if (len(hits)!=2 or not np.array_equal(np.sort(w),np.sort(hits[-1]['w'])) or
                np.linalg.norm(center-hits[-1]['center'])>.005):
            report['status']='ambiguous'
            continue
        if hit['counts']!=[10,8,8] or len(np.unique(w))!=26:
            report['status']='partial'
            continue
        if used.intersection(w.tolist()):
            raise ValueError('An entrance assembly cannot have two hosts')
        used.update(w.tolist())
        # An odd facade cell can put the canopy half a bay (1.5–2.4 m)
        # off axis. Never resnap the already aligned family for a mm seam.
        if .10<abs(t)<1.45 or abs(t)>2.45:
            report['status']='nonstandard'
            continue
        cm=np.rint(hit['side']*t*50).astype('i8')*2 if abs(t)>.10 else np.zeros(2,'i8')
        delta=cm*.01
        shift=src.segments[np.searchsorted(src.segments[:,0],w,side='right')-1]
        step=shift[:,5]
        face=src.faces['p'][w].astype('f8')
        xz=face[:,:,[0,2]]+delta
        q=(xz-shift[:,None,[2,4]])/step[:,None,None]
        if np.max(abs(np.rint(q)))>32767 or np.max(abs(delta/step[:,None]-np.rint(delta/step[:,None])))>.0001:
            report['status']='chunk-range'
            continue
        target=hit['raw']+src.base[hit['host']]-src.original[hit['host']]
        # Check the entire actual footprint, not just the post's centre.
        route=sh.LineString(np.asarray(e['route']['centers'])[:,[0,2]])
        for start in [10,18]:
            poly=sh.convex_hull(sh.multipoints(xz[start:start+8].reshape(-1,2)))
            if poly.distance(route)<.30:
                break
            block=target[start:start+8]
            xy=xz[start:start+8].reshape(-1,2)
            bottom=min(block.min(),grid(xy[:,0],xy[:,1]).min()-.08)
            block[block<block.min()+.01]=bottom
        else:
            plans.append((report,hit,cm,step,target))
            continue
        report['status']='landing-conflict'
    if plans:
        ordered=np.concatenate([q['w'] for _,q,_,_,_ in plans])
        active=np.zeros(src.nfaces,bool)
        active[ordered]=True
        for claim in claims:
            if claim.tag!='walls':
                continue
            keep=~active[claim.faces]
            if not keep.all():
                if claim.role!='detail':
                    raise ValueError('A canopy conflicts with window ownership')
                claim.faces,claim.owner,claim.target=claim.faces[keep],claim.owner[keep],claim.target[keep]
        targets=np.concatenate([v for _,_,_,_,v in plans])
        owners=[]
        for report,hit,cm,step,_ in plans:
            w=hit['w']
            part=layer.part(hit['host'],'portico-'+str(hit['entry']['index']),'walls')
            owners.extend([part]*len(w))
            report['id']=layer.parts[part][0]+'.'+layer.parts[part][1]
            if cm.any():
                layer.translations.append([part,*cm.tolist(),spans(w,step)])
                layer.displacements[part]=cm*.01
                report['status']='recentered'
                report['deltaCm']=cm.tolist()
                report['residual']=round(float(abs(hit['amount']-cm@hit['side']*.01)),5)
            else:
                report['status']='aligned'
        owners=np.asarray(owners)
        layer.visual(ordered,targets,owners)
        # Never trust just the tile containing the canopy. The original
        # obstacle baker duplicates boundary faces in both physical tiles.
        i,j,y=pair(src.faces['p'][ordered],old,targets)
        counts=np.bincount(i//26,minlength=len(plans))
        required=np.flatnonzero(np.ptp(np.concatenate([hit['raw'] for _,hit,_,_,_ in plans]),axis=1)>3.)
        missing=np.setdiff1d(required,i)
        if len(missing):
            raise ValueError('Unpaired canopy contacts '+str([(plans[k//26][0]['row'],int(k%26)) for k in missing[:8]]))
        layer.records(address[j],np.rint(y*100),owners[i],1)
        for report,count in zip((q[0] for q in plans),counts):
            report['matched']=int(count)
    stats.update(r['status'] for r in reports)
    layer.audit['porticoes']=dict(counts=dict(stats),entries=reports)
    print('Porticoes',dict(stats),flush=True)
