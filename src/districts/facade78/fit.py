# SPDX-License-Identifier: MIT
"""Regenerate the small R74.4 placement and removal index. No Blender needed.
Usage: python fit.py <terrain74_dir> <output.json> [--blocks path/to/blocks.json]
Points to the local, generated ground model. The shipping add-on only needs the index.
"""
from pathlib import Path
import argparse
import csv
import hashlib
import json

import numpy as np
import shapely as sh
from scipy.spatial import cKDTree

BASES = ['205485830','360207032','1159609641','1159609639','205381524','205381525',
         '205502535','205502536','205502524']
PADS = BASES + ['986109451','205495147','614119184','614119185']
# These are disconnected components in R74.4, with their construction strides.
SURFACES = {
    'caps':('R74 · 地形收口 · 转折石压顶',8),
    'walled':('R74 · 地形收口 · 山坡墙脚与临水驳岸',8),
    'fence':('R74 · 落差保护 · 临边立柱及双道栏',8),
    'lower':('R74 · 坡地台基 · 立面至地基',8),
    'plinth':('R74 · 建筑外墙 · 水平散水',3),
    'plinthcap':('R74 · 坡地台基 · 压顶与勒脚',8),
    'stairs':('R74 · 门廊 · 承托与接地踏步',8),
    'stairtip':('R74 · 门廊 · 防滑刻边',8),
    'stairmetal':('R74.2 · 坡地楼梯 · 圆管扶手与踏步底座',24),
    'returnR':('R74 · 沿墙折返 · 扶手及立柱',8),
    'returnS':('R74 · 沿墙折返 · 门廊平台',8),
    'returnT':('R74 · 沿墙折返 · 石材踏步',8),
    'returnW':('R74 · 沿墙折返 · 台阶侧墙',8),
}

def spans(selected,stride):
    chunks=np.split(selected,np.flatnonzero(np.diff(selected)>1)+1)
    return [[int(row[0]*stride),int((row[-1]+1)*stride)] for row in chunks if row.size]


def read_csv(path):
    with path.open(encoding='utf-8-sig') as f:
        return list(csv.reader(f))[1:]


def prepare(terrain,blocks):
    folder=terrain/'model'
    pads={row[0]:float(row[5]) for row in read_csv(folder/'pads.csv') if row[0] in PADS}
    assert set(pads)==set(PADS)
    outline={str(k):sh.from_geojson(v) for k,_,v,*tail in json.loads(blocks.read_text()) if str(k) in BASES}
    entries=[r for r in read_csv(folder/'doorfinal.csv') if r[2] and r[3]]
    result={}
    for key,(label,stride) in SURFACES.items():
        with np.load(folder/(key+'.npz')) as f:
            pts=f['p'].astype('<f4')
            tri=f['t']
        assert not np.any(tri.min(axis=1)//stride!=tri.max(axis=1)//stride)
        centres=pts.reshape(-1,stride,3).mean(axis=1)[:,:2].astype('d')
        codes=np.full(len(centres),'',dtype='U40')
        regrade=[]
        if key in ('caps','walled'):
            # The old retaining wall crosses both wheel strips AND the new shop entrance.
            # Remove the eight complete pieces inside, shorten only the last 53 cm.
            blocks=pts.reshape(-1,8,3)
            edge=(centres[:,0]>1010.26)&(centres[:,0]<1010.8)
            run=np.flatnonzero(edge & (centres[:,1]>-511.) & (centres[:,1]<-490.))
            assert len(run)==9 and np.all(np.diff(run)==1)
            codes[run[:-1]]='205502524'
            last=run[-1]
            a=blocks[last].astype(float)
            for j,other in [(0,1),(3,2),(4,5),(7,6)]:
                stop=-509.829 if key=='caps'else -509.847
                t=(stop-a[j,1])/(a[other,1]-a[j,1])
                assert .22<t<.30
                regrade.append([int(last*stride+j),(a[j]+t*(a[other]-a[j])).tolist()])
        elif key=='fence':
            # Each portal only interrupts two panels. The original paired posts
            # remain on either side of the opening. Never slice the continuous kerb.
            beams=pts.reshape(-1,8,3)
            ys=np.ptp(beams[:,:,1],axis=1)
            for code,x,y in [('205381524',821.4,-540.636),('205381525',821.09,-505.110),
                              ('205502536',888.68,-541.090)]:
                at=np.abs(centres[:,0]-x)<.185
                hit=at&(np.abs(centres[:,1]-y)<np.where(ys>1.,1.31,.202))
                if hit.sum()!=6 or (ys[hit]>1.).sum()!=4:
                    raise ValueError('Recheck approach: '+code)
                codes[hit]=code
        elif key in ('plinth','plinthcap','lower'):
            for code,geom in outline.items():
                # R74.4: skirt at +.107 m; outer flashing at +.841 m. No broad rectangle deletion.
                inside=sh.contains_xy(geom.buffer(1.04,join_style=2),*centres.T)
                inside &= ~sh.contains_xy(geom.buffer(-.22,join_style=2),*centres.T)
                assert not np.any(codes[inside]!='')
                codes[inside]=code
        elif key in ('stairs','stairtip'):
            # footings.py emits four supporting beams even where no extra riser was needed.
            rows=read_csv(folder/'thresholds.csv')
            groups=[(r[0],(4 if key=='stairs' else 0)+int(r[-2]),float(r[2]),float(r[3]))
                    for r in rows if r[-1]!='相邻楼体内，非独立外门']
            codes=np.repeat([g[0] for g in groups],[g[1] for g in groups])
            assert len(centres)==len(codes)
            ref=np.repeat([g[2:]for g in groups],[g[1]for g in groups],axis=0)
            assert np.max(np.linalg.norm(centres-ref,axis=1))<10.
        else:
            seg='沿墙转向' if key.startswith('return') else '顺坡接台阶'
            rows=[r for r in entries if r[-1]==seg]
            doors=cKDTree([(float(r[2]),float(r[3])) for r in rows])
            delta,index=doors.query(centres)
            codes=np.asarray([r[0] for r in rows])[index]
            assert all(delta[codes==k].max(initial=0.)<10. for k in BASES)
        ranges={k:spans(np.flatnonzero(codes==k),stride) for k in BASES if np.any(codes==k)}
        print(key, {k:sum(b-a for a,b in r) for k,r in ranges.items()})
        result[key]={'name':label,'verts':len(pts),'triangles':len(tri),'ranges':ranges,
                     'sha256':hashlib.sha256(pts.tobytes()).hexdigest()}
        if regrade:
            result[key]['returns']={'205502524':regrade}
    return {'version':'R74.4','pads':pads,'patches':result}


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('terrain',type=Path)
    ap.add_argument('output',type=Path)
    ap.add_argument('--blocks',type=Path)
    args=ap.parse_args()
    data=prepare(args.terrain,args.blocks or args.terrain/'blocks.json')
    args.output.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
