# SPDX-License-Identifier: MIT
"""Rebuild renderer-only road paint transitions on two already signed road skins.

From engine/, see MARKINGS.md. X is the station, Z increases south. No contact
mesh, model, object address or collision height is changed by this compiler.
"""
import argparse
import gzip
import json
import sys
from hashlib import sha256
from pathlib import Path

import numpy as np
import shapely as sh

ENGINE = Path(__file__).resolve().parents[3]
CAMPUS = ENGINE.parent / 'src'
sys.path[:0] = [str(ENGINE / 'scripts/inspection/sitefit'), str(CAMPUS / 'campus/addons'),
                str(CAMPUS / 'districts/taishan/zijing_east'), str(Path(__file__).resolve().parent)]
from fixed import Model, read, require
from fit import Tops
from build_zijing import median

TARGET = ENGINE / 'src/view/grounds/roadMarkings.json'
SPAN = 'zijingspan'
EAST = 'eastapproach'
DIGESTS = {
    SPAN: '9d13e72d1e78883482de6ad5eb2b3ac508a12a295632de11a90342ac68d9e709',
    EAST: 'cd9f40c1829aa73e97ac9cd0ccb89781734647a41075cbddf6e7743d0b3808a7',
}
WHITE = 'taishan-eastapproach.1a1392819d8ecaa7fd37'
YELLOW = 'taishan-eastapproach.bcbde500b4f13a1904ed'


def load(pack, key):
    source = read(ENGINE / 'content/packs' / ('campus.'+pack+'.json'))
    [host] = [e for e in source['entities'] if e.get('view', {}).get('asset') == key]
    path = source['models'][key]
    blob = (ENGINE / 'public' / path).read_bytes()
    row = dict(asset=key, sha256=DIGESTS[key], path=path, origins=[host['p']],
               bytes=len(blob), rawBytes=len(gzip.decompress(blob)))
    return {p.node['name']: p for p in Model(row, ENGINE).parts()}


def road(capture):
    """Only the installed, rendered asphalt of this 3.3 m approach window."""
    meta = read(capture / 'capture.json')
    require(meta.get('authoringWorld') and meta['rect'] == [558.9, 477, 562.2, 485]
            and meta['geometry'] == read(ENGINE / 'content/campus/atlas.json')['geometry']['sha256'],
            'Use the authored east joint survey')
    faces = np.fromfile(capture / 'visible.bin', [('ordinal', '<u4'), ('ink', 'u1', 4), ('p', '<f4', (3, 3))])
    deck, at = [], 0
    for page, chunk, level, fragment, count, size in read(capture / 'visible.json'):
        part = faces[at:at + size]
        at += size
        if level == 0 and np.any(np.all(part['ink'] == [121, 123, 119, 5], axis=1)):
            require(page == '1788d937ae56a7fd' and (chunk, fragment, count) in ((7, 2724, 1301), (8, 4025, 626)),
                    'Changed approach')
            deck.append(part[np.all(part['ink'] == [121, 123, 119, 5], axis=1)])
    mounted = np.concatenate(deck)
    require(at == len(faces) and sha256(mounted.tobytes()).hexdigest() == '6808663262946d848a47dfa6f51c302544f4f33a560a9cf632dfc3dfc90556ae',
            'Changed road triangles. Survey the marking heights again.')
    return mounted['p'].astype(float)


def mix(a, b, t):
    return a + (b-a)*t


def ease(t):
    return t*t*(3-2*t)


def hermite(a, b, da, db, t):
    return mix(a, b, ease(t)) + t*(1-t)*((1-t)*da-t*db)


def phase(left, right):
    """Keep both existing dashes. Match pitch on arrival and departure."""
    x, period, length, width = left
    X, target, end, final = right
    n = round(2*(X-x)/(period+target))
    require(n > 1 and period > length > 0 and target > end > 0, 'Invalid dashed interval')
    prev = x + .5*length
    for i in range(1, n):
        t = i/n
        mid = hermite(x, X, n*period, n*target, t)
        half = mix(length, end, ease(t))*.5
        require(prev < mid-half, 'Overlap in phased markings')
        yield mid-half, mid+half, mix(width, final, ease(t))
        prev = mid+half
    require(prev < X - .5*end, 'Final dash overlaps its successor')


def um(x):
    return np.rint(np.asarray(x)*1e6).astype(int).tolist()


def swatch(p, name):
    start, n, key = next(s for s in p.spans if s[2] == name)
    a = p.attrib('COLOR_0')[p.index[start:start+n]]
    require(np.ptp(a, axis=(0, 1)).max() == 0, 'Mixed paint pigment')
    return np.rint(a[0, 0, :3]*65535).astype(int).tolist()


def endpoint(part, first, stop, right):
    pts = part.positions()[part.index[first:stop]].reshape(-1, 3)
    e = pts[pts[:, 0] == (max if right else min)(pts[:, 0])]
    return e[[e[:, 2].argmin(), e[:, 2].argmax()]]


class Markings:
    """One indexed GLB paint batch. Registered shifts retain source triangles;
    new ribbons identify their actual donor span rather than inventing ordinals."""
    def __init__(self, part, surface):
        self.part, self.surface = part, surface
        self.local = part.local.copy()
        self.world = part.positions()
        self.origin = part.resource.origin
        require(np.allclose(self.local+self.origin, self.world), 'Unexpected paint transform')
        self.new, self.moved = [], {}
        self.plan = dict(asset=part.resource.key, node=part.node['name'], vertices=len(self.local),
                         triangles=len(part.index), moves=[], families=[])

    def place(self, x, z, lift):
        x, z = np.broadcast_arrays(x, z)
        h = self.surface.sample(x, z, -np.inf)
        require(np.isfinite(h).all(), 'Missing source road')
        return np.stack((x, h+lift, z), axis=-1)

    def move(self, ids, xyz):
        for i, v in zip(ids, xyz):
            if np.array_equal(self.world[i], v):
                continue
            require(i not in self.moved, 'Overlapping treatments')
            self.moved[i] = [int(i), *um(self.local[i]), *um(v-self.origin)]
            self.local[i] = (np.array(self.moved[i][4:])*1e-6).astype('<f4')

    def strip(self, name, x, z, width, lift, start=None, end=None, target=None):
        """A pair of boundary samples per station follows the actual road,
        including both endpoint edges. Width and pigment have their own blend."""
        z, width = np.broadcast_arrays(z, width)
        pairs = self.place(x[:, None], z[:, None]+width[:, None]*[-.5, .5], lift)
        if start is not None:
            pairs[0] = start
        if end is not None:
            pairs[-1] = end
        require((np.diff(pairs[:, 0, 0]) > 0).all() and (pairs[:, 1, 2] > pairs[:, 0, 2]).all(),
                'Reversed marking')
        src = self.part
        span = next(s for s in src.spans if s[2] == name)
        family = next((f for f in self.plan['families'] if f['span'] == span), None)
        if not family:
            family = dict(span=span, colour=swatch(src, name), strips=[])
            self.plan['families'].append(family)
        local = pairs-self.origin
        grid = um(local[:, :, (0, 1, 2)].reshape(len(x), 6)[:, [0, 1, 2, 4, 5]])
        family['strips'].append(dict(rows=grid, end=target or family['colour']))
        q = np.asarray(grid, dtype=float)*1e-6
        feet = q[:, [0, 1, 2, 0, 3, 4]].astype('<f4').reshape(-1, 2, 3)+self.origin
        faces = np.concatenate([feet[:-1], feet[1:]], axis=1)
        self.new.extend(faces[:, [[0, 1, 2], [2, 1, 3]]].reshape(-1, 3, 3))

    def check(self):
        self.plan['moves'] = [self.moved[i] for i in sorted(self.moved)]
        faces = self.part.index
        changed = np.isin(faces, list(self.moved)).any(axis=1)
        live = (self.local+self.origin)[faces]
        added = np.concatenate([live[changed], np.array(self.new)])
        # Sample the whole strip, including the four corners and both diagonals.
        weights = np.array([(a, b, 8-a-b) for a in range(9) for b in range(9-a)])/8
        x, y, z = (weights@added).reshape(-1, 3).T
        gap = y-self.surface.sample(x, z, -np.inf)
        print(self.plan['node'], len(self.new), 'new triangles,', len(self.moved), 'moved vertices,',
              'paint clearance mm', np.round([gap.min()*1000, gap.max()*1000], 3))
        require(gap.min() > .003 and gap.max() < .024, 'Unexpected paint separation')
        used = live[~changed]
        lo, hi = added.min(axis=(0, 1)), added.max(axis=(0, 1))
        rest = used[np.all(used.min(axis=1)<=hi, axis=1) & np.all(used.max(axis=1)>=lo, axis=1)]
        patch = sh.polygons(added[:, :, ::2])
        outline = sh.union_all(patch)
        require(abs(sh.area(patch).sum()-outline.area) < 1e-6 and
                outline.intersection(sh.union_all(sh.polygons(rest[:, :, ::2]))).area < 1e-6,
                'Overprinted road marking')
        return self.plan

def transition(x, a, b, z0, z1, dz0, dz1):
    return hermite(z0, z1, (b-a)*dz0, (b-a)*dz1, (x-a)/(b-a))


def west_window(paint):
    # approach.py#paved: 3.20 m single yellow dashes on a 7 m pitch.
    # After the last normal space the bridge becomes double solid yellow.
    src = paint.part
    gap = endpoint(src, 10200, 10520, False)[0, 0] - endpoint(src, 9880, 10200, True)[0, 0]
    a = round(endpoint(src, 10200, 10520, True)[0, 0] + gap, 4)
    require(abs(a-308.4) < .0001, 'Changed approach pitch')
    for side, first, edge in [(1, 8100, 10674), (-1, 8190, 11282)]:
        end = endpoint(src, first, first+90, False)
        x = np.linspace(a, end[0, 0], 17)
        paint.strip('Paint.Amber', x, -median(x)+side*.1385, .115, .009, end=end)
        # Keep the usual 0.25049 m before, 0.270 m after the post.
        start = endpoint(src, edge, edge+608, True)
        x = np.linspace(start[0, 0], 311.1-POST_GAP, 22)
        t = ease((x-x[0])/(x[-1]-x[0]))
        paint.strip('Paint.White', x, -median(x)+side*mix(3.265, 3.264, t),
                    mix(.132, .096, t), .009, start=start)


# deck.py#paint, trellis.py#_foot. Preserve the same interruption at each
# terminal socket as at all other 0.318 m wide concrete feet along the span.
POST_GAP = (555.5-311.1)/82-2.73
FIRST = 555.5+.27
CUT = 559.


def east_window(paint, road_paint):
    src, adjacent = paint.part, road_paint.part
    # Actual spread of both yellow strips after the district installer trimmed
    # the submitted x=556..576 double stripe to begin at the asset boundary.
    band = adjacent.index[1283:1521]
    original = road_paint.world[np.unique(band)]
    ink = original[original[:, 0] == CUT]
    ink = ink[ink[:, 2].argsort()].reshape(2, 2, 3)
    require(np.allclose(ink[:, :, 2], [[480.8064, 480.9264], [481.0864, 481.2064]], atol=.00001, rtol=0),
            'Changed double amber section')
    slope = median(0)-median(1)
    next_x = original[original[:, 0] > CUT, 0].min()
    direction = (original[original[:, 0] == next_x, 2].mean()-ink[:, :, 2].mean())/(next_x-CUT)
    require(abs(direction) < .05, 'Ambiguous approach tangent')
    a = endpoint(src, 0, 281, True)[0, 0]

    def axis(x):
        return transition(x, a, CUT, -median(a), ink[:, :, 2].mean(), slope, direction)

    for side, first, last in [(-1, 281, 562), (1, 0, 281)]:
        start = endpoint(src, first, last, True)
        x = np.linspace(a, CUT, 24)
        t = ease((x-a)/(CUT-a))
        paint.strip('Paint.Amber', x, axis(x)+side*mix(.1385, .14, t),
                    mix(.115, .12, t), .009, start=start, end=ink[(side+1)//2],
                    target=swatch(adjacent, YELLOW))

    # The district white line clears its asphalt, but the shared edge of
    # Deck.Cycle is higher. Only the two authored southern end vertices move.
    south = adjacent.index[859:1033]
    ids = np.unique(south)
    ids = ids[road_paint.world[ids, 0] == CUT]
    ids = ids[road_paint.world[ids, 2].argsort()]
    require(len(ids) == 2, 'Changed south edge joint')
    end = road_paint.world[ids].copy()
    end[:, 1] = np.maximum(end[:, 1], paint.place(end[:, 0], end[:, 2], .0045)[:, 1])
    road_paint.move(ids, end)
    x = np.linspace(FIRST, CUT, 22)
    t = ease((x-FIRST)/(CUT-FIRST))
    paint.strip('Paint.White', x, mix(-median(x)+3.264, end[:, 2].mean(), t),
                mix(.096, .15, t), .009, end=end, target=swatch(adjacent, WHITE))

    # At the north exit the amber line denotes the separate cycle strip.
    # Retain it and both sets of road lettering. It starts just outside the
    # concrete socket and converts to the district's white line at the joint.
    north = endpoint(adjacent, 576, 796, False)
    ids = np.unique(src.index[562:610])
    old = paint.world[ids]
    x, _, z = old.T
    u = (x-a)/(CUT-a)
    fraction = (z+median(x)+3.56)/.13
    require(abs(fraction.clip(0, 1)-fraction).max() < .0003, 'Changed cycle strip')
    x = mix(FIRST, CUT, u)
    z = mix(-median(x)-3.264, north[:, 2].mean(), ease(u)) + (fraction-.5)*mix(.13, .15, ease(u))
    new = paint.place(x, z, .011)
    mask = x == CUT
    new[mask] = mix(north[0], north[1], fraction[mask, None].clip(0, 1))
    paint.move(ids, new)

    # The five original white dashes are alongside, never under, the yellow
    # pair. Retain every longitudinal station, width, gap and original face.
    ids = np.unique(src.index[1118:1138])
    x, _, z = paint.world[ids].T
    d = z+median(x)
    require(np.max(np.minimum(abs(d-.107), abs(d-.32))) < .00005, 'Changed dash width')
    paint.move(ids, paint.place(x, axis(x)+.34+d-.2135, .011))

    # street_furniture.py#build_road_markings separates these white blocks
    # from crossings, slow-down markings and speed tables. Match both phases.
    yellow = sh.union_all(sh.polygons(road_paint.world[band][:, :, ::2]))
    def guide(x):
        section = sh.intersection(yellow, sh.LineString([(x,480.), (x,482.)]))
        require(abs(section.length-.24) < .001, 'Lost one yellow line')
        return (section.bounds[1]+section.bounds[3])/2

    for start, end, width in phase((558.6085, .72, .397, .213), (562.275, 1.1, .55, .25)):
        x = np.linspace(start, end, 3)
        road_paint.strip(WHITE, x, np.array([guide(v) for v in x])+.34, width, .012)


def compile_plan(capture):
    bridge = load('zijing', SPAN)
    east = load('eastapproach', EAST)
    beds = [road(capture)]
    for name in ['zijing_0_mineral', 'zijing_3_mineral']:
        part = bridge[name]
        for first, count, key in part.spans:
            if key in ('Deck.Asphalt', 'Deck.Cycle', 'Approach.Asphalt'):
                triangles = part.positions()[part.index[first:first+count]]
                x = triangles[:, :, 0]
                beds.append(triangles[((x.max(1)>=306.99) & (x.min(1)<=312)) | (x.max(1)>=555)])
    surface = Tops(np.concatenate(beds))
    west = Markings(bridge['zijing_0_paint'], surface)
    deck = Markings(bridge['zijing_3_paint'], surface)
    approach = Markings(east['eastapproach_0_paint'], surface)
    west_window(west)
    east_window(deck, approach)
    return dict(assets=DIGESTS, parts=[p.check() for p in (west, deck, approach)])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--capture', type=Path, required=True)
    parser.add_argument('--out', type=Path)
    args = parser.parse_args()
    payload = json.dumps(compile_plan(args.capture), separators=(',', ':'), allow_nan=False).encode()+b'\n'
    if args.out:
        args.out.write_bytes(payload)
    else:
        require(TARGET.read_bytes() == payload, 'Stale road marking plan')
    print(len(payload), 'bytes', sha256(payload).hexdigest())
