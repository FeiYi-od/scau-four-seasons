# SPDX-License-Identifier: MIT
"""Build or verify the CC0 campus actor. Python 3.9+, standard library only."""
import argparse
import gzip
from hashlib import sha256
import json
from pathlib import Path
import struct


SOURCE = '16d70d284caac5c4f64e0f9023e13d72687ecdf1d4a3fb5bf167cf1c744d45ae'
PACKED = '9192bb77a1bfc3b369709e4c9930bab1934cbd3185d32b739f634c916e98bf87'
TARGET = Path(__file__).resolve().parents[2] / 'public/models/player.bin.gz'


def verify(data: bytes, digest: str, name: str) -> None:
    actual = sha256(data).hexdigest()
    if actual != digest:
        raise ValueError(f'{name} 校验失败，请核对 docs/avatar.md 中的资源版本。SHA-256 = {actual}')


def pack(glb: bytes) -> bytes:
    # A different pose needs new landmarks in human.ts. Fail before reading
    # offsets from an incompatible model, even when the filename matches.
    verify(glb, SOURCE, 'young-man-in-white-t-shirt.glb')
    json_size, = struct.unpack_from('<I', glb, 12)
    doc = json.loads(glb[20:20 + json_size])
    blob = memoryview(glb)[28 + json_size:]
    primitive = doc['meshes'][0]['primitives'][0]

    def view(index):
        descriptor = doc['bufferViews'][index]
        start = descriptor.get('byteOffset', 0)
        return blob[start:start + descriptor['byteLength']]

    def attribute(name):
        return doc['accessors'][primitive['attributes'][name]]

    indices = doc['accessors'][primitive['indices']]
    data = bytearray(struct.pack('<II', attribute('POSITION')['count'], indices['count']))
    for key, maximum, fmt in (
        ('POSITION', 32767, '<h'), ('NORMAL', 127, '<b'), ('TEXCOORD_0', 65535, '<H')
    ):
        for scalar, in struct.iter_unpack('<f', view(attribute(key)['bufferView'])):
            data.extend(struct.pack(fmt, round(scalar * maximum)))
    for vertex, in struct.iter_unpack('<I', view(indices['bufferView'])):
        data.extend(struct.pack('<H', vertex))
    material = doc['materials'][primitive['material']]['pbrMetallicRoughness']
    image = doc['textures'][material['baseColorTexture']['index']]['source']
    data.extend(view(doc['images'][image]['bufferView']))
    verify(data, PACKED, '角色数据')
    return bytes(data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', nargs='?', type=Path, help='本地 CC0 青年的原始 GLB')
    parser.add_argument('-o', '--output', type=Path, default=TARGET, help='默认 public/models/player.bin.gz')
    parser.add_argument('--check', action='store_true', help='只读校验模型，可同时传入 GLB 做逐字节比对')
    args = parser.parse_args()
    if not args.source and not args.check:
        parser.error('请传入 GLB，或使用 --check 校验项目内的模型')
    raw = pack(args.source.read_bytes()) if args.source else None
    if not args.check:
        output = bytearray(gzip.compress(raw, compresslevel=9, mtime=0))
        output[9] = 3  # Keep the gzip OS field consistent across Python versions.
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_bytes(output)
    shipped = args.output.read_bytes()
    decoded = gzip.decompress(shipped)
    verify(decoded, PACKED, str(args.output))
    if raw is not None and raw != decoded:
        raise ValueError('解压后数据与源模型不一致')
    print(f'{args.output} · {len(shipped)} B → {len(decoded)} B · SHA-256 {PACKED}')


if __name__ == '__main__':
    main()
