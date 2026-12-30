# SPDX-License-Identifier: GPL-3.0-only
"""Compile LS-013 from the same geometry generator as the Blender authoring file.

Run from engine/. Use an --authoring capture of this block, never the studio
ground or the retired plinth. Coordinates in source functions are east/north/up.
"""
import argparse
import gzip
import importlib.util
import json
import math
from hashlib import sha256
from pathlib import Path
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
ENGINE = HERE.parents[3]
SRC = ENGINE.parent / "models"
sys.path[:0] = [str(ENGINE / "scripts"), str(ENGINE / "scripts/campus")]
from inspection.exteriors.mesh import Exterior, linear, triangles
from inspection.gates.geometry import GLB
from inspection.gzip_stamp import pinned

KEY = "house15"
META = json.loads((SRC / KEY / "assembly.json").read_bytes())
POSE = np.array(META["candidate"]["world"])
AXES = (POSE[[0, 2, 1], :3] * np.array([1., 1., -1.])[:, None]).T
X, _, Z = POSE[[0, 2, 1], 3] * [1, 1, -1]
CREDIT = "FeiYi-od / PR 88 / LS-013 / GPL-3.0-only | Map © OpenStreetMap contributors"
# The actual leading edges of the two stair flights, including the east nosing.
# (abscissa, transverse center, width, height relative to east threshold).
FIRST = [(-19.701, -.96, 3.77, -1.90), (20.0405, -1.17, 5.52, -.28)]


def source(path):
    spec = importlib.util.spec_from_file_location(path.stem, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def xz(u, v):
    return X + u * AXES[0, 0] + v * AXES[1, 0], Z + u * AXES[0, 2] + v * AXES[1, 2]


class Survey:
    def __init__(self, path):
        self.grid = np.fromfile(path / "grid.f32", dtype="<f4").reshape(112, 248, 5)
        raw = np.fromfile(path / "visible.bin",
                          dtype=[("face", "<u4"), ("ink", "u1", 4), ("p", "<f4", (3, 3))])
        # Primary campus terrain and pedestrian edge colours. Exclude the
        # raised horizontal plinth, former entry and new building meshes.
        ink = raw["ink"][:, :3]
        sel = np.any([np.all(ink == rgb, axis=1) for rgb in
                      ([174, 170, 153], [181, 173, 153], [153, 183, 97])], axis=0)
        self.p = raw["p"][sel].astype(float)
        self.p = self.p[(self.p[:, :, 1].min(1) < -.9) &
                        (self.p[:, :, 1].max(1) > -5.5)]
        a, b, c = self.p.transpose(1, 0, 2)
        self.u, self.v = b-a, c-a
        self.det = self.u[:, 0]*self.v[:, 2] - self.u[:, 2]*self.v[:, 0]
        assert len(self.p) and META["way"] == 383469181

    def bed(self, u, v):
        x, z = xz(u, v)
        # Capture cell centres at 25 cm. Interpolate within the same diagonal
        # as SurfaceData.height, preserving both sides of the grade.
        i, j = (x+762)*4-.5, (z-76)*4-.5
        a, b = int(i), int(j)
        i, j = i-a, j-b
        (h, k), (l, m) = self.grid[b:b+2, a:a+2, 0].astype(float)
        return float(h+(k-h)*i+(l-h)*j+max(0., i+j-1)*(h-k-l+m))

    def visible(self, u, v, fallback):
        x, z = xz(u, v)
        p = self.p[:, 0]
        dx, dz = x-p[:, 0], z-p[:, 2]
        with np.errstate(divide="ignore", invalid="ignore"):
            a = (dx*self.v[:, 2]-dz*self.v[:, 0])/self.det
            b = (dz*self.u[:, 0]-dx*self.u[:, 2])/self.det
            y = p[:, 1] + self.u[:, 1]*a + self.v[:, 1]*b
        valid = y[(a >= -1e-7) & (b >= -1e-7) & (a+b <= 1.0000001) &
                  (np.abs(y-fallback) < .75)]
        return float(max(valid)) if len(valid) else fallback

    def profile(self):
        levels = []
        for u, center, width, offset in FIRST:
            band = []
            for v in np.linspace(center-width/2, center+width/2, 101):
                ground = self.bed(u, v)
                band.append([ground, self.visible(u, v, ground)])
            levels.append(np.asarray(band)-offset)
        # Closest rigid centimetre datum to the author's threshold that
        # keeps the steepest outside riser below 18 cm on BOTH surfaces.
        datum = math.floor((min(a.min() for a in levels)+.180)*100)/100
        for name, a in zip(("west", "east"), levels):
            rise = datum-a
            print(name, "outer riser range (m)", np.round([rise.min(), rise.max()], 4))
            assert .004 < rise.min() and rise.max() <= .181
        assert abs(datum - (POSE[2, 3]-6.13)) < .16
        return datum


def apron(model, survey):
    # fit.py::make_apron uses a 492 mm skirt with openings at both doors.
    # Crossfall = 18 mm. Clip the bottom *per station* into the lower of
    # the two surveys. Never let a long, sloping skirt pull the facade.
    rows = [((x1, y), (x2, y)) for x1, x2, y in [
        (-14.81, 14.26, -6.6125), (14.26, -14.81, 6.6125),
        (-18.08, -14.81, -5.96), (-14.81, -18.08, 5.96),
        (14.26, 18.08, -4.73), (18.08, 14.26, 4.98)]]
    rows += [((x, y1), (x, y2)) for x, y1, y2 in [
        (-18.08, 5.96, 1.05), (-18.08, -3.03, -5.96),
        (18.08, -4.73, -3.96), (18.08, 1.62, 4.98)]]
    tops, edges, support = [], [], []
    for start, end in rows:
        dx, dy = np.subtract(end, start)
        d = math.hypot(dx, dy)
        n = math.ceil(d/.24)
        sections = []
        for i in range(n+1):
            a, b = start[0]+dx*i/n, start[1]+dy*i/n
            pairs = []
            for j in range(7):
                t = j/6
                w = -.012+.492*t
                x, y = a+dy*w/d, b-dx*w/d
                bed = survey.bed(x, y)
                seen = survey.visible(x, y, bed)
                pairs.append((x, y, max(bed, seen)-model.origin[1]+.045-.018*t,
                              min(bed, seen)-model.origin[1]-.14))
            sections.append(pairs)
        # A corner crease can change grade more quickly than the bed.
        # Retain the seven source samples for appearance, but keep a
        # separate continuous two-edge walk strip for the contact archive.
        def edge(row, j, high):
            x, y, hi, lo = sections[row][j]
            return (x, y, hi if high else lo)
        for i in range(n):
            for j in range(6):
                a, b = edge(i, j, True), edge(i, j+1, True)
                c, d1 = edge(i+1, j+1, True), edge(i+1, j, True)
                tops += [(a, b, c), (a, c, d1)]
            a, b = edge(i, 0, True), edge(i, 6, True)
            c, d1 = edge(i+1, 6, True), edge(i+1, 0, True)
            support += [(a, b, c), (a, c, d1)]
            for j in (0, 6):
                a, b = edge(i, j, False), edge(i+1, j, False)
                c, d1 = edge(i+1, j, True), edge(i, j, True)
                edges += [(a, b, c), (a, c, d1)]
        for i in (0, n):
            for j in range(6):
                a, b = edge(i, j, False), edge(i, j+1, False)
                c, d1 = edge(i, j+1, True), edge(i, j, True)
                edges += [(a, b, c), (a, c, d1)]
    for code, t, style, rgb in (("top", tops, "step", [.35, .34, .31]),
                                ("lip", edges, "slab", [.22, .21, .18])):
        model.add("apron."+code, "LS-013.apron."+code, t, style, rgb,
                  "models/house15/fit.py#make_apron", "path.stone", "floor")
    model.contact("apron", support)


def style(name, mat):
    if "Fifteen" in name or "No15" in name or "DoorCode" in name:
        return "mark"
    if mat.startswith("brick14"):
        return "brick"
    if mat.startswith("glass14"):
        return "glass"
    if mat in ("chrome14", "alu14", "bar14"):
        return "steel"
    if name.startswith("Roof.") or "Canopy" in name or "PorchRoof" in name:
        return "slab"
    if "Landing" in name or "Step" in name or mat in ("stair", "rose14"):
        return "step"
    return "wall"


def contacts(model):
    def plane(x0, x1, y0, y1, h):
        assert x0 < x1 and y0 < y1
        a, b, c, d = (x0, y0, h), (x1, y0, h), (x1, y1, h), (x0, y1, h)
        model.contact("tops", [(a, b, c), (a, c, d)])

    def barrier(a, b, low, high):
        x, y = a
        u, v = b
        model.contact("walls", [((x, y, low), (u, v, low), (u, v, high)),
                                ((x, y, low), (u, v, high), (x, y, high))])

    def circuit(pts, low, high):
        for a, b in zip(pts, pts[1:]+pts[:1]):
            barrier(a, b, low, high)

    def box(x0, x1, y0, y1, low, high):
        circuit([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], low, high)

    # Recessed stairs at each end are narrower than the classroom wing.
    # Both doors are closed, matching the authored barred and glazed panels.
    outline = [(-18.08, -5.96), (-14.81, -5.96), (-14.81, -6.6125),
               (14.26, -6.6125), (14.26, -4.73), (18.08, -4.73),
               (18.08, 4.98), (14.26, 4.98), (14.26, 6.6125),
               (-14.81, 6.6125), (-14.81, 5.96), (-18.08, 5.96)]
    circuit(outline, -2.94, 14.32)

    # Exposed treads only. Cut the upper landing out of each lower podium.
    plane(-19.311, -18.08, -2.75, .83, -1.74)
    plane(-19.685, -19.311, -2.845, .925, -1.90)
    plane(-19.311, -19.295, -2.845, -2.75, -1.90)
    plane(-19.311, -19.295, .83, .925, -1.90)
    for sign in (-1, 1):
        v = -.96+sign*1.878
        box(-19.25, -18.08, v-.127, v+.127, -2.94, .836)
    plane(-19.435, -18.08, -3.10, 1.18, .9685)
    for i in range(3):
        xmax = 19.325+i*.345
        half = (5.15+.185*i)/2
        y0, y1 = -1.17-half, -1.17+half
        plane(18.08 if not i else xmax-.345, xmax, y0, y1, -.14*i)
        if i:
            plane(18.08, xmax-.345, y0, y0+.0925, -.14*i)
            plane(18.08, xmax-.345, y1-.0925, y1, -.14*i)
    # Keep the raised platform's flanks solid from ground up. Front risers
    # use the actual top sheets so the capsule can ascend and descend.
    for v in (-3.93, 1.59):
        barrier((18.08, v), (20.015, v), -1.09, -.28)
    for sign in (-1, 1):
        v = -1.17+sign*2.383
        ring = [(19.185+.149*math.cos(i*math.pi/4), v+.149*math.sin(i*math.pi/4))
                for i in range(8)]
        circuit(ring, 0, 2.914)
        if sign == 1:
            box(18.08, 19.125, v-.086, v+.086, 0, 2.8)
    plane(18.08, 19.414, -3.819, 1.479, 3.179)

    # Slab, coping and top of each wing, with the same 36 and 52 cm
    # differences as house15.roof(). Keep a single support at each overlap.
    plane(-14.755, 14.205, -6.6675, 6.6675, 14.4735)
    for a, b, lo, hi, rise in [(-18.135, -14.755, -6.015, 6.015, .36),
                               (14.205, 18.135, -4.785, 5.035, .52)]:
        top = 14.4735+rise
        plane(a, b, lo, hi, top)
        box(a, b, lo, hi, 14.31, top)
    for x0, x1, y0, y1, ext, h in [
        (-14.81, 14.26, -6.6125, 6.6125, .341, 14.32),
        (-18.08, -14.81, -5.96, 5.96, .267, 14.68),
        (14.26, 18.08, -4.73, 4.98, .287, 14.84)]:
        for end, side in ((y0, -1), (y1, 1)):
            a, b = sorted([end+side*.055, end+side*.135])
            plane(x0-.135, x1+.135, a, b, h+.2705)
            a, b = sorted([end+side*.135, end+side*ext])
            plane(x0-ext, x1+ext, a, b, h+.1315)
        if h > 14.32:
            for end, side in ((x0, -1), (x1, 1)):
                a, b = sorted([end+side*.055, end+side*.135])
                plane(a, b, y0-.055, y1+.055, h+.27)
                a, b = sorted([end+side*.135, end+side*ext])
                plane(a, b, y0-.055, y1+.055, h+.1315)


def fitted_model():
    # In the active street section the north drip edge of bays 2 and 3
    # intersected the apron by up to 2 cm. Raise the five low openings in
    # this bank by 6 cm at the foot only. Run the author's parametric wall
    # and sash builders with the same revised aperture so no old hole,
    # tall reveal or broken bar remains. The stair window has its own datum.
    src = source(SRC / KEY / "house15.py")

    class NorthFit(src.Face):
        def fit(self, rect):
            u, z, w, height = rect
            if self.label == "North." and z < 0:
                return u, z+.06, w, height-.06
            return rect

        def wall(self, a, b, z0, z1, holes, mat="brick14"):
            super().wall(a, b, z0, z1, [self.fit(r) for r in holes], mat)

        def glass(self, hole, *args, **kwargs):
            super().glass(self.fit(hole), *args, **kwargs)

    src.Face = NorthFit
    g = source(SRC / "house14/geometry.py").Geometry()
    src.build(g)
    assert g.inspect() == META["candidate"]["mesh_before_modifiers"]
    return g


def build(path, out):
    survey = Survey(path)
    origin = np.array([X, survey.profile(), Z])
    model = Exterior(KEY, "ls013", origin, AXES, CREDIT)
    g = fitted_model()
    for (name, material), (points, faces) in g.buffers.items():
        label = name+"."+material
        shade = linear(g.colors[material][0])
        model.add(label, "LS-013."+label, triangles(points, faces), style(name, material),
                  shade, "models/house15/house15.py#"+label, material)
    apron(model, survey)
    contacts(model)
    model.save(out)
    dest = out/"public/models/house15.glb.gz"
    data = gzip.decompress(dest.read_bytes())
    # Normalize the gzip header across interpreter versions.
    dest.write_bytes(pinned(gzip.compress(data, compresslevel=9, mtime=0), 19))
    mesh = GLB(data)
    assert len(mesh.gl["nodes"]) == len({n["name"] for n in mesh.gl["nodes"]})
    assert all("children" not in n and "matrix" not in n for n in mesh.gl["nodes"])
    assert all(len(m["primitives"]) == 1 for m in mesh.gl["meshes"])
    assert len(model.parts) == 201

    def pack(keys):
        p = np.concatenate([np.concatenate(model.contacts[k]) for k in keys])
        if keys[0] != "walls":
            assert np.all(np.cross(p[:, 1]-p[:, 0], p[:, 2]-p[:, 0])[:, 1] > 0)
        return p.round(5).reshape(-1, 9).tolist()

    def stop(u, v):
        return np.round(model.world([u, v, survey.bed(u, v)-origin[1]]), 5).tolist()

    road = [stop(u, -.96) for u in (-23.5, -24.7, -26.05)]
    limits = np.array([[p["min"], p["max"]] for p in model.parts])
    bounds = np.r_[limits[:, 0].min(0)[[0, 2]], limits[:, 1].max(0)[[0, 2]]]
    site = dict(key=KEY, title="十五号楼", p=origin.round(7).tolist(),
                bounds=bounds.round(4).tolist(), entry=road[-1],
                target=model.world([-18.08, 0, 1.22]).round(5).tolist(),
                road=road, support=pack(["tops", "apron"]), walls=pack(["walls"]),
                trees=[], physical=[], render=[])
    target = out/"scripts/inspection/five/house15/site.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(site, ensure_ascii=False, separators=(",", ":"),
                                 allow_nan=False)+"\n", encoding="utf8")
    print({k: v for k, v in site.items() if k not in ("support", "walls")})
    print("contacts", len(site["support"]), len(site["walls"]), sha256(dest.read_bytes()).hexdigest())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("survey", type=Path)
    parser.add_argument("out", type=Path)
    opts = parser.parse_args()
    build(opts.survey, opts.out)
