# SPDX-License-Identifier: MIT
"""Compile survey tree placements and verify an existing support archive.

The apron replacement grades the surrounding terrain. A tree in the grade
can have a valid new support more than three metres below its old one.
Use the actual encoded XZ and prove its support before accepting that move.
"""
from common import *
import argparse

SCALE = [10, 100, 10, 100, 100, 1]


def plant(grid, wet, omit):
    trees = floats('trees', 6)
    pts = orient(trees[:, :3])
    x, y, z = pts.T
    keep = ~replaced(x, z) & (x > X) & (x < X+W) & (z > Z) & (z < Z+H)
    roots = np.column_stack([pts[keep], trees[keep, 3:]])
    x, y, z = roots[:, :3].T
    vy = sample(x, z)
    close = abs(vy-y) < 3
    y[close] = vy[close]
    old = roots.copy()
    # A tall mismatch can also be a deck or a planter. Restrict to an
    # independently verifiable change of datum in the apron blend.
    candidates = np.flatnonzero(~close & (edge(x, z) > 0))
    for k in candidates:
        legacy = sample(x[k], z[k], field('height', False))
        if abs(y[k]-legacy) > .45:
            continue
        u, v = np.rint(roots[k, [0, 2]].astype('f8')*10)/10
        i, j = int((u-X)//STEP), int((v-Z)//STEP)
        if not (0 <= i < omit.shape[1] and 0 <= j < omit.shape[0]):
            continue
        if omit[j, i] or wet[j:j+2, i:i+2].any():
            continue
        support = sample(u, v, grid)
        if abs(support-sample(u, v)) > .02:
            continue
        # Round centimetre-encoded supports once. A half-centimetre
        # sample should agree for both float source and packed grid.
        y[k] = round(round(float(support), 5)*100)*.01
    # Heights on a corrected bank follow the same three support samples
    # used for feet and tyres. Keep dry tree placements out of the channel.
    u,v=np.round(x.astype('f8')*10)/10,np.round(z.astype('f8')*10)/10
    measured=sample(u,v,grid)
    from scipy.ndimage import maximum_filter
    near=maximum_filter(wet,size=13)
    update=sample(u,v,near.astype('f4'))>.01
    update&=abs(sample(u,v,field('under'))-measured)>.008
    update&=np.abs(measured-y)<4
    y[update]=np.rint(measured[update]*100)*.01
    return roots, old


def forest(grid, wet, omit):
    return plant(grid, wet, omit)[0]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def update(write):
    atlas_file = SOURCE/'atlas.json'
    atlas = json.loads(atlas_file.read_text())
    contact = DEST/'surface.bin.gz'
    blob = contact.read_bytes()
    entry = atlas['contact']
    require(len(blob)==entry['bytes'] and hashlib.sha256(blob).hexdigest()==entry['sha256'],
            'Stale contact archive')
    raw = gzip.decompress(blob)
    head = 4+struct.unpack('<I', raw[:4])[0]
    h = json.loads(raw[4:head])
    require((h['schema'], h['x'], h['z'], h['width'], h['height'], h['step'])==(1, X, Z, W, H, STEP),
            'Unknown contact layout')
    count, rows, cols = h['trees'], H//STEP+1, W//STEP+1
    n = rows*cols
    grid = np.frombuffer(raw, 'u1', 2*n, head).reshape(2, n).T.copy().view('<i2')
    grid = grid.reshape(rows, cols).cumsum(axis=1)*.01
    start = head+2*n
    def bits(a, b):
        nonlocal start
        size = (a*b+7)//8
        data = np.frombuffer(raw, 'u1', size, start)
        start += size
        return np.unpackbits(data, bitorder='little', count=a*b).reshape(a, b)
    wet, omit = bits(rows, cols), bits(rows-1, cols-1)
    end = start+count*12
    require(end+sum(row[3]*18 for row in h['pages'])==len(raw), 'Unexpected tree or page layout')
    current = raw[start:end]
    def encode(roots):
        return np.rint(roots*SCALE).astype('<i2').view('u1').reshape(-1,12).T.tobytes()
    roots, old = plant(grid, wet, omit)
    previous, revised = encode(old), encode(roots)
    require(current in (previous, revised), 'Survey tree snapshot differs from contact archive')
    require(previous[:count*2]==revised[:count*2] and previous[count*4:]==revised[count*4:],
            'Unexpected non-height change')
    for k in np.flatnonzero(old[:,1]!=roots[:,1]):
        print('Tree', k, 'XYZ', old[k,:3], 'new Y', round(float(roots[k,1]), 3))
    print('Updated' if current==revised else 'Needs update', 'pages', len(h['pages']),
          'immutable pages SHA256', hashlib.sha256(raw[end:]).hexdigest())
    if write and current!=revised:
        atlas['contact'] = store(contact, zipped(raw[:start]+revised+raw[end:]))
        atlas_file.write_text(json.dumps(atlas, ensure_ascii=False, indent=2, sort_keys=True)+'\n')
        print(atlas['contact'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--write', action='store_true')
    update(parser.parse_args().write)
