# SPDX-License-Identifier: MIT
"""Measure discontinuities across paired edges on the same terrain material.

Map XZ endpoints to millimetre bins, require exactly two incident triangles,
equal ink, opposite sides and nonzero projected area. Keep both heights.
A curb, bridge, retaining wall or buried triangle can be intentional.
"""
import argparse
import csv
import json
from pathlib import Path

import numpy as np

from shells import source_frames,scene_frames,inputs,signed_scene,read

# Kinds from the pinned terrain decoder. Kind 0 includes buildings, so
# include only the known exposed apron and paving colours.
SURFACES = {4:'lawn',5:'road',7:'wood',8:'plots',9:'base',
            0xaeaa99:'apron',0xb5ad99:'paving',0xaa947a:'path'}
ATTRS = ['stage','type','color','gap','east','south','x1','z1','x2','z2',
         'y1A','y2A','y1B','y2B','length','frameA','faceA','frameB','faceB']


def ground(frames):
    names, batches = [], []
    fmt = np.dtype([('coord','f8',(3,3)), ('color','i4'), ('kind','i4'), ('frame','i4'), ('face','i4')])
    for label, q, centre, scale, rgb, kind in frames:
        match = ((kind>=4)&(kind<=9)&(kind!=6))|(kind==0)
        if not match.any():
            continue
        ink = (rgb[:,0,0].astype('i4')<<16) | (rgb[:,0,1].astype('i4')<<8) | rgb[:,0,2]
        mat = np.where(kind==0,ink,kind)
        # A building painted in a very dark colour is never a terrain layer.
        match &= (kind>0)|((ink==0xaeaa99)|(ink==0xb5ad99)|(ink==0xaa947a))
        if not match.any():
            continue
        idx = np.flatnonzero(match)
        p = q[idx]*scale+centre
        x, _, z = p.mean(1).T
        mask = (x>=-1600)&(x<=1600)&(z>=-1152)&(z<=832)
        if not mask.any():
            continue
        idx = idx[mask]
        rows = np.empty(len(idx),fmt)
        rows['coord'],rows['color'],rows['kind'] = p[mask],ink[idx],mat[idx]
        rows['frame'],rows['face'] = len(names),idx
        names.append(label)
        batches.append(rows)
    return names,np.concatenate(batches)


def pair(tris):
    p = tris['coord']
    u, _, v = np.rint(p*1000).astype('i8').transpose(2,0,1)
    winding = (u[:,1]-u[:,0])*(v[:,2]-v[:,0])-(u[:,2]-u[:,0])*(v[:,1]-v[:,0])
    codes = (u<<32) + v
    a,b = codes.ravel(), np.roll(codes,-1,axis=1).ravel()
    left,right = np.minimum(a,b),np.maximum(a,b)
    order = np.lexsort((left,right,np.repeat(tris['color'],3)))
    i, j = order[:-1], order[1:]
    equal = (left[i]==left[j]) & (right[i]==right[j]) & (tris['color'][i//3]==tris['color'][j//3])
    only_two = equal & ~np.r_[False,equal[:-1]] & ~np.r_[equal[1:],False]
    i,j = i[only_two],j[only_two]
    # Reject two surfaces laid on the SAME side, as well as vertical faces.
    sign = np.sign(winding)
    valid = ((np.where(a[i]<b[i],1,-1)*sign[i//3])*(np.where(a[j]<b[j],1,-1)*sign[j//3])<0)
    i,j = i[valid],j[valid]
    def edge(ids):
        first,second = ids%3, (ids+1)%3
        start = np.where(a[ids]<b[ids],first,second)
        end = np.where(a[ids]<b[ids],second,first)
        return p[ids//3,start,1], p[ids//3,end,1]
    ai,bi = edge(i)
    aj,bj = edge(j)
    # Classify the same 0.01 mm values that appear in the report. Floating
    # round-off at ±30 mm must never turn equality into a failure.
    gap = np.maximum(abs(ai-aj),abs(bi-bj)).round(5)
    start,end = np.where(a[i]<b[i],i%3,(i+1)%3),np.where(a[i]<b[i],(i+1)%3,i%3)
    first,last = p[i//3,start][:,[0,2]],p[i//3,end][:,[0,2]]
    return gap,i//3,j//3,first,last,np.stack([ai,bi,aj,bj],axis=1)


def inspect(frames,stage,emit):
    names,land = ground(frames)
    results = {}
    for key, title in SURFACES.items():
        tris = land[land['kind']==key]
        if not len(tris):
            continue
        gap,i,j,f,l,h = pair(tris)
        length = np.linalg.norm(f-l,axis=1)
        results[title] = dict(faces=len(tris),paired=len(gap),over3cm=int(np.count_nonzero(gap>.03)),
                              over12cm=int(np.count_nonzero(gap>.12)),over50cm=int(np.count_nonzero(gap>.50)),
                              maxGap=round(float(gap.max(initial=0)),4))
        for n in np.flatnonzero(gap>.03):
            a,b = tris[i[n]],tris[j[n]]
            emit([stage,title,'#%06x'%a['color'],round(float(gap[n]),5),
                  *((f[n]+l[n])*.5).round(4),*f[n].round(4),*l[n].round(4),
                  *h[n].round(5),round(float(length[n]),4),
                  names[a['frame']],a['face'],names[b['frame']],b['face']])
        print(stage,title,*results[title].values(),flush=True)
    return results


def run(root, out, project=Path('.')):
    summary = inputs(root,project)
    geometry = read(project/'content/campus/atlas.json')['geometry']
    out.mkdir(parents=True,exist_ok=True)
    with (out/'joins.csv').open('x',newline='',encoding='utf8') as stream:
        writer = csv.writer(stream)
        writer.writerow(ATTRS)
        stages = summary['stages'] = {}
        frames = [('export',root/'unassembled'), ('split',root/'split'),
                  ('elevated',root/'elevated'), ('detailed',root/'detailed'), ('web',root)]
        for stage,base in frames:
            stages[stage] = inspect(source_frames(base,'ground'),stage,writer.writerow)
        stages['game'] = inspect(scene_frames(signed_scene(project/'public/campus',geometry)),'game',writer.writerow)
    (out/'joins.json').write_text(json.dumps(summary,indent=2)+'\n')


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('paired',type=Path)
    parser.add_argument('out',type=Path)
    args = parser.parse_args()
    run(args.paired,args.out)
