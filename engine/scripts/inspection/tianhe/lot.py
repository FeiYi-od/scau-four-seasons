# SPDX-License-Identifier: MIT
"""Tie the independent survey to YS-019 and retire only that structure's owned faces."""
import gzip
from hashlib import sha256
import json
from pathlib import Path

import numpy as np

from common import sample
from entrances import approaches
from inspection.districts.seams import Ledger, spans
from inspection.shells import signed_scene, unpack

SITE = 'yanshan-tianhe'
ASSET = 'tianhe'
PARCEL = '1147537340'
HOST = 'campus.plot.' + PARCEL
PINS = {
    'geometry': 'e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2',
    'contact': 'ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236',
    'architecture': '19979aec2c9156b0ce36dc73aca8dc8df4dea0b86f96cfb3fcbc1cc5c3878408'
}
# The old six-storey pad follows the low rear terrain. The new plinth needs
# a single horizontal datum at the south porch and a skirt down to the hill.
BASE = -3.42
GATE = -1.47
TRANSPLANTS = {
    1235: (-543.2, -529.6), 1239: (-546.8, -548.6), 1323: (-493.8, -541.8),
    5283: (-555.2, -571.4), 5366: (-497.1, -547.9), 9182: (-554.6, -583.9), 9183: (-541.7, -543.4),
    12893: (-534.4, -529.6), 12898: (-500.9, -540.5), 12899: (-535.7, -537.5)
}


def checked(root, ref):
    data = (root/'public'/ref['path']).read_bytes()
    if sha256(data).hexdigest() != ref['sha256']:
        raise ValueError('Changed input ' + ref['path'])
    return unpack(gzip.decompress(data))


class Lot:
    def __init__(self, root, atlas):
        if any(atlas[k]['sha256'] != PINS[k] for k in ('geometry', 'contact')):
            raise ValueError('Recheck YS-019 against the new survey')
        layers = {Path(f['path']).name.split('.')[0]: f for f in atlas['layers']}
        if layers['architecture']['sha256'] != PINS['architecture']:
            raise ValueError('Recheck YS-019 structure ownership')
        plots = json.loads((root/'content/campus/plots.json').read_bytes())
        parcel, = [p for p in plots if p['key'] == PARCEL]
        # Fit the parallel wing axes, using the midpoint of the surveyed
        # northern wall and half the measured depth. No bounding-box pivot.
        a, b, c, d = np.array(parcel['shape'][0][0]) * [1, -1]
        east = (b - a) + (c - d)
        east /= np.linalg.norm(east)
        north = np.array([-east[1], east[0]])
        width, depth = (b - a) @ east, (a - d) @ north
        if not (58.4 < width < 58.6 and 27 < depth < 27.2 and parcel['area'] == 'yanshan'):
            raise ValueError('Unexpected plot dimensions')
        self.center = (a+b)*.5 - depth*.5*north
        self.origin = np.array([self.center[0], BASE, -self.center[1]])
        self.axes = np.array([[east[0], 0, -east[1]], [north[0], 0, -north[1]], [0, 1, 0]])
        # Use the two real ways as cross-checks on which side of the road
        # this lot is on. Leave both original alignments in the engine.
        base = root.parent/'src/campus/terrain74/inputs/geo/base.json'
        ways = {r['id']: np.array(r['xy']) for r in json.loads(base.read_bytes())['roads']}
        road = ways[188246618]
        lane = ways[613986258][::-1]
        self.road_z = -np.interp(self.center[0], *road[::-1].T)
        west = np.interp(self.center[1], lane[:,1], lane[:,0])
        if not (56 < self.road_z + self.center[1] < 59 and 42 < self.center[0]-west < 46):
            raise ValueError('Recheck Ziwei Road and its northbound bend')
        self.header, data = checked(root, atlas['contact'])
        h = self.header
        nx, nz = (h[k]//h['step']+1 for k in ('width', 'height'))
        n = nx*nz
        delta = np.frombuffer(data, 'u1', n*2).reshape(2, n).T.copy().view('<i2')
        self.grid = np.cumsum(delta.reshape(nz, nx), axis=1, dtype='<i2')
        at = 2*n + (n+7)//8 + ((nx-1)*(nz-1)+7)//8
        self.contact, self.offset, self.parcel = data, at+12*h['trees'], PARCEL
        trees = np.frombuffer(data, 'u1', 12*h['trees'], at)
        self.trees = trees.reshape(6, 2, -1).transpose(2, 0, 1).copy().view('<i2').reshape(-1, 6)
        self.trees = self.trees / [10, 100, 10, 100, 100, 1]
        for name, key in (('roadbed','roadbed'), ('sitefit','fit')):
            source = checked(root, layers[name])[0][key]
            for i, old, new in source['grid']:
                self.grid.flat[i] = new
            for i, old, new in source['roots']:
                if i in TRANSPLANTS:
                    raise ValueError('Tree already graded')
        self.grid = self.grid*.01
        self.arch, body = checked(root, layers['architecture'])
        self.owners = Ledger.__new__(Ledger)
        self.owners.prepare_owners(self.arch, body)
        self.root, self.atlas = root, atlas

    def world(self, local):
        return np.asarray(local) @ self.axes + self.origin

    def point(self, u, v, h):
        return self.world([u,v,h]).round(5).tolist()

    def grade(self, u, v):
        x = self.origin[0] + u*self.axes[0,0] + v*self.axes[1,0]
        z = self.origin[2] + u*self.axes[0,2] + v*self.axes[1,2]
        return sample(x, z, self.grid) - BASE

    def cut(self, digest):
        old = self.owners
        faces = old.claims(HOST, 'mesh')
        contacts = old.claims(HOST, 'contact')
        if (len(faces), len(contacts)) != (1419, 170):
            raise ValueError('Changed YS-019 shell')
        render, physical = [], []
        h, body = unpack(signed_scene(self.root/'public/campus', self.atlas['geometry']))
        steps, footings = approaches(self,h['pages'],body)
        # The top surfaces already belong to the original owner.
        if len(np.intersect1d(faces,steps))!=34 or len(np.intersect1d(contacts,footings)):
            raise ValueError('Unexpected entrance overlap')
        faces = np.union1d(faces,steps)
        contacts = np.union1d(contacts,footings)
        first = offset = 0
        for page in h['pages']:
            size = page[10]
            lo, hi = faces.searchsorted([first, first+page[3]])
            if hi > lo:
                chunks, _ = unpack(gzip.decompress(body[offset:offset+size]))
                start = 0
                for k, (n, *_) in enumerate(chunks):
                    a, b = faces.searchsorted([first+start, first+start+n])
                    if b > a:
                        render.append(dict(page=page[11], chunk=k, fragment=start, faces=n,
                                           drop=spans(faces[a:b]-first-start), lower=[]))
                    start += n
            offset += size
            first += page[3]
        first = 0
        for i, j, kind, count, *_ in self.header['pages']:
            a, b = contacts.searchsorted([first, first+count])
            if b > a:
                physical.append(dict(id=f'surface.{kind}.{i}.{j}', faces=count,
                                     drop=spans(contacts[a:b]-first)))
            first += count
        # Extra roof and entry supports are addressed by component; the
        # runtime resolves the entry contacts when their whole owner goes.
        owners = dict(self.arch['elevation']['owners'])
        for i, j, kind, count, *_ in self.arch['pages']:
            index = owners.get(kind)
            if index in old.owned[HOST] and old.parts[index][1] != 'roof':
                physical.append(dict(id=f'surface.{kind}.{i}.{j}', faces=count, drop=[[0,count]]))
        trees = []
        for i, (x,z) in sorted(TRANSPLANTS.items()):
            dest = [x, sample(x,z,self.grid), z]
            trees.append([i, *np.rint(100*np.r_[self.trees[i,:3],dest]).astype(int).tolist()])
        return dict(site=SITE, asset=ASSET, sha256=digest, retire=[HOST+'.roof'],
                    grid=[], render=render, physical=physical, trees=trees)
