# SPDX-License-Identifier: MIT
"""Export the R74.4 upright street lights, retaining separate pole and head bearings.

    python3 pack_lamps.py Wushan/terrain74/model
"""
from pathlib import Path
import argparse
import hashlib
import json
import struct
import numpy as np


def pack(folder):
    model = folder / 'lamp.npz'
    with np.load(model, allow_pickle=False) as data:
        points = data['p'].astype(np.float64).reshape(-1, 24, 3)
    if len(points) != 1475 or not np.isfinite(points).all():
        raise ValueError('Expected the R74.4 lamp mesh')
    checked = folder.parent / 'checked' / 'lamp.npz'
    if checked.exists():
        with np.load(checked, allow_pickle=False) as data:
            np.testing.assert_allclose(points.reshape(-1, 3), data['p'], rtol=0, atol=.0002)
    center = points[:, :4].mean(axis=1).astype('<f4')

    def bearing(start):
        p = points[:, start:start+4, :2]
        d = p[:, 2:].mean(axis=1) - p[:, :2].mean(axis=1)
        return (np.rint(np.arctan2(d[:, 1], d[:, 0]) * (32768 / np.pi)) % 65536).astype('<u2')

    axis, arm = bearing(0), bearing(8)
    # Each lamp comprises three boxes. Refuse future nonconforming models
    # instead of silently flattening them to the old dimensions.
    err = 0.
    for start, width, length, distance, base, top in (
        (0, .127, .127, 0., 0., 5.98), (8, .215, 1.06, .45, 5.9255, 6.0545),
        (16, .293, .58, .76, 5.865, 5.941),
    ):
        angle = (arm if start else axis).astype('d') * (np.pi / 32768)
        u = np.c_[np.cos(angle), np.sin(angle)]
        v = np.c_[np.sin(angle), -np.cos(angle)]
        reconstructed = np.stack([
            np.c_[center[:, :2] + u * (i * length / 2 - distance) + v * (j * width / 2),
                  center[:, 2].astype('d') + z]
            for z in (base, top) for i, j in ((-1, -1), (-1, 1), (1, 1), (1, -1))
        ], axis=1)
        err = max(err, np.linalg.norm(points[:, start:start+8] - reconstructed, axis=2).max())
    if err > .00025:
        raise ValueError(f'Lamp geometry has changed, worst vertex error {err:.6f} m')
    payload = struct.pack('<4sI', b'WL44', len(center)) + center.tobytes() + axis.tobytes() + arm.tobytes()
    Path('lamps.bin').write_bytes(payload)
    print(json.dumps(dict(lamps=len(points), bytes=len(payload), max_vertex_mm=1000 * err,
                          blender_sha256=hashlib.sha256(model.read_bytes()).hexdigest(),
                          binary_sha256=hashlib.sha256(payload).hexdigest()), indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model', type=Path)
    pack(parser.parse_args().model)
