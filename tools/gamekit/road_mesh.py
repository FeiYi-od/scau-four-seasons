# SPDX-License-Identifier: MIT
"""Small, ground-following GLB for the Huashan road preview. No external textures."""
from __future__ import annotations

from collections import Counter, defaultdict
from array import array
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


def joins(line, width):
    """Share both kerb vertices across each bend. Limit mitres on short links."""
    normals = [((a[1]-b[1])/dist(a, b), (b[0]-a[0])/dist(a, b)) for a, b in pairwise(line)]
    result = [normals[0]]
    for i, ((x, z), (u, v)) in enumerate(pairwise(normals), 1):
        cap = .85*min(dist(line[i-1], line[i]), dist(line[i], line[i+1]))/width
        t = max(-cap, min(cap, (x*v-z*u)/max(.01, 1+x*u+z*v)))
        result.append((x-z*t, z+x*t))
    return [*result, normals[-1]]


def ramp(scene, a, b, ends, width):
    """Close the exposed sides of the raised deck against the original grass."""
    steps = ceil(dist(a, b)/1.55)
    for sign in (-1, 1):
        previous = None
        for j in range(steps+1):
            x, z = interpolate(a, b, j/steps)
            nx, nz = interpolate(*ends, j/steps)
            x += nx*sign*(width/2-.07)
            y = -z-nz*sign*(width/2-.07)
            h = scene.ground(x, y)
            point = (x, y, h)
            rail = (x, y, h+.92)
            if j:
                scene.beam(previous, rail, .07, .08, "435852")
                scene.mesh([last, point, (x,y,h-3.8), (*last[:2],last[2]-3.8)],
                           [[0,1,2,3]], "938a7a")
            scene.box((x,y,h+.46), (.065,.065,.94), "435852")
            last, previous = point, rail


class Surface:
    def __init__(self, ground):
        self.height = ground.height
        self.points = []
        self.colors = bytearray()
        self.indices = []

    def band(self, a, b, left, right, color, *, start=0., end=0., lift=.019, step=.7, ends=None):
        """A strip between two signed offsets in XZ. Sample along and across slopes."""
        length = dist(a, b)
        if length <= start+end+.005:
            return
        nx, nz = (a[1]-b[1])/length, (b[0]-a[0])/length
        rows, cols = ceil((length-start-end)/step), ceil((right-left)/.6)
        for i in range(rows+1):
            u = (start+(length-start-end)*i/rows)/length
            x, z = interpolate(a, b, u)
            if ends:
                nx, nz = interpolate(*ends, u)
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
                      end=dist(a, b)-6.7, step=.38, lift=.048)

    def encode(self, scene):
        n = len(self.points) + len(scene.positions)//12
        buf = bytearray()
        views, fields = [], []

        def field(data, component, kind, count, **extra):
            views.append(dict(buffer=0, byteOffset=len(buf), byteLength=len(data)))
            fields.append(dict(bufferView=len(views)-1, componentType=component, type=kind,
                               count=count, **extra))
            buf.extend(data)
            buf.extend(bytes(-len(buf) % 4))

        # Bounds must match the serialized float32 values.
        coords = b"".join(struct.pack("<3f", *p) for p in self.points) + scene.positions
        xyz = memoryview(coords).cast('f')
        field(coords, 5126, "VEC3", n, min=[min(xyz[i::3]) for i in range(3)],
              max=[max(xyz[i::3]) for i in range(3)])
        field(struct.pack("<3f", 0, 1, 0)*len(self.points)+scene.normals, 5126, "VEC3", n)
        field(self.colors+scene.colors, 5121, "VEC4", n, normalized=True)
        indices = array("I", self.indices)
        indices.extend(i+len(self.points) for i in scene.indices)
        field(indices.tobytes(), 5125, "SCALAR", len(indices))
        prim = dict(attributes=dict(POSITION=0, NORMAL=1, COLOR_0=2), indices=3, material=0)
        model = dict(asset=dict(version="2.0"), scene=0, scenes=[dict(nodes=[0])],
                     nodes=[dict(mesh=0)], meshes=[dict(primitives=[prim])],
                     materials=[dict(doubleSided=True, pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=1))],
                     buffers=[dict(byteLength=len(buf))], bufferViews=views, accessors=fields)
        meta = json.dumps(model, separators=(",", ":")).encode()
        meta += b" "*(-len(meta) % 4)
        raw = (struct.pack("<4sIII4s", b"glTF", 2, 28+len(meta)+len(buf), len(meta), b"JSON")
               +meta+struct.pack("<I4s", len(buf), b"BIN\0")+buf)
        return raw, len(indices)//3


class Coverage:
    """Only mask original triangles strictly inside a resurfaced strip."""
    def __init__(self):
        self.cells = defaultdict(list)

    def register(self, a, b, width):
        dx, dz = b[0]-a[0], b[1]-a[1]
        length = dist(a,b)
        half = width/2-.3
        rec = a[0], a[1], dx/length, dz/length, length, half
        for x in range(int((min(a[0],b[0])-half)//16), int((max(a[0],b[0])+half)//16)+1):
            for z in range(int((min(a[1],b[1])-half)//16), int((max(a[1],b[1])+half)//16)+1):
                self.cells[x,z].append(rec)

    def __call__(self,x,z):
        for u,v,c,s,length,half in self.cells.get((int(x//16),int(z//16)), ()):
            if .3 < (x-u)*c+(z-v)*s < length-.3 and abs((x-u)*s-(z-v)*c) < half:
                return True
        return False


def pavement(original, roads, ways, ground, scene, plan):
    # Use map alignments for the visible road. The navigation line can detour.
    mesh = Surface(ground)
    cover = Coverage()
    lanes = {}
    for key, _, _, _, line in original:
        if key not in plan["pavement"]:
            continue
        if key in plan["bendsEN"]:
            line = [[x,-y] for x,y in plan["bendsEN"][key]]
        lanes[key] = (line, plan["pavement"][key])
    for key, _, width, _, line in roads:
        if key.startswith("hs.path."):
            lanes[key] = (line, width)
    for key, (line, width) in lanes.items():
        walk = key.startswith("hs.path.") or width < 4
        line = list(line)
        if key.startswith("hs.path."):
            parent = plan["pathsEN"][key.removeprefix("hs.path.")][0]
            if parent in plan["pavement"]:
                setback = plan["pavement"][parent]/2-.19
                line[0] = interpolate(*line[:2], setback/dist(*line[:2]))
        normals = joins(line, width)
        for i, (a,b) in enumerate(pairwise(line)):
            ends = normals[i:i+2]
            if key == "hs.path.track-gate" or (key == "hs.path.pool" and i < 2):
                ramp(scene, a, b, ends, width)
            if not walk:
                cover.register(a,b,width)
            color = (115,101,83,255) if walk else (45,47,47,255)
            mesh.band(a,b,-width/2,width/2,color,lift=.028 if walk else .018,step=.6 if walk else .95,ends=ends)
            for side in (-1,1):
                offset = (width/2-.095)*side
                mesh.band(a,b,offset-.095,offset+.095,KERB,step=.65,lift=.042,ends=ends)
            if walk and dist(a,b) > 8:
                for j in range(2, int(dist(a,b))-1, 2):
                    mesh.band(a,b,-width/2+.2,width/2-.2,(83,72,63,255),
                              start=j-.025,end=dist(a,b)-j-.025,lift=.043,ends=ends)
    degree = Counter(tuple(p) for *_, line in original for a, b in pairwise(line) for p in (a, b))
    marked = set()
    for key, name, width, kind, line in original:
        if key in lanes:
            line, width = lanes[key]
        if key not in ways or width < 4:
            continue
        for a, b in pairwise(line):
            start = 4 if degree[tuple(a)] >= 3 else .06
            end = 4 if degree[tuple(b)] >= 3 else .06
            if dist(a, b) < start+end+1:
                continue
            if key not in lanes:
                for side in (-1, 1):
                    d = side*(width/2-.34)
                    mesh.band(a, b, d-.055, d+.055, PAINT, start=start, end=end)
            elif not name:
                continue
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
    return (*mesh.encode(scene),cover)
