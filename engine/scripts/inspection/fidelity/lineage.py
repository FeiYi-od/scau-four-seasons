# SPDX-License-Identifier: MIT
"""Identify visible component loss before changing a map.

Compare source triangles with the *actual* web delivery. Quantise back into
the original frame and match all three vertices, winding and paint. Separately
trace retained faces through the second quantisation into WSP. Input trees
are read-only. Each audit writes to an empty new directory.
"""
from pathlib import Path
from collections import Counter, defaultdict
import argparse, csv, hashlib, json
import numpy as np
from ..shells import read, inputs, source_frames, signed_scene, scene_frames, DATUM

def signature(q, c, k):
    buf=np.empty((len(q),22),dtype=np.uint8)
    buf[:,:18]=np.ascontiguousarray(q,dtype='<i2').view('u1').reshape(-1,18)
    buf[:,18:21]=c
    buf[:,21]=k
    return buf.view('V22').reshape(-1)

def area(p):
    return np.linalg.norm(np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]),axis=1)*.5

def frame(art, placement):
    c,s=np.cos(placement['angle'])*placement['scale'],np.sin(placement['angle'])*placement['scale']
    m=np.array([[c,s,0],[-s,c,0],[0,0,1]])
    p=art@m+placement['translation']
    return p[..., [0,2,1]]*[1,1,-1]-[0,DATUM,0]

def locate(sorted_ink, keys):
    if not len(sorted_ink):return np.zeros(len(keys),bool)
    i=np.minimum(np.searchsorted(sorted_ink,keys),len(sorted_ink)-1)
    return sorted_ink[i]==keys

def web_frame(root, tag):
    centre=scale=None
    samples=[]
    for kind in ('site-'+tag, 'site-base'):
        for label,q,c,s,color,k in source_frames(root,kind):
            if centre is None:centre,scale=c,s
            # The site's high and low tiers use the identical placement grid.
            if not (np.array_equal(c,centre) and np.array_equal(scale,s)):continue
            # Furniture has flat pigment on all three vertices. Do not
            # include a blended leaf or an encoded sign sharing a first RGB.
            uniform=(k<70)&np.all(color==color[:,:1],axis=(1,2))
            q,color,k=q[uniform],color[uniform],k[uniform]
            samples.append(signature(q,color[:,0],k))
    if not samples:raise ValueError('No matching source grid')
    rows=np.concatenate(samples)
    rows.sort()
    return centre,scale,rows

def split_by_island(v,colors,kinds):
    """An island is joined by shared positions of one pigment, not a name."""
    colors=colors.astype('i4')@[65536,256,1]
    groups=[]
    for key in np.unique(colors+kinds.astype('i4')*2**24):
        choose=np.flatnonzero(colors+kinds.astype('i4')*2**24==key)
        p=v[choose]
        _,ids=np.unique(np.ascontiguousarray(p).reshape(len(p)*3,3),axis=0,return_inverse=True)
        idx=ids.reshape(-1,3)
        parent=np.arange(len(choose)*3)
        while True:
            roots=parent[idx]
            target=roots.min(1)
            if np.all(roots==target[:,None]):break
            np.minimum.at(parent,roots,target[:,None])
            parent=parent[parent]
        roots=parent[idx[:,0]]
        sort=np.argsort(roots,kind='stable')
        for island in np.split(choose[sort],np.flatnonzero(np.diff(roots[sort]))+1):
            groups.append(island)
    return sorted(groups,key=lambda row:int(row.min()))

def seats(p,groups):
    # Geometric test on the isolated table template, in the Blender asset's
    # local metre frame. This is a verification fixture, not an entity tag.
    parts=[]
    for ids in groups:
        v=p[ids].reshape(-1,3)
        w,d,h=np.ptp(v,axis=0)
        if .28<w<.57 and .28<d<.57 and .14<h<.47 and .38<v[:,2].min()<.5:
            parts.append(ids)
    return parts

def grouped(source):
    result=defaultdict(list)
    for i,(name,category,master,mat) in enumerate(source):
        result[master].append((i,name,category,np.array(mat)))
    return result

def template_inputs(dataset,index):
    return tuple(dataset[k+str(index)] for k in ('p','c','k'))

def wrangle(p,transform,placement):
    return frame(p@transform[:3,:3].T+transform[:3,3],placement)

def world_columns(transform,placement):
    # Column-major, compatible with Matrix4.fromArray. The local template
    # remains in the Blender frame, so rotate and shift the basis just once.
    a=wrangle(np.vstack((np.eye(3),np.zeros(3))),transform,placement)
    m=np.eye(4)
    m[:3,:3]=a[:3]-a[3]
    m[3,:3]=a[3]
    if not np.isfinite(m).all() or np.linalg.det(m[:3,:3])<1e-8:
        raise ValueError('Invalid or reflected transform')
    return m.ravel().tolist()

def unique_faces(keys,requests):
    order=np.argsort(keys)
    sorted_keys=keys[order]
    first=np.searchsorted(sorted_keys,requests)
    last=np.searchsorted(sorted_keys,requests,side='right')
    if np.any(last-first>1):raise ValueError('Ambiguous coincident delivery faces')
    hit=last>first
    rows=order[first[hit]]
    if len(np.unique(rows))!=len(rows):raise ValueError('Conflicting source claims')
    return np.flatnonzero(hit),rows

def runs(rows):
    if not len(rows):return []
    ids=np.sort(rows)
    if np.any(np.diff(ids)==0):raise ValueError('Repeated triangle')
    return [[int(r[0]),len(r)] for r in np.split(ids,np.flatnonzero(np.diff(ids)>1)+1)]

def reproject(p,centre,scale):
    a=np.rint((p-centre)/scale)
    if a.min()<-32768 or a.max()>32767:raise ValueError('Sample outside paired frame')
    return a.astype('<i2')

def summary_for_template(dataset,master,instances,placement,web):
    centre,scale,keys=web
    p,c,k=template_inputs(dataset,master)
    if np.any(k>=70):raise ValueError('Exclude glyph UV triangles')
    islands=split_by_island(p,c,k)
    shells=seats(p,islands)
    if len(shells)!=4:raise ValueError(str((master,'Verify seat identity',len(shells))))
    shell=np.concatenate(shells)
    back=shell[p[shell,:,2].min(1)>.53]
    mask=np.zeros(len(p),bool);mask[shell]=True
    surface=area(p.astype('f8'))
    objects=[]
    survivors=[]
    preserved=None
    for obj,name,collection,mat in instances:
        local=p@mat[:3,:3].T+mat[:3,3]
        world=frame(local,placement)
        q=reproject(world,centre,scale)
        code=signature(q,c,k)
        keep=locate(keys,code)
        span=np.ptp(local,axis=1)
        # Independent hypothesis for this non-structural furniture class.
        # Match against the observed stream, including the quantisation loss.
        rule=(area(local)>=.00079)|(span.max(axis=1)>.43)|(span[:,2]>.085)|(k>=70)
        rule&=area(q*scale)>5e-11
        if np.any(keep!=rule):
            raise ValueError((master,name,'unexplained upstream difference',int(np.sum(keep!=rule))))
        counts=[int(keep[ids].sum()) for ids in shells]
        if len(set(counts))!=1:raise ValueError((name,'unequal seat survival',counts))
        if preserved is None:preserved=keep
        elif not np.array_equal(preserved,keep):raise ValueError((name,'instance-specific survival'))
        objects.append(dict(object=obj,name=name,collection=collection,master=int(master),
          source=len(p),web=int(keep.sum()),shell=len(shell),shellWeb=int(keep[shell].sum()),
          back=len(back),backWeb=int(keep[back].sum()),
          shellArea=float(surface[shell].sum()),shellAreaWeb=float(surface[shell][keep[shell]].sum()),
          centre=np.round(world.mean((0,1)),4).tolist(),transform=world_columns(mat,placement)))
        # Replicate float32 dequantisation before world page encoding.
        xyz=q[keep].astype('f4')*scale.astype('f4')+(centre+[0,DATUM,0]).astype('f4')
        xyz[:,:,1]-=DATUM
        survivors.append((xyz,c[keep],k[keep],mask[keep],obj))
    def rows(v):return np.asarray(v).reshape(-1).tolist()
    data=dict(master=int(master),name=instances[0][1],positions=rows(p),rgb=rows(c),
              legacy=rows(np.flatnonzero(preserved)),islands=[rows(i) for i in islands],shells=[rows(i) for i in shells])
    return objects,survivors,data

def verify_scene(blob,batches):
    # Match exact ordered, recoloured WSP integers in each chunk's own frame.
    # No fuzzy screen-space or nearest-centre matches.
    p=np.concatenate([v[0] for v in batches])
    c=np.concatenate([v[1] for v in batches])
    k=np.concatenate([v[2] for v in batches])
    shell=np.concatenate([v[3] for v in batches])
    owner=np.concatenate([np.full(len(v[0]),v[4]) for v in batches])
    mid=p.mean(1)
    hit=np.zeros(len(p),'u1')
    lower,upper=mid.min(0),mid.max(0)
    refs=defaultdict(list);masks={}
    for name,q,origin,unit,rgb,kind in scene_frames(blob):
        if kind.min()>0:continue
        lo=origin+q.min((0,1))*unit-.006
        hi=origin+q.max((0,1))*unit+.006
        if np.any(lo>upper) or np.any(hi<lower):continue
        m=np.flatnonzero((mid[:,0]>=lo[0])&(mid[:,0]<=hi[0])&(mid[:,1]>=lo[1])&
                         (mid[:,1]<=hi[1])&(mid[:,2]>=lo[2])&(mid[:,2]<=hi[2]))
        if not len(m):continue
        request=np.rint((p[m]-origin.astype('f4'))/np.float32(unit[0]))
        ok=np.max(abs(request),axis=(1,2))<=32767
        m=m[ok]
        a=signature(request[ok],c[m],k[m])
        b=signature(q,rgb[:,0],kind)
        src,rows=unique_faces(b,a)
        if not len(src):continue
        if np.any(kind[rows]!=0):raise ValueError('Expected flat opaque furniture')
        masks[name]=dict(count=len(q),omit=runs(rows))
        found=m[src]
        hit[found]+=1
        for obj in np.unique(owner[found]):
            n=int(np.sum(owner[found]==obj))
            refs[int(obj)].append([name,n])
    if not np.all(hit==1):raise ValueError(('unmatched or ambiguous WSP samples',Counter(hit.tolist())))
    return {int(i):dict(wsp=int(np.sum(hit[owner==i])),shellWsp=int(hit[(owner==i)&shell].sum()),pages=refs[int(i)]) for i in np.unique(owner)},masks

def run(src,pair,site,out,project):
    out.mkdir(parents=True,exist_ok=False)
    report=inputs(pair,project)
    report['files']={key:hashlib.sha256(f.read_bytes()).hexdigest() for key,f in
                     [('instances',src/'xy.json'),('meshes',src/'xy.npz'),('placement',site)]}
    placement=read(site)['placement']
    grouped_sources=grouped(read(src/'xy.json'))
    web=web_frame(pair,'xy')
    report['flatPigmentFacesInSite']=len(web[2])
    cases=['曲背四人桌','浅蓝连体桌','橙色连体桌']
    samples=[];batches=[];cases_out=[]
    with np.load(src/'xy.npz') as data:
        for label in cases:
            [(index,group)]=[(i,rows) for i,rows in grouped_sources.items() if rows[0][1].startswith(label+' ')]
            if not all(n.startswith(label+' ') for _,n,_,_ in group):raise ValueError('Mixed template')
            rows,delivery,mesh=summary_for_template(data,index,group,placement,web)
            samples.extend(rows);batches.extend(delivery)
            keys=['source','web','shell','shellWeb','back','backWeb','shellArea','shellAreaWeb']
            totals={k:sum(r[k] for r in rows) for k in keys}
            print(index,label,len(group),totals,flush=True)
            cases_out.append(dict(name=label,master=index,instances=len(group),**totals))
            (out/(str(index)+'.json')).write_text(json.dumps(mesh,separators=(',',':'),ensure_ascii=False))
    blob=signed_scene(project/'public/campus',read(project/'content/campus/atlas.json')['geometry'])
    matched,masks=verify_scene(blob,batches)
    addresses=dict(schema=1,geometry=report['geometry'],fragments=masks,
      objects=[dict(object=r['object'],master=r['master'],transform=r['transform']) for r in samples])
    (out/'addresses.json').write_text(json.dumps(addresses,separators=(',',':')))
    for row in samples:row.update(matched[row['object']])
    report.update(templates=cases_out,objects=samples)
    (out/'lineage.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    with (out/'instances.csv').open('x',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(samples[0].keys()))
        w.writeheader();w.writerows(samples)
    print('Checked',len(samples),'objects',sum(r['wsp'] for r in samples),'WSP triangles')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=Path,required=True,help='Read-only directory with Blender xy.json and xy.npz')
    parser.add_argument('--pair',type=Path,required=True,help='Paired decoder output')
    parser.add_argument('--layout',type=Path,required=True,help='Original xy placement')
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--project',type=Path,default=Path('.'))
    a=parser.parse_args()
    run(a.source,a.pair,a.layout,a.out,a.project)
