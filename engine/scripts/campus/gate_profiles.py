# SPDX-License-Identifier: MIT
"""Export metre-scale, source-linked profile data. Does not create physics or patch a map."""
import argparse
import json
import re
from pathlib import Path
import numpy as np
from gate_fit import (OUTPUT, bind, clusters, compile_fits, pack, read, sha, source, verify)
from inspection.shells import source_frames

PRE = 'e6b56076ae129146b59d4f82c31bcda95d722e11399d06f8e37d6dd0e8863896'
EXTRA = {
    'studio.py': '45e305230bdbf422a03f50912eb4d2103e25d9508b99ad87537ea2a3c2734627',
    'places.py': 'a2ffce74c903a4af1bf3982f20b588f6025934aed37292995a1b46944e447b40',
    'street.py': '952287e5455d1861b938ca01128874183f711265ae5ae6cfcf9b9feaeff7c9be',
    'paving8.py': 'c58b6b224e7f494e3c8d6b09fabf10c64ede3c11c6fbf1d7e4411c2fcddee05a',
    'street12.py': '8858c0b30c5271277d73fc3f1dd6f5f433811cad0cddad0f81cd79adb3499aa6',
}


def pregrade(survey):
    """Read details.bin.gz before gate.js cuts and elevation, in world XZ."""
    folder = survey/'unassembled'
    verify(sha((folder/'fine.raw').read_bytes()) == PRE, 'Unexpected pre-grade model')
    points = np.empty((810343, 3, 2))
    at = 0
    for _, q, origin, scale, _, _ in source_frames(folder, 'fine'):
        points[at:at+len(q)] = (q*scale+origin)[:, :, [0, 2]]
        at += len(q)
    verify(at == len(points), 'Incomplete pre-grade geometry')
    return points


def spans(hits, indices, pages):
    result = []
    for page, chunk, face in sorted(hits[i] for i in indices):
        p = pages.index(page)
        if result and result[-1][:2] == [p, chunk] and sum(result[-1][2:]) == face:
            result[-1][3] += 1
        else:
            result.append([p, chunk, face, 1])
    return result


def export(root, survey, previous=None):
    atlas = read(Path('content/campus/atlas.json'))
    index, report = compile_fits(root, survey, atlas)
    verify(index == read(OUTPUT), 'Drawing and contact edition mismatch')
    if previous:
        for key in ['revision', 'files', 'fine', 'groups', 'geometry', 'sha256', 'uniqueFaces', 'profiles']:
            verify(previous[key] == report[key], 'Stale gate-bodies: ' + key)
    for file, stamp in EXTRA.items():
        name = 'src/seasons/'+file
        verify(sha((root/name).read_bytes()) == stamp, 'Inspect changes to '+name)
        report['files'][name] = stamp
    original = pregrade(survey)
    groups, raw, vertices = source(root, survey)
    pots, balls = clusters(root, groups, raw, vertices)
    # Rebind each component separately. Mixed colour/leaf chunks never get
    # interpreted as a single collider by taking their common bounding box.
    ids = np.concatenate([*balls, *[np.r_[p:p+972, j:j+n] for p, j, n in pots]])
    hits, _, _, _ = bind(atlas, raw, vertices, ids)
    plant = (root/'web/source/web/src/planters.js').read_text()
    prior = json.loads(re.search(r'const starts=(\[.*?\]);', plant, re.S)[1])
    bodies = []
    for item in report['profiles']['bodies']:
        i, stone = item['index'], item['kind'] == 'stone'
        x, y, z = item['center']
        # Blender's object-local, pre-export polygons. Decimation and the
        # subsequent web rebuild are many-to-many. Never imply face equality.
        order = [2, 1, 0, 3, 4, 5][i] if stone else i
        if stone:
            body = balls[i]
            original_spans = [[(506867 if order < 3 else 531522)+131*(order % 3), 131],
                              [504563+320*order, 320]]
            blender = [['圆形路障', order, 0, 30*60], ['反光带 · 黄黑斜纹', order, 0, 160],
                       ['石球 · 压脚', order, 0, 3*25]]
            # The retained pre-grade reflective band is a full ring. Check
            # its centre independently of the simplified sphere tessellation.
            start = original_spans[1][0]
            loop = original[start:start+320]
            centre = (loop.min((0, 1))+loop.max((0, 1)))*.5
            a = original_spans[0][0]
            verify(np.max(np.linalg.norm(original[a:a+131]-[x, z], axis=2)) < .32,
                   'Stone and collar provenance disagree')
        else:
            body = np.arange(item['rawFace'], item['rawFace']+972)
            original_spans = [[prior[i], 192]]
            blender = [['翻沿花钵', order, 0, 12*60+1]]
            soil = original[prior[i]+174:prior[i]+192]
            centre = (soil.min((0, 1))+soil.max((0, 1)))*.5
        verify(np.linalg.norm(centre-[x, z]) <= .0015, 'Misidentified upstream object')
        source_id = dict(blender=blender, before=original_spans,
                         fine=[item['rawFace'], 2112 if stone else 972],
                         wsp=spans(hits, body, index['pages']))
        # Keep outward rings only in levels. Interior rings, pedestal and soil
        # can be chosen independently. No physical envelope around blossoms.
        def level(r):
            return [round(r[0]-y, 6), r[1]]
        rows = list(map(level, item['meridian']))
        profile = dict(id=f"gate.{item['kind']}.{i+1:02d}", kind=item['kind'],
                       center=item['center'], contactY=item['contactY'], groundY=item['groundY'],
                       shiftY=item['shiftY'], levels=rows if stone else rows[:11],
                       source=source_id)
        if stone:
            foot = item['foot']
            profile.update(radius=item['radius'], foot=list(map(level, foot['profile'])),
                           footOffsetXZ=[round(foot['axis'][0]-x, 6), round(foot['axis'][1]-z, 6)])
        else:
            start, n = item['leaves']
            profile.update(inside=rows[11:14], soil=rows[14])
            source_id['foliage'] = dict(before=[prior[i]+192, n], fine=[start, n],
                                         wsp=spans(hits, range(start, start+n), index['pages']))
        verify(all(a[0] < b[0] for a,b in zip(profile['levels'], profile['levels'][1:])),
               'Exterior rings not in vertical order')
        bodies.append(profile)
    verify(len(bodies) == 24 and len({b['id'] for b in bodies}) == 24, 'Furniture cardinality')
    return dict(schema=1, units='m', revision=report['revision'], geometry=report['geometry'],
                contact=report['contact'], fit=report['sha256'], files=report['files'],
                before=PRE, fine=report['fine'], pages=index['pages'], profiles=bodies)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--source', type=Path, required=True, help='Pinned upstream source, read only')
    cli.add_argument('--survey', type=Path, required=True, help='Paired survey created with --audit-pair')
    cli.add_argument('--input', type=Path, help='Also compare an existing gate_fit.py report')
    cli.add_argument('--out', type=Path, required=True)
    args = cli.parse_args()
    data = export(args.source, args.survey, read(args.input) if args.input else None)
    output = (pack(data)+'\n').encode()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_bytes(output)
    print(args.out, len(data['profiles']), 'profiles', len(output), 'bytes', sha(output))


if __name__ == '__main__':
    main()
