# SPDX-License-Identifier: GPL-3.0-only
"""Retire only old roof louvres whose caps belong to the replaced shell.

R74 split the horizontal casing (ground) and the slats and clips (walls).
The latter are absent from the ownership table. Each of the two end clips
and six tilted slats can be reconstructed from the FIRST ordered triangle
of the original lid. The lid, slab and contacts stay with their normal owner.
"""
from hashlib import sha256
import json

import numpy as np
from scipy.spatial import cKDTree

from common import binary
from inspection.shells import scene_frames
from .source import require

# engine/content/campus/upstream.json: web/source/web/assets/walls.bin.gz
_REVISION = 'd6991615be2ba2b407329827e34f15ae2f6de513'
_WALLS = 'e6a3a09b4fed21b5ddfc4a536fcfc4c1aa00f4a91dbc9eb27bf63c708adc1ec5'
_CAP, _CLIP, _BLADE = 0x48545400, 0xaeb2b200, 0x9fa9a700
# Original mm detail export followed by WSP rounding (up to 2 mm lattice).
_TOL = .002001
# parcel, global lid triangles, raw (wall group, global triangle, count),
# total unassigned visual faces, seal over the original WSP lineage and XYZ.
_REVIEW = {
    'HS-029': ('875393863', (289329,),
               ((39, 68947, 16),), 16,
               '1f3c3dbf479d4b4c67243697bb2e586e6b9f666d2796d4713f2750152693f0c4'),
    'HS-030': ('693341414', (532638,),
               ((110, 191483, 16),), 16,
               '41b227ac4e1973b0f779551b24e613691c9e6ca4350d8fc1b31cfa25386f983b'),
    'HS-031': ('614119192', (621990,),
               ((139, 218494, 16),), 16,
               '33597a32addbc0e62fd57792141765d58c63ab3c18aabfe92cc4cf532e54f1ba'),
    'HS-032': ('614119186', (3874359, 3874697),
               ((162, 234635, 32),), 32,
               '4257cfffc264200bdda575efe368c35ab040cd9d32f74fbb98b61480ddc4f356'),
    'HS-037': ('8504759', (741050, 741052),
               ((188, 258349, 16), (189, 260096, 16)), 32,
               '5fdfabb1d95bebad103d5b3ef3ed21b629c37b63b5ed80a6431c9c0143387df8'),
    'HS-042': ('362332924', (273434, 274223, 3181014),
               ((40, 69404, 48),), 48,
               'dfde84060c88ccd900007882e3c8ccf3b8afd73a36de3adff7537e1dceb4821b'),
    'HS-053': ('613986268', (),
               (), 0,
               '425d49f89f747d3c0c9b730c86c5db22f1ee9492d8d6186002e1334ec7b1941d'),
    'HS-058': ('1065818652', (184657, 184659, 184661, 3028036),
               ((8, 14659, 16), (9, 15129, 8), (9, 15141, 24), (16, 31153, 4), (16, 31161, 12)), 64,
               '4ab143fc882de8c36a104962147343b1e495af21abdb9613e06966b30d9afd14'),
    'LS-017': ('875393865', (),
               (), 0,
               '694b89983f35aa6134b802ea382b12651abdcaad193ac2262d69ec7ad8a864e0'),
    'LS-027': ('613986253', (860148, 862911),
               ((190, 263844, 18), (206, 289431, 14)), 32,
               'b9911f3344923252e12c85b81b1cdbccc25a5ccc3230fcfb4d546b98e2c49041'),
    'QB-004': ('969710193', (2844368, 2844370, 2905504),
               ((651, 1117359, 32), (659, 1129377, 4), (659, 1129393, 12)), 48,
               'ddc4d58efbf17b1ed8cb2f373a8da71fe83807241e919584db81ba65068ebcb1'),
    'QB-005': ('969710172', (2831727, 6334061, 6337421),
               ((627, 1053897, 16), (640, 1080904, 32)), 48,
               'ae2fb6d65d52d43285279b30b4587f69c436848ce8dd7e1bece6d14abcf31f1b'),
    'QB-006': ('969710171', (2831784, 2831786),
               ((641, 1084505, 8), (641, 1084537, 24)), 32,
               '0210df84ba94b8fea22c8958930bfce86fea09564133c1f38f6bc6b0bc20ceef'),
    'QB-007': ('969710170', (2827403, 2827404),
               ((641, 1084497, 8), (641, 1084513, 24)), 32,
               '9882d25d42649e2d9f2d3d2c0c6229b62930055e0767fb9f89a4ea4308516be1'),
    'QB-008': ('969710184', (2638418,),
               ((602, 998772, 4), (602, 998790, 12)), 16,
               '86321bafaca7f3099a71454b2fc073512aff1f61fa47f753e7eefd55e03d52dd'),
    'QB-020': ('1091015028', (),
               (), 0,
               'c7dc0a854f0fc7188b30dcec13a60d9de360a5ded04b3429e6726b910e52bcef'),
    'QN-006': ('205491391', (2505093, 2509011),
               ((572, 947421, 32),), 32,
               '7032fc40ebc45036b0a594e42a984fcdac4e36e61c555a08df545b645ff3eb00'),
    'SS-003': ('1005782929', (1815535, 1815537, 1821577, 5225442),
               ((482, 793889, 32), (488, 802401, 2), (489, 803620, 30)), 64,
               'fcc37f03f76a3b4f992bde9c03fdce3eee4a72c652420deabbb5a3ffb69af48f'),
    'TS-007': ('205495147', (),
               (), 0,
               '8132ccd15baebc8e7ae43c24b00d01a86ec034f8209959ff3ddff96d99f0298d'),
    'YS-002': ('400487949', (1804331, 1804332, 1804361),
               ((491, 806545, 32), (500, 820329, 16)), 48,
               '7c58fc5912bc7f28b723a559344645dd81c5aa4cf3ab4bc94f65135ba1db2f1e'),
    'YS-008': ('613936879', (1253658, 1448535, 1448537),
               ((386, 603412, 16), (412, 663403, 4), (412, 663413, 12), (413, 665354, 16)), 48,
               'bf5f6f5e17827bc1d7026acc14771ed7dda8381d2f8f7ff050d6d16178e037f4'),
}


def _rack(t):
    # Work with the two actual edges, not an idealised orthogonal rectangle.
    # The lid corners were already quantised to a 10 cm horizontal grid.
    a, b, c = t
    u, v = b-a, c-b

    def panel(x, right, z, far, low, high):
        p = [a+u*r+v*s+[0,h,0] for r,s,h in
             ((x,z,low), (right,z,high), (right,far,high), (x,far,low))]
        return np.asarray(p)[[[0,1,2],[0,2,3]]]

    return np.concatenate([
        panel(.01, .99, 0, .085, .055, .055),
        panel(.01, .99, .915, 1, .055, .055),
        *(panel(.125+.15*j, .159+.15*j, .088, .912, .038, .105) for j in range(6))
    ])


def _rows(survey, include, paints):
    first = byte = 0
    for page in survey.wsp['pages']:
        n, size = page[3], page[10]
        if include(first, page):
            block = binary(dict(pages=[page]), survey.buffer[byte:byte+size])
            start = first
            for chunk, (_, q, c, step, rgb, ink) in enumerate(scene_frames(block)):
                keys = np.ascontiguousarray(np.column_stack((rgb[:, 0],ink))).view('>u4').ravel()
                for j in np.flatnonzero(np.isin(keys,paints)):
                    row = (start+int(j), page[0], page[11], chunk, int(j), int(keys[j]))
                    yield row, q[j]*step+c
                start += len(q)
            require(start == first+n, 'Truncated WSP page')
        byte += size
        first += n


def _find(survey, parcel, lids):
    # Address the original plate triangles before any placements or drops.
    own = survey.owners
    host = 'campus.plot.'+parcel
    by_host = [k for k in own.owned.get(host, ()) if own.parts[k][1:3] == ['roof','ground']]
    start, count, owner = own.channels['mesh']
    bound = np.asarray(lids, dtype=np.int64)
    at = np.searchsorted(start, bound, side='right')-1
    require(len(set(lids)) == len(bound) and (at >= 0).all() and
            (bound < start[at]+count[at]).all() and np.isin(owner[at],by_host).all(),
            'Roof cap ownership changed: '+host)

    def source(first, page):
        return np.any((first <= bound) & (bound < first+page[3]))

    caps = [(r,p) for r,p in _rows(survey,source,[_CAP]) if r[0] in lids]
    require(tuple(r[0] for r,p in caps) == lids, 'Missing original caps: '+host)
    if not caps:
        return [], []
    wanted = np.vstack([_rack(p) for r,p in caps])
    lo, hi = wanted.min((0,1))-_TOL, wanted.max((0,1))+_TOL

    def near(first, page):
        # Broad phase only. A nearby wall or a patch of like-coloured roof
        # never substitutes for a specific complete set of authored corners.
        return page[4] <= hi[0] and page[6] <= hi[2] and page[7] >= lo[0] and page[9] >= lo[2]

    choices = list(_rows(survey,near,[_CLIP,_BLADE]))
    require(choices, 'No old service panels: '+host)
    tree = cKDTree(np.asarray([p for r,p in choices]).reshape(-1,9))
    rings = tree.query_ball_point(wanted.reshape(-1,9), _TOL, p=np.inf)
    selected = []
    for k, around in enumerate(rings):
        key = _CLIP if k%16 < 4 else _BLADE
        hits = [choices[i] for i in around if choices[i][0][-1] == key]
        require(len(hits) == 1, f'{host} cap {lids[k//16]} panel {k%16}: {len(hits)} matches')
        selected.append(hits[0])

    # Do not double-retire owned faces, even of this parcel. No collision
    # triangle is associated with a thin grille.
    ids = np.asarray([r[0] for r,p in selected], dtype=np.int64)
    at = np.searchsorted(start, ids, side='right')-1
    require(len(np.unique(ids)) == len(ids) and not np.any((at >= 0) & (ids < start[at]+count[at])),
            'Claimed or repeated service detail: '+host)
    return caps, selected


def _seal(code, parcel, spans, caps, selected):
    # Include the parent, raster page, source face, ordered triangle and
    # original wall occurrences. Do not depend on any mutable relief layer.
    rows = [[r, np.rint(p*1e6).astype(np.int64).tolist()] for r,p in caps+selected]
    data = [_REVISION, _WALLS, code, parcel, spans, rows]
    return sha256(json.dumps(data, separators=(',',':')).encode()).hexdigest()


def equipment(survey, spec):
    """Sorted original WSP face IDs only. Run before survey.mount()."""
    code, parcel = spec['id'], spec['parcel']
    if code not in _REVIEW:
        require(all(r[0] != parcel for r in _REVIEW.values()), 'Unrecognised equipment site')
        return np.empty(0, dtype=np.int64)
    key, lids, spans, total, seal = _REVIEW[code]
    require(parcel == key and survey.atlas['source'] == _REVISION,
            'Wrong legacy equipment source: '+code)
    caps, selected = _find(survey, parcel, lids)
    require(sum(n for _,_,n in spans) == total == len(selected) == len(lids)*16 and
            seal == _seal(code, parcel, spans, caps, selected), 'Review old roof fittings: '+code)
    return np.sort(np.asarray([r[0] for r,p in selected], dtype=np.int64))



def art_layer(survey):
    """Reuse the original art24 overlay without changing its saved world key."""
    from .landing import installed
    header, _ = installed("campus/art24.bin.gz")
    ref, = (r for r in survey.atlas["layers"] if r["path"] == "campus/art24.bin.gz")
    placement, = header["placements"]
    require(ref["sha256"] == "8cfe578ee088f0b1d5ff86d76ff87dfb6d64b17c051114782f9d6652c8616576"
            and placement["site"] == "history-art-college-24"
            and placement["sha256"] == header["models"]["art24"], "Review Art College roof parent")
    ids = equipment(survey, dict(id="LS-027", parcel="613986253"))
    contact = survey.owners.claims("campus.plot.613986253", "contact")
    # Retain only the resolved render spans. There is no new physical layer.
    cut = survey.mount("613986253", placement["site"], placement, ids, contact, {}, [])
    spans = [dict(page=r["page"], chunk=r["chunk"], fragment=r["fragment"],
                  faces=r["faces"], first=first, n=n)
             for r in cut["render"] for first, n in r["drop"]]
    require(sum(r["n"] for r in spans) == 32, "Incomplete art college ventilation units")
    return dict(layer=ref["sha256"], geometry=header["geometry"], model=placement["sha256"], spans=spans)
