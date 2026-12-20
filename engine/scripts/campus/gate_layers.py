# SPDX-License-Identifier: MIT
"""Verify that narrow joints expose a continuous authored backing layer."""
import argparse
import json
from pathlib import Path
from collections import defaultdict
import numpy as np

from gate_structure import AUTHOR, MODEL, REV, geometry
from gate_fit import bind, read, sha, verify

OUTPUT = Path('src/view/gateLayers.json')


def edge(quad, h, q, side):
    """Interpolate a tilted panel edge. The two triangles can use different WSP grids."""
    lo, hi = quad[:, h].min(), quad[:, h].max()
    a, b = [side(quad[abs(quad[:, h]-x) <= .0021, 1]) for x in (lo, hi)]
    return a+(b-a)*(q-lo)/(hi-lo)


def check_column(backing, skins, axis):
    h = 2-axis
    distances, gaps, cover = [], [], []
    c = np.mean(backing[:, axis])
    for g in (backing, *skins):
        for k in (0, 2):
            a = g[:, k]
            verify(np.all(np.minimum(a-a.min(), a.max()-a) <= .0021), 'Skewed backing or skin')
        verify(np.ptp(g[:, axis]) <= .0021, 'Not parallel')
        verify(np.ptp(g[:, h]) > .9 and np.ptp(g[:, 1]) > .35, 'Narrow cladding')
    for g in skins:
        verify(g[:, h].min() < backing[:, h].min()-.012 and
               g[:, h].max() > backing[:, h].max()+.012, 'Cladding too narrow')
        distances.append(g[:, axis].mean()-c)
    verify(np.ptp(distances) < .003 and min(map(abs, distances)) > .013 and
           max(map(abs, distances)) < .017, 'Ambiguous facing layer')
    # Each course has straight edges. Check both horizontal ends rather
    # than relying on the average area or nominal dimensions at the centre.
    for x in (backing[:, h].min(), backing[:, h].max()):
        lo, hi = edge(backing, h, x, min), edge(backing, h, x, max)
        stack = sorted((edge(g, h, x, min), edge(g, h, x, max)) for g in skins)
        verify(lo <= stack[0][0] < lo+.004 and hi-.09 < stack[-1][1] <= hi,
               'Cladding does not span the core')
        gaps.extend(b[0]-a[1] for a, b in zip(stack, stack[1:]))
        cover.append(sum(b-a for a, b in stack)/(hi-lo))
    verify(min(gaps) > .003 and max(gaps) < .005 and min(cover) > .986,
           'Unverified joints or open course')
    return list(map(abs, distances)), gaps, cover


def compile_layers(upstream, survey):
    atlas = read(Path('content/campus/atlas.json'))
    verify(read(survey/'inputs.json')['rev'] == atlas['source'] == REV, 'Stale upstream revision')
    verify(sha((upstream/MODEL).read_bytes()) == AUTHOR, 'Recheck build_gate')
    t, raw = map(np.concatenate, zip(*geometry(survey)))
    # The 12 seam cores in build_gate are boxes with four caps and eight
    # lateral triangles each. Do not touch the caps, outer stone or carvings.
    ids = [11130+12*j+i for j in range(12) for i in range(8)]
    color = raw['rgb'][:, 0].astype(int) @ np.array([65536, 256, 1])
    lo, hi = t.min(1), t.max(1)
    span = hi-lo
    verify(np.all((color[ids] == 0x6C6555) & (span[ids, 1] > 8)), 'Stale pillar core')
    stone = np.isin(color, [0xD4CAAF, 0xDBCCB3, 0xD6CFBB]) & (span[:, 1] > .35) & (span[:, 1] < 1.52)
    sides = {}
    faces = ids.copy()
    for i in ids[::2]:
        axis = int(np.argmin(span[i]))
        h = 2-axis
        d = abs(lo[:, axis]-lo[i, axis])
        mask = (stone & (d < .018) & (d > .012) & (span[:, axis] < .0001) &
                (abs(hi[:, h]-hi[i, h]-.0155) < .002) & (abs(lo[:, h]-lo[i, h]+.0155) < .002) &
                (hi[:, 1] <= hi[i, 1]+.005) & (lo[:, 1] >= lo[i, 1]-.018))
        skin = np.flatnonzero(mask)
        verify(len(skin) in (12, 14, 16) and np.all(skin[1::2] == skin[::2]+1), 'Unpaired cladding')
        sides[i] = axis, skin[::2]
        faces.extend(skin)
    verify(len(faces) == len(set(faces)) == 768 and np.all(raw['kind'][faces] == 0), 'Unexpected group')
    # Exact matches to all authored corners, kinds and colours are required.
    hits, visible, frames, _ = bind(atlas, raw, t, np.asarray(faces))
    rows = defaultdict(list)
    for i in ids:
        page, chunk, first = hits[i]
        rows[page, chunk].append(first)
    pages = defaultdict(list)
    for key, indices in sorted(rows.items()):
        first, n = min(indices), len(indices)
        verify(sorted(indices) == list(range(first, first+n)), 'Discontiguous core faces')
        pages[key[0]].append([key[1], frames[key][0], first, n])
    def quad(i):
        return np.vstack([visible[i], visible[i+1]])
    metrics = [check_column(quad(i), [quad(k) for k in skin], axis)
               for i, (axis, skin) in sides.items()]
    for name, values in zip(('gap_m', 'joint_m', 'coverage'), zip(*metrics)):
        samples = np.concatenate(values)
        print(name, len(samples), float(samples.min()), float(samples.max()))
    clearance = int(np.floor(round(1000*min(min(m[0]) for m in metrics), 5)))
    return dict(geometry=atlas['geometry']['sha256'], backings=[
        dict(id='gate.pillar.joints', source=REV+':'+MODEL+'#build_gate',
             clearanceMm=clearance, pages=dict(pages))])


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--upstream', type=Path, required=True)
    cli.add_argument('--survey', type=Path, default=Path('local/survey'))
    cli.add_argument('--check', action='store_true')
    args = cli.parse_args()
    result = compile_layers(args.upstream, args.survey)
    if args.check:
        verify(read(OUTPUT) == result, 'Stale pillar backing index')
    else:
        OUTPUT.write_text(json.dumps(result, separators=(',', ':'))+'\n')
