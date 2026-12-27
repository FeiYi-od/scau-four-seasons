# SPDX-License-Identifier: GPL-3.0-only
"""Single source of truth for LS-027 Art College Detachable Interior Module (Round 2).

Shares the exact same local origin & metric axes as params.py:
  +X = East, +Y = North, +Z = Up
  Local (0, 0, 0) -> Wushan Blender world (-633.000, +254.000, +7.945) m.

Only publicly accessible, photo-verified interior spaces are modeled in high detail:
  11_Int_1F_Entry_Foyer      — East portico threshold, open glazed breezeway, wood-slat ceiling,
                               north lounge vestibule, south museum/stair entry, west atrium deck (O: R07/R10/R11)
  12_Int_1F_ArtMuseum        — Curved 1F Exhibition Hall inside SE Rotunda R_in=12.88m (O: R08/R09/R10)
  13_Int_Stair_Corridors     — SE Stairwell dog-leg U-stairs (1F-5F/Top) & 2F/3F open breezeway bridges
                               + 3F/Top connector corridors (O: R07/R11 exterior loggias; I: stair geometry)
  14_Int_3F_CostumeMuseum    — 3F Ethnic Costume Art Museum (O: R14 4K/6K interior; I: 3F SW Wing placement)
  15_Int_603_ScreeningHall   — Room 603 Screening / TV Studio Auditorium (O: R09/R11/R12/R13 interior;
                               I: docked in top SW Wing black-box volume pending floorplan verification)

Unverified offices, classrooms, workshops, restrooms, and mechanical rooms are deliberately omitted.
"""
from __future__ import annotations

try:
    from . import params as P
except ImportError:
    import params as P

INTERIOR_META = {
    "code": "LS-027",
    "module": "art_college_ls027_interior_v2",
    "site_id": "history-art-college-24",
    "detachable": True,
    "shared_origin_offset_m": (0.0, 0.0, 0.0),
    "world_anchor_blender": P.META["world_anchor_blender"],
    "world_anchor_engine": P.META["world_anchor_engine"],
    "zones": {
        "11_Int_1F_Entry_Foyer": {"grade": "O", "basis": ["R07", "R10", "R11"]},
        "12_Int_1F_ArtMuseum": {"grade": "O", "basis": ["R08", "R09", "R10"]},
        "13_Int_Stair_Corridors": {"grade": "O/I", "basis": ["R01", "R07", "R11"]},
        "14_Int_3F_CostumeMuseum": {"grade": "O (interior) / I (3F SW east bay)", "basis": ["R06", "R14"]},
        "15_Int_603_ScreeningHall": {
            "grade": "O (interior) / I (docked top SW studio volume; 6F vs 5F exterior numbering TBD)",
            "basis": ["R09", "R11", "R12", "R13", "R15"],
        },
    },
    "license": "GPL-3.0-only",
}

# 1F Curved Art Museum inside SE Rotunda (docked cleanly inside R_in = 13.05m hollow shell)
MUSEUM_1F = {
    "cx": P.ROTUNDA["cx"],
    "cy": P.ROTUNDA["cy"],
    "r_wall": 12.88,            # smooth matte gallery plaster arc wall (17cm clearance inside shell wall)
    "r_soffit_in": 11.45,       # curved white gypsum drop-soffit inner ring (R08 a06_wushan2026/02.jpg)
    "arc_start_deg": 56.0,      # meets north recessed alcove wall cleanly
    "arc_end_deg": -142.0,      # wraps south-west to SW wing divider wall
    "west_x": 0.10,             # west gallery closing wall inside rotunda west cut (-0.50)
    "north_y": -5.22,           # straight north exhibition wall 0.62m south of Stair Tower -> 0.42m alcove stays 100% clear!
    "z_floor": P.Z_PODIUM + 0.01,
    "z_soffit": P.Z_PODIUM + 3.16,  # 3.15m clear height under white drop-soffit ring
    "z_grid": P.Z_PODIUM + 3.30,    # 3.29m clear height under central open aluminum grid ceiling
    "z_plenum": P.Z_F1_TOP - 0.14,  # 3.82m plenum ceiling above open grid
}

# 3F Ethnic Costume Art Museum (docked cleanly inside 3F SW Wing east bay, off 3F stairwell corridor)
COSTUME_3F = {
    "x0": -11.40,
    "x1": 0.70,                 # 12.10m E-W (two interconnected dark gallery halls separated by charcoal twin-portal wall)
    "y0": -18.60,
    "y1": -4.90,                # 13.70m N-S (165 m^2 exhibition area matching 4 official 6K gallery views)
    "z_floor": P.Z_F2_TOP + 0.02,   # 8.72m
    "z_baffle": P.Z_F2_TOP + 3.18,  # 3.16m clear height under black slatted baffle ceiling
    "z_ceil": P.Z_F3_TOP - 0.18,    # 12.42m structural dark ceiling
    "divider_x": -5.30,         # twin-portal matte charcoal wall dividing East Hall & West Hall (R14 costume_museum_07)
    "entry_y0": -7.20,          # entrance double doorway from 3F Stairwell connector corridor
    "entry_y1": -5.30,
}

# Room 603 Screening / TV Studio Auditorium (15.0m x 15.8m x 4.30m clear; docked inside top SW Wing black-box)
STUDIO_603 = {
    "x0": -17.90,
    "x1": -0.90,                # 17.00m E-W depth (audience + stage; stage along West wall x=-17.90 facing East!)
    "y0": -22.20,
    "y1": -5.80,                # 16.40m N-S width (matches ~15.0m clear width inside wood-slat acoustic side walls!)
    "z_floor": P.Z_F4_TOP + 0.02,   # 16.52m
    "z_truss": P.Z_F4_TOP + 3.82,   # 3.80m clear height under black studio lighting truss grid
    "z_ceil": P.Z_SW_WING_ROOF - 0.16,  # 20.89m -> 4.37m total black-box ceiling height (matches R13 a05_open2025/06!)
    "stage_depth": 3.80,        # raised stage along West wall (x = -17.70 .. -13.90)
    "stage_width": 12.00,       # wide stage spanning y = -20.00 .. -8.00
    "stage_h": 0.38,            # low dark-grey carpeted stage with central front ramp
    "screen_total_w": 11.40,    # dual side-by-side seamless LED screens (2 x 5.66m x 3.12m, R13/R09!)
    "screen_h": 3.12,
    "screen_z0": 0.44,          # relative to studio floor (sits neatly behind stage edge)
    "entry_y0": -7.30,          # acoustic double-door entry aligned cleanly inside top stairwell corridor (-7.45..-4.58)
    "entry_y1": -5.65,
}

# Interior PBR Materials (all linear RGB calibrated for Cycles AgX + glTF 2.0 export)
INTERIOR_MATERIALS = {
    "int_plaster_white": {
        "base_color": (0.82, 0.82, 0.80, 1.0),
        "roughness": 0.62,
        "metallic": 0.0,
        "hex": "#EAEAE6",
        "kind": "plaster",
    },
    "int_museum_wall": {
        "base_color": (0.50, 0.52, 0.54, 1.0),    # cool light-grey matte gallery wall calibrated for balanced AgX contrast (R08)
        "roughness": 0.72,
        "metallic": 0.0,
        "hex": "#BFC3C6",
        "kind": "plaster",
    },
    "int_museum_floor": {
        "base_color": (0.46, 0.47, 0.49, 1.0),    # large-format semi-gloss light-grey porcelain/terrazzo floor with subtle reflection (R08/R09)
        "roughness": 0.16,
        "metallic": 0.0,
        "hex": "#B5B7BA",
        "kind": "tile_grid",
    },
    "int_museum_grid": {
        "base_color": (0.52, 0.54, 0.56, 1.0),    # suspended open-grid aluminum ceiling bars (R08)
        "roughness": 0.36,
        "metallic": 0.68,
        "hex": "#B6BABE",
        "kind": "metal",
    },
    "int_plenum_brown": {
        "base_color": (0.14, 0.11, 0.085, 1.0),   # dark warm brown/grey structural ceiling plenum & ducts above grid (R08)
        "roughness": 0.78,
        "metallic": 0.08,
        "hex": "#5E5247",
        "kind": "matte",
    },
    "int_skirting_dark": {
        "base_color": (0.04, 0.042, 0.046, 1.0),  # crisp dark charcoal baseboard & pendant fixtures
        "roughness": 0.42,
        "metallic": 0.25,
        "hex": "#25272A",
        "kind": "matte",
    },
    "int_wood_slat": {
        "base_color": (0.34, 0.17, 0.075, 1.0),   # warm walnut/teak wood-slat ceiling (1F foyer R07) & 603 acoustic walls (R13)
        "roughness": 0.48,
        "metallic": 0.0,
        "hex": "#9B6D48",
        "kind": "wood",
    },
    "int_wood_deck": {
        "base_color": (0.38, 0.20, 0.085, 1.0),   # warm golden-brown timber deck in 1F atrium threshold (R10 03.png)
        "roughness": 0.52,
        "metallic": 0.0,
        "hex": "#A4764C",
        "kind": "wood",
    },
    "int_costume_wood_floor": {
        "base_color": (0.14, 0.036, 0.025, 1.0),  # signature deep reddish-mahogany wood floor in 3F Costume Museum (R14!)
        "roughness": 0.20,
        "metallic": 0.0,
        "hex": "#623228",
        "kind": "wood",
    },
    "int_planter_foliage": {
        "base_color": (0.055, 0.135, 0.042, 1.0), # clipped dark architectural boxwood hedge inside 1F atrium planters (R07)
        "roughness": 0.78,
        "metallic": 0.0,
        "hex": "#43673A",
        "kind": "matte",
    },
    "int_charcoal_wall": {
        "base_color": (0.028, 0.030, 0.034, 1.0), # deep matte charcoal exhibition walls, portals & baffles (R14 & 603)
        "roughness": 0.72,
        "metallic": 0.04,
        "hex": "#1E2023",
        "kind": "matte",
    },
    "int_red_brick_accent": {
        "base_color": (0.24, 0.060, 0.038, 1.0),  # freestanding raw terracotta brick divider wall inside 3F Costume Museum (R14 07)
        "roughness": 0.78,
        "metallic": 0.0,
        "hex": "#8A4333",
        "kind": "brick",
    },
    "int_vitrine_back": {
        "base_color": (0.84, 0.83, 0.78, 1.0),    # bright warm-white lit interior backing of glass display vitrines (R14)
        "roughness": 0.65,
        "metallic": 0.0,
        "hex": "#ECEBE3",
        "kind": "plaster",
    },
    "int_cabinet_darkwood": {
        "base_color": (0.055, 0.032, 0.022, 1.0), # traditional dark lacquered Chinese museum credenza & lectern
        "roughness": 0.28,
        "metallic": 0.0,
        "hex": "#3B2B22",
        "kind": "wood",
    },
    "int_textile_gold": {
        "base_color": (0.58, 0.44, 0.14, 1.0),    # neutral museum brocade/gold textile mount silhouette
        "roughness": 0.68,
        "metallic": 0.12,
        "hex": "#C8AD5E",
        "kind": "matte",
    },
    "int_textile_crimson": {
        "base_color": (0.38, 0.045, 0.042, 1.0),  # neutral museum crimson garment/scroll mount silhouette
        "roughness": 0.72,
        "metallic": 0.0,
        "hex": "#A43634",
        "kind": "matte",
    },
    "int_textile_indigo": {
        "base_color": (0.055, 0.085, 0.16, 1.0),  # neutral batik/indigo hanging textile banner placeholder (R14 03.jpg)
        "roughness": 0.76,
        "metallic": 0.0,
        "hex": "#3E4D6B",
        "kind": "matte",
    },
    "int_scroll_paper": {
        "base_color": (0.86, 0.83, 0.75, 1.0),    # neutral rice-paper scroll/exhibition panel placeholder (no copyrighted artwork)
        "roughness": 0.78,
        "metallic": 0.0,
        "hex": "#EEEADE",
        "kind": "plaster",
    },
    "int_studio_floor": {
        "base_color": (0.085, 0.088, 0.092, 1.0), # dark matte grey-charcoal studio floor in Room 603 (R13)
        "roughness": 0.34,
        "metallic": 0.0,
        "hex": "#4A4C4F",
        "kind": "matte",
    },
    "int_stage_carpet": {
        "base_color": (0.17, 0.175, 0.185, 1.0),  # light charcoal grey carpeted stage deck in Room 603 (R09/R13)
        "roughness": 0.88,
        "metallic": 0.0,
        "hex": "#6E7074",
        "kind": "matte",
    },
    "int_truss_black": {
        "base_color": (0.025, 0.027, 0.030, 1.0), # matte black steel lighting truss & studio fixtures (R13)
        "roughness": 0.38,
        "metallic": 0.80,
        "hex": "#1C1E20",
        "kind": "metal",
    },
    "int_led_screen": {
        "base_color": (0.06, 0.10, 0.20, 1.0),    # subtle cool-blue illuminated standby LED wall (R09/R13)
        "roughness": 0.18,
        "metallic": 0.05,
        "hex": "#384B70",
        "kind": "emissive_screen",
        "emission_color": (0.14, 0.24, 0.44, 1.0),
        "emission_strength": 1.6,
    },
    "int_seat_fabric": {
        "base_color": (0.042, 0.045, 0.052, 1.0), # black auditorium seating in Room 603 (R11 00.jpg)
        "roughness": 0.85,
        "metallic": 0.0,
        "hex": "#27292E",
        "kind": "matte",
    },
    "int_stair_granite": {
        "base_color": (0.56, 0.55, 0.53, 1.0),    # light speckled granite stair treads & landings
        "roughness": 0.48,
        "metallic": 0.0,
        "hex": "#BAB8B5",
        "kind": "granite",
    },
    "int_door_sealed": {
        "base_color": (0.24, 0.16, 0.11, 1.0),    # opaque timber doors marking non-public / unverified rooms
        "roughness": 0.52,
        "metallic": 0.0,
        "hex": "#856B57",
        "kind": "wood",
    },
    "int_light_warm": {
        "base_color": (1.0, 0.94, 0.82, 1.0),
        "roughness": 0.15,
        "metallic": 0.0,
        "hex": "#FFF5DF",
        "kind": "emissive_light",
        "emission_color": (1.0, 0.92, 0.78, 1.0),
        "emission_strength": 8.0,
    },
    "int_light_cool": {
        "base_color": (0.94, 0.97, 1.0, 1.0),
        "roughness": 0.15,
        "metallic": 0.0,
        "hex": "#F0F7FF",
        "kind": "emissive_light",
        "emission_color": (0.92, 0.96, 1.0, 1.0),
        "emission_strength": 9.0,
    },
    "int_exit_green": {
        "base_color": (0.08, 0.65, 0.22, 1.0),    # green EXIT safety sign observed above 2F south doorway (R07!)
        "roughness": 0.25,
        "metallic": 0.0,
        "hex": "#42CC66",
        "kind": "emissive_light",
        "emission_color": (0.12, 0.85, 0.30, 1.0),
        "emission_strength": 4.5,
    },
}

# Interior verification & comparison cameras (in shared local coordinates)
INTERIOR_CAMERAS = {
    "int_1f_entry_foyer": {
        "pos": (17.2, 9.15, 1.95),
        "target": (6.0, 9.15, 2.75),
        "lens_mm": 22.0,
        "mode": "daylight_entry",
        "desc": "1F 东主入口与贯通玻璃门厅（实拍对照 R07 zafu_01 与 R10 a02_anniv2024/03）",
    },
    "int_1f_art_museum": {
        "pos": (1.8, -11.8, 2.35),
        "target": (13.8, -17.5, 2.30),
        "lens_mm": 20.0,
        "mode": "interior_museum",
        "desc": "1F 弧形美术馆/一楼展厅（实拍对照 R08 a06_wushan2026/00 & 02）",
    },
    "int_1f_art_museum_alcove": {
        "pos": (11.5, -20.0, 2.35),
        "target": (7.5, -6.2, 2.40),
        "lens_mm": 22.0,
        "mode": "interior_museum",
        "desc": "1F 美术馆北侧直墙凹龛与弧墙交汇视角（实拍对照 R08 a06_wushan2026/00）",
    },
    "int_stair_corridor": {
        "pos": (9.2, 13.8, 6.45),
        "target": (8.5, -1.5, 6.20),
        "lens_mm": 22.0,
        "mode": "daylight_entry",
        "desc": "2F 东西通透外廊望南侧楼梯塔门洞与安全出口（实拍对照 R07）",
    },
    "int_stairwell_inside": {
        "pos": (5.8, -3.2, 6.45),
        "target": (13.8, -0.4, 7.10),
        "lens_mm": 19.0,
        "mode": "interior_stair",
        "desc": "东南主楼梯间内视（双跑 U 形楼梯、斜向钢扶手与东侧透光竖窗半层平台）",
    },
    "int_3f_costume_museum": {
        "pos": (-0.05, -16.1, 10.42),
        "target": (-5.4, -10.4, 10.00),
        "lens_mm": 19.0,
        "mode": "interior_costume",
        "desc": "3F 民族服装服饰艺术博物馆东厅（实拍对照 R14 costume_museum_01：双面斜顶玻璃岛柜、红木地板与周边展柜）",
    },
    "int_3f_costume_portal": {
        "pos": (-2.4, -12.8, 10.25),
        "target": (-9.5, -11.8, 10.15),
        "lens_mm": 21.0,
        "mode": "interior_costume",
        "desc": "3F 民族服饰馆双门洞望红砖隔断墙与方台展柜（实拍对照 R14 costume_museum_07 & 03）",
    },
    "int_603_screening_hall": {
        "pos": (-2.4, -14.0, 18.25),
        "target": (-16.6, -14.0, 18.35),
        "lens_mm": 20.0,
        "mode": "interior_studio",
        "desc": "603 演播厅/报告厅/展映室全景（实拍对照 R13 a05_open2025/06 & R09/R11）",
    },
    "int_detachable_axon": {
        "pos": (32.0, -34.0, 34.0),
        "target": (1.0, -7.5, 9.0),
        "lens_mm": 32.0,
        "mode": "overcast",
        "desc": "可拆卸室内模块独立鸟瞰总览（仅加载 art_college_ls027_interior_v2，验证五区垂直联通）",
    },
}
