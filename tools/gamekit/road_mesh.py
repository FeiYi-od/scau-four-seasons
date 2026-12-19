# SPDX-License-Identifier: MIT
"""Small, ground-following GLB for the Huashan road preview. No external textures."""
from __future__ import annotations

from collections import Counter
from itertools import pairwise
import json
from math import ceil, dist
import struct

from huashan import interpolate

# Linear colour components stored as normalized bytes.
PAINT = (177, 173, 144, 255)
KERB = (106, 98, 82, 255)
PAVER = (145, 127, 105, 255)
CLAY = (123, 64, 39, 255)
TACTILE = (217, 151, 50, 255)


class Surface:
    def __init__(self, ground):
        self.height = ground.height
        self.points = []
        self.colors = bytearray()
        self.indices = []

    def band(self, a, b, left, right, color, *, start=0., end=0., lift=.019, step=.7):
        """A strip between two signed offsets in XZ. Sample along and across slopes."""
        length = dist(a, b)
        if length <= start+end+.005:
            return
        nx, nz = (a[1]-b[1])/length, (b[0]-a[0])/length
        rows, cols = ceil((length-start-end)/step), ceil((right-left)/.6)
        for i in range(rows+1):
            u = (start+(length-start-end)*i/rows)/length
            x, z = interpolate(a, b, u)
            for j in range(cols+1):
                d = left+(right-left)*j/cols
                px, pz = x+nx*d, z+nz*d
                k = len(self.points)
                self.points.append((px, self.height(px, pz)+lift, pz))
                self.colors.extend(color)
                if i and j:
                    self.indices.extend((k-cols-2, k-cols-1, k-1, k-1, k-cols-1, k))

    def path(self, a, b, setback):
        # A flush paved walk to the existing door landing. The two outer
        # courses and the central accent use disjoint strips.
        a = interpolate(a, b, setback/dist(a, b))
        for lo, hi, color in [(-.9, -.76, KERB), (-.76, -.52, PAVER), (-.52, -.38, CLAY),
                              (-.38, .76, PAVER), (.76, .9, KERB)]:
            self.band(a, b, lo, hi, color, end=.05, lift=.024, step=.4)
        length = dist(a, b)
        for i in range(1, int(length)):
            self.band(a, b, -.75, .75, KERB, start=i-.018, end=length-i-.018, lift=.03)
        for i in (.65, .85, 1.05):
            self.band(a, b, -.7, .7, TACTILE, start=length-i, end=i-.12, lift=.035)

    def crossing(self, a, b, width):
        # Keep shoulders clear. Each bar points along the road.
        n = max(4, round((width-.6)/.72))
        for j in range(n):
            centre = (j-(n-1)/2)*.69
            self.band(a, b, centre-.19, centre+.19, PAINT, start=4.4,
                      end=dist(a, b)-6.7, step=.38, lift=.025)

    def encode(self):
        n = len(self.points)
        buf = bytearray()
        views, fields = [], []

        def field(data, component, kind, count, **extra):
            views.append(dict(buffer=0, byteOffset=len(buf), byteLength=len(data)))
            fields.append(dict(bufferView=len(views)-1, componentType=component, type=kind,
                               count=count, **extra))
            buf.extend(data)
            buf.extend(bytes(-len(buf) % 4))

        # Bounds must match the serialized float32 values.
        coords = b"".join(struct.pack("<3f", *p) for p in self.points)
        axes = list(zip(*struct.iter_unpack("<3f", coords)))
        field(coords, 5126, "VEC3", n, min=list(map(min, axes)), max=list(map(max, axes)))
        field(struct.pack("<3f", 0, 1, 0)*n, 5126, "VEC3", n)
        field(self.colors, 5121, "VEC4", n, normalized=True)
        field(struct.pack(f"<{len(self.indices)}I", *self.indices), 5125, "SCALAR", len(self.indices))
        prim = dict(attributes=dict(POSITION=0, NORMAL=1, COLOR_0=2), indices=3, material=0)
        model = dict(asset=dict(version="2.0"), scene=0, scenes=[dict(nodes=[0])],
                     nodes=[dict(mesh=0)], meshes=[dict(primitives=[prim])],
                     materials=[dict(pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=1))],
                     buffers=[dict(byteLength=len(buf))], bufferViews=views, accessors=fields)
        meta = json.dumps(model, separators=(",", ":")).encode()
        meta += b" "*(-len(meta) % 4)
        raw = (struct.pack("<4sIII4s", b"glTF", 2, 28+len(meta)+len(buf), len(meta), b"JSON")
               +meta+struct.pack("<I4s", len(buf), b"BIN\0")+buf)
        return raw, len(self.indices)//3


def pavement(original, roads, ways, ground):
    # Mark physical pavement, not the offset line used to navigate around obstacles.
    mesh = Surface(ground)
    degree = Counter(tuple(p) for *_, line in original for a, b in pairwise(line) for p in (a, b))
    marked = set()
    for key, name, width, kind, line in original:
        if key not in ways or width < 4:
            continue
        for a, b in pairwise(line):
            start = 4 if degree[tuple(a)] >= 3 else .06
            end = 4 if degree[tuple(b)] >= 3 else .06
            if dist(a, b) < start+end+1:
                continue
            for side in (-1, 1):
                d = side*(width/2-.34)
                mesh.band(a, b, d-.055, d+.055, PAINT, start=start, end=end)
            if dist(a, b) > 19 and kind != "service":
                if start == 4 and tuple(a) not in marked:
                    mesh.crossing(a, b, width)
                    marked.add(tuple(a))
                if end == 4 and tuple(b) not in marked:
                    mesh.crossing(b, a, width)
                    marked.add(tuple(b))
    # All nine landings approach the road at right angles. Stop the paving
    # at the kerb, while joining the navigation line at the centre.
    widths = {tuple(p): width for key, _, width, _, line in roads if key in ways for p in line}
    for key, _, _, _, line in roads:
        if key.startswith("hs.link.d"):
            mesh.path(*line, widths[tuple(line[0])]/2+.05)
    return mesh.encode()
