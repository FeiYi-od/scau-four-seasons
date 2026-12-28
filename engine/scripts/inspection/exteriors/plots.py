# SPDX-License-Identifier: MIT
"""Retire signed R74 plots and their obsolete entrances without changing the survey."""
from hashlib import sha256
import gzip
import json

import numpy as np

from common import binary, sample
from inspection.districts.seams import Ledger, decode, spans
from inspection.shells import signed_scene, scene_frames, unpack
from structures.entrances import read
from structures.layer import pair

PINS = {
    'geometry': 'e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2',
    'contact': 'ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236',
    'architecture': '19979aec2c9156b0ce36dc73aca8dc8df4dea0b86f96cfb3fcbc1cc5c3878408',
}
# Original IDs still provide a fallback during streaming. The old stairs do
# not all belong to the plot: only their walkable tops carry elevation owners.
PLOTS = {
    '383469182': ([172, 173], (752, 198), (-653, 81, -606, 103)),
    '613936877': ([570, 571], (5987, 607), (-121, -623, -49, -595)),
}
# Reuse the closest-sized campus specimens for all three trees in the
# contribution. Four others keep their station on the opposite green verge.
SPECIMENS = {9781: (-121.60, -601.50), 13781: (-112.40, -612.20), 6099: (-54.30, -618.20)}
TRANSPLANTS = {6010, 13780, 6100, 2035, *SPECIMENS}


def old_detail(parcel, points, ink, rgb):
    """Narrow phase after the plot survey. Match each accessory separately,
    including the two extended flights. Never drop a whole rectangle.
    """
    x, y, z = points.mean(1).T

    def paint(k, color):
        return (ink == k) & (rgb == color).all(1)

    def near(x0, z0, x1, z1):
        return (x > x0) & (x < x1) & (z > z0) & (z < z1)

    steps = paint(40, [161, 159, 151]) | paint(41, [128, 122, 110]) | paint(42, [78, 80, 81])
    if parcel == '383469182':
        take = steps & (near(-632, 97, -627, 101) | near(-632, 82, -627, 86))
        expected = 184
    else:
        take = steps & (near(-89, -599, -85, -595) | near(-87, -622, -83, -616))
        # The signed seven-tread return also has a metal handrail, cheek
        # walls, guard and an apron lip independent of the doorway record.
        take |= near(-86.3, -622.7, -83.8, -618.8) & (
            paint(0, [81, 91, 92]) | paint(0, [143, 148, 148]))
        take |= near(-92, -622.65, -78, -616.6) & (
            paint(41, [126, 119, 106]) | paint(40, [153, 149, 138]))
        # Three old rooftop service fittings below the new upper floors.
        take |= near(-105, -613, -55, -609) & (y > 27.12) & (y < 27.21) & (
            paint(0, [159, 169, 167]) | paint(0, [174, 178, 178]))
        expected = 1786
    return take, expected


class Survey:
    def __init__(self, root):
        self.atlas = json.loads((root / 'content/campus/atlas.json').read_bytes())
        if any(self.atlas[k]['sha256'] != PINS[k] for k in ('geometry', 'contact')):
            raise ValueError('Review plots against the new WSP and surface')
        refs = {f['path'].split('/')[1].split('.')[0]: f for f in self.atlas['layers']}
        if refs['architecture']['sha256'] != PINS['architecture']:
            raise ValueError('Review plot ownership')

        def checked(ref):
            data = (root / 'public' / ref['path']).read_bytes()
            if sha256(data).hexdigest() != ref['sha256']:
                raise ValueError('Changed input ' + ref['path'])
            return unpack(gzip.decompress(data))

        self.header, self.contact = checked(self.atlas['contact'])
        h = self.header
        nx, nz = (h[k] // h['step'] + 1 for k in ('width', 'height'))
        n = nx * nz
        delta = np.frombuffer(self.contact, 'u1', n*2).reshape(2, n).T.copy().view('<i2')
        grid = np.cumsum(delta.reshape(nz, nx), axis=1, dtype='<i2')
        at = 2*n + (n+7)//8 + ((nx-1)*(nz-1)+7)//8
        self.offset = at + 12*h['trees']
        trees = np.frombuffer(self.contact, 'u1', 12*h['trees'], at)
        self.trees = trees.reshape(6, 2, -1).transpose(2, 0, 1).copy().view('<i2').reshape(-1, 6)
        self.trees = self.trees / [10, 100, 10, 100, 100, 1]
        for name, key in (('roadbed', 'roadbed'), ('sitefit', 'fit')):
            source = checked(refs[name])[0][key]
            for i, _, new in source['grid']:
                grid.flat[i] = new
            for i, _, _ in source['roots']:
                if i in TRANSPLANTS:
                    raise ValueError('Tree already graded')
        self.grid = grid*.01
        self.arch, data = checked(refs['architecture'])
        self.owners = Ledger.__new__(Ledger)
        self.owners.prepare_owners(self.arch, data)
        self.wsp, self.buffer = unpack(signed_scene(root / 'public/campus', self.atlas['geometry']))
        self.entries = read(self)['items']

    def trees_for(self, parcel):
        if parcel != '613936877':
            return []
        result = []
        for i in sorted(TRANSPLANTS):
            x, y, z = self.trees[i, :3]
            east, south = SPECIMENS.get(i, (x, -637.5))
            dest = [east, sample(east, south, self.grid), south]
            result.append([i, *np.rint(100*np.r_[x, y, z, dest]).astype(int).tolist()])
        return result

    def paving(self, q, center, step, ink, rgb):
        # The coarse visual bank carries a grass/pavement seam up to 35 cm
        # above the installed grid. Keep its original topology. Only lower
        # signed vertices underneath the new slab, never the road or kerbs.
        strip = (ink == 4) | ((ink == 0) & (rgb == [174, 170, 153]).all(1))
        i = np.flatnonzero(strip)
        x, y, z = (q[i]*step+center).reshape(-1, 3).T
        inside = (x >= -109.76) & (x <= -55.86) & (z <= -617.15) & (z >= -622.35)
        if not inside.any():
            return []
        ids = (i[:, None]*3+np.arange(3)).ravel()[inside]
        level = sample(x[inside], z[inside], self.grid) - .03
        before = q.reshape(-1, 3)[ids, 1].astype(int)
        after = np.clip(np.rint((level-center[1])/step[1]), -32768, 32767).astype(int)
        return np.column_stack((ids, before, after))[before > after].tolist()

    def detail(self, parcel):
        rows, _, (x0, z0, x1, z1) = PLOTS[parcel]
        if [e['row'] for e in self.entries if e['key'] == parcel] != rows:
            raise ValueError('Changed door index')
        triangles, ids = [], []
        lower = {}
        first = byte = 0
        for page in self.wsp['pages']:
            count, x, _, z, right, _, bottom, size = page[3:11]
            if x < x1 and right > x0 and z < z1 and bottom > z0:
                data = binary(dict(pages=[page]), self.buffer[byte:byte+size])
                index = first
                for _, q, center, step, rgb, ink in scene_frames(data):
                    if parcel == '613936877':
                        edits = self.paving(q, center, step, ink, rgb[:, 0])
                        if edits:
                            lower[index] = edits
                    t = q*step + center
                    mask, expected = old_detail(parcel, t, ink, rgb[:, 0])
                    if mask.any():
                        ids.extend(np.flatnonzero(mask)+index)
                        triangles.extend(t[mask])
                    index += len(t)
            first += count
            byte += size
        if len(ids) != expected:
            raise ValueError(f'{parcel} accessory count {len(ids)} != {expected}')
        t = np.asarray(triangles)
        contacts = []
        first, byte = 0, self.offset
        for i, j, kind, count, x, z, right, bottom in self.header['pages']:
            if x < x1 and right > x0 and z < z1 and bottom > z0:
                walls = decode(self.contact[byte:byte+count*18], count, i, j)
                _, matched, _ = pair(t, walls, t[:, :, 1])
                if len(matched):
                    contacts.extend(first+matched)
            first += count
            byte += count*18
        return ids, contacts, lower

    def cut(self, parcel, site, model):
        host = 'campus.plot.' + parcel
        old = self.owners
        faces, contacts = (old.claims(host, key) for key in ('mesh', 'contact'))
        if (len(faces), len(contacts)) != PLOTS[parcel][1]:
            raise ValueError('Unexpected survey ' + host)
        steps, footings, lower = self.detail(parcel)
        overlap = len(np.intersect1d(faces, steps))
        if overlap != (20 if parcel == '383469182' else 30):
            raise ValueError('Unexpected entrance overlap')
        faces = np.union1d(faces, steps)
        contacts = np.union1d(contacts, footings)
        print(site, 'retire', len(faces), len(contacts), 'accessories', len(steps), len(footings))
        return self.mount(parcel, site, model, faces, contacts, lower, self.trees_for(parcel))

    def mount(self, parcel, site, model, faces, contacts, lower, trees):
        """Bind reviewed global source indices to pages shared by multiple lots."""
        host = 'campus.plot.' + parcel
        old = self.owners
        for indices in (faces, contacts):
            if indices.ndim != 1 or not len(indices) or indices[0] < 0 or np.any(indices[1:] <= indices[:-1]):
                raise ValueError('Unordered or repeated source indices for '+host)
        render, physical = [], []
        first = byte = 0
        for page in self.wsp['pages']:
            size = page[10]
            lo, hi = faces.searchsorted([first, first+page[3]])
            if hi > lo or any(first <= i < first+page[3] for i in lower):
                chunks, _ = unpack(gzip.decompress(self.buffer[byte:byte+size]))
                start = 0
                for k, (n, *_) in enumerate(chunks):
                    a, b = faces.searchsorted([first+start, first+start+n])
                    edits = lower.get(first+start, [])
                    if b > a or edits:
                        render.append(dict(page=page[11], chunk=k, fragment=start, faces=n,
                                           drop=spans(faces[a:b]-first-start), lower=edits))
                    start += n
            byte += size
            first += page[3]
        first = 0
        for i, j, kind, n, *_ in self.header['pages']:
            a, b = contacts.searchsorted([first, first+n])
            if b > a:
                physical.append(dict(id=f'surface.{kind}.{i}.{j}', faces=n,
                                     drop=spans(contacts[a:b]-first)))
            first += n
        owners = dict(self.arch['elevation']['owners'])
        for i, j, kind, count, *_ in self.arch['pages']:
            index = owners.get(kind)
            if index in old.owned[host] and old.parts[index][1] != 'roof':
                physical.append(dict(id=f'surface.{kind}.{i}.{j}', faces=count, drop=[[0, count]]))
        return dict(site=site, asset=model['asset'], sha256=model['sha256'], retire=[host+'.roof'],
                    grid=[], render=render, physical=physical, trees=trees)
