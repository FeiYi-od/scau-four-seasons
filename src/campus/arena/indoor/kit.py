# SPDX-License-Identifier: GPL-3.0-only
"""Shared indoor construction kit. Positive X east, Y north, Z up, all lengths in m."""
from math import atan2, ceil, cos, dist, pi, sin
from contextlib import contextmanager

# Albedo, finish, optional radiance. All colours are sRGB.
PALETTE = {
    "porcelain": ("e6e7e1", "matte"), "plaster": ("d0d3ca", "matte"),
    "chalk": ("f7f7ed", "paint"), "pale": ("b3c2c5", "matte"), "grout": ("78878b", "matte"),
    "tile": ("ccd8d8", "tile"), "pooltile": ("79cfda", "tile"), "stone": ("788182", "tile"),
    "terrazzo": ("b6bab4", "tile"), "deck": ("ece9db", "tile"), "slate": ("56636a", "matte"),
    "night": ("171e29", "matte"), "rubber": ("232c36", "matte"), "black": ("090f18", "matte"),
    "aluminium": ("b4c1c6", "metal"), "pipe": ("758591", "metal"), "inox": ("d2e1e2", "metal"),
    "iron": ("374049", "metal"), "roof": ("272e33", "matte"), "gold": ("dda947", "plastic"),
    "seat": ("424b55", "plastic"), "honey": ("ffcb62", "plastic"), "charcoal": ("232931", "plastic"),
    "panel": ("c7904b", "matte"), "wheat": ("daa259", "matte"), "reed": ("b87638", "matte"),
    "maple": ("e6bb85", "wood"), "oak": ("c49463", "wood"), "edge": ("503172", "paint"),
    "key": ("483c91", "paint"), "lacquer": ("ab3542", "paint"), "flame": ("ed5b2e", "paint"),
    "lapis": ("204788", "paint"), "poolblue": ("116da0", "paint"), "court": ("288370", "paint"),
    "grass": ("397c73", "paint"), "hardcourt": ("3377aa", "paint"), "mint": ("88c6b7", "paint"),
    "avocado": ("bed340", "paint"), "teal": ("11675e", "paint"), "sky": ("c7e9ef", "glass", .36),
    "window": ("62818b", "glass"), "board": ("b6d2d6", "glass"), "led": ("f9fcff", "light", 2.35),
    "warm": ("ffebbf", "light", 1.55), "signal": ("64f4c7", "light", 1.3),
    "digit": ("ffbc66", "light", 1.6), "water": ("36c7d6", "water"),
    "daylight": ("f2fcff", "light", 6.1), "mustard": ("daa314", "paint"),
    "redwall": ("9f2030", "paint"), "cement": ("808080", "matte"),
    "coral": ("eab6ab", "paint"), "pink": ("cc8e8b", "paint"), "berry": ("884e51", "paint"),
    "leaf": ("648738", "matte"), "sprout": ("93a84d", "matte"),
}


def clean(value):
    if isinstance(value, float):
        return round(value, 5)
    if isinstance(value, (list, tuple)):
        return [clean(v) for v in value]
    if isinstance(value, dict):
        return {k: clean(v) for k, v in value.items()}
    return value


class Parts:
    """Each layer has a draw condition. 'fine' drops out before Web serialization."""
    def __init__(self, name, web=False):
        self.name, self.web, self.layers = name, web, {}
        self.stack = [(0, 0, 0, 0)]
        self.layer("building")

    def layer(self, name):
        self.group = self.layers.setdefault(name, [])

    def pt(self, x, y, z):
        u, v, w, a = self.stack[-1]
        return [u + x*cos(a) - y*sin(a), v + x*sin(a) + y*cos(a), w + z]

    @contextmanager
    def at(self, x=0, y=0, z=0, yaw=0):
        self.stack.append((*self.pt(x, y, z), self.stack[-1][3]+yaw))
        try:
            yield self
        finally:
            self.stack.pop()

    def put(self, kind, mat, *args, fine=False):
        if self.web and fine:
            return
        if mat and mat not in PALETTE:
            raise KeyError(mat)
        self.group.append([kind, mat, *args])

    def box(self, mat, x, y, z, w, d, h, a=0, fine=False):
        assert min(w, d, h) > 0, (mat, w, d, h)
        self.put("b", mat, *self.pt(x, y, z), w, d, h, a+self.stack[-1][3], fine=fine)

    def rod(self, mat, p, q, radius=.03, fine=False):
        assert dist(p, q) > .0001 and radius > 0
        self.put("r", mat, *self.pt(*p), *self.pt(*q), radius, fine=fine)

    def face(self, mat, *pts, fine=False):
        assert len(pts) in (3, 4)
        self.put("f", mat, [self.pt(*p) for p in pts], fine=fine)

    def use(self, key, x, y, z, a=0, fine=False):
        self.put("@", "", key, *self.pt(x, y, z), a+self.stack[-1][3], fine=fine)

    def sign(self, mat, text, x, y, z, w, h, a=0, fine=False):
        # Normal points south. The glyph size is limited by both dimensions.
        self.put("t", mat, text, *self.pt(x, y, z), w, h, a+self.stack[-1][3], fine=fine)

    def line(self, mat, p, q, z, width=.05, fine=False):
        self.box(mat, (p[0]+q[0])/2, (p[1]+q[1])/2, z, dist(p, q)+.003, width,
                 .004, atan2(q[1]-p[1], q[0]-p[0]), fine)

    def arc(self, mat, x, y, r, z, start=0, end=2*pi, width=.05, n=64):
        if self.web:
            n = max(12, n//2)
        def p(i):
            a = start+(end-start)*i/n
            return (x+r*cos(a), y+r*sin(a))
        for i in range(n):
            self.line(mat, p(i), p(i+1), z, width)

    def border(self, mat, x, y, w, d, z, thickness=.05):
        for s in (-1, 1):
            self.box(mat, x+s*w/2, y, z, thickness, d, .004)
            self.box(mat, x, y+s*d/2, z, w+thickness, thickness, .004)

    def rail(self, p, q, z, height=1.04, step=1.4):
        n = ceil(dist(p, q)/step)
        for dz in (height, .55*height, .15):
            self.rod("aluminium", (*p, z+dz), (*q, z+dz), .028 if dz == height else .016)
        for i in range(n+1):
            a = [v+(w-v)*i/n for v, w in zip(p, q)]
            self.rod("iron", (*a, z), (*a, z+height), .025)
            self.rod("aluminium", (*a, z), (*a, z+.09), .055, True)

    def glazing(self, x, y, z, w, h, glass="window", step=1.65):
        n = max(1, round(w/step))
        self.box(glass, x, y, z+h/2, w, .055, h)
        for i in range(n+1):
            self.box("iron", x+(i/n-.5)*w, y, z+h/2, .072, .125, h)
        for f in (0, .72, 1):
            self.box("iron", x, y, z+f*h, w, .12, .085)

    def truss(self, x, width, z, rise, depth, count=12, steel="iron"):
        def at(i, d):
            return (x, width*(i/count-.5), z+rise*(1-abs(i*2/count-1))-d)
        for i in range(count):
            for h in (0, depth):
                self.rod(steel, at(i, h), at(i+1, h), .109)
            self.rod(steel, at(i, 0), at(i, depth), .063)
            self.rod(steel, at(i, depth*(i%2)), at(i+1, depth*((i+1)%2)), .075)
        self.rod(steel, at(count, 0), at(count, depth), .065)


def seat_library(lib, web):
    # Curved moulded shells share a profile. The small hardware exists only in HD.
    for mat in ("gold", "seat", "honey", "charcoal"):
        c = lib["seat."+mat] = Parts(mat, web)
        c.box("iron", 0, 0, .19, .082, .14, .38)
        c.box("iron", 0, 0, .035, .24, .25, .07, fine=True)
        c.box("black", 0, .03, .375, .35, .29, .06, fine=True)
        shape = [(-.228, .396, .19), (-.207, .438, .216), (.075, .427, .224),
                 (.155, .484, .224), (.196, .73, .219), (.218, .809, .2), (.23, .826, .179)]
        if web:
            shape = shape[1:5]+[shape[-1]]
        for i, ((y, z, w), (v, h, a)) in enumerate(zip(shape, shape[1:])):
            front = [(-w, y, z), (w, y, z), (a, v, h), (-a, v, h)]
            back = [(X, Y+.028, Z-.028) for X, Y, Z in front]
            c.face(mat, *front)
            c.face(mat, *back[::-1])
            for k in (1, 3, *([0] if i == 0 else []), *([2] if i == len(shape)-2 else [])):
                j = (k+1) % 4
                c.face(mat, front[j], front[k], back[k], back[j])
        for s in (-1, 1):
            c.rod("iron", (.169*s, .08, .39), (.169*s, .217, .618), .018, True)
        c.box("porcelain", 0, .215, .779, .066, .022, .036, fine=True)


def common_library(web):
    lib = {}
    seat_library(lib, web)
    p = lib["light.strip"] = Parts("light.strip", web)
    p.box("aluminium", 0, 0, 0, 1.48, .24, .095)
    p.box("led", 0, 0, -.06, 1.42, .206, .028)
    for x in (-.57, .57):
        p.rod("pipe", (x, 0, 0), (x, 0, .47), .012, True)
    p = lib["light.stadium"] = Parts("light.stadium", web)
    p.box("iron", 0, 0, 0, .92, .57, .16)
    for s in (-1, 1):
        p.rod("black", (s*.42, 0, 0), (s*.42, 0, .47), .03)
        for y in (-.125, .125):
            p.box("led", s*.222, y, -.096, .392, .209, .036)
    p = lib["door.pair"] = Parts("door.pair", web)
    p.box("iron", 0, 0, 1.21, 2.16, .16, 2.42)
    for s in (-1, 1):
        p.box("slate", s*.508, -.097, 1.16, .983, .06, 2.32)
        p.box("window", s*.458, -.135, 1.58, .365, .026, .69)
        p.rod("inox", (s*.138, -.19, .85), (s*.138, -.19, 1.29), .027)
        p.box("aluminium", s*.508, -.132, .151, .953, .018, .244, fine=True)
    p.box("teal", 0, -.118, 2.675, .8, .067, .264)
    p.sign("signal", "出口  EXIT", 0, -.16, 2.67, .69, .143)
    p = lib["bench.1800"] = Parts("bench.1800", web)
    for i in range(5):
        p.box("oak", 0, (i-2)*.094, .442, 1.8, .087, .05)
    for s in (-1, 1):
        p.box("iron", s*.69, 0, .21, .08, .39, .42)
    p = lib["locker"] = Parts("locker", web)
    p.box("iron", 0, 0, .94, .433, .474, 1.88)
    for z in (.51, 1.41):
        p.box("pale", 0, -.245, z, .416, .04, .882)
        p.box("slate", .14, -.278, z, .049, .036, .11)
        for j in range(4):
            p.box("grout", 0, -.268, z+.224+j*.038, .24, .008, .014, fine=True)
    return lib
