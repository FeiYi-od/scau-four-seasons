# SPDX-License-Identifier: GPL-3.0-only
"""Match the immutable WSP against a fresh build of the historic hall."""
import json
import sys
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
from windows import openings, lights
from portico import portico

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'sitefit'))
from section import Section

CLAY = ('8c482e', 'a55332', 'ae5934', '995335', 'ba6a40', 'a95d3b',
        '8d5641', 'a5502e', 'af6643', '733f30', 'b77a56', '915b46')
BODY = 'b76e50'
MORTAR = '827161'


def runs(ids):
    """Keep native face ordinals even for a fragment split by another layer."""
    ids = np.sort(ids)
    if not len(ids):
        return []
    blocks = np.split(ids, np.flatnonzero(np.diff(ids) != 1)+1)
    return [n for b in blocks for n in (int(b[0]), len(b))]


def closest(points, candidates, frames):
    """Assign each pair to the closest actual coarse source triangle in 3D.

    Use distance to a triangle, not to its centroid. Some of the compressed
    WSP faces reach across most of the width of a wing.
    """
    a, b, c = candidates.transpose(1, 0, 2)
    dot = lambda a, b: np.einsum('...i,...i->...', a, b)
    n = np.cross(b-a, c-a)
    norm = np.maximum(dot(n, n), 1.e-24)
    result, error = [], []
    for start in range(0, len(points), 48):
        cells = points[start:start+48]
        q = cells.mean(1)[:, None, :]
        planar = dot(q-a, n)**2/norm
        edge = np.full_like(planar, np.inf)
        inside = np.ones_like(edge, dtype=bool)
        for u, v in ((a, b), (b, c), (c, a)):
            along = v-u
            f = np.clip(dot(q-u, along)/np.maximum(1.e-24, dot(along, along)), 0, 1)
            offset = q-u-along*f[:, :, None]
            edge = np.minimum(edge, dot(offset, offset))
            inside &= dot(q-u, np.cross(n, along)) >= 0
        distance = np.where(inside & (norm > 1.e-16), planar, edge)
        # The WSP uses a signed short about a per-fragment integer origin.
        fits = np.maximum(abs(cells.min(1)[:, None, :]-frames[:, 1:4]),
                          abs(cells.max(1)[:, None, :]-frames[:, 1:4]))
        distance[np.max(fits, axis=2) > 32767*frames[:, 4]] = np.inf
        result.extend(distance.argmin(1))
        error.extend(np.sqrt(distance.min(1)))
    return np.array(result), np.array(error)


def fit(folder, source, panels):
    scene = Section(folder)
    frames = json.loads((folder/'fragment-frames.json').read_bytes())['frames']
    block = scene.si
    face = scene.tris['face']
    points = scene.tris['p'].astype('d')
    ink = scene.tris['ink']
    bands = np.array([row[2] for row in scene.scene])[block]
    ox, oy, oz = panels['origin']
    x, y, yaw = source['anchor']
    assert (ox, oz) == (x, -y)
    east, south = panels['east'], panels['south']
    assert abs(east-np.cos(np.deg2rad(yaw))) < 1.e-8 and abs(south+np.sin(np.deg2rad(yaw))) < 1.e-8
    u = east*(points[:, :, 0]-ox)+south*(points[:, :, 2]-oz)
    v = south*(points[:, :, 0]-ox)-east*(points[:, :, 2]-oz)
    local = np.stack([u, v, points[:, :, 1]-oy], axis=2)
    def select(*values):
        return np.isin(ink.copy().view('>u4').ravel(), [int(k, 16) for k in values])
    def error(ids, key):
        xyz = local[ids].reshape(-1, 3)
        tree = cKDTree(source[key])
        return tree.query(xyz, distance_upper_bound=.060)[0].reshape(-1, 3)

    # Only the historic24 ceramic materials. Verify every corner against the
    # source object and distinguish the intact ridge rolls, beasts and finials.
    ceramic = select('34614802', '204c3b02', '3e644902', '29554802')
    roof = np.flatnonzero(ceramic & (abs(u).max(1) < 48) & (abs(v).max(1) < 21))
    tile = error(roof, 'tiles').max(1)
    fitting = error(roof, 'fittings').max(1)
    lap = error(roof, 'laps').max(1)
    skin, kept = tile < .011, fitting < .011
    assert not np.any(skin & kept)
    # historic24 overlaps are 35 mm long, with a 13 mm upstand. The web
    # decimator merges their three stations. Never consume a ridge to fill
    # a gap in a strip, even where a roll end is very close to a lap.
    joint = ~skin & ~kept & (lap < np.hypot(.035, .013)+.001)
    assert np.all(skin | kept | joint)
    assert np.all(ink[roof[joint], 0] != 0x34)

    # The 26 west porch inlay lies only 0.85 mm ahead of the original wall.
    # The simplifier retains a subset of individual brick fragments. Require
    # at least a complete edge attributable to the original 8518-brick object.
    brick = np.flatnonzero(select(*(code+'00' for code in CLAY)) &
                           (abs(u).max(1) <= 9.89) & (np.sort(abs(v+1.466), axis=1)[:, 1] <= .002))
    assert len(brick) == 4998
    assert np.all(np.sort(error(brick, 'clay'), axis=1)[:, 1] < .0021)
    mortar = np.flatnonzero(select(MORTAR+'00') & (abs(v+1.46685).max(1) < .001))
    wall = np.flatnonzero(select(BODY+'00') & (abs(v+1.466).max(1) < .003))
    assert len(mortar) == len(wall) == 2
    assert np.allclose(np.sort(abs(u[mortar])), 9.88, atol=.001)
    assert np.allclose(np.sort(abs(u[wall])), 21.36, atol=.006)

    # A single all-distance skin per cover. Neither the middle band nor
    # the proximity band may own a necessary piece of its silhouette.
    clay = np.r_[brick, mortar]
    curtains = np.flatnonzero(select('777f7300', 'a39b8900') &
                              (abs(u).max(1) < 45) & (abs(v).max(1) < 19))
    assert np.bincount(bands[curtains]).tolist() == [107, 2159, 253]
    assert error(curtains, 'cloth').max() < .0022
    remove = np.r_[roof[skin | joint], clay, curtains]
    native = roof[skin & (bands[roof] == 0)]
    quads = np.array([row['corners'] for row in panels['panels']])
    parents, deviations = closest(quads, points[native], np.array(frames)[block[native]])
    assert np.isfinite(deviations).all()
    owners = native[parents]
    # The six outer backings pierce the long sloping edges. Check each
    # of the three nested panels against all three source corners.
    surfaces = {s: np.flatnonzero(select(s+'00') & (bands == 0))
                for s in ['d9b686', 'e0d8c8', '994f34']}
    gables = []
    for i, panel in enumerate(panels['panels']):
        if 'gable' not in panel:
            continue
        backings = surfaces[panel['facing']]
        q = np.array(panel['gable'])
        delta = np.linalg.norm(points[backings]-q, axis=2)
        matched = backings[delta.max(1) < .012]
        assert len(matched) == 1
        owners[i] = matched[0]
        gables.append(matched[0])
    assert len(set(gables)) == 18
    remove = np.r_[remove, np.unique(gables)]
    def coarse(pigment):
        return np.flatnonzero(select(pigment) & (bands == 0))
    bays, edges, gaps, styles, cuts, door = openings(scene, source, local, coarse(BODY+'00'), coarse('3c535906'),
                                        coarse('39262100'), coarse('a9c4c200'))
    assert sum(len(set(f[::5])) for f in bays.values()) == 36
    assert set(styles) <= set(bays)
    assert np.min(gaps) > 0
    cells = np.flatnonzero(select('52696e06', 'a9c4c200') & (bands == 1))
    overhead = np.flatnonzero(select('30333106', '25282d06', '38332f06', '3e403e06',
                                     '67574a06', '4e493d06') & (bands == 1))
    panes = lights(scene, source, local, cells, cuts, door, overhead)
    result = {}
    for k in np.unique(np.r_[block[remove], block[wall], list(bays), list(panes)]):
        key, chunk, band, _, total, _ = scene.scene[k]
        replaced = face[remove[block[remove] == k]]
        paint = face[wall[block[wall] == k]]
        pairs = [n for i in np.flatnonzero(block[owners] == k)
                 for n in (int(i), int(face[owners[i]]))]
        assert len(np.unique(replaced)) == len(replaced)
        record = [total, runs(replaced), list(map(int, paint)), pairs]
        if k in bays:
            _, x, y, z, q = frames[k]
            xyz = np.array(edges).reshape(-1, 3)[np.array(bays[k]).reshape(-1, 5)[:, 1:]]*.001
            values = (xyz-np.array([x, y, z]))/q
            assert np.max(abs(values)) <= 32767 and np.max(abs(values-np.rint(values))) < .00001
            record.extend([bays[k], styles[k]])
        if k in panes:
            if k not in bays:
                record.extend([[], []])
            record.append(panes[k])
        result.setdefault(key, {})[chunk] = record
    porch = portico(scene, source, local, frames)
    stats = dict(columnFaces=len(porch['indices'])//3, columnVertices=len(porch['nodes'])//4,
                 source=scene.meta['geometry'], pages=len(result), blocks=sum(map(len, result.values())),
                 skin=np.bincount(bands[roof[skin]]).tolist(),
                 lap=np.bincount(bands[roof[joint]]).tolist(),
                 hardware=np.bincount(bands[roof[kept]]).tolist(),
                 clay=len(brick), gables=len(set(gables)), mortar=len(mortar), wall=len(wall), pairs=len(owners),
                 bays=157, doorInserts=2, lights=len(cuts), transom=40, curtains=len(curtains), facadePairs=sum(len(f)//5 for f in bays.values()), vertices=len(edges)//3,
                 paneClearanceMm=np.percentile(gaps, [0, 50, 100]).round(4).tolist(),
                 distanceToOldMetres=np.percentile(deviations[np.isin(owners,native)], [50, 95, 99, 100]).round(4).tolist())
    print(json.dumps(stats))
    assert stats['skin'] == [1718, 6837, 1862] and stats['hardware'] == [95, 3248, 1072]
    assert stats['lap'] == [0, 3, 5397]
    return dict(geometry=stats['source'], pages=result, vertices=edges, portico=porch)


if __name__ == '__main__':
    survey, blender, courses, dest = map(Path, sys.argv[1:])
    recipe = fit(survey, np.load(blender), json.loads(courses.read_bytes()))
    dest.write_text(json.dumps(recipe, separators=(',', ':'))+'\n')
