# SPDX-License-Identifier: GPL-3.0-only
"""Pure-Python parametric architectural mesh generator for LS-027 Art College Main Building — Shell v2.

Round 2 upgrades:
  - True metric UVs (1 UV unit = 1 metre) on every box, prism, cylinder, and curved arc_shell so horizontal
    brick courses wrap seamlessly around the 206-deg SE Rotunda and NE Tower drum with zero vertical striping.
  - Corrected circular-fan AC outdoor condensers at exact photo-verified positions (R01/R10).
  - Corrected 2F-4F 4-panel wide rotunda windows + top-only thin cream lintels, frosted dark-framed stairwell
    windows, NE Tower 3x3 + tilted vent windows, and NE Tower rooftop open pergola trellis (R04).
  - Verified 6-step (+0.84m) East entrance portico, monumental horizontally-grooved R=0.50m white columns,
    open 1F pass-through foyer, open 2F/3F East-West breezeway bridges with 3-bar horizontal rails (R07/R11),
    and verified West Courtyard slate paving + 2.25m west stone retaining wall (R10/R12).
  - Clean hollow interior docking cavities for the detachable interior module (interior_geometry.py).

All coordinates are building-local metres (+X East, +Y North, +Z Up).
Every quad/triangle is wound CCW looking from outside (outward unit normal).
"""
from __future__ import annotations
import math
from typing import Dict, List, Sequence, Tuple

try:
    from . import params as P
except ImportError:
    import params as P

Vec3 = Tuple[float, float, float]
UV2 = Tuple[float, float]
Face = Tuple[int, ...]
FaceUV = Tuple[UV2, ...]


class PartMesh:
    """Named mesh bucket belonging to a Blender collection and material, with metric per-loop UVs."""

    def __init__(self, collection: str, name: str, material: str):
        self.collection = collection
        self.name = name
        self.material = material
        self.verts: List[Vec3] = []
        self.faces: List[Face] = []
        self.face_uvs: List[FaceUV] = []

    def add(
        self,
        verts: Sequence[Vec3],
        faces: Sequence[Face],
        face_uvs: Sequence[FaceUV] | None = None,
    ) -> None:
        off = len(self.verts)
        v_list = [(float(x), float(y), float(z)) for x, y, z in verts]
        self.verts.extend(v_list)
        if face_uvs is not None:
            for f, fuv in zip(faces, face_uvs):
                self.faces.append(tuple(int(i) + off for i in f))
                self.face_uvs.append(tuple((float(u), float(v)) for u, v in fuv))
        else:
            # Fallback box-projected metric UV from face normal
            for f in faces:
                self.faces.append(tuple(int(i) + off for i in f))
                p0, p1, p2 = v_list[f[0]], v_list[f[1]], v_list[f[2]]
                ux, uy, uz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
                vx, vy, vz = p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]
                nx = abs(uy * vz - uz * vy)
                ny = abs(uz * vx - ux * vz)
                nz = abs(ux * vy - uy * vx)
                if nz >= nx and nz >= ny:
                    fuv = tuple((v_list[i][0], v_list[i][1]) for i in f)
                elif nx >= ny:
                    fuv = tuple((v_list[i][1], v_list[i][2]) for i in f)
                else:
                    fuv = tuple((v_list[i][0], v_list[i][2]) for i in f)
                self.face_uvs.append(fuv)


class SceneAssembler:
    """Deterministic collector of named semantic architectural parts with metric UVs."""

    def __init__(self) -> None:
        self.parts: Dict[Tuple[str, str, str], PartMesh] = {}

    def part(self, collection: str, name: str, material: str) -> PartMesh:
        key = (collection, name, material)
        if key not in self.parts:
            self.parts[key] = PartMesh(collection, name, material)
        return self.parts[key]

    def box(
        self,
        col: str,
        name: str,
        mat: str,
        x0: float,
        x1: float,
        y0: float,
        y1: float,
        z0: float,
        z1: float,
    ) -> None:
        if x1 <= x0 + 1e-6 or y1 <= y0 + 1e-6 or z1 <= z0 + 1e-6:
            return
        v = [
            (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
            (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1),
        ]
        f = [
            (3, 2, 1, 0),  # -Z bottom
            (4, 5, 6, 7),  # +Z top
            (0, 1, 5, 4),  # -Y south
            (1, 2, 6, 5),  # +X east
            (2, 3, 7, 6),  # +Y north
            (3, 0, 4, 7),  # -X west
        ]
        fuv = [
            ((x0, y1), (x1, y1), (x1, y0), (x0, y0)),
            ((x0, y0), (x1, y0), (x1, y1), (x0, y1)),
            ((x0, z0), (x1, z0), (x1, z1), (x0, z1)),
            ((y0, z0), (y1, z0), (y1, z1), (y0, z1)),
            ((x1, z0), (x0, z0), (x0, z1), (x1, z1)),
            ((y1, z0), (y0, z0), (y0, z1), (y1, z1)),
        ]
        self.part(col, name, mat).add(v, f, fuv)

    def oriented_box(
        self,
        col: str,
        name: str,
        mat: str,
        cx: float,
        cy: float,
        z0: float,
        z1: float,
        sx: float,
        sy: float,
        yaw_rad: float,
    ) -> None:
        if sx <= 1e-6 or sy <= 1e-6 or z1 <= z0 + 1e-6:
            return
        ca, sa = math.cos(yaw_rad), math.sin(yaw_rad)
        hx, hy = sx * 0.5, sy * 0.5
        corners = [(-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy)]
        v = []
        for z in (z0, z1):
            for lx, ly in corners:
                v.append((cx + lx * ca - ly * sa, cy + lx * sa + ly * ca, z))
        f = [
            (3, 2, 1, 0),
            (4, 5, 6, 7),
            (0, 1, 5, 4),
            (1, 2, 6, 5),
            (2, 3, 7, 6),
            (3, 0, 4, 7),
        ]
        fuv = [
            ((0.0, sy), (sx, sy), (sx, 0.0), (0.0, 0.0)),
            ((0.0, 0.0), (sx, 0.0), (sx, sy), (0.0, sy)),
            ((0.0, z0), (sx, z0), (sx, z1), (0.0, z1)),
            ((0.0, z0), (sy, z0), (sy, z1), (0.0, z1)),
            ((sx, z0), (0.0, z0), (0.0, z1), (sx, z1)),
            ((sy, z0), (0.0, z0), (0.0, z1), (sy, z1)),
        ]
        self.part(col, name, mat).add(v, f, fuv)

    def cylinder_z(
        self,
        col: str,
        name: str,
        mat: str,
        cx: float,
        cy: float,
        z0: float,
        z1: float,
        radius: float,
        sides: int = 18,
    ) -> None:
        if radius <= 1e-6 or z1 <= z0 + 1e-6:
            return
        ring = [(cx + radius * math.cos(i * math.tau / sides),
                 cy + radius * math.sin(i * math.tau / sides)) for i in range(sides)]
        v = [(x, y, z0) for x, y in ring] + [(x, y, z1) for x, y in ring]
        b_center = len(v)
        v.append((cx, cy, z0))
        t_center = len(v)
        v.append((cx, cy, z1))
        f: List[Face] = []
        fuv: List[FaceUV] = []
        for i in range(sides):
            j = (i + 1) % sides
            u0 = radius * (i * math.tau / sides)
            u1 = radius * ((i + 1) * math.tau / sides)
            f.append((i, j, j + sides, i + sides))
            fuv.append(((u0, z0), (u1, z0), (u1, z1), (u0, z1)))
            f.append((b_center, j, i))
            fuv.append(((0.0, 0.0), (ring[j][0] - cx, ring[j][1] - cy), (ring[i][0] - cx, ring[i][1] - cy)))
            f.append((t_center, i + sides, j + sides))
            fuv.append(((0.0, 0.0), (ring[i][0] - cx, ring[i][1] - cy), (ring[j][0] - cx, ring[j][1] - cy)))
        self.part(col, name, mat).add(v, f, fuv)

    def disc_oriented(
        self,
        col: str,
        name: str,
        mat: str,
        cx: float,
        cy: float,
        cz: float,
        nx: float,
        ny: float,
        radius: float,
        thickness: float,
        sides: int = 16,
    ) -> None:
        """Horizontal-axis cylinder/disc facing outward along horizontal unit normal (nx, ny)."""
        n_len = math.hypot(nx, ny)
        if n_len < 1e-6 or radius <= 1e-6 or thickness <= 1e-6:
            return
        nx, ny = nx / n_len, ny / n_len
        tx, ty = -ny, nx
        ht = thickness * 0.5
        v: List[Vec3] = []
        for d in (-ht, ht):
            for i in range(sides):
                a = i * math.tau / sides
                u = radius * math.cos(a)
                w = radius * math.sin(a)
                v.append((cx + tx * u + nx * d, cy + ty * u + ny * d, cz + w))
        bc = len(v)
        v.append((cx - nx * ht, cy - ny * ht, cz))
        fc = len(v)
        v.append((cx + nx * ht, cy + ny * ht, cz))
        f: List[Face] = []
        for i in range(sides):
            j = (i + 1) % sides
            f.append((i, j, j + sides, i + sides))
            f.append((bc, j, i))
            f.append((fc, i + sides, j + sides))
        self.part(col, name, mat).add(v, f)

    def beam(
        self,
        col: str,
        name: str,
        mat: str,
        p0: Vec3,
        p1: Vec3,
        width: float,
        height: float,
    ) -> None:
        """True 3D oriented rectangular beam/bar from p0 to p1 (for slanted stair rails & scissor struts)."""
        dx, dy, dz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
        length = math.sqrt(dx * dx + dy * dy + dz * dz)
        if length < 1e-5 or width <= 1e-6 or height <= 1e-6:
            return
        tx, ty, tz = dx / length, dy / length, dz / length
        # Build orthonormal frame (t, s, u) with s horizontal when possible
        if abs(tz) < 0.99:
            sx, sy, sz = -ty, tx, 0.0
        else:
            sx, sy, sz = 1.0, 0.0, 0.0
        sl = math.sqrt(sx * sx + sy * sy + sz * sz)
        sx, sy, sz = sx / sl, sy / sl, sz / sl
        ux = sy * tz - sz * ty
        uy = sz * tx - sx * tz
        uz = sx * ty - sy * tx
        hw, hh = width * 0.5, height * 0.5
        offsets = [(-hw, -hh), (hw, -hh), (hw, hh), (-hw, hh)]
        v: List[Vec3] = []
        for base in (p0, p1):
            for os_, ou_ in offsets:
                v.append((
                    base[0] + sx * os_ + ux * ou_,
                    base[1] + sy * os_ + uy * ou_,
                    base[2] + sz * os_ + uz * ou_,
                ))
        f: List[Face] = [
            (3, 2, 1, 0),
            (4, 5, 6, 7),
            (0, 1, 5, 4),
            (1, 2, 6, 5),
            (2, 3, 7, 6),
            (3, 0, 4, 7),
        ]
        self.part(col, name, mat).add(v, f)

    def prism(
        self,
        col: str,
        name: str,
        mat: str,
        poly_ccw: Sequence[Tuple[float, float]],
        z0: float,
        z1: float,
        cap_top: bool = True,
        cap_bot: bool = True,
    ) -> None:
        """Extrude a simple convex or star-shaped CCW 2D polygon from z0 to z1 with metric perimeter UVs."""
        n = len(poly_ccw)
        if n < 3 or z1 <= z0 + 1e-6:
            return
        area2 = sum(
            poly_ccw[i][0] * poly_ccw[(i + 1) % n][1]
            - poly_ccw[(i + 1) % n][0] * poly_ccw[i][1]
            for i in range(n)
        )
        pts = list(poly_ccw) if area2 >= 0 else list(reversed(poly_ccw))
        cx = sum(p[0] for p in pts) / n
        cy = sum(p[1] for p in pts) / n
        v = [(p[0], p[1], z0) for p in pts] + [(p[0], p[1], z1) for p in pts]
        f: List[Face] = []
        fuv: List[FaceUV] = []
        s_acc = 0.0
        for i in range(n):
            j = (i + 1) % n
            elen = math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1])
            f.append((i, j, j + n, i + n))
            fuv.append(((s_acc, z0), (s_acc + elen, z0), (s_acc + elen, z1), (s_acc, z1)))
            s_acc += elen
        if cap_bot:
            bc = len(v)
            v.append((cx, cy, z0))
            for i in range(n):
                j = (i + 1) % n
                f.append((bc, j, i))
                fuv.append(((cx, cy), (pts[j][0], pts[j][1]), (pts[i][0], pts[i][1])))
        if cap_top:
            tc = len(v)
            v.append((cx, cy, z1))
            for i in range(n):
                j = (i + 1) % n
                f.append((tc, i + n, j + n))
                fuv.append(((cx, cy), (pts[i][0], pts[i][1]), (pts[j][0], pts[j][1])))
        self.part(col, name, mat).add(v, f, fuv)

    def arc_shell(
        self,
        col: str,
        name: str,
        mat: str,
        cx: float,
        cy: float,
        r_in: float,
        r_out: float,
        deg_start: float,
        deg_end: float,
        z0: float,
        z1: float,
        segs: int = 24,
    ) -> None:
        """Build a solid curved annular wall segment with EXACT metric arc-length UVs (zero stretching!)."""
        if r_out <= r_in + 1e-6 or z1 <= z0 + 1e-6 or abs(deg_end - deg_start) < 1e-4:
            return
        a0, a1 = (deg_start, deg_end) if deg_end > deg_start else (deg_end, deg_start)
        angs = [math.radians(a0 + (a1 - a0) * i / segs) for i in range(segs + 1)]
        m = len(angs)
        v: List[Vec3] = []
        for a in angs:
            v.append((cx + r_out * math.cos(a), cy + r_out * math.sin(a), z0))
        for a in angs:
            v.append((cx + r_out * math.cos(a), cy + r_out * math.sin(a), z1))
        for a in angs:
            v.append((cx + r_in * math.cos(a), cy + r_in * math.sin(a), z0))
        for a in angs:
            v.append((cx + r_in * math.cos(a), cy + r_in * math.sin(a), z1))
        ob, ot, ib, it = 0, m, 2 * m, 3 * m
        f: List[Face] = []
        fuv: List[FaceUV] = []
        for i in range(m - 1):
            uo0, uo1 = r_out * angs[i], r_out * angs[i + 1]
            ui0, ui1 = r_in * angs[i], r_in * angs[i + 1]
            # Outer wall (+R): exact arc-length U, exact height V
            f.append((ob + i, ob + i + 1, ot + i + 1, ot + i))
            fuv.append(((uo0, z0), (uo1, z0), (uo1, z1), (uo0, z1)))
            # Inner wall (-R): exact arc-length U, exact height V
            f.append((ib + i + 1, ib + i, it + i, it + i + 1))
            fuv.append(((ui1, z0), (ui0, z0), (ui0, z1), (ui1, z1)))
            # Top (+Z)
            f.append((ot + i, ot + i + 1, it + i + 1, it + i))
            fuv.append(((uo0, r_out), (uo1, r_out), (uo1, r_in), (uo0, r_in)))
            # Bottom (-Z)
            f.append((ib + i, ib + i + 1, ob + i + 1, ob + i))
            fuv.append(((uo0, r_in), (uo1, r_in), (uo1, r_out), (uo0, r_out)))
        # End caps at a0 and a1
        dr = r_out - r_in
        f.append((ib, ob, ot, it))
        fuv.append(((0.0, z0), (dr, z0), (dr, z1), (0.0, z1)))
        f.append((ob + m - 1, ib + m - 1, it + m - 1, ot + m - 1))
        fuv.append(((0.0, z0), (dr, z0), (dr, z1), (0.0, z1)))
        self.part(col, name, mat).add(v, f, fuv)


def _rotunda_sector_poly(radius: float, west_cut_x: float, segs: int = 48) -> List[Tuple[float, float]]:
    """Closed CCW polygon for circular rotunda cut vertically on the west at west_cut_x."""
    cx, cy = P.ROTUNDA["cx"], P.ROTUNDA["cy"]
    a_end = P.ROTUNDA["arc_end_deg"]      # -146.6 deg (SW)
    a_start = P.ROTUNDA["arc_start_deg"]  # +59.4 deg (NE)
    pts: List[Tuple[float, float]] = []
    for i in range(segs + 1):
        ang = math.radians(a_end + (a_start - a_end) * i / segs)
        pts.append((cx + radius * math.cos(ang), cy + radius * math.sin(ang)))
    y_ne = pts[-1][1]
    y_sw = pts[0][1]
    pts.append((west_cut_x, y_ne))
    pts.append((west_cut_x, y_sw))
    return pts


def _rotunda_clipped_core_poly(radius: float, west_cut_x: float, y_north_cap: float, segs: int = 44) -> List[Tuple[float, float]]:
    """Closed CCW rotunda polygon clipped north at y_north_cap so 3F/5F stairwell corridor passes cleanly."""
    cx, cy = P.ROTUNDA["cx"], P.ROTUNDA["cy"]
    a_end = P.ROTUNDA["arc_end_deg"]
    # Find angle where circle crosses y_north_cap on the NE side
    dy = min(radius * 0.98, max(-radius * 0.98, y_north_cap - cy))
    a_cap = math.degrees(math.asin(dy / radius))  # positive East-side angle
    a_start = min(P.ROTUNDA["arc_start_deg"], a_cap)
    pts: List[Tuple[float, float]] = []
    for i in range(segs + 1):
        ang = math.radians(a_end + (a_start - a_end) * i / segs)
        pts.append((cx + radius * math.cos(ang), cy + radius * math.sin(ang)))
    y_sw = pts[0][1]
    pts.append((west_cut_x, y_north_cap))
    pts.append((west_cut_x, y_sw))
    return pts


def _ne_tower_poly(inset: float = 0.0) -> List[Tuple[float, float]]:
    """Closed CCW plan polygon of the NE Signage Tower with smooth quarter-round SE corner."""
    nt = P.NE_TOWER
    x0 = nt["x_west"] + inset
    x1 = nt["x_east"] - inset
    y0 = nt["y_south"] + inset
    y1 = nt["y_north"] - inset
    r = max(0.3, nt["corner_radius"] - inset)
    ccx = x1 - r
    ccy = y0 + r
    segs = nt["corner_segments"]
    pts: List[Tuple[float, float]] = [(x0, y0)]
    for i in range(segs + 1):
        ang = math.radians(-90.0 + 90.0 * i / segs)
        pts.append((ccx + r * math.cos(ang), ccy + r * math.sin(ang)))
    pts.append((x1, y1))
    pts.append((x0, y1))
    return pts


def _add_ac_unit(
    asm: SceneAssembler,
    col: str,
    cx: float,
    cy: float,
    z0: float,
    yaw_rad: float,
    double_fan: bool = True,
) -> None:
    """Accurate procedural split-system AC condenser with circular fan grilles & side service louvers (R01/R10).

    Front face points along local +Y rotated by yaw_rad: normal = (-sin(yaw), cos(yaw)).
    """
    w = 0.94 if double_fan else 0.84
    d = 0.34
    h = 1.16 if double_fan else 0.58
    # Main white enameled metal housing + thin base mounting feet
    asm.oriented_box(col, "art24.ac_units", "ac_unit_white", cx, cy, z0 + 0.04, z0 + h, w, d, yaw_rad)
    asm.oriented_box(col, "art24.ac_brackets", "mullion_dark", cx, cy, z0, z0 + 0.04, w * 0.85, d * 0.9, yaw_rad)

    nx, ny = -math.sin(yaw_rad), math.cos(yaw_rad)
    tx, ty = math.cos(yaw_rad), math.sin(yaw_rad)
    gx_off = -0.15 if double_fan else -0.14
    gy_off = d * 0.5 + 0.012
    fans_z = (z0 + 0.34, z0 + 0.86) if double_fan else (z0 + 0.31,)
    fan_r = 0.21 if double_fan else 0.19
    for fz in fans_z:
        fx = cx + tx * gx_off + nx * gy_off
        fy = cy + ty * gx_off + ny * gy_off
        # Outer dark circular fan shroud + center hub (matches R01 zoom_ny_rotunda_base.png!)
        asm.disc_oriented(col, "art24.ac_grilles", "mullion_dark", fx, fy, fz, nx, ny, fan_r, 0.025, sides=16)
        asm.disc_oriented(col, "art24.ac_units", "ac_unit_white", fx + nx * 0.015, fy + ny * 0.015, fz, nx, ny, fan_r * 0.28, 0.015, sides=10)
    # Right-side recessed service handle & brand strip on front face
    sx = cx + tx * (w * 0.26) + nx * (d * 0.5 + 0.008)
    sy = cy + ty * (w * 0.26) + ny * (d * 0.5 + 0.008)
    asm.oriented_box(col, "art24.ac_grilles", "mullion_dark", sx, sy, z0 + h * 0.45, z0 + h * 0.52, 0.18, 0.016, yaw_rad)


def _add_grooved_column(
    asm: SceneAssembler,
    col: str,
    name: str,
    cx: float,
    cy: float,
    z0: float,
    z1: float,
    radius: float,
    groove_step: float = 1.45,
) -> None:
    """Monumental white round column with subtle horizontal dark reveal bands & dark base collar (R07 zafu_01!)."""
    asm.cylinder_z(col, name, "cream_plaster", cx, cy, z0 + 0.14, z1, radius, sides=22)
    asm.cylinder_z(col, f"{name}_collar", "mullion_dark", cx, cy, z0, z0 + 0.14, radius + 0.015, sides=22)
    z = z0 + groove_step
    while z < z1 - 0.35:
        asm.cylinder_z(col, f"{name}_grooves", "mullion_dark", cx, cy, z - 0.016, z + 0.016, radius + 0.006, sides=22)
        z += groove_step


def _add_window_wall_band(
    asm: SceneAssembler,
    col: str,
    prefix: str,
    face: str,
    coord_fixed: float,
    span_a: float,
    span_b: float,
    z_floor: float,
    z_ceil: float,
    bay_count: int,
    recess: float = 0.28,
    sill_h: float = 1.15,
    win_h: float = 2.00,
    pier_w: float = 0.62,
    add_cream_lintel: bool = True,
    sub_panes: int = 4,
    include_backing: bool = True,
) -> None:
    """Build articulated terracotta brick wall bays with recessed windows, slim mullions & top-only cream eyebrow."""
    wall_t = 0.36
    length = span_b - span_a
    if length <= 0.5 or bay_count < 1:
        return
    bay_w = (length - pier_w * (bay_count + 1)) / bay_count
    if bay_w < 0.6:
        bay_w = max(0.5, length / bay_count - 0.32)
        pier_w = (length - bay_w * bay_count) / (bay_count + 1)

    z_sill = z_floor + sill_h
    z_head = min(z_ceil - 0.22, z_sill + win_h)

    def _box_face(name: str, mat: str, u0: float, u1: float, d_in: float, d_out: float, zb: float, zt: float):
        if face == "E":
            asm.box(col, name, mat, coord_fixed - d_in, coord_fixed + d_out, u0, u1, zb, zt)
        elif face == "W":
            asm.box(col, name, mat, coord_fixed - d_out, coord_fixed + d_in, u0, u1, zb, zt)
        elif face == "N":
            asm.box(col, name, mat, u0, u1, coord_fixed - d_in, coord_fixed + d_out, zb, zt)
        elif face == "S":
            asm.box(col, name, mat, u0, u1, coord_fixed - d_out, coord_fixed + d_in, zb, zt)

    _box_face(f"{prefix}_wall", "terracotta_brick", span_a, span_b, wall_t, 0.0, z_floor, z_sill)
    _box_face(f"{prefix}_wall", "terracotta_brick", span_a, span_b, wall_t, 0.0, z_head, z_ceil)

    u = span_a
    for b in range(bay_count + 1):
        _box_face(f"{prefix}_wall", "terracotta_brick", u, min(span_b, u + pier_w), wall_t, 0.0, z_sill, z_head)
        u += pier_w
        if b < bay_count:
            u0, u1 = u, u + bay_w
            if include_backing:
                _box_face(f"{prefix}_backing", "interior_backing", u0 + 0.02, u1 - 0.02, recess + 0.14, -(recess + 0.06), z_sill + 0.02, z_head - 0.02)
            _box_face(f"{prefix}_glass", "glass_arch", u0 + 0.04, u1 - 0.04, recess + 0.03, -recess, z_sill + 0.04, z_head - 0.04)
            ft = 0.055
            _box_face(f"{prefix}_frame", "mullion_dark", u0, u1, recess + 0.07, -(recess - 0.025), z_sill, z_sill + ft)
            _box_face(f"{prefix}_frame", "mullion_dark", u0, u1, recess + 0.07, -(recess - 0.025), z_head - ft, z_head)
            _box_face(f"{prefix}_frame", "mullion_dark", u0, u0 + ft, recess + 0.07, -(recess - 0.025), z_sill, z_head)
            _box_face(f"{prefix}_frame", "mullion_dark", u1 - ft, u1, recess + 0.07, -(recess - 0.025), z_sill, z_head)
            for p in range(1, sub_panes):
                mu = u0 + (u1 - u0) * p / sub_panes
                hw = 0.032 if (sub_panes == 4 and p == 2) else 0.022
                _box_face(f"{prefix}_frame", "mullion_dark", mu - hw, mu + hw, recess + 0.06, -(recess - 0.02), z_sill + ft, z_head - ft)
            z_tr = z_head - (z_head - z_sill) * 0.26
            _box_face(f"{prefix}_frame", "mullion_dark", u0 + ft, u1 - ft, recess + 0.06, -(recess - 0.02), z_tr - 0.022, z_tr + 0.022)
            # Top-only crisp thin cream eyebrow lintel (matches R01/R10; brick sill below!)
            if add_cream_lintel:
                _box_face(f"{prefix}_lintel", "cream_plaster", u0 - 0.03, u1 + 0.03, recess, 0.14, z_head - 0.01, z_head + 0.14)
            u += bay_w


def build_plinth_and_entry(asm: SceneAssembler) -> None:
    """01_Plinth_Entry: Grounding plinth, verified 6-step (+0.84m) East entrance, grid plaza & West Courtyard."""
    col = "01_Plinth_Entry"
    z0, zg, zp = P.Z_PLINTH_BOT, P.Z_GRADE, P.Z_PODIUM

    rot_poly = _rotunda_sector_poly(P.ROTUNDA["radius"] + 0.45, P.ROTUNDA["west_cut_x"], segs=48)
    asm.prism(col, "art24.plinth_rotunda", "granite_plinth", rot_poly, z0, zp)

    sw = P.SW_WING
    asm.box(col, "art24.plinth_sw", "granite_plinth", sw["x0"] - 0.35, sw["x1"], sw["y0"] - 0.35, sw["y1"] + 0.25, z0, zp)

    nw = P.NORTH_WING
    asm.box(col, "art24.plinth_north", "granite_plinth", nw["x0"] - 0.35, nw["x1"] + 0.30, nw["y0"] - 0.25, nw["y1"] + 0.35, z0, zp)

    ne_poly = _ne_tower_poly(inset=-0.35)
    asm.prism(col, "art24.plinth_ne", "granite_plinth", ne_poly, z0, zp)

    st = P.STAIR_TOWER
    asm.box(col, "art24.plinth_stair", "granite_plinth", st["x0"], st["x1"] + 0.35, st["y0"], st["y1"], z0, zp)

    cl = P.CENTRAL_LINK
    asm.box(col, "art24.plinth_link", "granite_plinth", cl["x0"], cl["x1"] + 0.40, cl["y0"], cl["y1"], z0, zp)

    # Verified 6-step full-width granite entrance stairs (Z=0.00 -> +0.84m, verified R07 zafu_01 & R11!)
    ep = P.EAST_PLINTH
    steps = ep["step_count"]
    tread = ep["tread_depth"]
    for s in range(steps):
        zs = zp * (steps - s) / steps
        x_end = cl["x1"] + 0.40 + s * tread
        asm.box(col, "art24.entry_steps", "granite_plinth", cl["x1"] + 0.05, x_end, 1.85, 16.45, z0, zs)
        # Subtle dark anti-slip nosing line along each step edge
        asm.box(col, "art24.entry_step_nosings", "granite_accent", x_end - 0.04, x_end, 1.85, 16.45, zs - 0.015, zs + 0.004)

    # East forecourt plaza apron with verified light-grey tiles & dark charcoal granite grid bands (R07/R10/R11!)
    asm.box(col, "art24.entry_apron", "granite_plinth", cl["x1"] + 0.40, ep["x1"], ep["y0"], ep["y1"], z0, zg + 0.02)
    x_step_base = cl["x1"] + 0.40 + (steps - 1) * tread
    for y_band in (2.85, 5.15, 7.15, 9.15, 11.15, 13.15, 15.15):
        asm.box(col, "art24.entry_plaza_bands", "granite_accent", x_step_base, ep["x1"], y_band - 0.09, y_band + 0.09, zg + 0.01, zg + 0.026)
    for x_band in (x_step_base + 1.40, x_step_base + 3.00, x_step_base + 4.50):
        if x_band < ep["x1"] - 0.15:
            asm.box(col, "art24.entry_plaza_bands", "granite_accent", x_band - 0.09, x_band + 0.09, ep["y0"], ep["y1"], zg + 0.01, zg + 0.026)

    # Open West Courtyard ("一楼中庭"): dark blue-grey stone pavers + 2.25m west retaining wall (R10 04.png & R12 05.jpg!)
    wc = P.WEST_COURTYARD
    asm.box(col, "art24.west_courtyard", "courtyard_slate", wc["x0"], wc["x1"], wc["y0"], wc["y1"], z0, wc["z_top"])
    # 3 gentle steps descending from Central Link 1F foyer (Z=0.84) down to West Courtyard deck (Z=0.30)
    for s in range(3):
        zs = wc["z_top"] + (zp - wc["z_top"]) * (3 - s) / 3.0
        asm.box(col, "art24.west_entry_steps", "granite_plinth", cl["x0"] - 0.38 * (s + 1), cl["x0"] + 0.05, 3.80, 14.50, wc["z_top"] - 0.05, zs)
    # Dark split-stone West boundary retaining wall (~2.25m high, strictly within courtyard footprint x=-19.30..-18.92)
    asm.box(col, "art24.west_retaining_wall", "courtyard_slate", wc["x0"], wc["x0"] + 0.38, wc["y0"] + 0.05, wc["y1"] - 0.05, wc["z_top"], wc["z_top"] + wc["retaining_wall_h"])
    asm.box(col, "art24.west_retaining_cap", "granite_accent", wc["x0"] - 0.03, wc["x0"] + 0.42, wc["y0"] + 0.05, wc["y1"] - 0.05, wc["z_top"] + wc["retaining_wall_h"], wc["z_top"] + wc["retaining_wall_h"] + 0.08)


def build_rotunda_se(asm: SceneAssembler) -> None:
    """02_Rotunda_SE: 5-story curved terracotta rotunda with hollow 1F museum shell, accurate AC units & 4-pane windows."""
    col = "02_Rotunda_SE"
    rot = P.ROTUNDA
    cx, cy, R = rot["cx"], rot["cy"], rot["radius"]
    a_start = rot["arc_start_deg"]  # +59.4 deg (NE)
    a_end = rot["arc_end_deg"]      # -146.6 deg (SW)
    a_lo, a_hi = min(a_start, a_end), max(a_start, a_end)
    bays = rot["bay_count"]         # 7 generous structural curved bays
    segs = rot["segments"]
    bay_span = (a_hi - a_lo) / bays

    # --- 1F: HOLLOW curved stone wall enclosing the 1F Art Museum + bold round cream pilotis colonnade ---
    r_1f_out = R - rot["recess_1f"]                 # 13.45m
    r_1f_in = r_1f_out - rot["wall_1f_thick"]       # 13.05m (interior 1F Art Museum sits at R_wall=12.88m!)
    asm.arc_shell(col, "art24.rotunda_1f_base", "stone_base", cx, cy, r_1f_in, r_1f_out, a_lo, a_hi, P.Z_PODIUM, P.Z_F1_TOP, segs=48)
    # Horizontal rustication stone course grooves on 1F outer curved wall
    for k in range(1, 9):
        zk = P.Z_PODIUM + k * 0.45
        if zk < P.Z_F1_TOP - 0.25:
            asm.arc_shell(col, "art24.rotunda_1f_courses", "terracotta_dark", cx, cy, r_1f_out - 0.01, r_1f_out + 0.04, a_lo, a_hi, zk, zk + 0.04, segs=40)
    # Exterior blind architectural clerestory glazing pockets on 1F stone wall (museum side is blacked out internally)
    for b in range(bays):
        ba0 = a_lo + b * bay_span + 4.0
        ba1 = a_lo + (b + 1) * bay_span - 4.0
        asm.arc_shell(col, "art24.rotunda_1f_glass", "glass_arch", cx, cy, r_1f_out - 0.03, r_1f_out + 0.04, ba0, ba1, P.Z_PODIUM + 1.20, P.Z_F1_TOP - 0.80, segs=4)
        asm.arc_shell(col, "art24.rotunda_1f_frame", "mullion_dark", cx, cy, r_1f_out - 0.02, r_1f_out + 0.06, ba0, ba1, P.Z_PODIUM + 1.15, P.Z_PODIUM + 1.24, segs=4)
        asm.arc_shell(col, "art24.rotunda_1f_frame", "mullion_dark", cx, cy, r_1f_out - 0.02, r_1f_out + 0.06, ba0, ba1, P.Z_F1_TOP - 0.84, P.Z_F1_TOP - 0.75, segs=4)

    # Seal NW courtyard pocket between SW Wing (x=0.05) and Stair Tower (x=4.40) along y=-4.60
    asm.box(col, "art24.rotunda_1f_nw_seal", "stone_base", 0.05, 4.45, -4.60, -4.22, P.Z_PODIUM, P.Z_F1_TOP)
    # Structural 2F floor / 1F ceiling slab over entire 1F Rotunda
    slab_1f = _rotunda_sector_poly(R - 0.05, rot["west_cut_x"], segs=48)
    asm.prism(col, "art24.rotunda_1f_slab", "cream_plaster", slab_1f, P.Z_F1_TOP - 0.18, P.Z_F1_TOP)
    # 1F colonnade cream ceiling soffit & white aluminum fascia band at NE rotunda-to-plaza transition (R10 05.png!)
    asm.arc_shell(col, "art24.rotunda_1f_soffit", "cream_plaster", cx, cy, r_1f_out - 0.10, R - 0.04, a_lo, a_hi, P.Z_F1_TOP - 0.28, P.Z_F1_TOP, segs=segs)
    asm.arc_shell(col, "art24.rotunda_1f_white_fascia", "white_panel", cx, cy, R - 0.08, R + 0.03, 30.0, a_hi, P.Z_F1_TOP - 0.95, P.Z_F1_TOP - 0.04, segs=12)

    # 8 bold round cream pilotis columns around 1F arc
    r_col_1f = R - 0.62
    for i in range(bays + 1):
        ang = a_lo + i * bay_span
        px, py = P.rotunda_point(r_col_1f, ang)
        asm.cylinder_z(col, "art24.rotunda_1f_cols", "cream_plaster", px, py, P.Z_PODIUM, P.Z_F1_TOP - 0.25, rot["col_radius_1f"], sides=20)
        asm.cylinder_z(col, "art24.rotunda_1f_col_bases", "stone_base", px, py, P.Z_PODIUM, P.Z_PODIUM + 0.32, rot["col_radius_1f"] + 0.05, sides=20)

    # --- Structural backing cores for 2F-5F (strictly south of Stair Tower y=-4.65; 3F & 5F cavities 100% unobstructed!) ---
    core_24 = _rotunda_clipped_core_poly(R - 0.92, rot["west_cut_x"], y_north_cap=-4.65, segs=44)
    core_3f = _rotunda_clipped_core_poly(R - 0.92, 0.78, y_north_cap=-7.55, segs=40)
    core_5f = _rotunda_clipped_core_poly(R - 0.92, rot["west_cut_x"], y_north_cap=-7.55, segs=40)
    # 2F & 4F solid cores strictly south of y=-4.65 (zero intrusion into Stair Tower!)
    asm.prism(col, "art24.rotunda_core_2f", "interior_backing", core_24, P.Z_F1_TOP, P.Z_F2_TOP)
    asm.prism(col, "art24.rotunda_core_4f", "interior_backing", core_24, P.Z_F3_TOP, P.Z_F4_TOP)
    # 3F starts east of x=0.78 (zero intrusion into 3F Costume Museum x=-11.4..+0.70!) & south of y=-7.55 (leaves 3F corridor clear!)
    asm.prism(col, "art24.rotunda_core_3f", "interior_backing", core_3f, P.Z_F2_TOP, P.Z_F3_TOP)
    asm.prism(col, "art24.rotunda_core_5f", "interior_backing", core_5f, P.Z_F4_TOP, P.Z_F5_CORNICE_TOP)
    asm.box(col, "art24.rotunda_core_3f_e", "interior_backing", 7.80, 15.20, -7.60, -4.65, P.Z_F2_TOP, P.Z_F3_TOP)
    asm.box(col, "art24.rotunda_core_5f_e", "interior_backing", 7.80, 15.20, -7.60, -4.65, P.Z_F4_TOP, P.Z_F5_CORNICE_TOP)
    # Seal NW courtyard facade on 3F & 5F above 1F seal (x=0.05..4.45, y=-4.60)
    asm.box(col, "art24.rotunda_nw_wall_upper", "terracotta_brick", 0.05, 4.45, -4.60, -4.22, P.Z_F1_TOP, P.Z_F5_CORNICE_TOP)

    # --- 2F, 3F, 4F: Curved terracotta spandrels + piers + authentic 4-panel wide ribbon windows + top-only thin cream lintels ---
    floors_24 = [
        ("2f", P.Z_F1_TOP, P.Z_F2_TOP),
        ("3f", P.Z_F2_TOP, P.Z_F3_TOP),
        ("4f", P.Z_F3_TOP, P.Z_F4_TOP),
    ]
    pier_half_deg = 2.85  # crisper terracotta pier width matching R01 zoom_ny_rotunda_base.png
    r_win = R - rot["recess_win_24"]

    for tag, zf, zc in floors_24:
        z_sill = zf + 1.38
        z_head = zc - 0.44  # ~2.08m window height
        asm.arc_shell(col, f"art24.rotunda_{tag}_wall", "terracotta_brick", cx, cy, R - 0.52, R, a_lo, a_hi, zf, z_sill, segs=segs)
        asm.arc_shell(col, f"art24.rotunda_{tag}_wall", "terracotta_brick", cx, cy, R - 0.52, R, a_lo, a_hi, z_head, zc, segs=segs)
        for i in range(bays + 1):
            pa0 = max(a_lo, a_lo + i * bay_span - pier_half_deg)
            pa1 = min(a_hi, a_lo + i * bay_span + pier_half_deg)
            asm.arc_shell(col, f"art24.rotunda_{tag}_piers", "terracotta_brick", cx, cy, R - 0.52, R, pa0, pa1, z_sill, z_head, segs=3)
        for b in range(bays):
            ba0 = a_lo + b * bay_span + pier_half_deg
            ba1 = a_lo + (b + 1) * bay_span - pier_half_deg
            asm.arc_shell(col, f"art24.rotunda_{tag}_glass", "glass_arch", cx, cy, r_win - 0.04, r_win, ba0, ba1, z_sill + 0.03, z_head - 0.03, segs=8)
            # Outer perimeter slim frames + upper transom at 74% height (matches R01 zoom_ny_rotunda_base!)
            asm.arc_shell(col, f"art24.rotunda_{tag}_frame", "mullion_dark", cx, cy, r_win - 0.05, r_win + 0.04, ba0, ba1, z_sill, z_sill + 0.06, segs=8)
            asm.arc_shell(col, f"art24.rotunda_{tag}_frame", "mullion_dark", cx, cy, r_win - 0.05, r_win + 0.04, ba0, ba1, z_head - 0.06, z_head, segs=8)
            z_tr = z_head - 0.52
            asm.arc_shell(col, f"art24.rotunda_{tag}_frame", "mullion_dark", cx, cy, r_win - 0.04, r_win + 0.035, ba0, ba1, z_tr - 0.025, z_tr + 0.025, segs=8)
            # Authentic 4-panel wide glazing rhythm (center post thicker, side sliding sashes slimmer -> fixes Round 1 dense bars!)
            for m_i in range(5):
                ma = ba0 + (ba1 - ba0) * m_i / 4.0
                hw_deg = 0.22 if m_i == 2 else 0.13
                asm.arc_shell(col, f"art24.rotunda_{tag}_frame", "mullion_dark", cx, cy, r_win - 0.04, r_win + 0.04, ma - hw_deg, ma + hw_deg, z_sill, z_head, segs=1)
            # Thin crisp top-only cream eyebrow lintel (0.14m thick, stops cleanly at piers per R01!)
            asm.arc_shell(col, f"art24.rotunda_{tag}_lintel", "cream_plaster", cx, cy, r_win, R + 0.16, ba0 - 0.10, ba1 + 0.10, z_head - 0.01, z_head + 0.14, segs=8)

        # Photo-verified 4F double-fan AC outdoor unit tucked at North/right end of East middle bay (zoom_ny_rotunda_base.png!)
        if tag == "4f":
            ac_ang = a_hi - bay_span * 1.18
            acx, acy = P.rotunda_point(r_win + 0.18, ac_ang)
            _add_ac_unit(asm, col, acx, acy, z_sill + 0.03, math.radians(ac_ang - 90.0), double_fan=True)

    # --- 5F: Continuous curved 3-row glazed ribbon + round cream columns + thick cream cornice ---
    z5_sill = P.Z_F4_TOP + 0.82
    z5_top = P.Z_F5_CORNICE_BOT
    r_5f_glass = R - rot["recess_5f"]
    asm.arc_shell(col, "art24.rotunda_5f_spandrel", "terracotta_brick", cx, cy, R - 0.65, R, a_lo, a_hi, P.Z_F4_TOP, z5_sill, segs=segs)
    asm.arc_shell(col, "art24.rotunda_5f_glass", "glass_arch", cx, cy, r_5f_glass - 0.04, r_5f_glass, a_lo + 1.0, a_hi - 1.0, z5_sill + 0.04, z5_top - 0.04, segs=segs)
    # 3 horizontal rows (tall lower, mid, shorter upper transom per zoom_ny_rotunda_base.png!)
    for zt in (z5_sill + 0.04, z5_sill + 1.08, z5_sill + 2.08, z5_top - 0.04):
        asm.arc_shell(col, "art24.rotunda_5f_mullions", "mullion_dark", cx, cy, r_5f_glass - 0.05, r_5f_glass + 0.04, a_lo + 1.0, a_hi - 1.0, zt - 0.03, zt + 0.03, segs=segs)
    for m_i in range(bays * 6 + 1):
        ma = a_lo + 1.0 + (a_hi - a_lo - 2.0) * m_i / (bays * 6)
        asm.arc_shell(col, "art24.rotunda_5f_mullions", "mullion_dark", cx, cy, r_5f_glass - 0.04, r_5f_glass + 0.04, ma - 0.10, ma + 0.10, z5_sill, z5_top, segs=1)
    r_col_5f = R - 0.38
    for i in range(bays + 1):
        ang = a_lo + i * bay_span
        px, py = P.rotunda_point(r_col_5f, ang)
        asm.cylinder_z(col, "art24.rotunda_5f_cols", "cream_plaster", px, py, z5_sill - 0.04, z5_top + 0.04, rot["col_radius_5f"], sides=20)
    # Photo-verified 5F double-fan AC units tucked next to columns in Bay 2 & Bay 3 from NE (zoom_ny_rotunda_base.png!)
    for bay_frac in (1.13, 2.13):
        ac_ang = a_hi - bay_span * bay_frac
        acx, acy = P.rotunda_point(r_5f_glass + 0.20, ac_ang)
        _add_ac_unit(asm, col, acx, acy, z5_sill + 0.03, math.radians(ac_ang - 90.0), double_fan=True)
    # Thick continuous off-white curved cornice beam
    asm.arc_shell(col, "art24.rotunda_5f_cornice", "cream_plaster", cx, cy, r_5f_glass - 0.15, R + 0.22, a_lo, a_hi, P.Z_F5_CORNICE_BOT, P.Z_F5_CORNICE_TOP, segs=segs)

    # --- Rotunda Top Curved Terracotta Parapet, Coping & Silver Crowned Metal Roof ---
    asm.arc_shell(col, "art24.rotunda_parapet", "terracotta_brick", cx, cy, R - 0.45, R + 0.02, a_lo, a_hi, P.Z_F5_CORNICE_TOP, P.Z_ROTUNDA_TOP, segs=segs)
    asm.arc_shell(col, "art24.rotunda_coping", "metal_silver", cx, cy, R - 0.48, R + 0.06, a_lo, a_hi, P.Z_ROTUNDA_TOP, P.Z_ROTUNDA_TOP + 0.09, segs=segs)

    p_ne = P.rotunda_point(R, a_hi)
    asm.box(col, "art24.rotunda_parapet_ne", "terracotta_brick", rot["west_cut_x"], p_ne[0], p_ne[1] - 0.45, p_ne[1] + 0.02, P.Z_F5_CORNICE_BOT, P.Z_ROTUNDA_TOP)
    asm.box(col, "art24.rotunda_parapet_west", "terracotta_brick", rot["west_cut_x"] - 0.45, rot["west_cut_x"], P.SW_WING["y0"], p_ne[1], P.Z_SW_WING_ROOF, P.Z_ROTUNDA_TOP)

    roof_pts = _rotunda_sector_poly(R - 0.40, rot["west_cut_x"], segs=48)
    rcx, rcy = cx + 2.5, cy
    z_edge, z_crown = rot["roof_edge_z"], rot["roof_crown_z"]
    v_roof: List[Vec3] = []
    f_roof: List[Face] = []
    n_ring = len(roof_pts)
    rings = 4
    for r_idx in range(rings):
        t = (r_idx + 1) / rings
        z_r = z_crown - (z_crown - z_edge) * (t * t)
        for px, py in roof_pts:
            v_roof.append((rcx + (px - rcx) * t, rcy + (py - rcy) * t, z_r))
    center_idx = len(v_roof)
    v_roof.append((rcx, rcy, z_crown))
    for i in range(n_ring):
        j = (i + 1) % n_ring
        f_roof.append((center_idx, i, j))
    for r_idx in range(rings - 1):
        b0 = r_idx * n_ring
        b1 = (r_idx + 1) * n_ring
        for i in range(n_ring):
            j = (i + 1) % n_ring
            f_roof.append((b0 + i, b1 + i, b1 + j, b0 + j))
    asm.part(col, "art24.rotunda_roof_metal", "roof_rotunda_metal").add(v_roof, f_roof)
    asm.box(col, "art24.rotunda_roof_seam", "metal_silver", rot["west_cut_x"], cx + R - 0.50, cy - 0.14, cy + 0.14, z_crown - 0.22, z_crown + 0.08)


def _wall_with_openings(
    asm: SceneAssembler,
    col: str,
    name: str,
    mat: str,
    axis: str,
    fixed_a: float,
    fixed_b: float,
    u_min: float,
    u_max: float,
    z_min: float,
    z_max: float,
    openings: Sequence[Tuple[float, float, float, float]],
) -> None:
    """Build a solid rectangular wall with exact rectangular doorway/window cutouts (zero overlap!).

    openings: list of (u0, u1, z0, z1) cutouts.
    axis == 'Y': wall spans X in [u_min, u_max], thickness in Y [fixed_a, fixed_b].
    axis == 'X': wall spans Y in [u_min, u_max], thickness in X [fixed_a, fixed_b].
    """
    active_ops = [op for op in openings if op[1] > u_min + 1e-4 and op[0] < u_max - 1e-4 and op[3] > z_min + 1e-4 and op[2] < z_max - 1e-4]
    us = sorted({u_min, u_max} | {min(u_max, max(u_min, u)) for op in active_ops for u in (op[0], op[1])})
    zs = sorted({z_min, z_max} | {min(z_max, max(z_min, z)) for op in active_ops for z in (op[2], op[3])})
    for iu in range(len(us) - 1):
        ua, ub = us[iu], us[iu + 1]
        if ub - ua < 1e-4:
            continue
        um = (ua + ub) * 0.5
        for iz in range(len(zs) - 1):
            za, zb = zs[iz], zs[iz + 1]
            if zb - za < 1e-4:
                continue
            zm = (za + zb) * 0.5
            inside_opening = any(op[0] < um < op[1] and op[2] < zm < op[3] for op in active_ops)
            if not inside_opening:
                if axis == "Y":
                    asm.box(col, name, mat, ua, ub, fixed_a, fixed_b, za, zb)
                else:
                    asm.box(col, name, mat, fixed_a, fixed_b, ua, ub, za, zb)


def build_stair_tower_se(asm: SceneAssembler) -> None:
    """03_Stair_Tower_SE: Hollow stairwell core with walkable doorway portals & frosted dark-framed vertical windows."""
    col = "03_Stair_Tower_SE"
    st = P.STAIR_TOWER
    x0, x1, y0, y1, wt, zt = st["x0"], st["x1"], st["y0"], st["y1"], st["wall_t"], st["z_top"]
    z_stone = P.NE_TOWER["stone_base_z"]

    # 3 East stairwell vertical window cutouts (align directly with 2F-3F, 3F-4F, 4F-5F half-landings per R01!)
    wy0, wy1 = -0.78, 0.34
    east_wins = [
        (wy0, wy1, P.Z_F1_TOP + 1.00, P.Z_F1_TOP + 3.05),
        (wy0, wy1, P.Z_F2_TOP + 1.00, P.Z_F2_TOP + 3.05),
        (wy0, wy1, P.Z_F3_TOP + 1.00, P.Z_F3_TOP + 3.05),
    ]
    # North wall doorway portals (1F foyer, 2F open breezeway, 3F open breezeway -> verified R07 zafu_01!)
    north_doors = [
        (6.20, 9.40, P.Z_PODIUM, P.Z_PODIUM + 2.80),
        (6.20, 9.40, P.Z_F1_TOP, P.Z_F1_TOP + 2.65),
        (6.20, 9.40, P.Z_F2_TOP, P.Z_F2_TOP + 2.65),
    ]
    # South wall doorway portals (1F -> Curved Art Museum; 3F -> Costume Museum corridor; 5F -> 603 Studio corridor)
    south_doors = [
        (5.40, 8.60, P.Z_PODIUM, P.Z_PODIUM + 2.80),
        (5.00, 7.60, P.Z_F2_TOP, P.Z_F2_TOP + 2.60),
        (5.00, 7.60, P.Z_F4_TOP, P.Z_F4_TOP + 2.60),
    ]

    # Split lower stone wainscot (Z_PODIUM..z_stone) & upper terracotta walls (z_stone..zt) on all 4 perimeter walls
    for mat_key, za, zb in (("stone_base", P.Z_PODIUM, z_stone), ("terracotta_brick", z_stone, zt)):
        _wall_with_openings(asm, col, "art24.stair_wall_e", mat_key, "X", x1 - wt, x1, y0, y1, za, zb, east_wins)
        _wall_with_openings(asm, col, "art24.stair_wall_w", mat_key, "X", x0, x0 + wt, y0, y1, za, zb, [])
        _wall_with_openings(asm, col, "art24.stair_wall_n", mat_key, "Y", y1 - wt, y1, x0 + wt, x1 - wt, za, zb, north_doors)
        _wall_with_openings(asm, col, "art24.stair_wall_s", mat_key, "Y", y0, y0 + wt, x0 + wt, x1 - wt, za, zb, south_doors)

    # Roof slab & metal coping
    asm.box(col, "art24.stair_tower_roof", "roof_flat_membrane", x0 + wt, x1 - wt, y0 + wt, y1 - wt, zt - 0.55, zt - 0.35)
    asm.box(col, "art24.stair_tower_coping", "metal_silver", x0 - 0.04, x1 + 0.04, y0 - 0.04, y1 + 0.04, zt, zt + 0.09)

    # Authentic bright frosted stairwell windows with slim dark charcoal frame & upper transom (fixes Round 1 inverted trim!)
    for (u0, u1, wz0, wz1) in east_wins:
        ft = 0.06
        asm.box(col, "art24.stair_win_glass", "glass_frosted", x1 - 0.14, x1 - 0.08, u0 + ft, u1 - ft, wz0 + ft, wz1 - ft)
        asm.box(col, "art24.stair_win_frame", "mullion_dark", x1 - 0.18, x1 - 0.03, u0, u1, wz0, wz0 + ft)
        asm.box(col, "art24.stair_win_frame", "mullion_dark", x1 - 0.18, x1 - 0.03, u0, u1, wz1 - ft, wz1)
        asm.box(col, "art24.stair_win_frame", "mullion_dark", x1 - 0.18, x1 - 0.03, u0, u0 + ft, wz0, wz1)
        asm.box(col, "art24.stair_win_frame", "mullion_dark", x1 - 0.18, x1 - 0.03, u1 - ft, u1, wz0, wz1)
        # Upper horizontal transom bar at 75% height (visible clearly in zoom_ny_rotunda_base.png!)
        z_tr = wz1 - (wz1 - wz0) * 0.26
        asm.box(col, "art24.stair_win_frame", "mullion_dark", x1 - 0.16, x1 - 0.04, u0 + ft, u1 - ft, z_tr - 0.03, z_tr + 0.03)


def build_central_link_e(asm: SceneAssembler) -> None:
    """04_CentralLink_E: Open 1F pass-through portico, open 2F-3F East-West breezeway bridges, enclosed 4F 6-bay floor."""
    col = "04_CentralLink_E"
    cl = P.CENTRAL_LINK
    x0, x1 = cl["x0"], cl["x1"]
    y0, y1 = cl["y0"], cl["y1"]

    # --- Two Monumental White Grooved Columns standing proud on East edge from 1F podium through 2F & 3F (R07 zafu_01!) ---
    for cy in cl["col_ys"]:
        _add_grooved_column(asm, col, "art24.link_monument_cols", x1 - 0.48, cy, P.Z_PODIUM, P.Z_F3_TOP - 0.24, cl["col_radius"])
        asm.cylinder_z(col, "art24.link_west_cols", "cream_plaster", x0 + 0.45, cy, P.Z_PODIUM, P.Z_F3_TOP - 0.24, 0.34, sides=16)

    # --- 1F: OPEN pass-through portico (no solid blocking box; glazed foyer + wood ceiling dock cleanly from interior_geometry!) ---
    # Split-face cultural stone pilasters flanking North & South portico cheek walls (verified R07/R10 03.png!)
    asm.box(col, "art24.link_1f_pilaster_s", "stone_base", x1 - 0.90, x1 + 0.05, y0, y0 + 0.72, P.Z_PODIUM, P.Z_F1_TOP - 0.60)
    asm.box(col, "art24.link_1f_pilaster_n", "stone_base", x1 - 0.90, x1 + 0.05, y1 - 0.72, y1, P.Z_PODIUM, P.Z_F1_TOP - 0.60)
    # Three vertical departmental frosted-metal plaques on North portico cheek wall (verified R11 a03_forum2024/08!)
    for idx, px in enumerate((x1 + 0.35, x1 + 1.05, x1 + 1.75)):
        asm.box(col, "art24.link_1f_plaques", "metal_silver", px, px + 0.52, y1 - 0.08, y1 + 0.02, P.Z_PODIUM + 0.75, P.Z_PODIUM + 2.35)
    # 1F portico ceiling slab & white ceramic fascia band along East & West slab edges (R07 zafu_01!)
    asm.box(col, "art24.link_1f_soffit", "cream_plaster", x0, x1, y0, y1, P.Z_F1_TOP - 0.26, P.Z_F1_TOP)
    asm.box(col, "art24.link_1f_white_fascia", "white_panel", x1 - 0.06, x1 + 0.04, y0, y1, P.Z_F1_TOP - 0.30, P.Z_F1_TOP + 0.04)
    asm.box(col, "art24.link_1f_white_fascia", "white_panel", x0 - 0.04, x0 + 0.06, y0, y1, P.Z_F1_TOP - 0.30, P.Z_F1_TOP + 0.04)

    # --- 2F & 3F: TRUE OPEN EAST-WEST SKY-BRIDGE BREEZEWAYS (verified straight-through trees in R07 zafu_01!) ---
    for tag, zf, zc in (("2f", P.Z_F1_TOP, P.Z_F2_TOP), ("3f", P.Z_F2_TOP, P.Z_F3_TOP)):
        # Walkable open bridge floor deck & ceiling slab
        asm.box(col, f"art24.link_{tag}_deck", "granite_plinth", x0, x1, y0, y1, zf, zf + 0.20)
        asm.box(col, f"art24.link_{tag}_soffit", "cream_plaster", x0, x1, y0, y1, zc - 0.26, zc)
        # Both East (x1, recessed cleanly behind monumental column front per R07 zafu_01!) & West (x0) parapets
        for side_tag, sx0, sx1, rx in (("e", x1 - 0.72, x1 - 0.46, x1 - 0.59), ("w", x0, x0 + 0.26, x0 + 0.13)):
            asm.box(col, f"art24.link_{tag}_white_trim_{side_tag}", "white_panel", sx0 - 0.02, sx1 + 0.02, y0, y1, zf - 0.10, zf + 0.06)
            asm.box(col, f"art24.link_{tag}_spandrel_{side_tag}", "terracotta_dark", sx0, sx1, y0, y1, zf + 0.06, zf + 0.72)
            # Clean 3-bar horizontal metal railing + minimal structural posts (fixes Round 1 26 dense vertical pickets!)
            for rz in (zf + 0.88, zf + 1.03, zf + 1.18):
                asm.box(col, f"art24.link_{tag}_rail_{side_tag}", "mullion_dark", rx - 0.025, rx + 0.025, y0, y1, rz - 0.02, rz + 0.02)
            for pi in range(9):
                py = y0 + (y1 - y0) * pi / 8.0
                asm.box(col, f"art24.link_{tag}_rail_{side_tag}", "mullion_dark", rx - 0.025, rx + 0.025, py - 0.025, py + 0.025, zf + 0.72, zf + 1.18)

    # Single-fan AC unit tucked behind 2F South open loggia railing (observed directly in R10 a02_anniv2024/05.png!)
    _add_ac_unit(asm, col, x1 - 0.56, y0 + 0.95, P.Z_F1_TOP + 0.22, math.radians(-90.0), double_fan=False)

    # --- 4F: Enclosed full-depth floor with 6 paired dark casement window bays (verified R01!) ---
    asm.box(col, "art24.link_4f_core", "interior_backing", x0 + 0.35, x1 - 0.35, y0 + 0.15, y1 - 0.15, P.Z_F3_TOP, cl["z_roof"])
    _add_window_wall_band(
        asm, col, "art24.link_4f_east", "E", x1, y0 + 0.25, y1 - 0.25,
        P.Z_F3_TOP, cl["z_roof"], bay_count=cl["f4_window_bays"],
        recess=0.22, sill_h=1.10, win_h=2.12, pier_w=0.42, add_cream_lintel=False, sub_panes=2,
    )
    _add_window_wall_band(
        asm, col, "art24.link_4f_west", "W", x0, y0 + 0.40, y1 - 0.40,
        P.Z_F3_TOP, cl["z_roof"], bay_count=4,
        recess=0.26, sill_h=1.10, win_h=2.05, pier_w=0.62, add_cream_lintel=True, sub_panes=4,
    )

    # --- 4F Roof Slab, Parapet & Slim Tubular Safety Handrail ---
    asm.box(col, "art24.link_roof", "roof_flat_membrane", x0 + 0.30, x1 - 0.30, y0, y1, cl["z_roof"] - 0.20, cl["z_roof"] + 0.08)
    asm.box(col, "art24.link_parapet_e", "terracotta_brick", x1 - 0.34, x1, y0, y1, cl["z_roof"], cl["z_parapet"])
    asm.box(col, "art24.link_parapet_w", "terracotta_brick", x0, x0 + 0.34, y0, y1, cl["z_roof"], cl["z_parapet"])
    asm.box(col, "art24.link_roof_rail", "metal_silver", x1 - 0.14, x1 - 0.08, y0, y1, cl["z_parapet"] + 0.34, cl["z_parapet"] + 0.40)
    for pi in range(9):
        py = y0 + (y1 - y0) * pi / 8.0
        asm.box(col, "art24.link_roof_rail", "metal_silver", x1 - 0.14, x1 - 0.08, py - 0.025, py + 0.025, cl["z_parapet"], cl["z_parapet"] + 0.38)
    # Single small AC outdoor unit perched on 4F roof corner beside NE tower sky-portal (zoom_ny_tower_center.png!)
    _add_ac_unit(asm, col, x1 - 0.62, y1 - 0.85, cl["z_parapet"] - 0.08, math.radians(-90.0), double_fan=False)


def build_ne_signage_tower(asm: SceneAssembler) -> None:
    """05_NorthEast_Tower: Tall curved-corner terracotta monolith with '陳瑞球 林滿珍 伉儷大樓', 3x3 windows & rooftop pergola."""
    col = "05_NorthEast_Tower"
    nt = P.NE_TOWER
    x0, x1 = nt["x_west"], nt["x_east"]
    y0, y1 = nt["y_south"], nt["y_north"]
    zt = nt["z_top"]
    z_stone = nt["stone_base_z"]

    poly_outer = _ne_tower_poly(inset=0.0)
    asm.prism(col, "art24.ne_tower_base", "stone_base", poly_outer, P.Z_PODIUM, z_stone)
    for k in range(1, 6):
        zk = P.Z_PODIUM + k * 0.42
        if zk < z_stone - 0.15:
            asm.box(col, "art24.ne_tower_base_courses", "terracotta_dark", x1 - 0.01, x1 + 0.03, y0 + nt["corner_radius"], y1, zk, zk + 0.035)
    # 1F horizontal 4-pane ground window in stone wainscot (zoom_ny_tower_center.png!)
    asm.box(col, "art24.ne_tower_1f_win", "glass_arch", x1 - 0.04, x1 + 0.04, 19.60, 22.80, 1.50, 2.75)
    asm.box(col, "art24.ne_tower_1f_frame", "mullion_dark", x1 - 0.03, x1 + 0.07, 19.55, 22.85, 1.45, 1.52)
    asm.box(col, "art24.ne_tower_1f_frame", "mullion_dark", x1 - 0.03, x1 + 0.07, 19.55, 22.85, 2.70, 2.78)
    for i in range(5):
        wy = 19.60 + (22.80 - 19.60) * i / 4.0
        asm.box(col, "art24.ne_tower_1f_frame", "mullion_dark", x1 - 0.03, x1 + 0.07, wy - 0.028, wy + 0.028, 1.46, 2.76)

    asm.prism(col, "art24.ne_tower_body", "terracotta_brick", poly_outer, z_stone, zt)
    poly_roof = _ne_tower_poly(inset=0.42)
    asm.prism(col, "art24.ne_tower_roof", "roof_flat_membrane", poly_roof, zt - 0.42, zt - 0.22)
    poly_coping = _ne_tower_poly(inset=-0.05)
    asm.prism(col, "art24.ne_tower_coping", "metal_silver", poly_coping, zt, zt + 0.09, cap_top=True, cap_bot=True)

    # Open rooftop terracotta pergola/trellis beam grid over NE Tower roof (verified in R04 Esri orthophoto!)
    for gx in (x0 + 1.4, x0 + 3.8, x0 + 6.2):
        asm.box(col, "art24.ne_roof_pergola", "terracotta_dark", gx - 0.16, gx + 0.16, y0 + 1.2, y1 - 1.2, zt - 0.25, zt + 0.06)
    for gy in (y0 + 2.6, y0 + 5.8, y0 + 9.0, y0 + 11.8):
        asm.box(col, "art24.ne_roof_pergola", "terracotta_dark", x0 + 0.5, x1 - 0.8, gy - 0.16, gy + 0.16, zt - 0.25, zt + 0.06)

    # Iconic East Wall Fenestration on 2F, 3F, 4F (verified razor-sharp in zoom_ny_tower_center.png!)
    for zf in (P.Z_F1_TOP, P.Z_F2_TOP, P.Z_F3_TOP):
        wy0, wy1 = 19.50, 22.75
        wz0, wz1 = zf + 0.65, zf + 3.22
        asm.box(col, "art24.ne_tower_win_back", "interior_backing", x1 - 0.14, x1 + 0.01, wy0, wy1, wz0, wz1)
        asm.box(col, "art24.ne_tower_win_glass", "glass_arch", x1 - 0.02, x1 + 0.05, wy0 + 0.04, wy1 - 0.04, wz0 + 0.04, wz1 - 0.04)
        asm.box(col, "art24.ne_tower_win_frame", "mullion_dark", x1 - 0.02, x1 + 0.09, wy0, wy1, wz0, wz0 + 0.06)
        asm.box(col, "art24.ne_tower_win_frame", "mullion_dark", x1 - 0.02, x1 + 0.09, wy0, wy1, wz1 - 0.06, wz1)
        # 3-column grid with wider center pane (exact proportions from zoom_ny_tower_center.png!)
        for frac in (0.0, 0.28, 0.72, 1.0):
            my = wy0 + (wy1 - wy0) * frac
            asm.box(col, "art24.ne_tower_win_frame", "mullion_dark", x1 - 0.02, x1 + 0.09, my - 0.03, my + 0.03, wz0, wz1)
        # 3-row grid (short upper transom, tall mid, medium lower)
        for frac in (0.34, 0.76):
            mz = wz0 + (wz1 - wz0) * frac
            asm.box(col, "art24.ne_tower_win_frame", "mullion_dark", x1 - 0.02, x1 + 0.08, wy0, wy1, mz - 0.025, mz + 0.025)
        asm.box(col, "art24.ne_tower_win_sill", "cream_plaster", x1 - 0.02, x1 + 0.11, wy0 - 0.04, wy1 + 0.04, wz0 - 0.07, wz0)

        # Narrow vertical vent window with protruding awning lower sash + cream sill
        vy0, vy1 = 23.65, 24.42
        vz0, vz1 = zf + 0.90, zf + 2.75
        asm.box(col, "art24.ne_tower_vent_glass", "glass_arch", x1 - 0.02, x1 + 0.05, vy0 + 0.04, vy1 - 0.04, vz0 + 0.04, vz1 - 0.04)
        asm.box(col, "art24.ne_tower_vent_frame", "mullion_dark", x1 - 0.02, x1 + 0.09, vy0, vy1, vz0, vz0 + 0.055)
        asm.box(col, "art24.ne_tower_vent_frame", "mullion_dark", x1 - 0.02, x1 + 0.09, vy0, vy1, vz1 - 0.055, vz1)
        asm.box(col, "art24.ne_tower_vent_frame", "mullion_dark", x1 - 0.02, x1 + 0.09, vy0, vy0 + 0.055, vz0, vz1)
        asm.box(col, "art24.ne_tower_vent_frame", "mullion_dark", x1 - 0.02, x1 + 0.09, vy1 - 0.055, vy1, vz0, vz1)
        # Subtle pushed-out lower awning lip (observed open in zoom_ny_tower_center.png!)
        asm.box(col, "art24.ne_tower_vent_frame", "mullion_dark", x1 + 0.04, x1 + 0.18, vy0 + 0.04, vy1 - 0.04, vz0 + 0.06, vz0 + 0.14)
        asm.box(col, "art24.ne_tower_vent_sill", "cream_plaster", x1 - 0.02, x1 + 0.14, vy0 - 0.05, vy1 + 0.05, vz0 - 0.08, vz0)

    # Open rectangular terracotta sky-portal frame on SW shoulder
    px0, px1 = nt["portal_x0"], nt["portal_x1"]
    py0, py1 = nt["portal_y0"], nt["portal_y1"]
    pz0, pz1 = nt["portal_z0"], nt["portal_z1"]
    bw = nt["portal_beam"]
    asm.box(col, "art24.ne_sky_portal", "terracotta_brick", px0, px0 + bw, py0, py1, pz0, pz1)
    asm.box(col, "art24.ne_sky_portal", "terracotta_brick", px0, px1 + 1.80, py0, py1, pz1 - bw, pz1)
    asm.box(col, "art24.ne_sky_portal", "terracotta_brick", px0, px1 + 1.20, py0, py1, pz0, pz0 + 0.45)


def build_north_and_sw_wings(asm: SceneAssembler) -> None:
    """06_NorthWing_NW & 07_SouthWest_Wing: Studio wings with hollow 3F Costume Museum & 5F Room 603 cavities."""
    # --- 06: North Wing (4F unmodeled studios -> clean sealed shell) ---
    col_n = "06_NorthWing_NW"
    nw = P.NORTH_WING
    x0, x1, y0, y1 = nw["x0"], nw["x1"], nw["y0"], nw["y1"]
    zr, zt = nw["z_roof"], nw["z_top"]

    asm.box(col_n, "art24.north_1f_base", "stone_base", x0, x1 + 0.40, y0, y1, P.Z_PODIUM, P.Z_F1_TOP)
    for b in range(5):
        wx0 = x0 + 1.8 + b * 4.7
        wx1 = wx0 + 3.2
        asm.box(col_n, "art24.north_1f_glass", "glass_arch", wx0, wx1, y1 - 0.04, y1 + 0.05, 1.75, 3.60)
        asm.box(col_n, "art24.north_1f_glass", "glass_arch", wx0, wx1, y0 - 0.05, y0 + 0.04, 1.75, 3.60)
    asm.box(col_n, "art24.north_core", "interior_backing", x0 + 0.35, x1 + 0.40, y0 + 0.35, y1 - 0.35, P.Z_F1_TOP, zr)
    for tag, zf, zc in (("2f", P.Z_F1_TOP, P.Z_F2_TOP), ("3f", P.Z_F2_TOP, P.Z_F3_TOP), ("4f", P.Z_F3_TOP, zr)):
        _add_window_wall_band(asm, col_n, f"art24.north_{tag}_n", "N", y1, x0, x1 + 0.20, zf, zc, bay_count=6, sub_panes=4)
        _add_window_wall_band(asm, col_n, f"art24.north_{tag}_s", "S", y0, x0, x1 + 0.20, zf, zc, bay_count=6, sub_panes=4)
        _add_window_wall_band(asm, col_n, f"art24.north_{tag}_w", "W", x0, y0, y1, zf, zc, bay_count=3, sub_panes=4)
    asm.box(col_n, "art24.north_roof", "roof_flat_membrane", x0 + 0.35, x1, y0 + 0.35, y1 - 0.35, zr - 0.15, zr + 0.08)
    asm.box(col_n, "art24.north_parapet_n", "terracotta_brick", x0, x1, y1 - 0.38, y1, zr, zt)
    asm.box(col_n, "art24.north_parapet_s", "terracotta_brick", x0, x1, y0, y0 + 0.38, zr, zt)
    asm.box(col_n, "art24.north_parapet_w", "terracotta_brick", x0, x0 + 0.38, y0, y1, zr, zt)
    asm.box(col_n, "art24.north_coping", "metal_silver", x0 - 0.04, x1, y1 - 0.42, y1 + 0.04, zt, zt + 0.08)
    asm.box(col_n, "art24.north_coping", "metal_silver", x0 - 0.04, x1, y0 - 0.04, y0 + 0.42, zt, zt + 0.08)
    asm.box(col_n, "art24.north_coping", "metal_silver", x0 - 0.04, x0 + 0.42, y0 - 0.04, y1 + 0.04, zt, zt + 0.08)
    px0, px1, py0, py1, pz0, pz1 = nw["penthouse"]
    asm.box(col_n, "art24.north_penthouse", "terracotta_brick", px0, px1, py0, py1, pz0, pz1)
    asm.box(col_n, "art24.north_penthouse_roof", "roof_flat_membrane", px0 - 0.10, px1 + 0.10, py0 - 0.10, py1 + 0.10, pz1, pz1 + 0.16)
    asm.box(col_n, "art24.north_penthouse_coping", "metal_silver", px0 - 0.14, px1 + 0.14, py0 - 0.14, py1 + 0.14, pz1 + 0.16, pz1 + 0.22)

    # --- 07: South-West Wing (5F; 1F ends at x=0.05 to keep 1F Art Museum unobstructed; 3F & 5F host hollow interior cavities!) ---
    col_s = "07_SouthWest_Wing"
    sw = P.SW_WING
    sx0, sx1, sy0, sy1 = sw["x0"], sw["x1"], sw["y0"], sw["y1"]
    szr, szt = sw["z_roof"], sw["z_top"]

    # 1F stone base stops at x=0.05 (leaving SE Rotunda 1F Art Museum 100% clear east of x=0.05!)
    asm.box(col_s, "art24.sw_1f_base", "stone_base", sx0, 0.05, sy0, sy1, P.Z_PODIUM, P.Z_F1_TOP)
    for b in range(4):
        wx0 = sx0 + 1.4 + b * 4.4
        wx1 = wx0 + 3.0
        asm.box(col_s, "art24.sw_1f_glass", "glass_arch", wx0, wx1, sy0 - 0.05, sy0 + 0.04, 1.75, 3.65)
        asm.box(col_s, "art24.sw_1f_frame", "mullion_dark", wx0 - 0.04, wx1 + 0.04, sy0 - 0.07, sy0 + 0.04, 1.70, 1.78)
        asm.box(col_s, "art24.sw_1f_frame", "mullion_dark", wx0 - 0.04, wx1 + 0.04, sy0 - 0.07, sy0 + 0.04, 3.60, 3.68)
        for mi in range(4):
            mx = wx0 + (wx1 - wx0) * mi / 3.0
            asm.box(col_s, "art24.sw_1f_frame", "mullion_dark", mx - 0.025, mx + 0.025, sy0 - 0.07, sy0 + 0.04, 1.70, 3.68)
        asm.box(col_s, "art24.sw_1f_glass", "glass_arch", wx0, wx1, sy1 - 0.04, sy1 + 0.05, 1.75, 3.65)

    # Per-floor backing cores: 2F & 4F solid (unmodeled), 3F west half solid (east half hollow for Costume Museum!), 5F hollow for Room 603!
    asm.box(col_s, "art24.sw_core_2f", "interior_backing", sx0 + 0.35, sx1 - 0.10, sy0 + 0.35, sy1 - 0.35, P.Z_F1_TOP, P.Z_F2_TOP)
    asm.box(col_s, "art24.sw_core_3f_west", "interior_backing", sx0 + 0.35, -11.55, sy0 + 0.35, sy1 - 0.35, P.Z_F2_TOP, P.Z_F3_TOP)
    asm.box(col_s, "art24.sw_core_3f_south", "interior_backing", -11.55, sx1 - 0.10, sy0 + 0.35, -18.70, P.Z_F2_TOP, P.Z_F3_TOP)
    asm.box(col_s, "art24.sw_core_4f", "interior_backing", sx0 + 0.35, sx1 - 0.10, sy0 + 0.35, sy1 - 0.35, P.Z_F3_TOP, P.Z_F4_TOP)
    # Structural floor slabs beneath 3F & 5F cavities (zero light leak vertically)
    asm.box(col_s, "art24.sw_slab_3f", "interior_backing", sx0 + 0.35, sx1, sy0 + 0.35, sy1 - 0.35, P.Z_F2_TOP - 0.14, P.Z_F2_TOP)
    asm.box(col_s, "art24.sw_slab_5f", "interior_backing", sx0 + 0.35, sx1, sy0 + 0.35, sy1 - 0.35, P.Z_F4_TOP - 0.14, P.Z_F4_TOP)

    for tag, zf, zc in (
        ("2f", P.Z_F1_TOP, P.Z_F2_TOP),
        ("3f", P.Z_F2_TOP, P.Z_F3_TOP),
        ("4f", P.Z_F3_TOP, P.Z_F4_TOP),
        ("5f", P.Z_F4_TOP, szr),
    ):
        _add_window_wall_band(asm, col_s, f"art24.sw_{tag}_s", "S", sy0, sx0, sx1 - 2.0, zf, zc, bay_count=4, sub_panes=4)
        _add_window_wall_band(asm, col_s, f"art24.sw_{tag}_n", "N", sy1, sx0, sx1 - 1.0, zf, zc, bay_count=4, sub_panes=4)
        _add_window_wall_band(asm, col_s, f"art24.sw_{tag}_w", "W", sx0, sy0, sy1, zf, zc, bay_count=4, sub_panes=4)

    asm.box(col_s, "art24.sw_5f_cornice", "cream_plaster", sx0 - 0.18, sx1, sy0 - 0.18, sy0 + 0.25, szr - 0.55, szr + 0.05)
    asm.box(col_s, "art24.sw_5f_cornice", "cream_plaster", sx0 - 0.18, sx1, sy1 - 0.25, sy1 + 0.18, szr - 0.55, szr + 0.05)
    asm.box(col_s, "art24.sw_5f_cornice", "cream_plaster", sx0 - 0.18, sx0 + 0.25, sy0 - 0.18, sy1 + 0.18, szr - 0.55, szr + 0.05)
    asm.box(col_s, "art24.sw_roof", "roof_flat_membrane", sx0 + 0.35, sx1 - 0.35, sy0 + 0.35, sy1 - 0.35, szr - 0.15, szr + 0.08)
    asm.box(col_s, "art24.sw_parapet_s", "terracotta_brick", sx0, sx1, sy0, sy0 + 0.38, szr, szt)
    asm.box(col_s, "art24.sw_parapet_n", "terracotta_brick", sx0, sx1, sy1 - 0.38, sy1, szr, szt)
    asm.box(col_s, "art24.sw_parapet_w", "terracotta_brick", sx0, sx0 + 0.38, sy0, sy1, szr, szt)
    asm.box(col_s, "art24.sw_coping", "metal_silver", sx0 - 0.04, sx1, sy0 - 0.04, sy0 + 0.42, szt, szt + 0.08)
    asm.box(col_s, "art24.sw_coping", "metal_silver", sx0 - 0.04, sx1, sy1 - 0.42, sy1 + 0.04, szt, szt + 0.08)
    asm.box(col_s, "art24.sw_coping", "metal_silver", sx0 - 0.04, sx0 + 0.42, sy0 - 0.04, sy1 + 0.04, szt, szt + 0.08)
    spx0, spx1, spy0, spy1, spz0, spz1 = sw["penthouse"]
    asm.box(col_s, "art24.sw_penthouse", "terracotta_brick", spx0, spx1, spy0, spy1, spz0, spz1)
    asm.box(col_s, "art24.sw_penthouse_roof", "roof_flat_membrane", spx0 - 0.10, spx1 + 0.10, spy0 - 0.10, spy1 + 0.10, spz1, spz1 + 0.16)
    asm.box(col_s, "art24.sw_penthouse_coping", "metal_silver", spx0 - 0.14, spx1 + 0.14, spy0 - 0.14, spy1 + 0.14, spz1 + 0.16, spz1 + 0.22)


def build_signage_geometry(asm: SceneAssembler, include_fallback_glyphs: bool = True) -> None:
    """08_Signage_Details: Circular Art College emblem on SE rotunda parapet + optional fallback glyph strokes."""
    col = "08_Signage_Details"
    rot = P.ROTUNDA
    R = rot["radius"]

    emblem_deg = -101.0
    emblem_z = 21.68
    emblem_r = 0.56
    ex, ey = P.rotunda_point(R + 0.09, emblem_deg)
    rad = math.radians(emblem_deg)
    nx, ny = math.cos(rad), math.sin(rad)
    tx, ty = -math.sin(rad), math.cos(rad)
    segs = 20
    v_ring: List[Vec3] = []
    f_ring: List[Face] = []
    for r_sub in (emblem_r * 0.62, emblem_r):
        for depth in (-0.05, 0.05):
            for i in range(segs):
                a = i * math.tau / segs
                u = r_sub * math.cos(a)
                w = r_sub * math.sin(a)
                v_ring.append((ex + tx * u + nx * depth, ey + ty * u + ny * depth, emblem_z + w))
    i_b, i_f, o_b, o_f = 0, segs, 2 * segs, 3 * segs
    for i in range(segs):
        j = (i + 1) % segs
        f_ring.append((i_f + i, o_f + i, o_f + j, i_f + j))
        f_ring.append((o_b + i, o_f + i, o_f + j, o_b + j))
        f_ring.append((i_f + i, i_b + i, i_b + j, i_f + j))
        f_ring.append((o_b + i, i_b + i, i_b + j, o_b + j))
    asm.part(col, "art24.rotunda_emblem", "sign_white").add(v_ring, f_ring)
    # Stylized 'ART' cross-arc motif inside circular emblem (observed in BV1rs4y1c7fU outro & R10 banner!)
    asm.oriented_box(col, "art24.rotunda_emblem", "sign_white", ex, ey, emblem_z - 0.14, emblem_z + 0.14, 0.52, 0.08, rad - math.pi * 0.5)
    asm.oriented_box(col, "art24.rotunda_emblem", "sign_white", ex, ey, emblem_z - 0.28, emblem_z + 0.28, 0.18, 0.09, rad - math.pi * 0.5)

    if not include_fallback_glyphs:
        return

    for ch, deg in zip("艺术学院", (-94.0, -88.2, -82.4, -76.6)):
        bx, by = P.rotunda_point(R + 0.06, deg)
        yaw = math.radians(deg + 90.0)
        asm.oriented_box(col, "art24.rotunda_sign_text", "sign_white", bx, by, emblem_z - 0.48, emblem_z + 0.48, 0.88, 0.07, yaw)

    x_wall = P.NE_TOWER["x_east"]
    for cy_c, cz_c, sz in (
        (27.75, 20.80, 1.12), (27.75, 19.40, 1.12), (27.75, 18.00, 1.12),
        (26.25, 20.80, 1.12), (26.25, 19.40, 1.12), (26.25, 18.00, 1.12),
        (27.00, 16.20, 1.18), (27.00, 14.70, 1.18), (27.00, 13.20, 1.18), (27.00, 11.70, 1.18),
    ):
        hs = sz * 0.42
        asm.box(col, "art24.ne_sign_calligraphy", "sign_gold", x_wall, x_wall + 0.08, cy_c - hs, cy_c + hs, cz_c - hs, cz_c + hs)


def build_scene(include_fallback_glyphs: bool = True) -> SceneAssembler:
    """Assemble the complete standalone LS-027 Art College Shell v2."""
    asm = SceneAssembler()
    build_plinth_and_entry(asm)
    build_rotunda_se(asm)
    build_stair_tower_se(asm)
    build_central_link_e(asm)
    build_ne_signage_tower(asm)
    build_north_and_sw_wings(asm)
    build_signage_geometry(asm, include_fallback_glyphs=include_fallback_glyphs)
    return asm
