# SPDX-License-Identifier: MIT
"""Create new standalone trials. No patch is applied to the current checkout."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
import subprocess

from provenance import HERE, PLOT, REV, BASES, read, sha, checked, require
from common import binary, compact, zipped
from split import divide, instance, unpack
from supports import build
from bundle import check_output, trial, loader


def digest(buf):
    return sha256(buf).hexdigest()


def checked_proof(folder, root, local):
    proof = read(folder/'proof.json')
    atlas = read(root/'content/campus/atlas.json')
    require(proof['schema'] == 1 and proof['site'] == 'LS-029' and atlas['source'] == proof['source'] == REV
            and proof['sources'] == BASES and proof['scenes']['local'] == sha(local/'site.blend')
            and proof['origins']['game'] == [-820.98,-9.48,209.38], 'Wrong original or placement')
    for k in ['geometry','contact']:
        require(atlas[k]['sha256'] == proof[k], 'Stale '+k)
    checked(root/'public'/atlas['contact']['path'],atlas['contact'])
    parent = next(f for f in atlas['layers'] if f['path'] == 'campus/architecture.bin.gz')
    checked(root/'public'/parent['path'],parent)
    require(parent['sha256'] == proof['parentLayer'], 'New structure layer. Re-run provenance.py.')
    require(digest(compact([proof['render'],proof['physical']])) ==
            '59d9abc89f56c4e134c3f59a202664f3430a460b61555c82a9f42937cde0492e', 'Unapproved retirement spans')
    require(sha(folder/'new-raw.npz') == '12c9e2c076e8f0d802014fd2913615fecddb487250f5664fe8e3714ebf0c8419'
            and sha(folder/'new-raw.json') == '046d169b5a21eca247abe73354c6acbb0e585d0e7b68aeb04407caf0145ca6a0'
            and sha(folder/'new-eval.json') == 'a0c3a1949aea278ee6447bddda5c8b9587d58963d188cf22f5a5148bd6737778',
            'Changed support source or object order')
    require(len(atlas['layers']) < 8, 'No free optional layer')
    return proof, atlas


def stage(a):
    proof, atlas = checked_proof(a.proof,a.assembly,a.local)
    check_output(a.assembly,a.out)
    a.out.mkdir(parents=True,exist_ok=False)
    (a.out/'source-proof.json').write_bytes(compact(proof)+b'\n')
    full = a.out.resolve()/'original.glb'
    subprocess.run([a.blender,'-b','--factory-startup','--disable-autoexec',a.local.resolve()/'site.blend',
                    '--python-exit-code','1','--python',HERE/'model.py','--',full],check=True)
    media = full.read_bytes()
    require(digest(media) == '131da678d935b3d789a0b2604edc4ddb0299682d7b9297f734ed73cbf225e894',
            'Changed local transform, material or Blender exporter. Re-audit original.')
    core, detail, kept, deferred = divide(media, read(a.proof/'new-eval.json')['objects'])
    core, detail = instance(core), instance(detail)
    require(sum(len(unpack(buf)[0]['nodes']) for buf in (core,detail)) == 67,
            'Changed repeated geometry')
    (a.out/'model-source.json').write_bytes(compact(dict(core=kept,detail=deferred,full=digest(media))))
    anchor = proof['origins']['game']
    pages, payload, items, links = build(a.proof,anchor)
    (a.out/'contacts.json').write_bytes(compact(dict(pages=pages,sources=links)))
    require(all(mark['source'] in kept for mark in links), 'A physical part would become invisible')
    # Separate the external arrival, extracted object origin and floor datum.
    # The original campus.lake landmark is the lake view, 23.64 m away.
    entry = dict(id='huize.approach',name='惠泽亭 · 西阶',p=[-827.182335,-9.554112,207.435511],
                 anchor=dict(target=[-820.98,-7.31,209.38],travel=True),tags=['campus','outdoor','district.history'])
    entities = [dict(id='huize.original',name='惠泽亭 · LS-029',p=anchor,view=dict(kind='model',asset='huize')),
                entry,*items]
    for variant in a.variants:
        dst = a.out/variant
        trial(a.assembly, dst)
        if variant == 'before':
            continue
        path = 'campus/huize.bin.gz'
        pack = dst/'content/packs/huize.json'
        require(not pack.exists() and not (dst/'public'/path).exists(), 'Already mounted')
        models = dict(huize=media if variant == 'whole' else core)
        if variant == 'near':
            models['huizeDetail'] = detail
            loader(dst)
        refs, signatures = {}, {}
        for key,data in models.items():
            refs[key] = 'models/'+key+'.glb.gz'
            file = dst/'public'/refs[key]
            require(not file.exists(), 'Model name collision')
            packed = zipped(data)
            file.write_bytes(packed)
            signatures[key] = digest(packed)
        site = dict(site='huize',asset='huize',sha256=signatures['huize'],retire=[PLOT+'.roof'],grid=[],
                    render=proof['render'],physical=proof['physical'])
        header = dict(schema=1,name='huize',models=dict(huize=signatures['huize']),pages=pages,placements=[site],
                      geometry=proof['geometry'],contact=proof['contact'],supports=['huize-floor','huize-roof'],
                      parentLayer=proof['parentLayer'])
        layer = zipped(binary(header,payload))
        extra = dict(path=path,sha256=digest(layer),bytes=len(layer))
        pack.write_bytes(compact(dict(schema=1,id='huize',map='campus',title='惠泽亭 · LS-029',
                                      models=refs,entities=entities)))
        (dst/'public'/path).write_bytes(layer)
        (dst/'content/campus/atlas.json').write_bytes(compact(dict(atlas,layers=[*atlas['layers'],extra])))
        print(variant,signatures,extra)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    for name in ['assembly','proof','local','out']:
        parser.add_argument('--'+name,type=Path,required=True)
    parser.add_argument('--blender',default='blender')
    parser.add_argument('--variants',nargs='+',choices=['before','whole','core','near'],default=['near'])
    stage(parser.parse_args())
