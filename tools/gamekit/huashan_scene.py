# SPDX-License-Identifier: MIT
"""Shared geometry for the game. Author in metres east, north, up; export X, Y, Z."""
from array import array
from functools import lru_cache
from math import cos, sin, pi, hypot
from struct import Struct

from road_preview import _read

FLOAT3 = Struct("<3f")
BOX = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]


@lru_cache(None)
def tint(rgb):
    def linear(c):
        r = c/255
        return round(255*(r/12.92 if r <= .04045 else ((r+.055)/1.055)**2.4))
    return bytes([*map(linear, bytes.fromhex(rgb.lstrip("#"))), 255])


def local(p):
    return FLOAT3.pack(p[0], p[2], -p[1])


def cross(a, b):
    return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])


def unit(v):
    length = hypot(*v)
    return tuple(q/length for q in v) if length else (0, 0, 0)


def difference(a, b):
    return (a[0]-b[0], a[1]-b[1], a[2]-b[2])


class Scene:
    def __init__(self, site, ground):
        self.site = site
        arch = next(r for r in site.world["atlas"]["layers"] if r["path"] == "campus/architecture.bin.gz")
        self.arch = _read(site, arch)
        self.ground = lambda x, y: ground.height(x, -y)
        self.positions = bytearray()
        self.normals = bytearray()
        self.colors = bytearray()
        self.indices = array('I')
        self.steps = []
        self.barriers = []
        self.pads = {int(e["plot"]["key"]): e["plot"]["base"] for e in site.world["entities"]
                     if str(e.get("plot", {}).get("key", "")).isdigit() and "base" in e["plot"]}

    def step(self, a, b, c, d):
        """Register a level tread in survey metres, using the model's four corners."""
        if max(p[2] for p in (a, b, c, d)) - min(p[2] for p in (a, b, c, d)) > 1e-6:
            raise ValueError("踏面必须水平")
        for p, q in ((b, c), (c, d)):
            area = cross(difference(p, a), difference(q, a))[2]
            if abs(area) < 1e-6:
                raise ValueError("踏面三角形退化")
            self.steps.append((a, p, q) if area > 0 else (a, q, p))

    def mesh(self, vertices, faces, color):
        points = [local(p) for p in vertices]
        rgb = tint(color)
        for face in faces:
            a, b, c = (vertices[i] for i in face[:3])
            normal = cross(difference(b, a), difference(c, a))
            if hypot(*normal) < 1e-9:
                continue
            first = len(self.positions)//12
            self.positions.extend(b"".join(points[i] for i in face))
            self.normals.extend(local(unit(normal))*len(face))
            self.colors.extend(rgb*len(face))
            for j in range(2, len(face)):
                self.indices.extend((first, first+j-1, first+j))

    def box(self, center, size, color, yaw=0):
        x, y, z = center
        w, d, h = (q/2 for q in size)
        if min(w, d, h) <= 0:
            raise ValueError(f"无效体块尺寸 {center} {size}")
        c, s = cos(yaw), sin(yaw)
        self.mesh([(x+u*c-v*s, y+u*s+v*c, z+k) for k in (-h,h)
                   for u,v in ((-w,-d),(w,-d),(w,d),(-w,d))], BOX, color)

    def beam(self, a, b, width, height, color):
        axis = unit(difference(b, a))
        side = unit((-axis[1], axis[0], 0)) if axis[:2] != (0, 0) else (1, 0, 0)
        top = cross(axis, side)
        self.mesh([tuple(p[i]+(u*width*side[i]+v*height*top[i])/2 for i in range(3))
                   for p in (a,b) for u,v in ((-1,-1),(1,-1),(1,1),(-1,1))], BOX, color)

    def cylinder(self, center, radius, height, color, sides=12):
        x, y, z = center
        ring = [(radius*cos(2*pi*i/sides), radius*sin(2*pi*i/sides)) for i in range(sides)]
        vertices = [(x+u,y+v,z+d) for d in (-height/2,height/2) for u,v in ring]
        faces = [list(reversed(range(sides))), list(range(sides,sides*2))]
        for i in range(sides):
            j = (i+1) % sides
            faces.append([i,j,j+sides,i+sides])
        self.mesh(vertices, faces, color)
