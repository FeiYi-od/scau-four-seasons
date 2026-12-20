# SPDX-License-Identifier: MIT
"""Identity checks in the extracted asset's local, Z-up metre frame.

No material name (or total count of triangles) on its own is a component.
The expected dimensions, centres and repetitions are from the generators.
"""
from collections import Counter
import numpy as np

# First key in a group is the photographed template.
# (site, {template: expected number of objects}, row in first template,
#  travel destination, camera, target, vertical field of view)
CASES = {
    'door': ('hs', {22: 152}, 0, 'campus.hs.dorm12',
             [.45, .75, 1.22], [.756, .044, .992], 34),
    'cycle': ('hs', {67: 16}, 6, 'campus.hs.dorm13',
              [-.76, 1.68, .82], [0, 0, .52], 39),
    'drinks': ('js', {480: 1}, 0, 'campus.js.west',
               [-2.25, .071, .489], [-1.29, 0, .32], 66),
    'seat': ('js', {167: 1, 193: 1, 219: 1, 642: 1, 673: 1}, 0, 'campus.js.second',
             [-7.66, -4.65, .15], [-8, -4.21, .06], 46),
}
# A wider view ~1.6 m above the local floor. These are fixed inspection
# cameras, not destinations or assertions that a player can stand here.
STANDING = {
    'door': ([.42, .83, 1.596], [.65, 0, 1.068]),
    'cycle': ([-.51, 1.87, 1.59], [0, 0, .62]),
    'drinks': ([-2.91, .32, .59], [-1.3, 0, .14]),
    'seat': ([-7.84, -5.77, 1.155], [-8, -4.25, .14]),
}
NAMES = {'door': '阳台单扇门', 'cycle': '13栋_B1_自行车', 'drinks': '西端块_1F_售卖机', 'seat': '连排课桌椅'}
# Only these faces may light up in the source visibility pass.
LOST = {'grip', 'stem', 'tyre', 'saddle', 'wrap', 'cap', 'lamp', 'pivot'}


def islands(p, ink):
    """Connected by identical vertices within a single paint and material."""
    for pigment in np.unique(ink):
        ids = np.flatnonzero(ink == pigment)
        vertices, inverse = np.unique(p[ids].reshape(-1, 3), axis=0, return_inverse=True)
        tri = inverse.reshape(-1, 3)
        labels = np.arange(len(vertices))
        while True:
            rows = labels[tri]
            root = rows.min(1, keepdims=True)
            if (rows == root).all():
                break
            np.minimum.at(labels, tri, root)
            labels = labels[labels]
        groups = rows[:, 0]
        order = np.argsort(groups)
        for ii in np.split(ids[order], np.flatnonzero(np.diff(groups[order])) + 1):
            points = p[ii].reshape(-1, 3)
            yield pigment, ii, np.ptp(points, axis=0), (points.max(0) + points.min(0)) * .5


def identify(case, key, p, rgb, kind):
    # k=70 glass and k>70 UVs are in distinct spaces, even at the same RGB.
    ink = rgb.astype('i4') @ [65536, 256, 1] + kind.astype('i4') * 2**24
    tag = np.full(len(p), '', dtype='U10')
    counts = Counter()
    positions = set()
    for pigment, ids, size, centre in islands(p, ink):
        n = len(ids)
        x, y, z = centre

        def matches(color, faces, extent):
            return pigment == color and n == faces and max(abs(size - extent)) < .00002

        def record(name, expected=None):
            if expected is not None and max(abs(centre - expected)) > .00002:
                raise ValueError((case, name, 'unexpected component centre', centre))
            position = (name, *np.rint(centre * 1000).astype(int))
            if position in positions:
                raise ValueError((case, name, 'coincident components'))
            positions.add(position)
            counts[name] += 1
            tag[ids] = name

        if case == 'door':
            side = np.sign(y + .024)
            if matches(0x2b2e31, 50, [.125, .023909, .023909]):
                record('grip', [.7675, -.024 + side * .077, .992])
            elif matches(0xc2c6c9, 50, [.027893, .049, .027893]):
                record('stem', [.83, -.024 + side * .0525, .992])
            elif matches(0x2b2e31, 12, [.045, .01, .187]):
                record('plate', [.83, -.024 + side * .025, .9515])
        elif case == 'cycle':
            if pigment == 0x1a1b1d and n == 32:
                # The tyre is 32 separate tubes, never a welded torus.
                angle = np.arctan2(z - .339, abs(x) - .51)
                offset = (round(angle * 16 / np.pi - .5) + .5) * np.pi / 16
                radius = .316 * np.cos(np.pi / 32)
                mid = [np.sign(x) * (.51 + radius * np.cos(offset)), 0, .339 + radius * np.sin(offset)]
                axis = np.array([-np.sign(x) * np.sin(offset), 0, np.cos(offset)])
                delta = p[ids].reshape(-1, 3) - mid
                along = delta @ axis
                radial = np.linalg.norm(delta - along[:, None] * axis, axis=1)
                if max(abs(abs(along) - .316 * np.sin(np.pi / 32))) > .00002 or max(abs(radial - .022)) > .00002:
                    raise ValueError((case, 'unexpected tyre profile'))
                record('tyre')
            elif matches(0x2a2929, 224, [.256523, .168981, .07216]):
                record('saddle', [-.2, 0, .91])
        elif case == 'drinks':
            # The neighbouring red side panel is not a bottle label.
            col, row = round((y + .431) / .096), round((z + .1445) / .224)
            if not (0 <= col < 10 and 0 <= row < 5):
                continue
            color = (0x21569a, 0xb0262f, 0x3f694c, 0xeeebe3, 0xd7b32d, 0xeeebe3)[(3 * row + col // 2) % 6]
            y0, z0 = -.431 + .096 * col, -.1445 + .224 * row
            if matches(color, 44, [.066, .066, .062]):
                # Count the entire visible cylindrical wall, not its two horizontal ends.
                record('wrap', [-1.26975, y0, z0])
                tag[ids[np.ptp(p[ids, :, 2], axis=1) < .001]] = 'wrapEnds'
            elif matches(color, 44, [.032, .032, .017]):
                record('cap', [-1.26975, y0, z0 + .0865])
            elif matches(0xf1f4ef, 12, [.006, .034, .013]):
                record('lamp', [-1.34175, y0, z0 - .0885])
            elif matches(0xc0d3cc, 88, [.064, .064, .142]):
                record('body', [-1.26975, y0, z0 + .007])
        elif case == 'seat':
            if matches(0x757977, 36, [.041483, .057, .041483]):
                record('pivot')
            elif matches(0x9fa09e, 36, [.065188, .060, .065188]):
                record('hinge')
    if case == 'cycle':
        # Every surviving extraction triangle of a steel spoke spans hub to rim.
        radius = np.hypot(abs(p[:, :, 0]) - .51, p[:, :, 2] - .339)
        spoke = ((ink == 0xc2c6c9) & (abs(p[:, :, 1]).max(1) < .002) &
                 (radius.min(1) < .002) & (abs(radius.max(1) - .316) < .002))
        if spoke.sum() != 64 * 18:
            raise ValueError('Unexpected spoke topology')
        tag[spoke] = 'spoke'
    if case == 'seat':
        pivots, hinges = {167: (264, 168), 193: (176, 112), 219: (154, 98),
                          642: (88, 56), 673: (108, 72)}[key]
        expected = dict(pivot=pivots, hinge=hinges)
    else:
        expected = {'door': dict(grip=2, stem=2, plate=2),
                    'cycle': dict(tyre=64, saddle=1),
                    'drinks': dict(wrap=50, cap=50, lamp=50, body=50)}[case]
    if counts != expected:
        raise ValueError((case, key, 'inspect component identity', counts))
    return tag, dict(counts)
