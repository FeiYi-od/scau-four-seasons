# SPDX-License-Identifier: MIT
"""Recover the 14 R66/67 motor vehicles on the signed streets layer.

python -m scripts.inspection.street_vehicles SURVEY OUTPUT
Source ownership is independent from a parking solution. Never edit the
upstream, the atlas or contact pages here. The pinned raw hash, recipe
palettes, wheel fit, exact coloured faces and contact reconstruction all
have to agree. The facades, tree crowns, drains and separate leaf layer stay.
"""
import argparse
import gzip
from pathlib import Path
import math
import numpy as np
from ..campus import common
from ..campus.stock_contact import patch
from .shells import read
from .stock import require, raw, signed, contact_rows, runs, digest

TAG='streets'
SOURCE='b6f0ff5cbce8312b6f4444091d5972a2066c31b5a4af6470cf9775031a626464'
RECIPES={
    'street66.py':'e1c190edfc9527a631b0a98aec937e4bbe70b110f0a1a705f810e556e6309fe6',
    'distant67.py':'55aaf6a11f1911a3ad0b5c80945bd775c3ca06b2f05f922b7855fb5074490638',
}
# distant67.palette() + four CARS paints in sRGB. Interior trim and cloth
# were not passed to streets by the web exporter. No ground/leaf inks.
CARS="""
c6c7c4 57544f 265283 a8abaa 242322 1d1e1d a3a7a8 6c6f71 4a4945 1f2123
1d1f23 323437 a4a7a9 212428 212d31 1f2a30 494744 373635 851618 5d1012
969da0 aeaca7 414442 667175
"""
# The parked forms from street66.bike + fit66, including the screen
# labels. The drain and food hall use separate paint. These are only
# unique within the streets byte stream identified above.
BIKES="""
037bdf 03b3fa 056fcb 06191f 074684 121316 121722 16191d 161c25 181b20
1a1b1f 1d3a49 1f2328 1f2531 202125 212936 222326 24242a 25282b 252933
262a2e 282a30 313238 384450 484444 4b4f52 526174 526f7b 535252 777981
82ffcb 9fa9b2 bdc1c6 d00a18 d71e31 deecec e0efef f5fafb f8f5d8 ff4f30
ff9617 ffa326 ffbe03 ffda34 ffe343
"""
# Original axis order from west to east, also the order of the
# non-overlapping body and wheel envelopes. Paint, axle and track
# confirm each identity independently of source order and page cuts.
FOUR=(
    ('wagon','浅灰高顶车',0xa8abaa,2.721,1.605,.353),
    ('fastback','靛蓝轿车',0x265283,2.704,1.547,.319),
    ('hatch','石墨灰掀背',0x57544f,2.652,1.534,.325),
    ('sedan','银白三厢',0xc6c7c4,2.785,1.563,.326),
)
STANDS=(-7,-6,-5,-4,-3,3,4,5,7,8)


def groups(points, gap):
    order=np.argsort(points,kind='stable')
    return np.split(order,np.flatnonzero(np.diff(points[order])>gap)+1)


def num(x):return round(float(x),6)


def wheels(v, ink, four, front_ink):
    """Fit each axle from both tyre soles. A cap need not be centred
    transversely inside the tyre, so never use the brake as the pivot."""
    tire=np.isin(ink,[0x242322,0x1d1e1d] if four else [0x1f2328,0x222326])
    tyre=v[tire]
    front=v[ink==front_ink]
    require(len(tyre)>0 and len(front)>0,'Missing tread or headlight')
    # Separate fore and aft in the world, then refine using the two hubs.
    # Neither cluster has a longitudinal component shared by the other.
    split=groups(tyre.mean(1)[:,2],.20)
    require(len(split)==2,'Axles were not separable')
    split.sort(key=lambda rows:abs(tyre[rows,:,2].mean()-front[:,:,2].mean()))
    hubs=[];soles=[];tracks=[]
    for ids in split:
        pair=[]
        part=tyre[ids]
        outer=groups(part.mean(1)[:,0],.48) if four else [np.arange(len(part))]
        require(len(outer)==(2 if four else 1),'Left/right tyre fit failed')
        for rows in outer:
            q=part[rows].reshape(-1,3)
            lo,hi=q.min(0),q.max(0)
            pt=(lo+hi)/2
            pt[1]=lo[1]
            pair.append(pt)
            soles.append([num(x) for x in pt])
        if four:
            tracks.append(np.linalg.norm((pair[1]-pair[0])[[0,2]]))
        hubs.append(np.mean(pair,0))
    a=hubs[0]-hubs[1]
    length=np.linalg.norm(a[[0,2]])
    head=math.atan2(-a[0],-a[2])
    pitch=math.atan2(a[1],length)
    mid=(hubs[0]+hubs[1])/2
    return mid,head,pitch,soles,num(length),num(np.mean(tracks)) if tracks else None


def measure(index,p,ink):
    four=index<len(FOUR)
    if four:
        asset,name,paint,wb,wt,r=FOUR[index]
        key='teaching-'+asset
        require((ink==0x4a4945).sum()==304 and (ink==paint).sum()>1500,'Brake disc or paint changed')
        front=0x969da0
        prefix='教二'
    else:
        rank=index-len(FOUR)
        j=STANDS[rank]
        blue=j not in (-6,-5,-3,4,5,7)
        asset='blue' if blue else 'yellow'
        key='rice-%02d'%(rank+1)
        name=('小蓝' if blue else '小黄')+' %02d'%(rank+1)
        wb=1.04006 if blue else 1.061
        wt=None
        front=0x82ffcb if blue else 0xdeecec
        prefix='稻香园'
        require(abs(p[:,:,0].mean()-1218.73-j*.884)<.21 and
                (ink==(0x037bdf if blue else 0xffbe03)).sum()==(934 if blue else 749),
                'Parked bike order or paint changed')
    mid,heading,pitch,feet,base,track=wheels(p,ink,four,front)
    require(abs(base-wb)<.012 and (not four or abs(track-wt)<.012),f'Wheel fit: {key} {base}/{track}')
    # blue's model origin is not the axle midpoint (front -0.51072,
    # rear +0.52934). Four-wheel templates use the axle midpoint.
    if asset=='blue':
        mid-=np.array([math.sin(heading),-math.sin(pitch),math.cos(heading)])*.00931
    co,si=math.cos(heading),math.sin(heading)
    dx,dy,dz=(p.reshape(-1,3)-mid).T
    side,ahead=co*dx-si*dz,-si*dx-co*dz
    width,height,length=map(num,(np.ptp(side),np.ptp(dy-ahead*math.tan(pitch)),np.ptp(ahead)))
    require((2.1<width<2.42 and 4.34<length<4.99 and 1.39<height<1.9) if four else
            (.55<width<.69 and 1.46<length<1.60 and .95<height<1.18),
            f'Unexpected envelope: {key} {width}/{height}/{length}')
    item=dict(id='fleet.street.'+key,key=key,asset=asset,name=prefix+' · '+name,
              sourceFaces=len(p),bakedP=[num(x) for x in mid],bakedAxis=num(mid[1]),
              bakedPitch=round(pitch,8),bakedYaw=round(heading,8),bakedTyres=feet,
              width=width,height=height,length=length,measuredAxle=base)
    if four:item['measuredTrack']=track
    return item


def extract(survey):
    require(digest((survey/'streets.raw').read_bytes())==SOURCE,'Review changed streets source')
    common.SURVEY=survey
    frames=read(survey/'groups.json')[TAG]
    require(not any(g[1] for g in frames),'Unexpected seasonal streets')
    at=np.cumsum([0]+[g[0]//3 for g in frames])
    stream=raw(survey,TAG)
    p=np.concatenate([v for v,*_ in common.get_meshes(TAG)])
    require(len(p)==len(stream)==at[-1],'Missing original cells')
    colors=stream['rgb'][:,0].astype('i4')@[65536,256,1]
    mask=np.full(len(p),-1,'i4')
    units=[]
    for palette,expect,total,gap in ((CARS,4,25826,.62),(BIKES,10,102875,.062)):
        indices=np.flatnonzero(np.isin(colors,[int(k,16) for k in palette.split()]))
        require(len(indices)==total,'Source paint coverage changed')
        clusters=groups(p[indices,:,0].mean(1),gap)
        require(len(clusters)==expect,'Unexpected source partitions: '+str([len(g) for g in clusters]))
        previous=None
        for rows in clusters:
            selected=np.sort(indices[rows])
            mesh=p[selected].astype('f8')
            require(previous is None or mesh[:,:,0].min()>previous,
                    'Adjacent vehicles overlap, cannot assign by gap')
            previous=mesh[:,:,0].max()
            require((mask[selected]==-1).all(),'Shared triangles')
            mask[selected]=len(units)
            body=measure(len(units),mesh,colors[selected])
            cells=np.searchsorted(at,selected,side='right')-1
            body['sourceParts']=[[int(cell),first,n] for cell in np.unique(cells)
                                 for first,n in runs(selected[cells==cell]-at[cell])]
            units.append(body)
    eligible=mask>=0
    v=p[eligible]
    samples=stream[eligible]
    ink=samples['rgb'][:,0]
    require((samples['rgb']==ink[:,None]).all() and (samples['kind']==0).all(),'Invalid streets channel')
    require(not common.replaced(*v.mean(1)[:,[0,2]].T).any(),'An installed scene cuts a street vehicle')
    cross=np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0])
    keep=np.sqrt((cross*cross).sum(1))*.5>1.e-9
    return mask,units,common.adjust(v),ink,keep


def build(survey):
    atlas=read(Path('content/campus/atlas.json'))
    mask,units,v,ink,keep=extract(survey)
    contacts,obstacles,checks=contact_rows(survey,mask,atlas,TAG)
    owners=mask[mask>=0]
    spans,levels=signed(v[keep],ink[keep],owners[keep],atlas)
    for i,u in enumerate(units):
        count=int(((owners==i)&keep).sum())
        u.update(faces=count,spans=spans[i],obstacles=obstacles[i],contacts=contacts[i])
        require(count==sum(s[3] for s in spans[i]) and count>0,'Incomplete vehicle linkage')
    stock=dict(schema=1,revision=atlas['source'],source='street-vehicles',contactFamily=TAG,
                rawSha256={TAG:SOURCE},recipes=RECIPES,geometry=atlas['geometry']['sha256'],
                contact=atlas['contact']['sha256'],summary=dict(
                    raw=len(v),retained=int(keep.sum()),degenerate=int((~keep).sum()),
                    levels=levels,contacts=checks),units=units)
    body=(Path('public')/atlas['contact']['path']).read_bytes()
    projected,removed=patch(stock,gzip.decompress(body))
    require(removed==checks['faces'],'Wrong or already projected surface')
    stock['projectedRawSha256']=digest(projected)
    return stock


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('survey',type=Path)
    cli.add_argument('output',type=Path)
    args=cli.parse_args()
    result=build(args.survey)
    with args.output.open('xb') as f:f.write(common.compact(result)+b'\n')
    print(result['summary'])
