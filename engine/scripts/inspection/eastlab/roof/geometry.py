# SPDX-License-Identifier: MIT
"""Optional fictional R79 roof access. Derive the last flight from the original fifth floor."""
import hashlib
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import assemble as lab
import model

SITE = "taishan-eastlab"
PACKET = SITE + "-roof"
RAW_SHA = "2d31f2eeb9ffc3e8e2b8292e1ef5af00de527f8c7334b5f6f9915773f2c8b1af"
CORE = "东实 · 剪力墙与回转平台.002"
STAIRS = "东实 · 防滑梯级和立板.002"
RAIL = "东实 · 楼梯扶手与压边.002"
ROOF = "东实 · 屋面维护及保温"
SLAB = "东实 · 楼板与走廊梁柱 7"
FIVE = lab.ENTRY + 4 * lab.H
SIX = FIVE + lab.H
TOP = SIX + lab.H + .036
RISE = (TOP - SIX) / 24
RUN = .288
START = 6.002
TURN = START + 12 * RUN
# Same shaft, with a 1.2 m landing between the stair nosing and roof-door frame.
HOLE = (-3.575, .469, 6., 10.865)
BASIS = np.array([[lab.C, 0., -lab.S], [-lab.S, 0., -lab.C], [0., 1., 0.]])
ORIGIN = np.array([lab.X + lab.C * lab.A, lab.Y, lab.Z - lab.S * lab.A])
TRIS = np.array([[0, 2, 3], [0, 3, 1], [4, 5, 7], [4, 7, 6],
                 [0, 1, 5], [0, 5, 4], [2, 6, 7], [2, 7, 3],
                 [0, 4, 6], [0, 6, 2], [1, 3, 7], [1, 7, 5]])


def local(points):
    return (points.astype("d") - ORIGIN) @ BASIS.T


def world(x, y, z):
    return lab.xyz(lab.A + x, y, z)


def address(name):
    return PACKET + "." + hashlib.sha256(name.encode()).hexdigest()[:20]


def bounds(p):
    v = p.reshape(-1, 3)
    return [v.min(0).tolist(), v.max(0).tolist()]


def box(x0, x1, y0, y1, z0, z1):
    if not (x0 < x1 and y0 < y1 and z0 < z1):
        raise ValueError((x0, x1, y0, y1, z0, z1))
    pts = np.array([(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)])
    return pts[TRIS]


def cut_box(p):
    """Cut the shaft through a rectangular slab or one of its finishing tiles.

    Retain exterior faces, leave the opening empty, avoid buried coplanar faces
    between adjacent strips by omitting their two contacting faces.
    """
    (x0, y0, z0), (x1, y1, z1) = bounds(local(p))
    a, b, c, d = HOLE
    a, b, c, d = max(x0, a), min(x1, b), max(y0, c), min(y1, d)
    if a >= b or c >= d:
        raise ValueError("No opening through selected tile")
    strips = []
    def strip(l, r, f, t, faces):
        if r - l > 1.e-5 and t - f > 1.e-5:
            strips.append(box(l, r, f, t, z0, z1)[np.repeat(faces, 2)])
    for l, r in [(x0, a), (b, x1)]:
        # Keep the side facing the cut only between the cut's endpoints.
        for f, t in [(y0, c), (c, d), (d, y1)]:
            strip(l, r, f, t, [True, True, f == y0, t == y1, l == x0 or f == c, r == x1 or f == c])
    strip(a, b, y0, c, [True, True, True, True, a == x0, b == x1])
    strip(a, b, d, y1, [True, True, True, True, a == x0, b == x1])
    return np.concatenate(strips)


class Mesh:
    def __init__(self, name):
        self.name, self.chunks, self.refs = name, [], []

    def add(self, pos, mat, normal=None):
        if normal is None:
            n = np.cross(pos[:, 1] - pos[:, 0], pos[:, 2] - pos[:, 0])
            n /= np.linalg.norm(n, axis=1)[:, None]
            normal = np.broadcast_to(n[:, None, :], pos.shape)
        self.chunks.append(((pos @ BASIS + ORIGIN).astype("<f4"), (normal @ BASIS).astype("<f4"),
                            np.broadcast_to(np.asarray(mat, dtype="<u4"), (len(pos),))))

    def box(self, material, *args):
        self.add(box(*args), material)

    def copy(self, source, first, end, matrix, offset):
        obj, p, n, m, _ = source
        q = local(p[first:end]) @ matrix + offset
        normal = n[first:end] @ BASIS.T @ np.linalg.inv(matrix).T
        normal /= np.maximum(np.linalg.norm(normal, axis=2, keepdims=True), 1.e-10)
        self.add(q, m[first:end], normal)
        self.refs.append(dict(id=obj["id"], first=first, count=end-first,
                              linear=np.array(matrix).tolist(), offset=list(offset)))

    def data(self):
        return tuple(np.concatenate(layer) for layer in zip(*self.chunks))


def house():
    shell = Mesh("梯房 · 顶盖下围护与窗台")
    trim = Mesh("梯房 · 门套与横窗")
    lights = Mesh("梯房 · 顶灯与引导")
    b, t = TOP, 25.811
    # Retain the original roof cap, wall silhouette, wall paint and door axis.
    shell.box(98, -4.219, -3.5785, 4.605, 11.675, b, t)
    shell.box(98, .4695, 1.183, 4.605, 11.675, b, t)
    shell.box(98, -3.5785, .4695, 10.871, 11.675, b, t)
    for x0, x1, z0, z1 in [
        (-3.5785, -3.38, b, t), (-1.83, -1.385, b, t), (-.145, .4695, b, t),
        (-1.385, -.145, b+2.119, t), (-3.38, -1.83, b, b+.89), (-3.38, -1.83, b+1.96, t)
    ]:
        shell.box(98, x0, x1, 4.605, 4.805, z0, z1)
    for x in (-1.385, -.23):
        trim.box(7, x, x+.085, 4.528, 4.828, b, b+2.119)
    trim.box(7, -1.3, -.23, 4.528, 4.828, b+2.038, b+2.119)
    trim.box(11, -1.3, -.23, 4.49, 4.858, b, b+.014)
    for x in (-3.38, -2.626, -1.872):
        trim.box(4, x, x+.042, 4.631, 4.746, b+.89, b+1.96)
    for l, r in [(-3.338, -2.626), (-2.584, -1.872)]:
        for z0, z1 in [(.89, .931), (1.601, 1.633), (1.919, 1.96)]:
            trim.box(4, l, r, 4.638, 4.74, b+z0, b+z1)
        for z0, z1 in [(.931, 1.601), (1.633, 1.919)]:
            trim.box(82, l, r, 4.685, 4.695, b+z0, b+z1)
    shell.box(6, -3.455, -1.752, 4.498, 4.856, b+.848, b+.89)
    for x0, x1 in [(-4.24, -1.385), (-.145, 1.204)]:
        trim.box(79, x0, x1, 4.563, 4.604, b+.006, b+.194)
    # Shallow overdoor rain trim and two ceiling battens in the original palette.
    trim.box(79, -1.574, .033, 4.206, 4.605, b+2.184, b+2.256)
    for x, y in [(-.78, 5.215), (-1.56, 10.1)]:
        trim.box(4, x-.61, x+.61, y-.122, y+.122, t-.072, t)
        lights.box(5, x-.58, x+.58, y-.109, y+.109, t-.094, t-.072)
    return [shell, trim, lights]


def extension(source, clear_landings):
    stairs = Mesh("六楼至屋顶 · 防滑双跑与平台")
    bars = Mesh("六楼至屋顶 · 两侧扶手与平台防护")
    leaf = Mesh("屋面 · 常开门扇与原装百叶")
    # The source fifth-floor flight has 24 risers. Preserve its actual
    # stringers, strips, balusters and lights. Shorten the runs for the landing.
    sy, sz = RUN/.304, (TOP-SIX)/lab.H
    op = np.diag([1., sy, sz])
    offset = [0., START-5.4*sy, SIX-FIVE*sz]
    stairs.copy(source[STAIRS], 5760, 7200, op, offset)
    stairs.copy(source[CORE], 600, 624, op, offset)
    bars.copy(source[RAIL], 10816, 13520, op, offset)
    # The upper landing originally faces a blank end rail. Reuse this rail
    # along the new opening. End before the original sideways return posts.
    bars.copy(source[RAIL], 13520, 13868 if clear_landings else 13840, np.eye(3), [0., .409, TOP-SIX])
    mid = (SIX + TOP) / 2
    stairs.box(12, -3.578, .469, TURN, 10.87, mid-.213, mid-.024)
    stairs.box(76, -3.578, .469, TURN, 10.87, mid-.024, mid)
    stairs.box(2, -2.188, -.79, 9.777, 10.091, mid-.33, mid-.217)
    stairs.box(78, -2.157, -.833, 9.799, 10.069, mid-.338, mid-.323)
    # Hinge the original door outwards around its west jamb. The path
    # remains physically open. No proximity switch or automatic teleport.
    leaf.copy(source[ROOF], 15332, 15536, [[0., -1., 0.], [1., 0., 0.], [0., 0., 1.]],
              [-1.30-4.551, 4.53-1.30, .002])
    for dz in (.217, .936, 1.757):
        leaf.box(11, -1.36, -1.293, 4.472, 4.54, TOP+dz, TOP+dz+.129)
    for y in (3.623, 4.325):
        leaf.box(11, -1.31, -1.212, y, y+.049, TOP+.973, TOP+1.006)
    leaf.box(11, -1.222, -1.185, 3.624, 4.374, TOP+.97, TOP+1.013)
    return [stairs, bars, leaf, *house()]


def markings(packet):
    """Compose a fictional 6 / RF landing marker from the authored mono glyphs."""
    catalog = json.loads(packet.with_suffix(".json").read_bytes())
    spans = {}
    used = []
    result = Mesh("屋面 · 六层转角与出口层牌")
    for obj, pos, *_ in model.raw(packet):
        for label in obj["labels"]:
            text = "".join(label["text"].split())
            if label["name"] not in ("东实 · 转角层牌.004", "实梯景 · 1F 显示.001"):
                continue
            start = label["start"] - obj["start"]
            faces = local(pos[start:start+label["triangles"]])
            x = faces[:, :, 0]
            groups = []
            for lo, hi in sorted(zip(x.min(1), x.max(1))):
                if not groups or lo > groups[-1][1]+1e-6:
                    groups.append([lo, hi])
                else:
                    groups[-1][1] = max(hi, groups[-1][1])
            if len(groups) != len(text):
                raise ValueError("Review landing signage")
            for ch, (lo, hi) in zip(text, groups):
                if ch in "6/RF":
                    glyph = faces[(x.mean(1) >= lo) & (x.mean(1) <= hi)]
                    vmin, vmax = np.array(bounds(glyph))
                    glyph -= (vmin+vmax)/2
                    glyph[:, :, 1] = 0
                    spans[ch] = glyph/(vmax[2]-vmin[2])
            used.append(dict(id=label["id"], packet=packet.name, first=label["start"],
                             count=label["triangles"], text=text))
    result.refs = used
    def plate(x, y, z, width, height, text, reverse=False):
        sign = -1 if reverse else 1
        for dy, inset, mat in [(0, 0, 11), (-.010, .007, 20)]:
            mid = y+sign*dy
            w, h = width/2-inset, height/2-inset
            result.box(mat, x-w, x+w, mid-.005, mid+.005, z-h, z+h)
        for ch, shift in zip(text, [-.285, -.094, .082, .239] if len(text) == 4 else [-.064, .064]):
            glyph = spans[ch]*.164
            glyph[:, :, 0] *= sign
            result.add(glyph + [x+shift*sign, y-sign*.018, z], 6)
    plate(-1.494, 10.832, (SIX+TOP)/2+1.489, .804, .426, "6/RF")
    plate(.225, 4.591, TOP+1.615, .39, .293, "RF")
    plate(-1.624, 4.82, TOP+1.615, .35, .293, "RF", True)
    return result, catalog["binarySha256"]


class Upgrade:
    def __init__(self, clear_landings=False):
        self.clear_landings = clear_landings
        self.changes, self.groups = [], []

    def __call__(self, packet):
        if packet.name != SITE:
            yield from model.raw(packet)
            return
        info = json.loads(packet.with_suffix(".json").read_bytes())
        if info["binarySha256"] != RAW_SHA:
            raise ValueError("Review the R79 East Lab source spans before using another revision")
        source = {}
        cuts = {SLAB: [0, 12], ROOF: [1020, 1032, 1056, 1068]}
        drops = {CORE: [(708, 720)], RAIL: [(13520, 14360)], ROOF: [(15296, 15308), (15320, 15536)]}
        for row in model.raw(packet):
            obj, p, n, m, table = row
            name = obj["name"]
            if name in (CORE, ROOF, STAIRS, RAIL, SLAB):
                source[name] = row
            if self.clear_landings and name not in (RAIL, CORE):
                if name.startswith(CORE.split(".")[0]):
                    if len(p) != 600:
                        raise ValueError(("New stair cap", name))
                    # Keep the original object address and shorten only its
                    # last cuboid. Both wings follow the same rigid datum.
                    cap = local(p[-12:])
                    north = bool(cap[:, :, 1].mean() > lab.DEPTH/2)
                    depth = lab.DEPTH-cap[:, :, 1] if north else cap[:, :, 1]
                    if abs(depth.min()-5.3835) > .001 or abs(depth.max()-10.8345) > .001:
                        raise ValueError(("Stair cap extrema", name))
                    lip = np.where(depth < 6, 5.4, 5.68)
                    cap[:, :, 1] = lab.DEPTH-lip if north else lip
                    p = np.concatenate([p[:-12], (cap @ BASIS+ORIGIN).astype("<f4")])
                    self.changes.append(dict(id=obj["id"], name=name, first=588, count=12, lip=[5.4,5.68]))
                    yield obj, p, n, m, table
                    continue
                if name.startswith(RAIL.split(".")[0]):
                    if len(p) != 14120:
                        raise ValueError(("New stair guard", name))
                    # Three posts + three transverse bars = 348 source faces.
                    # Remove only the five-post rail hanging over the new void.
                    drops[name] = [(13628, 14120)]
            if name not in cuts and name not in drops:
                yield row
                continue
            keep = np.ones(len(p), dtype=bool)
            patch = Mesh(name)
            if name == CORE:
                # The sixth-floor dead-end slab above the last turn leaves
                # only 1.707 m clear at the 5F landing. Keep its front strip.
                patch.box(76, -3.5885, -1.5955, 5.4, START, SIX-.208, SIX)
            for start in cuts.get(name, []):
                mask = slice(start, start+12)
                if len(np.unique(m[mask])) != 1:
                    raise ValueError("Source slab face sequence has changed")
                patch.add(cut_box(p[mask]), m[start])
                keep[mask] = False
            for first, end in drops.get(name, []):
                keep[first:end] = False
            mesh = p[keep], n[keep], m[keep]
            if patch.chunks:
                mesh = tuple(np.concatenate(pair) for pair in zip(mesh, patch.data()))
            self.changes.append(dict(id=obj["id"], name=name, cutBoxes=cuts.get(name, []),
                                     remove=drops.get(name, []), original=len(p), revised=len(mesh[0])))
            yield dict(obj, triangles=len(mesh[0])), *mesh, table
        table = source[SLAB][-1]
        sign, self.signs = markings(packet.parent / (SITE + "-signs"))
        for group in [*extension(source, self.clear_landings), sign]:
            p, n, m = group.data()
            obj = dict(id=address(group.name), name=group.name, role="roof", type="MESH",
                       collection="游戏补建 · 东实南翼通顶楼梯", bounds=bounds(p),
                       mesh=group.name, materials=np.unique(m).astype(int).tolist(), triangles=len(p))
            self.groups.append(dict(**obj, derivedFrom=group.refs))
            yield obj, p, n, m, table
