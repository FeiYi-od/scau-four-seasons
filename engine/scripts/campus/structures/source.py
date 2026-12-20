# SPDX-License-Identifier: MIT
"""Recover original authored elevations without welding or renumbering a WSP.

The same grouping and stable sorts as mesh.py are replayed in scratch storage.
All WSP pages must match signed scene volumes byte-for-byte after decompression.
An extra source ID per triangle only exists during this offline replay.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import gzip
import hashlib
import json

import numpy as np
import shapely as sh

from common import DATUM, DEST, SOURCE, SURVEY, blocks, compact, exterior_glb, load
from inspection.shells import VERTEX, signed_scene, unpack

FACE = np.dtype([('p','<f4',(3,3)), ('ink','u1',4), ('page','u2')])
TAGS = ('ground','walls','built','urban','urban_near','streets','fine')
SCENE_TAGS = (*TAGS, 'districts','site-base','site-hs','site-js','site-xy')
ARENA = 'arena'
RETIRED = 0xffffffff
SCHEMA = 2


def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def checked(path, ref):
    if path.stat().st_size != ref['bytes'] or sha(path) != ref['sha256']:
        raise ValueError('Stale or damaged source ' + str(path))


def identify(raw, original):
    """Match in the integer XY frame, including material and original occurrence.

    Whole vertical stacks can share a single XY trace. Ambiguous multiplicities
    are left unassigned if either version removes even one of those faces.
    """
    def key(r):
        xy = r['xyz'][:,:,:2].copy().view('u1').reshape(-1,12)
        ink = r[:,0].copy().view('u1').reshape(-1,14)[:,6:10]
        return np.concatenate((xy,ink),1).view('V16').ravel()

    a, b = key(raw), key(original)
    if np.array_equal(a,b):
        return np.arange(len(a))
    i, j = np.argsort(a,kind='stable'), np.argsort(b,kind='stable')
    u, v = a[i], b[j]
    a0, b0 = np.searchsorted(u,u), np.searchsorted(v,u)
    same = np.searchsorted(u,u,side='right')-a0 == np.searchsorted(v,u,side='right')-b0
    out = np.full(len(a),-1,'i4')
    out[i[same]] = j[b0[same]+np.flatnonzero(same)-a0[same]]
    return out


class Source:
    def __init__(self, pair: Path, cache: Path):
        self.cache, self.pair = cache, pair
        self.atlas = json.loads((SOURCE/'atlas.json').read_bytes())
        self.plots = json.loads((SOURCE/'plots.json').read_bytes())
        self.tags = load('groups')
        self.names = list(self.tags)
        self.arena = json.loads(Path('content/venues/arena.json').read_bytes())
        self.outlines = [sh.union_all([sh.Polygon(s[0],s[1:]).buffer(0) for s in p['shape']])
                         for p in self.plots]
        # The same key can contain disjoint rings, but cannot have two datums.
        old = {}
        for key,_,_,_,_,h in blocks():
            if old.setdefault(key,h-DATUM) != h-DATUM:
                raise ValueError('Conflicting source heights for ' + key)
        self.original = np.array([old.get(p['key'],np.nan) for p in self.plots])
        self.base = np.array([p['base'] for p in self.plots])
        self.bases = sh.STRtree(self.outlines)
        self.edges = sh.STRtree([p.boundary for p in self.outlines])
        checked(DEST/'surface.bin.gz', self.atlas['contact'])
        head, self._data = unpack(signed_scene(DEST,self.atlas['geometry']))
        self.pages = head['pages']
        self.nfaces = sum(p[3] for p in self.pages)
        if len(self.pages) > 65535 or len(self.names) >= 255:
            raise ValueError('Source exceeds scratch address space')
        if len(set(p['id'] for p in self.plots)) != len(self.plots):
            raise ValueError('Non-unique plot ID')
        glb = gzip.decompress(Path('public/models/arena.glb.gz').read_bytes())
        if hashlib.sha256(glb).hexdigest() != self.arena['asset']['sha256']:
            raise ValueError('Stale arena geometry')
        self.facade = np.concatenate([p for name,p in exterior_glb() if name == 'facade'])

    def inputs(self):
        # Pair can be local/survey itself, or a second --audit-pair snapshot.
        if load('inputs')['rev'] != self.atlas['source'] or load('inputs') != json.loads((self.pair/'inputs.json').read_bytes()):
            raise ValueError('Audit pair and survey must have the same input revision')
        originals = []
        for name in self.names:
            path = name+'.raw'
            if sha(SURVEY/path) != sha(self.pair/path):
                raise ValueError('Nonidentical graded frame ' + name)
            if name in TAGS:
                folder = self.pair/('split' if name == 'ground' else 'unassembled')
                originals.append(sha(folder/path))
        if sha(SURVEY/'groups.json') != sha(self.pair/'groups.json'):
            raise ValueError('Nonidentical group index')
        root = Path(__file__).resolve().parents[1]
        return dict(schema=SCHEMA,revision=self.atlas['source'],geometry=self.atlas['geometry']['sha256'],
                    groups=sha(SURVEY/'groups.json'), frames=originals,
                    oldGroups=[sha(self.pair/d/'groups.json') for d in ('unassembled','split')],
                    replay=[sha(f) for f in [Path(__file__),root/'mesh.py',root/'street_ground.py',root/'common.py']])

    def prepare(self):
        key = self.inputs()
        stamp = self.cache/'lineage.json'
        if stamp.exists():
            proof = json.loads(stamp.read_bytes())
            if key != proof['inputs'] or any(sha(self.cache/f) != h for f,h in proof['outputs'].items()):
                raise ValueError('Stale lineage. Choose a new --cache directory')
        else:
            self.cache.mkdir(parents=True, exist_ok=False)
            self._replay()
            self._decode()
            for tag in TAGS:
                self._before(tag)
            proof = dict(inputs=key,outputs={f.name:sha(f) for f in sorted(self.cache.iterdir())})
            stamp.write_bytes(compact(proof))
        self.proof = proof
        del self._data
        self.labels = np.memmap(self.cache/'lineage.u32',mode='r',dtype='<u4')
        self.faces = np.memmap(self.cache/'scene.bin',mode='r',dtype=FACE)
        self.segments = np.load(self.cache/'segments.npy')
        if self.nfaces != len(self.faces) or self.nfaces != len(self.labels):
            raise ValueError('Truncated lineage')

    def _replay(self):
        import mesh
        pos, n, at = {}, 0, 0
        for page in self.pages:
            key = tuple(page[:3])
            if key in pos:
                raise ValueError('Duplicate WSP page')
            pos[key] = (n,page,at)
            n += page[3]
            at += page[10]
        labels = np.memmap(self.cache/'lineage.u32',mode='w+',dtype='<u4',shape=n)
        for idx,tag in enumerate(self.names):
            if sum(g[0]//3 for g in self.tags[tag]) >= (1<<24):
                raise ValueError('Layer exceeds source address space ' + tag)
            mesh.bucket(tag,source=idx)
        if set(pos) != set(mesh.cells):
            raise ValueError('Replayed page set differs from signed scene')

        def track(k, r):
            i,page,_ = pos[k]
            if len(r) != page[3]:
                raise ValueError('Face count differs ' + str(k))
            labels[i:i+len(r)] = r

        def packet(k):
            _,page,at = pos[k]
            _,data = mesh.packet(k,track=track)
            source = self._data[at:at+page[10]]
            if gzip.decompress(source) != gzip.decompress(data):
                raise ValueError('Face order or geometry differs ' + str(k))

        with ThreadPoolExecutor(max_workers=3) as pool:
            list(pool.map(packet,sorted(pos)))
        labels.flush()
        print('Replayed',len(pos),'pages and',n,'faces',flush=True)

    def _decode(self):
        a = np.memmap(self.cache/'scene.bin',mode='w+',dtype=FACE,shape=self.nfaces)
        fragments, at, face = [], 0, 0
        for i,pg in enumerate(self.pages):
            groups,b = unpack(gzip.decompress(self._data[at:at+pg[10]]))
            at += pg[10]
            first,k = face,0
            for j,(n,x,y,z,step,m) in enumerate(groups):
                q = np.frombuffer(b,'u1',18*n,k).reshape(18,n).T.copy().view('<i2').reshape(-1,3,3)
                q[:,1:] += q[:,:1]
                k += n*18
                p = a[face:face+n]
                p['p'] = q*step+[x,y,z]
                p['page'] = i
                if m >= 2:
                    p['ink'][:,3] = m+69
                    k += n*9
                else:
                    p['ink'] = np.frombuffer(b,'u1',4*n,k).reshape(4,n).T
                    k += n*4
                fragments.append((face,n,x,y,z,step,m,i,j))
                face += n
            if face-first != pg[3] or len(b) != k:
                raise ValueError('Invalid WSP fragment ' + pg[11])
        np.save(self.cache/'segments.npy', np.array(fragments))
        a.flush()

    def _before(self, tag):
        folder = self.pair/('split' if tag=='ground' else 'unassembled')
        originals = json.loads((folder/'groups.json').read_bytes())[tag]
        starts = np.cumsum([0]+[g[0]//3 for g in originals])
        d = np.memmap(SURVEY/(tag+'.raw'),mode='r',dtype=VERTEX).reshape(-1,3)
        orig = np.memmap(folder/(tag+'.raw'),mode='r',dtype=VERTEX).reshape(-1,3)
        offset = 0
        out = np.full((len(d),3),np.nan,'f4')
        src = np.full(len(d),-1,'i4')
        for j,(g,og) in enumerate(zip(self.tags[tag],originals)):
            n = g[0]//3
            v,s = d[offset:offset+n],offset
            offset += n
            if g[1] or not n or og[1] or not og[0]:
                continue
            if not np.array_equal(np.array(g)[[2,3,5,6]],np.array(og)[[2,3,5,6]]):
                continue
            r = orig[starts[j]:starts[j+1]]
            indices = identify(v,r)
            here = np.flatnonzero(indices>=0)
            out[s+here] = r[indices[here]]['xyz'][:,:,2]*og[7]+og[4]-DATUM
            src[s+here] = starts[j]+indices[here]
        np.save(self.cache/(tag+'-before.npy'),out)
        np.save(self.cache/(tag+'-ids.npy'),src)
        print('Attributed',tag,np.count_nonzero(src>=0),'of',len(d),flush=True)

    def frames(self, tag):
        raw = np.load(self.cache/(tag+'-before.npy'),mmap_mode='r')
        ix = np.flatnonzero((self.labels>>24)==self.names.index(tag))
        q = self.labels[ix]&0xffffff
        keep = np.isfinite(raw[q,0])
        return ix[keep],self.faces[ix[keep]],raw[q[keep]]

    def contacts(self):
        h,d = unpack(gzip.decompress((DEST/'surface.bin.gz').read_bytes()))
        n = (h['width']//h['step']+1)*(h['height']//h['step']+1)
        cells = h['width']//h['step']*(h['height']//h['step'])
        k = 2*n+(n+7)//8+(cells+7)//8+12*h['trees']
        first = 0
        for tx,tz,kind,length,*_ in h['pages']:
            p = np.frombuffer(d,'u1',length*18,k).reshape(18,length).T.copy().view('<i2').reshape(length,3,3)
            p = p*.01+[tx*h['tile'],0,tz*h['tile']]
            k += length*18
            yield first,kind,p
            first += length
        if k != len(d):
            raise ValueError('Corrupt base contact pages')
