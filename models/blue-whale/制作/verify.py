# SPDX-License-Identifier: MIT
"""Check the ride model and optional stills locally. Never open a QR destination."""
import argparse
import io
import json
from pathlib import Path
import struct

from PIL import Image
import zxingcpp

D = Path(__file__).resolve().parent
OUT = D.parent
VIEWS = ('整车', '侧面', '车把', '车牌', '扫码区', '前篮', '后轮', '实拍角度', '后侧')
NODES = {'Frame', 'FrontWheel', 'RearWheel', 'Steering', 'Helmet', 'Chinstrap',
         'Bell', 'LeverL', 'LeverR', 'RunStand', 'Crank', 'QR', 'Console', 'Plate',
         'DashFace', 'PalmL', 'PalmR', 'SoleL', 'SoleR', 'Sit', 'Beam'}


def verify_model():
    data = (OUT / 'blue-whale.glb').read_bytes()
    magic, version, length, size, kind = struct.unpack_from('<4sIII4s', data)
    assert (magic, version, length, kind) == (b'glTF', 2, len(data), b'JSON')
    gltf = json.loads(data[20:20 + size])
    binary_size, kind = struct.unpack_from('<I4s', data, 20 + size)
    start = size + 28
    assert kind == b'BIN\0' and start + binary_size == len(data)
    names = {node.get('name') for node in gltf['nodes']}
    assert NODES <= names, f'Missing interaction nodes: {NODES - names}'
    triangles = sum(gltf['accessors'][p['indices']]['count'] // 3
                    for mesh in gltf['meshes'] for p in mesh['primitives'])
    print(triangles, 'triangles,', len(gltf['nodes']), 'nodes,', len(gltf['images']), 'embedded images')

    with Image.open(D / 'QR.png') as image:
        reference = zxingcpp.read_barcode(image)
    assert reference is not None, 'Could not read the reference texture'
    needed = {'QR', 'Console', 'Plate'}
    for image in gltf['images']:
        assert 'bufferView' in image, 'External image in GLB'
        if image['name'] in needed:
            view = gltf['bufferViews'][image['bufferView']]
            offset = start + view.get('byteOffset', 0)
            with Image.open(io.BytesIO(data[offset:offset + view['byteLength']])) as texture:
                code = zxingcpp.read_barcode(texture)
            assert code is not None and code.bytes == reference.bytes, image['name']
            needed.remove(image['name'])
    assert not needed, f'Missing code textures: {needed}'
    print('Verified embedded codes on Console, Plate and QR')
    return reference.bytes


def verify_png(name, expected):
    path = OUT / f'蓝鲸号-{name}.png'
    with Image.open(path) as image:
        assert image.format == 'PNG' and image.size == expected, f'{path.name}: {image.size}'
        image.verify()  # Check the PNG chunks and CRCs without allocating a full 16K raster.
    return path


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--ultra', action='store_true', help='check the 15360 × 8640 hero image')
    parser.add_argument('--hq', action='store_true', help='check the nine 3840 × 2560 views')
    args = parser.parse_args()
    reference = verify_model()
    if args.hq:
        for view in VIEWS:
            path = verify_png(view, (3840, 2560))
            if view in ('车牌', '扫码区', '后轮'):
                with Image.open(path) as image:
                    assert any(c.bytes == reference for c in zxingcpp.read_barcodes(image)), path.name
        print('Verified nine 3840 × 2560 stills and three close-up codes')
    if args.ultra:
        Image.MAX_IMAGE_PIXELS = 15360 * 8640
        verify_png('16K', (15360, 8640))
        print('Verified 蓝鲸号-16K.png at 15360 × 8640')
