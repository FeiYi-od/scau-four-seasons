# SPDX-License-Identifier: MIT
"""Transfer signed PR 40 deltas to native layers. Do not run a web rewriter."""
import argparse
import gzip
import json
import math
from pathlib import Path

import numpy as np

from prepare import original
from rebase import ATLAS,PUBLIC,BED,NAV,LAYER,compact,ref,unpack,zipped,put
from supports import pages
from cuts import obstacles
import models

FIT = 'campus/sitefit.bin.gz'
PACK = Path('content/packs/campus.hsroads.json')


def pretty(d):
    return (json.dumps(d,ensure_ascii=False,indent=2)+'\n').encode()


def panel(source,up):
    pts = np.asarray(source,dtype='f8')[:,:,[0,2,1]]*[1,1,-1]
    if up:
        a = np.rint(pts*100).astype(int)
        assert np.all(np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0])[:,1]>0)
    return np.ascontiguousarray(pts)


def contacts(root,hs,data,mesh):
    # Old flat roofs at 31.08 m and 13.63 m no longer match the new
    # 14–16 block or activity centre. Replace only these owned pages.
    pieces = []
    left = 0
    for row in hs['pages']:
        right = left+18*row[3]
        if not row[2].endswith(('-317145478','-614119144')):
            pieces.append((row,data[left:right]))
        else:
            assert row[2].startswith(('hsreal-roof-','hsreal-rim-'))
        left = right
    assert left==len(data)
    for key,parcel,height in [('hsyard','317145478',24.92),('hsactivity','614119144',13.5)]:
        q = mesh[key].astype('f8')
        y = q[:,:,1]
        v = np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0])
        area = np.linalg.norm(v,axis=1)
        sel = (y.min(1)>=height)&(v[:,1]>.5*area)&(v[:,1]>.02)
        side = (y.min(1)>height-.36)&(np.ptp(y,axis=1)>.35)&(np.abs(v[:,1])<.5*area)&(area>1)
        assert v[sel,1].sum()>1600
        pieces.extend(pages(q[sel],'hsreal-roof-'+parcel))
        pieces.extend(pages(q[side],'hsreal-rim-'+parcel))
    for group in ('steps','paving'):
        items = json.loads((root/(group+'.json')).read_bytes())
        if group=='steps':items=[face for part in items.values() for face in part]
        name = 'hsreal-east-'+group
        pieces.extend(pages(panel(items,True),name))
        hs['materials'][name]='stone'
        hs['supports'].append(name)
    # The last cut cell at the 12/13 west door still uses its polygonal
    # land page. Join the half-metre grade to the 1.18 m floor across
    # the 3.2 m walk, avoiding a 31 cm drop onto the old bank.
    a,b,c,d = (-1098,.79,-386.15),(-1096.59,1.18,-386.19),(-1096.59,1.18,-382.99),(-1098,.79,-382.95)
    name = 'hsreal-west-apron'
    pieces.extend(pages([[a,d,c],[a,c,b]],name))
    hs['materials'][name]='stone'
    hs['supports'].append(name)
    boxes = json.loads((root/'boxes.json').read_bytes())
    pieces.extend(obstacles({'east-rail':[b for block in boxes.values() for b in block]}))
    hs['materials']['hsreal-east-rail']='metal'
    hs['pages']=[r for r,_ in pieces]
    assert len(set(tuple(r[:3])for r,_ in pieces))==len(pieces)
    return b''.join(b for _,b in pieces)


def chart(nav,fit,costs):
    # Preserve SiteFit's native lane and costs hook, including Qilin's
    # separate service road. Four Huashan curves must now follow their
    # surveyed meshes. Keep the original before-vectors as drift guards.
    records = {r[0]:r for r in nav['roads']}
    old,_ = unpack(gzip.decompress(original('public/'+NAV)))
    before = {r[0]:r for r in old['roads']}
    for lane in fit['lanes']:
        key = lane['id']
        assert lane['before']==before[key][4]
        dest = records[key][4]
        if key=='1052608578.0':
            assert dest==lane['before']
            continue
        assert key in ('1062376768.0','613986269.0','1062376772.0','613986273.0')
        if key=='613986273.0':
            # Keep sampling intervals short across the curved bank.
            dense = [dest[0]]
            for a,b in zip(dest,dest[1:]):
                n = math.ceil(math.dist(a,b)/1.6)
                dense.extend([[round(x+(y-x)*k/n,5) for x,y in zip(a,b)] for k in range(1,n)])
                dense.append(b)
            dest = dense
        lane['after']=dest
        records[key][4]=lane['before']
    keep = []
    for k,a,b in fit['costs']:
        x,z = k%3201-1600,k//3201-1152
        if x>0:
            assert costs[k]==a and 673<=x<=802
            keep.append([k,a,b])
        else:assert -1137<=x<=-987 and -440<=z<=-370
    fit['costs']=keep
    # The lower portal post grazes the north side of a 1 m planning
    # cell. A person fits along the south side. Guide the walk through
    # the adjacent clear cell without moving the apron, pillar or walls.
    key='hs.walk.d08-09.court'
    line=records[key][4]
    assert line[2:]==[[-972.4,-262.8],[-969.19,-261.35],[-965.6,-261.35]]
    fit['lanes'].append(dict(id=key,before=line,after=[*line[:3],[-969.19,-261.65],line[4]]))


def fleet(out,nav,proposal):
    path = Path('content/vehicles/stock.json')
    source = original(str(path))
    rows = source.splitlines(keepends=True)
    i = next(i for i,r in enumerate(rows) if b'"fleet.stock.139"' in r)
    u = json.loads(rows[i].strip().rstrip(b','))
    assert u['p']==[-973.3678,1.68986,-200.969]
    ride = proposal['ride']
    a = ride['access']
    p = proposal['p']
    p[1] = round(p[1]-.5865325,5)
    entry,stand = [[round(x,5)for x in a[k]]for k in ('entry','stand')]
    distance = round(math.dist(p[::2],u['bakedP'][::2]),5)
    u.update(p=p,pitch=round(ride['parkPitch'],8),entry=entry,approach=stand)
    u['correction'].update(distance=distance,nearest=distance,rise=round(p[1]-u['bakedP'][1],5),
                           clearance=[.00179,.00042],reason=['assigned-bay','hs40'],support='surface.hsreal-east-paving.-30.-6',
                           turn=[round(x,5)for x in a['trail'][0]])
    rows[i]=compact(u)+b',\n'
    out[path]=b''.join(rows)
    path=Path('content/vehicles/links.json')
    raw=original(str(path))
    doc=json.loads(raw)
    old=compact(doc['links'][u['id']])
    trail=[[round(x,5) for x in v]for v in a['trail']]
    assert raw.count(old)==1
    out[path]=raw.replace(doc['navigation'].encode(),nav.encode()).replace(old,compact(trail))
    path=Path('content/packs/campus.fleet76.json')
    fleet=json.loads(original(str(path)))
    unit=next(r for r in fleet['entities'] if r['id']=='fleet.post')
    unit['p']=[-1013,7.271,-380.3]
    unit['ride']['parkPitch']=0
    # The east railing divides the public approach from the boarding
    # point. Follow the footway to its end before turning toward the bay.
    unit['ride']['access'].update(entry=[-1008,6.32,-385],stand=[-1012.52,6.32,-381.71],
                                  trail=[[-1008,6.32,-385],[-1012.52,6.32,-384.8]])
    raw=original(str(path))
    raw=raw.replace(b'[-1002.72449, 7.28296, -383.48145]',b'[-1013, 7.271, -380.3]')
    raw=raw.replace(b'"entry": [-1002.24249, 6.3221, -384.88989],',
                    b'"entry": [-1008, 6.32, -385],\n'
                    b'          "trail": [[-1008, 6.32, -385], [-1012.52, 6.32, -384.8]],')
    raw=raw.replace(b'"stand": [-1002.24249, 6.3221, -384.88989]',b'"stand": [-1012.52, 6.32, -381.71]')
    raw=raw.replace(b'"parkPitch": -0.00134576',b'"parkPitch": 0')
    assert json.loads(raw)==fleet
    out[path]=raw


def shore_paving(raw,fit):
    """Keep only the old lower landing that meets the new lakeside lane.

    The replacement half-metre bank owns the turf, including the shared
    triangle at its seam. The upper asphalt is already retired by SiteFit.
    A signature update alone would apply the old curve to different vertices.
    """
    roads=json.loads(raw)
    lake,=[p for p in roads['parcels'] if p['id']=='lake']
    lane,=[r for r in fit['lanes'] if r['id']==lake['way']]
    assert [-1108.11,-407.02] in lane['after']
    blocks={(b['page'],b['chunk']):b for b in fit['display']}
    chunks=[]
    retired=turf=retained=0
    for c in lake['chunks']:
        assert not (c['covers'] or c['marks'] or c.get('coats'))
        block=blocks[c['page'],c['chunk']]
        omitted={i for a,n in block.get('omit',[]) for i in range(a,a+n)}
        panels=[]
        for row in c['panels']:
            i=row[0]
            if i not in c.get('paving',[]):
                assert row[10:14]==[153,183,97,4]
                turf+=1
            elif i in omitted:
                retired+=1
            else:
                assert row[10:14]==[121,123,119,5] and row[14:]==row[1:10]
                panels.append(row)
                retained+=1
        if panels:
            chunks.append(dict(c,panels=panels,paving=[r[0] for r in panels]))
    assert (turf,retired,retained)==(41,19,12)
    before=compact(lake)
    lake['chunks']=chunks
    assert raw.count(before)==1
    return raw.replace(before,compact(lake))


def bake(root):
    out = {}
    atlas=json.loads(original(str(ATLAS)))
    refs={r['path']:r for r in atlas['layers']}
    refs[NAV]=atlas['navigation']
    def load(key):
        blob=original('public/'+key)
        assert ref(key,blob)==refs[key]
        return unpack(gzip.decompress(blob))
    def save(key,blob):
        out[PUBLIC/key]=blob
        refs[key].update(ref(key,blob))
    def read(name):return json.loads((root/(name+'.json')).read_bytes())
    fit,body=load(FIT)
    fit['fit']=read('fit')
    nav=read('navigation')
    costs=(root/'costs.bin').read_bytes()
    chart(nav,fit['fit'],costs)
    save(NAV,zipped(nav,costs))
    old=refs[BED]['sha256']
    terrain,payload=load(BED)
    old_heights={r[0]:r[2]for r in terrain['roadbed']['grid']}
    bed=read('bed')
    bed['navigation']=refs[NAV]['sha256']
    terrain['roadbed']=bed
    save(BED,zipped(terrain,payload))
    current=refs[BED]['sha256']
    new_heights={r[0]:r[2]for r in bed['grid']}
    changed={i for i in old_heights.keys()|new_heights.keys() if old_heights.get(i)!=new_heights.get(i)}
    for key in ['districts','central','taishan','northbank']:
        name='campus/'+key+'.bin.gz'
        src=gzip.decompress(original('public/'+name))
        meta=unpack(src)[0]
        count=0
        for p in meta['placements']:
            s=p.get('survey')
            if s:
                assert s['road']==old
                assert not changed.intersection(i for i,*_ in p['grid']+s['grid'])
                count+=1
        assert src.count(old.encode())==count
        save(name,gzip.compress(src.replace(old.encode(),current.encode()),compresslevel=8,mtime=0))
    fit['fit']['roadbed']=current
    save(FIT,zipped(fit,body))
    hs,data=load(LAYER)
    pack=json.loads(original(str(PACK)))
    mesh=models.build(root,hs,pack,out)
    # Final mounted ground includes SiteFit and district grading. Keep
    # the original horizontal transplants and seat each trunk to 1 cm.
    roots = {t[0]:t for p in hs['placements'] for t in p['trees']}
    for key,before,after in [(12018,-167,-165),(544,779,697),(8633,779,685),
                             (12083,324,368),(12148,830,831)]:
        assert roots[key][5]==before
        roots[key][5]=after
    data=contacts(root,hs,data,mesh)
    save(LAYER,zipped(hs,data))
    visits=read('visits')
    for v in visits:
        if v['id']=='fleet.stock.139':
            fleet(out,refs[NAV]['sha256'],v)
            continue
        if v['id'] in ('campus.hs.d08-09.lobby','campus.hs.d10-11.lobby'):
            # Land on the outward mat, leaving the chase camera on the
            # open side of the glazed lintel. Retain the inward bearing.
            v['p'][0]=round(v['p'][0]+3.61,3)
            v['anchor']['target'][0]=v['p'][0]-5
        if v['id']=='campus.hs.d15.court':
            # Move from u=19.7 to 20.6, inside the real entrance slab.
            dx,dz=23.808,-4.784
            x,_,z=v['p']
            k=.9/math.hypot(dx,dz)
            v['p']=[round(x+dx*k,4),3.64,round(z+dz*k,4)]
        if v['id']=='huashan.stands':v['p'][1]=-6.36
        if v['id']=='huashan.activity':v['p'][1]=1.51
        oldrow=next((e for e in pack['entities']if e['id']==v['id']),None)
        if oldrow:
            if oldrow['id']=='huashan.bridge':oldrow.update(v)
            else:assert v==oldrow
        else:pack['entities'].append(v)
    out[PACK]=pretty(pack)
    path=Path('content/campus/plots.json')
    rows=original(str(path)).splitlines(keepends=True)
    i=next(i for i,r in enumerate(rows)if r.startswith(b'{"id":"campus.plot.317145478",'))
    q=json.loads(rows[i].strip().rstrip(b','))
    assert q['base']==7.92
    q['base']=q['p'][1]=3.63
    rows[i]=compact(q)+b',\n'
    out[path]=b''.join(rows)
    path=Path('src/view/roadSurfaces.json')
    raw=original(str(path))
    previous=json.loads(original(str(ATLAS)))
    for r in previous['layers']:
        updated=refs[r['path']]['sha256']
        if updated!=r['sha256']:
            raw=raw.replace(r['sha256'].encode(),updated.encode())
    out[path]=shore_paving(raw,fit['fit'])
    out[ATLAS]=compact(atlas)+b'\n'
    return out


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    p.add_argument('--install',action='store_true')
    p.add_argument('--stage',type=Path)
    args=p.parse_args()
    result=bake(args.root)
    if args.stage:
        for path,blob in result.items():put(args.stage/path,blob)
    elif args.install:
        # Never overwrite a later installation of a neighbouring district,
        # a modified atlas or a separately authored vehicle catalogue.
        additions={Path('public/models/'+k+'.glb.gz')for k in ('hsarch','hslinks')}
        additions.update(Path('content/authoring/huashan/huashan-'+s+'.json.gz') for s in ('arch','links'))
        for path,blob in result.items():
            if path.is_symlink():raise ValueError('Symlink: '+str(path))
            if path.is_file() and path.read_bytes()==blob:continue
            if path in additions:
                if not path.exists():continue
            elif path.is_file() and path.read_bytes()==original(str(path)):continue
            raise ValueError('Changed input: '+str(path)+'. Use --stage in a separate directory and rebase.')
        for path,blob in result.items():
            if not path.is_file() or path.read_bytes()!=blob:put(path,blob)
    else:
        stale=[str(path) for path,blob in result.items() if not path.is_file() or path.read_bytes()!=blob]
        if stale:raise ValueError('Stale: '+', '.join(stale))
