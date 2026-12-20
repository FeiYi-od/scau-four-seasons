#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""Replay the signed export, align building components and audit support.

Outputs are staged in a new directory. Existing survey, WSP, arena, contact and
production files are read-only. See docs/buildings.md for replay instructions.
"""
from pathlib import Path
import argparse
import gzip
import json
import sys

import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))

from common import DEST, SURVEY
from structures.align import terrain, rigid
from structures.datums import corrections
from structures.gallery import exposed, parcels, terraces
from structures.layer import Layer, ordinary
from structures.probes import Audit
from structures.parents import assemble_parents
from structures.entrances import assemble_entrances
from structures.porticoes import compile_porticoes
from structures.renewals import withdraw
from structures.walkways import assemble_walkways
from structures.source import Source, TAGS, checked


def compile_layer(src,dst,*,balconies=False,replace_entries=(),walkways=False):
    grid = terrain()
    claims,notes,stats = rigid(src,grid)
    layer = Layer(src)
    withdraw(layer,replace_entries)
    compile_porticoes(layer,claims,grid)
    ordinary(layer,claims,notes,stats,balconies=balconies)
    audit = Audit(src,grid)
    original = audit.screen()
    models = list(parcels(src,audit,original,claims[0].owner))
    edits = corrections(layer,models)
    exposed(layer,models,edits)
    terraces(layer)
    assemble_parents(layer,grid)
    assemble_entrances(layer)
    if walkways:
        assemble_walkways(layer)
    layer.bake()
    audit.compare(layer,original)
    layer.finish(dst)


def trace(src,address):
    """Use the same page hash and sourceFace as a WSP pick."""
    key,ordinal = address.split(':')
    ordinal = int(ordinal)
    pages = [p for p in src.pages if p[11]==key]
    if len(pages)!=1 or not 0<=ordinal<pages[0][3]:
        raise ValueError('Unknown or ambiguous WSP face')
    index = sum(p[3] for p in src.pages[:src.pages.index(pages[0])])+ordinal
    code = int(src.labels[index])
    if code==0xffffffff:
        raise ValueError('Retired triangle')
    tag,row = src.names[code>>24],code&0xffffff
    d = dict(source=src.atlas['source'],page=key,face=ordinal,sourceLayer=tag,
             gradedFace=row,xyz=src.faces['p'][index].astype('f8').round(5).tolist(),
             rgba=src.faces['ink'][index].tolist())
    if tag in TAGS:
        source = int(np.load(src.cache/(tag+'-ids.npy'),mmap_mode='r')[row])
        if source>=0:
            d.update(original='split' if tag=='ground' else 'unassembled',originalFace=source,
              originalY=np.load(src.cache/(tag+'-before.npy'),mmap_mode='r')[row].tolist())
    print(json.dumps(d,indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-pair',type=Path,default=SURVEY,help='decode.mjs --audit-pair directory')
    parser.add_argument('--cache',type=Path,default=Path('local/architecture-cache'))
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument('--output',type=Path,help='new staging directory')
    action.add_argument('--lookup',metavar='PAGE:FACE',help='trace a WSP source face back to its input')
    parser.add_argument('--walkways',action='store_true',help='include signed paths and connected porches')
    parser.add_argument('--replace-entries',type=lambda s:[int(n) for n in s.split(',')],default=(),
                        help='withdraw surveyed legacy entry rows superseded by signed R78 buildings')
    parser.add_argument('--balconies',action='store_true',help='include signed wall galleries')
    parser.add_argument('--check',action='store_true',help='compare staged payload to the installed layer')
    a = parser.parse_args()
    if a.output and a.output.exists():
        parser.error('Choose a new --output directory')
    if a.check and not a.output:
        parser.error('--check requires --output')
    src = Source(a.source_pair,a.cache)
    src.prepare()
    if a.lookup:
        return trace(src,a.lookup)
    compile_layer(src,a.output,balconies=a.balconies,replace_entries=a.replace_entries,walkways=a.walkways)
    if a.check:
        path = 'campus/architecture.bin.gz'
        ref, = [r for r in src.atlas.get('layers',[]) if r['path']==path]
        old = DEST/Path(path).name
        checked(old,ref)
        if gzip.decompress(old.read_bytes())!=gzip.decompress((a.output/old.name).read_bytes()):
            raise ValueError('Installed layer differs after decompression')
        print('Installed architectural layer matches the replay.')


if __name__=='__main__':
    main()
