# SPDX-License-Identifier: GPL-3.0-only
"""Freeze just the outward face of the seven inscriptions in the approved R2.
The campus baker never needs a Mac font or the Blender preview GLB. This
optional importer is for refreshing the outlines after an author revision.
"""
from hashlib import sha256
from pathlib import Path
import gzip
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
SCRIPTS = HERE.parents[1]
sys.path[:0] = [str(SCRIPTS), str(SCRIPTS / 'campus')]
from common import compact
from inspection.gates.geometry import GLB

SIGNED = '5066064535ee64d0e6cefebeaf922ccf59cc561a491fb4af6f3db1fb47ad5e76'


def front(data):
    if sha256(data).hexdigest() != SIGNED:
        raise ValueError('Check LS-027 lettering against the new source before exporting')
    gltf = GLB(data)
    sets = {}
    for name, transform, primitives in gltf.nodes():
        if not name.startswith('art24.sign_'):
            continue
        primitive, = primitives
        points, normals, ix, _ = gltf.mesh(transform, primitive)
        direction = transform[:, 1]
        indices = ix[(normals[ix] @ direction > .99999).all(1)]
        if not len(indices) or np.ptp(points[indices] @ direction) > .0001:
            raise ValueError('Missing front plane of '+name)
        used, order = np.unique(indices.ravel(), return_inverse=True)
        sets[name] = [np.rint(points[used]*100000).astype(int).tolist(), order.reshape(-1, 3).tolist()]
    if len(sets) != 7:
        raise ValueError('Missing inscription')
    return gzip.compress(compact(dict(source=SIGNED, scale=100000, fronts=sets)), compresslevel=9, mtime=0)


if __name__ == '__main__':
    Path(sys.argv[2]).write_bytes(front(Path(sys.argv[1]).read_bytes()))
