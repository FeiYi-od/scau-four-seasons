# SPDX-License-Identifier: MIT
"""Approved source boundaries. The R63 shops replaced the old B56 stalls."""
from dataclasses import dataclass
import re

import numpy as np
from fast_simplification import simplify
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components

from roster import areas
from seams import rear_join, dining_windows, wing, cap

# The installation is in metres, in the original R74.4 frame. A single
# district offset would lift the corner by 2.591 m relative to its podium.
SHIFT = {'SouthB': -9.23888748168945, 'green63': -9.23888748168945,
         'corner63': -11.82987773895}
WINDOW = (-380, 25, -282, 160)


@dataclass(frozen=True)
class Set:
    key: str
    host: str
    source: str
    rows: tuple
    metres: int

    @property
    def shift(self):
        return SHIFT['corner63' if self.host == MARKET else self.source]


def span(first, last, omit=()):
    return tuple(i for i in range(first, last+1) if i not in omit)


GREEN = 'campus.plot.317102400'
MARKET = 'campus.plot.205503559'
# These are object ordinals in fingerprinted, read-only Blender extracts.
# They are never face ordinals in an unrelated or later Blender file.
SETS = (
    Set('west', GREEN, 'SouthB', span(46, 53)+span(56, 83), 8),
    # Ground, approaches, aprons, vegetation and superseded frontages are
    # separate contributions. No ground data, car park or proxy landscape.
    Set('porch', GREEN, 'green63', (2, 3)+span(5, 20)+span(24, 43), 42),
    Set('deli', GREEN, 'green63', span(44, 93), 25),
    Set('arcade', GREEN, 'green63', span(95, 113)+span(159, 171), 24),
    Set('fruit', GREEN, 'green63', span(114, 144), 19),
    Set('pastry', GREEN, 'green63', span(145, 158), 19),
    # 03.3, 04.3, 05.4 are shop steps; 06 and 07 are the terrain batch.
    Set('join', MARKET, 'SouthB', (86,), 87),
    Set('wing', MARKET, 'SouthB', (86, 88, 89, 90, 91, 92, 101, 102, 103, 104, 105), 110),
    Set('curve', MARKET, 'corner63', span(1, 23)+(32, 40, 41, 42, 43, 44), 53),
    Set('shelves', MARKET, 'corner63', span(25, 31)+span(33, 39, (35,))+span(46, 50), 23),
    Set('colonnade', MARKET, 'corner63', span(64, 101), 45),
)
# Glazed display cases, flexible shop strips and plastics should never
# become an opaque proxy. Opaque painted walls and false doors stay solid.
GLAZE = {'SouthB': {161}, 'green63': {81, 102, 114}, 'corner63': {47, 68}}
LIT = {'SouthB': {159}, 'green63': {83, 93}, 'corner63': {56, 69, 89}}


def treatment(a, i, material):
    if a.name == 'SouthB' and i in (88, 89, 102) and material in (179, 183, 184, 185, 187):
        return 'window'
    if a.name == 'SouthB' and i == 53 and material == 136:
        return 'window'
    if material in GLAZE[a.name]:
        return 'glass'
    if material in LIT[a.name] or (a.name == 'green63' and i == 19):
        return 'lit'
    return 'paint'


def front(t, m, axis):
    """Planar lettering retains complete counterforms and the front surface."""
    n = np.cross(t[:, 1]-t[:, 0], t[:, 2]-t[:, 0])
    dot = n @ (axis/np.linalg.norm(axis))
    length = np.linalg.norm(n, axis=1)
    keep = dot > .998*length
    if not keep.any():
        keep = dot < -.998*length
    return t[keep], m[keep]


def tile_faces(a, i, v, f, t):
    """Coated source tiles keep both broad sides, never unrelated small parts."""
    if not (a.name == 'green63' and i in (8, 10)
            or a.name == 'corner63' and i in (1, 2, 12, 17, 65, 66, 67, 68, 69, 70, 71,
                                             72, 73, 74, 75, 76, 77, 78, 79, 80,
                                             92, 93, 94, 95, 96, 97, 100)):
        return np.ones(len(f), dtype=bool)
    graph = csr_matrix((np.ones(f.size, 'u1'), (f.ravel(), f[:, [1, 2, 0]].ravel())),
                       shape=(len(v), len(v)))
    _, ids = connected_components(graph, directed=False)
    groups = ids[f[:, 0]]
    counts = np.bincount(groups)
    boxes = np.flatnonzero(counts == 12)
    order = np.argsort(groups, kind='stable')
    starts = np.cumsum(counts)-counts
    faces = order[starts[boxes, None]+np.arange(12)]
    area = areas(t)[faces]
    rank = np.argsort(-area, kind='stable')
    ordered = np.take_along_axis(area, rank, axis=1)
    # Only very thin solid veneers. Require two full pairs of matching
    # broad triangles, with four narrow edges. Exclude trims and pipes.
    eligible = ((ordered[:, 0] < .025) & (ordered[:, 3] > ordered[:, 0]*.98)
                & (ordered[:, 4] < ordered[:, 3]*.29))
    discard = np.take_along_axis(faces, rank, axis=1)[eligible, 4:]
    keep = np.ones(len(f), dtype=bool)
    keep[discard] = False
    if not np.array_equal(np.unique(groups[keep]), np.unique(groups)):
        raise ValueError('Whole subassembly removed')
    return keep


def recover(a, i, observed, survey, key):
    """Return genuine additions only, plus exact masks where a proxy changes."""
    group, name, _, matrix, kind = a.items[i]
    v, f, m = a.mesh(i)
    t = v[f]
    shift = SHIFT[a.name]
    if key == 'wing':
        t, m, move = wing(t, m, i)
        if i == 86:
            t, m = cap(t, m, SHIFT['corner63'])
        return t, m, move
    if group == 'green' and i == 53:
        return dining_windows(t, m, shift)
    if group == 'market' and i == 86:
        return rear_join(t, m, observed, survey, SHIFT['corner63'])
    move = set()
    glass = np.isin(m, list(GLAZE[a.name]))
    compact = (group == 'corner' and re.search('门头|侧楣字|银行|实体字', name)
               or group == 'green63' and kind == 'FONT' and re.search('奇康店|烧腊导牌|华农大校园超市|西点屋', name))
    if compact:
        # Reproduce the legacy simplifier only to address the proxy for
        # retirement. It never supplies vertices to the replacement.
        aim = 2400 if group == 'corner' else 1100
        w, idx = simplify(v, f.copy(), target_count=aim, agg=5)
        if len(idx) != observed:
            raise ValueError(f'Stale legacy simplifier for {name}')
        move = survey.locate(w[idx], shift, .026 if a.name == 'corner63' and i == 32 else .0027)
        if not move:
            raise ValueError(f'No fallback found for {name}')
    else:
        keep = tile_faces(a, i, v, f, t)
        # The old filter is replayed for set subtraction, not used as a
        # quality criterion. The union includes the whole source object.
        cutoff = {'corner': .016, 'green63': .015, 'green': .069}[group]
        old = areas(t) >= cutoff if observed else np.zeros(len(t), dtype=bool)
        if int(old.sum()) != observed:
            raise ValueError(f'Stale coverage for {name}: {old.sum()} != {observed}')
        if (glass & old).any():
            # The legacy wall has independently graded panels at the bend.
            # Require a one-to-one count even across the 15 mm drift.
            move = survey.locate(t[glass & old], shift, .016)
            kinds = {6 if '玻璃' in a.paint(j)[0] else 0 for j in np.unique(m[glass & old])}
            if any(survey.inks[j, 3] not in kinds for j in move):
                raise ValueError(f'Unexpected glass palette for {name}')
            if len(move) != int((glass & old).sum()):
                raise ValueError(f'Glazing changed at {name}: {len(move)} != {(glass & old).sum()}')
        keep &= ~old | glass
        t, m = t[keep], m[keep]
    if kind == 'FONT' and len(t):
        t, m = front(t, m, np.asarray(matrix)[:, 2])
    if group == 'green' and (46 <= i <= 51 or 60 <= i <= 77):
        t, m = front(t, m, np.array([-1., 0., 0.]))
    return t, m, move
