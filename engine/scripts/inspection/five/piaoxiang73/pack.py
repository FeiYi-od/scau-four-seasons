# SPDX-License-Identifier: GPL-3.0-only
"""One draw per finish. Each indexed face stays traceable to one NG_ object."""
from collections import defaultdict
from hashlib import sha256
import gzip
import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from gzip_stamp import pinned

ORIGIN = [1393, -20, 340]
TILES = {
    'tex_weathered_concrete_plaza': 'plaza',
    'tex_red_interlock_brick': 'brick',
    'tex_black_chainlink_alpha': 'wire',
    'tex_green_bamboo_hoarding': 'bamboo',
}


def signed_sheet(folder):
    # Separate clamped labels from repeating PBR surfaces, with gutters for mipmaps.
    labels = {}
    for p in sorted(folder.glob('tex_*.png')):
        if p.stem in TILES:
            continue
        with Image.open(p) as src:
            im = src.convert('RGBA')
        im.thumbnail((512, 512) if p.stem.startswith(('tex_sgn01', 'tex_sgn02', 'tex_sgn03',
                                                     'tex_sgn19')) else (256, 256))
        labels[p.stem] = im
    x = y = height = 0
    sheet, rect = Image.new('RGBA', (2048, 1536)), {}
    for k, im in sorted(labels.items(), key=lambda pair: -pair[1].height):
        w, h = im.size
        if x + w + 12 > sheet.width:
            x = 0
            y += height+12
            height = 0
        assert y+h+12 <= sheet.height
        sheet.paste(Image.fromarray(np.pad(np.asarray(im), ((6, 6), (6, 6), (0, 0)), mode='edge')), (x, y))
        rect[k] = (np.array([x+6.5, y+6.5])/sheet.size, np.array([w-1, h-1])/sheet.size)
        x += w+12
        height = max(height, h)
    return sheet, rect


# Blender can enumerate bevel/cap faces differently on each invocation.
# Record only their rank permutations, never vertices or a previous mesh.
# Ranks sort little-endian XYZ corner bytes, retaining oriented winding.
ORDER = json.loads(Path(__file__).with_name('face-order.json').read_bytes())


def pin_faces(kind, spans, vertices):
    for first, count, source in spans:
        for offset, ranks in ORDER.get(source+'.'+kind, []):
            n = len(ranks)
            assert sorted(ranks) == list(range(n)) and 0 <= offset <= count-n
            a = 3*(first+offset)
            corners = vertices[a:a+3*n].reshape(n, 3, -1)
            keys = np.ascontiguousarray(corners[:, :, :3]).reshape(n, 9).view('V36').ravel()
            corners[:] = corners[np.argsort(keys, kind='stable')[ranks]]


class Model:
    def __init__(self, folder):
        self.draws = defaultdict(list)
        self.binary = bytearray()
        self.doc = dict(asset=dict(version='2.0', generator='Wushan / piaoxiang73',
                                  copyright='Fnw-quqi #73 / GPL-3.0-only / © OpenStreetMap contributors, ODbL 1.0'),
                        scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], materials=[],
                        bufferViews=[], images=[], textures=[])
        sheet, self.rect = signed_sheet(folder)
        self.pictures = {'signs': sheet}
        for k, kind in TILES.items():
            with Image.open(folder/(k+'.png')) as im:
                self.pictures[kind] = im.copy()

    def view(self, data):
        views = self.doc['bufferViews']
        views.append(dict(buffer=0, byteOffset=len(self.binary), byteLength=len(data)))
        self.binary.extend(data)
        self.binary.extend(bytes(-len(self.binary) % 4))
        return len(views)-1

    def field(self, a, kind, **params):
        fields = self.doc['accessors']
        code = {'f': 5126, 'B': 5121, 'H': 5123, 'I': 5125}[a.dtype.char]
        fields.append(dict(bufferView=self.view(a.tobytes()), type=kind,
                           componentType=code, count=len(a), **params))
        return len(fields)-1

    def material(self, kind):
        pbr = dict(metallicFactor=.43 if kind == 'metal' else .01,
                   roughnessFactor={'glass': .19, 'metal': .39, 'paint': .58, 'signs': .59}.get(kind, .84))
        mat = dict(name='NG '+kind, pbrMetallicRoughness=pbr, doubleSided=True)
        if kind == 'glass':
            mat.update(alphaMode='BLEND')
            pbr['baseColorFactor'] = [1, 1, 1, .45]
        if kind in self.pictures:
            stream = io.BytesIO()
            image = self.pictures[kind]
            if kind in ('signs', 'wire'):
                mime = 'image/png'
                mat.update(alphaMode='MASK', alphaCutoff=.31 if kind == 'wire' else .47)
                if kind == 'signs':
                    # Preserve the author alpha at road stencils, do not paint black quads.
                    image = image.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
                image.save(stream, 'PNG', optimize=True)
            else:
                mime = 'image/jpeg'
                image.convert('RGB').save(stream, 'JPEG', quality=85, optimize=True)
            i = len(self.doc['images'])
            self.doc['images'].append(dict(mimeType=mime, bufferView=self.view(stream.getvalue())))
            self.doc['textures'].append(dict(source=i))
            pbr['baseColorTexture'] = dict(index=i)
        self.doc['materials'].append(mat)

    def add(self, source, mat, p, uv):
        name, key, colour, metal = mat
        if name == 'M_NG_D01_Chainlink':
            key = 'tex_black_chainlink_alpha'
        kind = TILES.get(key)
        if key in self.rect:
            lo, size = self.rect[key]
            kind = 'signs'
            uv = lo+uv.clip(0, 1)*size
        if not kind:
            if any(tag in name for tag in ('Booth_Glass', 'LaminatedGlass', 'AcrylicWing')):
                kind = 'glass'
            else:
                kind = 'metal' if metal > .4 else 'paint'
        if kind in self.pictures:
            colour = [1., 1., 1.]
        self.draws[kind].append((source, p, colour, uv))

    def encode(self):
        g = self.doc
        for kind, items in sorted(self.draws.items()):
            spans, vertices, start = [], [], 0
            for source, pts, rgb, uv in items:
                p = np.round(pts-ORIGIN, 5)
                normal = np.cross(p[:, 1]-p[:, 0], p[:, 2]-p[:, 0])
                length = np.linalg.norm(normal, axis=1)
                ok = length > 1e-9
                if not ok.any():
                    continue
                p, uv = p[ok], uv[ok]
                # Use flat shading in this gameplay LOD. Core glTF specifies face
                # normals when NORMAL is absent (Three GLTFLoader flatShading).
                # This keeps the same hard edges without tripling vertex data.
                row = [p.reshape(-1, 3),
                       np.tile(np.rint(np.clip([*rgb, 1.], 0, 1)*255), (len(p)*3, 1))]
                if kind in self.pictures:
                    row.append(uv.reshape(-1, 2))
                vertices.append(np.column_stack(row))
                if spans and spans[-1][2] == source:
                    spans[-1][1] += len(p)
                else:
                    spans.append([start, len(p), source])
                start += len(p)
            a = np.ascontiguousarray(np.concatenate(vertices), dtype='<f4')
            assert np.isfinite(a).all() and len(a) == start*3
            pin_faces(kind, spans, a)
            # Exact deduplication only, including colour and UV seams.
            _, first, ids = np.unique(a.view('V'+str(a.strides[0])).ravel(), return_index=True, return_inverse=True)
            order = first.argsort()
            first = first[order]
            # np.unique indices are in key order, put them back into first-use order.
            ids = np.argsort(order)[ids]
            a = a[first]
            pos = a[:, :3]
            attrs = dict(POSITION=self.field(pos, 'VEC3', min=pos.min(0).tolist(), max=pos.max(0).tolist()),
                         COLOR_0=self.field(a[:, 3:7].astype('u1'), 'VEC4', normalized=True))
            if kind in self.pictures:
                attrs['TEXCOORD_0'] = self.field(a[:, 7:9], 'VEC2')
            idx = self.field(ids.ravel().astype('<u2' if len(a) < 65535 else '<u4'), 'SCALAR')
            i = len(g['nodes'])
            self.material(kind)
            g['meshes'].append(dict(primitives=[dict(material=i, attributes=attrs, indices=idx)]))
            labels = [row[2] for row in spans]
            for row in spans:
                label = row[2]
                row[2] = 'piaoxiang73.'+label[3:6].lower()+'.'+sha256(label.encode()).hexdigest()[:12]+'.'+kind
            g['nodes'].append(dict(name='piaoxiang73_'+kind, mesh=i,
                                   extras=dict(sourceSpans=spans, sourceNames=labels)))
            g['scenes'][0]['nodes'].append(i)
            print(kind, len(a), start)
        g['buffers'] = [dict(byteLength=len(self.binary))]
        header = json.dumps(g, separators=(',', ':'), ensure_ascii=False).encode()
        header += b' '*(-len(header) % 4)
        blob = struct.pack('<4sIII4s', b'glTF', 2, 28+len(header)+len(self.binary), len(header), b'JSON')
        blob += header+struct.pack('<I4s', len(self.binary), b'BIN\0')+self.binary
        return pinned(gzip.compress(blob, compresslevel=8, mtime=0))
