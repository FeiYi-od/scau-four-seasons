# SPDX-License-Identifier: MIT
"""Bind the gate's intermediate structural spans, with no edits to the map."""
from collections import defaultdict
from pathlib import Path
import argparse
import json
import numpy as np

from gate_fit import REV, VERTEX, bind, read, sha, verify

OUTPUT = Path('src/view/gateStructure.json')
MODEL = 'src/seasons/architecture.py'
AUTHOR = 'b5c30d480963394734b95df76d95197617c444308fdbb7e30e58c0c272789609'
TAPES = {
    'built': '9e7532d6c7fc109acb95c813912f240ec7548781baf85b45ef2733288c7258c8',
    'fine': 'c6c3cf264244766ad91bd12e4f47d9d3524d16d753182382b224f55cb299f00c'
}
# Source group, first triangle and count after the pinned Web assembly.
# Omit adjacent life/street pieces, including the road and bus furniture.
PARTS = [('built', 14, 107234, 18394), ('built', 14, 126416, 1968),
         ('fine', 38, 461522, 38625), ('fine', 41, 564353, 16871)]


def geometry(folder):
    groups = read(folder/'groups.json')
    raw = {}
    for tag, digest in TAPES.items():
        tape = folder/(tag+'.raw')
        verify(sha(tape.read_bytes()) == digest, 'Stale source '+tag)
        raw[tag] = np.memmap(tape, VERTEX, 'r').reshape(-1, 3)
    for tag, group, start, n in PARTS:
        at = sum(g[0]//3 for g in groups[tag][:group])
        count, season, *g = groups[tag][group]
        verify(not season and at <= start < start+n <= at+count//3, 'Stale group')
        section = raw[tag][start:start+n]
        xyz = section['xyz']*np.array(g[3:6], 'f4')+np.array(g[:3], 'f4')
        p = np.ascontiguousarray(xyz[:, :, [0, 2, 1]])
        p[:, :, 1] -= 6.13
        p[:, :, 2] *= -1
        yield p, section


def compile_plan(upstream, survey):
    atlas = read(Path('content/campus/atlas.json'))
    verify(read(survey/'inputs.json')['rev'] == atlas['source'] == REV, 'Stale upstream revision')
    verify(sha((upstream/MODEL).read_bytes()) == AUTHOR, 'Recheck build_gate')
    t, raw = map(np.concatenate, zip(*geometry(survey)))
    # Identical band classification to mesh.py. Only the middle band is
    # promoted. Retain the finer inscriptions and the coarse masonry as-is.
    area = .5*np.linalg.norm(np.cross(t[:,1]-t[:,0], t[:,2]-t[:,0]), axis=1)
    span = np.ptp(t, axis=1).max(1)
    band = np.where((area>.68)|(span>7), 0, np.where((area>.035)|(span>1.25), 1, 2))
    base, _ = layer(atlas, t, raw, band, 0, 1702, 6)
    pages, box = layer(atlas, t, raw, band, 1, 8224, 12)
    return dict(geometry=atlas['geometry']['sha256'], groups=[
        dict(id='gate.frame', source=REV+':'+MODEL+'#build_gate', bounds=box,
             minPixels=52, base=base, pages=pages)])


def layer(atlas, t, raw, band, target, total, cuts):
    ids = np.flatnonzero(band == target)
    verify(len(ids) == total, 'Unexpected structural count')
    hits, world, frames, _ = bind(atlas, raw, t, ids)
    rows = defaultdict(list)
    for page, chunk, face in hits.values():
        rows[page, chunk].append(face)
    pages = defaultdict(list)
    for key, faces in sorted(rows.items()):
        first, n = min(faces), len(faces)
        verify(sorted(faces) == list(range(first, first+n)), 'Non-contiguous structural part')
        page, chunk = key
        pages[page].append([chunk, frames[key][0], first, n])
    vertices = np.concatenate(list(world.values()))
    box = np.r_[vertices.min(0), vertices.max(0)].round(4).tolist()
    verify(len(pages) == 2 and len(rows) == cuts, 'Unexpected page cut')
    return dict(pages), box


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--upstream', type=Path, required=True)
    cli.add_argument('--survey', type=Path, default=Path('local/survey'))
    cli.add_argument('--check', action='store_true')
    args = cli.parse_args()
    result = compile_plan(args.upstream, args.survey)
    if args.check:
        verify(read(OUTPUT) == result, 'Stale structural plan')
        print('1,702 base faces with 8,224 structural details on four original pages')
    else:
        OUTPUT.write_text(json.dumps(result, separators=(',', ':'))+'\n')
