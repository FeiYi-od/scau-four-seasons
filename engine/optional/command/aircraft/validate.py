# SPDX-License-Identifier: GPL-3.0-only
"""Validate the exported aircraft GLBs. Uses only the Python standard library."""
import json
import math
from pathlib import Path
import struct

HERE = Path(__file__).resolve().parent
FIGHTER = {'F_Canopy', 'F_Gear_N', 'F_Gear_L', 'F_Gear_R', 'F_Fan', 'F_WingCover_L',
           'F_EngineCover', 'F_Rudder', 'F16_Stick', 'F16_Throttle'}
HELI = {'MainRotor', 'TailRotor', 'EngineDoor_R', 'EngineDoor_L', 'CargoDoor_L', 'CargoDoor_R',
        'UH_Stick_L', 'UH_Stick_R', 'UH_Collective_L', 'UH_Collective_R'}


def verify(path):
    raw = path.read_bytes()
    magic, version, length, n, chunk = struct.unpack_from('<4sIII4s', raw)
    assert (magic, version, length, chunk) == (b'glTF', 2, len(raw), b'JSON')
    doc = json.loads(raw[20:20+n])
    start = 28+n
    assert struct.unpack_from('<I4s', raw, 20+n) == (len(raw)-start, b'BIN\0')
    assert all('uri' not in obj for obj in doc['images']+doc['buffers'])
    assert all(v.get('byteOffset', 0)+v['byteLength'] <= len(raw)-start for v in doc['bufferViews'])
    nodes = [o['name'] for o in doc['nodes']]
    assert len(set(nodes)) == len(nodes)
    assert nodes[doc['scenes'][doc.get('scene', 0)]['nodes'][0]] == path.stem
    assert ('Z20_Map' in nodes) == (path.stem == 'Z-20')
    assert ('F16_PortFairing' in nodes) == (path.stem == 'F-16C')

    def vec(index):
        a = doc['accessors'][index]
        view = doc['bufferViews'][a['bufferView']]
        offset = start+view.get('byteOffset', 0)+a.get('byteOffset', 0)
        assert a['componentType'] == 5126
        fmt = '<'+{'SCALAR': 'f', 'VEC3': 'fff', 'VEC4': 'ffff'}[a['type']]
        stride = view.get('byteStride', struct.calcsize(fmt))
        return [struct.unpack_from(fmt, raw, offset+i*stride) for i in range(a['count'])]

    clip, = doc['animations']
    animated = set()
    for channel in clip['channels']:
        animated.add(nodes[channel['target']['node']])
        sample = clip['samplers'][channel['sampler']]
        times, values = vec(sample['input']), vec(sample['output'])
        assert times and len(times) == len(values)
        assert all(t < u for t, u in zip(times, times[1:]))
        assert all(math.isfinite(x) for row in times+values for x in row)
        if channel['target']['path'] == 'rotation':
            assert all(abs(math.hypot(*q)-1) < .001 for q in values)
    assert (FIGHTER if path.stem == 'F-16C' else HELI) <= animated
    triangles = sum(doc['accessors'][p['indices']]['count']//3
                    for m in doc['meshes'] for p in m['primitives'])
    print('Verified', path.name, len(nodes), 'nodes,', triangles, 'triangles,',
          len(clip['channels']), 'channels,', len(doc['images']), 'embedded images', flush=True)


if __name__ == '__main__':
    for model in ('Z-20', 'UH-1H', 'F-16C'):
        verify(HERE / 'build' / (model+'.glb'))
