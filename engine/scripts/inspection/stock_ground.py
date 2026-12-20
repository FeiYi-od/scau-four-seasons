# SPDX-License-Identifier: MIT
"""Extract signed geometry around the original stalls for placement checks.

The WSP can contain a platform or a ceiling missing from a terrain-only
support query. Keep both orientations. Ignore old vehicle faces by proven
IDs only, so a neighbouring structure cannot disappear from the check.
"""
import argparse
from collections import defaultdict
from pathlib import Path
import numpy as np
from .shells import read, signed_scene, unpack, scene_frames


def collect(stock, out, occupied=None):
    atlas = read(Path('content/campus/atlas.json'))
    if stock['geometry'] != atlas['geometry']['sha256']:
        raise ValueError('Stock geometry revision changed')
    scene = signed_scene(Path('public/campus'),atlas['geometry'])
    pages = {tuple(row[:3]):row[-1] for row in unpack(scene)[0]['pages']}
    starts = np.array([unit['p'] for unit in stock['units']])
    exclude = defaultdict(list)
    if occupied and stock['geometry'] != occupied['geometry']:
        raise ValueError('Wrong prior fleet geometry')
    for unit in stock['units'] + (occupied['units'] if occupied else []):
        for page,chunk,first,n in unit['spans']:
            exclude[page,chunk].append((first,n))
    count = 0
    with out.open('xb') as f:
        f.write(bytes.fromhex(stock['geometry']))
        f.write(b'MAT1')
        for key,q,origin,step,_,kind in scene_frames(scene):
            level,x,z,chunk = map(int,key.split('/'))
            lo = origin + q.min((0,1))*step - [34,8,34]
            hi = origin + q.max((0,1))*step + [34,8,34]
            if not ((starts >= lo) & (starts <= hi)).all(1).any():
                continue
            points = (q*step + origin).astype('<f4')
            a,b,c = points[:,0],points[:,1],points[:,2]
            normal = np.cross(b-a,c-a)
            # Vertical walls are handled by the real collision oracle below.
            # Check horizontal surfaces large enough for a tyre or a kerb.
            keep = np.abs(normal[:,1]) > .01
            for first,n in exclude[pages[level,x,z],chunk]:
                keep[first:first+n] = False
            # A geometry hit alone does not distinguish a lawn from a
            # nearby apron. Preserve the same material byte as the shader.
            packed = np.empty((int(keep.sum()),10),dtype='<f4')
            packed[:,:9] = points[keep].reshape(-1,9)
            packed[:,9] = kind[keep]
            packed.tofile(f)
            count += int(keep.sum())
    return count


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('stock',type=Path)
    cli.add_argument('output',type=Path)
    cli.add_argument('--occupied',type=Path,help='Already fitted stock family, represented by real physics at its new poses')
    args = cli.parse_args()
    print(collect(read(args.stock),args.output,read(args.occupied) if args.occupied else None))
