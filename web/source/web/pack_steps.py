# SPDX-License-Identifier: MIT
"""Export the R74.4 Blender stair, landing and footing meshes to steps.bin.

Usage: python3 pack_steps.py /path/to/Wushan/terrain74/model
Needs NumPy and SciPy. The caller compresses this stream with the Web assets.
"""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import struct
import numpy as np
from scipy.spatial import cKDTree

# Face/material codes. The first code also contributes walkable triangles.
TREAD, STRIP, BANK, METAL, WALK, RIM, BASE, IRON = range(8)
PROFILES = {
    'stairs': {0:TREAD, 2:BASE}, 'stairtip': {1:STRIP},
    'returnT': {0:TREAD, 1:STRIP}, 'returnS': {0:TREAD, 2:BANK},
    'returnW': {2:BANK}, 'returnR': {3:METAL},
    'steps': {5:WALK}, 'nosing': {1:STRIP}, 'apron': {0:TREAD},
    'courtS': {0:TREAD}, 'courtW': {2:BANK}, 'courtR': {1:STRIP}, 'courtM': {3:METAL},
    'sportsS': {0:TREAD}, 'sportsR': {1:STRIP}, 'sportsF': {2:BANK},
    'lower': {2:BANK}, 'caps': {0:RIM}, 'walled': {2:BANK}, 'fence': {3:METAL},
    'kerb': {0:RIM, 1:BANK, 3:METAL, 4:IRON},
}
PRISM = np.array([[0,3,2],[0,2,1],[4,5,6],[4,6,7],[0,1,5],[0,5,4],
                  [1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]])


def boxes(root):
    cells = np.load(root/'relief744.npz')['cells']
    grid = cKDTree(np.c_[2*(cells%1779)-1778, 1268-2*(cells//1779)])
    flights = sum(int(row[-1]) for row in json.loads((root/'steps.json').read_text(encoding='utf8')))
    faces = json.loads((root/'接台设计.json').read_text(encoding='utf8'))['items']
    assert len(faces) == 14 and flights == 334
    for key, codes in PROFILES.items():
        with np.load(root/(key+'.npz')) as f:
            p = f['p'].astype('d').reshape(-1, 8, 3)
            mat = f['m'].reshape(-1, 12)
            assert np.array_equal(f['t'].reshape(-1,12,3), PRISM+np.arange(len(p))[:,None,None]*8)
            assert np.all(mat == mat[:, :1]) and np.array_equal(p[:, :4, :2], p[:, 4:, :2])
            mat = mat[:, 0]
        if key in ('walled', 'caps', 'lower', 'kerb', 'fence'):
            # Follow the extent of the R74.4 fit pass. Include cut and retained
            # segments beside stairs without pulling in all city kerbs.
            keep = grid.query(p[:,:4,:2].mean(1))[0] < 3.8
            p, mat = p[keep], mat[keep]
        if key == 'apron':
            assert len(p) == sum(a['count'] for a in faces) == 16
        if key == 'steps':
            assert len(p) == flights
        if key.startswith('sports') and key != 'sportsR':
            # Broad west stair with its landing, excluding the arena columns.
            p, mat = p[-20:], mat[-20:]
        if key in ('courtS','courtW','courtM'):
            # Stairs and handrails at Teaching 5 and the gym halls, plus the
            # supported edge of the east court. Other terraces live upstream.
            x,y = p.mean(1)[:,:2].T
            keep = (((x>213)&(x<223)&(y>-591)&(y<-499)) |
                    ((x>738)&(x<777)&(y>251)&(y<260)) |
                    ((x>822)&(x<824)&(y>-624)&(y<-550)))
            p, mat = p[keep], mat[keep]
        types = np.array([codes[int(k)] for k in mat], 'i')
        if key == 'courtS':
            # Raised kerb surrounding plazas is never offered as tread height.
            types[np.linalg.norm(p[:,3,:2]-p[:,0,:2],axis=1) < .15] = RIM
        print(key, len(p), 'prisms, walkable', np.count_nonzero((types==TREAD)|(types==WALK)))
        yield p, types


def entrance(root):
    # Native porch widths and axes from R74.4's four bearing blocks.
    # design.py places the granite surfaces above those blocks. The older
    # website used a different, much wider three-box proxy at these spots.
    f = np.load(root/'stairs.npz')
    bed = f['p'].astype('d').reshape(-1,8,3)[f['m'][::12]==2].reshape(-1,4,8,3)
    with (root/'doorfinal.csv').open(encoding='utf-8-sig') as stream:
        rows = [r for r in list(csv.reader(stream))[1:] if '相邻楼体' not in r[-1]]
    pad = json.loads((root/'pad.json').read_text(encoding='utf8'))
    center = np.asarray([r[2:4] for r in rows],float)
    levels = np.asarray([pad[r[0]][3:5] for r in rows],float)
    direction = bed[:,3,:,:2].mean(1)-bed[:,0,:,:2].mean(1)
    direction /= np.linalg.norm(direction,axis=1)[:,None]
    width = np.linalg.norm(bed[:,3,1,:2]-bed[:,3,0,:2],axis=1)+.074
    assert np.max(abs(center-bed[:,3,:,:2].mean(1)-direction*.004)) < .0004
    assert np.max(abs(bed[:,3,4,2]+.116+.0705-levels[:,1])) < 1e-5
    cards = np.c_[center,direction,levels].astype('<f4')
    planes = []
    for distance,depth,top,thick,trim in [(1.47,1.56,.44,.32,.07),
                                         (.62,.32,.2715,.171,0.), (.31,.32,.1005,.171,0.),
                                         (0.,.32,-.0705,.171,0.)]:
        u = direction*(depth*.5)
        v = np.c_[direction[:,1],-direction[:,0]]*((width-trim)*.5)[:,None]
        q = center-distance*direction
        xy = np.stack([q-v-u,q+v-u,q+v+u,q-v+u],1)
        xyz = np.concatenate([xy,np.broadcast_to(levels[:,1,None,None]+top,xy.shape[:2]+(1,))],2)
        planes.append(np.concatenate([xyz-[0,0,thick],xyz],1))
    p = np.concatenate(planes)
    print('Existing porches',len(cards))
    return cards,p


def clear_opposite_door(cards, portals, beds, tags):
    # One pair of opposing doors shares a sliver of courtyard. Keep the full
    # R74.4 stair run. Trim only the intersecting cheek of the old porch.
    # These local web cuts are distinct from the reference Blender mesh.
    matches = np.flatnonzero(np.linalg.norm(cards[:,:2]-[-172.43268,-92.42558],axis=1)<.005)
    assert len(matches)==1
    i = int(matches[0])
    entry = portals.reshape(4,-1,8,3)
    center, normal = cards[i,:2].astype(float), cards[i,2:4].astype(float)
    tangent = np.array([normal[1],-normal[0]])
    cheek = np.flatnonzero(tags==BASE).reshape(-1,4)[i]
    # The adjacent flight ends 768 mm behind the threshold centreline.
    # Keep the landing and its foundation clear all the way to the toe.
    xy = entry[0,i,:,:2]
    xy -= np.maximum(0.,(xy-center)@normal+.781)[:,None]*normal
    # The closest tread corner reaches 103 mm past the centreline.
    for block in (*entry[:,i],*(beds[j] for j in cheek)):
        xy = block[:,:2]
        xy -= np.maximum(0.,(xy-center)@tangent+.110)[:,None]*tangent


def rails(root):
    # Store two endpoints and a radius, rebuild the source's twelve-sided tube.
    f = np.load(root/'stairmetal.npz')
    p = f['p'].astype('d').reshape(-1,2,12,3)
    m = f['m'].reshape(-1,44)
    assert np.all(m==m[:,:1])
    ends = p.mean(2)
    r = np.linalg.norm(p-ends[:,:,None,:],axis=-1)
    mm = np.rint(r.mean((1,2))*1000).astype('i')
    assert np.max(abs(mm[:,None,None]*.001-r)) < .00011
    print('stairmetal',len(p),'tubes')
    return ends, mm, m[:,0]


def pack(root, output):
    blocks, materials = zip(*boxes(root))
    prisms, tags = np.concatenate(blocks), np.concatenate(materials)
    assert np.count_nonzero(materials[0] == TREAD) + np.count_nonzero(materials[2] == TREAD) == 2689
    cards, lintels = entrance(root)
    clear_opposite_door(cards,lintels,prisms,tags)
    prisms = np.concatenate([prisms,lintels])
    tags = np.r_[tags,np.full(len(lintels),TREAD)]
    ends, radius, iron = rails(root)
    depths = np.choose(tags,[450,135,260,135,450,260,450,135])
    depths = np.r_[depths, np.full(len(ends),135)]
    centers = np.vstack([prisms.mean(1),ends.mean(1)])
    tiles = np.floor(centers[:,:2]/48).astype('i')
    groups, ids = np.unique(np.c_[tiles,depths],axis=0,return_inverse=True)
    data = bytearray(struct.pack('<4sI', b'S744',len(groups)))
    for i,(_,_,dist) in enumerate(groups):
        a = np.flatnonzero(ids[:len(prisms)]==i)
        b = np.flatnonzero(ids[len(prisms):]==i)
        p, q = prisms[a], ends[b]
        xyz = np.vstack([p.reshape(-1,3), q.reshape(-1,3)])
        origin = np.rint((xyz.min(0)+xyz.max(0))*.5).astype('i')
        bound = int(np.ceil(np.linalg.norm(xyz-origin,axis=1).max()+.065))
        assert abs(xyz-origin).max()<32.765
        data.extend(struct.pack('<hhhHHHH',*origin,bound,dist,len(p),len(q)))
        if len(p):
            s = np.rint(1000*(p-origin)).astype('i')
            records = np.c_[tags[a],s[:,:4,:2].reshape(-1,8),s[:,:,2]]
            data.extend(records.astype('<i2').tobytes())
        if len(q):
            s = np.rint(1000*(q-origin)).astype('i')
            data.extend(np.c_[iron[b],radius[b],s.reshape(-1,6)].astype('<i2').tobytes())
    data.extend(struct.pack('<I',len(cards)))
    data.extend(cards.tobytes())
    output.write_bytes(data)
    print('S744',len(groups),'groups', len(data),'bytes SHA-256',hashlib.sha256(data).hexdigest())


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model',type=Path)
    pack(parser.parse_args().model,Path('steps.bin'))
