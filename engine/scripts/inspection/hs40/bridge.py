# SPDX-License-Identifier: MIT
"""Rebuild the native stone bridge, both shore approaches and their contact data.

Run from engine/. Compare by default. --install requires the original baseline
or this exact revision for every output, including the roadbed dependencies.
"""
import argparse
import gzip
import io
import json
import math
from pathlib import Path
import subprocess
import sys
import tarfile

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import models
from rebase import ATLAS, BED, LAYER, PUBLIC, compact, digest, ref, unpack, zipped
from supports import pages

sys.path.insert(0, str(HERE.parents[3] / 'tools/gamekit'))
from huashan import Ground
from huashan_bridge import HALF_WIDTH as W, level, NORTH, SOUTH
from huashan_landmarks import batches, model, bridge

BASE = 'e57f32e550eb303d68d2363304d1d08486e8f3d2'
AUTHOR = Path('content/authoring/huashan')
INDEX = AUTHOR / 'index.json'
SOURCE = 'engine/scripts/inspection/hs40/bridge.py'
FIT = 'campus/sitefit.bin.gz'
SURVEYS = ['campus/' + s + '.bin.gz' for s in ('districts', 'central', 'taishan', 'northbank')]

# Way 613986242 in game XZ. Use the artist's longitudinal section unchanged.
# The centre rises only between the two causeways. Heights follow the road
# edge at each bank. No water, shore route or overhead camera is moved.
X, Z = -1223.424, -353.7905
L = math.hypot(7.966, 29.991)
U, V, H = 7.966 / L, 29.991 / L, L / 2
# Samples from the two hslake asphalt edges, as (across, distance, Y).
# The final row of paving shares these vertices including the bend in the south.
BANKS = {
    -1: [(-1.4591,19.1989,-5.1655),(-.7068,19.3243,-5.1672),(.0456,19.4497,NORTH),
         (.7979,19.5751,-5.1694),(1.56,19.6748,-5.168)],
     1: [(-1.8569,21.9186,-4.788),(-1.0818,21.8344,-4.7958),(-.3068,21.7502,-4.8037),
         (.4536,21.8419,-4.8028),(1.214,21.9335,SOUTH)]
}


def point(t, s, y):
    return (X + U*t + V*s, y, Z + V*t - U*s)


def slab(t):
    # stone_bridge.py uses 66 courses. Interpolate the actual plank edges.
    q = abs(t) * 33 / H
    i = int(q)
    d = -1 if t<0 else 1
    a, b = level(d*i*H/33), level(d*(i+1)*H/33)
    return a + (q-i)*(b-a)


def mesh():
    """Build level shore paving and the local support/rail pages in game XYZ."""
    paving, floor, edges = [], [], []

    def quad(dst, a, b, c, d):
        dst.extend([(a,b,c), (a,c,d)])

    def face(a, b, c, d, rgb):
        for tri in [(a,b,c), (a,c,d)]:
            paving.append((tuple((x,-z,y) for x,y,z in tri), bytes((*rgb,255))))

    def lower(p, amount):
        return (p[0], p[1]-amount, p[2])

    def tile(a,b,c,e):
        # Carry the bridge's four rows of stone joints right to the road.
        # Keep one continuous contact plane across the narrow grout lines.
        quad(floor,a,b,c,e)
        outline = [a,b,c,e]
        mid = np.mean(outline,axis=0)
        inside = [p+(mid-p)*.015 for p in outline]
        face(*inside,(151,128,103))
        for i in range(4):
            face(outline[i-1],outline[i],inside[i],inside[i-1],(100,86,67))

    for i in range(-33, 33):
        t, q = i*H/33, (i+1)*H/33
        a, b = point(t,-W,slab(t)), point(t,W,slab(t))
        c, e = point(q,-W,slab(q)), point(q,W,slab(q))
        quad(floor, a,c,e,b)

    # Model the two runs of chain at the real sag and height instead of
    # filling the entire bridge edge with a wall. Keep solid post bodies.
    for sign in (-1,1):
        def post(t, y):
            return point(t, sign*W, y)

        def bar(a, b, height):
            if sign<0:
                a,b = b,a
            quad(edges, a,b,lower(b,-height),lower(a,-height))

        for i in range(-11,12):
            a = i*(H-.14)/11
            y = slab(a)
            bar(post(a-.115,y), post(a+.115,y), .53)
            bar(post(a-.115,y+.53), post(a+.115,y+.53), .53)
            if i==11:
                break
            b = (i+1)*(H-.14)/11
            for h in (.49,.876):
                def link(u):
                    t = a+.115+(b-a-.23)*u
                    y = slab(a)+(slab(b)-slab(a))*u
                    return post(t, y+h-.59*u*(1-u)-.015)
                for j in range(6):
                    bar(link(j/6),link((j+1)/6),.10)

    for d, count in [(-1,10), (1,16)]:
        edge = BANKS[d][::d]
        # Continue the same four stone courses as the deck. Only the last
        # seam takes up the existing centimetre-scale crossfall of the road.
        def at(i, j):
            s, t, y = edge[j]
            if i==count:
                return point(d*t,s,y)
            f = i/count
            return point(d*(H+f*(t-H)), d*(j-2)*W/2*(1-f)+s*f, level(d*H))

        for i in range(count):
            for j in range(4):
                a,b,c,e = at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)
                tile(a,b,c,e)
            if i>=count-3:
                continue
            for j in (0,4):
                a,b = at(i,j),at(i+1,j)
                if j==0:
                    a,b = b,a
                for k in range(3):
                    h = k*.24
                    face(lower(a,h),lower(b,h),lower(b,h+.24),lower(a,h+.24),
                         [(84,69,54),(100,86,67),(94,78,62)][(i+k)%3])

        # Return the last three courses into the existing footway on BOTH
        # sides. The camber belongs to the old footway, never to the span.
        # Drape out to the surveyed paving 3 m from the mouth, clear of the
        # zebra stripes. The four widths follow the bend in the kerb line.
        for j in (0,4):
            sign = d if j==4 else -d
            s,t,y = edge[j]
            slope, far = {
                (-1,-1):(-.1667,-5.324), (-1,1):(.1308,-5.314),
                (1,-1):(.1086,-4.908), (1,1):(.1205,-4.954)
            }[d,sign]

            def corner(i,k):
                a = at(count-3+i,j)
                if not k:
                    return a
                f = k/8
                # Blend the radius into the leading corner. Keep the edge of
                # the carriageway straight and leave the kerb face visible.
                offset = (1-i/3) * (1.04+.52*(1-f)**5)
                far_pt = point(d*(t+3*slope-offset),s+3*sign,far)
                return tuple(x+(z-x)*f for x,z in zip(a,far_pt))

            for k in range(8):
                for i in range(3):
                    a,b,c,e = corner(i,k),corner(i+1,k),corner(i+1,k+1),corner(i,k+1)
                    if j==0:
                        a,b,c,e = e,c,b,a
                    tile(a,b,c,e)
                a,b = corner(0,k),corner(0,k+1)
                if j==0:
                    a,b = b,a
                face(a,b,lower(b,.58),lower(a,.58),(94,78,62))
                a,b = corner(3,k),corner(3,k+1)
                if j==4:
                    a,b = b,a
                face(a,b,lower(b,.26),lower(a,.26),(94,78,62))
    assert all(np.cross(np.subtract(b,a),np.subtract(c,a))[1]>0 for a,b,c in floor)
    return paving, floor, edges


def grade(bed, surface):
    """Fit the ground used by routing and character placement under the deck.

    The separate centimetre triangles carry the feet across wet edge samples.
    Never promote a lake sample or change the surveyed carriageway.
    """
    ground = Ground(*surface, bed)
    cells = {}
    for i in range(-2464,-2430):
        for j in range(-750,-660):
            x,z = i/2,j/2
            t = (x-X)*U+(z-Z)*V
            s = (x-X)*V-(z-Z)*U
            d = -1 if t < 0 else 1
            if abs(t)>22 or abs(s)>2.3 or ground.lake(x,z):
                continue
            edge = BANKS[d]
            end = np.interp(s, [p[0] for p in edge], [p[1] for p in edge])
            if abs(t)>end:
                continue
            f = max(0,(abs(t)-H)/(end-H))
            if abs(s-f*edge[2][0]) > W+.30:
                continue
            y = slab(t) - .035
            cells[x,z] = round(y*100)

    for (x,z),y in cells.items():
        if x%2 or z%2:
            continue
        k = int((x+1600)/2) + 1601*int((z+1152)/2)
        old = ground.bed.get(k,[k,ground.grid[k]])[1]
        ground.grid[k] = y
        if old == y:
            ground.bed.pop(k,None)
        else:
            ground.bed[k] = [k,old,y]
    for (x,z),y in cells.items():
        if not (x%2 or z%2):
            continue
        k = int((x+1600)*2)+6401*int((z+1152)*2)
        ground.fine.pop(k,None)
        diff = round(y-ground.height(x,z)*100)
        if diff:
            ground.fine[k] = diff
    bed['grid'] = sorted(ground.bed.values())
    bed['refine'] = sorted(ground.fine.items())
    assert len(bed['refine'])<=50000 and max(abs(v) for _,v in bed['refine'])<=250
    print('bridge ground', len(cells), 'samples')


def baseline():
    paths = [ATLAS,INDEX,Path("src/view/roadSurfaces.json"),*(PUBLIC/p for p in (BED,LAYER,FIT,*SURVEYS))]
    for asset, slug, _ in models.ARCH:
        paths.extend([PUBLIC/'models'/(asset+'.glb.gz'), AUTHOR/('huashan-'+slug+'.json.gz')])
    blob = subprocess.check_output(['git','archive','--format=tar',BASE,'--',*[p.as_posix() for p in paths]])
    with tarfile.open(fileobj=io.BytesIO(blob)) as tar:
        return {p:tar.extractfile(p.as_posix()).read() for p in paths}


def geometry(original, out, hs, paving):
    # Read the full-precision exported stonework, pillars, chains and flowers.
    # Only translate the datum. Never warp the arch to the former seven chords.
    path = 'game/roads/landmarks/bridge.ply.gz'
    blocks = list(batches(model('bridge', bridge)))
    assert len(blocks)==6
    index = json.loads(original[INDEX])
    sha = digest(Path(__file__).read_bytes().replace(b'\r\n',b'\n'))
    profile = 'tools/gamekit/huashan_bridge.py'
    def stamp(name):
        raw = (Path('..')/name).read_bytes()
        return dict(path=name,sha256=digest(raw if name.endswith('.gz') else raw.replace(b'\r\n',b'\n')))
    # Keep the PR 40 receipts intact for the stadium and activity centre,
    # which still use that revision of huashan_landmarks.py.
    index['bridge'] = {k:stamp(k)['sha256'] for k in
                       (SOURCE,profile,path,'tools/gamekit/huashan_landmarks.py')}
    for asset,slug,_ in models.ARCH:
        card = next(s for s in index['sites'] if s['asset']==asset)
        glb = PUBLIC/'models'/(asset+'.glb.gz')
        src = AUTHOR/('huashan-'+slug+'.json.gz')
        header, pieces = models.glb(gzip.decompress(original[glb]))
        doc = json.loads(gzip.decompress(original[src]))
        assert card['glbSHA256']==digest(original[glb])==hs['models'][asset]
        parts = blocks[:3] if asset=='hsarch' else blocks[3:]
        records = doc['objects']
        if asset=='hsarch':
            parts.extend(batches(paving))
            records.append(dict(id='huashan-arch.banks', name='两岸平接引道与砌石护边',
                                role='ground',source=SOURCE,sha256=sha,parcel='613986242'))
        draws = []
        for i,((p,n,c,f),record) in enumerate(zip(parts,records,strict=True)):
            fields = [np.frombuffer(p,'<f4').reshape(-1,3),np.frombuffer(n,'i1').reshape(-1,4),
                      np.frombuffer(c,'u1').reshape(-1,4)]
            faces = np.frombuffer(f,'<u2').reshape(-1,3)
            if i<len(pieces):
                node = pieces[i][0]
                name,zone = node['name'],node['extras']['siteZone']
            else:
                name,zone = 'hsarch-banks','shell'
            draws.append((name,fields,faces,record,zone))
        payload,objects,bounds = models.pack(asset,header,draws)
        out[glb] = payload
        key = digest(payload)
        hs['models'][asset] = key
        hs['regions'][asset] = [math.floor(bounds[0][0]),math.floor(bounds[0][2]),
                                math.ceil(bounds[1][0]),math.ceil(bounds[1][2])]
        for placement in hs['placements']:
            if placement['asset']==asset:
                placement['sha256'] = key
        recipe = card['projectExport']
        recipe['baseRevision'] = BASE
        del recipe['revision']
        recipe['entry'] = stamp(recipe['entry']['path'])
        recipe['modules'] = [stamp('src/districts/huashan/precinct/parts.py'),
                             stamp(profile), stamp(SOURCE),stamp('tools/gamekit/huashan_landmarks.py')]
        recipe['exporter'] = stamp(recipe['exporter']['path'])
        recipe['parts'] = [stamp(path)]
        for obj in objects:
            obj['sha256'] = stamp(obj['source'])['sha256']
        desc = dict(source='Qiongkura · scau-four-seasons / 星湖石拱桥与两岸步道',
                    sha256=digest(compact(recipe)))
        card.update(desc)
        doc.update(objects=objects, glbSHA256=key, **desc)
        out[src] = gzip.compress(compact(doc),compresslevel=8,mtime=0)
        card.update(bounds=bounds,glbSHA256=key,digest=digest(out[src]),bytes=len(out[src]),
                    triangles=sum(r['triangles'] for r in objects))
    out[INDEX] = (json.dumps(index,ensure_ascii=False,indent=2)+'\n').encode()


def build(original):
    atlas = json.loads(original[ATLAS])
    refs = {r['path']:r for r in atlas['layers']}
    out = {}

    def load(name):
        raw = original[PUBLIC/name]
        assert refs[name]==ref(name,raw)
        return unpack(gzip.decompress(raw))

    def save(name,raw):
        out[PUBLIC/name] = raw
        refs[name].update(ref(name,raw))

    paving,floor,rail = mesh()
    hs,data = load(LAYER)
    geometry(original,out,hs,paving)
    hs['materials'].update({'hsreal-bridge-deck':'stone','hsreal-bridge-rail':'stone'})
    hs['supports'].append('hsreal-bridge-deck')
    for name,triangles in [('hsreal-bridge-deck',floor),('hsreal-bridge-rail',rail)]:
        for row,block in pages(triangles,name):
            hs['pages'].append(row)
            data += block
    save(LAYER,zipped(hs,data))

    old = refs[BED]['sha256']
    header,body = load(BED)
    surface = (PUBLIC/atlas['contact']['path']).read_bytes()
    assert digest(surface)==atlas['contact']['sha256']
    bed = header['roadbed']
    before = set(map(tuple,bed['grid']))
    grade(bed,unpack(gzip.decompress(surface)))
    changed = {i for i,*_ in before.symmetric_difference(map(tuple,bed['grid']))}
    save(BED,zipped(header,body))
    new = refs[BED]['sha256']
    # Only rebind references in independent layers. Preserve every other byte.
    for name in [*SURVEYS,FIT]:
        h,_ = load(name)
        raw = gzip.decompress(original[PUBLIC/name])
        owners = [p for p in h.get('placements',[]) if 'survey' in p]
        for obj in owners:
            s = obj['survey']
            assert s['road']==old and changed.isdisjoint(k for k,*_ in obj['grid']+s['grid'])
        if name==FIT:
            assert h['fit']['roadbed']==old and changed.isdisjoint(k for k,*_ in h['fit']['grid'])
        assert raw.count(old.encode())==(1 if name==FIT else len(owners))
        save(name,gzip.compress(raw.replace(old.encode(),new.encode()),compresslevel=8,mtime=0))
    out[ATLAS] = compact(atlas)+b'\n'
    road = Path('src/view/roadSurfaces.json')
    marks = original[road]
    for row in json.loads(original[ATLAS])['layers']:
        after = refs[row['path']]['sha256']
        if row['sha256']!=after:
            marks = marks.replace(row['sha256'].encode(),after.encode())
    out[road] = marks
    return out


if __name__=='__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--install',action='store_true')
    args = cli.parse_args()
    original = baseline()
    result = build(original)
    stale = [p for p in result if p.read_bytes()!=result[p]]
    if stale and not args.install:
        raise ValueError('Not installed: '+str(stale))
    for p in stale:
        if p.read_bytes()!=original[p]:
            raise ValueError('Independent edit: '+str(p))
    for p in stale:
        p.write_bytes(result[p])
    print('Checked',len(result),'files, updated',len(stale))
