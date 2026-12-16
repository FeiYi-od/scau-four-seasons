# SPDX-License-Identifier: MIT
"""Bake the R74.4 carriageway profile and a feathered support mask.
Optional. Requires NumPy, SciPy and the terrain74 directory after Blender rebuild.
The published bundle already contains pavement.gz.
"""
import argparse
import gzip
import struct
from pathlib import Path

import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter


def ease(x):
    t = np.clip(x, 0., 1.)
    return t*t*(3.-2.*t)


def bake(root, target):
    with np.load(root/'model/final.npz') as data:
        z, drive, foot, road = (data[k].astype(float) for k in ('z', 'drive', 'foot', 'road'))
    with np.load(root/'design.npz') as data:
        lattice = data['lattice']
    if lattice.shape != (276, 428) or z.shape != (1140, 1780):
        raise ValueError('Unexpected R74.4 grid')
    # Evaluate the original 8 m tensor spline from its coefficients, not a
    # prefiltered second fit. Use the local design overrides where they differ.
    y, x = np.ogrid[1269:-1011:-2, -1779:1781:2]
    plan = map_coordinates(lattice, np.broadcast_arrays((y+950)/8, (x+1700)/8),
                           order=3, prefilter=False, mode='nearest')
    plan += (road-plan)*ease((abs(road-plan)-.008)/.035)
    # The mobile campus stores road and soil in one mesh. Match its surface
    # datum at the edge; reproducing the solid Blender slab thickness here
    # would bury paint and intersect the adjacent paths.
    smooth = gaussian_filter(z, .62, mode='nearest')
    align = ease((7.5-drive)/4.5)
    h = smooth+(plan-smooth)*align
    # Suppress isolated curvature left by cuts in the old bed. A linear
    # longitudinal grade and linear crossfall survive a symmetric filter.
    h = h + .29*(gaussian_filter(h, .85)-h)
    h -= .060
    h += .018*ease((2.8-drive)/2.5)
    mask = np.maximum(ease((9-drive)/5), ease((6-foot)/4))
    def box(x0,x1,y0,y1,r):
        dx = np.maximum(x0-x,x-x1)
        dy = np.maximum(y0-y,y-y1)
        return ease(1.-np.maximum(dx,dy)/r)
    # Wide paved forecourts are not asphalt. Follow their own local grade.
    for rect in [(-512,-470,-300,-233,6),(-149,-120,-570,-511,6)]:
        a=box(*rect)
        mask=np.maximum(mask,a)
        h += a*(smooth+.036-h)
    # Bridge/tunnel footprints overlap at different elevations. Retain the
    # special cross sections, the surveyed speed table and detailed entrances.
    for rect in [(306,560,-492,-473,10),(430,526,155,264,9),
                 (-1194,-1182,175,190,6),(797,817,-627,-544,6)]:
        mask *= 1.-box(*rect)
    mask *= ease((np.minimum.reduce(np.broadcast_arrays(x+1568,1568-x,y+800,1120-y))-2)/10)
    conf = np.rint(255*mask).astype('u1')
    # Delta encode just active knots, reset across runs. First plane is the
    # coverage mask, followed by low and high bytes of signed millimetre deltas.
    v = np.rint(h*1000)
    if not np.isfinite(v).all() or abs(v[conf>0]).max()>32767:
        raise ValueError('Invalid height')
    v[conf==0]=0
    v[:,1:] -= v[:,:-1].copy()
    residual = v[conf>0].astype('<i2').view('u1').reshape(-1,2)
    data = struct.pack('<4sHHI',b'PC50',1780,1140,len(residual))+conf.tobytes()+residual.T.tobytes()
    target.write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
    print(len(residual),'active knots;',target.stat().st_size,'bytes')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('terrain74',type=Path)
    parser.add_argument('--out',type=Path,default=Path('pavement.gz'))
    args=parser.parse_args()
    bake(args.terrain74,args.out)
