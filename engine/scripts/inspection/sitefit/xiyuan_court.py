# SPDX-License-Identifier: GPL-3.0-only
"""Keep the Xiyuan court's complementary terrain fragments with their L0 source.

From engine/ in a fresh task directory:
  node --import tsx scripts/inspection/sitefit/capture.ts "$out/site" -1196 -425 -1159 -405 .25 --authoring
  python3 -B scripts/inspection/sitefit/xiyuan_court.py "$out/site" "$out/court.json"
  cmp "$out/court.json" src/view/grounds/xiyuanCourt.json
"""
import argparse
import json
from pathlib import Path

import numpy as np

from detail_spans import payload
from section import Section

HOST, BANK = 'eae1f3c59df19bc3', '71e29a91ebbbfa2b'
WEST, EAST = 'f840a0ae77a85e24', 'edce2b4170fa0420'
GRASS, STONE = 0x99b76104, 0xb5ad9900


def build(folder):
    scene = Section(folder)
    frames = json.loads((folder/'fragment-frames.json').read_bytes())
    assert frames['geometry'] == scene.meta['geometry']
    p = np.rint(scene.tris['p'].astype('d') * 2000) / 2000
    ink = scene.tris['ink'].copy().view('>u4').ravel()
    blocks = {(row[0], row[1]): i for i, row in enumerate(scene.scene)}

    def run(page, chunk, start, count):
        block = blocks[page, chunk]
        indices = np.flatnonzero((scene.si == block) & (scene.tris['face'] >= start)
                                 & (scene.tris['face'] < start+count))
        assert np.array_equal(scene.tris['face'][indices], np.arange(start, start+count))
        return indices

    # Preserve only this sloping turf strip, its small east tips and the one
    # triangle that closes the last paving tile. No vertical walls or grates.
    west = run(BANK, 15, 981, 16)
    tip = run(WEST, 48, 14, 4)
    ids = np.sort(np.concatenate([west, tip, run(WEST, 47, 0, 1),
                                  run(EAST, 4, 0, 1), run(EAST, 8, 0, 3)]))
    assert np.count_nonzero(ink[ids] == GRASS) == 24
    assert np.flatnonzero(ink[ids] == STONE).size == 1 and ink[run(EAST, 8, 2, 1)[0]] == STONE
    low = p[run(HOST, 19, 299, 1)[0]]
    assert np.array_equal(p[west[1], [0, 2]], low[[2, 0]])
    assert np.array_equal(p[tip[0], 0], low[2]) and np.array_equal(p[tip[1], 2], low[2])
    a, b, c = p[ids].transpose(1, 0, 2)
    assert np.all(np.cross(b-a, c-a)[:, 1] > 0)
    pages, palette = [], [GRASS, STONE]
    batch = payload(scene, frames['frames'], ids, blocks[HOST, 19], palette, pages,
                    np.zeros((len(p), 3), dtype=int), p)
    return dict(geometry=frames['geometry'], palette=palette, pages=pages, hosts=[batch])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('capture', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    args.output.write_text(json.dumps(build(args.capture), separators=(',', ':'))+'\n')
