# SPDX-License-Identifier: MIT
"""Deterministic short-range indirect contact, run inside Blender in background mode."""
import sys
from pathlib import Path
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def run(root):
    with np.load(root/'visibility.npz') as a:
        positions=a['triangles'].reshape(-1,3)
        samples=a['samples']
    bvh=BVHTree.FromPolygons(positions.tolist(),np.arange(len(positions)).reshape(-1,3).tolist(),all_triangles=True)
    rays=[]
    n=48
    for i in range(n):
        z=2*(i+.5)/n-1
        r,a=(1-z*z)**.5,i*2.3999632297
        rays.append(Vector([r*np.cos(a),r*np.sin(a),z]))
    def shade(p):
        normal=Vector(p[3:]).normalized()
        origin=Vector(p[:3])+normal*.004
        total=blocked=0.
        for v in rays:
            w=normal.dot(v)
            if w<.035:continue
            total+=w
            dist=bvh.ray_cast(origin,v,1.19)[3]
            if dist is not None:blocked+=w*(1.-dist/1.19)**2
        return 1-.83*blocked/max(1.,total)
    np.save(root/'ambient.npy',np.array(list(map(shade,samples)),dtype='f'))
if __name__=='__main__':run(Path(sys.argv[-1]))
