# SPDX-License-Identifier: MIT
"""Assemble the last west walk panel, including its signed collision edge.

The open side of the original walk was draped into the bank beside it.
Use one profile across the whole panel and its inlays. The two supporting
triangles must start at the last uncut 50 cm survey line, not in the cut.
"""
import gzip
import json
from pathlib import Path
import numpy as np

from fixed import Model
from roster import check, unpack
from parcel_grades import digest, encode
from join_parcels import packed

HS = 'campus/hsreal.bin.gz'
LANE = 'hslane'
HASH = '398a97484ce85b5abb5206c8fd29970e6d480015eb6749c114e30666321a10d2'
INDEX = Path('content/authoring/huashan/index.json')
DECK = Path('src/adapters/commonsDecks.json')
SOURCE = [[-109800,79,-38615],[-109800,79,-38295],[-109659,118,-38619],[-109659,118,-38299]]
TARGET = [[-109850,66,-38613],[-109850,66,-38293],*SOURCE[2:]]


def grade(x):
    a,b = np.array(TARGET)[[0,2]]*.01
    return a[1]+(x-a[0])*(b[1]-a[1])/(b[0]-a[0])


def walk():
    path = Path('models/hslane.glb.gz')
    raw = (Path('public')/path).read_bytes()
    payload = bytearray(gzip.decompress(raw))
    m = Model(dict(asset=LANE,path=str(path),sha256=digest(raw),bytes=len(raw),
                   rawBytes=len(payload),origins=[[0,0,0]]))
    m.buffer = memoryview(payload)[-len(m.buffer):]
    part, = [p for p in m.parts() if p.node['name']=='hslane-entries-mesh']
    check(set(part.node)<={'name','mesh','extras'} and not part.repeated,'Walk transform changed')
    p = part.attrib('POSITION')
    ink = np.rint(part.attrib('COLOR_0')*255).astype('u1')
    x,y,z = p.T.astype(float)
    region = (x>=-1098.75)&(x<=-1096.3)&(z>=-386.21)&(z<-382.8)
    # The source generator's cap hides the skirt, 0.87 m below the walk.
    # Paving joints were authored 8 mm above the matching panel.
    flags = ink[:,0]
    check(set(flags[region])=={48,97,105,108,161},'Different entrance palette')
    bounds = p.min(0),p.max(0)
    # Continue the existing reveal at the street end. Let the final panel
    # tuck just below the original 1.18 m landing and its 1.168 m underlay.
    reveal = .025+.051*np.clip((-1097.95-x)/.8,0.,1.)
    top = np.minimum(grade(x)+reveal,1.158)
    target = top+(flags==108)*.008-(flags==48)*.87
    if digest(raw)==HASH:
        check(np.max(abs(target[region]-y[region]))<.56,'New entrance slope')
        p[region,1] = target[region]
        check(all(np.array_equal(a,b) for a,b in zip(bounds,(p.min(0),p.max(0)))),'Refresh accessor extents')
    else:
        check(np.all(abs(target[region]-y[region])<.0001),'Unrecognised west walk')
        return path,raw
    return path,gzip.compress(payload,compresslevel=9,mtime=0)


def extend(h,data):
    out = bytearray(data)
    offset = hits = 0
    for row in h['pages']:
        tx,tz,key,n = row[:4]
        end = offset+18*n
        if key=='hsreal-west-apron':
            check(row==[-35,-13,key,2,-1098,-387,-1096,-382],'New contact layout')
            q = np.frombuffer(data[offset:end],'u1').reshape(18,n).T.copy().view('<i2').reshape(n,3,3)
            points = np.array(SOURCE)[[[0,1,3],[0,3,2]]]
            origin = np.array([3200*tx,0,3200*tz])
            check(np.array_equal(q+origin,points),'New contact winding')
            q[:] = np.array(TARGET)[[[0,1,3],[0,3,2]]]-origin
            out[offset:end] = q.view('u1').reshape(n,18).T.tobytes()
            row[4] = -1099
            hits += 1
        offset = end
    check(hits==1 and offset==len(data),'Missing apron')
    return packed(h,bytes(out))


def assemble():
    path,model = walk()
    patch = {Path('public')/path:model}
    h,data = unpack(Path('public')/HS)
    index = json.loads(INDEX.read_bytes())
    site, = [s for s in index['sites'] if s['asset']==LANE]
    placement, = [r for r in h['placements'] if r['asset']==LANE]
    directory = INDEX.parent/(site['id']+'.json.gz')
    old = directory.read_bytes()
    obj = json.loads(gzip.decompress(old))
    check(len(old)==site['bytes'] and digest(old)==site['digest'],'Stale component archive')
    check(h['models'][LANE]==site['glbSHA256']==obj['glbSHA256']==placement['sha256']==HASH,
          'Updated lane, resurvey before installing')
    h['models'][LANE] = placement['sha256'] = obj['glbSHA256'] = digest(model)
    patch[directory] = gzip.compress(encode(obj),compresslevel=8,mtime=0)
    site.update(glbSHA256=digest(model),bytes=len(patch[directory]),digest=digest(patch[directory]))
    patch[INDEX] = (json.dumps(index,ensure_ascii=False,indent=2)+'\n').encode()
    return patch,extend(h,data)


def deck(model):
    # The commons material runs belong to the court and main road, never to these entries.
    spec = json.loads(DECK.read_bytes())
    site = spec[LANE]
    check(site['sha256']==HASH and {p['name'] for p in site['parts']}=={'hslane-court-mesh','hslane-road_mesh-0'},'New paint')
    site['sha256'] = digest(model)
    return encode(spec)+b'\n'
