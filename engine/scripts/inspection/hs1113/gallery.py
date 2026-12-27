# SPDX-License-Identifier: MIT
"""West end of No.12 and one No.13 parapet, in metres.

Photo 389 sees south from 13. In the west court frame U points uphill,
V points north and H is the actual game elevation. The building was
placed at the tower with 0.935 site scale only at that joint. One room
bay remains 3.536 m. Preserve all room IDs, furniture, entrance leaves
and room indices. Move only the already sealed B1 service doors.
"""
from copy import deepcopy
import gzip
import json
import math
from pathlib import Path
import struct

import numpy as np

from gzip_stamp import pinned
from rebase import compact, digest, ref, unpack, zipped
from survey import ENGINE, attribute, read
import relevel
import seam
import arc
from seam import shifts, shifts_contact

MODEL = Path("public/models/hs17.glb.gz")
INDEX = Path("content/authoring/districts/index.json")
PAGE = INDEX.parent / "huashan-dorm-12-13.json.gz"
COVER = Path("public/campus/cover.bin.gz")
SEED = "d6780b1b1fb80223bd9b30718cef369e1c8c2583b333db331a400a6a0493b018"
YAW = .003
C, S = math.cos(YAW), math.sin(YAW)
SITE = .935
X0, Z0 = -1106+SITE*(24*C-8*S), -377.1-SITE*(24*S+8*C)
PIVOT_X = 47*SITE
BAY = 3.536
JOINT = -.50847368421052
END = JOINT-BAY
BASE = -4.96
LEVELS = (6.595, 10.395, 13.895)


def xyz(u, v, h):
    return X0+u*C-v*S, h, Z0-u*S-v*C


def local(p):
    a, b = p[..., 0]-X0, Z0-p[..., 2]
    return np.stack((a*C+b*S, b*C-a*S, p[..., 1]), axis=-1)


def world(pos):
    return np.stack(xyz(pos[..., 0]+PIVOT_X, -pos[..., 2], pos[..., 1]+6.58), axis=-1)


def compressed(data, level=8):
    return pinned(gzip.compress(data, compresslevel=level, mtime=0))


class Dorm:
    """A topology-preserving partial rebuild of the mounted HS17 model."""

    def __init__(self):
        self.index = read(ENGINE / INDEX)
        self.site, = [r for r in self.index["sites"] if r["asset"] == "hs17"]
        raw = (ENGINE / MODEL).read_bytes()
        archive = (ENGINE / PAGE).read_bytes()
        self.page = json.loads(gzip.decompress(archive))
        if (digest(raw) != SEED or self.page["glbSHA256"] != SEED or
                self.site["glbSHA256"] != SEED or self.site["digest"] != digest(archive)):
            raise ValueError("Expected the mounted Huashan 12 and 13 release")
        self.parts = {r["id"]: r for r in self.page["objects"]}
        if len(self.parts) != 7909 or sum(r["triangles"] for r in self.parts.values()) != 17_221_081:
            raise ValueError("Unexpected HS17 inventory")
        payload = gzip.decompress(raw)
        size = struct.unpack_from("<I", payload, 12)[0]
        self.doc = json.loads(payload[20:20+size])
        self.buf = bytearray(payload[28+size:])
        self.nodes = {n["name"]: n for n in self.doc["nodes"]}
        self.changed = set()

    def array(self, index):
        return attribute(self.doc, self.buf, index)

    def bounds(self, index):
        field = self.doc["accessors"][index]
        values = self.array(index)
        if "min" in field:
            field.update(min=values.min(0).tolist(), max=values.max(0).tolist())

    def primitive(self, name):
        draw, = self.doc["meshes"][self.nodes[name]["mesh"]]["primitives"]
        return draw

    def shift(self, name, selected, offset, rise=0, inward=0):
        node = self.nodes[name]
        index = node["extensions"]["EXT_mesh_gpu_instancing"]["attributes"]["TRANSLATION"]
        ids = [node["extras"]["sourceIds"][i] for i in selected]
        if any("room" in self.parts[k] for k in ids):
            raise ValueError("Room instance not eligible for an exterior adjustment")
        self.array(index)[selected] += [offset, rise, -inward]
        self.bounds(index)
        self.changed.update(ids)

    def arcs(self):
        # Per-object triangle windows inside each independent material draw.
        # Both the IDs and the original local coordinates are checked.
        spans = {
            "hs17-part-2-fittings": [("01_结构", (486, 598, 598), 114),
                                     ("02_立面", (14448, 20844, 15252), 1584)],
            "hs17-part-3-paint": [("01_结构", (616, 732, 732), 118),
                                  ("02_立面", (2172, 2116, 2116), 64)],
            "hs17-part-4-strip": [("02_立面", (1192, 3368, 3368), 2072)],
            "hs17-part-6-walk": [("01_结构", (248, 460, 460), 216)],
        }
        for name, spec in spans.items():
            draw = self.primitive(name)
            fields = draw["attributes"]
            pos = self.array(fields["POSITION"])
            faces = self.array(draw["indices"]).reshape(-1, 3)
            selected = np.zeros(len(faces), bool)
            for suffix, offsets, count in spec:
                for level, start in enumerate(offsets, 1):
                    key = f"HS_12栋_{level}F_{suffix}"
                    off, n, ident = next(r for r in self.nodes[name]["extras"]["sourceSpans"]
                                         if self.parts[r[2]]["name"] == key)
                    if start+count > n:
                        raise ValueError("Arc exceeds source span")
                    selected[off+start:off+start+count] = True
                    self.changed.add(ident)
            ix = np.unique(faces[selected])
            q = pos[ix].astype(float)
            lo, hi = q.min(0), q.max(0)
            if (hi[0]+PIVOT_X > -.45 or lo[0]+PIVOT_X < -2.72 or
                    lo[2] < 7.16 or hi[2] > 11.60 or np.isin(faces[~selected], ix).any()):
                raise ValueError("Arc touches a room or straight section in " + name)
            pos[ix, 0] -= BAY
            self.texture(fields, ix)

        self.shift("hs17-rail-17", list(range(12)), -BAY)
        pins = [i+j for i in (122, 270, 418) for j in range(8)]
        self.shift("hs17-77-std-paint", pins, -BAY)

    def roof_arc(self):
        # Original west roof. Its apron, tiled coping and rounded parapet
        # form separate material windows from the stepped upper roofs.
        for name, suffix, start, count in (
            ("hs17-part-2-fittings", "01_结构", 112, 116),
            ("hs17-part-3-paint", "01_结构", 116, 120),
            ("hs17-part-4-strip", "02_立面", 1380, 1420),
            ("hs17-part-7-brick", "02_立面", 452, 468),
        ):
            part = self.primitive(name)
            fields = part["attributes"]
            off, n, ident = next(r for r in self.nodes[name]["extras"]["sourceSpans"]
                                 if self.parts[r[2]]["name"] == "HS_12栋_屋面_"+suffix)
            faces = self.array(part["indices"]).reshape(-1,3)
            if start+count > n:
                raise ValueError("Roof exceeds source span")
            l,r = off+start,off+start+count
            ids = np.unique(faces[l:r])
            points = self.array(fields["POSITION"])
            lo,hi = points[ids].min(0),points[ids].max(0)
            if (lo[0]+PIVOT_X < -2.46 or hi[0]+PIVOT_X > -.50 or
                    lo[2] < 7.42 or hi[2] > 11.34 or lo[1]+6.58 < 16.91 or hi[1]+6.58 > 18.61
                    or np.isin(faces[:l],ids).any() or np.isin(faces[r:],ids).any()):
                raise ValueError("Roof shares indices outside the original west bay")
            points[ids,0] -= BAY
            self.texture(fields,ids)
            self.changed.add(ident)

    def texture(self, fields, ids):
        self.bounds(fields["POSITION"])
        if "TEXCOORD_0" not in fields:
            return
        # Same dominant-axis projection as the original HS17 Dorm.add_part.
        points = self.array(fields["POSITION"])[ids].astype(float)
        normals = self.array(fields["NORMAL"])[ids]
        side = np.abs(normals.astype(int)).argmax(1)
        coords = np.c_[np.where(side == 0, points[:, 2], points[:, 0]),
                       np.where(side == 1, points[:, 2], points[:, 1])]
        scale = self.module(fields)
        self.array(fields["TEXCOORD_0"])[ids] = coords / scale
        self.bounds(fields["TEXCOORD_0"])

    def module(self, fields):
        part, = [m["primitives"][0] for m in self.doc["meshes"]
                 if m["primitives"][0]["attributes"] == fields]
        m = self.doc["materials"][part["material"]]
        # HS17/model.py MODULES packs four cells on the room and gallery
        # floors. The remaining ceramic and paver sheets use eight.
        repeats = {"tile":4,"walk":4,"square":8,"paver":8,"brick":8,"strip":8,"mosaic":8}
        return np.array(m["extras"]["moduleMetres"])*repeats[m["name"].removeprefix("HS17 ")]

    def fixtures(self):
        # Photo b1 resolves the B1 door pair, grille, laundry and hose.
        # Move this entire connected set, leaving the other doors intact.
        offset = BASE-JOINT
        fixture = "HS_12栋_B1_内院底廊_05_陈设"
        brick = "HS_12栋_B1_内院底廊_02_立面"
        for item in self.parts.values():
            name = item["name"]
            if name.startswith("HS_12栋_B1_内院底廊_衣物"):
                record, = item["draw"]
                self.shift(record["node"], [record["instance"]], offset)
            if name not in (fixture, brick):
                continue
            for entry in item["draw"]:
                draw = self.primitive(entry["node"])
                fields = draw["attributes"]
                pos = self.array(fields["POSITION"])
                idx = self.array(draw["indices"]).reshape(-1, 3)
                off, n = entry["firstFace"], entry["faces"]
                indices = idx[off:off+n]
                ix = np.unique(indices)
                take = ix[pos[ix, 0]+PIVOT_X < 10.]
                if not len(take):
                    continue
                if np.isin(idx[:off], take).any() or np.isin(idx[off+n:], take).any():
                    raise ValueError("Mixed HS17 object buffers")
                # The only spanning sections are rectangular runs of
                # masonry. Their UVs retain the original metric module.
                mixed = np.isin(indices, take).sum(1)
                if np.any((mixed > 0) & (mixed < 3)) and "TEXCOORD_0" not in fields:
                    raise ValueError("Split B1 appliance")
                # The two threshold pads and narrow discharge channel belong
                # at the U=.40 and U=3.74 paving seams, independently of the
                # utility wall setback. Keep the already paired meshes aligned.
                pos[take, 0] += offset
                if name == fixture and entry["node"] in ("hs17-part-2-fittings", "hs17-part-3-paint"):
                    first, end = ((387764,387804) if "fittings" in entry["node"] else (85478,85546))
                    if not off <= first < end <= off+n:
                        raise ValueError("Unexpected threshold span")
                    step = np.unique(idx[first:end])
                    if not np.isin(step,take).all() or np.isin(idx[:first],step).any() or np.isin(idx[end:],step).any():
                        raise ValueError("Threshold moves must include the full assembly")
                    pos[step,0] += 1.52
                self.texture(fields, take)
            self.changed.add(item["id"])

        # The two stacked units are the only machines in the surveyed bay.
        # Keep their own frames and hoses together on the same facade.
        ac = "hs17-78-std-paint"
        ids = self.nodes[ac]["extras"]["sourceIds"]
        if [self.parts[ids[j]]["name"] for j in (72, 73)] != [
                "HS_13栋_2F_空调外机.003", "HS_13栋_2F_空调外机.004"]:
            raise ValueError("Unexpected northern air conditioner pair")
        self.shift(ac, [72, 73], 3.045)
        if [self.parts[ids[j]]["name"] for j in (60,71)] != [
                "HS_13栋_1F_空调外机.004","HS_13栋_2F_空调外机.002"]:
            raise ValueError("Unexpected lower north gallery appliances")
        self.shift(ac,[60],-2.94,3.282,-.23)
        self.shift(ac,[71],.28,3.115,-.175)
        if [self.parts[ids[j]]["name"] for j in (85,86)] != [
                "HS_13栋_3F_空调外机.002","HS_13栋_3F_空调外机.003"]:
            raise ValueError("Unexpected upper north gallery appliances")
        self.shift(ac,[85,86],3.045)

    def drying_rack(self):
        # All six fabrics share their draw with other floors. Keep those
        # original 15 m ranges. Give the six courtyard items their own 30 m
        # draws using the same geometry and one-element instance windows.
        draws = [o for o in self.parts.values() if o["name"].startswith("HS_12栋_B1_内院底廊_衣物")]
        if len(draws)!=6:
            raise ValueError("Unexpected B1 rack inventory")
        for i,obj in enumerate(sorted(draws,key=lambda o:o["id"])):
            draw, = obj["draw"]
            j = draw["instance"]
            node = self.nodes[draw["node"]]
            ids = node["extras"]["sourceIds"]
            end = len(ids)-1
            other = self.parts[ids[end]]
            if (j>=end or obj["id"]!=ids[j] or not other["name"].startswith("HS_13栋_5F_阳台晾晒_衣物")
                    or "room" in other or node["extras"]["siteBands"]!={"near":8,"reach":15,"faces":[]}):
                raise ValueError("Not an exterior fabric draw")
            fresh = deepcopy(node)
            fresh["name"] = "hs17-west-rack-"+str(i)
            fresh["extras"]["siteBands"]["reach"] = 30
            fresh["extras"]["sourceIds"] = [obj["id"]]
            ext = fresh["extensions"]["EXT_mesh_gpu_instancing"]["attributes"]
            for key,index in ext.items():
                a = self.array(index)
                acc = self.doc["accessors"][index]
                if (len(a)!=end+1 or acc.get("byteOffset",0) or a.strides[0] != a.shape[1]*4):
                    raise ValueError("Unexpected HS17 fabric accessor")
                a[[j,end]] = a[[end,j]]
                acc["count"] = end
                last = dict(acc,count=1,byteOffset=end*a.strides[0])
                ext[key] = len(self.doc["accessors"])
                self.doc["accessors"].append(last)
                self.bounds(index)
                self.bounds(ext[key])
            ids[j] = ids.pop()
            other["draw"][0]["instance"] = j
            draw.update(node=fresh["name"],instance=0)
            # Retain the original node-to-mesh ordinal convention. The
            # primitive keeps its original immutable vertex/index streams.
            mesh = deepcopy(self.doc["meshes"][node["mesh"]])
            if "name" in mesh:
                mesh["name"] = fresh["name"]
            fresh["mesh"] = len(self.doc["meshes"])
            self.doc["meshes"].append(mesh)
            self.doc["scenes"][0]["nodes"].append(len(self.doc["nodes"]))
            self.doc["nodes"].append(fresh)
            self.nodes[fresh["name"]] = fresh
            self.changed.add(other["id"])

    def refresh(self):
        for ident in sorted(self.changed):
            row = self.parts[ident]
            if row.get("room") and not row["draw"]:
                raise ValueError("Lost a dormitory room fixture")
            visible = []
            for draw in row["draw"]:
                node = self.nodes[draw["node"]]
                part = self.primitive(node["name"])
                pts = self.array(part["attributes"]["POSITION"])
                if "instance" in draw:
                    i = draw["instance"]
                    data = node["extensions"]["EXT_mesh_gpu_instancing"]["attributes"]
                    tr, rot, sc = [self.array(data[n])[i].astype(float)
                                   for n in ("TRANSLATION", "ROTATION", "SCALE")]
                    x, y, z, w = rot
                    if abs(x)+abs(z) > 1e-6:
                        raise ValueError("Unexpected non-yaw HS17 object")
                    u, v = 1-2*y*y, 2*w*y
                    block = (pts*sc)@np.array([[u,0.,-v], [0.,1.,0.], [v,0.,u]])+tr
                else:
                    f = draw["firstFace"]
                    indices = self.array(part["indices"]).reshape(-1, 3)[f:f+draw["faces"]]
                    block = pts[np.unique(indices)].astype(float)
                p = world(block)
                visible.append([p.min(0), p.max(0)])
            boxes = np.array(visible)
            row["bounds"] = np.array([boxes[:, 0].min(0), boxes[:, 1].max(0)]).round(5).tolist()
            row["edit"] = "engine/scripts/inspection/hs1113/gallery.py"

    def emit(self, native, out, signature):
        self.arcs()
        self.roof_arc()
        self.fixtures()
        self.drying_rack()
        triangles = relevel.rebuild(self)
        relevel.contacts(native)
        self.refresh()
        header = compact(self.doc)
        header += b" "*(-len(header)%4)
        data = (struct.pack("<4s4I", b"glTF", 2, 28+len(header)+len(self.buf), len(header), 0x4e4f534a)
                +header+struct.pack("<I4s", len(self.buf), b"BIN\0")+self.buf)
        model = compressed(data, 7)
        new = digest(model)
        revision = digest(compact({"previous":self.site["sha256"],"gallery":signature,
                                   "levels":digest(Path(relevel.__file__).read_bytes()),
                                   "junction":digest(Path(seam.__file__).read_bytes())}))
        self.page.update(sha256=revision, glbSHA256=new)
        archive = compressed(compact(self.page))
        self.site.update(sha256=revision, glbSHA256=new, digest=digest(archive), bytes=len(archive))
        self.site["source"] += " · engine/scripts/inspection/hs1113/gallery.py"
        out[PAGE] = archive
        out[MODEL] = model
        out[INDEX] = (json.dumps(self.index, ensure_ascii=False, indent=2)+"\n").encode()
        header = native.layers["hs17"][0]
        placement, = header["placements"]
        if header["models"] != {"hs17": SEED} or placement["sha256"] != SEED:
            raise ValueError("Invalid HS17 site release")
        header["models"]["hs17"] = placement["sha256"] = new
        native.report["dorm"] = dict(source=SEED, sha256=new, bytes=len(model),
                                     objects=sorted(self.changed), triangles=triangles)



CREAM = "e9e6db"
WHITE = "eeece2"
SLATE = "8fada2"
BRICK = "b07569"
METAL = "a89e90"
GROUT = "b9b5a9"
FLOOR = "d3cbb9"
PANE = "435051"


class Gallery:
    """Only the service infill between the native straight and curved parts."""

    def __init__(self, s):
        self.s = s

    def box(self, x, u, z, v, a, h, shade):
        self.s.box(xyz((x+u)/2, (z+v)/2, (a+h)/2), (u-x, h-a, v-z), shade, YAW)

    def wall(self, a, b, lo, hi):
        self.s.wall(xyz(*a, lo), xyz(*b, lo), xyz(*b, hi), xyz(*a, hi))

    def pad(self, a, b, c, d, h):
        self.s.floor(xyz(a, c, h), xyz(b, c, h), xyz(b, d, h), xyz(a, d, h))

    def band(self, a, b, v, bottom, top, ink):
        self.s.quad(xyz(a, v, bottom), xyz(a, v, top), xyz(b, v, top), xyz(b, v, bottom), ink)

    def tile(self, a, b, v, lo, hi, width=.05, height=.1, ink=GROUT):
        # Grout, not raised cubes. Keep the actual white strip pitch of HS17.
        ed = .003
        for x in np.arange(a+width, b-ed, width):
            self.band(x-ed, x+ed, v, lo, hi, ink)
        for y in np.arange(lo+height, hi-ed, height):
            self.band(a, b, v+.0006, y-ed, y+ed, ink)

    def pipe(self, a, b, r, shade, count=10):
        p, q = np.array(xyz(*a)), np.array(xyz(*b))
        d = q-p
        d /= np.linalg.norm(d)
        t = np.cross(d, [0., 1., 0.] if abs(d[1]) < .8 else [1., 0., 0.])
        t /= np.linalg.norm(t)
        u = np.cross(d, t)
        m = [r*(math.cos(i*math.tau/count)*t+math.sin(i*math.tau/count)*u) for i in range(count)]
        for x, y in zip(m, m[1:]+m[:1]):
            self.s.quad(p+x, p+y, q+y, q+x, shade)
            self.s.tri(p, p+y, p+x, shade)
            self.s.tri(q, q+x, q+y, shade)

    def rail(self, h):
        # Three bars under a handrail, two short pierced masonry sections.
        a,b = END+1.026,-1.88
        for x, y in ((END, a), (b, -.085)):
            self.box(x, y, -7.59, -7.37, h-.01, h+.865, BRICK)
            self.tile(x, y, -7.368, h, h+.865, ink="99665a")
            self.box(x-.017, y+.017, -7.63, -7.33, h+.865, h+1.055, WHITE)
            self.tile(x-.017, y+.017, -7.328, h+.865, h+1.055)
        for x in (a+.095, b-.095):
            self.pipe((x,-7.485,h), (x,-7.485,h+.94), .022, METAL)
            self.pipe((x,-7.485,h), (x,-7.485,h+.03), .047, "8e887c")
        for r in (.190,.445,.695,.933):
            self.pipe((a,-7.485,h+r), (b,-7.485,h+r), .025 if r>.91 else .016, METAL)
        # The end panel continues around the first part of the bend before
        # it joins the steel sweep, above the same circular walk and support.
        angles = np.linspace(0.,.485,17)
        def ring(t,r,offset):
            return xyz(END-r*math.sin(t),-9.38+r*math.cos(t),h+offset)
        for p,q in zip(angles,angles[1:]):
            for r,R,lo,hi,ink in ((1.79,2.01,-.01,.865,BRICK),(1.75,2.05,.865,1.055,WHITE)):
                self.s.quad(ring(p,R,lo),ring(q,R,lo),ring(q,R,hi),ring(p,R,hi),ink)
                self.s.quad(ring(q,r,lo),ring(p,r,lo),ring(p,r,hi),ring(q,r,hi),ink)
                self.s.quad(ring(p,r,hi),ring(p,R,hi),ring(q,R,hi),ring(q,r,hi),ink)
                if q == angles[-1]:
                    self.s.quad(ring(q,R,lo),ring(q,r,lo),ring(q,r,hi),ring(q,R,hi),ink)
                self.s.quad(ring(p,R+.002,lo),ring(p+.003,R+.002,lo),
                            ring(p+.003,R+.002,hi),ring(p,R+.002,hi),GROUT if lo>0 else "9c6558")
        # The terminal strut at the steel/coping joint now lands in masonry.
        for k in range(1,9):
            y=k*.10
            for p,q in zip(angles,angles[1:]):
                self.s.quad(ring(p,2.012,y-.003),ring(q,2.012,y-.003),
                            ring(q,2.012,y+.003),ring(p,2.012,y+.003),"9c6558")

    def balcony(self, h):
        # The existing native round slabs and four swept rails are moved as
        # full units in Dorm.arcs. Do not shift or compress any room level.
        self.box(END, JOINT, -9.48,-7.48,h-.195,h-.015,CREAM)
        self.box(END, JOINT, -9.48,-7.48,h-.015,h,FLOOR)
        for x in np.arange(END+.44, JOINT-.008, .44):
            self.s.quad(xyz(x-.004,-9.48,h+.001),xyz(x+.004,-9.48,h+.001),
                        xyz(x+.004,-7.48,h+.001),xyz(x-.004,-7.48,h+.001),GROUT)
        for v in (-8.98,-8.48,-7.98):
            self.s.quad(xyz(END,v-.004,h+.002),xyz(JOINT,v-.004,h+.002),
                        xyz(JOINT,v+.004,h+.002),xyz(END,v+.004,h+.002),GROUT)
        for a,b,ink,w in ((-.615,-.415,CREAM,-7.17),(-.415,-.295,SLATE,-7.24),(-.295,-.015,WHITE,-7.17)):
            self.box(END, JOINT, -7.59,w,h+a,h+b,ink)
            self.tile(END, JOINT, w+.002, h+a,h+b)
        # Thin white soffit shadow, stopped against the original curve.
        self.box(END,JOINT,-7.50,-7.226,h-.677,h-.615,"d7d5c9")
        self.pad(END, JOINT, -9.48,-7.48,h)
        self.wall((END,-7.48),(JOINT,-7.48),h-.05,h+1.12)
        self.rail(h)

        # Fans in the same frame as HS17. Tie both ends into physical walls,
        # so the small arc overhang cannot become an unguarded drop.
        pts = [(END-1.82*math.sin(t),-9.38+1.82*math.cos(t))
               for t in np.linspace(0.,math.pi,29)]
        for a,b in zip(pts,pts[1:]):
            self.s.floor(xyz(END,-9.38,h),xyz(*a,h),xyz(*b,h))
            self.wall(a,b,h-.035,h+1.05)
        self.wall(pts[0],(END,-7.48),h-.04,h+1.05)
        self.wall(pts[-1],(END,-9.48),h-.04,h+1.12)

    def roof(self):
        # The third door remains under the same sheltered corridor as the
        # preceding bays. Extension joins HS17's roof without taking height
        # or clear width from the rooms behind the old terminal wall.
        self.box(END,JOINT,-9.48,-7.46,17.20,17.38,CREAM)
        for a,b,v,ink in ((16.92,17.02,-7.45,WHITE),(17.02,17.12,-7.44,SLATE),
                          (17.12,17.20,-7.45,CREAM),(17.2,17.38,-7.46,CREAM),
                          (17.38,18.5,-7.46,BRICK),(18.50,18.60,-7.43,WHITE)):
            self.box(END,JOINT,-7.7,v,a,b,ink)
            self.tile(END,JOINT,v+.002,a,b,ink="9d685c" if ink==BRICK else GROUT)
        self.box(END,JOINT,-17.85,-17.65,17.38,18.50,BRICK)
        self.box(END,JOINT,-17.88,-17.62,18.50,18.60,WHITE)
        self.box(END,END+.20,-17.65,-11.12,17.38,18.50,BRICK)
        self.box(END-.03,END+.23,-17.65,-11.12,18.50,18.60,WHITE)
        self.pad(END,JOINT,-17.85,-7.46,17.38)
        self.wall((END,-7.52),(JOINT,-7.52),17.36,18.5)
        self.wall((END,-17.78),(JOINT,-17.78),17.36,18.5)
        self.wall((END,-17.78),(END,-11.21),17.36,18.5)
        points = [(END-1.83*math.sin(t),-9.38+1.83*math.cos(t))
                  for t in np.linspace(0.,math.pi,29)]
        for a,b in zip(points,points[1:]):
            self.s.floor(xyz(END,-9.38,17.38),xyz(*a,17.38),xyz(*b,17.38))
            self.wall(a,b,17.36,18.50)

    def service(self,x,h,top):
        """Closed utility bay. This is not an extra interactive room."""
        self.box(x,JOINT,-17.85,-9.48,h-.012,top-.19,BRICK)
        # Fixed aluminium door and lintel, two small louvred wall windows.
        d = x+1.545
        self.box(d-.444,d+.444,-9.48,-9.429,h+.018,h+2.45,"c0bbac")
        self.box(d-.386,d+.386,-9.429,-9.412,h+.038,h+2.027,"d3ccb9")
        self.box(d-.377,d+.377,-9.429,-9.400,h+2.075,h+2.377,"44433d")
        for j in range(4):
            y=h+2.102+.076*j
            self.box(d-.368,d+.368,-9.401,-9.391,y,y+.017,"6a675d")
        self.box(d+.276,d+.337,-9.412,-9.381,h+.835,h+1.13,"716c61")
        self.box(d+.192,d+.326,-9.388,-9.332,h+1.,h+1.039,"48473f")
        self.box(d-.35,d+.35,-9.43,-9.30,h,h+.032,"948e81")
        for w in (x+.58, x+2.822):
            self.box(w-.292,w+.292,-9.48,-9.37,h+1.735,h+2.434,"d0cdbf")
            self.box(w-.235,w+.235,-9.37,-9.352,h+1.786,h+2.382,PANE)
            self.box(w-.016,w+.016,-9.352,-9.329,h+1.79,h+2.38,"a5a597")
            for j in range(1,4):
                r=h+1.786+.149*j
                self.box(w-.235,w+.235,-9.352,-9.333,r,r+.012,"83857b")
            self.box(w-.31,w+.31,-9.40,-9.278,h+1.696,h+1.746,CREAM)
        # Terminal fire cabinet and exposed pipework visible in photos 388/389.
        self.box(x+.214,x+.91,-9.475,-9.182,h+.145,h+1.377,"713735")
        self.box(x+.241,x+.883,-9.182,-9.153,h+.171,h+1.35,"e5dacf")
        self.box(x+.275,x+.849,-9.153,-9.145,h+1.124,h+1.318,"9f4548")
        self.box(x+.30,x+.82,-9.153,-9.141,h+.536,h+1.081,"9e9d95")
        for i in range(3):
            self.box(x+.331+i*.167,x+.461+i*.167,-9.141,-9.129,h+.59,h+.95,"d6d1bd")
        self.pipe((x+1.003,-9.375,h),(x+1.003,-9.375,top-.17),.028,"c9bfac")
        self.pipe((x+.3,-9.363,h+1.55),(x+1.003,-9.363,h+1.55),.017,"c9bfac")
        self.box(x+.232,x+.39,-9.415,-9.321,h+1.396,h+1.576,"9a9685")
        self.box(d+.513,d+.822,-9.478,-9.432,h+1.39,h+1.624,"d1c8b0")
        self.box(d+.516,d+.818,-9.433,-9.428,h+1.534,h+1.61,"58806b")
        for j in range(3):
            y = h+1.436+.03*j
            self.band(d+.565,d+.765,-9.425,y,y+.01,"797461")
        # Tiled terminal pier with intact sill and a downpipe to the rear.
        self.box(x-.274,x+.195,-9.693,-9.329,h-.01,top-.17,WHITE)
        self.tile(x-.274,x+.195,-9.327,h,top-.17)
        self.wall((x-.274,-9.329),(x+.195,-9.329),h-.01,top-.17)
        self.wall((x-.274,-9.693),(x-.274,-9.329),h-.01,top-.17)
        self.pipe((x-.075,-11.628,h),(x-.075,-11.628,top-.17),.054,"c8c6b6")
        for y in (h+.28,top-.46):
            self.pipe((x-.075,-11.628,y),(x-.075,-11.628,y+.051),.064,"8a897d")
        self.wall((x,-9.48),(JOINT,-9.48),h-.025,top)
        self.wall((x,-17.85),(x,-9.48),h-.025,top)
        self.wall((x,-17.85),(JOINT,-17.85),h-.025,top)
        # Red ceramic end-wall finish on the existing signed west-wing draw.
        self.clad(x-.003,-17.85,-9.48,h-.015,top-.19)
        self.box(x-.018,JOINT,-17.874,-9.48,top-.19,top,CREAM)

    def clad(self,u,v,w,lo,hi):
        points = [(u,v,lo),(u,w,lo),(u,w,hi),(u,v,hi)]
        for i,j,k in ((0,2,1),(0,3,2)):
            corners = [points[m] for m in (i,j,k)]
            self.s.tile("hsreturns","hsreturns-south_gallery-16",
                        [xyz(*p) for p in corners],[(v/1.2,-h/.6) for _,v,h in corners])

    def base(self):
        # The native double door, grille, wall skirting, laundry and fittings
        # have all been translated together. Only add the missing floor here.
        self.box(BASE,JOINT,-9.48,-7.48,2.709,2.98,"b2b5a6")
        self.box(BASE,JOINT,-9.48,-7.48,2.98,2.995,FLOOR)
        self.pad(BASE,JOINT,-9.48,-7.48,3.)
        for x in np.arange(BASE+.45,JOINT-.03,.45):
            self.s.quad(xyz(x-.004,-9.48,2.996),xyz(x+.004,-9.48,2.996),
                        xyz(x+.004,-7.48,2.996),xyz(x-.004,-7.48,2.996),GROUT)
        for v in (-8.98,-8.48,-7.98):
            self.s.quad(xyz(BASE,v-.004,2.997),xyz(JOINT,v-.004,2.997),
                        xyz(JOINT,v+.004,2.997),xyz(BASE,v+.004,2.997),GROUT)
        # Avoid filling the space below open arc returns. Masonry and soil
        # terminate at the measured end pier, behind the existing water pipes.
        self.box(BASE, -3.74,-9.48,-7.48,-3.12,2.71,"949a8b")
        self.box(END,-3.74,-17.85,-9.48,-3.39,2.71,"9d9b8b")
        self.box(END,JOINT,-17.85,-9.682,2.71,6.595,"a66b5f")
        self.clad(END-.003,-17.85,-9.682,2.71,6.58)
        self.wall((BASE,-7.48),(BASE,-9.48),-3.12,3.02)
        self.wall((BASE,-9.48),(END,-9.48),-3.12,3.02)
        self.wall((END,-9.48),(END,-17.85),-3.4,6.60)
        self.wall((END,-17.85),(-3.74,-17.85),-3.4,2.71)
        self.wall((END,-17.85),(JOINT,-17.85),2.71,6.60)
        self.wall((BASE,-9.47),(JOINT,-9.47),2.94,6.60)
        # Move the complete eight-face cabinet collision hull with the
        # existing clothes and cabinet, preserving the front aisle.
        import survey
        moved = 0
        for p,key in survey.contact_blocks():
            if key != "surface.hs17-wall.-34.-12":
                continue
            q = local(p.astype(float))
            for tri in q[cabinet(q)]:
                self.s.wall(*(xyz(u+BASE-JOINT,v,h) for u,v,h in tri))
                moved += 1
        if moved != 8:
            raise ValueError("Expected the original laundry cabinet housing")
        # Preserve the exact level of the untouched public-road return.
        self.pad(-3.74,JOINT,-20.772,-17.85,2.71)
        # The small steps are part of the original movable fixture cluster.
        for x in (.402,3.747):
            self.pad(x-.26,x+.26,-7.48,-6.87,2.852)

    def verge(self):
        from importlib.util import module_from_spec, spec_from_file_location
        import survey
        spec = spec_from_file_location("hs1113_west_ground", survey.HERE / "west.py")
        module = module_from_spec(spec)
        spec.loader.exec_module(module)
        def position(u,v):
            return xyz(u,v,module._south_ground(u,v))
        for lo,hi,x in ((-17.85,-9.48,END),(-9.48,-7.48,BASE)):
            a,b,c,d = [position(u,v) for u,v in ((-5.58,lo),(x,lo),(x,hi),(-5.58,hi))]
            self.s.quad(a,b,c,d,"4d5735")
            self.s.floor(a,b,c,d)

        # The two retained cuts at the southern limit have different soil
        # levels. Close the landward faces only. The last point touches the
        # back of the kerb, never the walking or driving surface.
        def face(a,b,low,high):
            p = (xyz(*a,low[0]-.01),xyz(*b,low[1]-.01),
                 xyz(*b,high[1]+.01),xyz(*a,high[0]+.01))
            self.s.quad(*p,"928979")
            self.s.footing(*p)
        # West restores the old grass directly to the two southern corners.
        lo = module._south_ground(-5.58,-17.85)
        v,road = module._road_edge(-5.58)
        face((-5.58,-v),(-5.58,-17.85),(-3.19,-3.037),(road-.012,lo))

    def north(self):
        # Existing stacked units 72/73 retain their hoses and metal cases.
        # Two new seat angles are fixed into this bay, clear of the window.
        for y in (10.575,11.395,14.075,14.895):
            for x in (-.538,.157):
                self.box(x-.022,x+.022,6.843,7.48,y-.038,y,"797873")
                self.box(x-.024,x+.024,7.443,7.479,y-.345,y+.24,"6f706a")
                self.pipe((x,6.919,y-.044),(x,7.441,y-.334),.018,"807e73",6)
        # The end machine and the lower stack both sit on steel angle
        # frames back to the slab. The original bottom case remains below.
        for yy,xx,v in ((13.701,-6.532,6.452),(10.878,-6.222,6.60)):
            for x in (xx-.334,xx+.334):
                self.box(x-.027,x+.027,v,7.49,yy-.048,yy,"79756c")
                self.box(x-.027,x+.027,7.442,7.49,yy-.391,yy+.21,"767065")
                self.pipe((x,v+.075,yy-.039),(x,7.448,yy-.377),.021,"877f70",6)
        # The measured phone is 654 mm above a 250 mm ceramic sill,
        # not above the second floor. An interior steel rail stays behind it.
        # Set the coping on the chord of the curved 3F balcony. The five
        # columns of 50 mm tiles stay square around the whole photographed bay.
        start = len(self.s.triangles)
        a,b = -6.311,-3.361
        top = 11.30-relevel.DELTA[3]
        self.box(a,b,7.223,7.446,13.85,top-.066,BRICK)
        self.box(a,b,7.20,7.45,top-.066,top-.006,"a4a090")
        self.wall((a,7.451),(b,7.631),13.86,14.95)
        for j in range(59):
            x = a+.05*j
            for k in range(5):
                v = 7.20+k*.05
                color = ("e5e0d3","dfdccc","e9e6db","e1ded1")[(j+3*k+j*k)%4]
                self.box(x+.0015,x+.0485,v+.0015,v+.0485,top-.006,top,color)
        self.tile(a,b,7.449,13.88,top-.066,ink="925d52")
        p = relevel.local(np.asarray(self.s.triangles[start:]))
        x,z = p[...,0]+4.785,p[...,1]-7.20
        angle = .061
        c,d = math.cos(angle),math.sin(angle)
        p[...,0],p[...,1] = c*x-d*z-4.785,d*x+c*z+7.198
        self.s.triangles[start:] = list(relevel.global_xyz(p))

    def build(self):
        self.base()
        for h,top in zip(LEVELS,(*LEVELS[1:],17.38)):
            self.balcony(h)
            self.service(END,h,top)
        self.roof()
        self.north()
        seam.move_end(self.s)
        self.verge()
        seam.plinth(self)
        seam.joins(self)
        arc.build(self)


def cabinet(q):
    a,b,c = q.min(1).T
    d,e,f = q.max(1).T
    return ((a>.62)&(d<1.89)&(b>-8.92)&(e < -8.56)&
            (np.abs(c-2.94)<.005)&(np.abs(f-5.16)<.005))


def terminal(p,key):
    if key not in ("surface.hs17-wall.-34.-12","surface.hs17-floor.-34.-12"):
        return False
    q = local(p.astype(float))
    a,b,c = q.min(1).T
    d,e,f = q.max(1).T
    if "floor" in key:
        return ((a < -3.73)&(a > -3.75)&(d < -.50)&(e < -7.47)&
                (np.abs(c-2.71) < .005)&(np.abs(f-2.71) < .005))
    return cabinet(q) | ((a > -.555)&(d < -.462)&(b > -9.462)&(e < -7.47)&
            (np.abs(f-c-2.12)<.005)&np.isin(np.rint(100*c).astype(int),[294,654,1034,1384]))


def build(s):
    s.cut_contact(terminal)
    # Reserve the two intervening terrain rows for the road shoulder.
    for x,z,cm in ((-1090,-376,-194),(-1090,-374,-214),(-1090,-366,-306),
                   (-1088,-376,-186),(-1088,-374,-207),
                   (-1088,-372,-221),(-1088,-370,-242)):
        s.grade(x,z,cm/100)
    Gallery(s).build()



def update_cover(native, out, scene):
    """Append the new exterior panels to their existing HS17 camera page."""
    data = (ENGINE / COVER).read_bytes()
    old = digest(data)
    if (old != "66c36e8796e2c003309238a212bd0e4ac5ece7c7574d8814bc8db568e9eb35a4" or
            native.atlas["cover"] != ref("campus/cover.bin.gz",data)):
        raise ValueError("Unexpected dormitory shelter survey")
    h,b = unpack(gzip.decompress(data))
    # Use HS17 shelter.panels' opaque panel criteria in world metres.
    p = np.array(scene.triangles)
    normal = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    area = .5*np.linalg.norm(normal,axis=1)
    width,height,depth = np.ptp(p,axis=1).T
    top = abs(normal[:,1])>area*1.35
    large = (np.hypot(width,depth)>.54)&(height>1.05)&(area>.64)
    p = p[(top&(area>1.42))|(~top&large)]
    # The sweep consists of small fan triangles below the individual draw
    # threshold. Group them at the structural walk level for weather cover.
    caps = np.array(scene.contacts["floor"])
    uv = local(caps)
    sweep = uv[:,:,0].min(1)<END-.0001
    returns = ((uv[:,:,0].min(1)>30.69)&(uv[:,:,0].max(1)<35.09)&
               (abs(uv[:,:,1]).max(1)<7.49))
    caps = caps[(sweep|returns)&(uv[:,:,2].min(1)>3.98)]
    p = np.concatenate((p,caps))
    cells = np.floor(p.mean(1)[:,[0,2]]/128).astype(int)*128
    parts = []
    offset = added = 0
    for row in h["pages"]:
        name,x,z,n = row
        buf = b[offset:offset+n*18]
        offset += n*18
        if name == "hs17":
            points = p[(cells==[x,z]).all(1)]
            if len(points):
                q = np.rint((points-[x,0,z])*100).astype("i4")
                q = q[np.arange(len(q))[:,None],np.lexsort((q[:,:,1],q[:,:,2],q[:,:,0]),axis=1)]
                q = np.unique(q.reshape(-1,9),axis=0).reshape(-1,3,3)
                if abs(q).max() >= 32767:
                    raise ValueError("HS17 shelter panels out of page")
                original = np.frombuffer(buf,"u1").reshape(18,n).T.copy().view("<i2").reshape(n,3,3)
                mounted = original*.01+[x,0,z]
                adjusted,_ = relevel.mapping(mounted)
                old_panels = np.rint((adjusted-[x,0,z])*100).astype("i4")
                full = np.concatenate((old_panels,q))
                row[3] = len(full)
                added += len(q)
                buf = full.astype("<i2").view("u1").reshape(-1,18).T.tobytes()
        parts.append(buf)
    if offset != len(b) or not added:
        raise ValueError("Invalid HS17 shelter page")
    blob = pinned(zipped(h,b"".join(parts)))
    out[COVER] = blob
    native.atlas["cover"] = ref("campus/cover.bin.gz",blob)
    native.report["cover"] = {"source":old,"sha256":digest(blob),"added":added}
