# SPDX-License-Identifier: GPL-3.0-only
"""Single source of truth for LS-027 Art College Main Building (24号楼 / 陈瑞球林满珍伉俪大楼) — Round 2 Shell v2.

Upgrades over Round 1 baseline (preserved in .wushan-round1-reference/):
  - Calibrated deeper burnt-terracotta brick color + true metric arc-length UVs (eliminates curved-wall striping).
  - Accurate circular-fan AC outdoor units & positions matching R01/R10 high-res crops.
  - Corrected 2F-4F 4-panel wide windows + top-only thin cream eyebrow lintels, 5F 3x6 ribbon mullions,
    bright frosted dark-framed stairwell windows, and NE Tower 3x3 windows + rooftop pergola trellis (R04).
  - Verified 6-step (+0.84m) East Main Entrance, monumental grooved R=0.50m white columns, open 1F glass foyer
    pass-through, and open 2F/3F East-West breezeway bridges with 3-bar horizontal rails (R07/R10/R11).
  - Hollow interior-ready cavities for 1F Curved Art Museum, SE Stairwell, 3F Ethnic Costume Museum, and
    top-level Room 603 Screening Hall, plus verified West Courtyard slate paving & 2.2m stone retaining wall.

All coordinates are in building-local metres:
  +X = East, +Y = North, +Z = Up
  Local (0, 0, 0) corresponds to Wushan Blender world (-633.000, +254.000, +7.945).
  Engine glTF world anchor: (-633.000, +1.815, -254.000) via [X, Z - 6.13, -Y].
"""
from __future__ import annotations
import math

META = {
    "code": "LS-027",
    "site_id": "history-art-college-24",
    "osm_way_id": "613986253",
    "osm_node_id": "7967862885",
    "name_zh": "二十四号楼（陈瑞球林满珍伉俪大楼，艺术学院主楼）",
    "district": "history",
    "replaces_generic": "陈瑞球林满珍伉儷大樓 ｜ 613986253",
    "baseline_commit": "6acf2f6",
    "revision": "r2-shell-v2",
    "world_anchor_blender": (-633.0, 254.0, 7.945),
    "world_anchor_engine": (-633.0, 1.815, -254.0),
    "survey_pad_z": (7.9453, 8.0040),
    "axis_convention": "+X East, +Y North, +Z Up (metres)",
    "license": "GPL-3.0-only",
}

# Raw OSM way 613986253 footprint in building-local (lx, ly) = (X + 633.0, Y - 254.0)
OSM_FOOTPRINT_LOCAL = [
    (15.487, -2.044),   # v00 NE start of SE rotunda arc (+59.4 deg)
    (18.119, -3.982),   # v01
    (20.269, -6.429),   # v02
    (21.856, -9.276),   # v03
    (22.809, -12.377),  # v04
    (23.085, -15.622),  # v05 Eastmost point (-1.3 deg)
    (22.379, -19.875),  # v06
    (20.515, -23.762),  # v07
    (17.637, -26.985),  # v08
    (13.972, -29.288),  # v09
    (9.814, -30.484),   # v10
    (5.483, -30.484),   # v11 Southmost pair
    (1.315, -29.288),   # v12
    (-2.351, -26.985),  # v13
    (-5.228, -23.773),  # v14 SW end of rotunda arc (-146.6 deg)
    (-19.329, -23.762), # v15 SW corner of SW wing
    (-19.268, 29.077),  # v16 NW corner of North wing
    (19.767, 29.033),   # v17 NE corner of NE signage tower
    (19.757, 19.420),   # v18 SE end of flat East tower face
    (16.153, 19.420),   # v19 OSM step approx of curved NE tower corner
    (16.153, 16.706),   # v20
    (13.019, 16.706),   # v21 North end of Central 4F recessed East link
    (13.019, 1.600),    # v22 South end of Central 4F recessed East link
    (15.487, 1.600),    # v23 NE corner of stair tower
]

# Floor datum heights (m relative to East forecourt plaza grade Z = 0.00)
# Updated with R07/R11 verified 6-step entrance podium (Z = +0.84m = 6 x 0.14m).
Z_PLINTH_BOT = -0.45      # grounding skirt below grade
Z_GRADE = 0.00            # East plaza paving datum
Z_PODIUM = 0.84           # Ground-floor interior & colonnade podium (+6 granite steps @ 0.14m, verified R07/R11)
Z_F1_TOP = 4.80           # 1F slab top (3.96m floor-to-floor above podium -> ~3.65m clear inside 1F Art Museum)
Z_F2_TOP = 8.70           # 2F slab top (+3.90m)
Z_F3_TOP = 12.60          # 3F slab top (+3.90m; houses 3F Ethnic Costume Art Museum)
Z_F4_TOP = 16.50          # 4F slab top (+3.90m)
Z_F5_CORNICE_BOT = 20.25  # 5F glazed band top
Z_F5_CORNICE_TOP = 20.90  # Continuous cream cornice band (0.65m thick)
Z_ROTUNDA_TOP = 22.50     # Curved terracotta parapet top (+0.08m coping)
Z_LINK_ROOF = 16.50       # 4F central link roof slab
Z_LINK_PARAPET = 17.75    # 4F central link parapet top (+0.40m slim tubular roof rail -> 18.15m)
Z_STAIR_TOP = 22.50       # Stair tower immediately north of rotunda
Z_NE_TOWER_TOP = 23.75    # Iconic NE curved-corner signage tower top (rises above 5F rotunda per R01)
Z_NORTH_WING_ROOF = 17.75 # North wing 4F roof slab
Z_NORTH_WING_TOP = 18.95  # North wing parapet top
Z_SW_WING_ROOF = 21.05    # SW wing 5F/studio roof slab (gives 4.55m floor-to-roof clear height for 603 black-box)
Z_SW_WING_TOP = 21.95     # SW wing parapet top (aligns smoothly under rotunda parapet per R02)

# South-East Rotunda geometry (matched to OSM v00-v14 fit: center=(7.66, -15.26), R=15.40m)
ROTUNDA = {
    "cx": 7.66,
    "cy": -15.26,
    "radius": 15.40,
    "west_cut_x": -0.50,        # straight west junction into SW wing (verified in R04)
    "arc_start_deg": 59.4,      # v00 NE start where rotunda meets stair tower
    "arc_end_deg": -146.6,      # v14 SW join with SW wing
    "segments": 64,             # smooth curvature (~3.2 deg/seg)
    "bay_count": 7,             # 7 wide curved bays (~29.4 deg each, verified R01 & R02)
    "col_radius_1f": 0.48,      # bold round pilotis columns on 1F
    "col_radius_5f": 0.36,      # round cream columns articulating 5F curved loggia
    "recess_1f": 1.95,          # 1F stone wall outer face at R - 1.95 = 13.45m; inner museum wall at ~12.90m
    "wall_1f_thick": 0.40,      # hollow 1F exterior wall thickness -> inner radius = 13.05m
    "recess_win_24": 0.40,      # 2F-4F recessed horizontal ribbon windows
    "recess_5f": 0.78,          # 5F continuous glazed ribbon set behind round columns
    "roof_crown_z": 22.20,      # silver-white subtly crowned curved roof apex
    "roof_edge_z": 21.40,       # roof perimeter drainage gutter behind parapet
}

# Stair Tower between SE Rotunda and Central Link (hollow vertical circulation shaft in v2)
STAIR_TOWER = {
    "x0": 4.40,
    "x1": 15.49,
    "y0": -4.60,
    "y1": 1.75,
    "wall_t": 0.34,
    "z_top": Z_STAIR_TOP,
}

# Central East Recessed 4F Connecting Wing (1F open pass-through foyer, 2F-3F open breezeway bridges, 4F enclosed)
CENTRAL_LINK = {
    "x0": 4.40,                 # west edge overlooking open West Courtyard
    "x1": 13.02,                # east facade facing Ningyin Lake / Yuehan Rd
    "y0": 1.60,
    "y1": 16.71,
    "corridor_depth": 2.35,
    "col_radius": 0.50,         # monumental horizontally-grooved white columns (R≈0.50m verified R07/R11!)
    "col_ys": (6.15, 12.15),    # symmetric framing of main central entrance bay (~6.0m clear center span)
    "f4_window_bays": 6,        # 6 dark-framed paired casement window bays on 4F (verified R01)
    "z_roof": Z_LINK_ROOF,
    "z_parapet": Z_LINK_PARAPET,
}

# North-East Curved-Corner Signage Tower ("陳瑞球 林滿珍 伉儷大樓", OSM v17-v20)
NE_TOWER = {
    "x_west": 11.50,
    "x_east": 19.76,
    "y_south": 15.00,
    "y_north": 29.05,
    "corner_radius": 5.20,
    "corner_segments": 18,
    "z_top": Z_NE_TOWER_TOP,
    "stone_base_z": 3.25,       # split-face stone wainscot rises to ~2.4m above 0.84m podium (verified R01/R07)
    "portal_x0": 8.60,
    "portal_x1": 12.80,
    "portal_y0": 15.05,
    "portal_y1": 16.05,
    "portal_z0": Z_LINK_PARAPET - 0.15,
    "portal_z1": 22.00,
    "portal_beam": 0.86,
}

# North Wing extending west from NE Tower (OSM v16-v17)
NORTH_WING = {
    "x0": -19.27,
    "x1": 12.20,
    "y0": 14.80,
    "y1": 29.05,
    "z_roof": Z_NORTH_WING_ROOF,
    "z_top": Z_NORTH_WING_TOP,
    "floors": 4,
    "penthouse": (-1.5, 4.8, 22.8, 28.4, Z_NORTH_WING_ROOF, 21.6),
}

# South-West Rectangular Wing joining SE Rotunda west side (OSM v14-v15)
SW_WING = {
    "x0": -19.30,
    "x1": 1.20,
    "y0": -23.76,
    "y1": -4.40,
    "z_roof": Z_SW_WING_ROOF,
    "z_top": Z_SW_WING_TOP,
    "floors": 5,
    "penthouse": (-7.2, -2.6, -15.5, -5.2, Z_SW_WING_ROOF, 23.6),
}

# Open West Courtyard ("一楼中庭", verified R04/R10/R12)
WEST_COURTYARD = {
    "x0": -19.30,
    "x1": 4.60,
    "y0": -4.60,
    "y1": 15.00,
    "z_top": 0.30,              # gentle courtyard deck ~0.54m below 1F podium (3-4 steps / deck transition)
    "retaining_wall_h": 2.25,   # dark grey split-stone west boundary wall (verified R10 a02_anniv2024/04 & R12)
}

# East Entrance Forecourt & 6-Step Granite Stair (verified R07 zafu_01.jpg & R11 a03_forum2024/08.jpg)
EAST_PLINTH = {
    "x0": 12.80,
    "x1": 19.80,
    "y0": 1.60,
    "y1": 15.60,
    "z_podium": Z_PODIUM,
    "step_count": 6,
    "tread_depth": 0.34,
}

# Physical PBR material specifications — Round 2 calibrated to R01/R02/R07/R10 real photos!
# Note: Blender Principled BSDF Base Color is LINEAR RGB. Earlier Round 1 (0.33, 0.088, 0.058)
# mapped to sRGB ~#9C5445 and washed salmon-pink under AgX daylight. Calibrated below to deep
# burnt-terracotta red ceramic facade tiles (#833224 sRGB -> ~0.22, 0.033, 0.018 linear).
MATERIALS = {
    "terracotta_brick": {
        "base_color": (0.195, 0.032, 0.017, 1.0),  # deep rich burnt-terracotta ceramic tile (R01/R02/R07/R10)
        "roughness": 0.62,
        "metallic": 0.0,
        "hex": "#7E3022",
        "kind": "brick",
    },
    "terracotta_dark": {
        "base_color": (0.145, 0.025, 0.015, 1.0),  # shadow reveal & darker vertical-stack parapet brick
        "roughness": 0.72,
        "metallic": 0.0,
        "hex": "#6B2B20",
        "kind": "brick_vert",
    },
    "cream_plaster": {
        "base_color": (0.76, 0.73, 0.67, 1.0),     # warm clean off-white columns, cornices, eyebrow lintels
        "roughness": 0.50,
        "metallic": 0.0,
        "hex": "#E2DDD2",
        "kind": "plaster",
    },
    "white_panel": {
        "base_color": (0.78, 0.79, 0.80, 1.0),     # 1F white aluminum fascia panels & 2F white ceramic soffit band (R07/R10)
        "roughness": 0.34,
        "metallic": 0.18,
        "hex": "#E4E6E8",
        "kind": "panel",
    },
    "stone_base": {
        "base_color": (0.45, 0.40, 0.34, 1.0),     # 1F warm cream-beige split-face cultural stone (verified R07/R10!)
        "roughness": 0.80,
        "metallic": 0.0,
        "hex": "#AFA595",
        "kind": "stone",
    },
    "granite_plinth": {
        "base_color": (0.48, 0.49, 0.50, 1.0),     # light cool-grey entrance granite steps & plaza tiles (R07/R11)
        "roughness": 0.62,
        "metallic": 0.0,
        "hex": "#AEB0B2",
        "kind": "granite",
    },
    "granite_accent": {
        "base_color": (0.15, 0.16, 0.17, 1.0),     # dark charcoal granite grid bands on East plaza (R07/R11)
        "roughness": 0.54,
        "metallic": 0.0,
        "hex": "#5C5F63",
        "kind": "granite",
    },
    "courtyard_slate": {
        "base_color": (0.20, 0.22, 0.24, 1.0),     # dark blue-grey stone pavers & 2.2m west retaining wall (R10/R12)
        "roughness": 0.78,
        "metallic": 0.0,
        "hex": "#666C72",
        "kind": "stone",
    },
    "mullion_dark": {
        "base_color": (0.045, 0.048, 0.052, 1.0),  # anodized dark charcoal-bronze aluminum frames & 3-bar rails
        "roughness": 0.34,
        "metallic": 0.72,
        "hex": "#282B2E",
        "kind": "metal",
    },
    "glass_arch": {
        "base_color": (0.09, 0.13, 0.13, 1.0),     # realistic dark architectural reflective glass (less plastic-green)
        "roughness": 0.06,
        "metallic": 0.08,
        "hex": "#3F5454",
        "kind": "glass",
    },
    "glass_clear": {
        "base_color": (0.85, 0.90, 0.90, 1.0),     # transparent architectural glass for open 1F breezeway & vitrines
        "roughness": 0.03,
        "metallic": 0.0,
        "hex": "#DCE8E8",
        "kind": "glass_clear",
    },
    "glass_frosted": {
        "base_color": (0.76, 0.77, 0.74, 1.0),     # bright translucent frosted glass for 3 SE stairwell vertical windows (R01!)
        "roughness": 0.28,
        "metallic": 0.0,
        "hex": "#DEDFD9",
        "kind": "frosted",
    },
    "interior_backing": {
        "base_color": (0.035, 0.038, 0.042, 1.0),  # deep dark interior backing behind unmodeled office windows
        "roughness": 0.92,
        "metallic": 0.0,
        "hex": "#202226",
        "kind": "matte",
    },
    "roof_rotunda_metal": {
        "base_color": (0.72, 0.74, 0.75, 1.0),     # bright silver-white curved metal rotunda roof (R04)
        "roughness": 0.36,
        "metallic": 0.38,
        "hex": "#D5D9DC",
        "kind": "roof_metal",
    },
    "roof_flat_membrane": {
        "base_color": (0.28, 0.27, 0.25, 1.0),     # weathered waterproof flat roof membrane (R04)
        "roughness": 0.86,
        "metallic": 0.0,
        "hex": "#817D76",
        "kind": "concrete",
    },
    "sign_gold": {
        "base_color": (0.84, 0.70, 0.40, 1.0),     # champagne-gold calligraphy ("陳瑞球 林滿珍 伉儷大樓")
        "roughness": 0.22,
        "metallic": 0.86,
        "hex": "#E5C88B",
        "kind": "gold",
    },
    "sign_white": {
        "base_color": (0.90, 0.90, 0.88, 1.0),     # crisp white rotunda parapet signage ("[院徽] 艺术学院")
        "roughness": 0.28,
        "metallic": 0.10,
        "hex": "#F2F2EE",
        "kind": "paint",
    },
    "ac_unit_white": {
        "base_color": (0.80, 0.79, 0.76, 1.0),     # outdoor AC condenser metal casing
        "roughness": 0.40,
        "metallic": 0.15,
        "hex": "#E2E0DA",
        "kind": "paint",
    },
    "metal_silver": {
        "base_color": (0.64, 0.66, 0.68, 1.0),     # coping, roof rails, door handles, plaques
        "roughness": 0.28,
        "metallic": 0.84,
        "hex": "#C0C4C8",
        "kind": "metal",
    },
}

# Exterior camera presets in local coordinates
CAMERAS = {
    "match_R01_ningyinhu": {
        "pos": (58.0, -40.0, 2.0),
        "target": (11.0, 9.0, 12.8),
        "lens_mm": 26.0,
        "desc": "同机位复核 R01（宁荫湖东岸望西偏北：砖色、空调外机、窗格与楼梯间竖窗）",
    },
    "match_R02_bv18_south": {
        "pos": (-22.0, -72.0, 1.9),
        "target": (5.0, -15.5, 12.6),
        "lens_mm": 32.0,
        "desc": "同机位复核 R02（BV18 11:01 阴天南向弧面：验证弧面无竖向砖缝拉花与深陶红砖色）",
    },
    "match_R07_east_entry": {
        "pos": (22.6, 9.15, 1.75),
        "target": (10.5, 9.15, 3.30),
        "lens_mm": 26.0,
        "desc": "同机位复核 R07（zafu_01 东主入口正拍：6级踏步、双环缝白巨柱、1F通透门厅与2F通透外廊）",
    },
    "day_east_front": {
        "pos": (74.0, 4.0, 11.5),
        "target": (6.0, 2.0, 11.4),
        "lens_mm": 34.0,
        "desc": "东正立面全景（宁荫湖侧）",
    },
    "day_se_hero": {
        "pos": (56.0, -56.0, 18.0),
        "target": (4.0, -2.0, 10.8),
        "lens_mm": 35.0,
        "desc": "东南主视轴日光鸟瞰",
    },
    "day_ne_tower": {
        "pos": (46.0, 42.0, 15.0),
        "target": (11.0, 18.0, 12.8),
        "lens_mm": 35.0,
        "desc": "东北圆角高塔、3x3窗与屋顶花架",
    },
    "day_west_courtyard": {
        "pos": (-46.0, 4.5, 16.0),
        "target": (2.0, 5.0, 7.0),
        "lens_mm": 30.0,
        "desc": "西侧 U 形一楼中庭（青灰石板铺装、2.2m西石挡墙与贯通门厅/外廊）",
    },
    "day_aerial_top": {
        "pos": (1.5, -1.0, 145.0),
        "target": (1.5, -1.0, 0.0),
        "lens_mm": 40.0,
        "desc": "正射近似顶视（含东北塔顶镂空花架与银白弧屋面）",
    },
}


def rotunda_point(radius: float, deg: float) -> tuple[float, float]:
    rad = math.radians(deg)
    return (ROTUNDA["cx"] + radius * math.cos(rad), ROTUNDA["cy"] + radius * math.sin(rad))
