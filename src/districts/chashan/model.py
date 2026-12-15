# SPDX-License-Identifier: MIT
"""茶山广场对面的教工住宅北面。仅补阳台和现有窗洞的细部，见 evidence.md。"""
from math import atan2, cos, dist, sin, sqrt


PAD = "8c70f840-59f0-46bb-a9aa-939b605e7554"
CENTRE = (-145.880658, -649.601904)
SITE = "chashan-north"
TITLE = "茶山教工住宅 · 牌坊对景"
PITCH = 3.15

# West to east. The two outer faces are staggered by 4 m, with different bearings.
# B = glazed pink balcony, W = smaller window, O = retain an existing open bay.
FRONTS = (
    ((-174.34624, -639.437275), (-155.89376, -639.957800), "BWWWB"),
    ((-155.89376, -643.944800), (-116.82816, -648.474475), "BWWOWWBBWOW"),
)
PEARL = "#E3DDD0"
ROSE = "#CCA99F"
EDGE = "#F2EADC"
METAL = "#BBC1BD"
SEAM = "#77817C"
TINTS = ("#456068", "#648086", "#53666B", "#364D54", "#859994")
GREEN = ("#44796A", "#518675", "#598C79", "#497D6C")
FOLDED = "#336150"


class Front:
    """u along a wall, v out from the wall, z relative to its building pad."""

    def __init__(self, m, a, b):
        self.m, self.a = m, a
        self.yaw = atan2(b[1] - a[1], b[0] - a[0])
        self.c, self.s = cos(self.yaw), sin(self.yaw)
        self.length = dist(a, b)

    def at(self, u, v, z):
        return self.a[0] + u*self.c - v*self.s, self.a[1] + u*self.s + v*self.c, z

    def box(self, name, u, v, z, width, depth, height, mat):
        self.m.box(name, self.at(u, v, z), (width, depth, height), mat, yaw=self.yaw)

    def beam(self, name, a, b, w, h, mat):
        self.m.beam(name, self.at(*a), self.at(*b), w, h, mat)

    def awning(self, u, z, width, reach, colour):
        # True sloping metal sheet with turn-down fascia and two cantilever brackets.
        a, b = 1.25, 1.25 + reach
        top, end = z + 3.026, z + 3.026 - reach*.274
        verts = [
            self.at(u + side*width/2, v, h + dz)
            for dz in (-.056, 0)
            for side, v, h in ((-1, a, top), (1, a, top), (1, b, end), (-1, b, end))
        ]
        faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4),
                 (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        self.m.mesh("青绿斜雨篷", verts, faces, colour)
        self.box("雨篷折边", u, b, end - .064, width + .012, .055, .114, FOLDED)
        self.box("雨篷滴水沿", u, b + .016, end - .116, width + .032, .065, .028, colour)
        for sign in (-1, 1):
            x = u + sign*(width/2 - .18)
            self.beam("雨篷斜托", (x, 1.335, end - .394),
                      (x, b - .084, end - .026), .04, .044, SEAM)
            self.beam("压边条", (x, a + .05, top - .011),
                      (x, b - .018, end + .009), .038, .025, colour)

    def balcony(self, u, z, width, seed, glazed):
        """Use the original open rail and slab as the support for the enclosure."""
        # The original web railing projects to v=1.23. The Blender rail is shallower.
        # Small folded returns tie the new work to both, without tiling over the slab.
        w = width - .047
        tint = ROSE if glazed else PEARL
        above_door = z == PITCH and abs(u - self.length/2) < width*1.25
        low = .448 if above_door else .35
        self.box("粉灰栏板" if glazed else "浅色窗下墙", u, 1.333, z + (low + 1.27)*.5,
                 w, .141, 1.27 - low, tint)
        self.box("阳台下缘", u, 1.285, z + .511, w + .016, .322, .118, EDGE)
        self.box("外窗台", u, 1.313, z + 1.284, w + .024, .313, .099, EDGE)
        self.box("阳台上楣", u, 1.19, z + 2.947, w, .408, .232, PEARL)
        # Return the enclosure to the existing railing. Leave both older canopies
        # clear of the soffit at the two central doors.
        skirt = .465 if above_door else .213
        self.box("阳台底板封边", u, .846, z + skirt + .049, w - .018, 1.056, .098, PEARL)
        if not above_door:
            self.box("底板滴水线", u, 1.346, z + .329, w - .029, .097, .107, PEARL)
        for sign in (-1, 1):
            x = u + sign*(w/2 - .055)
            self.box("阳台侧收边", x, 1.172, z + 1.750, .107, .430, 2.52, tint)
        # Smaller windows have a wide opaque side panel for the condenser.
        sign = 1 if seed % 2 else -1
        pane = w - .19 if glazed else 1.83
        mid = u if glazed else u - sign*.485
        if not glazed:
            for side in (-1, 1):
                edge = u + side*(w/2 - .078)
                jamb = mid + side*(pane/2 - .012)
                self.box("窗间墙", (edge + jamb)/2, 1.316, z + 2.067,
                         abs(edge - jamb), .128, 1.56, PEARL)
        sections = 4 if glazed else 2
        stride = pane/sections
        left = mid - pane/2
        for k in range(sections):
            shade = TINTS[(seed + (k // 2)*3) % len(TINTS)]
            if (seed + k*13) % 17 == 0:
                shade = "#B0ACA0"
            self.box("分扇玻璃", left + (k + .5)*stride, 1.305 + .024*(k % 2),
                     z + 2.086, stride - .028, .046, 1.546, shade)
        for k in range(sections + 1):
            self.box("铝竖梃", left + k*stride, 1.352, z + 2.08,
                     .061 if k in (0, sections) else .043, .105, 1.548, METAL)
        for h in (1.358, 2.816):
            self.box("上下窗轨", mid, 1.360, z + h, pane + .066, .12, .065, METAL)
        self.box("上亮横梃", mid, 1.361, z + 2.532, pane + .048, .096, .043, METAL)
        if glazed or seed % 7 != 0:
            self.awning(mid, z, w - .036 if glazed else pane + .29,
                        .771 if glazed else .592, GREEN[(seed // 3) % len(GREEN)])

    def return_panel(self, u, z, width, side, glazed):
        # Exposed end of a glazed run, including the reveal next to an open balcony.
        x = u + side*(width/2 - .075)
        self.box("封窗端面", x, .553, z + 1.692, .094, 1.079, 2.892,
                 ROSE if glazed else PEARL)
        self.box("窗台侧沿", x, .643, z + 1.288, .152, 1.183, .082, EDGE)
        self.box("边角压条", x + side*.041, 1.348, z + 2.106, .046, .099, 1.617, METAL)

    def reveal(self, u, z, width):
        """Frame an existing window without filling in, moving or replacing the glass."""
        w = width*.68 + .18
        self.box("浅灰石窗台", u, .196, z + .979, w + .198, .503, .111, "#C4BFB2")
        self.box("窗台前口滴水", u, .427, z + .919, w + .136, .046, .059, "#A09889")
        self.box("窗楣压顶", u, .143, z + 2.956, w + .166, .381, .124, PEARL)
        for sign in (-1, 1):
            self.box("窗洞侧壁", u + sign*(w - .045)*.5, .091, z + 1.955,
                     .108, .312, 1.91, EDGE)
        # Retain both versions of the top-hinged vent on the original window.
        self.box("下窗框", u, .179, z + 1.069, w - .137, .099, .079, METAL)
        self.box("下扇中梃", u, .168, z + 1.728, .055, .13, 1.299, METAL)
        self.box("上亮窗轨", u, .154, z + 2.366, w - .107, .113, .053, METAL)

    def condenser(self, u, z, side):
        # No brand decals. The grille sits proud of the circular dark fan opening.
        x = u + side*1.17
        self.box("外机壳", x, 1.605, z + 2.09, .861, .404, .584, "#D0D2C9")
        self.box("外机检修盖", x + .295, 1.813, z + 2.09, .209, .024, .493, METAL)
        for dx in (-.276, .276):
            self.box("外机托架", x + dx, 1.607, z + 1.772, .053, .529, .069, SEAM)
            self.beam("托架斜撑", (x + dx, 1.356, z + 1.502),
                      (x + dx, 1.749, z + 1.775), .036, .044, SEAM)
        xc = x - .112
        self.m.cylinder("外机圆形风口", self.at(xc, 1.796, z + 2.09),
                        self.at(xc, 1.832, z + 2.09), .236, "#425052", sides=14)
        for j in range(-3, 4):
            self.box("外机格栅", xc, 1.842, z + 2.09 + j*.059,
                     2*sqrt(.245**2 - (j*.059)**2), .025, .018, METAL)


def build(m):
    m.site(SITE, TITLE, CENTRE, pad=PAD)
    for i, (a, b, pattern) in enumerate(FRONTS):
        wall = Front(m, a, b)
        step = (wall.length - .65)/len(pattern)
        for j, code in enumerate(pattern):
            u = .325 + (j + .5)*step
            if j != len(pattern)//2:
                wall.reveal(u, 0., step)
            if code == "O":
                continue
            for k in range(1, 7):
                z = k*PITCH
                # A single side for the entire stack keeps the wall vertically aligned.
                seed = i*28 + j*9 + k*4
                wall.balcony(u, z, step, seed, code == "B")
                for side in (-1, 1):
                    near = j + side
                    if not 0 <= near < len(pattern) or pattern[near] == "O":
                        wall.return_panel(u, z, step, side, code == "B")
                if code == "W" and (j + k*3 + i) % 5 in (0, 2, 3):
                    wall.condenser(u, z, 1 if seed % 2 else -1)

    # Recesses on the short west end along way 400487951 and by the setback.
    # The east end, next to an independent mesh, is deliberately left alone.
    west = Front(m, (-174.64320, -651.054950), FRONTS[0][0])
    joint = Front(m, FRONTS[0][1], FRONTS[1][0])
    for face, count in ((west, 3), (joint, 1)):
        pitch = (face.length - .65)/count
        for j in range(count):
            centre = .325 + (j + .5)*pitch
            for k in range(7):
                face.reveal(centre, k*PITCH, pitch)
