# SPDX-License-Identifier: MIT
"""Pack the reviewed source meshes by material, keeping each face's source ID."""
from collections import defaultdict
from hashlib import sha256
from io import BytesIO
import struct

import numpy as np
from PIL import Image

from common import compact, zipped
from inspection.gates.geometry import Archive
from inspection.tianhe.tilework import coordinates, texture

# Width and height of a tile in metres. Preserve the two distinct masonry
# patterns: stretcher bond at LS-012 and small square tiles at YS-006.
TILES = {'brick': (.232, .072, .007), 'tile': (.09, .09, .002)}
MATERIAL = {
    'brick': (.78, .0), 'tile': (.58, .01), 'slab': (.80, .0),
    'step': (.56, .025), 'flags': (.68, .0), 'steel': (.48, .20),
    'glass': (.25, .09), 'mark': (.55, .06), 'leaf': (.83, .0),
    'wood': (.69, .0), 'wall': (.77, .0), 'fabric': (.87, .0),
}


def masonry(key):
    width, height, joint = TILES[key]
    rng = np.random.default_rng(1418)
    w, h = (512, 320) if key == 'brick' else (256, 256)
    v, u = (np.indices((h, w))+.5) * np.array([16/h, 8/w])[:, None, None]
    if key == 'tile':
        v *= .5
    else:
        u += .5*(np.floor(v).astype(int) % 2)
    seam = np.minimum(np.abs((u+.5) % 1-.5)*width, np.abs((v+.5) % 1-.5)*height)
    mortar = np.clip((joint/2-seam)*w/(8*width)+.5, 0, 1)
    noise = rng.normal(0, 1, u.shape)
    cells = rng.uniform(-1, 1, (16, 8))[v.astype(int), u.astype(int) % 8]
    if key == 'brick':
        rgb = (233 + 5*noise + 11*cells)[:, :, None]*[1., .96, .94]
        rgb += mortar[:, :, None]*[-42., 29., 33.]
    else:
        rgb = np.repeat((242 + 3*noise + 6*cells - 68*mortar)[:, :, None], 3, axis=2)
    stream = BytesIO()
    Image.fromarray(np.clip(rgb, 0, 255).astype('u1')).save(stream, 'JPEG', quality=90, optimize=True)
    return stream.getvalue()


def uv_map(style, p, normal):
    if style in TILES:
        w, h, _ = TILES[style]
        axis = np.argmax(abs(normal), axis=1)
        u = np.where(axis == 0, p[:, 1], p[:, 0])
        v = np.where(axis == 2, p[:, 1], p[:, 2])
        return np.column_stack((u/(8*w), -v/((16 if style == 'brick' else 8)*h)))
    if style in ('flags', 'step'):
        return coordinates(style, p, normal)


def triangles(points, faces):
    out = [(f[0], a, b) for f in faces for a, b in zip(f[1:], f[2:])]
    return np.asarray(points, float)[np.asarray(out, dtype=int)]


def linear(code):
    rgb = np.array(list(bytes.fromhex(code.lstrip('#')))) / 255.
    return np.where(rgb <= .04045, rgb/12.92, ((rgb+.055)/1.055)**2.4)


class Exterior(Archive):
    """Author in local east, north, up. Transform once into the campus Y-up frame."""
    def __init__(self, asset, site, origin, axes, credit):
        super().__init__(site, asset, np.asarray(origin))
        self.gl['asset'].update(generator='Wushan | Exterior assembly', copyright=credit)
        self.axes = np.asarray(axes)
        self.parts, self.parents, self.roles = [], {}, {}
        self.palette = []
        self.contacts = defaultdict(list)
        self.seats = []

    def world(self, point):
        return np.asarray(point) @ self.axes + self.origin

    def add(self, code, name, t, style, ink, source, finish, role=None):
        key = self.site + '.' + code
        if key in self.parents:
            raise ValueError('Duplicate source ' + key)
        if finish not in self.palette:
            self.palette.append(finish)
        self.parents[key] = dict(source=source, mesh=name, materials=[self.palette.index(finish)])
        if role:
            self.roles[key] = role
        t = np.asarray(t, dtype=float)
        if not len(t) or not np.isfinite(t).all():
            raise ValueError('Bad mesh ' + key)
        cross = np.cross(t[:, 1]-t[:, 0], t[:, 2]-t[:, 0])
        length = np.linalg.norm(cross, axis=1)
        if length.min() < 1.e-11:
            raise ValueError('Collapsed face ' + key)
        normals = cross / length[:, None]
        self.batches[style].append((key, name, t, normals, ink))
        return key, normals, length

    def contact(self, kind, t):
        if len(t):
            self.contacts[kind].append(self.world(t))

    def emit(self, style, batch):
        name = self.asset + '.' + style
        spans, positions, normals, inks = [], [], [], []
        start = 0
        for key, label, triangles_, normal, ink in batch:
            pos = triangles_.reshape(-1, 3)
            points = self.world(pos)
            n = len(triangles_)
            self.parts.append(dict(id=key, name=label, node=name, asset=self.asset,
                firstFace=start, faces=n, min=points.min(0).round(5).tolist(),
                max=points.max(0).round(5).tolist()))
            spans.append([start, n, key])
            start += n
            positions.append(pos)
            normals.append(np.repeat(normal, 3, axis=0))
            colors = np.broadcast_to(ink, pos.shape)
            if style == 'glass':
                # Opaque, exterior-only glass. Give the top of each pane
                # a cooler sky tint. Retain authored differences per bay.
                z = triangles_[:, :, 2]
                elevation = (z-z.min(1)[:, None])/np.maximum(np.ptp(z, axis=1)[:, None], .0001)
                colors = colors + (.38+.62*elevation.reshape(-1, 1))*[.082, .15, .185]
            inks.append(colors)
        p = np.concatenate(positions)
        n = np.concatenate(normals)
        c = np.rint(np.clip(np.concatenate(inks), 0, 1)*65535).astype('<u2')
        xyz = (p @ self.axes).astype('<f4')
        snorm = np.rint(np.clip(n @ self.axes, -1, 1)*127).astype('i1')
        # Weld only identical corners. A mullion and glass at the same XYZ
        # need independent normals and tints; no welding between materials.
        keys = np.column_stack((xyz, snorm, c)).astype('<f4')
        _, use, indices = np.unique(keys.view('V36').ravel(), return_index=True, return_inverse=True)
        order = np.argsort(use)
        use = use[order]
        indices = np.argsort(order)[indices].reshape(-1, 3)
        attrs = dict(POSITION=self.field(xyz[use], 'VEC3', min=xyz.min(0).tolist(), max=xyz.max(0).tolist()),
                     NORMAL=self.field(snorm[use], 'VEC3', normalized=True),
                     COLOR_0=self.field(c[use], 'VEC3', normalized=True))
        rough, metal = MATERIAL[style]
        pbr = dict(metallicFactor=metal, roughnessFactor=rough)
        uv = uv_map(style, p[use], n[use])
        if uv is not None:
            attrs['TEXCOORD_0'] = self.field(uv.astype('<f4'), 'VEC2')
            image = masonry(style) if style in TILES else texture(style)
            images = self.gl.setdefault('images', [])
            images.append(dict(name=name, mimeType='image/jpeg', bufferView=self.view(image)))
            textures = self.gl.setdefault('textures', [])
            textures.append(dict(source=len(images)-1))
            pbr['baseColorTexture'] = dict(index=len(textures)-1)
        extras = dict(sourceSpans=spans, siteZone='shell')
        if style == 'mark':
            extras.update(siteZone='sign', keepGlyphs=True)
        if style == 'leaf':
            extras.update(siteZone='plant')
        mat = dict(name=name, pbrMetallicRoughness=pbr, doubleSided=True)
        self.batch(name, attrs, indices, len(self.gl['materials']), [0, 0, 0], extras)
        self.gl['materials'].append(mat)

    def save(self, out):
        for style, batch in self.batches.items():
            self.emit(style, batch)
        self.gl['buffers'] = [dict(byteLength=len(self.buf))]
        doc = compact(self.gl)
        doc += b' ' * (-len(doc) % 4)
        raw = struct.pack('<4sIII4s', b'glTF', 2, 28+len(doc)+len(self.buf), len(doc), b'JSON')
        raw += doc + struct.pack('<I4s', len(self.buf), b'BIN\0') + self.buf
        blob = zipped(raw, 7)
        path = f'models/{self.asset}.glb.gz'
        file = out / 'public' / path
        file.parent.mkdir(exist_ok=True, parents=True)
        file.write_bytes(blob)
        print(self.asset, len(self.parts), 'parts', sum(r['faces'] for r in self.parts),
              'triangles', len(self.gl['nodes']), 'draws', len(blob), 'bytes')
        return dict(asset=self.asset, path=path, sha256=sha256(blob).hexdigest(), bytes=len(blob))
