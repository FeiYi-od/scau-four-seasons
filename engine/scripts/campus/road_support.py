# SPDX-License-Identifier: MIT
"""The original elevation arrays are immutable. Restore the signed pavement
at grid samples whose retired, but still authoritative, treads covered it."""
import functools
import hashlib
from shapely import LineString, Point

import numpy as np

from common import DATUM, STEP, SURVEY, W, X, Z, floats, load

# These are source digests, not the hashes of a previous contact revision.
# The group is the removed R74 stair flight at the lakeside entrance.
SOURCE = {
    'inputs.json': '218a3020ba1c6fc5e82be79f95c104451e97882213eafe6d8fa769d5febd2595',
    'ground.raw': '90a72cf9c63565cabd6ff0f045a796571b7cc8b9be4ec2c16c624903e457c10c',
    'height.f32': 'e63d980d3105579a615f3ecd364f75cc920178676487e58fbb67937ffd00ecd2',
    'under.f32': '6afe91c54e6beff869263a4eef49c2d8913599235076de3478cffbac991f2ea0',
    'base.json': 'e7cb9e67b1cc8791b6e9a0210ccc1bdb12b12d9773fc8aa67714d35f4e424049',
    'walk.json': '5f45aced741d6c643c75f92d4648754906a18eed51895ec2b653cdc39840fcdc',
    'retired-steps.json': 'b8f8eefb6daea8b66ffe89cce512350a68ba13a10d1972442a5cc4b8921b26ac',
}
WAY, GROUP = '860508658.0', 594


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


@functools.lru_cache(maxsize=1)
def records():
    for path, expected in SOURCE.items():
        source = SURVEY / path
        require(source.is_file() and hashlib.sha256(source.read_bytes()).hexdigest() == expected,
                'Refresh or review decoded road support: ' + str(source))
    removed = load('retired-steps')
    require(removed['schema'] == 1 and removed['rev'] == load('inputs')['rev'] and
            removed['units'] == 'elevation-mm', 'Incompatible tread evidence')
    rows = [r for r in removed['rows'] if r['group'] == GROUP]
    require(len(rows) == 5, 'Review the retired stair flight')
    road, = [r for r in load('base')['roads'] if str(r['id']) + '.' + str(r['part']) == WAY]
    line = LineString(road['xy'])
    ground = np.memmap(SURVEY / 'ground.raw', 'u1', 'r').reshape(-1, 42)
    n, cuts = load('walk')['cuts']['ground']
    originals = [floats(tag, W // STEP + 1) for tag in ('under', 'height')]
    require(n == len(ground), 'Ground face count changed')
    for r in rows:
        x, z, face = r['x'], r['z'], r['face']
        start, length = r['cut']
        require(r['cut'] in cuts and start <= face < start+length and not ground[face].any(),
                'Do not displace a retained tread')
        shoulder = line.distance(Point(x, -z)) - road['width_m']/2
        require(0 < shoulder < 1 and (z-Z) % STEP == (x-X) % STEP == 0,
                'Sample no longer on the same road shoulder')
        j, i = (z-Z)//STEP, (x-X)//STEP
        require(all(abs(float(a[j, i])*1000 - r['before']) < .501 for a in originals),
                'Original fields do not share the removed tread')
        require(r['after'] % 10 != 5, 'Millimetre evidence is ambiguous at centimetre rounding')
    return rows


def restored(grid, baked=None):
    """Both callers use the same centimetre rounding as common.field()."""
    result = grid.copy()
    for r in records():
        j, i = (r['z']-Z)//STEP, (r['x']-X)//STEP
        require(abs(grid[j, i] + DATUM - r['before']*.001) < .006, 'Unexpected source support')
        result[j, i] = round(r['after']*.1 - DATUM*100) * .01
        if baked is not None:
            require(abs(baked[j, i] - result[j, i]) < .001,
                    'Stale terrain, rebuild surface.py before navigation')
    return result
