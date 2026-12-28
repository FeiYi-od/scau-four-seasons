# SPDX-License-Identifier: MIT
"""Compile only recovered, measured parts to near-field presentation packets.

No contact, navigation, world entity, terrain or flight data is rewritten.
Normal game builds consume the verified packets and require no source archive.
"""
import argparse
import gzip
import hashlib
import json
import struct
from pathlib import Path

import numpy as np

from frames import Survey, ENGINE
from roster import Source, selections, to_game, write, read, digest
from songshan import SETS, WINDOW, SHIFT, recover, treatment

HERE = Path(__file__).resolve().parent


def paint(a, i, m):
    rgba = np.zeros((len(a.materials), 4), 'u1')
    for j in np.unique(m):
        name, rgb = a.paint(j)
        role = treatment(a, i, j)
        kind = 70 if role == 'glass' else 30 if role == 'lit' else 6 if role == 'window' else 0
        if '琉璃瓦' in name or '绿瓦' in name:
            kind = 2
        rgba[j] = [*rgb, kind]
    return rgba[m]


def reach(batch, i, masks, clear):
    # Never cull a replacement before its intact proxy is restored.
    if masks or clear:
        return batch.metres
    if batch.key == 'wing':
        return batch.metres if i in (86, 88, 89, 90, 91) else 28
    if batch.key == 'west':
        if i in (56, 57, 59, 78, 80):
            return batch.metres
        return batch.metres
    if batch.key == 'curve' and i not in (1, 2, 12, 22, 23):
        return batch.metres
    if batch.key in ('arcade', 'pastry', 'fruit', 'shelves'):
        if batch.key == 'shelves' and i in (49, 50):
            return 12
        return 16
    if batch.key == 'porch' and i in (2, 3, 19, 24, 43):
        return batch.metres
    return 19


def compressed(coords, inks):
    """Planar channels and reversible Int16 deltas. No buffer stride padding."""
    colors, index = np.unique(inks, axis=0, return_inverse=True)
    if len(colors) > 256:
        raise ValueError('Split packet palette')
    # Delta all corners, with two edges relative to the preceding corner.
    delta = coords.reshape(-1, 3).astype('<i2')
    delta[1:] = delta[1:]-delta[:-1]
    return (colors.tolist(), index.astype('u1').tobytes()
            + delta.reshape(-1, 9).view('u1').T.copy().tobytes())


def build(batch, source, audit, survey, claimed, out):
    work = []
    trace = []
    removed = set()
    for i in batch.rows:
        row = source.items[i]
        prior = sum(audit[tuple(row[:2])])
        t, m, mask = recover(source, i, prior, survey, batch.key)
        if mask & (claimed | removed):
            raise ValueError('Overlapping fallback claims at '+row[1])
        if not len(t) and not mask and source.meshes[row[2]][3] == prior:
            continue
        if not len(t):
            raise ValueError('Empty recovery at '+row[1])
        removed.update(mask)
        xyz = np.rint(to_game(t, batch.shift)*1000).astype('i4')
        ok = np.any(np.cross(xyz[:, 1].astype('i8')-xyz[:, 0], xyz[:, 2]-xyz[:, 0]), 1)
        xyz = xyz[ok]
        color = paint(source, i, m[ok])
        if not len(color):
            raise ValueError(f'Lost whole component {row[1]}')
        trace.append([i, row[1], source.meshes[row[2]][3], prior, len(mask), len(color)])
        for clear in (False, True):
            keep = (color[:, 3] == 70) == clear
            if not keep.any():
                continue
            radius = reach(batch, i, mask, clear)
            work.append((clear, radius, i, xyz[keep], color[keep]))
    claimed.update(removed)
    work.sort(key=lambda r: (r[0], -r[1], r[2]))
    faces = np.concatenate([v[3] for v in work])
    colors = np.concatenate([v[4] for v in work])
    low, high = faces.min((0, 1)), faces.max((0, 1))
    origin = (low+high)//2
    local = faces-origin
    if np.max(np.abs(local)) > 32767:
        raise ValueError('Spatial packet too wide '+batch.key)
    palette, binary = compressed(local, colors)
    spans = []
    for clear, radius, _, xyz, _ in work:
        if not spans or spans[-1][:2] != [int(clear), radius]:
            spans.append([int(clear), radius, 0])
        spans[-1][2] += len(xyz)
    masked = survey.addresses(removed)
    card = dict(version=1, id=batch.key, origin=origin.tolist(), spans=spans, ink=palette, masks=masked)
    header = json.dumps(card, separators=(',', ':')).encode()
    body = struct.pack('<I', len(header))+header+binary
    data = gzip.compress(body, compresslevel=9, mtime=0)
    path = 'campus/parts/' + batch.key + '.bin.gz'
    file = out/'public'/path
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_bytes(data)
    record = dict(id=batch.key, host=batch.host, bounds=np.r_[low, high].tolist(), radius=batch.metres,
                  faces=len(faces), masked=len(removed), bytes=len(data), sha256=hashlib.sha256(data).hexdigest(), path=path)
    evidence = dict(id=batch.key, source=batch.source, shift=batch.shift, rows=trace)
    print(f'{batch.key:12} {len(trace):4} items {len(faces):7} faces {len(removed):6} replaced {len(data):8} bytes')
    return record, evidence


def compile_parts(root, out):
    # Refuse a stale ordinals table before it can target a different object.
    signatures = read(HERE/'source-lock.json')
    for filename, sha in signatures.items():
        if digest(root/filename) != sha:
            raise ValueError(f'Source changed: {filename}. Reconcile parts before rebaking.')
    survey = Survey(WINDOW)
    catalogues = {name: Source(root, name) for name in SHIFT}
    claimed, packets, receipts = set(), [], []
    audit = selections(root)
    for batch in SETS:
        packet, receipt = build(batch, catalogues[batch.source], audit, survey, claimed, out)
        packets.append(packet)
        receipts.append(receipt)
    result = out/'content/authoring'
    result.mkdir(parents=True, exist_ok=True)
    write(result/'detail-packets.json', dict(schema=1, geometry=survey.geometry, packets=packets))
    write(result/'detail-sources.json', dict(schema=1, datum=SHIFT, sets=receipts))


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source', type=Path, help='Blender export cache with selected.json')
    p.add_argument('--out', type=Path, required=True, help='staging root, outside the repository')
    args = p.parse_args()
    if args.out.resolve() == ENGINE or args.out.resolve().is_relative_to(ENGINE):
        p.error('Validate the staged packets before installation')
    compile_parts(args.source, args.out)
