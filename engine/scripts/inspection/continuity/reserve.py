# SPDX-License-Identifier: MIT
"""Extract approved near-field groups before face trimming. No scene edits."""
import argparse
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from roster import Source, digest, write, read  # noqa: E402


def retain(source, ids, out):
    """A selection is a list of source objects, not a list of big triangles.
    Keep each original matrix, triangle and material. Reuse the original
    extract format so the ordinary Source reader can verify the round trip.
    """
    if not ids or len(set(ids)) != len(ids):
        raise ValueError('Select at least one object, once each')
    items, meshes, paints, palette, prototypes = [], [], [], {}, {}
    out.mkdir()
    total = 0
    with (out/'near.bin').open('xb') as stream:
        for i in sorted(ids):
            if not 0 <= i < len(source.items):
                raise ValueError('Invalid source row')
            group, name, index, matrix, kind = source.items[i]
            if index not in prototypes:
                title, address, nv, nf = source.meshes[index]
                if address < 0 or nv <= 0 or nf <= 0 or address+12*nv+14*nf > len(source.raw):
                    raise ValueError('Bad source mesh '+name)
                end = address+12*(nv+nf)
                ink = np.frombuffer(source.raw, '<u2', nf, end)
                keys, reverse = np.unique(ink, return_inverse=True)
                local = []
                for key in keys:
                    k = int(key)
                    if k not in palette:
                        source.paint(k)
                        palette[k] = len(paints)
                        paints.append([len(paints), *source.materials[k][1:]])
                    local.append(palette[k])
                prototypes[index] = len(meshes)
                meshes.append([title, stream.tell(), nv, nf])
                stream.write(source.raw[address:end])
                stream.write(np.asarray(local, dtype='<u2')[reverse].tobytes())
            items.append([group, name, prototypes[index], matrix, kind])
            total += source.meshes[index][3]
    write(out/'near.json', dict(materials=paints, meshes=meshes, items=items,
                                source=source.name, sourceRows=sorted(ids)))
    # Compare every transformed vertex, index and material, not just bounds.
    copy = Source(out, 'near')
    paint_index = np.array(list(palette), dtype='<u2')
    for j, i in enumerate(sorted(ids)):
        v, f, m = source.mesh(i)
        vv, ff, mm = copy.mesh(j)
        if (not np.array_equal(v, vv) or not np.array_equal(f, ff)
                or not np.array_equal(m, paint_index[mm])):
            raise ValueError('Lost source geometry '+source.items[i][1])
    for local, original in enumerate(paint_index):
        if copy.paint(local) != source.paint(int(original)):
            raise ValueError('Changed material')
    return dict(objects=len(items), prototypes=len(meshes), instancedFaces=total,
                storedFaces=sum(mesh[3] for mesh in meshes), materials=len(paints),
                binaryBytes=(out/'near.bin').stat().st_size, metadataBytes=(out/'near.json').stat().st_size,
                sha256={path.name: digest(path) for path in (out/'near.bin', out/'near.json')})


def reserve(sync, receipt, source, group, match, out):
    if not re.fullmatch(r'[A-Za-z0-9_-]+', source):
        raise ValueError('Expected an extract name')
    files = (source+'.bin', source+'.json')
    if receipt['schema'] != 1 or any(receipt['inputs'].get(f) != digest(sync/f) for f in files):
        raise ValueError('Regenerate the source audit first')
    model = Source(sync, source)
    pattern = re.compile(match)
    selected = [r for r in receipt['rows'] if r['source'] == source and r['group'] == group
                and pattern.fullmatch(r['name'])]
    ids = [r['row'] for r in selected]
    expected = [i for i, (g, n, *_) in enumerate(model.items) if g == group and pattern.fullmatch(n)]
    if sorted(ids) != expected or any(model.items[r['row']][1] != r['name'] for r in selected):
        raise ValueError('Incomplete or mismatched selection')
    proof = retain(model, ids, out)
    proof.update(source=source, group=group, match=match, inputs={k: receipt['inputs'][k] for k in files},
                 legacyFaces=sum(sum(r['lod']) for r in selected))
    write(out/'receipt.json', proof)
    return proof


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('sync', type=Path)
    p.add_argument('receipt', type=Path)
    p.add_argument('source')
    p.add_argument('group')
    p.add_argument('match', help='full object name pattern in the given group')
    p.add_argument('out', type=Path, help='new local directory, never an active map')
    args = p.parse_args()
    print(reserve(args.sync, read(args.receipt), args.source, args.group, args.match, args.out))


if __name__ == '__main__':
    main()
