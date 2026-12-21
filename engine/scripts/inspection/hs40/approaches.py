# SPDX-License-Identifier: MIT
"""Fit Huashan streets and thresholds after the stone bridge pass. Run from engine/."""
import argparse
import gzip
import io
import json
from pathlib import Path
import struct
import subprocess
import tarfile

import numpy as np

import models
from rebase import ATLAS, LAYER, PUBLIC, compact, digest, ref, unpack, zipped
from supports import pages

BASE = 'ed2cb2e41f8bfb90bf203327e4fd908f8784cdfe'
INDEX = Path('content/authoring/huashan/index.json')
ROAD = Path('src/view/roadSurfaces.json')
DECK = Path('src/adapters/commonsDecks.json')
FIT = 'campus/sitefit.bin.gz'
BENDS = {
    'pool': ((-1364.8, -181.3), (-.5807, -.0256), (-.576, -.144)),
    'engineering': ((-1256.91, -166.27), (-.5441, .1861), (-.5258, .2)),
}


def files(slug):
    return PUBLIC/'models'/('hs'+slug+'.glb.gz'), INDEX.parent/('huashan-'+slug+'.json.gz')


def baseline():
    paths = [ATLAS, INDEX, ROAD, DECK, PUBLIC/LAYER, PUBLIC/FIT]
    for slug in [*BENDS, 'yard']:
        paths.extend(files(slug))
    blob = subprocess.check_output(['git', 'archive', '--format=tar', BASE, '--',
                                    *[p.as_posix() for p in paths]])
    with tarfile.open(fileobj=io.BytesIO(blob)) as tar:
        return {p:tar.extractfile(p.as_posix()).read() for p in paths}


def bend(pos, centre, left, right):
    # Pair both cross sections at the angular bisector, including paint,
    # the two kerbs and their bottoms. Keep each original crossfall.
    u, v = [a/np.linalg.norm(a) for a in (left, right)]
    d = pos[:, [0, 2]].astype(float)-centre
    r = np.linalg.norm(d, axis=1)
    sections = []
    for a in (u, v):
        rows = {}
        for i in np.where((r>.01) & (r<2.85) & (abs(d@[-a[1], a[0]])<.001))[0]:
            rows.setdefault(round(d[i]@a, 2), []).append(i)
        sections.append([rows[k] for k in sorted(rows)])
    assert len(sections[0])==len(sections[1])>=8
    for first, second in zip(*sections):
        row = first+second
        q = np.unique(pos[row], axis=0)
        assert np.ptp(r[row])<.052
        m = (u+v)/(1+u@v)
        pos[np.ix_(row, [0, 2])] = centre+m*np.sign(d[row[0]]@u)*(r[first[0]]+r[second[0]])/2
        for i in row:
            y = q[:, 1]
            pos[i, 1] = y[abs(y-pos[i, 1])<.03].mean()


def model(raw, slug):
    data = bytearray(gzip.decompress(raw))
    doc, parts = models.glb(data)
    name = 'hsyard-lake-mesh' if slug=='yard' else 'hs'+slug+'-road_mesh-0'
    node, (old, _, color), faces = next(p for p in parts if p[0]['name']==name)
    attr = doc['meshes'][node['mesh']]['primitives'][0]['attributes']['POSITION']
    view = doc['bufferViews'][doc['accessors'][attr]['bufferView']]
    at = 28+int.from_bytes(data[12:16], 'little')+view['byteOffset']
    pos = np.frombuffer(data, '<f4', count=old.size, offset=at).reshape(old.shape)
    assert np.array_equal(pos, old)
    if slug=='yard':
        # The lawn edge only. Do not touch the restaurant mesh, stair or deck.
        x, y, z = old.T
        a, b, c = color[:, :3].T
        lawn = (b>a)&(a<48)&(b>28)&(c<20)&(abs(x+1081.25)<1.65)&(abs(z+430.6)<1.3)
        assert lawn.any()
        pos[lawn, 1] -= .068
    else:
        bend(pos, *BENDS[slug])
    for bound in (np.min, np.max):
        assert np.array_equal(bound(pos, axis=0), bound(old, axis=0))
    return gzip.compress(bytes(data), compresslevel=8, mtime=0)


def street_models(original, out, hs):
    index = json.loads(original[INDEX])
    decks = original[DECK]
    for slug in [*BENDS, 'yard']:
        glb, src = files(slug)
        asset = 'hs'+slug
        card = next(c for c in index['sites'] if c['asset']==asset)
        doc = json.loads(gzip.decompress(original[src]))
        old = digest(original[glb])
        assert old==hs['models'][asset]==card['glbSHA256']==doc['glbSHA256']
        out[glb] = model(original[glb], slug)
        new = digest(out[glb])
        hs['models'][asset] = new
        for p in hs['placements']:
            if p['asset']==asset:
                p['sha256'] = new
        decks = decks.replace(old.encode(), new.encode())
        doc.update(glbSHA256=new, streetFit=dict(base=BASE, script='engine/scripts/inspection/hs40/approaches.py'))
        out[src] = gzip.compress(compact(doc), compresslevel=8, mtime=0)
        card.update(glbSHA256=new, digest=digest(out[src]), bytes=len(out[src]))
    out[INDEX] = (json.dumps(index, ensure_ascii=False, indent=2)+'\n').encode()
    out[DECK] = decks


def thresholds(h, body):
    fit = h['fit']

    def block(page, chunk, fragment, faces):
        for b in fit['display']:
            if (b['page'], b['chunk'])==(page, chunk):
                assert (b['fragment'], b['faces'])==(fragment, faces)
                return b
        b = dict(page=page, chunk=chunk, fragment=fragment, faces=faces)
        fit['display'].append(b)
        return b

    # Suppress the ends of the old draped verge inside the new carriageway.
    # Leave both the continuous roadside path and the restaurant platform intact.
    crossing = block('181bf4c80ada1e4e', 18, 19118, 6642)
    crossing['omit'] = sorted(crossing['omit']+[[268, 4]])
    block('7997b193e9d3e16b', 9, 12665, 570)['omit'] = [[230, 3], [239, 1], [241, 1],
                                                       [243, 1], [245, 1], [271, 3]]
    # Only the buried south plinth of 36-1; retain the north landing.
    block('994f1c998812d374', 18, 7805, 633)['omit'] = [[559, 4], [567, 2], [571, 1], [574, 1]]

    def align(b, first, shift, panels):
        # Millimetres in the fragment's local frame. Keep the same six faces,
        # dimensions, finish and sill level, centred under the original canopy.
        edits = []
        for n, (left, right) in enumerate(panels):
            for j, xz in enumerate([left, right, right, left, right, left]):
                for axis in (0, 1):
                    k = (first+2*n)*9+3*j+2*axis
                    edits.append([k, xz[axis], xz[axis]+shift[axis]])
        b['move'] = sorted(b.get('move', [])+edits)

    align(block('c4d17d1313187fe9', 0, 0, 1302), 1286, (1970, -326), [
        ((-5699, -9954), (-1259, -10689)), ((-5104, -10022), (-3545, -10280)),
        ((-3403, -10304), (-1844, -10562))])
    align(block('ebc33b3defd0f552', 13, 5735, 1912), 1897, (2090, -194), [
        ((3122, -4213), (7602, -4628)), ((3720, -4238), (5293, -4384)),
        ((5436, -4397), (7010, -4543))])

    # Five fan faces shared a single outlying lawn vertex 29 cm above
    # its neighbour at the exact same XZ on the Wen pavement edge.
    lawn = block('c4d17d1313187fe9', 0, 0, 1302)
    lawn['move'] = sorted(lawn['move']+[[9*i+j, -5339, -5627] for i, j in
                                      [(1115, 7), (1117, 1), (1118, 1), (1119, 1), (1120, 7)]])

    # Door jambs, handles and lintels are separate submeshes in two
    # detail bands. Source corner indices are in half-millimetres.
    def trim(b, shift, indices, corners, order):
        assert len(order)==len(indices)*3
        moves = []
        for i, corner in enumerate(order):
            for axis, value in enumerate(corners[corner]):
                at = 9*indices[i//3]+3*(i%3)+2*axis
                moves.append([at, value, value+2*shift[axis]])
        b['move'] = sorted(moves)

    wen, arch = (1970, -326), (2090, -194)
    trim(block('9f495c196e0a05d4', 1, 54, 39), wen,
         [1, 2, 3, 4, 5, 6, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38],
         [[7416, -1828], [7674, -1870], [7372, -2096], [7630, -2138], [10610, -2538], [10646, -2324], [10772, -2346], [10736, -2558], [11360, -2662], [11396, -2448], [11522, -2470], [11486, -2682], [6736, -1718], [15418, -3156], [15376, -3412], [6694, -1974]],
         [0, 1, 1, 0, 1, 0, 2, 0, 0, 2, 0, 2, 1, 3, 3, 1, 3, 1, 4, 5, 5, 4, 5, 4, 6, 7, 7, 6, 7, 6, 8, 9, 9, 8, 9, 8, 10, 11, 11, 10, 11, 10, 12, 13, 13, 12, 13, 12, 12, 13, 14, 12, 14, 15])
    trim(block('9f495c196e0a05d4', 10, 307, 36), wen,
         [3, 4, 5, 6, 7, 8],
         [[-13520, 7002], [-13262, 6960], [-13564, 6734], [-13308, 6692]],
         [0, 1, 1, 0, 1, 0, 2, 0, 0, 2, 0, 2, 1, 3, 3, 1, 3, 1])
    trim(block('716ca690b55325d6', 1, 34, 12), wen,
         [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
         [[-2584, 172], [-2326, 130], [-2370, -138], [-2628, -96], [646, -324], [772, -346], [736, -558], [610, -538], [1396, -448], [1522, -470], [1486, -682], [1360, -662], [-3306, 26], [-3264, 282]],
         [0, 1, 2, 0, 2, 3, 4, 5, 5, 4, 5, 4, 4, 5, 6, 4, 6, 7, 8, 9, 9, 8, 9, 8, 8, 9, 10, 8, 10, 11, 12, 13, 13, 12, 13, 12])
    trim(block('716ca690b55325d6', 5, 120, 4), wen,
         [0, 1, 2, 3],
         [[480, 1002], [738, 960], [692, 692], [436, 734], [1418, 844], [1376, 588]],
         [0, 1, 2, 0, 2, 3, 4, 5, 5, 4, 5, 4])
    trim(block('2e38224e25ce6c52', 39, 1372, 109), arch,
         [71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108],
         [[-2950, -2288], [-2692, -2312], [-2976, -2558], [-2716, -2582], [4178, -2948], [4438, -2972], [4154, -3218], [4412, -3242], [284, -2766], [304, -2552], [432, -2564], [412, -2778], [1042, -2836], [1062, -2622], [1190, -2634], [1170, -2848], [-3638, -2226], [5124, -3038], [5100, -3296], [-3662, -2486]],
         [0, 1, 1, 0, 1, 0, 2, 0, 0, 2, 0, 2, 1, 3, 3, 1, 3, 1, 4, 5, 5, 4, 5, 4, 6, 4, 4, 6, 4, 6, 5, 7, 7, 5, 7, 5, 8, 9, 9, 8, 9, 8, 10, 11, 11, 10, 11, 10, 12, 13, 13, 12, 13, 12, 14, 15, 15, 14, 15, 14, 16, 17, 17, 16, 17, 16, 16, 17, 18, 16, 18, 19])
    trim(block('4d7612c4e82cb239', 7, 104, 4), arch,
         [0, 1, 2, 3],
         [[1050, -288], [1308, -312], [1284, -582], [1024, -558], [338, -486], [362, -226]],
         [0, 1, 2, 0, 2, 3, 4, 5, 5, 4, 5, 4])
    trim(block('4d7612c4e82cb239', 8, 108, 24), arch,
         [16, 17, 18, 19, 20, 21, 22, 23],
         [[-3696, -2552], [-3568, -2564], [-3588, -2778], [-3716, -2766], [-2938, -2622], [-2810, -2634], [-2830, -2848], [-2958, -2836]],
         [0, 1, 1, 0, 1, 0, 0, 1, 2, 0, 2, 3, 4, 5, 5, 4, 5, 4, 4, 5, 6, 4, 6, 7])
    trim(block('4d7612c4e82cb239', 9, 132, 4), arch,
         [0, 1, 2, 3],
         [[178, 1052], [438, 1028], [412, 758], [154, 782], [1124, 962], [1100, 704]],
         [0, 1, 2, 0, 2, 3, 4, 5, 5, 4, 5, 4])
    # Orphaned end caps of a superseded plinth left of both canopies.
    block('9f495c196e0a05d4', 0, 0, 54)['omit'] = [[48, 6]]
    block('2e38224e25ce6c52', 39, 1372, 109)['omit'] = [[68, 3], [94, 3]]

    offset = sum(row[3]*18 for row in h['pages'])
    contact, art = bytearray(), bytearray()

    def approach(key, name, parcel, strips):
        # Follow the surveyed game path edges, not a new set of stairs.
        # Each station is (left xyz, right xyz), ordered out from the wall.
        origin = np.rint(strips[0][0]).astype(int)
        faces = []

        def triangle(a, b, c, side=False):
            t = np.asarray([a, b, c])
            if not side:
                if np.cross(t[1]-t[0], t[2]-t[0])[1]<0:
                    t = t[[0, 2, 1]]
                faces.append(t)
            color = (153, 145, 131, 90) if side else (181, 173, 153, 88)
            art.extend(struct.pack('<9h4B', *np.rint((t-origin)*500).astype(int).flat, *color))

        for (a, b), (d, c) in zip(strips, strips[1:]):
            triangle(a, b, c)
            triangle(a, c, d)
        outline = [s[0] for s in strips]+[s[1] for s in reversed(strips)]
        for a, b in zip(outline, outline[1:]+outline[:1]):
            u, v = np.array([a, b])-[0, .28, 0]
            triangle(a, u, v, True)
            triangle(a, v, b, True)
        kind = 'sitefit-'+key+'-floor'
        for row, data in pages(faces, kind):
            h['pages'].append(row)
            contact.extend(data)
        h['supports'].append(kind)
        h['materials'][kind] = 'stone'
        fit['aprons'].append(dict(id=key, name=name, hosts=['campus.plot.'+str(parcel)],
                                  origin=origin.tolist(), faces=len(faces)+2*len(outline),
                                  contacts=len(faces), clumps=0,
                                  source='华山既有雨棚、门槛和步道边线间的游戏估建，非实测'))

    approach('hscivil', '土木工程实验中心南门', 614119141, [
        ((-1044.2, .76, -176.76), (-1038.3, .76, -177.66)),
        ((-1043.82, .78, -174.34), (-1037.92, .84, -175.22)),
        ((-1043.64, .79, -173.16), (-1037.66, .88, -173.68))])
    approach('hswen', '温氏楼雨棚至人行道', 613986268, [
        ((-881.10, 5.60, -370.70), (-877.62, 5.56, -371.28)),
        ((-880.74, 5.49, -368.56), (-877.26, 5.46, -369.14)),
        ((-880.32, 5.42, -366.02), (-876.84, 5.415, -366.53))])
    approach('hsarch37', '建筑系 37 号楼雨棚至园路', 1065818660, [
        ((-1031.14, .40, -117.66), (-1027.65, .45, -117.98)),
        ((-1031.04, .31, -116.80), (-1027.55, .424, -117.00))])
    approach('hsmech', '机械工程楼北侧门前沿墙步道', 1065818652, [
        ((-1369.08, -3.63, 67.86), (-1363.18, -3.61, 67.78)),
        ((-1369.10, -3.57, 66.76), (-1363.20, -3.55, 66.68)),
        ((-1369.12, -3.50, 65.46), (-1363.22, -3.408, 65.38))])
    return zipped(h, body[:offset]+contact+body[offset:]+art)


def build(original):
    base = json.loads(original[ATLAS])
    atlas = json.loads(ATLAS.read_bytes())
    # This pass owns two layers. A later venue finish or district layer
    # must survive --install, while a different survey is incompatible.
    for key in ('schema', 'source', 'geometry', 'contact', 'navigation'):
        if atlas[key]!=base[key]:
            raise ValueError('Different survey: '+key)
    def layers(data):
        rows = {r['path']:r for r in data['layers']}
        if len(rows)!=len(data['layers']):
            raise ValueError('Duplicate atlas layer')
        return rows
    source, refs = layers(base), layers(atlas)
    if refs['campus/roadbed.bin.gz']!=source['campus/roadbed.bin.gz']:
        raise ValueError('Different roadbed')
    out = {ROAD:original[ROAD]}
    for name in (LAYER, FIT):
        path = PUBLIC/name
        old = original[path]
        assert source[name]==ref(name, old)
        h, data = unpack(gzip.decompress(old))
        if name==LAYER:
            street_models(original, out, h)
            # Relocate the trunk on its existing placement, keeping its owner.
            tree, = [r for p in h['placements'] for r in p.get('trees', []) if r[0]==753]
            assert tree==[753, -87940, 543, -36880, -87955, 539, -36686]
            tree[4:] = [-88270, 548, -36880]
            out[path] = zipped(h, data)
        else:
            out[path] = thresholds(h, data)
        target = ref(name, out[path])
        if refs[name] not in (source[name], target):
            raise ValueError('Independent edit: '+name)
        refs[name].update(target)
        out[ROAD] = out[ROAD].replace(digest(old).encode(), digest(out[path]).encode())
    out[ATLAS] = compact(atlas)+b'\n'
    for name in (LAYER, FIT):
        refs[name].update(source[name])
    original[ATLAS] = compact(atlas)+b'\n'
    return out


if __name__=='__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--install', action='store_true')
    args = cli.parse_args()
    original = baseline()
    result = build(original)
    stale = [p for p in result if p.read_bytes()!=result[p]]
    if stale and not args.install:
        raise ValueError('Not installed: '+str(stale))
    for p in stale:
        if p.read_bytes()!=original[p]:
            raise ValueError('Independent edit: '+str(p))
    for p in stale:
        p.write_bytes(result[p])
    print('Checked', len(result), 'files, updated', len(stale))
