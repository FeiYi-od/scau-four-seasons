# SPDX-License-Identifier: MIT
"""LS-012 station. Only the two level entrances match the installed campus."""
from hashlib import sha256
import json
import numpy as np

from inspection.gates.geometry import GLB
from mesh import Exterior

MODULE = 'models/house14/house14.py'
SOURCE = '1f936feef7345263db94f23b11bde82cc5ef6cd8186dbbe7328be8e39b5249cc'
CANDIDATE = '7183d1dc0fb4814737a47131b5f0601e6e9ae25c12a02a3efde235fe08b585d7'


def style_for(material, name):
    if 'Number' in name or 'DoorCode' in name or 'Digits' in name:
        return 'mark', 'sign'
    if 'Roof.' in name or '.PorchRoof.' in name:
        return 'slab', 'roof'
    if material.startswith('brick14'):
        return 'brick', 'wall'
    if material.startswith('glass14'):
        return 'glass', 'entry' if 'Door' in name else 'window'
    if 'Approach.East' in name:
        return 'flags', 'floor'
    if material in ('stair', 'rose14'):
        return 'step', 'column' if 'Terrazzo' in name else 'stair'
    if material in ('alu14', 'bar14', 'chrome14'):
        return 'steel', 'appliance' if '.AC.' in name else 'other'
    if '.AC.' in name:
        return 'wall', 'appliance'
    return 'wall', 'wall' if 'Masonry' in name else 'other'


def house(repo, path):
    doc = json.loads((repo/'models/house14/assembly.json').read_bytes())
    pose = np.asarray(doc['candidate']['world'])
    data = path.read_bytes()
    if sha256((repo/MODULE).read_bytes()).hexdigest() != SOURCE or sha256(data).hexdigest() != CANDIDATE:
        raise ValueError('Review source and rebuild the level candidate in Blender 5.2.2')
    if doc['way'] != 383469182 or not np.allclose(pose[:3, 3], [-629.34271, -91.55984, 5.04708], atol=.0001, rtol=0):
        raise ValueError('Unexpected LS-012 placement')
    origin = pose[[0, 2, 1], 3]*[1, 1, -1] - [0, 6.13, 0]
    axes = (pose[[0, 2, 1], :3]*np.array([1., 1., -1.])[:, None]).T
    model = Exterior('house14', 'history-house14', origin, axes,
                     'FeiYi-od / PR 30 / GPL-3.0-only | Map © OpenStreetMap contributors')
    src = GLB(data)
    for i, (name, matrix, primitives) in enumerate(src.nodes()):
        if not name.startswith('LS-012.'):
            raise ValueError('Scene dressing in building export')
        primitive, = primitives
        xyz, _, index, mat = src.mesh(matrix, primitive)
        color = mat['pbrMetallicRoughness']['baseColorFactor'][:3]
        material = mat['name'].removesuffix('.GLB')
        style, role = style_for(material, name)
        t = xyz[index]
        _, normal, area = model.add(f'p{i}', name, t, style, color, MODULE+'#'+name, material, role)
        up = normal[:, 2] > .65
        if any(s in name for s in ('.Step.', '.Landing.', '.Threshold.', '.Approach.')):
            model.contact('steps', t[up])
        elif role == 'roof' and (material == 'roof14' or '.PorchRoof.' in name):
            model.contact('roof', t[up])
        if any(s in name for s in ('.Masonry.', '.DoorGlass.', '.Terrazzo.', '.Shadow.',
                                   '.Pilaster.', '.Plinth.', '.PorchScreen.', '.Foundation.')):
            vertical = (abs(normal[:, 2]) < .65) & (area > .018)
            model.contact('shell', t[vertical])
    if len(model.parents) != 209:
        raise ValueError('Unexpected LS-012 node count')
    return model
