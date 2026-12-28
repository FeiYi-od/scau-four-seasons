# SPDX-License-Identifier: MIT
"""Read a measured Blender triangle catalogue, never execute a scene's scripts."""
import json
import hashlib
from pathlib import Path
from collections import defaultdict

import numpy as np


def read(path):
    return json.loads(path.read_bytes())


def digest(file):
    with file.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def write(path, obj):
    path.write_text(json.dumps(obj, separators=(',', ':'), ensure_ascii=False, allow_nan=False)+'\n')


class Source:
    def __init__(self, root: Path, name: str):
        meta = read(root / (name + '.json'))
        self.name = name
        self.meshes = meta['meshes']
        self.items = meta['items']
        self.materials = meta['materials']
        self.raw = np.memmap(root / (name + '.bin'), mode='r', dtype='u1')

    def mesh(self, i):
        group, name, index, frame, kind = self.items[i]
        _, at, n, m = self.meshes[index]
        xyz = np.frombuffer(self.raw, '<f4', n*3, at).reshape(-1, 3)
        tri = np.frombuffer(self.raw, '<i4', m*3, at+n*12).reshape(-1, 3)
        ink = np.frombuffer(self.raw, '<u2', m, at+(n+m)*12)
        matrix = np.asarray(frame, dtype='f8')
        if (n <= 0 or m <= 0 or matrix.shape != (3, 4) or tri.min() < 0
                or tri.max() >= n or ink.max() >= len(self.materials)):
            raise ValueError(f'Invalid Blender object {group}/{name}')
        vertices = (xyz @ matrix[:, :3].T + matrix[:, 3]).astype('f4')
        if not np.isfinite(vertices).all():
            raise ValueError(f'Invalid vertex in {group}/{name}')
        return vertices, tri, ink

    def paint(self, index):
        i, title, color = self.materials[index]
        if i != index or len(color) != 6:
            raise ValueError(f'Invalid palette {index}')
        return title, bytes.fromhex(color)


def selections(root):
    selected = defaultdict(lambda: [0, 0])
    for group, name, level, count, *_ in read(root / 'selected.json'):
        selected[group, name][level] += count
    return selected


def areas(faces):
    return np.linalg.norm(np.cross(faces[:, 1]-faces[:, 0], faces[:, 2]-faces[:, 0]), axis=1)*.5


def to_game(p, shift):
    return p[..., [0, 2, 1]] * [1, 1, -1] + [0, shift, 0]
