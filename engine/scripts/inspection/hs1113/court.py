# SPDX-License-Identifier: MIT
"""Huashan 11–12. Detail pass over the installed lower court.

All positions here use the same east / north / height metre frame as the
authored charging apron in tools/gamekit. Kit maps them to the game frame.
The inhabited No. 12 wing, stair treads and living trees
remain at their surveyed positions. The extended two-sided rack carries
the same pair of foot aisles, joined at its new lakeside end.

Clip 2 shows the court from the lake: a pair of exposed north galleries
below the existing upper rooms, a round corner and a white band under each
slab. The tiled aisle runs between the wall chargers and double-sided shed.
Clip 5 looks back from the stair head. Parked scooters flank the landing,
outside the 1.50 m stair. Hidden dimensions and occupancy are estimates.
"""
import math
from pathlib import Path
from random import Random
import sys

import numpy as np

import survey

# Reuse the original game's parked two-wheelers. No Blender or external art
# is needed to recover their dimensions or model the pitched landing.
_GAMEKIT = str(Path(__file__).resolve().parents[4] / "tools/gamekit")
sys.path.insert(0, _GAMEKIT)
try:
    from huashan_scene import Scene as Model
    from huashan_ten import Parked, PAVING, bike
    from huashan_shelters import _safety as safety, FLOOR as kit_floor
finally:
    sys.path.remove(_GAMEKIT)

FLOOR = -1.55
CREAM = "ece9dd"
WHITE = "f5f2e9"
BAND = "9eafa8"
IRON = "697877"
SHADOW = "777572"
BRICK = "b87b71"
SILL = "c5bfb2"


def game(q):
    x, n, h = q
    return x, h, -n


def tiles(p, uv):
    """Local UV change on the 11–12 court only, including its two outer aprons.

    The asset is shared with the lower No. 9 parking. Keep those UVs and
    the embedded texture byte-identical. Retain the two-tile red courses
    on a smaller module and keep the longitudinal band centred on the stair.
    """
    select = ((p[:, :, 0].min(1) > -1086.01) & (p[:, :, 0].max(1) < -1023.99)
              & (p[:, :, 2].min(1) > -367.01) & (p[:, :, 2].max(1) < -339.99)
              & (p[:, :, 1].max(1) < -1.4))
    q = p[select]
    fresh = np.stack(((q[:, :, 0]+1066.42)/1.68, (-q[:, :, 2]-355.50)/1.68), axis=-1)
    return select, fresh + 1/24


class Kit(Model):
    """Adapter for the original metric mesh, bar and parked scooter tools."""

    def __init__(self, scene):
        self.s = scene
        self.barriers = []
        chunks = [p for p, key in survey.contact_blocks()
                  if key.startswith("surface.hsreal-lower-paving.")]
        p = np.concatenate(chunks).astype(float)
        near = ((p[:, :, 0].max(1) > -1086) & (p[:, :, 0].min(1) < -1001)
                & (p[:, :, 2].min(1) < -339) & (p[:, :, 2].max(1) > -364))
        a, b, c = p[near].transpose(1, 0, 2)
        self.faces = (a, b, c, (b[:, 2]-c[:, 2])*(a[:, 0]-c[:, 0])
                       + (c[:, 0]-b[:, 0])*(a[:, 2]-c[:, 2]))

    def height(self, x, n):
        """Barycentric height on the actual centimetre-quantised paving."""
        a, b, c, det = self.faces
        with np.errstate(invalid="ignore", divide="ignore"):
            u = ((b[:, 2]-c[:, 2])*(x-c[:, 0])+(c[:, 0]-b[:, 0])*(-n-c[:, 2]))/det
            v = ((c[:, 2]-a[:, 2])*(x-c[:, 0])+(a[:, 0]-c[:, 0])*(-n-c[:, 2]))/det
            mask = (u >= -1e-6) & (v >= -1e-6) & (u+v <= 1.000001)
            y = u*a[:, 1]+v*b[:, 1]+(1-u-v)*c[:, 1]
        if not mask.any():
            raise ValueError(f"Missing lower court paving at {x}, {n}")
        return float(np.max(y[mask]))

    def ground(self, x, n):
        return self.height(x, n)-PAVING

    def mesh(self, vertices, faces, color):
        xyz = [game(q) for q in vertices]
        for face in faces:
            for j in range(2, len(face)):
                self.s.tri(xyz[face[0]], xyz[face[j-1]], xyz[face[j]], color)

    def panel(self, a, b, c, d, color, contact=None):
        v = [game(q) for q in (a, b, c, d)]
        if color:
            self.s.quad(*v, color)
        if contact:
            getattr(self.s, contact)(*v)

    def plane(self, a, b, low, high, color, wall=False):
        self.panel((*a, low), (*b, low), (*b, high), (*a, high), color,
                   "wall" if wall else None)

    def vehicle_contact(self, v, half_width=.222, half_length=.70, h=1.01):
        """Keep each contact hull aligned with its own front and rear axles."""
        pts = [(-half_width,-half_length), (half_width,-half_length),
               (half_width,half_length), (-half_width,half_length)]
        for a, b in zip(pts, pts[1:]+pts[:1]):
            self.panel(v.at(*a, .006), v.at(*b, .006), v.at(*b, h), v.at(*a, h), None, "wall")


def _corner(k, z):
    # The brick end runs south behind the lake-facing return. The short arc
    # connects the gallery aris to the west end without a rectangular overhang.
    # Two tangent quarter-circles. The short tail dies into the jamb rather
    # than continuing above the western ground-floor windows.
    pivot = (-1048.99, 339.63)
    tail = (-1049.73, 339.63)
    edge, inner, outer = [], [], []
    for j in range(26):
        t = 1.5*math.pi-j*math.pi/20 if j < 10 else math.pi-(j-10)*math.pi/30
        cx, cy = tail if j < 10 else pivot
        radius = 1.03 if j < 10 else 1.77
        ca, sa = math.cos(t), math.sin(t)
        edge.append((cx+radius*ca, cy+radius*sa))
        outer.append((cx+(radius+.095)*ca, cy+(radius+.095)*sa))
        inner.append((-1049.67, 338.60+j*.11) if j < 11 else
                     (-1049.67+.68*(j-10)/15, 339.70+.329*(j-10)/15))
    for i, (a, b) in enumerate(zip(edge, edge[1:])):
        c, d = inner[i+1], inner[i]
        k.panel((*d, z), (*c, z), (*b, z), (*a, z), "ccc6b9", "floor")
        k.panel((*a, z-.35), (*b, z-.35), (*c, z-.35), (*d, z-.35), CREAM)
        # A solid pale bullnose and continuous soffit wrap under both decks.
        o, p = outer[i], outer[i+1]
        k.panel((*o, z-.295), (*p, z-.295), (*b, z-.35), (*a, z-.35), SILL)
        k.plane(p, o, z-.295, z-.155, WHITE)
        k.plane(p, o, z-.155, z-.064, BAND)
        k.plane(p, o, z-.064, z+.041, WHITE)
        k.panel((*b, z+.041), (*p, z+.041), (*o, z+.041), (*a, z+.041), CREAM)
        if i < 9:
            k.plane(b, a, z+.04, z+.85, BRICK)
            k.beam((*a, z+.856), (*b, z+.856), .127, .063, WHITE)
        k.plane(b, a, z+.04, z+1.01, None, True)
        for y in (.185, .398, .604, .806, 1.015):
            k.beam((*a, z+y), (*b, z+y), .042, .042 if y < 1 else .058,
                   "85918e" if y < 1 else CREAM)
        if i in (0, 5, 9, 13, 17, 21, 24):
            k.box((*a, z+.53), (.054, .054, .993), CREAM)
    a, b = edge[0], inner[0]
    k.plane(a, b, z-.35, z+.04, CREAM)
    k.plane(a, b, z+.04, z+.965, BRICK, True)
    k.beam((*a, z+.97), (*b, z+.97), .082, .084, WHITE)


def _gallery(k, z, story):
    """Two open decks between the old basement windows and the upper balcony."""
    west, east = -1048.99, -1021.0
    front, back = 341.4, 340.029
    width = east-west
    u = (east+west)/2
    for lo, hi, depth, color in ((-.35, -.286, 1.340, SILL),
                                 (-.286, -.154, 1.371, WHITE),
                                 (-.154, -.062, 1.377, BAND),
                                 (-.062, .0, 1.371, CREAM)):
        k.box((u, back+depth/2, z+(lo+hi)*.5), (width, depth, hi-lo), color)
    k.panel((west, back, z), (east, back, z), (east, front, z), (west, front, z),
            None, "floor")
    for lo, hi, color in ((-.294, -.155, WHITE), (-.155, -.064, BAND), (-.064, .041, WHITE)):
        k.box((west+.763, front+.045, z+(lo+hi)/2), (1.526, .099, hi-lo), color)
    k.box((u, front-.033, z+.023), (width, .133, .046), WHITE)
    k.box((u, front-.023, z+1.017), (width, .066, .055), WHITE)
    k.plane((east, front), (west, front), z, z+1.04, None, True)
    k.plane((east, back), (east, front), z, z+1.04, None, True)
    k.box((east-.065, (front+back)*.5, z+.43), (.13, front-back, .86), BRICK)
    k.box((east-.065, (front+back)*.5, z+.867), (.17, front-back, .063), CREAM)
    k.beam((east-.045, back, z+1.017), (east-.045, front, z+1.017), .052, .055, WHITE)
    pitch = width/7
    for j in range(7):
        x = west + (j+.5)*pitch
        # Two short coral aprons per bay, open in between with four rails.
        for sign in (-1, 1):
            mid = x + sign*pitch*.25
            w = 1.128 if j not in (2, 5) else .89
            k.box((mid, front-.046, z+.421), (w, .115, .776), BRICK)
            k.box((mid, front-.046, z+.839), (w+.04, .144, .06), WHITE)
            for side in (-1, 1):
                k.box((mid+side*(w*.5+.018), front-.044, z+.531), (.041, .099, .942), CREAM)
            for d in (-1, 1):
                k.box((mid+d*(pitch/8+w/4), front-.036, z+.526),
                      (.035, .036, .982), IRON)
            for h in (.20, .403, .606, .806):
                length = (pitch*.5-w)*.5
                for d in (-1, 1):
                    k.box((mid+d*(w+length)/2, front-.035, z+h),
                          (length, .038, .038), "828781")
        # Recessed wall, a runner between each pair of beams, and the
        # casing of the fluorescent strip visible in the clip from the lake.
        x0 = west + j*pitch
        k.box((x0+.04, 340.69, z-.438), (.134, 1.239, .178), CREAM)
        k.box((x+.015, 340.737, z-.371), (1.02, .132, .045), "a9b5b4")
        k.box((x+.015, 340.737, z-.402), (.943, .092, .021), "fffae5")
        if not story:
            # Fit door pairs in the gap beside each preserved rear sash.
            p = -1049.77 + (j+1)*(28.77/7)-.608
            k.box((p, 340.084, z+1.115), (.945, .077, 2.229), CREAM)
            k.box((p, 340.130, z+1.071), (.823, .034, 2.139), "465453")
            k.box((p, 340.154, z+1.645), (.679, .017, .691), "788b8e")
            k.box((p, 340.157, z+.644), (.683, .015, .961), "62706d")
            k.box((p+.27, 340.181, z+1.047), (.105, .032, .039), SILL)
            k.box((p, 340.141, z+2.358), (.354, .036, .137), "438077")
    _corner(k, z)


def _bike(k, x, n, yaw, paint, detail=False, slim=False, covered=False):
    v = Parked(k, x, n, yaw)
    bike(v, paint, private=True, detail=detail, slim=slim, covered=covered)
    if slim and x > -1009:
        k.vehicle_contact(v, .128, .635, .98)
    else:
        k.vehicle_contact(v)
    # Unlit mirrors and the grip stand out against the white charger screens.
    if detail:
        for sign in (-1, 1):
            v.beam((sign*.211, .227, 1.029), (sign*.284, .25, 1.172), .013, .013, IRON)
            v.box(sign*.296, .249, 1.18, .112, .034, .067, "363e44")
            v.box(sign*.296, .229, 1.18, .089, .008, .048, "819398")
    if covered:
        # Protective skirt, draped below the saddle and past both foot wells.
        v.shell("6b7476", (.275, .132, .442, .307), (.542, .184, .368, .338),
                (.832, .309, .269, .196))


def _pedal(k, x, n, yaw, paint):
    """Slim private bicycle with a step-through frame, mudguards and basket."""
    v = Parked(k, x, n, yaw, front=.516, rear=-.518)

    def rod(a, b, t=.029, color=paint):
        v.beam(a, b, t, t, color)

    for j, y in enumerate((-.518, .516)):
        arc = [(math.cos(t)*.293+y, math.sin(t)*.293+.293)
               for t in np.linspace(0., math.tau, 15)]
        for i, (a, b) in enumerate(zip(arc, arc[1:])):
            rod((0., *a), (0., *b), .039, "333537")
            if i % 2 == 0:
                rod((0., y, .293), (0., *a), .009, "a3a59d")
        for sign in (-1, 1):
            rod((sign*.044, y, .294), (sign*.054, .413 if j else -.19, .674), .021, IRON)
    rod((0., -.518, .293), (0., -.065, .287), .034)
    rod((0., -.065, .287), (0., -.211, .784), .044)
    rod((0., -.065, .287), (0., .143, .39), .044)
    rod((0., .143, .39), (0., .416, .725), .039)
    rod((0., .41, .595), (0., .376, .991), .035, "878b85")
    rod((-.265, .346, 1.022), (.265, .346, 1.022), .028, "808781")
    rod((0., .376, .978), (0., .346, 1.022), .036, IRON)
    v.box(0., -.207, .81, .197, .235, .067, "3f3a38")
    v.box(0., -.532, .656, .169, .279, .025, IRON)
    v.box(0., .574, .684, .308, .226, .023, "3d4947")
    for a in (-.132, 0., .132):
        rod((a, .676, .693), (a, .709, .934), .014, IRON)
    for h in (.763, .836, .916):
        v.box(0., .697, h, .322, .018, .015, "4b5452")
        for sign in (-1, 1):
            v.box(.15*sign, .583, h, .017, .24, .016, "4b5452")
    k.vehicle_contact(v, .15, .68, .836)


def _parking(k):
    # Identify vacancies by index within each unchanged 0.88 m yellow bay.
    # The near end, white partitions, fire cart and foot aisle stay intact.
    rows = [
        (-1072., 363.51, -1, (3, 6, 9, 12, 15, 18)),
        (-1049.36, 340.25, 1, (9,)),
        (-1066.42, 358.06, 1, (3, 6, 11, 18)),
        (-1066.42, 358.06, -1, (5, 9, 17)),
    ]
    rng = Random(111212)
    paints = ("253343", "cfc6b5", "753437", "2f3939", "465753", "45434b", "bcb8a4")
    for row, (start, line, side, spaces) in enumerate(rows):
        for j in spaces:
            x = start + .44 + j*.88
            n = line + side*rng.uniform(1.17, 1.29)
            yaw = (0 if side == -1 else math.pi) + rng.uniform(-.071, .071)
            if (row, j) in ((0, 3), (0, 12), (2, 11)):
                _pedal(k, x, n, yaw, "58675f" if j != 12 else "68605a")
            else:
                _bike(k, x, n, yaw, rng.choice(paints), detail=j in (3, 6, 9),
                      slim=j in (5, 17, 18), covered=(row, j) in ((2, 3), (0, 9)))
    # A rear row faces the flight. Wheels rest on the sloping pavement and
    # stay outside both stair cheeks, the tree well and the long approach.
    # The offside stand and the outer 0.806 m tree ring both need clearance.
    _bike(k, -1007.145, 356.541, 1.325, "457e82", True, True)
    _bike(k, -1006.39, 354.315, 1.372, "483740", True)
    _bike(k, -1006.025, 353.34, 1.509, "d3cebd", True, True)
    _bike(k, -1007.120, 352.65, 1.684, "48585a", True, False, True)
    _parking_lines(k)


def _parking_lines(k):
    """Fit paint to the original paving triangles, including the crossfall."""
    stripes = [(-1058.884, -1051.218, v-.0285, v+.0285) for v in (343.13, 345.11)]
    stripes += [(x-.024, x+.024, 343.1585, 345.0815)
                for x in (-1058.86+j*.846 for j in range(10))]
    for a, b in ((-1059., -1054.08), (-1052.03, -1048.)):
        stripes.append((a-.0235, b+.0235, 346.364, 346.416))
        stripes.extend((x-.0235, x+.0235, 346.416, 348.392) for x in (a, b))
    _paint(k, stripes, "d4ad5f")


def _paint(k, stripes, paint):
    if hasattr(k, "shore_faces"):
        p = k.shore_faces
    else:
        tiles = [p for p, _, key, _, _ in survey.glb_blocks((-1060., -349., -1047., -343.))
                 if key in ("glb:hsmosaic:hsmosaic-lakeside-18", "glb:hsmosaic:"+_MOSAIC)]
        p = np.concatenate(tiles).astype(float)
    for x0, x1, n0, n1 in stripes:
        chosen = ((p[:, :, 0].max(1) > x0) & (p[:, :, 0].min(1) < x1)
                  & (p[:, :, 2].max(1) > -n1) & (p[:, :, 2].min(1) < -n0))
        area = 0.
        for triangle in p[chosen]:
            for v in _divide(triangle, 0, (x0, x1)):
                if not x0 < np.mean(v, axis=0)[0] < x1:
                    continue
                for clipped in _divide(v, 2, (-n1, -n0)):
                    if not n0 < -np.mean(clipped, axis=0)[2] < n1:
                        continue
                    poly = np.array(clipped)+[0., .005, 0.]
                    for i in range(1, len(poly)-1):
                        q = poly[[0, i, i+1]].astype("f4").astype(float)
                        patch = abs(np.cross(q[1]-q[0], q[2]-q[0])[1])*.5
                        if patch > 1e-9:
                            k.s.tri(*q, paint)
                            area += patch
        if abs(area-(x1-x0)*(n1-n0)) > .0005:
            raise ValueError(f"Missing parking paint support at {x0}, {n0}")


def _forecourt_parking(k):
    """Unoccupied, fixed site props. No riders, fleet assets or bay edits.

    Clip 2, 00:14 through 00:21. Leave a break in the two staggered lines
    at x=-1053.12 and retain the walk past the gallery at n=344.2.
    """
    # The existing six bikes at n=349.42 stay in place. Mix in a short
    # second row on the foreground side, including two empty yellow bays.
    for x, n, turn, paint, close in (
        (-1058.31, 347.36, .165, "e8b323", True),
        (-1056.72, 347.52, -.081, "dfad31", True),
        (-1055.68, 347.35, .117, "4289b8", True),
        (-1054.66, 347.47, -.09, "3297c3", False),
        (-1051.63, 347.49, .061, "e2ad26", False),
        (-1050.68, 347.32, .189, "3e90bd", False),
        (-1057.63, 349.44, -.138, "427fa1", False),
        (-1056.69, 349.27, .115, "e7b529", False),
        (-1048.49, 349.59, .036, "d9a224", False),
    ):
        v = Parked(k, x, n, turn)
        bike(v, paint, detail=close)
        if not close:
            v.shell("313739", (.611, .549, .276, .193), (.774, .561, .317, .253))
            v.box(0., -.364, .742, .164, .177, .106, "43484b")
        k.vehicle_contact(v, .212, .69, 1.)
    # In the same clip the rectangular planting bed divides the white
    # screens beside the private bikes. Keep both ends of the charger open.
    for x, n, yaw, paint, detailed in (
        (-1055.83, 341.28, 2.93, "d2c5b3", False),
        (-1054.94, 341.46, 3.07, "403f44", True),
        (-1054.04, 341.38, 3.21, "536058", False),
        (-1050.49, 341.92, 3.24, "d6d2c4", True),
        (-1035.75, 341.54, 3.23, "424450", False),
        (-1034.77, 341.46, 2.97, "505557", False),
        (-1033.89, 341.61, 3.11, "77534a", False),
    ):
        _bike(k, x, n, yaw, paint, detail=detailed, slim=not detailed)
    # Narrow white privacy panels on the inside faces of the existing
    # planter. Their posts and lower edge remain within its own kerb.
    for x in (-1053.19, -1051.16):
        k.box((x, 341.48, FLOOR+.886), (.049, 1.749, 1.364), "d8d8d1")
        for n in (340.594, 342.365):
            k.box((x, n, FLOOR+.896), (.058, .039, 1.422), "80867f")
        k.box((x, 341.48, FLOOR+1.583), (.06, 1.78, .031), "90918a")


def _well(k, x, n, r, rng):
    # Keep the signed trunk, rim, planting and collider. Buttress roots
    # emerge within the rim and end below the existing dark soil surface.
    for j in range(6):
        a = j * math.tau/6 + rng.uniform(-.12, .12)
        ca, sa = math.cos(a), math.sin(a)
        length = rng.uniform(.66, .89)*(r-.106)
        b = (x+ca*length, n+sa*length, FLOOR+.043)
        p = (x+ca*.073, n+sa*.073, FLOOR+rng.uniform(.21, .35))
        u = (x+ca*.142-sa*.072, n+sa*.142+ca*.072, FLOOR+.052)
        v = (x+ca*.142+sa*.072, n+sa*.142-ca*.072, FLOOR+.052)
        k.mesh([b, p, u, v], [(0, 1, 2), (0, 3, 1)], "554535")
    # Fine segmented joints break the repeated smooth tree-well outline.
    for j in range(0, 24, 2):
        a = j*math.pi/12
        ca, sa = math.cos(a), math.sin(a)
        k.box((x+r*ca, n+r*sa, FLOOR+.1355), (.14, .011, .003), "877c6d", a)
    for j in range(17):
        a = rng.uniform(0., math.tau)
        d = rng.uniform(.48, .82)*(r-.10)
        cx, cy = x+d*math.cos(a), n+d*math.sin(a)
        for _ in range(3):
            turn = rng.uniform(0., math.tau)
            u, v = math.cos(turn), math.sin(turn)
            w = rng.uniform(.045, .102)
            k.mesh([(cx, cy, FLOOR+.057),
                    (cx+w*u-.018*v, cy+w*v+.018*u, FLOOR+.113),
                    (cx+1.61*w*u, cy+1.61*w*v, FLOOR+rng.uniform(.10, .153)),
                    (cx+w*u+.018*v, cy+w*v-.018*u, FLOOR+.106)],
                   [(0, 3, 2), (0, 2, 1)], rng.choice(("606f36", "53743d", "455e31", "72814c")))


def _edge(k):
    rng = Random(481111)
    for x, n in ((-1027.23, 352.20), (-1028.35, 358.32), (-1031.17, 352.38),
                 (-1034.34, 358.53), (-1043.87, 358.91), (-1046.15, 351.74),
                 (-1050.24, 362.65)):
        _well(k, x, n, 1.19 if n == 358.91 else .735, rng)
    # Polished grip caps and the short returned tails curve down over the
    # last post. They follow the existing four runs without reducing CLEAR.
    for n in (354.625, 356.375):
        x, h = -1024., FLOOR
        for i, steps in enumerate((12, 12, 12, 13)):
            end, rise = x+.26*steps, h+.15*steps
            k.beam((x, n, h+1.019), (end, n, rise+1.019), .058, .032, "b7c2be")
            if i != 3:
                x = end+(16.-.26*49)/3
                k.beam((end, n, rise+1.019), (x, n, rise+1.019), .058, .032, "c7cbc4")
            h = rise
        for x, z in ((-1024., FLOOR), (-1008., 5.8)):
            k.cylinder((x, n, z+.366), .055, .164, "9b9f9b", 10)
            k.cylinder((x, n, z+1.009), .043, .072, "d9d9cc", 10)


def _limb(k, a, b, r0, r1, paint, count=6):
    """Taper a limb between two branch junctions in east/north/up metres."""
    a, b = np.array(a), np.array(b)
    axis = b-a
    axis /= np.linalg.norm(axis)
    tangent = np.cross(axis, [1., 0., 0.] if abs(axis[0]) < .85 else [0., 1., 0.])
    tangent /= np.linalg.norm(tangent)
    side = np.cross(axis, tangent)
    ring = [math.cos(t)*tangent + math.sin(t)*side
            for t in np.arange(count)*math.tau/count]
    for u, v in zip(ring, ring[1:]+ring[:1]):
        k.panel(a+r0*u, a+r0*v, b+r1*v, b+r1*u, paint)


def _planter_trees(k):
    """Fill the existing rectangular beds with native leafy sprays.

    These four new stems stay over the interior of the signed planting
    underlay. Preserve the existing bed, lip, original tree and foot route.
    """
    trees = (
        # x, n, top fork height, crown radius, base radius, aspect
        (-1051.54, 340.98, 6.26, 2.07, .117, .59),
        (-1025.35, 346.97, 7.56, 3.25, .164, 1.62),
        (-1025.13, 350.57, 8.14, 3.15, .173, -.83),
        (-1025.41, 360.54, 8.58, 3.41, .188, .85),
    )
    for i, (x, n, h, radius, width, angle) in enumerate(trees):
        z = k.height(x, n)+.111
        root = (x, n, z)
        dx, dy = math.cos(angle), math.sin(angle)
        lean = (-.27 if i == 0 else .19)*dx
        heel = (x+lean*.19, n+.063*dy, z+.866)
        fork = (x+lean, n+.182*dy, z+h*.361)
        _limb(k, (x, n, z-.073), heel, width*1.21, width, "d4d2c3", 9)
        _limb(k, heel, fork, width, width*.80, "675441", 9)
        # Match a slender stem blocker inside the already signed raised bed.
        # Leaf clusters and individual branches are visual only.
        for j in range(5):
            u, v = j*math.tau/5, (j+1)*math.tau/5
            k.plane((x+width*math.cos(u), n+width*math.sin(u)),
                    (x+width*math.cos(v), n+width*math.sin(v)), z-.05, z+1.95, None, True)
        sprays = []
        for j in range(9):
            turn = angle+j*2.39996
            c, s = math.cos(turn), math.sin(turn)
            spread = radius*(.79-.052*j)
            rise = h*(.586+.048*j)
            xx = x+c*spread
            if i == 0:
                xx = min(xx, -1051.66)
            tip = (xx, n+spread*s, z+rise)
            elbow = (fork[0]+(xx-fork[0])*.58, fork[1]+spread*s*.53, z+rise*.747)
            _limb(k, fork, elbow, width*.47, width*.30, "685844")
            _limb(k, elbow, tip, width*.30, width*.109, "6e604e", 5)
            for side in (-1., 1.):
                twig = (tip[0]+side*.188*radius*s, tip[1]-side*.188*radius*c, tip[2]-.219)
                _limb(k, elbow, twig, width*.145, width*.068, "78654f", 4)
            r = radius*(.452 if j % 3 else .509)
            sprays.append((*game(tip), r, h*.139, r*.971))
        k.s.crown(f"hs1113.court.tree.{i+1}", f"华山 11、12 栋 · 庭院树池 {i+1}",
                  game(root), angle, sprays)


# Clip 2, frames 52–212. In plan the curb cuts diagonally across the rows.
# The midpoint of the first pair of posts is 3.10 m from the road edge.
# The second row stops at the existing rectangular tree bed on the north.
_RIDGE = 358.06
_DOUBLE = (-1075.91, -1072.39, -1068.87, -1066.42)
_WALL = (-1083.31, -1079.79, -1077.15)
_FASCIA = "914733"
_STEEL = "797b7a"
_POST = "deddd4"
_GOLD = "dab247"


def _old_cart(p, expected):
    """Signed footprint of the old end trolley, excluding both post bases."""
    m = ((p[:, :, 0].min(1) > -1066.91) & (p[:, :, 0].max(1) < -1066.50)
         & (p[:, :, 1].min(1) >= -1.551) & (p[:, :, 1].max(1) < -.655)
         & (p[:, :, 2].min(1) > -358.50) & (p[:, :, 2].max(1) < -357.59))
    if expected == 384:
        m &= ~np.all(abs(p[:, :, 0]+1066.5115) < .0002, axis=1)
    if int(m.sum()) != expected:
        raise ValueError(f"Unexpected charging equipment footprint {m.sum()} != {expected}")
    return m


def _retire_trolley(p, rgb, key):
    if key == "glb:hscourtyard:hscourtyard-shelters-7":
        return _old_cart(p, 384)
    if key == "glb:hscanopy:hscanopy-ten-7":
        return _old_cart(p, 184)
    return False


def _retire_cart_hull(p, key):
    return _old_cart(p, 12) if key == "surface.hsreal-east-rail.-34.-12" else False


def _roof(k, posts, peaks, n, eave, wall):
    """Same red folded sheets as the old sheds, graded along the ridge.

    Join the double canopy to the last intact exposed rafter, which is
    retained as a cross-member. Terminate the new sheets at its old edge.
    Each segment shares both heights at a post. No joint carries two caps.
    """
    side = 1 if eave > n else -1
    last = posts[-1]+(.137 if wall else -.177)
    xs = [posts[0]-(.08 if wall else .177), *posts[1:-1], last]
    for i, (a, b) in enumerate(zip(xs, xs[1:])):
        def top(x):
            return peaks[i]+(peaks[i+1]-peaks[i])*(x-a)/(b-a)

        folds = round((b-a)/.18)
        section = [(a, 0.)]
        for step in range(folds):
            for t, h in ((.17, 0.), (.27, .029), (.45, .029), (.55, 0.)):
                section.append((a+(b-a)*(step+t)/folds, h))
        section.append((b, 0.))
        vertices = [(x, v, top(x)+h-d) for x, h in section for v, d in ((n, 0.), (eave, .19))]
        faces = [(j, j+2, j+3, j+1)[::side] for j in range(0, len(vertices)-2, 2)]
        k.mesh(vertices, faces, "a75436")
        # Closed underside, folded outer edge and the longitudinal purlins.
        y, z = peaks[i:i+2]
        cover = ((a, n, y-.067), (b, n, z-.067),
                 (b, eave, z-.257), (a, eave, y-.257))
        k.panel(*cover[::-side], "bb805a")
        k.beam((a, eave, y-.209), (b, eave, z-.209), .046, .104, _FASCIA)
        for t in (.1, .55, .96):
            v, drop = n+(eave-n)*t, .19*t+.093
            k.beam((a, v, y-drop), (b, v, z-drop), .052, .069, _STEEL)
        if wall or side > 0:
            k.beam((a, n, y+.033), (b if wall else min(b, posts[-1]-.196), n, z+.033),
                   .151, .049, "8e492e")
        # Like the existing signed roof, the low rail and soffit are a
        # barrier to tall vehicles. These surfaces never grant a new floor.
        for j in (0, 2):
            p, q = cover[j:j+2]
            drop = .064 if j == 0 else .082
            k.panel((*p[:2], p[2]-drop), (*q[:2], q[2]-drop),
                    (*q[:2], q[2]+.112), (*p[:2], p[2]+.112), None, "wall")
        lower = [(*p[:2], p[2]-.075) for p in cover]
        k.panel(*lower, None, "wall")
        for x, h in ((a, y), (b, z)):
            if x == a and i != 0 or x == b and (not wall or i+2 != len(xs)):
                continue
            k.beam((x, n, h-.06), (x, eave, h-.25), .063, .118, _POST)
            k.panel((x, n, h-.142), (x, eave, h-.332),
                    (x, eave, h-.15), (x, n, h+.04), None, "wall")


def _sill(k, a, b, bottom, top, ink, solid=False):
    z0, z1 = k.height(*a), k.height(*b)
    k.panel((*a, z0+bottom), (*b, z1+bottom), (*b, z1+top), (*a, z0+top),
            ink, "wall" if solid else None)


def _rack(k, posts, peaks, line, eave, wall):
    side = 1 if eave > line else -1
    steel = "5d5350" if wall else _POST
    for i, x in enumerate(posts):
        if not wall and i == len(posts)-1:
            continue
        n = line+side*(.425 if i == 0 and not wall else .136)
        ground = k.height(x, n)
        h = peaks[i]
        k.box((x, n, (ground+h-.1)/2), (.079, .086, h-.1-ground), steel)
        k.box((x, n, ground+.035), (.183, .176, .138), _STEEL)
        for dx in (-.049, .049):
            k.plane((x+dx, n-.045), (x+dx, n+.045), ground-.015, h-.096, None, True)
            k.plane((x-.049, n+dx), (x+.049, n+dx), ground-.015, h-.096, None, True)
        k.beam((x, line, h-.17), (x, eave-side*.056, h-.354), .069, .083, steel)
        k.beam((x, n, h-.812), (x, line+side*1.28, h-.283), .057, .061, steel)
        if wall:
            for z in (h-.812, h-.194):
                k.box((x, 363.791, z), (.178, .041, .206), steel)
                k.beam((x, n, z), (x, 363.787, z), .065, .074, steel)
        if i == 0 or i == len(posts)-1:
            continue
        # A white fire partition between the banks of charging sockets.
        inside, outside = line+side*.176, eave-side*.287
        for dx in (-.018, .018):
            a, b = (x+dx, inside), (x+dx, outside)
            if dx*side < 0:
                a, b = b, a
            _sill(k, a, b, .031, 1.57, "d4d7d5", True)
        z = k.height(x, outside)
        k.box((x, outside, z+.804), (.043, .034, 1.607), _STEEL)
        k.beam((x, inside, k.height(x, inside)+1.574), (x, outside, z+1.574),
               .046, .038, _STEEL)

    for a, b in zip(posts, posts[1:]):
        v = line+side*.178
        k.beam((a, v, k.height(a, v)+.91), (b, v, k.height(b, v)+.91), .052, .073, "c0916f")
        # Two physical faces enclose the centre board, leaving an open
        # eave on either aisle. No invisible wall crosses an empty bay.
        if not wall:
            v = line+side*.095
            _sill(k, (a, v), (b, v), .126, 1.55, "d5d7d5", True)
        else:
            _sill(k, (a, v), (b, v), .005, 1.14, None, True)


def _mark(k, posts, line, side, depth):
    """Separate the .88 m charging slots from both through aisles."""
    xs = [posts[0]]
    for a, b in zip(posts, posts[1:]):
        xs.extend(np.linspace(a, b, round((b-a)/.88)+1)[1:])
    for x in ((a+b)/2 for a, b in zip(xs, xs[1:])):
        n = line+side*.222
        h = k.height(x, n)+.951
        k.box((x, n, h), (.122, .064, .172), "ede8d7")
        k.box((x, n+side*.034, h-.011), (.071, .008, .064), "404850")
        k.box((x, n+side*.034, h+.053), (.037, .008, .012), "428e6b")
    n0, n1 = sorted((line+side*.302, line+side*depth))
    marks = [(xs[0]-.021, xs[-1], n-.027, n+.027) for n in (n0, n1)]
    # A seam on the existing marked line is already painted in the old rack.
    if posts == _DOUBLE:
        xs.pop()
    marks.extend((x-.021, x+.021, n0+.027, n1-.027) for x in xs)
    _paint(k, marks, _GOLD)


def _wall_corner(k):
    # The original tall back panel is continuous down to y=-3.48 m.
    # Set its white tile return directly on the sloping apron, including
    # the exposed end facing the lake. The existing wall supplies contact.
    a, b, front = -1084.035, -1083.525, 363.637
    lo, hi = k.height(a, front), k.height(b, front)
    k.panel((a, front, lo-.017), (b, front, hi-.017), (b, front, 2.5), (a, front, 2.5), "e3e2d9")
    k.plane((a, 363.906), (a, front), lo-.022, 2.5, "dcdbd3")
    k.plane((b, front), (b, 363.801), hi-.022, 2.5, "d4d2c9")
    for i in range(1, 5):
        x = a+(b-a)*i/5
        k.box((x, front-.002, (2.50+lo)/2), (.0045, .003, 2.5-lo), "aca99f")
    for z in np.arange(-2.5, 2.5, .138):
        k.box(((a+b)/2, front-.003, z), (b-a, .004, .0045), "aca99f")
    # The green wayfinding plate has a simple right arrow; no invented text.
    k.box((a+.221, front-.006, -.443), (.411, .015, .125), "38846d")
    k.box((a+.217, front-.017, -.443), (.272, .009, .013), WHITE)
    for sign in (-1, 1):
        k.beam((a+.34, front-.017, -.443), (a+.294, front-.017, -.443+sign*.039),
               .009, .012, WHITE)


def _trolley(k, x, n):
    """Use both wheels of the gamekit fire cart to fit it to this apron."""
    v = Parked(k, x+.08, n, 0., front=-.041, rear=-.433)

    class Cart(Model):
        def __init__(self):
            self.barriers = []

        def mesh(self, vertices, faces, color):
            k.mesh([v.at(u-.08, w, h-kit_floor) for u, w, h in vertices], faces, color)

    cart = Cart()
    safety(cart, 0., 0.)
    (centre, size, _), = cart.barriers
    a, b = centre[:2]
    w, d, h = size
    outline = [(x+a+u*w/2, n+b+t*d/2) for u, t in ((-1,-1), (1,-1), (1,1), (-1,1))]
    for l, r in zip(outline, outline[1:]+outline[:1]):
        _sill(k, l, r, -.012, h, None, True)


def _shelter_parking(k):
    """Fixed charging equipment and private two-wheelers on the sloping end."""
    _trolley(k, _DOUBLE[0]-.264, _RIDGE)
    _trolley(k, _WALL[0]-.332, 363.10)
    palette = ("25333a", "d0c2a9", "656069", "26272e", "8d4140", "45484c", "38645c")
    for line, side, slots in (
        (363.51, -1, (0, 1, 2, 4, 6)),
        (_RIDGE, 1, (0, 1, 2, 4, 6, 8, 10)),
        (_RIDGE, -1, (0, 1, 3, 5, 6, 8, 9)),
    ):
        wall = line != _RIDGE
        a = _WALL[0] if wall else _DOUBLE[0]
        for j in slots:
            x = a+(j+.5)*.88 if j < 8 else _DOUBLE[2]+(j-7.5)*(_DOUBLE[3]-_DOUBLE[2])/3
            n = line+side*((1.008 if wall else 1.213)+.036*math.sin(3+j*2.2))
            turn = (0. if side < 0 else math.pi)+.065*math.cos(j*1.61+side)
            color = palette[(j*3+side)%len(palette)]
            if j == 2 and wall:
                _pedal(k, x, n, turn, "434440")
            else:
                _bike(k, x, n, turn, "ded2b9" if wall and j == 0 else color,
                      detail=j == 0, covered=wall and j == 0, slim=j in (2, 5, 8))


def _shelters(k):
    """Add three bays to the double rack and two independent wall bays.

    Do not change a terrain sample, the building or the planted bed. The
    existing 355.50 and 360.785 m through-lines bracket the new canopy.
    """
    k.s.cut_render(_retire_trolley)
    k.s.cut_contact(_retire_cart_hull)
    _wall_corner(k)
    for posts, n, wall in ((_DOUBLE, _RIDGE, False), (_WALL, 363.51, True)):
        # Use the high side of the existing paving to maintain rider headroom.
        # The end rafters follow the slope, and all new feet meet their own
        # grade rather than projecting the old level apron out over the ramp.
        peaks = [k.height(x, n if wall else n+2.22)+2.68 for x in posts]
        if wall:
            peaks[0] += .238
        for side in ((-1,) if wall else (-1, 1)):
            eave = 361.73 if wall else n+side*2.27
            _roof(k, posts, peaks, n, eave, wall)
            _rack(k, posts, peaks, n, eave, wall)
            _mark(k, posts, n, side, 1.766 if wall else 2.12)
    # Keep the full walk to the original destination and detour round the
    # first trolley. The road and every other travel branch are unchanged.
    k.s.shed_approach = [(x, round(k.height(x, n), 3), -n) for x, n in (
        (-1076.25, 355.5), (-1077.05, 356.72), (-1077.2, 357.98),
        (-1077.2, 359.9), (-1076.35, 360.785), (-1075., 360.785))]
    k.s.canopy_start = len(k.s.triangles)
    _shelter_parking(k)


def build(scene):
    k = Kit(scene)
    scene.project("hsmosaic", "hsmosaic-lakeside-19", tiles)
    _gallery(k, 2.135, 0)
    _gallery(k, 5.82, 1)
    _parking(k)
    _forecourt_parking(k)
    _planter_trees(k)
    _edge(k)
    _lake_underlay(k)
    _shore(k)
    _banks(k)
    _bank_contacts(k.s)
    _bank_corner(k.s)
    _shelters(k)


# Use the original shore mitres in local coordinates. The road and its
# crossfall are read-only. All new surfacing lies on the courtyard side.
_SHORE = np.array([
    (329.76517, -1049.69727),
    (344.81208051982276, -1065.5037096047101),
    (362.5336705514361, -1085.714287000314),
    (383.52411, -1105.10546),
])
_SHOULDER = .933
_PADS = (3.81, 5.04, 20.95, 28.12)
_DRAINS = (8.16, 15.73, 24.07, 32.64)
_MOSAIC = "hsmosaic-lakeside-19"


def _station(p):
    """Continuous road-relative coordinates, including the two mitres."""
    n = -p[..., 2].astype(float)
    offset = p[..., 0]-np.interp(n, _SHORE[:, 0], _SHORE[:, 1])
    stretch = np.interp(n, [340, 344.1, 345.1, 362., 363., 365.],
                        [1.45, 1.45, 1.517, 1.517, 1.36, 1.36])
    d = offset/stretch
    return d, 1.505*(n-340.)-1.12*d


def _shoulder(t):
    # Three views put the centre of the new rack 3.10 m off the road
    # and 1.75 m off the ceramic seam. Widen only this part of the apron.
    return np.interp(t, [16., 20., 27., 31.], [_SHOULDER, 1.35, 1.35, _SHOULDER])


def _edge_selection(p, rgb, key):
    if key not in ("glb:hsmosaic:hsmosaic-lakeside-18", "glb:hsmosaic:"+_MOSAIC):
        return False
    d, t = _station(p)
    return ((p[:, :, 2].min(1) >= -365.001) & (p[:, :, 2].max(1) <= -339.999)
            & (p[:, :, 1].max(1) < -1.4) & ((d-_shoulder(t)).min(1) < .177)
            & (d.min(1) > -.002))


def _divide(rows, axis, stops):
    """Split a face into open intervals without projecting new elevations."""
    remaining = list(rows)
    for value in sorted(stops):
        if not remaining:
            return
        if max(p[axis] for p in remaining) <= value+1e-9:
            break
        if min(p[axis] for p in remaining) >= value-1e-9:
            continue
        left, right = [], []
        prev = remaining[-1]
        for cur in remaining:
            a, b = prev[axis]-value, cur[axis]-value
            if a*b < -1e-18:
                mid = prev+(cur-prev)*(a/(a-b))
                left.append(mid)
                right.append(mid)
            if b < 1e-9:
                left.append(cur)
            if b > -1e-9:
                right.append(cur)
            prev = cur
        if len(left) >= 3:
            yield left
        remaining = right
    if len(remaining) >= 3:
        yield remaining


def _inlay(d, t, seam):
    # Individual light concrete panels, a narrow lip and a fine separation
    # from the mosaic. The grate bars are flush with the walking surface.
    for s in _DRAINS:
        a = abs(t-s)
        if a < .218 and .315 < d < .737:
            if a > .192 or d < .339 or d > .713:
                return "58574d"
            if abs(d-.526) < .016:
                return "5e615b"
            return "303332" if int((t-s+.192)/.024) % 2 else "676962"
    for s in _PADS:
        a = abs(t-s)
        if a < .38 and .016 < d < .298:
            return "d4a840" if .094 < d < .223 and .083 < a < .277 else "414343"
    if d < .124:
        return "c0b8a9"
    if d < .135 or seam > -.012:
        return "8e8679"
    if t % 2.42 < .013:
        return "887f72"
    colors = ("b7b1a5", "bbb4a7", "bab3a7", "bfb9ad", "b6b0a4", "bdb7aa")
    return colors[math.floor(t/2.42) % len(colors)]


def _shoulder_strips(tri):
    for edge in _divide(tri, 5, (-.012, 0.)):
        if np.mean(edge, axis=0)[5] > -.012:
            yield edge
            continue
        # Both source facets must split their common edge at exactly the
        # same stations, including beyond each grate or rubber wedge.
        yield from _divide(edge, 3, (.016, .094, .124, .135, .223, .298,
                                     .315, .339, .51, .542, .713, .737))


def _sewn_apron():
    """Reconcile the two independently triangulated banks of each metre row.

    The old lake apron changes grid spacing at its mitred edge. The two
    sides of a row can have different vertices and up to 41.1 mm of vertical
    separation. Split both at the union of their x coordinates. Halfway
    between the two existing grades minimises the larger displacement. At
    the end of the survey retain the adjoining unedited edge exactly.
    """
    runs, cuts = [], []
    for p, rgb, key, _, _ in survey.glb_blocks((-1090, -365.1, -1057., -339.9)):
        select = _edge_selection(p, rgb, key)
        if select is not False:
            runs.append(p.astype(float))
            cuts.append(select)
    raw, chosen = np.concatenate(runs), np.concatenate(cuts)
    work = raw[chosen]
    rows = {}
    for z in np.unique(work[:, :, 2]):
        take = (raw[:, :, 2] == z).sum(1) == 2
        q = raw[take]
        edges = q[q[:, :, 2] == z].reshape(-1, 2, 3)
        selected = chosen[take]
        lo = np.minimum(edges[:, 0, 0], edges[:, 1, 0])
        hi = np.maximum(edges[:, 0, 0], edges[:, 1, 0])
        if (lo == hi).any():
            raise ValueError("Empty apron edge")
        row = {}
        for x in np.unique(edges[:, :, 0]):
            active = (lo <= x) & (hi >= x)
            if not np.any(active & selected):
                continue
            a, b = edges[active].transpose(1, 0, 2)
            y = a[:, 1]+(x-a[:, 0])/(b[:, 0]-a[:, 0])*(b[:, 1]-a[:, 1])
            held = y[~selected[active]]
            if np.ptp(y) > .042 or (held.size and np.ptp(held) > .0001):
                raise ValueError(f"Unknown apron join at {x}, {z}")
            row[x] = float(held[0] if held.size else (y.min()+y.max())/2)
        rows[z] = row

    pieces = []
    for tri in work:
        for point in tri:
            point[1] = rows[point[2]].get(point[0], point[1])
        # Rotate without reversing the original winding. There is one
        # east-west base and one opposing vertex per triangular facet.
        i, = [j for j in range(3) if tri[j, 2] == tri[(j+1) % 3, 2]]
        a, b, tip = np.roll(tri, -i, axis=0)
        z = a[2]
        xs = [x for x in rows[z] if min(a[0], b[0]) < x < max(a[0], b[0])]
        last = a
        for x in sorted(xs, reverse=a[0] > b[0]):
            knot = (x, rows[z][x], z)
            pieces.append((last, knot, tip))
            last = knot
        pieces.append((last, b, tip))
    welded = np.asarray(pieces)
    def area(p):
        return abs(np.cross(p[:, 1]-p[:, 0], p[:, 2]-p[:, 0])[:, 1]).sum()

    if abs(area(welded)-area(work)) > 1e-6:
        raise ValueError("Lost lake-side apron geometry")
    return welded, raw[~chosen]


def _lake_underlay(k):
    """Recess the lone old grass face that emerges through the first bay.

    The road lies over the other end of the same triangle. Keep its plan,
    outside grade and edge exactly, including 25 mm under the new curb.
    This is a render-only correction. Do not touch the physical roadbed.
    """
    face = np.array([[-1082.6, -2.479, -362.4],
                     [-1086.9, -3.680, -361.3],
                     [-1082.6, -3.517, -357.6]], dtype="f4")

    @k.s.cut_render
    def underlay(p, rgb, key):
        if key != "wsp:0:7997b193e9d3e16b:5":
            return False
        mask = np.all(p == face, axis=(1, 2)) & np.all(rgb == [153, 183, 97], axis=1)
        if int(mask.sum()) != 1:
            raise ValueError("Missing the original grass under the wall chargers")
        return mask

    a, b, c = face.astype(float)
    da, db, dc = _station(face.astype(float))[0]
    left = a+(b-a)*((da-.025)/(da-db))
    right = a+(c-a)*((da-.025)/(da-dc))
    k.s.quad(left, b, c, right, "99b761")
    k.s.tri(a-[0., .235, 0.], left, right, "99b761")


def _apron_lip(k, boundary):
    """Match the outer 16 mm strip to the original road vertices.

    Cutting tiny drain and panel stations on the road edge would make
    T-junctions after conversion to float32. Keep those stations on the
    inner edge only and use the existing road draw, down to its last bit.
    """
    for p, rgb, key, _, _ in survey.glb_blocks((-1090, -366., -1057., -339.)):
        if key != "glb:hslane:hslane-streets-0":
            continue
        margin = np.abs(_station(p)[0]) < .002
        road = (margin.sum(1) == 2) & np.all(rgb == [107, 100, 85], axis=1)
        path = np.unique(p[road][margin[road]], axis=0)
        break
    else:
        raise ValueError("Missing road edge by the charging bays")

    path = path[(-365. < path[:, 2]) & (path[:, 2] < -340.)]
    rim = np.asarray(boundary)
    outer = rim[rim[:, 3] < .002, :3]
    end = outer[[np.argmax(outer[:, 2]), np.argmin(outer[:, 2])]]
    inner = rim[rim[:, 3] > .0159, :3]
    tracks = []
    for line in (np.vstack((path, end)), inner):
        unique = np.unique(line.astype("f4"), axis=0).astype(float)
        tracks.append(unique[np.argsort(-unique[:, 2])])
    if any(a[0, 2] != -340. or a[-1, 2] != -365. for a in tracks):
        raise ValueError("Incomplete shore strip")
    # A few inner vertices are closer than one float32 increment in X.
    # Find a short monotone triangulation with no inverted wedges.
    outer, inner = tracks
    cost = np.full((len(outer), len(inner)), np.inf)
    cost[0, 0] = 0.
    edges = {}
    for i, a in enumerate(outer):
        for j, b in enumerate(inner):
            if not np.isfinite(cost[i, j]):
                continue
            for u, v in ((i+1, j), (i, j+1)):
                if u >= len(outer) or v >= len(inner):
                    continue
                c = outer[u] if u != i else inner[v]
                size = np.cross(b-a, c-a)[1]
                value = cost[i, j]+(outer[u, 2]-inner[v, 2])**2
                if size > 1e-10 and value < cost[u, v]:
                    cost[u, v] = value
                    edges[u, v] = i, j, a, b, c, size
    ij, area = (len(outer)-1, len(inner)-1), 0.
    while ij != (0, 0):
        if ij not in edges:
            raise ValueError("No continuous apron lip")
        i, j, a, b, c, size = edges[ij]
        k.s.tri(a, b, c, "c0b8a9")
        area += size
        ij = i, j
    return area


def _shore(k):
    """Replace stepped material boundaries with a continuous diagonal joint.

    Join both material batches before cutting the shoulder, gutters and
    rubber wedges. The inside retains the native ceramic texture. Keep
    every signed ground contact, road edge and original plan coordinate.
    """
    k.s.cut_render(_edge_selection)
    along = [t for i in range(-1, 17) for t in (2.42*i, 2.42*i+.013)]
    along += [s+d for s in _PADS for d in (-.38, -.35, -.277, -.083, .083, .277, .35, .38)]
    along += [s+d for s in _DRAINS for d in (-.218, .218)]
    along += [s+i*.024 for s in _DRAINS for i in range(-8, 9)]
    area_in = area_out = skipped = 0.
    boundary = []
    corners = {}
    p, fixed = _sewn_apron()
    k.shore_faces = np.concatenate((p, fixed))
    d, t = _station(p)
    area_in += abs(np.cross(p[:, 1]-p[:, 0], p[:, 2]-p[:, 0])[:, 1]).sum()
    for tri in np.dstack((p, d, t, d-_shoulder(t))):
        for strip in _shoulder_strips(tri):
            mosaic = np.mean(strip, axis=0)[5] > 0.
            for poly in _divide(strip, 4, along):
                _, _, _, x, y, seam = np.mean(poly, axis=0)
                ink = _inlay(x, y, seam)
                a = np.array(poly)
                # Adjacent source facets occasionally produce two points
                # at one strip station less than 0.2 mm apart. Coalesce
                # them on both faces before packing to float32. Otherwise
                # a sliver may reverse its winding when its X values round.
                for point in a:
                    u, v = round(point[3], 6), math.floor(point[4]*4000)
                    for w in (v-1, v, v+1):
                        match = corners.get((u, w))
                        if match is not None and abs(match[4]-point[4]) < .00024:
                            point[:] = match
                            break
                    else:
                        corners[u, v] = point.copy()
                if x < .016:
                    boundary.extend(a)
                    skipped += abs(np.cross(a[1:-1, :3]-a[0, :3], a[2:, :3]-a[0, :3])[:, 1]).sum()
                    continue
                for s in _PADS:
                    # A very shallow rubber wedge tapers to zero at every
                    # side. The existing pavement remains the tyre contact.
                    a[:, 1] += .019*np.clip(np.minimum.reduce((
                        (a[:, 3]-.016)/.207, (.298-a[:, 3])/.075,
                        (.38-np.abs(a[:, 4]-s))/.03)), 0., 1.)
                for j in range(1, len(poly)-1):
                    q = a[[0, j, j+1], :3]
                    projected = abs(np.cross(q[1]-q[0], q[2]-q[0])[1])
                    saved = q.astype("f4").astype(float)
                    if projected < 1e-9 or abs(np.cross(saved[1]-saved[0], saved[2]-saved[0])[1]) < 1e-9:
                        continue
                    if np.cross(saved[1]-saved[0], saved[2]-saved[0])[1] < 0.:
                        raise ValueError("Inverted packed paving")
                    area_out += projected
                    if mosaic:
                        coords = np.stack(((q[:, 0]+1066.42)/1.68, (-q[:, 2]-355.50)/1.68), axis=1)
                        k.s.tile("hsmosaic", _MOSAIC, q, coords+1/24)
                    else:
                        k.s.tri(*q, ink)
    patch = _apron_lip(k, boundary)
    if abs(patch-skipped) > .003:
        raise ValueError(f"Apron lip changed area: {skipped} -> {patch}")
    area_out += skipped
    if area_in < 50 or abs(area_in-area_out) > 1e-4:
        raise ValueError(f"Shoreline paving changed area: {area_in} -> {area_out}")


# Local earthworks beside the original stair. The two signed grass rows are
# bounded by integral metre posts. Preserve the turf mapping where the lower
# shoulder meets the new stone edges. No changes to the stair or access decks.
_BANK_TURF = "hsreturns-lakeside-17"
# x limits, retained slope edge, back edge, width of the grass return.
_BANKS = ((-1024, -1012, -342., -340., .32),
          (-1024, -1015, -362., -364., .71))


def _bank_mask(p, rgb, key):
    if key != "glb:hsreturns:" + _BANK_TURF:
        return False
    x, _, z = p.min(axis=1).T
    X, _, Z = p.max(axis=1).T
    keep = np.zeros(len(p), bool)
    for left, right, toe, rear, _ in _BANKS:
        keep |= ((x >= left) & (X <= right)
                 & (z >= min(toe, rear)) & (Z <= max(toe, rear)))
    return keep


def _bank_grass(s, a, b, c, d):
    # UVs are the original Huashan turf mapping, including its slope term.
    for tri in ((a, b, c), (a, c, d)):
        uv = [(.38*(x+1000), .38*(z-.31*y)) for x, y, z in tri]
        s.tile("hsreturns", _BANK_TURF, tri, uv)


def _bank_rosette(s, rng, x, y, z, r):
    # Folded lanceolate leaves in clumps, with short lower leaves in shade.
    shades = ("466334", "55703d", "65833d", "537139", "729546", "42602d")
    for j in range(13):
        a = rng.uniform(-.36, .36) + 2.39996*j
        u, v = math.cos(a), math.sin(a)
        length = r*rng.uniform(.83, 1.07)
        width = r*rng.uniform(.22, .286)
        high = length*(.65+.072*j)
        long = length*(.91-.042*j)
        arch = high*.79 + .087*length
        base = (x, y-.007, z)
        l = (x+.52*long*u+width*v, y+arch, z+.52*long*v-width*u)
        t = (x+long*u, y+high, z+long*v)
        h = (x+.52*long*u-width*v, y+arch-.105*length, z+.52*long*v+width*u)
        s.tri(base, h, t, rng.choice(shades[:4]))
        s.tri(base, t, l, rng.choice(shades[1:]))


def _banks(k):
    """Two narrow stepped beds hold the slope clear of the original walls.

    The sills on No. 11 start at Y=3.1205, the balcony fascia on No. 12
    at Y=2.31. Return the soil below each. The masonry dimensions and
    intermittent planting are estimates. The measured edge profile stays.
    """
    s = k.s
    s.cut_render(_bank_mask)
    key = "glb:hsreturns:" + _BANK_TURF
    raw, = (p for p, _, name, _, _ in survey.glb_blocks((-1024, -364, -1012, -340))
            if name == key)
    selected = raw[_bank_mask(raw, None, key)]
    if len(selected) != 102:
        raise ValueError("Unexpected lower stair grass mesh")
    pts = selected.reshape(-1, 3)
    grid = {(float(x), float(z)): float(y) for x, y, z in pts}
    rng = Random(11122008)
    for left, right, toe, back, setback in _BANKS:
        sign = 1 if back > toe else -1
        nw = sign < 0
        face = toe + sign*setback
        limit = 1.928 if nw else 2.551
        end = -1015 if nw else -1014
        # Work in distance from the visible face towards the wall.
        def pt(x, y, t):
            return (x, y, face+sign*t)

        def surface(a, b, c, d, ink, contact=False):
            # Positive normal for the upper face after mirroring the bank.
            quad = (a, b, c, d) if nw else (d, c, b, a)
            if ink:
                s.quad(*quad, ink)
            if contact:
                s.footing(*quad)

        def top(a, b, n, m, y, ink, contact=False):
            surface(pt(a,y,n), pt(b,y,n), pt(b,y,m), pt(a,y,m), ink, contact)

        width = abs(back-face)
        old_bed = old_cap = first_bed = first_cap = None
        for x in range(left, right):
            u = x+1
            lo, hi = grid[x, toe], grid[u, toe]
            # Preserve the native vertices on the open slope. The two
            # triangular shoulders end exactly at the outer blockwork.
            q = [(x,lo,toe), (u,hi,toe), pt(u,hi,0.), pt(x,lo,0.)]
            _bank_grass(s, *(q if nw else q[::-1]))
            crest = hi+.070
            bed = min(crest-.095, limit) if u <= end else crest-.095
            if not nw and x == -1014:
                bed = 2.881
            rim = crest-.056
            # The visible face is the side opposite the building.
            surface(pt(x,lo,0), pt(u,hi,0), pt(u,rim,0), pt(x,rim,0),
                    ("a49884", "a99f8c", "978f81")[x % 3])
            surface(pt(x,rim,0), pt(u,rim,0), pt(u,crest,0), pt(x,crest,0), "d9cfb9")
            top(x,u,0,.169,crest,"e0d9c7",True)
            surface(pt(u,bed,.169), pt(x,bed,.169), pt(x,crest,.169), pt(u,crest,.169),
                    "918575")
            top(x,u,.169,width-.2,bed,("605139", "534b36", "5c553b")[x % 3], True)
            top(x,u,width-.2,width,bed,"aaa493",True)
            # Closed risers under the cap and across the planting strip.
            if old_cap is None:
                first_cap = old_cap = crest
                first_bed = old_bed = bed
            for a, b, y, Y, color in ((0,.169,old_cap,crest,"c5bba7"),
                                       (.169,width,old_bed,bed,"8d826e")):
                if Y > y+1e-6:
                    surface(pt(x,y,b), pt(x,y,a), pt(x,Y,a), pt(x,Y,b), color,True)
            surface(pt(x,lo-.23,0), pt(u,hi-.23,0),
                    pt(u,crest+.055,0), pt(x,crest+.055,0), None,True)
            old_cap, old_bed = crest, bed
            # Two staggered drifts interspersed with open beds. Keep the
            # bed over the last sill low and all tips below the fascia.
            dense = x % 5 != 3
            for j in range(3 if dense else 2):
                offset = (.261,.741,.512)[j] + rng.uniform(-.019,.019)
                depth = (.426,.488,.782)[j]+rng.uniform(-.034,.034)
                if nw and j == 2:
                    depth = .714
                r = rng.uniform(.204,.258) if j < 2 else rng.uniform(.155,.201)
                if (nw and x >= -1018) or (not nw and -1017 <= x < -1013):
                    r = min(r, .197)
                _bank_rosette(s,rng,*pt(x+offset,bed,depth),r)
        # Close both returns to the untouched hill. Side panels conform
        # to every original break point, including the 12-wing skew joint.
        for x, side in ((left,-1),(right,1)):
            breaks = sorted((float((z-toe)*sign), y) for (xx,z),y in grid.items()
                            if xx == x and min(toe,back) <= z <= max(toe,back))
            def h(t):
                return float(np.interp(t+setback, *zip(*breaks)))
            def rim_height(t):
                if t < 0:
                    return grid[x,toe]
                if side < 0:
                    return first_cap if t < .169 else first_bed
                return old_cap if t < .169 else old_bed
            stops = sorted(set([a-setback for a,y in breaks]+[0.,.169]))
            for a,b in zip(stops,stops[1:]):
                m = rim_height((a+b)/2)
                aa, bb = h(a)-m, h(b)-m
                if abs(aa)+abs(bb) < 1e-6:
                    continue
                spans = [a,a+(b-a)*aa/(aa-bb),b] if aa*bb < -1e-9 else [a,b]
                for n,v in zip(spans,spans[1:]):
                    quad = [pt(x,m,n),pt(x,m,v),pt(x,h(v),v),pt(x,h(n),n)]
                    if side*sign < 0:
                        quad.reverse()
                    for tri in ((quad[0],quad[1],quad[2]),(quad[0],quad[2],quad[3])):
                        p = np.asarray(tri)
                        if np.linalg.norm(np.cross(p[1]-p[0],p[2]-p[0]))>.00002:
                            s.tri(*tri, "b2a58e")
                            s.footing(*tri)
        # The back edge is concealed by the masonry except at the 12 return.
        if nw:
            x = right-1
            surface(pt(x,old_bed,width),pt(right,old_bed,width),
                    pt(right,grid[right,back],width),pt(x,grid[x,back],width),"928979")
    for x in (-1019.10, -1015.30):
        # Short projecting sills under existing sashes. No change to glazing.
        s.box((x,3.078,-340.271),(2.584,.079,.233),"dbd5c3")
        s.box((x,3.018,-340.338),(2.465,.041,.059),"b4ad99")


def _bank_corner(s):
    """Return the No. 12 turf to the original retaining ledge.

    Four older grass faces run above the walkable ground and stop short
    of each other. The contact ledge turns at X=-1014, Z=-366, not along
    that suspended diagonal. Keep its original triangles and both grades.
    This follows _bank_contacts so these patches add no second floor.
    """
    tips = np.array([
        [(-1015.4,5.032,-365.6), (-1011.4,5.728,-365.6), (-1010.9,5.738,-368.8)],
        [(-1010.9,5.642,-368.8), (-1014.352,4.928,-371.254), (-1014.346,4.946,-368.8)],
        [(-1014.34,5.058,-367.09), (-1010.9,5.642,-368.8), (-1014.346,4.946,-368.8)],
        [(-1010.9,5.642,-368.8), (-1014.34,5.058,-367.09), (-1015.4,4.938,-365.6)]
    ], dtype=np.float32)

    @s.cut_render
    def corner(p, rgb, key):
        if key != "wsp:0:7aefdfa1867f9dff:0":
            return False
        mask = np.all(rgb == [153, 183, 97], axis=1)
        mask &= np.any([np.all(p == t, axis=(1, 2)) for t in tips], axis=0)
        if int(mask.sum()) != len(tips):
            raise ValueError("Unexpected No. 12 upper bank faces")
        return mask

    def turf(t):
        uv = [(.38*(x+1000), .38*(z-.31*y)) for x,y,z in t]
        s.tile("hsreturns", _BANK_TURF, t, uv)

    # The signed land at this corner folds around the concrete wall.
    # Stop behind the column. Reuse its actual diagonals and elevations.
    count = 0
    for p, key in survey.contact_blocks():
        if key != "surface.land.-32.-12":
            continue
        a, b, c = p.min(1).T
        d, e, f = p.max(1).T
        keep = ((a >= -1016) & (d <= -1014) & (c >= -370) & (f <= -366)
                & (b >= 4.85) & (e <= 5.31))
        for tri in p[keep]:
            turf(tri)
            count += 1
    if count != 6:
        raise ValueError("Unexpected No. 12 retaining ledge")

    # Recover the top of the two terrain cells where the textured hillside
    # initially dips below the native ground. The original grass meets and
    # covers their far edges. Its blade tips are about 10 cm above ground.
    grid = {(x,z): y for x,y,z,_ in survey.grid_rows()}

    def ground(x, z):
        return (x, grid[x,z], z)

    for z in (-370, -368):
        a, b = ground(-1014,z), ground(-1014,z+2)
        c, d = ground(-1012,z), ground(-1012,z+2)
        turf((a,b,c))
        turf((c,b,d))

    # The two short returns have zero width in plan. Their upper and lower
    # edges follow the original land and terrain on either side of the drop.
    base, foot = ground(-1016,-366), ground(-1014,-366)
    cap = (-1014,5.30,-366)
    s.quad(base, foot, cap, (-1016,4.91,-366), "959081")
    s.tri(foot, ground(-1014,-368), cap, "959081")


def _bank_contacts(s):
    """Lower only the soil backing the beds, retaining the native outer grade.

    The old ground grid otherwise protrudes through the top courses near
    both sills. At each signed metre post, constrain both original terrain
    triangles under the new bed surfaces. Adjacent ground that shares a
    lowered vertex is reinserted at its original height and diagonal.
    """
    levels = {
        (-1024,-340): -1.60, (-1022,-340): -.68, (-1020,-340): .24,
        (-1018,-340): 1.17, (-1016,-340): 1.28, (-1014,-340): .75,
        (-1012,-340): 3.92, (-1022,-364): -.52, (-1020,-364): .54,
        (-1018,-364): 1.62, (-1016,-364): .99, (-1014,-364): .84,
    }
    grid = {(x,z): y for x,y,z,_ in survey.grid_rows()}
    cells = set()
    for (x, z), y in levels.items():
        if y >= grid[x, z]:
            raise ValueError("The original stair bank grade changed")
        s.grade(x, z, y)
        cells.update((x+i,z+j) for i in (-2,0) for j in (-2,0))
    for x, z in sorted(cells):
        corners = [(x,z),(x,z+2),(x+2,z),(x+2,z+2)]
        for idx in ((0,1,2),(2,1,3)):
            keys = [corners[j] for j in idx]
            if not any(v in levels for v in keys):
                continue
            if z == -342 and -1024 <= x < -1012:
                continue
            if z == -364 and -1024 <= x < -1016:
                continue
            tri = np.array([(a,grid[a,b],b) for a,b in keys])
            if z == -364 and x == -1016:
                # Only the last western metre lies inside the No.12 bed.
                tri = next(t for t in _divide(tri, 0, [-1015.])
                           if np.mean(t, axis=0)[0] > -1015.)
            for j in range(2, len(tri)):
                s.floor(tri[0],tri[j-1],tri[j])
    for tri, _ in s.textured["hsreturns", _BANK_TURF]:
        # The original contact sits one decimetre below the blade tips.
        # Match it exactly along the open edge, then meet the block toe.
        q = []
        for x,y,z in tri:
            if z in (-342., -362.):
                if x % 2 == 0:
                    y = grid[x,z]
                else:
                    cm = round(100*(grid[x-1,z]+grid[x+1,z]))
                    y = ((cm+1)//2)*.01
            q.append((x,y,z))
        s.floor(*q)
