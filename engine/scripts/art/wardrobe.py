# SPDX-License-Identifier: MIT
"""Separate a clothed rig into stable head, hands, trousers and an interchangeable
outer layer. Fit each sleeve, collar and hem to the same skinned vertex rings.
The body never comes from the donor, even if it was generated in the same pose."""
import argparse, json
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
import numpy as np
from surface import Glb,Writer,save,ensure

ROLES=('head','hand.R','hand.L','lower')
SLOTS=('vertices','normals','uv','joints','weights')

def read_body(src,names):
    own,rest=src.bones()
    ensure(set(own)==set(names),'incompatible bone list')
    remap=np.array([names.index(n) for n in own])
    values=[src.attr(name) for name in ('POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0')]
    values[3]=remap[values[3]]
    return {key:v.copy().astype(float if key!='joints' else int) for key,v in zip(SLOTS,values)}

def planes(pos,spec):
    # Author measurements share a common 1.76 m fitting form. No clipping regions
    # are inferred from triangle numbering, which varies between exports.
    p=pos*1.76/pos[:,1].max()
    x,y,z=p.T
    c,s=spec['collar']
    h,m,a,b,d=spec['cuffs']
    wr=h+m*(abs(x)-a)+b*(z-d)-y
    hem=spec['hem']-y
    outside=np.maximum(y+s*z-c,np.where(abs(x)>spec['armGap'],wr,hem))
    role=np.where(y>1.22,0,np.where(abs(x)>spec['armGap'],np.where(x<0,1,2),3))
    return outside,role

def interpolate(data,a,b,f):
    result=[(1-f)*data[k][a]+f*data[k][b] for k in SLOTS[:3]]
    result[1]/=max(1e-10,np.linalg.norm(result[1]))
    mix=defaultdict(float)
    for v,amount in ((a,1-f),(b,f)):
        for j,w in zip(data['joints'][v],data['weights'][v]):mix[j]+=w*amount
    blend=sorted(mix.items(),key=lambda q:(-q[1],q[0]))[:4]
    blend+=[(0,0.)]*(4-len(blend))
    w=np.array([k[1] for k in blend])
    return result+[np.array([k[0] for k in blend]),w/w.sum()]

def divide(src,names,spec):
    data=read_body(src,names)
    d,region=planes(data['vertices'],spec)
    faces=src.indices().astype(int)
    outside=d[faces]>0
    plain=outside.all(axis=1)
    outer=faces[~outside.any(axis=1)].tolist()
    groups={name:faces[plain&(region[faces].min(axis=1)==i)].tolist() for i,name in enumerate(ROLES)}
    cuts={};extra=[];base=len(d);rings=[[] for _ in ROLES]
    def split(a,b):
        a,b=sorted((a,b))
        if (a,b) not in cuts:
            cuts[(a,b)]=base+len(extra)
            extra.append(interpolate(data,a,b,d[a]/(d[a]-d[b])))
        return cuts[(a,b)]
    for tri in faces[~plain&outside.any(axis=1)]:
        inside=[];outside=[]
        for a,b in zip(tri,np.roll(tri,-1)):
            (outside if d[a]>0 else inside).append(a)
            if (d[a]>0)!=(d[b]>0):
                v=split(a,b)
                inside.append(v);outside.append(v)
        # Rotate the quad to place the boundary edge first in the fan.
        k=next(i for i,v in enumerate(inside) if v>=base and inside[(i+1)%len(inside)]>=base)
        inside=inside[k:]+inside[:k]
        axis=region[tri[0]]
        ensure(np.all(region[tri]==axis),'a seam intersects another region')
        rings[axis].append((len(outer),*inside[:3]))
        for shape,target in ((inside,outer),(outside,groups[ROLES[axis]])):
            for i in range(2,len(shape)):target.append([shape[0],shape[i-1],shape[i]])
    for k,row in zip(SLOTS,zip(*extra)):
        data[k]=np.concatenate((data[k],row))
    parts={k:np.array(group) for k,group in groups.items()}
    return data,parts,np.array(outer),rings

def contour(data,edges):
    pos=data['vertices']
    indices=np.unique([i for _,a,b,_ in edges for i in (a,b)])
    # The two copies of an edge at a UV cut have the same model-space position.
    # Use their shared 3-D location when walking the closed seam.
    from scipy.spatial import cKDTree
    neighbours=cKDTree(pos[indices]).query_ball_tree(cKDTree(pos[indices]),r=1e-7)
    ids={i:int(indices[min(q)]) for i,q in zip(indices,neighbours)}
    adjacency=defaultdict(set)
    for _,a,b,_ in edges:
        a,b=ids[a],ids[b]
        if a!=b:adjacency[a].add(b);adjacency[b].add(a)
    ensure(adjacency and all(len(group)==2 for group in adjacency.values()),
           'open or branching attachment ring, adjust the cut plane')
    ix=list(adjacency);xz=pos[ix][:,[0,2]];c=.5*(xz.max(0)+xz.min(0))
    home=ix[np.argmax(xz[:,1]-1.8*abs(xz[:,0]-c[0]))]
    loops=[];remaining=set(ix)
    while remaining:
        seq=[home if home in remaining else min(remaining)]
        remaining.remove(seq[0])
        while True:
            choice=adjacency[seq[-1]] & remaining
            if not choice:break
            seq.append(min(choice));remaining.remove(seq[-1])
        loops.append(seq)
    ensure(len(loops)==1,'multiple attachment contours '+str([len(x)for x in loops]))
    seq=loops[0]
    a=pos[seq][:,[0,2]]-c
    area=np.sum(a[:,0]*np.roll(a[:,1],-1)-a[:,1]*np.roll(a[:,0],-1))
    if area<0:seq=[seq[0]]+seq[1:][::-1]
    length=np.linalg.norm(np.diff(pos[seq+[seq[0]]],axis=0),axis=1)
    ensure(length.min()>1e-8 and len(seq)>12,'degenerate attachment ring')
    t=np.r_[0,np.cumsum(length)]/length.sum()
    return np.array(seq),ids,t

def check(src,spec):
    names,_=src.bones()
    data,parts,outer,rings=divide(src,names,spec)
    print([len(p) for p in parts.values()],len(outer),end=' ')
    for role,edges in zip(ROLES,rings):
        try:print(role,len(contour(data,edges)[0]),end=' ')
        except ValueError as err:print(role,str(err),end=' ')
    print()

def match_order(a,at,b,bt):
    # Optimise only one circular phase. Monotone arclength keeps folded fabric
    # from crossing to the other side of the cuff.
    bn=len(b)
    def samples(t):
        idx=np.searchsorted(bt,t,side="right")-1
        ratio=(t-bt[idx])/(bt[idx+1]-bt[idx])
        return b[idx]*(1-ratio[:,None])+b[(idx+1)%bn]*ratio[:,None]
    def loss(phase):
        v=samples((at[:-1]+phase)%1)-a
        return np.mean((v-v.mean(0))**2)
    phase=min(np.linspace(-.12,.12,151),key=loss)
    t=(at[:-1]+phase)%1
    out=np.searchsorted(.5*(bt[1:]+bt[:-1]),t)%bn
    ensure(np.sum((np.roll(out,-1)-out)%bn)==bn,'collar did not wind exactly once')
    return out

def bridge(bdata,bring,adata,aring,atri):
    new=[];extra=[]
    stats={}
    eligible=np.unique(atri.reshape(-1))
    for k,role in enumerate(ROLES):
        b,bi,bt=contour(bdata,bring[k])
        a,ai,at=contour(adata,aring[k])
        pb=bdata['vertices'][b];pa=adata['vertices'][a]
        dest=match_order(pa,at,pb,bt)
        ids={q:i for i,q in enumerate(a)}
        desti={q:dest[ids[r]] for q,r in ai.items()}
        # Taper the adjustment onto the neighbouring garment so that replacing
        # the layer cannot pull on even one vertex of the actor's face.
        radius={'head':.064,'lower':.108}.get(role,.046)
        p=adata['vertices']
        from scipy.spatial import cKDTree
        tree=cKDTree(pa)
        active=eligible[tree.query(p[eligible])[0]<radius]
        distances,near=tree.query(p[active],k=min(10,len(pa)))
        w=1/(distances**2+.002**2)
        w/=w.sum(1,keepdims=True)
        delta=pb[dest]-pa
        t=np.clip(1-distances[:,0]/radius,0,1)
        p[active]+=np.einsum('ij,ijk->ik',w,delta[near])*(t*t*(3-2*t))[:,None]
        for i,bind in desti.items():
            for key in ('vertices','normals','joints','weights'):
                adata[key][i]=bdata[key][b[bind]]
        count=0
        for tri,i,j,last in aring[k]:
            left,right=desti[i],desti[j]
            forward=(right-left)%len(b)
            if not forward:continue
            step=1 if forward<=len(b)//2 else -1
            n=min(forward,len(b)-forward)
            ensure(n<max(18,len(b)//5),'unreliable seam correspondence')
            prev=i
            for s in range(1,n):
                vertex=b[(left+s*step)%len(b)]
                row=[bdata[key][vertex] for key in SLOTS]
                row[2]=adata['uv'][i]*(1-s/n)+adata['uv'][j]*(s/n)
                ix=len(p)+len(extra)
                extra.append(row)
                new.append([prev,ix,last])
                prev=ix;count+=1
            atri[tri]=[prev,j,last]
        stats[role]=dict(master=len(b),donor=len(a),inserted=count,
                         maxDeltaM=float(np.linalg.norm(delta,axis=1).max()))
    for key,items in zip(SLOTS,zip(*extra)):adata[key]=np.concatenate((adata[key],items))
    if new:atri=np.concatenate((atri,np.asarray(new)))
    return atri,stats

def compact(faces,points):
    a,b,c=points[faces].transpose(1,0,2)
    return faces[np.linalg.norm(np.cross(b-a,c-a),axis=-1)>1e-14]

def fingerprint(data,tri):
    ix=np.unique(tri)
    h=sha256()
    for key in SLOTS:h.update(np.ascontiguousarray(data[key][ix],dtype='<f4').tobytes())
    h.update(np.searchsorted(ix,tri).astype('<u4').tobytes())
    return h.hexdigest()

def seams(data,faces):
    # Compare endpoint positions AND actual weights on each shared edge.
    # Identical bind positions alone are not enough for a moving actor.
    faces=compact(faces,data['vertices'])
    v=data['vertices'][faces.reshape(-1)]
    idx=np.unique(np.round(v,7),axis=0,return_inverse=True)[1].reshape(-1,3)
    e=np.stack([idx,np.roll(idx,-1,1)],axis=-1).reshape(-1,2)
    ends=np.stack([faces,np.roll(faces,-1,1)],axis=-1).reshape(-1,2)
    _,q,num=np.unique(np.sort(e,axis=1),axis=0,return_index=True,return_counts=True)
    boundary=ends[q[num==1]]
    def key(i):
        info=sorted((int(j),float(np.float32(w))) for j,w in zip(data['joints'][i],data['weights'][i]) if w>1e-7)
        return (*map(float,data['vertices'][i].astype('f4')),*info)
    return {(key(i),key(j))for i,j in boundary}

def assemble(master,profile,external=None,other_profile=None,layer=False):
    ensure(not layer or external is not None,'a garment needs a donor')
    names,rest=master.bones()
    b,identity,orig,rings=divide(master,names,profile['seams'])
    coat=b
    calibration={}
    top=orig
    if external is not None:
        ensure(other_profile['subject']==profile['id'],'wardrobe belongs to another stature')
        coat,_,top,source=divide(external,names,other_profile.get('seams',profile['seams']))
        top,calibration=bridge(b,rings,coat,source,top)
    edge=seams(b,np.concatenate(list(identity.values())))
    seam=seams(coat,top)
    other={(j,i) for i,j in seam}
    diff=len(edge^other)
    ensure(diff==0,'open or differently weighted seam (%d mismatches, %d vs %d)'%(diff,len(edge),len(other)))
    writer=Writer()
    writer.bind(master,rest)
    mat=writer.material(master) if not layer else None
    ids={}
    for slot,part in identity.items():
        ids[slot]=fingerprint(b,part)
        if not layer:writer.layer(slot,b,mat,compact(part,b['vertices']))
    outfit=other_profile['id'] if external is not None else profile["id"]+'-home'
    top=compact(top,coat['vertices'])
    ids['outer']=fingerprint(coat,top)
    writer.layer('outer',coat,writer.material(external) if external else mat,top)
    facts=dict(fit='campus-a1',part='outer' if layer else 'body',provenance='AI-generated / Tencent HY 3D 3.6 and Rigging',actor=profile['id'],
               height=profile['heightMetres'],outfit=outfit,master=master.sha,garment=external.sha if external else None,
               identity=ids,seamEdges=len(edge),matchedEdges=len(edge)-diff,alignments=calibration)
    writer.doc['asset']['extras']={'wushan':facts}
    return writer.pack(),facts

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('base',type=Path);cli.add_argument('profile',type=Path)
    cli.add_argument('output',type=Path)
    cli.add_argument('--donor',type=Path);cli.add_argument('--garment',type=Path)
    cli.add_argument('--layer',action='store_true',help='only the calibrated coat with its original body interface')
    args=cli.parse_args()
    read=lambda f:json.loads(f.read_text(encoding='utf8'))
    ensure(bool(args.donor)==bool(args.garment),'provide both labels and geometry')
    payload,meta=assemble(Glb(args.base),read(args.profile),
                    Glb(args.donor) if args.donor else None,read(args.garment) if args.donor else None,args.layer)
    save(args.output,payload)
    print(json.dumps(dict(actor=meta['actor'],outfit=meta['outfit'],head=meta['identity']['head'][:12],
                          seams=meta['matchedEdges'],bytes=len(payload),alignments=meta['alignments'])))
if __name__=='__main__':main()
