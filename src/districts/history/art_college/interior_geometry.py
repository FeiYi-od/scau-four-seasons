# SPDX-License-Identifier: GPL-3.0-only
"""Pure-Python parametric generator for the LS-027 Art College Detachable Interior Module (Round 2).

Builds ONLY photo-verified, publicly accessible interior zones in shared local coordinates:
  11_Int_1F_Entry_Foyer    — Open glazed pass-through foyer, wood-slat linear ceiling, frameless doors,
                             north wood-clad lounge threshold, south museum vestibule, west timber deck (R07/R10/R11)
  12_Int_1F_ArtMuseum      — Curved 1F Exhibition Hall inside SE Rotunda R=12.88m, north straight alcove wall,
                             curved white gypsum soffit ring, open aluminum grid ceiling, black pendants (R08/R09/R10)
  13_Int_Stair_Corridors   — SE Stairwell dog-leg U-stairs (1F-5F/Top) aligning with 3 East vertical windows,
                             2F/3F open breezeway coffered beams & EXIT signs, 3F & Top connector corridors (R01/R07)
  14_Int_3F_CostumeMuseum  — 3F Ethnic Costume Art Museum: dark red wood floor, matte charcoal twin portals,
                             freestanding raw red-brick divider, black slatted ceiling + 4-way cassette ACs,
                             perimeter frameless glass vitrines, pitched island showcase & square vitrines (R14)
  15_Int_603_ScreeningHall — Room 603 Screening/TV Studio Auditorium: raised carpeted stage with central ramp,
                             dual seamless LED screens + rear gantry, horizontal grooved timber acoustic side walls,
                             standing cabinet ACs, full-span black lighting truss + fixtures, central scissor-lift
                             ceiling projector, 4 floor monitor wedges, lectern & 96 black auditorium chairs (R09/R11-R13)

Unverified classrooms, private offices, workshops, and mechanical/restroom spaces are deliberately NOT modeled.
"""
from __future__ import annotations
import math
from typing import List, Tuple

try:
    from . import geometry as G
    from . import interior_params as IP
    from . import params as P
except ImportError:
    import geometry as G
    import interior_params as IP
    import params as P


def _add_pendant_spot(asm: G.SceneAssembler, col: str, name: str, cx: float, cy: float, z_top: float, drop: float = 0.34) -> None:
    """Black cylindrical museum pendant spotlight hanging from open grid ceiling (R08 a06_wushan2026/00 & 02)."""
    asm.cylinder_z(col, f"{name}_stem", "int_skirting_dark", cx, cy, z_top - drop, z_top, 0.014, sides=8)
    asm.cylinder_z(col, f"{name}_body", "int_skirting_dark", cx, cy, z_top - drop - 0.24, z_top - drop, 0.095, sides=14)
    asm.cylinder_z(col, f"{name}_lens", "int_light_warm", cx, cy, z_top - drop - 0.248, z_top - drop - 0.232, 0.076, sides=12)


def _add_cassette_ac(asm: G.SceneAssembler, col: str, name: str, cx: float, cy: float, z_ceil: float) -> None:
    """Exposed ceiling-mounted 4-way white cassette AC unit observed in 3F Costume Museum (R14 01 & 03)."""
    asm.box(col, f"{name}_plenum", "mullion_dark", cx - 0.38, cx + 0.38, cy - 0.38, cy + 0.38, z_ceil - 0.34, z_ceil)
    asm.box(col, f"{name}_panel", "ac_unit_white", cx - 0.48, cx + 0.48, cy - 0.48, cy + 0.48, z_ceil - 0.40, z_ceil - 0.32)
    # 4 air-slot louvers on underside
    for dx in (-0.34, 0.34):
        asm.box(col, f"{name}_louvers", "int_skirting_dark", cx + dx - 0.03, cx + dx + 0.03, cy - 0.30, cy + 0.30, z_ceil - 0.408, z_ceil - 0.395)
    for dy in (-0.34, 0.34):
        asm.box(col, f"{name}_louvers", "int_skirting_dark", cx - 0.30, cx + 0.30, cy + dy - 0.03, cy + dy + 0.03, z_ceil - 0.408, z_ceil - 0.395)


def build_1f_entry_foyer(asm: G.SceneAssembler) -> None:
    """11_Int_1F_Entry_Foyer: Open glazed East-West pass-through foyer, wood-slat ceiling & atrium deck (R07/R10/R11)."""
    col = "11_Int_1F_Entry_Foyer"
    cl = P.CENTRAL_LINK
    x0, x1 = cl["x0"], cl["x1"]
    y0, y1 = cl["y0"] + 0.16, cl["y1"] - 0.16
    zf = P.Z_PODIUM + 0.01          # 0.85m (1cm above podium -> zero Z-fighting)
    zc = P.Z_F1_TOP - 0.28          # 4.52m underside of portico slab
    z_slat_bot = zc - 0.18          # 4.34m bottom of warm wood-slat linear baffle ceiling (R07 zafu_01!)

    # Light-grey polished foyer tile floor spanning East portico to West atrium edge
    asm.box(col, "art24_int.foyer_floor", "int_museum_floor", x0 + 0.04, x1 - 0.04, y0, y1, zf - 0.015, zf)

    # Warm wood-slat linear baffle ceiling running North-South across entire 1F foyer (verified directly in R07 zafu_01!)
    slat_y = y0 + 0.15
    while slat_y < y1 - 0.12:
        asm.box(col, "art24_int.foyer_wood_slats", "int_wood_slat", x0 + 0.40, x1 - 1.15, slat_y, slat_y + 0.06, z_slat_bot, zc - 0.02)
        slat_y += 0.18
    # Slim recessed linear LED light bars between wood slats
    for lx in (x0 + 2.20, x0 + 5.20, x0 + 8.20):
        asm.box(col, "art24_int.foyer_led_strips", "int_light_warm", lx - 0.04, lx + 0.04, y0 + 1.20, y1 - 1.20, z_slat_bot - 0.008, z_slat_bot + 0.02)

    # Central Glazed Pass-Through Screen Wall at x = 8.90 (4 tall bronze-framed glass bays + openable center double doors!)
    # Verified in R07 zafu_01: lets visitors see & walk straight through to the West Courtyard trees!
    xg = 8.90
    g_y0, g_y1 = y0 + 1.80, y1 - 1.80  # spans y = 3.56 .. 14.75 (~11.2m wide glazed breezeway wall)
    door_y0, door_y1 = 7.75, 10.55     # 2.80m wide central double glass entrance doorway (open clear passage!)
    z_transom = zf + 2.65
    # Dark bronze top header & transom frame
    asm.box(col, "art24_int.foyer_glass_frame", "mullion_dark", xg - 0.06, xg + 0.06, g_y0, g_y1, z_slat_bot - 0.10, z_slat_bot)
    asm.box(col, "art24_int.foyer_glass_frame", "mullion_dark", xg - 0.06, xg + 0.06, g_y0, g_y1, z_transom - 0.04, z_transom + 0.04)
    # Transom clear glass across full width
    asm.box(col, "art24_int.foyer_glass_panes", "glass_clear", xg - 0.01, xg + 0.01, g_y0 + 0.06, g_y1 - 0.06, z_transom + 0.04, z_slat_bot - 0.10)
    # Fixed sidelight glass panels left & right of central double doors
    for sy0, sy1 in ((g_y0, door_y0), (door_y1, g_y1)):
        asm.box(col, "art24_int.foyer_glass_frame", "mullion_dark", xg - 0.06, xg + 0.06, sy0, sy1, zf, zf + 0.10)
        asm.box(col, "art24_int.foyer_glass_panes", "glass_clear", xg - 0.01, xg + 0.01, sy0 + 0.05, sy1 - 0.05, zf + 0.10, z_transom - 0.04)
        for fy in (sy0, (sy0 + sy1) * 0.5, sy1):
            asm.box(col, "art24_int.foyer_glass_frame", "mullion_dark", xg - 0.06, xg + 0.06, fy - 0.045, fy + 0.045, zf, z_slat_bot)
    # Pair of frameless glass entry doors propped slightly open inward (55 deg) with tall stainless H-handles (R10 03.png!)
    door_w = (door_y1 - door_y0) * 0.5 - 0.04
    for side, hinge_y, yaw in (("s", door_y0 + 0.02, -0.95), ("n", door_y1 - 0.02, 0.95)):
        # Door leaf swings westward (-X) into foyer
        dx = -math.sin(abs(yaw)) * door_w * 0.5
        dy = (math.cos(abs(yaw)) if side == "s" else -math.cos(abs(yaw))) * door_w * 0.5
        cx_d = xg + dx
        cy_d = hinge_y + dy
        ang = (math.pi * 0.5 + abs(yaw)) if side == "s" else (math.pi * 0.5 - abs(yaw))
        asm.oriented_box(col, "art24_int.foyer_glass_doors", "glass_clear", cx_d, cy_d, zf + 0.02, z_transom - 0.06, door_w, 0.018, ang)
        # Tall vertical stainless steel tubular H-pull handle (R10 a02_anniv2024/03.png!)
        hx = xg + dx * 1.65
        hy = hinge_y + dy * 1.65
        asm.cylinder_z(col, "art24_int.foyer_door_handles", "metal_silver", hx, hy, zf + 0.72, zf + 1.82, 0.018, sides=10)

    # South doorway frame into Stairwell & 1F Art Museum vestibule (y = 1.75, x = 6.20..9.40 — matches Shell v2 cutout!)
    asm.box(col, "art24_int.foyer_south_portal", "mullion_dark", 6.14, 6.24, y0 - 0.10, y0 + 0.14, zf, zf + 2.82)
    asm.box(col, "art24_int.foyer_south_portal", "mullion_dark", 9.36, 9.46, y0 - 0.10, y0 + 0.14, zf, zf + 2.82)
    asm.box(col, "art24_int.foyer_south_portal", "mullion_dark", 6.14, 9.46, y0 - 0.10, y0 + 0.14, zf + 2.74, zf + 2.84)
    # Green illuminated EXIT sign above south vestibule doorway
    asm.box(col, "art24_int.foyer_exit_sign", "int_exit_green", 7.55, 8.05, y0 + 0.08, y0 + 0.15, zf + 2.92, zf + 3.12)

    # North Lounge / "教工之家" entrance vestibule threshold (verified R10 a02_anniv2024/03.png: warm wood paneling + lit alcove!)
    ny_w = y1 - 0.02
    asm.box(col, "art24_int.foyer_north_woodwall", "int_wood_slat", 5.80, 10.60, ny_w - 0.14, ny_w, zf, z_slat_bot)
    asm.box(col, "art24_int.foyer_north_alcove", "int_plaster_white", 7.20, 9.20, ny_w - 0.18, ny_w - 0.12, zf + 0.02, zf + 2.95)
    # Closed opaque timber door to unverified North Wing staff rooms (respecting boundary!)
    asm.box(col, "art24_int.foyer_north_sealed_door", "int_door_sealed", 6.05, 7.05, ny_w - 0.18, ny_w - 0.10, zf, zf + 2.25)
    # Wooden brochure rack & warm bench inside foyer (R10 a02_anniv2024/03.png!)
    asm.box(col, "art24_int.foyer_rack", "int_wood_slat", 7.35, 7.75, ny_w - 0.56, ny_w - 0.22, zf, zf + 1.38)
    asm.box(col, "art24_int.foyer_bench", "int_wood_deck", 5.20, 7.40, 4.20, 4.78, zf + 0.38, zf + 0.45)
    for bx in (5.35, 7.25):
        asm.box(col, "art24_int.foyer_bench_legs", "mullion_dark", bx - 0.04, bx + 0.04, 4.24, 4.74, zf, zf + 0.38)

    # Warm timber deck strip transitioning from foyer west edge into West Courtyard ("一楼中庭", verified R10 03.png!)
    z_deck = P.WEST_COURTYARD["z_top"] + 0.02
    asm.box(col, "art24_int.atrium_wood_deck", "int_wood_deck", x0 - 3.60, x0 - 1.14, 3.20, 14.80, z_deck - 0.04, z_deck + 0.02)
    # Pair of low rectangular courtyard planters with neat clipped foliage border (visible through glass in R07 zafu_01!)
    for py0, py1 in ((3.60, 6.20), (11.80, 14.40)):
        asm.box(col, "art24_int.atrium_planters", "terracotta_dark", x0 - 3.30, x0 - 2.35, py0, py1, z_deck, z_deck + 0.56)
        asm.box(col, "art24_int.atrium_planter_soil", "int_plenum_brown", x0 - 3.22, x0 - 2.43, py0 + 0.08, py1 - 0.08, z_deck + 0.46, z_deck + 0.52)
        asm.box(col, "art24_int.atrium_planter_hedge", "int_planter_foliage", x0 - 3.16, x0 - 2.49, py0 + 0.14, py1 - 0.14, z_deck + 0.52, z_deck + 1.08)


def build_1f_art_museum(asm: G.SceneAssembler) -> None:
    """12_Int_1F_ArtMuseum: Curved 1F Exhibition Hall inside SE Rotunda R_wall=12.88m (verified R08/R09/R10!)."""
    col = "12_Int_1F_ArtMuseum"
    m = IP.MUSEUM_1F
    cx, cy, rw = m["cx"], m["cy"], m["r_wall"]
    a_lo, a_hi = m["arc_end_deg"], m["arc_start_deg"]  # -142 deg .. +56 deg
    zf = m["z_floor"]       # 0.85m
    zs = m["z_soffit"]      # 4.00m
    zg = m["z_grid"]        # 4.14m
    zp = m["z_plenum"]      # 4.66m
    wx = m["west_x"]        # 0.10m
    ny = m["north_y"]       # -4.90m

    # Helper: closed gallery floor polygon clipped west at wx and north at ny
    def _gallery_poly(r: float, segs: int = 44) -> List[Tuple[float, float]]:
        pts: List[Tuple[float, float]] = []
        # Walk CCW from SW intersection up to NE intersection with y=ny
        dy_n = min(r * 0.98, max(-r * 0.98, ny - cy))
        a_n = math.degrees(math.asin(dy_n / r))
        # SW point where x = wx
        dx_w = max(-r * 0.98, wx - cx)
        a_s = -180.0 + math.degrees(math.acos(-dx_w / r))
        a_start_loc = max(a_lo, a_s)
        a_end_loc = min(a_hi, a_n)
        for i in range(segs + 1):
            ang = math.radians(a_start_loc + (a_end_loc - a_start_loc) * i / segs)
            pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
        if math.hypot(wx - pts[-1][0], ny - pts[-1][1]) > 1e-3:
            pts.append((wx, ny))
        if math.hypot(wx - pts[0][0], pts[0][1] - pts[-1][1]) > 1e-3 and abs(wx - pts[0][0]) > 1e-3:
            pts.append((wx, pts[0][1]))
        return pts

    poly_floor = _gallery_poly(rw + 0.04, segs=44)
    # Light cool-grey large-format porcelain/terrazzo floor & dark ceiling plenum above grid (R08 a06_wushan2026/02!)
    asm.prism(col, "art24_int.museum1f_floor", "int_museum_floor", poly_floor, zf - 0.02, zf)
    asm.prism(col, "art24_int.museum1f_plenum", "int_plenum_brown", poly_floor, zp - 0.04, zp)

    # Signature continuous curved matte light-grey exhibition wall (R_in = 12.88m, ~25m unbroken arc length!)
    asm.arc_shell(col, "art24_int.museum1f_curved_wall", "int_museum_wall", cx, cy, rw, rw + 0.14, a_lo, a_hi, zf, zp, segs=56)
    # Crisp 12cm dark charcoal baseboard skirting around entire curved wall (R08 a06_wushan2026/02!)
    asm.arc_shell(col, "art24_int.museum1f_skirting", "int_skirting_dark", cx, cy, rw - 0.02, rw + 0.01, a_lo, a_hi, zf, zf + 0.12, segs=56)
    # Periodic flush white electrical wall outlets near baseboard (visible every ~2.2m in R08 a06_wushan2026/02!)
    for deg in range(-125, 42, 11):
        ox, oy = P.rotunda_point(rw - 0.025, deg)
        asm.oriented_box(col, "art24_int.museum1f_outlets", "int_plaster_white", ox, oy, zf + 0.24, zf + 0.34, 0.09, 0.03, math.radians(deg + 90.0))

    # Neutral long curved gallery scroll frame along SE curved wall (represents the 20m exhibition mounting geometry without copying art)
    asm.arc_shell(col, "art24_int.museum1f_scroll_frame", "int_wood_slat", cx, cy, rw - 0.05, rw - 0.01, -98.0, -8.0, zf + 1.12, zf + 2.18, segs=28)
    asm.arc_shell(col, "art24_int.museum1f_scroll_canvas", "int_scroll_paper", cx, cy, rw - 0.06, rw - 0.04, -97.4, -8.6, zf + 1.18, zf + 2.12, segs=28)

    # West straight gallery wall (x = 0.10) & North straight exhibition wall with recessed 5-scroll alcove (R08 00.jpg!)
    # North wall has entrance doorway portal at x = 5.40..8.60 connecting straight to 1F Stairwell/Foyer Vestibule!
    asm.box(col, "art24_int.museum1f_west_wall", "int_museum_wall", wx - 0.14, wx, -22.20, ny, zf, zp)
    asm.box(col, "art24_int.museum1f_skirting", "int_skirting_dark", wx, wx + 0.02, -22.20, ny, zf, zf + 0.12)
    # North wall left of entry (x = 0.10 .. 5.40) and right of entry (x = 8.60 .. 15.60) + header above doorway
    asm.box(col, "art24_int.museum1f_north_wall", "int_museum_wall", wx, 5.40, ny, ny + 0.24, zf, zp)
    asm.box(col, "art24_int.museum1f_north_wall", "int_museum_wall", 5.40, 8.60, ny, ny + 0.24, zf + 2.80, zp)
    # Recessed exhibition alcove bay on East-North wall (x = 9.00 .. 14.80, recessed 0.45m per R08 a06_wushan2026/00.jpg!)
    asm.box(col, "art24_int.museum1f_alcove_back", "int_museum_wall", 8.60, 15.80, ny + 0.40, ny + 0.56, zf, zp)
    asm.box(col, "art24_int.museum1f_alcove_cheeks", "int_museum_wall", 8.60, 9.15, ny - 0.04, ny + 0.42, zf, zp)
    asm.box(col, "art24_int.museum1f_alcove_cheeks", "int_museum_wall", 14.60, 15.60, ny - 0.04, ny + 0.42, zf, zp)
    asm.box(col, "art24_int.museum1f_alcove_header", "int_museum_wall", 9.15, 14.60, ny - 0.04, ny + 0.42, zf + 2.86, zp)
    # Raised low display plinth & 5 neutral hanging vertical scroll panels inside North alcove (R08 00.jpg!)
    asm.box(col, "art24_int.museum1f_alcove_plinth", "int_museum_wall", 9.15, 14.60, ny + 0.02, ny + 0.40, zf, zf + 0.18)
    asm.box(col, "art24_int.museum1f_skirting", "int_skirting_dark", 9.15, 14.60, ny, ny + 0.03, zf, zf + 0.12)
    for i in range(5):
        sx = 9.70 + i * 1.08
        asm.box(col, "art24_int.museum1f_scrolls", "int_scroll_paper", sx - 0.34, sx + 0.34, ny + 0.34, ny + 0.38, zf + 0.68, zf + 2.52)
        asm.box(col, "art24_int.museum1f_scroll_rods", "int_skirting_dark", sx - 0.38, sx + 0.38, ny + 0.32, ny + 0.38, zf + 0.64, zf + 0.69)
        asm.box(col, "art24_int.museum1f_scroll_rods", "int_skirting_dark", sx - 0.38, sx + 0.38, ny + 0.32, ny + 0.38, zf + 2.51, zf + 2.56)

    # Glass entrance portal frame at x = 5.40..8.60, y = ny (matches R10 a02_anniv2024/08 middle-right!)
    asm.box(col, "art24_int.museum1f_entry_frame", "mullion_dark", 5.36, 5.46, ny - 0.06, ny + 0.28, zf, zf + 2.82)
    asm.box(col, "art24_int.museum1f_entry_frame", "mullion_dark", 8.54, 8.64, ny - 0.06, ny + 0.28, zf, zf + 2.82)
    asm.box(col, "art24_int.museum1f_entry_frame", "mullion_dark", 5.36, 8.64, ny - 0.06, ny + 0.28, zf + 2.74, zf + 2.82)
    # Seamless floor threshold & vestibule transition connecting Stairwell landing (y=-4.24) to 1F Art Museum (y=-4.90)
    asm.box(col, "art24_int.museum1f_threshold", "int_museum_floor", 5.40, 8.60, ny, -4.22, zf - 0.02, zf)
    asm.box(col, "art24_int.museum1f_vestibule_walls", "int_museum_wall", 5.24, 5.40, ny, -4.22, zf, zp)
    asm.box(col, "art24_int.museum1f_vestibule_walls", "int_museum_wall", 8.60, 8.76, ny, -4.22, zf, zp)

    # Curved white gypsum drop-soffit ring + recessed continuous linear wall-wash cove (R08 a06_wushan2026/02!)
    r_sof_in = m["r_soffit_in"]  # 11.45m
    asm.arc_shell(col, "art24_int.museum1f_soffit_ring", "int_plaster_white", cx, cy, r_sof_in, rw - 0.22, a_lo, a_hi, zs, zs + 0.14, segs=48)
    asm.arc_shell(col, "art24_int.museum1f_cove_light", "int_light_cool", cx, cy, rw - 0.22, rw - 0.06, a_lo + 4.0, a_hi - 4.0, zs + 0.12, zs + 0.16, segs=36)

    # Central suspended open aluminum ceiling grid (~1.15m x 1.15m modules, verified R08 a06_wushan2026/00 & 02!)
    grid_step = 1.25
    # E-W grid bars clipped cleanly inside r_sof_in - 0.15 and east of wx + 0.30, south of ny - 0.30
    gy = -25.0
    while gy < ny - 0.35:
        dy = gy - cy
        if abs(dy) < r_sof_in - 0.25:
            half_x = math.sqrt((r_sof_in - 0.25) ** 2 - dy * dy)
            gx0 = max(wx + 0.25, cx - half_x)
            gx1 = cx + half_x
            if gx1 - gx0 > 0.6:
                asm.box(col, "art24_int.museum1f_ceil_grid", "int_museum_grid", gx0, gx1, gy - 0.025, gy + 0.025, zg, zg + 0.07)
        gy += grid_step
    gx = wx + 0.50
    while gx < cx + r_sof_in - 0.35:
        dx = gx - cx
        if abs(dx) < r_sof_in - 0.25:
            half_y = math.sqrt((r_sof_in - 0.25) ** 2 - dx * dx)
            gy0 = cy - half_y
            gy1 = min(ny - 0.25, cy + half_y)
            if gy1 - gy0 > 0.6:
                asm.box(col, "art24_int.museum1f_ceil_grid", "int_museum_grid", gx - 0.025, gx + 0.025, gy0, gy1, zg, zg + 0.07)
        gx += grid_step

    # Overhead tan/brown rectangular HVAC supply ducting visible above the open grid (R08 02.jpg!)
    asm.box(col, "art24_int.museum1f_ducts", "int_plenum_brown", 2.0, 14.2, -14.8, -14.1, zg + 0.14, zg + 0.44)
    asm.box(col, "art24_int.museum1f_ducts", "int_plenum_brown", 7.4, 8.1, -22.5, -7.2, zg + 0.14, zg + 0.44)

    # Hanging black cylindrical pendant spotlights, black track rails & LED panels across the grid (R08!)
    for ty in (-9.5, -13.5, -17.5, -21.5):
        dy = ty - cy
        if abs(dy) < r_sof_in - 1.2:
            hx = math.sqrt((r_sof_in - 1.2) ** 2 - dy * dy)
            asm.box(col, "art24_int.museum1f_tracks", "int_skirting_dark", max(wx + 0.8, cx - hx), cx + hx, ty - 0.025, ty + 0.025, zg - 0.06, zg)
    for px in (2.5, 5.0, 7.5, 10.0, 12.5, 15.0):
        for py in (-8.0, -11.0, -14.0, -17.0, -20.0, -23.0):
            if math.hypot(px - cx, py - cy) < r_sof_in - 0.70:
                _add_pendant_spot(asm, col, "art24_int.museum1f_pendants", px, py, zg, drop=0.34)
                if (int(round(px)) + int(round(py))) % 2 == 0:
                    asm.box(col, "art24_int.museum1f_led_panels", "int_light_cool", px + 0.35, px + 0.85, py + 0.35, py + 0.65, zg + 0.06, zg + 0.10)

    # Minimal museum movable display plinths / gallery bench (permanent architectural furniture only)
    asm.box(col, "art24_int.museum1f_bench", "int_museum_wall", 6.20, 9.20, -15.60, -14.90, zf, zf + 0.44)
    asm.box(col, "art24_int.museum1f_bench_base", "int_skirting_dark", 6.32, 9.08, -15.52, -14.98, zf, zf + 0.08)


def _add_stair_flight(
    asm: G.SceneAssembler,
    col: str,
    prefix: str,
    x_start: float,
    x_end: float,
    y0: float,
    y1: float,
    z0: float,
    z1: float,
    steps: int = 12,
    rail_side: str = "both",
) -> None:
    """Walkable solid granite stair flight with waist slab & dark metal handrails."""
    dx = (x_end - x_start) / steps
    dz = (z1 - z0) / steps
    for i in range(steps):
        xa = x_start + i * dx
        xb = x_start + (i + 1) * dx
        lx0, lx1 = min(xa, xb), max(xa, xb)
        zt = z0 + (i + 1) * dz
        zb = max(z0 - 0.18, z0 + i * dz - 0.16)
        asm.box(col, f"{prefix}_steps", "int_stair_granite", lx0, lx1, y0, y1, zb, zt)
    # Sleek true 3D slanted steel handrail + mid-rail + vertical balusters (fixes Pass 1 stepped-block P0-03!)
    ys = []
    if rail_side in ("south", "both"):
        ys.append(y0 + 0.05)
    if rail_side in ("north", "both"):
        ys.append(y1 - 0.05)
    for ry in ys:
        asm.beam(col, f"{prefix}_rail", "mullion_dark", (x_start, ry, z0 + 0.98), (x_end, ry, z1 + 0.98), 0.045, 0.045)
        asm.beam(col, f"{prefix}_rail", "mullion_dark", (x_start, ry, z0 + 0.56), (x_end, ry, z1 + 0.56), 0.025, 0.025)
        for k in range(5):
            t = k / 4.0
            px = x_start + (x_end - x_start) * t
            pz = z0 + (z1 - z0) * t
            asm.box(col, f"{prefix}_rail_posts", "mullion_dark", px - 0.016, px + 0.016, ry - 0.016, ry + 0.016, pz, pz + 0.98)


def build_stair_and_corridors(asm: G.SceneAssembler) -> None:
    """13_Int_Stair_Corridors: SE Stairwell dog-leg U-stairs (1F-5F), 2F/3F breezeway detail, & 3F/5F museum/603 corridors."""
    col = "13_Int_Stair_Corridors"
    st = P.STAIR_TOWER
    wt = st["wall_t"]
    ix0, ix1 = st["x0"] + wt + 0.02, st["x1"] - wt - 0.02  # 4.76 .. 15.13 (10.37m E-W interior)
    iy0, iy1 = st["y0"] + wt + 0.02, st["y1"] - wt - 0.02  # -4.24 .. +1.39 (5.63m N-S interior)

    # Interior white plaster wall liners on stairwell interior (kept 1cm clear of outer shell)
    # Dog-leg U-stair occupies East side (x = 9.50 .. 15.10), Elevator + Lobby Vestibule occupies West side (x = 4.76 .. 9.50)!
    # That puts the intermediate half-landings at x = 13.60..15.10, DIRECTLY illuminated by the 3 East vertical stairwell windows!
    floor_zs = [P.Z_PODIUM, P.Z_F1_TOP, P.Z_F2_TOP, P.Z_F3_TOP, P.Z_F4_TOP]
    for f_idx, zf in enumerate(floor_zs):
        # Main landing slab spanning vestibule & stair landing west end (x = 4.76 .. 9.60)
        asm.box(col, f"art24_int.stair_landing_{f_idx+1}f", "int_stair_granite", ix0, 9.65, iy0, iy1, zf - 0.16, zf + 0.01)
        # Ceiling light bar over each landing vestibule
        if f_idx < len(floor_zs) - 1:
            z_next = floor_zs[f_idx + 1]
            asm.box(col, f"art24_int.stair_lights", "int_light_cool", 6.50, 8.20, -1.80, -1.55, z_next - 0.20, z_next - 0.16)

            # Half-landing on East wall right beside the frosted vertical window!
            z_mid = (zf + z_next) * 0.5
            asm.box(col, f"art24_int.stair_half_landing_{f_idx+1}f", "int_stair_granite", 13.55, ix1, iy0, iy1, z_mid - 0.16, z_mid)
            # Lower run (going East along South side y = -4.18 .. -1.65)
            _add_stair_flight(asm, col, f"art24_int.stair_run_a_{f_idx+1}f", 9.65, 13.55, -4.18, -1.65, zf + 0.01, z_mid, steps=12, rail_side="north")
            # Upper run (returning West along North side y = -1.20 .. +1.34)
            _add_stair_flight(asm, col, f"art24_int.stair_run_b_{f_idx+1}f", 13.55, 9.65, -1.20, 1.34, z_mid, z_next + 0.01, steps=12, rail_side="south")
            # Landing safety guardrail along open stair well edge
            asm.box(col, "art24_int.stair_guardrail", "mullion_dark", 9.60, 9.66, -1.65, -1.20, zf, zf + 1.05)

        # Passenger elevator bay enclosure along West stairwell wall (x = 4.76 .. 5.20, y = -1.40 .. +0.75) — brushed steel elevator doors
        asm.box(col, "art24_int.elevator_frame", "mullion_dark", ix0, ix0 + 0.14, -1.35, 0.70, zf + 0.01, zf + 2.30)
        asm.box(col, "art24_int.elevator_doors", "metal_silver", ix0 + 0.02, ix0 + 0.08, -1.20, -0.34, zf + 0.02, zf + 2.18)
        asm.box(col, "art24_int.elevator_doors", "metal_silver", ix0 + 0.02, ix0 + 0.08, -0.31, 0.55, zf + 0.02, zf + 2.18)

    # Interior white plaster stairwell wall liners on West/North/South/East sides (brightens stairwell cleanly!)
    asm.box(col, "art24_int.stair_liner_w", "int_plaster_white", ix0 - 0.01, ix0 + 0.01, iy0 + 0.02, iy1 - 0.02, P.Z_PODIUM, P.Z_STAIR_TOP - 0.65)
    # Top stairwell ceiling & overhead skylight/lighting fixture above 5F landing
    asm.box(col, "art24_int.stair_top_ceil", "int_plaster_white", ix0, ix1, iy0, iy1, P.Z_STAIR_TOP - 0.65, P.Z_STAIR_TOP - 0.56)
    asm.box(col, "art24_int.stair_lights", "int_light_cool", 7.00, 11.50, -2.00, -1.40, P.Z_STAIR_TOP - 0.70, P.Z_STAIR_TOP - 0.65)

    # --- 2F & 3F Central Link Open Breezeway Interior Finishes (exposed white coffered beams, round downlights, EXIT signs per R07!) ---
    cl = P.CENTRAL_LINK
    for tag, zf, zc in (("2f", P.Z_F1_TOP, P.Z_F2_TOP), ("3f", P.Z_F2_TOP, P.Z_F3_TOP)):
        # Light tiled walkway finish on open breezeway deck
        asm.box(col, f"art24_int.breezeway_{tag}_tile", "int_museum_floor", cl["x0"] + 0.28, cl["x1"] - 0.28, cl["y0"] + 0.04, cl["y1"] - 0.04, zf + 0.19, zf + 0.215)
        # Exposed white structural concrete cross-beams & longitudinal beams (verified directly in R07 zafu_01!)
        for by in (3.50, 6.15, 9.15, 12.15, 14.80):
            asm.box(col, f"art24_int.breezeway_{tag}_beams", "int_plaster_white", cl["x0"] + 0.20, cl["x1"] - 0.20, by - 0.18, by + 0.18, zc - 0.62, zc - 0.26)
        for bx in (cl["x0"] + 2.20, cl["x1"] - 2.20):
            asm.box(col, f"art24_int.breezeway_{tag}_beams", "int_plaster_white", bx - 0.16, bx + 0.16, cl["y0"] + 0.10, cl["y1"] - 0.10, zc - 0.52, zc - 0.26)
        # Recessed round ceiling downlights inside coffers (visible in R07 zafu_01!)
        for ly in (4.80, 7.65, 10.65, 13.50):
            for lx in (cl["x0"] + 3.20, cl["x1"] - 3.20):
                asm.cylinder_z(col, f"art24_int.breezeway_{tag}_downlights", "int_light_warm", lx, ly, zc - 0.29, zc - 0.25, 0.10, sides=12)
        # South stairwell doorway frame + green EXIT sign (observed top-left of R07 zafu_01!)
        asm.box(col, f"art24_int.breezeway_{tag}_s_frame", "mullion_dark", 6.16, 6.24, cl["y0"], cl["y0"] + 0.16, zf + 0.20, zf + 2.66)
        asm.box(col, f"art24_int.breezeway_{tag}_s_frame", "mullion_dark", 9.36, 9.44, cl["y0"], cl["y0"] + 0.16, zf + 0.20, zf + 2.66)
        asm.box(col, f"art24_int.breezeway_{tag}_s_frame", "mullion_dark", 6.16, 9.44, cl["y0"], cl["y0"] + 0.16, zf + 2.58, zf + 2.66)
        asm.box(col, f"art24_int.breezeway_{tag}_exit", "int_exit_green", 7.55, 8.05, cl["y0"] + 0.08, cl["y0"] + 0.16, zf + 2.74, zf + 2.94)
        # Closed opaque North corridor door leading to unverified North Wing classrooms (explicit boundary)
        asm.box(col, f"art24_int.breezeway_{tag}_n_door", "int_door_sealed", 7.00, 8.80, cl["y1"] - 0.16, cl["y1"], zf + 0.20, zf + 2.55)

    # --- 3F & 5F Public Connector Corridors (Stairwell South Portal -> SW Wing 3F Costume Museum & 5F Room 603!) ---
    # Sits strictly inside the hollow NW Rotunda corridor pocket (x = 0.70..7.70, y = -7.45..-4.60)
    for tag, zf, zc, dest_x in (("3f_museum", P.Z_F2_TOP, P.Z_F3_TOP, IP.COSTUME_3F["x1"]),
                                ("5f_603", P.Z_F4_TOP, P.Z_SW_WING_ROOF - 0.18, IP.STUDIO_603["x1"])):
        cx0 = dest_x - 0.02
        cx1 = 7.72
        cy0, cy1 = -7.45, -4.58
        asm.box(col, f"art24_int.conn_{tag}_floor", "int_stair_granite", cx0, cx1, cy0, cy1, zf - 0.02, zf + 0.02)
        asm.box(col, f"art24_int.conn_{tag}_ceil", "int_plaster_white", cx0, cx1, cy0, cy1, zc - 0.22, zc - 0.12)
        # South wall & East wall enclosing connector corridor cleanly (North wall is Shell v2 + Stair Tower south wall!)
        asm.box(col, f"art24_int.conn_{tag}_walls", "int_plaster_white", cx0, cx1, cy0, cy0 + 0.16, zf, zc - 0.12)
        asm.box(col, f"art24_int.conn_{tag}_walls", "int_plaster_white", cx1 - 0.16, cx1, cy0, cy1, zf, zc - 0.12)
        asm.box(col, f"art24_int.conn_{tag}_walls", "int_plaster_white", cx0, 4.95, cy1 - 0.16, cy1, zf, zc - 0.12)
        # Ceiling linear light strips along connector corridor
        for lx in (cx0 + 1.4, (cx0 + cx1) * 0.5, cx1 - 1.4):
            asm.box(col, f"art24_int.conn_{tag}_lights", "int_light_cool", lx - 0.55, lx + 0.55, -6.15, -5.90, zc - 0.24, zc - 0.21)


def build_3f_costume_museum(asm: G.SceneAssembler) -> None:
    """14_Int_3F_CostumeMuseum: 3F Ethnic Costume Art Museum (verified directly by 4 official 4K-6K photos R14!)."""
    col = "14_Int_3F_CostumeMuseum"
    cm = IP.COSTUME_3F
    x0, x1 = cm["x0"], cm["x1"]         # -11.40 .. +0.70 (12.10m E-W)
    y0, y1 = cm["y0"], cm["y1"]         # -18.60 .. -4.90 (13.70m N-S)
    zf = cm["z_floor"]                  # 8.72m
    zb = cm["z_baffle"]                 # 11.88m
    zc = cm["z_ceil"]                   # 12.42m
    dx = cm["divider_x"]                # -5.30m (twin-portal matte charcoal divider wall!)

    # Signature deep reddish-mahogany hardwood plank floor (R14 costume_museum_01/03/05/07!)
    asm.box(col, "art24_int.costume_floor", "int_costume_wood_floor", x0, x1, y0, y1, zf - 0.03, zf)
    # Matte charcoal dark structural ceiling slab above slatted baffles
    asm.box(col, "art24_int.costume_ceil", "int_charcoal_wall", x0, x1, y0, y1, zc - 0.06, zc)

    # Matte charcoal perimeter outer walls (leaving East entrance doorway open at y = entry_y0..entry_y1!)
    wt = 0.16
    asm.box(col, "art24_int.costume_walls", "int_charcoal_wall", x0, x0 + wt, y0, y1, zf, zc)
    asm.box(col, "art24_int.costume_walls", "int_charcoal_wall", x0, x1, y0, y0 + wt, zf, zc)
    asm.box(col, "art24_int.costume_walls", "int_charcoal_wall", x0, x1, y1 - wt, y1, zf, zc)
    asm.box(col, "art24_int.costume_walls", "int_charcoal_wall", x1 - wt, x1, y0, cm["entry_y0"], zf, zc)
    asm.box(col, "art24_int.costume_walls", "int_charcoal_wall", x1 - wt, x1, cm["entry_y1"], y1, zf, zc)
    asm.box(col, "art24_int.costume_walls", "int_charcoal_wall", x1 - wt, x1, cm["entry_y0"], cm["entry_y1"], zf + 2.55, zc)

    # Signature Twin-Portal Matte Charcoal Partition Wall dividing East Hall & West Hall (verified R14 costume_museum_07!)
    # Features two tall clean rectangular passage portals separated by a slim vertical dark pier!
    asm.box(col, "art24_int.costume_portals", "int_charcoal_wall", dx - 0.14, dx + 0.14, y0 + wt, -14.20, zf, zc)
    asm.box(col, "art24_int.costume_portals", "int_charcoal_wall", dx - 0.14, dx + 0.14, -12.00, -11.55, zf, zc)  # center narrow pier!
    asm.box(col, "art24_int.costume_portals", "int_charcoal_wall", dx - 0.14, dx + 0.14, -9.35, y1 - wt, zf, zc)
    asm.box(col, "art24_int.costume_portals", "int_charcoal_wall", dx - 0.14, dx + 0.14, -14.20, -9.35, zf + 2.75, zc)

    # Signature Freestanding Raw Terracotta Red-Brick Accent Divider Wall visible through twin portal (R14 costume_museum_07!)
    asm.box(col, "art24_int.costume_brick_wall", "int_red_brick_accent", -8.35, -7.95, -13.90, -10.50, zf, zf + 2.55)
    # Dark lacquered Chinese museum credenza cabinets beside portal & brick wall (R14 07.jpg!)
    asm.box(col, "art24_int.costume_cabinets", "int_cabinet_darkwood", -5.05, -4.45, -11.20, -9.55, zf, zf + 0.92)
    asm.box(col, "art24_int.costume_cabinets", "int_cabinet_darkwood", -7.95, -7.45, -13.10, -11.65, zf, zf + 0.88)

    # Horizontal Black Slatted Baffle Ceiling Strips + Exposed 4-Way White Cassette AC Units (verified R14 01/03/05/07!)
    for bay_x0, bay_x1 in ((x0 + 0.40, dx - 0.30), (dx + 0.30, x1 - 0.40)):
        # Slatted baffle bands along perimeter & central zones (leaving center AC bays clear)
        for band_y0, band_y1 in ((y0 + 0.35, y0 + 3.20), (y1 - 3.20, y1 - 0.35)):
            by = band_y0
            while by < band_y1:
                asm.box(col, "art24_int.costume_baffles", "int_charcoal_wall", bay_x0, bay_x1, by, by + 0.045, zb, zb + 0.14)
                by += 0.13
        # Exposed white 4-way ceiling cassette AC unit in center of each gallery hall (R14 01 & 03!)
        _add_cassette_ac(asm, col, "art24_int.costume_ac", (bay_x0 + bay_x1) * 0.5, (y0 + y1) * 0.5, zc)
        # Black track-lighting rails + warm spotlights illuminating perimeter vitrines
        for ty in (y0 + 1.35, y1 - 1.35):
            asm.box(col, "art24_int.costume_tracks", "int_truss_black", bay_x0, bay_x1, ty - 0.02, ty + 0.02, zc - 0.24, zc - 0.20)
            for k in range(4):
                sx = bay_x0 + 0.6 + k * ((bay_x1 - bay_x0 - 1.2) / 3.0)
                asm.cylinder_z(col, "art24_int.costume_spots", "int_truss_black", sx, ty, zc - 0.38, zc - 0.22, 0.045, sides=10)
                asm.cylinder_z(col, "art24_int.costume_spot_bulbs", "int_light_warm", sx, ty, zc - 0.39, zc - 0.375, 0.036, sides=8)

    # --- Perimeter Floor-to-Ceiling Frameless Glass Display Vitrines (white interior backs, dark kick-bases, warm uplight!) ---
    def _add_wall_vitrine(vx0: float, vx1: float, vy0: float, vy1: float, open_side: str, n_mounts: int, textile_mat: str) -> None:
        # Dark lower plinth apron + bright white display deck + bright white rear backdrop + frameless glass front
        vh_base = 0.28
        vh_top = 2.68
        asm.box(col, "art24_int.costume_vitrine_base", "int_charcoal_wall", vx0, vx1, vy0, vy1, zf, zf + vh_base)
        asm.box(col, "art24_int.costume_vitrine_deck", "int_vitrine_back", vx0 + 0.04, vx1 - 0.04, vy0 + 0.04, vy1 - 0.04, zf + vh_base, zf + vh_base + 0.05)
        asm.box(col, "art24_int.costume_vitrine_fascia", "int_charcoal_wall", vx0, vx1, vy0, vy1, zf + vh_top, zc)
        # Warm hidden LED light strip inside vitrine ceiling
        asm.box(col, "art24_int.costume_vitrine_light", "int_light_warm", vx0 + 0.14, vx1 - 0.14, vy0 + 0.14, vy1 - 0.14, zf + vh_top - 0.04, zf + vh_top)
        if open_side == "N":
            asm.box(col, "art24_int.costume_vitrine_back", "int_vitrine_back", vx0 + 0.04, vx1 - 0.04, vy0 + 0.02, vy0 + 0.08, zf + vh_base, zf + vh_top)
            asm.box(col, "art24_int.costume_vitrine_glass", "glass_clear", vx0 + 0.02, vx1 - 0.02, vy1 - 0.02, vy1, zf + vh_base, zf + vh_top)
            for i in range(n_mounts):
                mx = vx0 + (vx1 - vx0) * (i + 0.5) / n_mounts
                my = (vy0 + vy1) * 0.5
                # Neutral museum costume T-mount stand & tunic drape silhouette (respectful abstract form, no fake faces!)
                asm.cylinder_z(col, "art24_int.costume_stands", "int_skirting_dark", mx, my, zf + vh_base + 0.05, zf + vh_base + 1.68, 0.02, sides=8)
                asm.box(col, "art24_int.costume_mounts", textile_mat, mx - 0.34, mx + 0.34, my - 0.08, my + 0.08, zf + vh_base + 0.52, zf + vh_base + 1.56)
                asm.box(col, "art24_int.costume_mounts", textile_mat, mx - 0.52, mx + 0.52, my - 0.06, my + 0.06, zf + vh_base + 1.24, zf + vh_base + 1.54)
        elif open_side == "S":
            asm.box(col, "art24_int.costume_vitrine_back", "int_vitrine_back", vx0 + 0.04, vx1 - 0.04, vy1 - 0.08, vy1 - 0.02, zf + vh_base, zf + vh_top)
            asm.box(col, "art24_int.costume_vitrine_glass", "glass_clear", vx0 + 0.02, vx1 - 0.02, vy0, vy0 + 0.02, zf + vh_base, zf + vh_top)
            for i in range(n_mounts):
                mx = vx0 + (vx1 - vx0) * (i + 0.5) / n_mounts
                my = (vy0 + vy1) * 0.5
                asm.cylinder_z(col, "art24_int.costume_stands", "int_skirting_dark", mx, my, zf + vh_base + 0.05, zf + vh_base + 1.68, 0.02, sides=8)
                asm.box(col, "art24_int.costume_mounts", textile_mat, mx - 0.24, mx + 0.24, my - 0.06, my + 0.06, zf + vh_base + 0.45, zf + vh_base + 1.65)
        elif open_side == "E":
            asm.box(col, "art24_int.costume_vitrine_back", "int_vitrine_back", vx0 + 0.02, vx0 + 0.08, vy0 + 0.04, vy1 - 0.04, zf + vh_base, zf + vh_top)
            asm.box(col, "art24_int.costume_vitrine_glass", "glass_clear", vx1 - 0.02, vx1, vy0 + 0.02, vy1 - 0.02, zf + vh_base, zf + vh_top)
            for i in range(n_mounts):
                my = vy0 + (vy1 - vy0) * (i + 0.5) / n_mounts
                mx = (vx0 + vx1) * 0.5
                asm.box(col, "art24_int.costume_mounts", textile_mat, mx - 0.05, mx + 0.05, my - 0.30, my + 0.30, zf + vh_base + 0.50, zf + vh_base + 1.75)

    # East Hall perimeter vitrines (South wall, North wall)
    _add_wall_vitrine(dx + 0.40, x1 - 0.40, y0 + wt, y0 + 1.05, "N", 4, "int_textile_gold")
    _add_wall_vitrine(dx + 0.40, x1 - 0.40, y1 - 1.05, y1 - wt, "S", 4, "int_textile_crimson")
    # West Hall perimeter vitrines (West wall indigo batik hanging banners R14 03.jpg + South & North garment showcases!)
    _add_wall_vitrine(x0 + wt, x0 + 1.05, y0 + 1.20, y1 - 1.20, "E", 6, "int_textile_indigo")
    _add_wall_vitrine(x0 + 1.20, dx - 0.40, y0 + wt, y0 + 1.05, "N", 3, "int_textile_crimson")
    _add_wall_vitrine(x0 + 1.20, dx - 0.40, y1 - 1.05, y1 - wt, "S", 3, "int_textile_gold")

    # Central Double-Sided Pitched-Glass Island Showcase in East Hall (true pitched roof hood verified in R14 costume_museum_01!)
    ix_c, iy_c = -2.35, -12.60
    asm.box(col, "art24_int.costume_island_base", "int_charcoal_wall", ix_c - 0.82, ix_c + 0.82, iy_c - 2.35, iy_c + 2.35, zf, zf + 0.78)
    asm.box(col, "art24_int.costume_island_deck", "int_vitrine_back", ix_c - 0.76, ix_c + 0.76, iy_c - 2.29, iy_c + 2.29, zf + 0.78, zf + 0.88)
    # True double-sided sloped/pitched display plinths inside showcase + pitched triangular-ridge glass cover (R14 01.jpg!)
    v_pit = [
        (ix_c - 0.78, iy_c - 2.30, zf + 0.88), (ix_c + 0.78, iy_c - 2.30, zf + 0.88),
        (ix_c + 0.78, iy_c + 2.30, zf + 0.88), (ix_c - 0.78, iy_c + 2.30, zf + 0.88),
        (ix_c - 0.78, iy_c - 2.30, zf + 1.08), (ix_c + 0.78, iy_c - 2.30, zf + 1.08),
        (ix_c + 0.78, iy_c + 2.30, zf + 1.08), (ix_c - 0.78, iy_c + 2.30, zf + 1.08),
        (ix_c, iy_c - 2.30, zf + 1.44), (ix_c, iy_c + 2.30, zf + 1.44),
    ]
    f_pit = [
        (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7),
        (4, 5, 8), (6, 7, 9), (4, 8, 9, 7), (5, 6, 9, 8),
    ]
    asm.part(col, "art24_int.costume_island_glass", "glass_clear").add(v_pit, f_pit)
    # Slim metal ridge seam + 3 sectional textile displays laid along sloped white cushions inside pitched glass
    asm.beam(col, "art24_int.costume_island_ridge", "metal_silver", (ix_c, iy_c - 2.30, zf + 1.44), (ix_c, iy_c + 2.30, zf + 1.44), 0.025, 0.025)
    for dy_s, mat_t in ((-1.45, "int_textile_gold"), (0.0, "int_scroll_paper"), (1.45, "int_textile_crimson")):
        asm.box(col, "art24_int.costume_island_textile", mat_t, ix_c - 0.60, ix_c - 0.06, iy_c + dy_s - 0.56, iy_c + dy_s + 0.56, zf + 0.88, zf + 0.96)
        asm.box(col, "art24_int.costume_island_textile", mat_t, ix_c + 0.06, ix_c + 0.60, iy_c + dy_s - 0.56, iy_c + dy_s + 0.56, zf + 0.88, zf + 0.96)

    # 3 Square Glass Pedestal Vitrines in West Hall (verified directly in R14 costume_museum_03.jpg!)
    for px, py in ((-9.20, -14.80), (-9.20, -11.90), (-9.20, -9.00)):
        asm.box(col, "art24_int.costume_pedestals", "int_charcoal_wall", px - 0.36, px + 0.36, py - 0.36, py + 0.36, zf, zf + 0.82)
        asm.box(col, "art24_int.costume_pedestals", "int_charcoal_wall", px - 0.52, px + 0.52, py - 0.52, py + 0.52, zf + 0.82, zf + 0.94)
        asm.box(col, "art24_int.costume_pedestal_top", "int_vitrine_back", px - 0.46, px + 0.46, py - 0.46, py + 0.46, zf + 0.94, zf + 1.00)
        asm.box(col, "art24_int.costume_pedestal_glass", "glass_clear", px - 0.50, px + 0.50, py - 0.50, py + 0.50, zf + 1.00, zf + 1.56)
        asm.cylinder_z(col, "art24_int.costume_artifact_stub", "metal_silver", px, py, zf + 1.00, zf + 1.24, 0.16, sides=12)


def build_603_screening_hall(asm: G.SceneAssembler) -> None:
    """15_Int_603_ScreeningHall: Room 603 TV Studio / Screening / Auditorium Hall (verified R09/R11/R12/R13!)."""
    col = "15_Int_603_ScreeningHall"
    s = IP.STUDIO_603
    x0, x1 = s["x0"], s["x1"]         # -17.90 .. -0.90 (17.00m E-W)
    y0, y1 = s["y0"], s["y1"]         # -22.20 .. -5.80 (16.40m N-S)
    ym = (y0 + y1) * 0.5              # -14.00m center axis
    zf = s["z_floor"]                 # 16.52m
    zt = s["z_truss"]                 # 20.32m
    zc = s["z_ceil"]                  # 20.89m
    wt = 0.18

    # Matte dark charcoal studio floor & black acoustic ceiling (R13 a05_open2025/06.jpg!)
    asm.box(col, "art24_int.s603_floor", "int_studio_floor", x0, x1, y0, y1, zf - 0.03, zf)
    asm.box(col, "art24_int.s603_ceil", "int_charcoal_wall", x0, x1, y0, y1, zc - 0.06, zc)

    # Outer black-box acoustic walls (with East acoustic double doorway open at y = entry_y0..entry_y1!)
    asm.box(col, "art24_int.s603_wall_w", "int_charcoal_wall", x0, x0 + wt, y0, y1, zf, zc)
    asm.box(col, "art24_int.s603_wall_s", "int_charcoal_wall", x0, x1, y0, y0 + wt, zf, zc)
    asm.box(col, "art24_int.s603_wall_n", "int_charcoal_wall", x0, x1, y1 - wt, y1, zf, zc)
    asm.box(col, "art24_int.s603_wall_e", "int_charcoal_wall", x1 - wt, x1, y0, s["entry_y0"], zf, zc)
    asm.box(col, "art24_int.s603_wall_e", "int_charcoal_wall", x1 - wt, x1, s["entry_y1"], y1, zf, zc)
    asm.box(col, "art24_int.s603_wall_e", "int_charcoal_wall", x1 - wt, x1, s["entry_y0"], s["entry_y1"], zf + 2.55, zc)

    # Warm Horizontal Grooved Timber Acoustic Side Walls & Front Wing Panels (verified R13 a05_open2025/06.jpg!)
    # Flanking strips left & right of LED screen on West wall + full-depth side acoustic wall wainscoting up to Z+3.45m
    z_ac_top = zf + 3.45
    asm.box(col, "art24_int.s603_wood_acoustic_w", "int_wood_slat", x0 + wt, x0 + wt + 0.08, y0 + wt, ym - 5.45, zf, z_ac_top)
    asm.box(col, "art24_int.s603_wood_acoustic_w", "int_wood_slat", x0 + wt, x0 + wt + 0.08, ym + 5.45, y1 - wt, zf, z_ac_top)
    asm.box(col, "art24_int.s603_wood_acoustic_s", "int_wood_slat", x0 + wt, x1 - wt, y0 + wt, y0 + wt + 0.08, zf, z_ac_top)
    asm.box(col, "art24_int.s603_wood_acoustic_n", "int_wood_slat", x0 + wt, x1 - wt, y1 - wt - 0.08, y1 - wt, zf, z_ac_top)
    # Horizontal acoustic groove battens on timber side walls
    zg_b = zf + 0.25
    while zg_b < z_ac_top - 0.15:
        asm.box(col, "art24_int.s603_wood_grooves", "int_charcoal_wall", x0 + wt + 0.07, x1 - wt - 0.05, y0 + wt + 0.07, y0 + wt + 0.10, zg_b, zg_b + 0.02)
        asm.box(col, "art24_int.s603_wood_grooves", "int_charcoal_wall", x0 + wt + 0.07, x1 - wt - 0.05, y1 - wt - 0.10, y1 - wt - 0.07, zg_b, zg_b + 0.02)
        zg_b += 0.32

    # Raised Carpeted Stage Platform with Central Front Ramp/Apron (verified R09 a01_alumni2026/02.png & R13 06.jpg!)
    st_x0 = x0 + 0.35
    st_x1 = st_x0 + s["stage_depth"]    # -17.55 .. -13.75
    st_y0 = ym - s["stage_width"] * 0.5
    st_y1 = ym + s["stage_width"] * 0.5
    sh = s["stage_h"]                   # 0.36m
    asm.box(col, "art24_int.s603_stage_deck", "int_stage_carpet", st_x0, st_x1, st_y0, st_y1, zf, zf + sh)
    # Central wide gentle front ramp/step apron (clearly visible dead center in R09 a01_alumni2026/02.png!)
    asm.box(col, "art24_int.s603_stage_ramp", "int_stage_carpet", st_x1, st_x1 + 0.55, ym - 1.65, ym + 1.65, zf, zf + sh * 0.65)
    asm.box(col, "art24_int.s603_stage_ramp", "int_stage_carpet", st_x1 + 0.55, st_x1 + 1.05, ym - 1.65, ym + 1.65, zf, zf + sh * 0.30)

    # Dual Side-by-Side Seamless LED Screens + Rear Technical Steel Gantry (verified R09/R11/R12/R13!)
    scr_x = st_x0 + 0.55
    half_sw = s["screen_total_w"] * 0.5  # 5.30m each half -> 10.60m total!
    scr_z0 = zf + s["screen_z0"]
    scr_z1 = scr_z0 + s["screen_h"]
    # Slim black rear steel backing bezel & thin central seam separating Left & Right LED panels
    asm.box(col, "art24_int.s603_led_frame", "int_truss_black", scr_x - 0.14, scr_x, ym - half_sw - 0.08, ym + half_sw + 0.08, scr_z0 - 0.08, scr_z1 + 0.08)
    asm.box(col, "art24_int.s603_led_left", "int_led_screen", scr_x, scr_x + 0.04, ym - half_sw, ym - 0.025, scr_z0, scr_z1)
    asm.box(col, "art24_int.s603_led_right", "int_led_screen", scr_x, scr_x + 0.04, ym + 0.025, ym + half_sw, scr_z0, scr_z1)
    # Rear steel truss posts rising above LED screen top (visible behind/above screen in R13 a05_open2025/06.jpg!)
    for py in (ym - 4.2, ym - 1.6, ym + 1.6, ym + 4.2):
        asm.box(col, "art24_int.s603_rear_gantry", "int_truss_black", scr_x - 0.25, scr_x - 0.12, py - 0.06, py + 0.06, scr_z1, zc)
    asm.box(col, "art24_int.s603_rear_gantry", "int_truss_black", scr_x - 0.25, scr_x - 0.12, ym - 5.2, ym + 5.2, scr_z1 + 0.35, scr_z1 + 0.45)

    # 4 Black Wedge Stage Monitor Speakers along stage lip + Dark Wooden Lectern on Stage Left (verified R09 & R11!)
    for my in (ym - 3.60, ym - 2.40, ym + 2.40, ym + 3.60):
        asm.box(col, "art24_int.s603_monitors", "int_truss_black", st_x1 - 0.58, st_x1 - 0.12, my - 0.26, my + 0.26, zf + sh, zf + sh + 0.28)
    # Wooden lectern with emblem disc on stage (south/viewer-left side, R09/R11/R12!)
    lx, ly = st_x1 - 0.95, ym - 3.10
    asm.box(col, "art24_int.s603_lectern", "int_cabinet_darkwood", lx - 0.28, lx + 0.28, ly - 0.34, ly + 0.34, zf + sh, zf + sh + 1.12)
    asm.box(col, "art24_int.s603_lectern_top", "int_cabinet_darkwood", lx - 0.34, lx + 0.36, ly - 0.42, ly + 0.42, zf + sh + 1.12, zf + sh + 1.18)
    asm.disc_oriented(col, "art24_int.s603_lectern_emblem", "int_plaster_white", lx + 0.30, ly, zf + sh + 0.82, 1.0, 0.0, 0.18, 0.03, sides=16)

    # Two Standing White Cabinet AC Units in Front Left & Right Studio Corners (verified R13 a05_open2025/06.jpg!)
    for ay in (y0 + 0.65, y1 - 0.65):
        asm.box(col, "art24_int.s603_standing_ac", "ac_unit_white", st_x0 + 0.30, st_x0 + 0.72, ay - 0.28, ay + 0.28, zf, zf + 1.88)
        asm.box(col, "art24_int.s603_standing_ac_grille", "mullion_dark", st_x0 + 0.70, st_x0 + 0.74, ay - 0.22, ay + 0.22, zf + 1.32, zf + 1.72)

    # Full-Span Black Steel Studio Lighting Truss Grid + Cylindrical Studio Fresnel Spots + Criss-Cross Scissor Projector (R13!)
    for tx in (-16.2, -14.0, -11.6, -9.2, -6.8, -4.4, -2.2):
        asm.box(col, "art24_int.s603_truss", "int_truss_black", tx - 0.04, tx + 0.04, y0 + 0.55, y1 - 0.55, zt, zt + 0.06)
        asm.box(col, "art24_int.s603_truss", "int_truss_black", tx - 0.04, tx + 0.04, y0 + 0.55, y1 - 0.55, zt + 0.28, zt + 0.34)
        if tx in (-14.0, -11.6, -9.2, -6.8):
            for fy in (ym - 5.4, ym - 3.6, ym - 1.8, ym + 1.8, ym + 3.6, ym + 5.4):
                # Sleek black theatrical PAR/Fresnel spotlight can + smaller compact LED wash lens (R09/R13!)
                asm.cylinder_z(col, "art24_int.s603_fixtures", "int_truss_black", tx, fy, zt - 0.28, zt, 0.095, sides=12)
                asm.cylinder_z(col, "art24_int.s603_fixture_lens", "int_light_cool", tx, fy, zt - 0.29, zt - 0.275, 0.072, sides=10)
    for ty in (ym - 6.0, ym - 3.0, ym, ym + 3.0, ym + 6.0):
        asm.box(col, "art24_int.s603_truss", "int_truss_black", x0 + 0.80, x1 - 0.80, ty - 0.04, ty + 0.04, zt + 0.06, zt + 0.12)
        for tx_s in (-14.0, -9.2, -4.4):
            asm.box(col, "art24_int.s603_truss_hangers", "int_truss_black", tx_s - 0.03, tx_s + 0.03, ty - 0.03, ty + 0.03, zt + 0.12, zc)

    # Iconic Central White Motorized Scissor-Lift Ceiling Projector with true X-scissor pantograph struts (R13 a05_open2025/06!)
    px_p, py_p = -10.80, ym
    z_pb = zt - 0.34
    for s_lvl in range(3):
        za = z_pb + s_lvl * 0.26
        zb = za + 0.26
        for dy_side in (-0.18, 0.18):
            asm.beam(col, "art24_int.s603_projector_scissor", "metal_silver", (px_p - 0.16, py_p + dy_side, za), (px_p + 0.16, py_p + dy_side, zb), 0.022, 0.022)
            asm.beam(col, "art24_int.s603_projector_scissor", "metal_silver", (px_p + 0.16, py_p + dy_side, za), (px_p - 0.16, py_p + dy_side, zb), 0.022, 0.022)
    asm.box(col, "art24_int.s603_projector_body", "ac_unit_white", px_p - 0.34, px_p + 0.34, py_p - 0.38, py_p + 0.38, zt - 0.56, z_pb)
    asm.disc_oriented(col, "art24_int.s603_projector_lens", "mullion_dark", px_p - 0.35, py_p, zt - 0.44, -1.0, 0.0, 0.08, 0.04, sides=12)

    # Audience Seating Rows (8 rows x 12 black auditorium chairs = 96 seats with 1.8m central aisle, verified R11 00.jpg!)
    for r in range(8):
        rx = -11.40 + r * 1.15  # -11.40 .. -3.35 (leaves comfortable 2.35m front apron & 2.45m rear aisle!)
        for side_sign in (-1, 1):
            for c in range(6):
                cy_s = ym + side_sign * (1.15 + c * 0.72)
                # Seat cushion + angled backrest + slender steel legs
                asm.box(col, "art24_int.s603_seats", "int_seat_fabric", rx - 0.22, rx + 0.22, cy_s - 0.24, cy_s + 0.24, zf + 0.42, zf + 0.49)
                asm.box(col, "art24_int.s603_seats", "int_seat_fabric", rx + 0.16, rx + 0.24, cy_s - 0.24, cy_s + 0.24, zf + 0.49, zf + 0.88)
                for ly_l in (cy_s - 0.20, cy_s + 0.20):
                    asm.box(col, "art24_int.s603_seat_legs", "int_truss_black", rx - 0.18, rx + 0.20, ly_l - 0.02, ly_l + 0.02, zf, zf + 0.42)


def build_interior_scene() -> G.SceneAssembler:
    """Assemble the complete standalone detachable LS-027 Interior Module v2."""
    asm = G.SceneAssembler()
    build_1f_entry_foyer(asm)
    build_1f_art_museum(asm)
    build_stair_and_corridors(asm)
    build_3f_costume_museum(asm)
    build_603_screening_hall(asm)
    return asm
