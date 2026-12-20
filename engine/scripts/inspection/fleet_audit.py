# SPDX-License-Identifier: MIT
"""Whole-volume audit. Raster addresses and colours never imply ownership.

Test palette evidence for the animated highway templates, and look for
unassigned vertical wheel pairs outside all previously signed vehicle spans.
"""
from collections import Counter,defaultdict
from pathlib import Path
import argparse,json
from ..campus import common
import numpy as np
from scipy.spatial import cKDTree
from .shells import read,signed_scene,unpack,scene_frames
from .stock import require

def placements(atlas,extra):
    projections=defaultdict(list)
    units=[]
    base=[Path('content/vehicles')/(name+'.json') for name in ('stock','commuter','coach-parked','street-parked')]
    names=set()
    for name in base+extra:
        src=read(name)
        require(src['geometry']==atlas['geometry']['sha256'],'Stale projection: '+str(name))
        for unit in src['units']:
            require(unit['id'] not in names,'Repeated vehicle ID')
            names.add(unit['id'])
            owner=len(units)
            for stamp,chunk,a,n in unit['spans']:
                projections[stamp,chunk].append((a,n,owner))
            units.append(unit)
    return units,projections


def colours(rgb):
    return (rgb[...,0].astype('i4')<<16)|(rgb[...,1].astype('i4')<<8)|rgb[...,2]


def circles(p):
    """Circumcentres of compact, near-vertical triangles.

    A triangulated tire sidewall generates repeated, coaxial centres.
    Circumcircles are invariant to direction, wheel spin and XY location.
    """
    a=p[:,0]
    b=p[:,1]-a
    c=p[:,2]-a
    normal=np.cross(b,c)
    area2=(normal**2).sum(1)
    valid=(area2>1e-11)&(normal[:,1]**2<area2*.075)
    where=np.flatnonzero(valid)
    b,c,normal,area2=b[where],c[where],normal[where],area2[where]
    arm=(np.cross(c,normal)*(b**2).sum(1)[:,None]+np.cross(normal,b)*(c**2).sum(1)[:,None])/(2*area2[:,None])
    radius=np.linalg.norm(arm,axis=1)
    ok=(radius>=.155)&(radius<=.74)
    index=where[ok]
    return index,a[index]+arm[ok],normal[ok]/np.sqrt(area2[ok])[:,None],radius[ok]


def candidates(atlas,traffic,extra):
    units,projections=placements(atlas,extra)
    raw=signed_scene(Path('public/campus'),atlas['geometry'])
    pages={'/'.join(map(str,row[:3])):row[11] for row in unpack(raw)[0]['pages']}
    parts=[];frames=[];counts=Counter();totals=Counter()
    expected={}
    for model in traffic['models'].values():
        for ink in model['palette']:expected[ink['label']]=int(colours(np.array(ink['ink'])))
    table=np.array(sorted(set(expected.values())))
    observed=Counter()
    known=np.zeros(len(units),int)
    for j,(key,q,origin,step,rgb,kind) in enumerate(scene_frames(raw)):
        frames.append(key)
        page,part=key.rsplit('/',1)
        owner=np.full(len(q),-1,'i4')
        for a,n,i in projections.pop((pages[page],int(part)),[]):
            require(0<=a<a+n<=len(q) and (owner[a:a+n]==-1).all(),'Overlapping or incomplete source slice')
            owner[a:a+n]=i
            known[i]+=n
        totals['faces']+=len(q)
        totals['bound']+=int((owner>=0).sum())
        tagged=colours(rgb[:,0])
        common=np.isin(tagged,table)
        counts.update(tagged[common].tolist())
        # A colour match on a broad horizontal surface cannot be a
        # vertical tyre sidewall. Quantify the observed aspect ratio.
        if common.any():
            matched=q[common]*step+origin
            spread=np.ptp(matched,axis=1)
            flat=spread[:,1]<.001
            long=spread.max(1)>1.49
            observed['flat']+=int(flat.sum())
            observed['oversize']+=int(long.sum())
            observed['other']+=int((~(long|flat)).sum())
        # Signed static layers are predominantly flat-ink. Include the dark
        # painted/tinted range for a separate shape-only blind scan.
        bright=rgb[:,0].max(1)
        retained=(bright<=136)&(bright-rgb[:,0].min(1)<36)
        a=np.flatnonzero(retained)
        if not len(a):continue
        p=q[a]*step+origin
        compact=np.flatnonzero(np.ptp(p,axis=1).max(1)<1.49)
        ids,centre,axis,r=circles(p[compact])
        use=a[compact[ids]]
        if not len(use):continue
        parts.append(dict(p=p[compact[ids]].astype('f4'),center=centre.astype('f4'),
            axis=axis.astype('f4'),r=r.astype('f4'),colour=tagged[use],owner=owner[use],
            frame=np.full(len(use),j,'i4'),row=use.astype('i4')))
    require(not projections and [u['faces'] for u in units]==known.tolist(),'Incomplete fleet coverage')
    require(parts,'No wheel votes found')
    all_data={key:np.concatenate([p[key] for p in parts])for key in parts[0]}
    totals['votes']=len(all_data['r'])
    summary=dict(pages=len(pages),chunks=len(frames),**totals,
                 matchedShapes=dict(observed),colours={label:counts[ink] for label,ink in sorted(expected.items())})
    return units,frames,summary,all_data



def rings(a):
    ids=a['owner']; p=a['p']; c=a['center']; r=a['r']; n=a['axis']
    # Nearby triangles on a vertical tyre cap agree in plane, radius
    # and centre. A full circumferential sample rejects window corners
    # and two-triangle squares that vote for their own circumscribed disk.
    tree=cKDTree(c)
    count=tree.query_ball_point(c,.078,return_length=True)
    done=np.zeros(len(c),bool)
    hits=[]
    for j in np.argsort(-count,kind='stable'):
        if count[j]<5:break
        if done[j]:continue
        group=np.asarray(tree.query_ball_point(c[j],.078))
        same=(ids[group]==ids[j])&(abs(r[group]-r[j])<.048)&(np.abs(n[group]@n[j])>.936)
        group=group[same]
        if len(group)<5:continue
        done[group]=True
        axis=n[group].copy()
        axis[axis@n[j]<0]*=-1
        mean=axis.mean(0);mean/=np.linalg.norm(mean)
        centre=np.median(c[group],axis=0)
        radius=float(np.median(r[group]))
        side=np.cross([0.,1.,0.],mean)
        side/=np.linalg.norm(side)
        up=np.cross(mean,side)
        corners=p[group].reshape(-1,3)-centre
        phi=np.arctan2(corners@side,corners@up)
        circular=np.abs(np.linalg.norm(corners,axis=1)-radius)<.032
        phi=phi[circular]
        if not len(phi):continue
        bins=len(np.unique(np.round(phi*16/(2*np.pi)).astype(int)%16))
        if bins<8:continue
        angles=np.sort(phi)
        if max(angles[0]+2*np.pi-angles[-1],np.diff(angles).max())>1.50:continue
        hits.append((int(j),centre,mean,radius,len(group),bins))
    return hits



def pairs(c,n,r,owner):
    arr=cKDTree(c).query_pairs(5.5,output_type='ndarray')
    f,t=arr.T
    d=c[f]-c[t]
    dist=np.linalg.norm(d,axis=1)
    unit=d/np.maximum(dist[:,None],1.e-7)
    nx=np.abs(np.sum(n[f]*unit,axis=1))
    nd=np.abs(np.sum(n[t]*unit,axis=1))
    sel=(abs(r[f]-r[t])<.027)&(abs(np.sum(n[f]*n[t],axis=1))>.96)&(owner[f]==owner[t])&(abs(d[:,1])<.087+dist*.12)
    same=sel&(dist>.80)&(nx<.18)&(nd<.18)
    across=sel&(dist>1.08)&(dist<2.78)&(nx>.97)&(nd>.97)
    return arr[same],arr[across]


def rounded(x):return round(float(x),5)


def audit(survey,traffic,extra):
    common.SURVEY=survey
    atlas=read(Path('content/campus/atlas.json'))
    units,frames,summary,a=candidates(atlas,traffic,extra)
    hits=rings(a)
    require(hits,'No dark rims survived')
    j,c,n,r,s,b=map(np.asarray,zip(*hits))
    owner=a['owner'][j]
    ink=a['colour'][j]
    height=c[:,1]-common.sample(c[:,0],c[:,2])
    # Do not discard basement or high-level hypotheses. This triage
    # column only prioritises outdoor, at-grade sightings for review.
    road=abs(height)<=1
    rows=[]
    for i,k in enumerate(j):
        rows.append(dict(centre=list(map(rounded,c[i])),axis=list(map(rounded,n[i])),
                         radius=rounded(r[i]),aboveGround=rounded(height[i]),
                         votes=int(s[i]),sectors=int(b[i]),ink='%06x'%ink[i],
                         unit=units[owner[i]]['id'] if owner[i]>=0 else None,
                         page=frames[a['frame'][k]],triangle=int(a['row'][k])))
    side,across=pairs(c,n,r,owner)
    def orphan(q):return q[owner[q[:,0]]<0]
    def each(q):return dict(unassigned=orphan(q).tolist(),near=int(road[orphan(q)].all(1).sum()))
    types=Counter(t['kind'] for t in traffic['traffic'])
    require(types==traffic['types'] and all(len(v['parts'])==3 for v in traffic['traffic']),
            'Incomplete animation hierarchy')
    return dict(schema=1,geometry=atlas['geometry']['sha256'],
                traffic=dict(source=traffic['source'],types=dict(types),
                             objects=sum(len(t['parts']) for t in traffic['traffic']),
                             templates=len(traffic['models'])),
                wsp=summary,known=dict(count=len(units),byAsset=dict(Counter(t['asset'] for t in units)),
                    detected=dict(Counter(units[i]['asset'] for i in owner if i>=0))),
                rings=dict(total=len(rows),unassigned=int((owner<0).sum()),
                           near=int(((owner<0)&road).sum()),records=rows),
                along=each(side),across=each(across))


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('survey',type=Path)
    cli.add_argument('traffic',type=Path,help='inventory.json from fleet_traffic.py')
    cli.add_argument('output',type=Path)
    cli.add_argument('--also',type=Path,action='append',default=[],help='Additional signed fleet file')
    args=cli.parse_args()
    result=audit(args.survey,read(args.traffic),args.also)
    with args.output.open('xb') as f:f.write(common.compact(result)+b'\n')
    del result['rings']['records']
    for k in ('along','across'):result[k]['unassigned']=len(result[k]['unassigned'])
    print(json.dumps(result,ensure_ascii=False))
