# SPDX-License-Identifier: MIT
"""Small, ground-following GLB for the Huashan road preview. No external textures."""
from __future__ import annotations

from collections import Counter, defaultdict
from array import array
from itertools import pairwise
import json
from math import ceil, cos, dist, radians, sin
import struct

from huashan import interpolate

# Linear colour components stored as normalized bytes.
PAINT = (177, 173, 144, 255)
KERB = (106, 98, 82, 255)
PAVER = (145, 127, 105, 255)
CLAY = (123, 64, 39, 255)
TACTILE = (217, 151, 50, 255)


def streetlights(scene, plan):
    """Static roadside fixtures. Lamp headings in the plan use XZ degrees."""
    bodies = []
    for lights in plan["lampsEN"].values():
        for x, y, heading in lights:
            h, a = scene.ground(x, y), -radians(heading)
            def point(u, z):
                return x+u*cos(a), y+u*sin(a), h+z

            scene.box(point(0, -.02), (.42, .42, .48), "aca596", a)
            scene.cylinder(point(0,.55), .135, .86, "345351", 8)
            scene.cylinder(point(0,3.15), .074, 5.27, "436562", 8)
            for t in (.84, .95, 5.45):
                scene.cylinder(point(0,t), .142 if t < 1 else .097, .055, "d1bd88", 8)
            scene.beam(point(0,5.05), point(.78,5.73), .054, .06, "345351")
            scene.beam(point(0,5.67), point(1.48,5.84), .09, .11, "426761")
            scene.box(point(1.53,5.8), (.78,.34,.115), "304d4d", a)
            scene.box(point(1.55,5.73), (.66,.271,.046), "f7e9cb", a)
            bodies.append((point(0,2.85),(.25,.25,5.7),0))
    return bodies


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

    def band(self, a, b, left, right, color, *, start=0., end=0., lift=.019, step=.7, ends=None,
             skirt=0):
        """A strip between two signed offsets in XZ. Sample along and across slopes."""
        length = dist(a, b)
        if length <= start+end+.005:
            return
        nx, nz = (a[1]-b[1])/length, (b[0]-a[0])/length
        rows, cols = ceil((length-start-end)/step), ceil((right-left)/.6)
        edge = []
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
            if skirt:
                edge.append(k if skirt > 0 else k-cols)
        for i, top in enumerate(edge):
            px, h, pz = self.points[top]
            k = len(self.points)
            self.points.append((px,h-.87,pz))
            self.colors.extend((48,45,39,255))
            if i:
                self.indices.extend((edge[i-1],top,k,k,k-1,edge[i-1]))

    def drain(self, a, b, offset, pos, ends):
        length = dist(a,b)
        self.band(a,b,offset-.16,offset+.16,(27,29,30,255),start=pos,
                  end=length-pos-.62,lift=.084,ends=ends,step=.32)
        for i in range(7):
            s = pos+.052+i*.079
            self.band(a,b,offset-.122,offset+.122,(7,8,9,255),start=s,
                      end=length-s-.041,lift=.092,ends=ends)

    def arrow(self, a, b, pos):
        """One-way arrows follow the surveyed direction of each carriageway."""
        length = dist(a,b)
        self.band(a,b,-.095,.095,PAINT,start=pos,end=length-pos-1.72,lift=.084,step=.36)
        dx,dz = (b[0]-a[0])/length, (b[1]-a[1])/length
        k = len(self.points)
        for d,u in ((-.51,1.65),(.51,1.65),(0,2.92)):
            x,z = a[0]+dx*(pos+u)-dz*d, a[1]+dz*(pos+u)+dx*d
            self.points.append((x,self.height(x,z)+.088,z))
            self.colors.extend(PAINT)
        self.indices.extend((k,k+1,k+2))

    def path(self, a, b, setback):
        # A flush paved walk to the existing door landing. The two outer
        # courses and the central accent use disjoint strips.
        a = interpolate(a, b, setback/dist(a, b))
        for lo, hi, color in [(-.9, -.76, KERB), (-.76, -.52, PAVER), (-.52, -.38, CLAY),
                              (-.38, .76, PAVER), (.76, .9, KERB)]:
            self.band(a, b, lo, hi, color, end=.05, lift=.075, step=.4,
                      skirt=(-1 if lo == -.9 else 1 if hi == .9 else 0))
        length = dist(a, b)
        for i in range(1, int(length)):
            self.band(a, b, -.75, .75, KERB, start=i-.018, end=length-i-.018, lift=.086)
        for i in (.65, .85, 1.05):
            self.band(a, b, -.7, .7, TACTILE, start=length-i, end=i-.12, lift=.094)

    def crossing(self, a, b, width):
        # Keep shoulders clear. Each bar points along the road.
        n = max(4, round((width-.6)/.72))
        for j in range(n):
            centre = (j-(n-1)/2)*.69
            self.band(a, b, centre-.19, centre+.19, PAINT, start=4.4,
                      end=dist(a, b)-6.7, step=.38, lift=.097)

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
    def __init__(self, ground):
        self.cells = defaultdict(list)
        self.height = ground.height

    def register(self, a, b, width, walk=False):
        dx, dz = b[0]-a[0], b[1]-a[1]
        length = dist(a,b)
        half = width/2+4
        rec = a[0], a[1], dx/length, dz/length, length, width/2, walk
        for x in range(int((min(a[0],b[0])-half)//16), int((max(a[0],b[0])+half)//16)+1):
            for z in range(int((min(a[1],b[1])-half)//16), int((max(a[1],b[1])+half)//16)+1):
                self.cells[x,z].append(rec)

    def __call__(self,x,z):
        for u,v,c,s,length,half,_ in self.cells.get((int(x//16),int(z//16)), ()):
            if .3 < (x-u)*c+(z-v)*s < length-.3 and abs((x-u)*s-(z-v)*c) < half-.22:
                return True
        return False

    def margin(self,x,z):
        d = 1e3
        for u,v,c,s,length,half,walk in self.cells.get((int(x//16),int(z//16)), ()):
            if walk:
                along = (x-u)*c+(z-v)*s
                d = min(d,max(-along,along-length,abs((x-u)*s-(z-v)*c)-half))
        return d

    def level(self, x, z, *, grass=False):
        if not grass and -1346 < x < -1324 and -212 < z < -204:
            # The original sidewalk skirt ran diagonally across the planted
            # slope under no. 4's former south-facing flight.
            return self.height(x,z)-.47
        # The old paving is triangulated through the raised plinth of no. 1.
        # Tuck the interior vertices below the glass doors, keeping the road
        # and the building's original terrain samples intact.
        if not grass and -1323 < x < -1286 and -291 < z < -258:
            u = -.8234*(x+1303.224)+.5676*(z+274.804)
            d = -.5676*(x+1303.224)-.8234*(z+274.804)
            if abs(u) < 17.3 and -8.5 < d < 2.9:
                return min(-4.62, self.height(x,z)-.13)
        depth = 0.
        for u, v, c, s, length, half, _ in self.cells.get((int(x//16),int(z//16)), ()):
            along = (x-u)*c+(z-v)*s
            across = abs((x-u)*s-(z-v)*c)
            gap = max(-along, along-length, across-half)
            if grass and gap < 3.4:
                # Turf sprouts up to 21 cm above a coarser mesh. Sink the
                # root zone below the deck, feather the outside edge.
                depth = max(depth, .42*min(1., (3.4-gap)/1.4))
            elif gap < 1.2:
                depth = max(depth, .092)
        return self.height(x,z)-depth if depth else None


def _landing_edges(scene):
    """Bottom tread centres in XZ. Do not infer a door from an empty wall."""
    from huashan_dorms import _gate_meshes
    for entries in _gate_meshes(scene.arch).values():
        for role, triangles in entries.items():
            if not role.startswith("architecture-entry-"):
                continue
            bottom = min(p[2] for tri in triangles for p in tri)
            points = {p for tri in triangles for p in tri if p[2] < bottom+.004}
            x, y, _ = (sum(c)/len(points) for c in zip(*points))
            yield x, -y


def _apron(mesh, cover, line, landings):
    # The last walkable grid cell can be a metre short of the physical
    # tread. Finish only a mapped approach, never draw a link across grass
    # to a nearby side entrance. The original steps retain their supports.
    a, b = line[-2:]
    toe = min(landings, key=lambda p: dist(p,b))
    gap = dist(toe,b)
    if not .08 < gap < 1.55:
        return
    ahead = sum((x-y)*(z-x) for x,y,z in zip(b,a,toe))/(dist(a,b)*gap)
    if ahead < .73:
        return
    start = interpolate(b, a, .075/dist(a,b))
    cover.register(start, toe, 1.82, walk=True)
    for left,right,tone in ((-.91,-.77,KERB),(-.77,.77,PAVER),(.77,.91,KERB)):
        mesh.band(start, toe, left, right, tone, lift=.066, step=.23)


def _lake_court(mesh, cover):
    """Paved gap visible between 2 and 3. Leave the central walk and trees."""
    for x, stop in ((-1174.73, -301.6), (-1165.27, -295.9)):
        # Two runs flank d02-03. Stop the western paving short of the tree
        # at (-1176.1, -300.2) and the east side before the north tree bed.
        a,b = (x,-309.35),(x,stop)
        half = 3.05
        cover.register(a,b,2*half,walk=True)
        mesh.band(a,b,-half,half,(147,136,121,255),step=.43,lift=.084)
        for side in (-1,1):
            u = side*(half-.095)
            mesh.band(a,b,u-.095,u+.095,KERB,step=.43,lift=.098,skirt=side)
        for i in range(1, int(dist(a,b))):
            mesh.band(a,b,-half+.18,half-.18,(105,94,83,255),
                      start=i-.019,end=dist(a,b)-i-.019,lift=.095)


def pavement(original, roads, ways, ground, scene, plan):
    # Use map alignments for the visible road. The navigation line can detour.
    mesh = Surface(ground)
    cover = Coverage(ground)
    landings = list(_landing_edges(scene))
    if "d02-03" in plan["pathsEN"]:
        _lake_court(mesh, cover)
    lanes = {}
    for key, _, _, _, line in original:
        if key not in plan["pavement"]:
            continue
        if key in plan["bendsEN"]:
            line = [[x,-y] for x,y in plan["bendsEN"][key]]
        lanes[key] = (line, plan["pavement"][key])
    for key, _, width, _, line in roads:
        if key.startswith("hs.path.") or key in ("693341422.0", "614119191.0"):
            # Keep the dorm lanes aligned with their walk graph.
            lanes[key] = (line, width)
    degree = Counter(tuple(p) for key, _, _, _, original_line in original
                     for a,b in pairwise(lanes.get(key,(original_line,))[0]) for p in (a,b))
    one_way = {"613986269.0", "871201137.0", "1062376768.0", "1062376769.0"}
    for key, (line, width) in lanes.items():
        walk = key.startswith("hs.path.") or key in ("693383718.0", "693383719.0", "614119191.0")
        line = list(line)
        if key.startswith("hs.path."):
            parent = plan["pathsEN"][key.removeprefix("hs.path.")][0]
            if parent in plan["pavement"]:
                setback = plan["pavement"][parent]/2-.19
                line[0] = interpolate(*line[:2], setback/dist(*line[:2]))
        normals = joins(line, width)
        if key.startswith("hs.path.d"):
            _apron(mesh, cover, line, landings)
        if key == "693341422.0":
            # At the north approach to dorm 20 the path passes between
            # the foot of the stairs and the pool retaining wall. Taper
            # only that section and share both edge vertices at the bends.
            normals = [(u*2.98/width,v*2.98/width) if -1399 <= x <= -1385 and z < -130
                       else (u,v) for (x,z),(u,v) in zip(line,normals)]
        for i, (a,b) in enumerate(pairwise(line)):
            ends = normals[i:i+2]
            if key == "hs.path.track-gate" or (key == "hs.path.pool" and i < 2):
                ramp(scene, a, b, ends, width)
            cover.register(a,b,width,walk=key.startswith("hs.path."))
            color = (114,98,79,255) if walk else (32,36,38,255)
            length = dist(a,b)
            start = width*.73 if degree[tuple(a)] >= 3 else 0.
            stop = width*.73 if degree[tuple(b)] >= 3 else 0.
            mesh.band(a,b,-width/2,width/2,color,lift=.087 if walk else .066,step=.52 if walk else .77,ends=ends)
            for side in (-1,1):
                offset = (width/2-.095)*side
                mesh.band(a,b,offset-.095,offset+.095,KERB,step=.52,lift=.106,ends=ends,
                          start=start,end=stop,skirt=side)
                if walk:
                    d = (width/2-.27)*side
                    mesh.band(a,b,d-.074,d+.074,CLAY,lift=.099,step=.52,ends=ends)
                else:
                    d = (width/2-.34)*side
                    mesh.band(a,b,d-.045,d+.045,(172,165,142,255),start=start,end=stop,
                              lift=.09,step=.55,ends=ends)
                    if length > 17:
                        for j in range(8 if side > 0 else 13, int(length)-4, 24):
                            mesh.drain(a,b,(width/2-.67)*side,j,ends)
            if walk:
                for j in range(1, int(length)):
                    mesh.band(a,b,-width/2+.2,width/2-.2,(72,64,54,255),
                              start=j-.015,end=length-j-.015,lift=.102,ends=ends)
            elif key in one_way and length > 23:
                mesh.arrow(a,b,length*.45)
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
                if kind == "residential" and width > 6:
                    for j in range(6, int(dist(a,b))-5, 6):
                        mesh.band(a,b,-.06,.06,TACTILE,start=j,end=dist(a,b)-j-2.34,lift=.047)
            if dist(a, b) > 19 and kind != "service":
                if start == 4 and tuple(a) not in marked:
                    mesh.crossing(a, b, width)
                    marked.add(tuple(a))
                if end == 4 and tuple(b) not in marked:
                    mesh.crossing(b, a, width)
                    marked.add(tuple(b))
    # Short links approach the road at right angles. Stop the paving
    # at the kerb, while joining the navigation line at the centre.
    widths = {tuple(p): width for key, _, width, _, line in roads if key in ways for p in line}
    for key, _, _, _, line in roads:
        if key.startswith("hs.link.d"):
            cover.register(*line,1.8,walk=True)
            mesh.path(*line, widths[tuple(line[0])]/2+.05)
            _apron(mesh, cover, line, landings)
    from huashan_pages import verges
    verges(scene,cover)
    return (*mesh.encode(scene),cover)
