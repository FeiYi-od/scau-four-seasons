# SPDX-License-Identifier: MIT
"""Verify the two archived inputs, correspondence and source-backed retirement spans."""
import argparse
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
import runpy
import subprocess
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
SCRIPTS = HERE.parents[1]
sys.path[:0] = [str(SCRIPTS/'campus'), str(SCRIPTS), str(HERE.parent)]
from common import compact, SURVEY
from structures.source import Source, sha, checked
from inspection.shells import unpack

REV = 'd6991615be2ba2b407329827e34f15ae2f6de513'
BASES = {'local':'6936cefda8e58f78bcb84f921ee17c2cc7215f0b0c8fb1801e766e01def52bdb',
         'world':'a22ff9d07ed34ee95fd949c283d72af15378fb68949fef64959cbf5484ba3178'}
FILES = {'architecture.py':'b5c30d480963394734b95df76d95197617c444308fdbb7e30e58c0c272789609',
         'pavilion.py':'77aaf3653e43143401129b83720aedb2e4c4bfea473f181b9d60a5388f97de73'}
ANCHOR = [-820.98, -209.38, -3.35]
PLOT = 'campus.plot.693481413'
COUNTS = {'urban':19603, 'urban_near':10466, 'pond':17731}
EXPECTED = {'urban':.100, 'urban_near':.072, 'pond':.001}


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def read(path):
    return json.loads(Path(path).read_bytes())


def verify_anchor(anchor, folders):
    require(anchor['site'] == 'LS-029' and anchor['ok'] and not anchor['issues'], 'Rejected anchor')
    m = np.eye(4)
    m[:3, 3] = ANCHOR
    require(np.allclose(anchor['transform']['worldFromLocalM'], m, atol=.00005, rtol=0), 'Wrong placement')
    summary = anchor['summary']
    require(summary['matched'] == summary['sameMaterials'] == 147 and summary['maxCornerErrorM'] < .00005,
            'Unverified placement or material change')
    for role, folder in folders.items():
        path = folder/'manifest.json'
        doc = read(path)
        require(sha(path) == anchor[role]['manifestSha256'] and doc['source']['sha256'] == BASES[role]
                and doc['site'] == 'LS-029' and doc['units']['metersPerUnit'] == 1
                and len({x['id'] for x in doc['editable']}) == 147, 'Unpaired original '+role)


def snapshot(a):
    verify_anchor(read(a.anchor), {'local':a.local, 'world':a.world})
    root = a.out/'script42'
    root.mkdir()
    for filename, signature in FILES.items():
        script = subprocess.check_output(['git','-C',str(a.upstream),'show',REV+':src/seasons/'+filename])
        require(hashlib.sha256(script).hexdigest() == signature, 'Generator signature mismatch')
        (root/filename).write_bytes(script)
    for mode in ['old','new','match']:
        path = [a.world/'site.blend'] if mode == 'new' else []
        subprocess.run([a.blender,'-b','--factory-startup','--disable-autoexec',*path,'--python-exit-code','1',
                        '--python',HERE/'geometry.py','--',mode,a.out], check=True)
    # Even a changed site.blend with an old, valid manifest must not be accepted.
    require(sha(a.out/'new-raw.npz') == '12c9e2c076e8f0d802014fd2913615fecddb487250f5664fe8e3714ebf0c8419'
            and sha(a.out/'new-eval.npz') == '70b157c5e1afcf31f7fa43c6ac8b17d4d6f13a96d1cfbb979f4051aef44e3601',
            'Changed extracted geometry or Blender evaluator. Check both inputs and re-audit.')


def spans(indices):
    if not len(indices):
        return []
    a = np.sort(indices)
    require((np.diff(a) > 0).all(), 'Repeated source face')
    return [[int(v[0]),len(v)] for v in np.split(a,np.flatnonzero(np.diff(a) > 1)+1)]


def structural(root):
    atlas = read(root/'content/campus/atlas.json')
    ref = next(l for l in atlas['layers'] if l['path'] == 'campus/architecture.bin.gz')
    path = root/'public'/ref['path']
    checked(path, ref)
    header, raw = unpack(gzip.decompress(path.read_bytes()))
    require(header['geometry'] == atlas['geometry']['sha256'] and header['contact'] == atlas['contact']['sha256'],
            'Stale building layer')
    elevation = header['elevation']
    parts = {i:r for i,r in enumerate(elevation['parts']) if r[0] == PLOT}
    require([r[1] for r in parts.values()].count('roof') == 1 and
            sum(r[5] for r in parts.values()) == 4403, 'Recheck revised roof supplements')
    offset = sum(r[3] for r in header['pages'])*18
    groups = np.frombuffer(raw, [('i','<u4'),('n','<u2'),('g','<u2')], elevation['mesh'][0], offset)
    matching = groups[np.isin(groups['g'], list(parts))]
    return ref, list(parts.values()), np.concatenate([np.arange(int(k),int(k)+int(n)) for k,n,_ in matching])


def prepare(src, dest, registered):
    for tag in COUNTS:
        chosen = np.flatnonzero(src.labels >> 24 == src.names.index(tag))
        # Broad phase only. No face is retired by a geographic test alone.
        points = src.faces[chosen]['p']
        nearby = (abs(points[:,0,0]+820.98) < 9) & (abs(points[:,0,2]-209.38) < 8)
        ix = chosen[nearby]
        points = points[nearby].astype('f8')
        if tag.startswith('urban'):
            prior = np.load(src.cache/(tag+'-before.npy'), mmap_mode='r')[src.labels[ix] & 0xffffff]
            points[:,:,1] = np.where(np.isfinite(prior), prior+ANCHOR[2], points[:,:,1])
        ink = src.faces[ix]['ink'].copy().view('<u4').ravel()
        np.savez(dest/(tag+'.npz'), p=points, ix=ix, ink=ink, reg=np.isin(ix, registered))


def layers(src, dest, registered):
    proof, hits = {}, []
    for tag, expected in COUNTS.items():
        with np.load(dest/(tag+'.npz')) as raw, np.load(dest/(tag+'-fit.npz')) as fit:
            error = fit['error'].max(1)
            mask = error <= EXPECTED[tag]
            indices = raw['ix'][mask]
            require(len(indices) == expected and not (np.isfinite(error) & ~mask).any(),
                    'New or missing same-material geometry on '+tag)
            hits.append(indices)
            colors = raw['ink'][mask]
            version = 'old' if tag == 'pond' else 'new'
            records = read(dest/(version+'-raw.json'))['objects']
            samples = fit['source'][mask]
            counts = Counter(records[j]['id'] for j in samples[:,3])
            proof[tag] = dict(faces=len(indices), colors=len(np.unique(colors)), matchedOwner=int(raw['reg'][mask].sum()),
                              errorM=np.quantile(error[mask], [.5,.95,.99,1]).round(8).tolist(),
                              mixedPartSamples=int((np.ptp(samples,axis=1)>0).sum()), centroidNearest=counts)
    all_faces = np.concatenate(hits)
    require(np.isin(registered, all_faces).all(), 'Building ownership outside the selected spans')
    rows = src.segments
    chunks = np.searchsorted(rows[:,0], all_faces, side='right')-1
    edits = []
    for j in np.unique(chunks):
        first, n, *_, page, chunk = rows[j]
        drop = spans(all_faces[chunks == j]-first)
        offset = first - rows[rows[:,-2] == page][0,0]
        edits.append(dict(page=src.pages[int(page)][11], chunk=int(chunk), fragment=int(offset),
                          faces=int(n), drop=drop, lower=[]))
    require(len(edits) == 16, 'Layout changed. Recheck the signed WSP.')
    return edits, proof


def physical(atlas, edits):
    # Repeat the original web projection and resolve to actual centimetre
    # triangles. Identical archive rows with mixed sources stay in place.
    tools = runpy.run_path(str(HERE.parent/'map-geometry-contacts.py'))
    mask = [[r['page'],r['chunk'],i,n] for r in edits for i,n in r['drop']]
    spec = dict(source=atlas['source'], geometry=atlas['geometry']['sha256'], spans=mask,
                matched=sum(r[3] for r in mask))
    target, _, step = tools['selected_faces'](atlas, spec)
    region = (-827.,-817.,206.,213.)
    matches = tools['contacts'](SURVEY, target, step, region)
    retired, counts = [], {}
    for page, kind, tri in tools['archive'](atlas, region):
        if kind not in ('wall-urban','wall-urban_near','wall-pond','wall-ground'):
            continue
        take = [i for i,f in enumerate(tri) if (kind,tuple(f.ravel())) in matches]
        if take:
            retired.append(dict(id=page, faces=len(tri), drop=spans(np.asarray(take))))
            counts[page] = len(take)
    require(counts == {'surface.wall-urban.-26.6':980,'surface.wall-urban_near.-26.6':240},
            'Changed obstacle correspondence')
    return retired, counts


def run(a):
    a.out = a.out.resolve()
    a.out.mkdir(parents=True, exist_ok=False)
    atlas = read(a.assembly/'content/campus/atlas.json')
    source = Source(a.pair, a.cache)
    require(source.atlas['source'] == REV and
            all(source.atlas[k] == atlas[k] for k in ('source','geometry','contact')), 'Different assembly')
    source.prepare()
    arch, parts, registered = structural(a.assembly)
    prepare(source, a.out, registered)
    snapshot(a)
    masks, stats = layers(source, a.out, registered)
    retire, collision = physical(atlas, masks)
    data = dict(schema=1, site='LS-029', source=REV, generator=FILES, geometry=atlas['geometry']['sha256'],
                contact=atlas['contact']['sha256'], parentLayer=arch['sha256'], anchor=read(a.anchor)['summary'],
                origins=dict(blender=ANCHOR, game=[-820.98,-9.48,209.38], paving=-8.87, table=-8.113),
                sources=BASES, scenes={key:sha(root/'site.blend') for key,root in [('local',a.local),('world',a.world)]},
                parts=parts, matched=stats, collision=collision, render=masks, physical=retire)
    (a.out/'proof.json').write_bytes(compact(data)+b'\n')
    print('Verified', len(masks), 'blocks,', sum(COUNTS.values()), 'visible triangles and',
          sum(collision.values()), 'archived contacts')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    for key in ('assembly','pair','cache','upstream','local','world','anchor','out'):
        cli.add_argument('--'+key, type=Path, required=True)
    cli.add_argument('--blender', default='blender')
    run(cli.parse_args())
