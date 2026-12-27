# SPDX-License-Identifier: MIT
"""HS12/13 east entrance. All feature coordinates are relative to the threshold.

The original tower's plan, portal axis and floor height define the alignment.
The 17-bay wing meshes, shared roadway, yard and rideable entities are untouched.
"""
import math
import random

import numpy as np

# Local right, outward, up, measured in metres from the open double doorway.
C, S = math.cos(.003), math.sin(.003)
ORIGIN = np.array([-1106 + .935*(83.9*C - 8*S), 6.643,
                   -377.1 - .935*(83.9*S + 8*C)])
BASIS = np.array([[S, 0., C], [C, 0., -S], [0., 1., 0.]])
CURB = -6.64
WEST = -10.75
EAST = 7.48
RIM = 18.795
APRON = (1.0, 2.8, 12.4, RIM)
SHOULDER = ((1., 2.8, .217, .217), (2.8, 4.08, .217, .217),
            (4.08, 8.19, .217, -.343), (8.19, 12.4, -.343, -.343),
            (12.4, RIM, -.343, -.343))


def game(x, y, z):
    return (ORIGIN[0] + S*x + C*y, ORIGIN[1] + z, ORIGIN[2] + C*x - S*y)


def _near(p):
    x, _, z = p.mean(1).T
    return (x > -1035) & (x < -1006) & (z > -398) & (z < -376)


def _bounds(p):
    q = (p - ORIGIN) @ BASIS.T
    return q.min(1).T, q.max(1).T


def _visual(p, rgb, key):
    sel = _near(p)
    if not sel.any():
        return sel
    (x, y, h), (X, Y, H) = _bounds(p[sel])
    if key == "glb:hscourts:hscourts-east-scene":
        # Six generic planter boxes and their clipped hedge blocks.
        mask = ((x > -9.54) & (X < 7.19) & (y > 17.72) & (Y < 18.47)
                & (h > -.35) & (H < .44))
    elif key == "glb:hsyard:hsyard-east-scene":
        # Isolate the former two lanterns and post, not the original bicycles.
        mask = ((x > -11.25) & (X < -10.91) & (y > 13.65) & (Y < 14.77)
                & (h > -.21) & (H < 2.92) & (rgb[sel, 0] >= 185))
    elif key.startswith("wsp:"):
        ink = rgb[sel].astype(np.int32) @ [65536, 256, 1]
        jamb = ((x > -2.53) & (X < 2.53) & (y > -.77) & (Y < .065)
                & (h > -.012) & (H < 2.72))
        frame = jamb & np.isin(ink, [0xd5d6ce, 0xc2c6c9, 0xdedcd3])
        # Retain the native transparent side, closed-leaf and transom glass.
        swung = jamb & (ink == 0x6e9197) & (Y < -.038)
        rug = ((ink == 0xb0262f) & (x > -1.14) & (X < 1.14)
               & (y > -.24) & (Y < .82) & (h > -.02) & (H < .025))
        stair = ((ink == 0xc9bfaf) & (x > -1.37) & (X < 1.37) & (y > 1.85)
                 & (Y < 2.41) & (h > -.36) & (H < -.16))
        apron = ((x > -10.77) & (X < 7.50) & (y > -5.54) & (Y < 18.81)
                 & (h > -.36) & (H < -.32))
        paint = apron & np.isin(ink, [0xb0736a, 0xc09762]) & (Y > 1.0)
        drains = apron & np.isin(ink, [0xaeb3b6, 0x2a2929]) & (y > 2.70)
        slope = (((x > 3.76) | (X < -3.76)) & (x > -10.77) & (X < 7.50)
                 & (y > -5.54) & (Y < 3.67) & (h > -.35) & (H < .225)
                 & (X-x > .40) & (Y-y > .35) & (ink == 0xaaa79f))
        # The former twin globe mast has two residual brackets in another
        # detail page. Its globes have already been retired by an older pass.
        old_post = ((x > -12.522) & (X < -11.404) & (y > 1.68) & (Y < 1.88)
                    & (h > .205) & (H < 4.43) & np.isin(ink, [0xd5d6ce, 0x2b2e31]))
        mask = frame | swung | rug | stair | paint | drains | slope | old_post
    else:
        return False
    sel[sel] = mask
    return sel


def _physical(p, key):
    sel = _near(p)
    if not sel.any():
        return sel
    (x, y, h), (X, Y, H) = _bounds(p[sel])
    if key.startswith("surface.building."):
        # Two old open leaves and the two flanking banks, including their ends.
        jamb = ((x > -3.23) & (X < 3.23) & (y > -.056) & (Y < .056)
                & (h > -.075) & (H < 2.44))
        wing = ((x > -.72) & (X < .72) & (y > -.77) & (Y < .036)
                & (h > -.075) & (H < 2.09))
        mask = jamb | wing
    elif key.startswith("surface.floor."):
        # These contiguous native faces exactly tile the old DG + two-step area.
        wide = ((x > -10.77) & (X < 7.50) & (y > 1.965) & (Y < 18.81)
                & (h > -.35) & (H < -.335))
        extra = ((x > -1.37) & (X < 1.37) & (y > 1.85) & (Y < 2.41)
                 & (h > -.18) & (H < -.165))
        sides = (((x > 3.77) & (X < 7.50)) | ((x > -7.97) & (X < -3.77)))
        sides &= ((y > -2.54) & (Y < 2.03) & (h < -.33) & (H > -.025) & (H < 0))
        shoulder = ((x > -10.77) & (X < -7.92) & (y > 1.38) & (Y < 3.67)
                    & (h < -.33) & (H < .10) & (H > .07))
        curve = ((x > -2.56) & (X < 2.56) & (y > -.22) & (Y < 2.03)
                 & (Y > 1.52) & (h > -.006) & (H < .002))
        old_return = ((x > -10.77) & (X < -7.92) & (y > -5.54) & (y < -5.49)
                      & (Y > 1.38) & (Y < 1.43) & (h > -.021) & (H < .225))
        mask = wide | extra | sides | shoulder | curve | old_return
    elif key.startswith("surface.hsreal-east-rail."):
        mask = ((x > -9.51) & (X < 7.16) & (y > 17.74) & (Y < 18.45)
                & (h > -.36) & (H < .31))
    else:
        return False
    sel[sel] = mask
    return sel


class Kit:
    def __init__(self, scene):
        self.s = scene

    def box(self, center, size, color, angle=0.):
        w, d, h = size
        self.s.box(game(*center), (d, h, w), color, .003 + angle)

    def face(self, a, b, c, d, color=None, floor=False):
        corners = tuple(game(*q) for q in (a, b, c, d))
        if color:
            self.s.quad(*corners, color)
        if floor:
            self.s.floor(*corners)

    def barrier(self, a, b, low, top, width=.045):
        x, y = a
        u, v = b
        r = width / (2*math.hypot(u-x, v-y))
        dx, dy = (v-y)*r, (x-u)*r
        pts = [(x+dx, y+dy), (u+dx, v+dy), (u-dx, v-dy), (x-dx, y-dy)]
        for p, q in zip(pts, pts[1:]+pts[:1]):
            self.s.wall(game(*p, low), game(*q, low), game(*q, top), game(*p, top))

    def rod(self, a, b, r, color, sides=6, cap=False):
        x, y, z = np.array(b)-a
        length = math.sqrt(x*x+y*y+z*z)
        d = np.array([x, y, z])/length
        n = np.array([y, -x, 0.]) if abs(z) < .9999*length else np.array([0., z, -y])
        n /= np.linalg.norm(n)
        m = np.cross(d, n)
        ring = [(math.cos(i*math.tau/sides)*n + math.sin(i*math.tau/sides)*m)*r
                for i in range(sides)]
        for p, q in zip(ring, ring[1:] + ring[:1]):
            self.face(a+p, a+q, b+q, b+p, color)
            if cap:
                self.s.tri(game(*a), game(*(a+q)), game(*(a+p)), color)
                self.s.tri(game(*b), game(*(b+p)), game(*(b+q)), color)

    def oval(self, center, radii, color, m=9, n=5):
        x, y, z = center
        u, v, w = radii

        def ring(i):
            a = math.pi*(i/n-.5)
            return [(x+u*math.cos(a)*math.cos(j*math.tau/m),
                     y+v*math.cos(a)*math.sin(j*math.tau/m), z+w*math.sin(a))
                    for j in range(m)]
        lo = ring(1)
        for j in range(m):
            self.s.tri(game(x, y, z-w), game(*lo[(j+1) % m]), game(*lo[j]), color)
        for i in range(2, n):
            hi = ring(i)
            for j in range(m):
                k = (j+1) % m
                self.face(lo[j], lo[k], hi[k], hi[j], color)
            lo = hi
        for j in range(m):
            self.s.tri(game(x, y, z+w), game(*lo[j]), game(*lo[(j+1) % m]), color)


def _doors(k):
    # White powder-coated metal, dark compressible seal, upper light and sidelights.
    frame, edge, skin = "d4d5ce", "858786", "646b64"
    k.box((0, 0, 2.666), (5.024, .097, .074), frame)
    k.box((0, 0, 2.116), (5.024, .095, .082), frame)
    k.box((0, 0, 2.044), (1.45, .094, .064), frame)
    k.box((0, 0, 2.396), (.040, .061, .49), frame)
    for sign in (-1, 1):
        for x, width in ((.701, .064), (1.403, .049), (2.104, .055), (2.477, .071)):
            k.box((sign*x, 0, 1.315), (width, .081, 2.636), frame)
        k.box((sign*.671, -.002, 1.004), (.013, .083, 2.012), edge)
        k.box((sign*1.402, 0, 2.044), (1.399, .071, .062), frame)
        # The filmed inner panels are darker than the light jambs. The
        # glazing begins just below one metre above the finished floor.
        k.box((sign*1.402, 0, .924), (1.396, .069, .112), "656b64")
        k.box((sign*2.29, 0, .849), (.335, .063, .045), frame)
        for pos in (1.052, 1.754):
            x = sign*pos
            k.box((x, 0, .446), (.660, .045, .868), skin)
            for side in (-1, 1):
                trim = "70766e" if side == -1 else "afb3ad"
                if side == 1:
                    k.face((x+.329, .024, .024), (x-.329, .024, .024),
                           (x-.329, .024, .87), (x+.329, .024, .87), "a8ada5")
                k.box((x, side*.027, .067), (.627, .013, .063), trim)
                k.box((x, side*.026, .851), (.626, .012, .042), trim)
                for delta in (-.306, .306):
                    k.box((x+delta, side*.026, .456), (.018, .012, .758), trim)
                for j in range(-7, 8):
                    u, v = x+.038*j, side*.026
                    k.face((u-.0015, v, .090), (u+.0015, v, .090),
                           (u+.0015, v, .833), (u-.0015, v, .833),
                           "5d645e" if side == -1 else "a0a49d")
        # The inner and outer pulls are offset in the oblique lobby views.
        for side in (-1, 1):
            middle = 1.356 if side == -1 else 1.404
            for delta in (-.061, .061):
                x = sign*(middle+delta)
                k.box((x, side*.048, 1.031), (.101, .033, .277), "878980")
                k.box((x, side*.070, 1.036), (.105, .020, .279), "abaea6")
                k.box((x, side*.082, 1.036), (.084, .010, .247), "babcb2")
        k.box((sign*1.403, -.042, 1.003), (.046, .005, 1.995), "6c726c")
        k.box((sign*1.388, -.046, 1.005), (.006, .004, 1.996), "474540")
        for delta in (-.028, .029):
            k.box((sign*(1.403+delta), -.047, .054), (.019, .027, .108), "4c4942")
        for height in (.24, 1.00, 1.76):
            k.box((sign*.662, -.009, height), (.016, .036, .085), "706e64")
            k.box((sign*2.059, -.045, height), (.024, .011, .082), "746f64")
        k.barrier((sign*.663, 0.), (sign*3.213, 0.), -.05, 2.437, .088)
    # Narrow central floor seam. The two stowed leaves in the survey are flush.
    k.box((0, .064, .002), (1.319, .027, .006), "b6b4a9")
    # The lock straddles the two pull plates on the right-hand pair.
    k.box((1.356, -.084, 1.041), (.017, .016, .292), "373631")
    k.box((1.356, -.084, 1.181), (.035, .017, .014), "423d37")
    k.box((1.356, -.086, .870), (.034, .025, .055), "4a4538")
    k.box((1.356, -.102, .855), (.033, .015, .038), "8d794f")
    for i in range(13):
        k.box((1.356-.0015*i, -.089, .822-.027*i),
              (.015 if i % 2 else .009, .011, .027), "423f39")


def _clip(t):
    return min(1., max(0., t))


def _plaza(y):
    # Match the original tricycle bay and the signed road connection exactly.
    return -.164 - .179*_clip((y-2.8)/9.6)


def _parking(y):
    return _plaza(y) + .205*_clip((y-1.)/1.8)


def _step_y(x, radius=7.576):
    return math.sqrt(radius*radius - x*x) - 5.5165


def _ledge(k):
    # Thin ceramic fascia following the surveyed curve of both white piers.
    # No second slab is projected in front of it.
    for i in range(26):
        xa, xb = -3.653 + 7.306*i/26, -3.653 + 7.306*(i+1)/26
        ya, yb = _step_y(xa), _step_y(xb)
        k.face((xb, yb, -.18), (xa, ya, -.18), (xa, ya, .003), (xb, yb, .003),
               ("b49b80", "b69c81", "b09a83")[i % 3])
        k.face((xb, yb, .003), (xa, ya, .003), (xa, ya-.052, .003),
               (xb, yb-.052, .003), "d8c7ad")
        k.face((xa+.005, ya+.004, -.164), (xa-.005, ya+.004, -.164),
               (xa-.005, ya+.004, .002), (xa+.005, ya+.004, .002), "7b6958")
    # Thin interior joints. The underlying WSP remains the collision host.
    for i in range(-5, 6):
        x = .235 + i*.48
        k.box((x, .5*_step_y(x, 7.51), .001), (.004, _step_y(x, 7.51), .002), "a99f8d")
    for y in (.525, 1.005, 1.485, 1.965):
        half = min(2.45, math.sqrt(7.505**2 - (5.5165+y)**2))
        k.box((0, y, .0017), (half*2, .004, .002), "ab9f8c")
    # The retained radial plate has a full-height skirt behind the new tile nose.
    # The rounded edge of the new support follows the same outer contour.
    nodes = (-3.79, -3.244, -2.222, -1.125, 0., 1.125, 2.222, 3.244, 3.79)
    def inner(x):
        return np.interp(abs(x), (0., 1.125, 2.222, 3.244, 3.79),
                         (.972, .863, .57, .10, -.286))
    joints = [CURB, nodes[0]]
    for u, v in zip(nodes, nodes[1:]):
        for i in range(4):
            a, b = u+(v-u)*i/4, u+(v-u)*(i+1)/4
            joints.append(b)
            k.face((a, inner(a), -.001), (b, inner(b), -.001),
                   (b, _step_y(b), -.001), (a, _step_y(a), -.001), floor=True)
            k.face((a, _step_y(a), -.164), (b, _step_y(b), -.164),
                   (b, 2.8, -.164), (a, 2.8, -.164), floor=True)
    for xa, xb in ((CURB, -3.79), (3.79, EAST)):
        _strip(k, xa, xb, 1., 2.8, _plaza, None, walk=True)
    # Reuse every vertex on this boundary. Rounding a single long segment
    # independently of the shorter segments leaves small gaps at 1 cm precision.
    joints.append(EAST)
    far_left = game(CURB, 12.4, _plaza(12.4))
    far_right = game(EAST, 12.4, _plaza(12.4))
    for a, b in zip(joints, joints[1:]):
        k.s.floor(game(a, 2.8, _plaza(2.8)), game(b, 2.8, _plaza(2.8)),
                  far_left if b <= 0 else far_right)
    k.s.floor(game(0., 2.8, _plaza(2.8)), far_right, far_left)


def _strip(k, xa, xb, a, b, height, ink, lift=0., walk=False):
    k.face((xa, a, height(a)+lift), (xb, a, height(a)+lift),
           (xb, b, height(b)+lift), (xa, b, height(b)+lift), ink, floor=walk)


def _paint(k, xa, xb, ya, yb, fn, ink, dz=.009):
    for a, b in zip(APRON, APRON[1:]):
        lo, hi = max(ya, a), min(yb, b)
        if hi-lo > .0001:
            _strip(k, xa, xb, lo, hi, fn, ink, dz)


def _tilebank(k, left, right, fn, is_parking=False):
    # Group each 20-pitch motif into a few continuous strips. The fine joints
    # are shared across the whole run, avoiding a box per 10 cm square.
    for a, b in zip(APRON, APRON[1:]):
        _strip(k, left, right, a, b, fn, 'd0ccc2', walk=is_parking or a >= 12.4)
    # Reprojected red bands. The motif is 24 tile pitches on the east
    # approach. A slim two-tile centre seam runs between the yellow bays.
    bands = [(.196 + i*2.352, .098 if i == 0 else .196) for i in range(-5, 4)]
    for x, half in bands:
        xa, xb = max(x-half, left), min(x+half, right)
        if xb > xa:
            _paint(k, xa, xb, 1., RIM, fn, "c39e9d", .0015)
    for j in range(1, 8):
        y = .98 + 2.352*j
        _paint(k, left, right, y-.196, y+.196, fn, "c5a4a1", .0027)
        for x, half in bands:
            xa, xb = max(x-half, left), min(x+half, right)
            if xb > xa:
                _paint(k, xa, xb, y-.196, y+.196, fn, "b89191", .0035)
    if is_parking:
        _paint(k, right-.41, right, 1., RIM, fn, "ddbc87", .0042)
    for i in range(-110, 78):
        # Coordinates snap to the course ends above, preserving the joint phase.
        x = i*.098
        if left+.005 < x < right-.005:
            _paint(k, x-.0046, x+.0046, 1., RIM, fn, "655956", .0052)
    for j in range(11, 192):
        y = j*.098
        _paint(k, left, right, y-.0045, y+.0045, fn, "6a5d59", .0064)


def _apron(k):
    _tilebank(k, CURB, EAST, _plaza)
    _tilebank(k, -9.57, CURB, _parking, True)
    # West edge blends back onto the retained crosswalk patch. Preserve the
    # original yard and a lane between the two banks of parked vehicles.
    for a, b, h, H in SHOULDER:
        k.face((WEST, a, h), (-9.57, a, _parking(a)), (-9.57, b, _parking(b)),
               (WEST, b, H), 'b8b2a6', floor=True)
    for i in range(163):
        a = 1.+(RIM-1.)*i/163
        b = 1.+(RIM-1.)*(i+1)/163
        if i == 0:
            k.s.tri(game(CURB, a, _plaza(a)), game(CURB, b, _plaza(b)),
                    game(CURB, b, _parking(b)), 'c9b59c')
        else:
            k.face((CURB, a, _plaza(a)), (CURB, b, _plaza(b)), (CURB, b, _parking(b)),
                   (CURB, a, _parking(a)), ("c5ae90", "c9b597", "c4af94")[i % 3])
        if i:
            k.face((CURB+.003, a, _plaza(a)), (CURB+.003, a+.009, _plaza(a)),
                   (CURB+.003, a+.009, _parking(a)), (CURB+.003, a, _parking(a)), "857461")
    k.face((CURB, RIM, _plaza(RIM)), (WEST, RIM, -.343), (-9.57, RIM, _parking(RIM)),
           (CURB, RIM, _parking(RIM)), "cab399")
    # The exact boundary of each former side approach is filled once.
    # The rear 3 m is retained in physics on the two existing flat wings.
    for xa, xb in ((-7.95, -3.79), (3.79, EAST)):
        _strip(k, xa, xb, -5.52, -2.52, lambda _: -.013, "b4afa6")
        k.face((xa, -2.52, -.013), (xb, -2.52, -.013), (xb, 1., -.164),
               (xa, 1., -.164), "b4afa6", floor=True)
    for xa, xb, z0, z1, z2, z3 in [
            (WEST, -9.57, .217, .072, -.164, .217),
            (-9.57, -8.88, .072, -.013, -.164, -.164),
            (-8.88, -7.95, -.013, -.013, -.164, -.164)]:
        k.face((xa, -5.52, z0), (xb, -5.52, z1), (xb, -2.52, z1),
               (xa, -2.52, z0), "b6b3a8", floor=True)
        k.face((xa, -2.52, z0), (xb, -2.52, z1), (xb, 1., z2), (xa, 1., z3),
               "b6b3a8", floor=True)
    # Segmented yellow L and U outlines show wear and do not close the centre lane.
    for x, x2, y, far in ((1.285, 3.17, 2.46, 3.96), (-4.17, -2.292, 2.32, 3.96),
                          (-6.52, -4.996, 5.43, 9.66), (-3.964, -2.04, 5.43, 9.66),
                          (1.30, 3.12, 5.63, 9.74)):
        width = .128
        palette = ("d5b875", "dabc79", "d5b66d", "d9b877")
        for u in (x, x2-width):
            for j in range(9):
                lo = y+width+(far-y-width)*j/9.
                hi = y+width+(far-y-width)*(j+1)/9.
                _paint(k, u, u+width, lo, hi, _plaza, palette[j % 4], .009)
        _paint(k, x, x2, y, y+width, _plaza, "d9b770", .009)
    for x in (-8.835, -7.495):
        _paint(k, x-.038, x+.038, 1.82, 16.8, _parking, "d5b367", .009)
    for x, y in [(-6.32, 9.53), (-6.25, 14.23), (5.34, 8.32), (5.35, 15.4),
                 (2.08, 2.39), (-3.93, 3.21)]:
        _paint(k, x-.20, x+.20, y-.152, y+.152, _plaza, "454240", .010)
        for i in range(9):
            xx = x-.172+i*.041
            _paint(k, xx, xx+.014, y-.136, y+.136, _plaza, "716f68", .012)


def _pole_and_rail(k):
    x, y = -6.26, 7.66
    z = _plaza(y)
    white, trim = "efefea", "b5baba"
    k.box((x, y, z+.019), (.235, .24, .044), "c5c9c4")
    k.box((x, y, z+1.503), (.071, .066, 3.02), white)
    k.box((x+.038, y, z+1.526), (.014, .038, 2.905), "c5c8c5")
    for i in (-1, 1):
        k.box((x+.038, y+i*.029, z+1.53), (.017, .010, 2.910), trim)
    k.barrier((x, y-.045), (x, y+.045), z-.08, z+3., .093)
    for sign, ht in [(-1, 3.), (1, 2.107)]:
        # Opposing curved gooseneck supports with two warm opal globes.
        yy = y+sign*.309
        zz = z+ht
        k.rod((x, yy, zz-.24), (x, yy, zz-.09), .043, trim, 9)
        k.rod((x, yy, zz-.174), (x, yy, zz-.128), .091, "b8aba0", 10, True)
        for dirz, length in ((-1, .238), (1, .214)):
            last = (x, y, zz-.225+dirz*length)
            for j in range(1, 5):
                u = j/4*math.pi*.5
                q = (x, y+sign*.304*(1-math.cos(u)), zz-.225+dirz*length*(1-math.sin(u)))
                k.rod(last, q, .024, white, 5)
                last = q
        k.oval((x, yy, zz), (.165, .165, .164), "efca69", 14, 9)
    for i in (-1, 1):
        k.rod((x+i*.032, y+.026, z+.27), (x+i*.036, y+.026, z+1.67), .006, "444746", 4)
    # Existing native railing starts 1.34 m beyond the compacted HS17 wing.
    low = _plaza(13.2)
    k.box((7.335, 12.473, low+.066), (.270, 1.345, .184), "bab5aa")
    for h in (.378, .720, 1.118):
        k.rod((7.34, 11.82, low+h), (7.34, 13.18, low+h), .021, white)
    for yy in (11.84, 12.48):
        k.rod((7.34, yy, low+.148), (7.34, yy, low+1.13), .022, white)
    k.barrier((7.34, 11.81), (7.34, 13.13), low-.08, low+1.13, .154)


def _planters(k):
    # The GC post trike is routed out through (0, 19.58). Retain a 1.96 m clear lane.
    rng = random.Random(1312)
    for idx, x in enumerate((-5.82, -4.06, -2.675, -1.482, 1.59, 2.996, 4.451, 5.964)):
        y = 18.061+rng.uniform(-.074, .063)
        z = _plaza(y)
        w, d = 1.106, .516
        k.barrier((x-w*.5, y), (x+w*.5, y), z-.045, z+.553, d)
        k.box((x, y, z+.212), (w, d, .345), ("65747b", "697982", "606e78")[idx % 3])
        k.box((x, y, z+.385), (w+.029, d+.028, .039), "47545c")
        k.box((x, y, z+.41), (w-.032, d-.033, .024), "554a3b")
        k.box((x, y-.257, z+.414), (w+.014, .026, .022), "61706c")
        for a in (-1, 1):
            k.box((x+a*.456, y, z+.031), (.083, .427, .062), "3e4447")
            k.box((x+a*.513, y-.259, z+.22), (.018, .011, .317), "4f5c64")
            k.box((x+a*.236, y-.259, z+.22), (.014, .012, .318), "748189")
        for i in range(7):
            xx = x+.146*(i-3)
            yy = y+rng.uniform(-.082, .078)
            k.oval((xx, yy, z+rng.uniform(.49, .558)), (.161, .197, .147),
                   rng.choice(["556930", "526236", "65773f", "788649"]), 6, 3)
        for _ in range(98):
            angle = rng.random()*math.tau
            dx, dy = math.cos(angle), math.sin(angle)
            xx = x+rng.uniform(-.5, .5)
            yy = y+rng.uniform(-.232, .232)
            zz = z+rng.uniform(.48, .637)
            leaf = rng.choice(("7c9644", "a6ad58", "687f3b", "82974a", "a8b96b", "667943"))
            sz = rng.uniform(.063, .141)
            a = (xx, yy, zz)
            b = (xx+sz*(.6*dx+.21*dy), yy+sz*(.6*dy-.21*dx), zz+sz*.75)
            c = (xx+sz*dx, yy+sz*dy, zz+sz)
            d = (xx+sz*(.6*dx-.21*dy), yy+sz*(.6*dy+.21*dx), zz+sz*.75)
            k.face(a, b, c, d, leaf)

        # Offset the taller, branching side behind the front leaves.
        twigs = random.Random(8410+idx)
        for j in range(5):
            a = x+(j-2)*.207+twigs.uniform(-.049, .046)
            b = y+.114+twigs.uniform(-.046, .047)
            h = z+twigs.uniform(.657, .798)
            k.rod((a, b, z+.431), (a-.018, b, h), .012, "6a643a", 3)
            for pair in range(5):
                az = j*.69+pair*2.4
                dx, dy = math.cos(az), math.sin(az)
                size = twigs.uniform(.095, .157)
                v = h-.079+.023*pair
                k.face((a-.018, b, v), (a+.042*dx-.034*dy, b+.042*dy+.034*dx, v+.038),
                       (a+size*dx, b+size*dy, v+.062),
                       (a+.037*dx+.028*dy, b+.037*dy-.028*dx, v+.059),
                       ("567533", "839a48", "748f39", "92a35a")[pair % 4])
    # The narrow board is partly hidden by the existing delivery tricycle.
    # Reproduce the cyan front, folded side and green foot from the clip.
    x, y, z = 6.719, 18.166, _plaza(18.166)
    k.box((x, y, z+.869), (.433, .083, 1.741), "69cbd0")
    k.box((x-.167, y-.044, z+.91), (.092, .014, 1.617), "d7e2e2")
    k.box((x+.197, y-.052, z+.928), (.015, .011, 1.596), "c2e0df")
    k.box((x-.213, y, z+.895), (.014, .11, 1.654), "dde6e3")
    k.box((x, y, z+.09), (.452, .175, .18), "378359")
    for j, paint in enumerate(("68ab84", "89c8a4", "a9dacf", "b4ded9", "aae1df")):
        k.box((x+.041, y-.046, z+.213+j*.11), (.3, .007, .111), paint)
    k.box((x, y-.018, z+1.733), (.441, .115, .026), "dbe7e5")
    k.barrier((x-.20, y), (x+.20, y), z-.08, z+1.728, .092)


def _balustrades(k):
    # Front bays of the retained circular gallery lost their fine horizontal
    # tubes in the low-detail WSP export. Match the existing uprights exactly.
    radius = 7.92*.935
    half = math.pi/6-.036
    for floor in range(4):
        h = 3.737+3.50*floor
        for aa, bb, steps in [(-half, -.756*half, 2), (-.288*half, .288*half, 5),
                              (.756*half, half, 2)]:
            for dz in (.215, .425, .638, .847, 1.061):
                def at(i):
                    a = aa+(bb-aa)*i/steps
                    return radius*math.sin(a), radius*math.cos(a)-5.5165, h+dz
                for i in range(steps):
                    k.rod(at(i), at(i+1), .021 if dz > 1.0 else .015, "949693", 4)
    # The glazed white tile jackets are distinct from the reddish infill.
    for side in (-1, 1):
        a = side*math.pi/6
        cx, cy = 7.56*.935*math.sin(a), 7.56*.935*math.cos(a)-5.5165
        nx, ny = math.sin(a), math.cos(a)
        wx, wy = ny, -nx
        def tile(offset, z, depth):
            return cx+depth*nx+offset*wx, cy+depth*ny+offset*wy, z
        for u in (-.25, -.167, -.084, 0, .084, .167, .25):
            k.face(tile(u-.002, -.13, .493), tile(u-.002, 3.29, .493),
                   tile(u+.002, 3.29, .493), tile(u+.002, -.13, .493), "a5a49d")
        for i in range(38):
            z = -.105+i*.091
            k.face(tile(-.29, z-.003, .495), tile(-.29, z+.003, .495),
                   tile(.29, z+.003, .495), tile(.29, z-.003, .495), "b3b2a8")


def _stand_height(x, y):
    if x >= -9.57:
        return _parking(y)
    # The shoulder has a diagonal from the near outer to the far inner
    # corner. Interpolate the two actual support triangles separately.
    u = _clip((x-WEST)/(-9.57-WEST))
    for a, b, h, H in SHOULDER:
        if y <= b:
            v = _clip((y-a)/(b-a))
            if v < u:
                return (1-u)*h+(u-v)*_parking(a)+v*_parking(b)
            return (1-v)*h+u*_parking(b)+(v-u)*H
    return -.343


def _bicycle(k, x, y, yaw, style, paint, kind, basket, short=False):
    # Parked props stay inside the signed banks, separate from the ride fleet.
    scooter = kind == 'scooter'
    electric = kind == 'electric'
    sport = kind == 'sport'
    folding = kind == 'folding'
    co, si = math.cos(yaw), math.sin(yaw)
    rng = random.Random(7501+style)
    lean = rng.uniform(-.102, .083)
    turn = rng.uniform(-.32, .32) if not short else rng.uniform(-.17, .17)
    if style in (0, 1, 2, 8):
        turn = (.32, -.362, .22, .215)[(0, 1, 2, 8).index(style)]
    if folding:
        lean *= .34
    ca, sa = math.cos(turn), math.sin(turn)
    radius = .213 if scooter else .248 if electric else .284 if short else .328 if sport else .31
    length = .381 if short else .54 if scooter else .506 if sport else .484
    width = .071 if scooter else .054 if electric else .041 if sport else .033
    if folding:
        radius = .222
        length = .418
    n = 12 if short else 16 if style < 11 else 14
    tread, rubber, chrome = "24262b", "323539", "abadaa"
    low = _stand_height(x-length*co, y-length*si)
    high = _stand_height(x+length*co, y+length*si)

    def point(u, v, h, pivot=None):
        if pivot is not None:
            u, v = pivot+(u-pivot)*ca-v*sa, (u-pivot)*sa+v*ca
        v += lean*h
        xx, yy = x+u*co-v*si, y+u*si+v*co
        support = low+(high-low)*(.5+.5*u/length)
        if h < .045:
            support = _stand_height(xx, yy)
        return xx, yy, support+h+.002

    def beam(p, q, r, ink, sides=4, pivot=None):
        k.rod(point(*p, pivot), point(*q, pivot), r, ink, sides)

    def box(p, size, ink, pivot=None):
        k.box(point(*p, pivot), size, ink, yaw+(turn if pivot is not None else 0))

    for sign in (-1, 1):
        u = sign*length
        pivot = length if sign == 1 else None

        def pt(t, r, d=0.):
            a = math.tau*t/n
            return point(u-r*math.sin(a), d, radius-r*math.cos(a), pivot)

        # Begin each tyre at its contact patch even for coarse rear wheels.
        for t in range(n):
            outer, inner = radius, radius-width
            a, b = pt(t, outer, width*.51), pt(t, outer, -width*.51)
            c, d = pt(t, inner, -width*.51), pt(t, inner, width*.51)
            ee, f = pt(t+1, outer, width*.51), pt(t+1, outer, -width*.51)
            g, h = pt(t+1, inner, -width*.51), pt(t+1, inner, width*.51)
            k.face(a, b, f, ee, tread)
            if short:
                k.face(pt(t, outer), pt(t, inner), pt(t+1, inner), pt(t+1, outer), rubber)
            else:
                k.face(b, c, g, f, rubber)
                k.face(c, d, h, g, chrome)
                k.face(d, a, ee, h, rubber)
        spokes = 5 if short or scooter else 12 if style < 11 else 6
        for j in range(spokes):
            a = math.tau*j/spokes
            dx, dz = math.cos(a), math.sin(a)
            tip_x, tip_z = u+inner*dx, radius+inner*dz
            hub = (-1)**j*.022
            s = .016 if scooter else .004
            k.face(point(u-s*dz, hub, radius+s*dx, pivot), point(u+s*dz, hub, radius-s*dx, pivot),
                   point(tip_x+s*dz, 0., tip_z-s*dx, pivot),
                   point(tip_x-s*dz, 0., tip_z+s*dx, pivot), "9c9b91" if not scooter else "c2c4c1")
        if short:
            beam((u, 0, radius), (sign*.212, 0, .67), .024, paint)
            beam((u, 0, radius), (0, 0, .263), .021, paint)
        else:
            beam((u, -.065, radius), (u, .065, radius), .058 if electric or scooter else .031,
                 "777775", 6, pivot)
    seat = .68 if scooter else (.752 if electric else .827)+rng.uniform(-.055, .075)
    bar = (1.046 if electric else .915 if sport else .982)+rng.uniform(-.05, .081)
    grip = rng.uniform(.227, .305)
    if folding:
        # Short wheelbase and folded grips fit in the narrow inner slot.
        beam((-.212, 0, .662), (.226, 0, .444), .033, paint)
        beam((-.189, 0, .38), (-.215, 0, seat), .019, chrome)
        beam((.209, 0, .561), (.244, 0, bar), .024, chrome)
        beam((-.071, 0, .238), (.225, 0, .536), .033, paint)
        beam((.24, -.097, bar), (.24, .097, bar), .024, rubber)
        k.oval(point(-.205, 0, seat), (.128, .091, .042), "393538", 6, 3)
        for side in (-1, 1):
            beam((.24, side*.092, bar), (.146, side*.127, bar-.037), .019, rubber)
            beam((-.416, side*.033, .212), (-.451, side*.088, .525), .011, chrome)
            beam((-.533, side*.084, .52), (-.23, side*.084, .52), .013, chrome)
            beam((-.23, side*.084, .52), (-.193, 0, .594), .009, rubber)
        box((-.519, 0, .509), (.026, .143, .055), "94362e")
        if style % 2:
            box((-.413, 0, .624), (.237, .186, .188), "4f504c")
            box((-.534, 0, .636), (.021, .156, .034), "ebe5d9")
        return
    if short:
        beam((-.211, 0, .674), (.22, 0, .59 if electric else .71), .024, paint)
        beam((-.212, 0, .63), (-.212, 0, seat), .024, chrome)
        beam((.213, 0, .63), (.185, 0, bar), .025, "989891")
        bend = .112 if electric else .092 if style % 2 else .219
        for sign in (-1, 1):
            beam((.184, 0, bar), (bend, sign*.145, bar+.028), .014, chrome, pivot=.184)
            beam((bend, sign*.145, bar+.028), (bend-.045, sign*grip, bar+.036), .017,
                 rubber, pivot=.184)
        k.oval(point(-.215, 0, seat), (.124, .084, .041), "333033", 6, 3)
        if basket:
            for sign in (-1, 1):
                beam((.222, sign*.15, bar-.117), (.459, sign*.15, bar-.117), .013, rubber, pivot=.184)
                beam((.341+sign*.118, -.15, bar-.117), (.341+sign*.118, .15, bar-.117), .013, rubber, pivot=.184)
                for side in (-1, 1):
                    beam((.341+sign*.091, side*.122, bar-.269),
                         (.341+sign*.118, side*.15, bar-.117), .01, rubber, 3, .184)
            box((.341, 0, bar-.269), (.218, .261, .035), "404441", .184)
            k.rod(point(.199, 0, bar-.197), point(.281, 0, bar-.275, .184), .021, rubber, 4)
        if electric:
            box((-.045, 0, .427), (.258, .203, .326), paint)
            box((-.368, 0, .674), (.308, .217, .086), "454346")
            k.oval(point(.263, 0, .627), (.091, .162, .264), paint, 6, 4)
            beam((bend, -.145, bar+.028), (.184, -.222, bar+.144), .011, chrome, pivot=.184)
            k.oval(point(.184, -.222, bar+.144, .184), (.033, .06, .035), rubber, 5, 3)
        return

    for side in (-.05, .05):
        beam((-length, side, radius), (-.054, side*.31, .284), .015, paint)
        beam((-length, side, radius), (-.213, 0, seat-.123), .012, paint)
        k.rod(point(length, side, radius, length), point(.365, side*.6, .656), .021, paint, 4)
        beam((.365, side*.6, .656), (.323, 0, .741), .021, chrome)
        if not scooter:
            beam((-.027, side*1.33, .28), (.025, side*1.33, .184), .009, chrome)
            box((.029, side*2.03, .183), (.055, .084, .021), rubber)
    if scooter:
        # The cream step-through in the 9 s view has a skirt, a domed
        # headlamp and a short front mudguard rather than a wire basket.
        box((.005, 0, .213), (.461, .32, .069), "575956")
        k.oval(point(-.277, 0, .459), (.314, .167, .211), paint, 9, 5)
        k.oval(point(-.258, 0, seat), (.307, .157, .065), "353638", 9, 4)
        k.oval(point(.353, 0, .543), (.139, .216, .327), paint, 9, 6)
        k.oval(point(.532, 0, .448), (.234, .122, .051), paint, 9, 4)
        k.oval(point(.411, 0, .793), (.114, .117, .116), "696c70", 10, 5)
        k.oval(point(.457, 0, .801), (.082, .09, .09), "e6e8df", 10, 5)
        box((-.57, 0, .545), (.042, .206, .056), "b44c3d")
        bar = .969
    else:
        beam((-.054, 0, .284), (-.199, 0, seat-.057), .027, paint)
        beam((-.054, 0, .284), (.366, 0, .661), .039, paint, 5)
        if sport or style % 3:
            beam((-.214, 0, seat-.147), (.345, 0, .714), .023, paint)
        beam((-.2, 0, seat-.142), (-.233, 0, seat), .016, chrome)
        k.oval(point(-.21, 0, seat), (.127, .093, .041), ("323033", "544643", "232830")[style % 3], 7, 3)
    beam((.365, 0, .64), (.285, 0, bar), .023, rubber)
    for sign in (-1, 1):
        bend = .281 if sport else .246
        beam((.285, 0, bar), (bend, sign*.145, bar+.026), .014, chrome, pivot=.285)
        beam((bend, sign*.145, bar+.026), (bend-.031, sign*grip, bar+.017), .021,
             "3d3636" if style % 2 else tread, 5, .285)
        beam((bend-.021, sign*.155, bar+.015), (bend+.081, sign*.193, bar-.031), .008, chrome, pivot=.285)
        if scooter or (electric and style in (3, 9, 15)):
            beam((bend, sign*.145, bar+.026), (.299, sign*.243, bar+.146), .008, chrome, pivot=.285)
            k.oval(point(.306, sign*.244, bar+.152, .285), (.031, .063, .044), "363836", 6, 3)
    if sport:
        badge = ("8a473b", "afbc3d", "437f8c")[style % 3]
        box((.339, 0, .731), (.046, .051, .046), badge)
        beam((.196, 0, .711), (.265, 0, .714), .027, badge)
        beam((.315, 0, .619), (.244, 0, .555), .041, badge)
        for side in (-1, 1):
            beam((.268, side*.162, bar+.026), (.345, side*.242, bar-.03), .011, chrome, pivot=.285)
    if electric:
        box((-.054, 0, .502), (.33, .204, .37), paint)
        box((-.055, 0, .516), (.27, .215, .152), "d2d6cd")
        box((-.436, 0, .657), (.301, .232, .082), "333536")
        box((-.62, 0, .615), (.032, .104, .063), "ba503e")
        box((.369, 0, .747), (.164, .148, .275), paint)
        box((.452, 0, .817), (.035, .11, .089), "f3e7cb")
        if style % 3 == 2:
            box((-.458, 0, .831), (.285, .288, .235), "414142")
            box((-.607, 0, .861), (.023, .253, .036), "a33c30")
    if basket:
        top = min(bar-.068, .889)
        box((.492, 0, top-.169), (.253, .302, .024), rubber, .285)
        k.rod(point(.342, 0, .731), point(.411, 0, top-.169, .285), .016, rubber, 4)
        for sign in (-1, 1):
            for ht in (top-.087, top):
                beam((.357, sign*.16, ht), (.63, sign*.16, ht), .009, rubber, pivot=.285)
                beam((.493+sign*.137, -.16, ht), (.493+sign*.137, .16, ht), .009, rubber, pivot=.285)
            for j in range(3):
                beam((.365+j*.129, sign*.145, top-.162), (.358+j*.135, sign*.16, top), .006, rubber, 3, .285)
                beam((.492+sign*.122, -.138+j*.138, top-.162),
                     (.493+sign*.137, -.15+j*.15, top), .006, rubber, 3, .285)


def _cycles(k):
    paint = ("415462", "333438", "434946", "7c969b", "bcbfb3", "496277",
             "303b42", "5b767a", "e4e4da", "54373a", "403f42", "645045")
    rng = random.Random(1313)
    # Offset spokes, handlebars and saddles. Leave the old physical banks
    # and the access lane from the plaza to the postal tricycle unchanged.
    for i, y in enumerate((2.096, 2.716, 3.397, 3.98, 4.534, 5.196, 5.884, 6.643,
                           7.462, 8.109, 8.674, 9.291, 9.82, 10.403, 10.932, 11.494,
                           12.051, 12.605, 13.141, 13.644, 14.18, 14.687, 15.247,
                           15.792, 16.303)):
        yaw = rng.uniform(-.215, .204)
        if i in (0, 2, 4, 6, 9, 11, 14, 16, 17, 19, 21, 23):
            yaw += math.pi
        x = -7.642+rng.uniform(-.119, .111)
        if i == 1:
            x, yaw = -7.721, -.097
        if i == 8:
            x, yaw = -7.65, .03
        kind = ('scooter' if i == 8 else 'electric' if i in (0, 3, 7, 9, 15, 17, 21)
                else 'sport' if i in (1, 2, 6, 10, 18, 22) else 'city')
        _bicycle(k, x, y, yaw, i, paint[i % len(paint)], kind, kind == 'city' and i % 5 != 0)
    # These folded bikes occupy the 42 cm slot between existing stands.
    # Both ends leave room for the cross aisle and none crosses its boundary.
    for i, y in enumerate((2.85, 4.335, 5.828, 7.346)):
        yaw = (.5 if i in (0, 3) else -.5)*math.pi+.029*math.sin(1+i*1.4)
        _bicycle(k, -8.62, y, yaw, 70+i, ("43545b", "a9ad96", "624942", "4d6568")[i],
                 'folding', False, True)
    for a, b in ((1.89, 8.41), (8.44, 16.57)):
        k.barrier((-7.647, a), (-7.647, b), -.22, .727, 1.52)
    # The middle bank runs parallel to the curb.
    for i, y in enumerate((2.468, 4.01, 5.567, 7.095, 8.626, 10.19, 11.699)):
        _bicycle(k, -9.071+rng.uniform(-.053, .048), y, math.pi*(.5 if i % 2 else -.5)+rng.uniform(-.147, .153),
                 26+i, paint[(i+4) % len(paint)], 'electric' if i in (0, 2, 5) else 'city', i in (0, 4), True)
    k.barrier((-9.096, 1.68), (-9.096, 12.42), -.22, .718, .53)


def _parked_row(k):
    # Use only the sloping heel strip of the existing bank. The broad
    # stair behind it and the signed native bikes remain unobstructed.
    rng = random.Random(2751)
    for j, y in enumerate((1.926, 2.415, 2.704, 3.337, 3.805, 4.247, 4.869, 5.316, 5.814,
                           6.327, 6.861, 7.409, 7.946, 8.484, 9.019, 9.553, 10.031)):
        x = -9.97+rng.uniform(-.021, .037)
        a = rng.uniform(-.132, .141) + (math.pi if j % 2 else 0.)
        coat = ("69655a", "3e535e", "e2dfcf", "7e8d93", "293436", "404d49")[j % 6]
        _bicycle(k, x, y, a, 40+j, coat, 'electric' if j in (0, 2, 3, 6, 9, 14) else 'city',
                 j % 3 != 0, True)
    k.barrier((-10.013, 1.63), (-10.013, 10.34), -.394, .851, 1.174)


def _trees(k):
    # Parking roots use the sloping heel strip; the old roadside bank stays.
    for index, (x, y, z, radius, height) in enumerate([
            (-7.45, 17.48, _parking(17.48), 2.23, 5.94),
            (-10.10, 11.28, -.208, 2.72, 6.36),
            (-10.048, 2.979, .103, .739, 3.63),
            (2.402, 18.516, _plaza(18.516), 4.41, 10.35)]):
        trunk = (.126, .138, .078, .326)[index]
        if index != 3 and index != 2:
            k.box((x, y, z-.047), (.615, .617, .189), "827460")
            k.box((x, y, z+.049), (.579, .571, .036), "615037")
        k.barrier((x-trunk*.75, y), (x+trunk*.75, y), z-.16, z+2.1, trunk*1.7)
        lean = height*.021
        # Keep the fluted base behind the planted containers.
        yy = y+.065 if index == 3 else y
        root = (x, yy, z-.179)
        heel = (x-lean*.218, yy, z+(.79 if index == 2 else 1.02))
        fork = (x+lean*.179, y-lean, z+height*(.242 if index == 3 else .417))
        k.rod(root, heel, .222 if index == 3 else trunk, "d8d7c7", 9)
        k.rod(heel, fork, trunk*.911, "695747", 9)
        if index == 3:
            for j in range(6):
                a = 2.39996*j
                dx, dy = math.cos(a), math.sin(a)
                toe = (x+.451*dx, yy+.114*dy, z+.01)
                k.rod(toe, (x+dx*.195, yy+dy*.107, z+1.01), .078, "c5c4b4", 5)
                k.rod((x+dx*.195, yy+dy*.107, z+.931),
                      (fork[0]+dx*.181, fork[1]+dy*.127, fork[2]+.911),
                      .108, ("514132", "534338", "695448")[j % 3], 5)
        sprays = []
        for j in range(9):
            a = j*2.4+index*.7
            dx, dy = math.cos(a), math.sin(a)
            spread = (.767-.052*j)*radius
            h = height*(.64+.037*j)
            if index == 0 and j in (3, 8):
                # The two high sprays lean into the gap above the box row.
                # Keep the low fork, trunk, crosswalk and far-side trees clear.
                dx, dy, hh = (1.255, .14, .929) if j == 3 else (1.309, -.27, 1.222)
                spread, h = radius, height*hh
            if index == 1:
                spread *= 1.22
            if index == 2:
                spread *= .81
                h *= .963
            if index == 3:
                # The heavy tree has a high, open fork and a lower limb
                # sweeping towards the central path. Keep its soffit clear.
                dx, dy, hh = ((-1.096, .05, .473), (-.719, -.16, .692),
                              (-.216, .04, .417), (.746, -.164, .565),
                              (.625, .054, .819), (-1.245, -.087, .882),
                              (.155, .115, .707), (-.181, -.173, .938),
                              (.861, .138, .45))[j]
                spread, h = radius, height*hh
            tip = (x+dx*spread, y+dy*spread, z+h)
            elbow = (fork[0]+dx*spread*.45, fork[1]+dy*spread*.42,
                     z+h*(.814 if index == 3 else .694))
            if index == 3:
                elbow = (elbow[0]+.177*math.cos(j), elbow[1], elbow[2])
            k.rod(fork, elbow, trunk*(.43 if index == 3 else .39),
                  ("685846", "56483f", "67594a")[j % 3], 5)
            k.rod(elbow, tip, trunk*(.354 if index == 3 else .236), "6c5942", 5)
            for side in (-1, 1):
                end = (tip[0]+side*.241*radius*dy, tip[1]-side*.241*radius*dx,
                       tip[2]+.046*height)
                k.rod(elbow, end, trunk*.16, "735f49", 4)
            # Each tip carries one shared, perforated canopy instead of
            # individual opaque leaves. The existing rods remain in the GLB.
            reach = radius*(.46, .532, .454, .328)[index]
            depth = height*(.148, .171, .145, .144)[index]
            if index == 0 and j in (3, 8):
                reach, depth = 1.441, 1.343
            if index == 3 and j in (0, 1, 5):
                reach, depth = ((2.216, 1.906) if j == 5 else (1.743, 1.609))
            if index == 3:
                # Fine secondary twigs beneath the high crown.
                for side in (-1, 1):
                    end = (tip[0]+side*.59, tip[1]+.34*side, tip[2]-.645)
                    joint = (elbow[0]+side*.312, elbow[1]-.081, elbow[2]+.155)
                    k.rod(elbow, joint, .048, "625244", 4)
                    k.rod(joint, end, .029, "615246", 4)
            sprays.append((*game(*tip), reach, depth, reach*.938))
        k.s.crown(f"hs1113.east.tree.{index+1}", f"华山 13 栋 · 门前乔木 {index+1}",
                  game(x, y, z), .003, sprays)


def _retire_bank_tubes(p, rgb, key):
    """The rail is a separate cream material on the five stone cap runs."""
    if key != "glb:hscourts:hscourts-east-scene":
        return False
    low, high = p.min(1), p.max(1)
    use = (np.all(rgb == (218, 208, 184), axis=1)
           & np.all(low > (-1002.85, 7.85, -413.43), axis=1)
           & np.all(high < (-995.65, 8.65, -389.02), axis=1))
    if np.count_nonzero(use) != 456:
        raise ValueError("Unexpected east bank railing")
    return use


def _bank_rail(k):
    """Three painted pipes over the existing cut-stone edge, in world metres."""
    runs = [(-995.69, -389.06), (-995.78, -393.), (-996.11, -399.60),
            (-997.04, -404.90), (-999.30, -409.60), (-1002.82, -413.40)]
    # The cap is Y=7.88. Its signed curb and guard support remain in place.
    # The two outside ends bend back within the original post footprint.
    white = "fffdf6"

    def rail(a, b, r):
        k.rod((np.asarray(a)-ORIGIN) @ BASIS.T, (np.asarray(b)-ORIGIN) @ BASIS.T,
              r, white, 7)

    for i, ((x, z), (u, v)) in enumerate(zip(runs, runs[1:])):
        length = math.hypot(u-x, v-z)
        def pt(t, y):
            return (x+(u-x)*t, y, z+(v-z)*t)
        a = .18/length if i == 0 else 0.
        b = 1.-.18/length if i == 4 else 1.
        n = 2 if not i else 3
        for j in range(n+(i==4)):
            t = a+(b-a)*j/n
            rail(pt(t, 7.868), pt(t, 8.954), .024)
        for h, r in ((8.228, .019), (8.595, .021), (8.955, .028)):
            rail(pt(a, h), pt(b, h), r)
        if i in (0, 4):
            t, sign = (a, -1) if i == 0 else (b, 1)
            last = pt(t, 8.955)
            for j in range(1, 9):
                angle = j*math.pi/8
                nxt = pt(t+sign*.18*math.sin(angle)/length, 8.775+.18*math.cos(angle))
                rail(last, nxt, .026)
                last = nxt


def _bank_shade(k):
    """Low outer limbs on the existing banyan and broadleaf above the east stairs.

    The signed roots are the first forks on terrain trees 544 and 4608. The start
    of each limb is inside the common stem volume of all three detail levels.
    Site geometry adds no second bole, collision body or navigation blocker.
    """
    def branch(a, b, r, ink):
        k.rod((np.asarray(a)-ORIGIN) @ BASIS.T, (np.asarray(b)-ORIGIN) @ BASIS.T,
              r, ink, 5)

    def crown(index, forks):
        sprays = []
        for stem, shoulder, radius, heads in forks:
            branch(stem, shoulder, radius, "594638")
            for tip, axes in heads:
                # The elbow carries two diverging leaf-bearing shoots.
                delta = np.asarray(tip)-shoulder
                bend = shoulder + delta*.61 + (0., .36, 0.)
                branch(shoulder, bend, .63*radius, "684e3b")
                branch(bend, tip, .41*radius, "705748")
                side = bend + delta*.24 + (.42, -.42, .43)
                branch(bend, side, .24*radius, "77624e")
                sprays.append((*tip, *axes))
        # Picking uses the lowest new fork as the origin, preserving the independently pickable native trunk.
        root = min((f[0] for f in forks), key=lambda p: p[1])
        k.s.crown(f"hs1113.east.native.{index}", "华山 13 栋 · 东岸树冠",
                  root, 0., sprays)

    crown(544, [
        ((-993.85, 10.86, -398.66), (-994.15, 13.67, -395.41), .148, [
            ((-994.41, 14.13, -392.62), (2.46, 1.91, 2.79)),
            ((-993.86, 17.29, -390.11), (2.19, 2.43, 3.12))]),
        ((-993.86, 11.43, -398.64), (-994.05, 17.65, -395.94), .142, [
            ((-994.92, 21.24, -389.91), (2.73, 2.66, 3.43)),
            ((-994.13, 17.91, -396.37), (2.25, 2.16, 2.91))]),
        ((-993.86, 10.72, -398.69), (-995.12, 13.94, -402.25), .151, [
            ((-995.56, 14.17, -404.24), (2.49, 2.03, 2.89)),
            ((-996.48, 15.23, -407.97), (2.74, 2.43, 3.37))]),
        ((-993.85, 11.36, -398.62), (-994.44, 16.44, -403.19), .139, [
            ((-994.66, 19.53, -403.80), (2.65, 2.51, 3.22)),
            ((-996.78, 19.02, -408.94), (2.71, 2.78, 3.68))])])
    crown(4608, [
        ((-997.46, 11.98, -424.52), (-997.46, 14.15, -421.41), .101, [
            ((-998.18, 14.69, -419.15), (2.57, 1.92, 3.01)),
            ((-996.55, 15.48, -416.11), (2.58, 2.45, 3.52))]),
        ((-997.46, 12.61, -424.51), (-997.72, 16.72, -421.21), .097, [
            ((-997.45, 18.97, -417.92), (2.79, 2.75, 3.06)),
            ((-997.54, 19.31, -422.15), (2.95, 2.46, 3.18))])])




def build(s):
    s.cut_render(_visual)
    s.cut_render(_retire_bank_tubes)
    s.cut_contact(_physical)
    k = Kit(s)
    _doors(k)
    _ledge(k)
    _apron(k)
    _balustrades(k)
    _pole_and_rail(k)
    _planters(k)
    _cycles(k)
    _parked_row(k)
    _trees(k)
    _bank_rail(k)
    _bank_shade(k)
