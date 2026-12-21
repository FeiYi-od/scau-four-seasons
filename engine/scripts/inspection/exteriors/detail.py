# SPDX-License-Identifier: MIT
"""Close-up surfaces for the original plants and recessed storefronts."""
import numpy as np

from mesh import linear

SOURCE = 'engine/scripts/inspection/exteriors/detail.py'


def leaves(canopy, seed):
    """Grow irregular leaves on each signed eight-sided hedge, in metres."""
    rng = np.random.default_rng(seed)
    output = []
    for shell in canopy.reshape(-1, 28, 3, 3):
        low, high = shell.min((0, 1)), shell.max((0, 1))
        cx, cy, cz = (low+high)*.5
        rx, ry, rz = (high-low)*.5
        n = 230
        theta = rng.uniform(0, np.pi*2, n)
        z = rng.uniform(-.96, 1.6, n)
        # The source cylinder remains the shaded core of the hedge. Cover
        # its rim, vertical sides and flat top, varying leaf size and pitch.
        radius = np.where(z > 1, np.sqrt(np.maximum(0, 1-(z-1)/.6)), 1.)
        radius *= rng.uniform(.94, 1.035, n)
        a, b = np.cos(theta), np.sin(theta)
        start = np.column_stack((cx+rx*radius*a, cy+ry*radius*b,
                                 cz+rz*np.minimum(1., z)+rng.uniform(-.015, .014, n)))
        u = np.column_stack((a, b, rng.uniform(-.75, 1.46, n)))
        u[:, 2] += (z > .9)*.58
        u *= rng.uniform(.045, .095, (n, 1))
        v = np.column_stack((-b, a, rng.uniform(-.37, .37, n))) * rng.uniform(.016, .036, (n, 1))
        tip = start+u
        belly = start+u*.52
        output.extend((np.stack([start, tip, belly+v], 1), np.stack([start, belly-v, tip], 1)))
    return np.concatenate(output)


def trim(model, site, shift, panel):
    def box(a, b, c, d, e, f):
        return panel(a, b, c, d, lambda *_: e, lambda *_: f)
    # Frame each of the seven continuous storefront panes. Keep all
    # recessed glass in place and leave the original signs unobstructed.
    bars = []
    for row in site['parts']:
        if not row['name'].startswith('南商铺玻璃'):
            continue
        p = np.asarray(row['verts'])
        x0, y0, z0 = p.min(0)
        x1, _, z1 = p.max(0)
        for x in [x0+.018, (x0+x1)/2, x1-.018]:
            bars.append(box(x-.017, x+.017, y0-.029, y0+.008, z0, z1))
        bars.append(box(x0, x1, y0-.022, y0+.008, z0, z0+.075))
    model.add('frames', '南街店铺玻璃收边', np.concatenate(bars)-shift, 'steel',
              linear('#70848a'), SOURCE, 'aluminium', 'window')

    # The back counter ends just short of the main building. A timber
    # return closes the view through the shell at this junction.
    closure = box(-110.35, -110., 604.60, 608.27, 0, 2.65)-shift
    model.add('return', '咖啡吧台东侧封板', closure, 'wood', linear('#815738'),
              SOURCE, 'wood', 'wall')
    model.contact('shell', closure[4:])
    caps = [box(-117.00, -110.54, 607.42, 608.0, 1.02, 1.075),
            box(-117.24, -116.64, 604.86, 607.42, 1.02, 1.075)]
    boards = [box(x, x+.038, 607.946, 607.978, .05, 1.015)
              for x in np.arange(-116.84, -110.69, .086)]
    boards += [box(-117.23, -117.195, y, y+.038, .05, 1.015)
               for y in np.arange(605.06, 607.39, .086)]
    model.add('boards', '咖啡吧台木饰条', np.concatenate(boards)-shift, 'wood',
              linear('#966c4b'), SOURCE, 'wood', 'furniture')
    _, normal, _ = model.add('counter', '咖啡吧台台面', np.concatenate(caps)-shift, 'wood',
              linear('#b38861'), SOURCE, 'wood', 'furniture')
    model.contact('furniture', (np.concatenate(caps)-shift)[normal[:, 2] > .9])
